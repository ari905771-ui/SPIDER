import * as THREE from 'three';
import type { EntityInfo, EntityKind, MinimapBlip } from './types';

export interface WorldEntity {
  id: string;
  name: string;
  role: EntityInfo['role'];
  kind: EntityKind;
  group: THREE.Group;
  leftArm?: THREE.Group;
  rightArm?: THREE.Group;
  leftLeg?: THREE.Group;
  rightLeg?: THREE.Group;
  hpBarFill?: THREE.Mesh;
  hpBarGroup?: THREE.Group;
  bodyMat?: THREE.MeshStandardMaterial;
  baseColor?: number;

  pos: THREE.Vector3;
  vel: THREE.Vector3;
  yaw: number;
  speed: number;
  hp: number;
  maxHp: number;
  alive: boolean;
  respawnTimer: number;
  hitFlashTimer: number;
  staggerTimer: number;
  attackCooldown: number;
  animPhase: number;
  status: string;

  // Patrol / lane config
  patrolAxis: 'x' | 'z';
  patrolCoord: number; // Fixed coordinate on perpendicular axis
  patrolMin: number;
  patrolMax: number;
  patrolDir: 1 | -1;
}

const CITIZEN_NAMES = [
  'Budi Santoso', 'Rina Wijaya', 'Andi Pratama', 'Sari Dewi', 'Rizky Hidayat',
  'Maya Putri', 'Fajar Nugroho', 'Lina Kusuma', 'Doni Saputra', 'Tia Lestari',
  'Arif Rahman', 'Nia Kartika', 'Hendra Gunawan', 'Wulan Sari',
];

const ENEMY_NAMES = [
  'Preman Bayangan', 'Bandit Kota', 'Penjahat Neon', 'Pencuri Jalanan',
  'Geng Besi', 'Perampok Malam', 'Pengacau Pusat', 'Penyerang Gelap',
];

const CAR_NAMES = [
  'Sedan Biru', 'Taksi Kuning', 'Mobil Patroli', 'SUV Merah', 'Coupe Perak',
  'Van Putih', 'Sport Oranye', 'Hatchback Hijau', 'Sedan Gelap', 'Taksi Kota',
];

function tagHierarchy(root: THREE.Object3D, entityId: string): void {
  root.traverse((obj) => {
    obj.userData.entityId = entityId;
  });
}

function buildHumanoidMesh(
  shirtHex: number,
  pantsHex: number,
  skinHex: number,
  isEnemy: boolean,
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T,
  trackMat: <T extends THREE.Material>(m: T) => T
) {
  const group = new THREE.Group();

  const shirtMat = trackMat(new THREE.MeshStandardMaterial({ color: shirtHex, roughness: 0.68, metalness: isEnemy ? 0.22 : 0.04 }));
  const pantsMat = trackMat(new THREE.MeshStandardMaterial({ color: pantsHex, roughness: 0.78, metalness: 0.05 }));
  const skinMat = trackMat(new THREE.MeshStandardMaterial({ color: skinHex, roughness: 0.6, metalness: 0.02 }));
  const shoeMat = trackMat(new THREE.MeshStandardMaterial({ color: isEnemy ? 0x12151d : 0x222833, roughness: 0.72 }));

  // Smooth rounded athletic pelvis & torso (ZERO boxy cubes!)
  const pelvis = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.19, 12, 10)), pantsMat);
  pelvis.scale.set(1.06, 0.72, 0.76);
  pelvis.position.y = 0.88;
  pelvis.castShadow = true;
  group.add(pelvis);

  const torso = new THREE.Mesh(trackGeo(new THREE.CapsuleGeometry(0.2, 0.34, 8, 12)), shirtMat);
  torso.scale.set(1.08, 1.0, 0.72);
  torso.position.y = 1.2;
  torso.castShadow = true;
  group.add(torso);

  const neck = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.068, 0.082, 0.14, 10)), skinMat);
  neck.position.y = 1.5;
  group.add(neck);

  const head = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.155, 16, 12)), skinMat);
  head.scale.set(0.94, 1.08, 0.98);
  head.position.y = 1.66;
  head.castShadow = true;
  group.add(head);

  if (isEnemy) {
    // Sleek rounded tactical helmet/hood + curved glowing amber visor
    const hoodMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x1d1826, roughness: 0.52, metalness: 0.25 }));
    const hood = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.172, 16, 12)), hoodMat);
    hood.scale.set(1.0, 1.06, 1.02);
    hood.position.set(0, 1.7, 0.015);
    group.add(hood);

    const visorMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xff5e3a }));
    const visor = new THREE.Mesh(trackGeo(new THREE.CapsuleGeometry(0.032, 0.14, 6, 8)), visorMat);
    visor.rotation.z = Math.PI / 2;
    visor.scale.set(1.0, 1.0, 0.75);
    visor.position.set(0, 1.67, -0.145);
    group.add(visor);
  } else {
    // Rounded casual hair cap so citizens look friendly & organic
    const hairColors = [0x1c1917, 0x3b2f2f, 0x2c221e, 0x4a3525];
    const hairMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: hairColors[shirtHex % hairColors.length],
        roughness: 0.85,
      })
    );
    const hair = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.16, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.58)), hairMat);
    hair.position.set(0, 1.685, 0.01);
    group.add(hair);
  }

  const makeArm = (side: -1 | 1) => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.28, 1.42, 0);
    const shoulder = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.082, 10, 8)), shirtMat);
    pivot.add(shoulder);

    const arm = new THREE.Mesh(trackGeo(new THREE.CapsuleGeometry(0.062, 0.36, 6, 10)), shirtMat);
    arm.position.y = -0.22;
    arm.castShadow = true;
    pivot.add(arm);

    const hand = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.052, 8, 8)), skinMat);
    hand.position.y = -0.45;
    pivot.add(hand);

    group.add(pivot);
    return pivot;
  };

  const makeLeg = (side: -1 | 1) => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.115, 0.84, 0);
    const hip = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.086, 10, 8)), pantsMat);
    pivot.add(hip);

    const leg = new THREE.Mesh(trackGeo(new THREE.CapsuleGeometry(0.072, 0.62, 6, 10)), pantsMat);
    leg.position.y = -0.38;
    leg.castShadow = true;
    pivot.add(leg);

    const shoe = new THREE.Mesh(trackGeo(new THREE.CapsuleGeometry(0.058, 0.12, 6, 8)), shoeMat);
    shoe.rotation.x = Math.PI / 2;
    shoe.scale.set(1.0, 1.0, 0.78);
    shoe.position.set(0, -0.79, -0.055);
    pivot.add(shoe);

    group.add(pivot);
    return pivot;
  };

  const leftArm = makeArm(-1);
  const rightArm = makeArm(1);
  const leftLeg = makeLeg(-1);
  const rightLeg = makeLeg(1);

  let hpBarGroup: THREE.Group | undefined;
  let hpBarFill: THREE.Mesh | undefined;
  if (isEnemy) {
    hpBarGroup = new THREE.Group();
    hpBarGroup.position.set(0, 2.25, 0);
    const bg = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(0.95, 0.14)),
      trackMat(new THREE.MeshBasicMaterial({ color: 0x111520, side: THREE.DoubleSide }))
    );
    hpBarGroup.add(bg);

    hpBarFill = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(0.87, 0.08)),
      trackMat(new THREE.MeshBasicMaterial({ color: 0xff3b47, side: THREE.DoubleSide }))
    );
    hpBarFill.position.z = 0.01;
    hpBarGroup.add(hpBarFill);
    group.add(hpBarGroup);
  }

  return { group, leftArm, rightArm, leftLeg, rightLeg, hpBarGroup, hpBarFill, bodyMat: shirtMat };
}

function buildCarMesh(
  bodyHex: number,
  isTaxi: boolean,
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T,
  trackMat: <T extends THREE.Material>(m: T) => T
) {
  const group = new THREE.Group();
  const bodyMat = trackMat(new THREE.MeshStandardMaterial({ color: bodyHex, roughness: 0.35, metalness: 0.45 }));
  const glassMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x192536, roughness: 0.15, metalness: 0.8 }));
  const wheelMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x14171f, roughness: 0.85 }));
  const headLightMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xfff5cf }));
  const tailLightMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xff3344 }));

  const chassis = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.9, 0.65, 4.2)), bodyMat);
  chassis.position.y = 0.62;
  chassis.castShadow = true;
  chassis.receiveShadow = true;
  group.add(chassis);

  const cabin = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.62, 0.54, 2.15)), bodyMat);
  cabin.position.set(0, 1.18, 0.15);
  cabin.castShadow = true;
  group.add(cabin);

  const windows = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.66, 0.38, 1.85)), glassMat);
  windows.position.set(0, 1.16, 0.15);
  group.add(windows);

  if (isTaxi) {
    const sign = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.55, 0.16, 0.22)),
      trackMat(new THREE.MeshBasicMaterial({ color: 0xffea70 }))
    );
    sign.position.set(0, 1.52, 0.15);
    group.add(sign);
  }

  const wheelGeo = trackGeo(new THREE.CylinderGeometry(0.32, 0.32, 0.24, 12));
  wheelGeo.rotateZ(Math.PI / 2);
  const wheelOffsets: [number, number][] = [
    [-0.92, -1.28], [0.92, -1.28], [-0.92, 1.28], [0.92, 1.28],
  ];
  for (const [wx, wz] of wheelOffsets) {
    const wheel = new THREE.Mesh(wheelGeo, wheelMat);
    wheel.position.set(wx, 0.32, wz);
    group.add(wheel);
  }

  const hlGeo = trackGeo(new THREE.BoxGeometry(0.38, 0.16, 0.08));
  const hlL = new THREE.Mesh(hlGeo, headLightMat);
  hlL.position.set(-0.62, 0.65, -2.12);
  const hlR = new THREE.Mesh(hlGeo, headLightMat);
  hlR.position.set(0.62, 0.65, -2.12);
  group.add(hlL, hlR);

  const tlL = new THREE.Mesh(hlGeo, tailLightMat);
  tlL.position.set(-0.62, 0.65, 2.12);
  const tlR = new THREE.Mesh(hlGeo, tailLightMat);
  tlR.position.set(0.62, 0.65, 2.12);
  group.add(tlL, tlR);

  return { group, bodyMat };
}

export class CityPopulation {
  public group = new THREE.Group();
  public entities: WorldEntity[] = [];
  public clickableTargets: THREE.Object3D[] = [];

  private geometries: THREE.BufferGeometry[] = [];
  private materials: THREE.Material[] = [];

  constructor() {
    this.group.name = 'CityPopulation';
    const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
      this.geometries.push(g);
      return g;
    };
    const trackMat = <T extends THREE.Material>(m: T): T => {
      this.materials.push(m);
      return m;
    };

    // 1. Spawn 14 Friendly Citizens walking along safe sidewalks around downtown
    const citizenColors = [0x3b82f6, 0x10b981, 0xf59e0b, 0xec4899, 0x8b5cf6, 0x06b6d4, 0xf97316];
    const sidewalkLanes: { axis: 'x' | 'z'; coord: number; min: number; max: number }[] = [
      { axis: 'x', coord: 8.2, min: -65, max: 65 },
      { axis: 'x', coord: -8.2, min: -65, max: 65 },
      { axis: 'z', coord: 8.2, min: -65, max: 65 },
      { axis: 'z', coord: -8.2, min: -65, max: 65 },
      { axis: 'x', coord: 34.5, min: -55, max: 55 },
      { axis: 'z', coord: -34.5, min: -55, max: 55 },
    ];

    for (let i = 0; i < 14; i++) {
      const lane = sidewalkLanes[i % sidewalkLanes.length];
      const startT = lane.min + ((i * 23) % (lane.max - lane.min));
      const dir: 1 | -1 = i % 2 === 0 ? 1 : -1;
      const shirtHex = citizenColors[i % citizenColors.length];
      const rig = buildHumanoidMesh(shirtHex, 0x293242, 0xe0b592, false, trackGeo, trackMat);
      const id = `npc-${i + 1}`;
      rig.group.name = `Citizen_${i + 1}`;
      tagHierarchy(rig.group, id);

      const pos = lane.axis === 'x'
        ? new THREE.Vector3(startT, 0.22, lane.coord)
        : new THREE.Vector3(lane.coord, 0.22, startT);
      rig.group.position.copy(pos);
      this.group.add(rig.group);
      this.clickableTargets.push(rig.group);

      this.entities.push({
        id,
        name: CITIZEN_NAMES[i % CITIZEN_NAMES.length],
        role: 'Warga Kota',
        kind: 'npc',
        ...rig,
        baseColor: shirtHex,
        pos,
        vel: new THREE.Vector3(),
        yaw: 0,
        speed: 1.9 + (i % 4) * 0.35,
        hp: 50,
        maxHp: 50,
        alive: true,
        respawnTimer: 0,
        hitFlashTimer: 0,
        staggerTimer: 0,
        attackCooldown: 0,
        animPhase: i * 1.1,
        status: 'Berjalan Santai',
        patrolAxis: lane.axis,
        patrolCoord: lane.coord,
        patrolMin: lane.min,
        patrolMax: lane.max,
        patrolDir: dir,
      });
    }

    // 2. Spawn 8 Street Enemies right around the downtown intersections for immediate action
    const enemySpots: [number, number, 'x' | 'z'][] = [
      [0, -10, 'x'], [6, -16, 'z'], [-8, -14, 'x'], [12, 2, 'z'],
      [-12, 0, 'x'], [0, -34, 'x'], [-38, -18, 'z'], [38, -12, 'x'],
    ];
    for (let i = 0; i < enemySpots.length; i++) {
      const [ex, ez, axis] = enemySpots[i];
      const baseHex = i % 2 === 0 ? 0x3b1e3e : 0x2b2438;
      const rig = buildHumanoidMesh(baseHex, 0x161922, 0x9c8276, true, trackGeo, trackMat);
      const id = `enemy-${i + 1}`;
      rig.group.name = `Enemy_${i + 1}`;
      tagHierarchy(rig.group, id);

      const pos = new THREE.Vector3(ex, 0.0, ez);
      rig.group.position.copy(pos);
      this.group.add(rig.group);
      this.clickableTargets.push(rig.group);

      this.entities.push({
        id,
        name: ENEMY_NAMES[i % ENEMY_NAMES.length],
        role: 'Penjahat Jalanan',
        kind: 'enemy',
        ...rig,
        baseColor: baseHex,
        pos,
        vel: new THREE.Vector3(),
        yaw: 0,
        speed: 3.1 + (i % 3) * 0.4,
        hp: 100,
        maxHp: 100,
        alive: true,
        respawnTimer: 0,
        hitFlashTimer: 0,
        staggerTimer: 0,
        attackCooldown: 1.0,
        animPhase: i * 0.9,
        status: 'Patroli',
        patrolAxis: axis,
        patrolCoord: axis === 'x' ? ez : ex,
        patrolMin: (axis === 'x' ? ex : ez) - 10,
        patrolMax: (axis === 'x' ? ex : ez) + 10,
        patrolDir: i % 2 === 0 ? 1 : -1,
      });
    }

    // 3. Spawn 10 Moving City Cars driving on central & avenue road lanes
    const carConfigs: { axis: 'x' | 'z'; coord: number; dir: 1 | -1; color: number; taxi: boolean; start: number }[] = [
      { axis: 'x', coord: 3.2, dir: 1, color: 0x2563eb, taxi: false, start: -40 },
      { axis: 'x', coord: -3.2, dir: -1, color: 0xfacc15, taxi: true, start: 35 },
      { axis: 'z', coord: 3.2, dir: 1, color: 0xdc2626, taxi: false, start: -60 },
      { axis: 'z', coord: -3.2, dir: -1, color: 0xe5e7eb, taxi: false, start: 45 },
      { axis: 'x', coord: 45.2, dir: 1, color: 0xcbd5e1, taxi: false, start: -20 },
      { axis: 'x', coord: -45.2, dir: -1, color: 0xf97316, taxi: false, start: 60 },
      { axis: 'z', coord: 45.2, dir: 1, color: 0x16a34a, taxi: false, start: -80 },
      { axis: 'z', coord: -45.2, dir: -1, color: 0xfacc15, taxi: true, start: 20 },
      { axis: 'x', coord: 3.2, dir: 1, color: 0x334155, taxi: false, start: 65 },
      { axis: 'z', coord: -3.2, dir: -1, color: 0x0ea5e9, taxi: false, start: -30 },
    ];

    carConfigs.forEach((cfg, i) => {
      const car = buildCarMesh(cfg.color, cfg.taxi, trackGeo, trackMat);
      const id = `car-${i + 1}`;
      car.group.name = `Car_${i + 1}`;
      tagHierarchy(car.group, id);

      const pos = cfg.axis === 'x'
        ? new THREE.Vector3(cfg.start, 0, cfg.coord)
        : new THREE.Vector3(cfg.coord, 0, cfg.start);
      car.group.position.copy(pos);
      this.group.add(car.group);
      this.clickableTargets.push(car.group);

      this.entities.push({
        id,
        name: CAR_NAMES[i % CAR_NAMES.length],
        role: 'Kendaraan',
        kind: 'car',
        group: car.group,
        bodyMat: car.bodyMat,
        baseColor: cfg.color,
        pos,
        vel: new THREE.Vector3(),
        yaw: cfg.axis === 'x' ? (cfg.dir > 0 ? -Math.PI / 2 : Math.PI / 2) : (cfg.dir > 0 ? Math.PI : 0),
        speed: 10.5 + (i % 4) * 2.2,
        hp: 200,
        maxHp: 200,
        alive: true,
        respawnTimer: 0,
        hitFlashTimer: 0,
        staggerTimer: 0,
        attackCooldown: 0,
        animPhase: 0,
        status: 'Melaju',
        patrolAxis: cfg.axis,
        patrolCoord: cfg.coord,
        patrolMin: -130,
        patrolMax: 130,
        patrolDir: cfg.dir,
      });
    });
  }

  public getEntityById(id: string | null): WorldEntity | null {
    if (!id) return null;
    return this.entities.find((e) => e.id === id) ?? null;
  }

  public update(
    delta: number,
    heroPos: THREE.Vector3,
    cameraPos: THREE.Vector3,
    gameStarted: boolean,
    onEnemyHitPlayer: (dmg: number) => void
  ): void {
    for (let i = 0; i < this.entities.length; i++) {
      const e = this.entities[i];

      // Handle enemy respawn
      if (!e.alive) {
        e.respawnTimer -= delta;
        if (e.respawnTimer <= 0) {
          e.alive = true;
          e.hp = e.maxHp;
          e.group.visible = true;
          e.group.rotation.x = 0;
          e.status = 'Patroli';
          if (e.hpBarFill) {
            e.hpBarFill.scale.x = 1;
            e.hpBarFill.position.x = 0;
          }
        }
        continue;
      }

      // Hit flash decay
      if (e.hitFlashTimer > 0) {
        e.hitFlashTimer -= delta;
        if (e.bodyMat && e.baseColor !== undefined) {
          e.bodyMat.color.setHex(e.hitFlashTimer > 0 ? 0xffffff : e.baseColor);
        }
      }

      // Cars drive smoothly down lanes
      if (e.kind === 'car') {
        if (e.patrolAxis === 'x') {
          e.pos.x += e.patrolDir * e.speed * delta;
          if (e.pos.x > e.patrolMax) e.pos.x = e.patrolMin;
          if (e.pos.x < e.patrolMin) e.pos.x = e.patrolMax;
          e.yaw = e.patrolDir > 0 ? -Math.PI / 2 : Math.PI / 2;
        } else {
          e.pos.z += e.patrolDir * e.speed * delta;
          if (e.pos.z > e.patrolMax) e.pos.z = e.patrolMin;
          if (e.pos.z < e.patrolMin) e.pos.z = e.patrolMax;
          e.yaw = e.patrolDir > 0 ? Math.PI : 0;
        }
        e.group.position.copy(e.pos);
        e.group.rotation.y = e.yaw;
        continue;
      }

      // Stagger / knockback decay for hit enemies
      if (e.staggerTimer > 0) {
        e.staggerTimer -= delta;
        e.pos.addScaledVector(e.vel, delta);
        e.vel.multiplyScalar(Math.max(0, 1 - 6.5 * delta));
        e.group.position.copy(e.pos);
        e.group.rotation.x = Math.sin(e.staggerTimer * 18) * 0.25;
        e.status = 'Terpental';
        if (e.hpBarGroup) e.hpBarGroup.lookAt(cameraPos);
        continue;
      }
      e.group.rotation.x = THREE.MathUtils.lerp(e.group.rotation.x, 0, 1 - Math.exp(-10 * delta));

      const distToHero = Math.hypot(heroPos.x - e.pos.x, heroPos.z - e.pos.z);

      if (e.kind === 'npc') {
        // Citizens greet/wave briefly when hero stands very close
        if (gameStarted && distToHero < 4.2 && heroPos.y < 3.0) {
          e.status = 'Menyapa Hero!';
          const targetYaw = Math.atan2(-(heroPos.x - e.pos.x), -(heroPos.z - e.pos.z));
          e.yaw = targetYaw;
          e.animPhase += delta * 6.5;
          if (e.rightArm) e.rightArm.rotation.x = 2.4 + Math.sin(e.animPhase) * 0.35;
          if (e.leftArm) e.leftArm.rotation.x = 0;
          if (e.leftLeg) e.leftLeg.rotation.x = 0;
          if (e.rightLeg) e.rightLeg.rotation.x = 0;
        } else {
          e.status = 'Berjalan Santai';
          if (e.patrolAxis === 'x') {
            e.pos.x += e.patrolDir * e.speed * delta;
            if (e.pos.x > e.patrolMax) e.patrolDir = -1;
            if (e.pos.x < e.patrolMin) e.patrolDir = 1;
            e.yaw = e.patrolDir > 0 ? -Math.PI / 2 : Math.PI / 2;
          } else {
            e.pos.z += e.patrolDir * e.speed * delta;
            if (e.pos.z > e.patrolMax) e.patrolDir = -1;
            if (e.pos.z < e.patrolMin) e.patrolDir = 1;
            e.yaw = e.patrolDir > 0 ? Math.PI : 0;
          }
          e.animPhase += delta * 6.0;
          const swing = Math.sin(e.animPhase) * 0.45;
          if (e.leftLeg) e.leftLeg.rotation.x = swing;
          if (e.rightLeg) e.rightLeg.rotation.x = -swing;
          if (e.leftArm) e.leftArm.rotation.x = -swing * 0.7;
          if (e.rightArm) e.rightArm.rotation.x = swing * 0.7;
        }
      } else if (e.kind === 'enemy') {
        e.attackCooldown = Math.max(0, e.attackCooldown - delta);
        const heroGroundClose = gameStarted && distToHero < 16 && Math.abs(heroPos.y - e.pos.y) < 3.5;

        if (heroGroundClose) {
          const dx = heroPos.x - e.pos.x;
          const dz = heroPos.z - e.pos.z;
          e.yaw = Math.atan2(-dx, -dz);

          if (distToHero > 2.05) {
            e.status = 'Mengejar';
            const inv = 1 / Math.max(0.01, distToHero);
            e.pos.x += dx * inv * e.speed * 1.15 * delta;
            e.pos.z += dz * inv * e.speed * 1.15 * delta;
            e.animPhase += delta * 9.5;
            const s = Math.sin(e.animPhase) * 0.65;
            if (e.leftLeg) e.leftLeg.rotation.x = s;
            if (e.rightLeg) e.rightLeg.rotation.x = -s;
            if (e.leftArm) e.leftArm.rotation.x = -s * 0.8;
            if (e.rightArm) e.rightArm.rotation.x = s * 0.8;
          } else {
            e.status = 'Menyerang!';
            if (e.attackCooldown <= 0) {
              e.attackCooldown = 1.45;
              onEnemyHitPlayer(7);
              if (e.rightArm) e.rightArm.rotation.x = 1.65;
            }
          }
        } else {
          e.status = 'Patroli';
          if (e.patrolAxis === 'x') {
            e.pos.x += e.patrolDir * e.speed * 0.7 * delta;
            if (e.pos.x > e.patrolMax) e.patrolDir = -1;
            if (e.pos.x < e.patrolMin) e.patrolDir = 1;
            e.yaw = e.patrolDir > 0 ? -Math.PI / 2 : Math.PI / 2;
          } else {
            e.pos.z += e.patrolDir * e.speed * 0.7 * delta;
            if (e.pos.z > e.patrolMax) e.patrolDir = -1;
            if (e.pos.z < e.patrolMin) e.patrolDir = 1;
            e.yaw = e.patrolDir > 0 ? Math.PI : 0;
          }
          e.animPhase += delta * 6.5;
          const s = Math.sin(e.animPhase) * 0.45;
          if (e.leftLeg) e.leftLeg.rotation.x = s;
          if (e.rightLeg) e.rightLeg.rotation.x = -s;
          if (e.leftArm) e.leftArm.rotation.x = -s * 0.6;
          if (e.rightArm) e.rightArm.rotation.x = s * 0.6;
        }

        if (e.hpBarGroup) e.hpBarGroup.lookAt(cameraPos);
      }

      e.group.position.copy(e.pos);
      e.group.rotation.y = e.yaw;
    }
  }

  public damageEnemy(entity: WorldEntity, amount: number, knockDir: THREE.Vector3, knockSpeed = 9): boolean {
    if (!entity.alive || entity.kind !== 'enemy') return false;
    entity.hp = Math.max(0, entity.hp - amount);
    entity.hitFlashTimer = 0.14;
    entity.staggerTimer = 0.28;
    entity.vel.set(knockDir.x * knockSpeed, 0, knockDir.z * knockSpeed);

    const ratio = entity.hp / entity.maxHp;
    if (entity.hpBarFill) {
      entity.hpBarFill.scale.x = Math.max(0.001, ratio);
      entity.hpBarFill.position.x = -0.435 * (1 - ratio);
    }

    if (entity.hp <= 0) {
      entity.alive = false;
      entity.status = 'KO';
      entity.respawnTimer = 11.0;
      entity.group.visible = false;
      return true;
    }
    return false;
  }

  public getBlips(): MinimapBlip[] {
    const blips: MinimapBlip[] = [];
    for (let i = 0; i < this.entities.length; i++) {
      const e = this.entities[i];
      if (!e.alive) continue;
      blips.push({ id: e.id, x: e.pos.x, z: e.pos.z, kind: e.kind });
    }
    return blips;
  }

  public getCounts() {
    let enemiesActive = 0;
    let npcCount = 0;
    let carCount = 0;
    for (let i = 0; i < this.entities.length; i++) {
      const e = this.entities[i];
      if (!e.alive) continue;
      if (e.kind === 'enemy') enemiesActive++;
      else if (e.kind === 'npc') npcCount++;
      else carCount++;
    }
    return { enemiesActive, npcCount, carCount };
  }

  public dispose(): void {
    this.geometries.forEach((g) => g.dispose());
    this.materials.forEach((m) => m.dispose());
  }
}
