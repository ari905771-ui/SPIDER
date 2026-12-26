import * as THREE from 'three';
import type { HeroRig } from './hero';
import type { PosePresetId } from './types';

export interface JointPose {
  hipsY: number;
  hipsPitch: number;
  hipsRoll: number;
  hipsYaw: number;
  spinePitch: number;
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
  legRPitch: number;
  legRRoll: number;
  kneeRPitch: number;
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

// Note on Three.js local rotations:
// -X rotation swings arm/leg FORWARD/UP (-Z), +X bends KNEE back (+Z) / elbow backward, -X bends ELBOW forward (-Z)
export const POSE_PRESETS: Record<string, JointPose> = {
  idle: {
    hipsY: 0, hipsPitch: 0.03, hipsRoll: 0, hipsYaw: 0,
    spinePitch: 0.04, spineYaw: 0, headPitch: -0.04, headYaw: 0,
    armLPitch: -0.06, armLRoll: -0.14, elbowLPitch: -0.22,
    armRPitch: -0.06, armRRoll: 0.14, elbowRPitch: -0.22,
    legLPitch: -0.04, legLRoll: -0.04, kneeLPitch: 0.08,
    legRPitch: 0.02, legRRoll: 0.04, kneeRPitch: 0.06,
  },
  // Iconic crouched rooftop spider-perch overlooking city
  perch: {
    hipsY: -0.38, hipsPitch: 0.45, hipsRoll: 0, hipsYaw: 0,
    spinePitch: 0.55, spineYaw: 0, headPitch: -0.78, headYaw: 0,
    armLPitch: -1.15, armLRoll: -0.36, elbowLPitch: -0.58,
    armRPitch: -1.45, armRRoll: 0.25, elbowRPitch: -0.18,
    legLPitch: -1.78, legLRoll: -0.24, kneeLPitch: 1.92,
    legRPitch: -1.52, legRRoll: 0.28, kneeRPitch: 1.72,
  },
  // Classic tight heroic crouch-swing (arm high on web, deep bent tucked knees!)
  swing_crouch: {
    hipsY: 0.08, hipsPitch: 0.34, hipsRoll: -0.08, hipsYaw: 0.12,
    spinePitch: 0.28, spineYaw: -0.16, headPitch: -0.45, headYaw: 0.12,
    armLPitch: 0.38, armLRoll: -0.55, elbowLPitch: -0.95,
    armRPitch: -2.62, armRRoll: 0.18, elbowRPitch: -0.16,
    legLPitch: -1.68, legLRoll: -0.22, kneeLPitch: 1.85,
    legRPitch: -1.12, legRRoll: 0.18, kneeRPitch: 1.28,
  },
  // High-speed sleek forward pendulum dive
  swing_dive: {
    hipsY: 0.12, hipsPitch: 0.92, hipsRoll: 0, hipsYaw: 0,
    spinePitch: 0.32, spineYaw: -0.18, headPitch: -0.98, headYaw: 0,
    armLPitch: 0.92, armLRoll: -0.35, elbowLPitch: -0.5,
    armRPitch: -2.92, armRRoll: 0.12, elbowRPitch: -0.1,
    legLPitch: -0.42, legLRoll: -0.12, kneeLPitch: 0.88,
    legRPitch: 0.15, legRRoll: 0.12, kneeRPitch: 0.48,
  },
  // Dynamic banking lateral whip mid-swing
  swing_side: {
    hipsY: 0.1, hipsPitch: 0.28, hipsRoll: -0.42, hipsYaw: 0.38,
    spinePitch: 0.25, spineYaw: -0.35, headPitch: -0.38, headYaw: 0.28,
    armLPitch: -0.85, armLRoll: -0.95, elbowLPitch: -0.65,
    armRPitch: -2.55, armRRoll: 0.35, elbowRPitch: -0.22,
    legLPitch: -1.42, legLRoll: -0.35, kneeLPitch: 1.55,
    legRPitch: -0.48, legRRoll: 0.45, kneeRPitch: 0.62,
  },
  // Prestigious mid-air heroic freefall / soaring pose!
  air_star: {
    hipsY: 0.08, hipsPitch: 0.48, hipsRoll: -0.12, hipsYaw: 0.22,
    spinePitch: -0.18, spineYaw: -0.22, headPitch: -0.26, headYaw: 0.2,
    armLPitch: -0.78, armLRoll: -1.15, elbowLPitch: -0.82,
    armRPitch: -1.48, armRRoll: 0.88, elbowRPitch: -0.68,
    legLPitch: -1.35, legLRoll: -0.3, kneeLPitch: 1.55,
    legRPitch: 0.32, legRRoll: 0.24, kneeRPitch: 0.42,
  },
  // Tight tucked ball during somersault flip
  air_flip: {
    hipsY: 0.06, hipsPitch: 0, hipsRoll: 0, hipsYaw: 0,
    spinePitch: 0.62, spineYaw: 0, headPitch: 0.32, headYaw: 0,
    armLPitch: -1.55, armLRoll: -0.25, elbowLPitch: -1.45,
    armRPitch: -1.55, armRRoll: 0.25, elbowRPitch: -1.45,
    legLPitch: -2.05, legLRoll: -0.16, kneeLPitch: 2.15,
    legRPitch: -2.05, legRRoll: 0.16, kneeRPitch: 2.15,
  },
  // Dual-hand web zip / yank strike forward!
  air_web_zip: {
    hipsY: 0.08, hipsPitch: 0.88, hipsRoll: 0, hipsYaw: 0,
    spinePitch: 0.22, spineYaw: 0, headPitch: -0.85, headYaw: 0,
    armLPitch: -2.55, armLRoll: -0.2, elbowLPitch: -0.22,
    armRPitch: -2.55, armRRoll: 0.2, elbowRPitch: -0.22,
    legLPitch: -0.58, legLRoll: -0.15, kneeLPitch: 1.12,
    legRPitch: 0.18, legRRoll: 0.15, kneeRPitch: 0.68,
  },
  // Airborne rooftop vault / jump
  air_vault: {
    hipsY: 0.04, hipsPitch: 0.24, hipsRoll: 0, hipsYaw: 0.08,
    spinePitch: 0.18, spineYaw: -0.08, headPitch: -0.32, headYaw: 0,
    armLPitch: 0.62, armLRoll: -0.45, elbowLPitch: -0.78,
    armRPitch: -1.25, armRRoll: 0.32, elbowRPitch: -0.58,
    legLPitch: -1.28, legLRoll: -0.18, kneeLPitch: 1.48,
    legRPitch: 0.38, legRRoll: 0.14, kneeRPitch: 0.68,
  },
  // Vertical wall-run base pose (dynamic limb cycle added on top!)
  wall_run: {
    hipsY: 0, hipsPitch: -0.32, hipsRoll: 0, hipsYaw: 0,
    spinePitch: 0.24, spineYaw: 0, headPitch: -0.55, headYaw: 0,
    armLPitch: -2.15, armLRoll: -0.35, elbowLPitch: -0.75,
    armRPitch: -2.15, armRRoll: 0.35, elbowRPitch: -0.75,
    legLPitch: -1.05, legLRoll: -0.24, kneeLPitch: 1.25,
    legRPitch: -0.55, legRRoll: 0.24, kneeRPitch: 0.85,
  },
  // Power slam ground-impact pose
  slam_impact: {
    hipsY: -0.4, hipsPitch: 0.65, hipsRoll: 0, hipsYaw: 0,
    spinePitch: 0.55, spineYaw: 0, headPitch: -0.75, headYaw: 0,
    armLPitch: -1.65, armLRoll: -0.55, elbowLPitch: -0.42,
    armRPitch: -1.45, armRRoll: 0.22, elbowRPitch: -0.22,
    legLPitch: -1.75, legLRoll: -0.28, kneeLPitch: 1.9,
    legRPitch: -1.15, legRRoll: 0.32, kneeRPitch: 1.45,
  },
};

export function createJointState(): JointPose {
  return { ...POSE_PRESETS.idle };
}

export function blendJointState(current: JointPose, target: JointPose, alpha: number): void {
  const k = Math.min(1, alpha);
  current.hipsY += (target.hipsY - current.hipsY) * k;
  current.hipsPitch += (target.hipsPitch - current.hipsPitch) * k;
  current.hipsRoll += (target.hipsRoll - current.hipsRoll) * k;
  current.hipsYaw += (target.hipsYaw - current.hipsYaw) * k;
  current.spinePitch += (target.spinePitch - current.spinePitch) * k;
  current.spineYaw += (target.spineYaw - current.spineYaw) * k;
  current.headPitch += (target.headPitch - current.headPitch) * k;
  current.headYaw += (target.headYaw - current.headYaw) * k;
  current.armLPitch += (target.armLPitch - current.armLPitch) * k;
  current.armLRoll += (target.armLRoll - current.armLRoll) * k;
  current.elbowLPitch += (target.elbowLPitch - current.elbowLPitch) * k;
  current.armRPitch += (target.armRPitch - current.armRPitch) * k;
  current.armRRoll += (target.armRRoll - current.armRRoll) * k;
  current.elbowRPitch += (target.elbowRPitch - current.elbowRPitch) * k;
  current.legLPitch += (target.legLPitch - current.legLPitch) * k;
  current.legLRoll += (target.legLRoll - current.legLRoll) * k;
  current.kneeLPitch += (target.kneeLPitch - current.kneeLPitch) * k;
  current.legRPitch += (target.legRPitch - current.legRPitch) * k;
  current.legRRoll += (target.legRRoll - current.legRRoll) * k;
  current.kneeRPitch += (target.kneeRPitch - current.kneeRPitch) * k;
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

  // Spine & Chest articulation
  rig.spine.rotation.order = 'YXZ';
  rig.spine.rotation.set(pose.spinePitch, pose.spineYaw, 0);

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

  // Left Hip & Knee
  rig.leftLegPivot.rotation.order = 'XYZ';
  rig.leftLegPivot.rotation.set(pose.legLPitch, 0, pose.legLRoll);
  rig.leftKneePivot.rotation.set(pose.kneeLPitch, 0, 0);

  // Right Hip & Knee
  rig.rightLegPivot.rotation.order = 'XYZ';
  rig.rightLegPivot.rotation.set(pose.legRPitch, 0, pose.legRRoll);
  rig.rightKneePivot.rotation.set(pose.kneeRPitch, 0, 0);
}
