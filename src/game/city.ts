import * as THREE from 'three';
import type { AABBCollider } from './types';
import type { CityTextures } from './textures';

export interface CityWorld {
  group: THREE.Group;
  colliders: AABBCollider[];
  raycastTargets: THREE.Object3D[];
  dispose: () => void;
}

function seededRand(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

export function createCityWorld(textures: CityTextures): CityWorld {
  const group = new THREE.Group();
  const colliders: AABBCollider[] = [];
  const raycastTargets: THREE.Object3D[] = [];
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

  // Large extended ground asphalt plane (no void edges)
  const groundMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.asphalt,
      roughness: 0.88,
      metalness: 0.06,
    })
  );
  const ground = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(460, 460)), groundMat);
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  group.add(ground);
  raycastTargets.push(ground);

  const sidewalkMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.sidewalk,
      roughness: 0.9,
      metalness: 0.02,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );
  const rooftopMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x3b404a,
      roughness: 0.92,
      metalness: 0.05,
    })
  );
  const parapetMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x2a2f39,
      roughness: 0.78,
      metalness: 0.15,
    })
  );
  const propMetalMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x626b7a,
      roughness: 0.42,
      metalness: 0.65,
    })
  );
  const laneLineMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xd9a844,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    })
  );
  const crosswalkMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xcbd2dd,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    })
  );

  // Facade materials (reuse across blocks for low draw calls)
  const facadeMats = textures.facades.map((tex, idx) =>
    trackMat(
      new THREE.MeshStandardMaterial({
        map: tex,
        roughness: idx === 0 || idx === 2 ? 0.34 : 0.72,
        metalness: idx === 0 || idx === 2 ? 0.48 : 0.08,
      })
    )
  );

  // Road grid parameters: 5x5 blocks leaving wide central boulevard at x=0, z=0
  const blockSize = 28;
  const roadWidth = 14;
  const pitch = blockSize + roadWidth; // 42 units
  const rand = seededRand(42077);

  // Shared dashed road markings (instanced for performance)
  const dashGeo = trackGeo(new THREE.PlaneGeometry(0.45, 3.2));
  dashGeo.rotateX(-Math.PI / 2);
  const dashPositions: THREE.Matrix4[] = [];
  const tempMat = new THREE.Matrix4();
  const tempQuat = new THREE.Quaternion();
  const rotY90 = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2);
  const tempScale = new THREE.Vector3(1, 1, 1);

  for (let i = -3; i <= 3; i++) {
    const roadCoord = i * pitch;
    for (let d = -168; d <= 168; d += 8) {
      tempMat.compose(new THREE.Vector3(roadCoord, 0.025, d), tempQuat, tempScale);
      dashPositions.push(tempMat.clone());
      tempMat.compose(new THREE.Vector3(d, 0.025, roadCoord), rotY90, tempScale);
      dashPositions.push(tempMat.clone());
    }
  }
  const dashInst = new THREE.InstancedMesh(dashGeo, laneLineMat, dashPositions.length);
  dashPositions.forEach((m, idx) => dashInst.setMatrixAt(idx, m));
  dashInst.computeBoundingSphere();
  group.add(dashInst);

  // Central crosswalks around origin intersection
  const cwGeo = trackGeo(new THREE.PlaneGeometry(1.1, 4.2));
  cwGeo.rotateX(-Math.PI / 2);
  const cwTransforms: THREE.Matrix4[] = [];
  for (let offset = -4.5; offset <= 4.5; offset += 2.25) {
    cwTransforms.push(new THREE.Matrix4().compose(new THREE.Vector3(offset, 0.026, 9.5), tempQuat, tempScale));
    cwTransforms.push(new THREE.Matrix4().compose(new THREE.Vector3(offset, 0.026, -9.5), tempQuat, tempScale));
    cwTransforms.push(new THREE.Matrix4().compose(new THREE.Vector3(9.5, 0.026, offset), rotY90, tempScale));
    cwTransforms.push(new THREE.Matrix4().compose(new THREE.Vector3(-9.5, 0.026, offset), rotY90, tempScale));
  }
  const cwInst = new THREE.InstancedMesh(cwGeo, crosswalkMat, cwTransforms.length);
  cwTransforms.forEach((m, idx) => cwInst.setMatrixAt(idx, m));
  cwInst.computeBoundingSphere();
  group.add(cwInst);

  // Reusable rooftop & street geometries
  const lampPoleGeo = trackGeo(new THREE.CylinderGeometry(0.08, 0.12, 6.2, 6));
  const lampArmGeo = trackGeo(new THREE.BoxGeometry(1.4, 0.1, 0.1));
  const lampBulbGeo = trackGeo(new THREE.BoxGeometry(0.6, 0.14, 0.3));
  const lampBulbMat = trackMat(
    new THREE.MeshBasicMaterial({ color: 0xffebb8 })
  );
  const treeTrunkGeo = trackGeo(new THREE.CylinderGeometry(0.22, 0.34, 2.8, 7));
  const treeTrunkMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x4b3828, roughness: 0.92 })
  );
  const treeCrownGeo = trackGeo(new THREE.DodecahedronGeometry(1.85, 0));
  const treeCrownMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x35623d, roughness: 0.85 })
  );

  const acUnitGeo = trackGeo(new THREE.BoxGeometry(2.4, 1.4, 2.0));
  const antennaGeo = trackGeo(new THREE.CylinderGeometry(0.08, 0.16, 11.0, 6));
  const skylightGeo = trackGeo(new THREE.ConeGeometry(2.4, 1.8, 4));
  skylightGeo.rotateY(Math.PI / 4);
  const skylightMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xaed4f5,
      roughness: 0.14,
      metalness: 0.72,
    })
  );
  const ductGeo = trackGeo(new THREE.BoxGeometry(4.8, 1.1, 1.15));
  const billboardGeo = trackGeo(new THREE.BoxGeometry(9.0, 4.2, 0.35));
  const billboardMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1e2c42,
      roughness: 0.5,
      metalness: 0.2,
    })
  );
  const billboardFrameMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x262b36,
      roughness: 0.45,
      metalness: 0.75,
    })
  );
  const sideWalkGeo = trackGeo(new THREE.BoxGeometry(blockSize, 0.22, blockSize));
  const parkGeo = trackGeo(new THREE.BoxGeometry(blockSize - 2, 0.24, blockSize - 2));
  const parkGrassMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.parkGrass,
      roughness: 0.94,
    })
  );

  const lampPositions: THREE.Vector3[] = [];
  const treePositions: THREE.Vector3[] = [];

  // Populate symmetric 6x6 city blocks around the central (0,0) intersection
  const blockCenters = [-105, -63, -21, 21, 63, 105];
  for (const cx of blockCenters) {
    for (const cz of blockCenters) {
      const distFromCenter = Math.hypot(cx, cz);

      const blockGroup = new THREE.Group();
      blockGroup.position.set(cx, 0, cz);
      group.add(blockGroup);

      // Sidewalk base platform
      const swMesh = new THREE.Mesh(sideWalkGeo, sidewalkMat);
      swMesh.position.y = 0.11;
      swMesh.receiveShadow = true;
      blockGroup.add(swMesh);

      // Streetlights & lush green trees at block corners (avenue ambiance)
      lampPositions.push(new THREE.Vector3(cx - blockSize * 0.45, 0.22, cz - blockSize * 0.45));
      lampPositions.push(new THREE.Vector3(cx + blockSize * 0.45, 0.22, cz + blockSize * 0.45));
      if (Math.abs(cx) <= 65 && Math.abs(cz) <= 65) {
        treePositions.push(new THREE.Vector3(cx - blockSize * 0.42, 0.22, cz + blockSize * 0.42));
        treePositions.push(new THREE.Vector3(cx + blockSize * 0.42, 0.22, cz - blockSize * 0.42));
      }

      // Make one downtown block a city park for visual contrast
      if (cx === -21 && cz === -63) {
        const grass = new THREE.Mesh(parkGeo, parkGrassMat);
        grass.position.y = 0.14;
        grass.receiveShadow = true;
        blockGroup.add(grass);

        const parkOffsets = [
          [-7, -7], [6, -8], [-8, 5], [7, 6], [0, -1], [-1, 8], [8, 0],
        ];
        parkOffsets.forEach(([ox, oz]) => {
          treePositions.push(new THREE.Vector3(cx + ox, 0.24, cz + oz));
        });
        continue;
      }

      // Decide building layout: 1 landmark skyscraper OR 2–3 varied buildings per block
      const isDowntown = distFromCenter < 75;
      const singleTower = isDowntown && rand() > 0.35;

      const addBuilding = (
        localX: number,
        localZ: number,
        w: number,
        d: number,
        h: number,
        matIndex: number
      ) => {
        const bGeo = trackGeo(new THREE.BoxGeometry(w, h, d));
        // Scale UV repeating nicely to world dimensions
        const bMat = facadeMats[matIndex];
        const building = new THREE.Mesh(bGeo, bMat);
        building.position.set(localX, 0.22 + h * 0.5, localZ);
        building.castShadow = true;
        building.receiveShadow = true;
        blockGroup.add(building);
        raycastTargets.push(building);

        // Rooftop slab + parapet trim for crisp silhouette
        const roof = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w + 0.3, 0.4, d + 0.3)), rooftopMat);
        roof.position.set(localX, 0.22 + h + 0.2, localZ);
        roof.receiveShadow = true;
        blockGroup.add(roof);
        raycastTargets.push(roof);

        const cap = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w + 0.6, 0.55, d + 0.6)), parapetMat);
        cap.position.set(localX, 0.22 + h + 0.05, localZ);
        blockGroup.add(cap);

        // Optional stepped setback crown or AC unit + antenna on taller buildings
        if (h > 42 && rand() > 0.35) {
          const crownH = 8 + rand() * 14;
          const crownW = w * 0.62;
          const crownD = d * 0.62;
          const crown = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(crownW, crownH, crownD)), bMat);
          crown.position.set(localX, 0.22 + h + 0.4 + crownH * 0.5, localZ);
          crown.castShadow = true;
          blockGroup.add(crown);
          raycastTargets.push(crown);

          colliders.push({
            minX: cx + localX - crownW * 0.5,
            maxX: cx + localX + crownW * 0.5,
            minY: 0.22 + h,
            maxY: 0.22 + h + 0.4 + crownH,
            minZ: cz + localZ - crownD * 0.5,
            maxZ: cz + localZ + crownD * 0.5,
          });

          if (rand() > 0.4) {
            const spire = new THREE.Mesh(antennaGeo, propMetalMat);
            spire.position.set(localX, 0.22 + h + 0.4 + crownH + 5.5, localZ);
            blockGroup.add(spire);
          }
        } else {
          // Detailed rooftop cluster: HVAC unit, glass pyramid skylight, duct bank, optional billboard
          const ac = new THREE.Mesh(acUnitGeo, propMetalMat);
          ac.position.set(localX + (rand() - 0.5) * w * 0.35, 0.22 + h + 1.1, localZ + (rand() - 0.5) * d * 0.35);
          blockGroup.add(ac);

          if (rand() > 0.35) {
            const sky = new THREE.Mesh(skylightGeo, skylightMat);
            sky.position.set(localX - w * 0.16, 0.22 + h + 1.25, localZ + d * 0.16);
            blockGroup.add(sky);
          }
          if (rand() > 0.4) {
            const duct = new THREE.Mesh(ductGeo, propMetalMat);
            duct.position.set(localX + w * 0.1, 0.22 + h + 0.9, localZ - d * 0.18);
            blockGroup.add(duct);
          }
          if (rand() > 0.62 && w >= 12) {
            const bb = new THREE.Mesh(billboardGeo, billboardMat);
            bb.position.set(localX, 0.22 + h + 3.4, localZ + d * 0.42);
            blockGroup.add(bb);
            const postL = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.28, 3.0, 0.28)), billboardFrameMat);
            postL.position.set(localX - 3.2, 0.22 + h + 1.9, localZ + d * 0.42);
            const postR = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.28, 3.0, 0.28)), billboardFrameMat);
            postR.position.set(localX + 3.2, 0.22 + h + 1.9, localZ + d * 0.42);
            blockGroup.add(postL, postR);
          }
        }

        // Exact world-space AABB collider matching main tower
        colliders.push({
          minX: cx + localX - w * 0.5,
          maxX: cx + localX + w * 0.5,
          minY: 0,
          maxY: 0.22 + h + 0.4,
          minZ: cz + localZ - d * 0.5,
          maxZ: cz + localZ + d * 0.5,
        });
      };

      if (singleTower) {
        const w = 15 + rand() * 5;
        const d = 15 + rand() * 5;
        const h = 44 + rand() * 42;
        const matIdx = Math.floor(rand() * 3); // Sleek skyscrapers downtown
        addBuilding(0, 0, w, d, h, matIdx);
      } else {
        // Two mid-rise/commercial structures separated by a narrow alley
        const h1 = (isDowntown ? 28 : 16) + rand() * (isDowntown ? 30 : 22);
        const h2 = (isDowntown ? 22 : 12) + rand() * (isDowntown ? 26 : 20);
        const splitHorizontal = rand() > 0.5;
        const mat1 = Math.floor(rand() * facadeMats.length);
        const mat2 = Math.floor(rand() * facadeMats.length);
        if (splitHorizontal) {
          addBuilding(-6.2, 0, 9.6, 19.5, h1, mat1);
          addBuilding(6.2, 0, 9.6, 19.5, h2, mat2);
        } else {
          addBuilding(0, -6.2, 19.5, 9.6, h1, mat1);
          addBuilding(0, 6.2, 19.5, 9.6, h2, mat2);
        }
      }
    }
  }

  // Build instanced streetlights
  const poles = new THREE.InstancedMesh(lampPoleGeo, propMetalMat, lampPositions.length);
  const arms = new THREE.InstancedMesh(lampArmGeo, propMetalMat, lampPositions.length);
  const bulbs = new THREE.InstancedMesh(lampBulbGeo, lampBulbMat, lampPositions.length);
  lampPositions.forEach((p, idx) => {
    poles.setMatrixAt(idx, new THREE.Matrix4().makeTranslation(p.x, p.y + 3.1, p.z));
    arms.setMatrixAt(idx, new THREE.Matrix4().makeTranslation(p.x + 0.65, p.y + 6.15, p.z));
    bulbs.setMatrixAt(idx, new THREE.Matrix4().makeTranslation(p.x + 1.1, p.y + 6.08, p.z));
  });
  poles.computeBoundingSphere();
  arms.computeBoundingSphere();
  bulbs.computeBoundingSphere();
  group.add(poles, arms, bulbs);

  // Build instanced park trees
  if (treePositions.length > 0) {
    const trunks = new THREE.InstancedMesh(treeTrunkGeo, treeTrunkMat, treePositions.length);
    const crowns = new THREE.InstancedMesh(treeCrownGeo, treeCrownMat, treePositions.length);
    const tint = new THREE.Color();
    treePositions.forEach((p, idx) => {
      const s = 0.85 + rand() * 0.35;
      trunks.setMatrixAt(idx, new THREE.Matrix4().compose(new THREE.Vector3(p.x, p.y + 1.4 * s, p.z), tempQuat, new THREE.Vector3(s, s, s)));
      crowns.setMatrixAt(idx, new THREE.Matrix4().compose(new THREE.Vector3(p.x, p.y + 3.6 * s, p.z), tempQuat, new THREE.Vector3(s, s * 1.1, s)));
      tint.setHSL(0.32 + (rand() - 0.5) * 0.04, 0.35, 0.28 + rand() * 0.1);
      crowns.setColorAt(idx, tint);
    });
    trunks.computeBoundingSphere();
    crowns.computeBoundingSphere();
    group.add(trunks, crowns);
  }

  // Distant outer skyline ring so horizon never feels abruptly empty
  const skylineMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1b2433,
      roughness: 0.7,
      metalness: 0.25,
    })
  );
  const skylineGeo = trackGeo(new THREE.BoxGeometry(1, 1, 1));
  const ringCount = 36;
  const ringMesh = new THREE.InstancedMesh(skylineGeo, skylineMat, ringCount);
  for (let i = 0; i < ringCount; i++) {
    const angle = (i / ringCount) * Math.PI * 2;
    const radius = 155 + rand() * 40;
    const w = 18 + rand() * 16;
    const d = 18 + rand() * 16;
    const h = 38 + rand() * 75;
    ringMesh.setMatrixAt(
      i,
      new THREE.Matrix4().compose(
        new THREE.Vector3(Math.cos(angle) * radius, h * 0.5, Math.sin(angle) * radius),
        new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), angle),
        new THREE.Vector3(w, h, d)
      )
    );
  }
  ringMesh.computeBoundingSphere();
  group.add(ringMesh);

  return {
    group,
    colliders,
    raycastTargets,
    dispose: () => {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
    },
  };
}
