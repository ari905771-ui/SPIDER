import * as THREE from 'three';
import type { HeroRig } from './hero';
import type { PosePresetId } from './types';

export interface JointPose {
  hipsY: number;
  hipsPitch: number;
  hipsRoll: number;
  hipsYaw: number;
  spinePitch: number;
  spineRoll: number;
  spineYaw: number;
  headPitch: number;
  headYaw: number;
  armLPitch: number;
  armLRoll: number;
  elbowLPitch: number;
  armRPitch: number;
  armRRoll: number;
  elbowRPitch: number;
  legLPitch: number;
  legLRoll: number;
  kneeLPitch: number;
  ankleLPitch: number;
  legRPitch: number;
  legRRoll: number;
  kneeRPitch: number;
  ankleRPitch: number;
}

export const POSE_CYCLE_ORDER: { id: PosePresetId; label: string }[] = [
  { id: 'auto', label: 'AUTO' },
  { id: 'swing_crouch', label: 'SWING' },
  { id: 'swing_dive', label: 'DIVE' },
  { id: 'swing_side', label: 'WHIP' },
  { id: 'air_star', label: 'HERO' },
  { id: 'air_flip', label: 'FLIP' },
  { id: 'air_web_zip', label: 'ZIP' },
  { id: 'perch', label: 'PERCH' },
  { id: 'wall_run', label: 'WALL' },
];

export const POSE_LABELS: Record<string, string> = {
  auto: 'AUTO MIX',
  idle: 'IDLE',
  perch: 'PERCH',
  run: 'LARI',
  sprint: 'SPRINT',
  swing_crouch: 'SWING',
  swing_dive: 'DIVE',
  swing_side: 'WHIP',
  air_star: 'HERO AIR',
  air_flip: 'FLIP',
  air_web_zip: 'WEB ZIP',
  air_vault: 'VAULT',
  wall_run: 'WALL RUN',
  combat_jab: 'JAB',
  combat_cross: 'CROSS',
  combat_kick: 'KICK',
  slam_impact: 'SLAM',
};

// TRUE Three.js right-hand Rx(theta) signs for hero facing -Z:
// - Upright segments (hips/spine, along +Y): -X leans FORWARD (-Z), +X leans BACK (+Z)
// - Head (looks forward -Z): +X looks UP, -X looks DOWN
// - Hanging limbs (arms/legs, along -Y): +X swings FORWARD/UP (-Z), -X swings BACKWARD (+Z)
// - Knees (must bend backward +Z): ALWAYS NEGATIVE (-X)!
// - Elbows (must bend forward -Z): ALWAYS POSITIVE (+X)!
// - Ankles (toe points -Z): NEGATIVE (-X) points toes down (plantarflex), POSITIVE (+X) lifts toes up (dorsiflex)!
export const POSE_PRESETS: Record<string, JointPose> = {
  idle: {
    hipsY: 0, hipsPitch: -0.04, hipsRoll: 0, hipsYaw: 0,
    spinePitch: -0.04, spineRoll: 0, spineYaw: 0, headPitch: 0.06, headYaw: 0,
    armLPitch: 0.08, armLRoll: -0.14, elbowLPitch: 0.24,
    armRPitch: 0.08, armRRoll: 0.14, elbowRPitch: 0.24,
    legLPitch: 0.04, legLRoll: -0.06, kneeLPitch: -0.08, ankleLPitch: 0.02,
    legRPitch: -0.02, legRRoll: 0.06, kneeRPitch: -0.06, ankleRPitch: 0.02,
  },
  // Iconic crouched rooftop spider-perch overlooking city
  perch: {
    hipsY: -0.38, hipsPitch: -0.45, hipsRoll: 0, hipsYaw: 0,
    spinePitch: -0.52, spineRoll: 0, spineYaw: 0, headPitch: 0.82, headYaw: 0,
    armLPitch: 1.15, armLRoll: -0.38, elbowLPitch: 0.58,
    armRPitch: 1.48, armRRoll: 0.26, elbowRPitch: 0.22,
    legLPitch: 1.72, legLRoll: -0.26, kneeLPitch: -1.88, ankleLPitch: 0.35,
    legRPitch: 1.48, legRRoll: 0.3, kneeRPitch: -1.68, ankleRPitch: 0.28,
  },
  // Expressive asymmetric heroic crouch-swing (dynamic S-curve torso, deep tucked knee, sweeping trailing leg, pointed toes!)
  swing_crouch: {
    hipsY: 0.1, hipsPitch: -0.58, hipsRoll: -0.22, hipsYaw: 0.24,
    spinePitch: -0.34, spineRoll: 0.14, spineYaw: -0.28, headPitch: 0.78, headYaw: 0.16,
    armLPitch: -0.62, armLRoll: -0.82, elbowLPitch: 1.05,
    armRPitch: 2.55, armRRoll: 0.22, elbowRPitch: 0.14,
    legLPitch: 1.88, legLRoll: -0.28, kneeLPitch: -2.05, ankleLPitch: -0.62,
    legRPitch: 0.68, legRRoll: 0.26, kneeRPitch: -1.08, ankleRPitch: -0.78,
  },
  // Sleek high-speed horizontal pendulum dive slicing between skyscrapers!
  swing_dive: {
    hipsY: 0.14, hipsPitch: -1.08, hipsRoll: -0.14, hipsYaw: 0.12,
    spinePitch: -0.28, spineRoll: 0.08, spineYaw: -0.18, headPitch: 1.12, headYaw: 0.08,
    armLPitch: -1.18, armLRoll: -0.55, elbowLPitch: 0.56,
    armRPitch: 2.85, armRRoll: 0.14, elbowRPitch: 0.1,
    legLPitch: 0.92, legLRoll: -0.18, kneeLPitch: -1.35, ankleLPitch: -0.82,
    legRPitch: -0.28, legRRoll: 0.18, kneeRPitch: -0.48, ankleRPitch: -0.92,
  },
  // Dynamic banking lateral whip mid-swing (curved spine + high knee + expressive counter-arm!)
  swing_side: {
    hipsY: 0.12, hipsPitch: -0.54, hipsRoll: -0.46, hipsYaw: 0.42,
    spinePitch: -0.28, spineRoll: 0.24, spineYaw: -0.38, headPitch: 0.72, headYaw: 0.28,
    armLPitch: 0.95, armLRoll: -1.12, elbowLPitch: 0.82,
    armRPitch: 2.52, armRRoll: 0.28, elbowRPitch: 0.16,
    legLPitch: 1.72, legLRoll: -0.36, kneeLPitch: -1.88, ankleLPitch: -0.68,
    legRPitch: 0.12, legRRoll: 0.42, kneeRPitch: -0.68, ankleRPitch: -0.84,
  },
  // Prestigious mid-air heroic freefall / soaring pose!
  air_star: {
    hipsY: 0.1, hipsPitch: -0.62, hipsRoll: -0.18, hipsYaw: 0.28,
    spinePitch: 0.18, spineRoll: 0.12, spineYaw: -0.26, headPitch: 0.44, headYaw: 0.22,
    armLPitch: 0.82, armLRoll: -1.2, elbowLPitch: 0.84,
    armRPitch: 1.56, armRRoll: 0.92, elbowRPitch: 0.68,
    legLPitch: 1.58, legLRoll: -0.32, kneeLPitch: -1.78, ankleLPitch: -0.76,
    legRPitch: -0.42, legRRoll: 0.28, kneeRPitch: -0.52, ankleRPitch: -0.88,
  },
  // Tight tucked ball during forward somersault flip
  air_flip: {
    hipsY: 0.08, hipsPitch: 0, hipsRoll: 0, hipsYaw: 0,
    spinePitch: -0.66, spineRoll: 0, spineYaw: 0, headPitch: -0.34, headYaw: 0,
    armLPitch: 1.62, armLRoll: -0.26, elbowLPitch: 1.52,
    armRPitch: 1.62, armRRoll: 0.26, elbowRPitch: 1.52,
    legLPitch: 2.08, legLRoll: -0.16, kneeLPitch: -2.18, ankleLPitch: -0.72,
    legRPitch: 2.08, legRRoll: 0.16, kneeRPitch: -2.18, ankleRPitch: -0.72,
  },
  // Dual-hand web zip / yank strike forward!
  air_web_zip: {
    hipsY: 0.1, hipsPitch: -0.92, hipsRoll: 0, hipsYaw: 0,
    spinePitch: -0.24, spineRoll: 0, spineYaw: 0, headPitch: 0.92, headYaw: 0,
    armLPitch: 2.48, armLRoll: -0.2, elbowLPitch: 0.18,
    armRPitch: 2.48, armRRoll: 0.2, elbowRPitch: 0.18,
    legLPitch: 0.92, legLRoll: -0.18, kneeLPitch: -1.48, ankleLPitch: -0.82,
    legRPitch: -0.28, legRRoll: 0.18, kneeRPitch: -0.62, ankleRPitch: -0.9,
  },
  // Airborne rooftop vault / jump
  air_vault: {
    hipsY: 0.06, hipsPitch: -0.34, hipsRoll: -0.06, hipsYaw: 0.12,
    spinePitch: -0.22, spineRoll: 0.05, spineYaw: -0.12, headPitch: 0.44, headYaw: 0.06,
    armLPitch: -0.68, armLRoll: -0.58, elbowLPitch: 0.88,
    armRPitch: 1.38, armRRoll: 0.36, elbowRPitch: 0.62,
    legLPitch: 1.48, legLRoll: -0.2, kneeLPitch: -1.68, ankleLPitch: -0.64,
    legRPitch: -0.42, legRRoll: 0.16, kneeRPitch: -0.68, ankleRPitch: -0.78,
  },
  // Vertical wall-run base pose (dynamic limb cycle added on top!)
  wall_run: {
    hipsY: 0, hipsPitch: 0.28, hipsRoll: 0, hipsYaw: 0,
    spinePitch: -0.24, spineRoll: 0, spineYaw: 0, headPitch: 0.52, headYaw: 0,
    armLPitch: 2.1, armLRoll: -0.35, elbowLPitch: 0.72,
    armRPitch: 2.1, armRRoll: 0.35, elbowRPitch: 0.72,
    legLPitch: 1.02, legLRoll: -0.24, kneeLPitch: -1.22, ankleLPitch: 0.2,
    legRPitch: 0.52, legRRoll: 0.24, kneeRPitch: -0.82, ankleRPitch: -0.2,
  },
  // Power slam ground-impact pose
  slam_impact: {
    hipsY: -0.4, hipsPitch: -0.62, hipsRoll: 0, hipsYaw: 0,
    spinePitch: -0.52, spineRoll: 0, spineYaw: 0, headPitch: 0.76, headYaw: 0,
    armLPitch: 1.62, armLRoll: -0.52, elbowLPitch: 0.42,
    armRPitch: 1.42, armRRoll: 0.22, elbowRPitch: 0.22,
    legLPitch: 1.72, legLRoll: -0.28, kneeLPitch: -1.88, ankleLPitch: 0.3,
    legRPitch: 1.12, legRRoll: 0.32, kneeRPitch: -1.42, ankleRPitch: 0.25,
  },
};

export function createJointState(): JointPose {
  return { ...POSE_PRESETS.idle };
}

export function createZeroJointState(): JointPose {
  return {
    hipsY: 0, hipsPitch: 0, hipsRoll: 0, hipsYaw: 0,
    spinePitch: 0, spineRoll: 0, spineYaw: 0, headPitch: 0, headYaw: 0,
    armLPitch: 0, armLRoll: 0, elbowLPitch: 0,
    armRPitch: 0, armRRoll: 0, elbowRPitch: 0,
    legLPitch: 0, legLRoll: 0, kneeLPitch: 0, ankleLPitch: 0,
    legRPitch: 0, legRRoll: 0, kneeRPitch: 0, ankleRPitch: 0,
  };
}

// Critically/slightly under-damped spring mixer: gives organic whip, weight & follow-through ("gak kaku!")
export function springJointState(
  current: JointPose,
  vel: JointPose,
  target: JointPose,
  delta: number,
  stiffness = 135,
  damping = 17.5
): void {
  const dt = Math.min(delta, 0.033);
  const keys = Object.keys(current) as (keyof JointPose)[];
  for (let i = 0; i < keys.length; i++) {
    const k = keys[i];
    const diff = target[k] - current[k];
    const accel = diff * stiffness - vel[k] * damping;
    vel[k] += accel * dt;
    current[k] += vel[k] * dt;
  }
}

export function applyJointStateToRig(
  rig: HeroRig,
  pose: JointPose,
  extraFlipPitch = 0,
  extraSpinYaw = 0,
  squash = 0
): void {
  const sqY = 1 - squash * 0.16;
  const sqXZ = 1 + squash * 0.1;
  rig.body.scale.set(sqXZ, sqY, sqXZ);

  // Hips / Root body transform
  rig.body.position.y = pose.hipsY;
  rig.body.rotation.order = 'YXZ';
  rig.body.rotation.set(pose.hipsPitch + extraFlipPitch, pose.hipsYaw + extraSpinYaw, pose.hipsRoll);

  // Spine & Chest articulation (S-curve pitch + counter-roll + twist!)
  rig.spine.rotation.order = 'YXZ';
  rig.spine.rotation.set(pose.spinePitch, pose.spineYaw, pose.spineRoll);

  // Head tracking
  rig.head.rotation.order = 'YXZ';
  rig.head.rotation.set(pose.headPitch, pose.headYaw, 0);

  // Left Shoulder & Elbow
  rig.leftArmPivot.rotation.order = 'XYZ';
  rig.leftArmPivot.rotation.set(pose.armLPitch, 0, pose.armLRoll);
  rig.leftElbowPivot.rotation.set(pose.elbowLPitch, 0, 0);

  // Right Shoulder & Elbow
  rig.rightArmPivot.rotation.order = 'XYZ';
  rig.rightArmPivot.rotation.set(pose.armRPitch, 0, pose.armRRoll);
  rig.rightElbowPivot.rotation.set(pose.elbowRPitch, 0, 0);

  // Left Hip, Knee & Ankle
  rig.leftLegPivot.rotation.order = 'XYZ';
  rig.leftLegPivot.rotation.set(pose.legLPitch, 0, pose.legLRoll);
  rig.leftKneePivot.rotation.set(pose.kneeLPitch, 0, 0);
  rig.leftAnklePivot.rotation.set(pose.ankleLPitch, 0, 0);

  // Right Hip, Knee & Ankle
  rig.rightLegPivot.rotation.order = 'XYZ';
  rig.rightLegPivot.rotation.set(pose.legRPitch, 0, pose.legRRoll);
  rig.rightKneePivot.rotation.set(pose.kneeRPitch, 0, 0);
  rig.rightAnklePivot.rotation.set(pose.ankleRPitch, 0, 0);
}
