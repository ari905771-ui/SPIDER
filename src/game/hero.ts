import * as THREE from 'three';
import type { HeroSuitId } from './types';

export interface HeroRig {
  root: THREE.Group;
  body: THREE.Group; // Hips pivot
  spine: THREE.Group; // Torso/Chest pivot
  head: THREE.Group;
  leftArmPivot: THREE.Group; // Left shoulder
  leftElbowPivot: THREE.Group; // Left elbow
  rightArmPivot: THREE.Group; // Right shoulder
  rightElbowPivot: THREE.Group; // Right elbow
  leftLegPivot: THREE.Group; // Left hip
  leftKneePivot: THREE.Group; // Left knee
  leftAnklePivot: THREE.Group; // Left ankle (pointed toes / flat stance)
  rightLegPivot: THREE.Group; // Right hip
  rightKneePivot: THREE.Group; // Right knee
  rightAnklePivot: THREE.Group; // Right ankle (pointed toes / flat stance)
  handWorldAnchor: THREE.Object3D;
  leftHandWorldAnchor: THREE.Object3D;
  contactShadow: THREE.Mesh;
  powerRingMat: THREE.MeshBasicMaterial;
  setSuit: (suitId: HeroSuitId) => void;
  getSuit: () => HeroSuitId;
  dispose: () => void;
}

export function createHeroRig(
  suitWeave: THREE.CanvasTexture,
  backEmblem: THREE.CanvasTexture,
  venomWeave: THREE.CanvasTexture,
  venomEmblem: THREE.CanvasTexture,
  shadowTex: THREE.CanvasTexture
): HeroRig {
  const root = new THREE.Group();
  root.name = 'SpiderAlone_Hero';

  // Forward direction in local space is -Z (face, chest, toes face -Z; back emblem & heels face +Z)
  const body = new THREE.Group();
  body.name = 'Hero_Hips';
  root.add(body);

  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  // Primary suit material (sleek satin-obsidian Venom symbiote finish — NOT plastic chrome!)
  const primaryMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x0e121a,
      map: venomWeave,
      roughness: 0.4,
      metalness: 0.14,
      clearcoat: 0.36,
      clearcoatRoughness: 0.32,
    })
  );

  // Secondary suit material (abdomen/biceps/thighs/pelvis subtle tonal contrast)
  const secondaryMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x151b26,
      map: venomWeave,
      roughness: 0.46,
      metalness: 0.12,
      clearcoat: 0.25,
      clearcoatRoughness: 0.38,
    })
  );

  // Subtle accent trim (wrist cuffs & sleek symbiote ribs)
  const accentMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x20293a,
      roughness: 0.34,
      metalness: 0.42,
    })
  );

  // Glowing iconic crisp white Venom / Spider lenses
  const lensMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xf9fcff,
      roughness: 0.08,
      metalness: 0.08,
      clearcoat: 0.9,
      emissive: 0xe8f3ff,
      emissiveIntensity: 0.72,
      side: THREE.DoubleSide,
    })
  );

  // Dark matte frame hugging the eye lenses flush to the skull
  const eyeFrameMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x05070b,
      roughness: 0.42,
      metalness: 0.2,
      side: THREE.DoubleSide,
    })
  );

  // Back & front spider emblems (swapped cleanly per suit!)
  const backEmblemMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: venomEmblem,
      transparent: true,
      alphaTest: 0.08,
      side: THREE.DoubleSide,
    })
  );
  const frontEmblemMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: venomEmblem,
      transparent: true,
      alphaTest: 0.08,
      side: THREE.DoubleSide,
    })
  );

  // Iconic white back-of-hand symbiote shooter patches
  const patchMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf4f8ff,
      roughness: 0.28,
      metalness: 0.06,
      emissive: 0xdceaff,
      emissiveIntensity: 0.25,
    })
  );

  // Active energy ring glow on wrists during swing / SERBU / HEMPAS
  const powerRingMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xe2eeff,
      transparent: true,
      opacity: 0.0,
    })
  );

  const handPatchMeshes: THREE.Mesh[] = [];
  const symbioteAccentMeshes: THREE.Mesh[] = [];

  // Smooth athletic Pelvis / Hips (zero protruding spheres!)
  const pelvis = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.2, 16, 12)), secondaryMat);
  pelvis.name = 'Pelvis_Mesh';
  pelvis.scale.set(1.06, 0.74, 0.74);
  pelvis.position.set(0, 0.88, 0);
  pelvis.castShadow = true;
  body.add(pelvis);

  const belt = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.18, 0.028, 10, 22)), primaryMat);
  belt.rotation.x = Math.PI / 2;
  belt.scale.set(1.12, 0.78, 1.0);
  belt.position.set(0, 0.965, 0);
  body.add(belt);

  // Articulated Spine / Athletic V-Taper Torso pivoting above waist (y = 0.96)
  const spine = new THREE.Group();
  spine.name = 'Hero_Spine';
  spine.position.set(0, 0.96, 0);
  body.add(spine);

  // Smooth tapered abdomen overlapping pelvis seamlessly
  const abdomen = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.205, 0.172, 0.34, 16)), secondaryMat);
  abdomen.scale.set(1.06, 1.0, 0.72);
  abdomen.position.set(0, 0.14, 0);
  abdomen.castShadow = true;
  spine.add(abdomen);

  // Clean broad athletic chest/back torso (smooth flat-rounded upper back on +Z, pecs ONLY on front -Z!)
  const chest = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.245, 20, 14)), primaryMat);
  chest.scale.set(1.12, 0.88, 0.68);
  chest.position.set(0, 0.39, 0);
  chest.castShadow = true;
  spine.add(chest);

  // Subtle front pectoral contour on -Z ONLY (keeps +Z back smooth & unmistakably a back!)
  for (const side of [-1, 1] as const) {
    const pec = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.115, 12, 10)), primaryMat);
    pec.scale.set(1.08, 0.72, 0.56);
    pec.position.set(side * 0.095, 0.41, -0.115);
    spine.add(pec);

    // Smooth athletic shoulder slope (trapezius)
    const trap = new THREE.Mesh(trackGeo(new THREE.CapsuleGeometry(0.064, 0.13, 6, 10)), primaryMat);
    trap.position.set(side * 0.145, 0.55, 0.0);
    trap.rotation.z = side * 0.95;
    spine.add(trap);

    // Subtle sleek collar ridge along shoulders in Venom mode (hugs anatomy, no sticking-out horns!)
    const ridge = new THREE.Mesh(trackGeo(new THREE.CapsuleGeometry(0.022, 0.14, 6, 8)), accentMat);
    ridge.position.set(side * 0.19, 0.54, 0.05);
    ridge.rotation.set(0.18, 0, side * 0.85);
    spine.add(ridge);
    symbioteAccentMeshes.push(ridge);
  }

  // Sweeping bold spider emblems flush on front chest (-Z) & smooth upper back (+Z)
  const frontDecal = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(0.4, 0.4)), frontEmblemMat);
  frontDecal.position.set(0, 0.39, -0.186);
  frontDecal.rotation.y = Math.PI;
  spine.add(frontDecal);

  const backDecal = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(0.42, 0.42)), backEmblemMat);
  backDecal.position.set(0, 0.39, 0.172);
  spine.add(backDecal);

  // Muscular Neck + Sculpted Head (facing -Z!)
  const neck = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.078, 0.102, 0.17, 12)), primaryMat);
  neck.position.set(0, 0.59, 0);
  neck.castShadow = true;
  spine.add(neck);

  const head = new THREE.Group();
  head.name = 'Hero_Head';
  head.position.set(0, 0.72, 0);
  spine.add(head);

  const skull = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.16, 20, 16)), primaryMat);
  skull.scale.set(0.94, 1.08, 1.0);
  skull.castShadow = true;
  head.add(skull);

  // Sleek subtle tapered chin/jaw on front (-Z)
  const jaw = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.102, 14, 10)), primaryMat);
  jaw.scale.set(0.9, 0.84, 1.02);
  jaw.position.set(0, -0.075, -0.042);
  head.add(jaw);

  // Iconic sharp white Venom / Spider lenses hugged FLUSH tight onto the front (-Z) skull curve!
  const buildEye = (side: -1 | 1) => {
    const shape = new THREE.Shape();
    // Centered symmetric sleek almond eye shape so it never sticks past the head silhouette
    shape.moveTo(-0.056, -0.008);
    shape.quadraticCurveTo(0, -0.036, 0.056, 0.006);
    shape.quadraticCurveTo(0.005, 0.034, -0.056, -0.008);
    shape.closePath();

    const eyeGeo = trackGeo(new THREE.ShapeGeometry(shape, 10));
    const frameGeo = trackGeo(new THREE.ShapeGeometry(shape, 10));

    const eyeFrame = new THREE.Mesh(frameGeo, eyeFrameMat);
    eyeFrame.position.set(side * 0.056, 0.022, -0.146);
    eyeFrame.scale.set(1.14, 1.24, 1);
    eyeFrame.rotation.order = 'YXZ';
    eyeFrame.rotation.set(0.06, Math.PI - side * 0.36, -side * 0.42);
    head.add(eyeFrame);

    const eyeMesh = new THREE.Mesh(eyeGeo, lensMat);
    eyeMesh.position.set(side * 0.056, 0.022, -0.151);
    eyeMesh.scale.set(0.98, 1.02, 1);
    eyeMesh.rotation.order = 'YXZ';
    eyeMesh.rotation.set(0.06, Math.PI - side * 0.36, -side * 0.42);
    head.add(eyeMesh);
  };
  buildEye(-1);
  buildEye(1);

  // Articulated seamless 2-bone athletic Arms (Shoulder -> Elbow -> Forearm -> Hand)
  const makeArm = (side: -1 | 1) => {
    const shoulderPivot = new THREE.Group();
    shoulderPivot.name = side < 0 ? 'Shoulder_L' : 'Shoulder_R';
    shoulderPivot.position.set(side * 0.295, 0.48, 0);

    const deltoid = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.106, 14, 12)), primaryMat);
    deltoid.scale.set(0.98, 1.05, 0.94);
    deltoid.castShadow = true;
    shoulderPivot.add(deltoid);

    const upperArm = new THREE.Mesh(trackGeo(new THREE.CapsuleGeometry(0.068, 0.21, 8, 12)), secondaryMat);
    upperArm.position.set(0, -0.155, 0);
    upperArm.castShadow = true;
    shoulderPivot.add(upperArm);

    const elbowPivot = new THREE.Group();
    elbowPivot.name = side < 0 ? 'Elbow_L' : 'Elbow_R';
    elbowPivot.position.set(0, -0.305, 0);
    shoulderPivot.add(elbowPivot);

    const elbowCap = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.065, 12, 10)), primaryMat);
    elbowPivot.add(elbowCap);

    const forearm = new THREE.Mesh(trackGeo(new THREE.CapsuleGeometry(0.06, 0.2, 8, 12)), primaryMat);
    forearm.position.set(0, -0.145, 0);
    forearm.castShadow = true;
    elbowPivot.add(forearm);

    // Subtle sleek cuff ring / web-shooter
    const webShooter = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.056, 0.014, 8, 14)), accentMat);
    webShooter.rotation.x = Math.PI / 2;
    webShooter.position.set(0, -0.255, 0);
    elbowPivot.add(webShooter);

    const energyRing = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.078, 0.013, 8, 14)), powerRingMat);
    energyRing.rotation.x = Math.PI / 2;
    energyRing.position.set(0, -0.275, 0);
    elbowPivot.add(energyRing);

    const hand = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.056, 12, 10)), primaryMat);
    hand.scale.set(0.88, 1.12, 0.72);
    hand.position.set(0, -0.315, 0);
    elbowPivot.add(hand);

    // Iconic white symbiote hand-back web patch (smooth rounded oval, zero boxy edges!)
    const patch = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.025, 10, 8)), patchMat);
    patch.scale.set(0.95, 1.0, 0.36);
    patch.position.set(0, -0.31, 0.036);
    elbowPivot.add(patch);
    handPatchMeshes.push(patch);

    spine.add(shoulderPivot);
    return { shoulderPivot, elbowPivot };
  };

  const leftArm = makeArm(-1);
  const rightArm = makeArm(1);

  const handWorldAnchor = new THREE.Object3D();
  handWorldAnchor.position.set(0, -0.32, 0);
  rightArm.elbowPivot.add(handWorldAnchor);

  const leftHandWorldAnchor = new THREE.Object3D();
  leftHandWorldAnchor.position.set(0, -0.32, 0);
  leftArm.elbowPivot.add(leftHandWorldAnchor);

  // Articulated seamless 2-bone muscular Legs (Hip -> Knee -> Shin -> Ankle -> Forward Boot)
  const makeLeg = (side: -1 | 1) => {
    const hipPivot = new THREE.Group();
    hipPivot.name = side < 0 ? 'Hip_L' : 'Hip_R';
    hipPivot.position.set(side * 0.125, 0.84, 0);

    const hipCap = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.104, 14, 12)), secondaryMat);
    hipPivot.add(hipCap);

    const thigh = new THREE.Mesh(trackGeo(new THREE.CapsuleGeometry(0.088, 0.28, 8, 12)), secondaryMat);
    thigh.position.set(0, -0.21, 0);
    thigh.castShadow = true;
    hipPivot.add(thigh);

    const kneePivot = new THREE.Group();
    kneePivot.name = side < 0 ? 'Knee_L' : 'Knee_R';
    kneePivot.position.set(0, -0.42, 0);
    hipPivot.add(kneePivot);

    const kneeCap = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.078, 12, 10)), primaryMat);
    kneePivot.add(kneeCap);

    const shin = new THREE.Mesh(trackGeo(new THREE.CapsuleGeometry(0.07, 0.26, 8, 12)), primaryMat);
    shin.position.set(0, -0.19, 0);
    shin.castShadow = true;
    kneePivot.add(shin);

    const anklePivot = new THREE.Group();
    anklePivot.name = side < 0 ? 'Ankle_L' : 'Ankle_R';
    anklePivot.position.set(0, -0.37, 0);
    kneePivot.add(anklePivot);

    const ankle = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.062, 10, 8)), primaryMat);
    anklePivot.add(ankle);

    // Sleek rounded boot unmistakably pointing FORWARD (-Z) with heel flush under ankle
    const boot = new THREE.Mesh(trackGeo(new THREE.CapsuleGeometry(0.06, 0.135, 8, 12)), primaryMat);
    boot.rotation.x = Math.PI / 2;
    boot.scale.set(1.04, 1.0, 0.78);
    boot.position.set(0, -0.02, -0.065);
    boot.castShadow = true;
    anklePivot.add(boot);

    body.add(hipPivot);
    return { hipPivot, kneePivot, anklePivot };
  };

  const leftLeg = makeLeg(-1);
  const rightLeg = makeLeg(1);

  let currentSuit: HeroSuitId = 'venom';

  const setSuit = (suitId: HeroSuitId): void => {
    currentSuit = suitId;
    if (suitId === 'venom') {
      // Sleek obsidian-black Venom / Symbiote suit with crisp WHITE spider & glowing eyes
      primaryMat.color.setHex(0x0d1119);
      primaryMat.map = venomWeave;
      primaryMat.roughness = 0.4;
      primaryMat.metalness = 0.14;
      primaryMat.clearcoat = 0.36;
      primaryMat.needsUpdate = true;

      secondaryMat.color.setHex(0x141a26);
      secondaryMat.map = venomWeave;
      secondaryMat.roughness = 0.46;
      secondaryMat.metalness = 0.12;
      secondaryMat.clearcoat = 0.25;
      secondaryMat.needsUpdate = true;

      accentMat.color.setHex(0x20293a);
      lensMat.emissive.setHex(0xe8f3ff);
      lensMat.emissiveIntensity = 0.72;

      backEmblemMat.map = venomEmblem;
      backEmblemMat.needsUpdate = true;
      frontEmblemMat.map = venomEmblem;
      frontEmblemMat.needsUpdate = true;
      frontDecal.visible = true;

      powerRingMat.color.setHex(0xe2eeff);
      symbioteAccentMeshes.forEach((m) => (m.visible = true));
      handPatchMeshes.forEach((m) => (m.visible = true));
    } else if (suitId === 'stealth') {
      // Tactical matte carbon black Stealth Spider suit
      primaryMat.color.setHex(0x14171d);
      primaryMat.map = null;
      primaryMat.roughness = 0.62;
      primaryMat.metalness = 0.16;
      primaryMat.clearcoat = 0.1;
      primaryMat.needsUpdate = true;

      secondaryMat.color.setHex(0x1f242e);
      secondaryMat.map = null;
      secondaryMat.roughness = 0.7;
      secondaryMat.metalness = 0.14;
      secondaryMat.clearcoat = 0.08;
      secondaryMat.needsUpdate = true;

      accentMat.color.setHex(0x2f3645);
      lensMat.emissive.setHex(0xfff0d6);
      lensMat.emissiveIntensity = 0.5;

      backEmblemMat.map = venomEmblem;
      backEmblemMat.needsUpdate = true;
      frontEmblemMat.map = venomEmblem;
      frontEmblemMat.needsUpdate = true;
      frontDecal.visible = true;

      powerRingMat.color.setHex(0x52c4ff);
      symbioteAccentMeshes.forEach((m) => (m.visible = false));
      handPatchMeshes.forEach((m) => (m.visible = false));
    } else {
      // Classic crimson-and-blue Spider suit
      primaryMat.color.setHex(0xd91f2a);
      primaryMat.map = suitWeave;
      primaryMat.roughness = 0.52;
      primaryMat.metalness = 0.08;
      primaryMat.clearcoat = 0.12;
      primaryMat.needsUpdate = true;

      secondaryMat.color.setHex(0x193f8f);
      secondaryMat.map = null;
      secondaryMat.roughness = 0.58;
      secondaryMat.metalness = 0.1;
      secondaryMat.clearcoat = 0.1;
      secondaryMat.needsUpdate = true;

      accentMat.color.setHex(0x222732);
      lensMat.emissive.setHex(0xe6f0ff);
      lensMat.emissiveIntensity = 0.35;

      backEmblemMat.map = backEmblem;
      backEmblemMat.needsUpdate = true;
      frontEmblemMat.map = backEmblem;
      frontEmblemMat.needsUpdate = true;
      frontDecal.visible = false;

      powerRingMat.color.setHex(0x52c4ff);
      symbioteAccentMeshes.forEach((m) => (m.visible = false));
      handPatchMeshes.forEach((m) => (m.visible = false));
    }
  };

  setSuit('venom');

  const contactShadow = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(1.35, 1.35)),
    trackMat(
      new THREE.MeshBasicMaterial({
        map: shadowTex,
        transparent: true,
        depthWrite: false,
        opacity: 0.58,
      })
    )
  );
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.position.y = 0.03;

  return {
    root,
    body,
    spine,
    head,
    leftArmPivot: leftArm.shoulderPivot,
    leftElbowPivot: leftArm.elbowPivot,
    rightArmPivot: rightArm.shoulderPivot,
    rightElbowPivot: rightArm.elbowPivot,
    leftLegPivot: leftLeg.hipPivot,
    leftKneePivot: leftLeg.kneePivot,
    leftAnklePivot: leftLeg.anklePivot,
    rightLegPivot: rightLeg.hipPivot,
    rightKneePivot: rightLeg.kneePivot,
    rightAnklePivot: rightLeg.anklePivot,
    handWorldAnchor,
    leftHandWorldAnchor,
    contactShadow,
    powerRingMat,
    setSuit,
    getSuit: () => currentSuit,
    dispose: () => {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
    },
  };
}
