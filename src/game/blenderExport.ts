import * as THREE from 'three';
import { POSE_PRESETS, type JointPose } from './poses';
import type { HeroSuitId, WeatherMode } from './types';

function eulerToQuatArray(x: number, y: number, z: number, order: THREE.EulerOrder): number[] {
  const e = new THREE.Euler(x, y, z, order);
  const q = new THREE.Quaternion().setFromEuler(e);
  return [q.x, q.y, q.z, q.w];
}

function samplePoseToClip(
  name: string,
  duration: number,
  sampleFn: (t: number) => { pose: JointPose; flipPitch?: number }
): THREE.AnimationClip {
  const frames = Math.max(2, Math.round(duration * 15) + 1);
  const times: number[] = [];

  const hipsPos: number[] = [];
  const hipsQ: number[] = [];
  const spineQ: number[] = [];
  const headQ: number[] = [];
  const shLQ: number[] = [];
  const elLQ: number[] = [];
  const shRQ: number[] = [];
  const elRQ: number[] = [];
  const hipLQ: number[] = [];
  const knLQ: number[] = [];
  const anLQ: number[] = [];
  const hipRQ: number[] = [];
  const knRQ: number[] = [];
  const anRQ: number[] = [];

  for (let i = 0; i < frames; i++) {
    const u = i / (frames - 1);
    const time = u * duration;
    times.push(time);

    const { pose: p, flipPitch = 0 } = sampleFn(u);
    hipsPos.push(0, p.hipsY, 0);
    hipsQ.push(...eulerToQuatArray(p.hipsPitch + flipPitch, p.hipsYaw, p.hipsRoll, 'YXZ'));
    spineQ.push(...eulerToQuatArray(p.spinePitch, p.spineYaw, p.spineRoll, 'YXZ'));
    headQ.push(...eulerToQuatArray(p.headPitch, p.headYaw, 0, 'YXZ'));
    shLQ.push(...eulerToQuatArray(p.armLPitch, 0, p.armLRoll, 'XYZ'));
    elLQ.push(...eulerToQuatArray(p.elbowLPitch, 0, 0, 'XYZ'));
    shRQ.push(...eulerToQuatArray(p.armRPitch, 0, p.armRRoll, 'XYZ'));
    elRQ.push(...eulerToQuatArray(p.elbowRPitch, 0, 0, 'XYZ'));
    hipLQ.push(...eulerToQuatArray(p.legLPitch, 0, p.legLRoll, 'XYZ'));
    knLQ.push(...eulerToQuatArray(p.kneeLPitch, 0, 0, 'XYZ'));
    anLQ.push(...eulerToQuatArray(p.ankleLPitch, 0, 0, 'XYZ'));
    hipRQ.push(...eulerToQuatArray(p.legRPitch, 0, p.legRRoll, 'XYZ'));
    knRQ.push(...eulerToQuatArray(p.kneeRPitch, 0, 0, 'XYZ'));
    anRQ.push(...eulerToQuatArray(p.ankleRPitch, 0, 0, 'XYZ'));
  }

  const tracks: THREE.KeyframeTrack[] = [
    new THREE.VectorKeyframeTrack('Hero_Hips.position', times, hipsPos),
    new THREE.QuaternionKeyframeTrack('Hero_Hips.quaternion', times, hipsQ),
    new THREE.QuaternionKeyframeTrack('Hero_Spine.quaternion', times, spineQ),
    new THREE.QuaternionKeyframeTrack('Hero_Head.quaternion', times, headQ),
    new THREE.QuaternionKeyframeTrack('Shoulder_L.quaternion', times, shLQ),
    new THREE.QuaternionKeyframeTrack('Elbow_L.quaternion', times, elLQ),
    new THREE.QuaternionKeyframeTrack('Shoulder_R.quaternion', times, shRQ),
    new THREE.QuaternionKeyframeTrack('Elbow_R.quaternion', times, elRQ),
    new THREE.QuaternionKeyframeTrack('Hip_L.quaternion', times, hipLQ),
    new THREE.QuaternionKeyframeTrack('Knee_L.quaternion', times, knLQ),
    new THREE.QuaternionKeyframeTrack('Ankle_L.quaternion', times, anLQ),
    new THREE.QuaternionKeyframeTrack('Hip_R.quaternion', times, hipRQ),
    new THREE.QuaternionKeyframeTrack('Knee_R.quaternion', times, knRQ),
    new THREE.QuaternionKeyframeTrack('Ankle_R.quaternion', times, anRQ),
  ];

  return new THREE.AnimationClip(name, duration, tracks);
}

// Generates 11 ready-to-mix glTF Actions embedded directly in Blender's Action / NLA Editor!
export function buildHeroAnimationClips(): THREE.AnimationClip[] {
  return [
    samplePoseToClip('Idle_Breathing', 2.0, (u) => {
      const p = { ...POSE_PRESETS.idle };
      const b = Math.sin(u * Math.PI * 2);
      p.hipsY = b * 0.02;
      p.spinePitch -= b * 0.03;
      p.armLRoll -= b * 0.03;
      p.armRRoll += b * 0.03;
      p.headYaw = Math.sin(u * Math.PI * 2) * 0.14;
      return { pose: p };
    }),
    samplePoseToClip('Run_Cycle', 0.68, (u) => {
      const stride = u * Math.PI * 2;
      const s = Math.sin(stride);
      const c = Math.cos(stride);
      const p = { ...POSE_PRESETS.idle };
      p.hipsY = Math.abs(s) * 0.08 - 0.035;
      p.hipsPitch = -0.24;
      p.hipsRoll = c * 0.035;
      p.hipsYaw = -s * 0.1;
      p.spinePitch = -0.14;
      p.spineYaw = s * 0.15;
      p.headPitch = 0.32;
      p.headYaw = -s * 0.08;
      p.legLPitch = s * 0.96;
      p.kneeLPitch = -Math.max(0.14, 0.22 + (c * 0.5 + 0.5) * 1.18);
      p.ankleLPitch = -c * 0.34;
      p.legRPitch = -s * 0.96;
      p.kneeRPitch = -Math.max(0.14, 0.22 + (-c * 0.5 + 0.5) * 1.18);
      p.ankleRPitch = c * 0.34;
      p.armLPitch = -s * 0.85;
      p.elbowLPitch = 0.72 + Math.max(0, -s) * 0.7;
      p.armRPitch = s * 0.85;
      p.elbowRPitch = 0.72 + Math.max(0, s) * 0.7;
      return { pose: p };
    }),
    samplePoseToClip('Swing_Crouch', 1.2, (u) => {
      const p = { ...POSE_PRESETS.swing_crouch };
      const w = Math.sin(u * Math.PI * 2);
      p.hipsRoll += w * 0.08;
      p.kneeLPitch += w * 0.08;
      p.kneeRPitch -= w * 0.1;
      p.armLPitch += w * 0.1;
      return { pose: p };
    }),
    samplePoseToClip('Swing_Dive', 1.2, (u) => {
      const p = { ...POSE_PRESETS.swing_dive };
      const w = Math.sin(u * Math.PI * 2);
      p.spinePitch -= w * 0.06;
      p.kneeRPitch += w * 0.08;
      return { pose: p };
    }),
    samplePoseToClip('Swing_Whip', 1.2, (u) => {
      const p = { ...POSE_PRESETS.swing_side };
      const w = Math.sin(u * Math.PI * 2);
      p.hipsRoll += w * 0.12;
      p.armLPitch += w * 0.14;
      return { pose: p };
    }),
    samplePoseToClip('Air_Hero', 1.4, (u) => {
      const p = { ...POSE_PRESETS.air_star };
      const w = Math.sin(u * Math.PI * 2);
      p.hipsRoll += w * 0.08;
      p.armLRoll -= w * 0.06;
      p.kneeLPitch += w * 0.06;
      return { pose: p };
    }),
    samplePoseToClip('Air_Flip', 0.85, (u) => ({
      pose: { ...POSE_PRESETS.air_flip },
      flipPitch: -u * Math.PI * 2,
    })),
    samplePoseToClip('Web_Zip', 0.9, (u) => {
      const p = { ...POSE_PRESETS.air_web_zip };
      const w = Math.sin(u * Math.PI * 2);
      p.kneeLPitch += w * 0.08;
      p.kneeRPitch -= w * 0.08;
      return { pose: p };
    }),
    samplePoseToClip('Rooftop_Perch', 2.0, (u) => {
      const p = { ...POSE_PRESETS.perch };
      const w = Math.sin(u * Math.PI * 2);
      p.hipsY += w * 0.025;
      p.headYaw = w * 0.28;
      return { pose: p };
    }),
    samplePoseToClip('Wall_Run', 0.72, (u) => {
      const crawl = u * Math.PI * 2;
      const p = { ...POSE_PRESETS.wall_run };
      p.armLPitch = 2.08 + Math.sin(crawl) * 0.56;
      p.armRPitch = 2.08 - Math.sin(crawl) * 0.56;
      p.elbowLPitch = 0.55 - Math.cos(crawl) * 0.4;
      p.elbowRPitch = 0.55 + Math.cos(crawl) * 0.4;
      p.legLPitch = 0.88 - Math.sin(crawl) * 0.5;
      p.legRPitch = 0.88 + Math.sin(crawl) * 0.5;
      p.kneeLPitch = -1.15 - Math.sin(crawl) * 0.32;
      p.kneeRPitch = -1.15 + Math.sin(crawl) * 0.32;
      return { pose: p };
    }),
    samplePoseToClip('Slam_Impact', 1.0, (u) => {
      const p = { ...POSE_PRESETS.slam_impact };
      const w = Math.sin(u * Math.PI);
      p.hipsY -= w * 0.06;
      return { pose: p };
    }),
  ];
}

export function buildBlenderSetupScript(weather: WeatherMode, suit: HeroSuitId): string {
  const lightCfg: Record<WeatherMode, { bg: string; sun: string; energy: number; rotX: number; rotZ: number }> = {
    daylight: { bg: '(0.52, 0.72, 0.94, 1.0)', sun: '(1.0, 0.98, 0.92)', energy: 4.5, rotX: 0.72, rotZ: 0.55 },
    sunset: { bg: '(0.92, 0.52, 0.32, 1.0)', sun: '(1.0, 0.65, 0.36)', energy: 3.8, rotX: 1.18, rotZ: 0.9 },
    foggy_morning: { bg: '(0.72, 0.78, 0.86, 1.0)', sun: '(0.9, 0.94, 1.0)', energy: 2.8, rotX: 0.88, rotZ: 0.4 },
    dusk: { bg: '(0.12, 0.16, 0.28, 1.0)', sun: '(0.68, 0.72, 1.0)', energy: 2.2, rotX: 1.05, rotZ: -0.6 },
    rainy_night: { bg: '(0.04, 0.07, 0.14, 1.0)', sun: '(0.55, 0.72, 1.0)', energy: 1.6, rotX: 0.9, rotZ: -0.45 },
  };
  const cfg = lightCfg[weather] ?? lightCfg.daylight;

  return `"""
SPIDER-ALONE — Blender Auto Import & Mix Helper (Blender 3.6 / 4.x)
Cara pakai:
  1. Simpan file .py ini di folder yang sama dengan file spider_alone_*.glb yang kamu unduh.
  2. Buka Blender -> Tab 'Scripting' -> Open file ini -> klik Run Script (Alt+P).
  3. Semua aset (Hero + 11 Animasi Action, Kota, NPC, Musuh, Mobil, Jaring) otomatis tertata rapi per Collection!
  4. Untuk mix pose & animasi: buka 'Dope Sheet -> Action Editor' atau 'Nonlinear Animation (NLA)'.
Suit aktif saat export: ${suit.toUpperCase()} | Cuaca aktif: ${weather}
"""

import bpy
import os
import math

def get_or_create_collection(name, parent=None):
    col = bpy.data.collections.get(name)
    if not col:
        col = bpy.data.collections.new(name)
        target = parent if parent else bpy.context.scene.collection
        target.children.link(col)
    return col

def move_objs_to_collection(objs, col):
    for obj in objs:
        for c in list(obj.users_collection):
            c.objects.unlink(obj)
        col.objects.link(obj)
        if obj.type == 'MESH' and obj.data:
            # Smooth shading for organic characters/cars
            if any(k in col.name for k in ['Hero', 'NPC', 'Enemies', 'Cars']):
                for poly in obj.data.polygons:
                    poly.use_smooth = True

def import_matching_glbs(base_dir):
    root_col = get_or_create_collection("SPIDER_ALONE_STUDIO")
    col_map = {
        "hero": get_or_create_collection("SPIDER_ALONE_Hero", root_col),
        "venom": get_or_create_collection("SPIDER_ALONE_Hero", root_col),
        "stealth": get_or_create_collection("SPIDER_ALONE_Hero", root_col),
        "classic": get_or_create_collection("SPIDER_ALONE_Hero", root_col),
        "city": get_or_create_collection("SPIDER_ALONE_City", root_col),
        "npc": get_or_create_collection("SPIDER_ALONE_NPC", root_col),
        "enem": get_or_create_collection("SPIDER_ALONE_Enemies", root_col),
        "car": get_or_create_collection("SPIDER_ALONE_Cars", root_col),
        "web": get_or_create_collection("SPIDER_ALONE_Webs", root_col),
        "full": get_or_create_collection("SPIDER_ALONE_FullScene", root_col),
    }

    imported = 0
    for fname in sorted(os.listdir(base_dir)):
        if not (fname.startswith("spider_alone_") and fname.endswith(".glb")):
            continue
        fpath = os.path.join(base_dir, fname)
        before = set(bpy.data.objects)
        bpy.ops.import_scene.gltf(filepath=fpath)
        after = set(bpy.data.objects)
        new_objs = list(after - before)

        target_col = root_col
        low = fname.lower()
        for key, col in col_map.items():
            if key in low:
                target_col = col
                break
        move_objs_to_collection(new_objs, target_col)
        print(f"[SPIDER-ALONE] Imported {fname} -> {target_col.name} ({len(new_objs)} objects)")
        imported += 1

    return imported

def setup_world_lighting():
    scene = bpy.context.scene
    if scene.world and scene.world.use_nodes:
        bg = scene.world.node_tree.nodes.get("Background")
        if bg:
            bg.inputs[0].default_value = ${cfg.bg}
            bg.inputs[1].default_value = 1.0

    light_col = get_or_create_collection("SPIDER_ALONE_Lights", get_or_create_collection("SPIDER_ALONE_STUDIO"))
    if not bpy.data.objects.get("SA_Sun_Key"):
        sun_data = bpy.data.lights.new(name="SA_Sun_Key", type='SUN')
        sun_data.energy = ${cfg.energy}
        sun_data.color = ${cfg.sun}
        sun_obj = bpy.data.objects.new(name="SA_Sun_Key", object_data=sun_data)
        sun_obj.rotation_euler = (${cfg.rotX}, 0.0, ${cfg.rotZ})
        light_col.objects.link(sun_obj)

def main():
    script_dir = os.path.dirname(bpy.data.filepath) if bpy.data.filepath else os.getcwd()
    try:
        if __file__:
            script_dir = os.path.dirname(os.path.abspath(__file__))
    except NameError:
        pass

    count = import_matching_glbs(script_dir)
    setup_world_lighting()

    # Switch 3D Viewport to Material Preview so textures & white Venom emblem show immediately
    for area in bpy.context.screen.areas:
        if area.type == 'VIEW_3D':
            for space in area.spaces:
                if space.type == 'VIEW_3D':
                    space.shading.type = 'MATERIAL'

    print(f"[SPIDER-ALONE] Selesai! {count} file .glb diimport.")
    print(f"[SPIDER-ALONE] Total Actions siap di-mix di NLA/Action Editor: {len(bpy.data.actions)}")
    for act in bpy.data.actions:
        print("  -", act.name)

main()
`;
}

export function triggerTextDownload(content: string, filename: string, mime = 'text/x-python'): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}
