import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { createProceduralTextures } from './textures';
import { createCityWorld } from './city';
import { createHeroRig } from './hero';
import { CityPopulation } from './entities';
import { VfxSystem } from './vfx';
import { GameAudio, type AudioMode } from './audio';
import { WEATHER_ORDER, WEATHER_PRESETS, WeatherSystem } from './weather';
import { buildBlenderSetupScript, buildHeroAnimationClips, triggerTextDownload } from './blenderExport';
import {
  applyJointStateToRig,
  createJointState,
  createZeroJointState,
  POSE_CYCLE_ORDER,
  POSE_LABELS,
  POSE_PRESETS,
  springJointState,
  type JointPose,
} from './poses';
import type { AABBCollider, EntityInfo, ExportTarget, FloatingDamage, HeroSuitId, HudState, PosePresetId, ThreatMarker, WeatherMode } from './types';

// Core physics constants
const WALK_SPEED = 6.5;
const SPRINT_SPEED = 11.5;
const SWING_SPEED = 24.0;
const GRAVITY = 21.5;
const JUMP_VELOCITY = 9.4;
const HERO_RADIUS = 0.78;
const HERO_HEIGHT = 1.85;
const MAX_WEB_DISTANCE = 92.0;
const MIN_SWING_LENGTH = 5.0;
const REEL_SPEED = 13.5;
const WORLD_LIMIT = 142;

const MAX_HP = 100;
const MAX_ENERGY = 100;
const DASH_COST = 25;
const DASH_COOLDOWN = 2.6;
const SLAM_COST = 35;
const SLAM_COOLDOWN = 4.5;

// Reusable module-scope math objects (zero GC in loop)
const _vecA = new THREE.Vector3();
const _vecB = new THREE.Vector3();
const _vecC = new THREE.Vector3();
const _forward = new THREE.Vector3();
const _right = new THREE.Vector3();
const _moveDir = new THREE.Vector3();
const _toAnchor = new THREE.Vector3();
const _radial = new THREE.Vector3();
const _camDir = new THREE.Vector3();
const _camOrigin = new THREE.Vector3();
const _handPos = new THREE.Vector3();
const _midPos = new THREE.Vector3();
const _upAxis = new THREE.Vector3(0, 1, 0);
const _quat = new THREE.Quaternion();
const _proj = new THREE.Vector3();
const _knock = new THREE.Vector3();
const _pointerNdc = new THREE.Vector2();

function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function moveToward(current: number, target: number, maxDelta: number): number {
  if (Math.abs(target - current) <= maxDelta) return target;
  return current + Math.sign(target - current) * maxDelta;
}

function lerpAngle(a: number, b: number, t: number): number {
  let diff = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return a + diff * Math.min(1, t);
}

interface WorldFloatingText {
  id: number;
  text: string;
  worldPos: THREE.Vector3;
  color: string;
  life: number;
  maxLife: number;
}

export class SpiderAloneEngine {
  private container: HTMLElement;
  private onHudUpdate: (state: HudState) => void;
  private isSoftwareGl: boolean;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private cameraPivot: THREE.Group;
  private keyLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private rimLight: THREE.DirectionalLight;
  private fog: THREE.Fog;
  private skyColor: THREE.Color;
  private curKeyOffset = new THREE.Vector3(45, 78, 38);

  private textures: ReturnType<typeof createProceduralTextures>;
  private city: ReturnType<typeof createCityWorld>;
  private hero: ReturnType<typeof createHeroRig>;
  private population: CityPopulation;
  private vfx: VfxSystem;
  private weather: WeatherSystem;
  public audio: GameAudio;

  private webLine: THREE.Mesh;
  private prevWebLine: THREE.Mesh;
  private targetWebLine: THREE.Mesh;
  private webAnchorDot: THREE.Mesh;
  private prevAnchorDot: THREE.Mesh;
  private webGeo: THREE.CylinderGeometry;
  private webMat: THREE.MeshBasicMaterial;
  private prevWebMat: THREE.MeshBasicMaterial;
  private anchorDotGeo: THREE.SphereGeometry;
  private anchorDotMat: THREE.MeshBasicMaterial;
  private dashTargetPos = new THREE.Vector3();
  private hasDashTargetWeb = false;

  private raycaster = new THREE.Raycaster();

  // Game state
  private started = false;
  private heroPos = new THREE.Vector3(0, 0, 8);
  private heroVel = new THREE.Vector3(0, 0, 0);
  private heroYaw = 0;
  private isOnFloor = true;
  private wasOnFloor = true;
  private sprintActive = false;

  private cameraYaw = 0;
  private cameraPitch = -0.18;
  private menuOrbitAngle = 0;
  private cameraShake = 0;
  private targetFov = 75;

  private isSwinging = false;
  private swingAnchor = new THREE.Vector3();
  private swingSide: -1 | 0 | 1 = 0;
  private lastSwingSide: -1 | 1 = -1;
  private swingBuildingIdx = -1;
  private swingElapsed = 0;
  private swingLength = 0;
  private prevSwingAnchor = new THREE.Vector3();
  private prevSwingSide: -1 | 1 = 1;
  private prevWebFadeTimer = 0;
  private wallHitDuringSwing = false;
  private reeling = false;

  // Combat, RPG stats & Power skills
  private hp = MAX_HP;
  private energy = MAX_ENERGY;
  private combo = 0;
  private comboResetTimer = 0;
  private comboStep = 0; // 0, 1, 2 for 3-hit smooth combo
  private score = 0;
  private koCount = 0;
  private hitFlash = 0;
  private hurtInvuln = 0;

  private isPunching = false;
  private punchTimer = 0;
  private punchHitApplied = false;

  private dashTimer = 0;
  private dashCooldown = 0;
  private dashDir = new THREE.Vector3();
  private slamTimer = 0;
  private slamCooldown = 0;
  private landSquash = 0;
  private flipTimer = 0;
  private wallClimbing = false;
  private wallNormal = new THREE.Vector3();
  private animTime = 0;
  private currentPose: JointPose = createJointState();
  private poseVel: JointPose = createZeroJointState();
  private targetPose: JointPose = createJointState();
  private poseOverride: PosePresetId = 'auto';
  private activePoseKey = 'idle';
  private prevHeroYaw = 0;
  private yawBankSmooth = 0;
  private swingVariant = 0;

  // Selection & Floating Combat Text
  private selectedEntityId: string | null = null;
  private floatingTexts: WorldFloatingText[] = [];
  private nextFloatId = 1;

  // Input tracking
  private keys = new Set<string>();
  private joystickTouchId: number | null = null;
  private joystickOriginX = 0;
  private joystickOriginY = 0;
  private joystickVecX = 0;
  private joystickVecY = 0;
  private lookTouchId: number | null = null;
  private lastLookX = 0;
  private lastLookY = 0;
  private mouseDraggingLook = false;
  private pointerDownX = 0;
  private pointerDownY = 0;
  private pointerDownTime = 0;

  private frameId = 0;
  private disposed = false;
  private lastTime = 0;
  private lastHudEmit = 0;
  private canSwingCached = false;
  private lastCanSwingCheck = 0;

  constructor(container: HTMLElement, onHudUpdate: (state: HudState) => void) {
    this.container = container;
    this.onHudUpdate = onHudUpdate;
    this.isSoftwareGl = detectSoftwareWebGL();
    this.audio = new GameAudio();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.1;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
    container.appendChild(this.renderer.domElement);

    // Bright sunlit metropolis sky + matching fog (matching reference daylight style)
    this.scene = new THREE.Scene();
    this.scene.name = 'SpiderAlone_Scene';
    this.skyColor = new THREE.Color(0x9bc4ec);
    this.scene.background = this.skyColor;
    this.fog = new THREE.Fog(0x9bc4ec, 85, 265);
    this.scene.fog = this.fog;

    const pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    pmremGenerator.dispose();

    // Crisp sunlight key light + bright sky fill + cool rim light
    this.keyLight = new THREE.DirectionalLight(0xfff6e5, 2.5);
    this.keyLight.position.set(65, 92, 46);
    this.keyLight.castShadow = !this.isSoftwareGl;
    this.keyLight.shadow.mapSize.width = 1024;
    this.keyLight.shadow.mapSize.height = 1024;
    this.keyLight.shadow.camera.near = 10;
    this.keyLight.shadow.camera.far = 200;
    const d = 55;
    this.keyLight.shadow.camera.left = -d;
    this.keyLight.shadow.camera.right = d;
    this.keyLight.shadow.camera.top = d;
    this.keyLight.shadow.camera.bottom = -d;
    this.keyLight.shadow.bias = -0.0005;
    this.keyLight.shadow.normalBias = 0.03;
    this.scene.add(this.keyLight);
    this.scene.add(this.keyLight.target);

    this.hemiLight = new THREE.HemisphereLight(0xd2e6ff, 0x69707a, 1.25);
    this.scene.add(this.hemiLight);

    this.rimLight = new THREE.DirectionalLight(0xc5dfff, 0.65);
    this.rimLight.position.set(-40, 32, -45);
    this.scene.add(this.rimLight);

    // Build city, living NPCs/enemies/cars, VFX, weather, and hero
    this.textures = createProceduralTextures(this.renderer);
    this.city = createCityWorld(this.textures);
    this.city.group.name = 'SpiderAlone_City';
    this.scene.add(this.city.group);

    this.population = new CityPopulation();
    this.scene.add(this.population.group);

    this.vfx = new VfxSystem();
    this.scene.add(this.vfx.group);

    this.weather = new WeatherSystem();
    this.weather.setMode('daylight');
    this.scene.add(this.weather.group);

    this.hero = createHeroRig(
      this.textures.suitWeave,
      this.textures.backEmblem,
      this.textures.venomWeave,
      this.textures.venomEmblem,
      this.textures.contactShadow
    );
    this.hero.root.position.copy(this.heroPos);
    this.hero.root.visible = false;
    this.scene.add(this.hero.root);
    this.scene.add(this.hero.contactShadow);
    this.hero.contactShadow.visible = false;

    // Thick high-visibility crisp white web strands (main swing + ghost retract + dual-web yank)
    this.webGeo = new THREE.CylinderGeometry(0.068, 0.045, 1, 8);
    this.webMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.prevWebMat = new THREE.MeshBasicMaterial({
      color: 0xe6f2ff,
      transparent: true,
      opacity: 0.75,
    });
    this.webLine = new THREE.Mesh(this.webGeo, this.webMat);
    this.webLine.frustumCulled = false;
    this.webLine.visible = false;
    this.scene.add(this.webLine);

    this.prevWebLine = new THREE.Mesh(this.webGeo, this.prevWebMat);
    this.prevWebLine.frustumCulled = false;
    this.prevWebLine.visible = false;
    this.scene.add(this.prevWebLine);

    this.targetWebLine = new THREE.Mesh(this.webGeo, this.webMat);
    this.targetWebLine.frustumCulled = false;
    this.targetWebLine.visible = false;
    this.scene.add(this.targetWebLine);

    this.anchorDotGeo = new THREE.SphereGeometry(0.32, 12, 10);
    this.anchorDotMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.webAnchorDot = new THREE.Mesh(this.anchorDotGeo, this.anchorDotMat);
    this.webAnchorDot.visible = false;
    this.scene.add(this.webAnchorDot);

    this.prevAnchorDot = new THREE.Mesh(this.anchorDotGeo, this.prevWebMat);
    this.prevAnchorDot.visible = false;
    this.scene.add(this.prevAnchorDot);

    // Third-person camera pivot
    this.cameraPivot = new THREE.Group();
    this.cameraPivot.position.set(0, 1.45, 0);
    this.scene.add(this.cameraPivot);

    this.camera = new THREE.PerspectiveCamera(
      75,
      (container.clientWidth || window.innerWidth) / Math.max(1, container.clientHeight || window.innerHeight),
      0.15,
      400
    );
    this.camera.position.set(0, 1.0, 6.5);
    this.cameraPivot.add(this.camera);

    this.updateMenuCamera(0);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.bindEvents();
    this.lastTime = performance.now();
    this.tick();
  }

  public unlockAudio(mode?: AudioMode): void {
    this.audio.unlock();
    if (mode) this.audio.setMode(mode);
    this.emitHud(true);
  }

  public toggleMute(): boolean {
    const muted = this.audio.toggleMute();
    this.emitHud(true);
    return muted;
  }

  public setAudioMode(mode: AudioMode): void {
    this.audio.setMode(mode);
  }

  public setWeather(mode: WeatherMode): void {
    this.audio.unlock();
    this.audio.playUiClick();
    this.weather.setMode(mode);
    this.audio.updateRainAmbience(WEATHER_PRESETS[mode].hasRain);
    this.emitHud(true);
  }

  public cycleWeather(): void {
    const idx = WEATHER_ORDER.indexOf(this.weather.getMode());
    const next = WEATHER_ORDER[(idx + 1) % WEATHER_ORDER.length];
    this.setWeather(next);
  }

  public setPoseOverride(pose: PosePresetId): void {
    this.audio.unlock();
    this.audio.playUiClick();
    this.poseOverride = pose;
    if (pose === 'air_flip') {
      this.flipTimer = 0.72;
    }
    this.emitHud(true);
  }

  public cyclePoseOverride(): void {
    const idx = POSE_CYCLE_ORDER.findIndex((p) => p.id === this.poseOverride);
    const next = POSE_CYCLE_ORDER[(idx + 1) % POSE_CYCLE_ORDER.length];
    this.setPoseOverride(next.id);
  }

  public setSuit(suitId: HeroSuitId): void {
    this.audio.unlock();
    this.audio.playUiClick();
    this.hero.setSuit(suitId);
    this.emitHud(true);
  }

  public cycleSuit(): void {
    const order: HeroSuitId[] = ['venom', 'stealth', 'classic'];
    const next = order[(order.indexOf(this.hero.getSuit()) + 1) % order.length];
    this.setSuit(next);
  }

  public startGame(): void {
    this.audio.unlock();
    this.audio.setMode('playing');
    this.audio.playUiClick();

    if (this.started) return;
    this.started = true;
    this.hp = MAX_HP;
    this.energy = MAX_ENERGY;
    this.heroPos.set(0, 0.5, 8);
    this.heroVel.set(0, 0, 0);
    this.heroYaw = 0;
    this.cameraYaw = 0;
    this.cameraPitch = -0.18;
    this.hero.root.position.copy(this.heroPos);
    this.hero.root.visible = true;
    this.hero.contactShadow.visible = true;
    this.camera.position.set(0, 1.0, 6.5);
    this.camera.rotation.set(0, 0, 0);
    this.cameraPivot.rotation.order = 'YXZ';
    this.cameraPivot.position.set(this.heroPos.x, this.heroPos.y + 1.45, this.heroPos.z);
    this.cameraPivot.rotation.set(this.cameraPitch, this.cameraYaw, 0);
    this.emitHud(true);
  }

  public returnToMenu(): void {
    this.audio.playUiClick();
    this.started = false;
    this.isSwinging = false;
    this.swingSide = 0;
    this.swingBuildingIdx = -1;
    this.prevWebFadeTimer = 0;
    this.webLine.visible = false;
    this.prevWebLine.visible = false;
    this.webAnchorDot.visible = false;
    this.prevAnchorDot.visible = false;
    this.hero.root.visible = false;
    this.hero.contactShadow.visible = false;
    this.selectedEntityId = null;
    this.audio.updateSwingWhoosh(false, 0);
    this.audio.setMode('menu');
    this.emitHud(true);
  }

  public toggleSprint(): void {
    this.audio.unlock();
    this.audio.playUiClick();
    this.sprintActive = !this.sprintActive;
    this.emitHud(true);
  }

  public toggleSwing(): void {
    this.audio.unlock();
    if (!this.started) return;
    if (this.isSwinging) {
      this.releaseSwing();
    } else {
      this.attachWeb();
    }
  }

  public attachWeb(): void {
    if (!this.started) return;
    const preferredSide: -1 | 1 = this.lastSwingSide === -1 ? 1 : -1;
    const target = this.findBestSwingAnchor(preferredSide, -1);
    if (!target) return;

    this.applySwingAnchor(target, false);
  }

  private applySwingAnchor(
    target: { point: THREE.Vector3; side: -1 | 1; buildingIdx: number },
    isTransfer: boolean
  ): void {
    if (isTransfer && this.isSwinging) {
      this.prevSwingAnchor.copy(this.swingAnchor);
      this.prevSwingSide = this.swingSide === -1 ? -1 : 1;
      this.prevWebFadeTimer = 0.34;
      this.prevWebLine.visible = true;
      this.prevAnchorDot.visible = true;
      this.prevAnchorDot.position.copy(this.prevSwingAnchor);
      this.prevWebMat.opacity = 0.78;
    }

    this.swingAnchor.copy(target.point);
    this.swingSide = target.side;
    this.lastSwingSide = target.side;
    this.swingBuildingIdx = target.buildingIdx;
    this.swingElapsed = 0;

    const dist = this.heroPos.distanceTo(this.swingAnchor);
    this.swingLength = THREE.MathUtils.clamp(dist * 0.94, MIN_SWING_LENGTH + 2.0, 46.0);
    this.isSwinging = true;
    this.isOnFloor = false;
    this.wallHitDuringSwing = false;
    this.webLine.visible = true;
    this.webAnchorDot.visible = true;
    this.webAnchorDot.position.copy(this.swingAnchor);

    // Vary swing style seamlessly on each new web shoot for natural variety
    this.swingVariant = (this.swingVariant + 1) % 3;

    // Smooth forward street-canyon launch momentum (NOT pulling straight into the wall!)
    _camDir.set(-Math.sin(this.cameraYaw), 0, -Math.cos(this.cameraYaw)).normalize();
    const fwdSpeed = Math.max(this.heroVel.x * _camDir.x + this.heroVel.z * _camDir.z, 13.5);
    this.heroVel.x = THREE.MathUtils.lerp(this.heroVel.x, _camDir.x * Math.max(fwdSpeed, 16.5), isTransfer ? 0.52 : 0.72);
    this.heroVel.z = THREE.MathUtils.lerp(this.heroVel.z, _camDir.z * Math.max(fwdSpeed, 16.5), isTransfer ? 0.52 : 0.72);
    if (this.heroVel.y < (isTransfer ? 2.5 : 5.2)) {
      this.heroVel.y = isTransfer ? 3.8 : 6.4;
    }

    this.vfx.spawnBurst(this.swingAnchor, 7, 'web', 6);
    this.audio.playWebShoot();
    this.cameraShake = Math.max(this.cameraShake, isTransfer ? 0.08 : 0.14);
    this.emitHud(true);
  }

  private reanchorSwingOpposite(): boolean {
    const nextSide: -1 | 1 = this.swingSide === -1 ? 1 : -1;
    const next = this.findBestSwingAnchor(nextSide, this.swingBuildingIdx);
    if (!next) return false;
    this.applySwingAnchor(next, true);
    return true;
  }

  public releaseSwing(): void {
    if (!this.isSwinging) return;
    const speed = this.heroVel.length();
    this.isSwinging = false;
    this.swingSide = 0;
    this.swingBuildingIdx = -1;
    this.swingElapsed = 0;
    this.webLine.visible = false;
    this.webAnchorDot.visible = false;
    if (this.heroVel.y > -2) {
      this.heroVel.y += 4.6;
    }
    // Forward street-canyon momentum boost + acrobatic mid-air somersault flip!
    if (speed > 8.5) {
      this.flipTimer = 0.62;
      this.heroVel.x *= 1.12;
      this.heroVel.z *= 1.12;
      this.vfx.spawnRing(this.heroPos, 2.2, 0.3, 'white');
    }
    this.audio.playJump();
    this.emitHud(true);
  }

  public setReeling(active: boolean): void {
    this.audio.unlock();
    this.reeling = active;
  }

  public jump(): void {
    this.audio.unlock();
    if (!this.started) return;
    if (this.isSwinging) {
      this.releaseSwing();
    }
    this.heroVel.y = this.sprintActive ? JUMP_VELOCITY + 1.8 : JUMP_VELOCITY;
    this.isOnFloor = false;
    this.vfx.spawnRing(this.heroPos, 2.2, 0.35, 'white');
    this.audio.playJump();
  }

  // Smooth 3-hit combo attack with auto-lunge toward nearest enemy
  public punch(): void {
    this.audio.unlock();
    if (!this.started || this.isPunching) return;

    this.isPunching = true;
    this.punchTimer = 0;
    this.punchHitApplied = false;
    this.comboStep = (this.comboStep + 1) % 3;
    this.audio.playPunchWhoosh(this.comboStep);

    // Subtle soft auto-lunge toward closest enemy in range
    const nearest = this.findNearestEnemy(6.5);
    if (nearest) {
      const dx = nearest.pos.x - this.heroPos.x;
      const dz = nearest.pos.z - this.heroPos.z;
      const dist = Math.hypot(dx, dz);
      this.heroYaw = Math.atan2(-dx, -dz);
      if (dist > 1.8) {
        this.heroVel.x += (dx / dist) * 7.5;
        this.heroVel.z += (dz / dist) * 7.5;
      }
    } else {
      this.heroVel.x += -Math.sin(this.heroYaw) * 3.5;
      this.heroVel.z += -Math.cos(this.heroYaw) * 3.5;
    }
  }

  // Power Skill 1: SERBU (Web Strike Zip Dash)
  public skillWebDash(): void {
    this.audio.unlock();
    if (!this.started || this.dashCooldown > 0 || this.energy < DASH_COST) return;

    this.energy = Math.max(0, this.energy - DASH_COST);
    this.dashCooldown = DASH_COOLDOWN;
    this.dashTimer = 0.28;
    if (this.isSwinging) this.releaseSwing();

    const target = this.findNearestEnemy(26);
    if (target) {
      _vecA.subVectors(target.pos, this.heroPos);
      _vecA.y = 0;
      if (_vecA.lengthSq() > 0.01) {
        _vecA.normalize();
        this.dashDir.copy(_vecA);
        this.heroYaw = Math.atan2(-_vecA.x, -_vecA.z);
      } else {
        this.dashDir.set(-Math.sin(this.heroYaw), 0, -Math.cos(this.heroYaw));
      }
      this.dashTargetPos.copy(target.pos).add(new THREE.Vector3(0, 1.25, 0));
      this.hasDashTargetWeb = true;
      this.targetWebLine.visible = true;
      this.vfx.spawnBurst(this.dashTargetPos, 10, 'web', 8);
    } else {
      this.dashDir.set(-Math.sin(this.heroYaw), 0, -Math.cos(this.heroYaw));
      this.hasDashTargetWeb = false;
      this.targetWebLine.visible = false;
    }

    this.heroVel.set(this.dashDir.x * 32, 3.2, this.dashDir.z * 32);
    this.vfx.spawnRing(this.heroPos, 3.6, 0.4, 'cyan');
    this.vfx.spawnBurst(this.heroPos.clone().add(new THREE.Vector3(0, 1.1, 0)), 12, 'skill', 10);
    this.cameraShake = Math.max(this.cameraShake, 0.3);
    this.audio.playWebDash();
    this.emitHud(true);
  }

  // Power Skill 2: HEMPAS (Web Shockwave Ground Slam)
  public skillShockSlam(): void {
    this.audio.unlock();
    if (!this.started || this.slamCooldown > 0 || this.energy < SLAM_COST) return;

    this.energy = Math.max(0, this.energy - SLAM_COST);
    this.slamCooldown = SLAM_COOLDOWN;
    this.slamTimer = 0.42;
    if (this.isSwinging) this.releaseSwing();

    // Shockwave blast VFX & audio
    this.vfx.spawnRing(this.heroPos, 11.5, 0.55, 'cyan');
    this.vfx.spawnRing(this.heroPos, 7.5, 0.42, 'white');
    this.vfx.spawnBurst(this.heroPos.clone().add(new THREE.Vector3(0, 0.9, 0)), 18, 'skill', 13);
    this.cameraShake = Math.max(this.cameraShake, 0.55);
    this.audio.playShockSlam();

    // Damage & knock back all enemies inside 10.5m radius
    const radius = 10.5;
    let hits = 0;
    for (const e of this.population.entities) {
      if (!e.alive || e.kind !== 'enemy') continue;
      const dx = e.pos.x - this.heroPos.x;
      const dz = e.pos.z - this.heroPos.z;
      const dist = Math.hypot(dx, dz);
      if (dist <= radius) {
        hits++;
        const inv = 1 / Math.max(0.01, dist);
        _knock.set(dx * inv, 0, dz * inv);
        const isKo = this.population.damageEnemy(e, 48, _knock, 14);
        this.registerHitFeedback(e.pos, 48, isKo);
      }
    }
    if (hits > 0) {
      this.combo += hits;
      this.comboResetTimer = 3.2;
      this.score += hits * 45;
    }
    this.emitHud(true);
  }

  public teleportTo(worldX: number, worldZ: number): void {
    this.audio.unlock();
    this.audio.playWebDash();
    if (this.isSwinging) this.releaseSwing();

    let tx = THREE.MathUtils.clamp(worldX, -WORLD_LIMIT + 4, WORLD_LIMIT - 4);
    let tz = THREE.MathUtils.clamp(worldZ, -WORLD_LIMIT + 4, WORLD_LIMIT - 4);
    let ty = 0.5;

    // If teleporting onto a building footprint, place hero safely on the rooftop!
    for (const box of this.city.colliders) {
      if (tx >= box.minX - 0.5 && tx <= box.maxX + 0.5 && tz >= box.minZ - 0.5 && tz <= box.maxZ + 0.5) {
        if (box.maxY + 0.5 > ty) ty = box.maxY + 0.5;
      }
    }

    this.heroPos.set(tx, ty, tz);
    this.heroVel.set(0, 0, 0);
    this.vfx.spawnRing(this.heroPos, 4.5, 0.45, 'cyan');
    this.vfx.spawnBurst(this.heroPos.clone().add(new THREE.Vector3(0, 1.0, 0)), 14, 'web', 8);
    this.emitHud(true);
  }

  public selectEntityById(id: string | null): void {
    this.audio.unlock();
    this.selectedEntityId = id;
    if (id) this.audio.playUiClick();
    this.emitHud(true);
  }

  // Export modular glTF 2.0 binary (.glb) packs directly usable & mixable in Blender 3.6 / 4.x & Godot 4!
  public exportBlenderScript(): string {
    this.audio.unlock();
    this.audio.playUiClick();
    const filename = 'spider_alone_blender_setup.py';
    const script = buildBlenderSetupScript(this.weather.getMode(), this.hero.getSuit());
    triggerTextDownload(script, filename, 'text/x-python');
    return filename;
  }

  public async exportGlb(target: ExportTarget): Promise<string> {
    this.audio.unlock();
    this.audio.playUiClick();

    const exporter = new GLTFExporter();
    let source: THREE.Object3D;
    let filename = 'spider_alone_hero.glb';
    let animations: THREE.AnimationClip[] = [];

    // Temporarily reset hero pose to clean upright origin for hero export
    const savedPos = this.hero.root.position.clone();
    const savedRot = this.hero.root.rotation.clone();
    const savedVis = this.hero.root.visible;

    const buildFilteredGroup = (kind: 'npc' | 'enemy' | 'car', name: string): THREE.Group => {
      const grp = new THREE.Group();
      grp.name = name;
      for (const e of this.population.entities) {
        if (e.kind !== kind) continue;
        const clone = e.group.clone(true);
        clone.visible = true;
        grp.add(clone);
      }
      return grp;
    };

    if (target === 'hero') {
      this.hero.root.position.set(0, 0, 0);
      this.hero.root.rotation.set(0, 0, 0);
      if (this.poseOverride === 'auto') {
        applyJointStateToRig(this.hero, POSE_PRESETS.idle, 0, 0, 0);
      } else {
        applyJointStateToRig(this.hero, POSE_PRESETS[this.poseOverride] ?? POSE_PRESETS.idle, 0, 0, 0);
      }
      this.hero.root.visible = true;
      source = this.hero.root;
      animations = buildHeroAnimationClips();
      const suit = this.hero.getSuit();
      filename = this.poseOverride === 'auto'
        ? `spider_alone_${suit}_rig_actions.glb`
        : `spider_alone_${suit}_${this.poseOverride}_actions.glb`;
    } else if (target === 'city') {
      source = this.city.group;
      filename = 'spider_alone_city.glb';
    } else if (target === 'npcs') {
      source = buildFilteredGroup('npc', 'SpiderAlone_NPCs');
      filename = 'spider_alone_npcs.glb';
    } else if (target === 'enemies') {
      source = buildFilteredGroup('enemy', 'SpiderAlone_Enemies');
      filename = 'spider_alone_enemies.glb';
    } else if (target === 'cars') {
      source = buildFilteredGroup('car', 'SpiderAlone_Cars');
      filename = 'spider_alone_cars.glb';
    } else if (target === 'webs') {
      const webRig = new THREE.Group();
      webRig.name = 'SpiderAlone_Webs';
      const sampleStrand = new THREE.Mesh(this.webGeo.clone(), this.webMat.clone());
      sampleStrand.name = 'Web_Strand_Left';
      sampleStrand.position.set(-6, 12, -10);
      sampleStrand.scale.set(1.2, 24, 1.2);
      sampleStrand.rotation.z = -0.35;
      const sampleRight = new THREE.Mesh(this.webGeo.clone(), this.webMat.clone());
      sampleRight.name = 'Web_Strand_Right';
      sampleRight.position.set(6, 12, -10);
      sampleRight.scale.set(1.2, 24, 1.2);
      sampleRight.rotation.z = 0.35;
      const dotL = new THREE.Mesh(this.anchorDotGeo.clone(), this.anchorDotMat.clone());
      dotL.name = 'Web_Anchor_Left';
      dotL.position.set(-10, 23, -10);
      const dotR = new THREE.Mesh(this.anchorDotGeo.clone(), this.anchorDotMat.clone());
      dotR.name = 'Web_Anchor_Right';
      dotR.position.set(10, 23, -10);
      webRig.add(sampleStrand, sampleRight, dotL, dotR);
      source = webRig;
      filename = 'spider_alone_webs.glb';
    } else {
      const bundle = new THREE.Group();
      bundle.name = 'SpiderAlone_FullScene';
      this.hero.root.visible = true;
      bundle.add(this.city.group.clone(true));
      bundle.add(this.hero.root.clone(true));
      bundle.add(this.population.group.clone(true));
      animations = buildHeroAnimationClips();
      source = bundle;
      filename = 'spider_alone_full_scene.glb';
    }

    return new Promise((resolve, reject) => {
      exporter.parse(
        source,
        (result) => {
          // Restore hero runtime state
          this.hero.root.position.copy(savedPos);
          this.hero.root.rotation.copy(savedRot);
          this.hero.root.visible = savedVis;

          if (result instanceof ArrayBuffer) {
            const blob = new Blob([result], { type: 'model/gltf-binary' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = filename;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            setTimeout(() => URL.revokeObjectURL(url), 4000);
            resolve(filename);
          } else {
            const json = JSON.stringify(result);
            const blob = new Blob([json], { type: 'model/gltf+json' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = filename.replace('.glb', '.gltf');
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            setTimeout(() => URL.revokeObjectURL(url), 4000);
            resolve(filename);
          }
        },
        (err) => {
          this.hero.root.position.copy(savedPos);
          this.hero.root.rotation.copy(savedRot);
          this.hero.root.visible = savedVis;
          reject(err);
        },
        { binary: true, trs: true, onlyVisible: false, animations }
      );
    });
  }

  private findNearestEnemy(maxDist: number) {
    let best = null;
    let bestDist = maxDist;
    for (const e of this.population.entities) {
      if (!e.alive || e.kind !== 'enemy') continue;
      const d = Math.hypot(e.pos.x - this.heroPos.x, e.pos.z - this.heroPos.z);
      if (d < bestDist) {
        bestDist = d;
        best = e;
      }
    }
    return best;
  }

  private registerHitFeedback(worldPos: THREE.Vector3, damage: number, isKo: boolean): void {
    const hitPos = worldPos.clone().add(new THREE.Vector3(0, 1.3, 0));
    this.vfx.spawnBurst(hitPos, isKo ? 18 : 10, isKo ? 'skill' : 'hit', isKo ? 11 : 7);
    if (isKo) {
      this.koCount++;
      this.score += 150;
      this.vfx.spawnRing(worldPos, 4.2, 0.45, 'red');
      this.cameraShake = Math.max(this.cameraShake, 0.42);
      this.pushFloatingText(isKo ? `KO! -${damage}` : `-${damage}`, hitPos, '#ff5e68');
    } else {
      this.score += 25;
      this.cameraShake = Math.max(this.cameraShake, 0.16);
      this.pushFloatingText(`-${damage}`, hitPos, '#ffd866');
    }
    this.energy = Math.min(MAX_ENERGY, this.energy + (isKo ? 18 : 8));
    this.audio.playHitImpact(this.comboStep, isKo);
  }

  private pushFloatingText(text: string, pos: THREE.Vector3, color: string): void {
    this.floatingTexts.push({
      id: this.nextFloatId++,
      text,
      worldPos: pos.clone(),
      color,
      life: 0.75,
      maxLife: 0.75,
    });
    if (this.floatingTexts.length > 10) {
      this.floatingTexts.shift();
    }
  }

  private applyMeleeHitCheck(): void {
    const range = this.comboStep === 2 ? 4.4 : 3.6;
    const damage = this.comboStep === 2 ? 36 : this.comboStep === 1 ? 26 : 20;
    let hitAny = false;

    for (const e of this.population.entities) {
      if (!e.alive || e.kind !== 'enemy') continue;
      const dx = e.pos.x - this.heroPos.x;
      const dz = e.pos.z - this.heroPos.z;
      const dist = Math.hypot(dx, dz);
      if (dist <= range && Math.abs(e.pos.y - this.heroPos.y) < 3.0) {
        hitAny = true;
        const inv = 1 / Math.max(0.01, dist);
        _knock.set(dx * inv, 0, dz * inv);
        const isKo = this.population.damageEnemy(e, damage, _knock, this.comboStep === 2 ? 12 : 7);
        this.registerHitFeedback(e.pos, damage, isKo);
      }
    }

    if (hitAny) {
      this.combo++;
      this.comboResetTimer = 3.0;
    }
  }

  // Alternating Left <-> Right city canyon anchor finder (never buries anchor inside a building!)
  private findBestSwingAnchor(
    preferredSide: -1 | 1 = -1,
    excludeIdx = -1
  ): { point: THREE.Vector3; side: -1 | 1; buildingIdx: number } | null {
    _forward.set(-Math.sin(this.cameraYaw), 0, -Math.cos(this.cameraYaw)).normalize();
    _right.set(Math.cos(this.cameraYaw), 0, -Math.sin(this.cameraYaw)).normalize();

    let bestAnchor: { point: THREE.Vector3; side: -1 | 1; buildingIdx: number } | null = null;
    let bestScore = Infinity;

    for (let i = 0; i < this.city.colliders.length; i++) {
      if (i === excludeIdx) continue;
      const box = this.city.colliders[i];
      if (box.maxY < 12) continue;

      // Exterior point on this building closest to a sweet forward target ahead of hero
      const targetX = this.heroPos.x + _forward.x * 24;
      const targetZ = this.heroPos.z + _forward.z * 24;
      const cx = THREE.MathUtils.clamp(targetX, box.minX, box.maxX);
      const cz = THREE.MathUtils.clamp(targetZ, box.minZ, box.maxZ);

      const dx = cx - this.heroPos.x;
      const dz = cz - this.heroPos.z;
      const dist = Math.hypot(dx, dz);
      if (dist > MAX_WEB_DISTANCE || dist < 6.5) continue;

      const forwardDot = dx * _forward.x + dz * _forward.z;
      if (forwardDot < 7.0) continue; // MUST be ahead of the hero so swinging moves across the city!

      const lateral = dx * _right.x + dz * _right.z;
      const side: -1 | 1 = lateral < 0 ? -1 : 1;
      const sidePenalty = side === preferredSide ? 0 : 18;
      // Prefer canyon sides (4..34m sideways) rather than dead-center wall blocking the road
      const idealLateralDist = Math.abs(Math.abs(lateral) - 16);
      const score = Math.abs(forwardDot - 26) * 0.9 + idealLateralDist * 1.15 + sidePenalty;

      if (score < bestScore) {
        bestScore = score;
        // Push anchor point cleanly outward onto the exterior facade so web line is 100% visible!
        const bCenterX = (box.minX + box.maxX) * 0.5;
        const bCenterZ = (box.minZ + box.maxZ) * 0.5;
        const nx = cx - bCenterX;
        const nz = cz - bCenterZ;
        const nLen = Math.hypot(nx, nz) || 1;
        let outX = cx;
        let outZ = cz;
        if (Math.abs(cx - box.minX) < 0.01) outX = box.minX - 0.55;
        else if (Math.abs(cx - box.maxX) < 0.01) outX = box.maxX + 0.55;
        else outX = cx + (nx / nLen) * 0.55;
        if (Math.abs(cz - box.minZ) < 0.01) outZ = box.minZ - 0.55;
        else if (Math.abs(cz - box.maxZ) < 0.01) outZ = box.maxZ + 0.55;
        else outZ = cz + (nz / nLen) * 0.55;

        const py = THREE.MathUtils.clamp(this.heroPos.y + 18, 13, box.maxY - 1.5);
        bestAnchor = { point: new THREE.Vector3(outX, py, outZ), side, buildingIdx: i };
      }
    }

    // Fallback: allow any tall building slightly off-angle ahead (even if same building id) so player is never stranded
    if (!bestAnchor) {
      for (let i = 0; i < this.city.colliders.length; i++) {
        const box = this.city.colliders[i];
        if (box.maxY < 11) continue;
        const cx = THREE.MathUtils.clamp(this.heroPos.x, box.minX, box.maxX);
        const cz = THREE.MathUtils.clamp(this.heroPos.z, box.minZ, box.maxZ);
        const dx = cx - this.heroPos.x;
        const dz = cz - this.heroPos.z;
        const dist = Math.hypot(dx, dz);
        if (dist > 78 || dist < 5) continue;
        const side: -1 | 1 = dx * _right.x + dz * _right.z < 0 ? -1 : 1;
        const py = THREE.MathUtils.clamp(this.heroPos.y + 16, 12, box.maxY - 1.5);
        const outX = cx === box.minX ? cx - 0.55 : cx === box.maxX ? cx + 0.55 : cx;
        const outZ = cz === box.minZ ? cz - 0.55 : cz === box.maxZ ? cz + 0.55 : cz;
        if (dist < bestScore) {
          bestScore = dist;
          bestAnchor = { point: new THREE.Vector3(outX, py, outZ), side, buildingIdx: i };
        }
      }
    }
    return bestAnchor;
  }

  private trySelectEntityAtScreen(clientX: number, clientY: number): void {
    const rect = this.renderer.domElement.getBoundingClientRect();
    _pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    _pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(_pointerNdc, this.camera);
    this.raycaster.near = 0.2;
    this.raycaster.far = 160;
    const hits = this.raycaster.intersectObjects(this.population.clickableTargets, true);
    if (hits.length > 0) {
      const entityId = hits[0].object.userData.entityId as string | undefined;
      if (entityId) {
        this.selectedEntityId = entityId;
        this.audio.playUiClick();
        this.emitHud(true);
        return;
      }
    }
    if (this.selectedEntityId) {
      this.selectedEntityId = null;
      this.emitHud(true);
    }
  }

  private bindEvents(): void {
    window.addEventListener('resize', this.onResize);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);

    const dom = this.renderer.domElement;
    dom.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    window.addEventListener('pointercancel', this.onPointerUp);
  }

  private onResize = (): void => {
    const w = this.container.clientWidth || window.innerWidth;
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
  };

  private onKeyDown = (e: KeyboardEvent): void => {
    this.audio.unlock();
    if (!this.started) return;
    const code = e.code;
    this.keys.add(code);

    if (code === 'Space') {
      e.preventDefault();
      this.jump();
    } else if (code === 'KeyE' || code === 'ShiftLeft' || code === 'ShiftRight') {
      if (!e.repeat) this.toggleSwing();
    } else if (code === 'KeyQ') {
      this.releaseSwing();
    } else if (code === 'KeyR') {
      this.reeling = true;
    } else if (code === 'KeyJ') {
      this.punch();
    } else if (code === 'KeyK' || code === 'Digit1') {
      this.skillWebDash();
    } else if (code === 'KeyL' || code === 'Digit2') {
      this.skillShockSlam();
    } else if (code === 'KeyC') {
      this.toggleSprint();
    } else if (code === 'KeyV') {
      this.cycleWeather();
    } else if (code === 'KeyP') {
      this.cyclePoseOverride();
    } else if (code === 'KeyB') {
      this.cycleSuit();
    }
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
    if (e.code === 'KeyR') {
      this.reeling = false;
    }
  };

  private onPointerDown = (e: PointerEvent): void => {
    this.audio.unlock();
    if (!this.started) return;
    const vw = window.innerWidth;

    this.pointerDownX = e.clientX;
    this.pointerDownY = e.clientY;
    this.pointerDownTime = performance.now();

    if (e.pointerType === 'mouse') {
      this.mouseDraggingLook = true;
      this.lastLookX = e.clientX;
      this.lastLookY = e.clientY;
      return;
    }

    if (e.clientX < vw * 0.42 && this.joystickTouchId === null) {
      this.joystickTouchId = e.pointerId;
      this.joystickOriginX = e.clientX;
      this.joystickOriginY = e.clientY;
      this.joystickVecX = 0;
      this.joystickVecY = 0;
      this.emitHud(true);
    } else if (e.clientX >= vw * 0.42 && this.lookTouchId === null) {
      this.lookTouchId = e.pointerId;
      this.lastLookX = e.clientX;
      this.lastLookY = e.clientY;
    }
  };

  private onPointerMove = (e: PointerEvent): void => {
    if (!this.started) return;

    if (e.pointerType === 'mouse' && this.mouseDraggingLook) {
      const dx = e.clientX - this.lastLookX;
      const dy = e.clientY - this.lastLookY;
      this.cameraYaw -= dx * 0.006;
      this.cameraPitch = THREE.MathUtils.clamp(this.cameraPitch - dy * 0.004, -0.85, 0.35);
      this.lastLookX = e.clientX;
      this.lastLookY = e.clientY;
      return;
    }

    if (e.pointerId === this.joystickTouchId) {
      let dx = (e.clientX - this.joystickOriginX) / 85.0;
      let dy = (e.clientY - this.joystickOriginY) / 85.0;
      const len = Math.hypot(dx, dy);
      if (len > 1) {
        dx /= len;
        dy /= len;
      }
      this.joystickVecX = dx;
      this.joystickVecY = dy;
    } else if (e.pointerId === this.lookTouchId) {
      const dx = e.clientX - this.lastLookX;
      const dy = e.clientY - this.lastLookY;
      this.cameraYaw -= dx * 0.006;
      this.cameraPitch = THREE.MathUtils.clamp(this.cameraPitch - dy * 0.004, -0.85, 0.35);
      this.lastLookX = e.clientX;
      this.lastLookY = e.clientY;
    }
  };

  private onPointerUp = (e: PointerEvent): void => {
    const moveDist = Math.hypot(e.clientX - this.pointerDownX, e.clientY - this.pointerDownY);
    const heldMs = performance.now() - this.pointerDownTime;

    // Treat short minimal-movement click/tap on the 3D canvas as Click-to-Inspect!
    if (this.started && moveDist < 10 && heldMs < 280 && e.target === this.renderer.domElement) {
      this.trySelectEntityAtScreen(e.clientX, e.clientY);
    }

    if (e.pointerType === 'mouse') {
      this.mouseDraggingLook = false;
    }
    if (e.pointerId === this.joystickTouchId) {
      this.joystickTouchId = null;
      this.joystickVecX = 0;
      this.joystickVecY = 0;
      this.emitHud(true);
    }
    if (e.pointerId === this.lookTouchId) {
      this.lookTouchId = null;
    }
  };

  private updateMenuCamera(delta: number): void {
    this.menuOrbitAngle += delta * 0.14;
    this.cameraPivot.position.set(
      Math.cos(this.menuOrbitAngle) * 32,
      25 + Math.sin(this.menuOrbitAngle * 0.6) * 4,
      Math.sin(this.menuOrbitAngle) * 32
    );
    this.camera.position.set(0, 0, 0);
    this.cameraPivot.rotation.set(0, 0, 0);
    this.camera.lookAt(0, 10, 0);
  }

  private resolveCollisions(prevY: number): void {
    const pos = this.heroPos;
    const vel = this.heroVel;
    let grounded = false;

    if (pos.y <= 0) {
      pos.y = 0;
      if (vel.y < 0) vel.y = 0;
      grounded = true;
    }

    if (pos.x < -WORLD_LIMIT) {
      pos.x = -WORLD_LIMIT;
      vel.x = Math.max(0, vel.x);
    } else if (pos.x > WORLD_LIMIT) {
      pos.x = WORLD_LIMIT;
      vel.x = Math.min(0, vel.x);
    }
    if (pos.z < -WORLD_LIMIT) {
      pos.z = -WORLD_LIMIT;
      vel.z = Math.max(0, vel.z);
    } else if (pos.z > WORLD_LIMIT) {
      pos.z = WORLD_LIMIT;
      vel.z = Math.min(0, vel.z);
    }

    for (let i = 0; i < this.city.colliders.length; i++) {
      const box: AABBCollider = this.city.colliders[i];
      const expandedMinX = box.minX - HERO_RADIUS;
      const expandedMaxX = box.maxX + HERO_RADIUS;
      const expandedMinZ = box.minZ - HERO_RADIUS;
      const expandedMaxZ = box.maxZ + HERO_RADIUS;

      if (pos.x <= expandedMinX || pos.x >= expandedMaxX || pos.z <= expandedMinZ || pos.z >= expandedMaxZ) {
        continue;
      }
      if (pos.y >= box.maxY || pos.y + HERO_HEIGHT <= box.minY) {
        continue;
      }

      if (prevY >= box.maxY - 0.5 && vel.y <= 0) {
        pos.y = box.maxY;
        vel.y = 0;
        grounded = true;
        continue;
      }

      const penLeft = pos.x - expandedMinX;
      const penRight = expandedMaxX - pos.x;
      const penFront = pos.z - expandedMinZ;
      const penBack = expandedMaxZ - pos.z;
      const minPen = Math.min(penLeft, penRight, penFront, penBack);

      let wallHit = false;
      if (minPen === penLeft) {
        pos.x = expandedMinX;
        if (vel.x > 0) vel.x = 0;
        this.wallNormal.set(-1, 0, 0);
        wallHit = true;
      } else if (minPen === penRight) {
        pos.x = expandedMaxX;
        if (vel.x < 0) vel.x = 0;
        this.wallNormal.set(1, 0, 0);
        wallHit = true;
      } else if (minPen === penFront) {
        pos.z = expandedMinZ;
        if (vel.z > 0) vel.z = 0;
        this.wallNormal.set(0, 0, -1);
        wallHit = true;
      } else {
        pos.z = expandedMaxZ;
        if (vel.z < 0) vel.z = 0;
        this.wallNormal.set(0, 0, 1);
        wallHit = true;
      }

      // Auto wall-run / wall-climb when pressing forward against a tall building!
      if (wallHit && this.isSwinging) {
        this.wallHitDuringSwing = true;
        // Gently push away from the facade so limbs never clip inside while gliding past
        pos.x += this.wallNormal.x * 0.24;
        pos.z += this.wallNormal.z * 0.24;
        vel.x += this.wallNormal.x * 4.5;
        vel.z += this.wallNormal.z * 4.5;
      } else if (wallHit && box.maxY > 6 && !this.isSwinging && (this.keys.has('KeyW') || this.keys.has('ArrowUp') || this.joystickVecY < -0.25)) {
        this.wallClimbing = true;
        vel.y = Math.max(vel.y, this.sprintActive ? 11.5 : 8.5);
        this.heroYaw = Math.atan2(this.wallNormal.x, this.wallNormal.z);
      }
    }

    this.wasOnFloor = this.isOnFloor;
    this.isOnFloor = grounded;

    if (grounded) {
      this.wallClimbing = false;
      this.flipTimer = 0;
    }

    // Trigger soft land thud + dust ring + squash when touching down
    if (!this.wasOnFloor && this.isOnFloor) {
      this.landSquash = 1.0;
      this.vfx.spawnRing(this.heroPos, 2.4, 0.32, 'white');
      this.audio.playLand(0.6);
    }
  }

  private getGroundBelow(): number {
    let highest = 0.03;
    const x = this.heroPos.x;
    const z = this.heroPos.z;
    for (let i = 0; i < this.city.colliders.length; i++) {
      const box = this.city.colliders[i];
      if (x >= box.minX && x <= box.maxX && z >= box.minZ && z <= box.maxZ && box.maxY <= this.heroPos.y + 0.1) {
        if (box.maxY + 0.03 > highest) highest = box.maxY + 0.03;
      }
    }
    return highest;
  }

  private updatePhysics(delta: number): void {
    // Regenerate energy & tick cooldowns
    this.energy = Math.min(MAX_ENERGY, this.energy + 7.5 * delta);
    this.dashCooldown = Math.max(0, this.dashCooldown - delta);
    this.slamCooldown = Math.max(0, this.slamCooldown - delta);
    this.hitFlash = Math.max(0, this.hitFlash - delta * 2.5);
    this.hurtInvuln = Math.max(0, this.hurtInvuln - delta);
    this.landSquash = Math.max(0, this.landSquash - delta * 4.5);
    this.flipTimer = Math.max(0, this.flipTimer - delta);
    this.wallClimbing = false;
    this.cameraShake = Math.max(0, this.cameraShake - delta * 2.2);

    if (this.comboResetTimer > 0) {
      this.comboResetTimer -= delta;
      if (this.comboResetTimer <= 0) this.combo = 0;
    }

    // Active Web Dash strike hit check
    if (this.dashTimer > 0) {
      this.dashTimer -= delta;
      for (const e of this.population.entities) {
        if (!e.alive || e.kind !== 'enemy') continue;
        const dist = Math.hypot(e.pos.x - this.heroPos.x, e.pos.z - this.heroPos.z);
        if (dist < 2.8 && Math.abs(e.pos.y - this.heroPos.y) < 3.0) {
          this.dashTimer = 0;
          this.hasDashTargetWeb = false;
          this.targetWebLine.visible = false;
          _knock.copy(this.dashDir);
          const isKo = this.population.damageEnemy(e, 40, _knock, 13);
          this.registerHitFeedback(e.pos, 40, isKo);
          this.combo++;
          this.comboResetTimer = 3.2;
          break;
        }
      }
      if (this.dashTimer <= 0) {
        this.hasDashTargetWeb = false;
        this.targetWebLine.visible = false;
      }
    }

    // Passive HP recovery when out of danger
    if (this.hurtInvuln <= 0 && this.hp < MAX_HP) {
      this.hp = Math.min(MAX_HP, this.hp + 1.4 * delta);
    }

    // Movement input
    let ix = this.joystickVecX;
    let iy = this.joystickVecY;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) ix += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) ix -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) iy += 1;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) iy -= 1;

    const inputLen = Math.hypot(ix, iy);
    if (inputLen > 1) {
      ix /= inputLen;
      iy /= inputLen;
    }

    this.cameraPivot.rotation.set(this.cameraPitch, this.cameraYaw, 0);
    this.cameraPivot.updateMatrixWorld(true);

    _forward.set(-Math.sin(this.cameraYaw), 0, -Math.cos(this.cameraYaw)).normalize();
    _right.set(Math.cos(this.cameraYaw), 0, -Math.sin(this.cameraYaw)).normalize();

    _moveDir.set(0, 0, 0).addScaledVector(_right, ix).addScaledVector(_forward, -iy);
    const moveLen = _moveDir.length();
    if (moveLen > 0.05 && this.dashTimer <= 0) {
      _moveDir.divideScalar(moveLen);
      const baseSpeed = this.sprintActive ? SPRINT_SPEED : WALK_SPEED;
      const speedTarget = this.isSwinging ? SWING_SPEED * 0.78 : baseSpeed;
      const accel = this.isSwinging ? 15.0 : 28.0;
      this.heroVel.x = moveToward(this.heroVel.x, _moveDir.x * speedTarget, accel * delta);
      this.heroVel.z = moveToward(this.heroVel.z, _moveDir.z * speedTarget, accel * delta);
      const targetYaw = Math.atan2(-_moveDir.x, -_moveDir.z);
      this.heroYaw = lerpAngle(this.heroYaw, targetYaw, 12.0 * delta);
    } else if (!this.isSwinging && this.dashTimer <= 0) {
      this.heroVel.x = moveToward(this.heroVel.x, 0, (this.isOnFloor ? 18.0 : 3.2) * delta);
      this.heroVel.z = moveToward(this.heroVel.z, 0, (this.isOnFloor ? 18.0 : 3.2) * delta);
    }

    if (this.isSwinging && this.reeling) {
      this.swingLength = Math.max(MIN_SWING_LENGTH, this.swingLength - REEL_SPEED * delta);
      this.audio.playWebReel();
    }

    if (this.prevWebFadeTimer > 0) {
      this.prevWebFadeTimer = Math.max(0, this.prevWebFadeTimer - delta);
      this.prevWebMat.opacity = (this.prevWebFadeTimer / 0.34) * 0.78;
      if (this.prevWebFadeTimer <= 0) {
        this.prevWebLine.visible = false;
        this.prevAnchorDot.visible = false;
      }
    }

    if (this.isSwinging) {
      this.swingElapsed += delta;
      // Forward canyon glide thrust along view/input direction (NEVER yanking straight into a wall!)
      const glideDirX = moveLen > 0.05 ? _moveDir.x : _forward.x;
      const glideDirZ = moveLen > 0.05 ? _moveDir.z : _forward.z;
      const targetGlideSpeed = this.sprintActive ? SWING_SPEED * 1.12 : SWING_SPEED;
      this.heroVel.x = moveToward(this.heroVel.x, glideDirX * targetGlideSpeed, 18.0 * delta);
      this.heroVel.z = moveToward(this.heroVel.z, glideDirZ * targetGlideSpeed, 18.0 * delta);

      // Gentle arc lift near the bottom of each swing so you glide effortlessly above cars & streets
      const anchorHeightDiff = this.swingAnchor.y - this.heroPos.y;
      if (anchorHeightDiff > 6 && this.heroPos.y < 24) {
        this.heroVel.y += (anchorHeightDiff * 0.65 - this.heroVel.y * 0.35) * delta * 1.65;
      }
      this.heroVel.y -= GRAVITY * 0.42 * delta;

      // Keep hero facing travel direction smoothly
      const travelYaw = Math.atan2(-this.heroVel.x, -this.heroVel.z);
      this.heroYaw = lerpAngle(this.heroYaw, travelYaw, 9.0 * delta);
    } else if (this.dashTimer <= 0) {
      this.heroVel.y -= GRAVITY * delta;
    }

    const prevY = this.heroPos.y;
    this.heroPos.addScaledVector(this.heroVel, delta);

    if (this.isSwinging) {
      _radial.subVectors(this.heroPos, this.swingAnchor);
      const rLen = _radial.length();
      // Soft pendulum constraint keeps arc tight without slamming hero back toward the wall
      if (rLen > this.swingLength && rLen > 0.001) {
        _radial.divideScalar(rLen);
        this.heroPos.copy(this.swingAnchor).addScaledVector(_radial, this.swingLength);
        const outward = this.heroVel.dot(_radial);
        if (outward > 0) {
          this.heroVel.addScaledVector(_radial, -outward * 0.65);
        }
      }

      // Check if we passed the anchor, got too close, grazed a wall, or held one side long enough ->
      // AUTO-TRANSFER web seamlessly to the OPPOSITE side building ahead across the city!
      const passedDist =
        (this.heroPos.x - this.swingAnchor.x) * _forward.x +
        (this.heroPos.z - this.swingAnchor.z) * _forward.z;
      const distToAnchor = this.heroPos.distanceTo(this.swingAnchor);
      const shouldTransfer =
        (this.swingElapsed > 0.42 && passedDist > 3.5) ||
        (this.swingElapsed > 0.35 && distToAnchor < 6.0) ||
        (this.wallHitDuringSwing && this.swingElapsed > 0.28) ||
        this.swingElapsed > 1.35;

      if (shouldTransfer) {
        this.reanchorSwingOpposite();
      }
    }

    this.resolveCollisions(prevY);

    // Update audio wind loop during swings/fast motion
    const spd = this.heroVel.length();
    this.audio.updateSwingWhoosh(this.isSwinging || (!this.isOnFloor && spd > 10), spd);

    // Dynamic FOV boost for juicy speed sensation
    this.targetFov = this.dashTimer > 0 ? 88 : this.isSwinging && spd > 12 ? 83 : this.sprintActive && spd > 8 ? 79 : 75;
    if (Math.abs(this.camera.fov - this.targetFov) > 0.05) {
      this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, this.targetFov, 1 - Math.exp(-8 * delta));
      this.camera.updateProjectionMatrix();
    }

    // Position hero visual & light target using active weather sun angle
    this.hero.root.position.copy(this.heroPos);
    this.hero.root.rotation.y = this.heroYaw;
    this.keyLight.position.copy(this.heroPos).add(this.curKeyOffset);
    this.keyLight.target.position.copy(this.heroPos);

    // Grounded contact shadow
    const groundY = this.getGroundBelow();
    const heightAbove = Math.max(0, this.heroPos.y - groundY);
    this.hero.contactShadow.position.set(this.heroPos.x, groundY, this.heroPos.z);
    const sScale = THREE.MathUtils.clamp(1 + heightAbove * 0.08, 1, 2.2);
    this.hero.contactShadow.scale.set(sScale, sScale, 1);
    (this.hero.contactShadow.material as THREE.MeshBasicMaterial).opacity = THREE.MathUtils.clamp(
      0.62 - heightAbove * 0.06,
      0.08,
      0.62
    );

    // Smooth camera pivot follow + subtle micro shake
    _vecA.set(this.heroPos.x, this.heroPos.y + 1.45, this.heroPos.z);
    this.cameraPivot.position.lerp(_vecA, 1 - Math.exp(-16 * delta));
    this.cameraPivot.updateMatrixWorld(true);

    const shakeX = this.cameraShake > 0 ? (Math.random() - 0.5) * this.cameraShake * 0.45 : 0;
    const shakeY = this.cameraShake > 0 ? (Math.random() - 0.5) * this.cameraShake * 0.45 : 0;
    this.camera.position.set(shakeX, 1.0 + shakeY, 6.5);
    this.cameraPivot.updateMatrixWorld(true);
    this.camera.getWorldPosition(_vecB);
    if (_vecB.y < 0.6) {
      this.camera.position.y += 0.6 - _vecB.y;
    }

    // Update hero wrist power ring glow
    const powerGlow = this.dashTimer > 0 || this.slamTimer > 0 ? 0.95 : this.isSwinging ? 0.4 : 0;
    this.hero.powerRingMat.opacity = THREE.MathUtils.lerp(
      this.hero.powerRingMat.opacity,
      powerGlow,
      1 - Math.exp(-12 * delta)
    );

    this.updateHeroAnimation(delta, moveLen);

    // Update taut web line mesh (main swing strand bound to matching LEFT/RIGHT hand!)
    this.hero.root.updateMatrixWorld(true);
    if (this.isSwinging) {
      const activeHand = this.swingSide === -1 ? this.hero.leftHandWorldAnchor : this.hero.handWorldAnchor;
      activeHand.getWorldPosition(_handPos);
      _vecC.subVectors(this.swingAnchor, _handPos);
      const webLen = _vecC.length();
      if (webLen > 0.05) {
        _midPos.addVectors(_handPos, this.swingAnchor).multiplyScalar(0.5);
        this.webLine.position.copy(_midPos);
        this.webLine.scale.set(1, webLen, 1);
        _vecC.divideScalar(webLen);
        _quat.setFromUnitVectors(_upAxis, _vecC);
        this.webLine.quaternion.copy(_quat);
        this.webLine.visible = true;
      }
    }

    // Ghost retracting web line on opposite hand during seamless Left <-> Right city transfer!
    if (this.prevWebFadeTimer > 0) {
      const prevHand = this.prevSwingSide === -1 ? this.hero.leftHandWorldAnchor : this.hero.handWorldAnchor;
      prevHand.getWorldPosition(_handPos);
      _vecC.subVectors(this.prevSwingAnchor, _handPos);
      const pLen = _vecC.length();
      if (pLen > 0.05) {
        _midPos.addVectors(_handPos, this.prevSwingAnchor).multiplyScalar(0.5);
        this.prevWebLine.position.copy(_midPos);
        this.prevWebLine.scale.set(0.75, pLen, 0.75);
        _vecC.divideScalar(pLen);
        _quat.setFromUnitVectors(_upAxis, _vecC);
        this.prevWebLine.quaternion.copy(_quat);
        this.prevWebLine.visible = true;
      }
    }

    // Secondary target web strand during SERBU Web-Strike / Yank
    if (this.hasDashTargetWeb && this.dashTimer > 0) {
      this.hero.leftHandWorldAnchor.getWorldPosition(_handPos);
      _vecC.subVectors(this.dashTargetPos, _handPos);
      const tLen = _vecC.length();
      if (tLen > 0.05) {
        _midPos.addVectors(_handPos, this.dashTargetPos).multiplyScalar(0.5);
        this.targetWebLine.position.copy(_midPos);
        this.targetWebLine.scale.set(1, tLen, 1);
        _vecC.divideScalar(tLen);
        _quat.setFromUnitVectors(_upAxis, _vecC);
        this.targetWebLine.quaternion.copy(_quat);
        this.targetWebLine.visible = true;
      }
    }
  }

  private updateHeroAnimation(delta: number, moveInputLen: number): void {
    this.animTime += delta;
    const hSpeed = Math.hypot(this.heroVel.x, this.heroVel.z);

    // Compute smooth lateral turning bank so swinging/running never feels stiff
    let yawDelta = this.heroYaw - this.prevHeroYaw;
    if (yawDelta > Math.PI) yawDelta -= Math.PI * 2;
    if (yawDelta < -Math.PI) yawDelta += Math.PI * 2;
    this.prevHeroYaw = this.heroYaw;
    const targetBank = THREE.MathUtils.clamp((yawDelta / Math.max(0.008, delta)) * 0.11, -0.46, 0.46);
    this.yawBankSmooth = THREE.MathUtils.lerp(this.yawBankSmooth, targetBank, 1 - Math.exp(-8.5 * delta));

    // Gentle procedural wind/breathing micro-motion layered onto EVERY pose ("biar gak kaku")
    const sway = Math.sin(this.animTime * 3.1) * 0.04;
    const airFlutter = (!this.isOnFloor || this.isSwinging) ? Math.sin(this.animTime * 8.5) * 0.055 : 0;

    let extraFlipPitch = 0;
    let extraSpinYaw = 0;
    const tPose = this.targetPose;

    // 1. Highest priority: Active Combat / Power Skills
    if (this.slamTimer > 0) {
      this.slamTimer -= delta;
      Object.assign(tPose, POSE_PRESETS.slam_impact);
      this.activePoseKey = 'slam_impact';
    } else if (this.dashTimer > 0) {
      Object.assign(tPose, POSE_PRESETS.air_web_zip);
      tPose.armLPitch += airFlutter;
      tPose.armRPitch -= airFlutter;
      this.activePoseKey = 'air_web_zip';
    } else if (this.isPunching) {
      this.punchTimer += delta;
      const dur = 0.34;
      const t = Math.min(1, this.punchTimer / dur);
      const strike = Math.sin(t * Math.PI);

      if (!this.punchHitApplied && this.punchTimer >= 0.09) {
        this.punchHitApplied = true;
        this.applyMeleeHitCheck();
      }

      Object.assign(tPose, POSE_PRESETS.idle);
      if (this.comboStep === 0) {
        // Right jab with bent left guard elbow (TRUE Rx signs: +arm=fwd, +elbow=bend fwd, -knee=bend back)
        tPose.hipsYaw = -strike * 0.32;
        tPose.spineYaw = -strike * 0.38;
        tPose.spinePitch = -strike * 0.2;
        tPose.armRPitch = strike * 1.92;
        tPose.elbowRPitch = 0.14 + (1 - strike) * 1.05;
        tPose.armLPitch = 0.78;
        tPose.elbowLPitch = 1.32;
        tPose.legLPitch = 0.36;
        tPose.kneeLPitch = -0.45;
        tPose.legRPitch = -0.32;
        tPose.kneeRPitch = -0.26;
        this.activePoseKey = 'combat_jab';
      } else if (this.comboStep === 1) {
        // Left cross hook with hips & spine twist
        tPose.hipsYaw = strike * 0.38;
        tPose.spineYaw = strike * 0.46;
        tPose.spinePitch = -strike * 0.24;
        tPose.armLPitch = strike * 2.02;
        tPose.elbowLPitch = 0.18 + (1 - strike) * 1.1;
        tPose.armRPitch = 0.84;
        tPose.elbowRPitch = 1.35;
        tPose.legLPitch = -0.28;
        tPose.kneeLPitch = -0.32;
        tPose.legRPitch = 0.38;
        tPose.kneeRPitch = -0.48;
        this.activePoseKey = 'combat_cross';
      } else {
        // Spinning roundhouse kick!
        extraSpinYaw = t * Math.PI * 2;
        tPose.hipsPitch = strike * 0.2;
        tPose.spinePitch = strike * 0.12;
        tPose.legRPitch = strike * 1.82;
        tPose.kneeRPitch = -0.18;
        tPose.legLPitch = -0.28;
        tPose.kneeLPitch = -0.42;
        tPose.armLPitch = 0.82;
        tPose.elbowLPitch = 1.08;
        tPose.armRPitch = -0.52;
        tPose.elbowRPitch = 0.88;
        this.activePoseKey = 'combat_kick';
      }

      if (this.punchTimer >= dur) {
        this.isPunching = false;
      }
    } else if (this.poseOverride !== 'auto') {
      // 2. Manual Preset Pose / Mid-Air Mix Mode selected by user!
      Object.assign(tPose, POSE_PRESETS[this.poseOverride] ?? POSE_PRESETS.swing_crouch);
      this.activePoseKey = this.poseOverride;
      tPose.hipsY += Math.sin(this.animTime * 2.8) * 0.04;
      tPose.spinePitch -= sway * 0.65;
      tPose.armLRoll -= Math.abs(sway) * 0.5;
      tPose.kneeLPitch += airFlutter * 0.8;
      tPose.kneeRPitch -= airFlutter * 0.8;
      tPose.hipsRoll += this.yawBankSmooth * 0.85;
      if (this.poseOverride === 'air_flip') {
        extraFlipPitch = -((this.animTime * 5.2) % (Math.PI * 2));
      } else if (this.poseOverride === 'wall_run') {
        const crawl = this.animTime * 11.5;
        tPose.armLPitch = 2.08 + Math.sin(crawl) * 0.58;
        tPose.armRPitch = 2.08 - Math.sin(crawl) * 0.58;
        tPose.legLPitch = 0.92 - Math.sin(crawl) * 0.52;
        tPose.legRPitch = 0.92 + Math.sin(crawl) * 0.52;
        tPose.kneeLPitch = -1.22 + Math.sin(crawl) * 0.35;
        tPose.kneeRPitch = -1.22 - Math.sin(crawl) * 0.35;
      }
    } else if (this.wallClimbing) {
      // 3. Auto Mix: Skyscraper Wall-Run / Crawl
      const crawl = this.animTime * 13.0;
      Object.assign(tPose, POSE_PRESETS.wall_run);
      tPose.armRPitch = 2.12 - Math.sin(crawl) * 0.62;
      tPose.armLPitch = 2.12 + Math.sin(crawl) * 0.62;
      tPose.elbowRPitch = 0.55 + Math.cos(crawl) * 0.42;
      tPose.elbowLPitch = 0.55 - Math.cos(crawl) * 0.42;
      tPose.legRPitch = 0.88 + Math.sin(crawl) * 0.52;
      tPose.legLPitch = 0.88 - Math.sin(crawl) * 0.52;
      tPose.kneeRPitch = -1.15 + Math.sin(crawl) * 0.35;
      tPose.kneeLPitch = -1.15 - Math.sin(crawl) * 0.35;
      this.activePoseKey = 'wall_run';
    } else if (this.flipTimer > 0) {
      // 4. Auto Mix: Mid-air somersault front-flip!
      const spinProgress = 1 - this.flipTimer / 0.62;
      Object.assign(tPose, POSE_PRESETS.air_flip);
      extraFlipPitch = -spinProgress * Math.PI * 2;
      this.activePoseKey = 'air_flip';
    } else if (this.isSwinging) {
      // 5. Auto Mix: Seamless multi-pose web-swinging phase blend!
      if (Math.abs(this.joystickVecX) > 0.45 || Math.abs(this.yawBankSmooth) > 0.14) {
        Object.assign(tPose, POSE_PRESETS.swing_side);
        this.activePoseKey = 'swing_side';
      } else if (this.heroVel.y < -1.2 && this.swingVariant === 1) {
        Object.assign(tPose, POSE_PRESETS.swing_dive);
        this.activePoseKey = 'swing_dive';
      } else if (this.heroVel.y < 0.8 && this.swingVariant === 2) {
        Object.assign(tPose, POSE_PRESETS.air_star);
        tPose.armRPitch = 2.55;
        tPose.elbowRPitch = 0.18;
        this.activePoseKey = 'swing_side';
      } else {
        Object.assign(tPose, POSE_PRESETS.swing_crouch);
        this.activePoseKey = 'swing_crouch';
      }
      // Mirror raised swing arm seamlessly when anchored on the LEFT side of the street!
      if (this.swingSide === -1) {
        const tmpP = tPose.armLPitch;
        const tmpR = tPose.armLRoll;
        const tmpE = tPose.elbowLPitch;
        tPose.armLPitch = tPose.armRPitch;
        tPose.armLRoll = -tPose.armRRoll;
        tPose.elbowLPitch = tPose.elbowRPitch;
        tPose.armRPitch = tmpP;
        tPose.armRRoll = -tmpR;
        tPose.elbowRPitch = tmpE;
        tPose.hipsRoll = -tPose.hipsRoll;
        tPose.hipsYaw = -tPose.hipsYaw;
        tPose.spineYaw = -tPose.spineYaw;
      }
      // Secondary fluidity: banking roll + leg breeze flutter + spine anticipation
      tPose.hipsRoll += this.yawBankSmooth;
      tPose.kneeLPitch += airFlutter * 1.1;
      tPose.kneeRPitch -= airFlutter * 1.1;
      if (this.swingSide === -1) tPose.armRPitch += airFlutter * 0.8;
      else tPose.armLPitch += airFlutter * 0.8;
      tPose.headYaw = THREE.MathUtils.clamp(-this.yawBankSmooth * 0.9, -0.45, 0.45);
    } else if (!this.isOnFloor) {
      // 6. Auto Mix: Mid-air soaring heroic pose vs vault/jump
      if (this.heroPos.y > 7.5 && this.heroVel.y < 1.5) {
        Object.assign(tPose, POSE_PRESETS.air_star);
        this.activePoseKey = 'air_star';
      } else {
        Object.assign(tPose, POSE_PRESETS.air_vault);
        this.activePoseKey = 'air_vault';
      }
      tPose.hipsRoll += this.yawBankSmooth * 0.7;
      tPose.armLRoll -= airFlutter * 0.8;
      tPose.kneeLPitch += airFlutter;
      tPose.kneeRPitch -= airFlutter * 0.9;
    } else if (moveInputLen > 0.05 || hSpeed > 0.55) {
      // 7. Auto Mix: Anatomically TRUE forward Run / Sprint stride!
      // - Negative hipsPitch/spinePitch leans torso FORWARD (-Z)
      // - Positive headPitch looks UP to keep eyes forward on the street
      // - Positive legPitch/armPitch swings limb FORWARD (-Z)
      // - Negative kneePitch bends knee BACKWARD (+Z), tightest on recovery swing (cos > 0)
      // - Positive elbowPitch bends elbow FORWARD (-Z), pumping tighter on forward arm swing
      const sprintMul = this.sprintActive ? 1.4 : 1.0;
      const stride = this.animTime * (11.2 * sprintMul);
      const amp = Math.min(1, hSpeed / WALK_SPEED) * (this.sprintActive ? 1.02 : 0.82);
      const s = Math.sin(stride);
      const c = Math.cos(stride);

      tPose.hipsY = Math.abs(s) * (this.sprintActive ? 0.08 : 0.05) - 0.035;
      tPose.hipsPitch = this.sprintActive ? -0.26 : -0.12;
      tPose.hipsRoll = this.yawBankSmooth * 0.55 + c * 0.035;
      tPose.hipsYaw = -s * 0.1;
      tPose.spinePitch = this.sprintActive ? -0.16 : -0.07;
      tPose.spineYaw = s * 0.15;
      tPose.headPitch = this.sprintActive ? 0.34 : 0.16;
      tPose.headYaw = -s * 0.08;

      tPose.legLPitch = s * amp;
      tPose.kneeLPitch = -Math.max(0.14, 0.22 + (c * 0.5 + 0.5) * 1.18 * amp);
      tPose.ankleLPitch = -c * 0.36 * amp;
      tPose.legLRoll = -0.05;
      tPose.legRPitch = -s * amp;
      tPose.kneeRPitch = -Math.max(0.14, 0.22 + (-c * 0.5 + 0.5) * 1.18 * amp);
      tPose.ankleRPitch = c * 0.36 * amp;
      tPose.legRRoll = 0.05;

      tPose.armLPitch = -s * amp * 0.88;
      tPose.elbowLPitch = 0.72 + Math.max(0, -s) * 0.72 * amp;
      tPose.armLRoll = -0.16;
      tPose.armRPitch = s * amp * 0.88;
      tPose.elbowRPitch = 0.72 + Math.max(0, s) * 0.72 * amp;
      tPose.armRRoll = 0.16;

      this.activePoseKey = this.sprintActive ? 'sprint' : 'run';
    } else if (this.heroPos.y > 7.5) {
      // 8. Auto Mix: Crouched Rooftop Spider-Perch idle
      Object.assign(tPose, POSE_PRESETS.perch);
      tPose.hipsY += Math.sin(this.animTime * 2.2) * 0.025;
      tPose.headYaw = Math.sin(this.animTime * 0.9) * 0.28;
      this.activePoseKey = 'perch';
    } else {
      // 9. Auto Mix: Alive Idle breathing stance
      Object.assign(tPose, POSE_PRESETS.idle);
      const breathe = Math.sin(this.animTime * 2.2);
      tPose.hipsY = breathe * 0.018;
      tPose.spinePitch = -0.04 - breathe * 0.025;
      tPose.armLRoll = -0.14 - breathe * 0.025;
      tPose.armRRoll = 0.14 + breathe * 0.025;
      tPose.headYaw = Math.sin(this.animTime * 0.7) * 0.14;
      this.activePoseKey = 'idle';
    }

    // 2nd-order Spring-Damper physics mixer: smooth organic whip, weight & follow-through!
    const stiffness = this.isPunching ? 260 : this.isSwinging ? 120 : 145;
    const damping = this.isPunching ? 22 : this.isSwinging ? 15.5 : 18.0;
    springJointState(this.currentPose, this.poseVel, tPose, delta, stiffness, damping);
    applyJointStateToRig(this.hero, this.currentPose, extraFlipPitch, extraSpinYaw, this.landSquash);

    // Real-time 3D Web-Arm Aiming IK: active web-holding shoulder ALWAYS aims dead-on at swingAnchor!
    // Eliminates the web line ever passing through or behind the hero's head!
    if (this.isSwinging) {
      this.hero.spine.updateMatrixWorld(true);
      const activeShoulder = this.swingSide === -1 ? this.hero.leftArmPivot : this.hero.rightArmPivot;
      const activeElbow = this.swingSide === -1 ? this.hero.leftElbowPivot : this.hero.rightElbowPivot;
      activeShoulder.getWorldPosition(_handPos);
      _vecC.subVectors(this.swingAnchor, _handPos);
      if (_vecC.lengthSq() > 0.04) {
        _vecC.normalize();
        this.hero.spine.getWorldQuaternion(_quat).invert();
        _vecC.applyQuaternion(_quat).normalize();
        const aimRoll = Math.asin(THREE.MathUtils.clamp(_vecC.x, -0.98, 0.98));
        const aimPitch = Math.atan2(-_vecC.z, -_vecC.y);
        activeShoulder.rotation.order = 'XYZ';
        activeShoulder.rotation.set(aimPitch, 0, aimRoll);
        activeElbow.rotation.set(0.12, 0, 0);
      }
    }
  }

  private emitHud(force = false): void {
    const now = performance.now();
    if (!force && now - this.lastHudEmit < 75) return;
    this.lastHudEmit = now;

    if (this.started && now - this.lastCanSwingCheck > 150) {
      this.lastCanSwingCheck = now;
      this.canSwingCached = this.isSwinging || this.findBestSwingAnchor() !== null;
    }

    const sel = this.population.getEntityById(this.selectedEntityId);
    let selectedInfo: EntityInfo | null = null;
    if (sel && sel.alive) {
      selectedInfo = {
        id: sel.id,
        name: sel.name,
        role: sel.role,
        kind: sel.kind,
        hp: Math.round(sel.hp),
        maxHp: sel.maxHp,
        distance: Math.round(this.heroPos.distanceTo(sel.pos)),
        status: sel.status,
      };
      this.vfx.updateSelectionRing(sel.pos, sel.kind === 'car' ? 2.4 : 1.0, sel.kind);
    } else {
      this.vfx.updateSelectionRing(null, 1, 'npc');
    }

    // Project active floating combat texts into screen coordinates
    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;
    const projectedTexts: FloatingDamage[] = [];
    for (const ft of this.floatingTexts) {
      _proj.copy(ft.worldPos).project(this.camera);
      if (_proj.z < 1) {
        projectedTexts.push({
          id: ft.id,
          text: ft.text,
          x: (_proj.x * 0.5 + 0.5) * width,
          y: (-_proj.y * 0.5 + 0.5) * height,
          color: ft.color,
          alpha: Math.max(0, ft.life / ft.maxLife),
        });
      }
    }

    // Project closest 2 active enemies as crisp red triangle distance markers (▲ 45 m)
    const threatMarkers: ThreatMarker[] = [];
    if (this.started) {
      const activeEnemies = this.population.entities
        .filter((e) => e.alive && e.kind === 'enemy')
        .map((e) => ({ e, dist: this.heroPos.distanceTo(e.pos) }))
        .sort((a, b) => a.dist - b.dist)
        .slice(0, 2);

      for (const item of activeEnemies) {
        if (item.dist < 5.5) continue; // Don't clutter screen during close combat
        _proj.set(item.e.pos.x, item.e.pos.y + 2.8, item.e.pos.z).project(this.camera);
        if (_proj.z < 1) {
          const sx = THREE.MathUtils.clamp((_proj.x * 0.5 + 0.5) * width, 48, width - 48);
          const sy = THREE.MathUtils.clamp((-_proj.y * 0.5 + 0.5) * height, 84, height - 120);
          threatMarkers.push({
            id: item.e.id,
            x: sx,
            y: sy,
            distance: Math.round(item.dist),
            name: item.e.name,
          });
        }
      }
    }

    const counts = this.population.getCounts();

    this.onHudUpdate({
      isSwinging: this.isSwinging,
      canSwing: this.canSwingCached,
      joystickX: this.joystickVecX,
      joystickY: this.joystickVecY,
      joystickActive: this.joystickTouchId !== null,
      joystickOriginX: this.joystickOriginX,
      joystickOriginY: this.joystickOriginY,
      speed: Math.round(this.heroVel.length() * 3.6),
      altitude: Math.max(0, Math.round(this.heroPos.y)),
      hp: Math.round(this.hp),
      maxHp: MAX_HP,
      energy: Math.round(this.energy),
      maxEnergy: MAX_ENERGY,
      combo: this.combo,
      score: this.score,
      koCount: this.koCount,
      enemiesActive: counts.enemiesActive,
      npcCount: counts.npcCount,
      carCount: counts.carCount,
      muted: this.audio.isMuted(),
      audioUnlocked: this.audio.isUnlocked(),
      sprintActive: this.sprintActive,
      dashCooldown: this.dashCooldown,
      dashMaxCooldown: DASH_COOLDOWN,
      slamCooldown: this.slamCooldown,
      slamMaxCooldown: SLAM_COOLDOWN,
      hitFlash: this.hitFlash,
      selectedEntity: selectedInfo,
      minimapBlips: this.population.getBlips(),
      heroX: this.heroPos.x,
      heroZ: this.heroPos.z,
      heroYaw: this.heroYaw,
      floatingTexts: projectedTexts,
      threatMarkers,
      wallClimbing: this.wallClimbing,
      isFlipping: this.flipTimer > 0,
      poseOverride: this.poseOverride,
      activePoseLabel: POSE_LABELS[this.activePoseKey] ?? this.activePoseKey.toUpperCase(),
      suitId: this.hero.getSuit(),
      swingSide: this.isSwinging ? this.swingSide : 0,
      weather: this.weather.getMode(),
    });
  }

  private scheduleNextFrame(): void {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      const gl = this.renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (this.disposed) return;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          this.frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          this.frameId = window.setTimeout(() => this.tick(), 80);
        }
      };
      this.frameId = window.setTimeout(poll, 5);
    } else {
      this.frameId = requestAnimationFrame(() => this.tick());
    }
  }

  private tick(): void {
    if (this.disposed) return;
    const now = performance.now();
    const delta = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
    this.lastTime = now;

    // Update living city NPCs, enemies, and cars even on menu backdrop!
    this.camera.getWorldPosition(_camOrigin);
    this.population.update(delta, this.heroPos, _camOrigin, this.started, (dmg) => {
      if (this.hurtInvuln <= 0 && this.dashTimer <= 0) {
        this.hp = Math.max(5, this.hp - dmg);
        this.hitFlash = 0.85;
        this.hurtInvuln = 0.7;
        this.cameraShake = Math.max(this.cameraShake, 0.25);
        this.audio.playPlayerHurt();
      }
    });

    // Update VFX & floating damage numbers
    this.vfx.update(delta);
    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      const ft = this.floatingTexts[i];
      ft.life -= delta;
      ft.worldPos.y += 1.6 * delta;
      if (ft.life <= 0) this.floatingTexts.splice(i, 1);
    }

    // Smooth atmospheric weather transitions (sky, fog, lighting, rain, distant lightning)
    const preset = WEATHER_PRESETS[this.weather.getMode()];
    const wLerp = 1 - Math.exp(-2.8 * delta);
    this.skyColor.lerp(preset.skyColor, wLerp);
    this.fog.color.copy(this.skyColor);
    this.fog.near = THREE.MathUtils.lerp(this.fog.near, preset.fogNear, wLerp);
    this.fog.far = THREE.MathUtils.lerp(this.fog.far, preset.fogFar, wLerp);

    this.curKeyOffset.lerp(preset.keyOffset, wLerp);
    this.keyLight.color.lerp(preset.keyColor, wLerp);
    const flash = this.weather.getLightningFlash();
    this.keyLight.intensity = THREE.MathUtils.lerp(this.keyLight.intensity, preset.keyIntensity, wLerp) + flash * 3.8;
    this.hemiLight.color.lerp(preset.hemiSky, wLerp);
    this.hemiLight.groundColor.lerp(preset.hemiGround, wLerp);
    this.hemiLight.intensity = THREE.MathUtils.lerp(this.hemiLight.intensity, preset.hemiIntensity, wLerp) + flash * 1.4;
    this.rimLight.color.lerp(preset.rimColor, wLerp);
    this.rimLight.intensity = THREE.MathUtils.lerp(this.rimLight.intensity, preset.rimIntensity, wLerp);
    this.renderer.toneMappingExposure = THREE.MathUtils.lerp(this.renderer.toneMappingExposure, preset.exposure, wLerp);
    this.audio.updateRainAmbience(preset.hasRain);

    this.weather.update(delta, this.started ? this.heroPos : this.cameraPivot.position, () => {
      this.audio.playThunder();
    });
    if (!this.started) {
      this.keyLight.position.copy(this.curKeyOffset);
      this.keyLight.target.position.set(0, 0, 0);
    }

    if (this.started) {
      this.updatePhysics(delta);
      this.emitHud(false);
    } else {
      this.updateMenuCamera(delta);
    }

    this.renderer.render(this.scene, this.camera);
    this.scheduleNextFrame();
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);

    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    this.renderer.domElement.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    window.removeEventListener('pointercancel', this.onPointerUp);

    this.audio.dispose();
    this.weather.dispose();
    this.vfx.dispose();
    this.population.dispose();
    this.webGeo.dispose();
    this.webMat.dispose();
    this.prevWebMat.dispose();
    this.anchorDotGeo.dispose();
    this.anchorDotMat.dispose();
    this.hero.dispose();
    this.city.dispose();
    this.textures.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
