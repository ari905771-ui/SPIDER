export interface AABBCollider {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
}

export type GameScreen = 'loading' | 'menu' | 'playing';

export type EntityKind = 'npc' | 'enemy' | 'car';

export type PosePresetId =
  | 'auto'
  | 'swing_crouch'
  | 'swing_dive'
  | 'swing_side'
  | 'air_flip'
  | 'air_star'
  | 'air_web_zip'
  | 'perch'
  | 'wall_run';

export interface EntityInfo {
  id: string;
  name: string;
  role: 'Warga Kota' | 'Penjahat Jalanan' | 'Kendaraan';
  kind: EntityKind;
  hp: number;
  maxHp: number;
  distance: number;
  status: string;
}

export interface MinimapBlip {
  id: string;
  x: number;
  z: number;
  kind: EntityKind;
}

export interface FloatingDamage {
  id: number;
  text: string;
  x: number; // viewport px
  y: number; // viewport px
  color: string;
  alpha: number;
}

export interface ThreatMarker {
  id: string;
  x: number;
  y: number;
  distance: number;
  name: string;
}

export interface HudState {
  isSwinging: boolean;
  canSwing: boolean;
  joystickX: number;
  joystickY: number;
  joystickActive: boolean;
  joystickOriginX: number;
  joystickOriginY: number;
  speed: number;
  altitude: number;
  hp: number;
  maxHp: number;
  energy: number;
  maxEnergy: number;
  combo: number;
  score: number;
  koCount: number;
  enemiesActive: number;
  npcCount: number;
  carCount: number;
  muted: boolean;
  audioUnlocked: boolean;
  sprintActive: boolean;
  dashCooldown: number;
  dashMaxCooldown: number;
  slamCooldown: number;
  slamMaxCooldown: number;
  hitFlash: number;
  selectedEntity: EntityInfo | null;
  minimapBlips: MinimapBlip[];
  heroX: number;
  heroZ: number;
  heroYaw: number;
  floatingTexts: FloatingDamage[];
  threatMarkers: ThreatMarker[];
  wallClimbing: boolean;
  isFlipping: boolean;
  poseOverride: PosePresetId;
  activePoseLabel: string;
  suitId: HeroSuitId;
  swingSide: -1 | 0 | 1;
  weather: WeatherMode;
}

export type WeatherMode = 'daylight' | 'dusk' | 'rainy_night' | 'sunset' | 'foggy_morning';

export type HeroSuitId = 'venom' | 'stealth' | 'classic';

export type ExportTarget = 'hero' | 'city' | 'npcs' | 'enemies' | 'cars' | 'webs' | 'full';
