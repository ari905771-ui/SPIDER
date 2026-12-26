import * as THREE from 'three';

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  anisotropy: number,
  repeatX = 1,
  repeatY = 1,
  isColor = true
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  if (isColor) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

export interface CityTextures {
  asphalt: THREE.CanvasTexture;
  sidewalk: THREE.CanvasTexture;
  parkGrass: THREE.CanvasTexture;
  facades: THREE.CanvasTexture[];
  suitWeave: THREE.CanvasTexture;
  backEmblem: THREE.CanvasTexture;
  venomWeave: THREE.CanvasTexture;
  venomEmblem: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  dispose: () => void;
}

function createFacadeTexture(
  anisotropy: number,
  wallColor: string,
  frameColor: string,
  windowDark: string,
  windowLit: string,
  windowWarm: string,
  cols: number,
  rows: number,
  litChance: number,
  seedOffset: number
): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 512);
  ctx.fillStyle = wallColor;
  ctx.fillRect(0, 0, 512, 512);

  // Subtle horizontal concrete bands
  const cellW = 512 / cols;
  const cellH = 512 / rows;

  for (let r = 0; r < rows; r++) {
    ctx.fillStyle = frameColor;
    ctx.fillRect(0, r * cellH, 512, Math.max(2, cellH * 0.14));

    for (let c = 0; c < cols; c++) {
      const hash = Math.sin((r * 13.7 + c * 7.3 + seedOffset * 31.1) * 43758.5453);
      const frac = hash - Math.floor(hash);
      const padX = cellW * 0.14;
      const padY = cellH * 0.22;
      const x = c * cellW + padX;
      const y = r * cellH + padY;
      const w = cellW - padX * 2;
      const h = cellH - padY * 1.45;

      if (frac < litChance * 0.45) {
        ctx.fillStyle = windowWarm;
      } else if (frac < litChance) {
        ctx.fillStyle = windowLit;
      } else {
        ctx.fillStyle = windowDark;
      }
      ctx.fillRect(x, y, w, h);

      // Subtle window reflection sheen
      ctx.fillStyle = 'rgba(200, 225, 255, 0.08)';
      ctx.fillRect(x, y, w * 0.45, h);

      // Mullion divider
      ctx.fillStyle = frameColor;
      ctx.fillRect(x + w * 0.48, y, Math.max(1, w * 0.06), h);
    }
  }

  return finalizeTexture(canvas, anisotropy, 1, 1, true);
}

export function createProceduralTextures(renderer: THREE.WebGLRenderer): CityTextures {
  const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());

  // 1. Asphalt road texture
  const [asphCanvas, asphCtx] = makeCanvas(512, 512);
  asphCtx.fillStyle = '#242830';
  asphCtx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 6500; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const shade = 28 + Math.floor(Math.random() * 24);
    asphCtx.fillStyle = `rgb(${shade}, ${shade + 2}, ${shade + 6})`;
    asphCtx.fillRect(x, y, 2, 2);
  }
  const asphalt = finalizeTexture(asphCanvas, maxAniso, 24, 24, true);

  // 2. Sidewalk concrete tile texture
  const [swCanvas, swCtx] = makeCanvas(256, 256);
  swCtx.fillStyle = '#6c7380';
  swCtx.fillRect(0, 0, 256, 256);
  swCtx.strokeStyle = '#505663';
  swCtx.lineWidth = 3;
  for (let i = 0; i <= 256; i += 64) {
    swCtx.beginPath();
    swCtx.moveTo(i, 0);
    swCtx.lineTo(i, 256);
    swCtx.stroke();
    swCtx.beginPath();
    swCtx.moveTo(0, i);
    swCtx.lineTo(256, i);
    swCtx.stroke();
  }
  for (let i = 0; i < 1200; i++) {
    const v = 96 + Math.floor(Math.random() * 26);
    swCtx.fillStyle = `rgba(${v},${v + 2},${v + 5},0.35)`;
    swCtx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
  }
  const sidewalk = finalizeTexture(swCanvas, maxAniso, 2, 2, true);

  // 3. Park grass texture
  const [grassCanvas, grassCtx] = makeCanvas(256, 256);
  grassCtx.fillStyle = '#2d4d34';
  grassCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 3000; i++) {
    const g = 65 + Math.floor(Math.random() * 38);
    grassCtx.fillStyle = `rgb(${32 + Math.floor(Math.random() * 20)}, ${g}, ${38 + Math.floor(Math.random() * 18)})`;
    grassCtx.fillRect(Math.random() * 256, Math.random() * 256, 3, 3);
  }
  const parkGrass = finalizeTexture(grassCanvas, maxAniso, 4, 4, true);

  // 4. Four crisp metropolitan architectural facade textures inspired by bright sunlit city streets
  const facades: THREE.CanvasTexture[] = [
    // Reflective sky-tinted glass curtain-wall skyscraper
    createFacadeTexture(maxAniso, '#6b829c', '#3c4d63', '#49678a', '#9fc5eb', '#dde9f5', 8, 12, 0.52, 1),
    // Classic bright limestone / cream office tower
    createFacadeTexture(maxAniso, '#c8c3b8', '#9c968b', '#505b6b', '#879cb8', '#dfd7c5', 6, 10, 0.28, 2),
    // Terracotta / warm orange brick apartment building
    createFacadeTexture(maxAniso, '#b9673d', '#8c4b2b', '#414c5e', '#7691ad', '#f0c597', 6, 9, 0.34, 3),
    // Modern brushed white-steel & glass high-rise
    createFacadeTexture(maxAniso, '#8c949e', '#58616e', '#3c4f66', '#98bede', '#dfe7f0', 9, 13, 0.44, 4),
  ];

  // 5. Crisp crimson suit texture with curved black webbing lines
  const [suitCanvas, suitCtx] = makeCanvas(256, 256);
  suitCtx.fillStyle = '#cf1b26';
  suitCtx.fillRect(0, 0, 256, 256);
  suitCtx.strokeStyle = 'rgba(18, 8, 12, 0.72)';
  suitCtx.lineWidth = 2.4;
  for (let i = 0; i < 256; i += 28) {
    suitCtx.beginPath();
    suitCtx.moveTo(i, 0);
    suitCtx.lineTo(i, 256);
    suitCtx.stroke();
  }
  for (let j = 0; j < 256; j += 24) {
    suitCtx.beginPath();
    for (let i = 0; i < 256; i += 28) {
      suitCtx.moveTo(i, j);
      suitCtx.quadraticCurveTo(i + 14, j + 8, i + 28, j);
    }
    suitCtx.stroke();
  }
  const suitWeave = finalizeTexture(suitCanvas, maxAniso, 1.5, 1.5, true);

  // 5b. Bold red spider emblem decal on royal-blue back panel
  const [emCanvas, emCtx] = makeCanvas(256, 256);
  emCtx.clearRect(0, 0, 256, 256);
  emCtx.strokeStyle = '#e01e2b';
  emCtx.fillStyle = '#e01e2b';
  emCtx.lineWidth = 10;
  emCtx.lineCap = 'round';
  emCtx.lineJoin = 'round';
  // Body
  emCtx.beginPath();
  emCtx.ellipse(128, 108, 16, 22, 0, 0, Math.PI * 2);
  emCtx.fill();
  emCtx.beginPath();
  emCtx.ellipse(128, 152, 22, 34, 0, 0, Math.PI * 2);
  emCtx.fill();
  // Legs (left & right symmetrical)
  const legs = [
    [[114, 106], [80, 74], [58, 38]],
    [[142, 106], [176, 74], [198, 38]],
    [[112, 118], [66, 98], [38, 66]],
    [[144, 118], [190, 98], [218, 66]],
    [[112, 134], [62, 146], [40, 186]],
    [[144, 134], [194, 146], [216, 186]],
    [[116, 150], [82, 182], [68, 224]],
    [[140, 150], [174, 182], [188, 224]],
  ];
  legs.forEach(([p0, p1, p2]) => {
    emCtx.beginPath();
    emCtx.moveTo(p0[0], p0[1]);
    emCtx.lineTo(p1[0], p1[1]);
    emCtx.lineTo(p2[0], p2[1]);
    emCtx.stroke();
  });
  const backEmblem = new THREE.CanvasTexture(emCanvas);
  backEmblem.colorSpace = THREE.SRGBColorSpace;
  backEmblem.anisotropy = maxAniso;
  backEmblem.needsUpdate = true;

  // 5c. Glossy black Venom / Symbiote organic tendon weave texture
  const [vSuitCanvas, vSuitCtx] = makeCanvas(256, 256);
  vSuitCtx.fillStyle = '#090b10';
  vSuitCtx.fillRect(0, 0, 256, 256);
  // Subtle organic dark slate-indigo muscle veins for crisp silhouette depth under daylight & night
  for (let i = 0; i < 42; i++) {
    vSuitCtx.strokeStyle = i % 3 === 0 ? 'rgba(56, 78, 118, 0.34)' : 'rgba(28, 36, 54, 0.55)';
    vSuitCtx.lineWidth = i % 4 === 0 ? 2.4 : 1.3;
    vSuitCtx.beginPath();
    let x = (i * 47) % 256;
    let y = 0;
    vSuitCtx.moveTo(x, y);
    for (let s = 1; s <= 6; s++) {
      x += Math.sin(s * 1.4 + i) * 16;
      y = (256 / 6) * s;
      vSuitCtx.lineTo(x, y);
    }
    vSuitCtx.stroke();
  }
  const venomWeave = finalizeTexture(vSuitCanvas, maxAniso, 1.4, 1.4, true);

  // 5d. Iconic bold jagged WHITE Venom / Symbiote spider emblem (chest & back)
  const [vEmCanvas, vEmCtx] = makeCanvas(256, 256);
  vEmCtx.clearRect(0, 0, 256, 256);
  vEmCtx.strokeStyle = '#f4f8ff';
  vEmCtx.fillStyle = '#f4f8ff';
  vEmCtx.lineCap = 'round';
  vEmCtx.lineJoin = 'miter';
  // Sharp angular symbiote thorax & abdomen
  vEmCtx.beginPath();
  vEmCtx.moveTo(128, 66);
  vEmCtx.lineTo(148, 102);
  vEmCtx.lineTo(139, 128);
  vEmCtx.lineTo(156, 166);
  vEmCtx.lineTo(128, 214);
  vEmCtx.lineTo(100, 166);
  vEmCtx.lineTo(117, 128);
  vEmCtx.lineTo(108, 102);
  vEmCtx.closePath();
  vEmCtx.fill();
  // Long sweeping sharp symbiote legs wrapping outward toward shoulders & ribs
  const vLegs: [number, number][][] = [
    [[112, 106], [70, 74], [38, 16]],
    [[144, 106], [186, 74], [218, 16]],
    [[108, 120], [56, 102], [18, 52]],
    [[148, 120], [200, 102], [238, 52]],
    [[108, 138], [52, 152], [16, 206]],
    [[148, 138], [204, 152], [240, 206]],
    [[114, 156], [74, 198], [48, 246]],
    [[142, 156], [182, 198], [208, 246]],
  ];
  vLegs.forEach(([p0, p1, p2], idx) => {
    vEmCtx.lineWidth = idx < 4 ? 10 : 8.5;
    vEmCtx.beginPath();
    vEmCtx.moveTo(p0[0], p0[1]);
    vEmCtx.lineTo(p1[0], p1[1]);
    vEmCtx.lineTo(p2[0], p2[1]);
    vEmCtx.stroke();
  });
  const venomEmblem = new THREE.CanvasTexture(vEmCanvas);
  venomEmblem.colorSpace = THREE.SRGBColorSpace;
  venomEmblem.anisotropy = maxAniso;
  venomEmblem.needsUpdate = true;

  // 6. Soft radial contact shadow
  const [shCanvas, shCtx] = makeCanvas(128, 128);
  const grad = shCtx.createRadialGradient(64, 64, 6, 64, 64, 60);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.55)');
  grad.addColorStop(0.6, 'rgba(0, 0, 0, 0.22)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  shCtx.fillStyle = grad;
  shCtx.fillRect(0, 0, 128, 128);
  const contactShadow = new THREE.CanvasTexture(shCanvas);
  contactShadow.needsUpdate = true;

  return {
    asphalt,
    sidewalk,
    parkGrass,
    facades,
    suitWeave,
    backEmblem,
    venomWeave,
    venomEmblem,
    contactShadow,
    dispose: () => {
      asphalt.dispose();
      sidewalk.dispose();
      parkGrass.dispose();
      facades.forEach((f) => f.dispose());
      suitWeave.dispose();
      backEmblem.dispose();
      venomWeave.dispose();
      venomEmblem.dispose();
      contactShadow.dispose();
    },
  };
}
