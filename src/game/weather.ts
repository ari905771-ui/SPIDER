import * as THREE from 'three';
import type { WeatherMode } from './types';

export interface WeatherPreset {
  label: string;
  skyColor: THREE.Color;
  fogNear: number;
  fogFar: number;
  keyColor: THREE.Color;
  keyIntensity: number;
  keyOffset: THREE.Vector3;
  hemiSky: THREE.Color;
  hemiGround: THREE.Color;
  hemiIntensity: number;
  rimColor: THREE.Color;
  rimIntensity: number;
  exposure: number;
  hasRain: boolean;
  lightningChance: number;
}

export const WEATHER_ORDER: WeatherMode[] = ['daylight', 'sunset', 'foggy_morning', 'dusk', 'rainy_night'];

export const WEATHER_PRESETS: Record<WeatherMode, WeatherPreset> = {
  daylight: {
    label: 'Siang',
    skyColor: new THREE.Color(0x9bc4ec),
    fogNear: 85,
    fogFar: 265,
    keyColor: new THREE.Color(0xfff6e5),
    keyIntensity: 2.5,
    keyOffset: new THREE.Vector3(65, 92, 46),
    hemiSky: new THREE.Color(0xd2e6ff),
    hemiGround: new THREE.Color(0x69707a),
    hemiIntensity: 1.25,
    rimColor: new THREE.Color(0xc5dfff),
    rimIntensity: 0.65,
    exposure: 1.05,
    hasRain: false,
    lightningChance: 0,
  },
  dusk: {
    label: 'Malam',
    skyColor: new THREE.Color(0x16243b),
    fogNear: 65,
    fogFar: 225,
    keyColor: new THREE.Color(0xffe8c8),
    keyIntensity: 2.05,
    keyOffset: new THREE.Vector3(45, 78, 38),
    hemiSky: new THREE.Color(0x7fa9d9),
    hemiGround: new THREE.Color(0x262936),
    hemiIntensity: 0.95,
    rimColor: new THREE.Color(0x7ea6e0),
    rimIntensity: 0.55,
    exposure: 1.1,
    hasRain: false,
    lightningChance: 0,
  },
  rainy_night: {
    label: 'Hujan',
    skyColor: new THREE.Color(0x070e1c),
    fogNear: 30,
    fogFar: 145,
    keyColor: new THREE.Color(0x9ec5f8),
    keyIntensity: 1.25,
    keyOffset: new THREE.Vector3(-32, 92, 26),
    hemiSky: new THREE.Color(0x4a6fa8),
    hemiGround: new THREE.Color(0x121926),
    hemiIntensity: 0.62,
    rimColor: new THREE.Color(0x69a7ff),
    rimIntensity: 1.0,
    exposure: 1.2,
    hasRain: true,
    lightningChance: 0.14,
  },
  sunset: {
    label: 'Senja',
    skyColor: new THREE.Color(0xc96e43),
    fogNear: 50,
    fogFar: 205,
    keyColor: new THREE.Color(0xffb46b),
    keyIntensity: 2.65,
    keyOffset: new THREE.Vector3(-82, 34, 48),
    hemiSky: new THREE.Color(0xf09d78),
    hemiGround: new THREE.Color(0x3a2a3d),
    hemiIntensity: 0.98,
    rimColor: new THREE.Color(0xb876d4),
    rimIntensity: 0.78,
    exposure: 1.1,
    hasRain: false,
    lightningChance: 0,
  },
  foggy_morning: {
    label: 'Kabut',
    skyColor: new THREE.Color(0xa6b8cc),
    fogNear: 18,
    fogFar: 112,
    keyColor: new THREE.Color(0xfff4e0),
    keyIntensity: 1.55,
    keyOffset: new THREE.Vector3(58, 52, -40),
    hemiSky: new THREE.Color(0xd9e6f5),
    hemiGround: new THREE.Color(0x55606e),
    hemiIntensity: 1.32,
    rimColor: new THREE.Color(0xc4d7eb),
    rimIntensity: 0.45,
    exposure: 1.02,
    hasRain: false,
    lightningChance: 0,
  },
};

const RAIN_COUNT = 550;
const RAIN_AREA = 84;
const RAIN_HEIGHT = 40;
const RAIN_STREAK_LEN = 1.65;

export class WeatherSystem {
  public group = new THREE.Group();
  private rainLines: THREE.LineSegments;
  private rainPositions: Float32Array;
  private rainSpeeds: Float32Array;
  private rainMat: THREE.LineBasicMaterial;
  private rainGeo: THREE.BufferGeometry;

  private mode: WeatherMode = 'dusk';
  private rainOpacity = 0;
  private lightningFlash = 0;
  private thunderCooldown = 4.5;

  constructor() {
    this.group.name = 'WeatherSystem';
    this.rainPositions = new Float32Array(RAIN_COUNT * 6);
    this.rainSpeeds = new Float32Array(RAIN_COUNT);

    for (let i = 0; i < RAIN_COUNT; i++) {
      const rx = (Math.random() - 0.5) * RAIN_AREA;
      const ry = Math.random() * RAIN_HEIGHT;
      const rz = (Math.random() - 0.5) * RAIN_AREA;
      this.rainSpeeds[i] = 28 + Math.random() * 14;

      const idx = i * 6;
      this.rainPositions[idx] = rx;
      this.rainPositions[idx + 1] = ry;
      this.rainPositions[idx + 2] = rz;
      this.rainPositions[idx + 3] = rx - 0.18;
      this.rainPositions[idx + 4] = ry + RAIN_STREAK_LEN;
      this.rainPositions[idx + 5] = rz - 0.12;
    }

    this.rainGeo = new THREE.BufferGeometry();
    this.rainGeo.setAttribute('position', new THREE.BufferAttribute(this.rainPositions, 3));
    this.rainMat = new THREE.LineBasicMaterial({
      color: 0xaad4ff,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    this.rainLines = new THREE.LineSegments(this.rainGeo, this.rainMat);
    this.rainLines.frustumCulled = false;
    this.rainLines.visible = false;
    this.group.add(this.rainLines);
  }

  public getMode(): WeatherMode {
    return this.mode;
  }

  public setMode(mode: WeatherMode): void {
    this.mode = mode;
    if (mode === 'rainy_night') {
      this.thunderCooldown = 2.5 + Math.random() * 3.5;
    } else {
      this.lightningFlash = 0;
    }
  }

  public getLightningFlash(): number {
    return this.lightningFlash;
  }

  public update(delta: number, anchorPos: THREE.Vector3, onThunder: () => void): void {
    const preset = WEATHER_PRESETS[this.mode];
    const targetOpacity = preset.hasRain ? 0.48 : 0;
    this.rainOpacity = THREE.MathUtils.lerp(this.rainOpacity, targetOpacity, 1 - Math.exp(-3.5 * delta));
    this.rainMat.opacity = this.rainOpacity;
    this.rainLines.visible = this.rainOpacity > 0.015;

    if (this.rainLines.visible) {
      const posAttr = this.rainGeo.getAttribute('position') as THREE.BufferAttribute;
      const arr = this.rainPositions;
      const cx = anchorPos.x;
      const cy = anchorPos.y;
      const cz = anchorPos.z;
      const halfArea = RAIN_AREA * 0.5;
      const minY = Math.max(-2, cy - 12);
      const maxY = cy + RAIN_HEIGHT - 6;

      for (let i = 0; i < RAIN_COUNT; i++) {
        const idx = i * 6;
        const speed = this.rainSpeeds[i];
        let x = arr[idx] - 2.6 * delta;
        let y = arr[idx + 1] - speed * delta;
        let z = arr[idx + 2] - 1.4 * delta;

        if (y < minY) {
          y = maxY - Math.random() * 4;
          x = cx + (Math.random() - 0.5) * RAIN_AREA;
          z = cz + (Math.random() - 0.5) * RAIN_AREA;
        } else {
          if (x < cx - halfArea) x += RAIN_AREA;
          if (x > cx + halfArea) x -= RAIN_AREA;
          if (z < cz - halfArea) z += RAIN_AREA;
          if (z > cz + halfArea) z -= RAIN_AREA;
        }

        arr[idx] = x;
        arr[idx + 1] = y;
        arr[idx + 2] = z;
        arr[idx + 3] = x + 0.18;
        arr[idx + 4] = y + RAIN_STREAK_LEN;
        arr[idx + 5] = z + 0.1;
      }
      posAttr.needsUpdate = true;
    }

    // Occasional distant lightning flash & thunder in rainy night mode
    if (this.lightningFlash > 0) {
      this.lightningFlash = Math.max(0, this.lightningFlash - delta * 3.8);
    }
    if (preset.lightningChance > 0) {
      this.thunderCooldown -= delta;
      if (this.thunderCooldown <= 0) {
        this.lightningFlash = 1.0;
        this.thunderCooldown = 7.5 + Math.random() * 10;
        onThunder();
      }
    }
  }

  public dispose(): void {
    this.rainGeo.dispose();
    this.rainMat.dispose();
  }
}
