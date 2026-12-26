import * as THREE from 'three';

interface SparkParticle {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
}

interface ShockRing {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
  maxScale: number;
}

export class VfxSystem {
  public group = new THREE.Group();
  private sparks: SparkParticle[] = [];
  private rings: ShockRing[] = [];
  private geometries: THREE.BufferGeometry[] = [];
  private materials: THREE.Material[] = [];

  private sparkGeo: THREE.OctahedronGeometry;
  private sparkMatHit: THREE.MeshBasicMaterial;
  private sparkMatWeb: THREE.MeshBasicMaterial;
  private sparkMatSkill: THREE.MeshBasicMaterial;

  private ringGeo: THREE.RingGeometry;
  private ringMatCyan: THREE.MeshBasicMaterial;
  private ringMatWhite: THREE.MeshBasicMaterial;
  private ringMatRed: THREE.MeshBasicMaterial;

  private selectRing: THREE.Mesh;

  constructor() {
    this.sparkGeo = new THREE.OctahedronGeometry(0.12, 0);
    this.sparkMatHit = new THREE.MeshBasicMaterial({ color: 0xffd066 });
    this.sparkMatWeb = new THREE.MeshBasicMaterial({ color: 0xf4f8ff });
    this.sparkMatSkill = new THREE.MeshBasicMaterial({ color: 0x52c4ff });

    this.ringGeo = new THREE.RingGeometry(0.6, 0.95, 28);
    this.ringGeo.rotateX(-Math.PI / 2);
    this.ringMatCyan = new THREE.MeshBasicMaterial({
      color: 0x52c4ff,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.ringMatWhite = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.ringMatRed = new THREE.MeshBasicMaterial({
      color: 0xff4757,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
      depthWrite: false,
    });

    this.geometries.push(this.sparkGeo, this.ringGeo);
    this.materials.push(
      this.sparkMatHit,
      this.sparkMatWeb,
      this.sparkMatSkill,
      this.ringMatCyan,
      this.ringMatWhite,
      this.ringMatRed
    );

    // Pre-allocate spark pool
    for (let i = 0; i < 48; i++) {
      const mesh = new THREE.Mesh(this.sparkGeo, this.sparkMatHit);
      mesh.visible = false;
      this.group.add(mesh);
      this.sparks.push({
        mesh,
        vel: new THREE.Vector3(),
        life: 0,
        maxLife: 0.35,
      });
    }

    // Pre-allocate shockwave ring pool
    for (let i = 0; i < 8; i++) {
      const mat = this.ringMatCyan.clone();
      this.materials.push(mat);
      const mesh = new THREE.Mesh(this.ringGeo, mat);
      mesh.visible = false;
      this.group.add(mesh);
      this.rings.push({
        mesh,
        life: 0,
        maxLife: 0.5,
        maxScale: 5,
      });
    }

    // Ground selection indicator ring for click-to-inspect NPCs/enemies/cars
    const selGeo = new THREE.RingGeometry(0.95, 1.18, 28);
    selGeo.rotateX(-Math.PI / 2);
    const selMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.geometries.push(selGeo);
    this.materials.push(selMat);
    this.selectRing = new THREE.Mesh(selGeo, selMat);
    this.selectRing.visible = false;
    this.group.add(this.selectRing);
  }

  public spawnBurst(pos: THREE.Vector3, count: number, color: 'hit' | 'web' | 'skill', speed = 9): void {
    const mat =
      color === 'hit' ? this.sparkMatHit : color === 'skill' ? this.sparkMatSkill : this.sparkMatWeb;
    let spawned = 0;
    for (let i = 0; i < this.sparks.length && spawned < count; i++) {
      const p = this.sparks[i];
      if (p.life > 0) continue;
      p.mesh.material = mat;
      p.mesh.position.copy(pos);
      const theta = Math.random() * Math.PI * 2;
      const phi = (Math.random() - 0.25) * Math.PI;
      const spd = speed * (0.45 + Math.random() * 0.75);
      p.vel.set(Math.cos(theta) * Math.cos(phi) * spd, Math.abs(Math.sin(phi)) * spd + 1.5, Math.sin(theta) * Math.cos(phi) * spd);
      p.life = 0.28 + Math.random() * 0.22;
      p.maxLife = p.life;
      p.mesh.scale.setScalar(0.8 + Math.random() * 0.9);
      p.mesh.visible = true;
      spawned++;
    }
  }

  public spawnRing(pos: THREE.Vector3, maxScale: number, duration: number, color: 'cyan' | 'white' | 'red'): void {
    for (let i = 0; i < this.rings.length; i++) {
      const r = this.rings[i];
      if (r.life > 0) continue;
      const mat = r.mesh.material as THREE.MeshBasicMaterial;
      mat.color.setHex(color === 'cyan' ? 0x52c4ff : color === 'red' ? 0xff4757 : 0xffffff);
      mat.opacity = 0.9;
      r.mesh.position.set(pos.x, pos.y + 0.14, pos.z);
      r.mesh.scale.setScalar(0.35);
      r.life = duration;
      r.maxLife = duration;
      r.maxScale = maxScale;
      r.mesh.visible = true;
      return;
    }
  }

  public updateSelectionRing(targetPos: THREE.Vector3 | null, radius: number, kind: 'npc' | 'enemy' | 'car'): void {
    if (!targetPos) {
      this.selectRing.visible = false;
      return;
    }
    this.selectRing.visible = true;
    this.selectRing.position.set(targetPos.x, 0.12, targetPos.z);
    this.selectRing.scale.setScalar(radius);
    const mat = this.selectRing.material as THREE.MeshBasicMaterial;
    mat.color.setHex(kind === 'enemy' ? 0xff4757 : kind === 'car' ? 0xfbbf24 : 0x38bdf8);
  }

  public update(delta: number): void {
    for (let i = 0; i < this.sparks.length; i++) {
      const p = this.sparks[i];
      if (p.life <= 0) continue;
      p.life -= delta;
      if (p.life <= 0) {
        p.mesh.visible = false;
        continue;
      }
      p.vel.y -= 14 * delta;
      p.mesh.position.addScaledVector(p.vel, delta);
      p.mesh.rotation.x += 8 * delta;
      p.mesh.rotation.y += 6 * delta;
      const s = Math.max(0.01, p.life / p.maxLife);
      p.mesh.scale.setScalar(s * 1.15);
    }

    for (let i = 0; i < this.rings.length; i++) {
      const r = this.rings[i];
      if (r.life <= 0) continue;
      r.life -= delta;
      if (r.life <= 0) {
        r.mesh.visible = false;
        continue;
      }
      const t = 1 - r.life / r.maxLife;
      const eased = 1 - Math.pow(1 - t, 2.5);
      r.mesh.scale.setScalar(0.35 + eased * r.maxScale);
      (r.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - t) * 0.9;
    }
  }

  public dispose(): void {
    this.geometries.forEach((g) => g.dispose());
    this.materials.forEach((m) => m.dispose());
  }
}
