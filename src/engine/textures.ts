import * as THREE from 'three';

export interface ProceduralTextureSet {
  asphaltMap: THREE.CanvasTexture;
  asphaltRoughnessMap: THREE.CanvasTexture;
  asphaltNormalMap: THREE.CanvasTexture;
  shoulderMap: THREE.CanvasTexture;
  carbonMap: THREE.CanvasTexture;
  carbonBumpMap: THREE.CanvasTexture;
  carbonNormalMap: THREE.CanvasTexture;
  sandMap: THREE.CanvasTexture;
  sandRoughnessMap: THREE.CanvasTexture;
  sandNormalMap: THREE.CanvasTexture;
  brakeDiscMap: THREE.CanvasTexture;
  tireTreadMap: THREE.CanvasTexture;
  leatherMap: THREE.CanvasTexture;
  alcantaraMap: THREE.CanvasTexture;
  buildingGlassMap: THREE.CanvasTexture;
  buildingGlassEmissiveMap: THREE.CanvasTexture;
  buildingGlassNormalMap: THREE.CanvasTexture;
  buildingLimestoneMap: THREE.CanvasTexture;
  concreteBarrierMap: THREE.CanvasTexture;
  concreteNormalMap: THREE.CanvasTexture;
  concreteRoughnessMap: THREE.CanvasTexture;
  garageFloorMap: THREE.CanvasTexture;
  garageFloorRoughnessMap: THREE.CanvasTexture;
  contactShadowMap: THREE.CanvasTexture;
  rainDropMap: THREE.CanvasTexture;
  bmwRoundelMap: THREE.CanvasTexture;
  windshieldCrackMap: THREE.CanvasTexture;
  clearcoatNormalMap: THREE.CanvasTexture;
  skidMarkMap: THREE.CanvasTexture;
  dispose: () => void;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  isColor: boolean,
  anisotropy: number,
  repeatX = 1,
  repeatY = 1
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

// Convert any grayscale height canvas into a crisp tangent-space PBR normal map
function heightCanvasToNormalCanvas(src: HTMLCanvasElement, size: number, strength: number): HTMLCanvasElement {
  const [tmpC, tmpCtx] = makeCanvas(size, size);
  tmpCtx.drawImage(src, 0, 0, size, size);
  const srcData = tmpCtx.getImageData(0, 0, size, size).data;
  const [outC, outCtx] = makeCanvas(size, size);
  const img = outCtx.createImageData(size, size);
  const nd = img.data;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const xm = (x + size - 1) % size;
      const xp = (x + 1) % size;
      const ym = (y + size - 1) % size;
      const yp = (y + 1) % size;
      const dx = (srcData[(y * size + xp) * 4] - srcData[(y * size + xm) * 4]) * strength;
      const dy = (srcData[(yp * size + x) * 4] - srcData[(ym * size + x) * 4]) * strength;
      const len = Math.hypot(dx, dy, 1);
      const idx = (y * size + x) * 4;
      nd[idx] = Math.round(((-dx / len) * 0.5 + 0.5) * 255);
      nd[idx + 1] = Math.round(((-dy / len) * 0.5 + 0.5) * 255);
      nd[idx + 2] = Math.round(((1 / len) * 0.5 + 0.5) * 255);
      nd[idx + 3] = 255;
    }
  }
  outCtx.putImageData(img, 0, 0);
  return outC;
}

// Seeded PRNG for crisp deterministic textures
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createProceduralTextures(maxAnisotropy: number): ProceduralTextureSet {
  const aniso = Math.min(8, Math.max(1, maxAnisotropy));
  const created: THREE.Texture[] = [];
  const track = <T extends THREE.Texture>(t: T): T => {
    created.push(t);
    return t;
  };

  // 1. Multi-lane highway asphalt (4 lanes per side, 16m wide mapped across U)
  const [asphC, asphCtx] = makeCanvas(1024, 1024);
  const [asphRC, asphRCtx] = makeCanvas(512, 512);
  const rng = mulberry32(1337);
  asphCtx.fillStyle = '#2b2e33';
  asphCtx.fillRect(0, 0, 1024, 1024);
  asphRCtx.fillStyle = '#cfcfcf';
  asphRCtx.fillRect(0, 0, 512, 512);

  // Aggregate mineral grain
  for (let i = 0; i < 42000; i++) {
    const x = rng() * 1024;
    const y = rng() * 1024;
    const s = 1 + rng() * 2.2;
    const v = 30 + Math.floor(rng() * 34);
    asphCtx.fillStyle = `rgb(${v},${v + 1},${v + 3})`;
    asphCtx.fillRect(x, y, s, s);
  }
  for (let i = 0; i < 14000; i++) {
    const x = rng() * 512;
    const y = rng() * 512;
    const v = 165 + Math.floor(rng() * 75);
    asphRCtx.fillStyle = `rgb(${v},${v},${v})`;
    asphRCtx.fillRect(x, y, 2, 2);
  }

  // Subtle dark tire wear tracks in each of 4 lanes
  const laneCount = 4;
  for (let lane = 0; lane < laneCount; lane++) {
    const cx = ((lane + 0.5) / laneCount) * 1024;
    for (const offset of [-48, 48]) {
      const grad = asphCtx.createLinearGradient(cx + offset - 32, 0, cx + offset + 32, 0);
      grad.addColorStop(0, 'rgba(10,12,15,0)');
      grad.addColorStop(0.5, 'rgba(10,12,15,0.28)');
      grad.addColorStop(1, 'rgba(10,12,15,0)');
      asphCtx.fillStyle = grad;
      asphCtx.fillRect(cx + offset - 32, 0, 64, 1024);

      // Slightly smoother roughness in tire ruts
      const rGrad = asphRCtx.createLinearGradient((cx + offset) * 0.5 - 16, 0, (cx + offset) * 0.5 + 16, 0);
      rGrad.addColorStop(0, 'rgba(120,120,120,0)');
      rGrad.addColorStop(0.5, 'rgba(115,115,115,0.55)');
      rGrad.addColorStop(1, 'rgba(120,120,120,0)');
      asphRCtx.fillStyle = rGrad;
      asphRCtx.fillRect((cx + offset) * 0.5 - 16, 0, 32, 512);
    }
  }

  // Subtle yellow left edge line (inner median) & white right shoulder line
  asphCtx.fillStyle = '#d9a426';
  asphCtx.fillRect(10, 0, 14, 1024);
  asphCtx.fillStyle = '#e2e6eb';
  asphCtx.fillRect(1000, 0, 14, 1024);

  // Dashed lane dividers between 4 lanes
  asphCtx.fillStyle = '#dce1e8';
  for (let lane = 1; lane < laneCount; lane++) {
    const x = (lane / laneCount) * 1024 - 6;
    for (let y = 30; y < 1024; y += 256) {
      asphCtx.fillRect(x, y, 12, 118);
    }
  }
  // Subtle cat-eye reflectors on lane lines
  for (let lane = 1; lane < laneCount; lane++) {
    const x = (lane / laneCount) * 1024 - 5;
    asphCtx.fillStyle = '#f5f7fa';
    for (let y = 16; y < 1024; y += 256) {
      asphCtx.fillRect(x, y, 10, 8);
    }
  }

  // Subtle repaired asphalt patches & hairline tar cracks for realism
  for (let p = 0; p < 5; p++) {
    const px = 60 + rng() * 820;
    const py = rng() * 880;
    const pw = 55 + rng() * 140;
    const ph = 45 + rng() * 160;
    asphCtx.fillStyle = `rgba(22,24,28,${0.18 + rng() * 0.16})`;
    asphCtx.fillRect(px, py, pw, ph);
    asphRCtx.fillStyle = 'rgba(155,155,155,0.45)';
    asphRCtx.fillRect(px * 0.5, py * 0.5, pw * 0.5, ph * 0.5);
  }
  asphCtx.strokeStyle = 'rgba(12,13,16,0.65)';
  asphCtx.lineWidth = 2.2;
  for (let c = 0; c < 14; c++) {
    let cx = rng() * 1024;
    let cy = rng() * 1024;
    asphCtx.beginPath();
    asphCtx.moveTo(cx, cy);
    for (let s = 0; s < 6; s++) {
      cx += (rng() - 0.5) * 48;
      cy += 18 + rng() * 34;
      asphCtx.lineTo(cx, cy);
    }
    asphCtx.stroke();
  }
  // Subtle manhole covers & oil stains for lived-in Bahrain road realism
  for (let m = 0; m < 2; m++) {
    const mx = 140 + m * 740;
    const my = 220 + m * 460;
    asphCtx.fillStyle = '#202226';
    asphCtx.beginPath();
    asphCtx.arc(mx, my, 24, 0, Math.PI * 2);
    asphCtx.fill();
    asphCtx.strokeStyle = '#3c4048';
    asphCtx.lineWidth = 3;
    asphCtx.stroke();
    asphCtx.strokeStyle = '#15171a';
    asphCtx.lineWidth = 1.5;
    for (let gx = -12; gx <= 12; gx += 8) {
      asphCtx.beginPath();
      asphCtx.moveTo(mx + gx, my - 16);
      asphCtx.lineTo(mx + gx, my + 16);
      asphCtx.stroke();
    }
    asphRCtx.fillStyle = 'rgba(130,130,130,0.65)';
    asphRCtx.beginPath();
    asphRCtx.arc(mx * 0.5, my * 0.5, 12, 0, Math.PI * 2);
    asphRCtx.fill();
  }
  for (let o = 0; o < 4; o++) {
    const ox = 110 + rng() * 800;
    const oy = rng() * 940;
    const oGrad = asphCtx.createRadialGradient(ox, oy, 6, ox, oy, 46);
    oGrad.addColorStop(0, 'rgba(8,10,12,0.34)');
    oGrad.addColorStop(1, 'rgba(8,10,12,0)');
    asphCtx.fillStyle = oGrad;
    asphCtx.fillRect(ox - 46, oy - 46, 92, 92);
  }
  // Subtle desert sand dusting along outer shoulders
  for (let side = 0; side < 2; side++) {
    const x0 = side === 0 ? 0 : 940;
    const sGrad = asphCtx.createLinearGradient(x0, 0, side === 0 ? 90 : 1024, 0);
    sGrad.addColorStop(side === 0 ? 0 : 1, 'rgba(196,162,118,0.22)');
    sGrad.addColorStop(side === 0 ? 1 : 0, 'rgba(196,162,118,0)');
    asphCtx.fillStyle = sGrad;
    asphCtx.fillRect(x0, 0, 84, 1024);
  }

  // Derive subtle normal map from asphalt roughness/aggregate canvas
  const [asphNC, asphNCtx] = makeCanvas(256, 256);
  const hSample = makeCanvas(256, 256);
  hSample[1].drawImage(asphRC, 0, 0, 256, 256);
  const srcData = hSample[1].getImageData(0, 0, 256, 256).data;
  const nImg = asphNCtx.createImageData(256, 256);
  const nd = nImg.data;
  for (let y = 0; y < 256; y++) {
    for (let x = 0; x < 256; x++) {
      const xm = (x + 255) % 256;
      const xp = (x + 1) % 256;
      const ym = (y + 255) % 256;
      const yp = (y + 1) % 256;
      const dx = (srcData[(y * 256 + xp) * 4] - srcData[(y * 256 + xm) * 4]) * 0.024;
      const dy = (srcData[(yp * 256 + x) * 4] - srcData[(ym * 256 + x) * 4]) * 0.024;
      const len = Math.hypot(dx, dy, 1);
      const idx = (y * 256 + x) * 4;
      nd[idx] = Math.round(((-dx / len) * 0.5 + 0.5) * 255);
      nd[idx + 1] = Math.round(((-dy / len) * 0.5 + 0.5) * 255);
      nd[idx + 2] = Math.round(((1 / len) * 0.5 + 0.5) * 255);
      nd[idx + 3] = 255;
    }
  }
  asphNCtx.putImageData(nImg, 0, 0);

  const asphaltMap = track(finalizeTexture(asphC, true, aniso, 1, 1));
  const asphaltRoughnessMap = track(finalizeTexture(asphRC, false, aniso, 1, 1));
  const asphaltNormalMap = track(finalizeTexture(asphNC, false, aniso, 1, 1));

  // 2. Shoulder / emergency lane asphalt
  const [shC, shCtx] = makeCanvas(256, 256);
  shCtx.fillStyle = '#363738';
  shCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 4000; i++) {
    const v = 42 + Math.floor(rng() * 28);
    shCtx.fillStyle = `rgb(${v},${v},${v - 1})`;
    shCtx.fillRect(rng() * 256, rng() * 256, 2, 2);
  }
  // Rumble strip indentations
  shCtx.fillStyle = 'rgba(0,0,0,0.32)';
  for (let y = 0; y < 256; y += 16) {
    shCtx.fillRect(18, y, 36, 7);
  }
  const shoulderMap = track(finalizeTexture(shC, true, aniso, 1, 1));

  // 3. 2x2 Twill Carbon Fibre weave
  const [cfC, cfCtx] = makeCanvas(128, 128);
  const [cfBC, cfBCtx] = makeCanvas(128, 128);
  const cell = 16;
  for (let y = 0; y < 128; y += cell) {
    for (let x = 0; x < 128; x += cell) {
      const ix = x / cell;
      const iy = y / cell;
      const twill = (ix + iy) % 4 < 2;
      const g = cfCtx.createLinearGradient(x, y, twill ? x + cell : x, twill ? y : y + cell);
      if (twill) {
        g.addColorStop(0, '#101216');
        g.addColorStop(0.5, '#353a42');
        g.addColorStop(1, '#12151a');
      } else {
        g.addColorStop(0, '#0d0f13');
        g.addColorStop(0.5, '#252930');
        g.addColorStop(1, '#0d0f13');
      }
      cfCtx.fillStyle = g;
      cfCtx.fillRect(x, y, cell, cell);

      const bg = cfBCtx.createLinearGradient(x, y, twill ? x + cell : x, twill ? y : y + cell);
      bg.addColorStop(0, '#404040');
      bg.addColorStop(0.5, twill ? '#e0e0e0' : '#a8a8a8');
      bg.addColorStop(1, '#404040');
      cfBCtx.fillStyle = bg;
      cfBCtx.fillRect(x, y, cell, cell);
    }
  }
  const carbonMap = track(finalizeTexture(cfC, true, aniso, 10, 10));
  const carbonBumpMap = track(finalizeTexture(cfBC, false, aniso, 10, 10));

  // 4. Bahrain desert sand texture
  const [sC, sCtx] = makeCanvas(512, 512);
  const [sRC, sRCtx] = makeCanvas(256, 256);
  sCtx.fillStyle = '#c4a67c';
  sCtx.fillRect(0, 0, 512, 512);
  sRCtx.fillStyle = '#e5e5e5';
  sRCtx.fillRect(0, 0, 256, 256);
  // Wind ripples
  for (let y = 0; y < 512; y += 2) {
    const wave = Math.sin((y / 512) * Math.PI * 26) * 0.5 + 0.5;
    sCtx.fillStyle = `rgba(${wave > 0.5 ? 218 : 162}, ${wave > 0.5 ? 188 : 132}, ${wave > 0.5 ? 142 : 95}, 0.16)`;
    sCtx.fillRect(0, y, 512, 2);
  }
  for (let i = 0; i < 18000; i++) {
    const x = rng() * 512;
    const y = rng() * 512;
    const d = Math.floor(rng() * 34 - 17);
    sCtx.fillStyle = `rgb(${194 + d},${164 + d},${122 + d})`;
    sCtx.fillRect(x, y, 2, 2);
  }
  const sandMap = track(finalizeTexture(sC, true, aniso, 40, 40));
  const sandRoughnessMap = track(finalizeTexture(sRC, false, aniso, 40, 40));

  // 5. Cross-drilled carbon ceramic brake disc
  const [bdC, bdCtx] = makeCanvas(512, 512);
  bdCtx.fillStyle = '#33363b';
  bdCtx.fillRect(0, 0, 512, 512);
  const cx = 256;
  const cy = 256;
  const discGrad = bdCtx.createRadialGradient(cx, cy, 80, cx, cy, 248);
  discGrad.addColorStop(0, '#1f2226');
  discGrad.addColorStop(0.42, '#2d3035');
  discGrad.addColorStop(0.44, '#6d7177');
  discGrad.addColorStop(0.7, '#878b91');
  discGrad.addColorStop(0.95, '#686b70');
  discGrad.addColorStop(1, '#26292e');
  bdCtx.fillStyle = discGrad;
  bdCtx.beginPath();
  bdCtx.arc(cx, cy, 248, 0, Math.PI * 2);
  bdCtx.fill();
  // Brushed concentric rings
  bdCtx.strokeStyle = 'rgba(255,255,255,0.08)';
  for (let r = 115; r < 240; r += 4) {
    bdCtx.lineWidth = 1;
    bdCtx.beginPath();
    bdCtx.arc(cx, cy, r, 0, Math.PI * 2);
    bdCtx.stroke();
  }
  // Cross-drilled ventilation holes
  bdCtx.fillStyle = '#141619';
  for (let a = 0; a < 18; a++) {
    const baseAngle = (a / 18) * Math.PI * 2;
    for (let k = 0; k < 4; k++) {
      const r = 132 + k * 28;
      const ang = baseAngle + k * 0.06;
      bdCtx.beginPath();
      bdCtx.arc(cx + Math.cos(ang) * r, cy + Math.sin(ang) * r, 4.2, 0, Math.PI * 2);
      bdCtx.fill();
    }
  }
  const brakeDiscMap = track(finalizeTexture(bdC, true, aniso, 1, 1));

  // 6. Tire tread texture
  const [ttC, ttCtx] = makeCanvas(256, 256);
  ttCtx.fillStyle = '#17191c';
  ttCtx.fillRect(0, 0, 256, 256);
  ttCtx.fillStyle = '#0c0d0f';
  // Circumferential grooves
  for (const gx of [46, 98, 152, 204]) {
    ttCtx.fillRect(gx, 0, 12, 256);
  }
  // Diagonal sipes
  ttCtx.strokeStyle = '#0b0c0e';
  ttCtx.lineWidth = 6;
  for (let y = -32; y < 288; y += 32) {
    ttCtx.beginPath();
    ttCtx.moveTo(0, y);
    ttCtx.lineTo(44, y + 18);
    ttCtx.moveTo(256, y);
    ttCtx.lineTo(212, y + 18);
    ttCtx.moveTo(112, y);
    ttCtx.lineTo(150, y + 14);
    ttCtx.stroke();
  }
  const tireTreadMap = track(finalizeTexture(ttC, true, aniso, 1, 6));

  // 7. Perforated leather texture
  const [lC, lCtx] = makeCanvas(256, 256);
  lCtx.fillStyle = '#181a1f';
  lCtx.fillRect(0, 0, 256, 256);
  lCtx.fillStyle = '#0e0f12';
  for (let y = 6; y < 256; y += 12) {
    for (let x = 6; x < 256; x += 12) {
      lCtx.beginPath();
      lCtx.arc(x + ((y / 12) % 2) * 6, y, 2, 0, Math.PI * 2);
      lCtx.fill();
    }
  }
  const leatherMap = track(finalizeTexture(lC, true, aniso, 3, 3));

  // 8. Alcantara suede grain
  const [alC, alCtx] = makeCanvas(256, 256);
  alCtx.fillStyle = '#202227';
  alCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 12000; i++) {
    const v = 26 + Math.floor(rng() * 18);
    alCtx.fillStyle = `rgb(${v},${v + 1},${v + 3})`;
    alCtx.fillRect(rng() * 256, rng() * 256, 1.5, 1.5);
  }
  const alcantaraMap = track(finalizeTexture(alC, true, aniso, 4, 4));

  // 9. Modern Manama glass skyscraper facade + emissive night windows
  const [bgC, bgCtx] = makeCanvas(512, 512);
  const [bgEC, bgECtx] = makeCanvas(512, 512);
  bgCtx.fillStyle = '#223347';
  bgCtx.fillRect(0, 0, 512, 512);
  bgECtx.fillStyle = '#000000';
  bgECtx.fillRect(0, 0, 512, 512);
  const cols = 16;
  const rows = 24;
  const cw = 512 / cols;
  const ch = 512 / rows;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const shade = 0.72 + rng() * 0.45;
      bgCtx.fillStyle = `rgb(${Math.floor(42 * shade)},${Math.floor(74 * shade)},${Math.floor(108 * shade)})`;
      bgCtx.fillRect(c * cw + 2, r * ch + 2, cw - 4, ch - 4);
      if (rng() > 0.56) {
        const warm = rng() > 0.35;
        bgECtx.fillStyle = warm
          ? `rgba(255, ${198 + Math.floor(rng() * 35)}, ${128 + Math.floor(rng() * 45)}, ${0.55 + rng() * 0.4})`
          : `rgba(170, 212, 255, ${0.4 + rng() * 0.45})`;
        bgECtx.fillRect(c * cw + 3, r * ch + 3, cw - 6, ch - 6);
      }
    }
    bgCtx.fillStyle = '#1b2430';
    bgCtx.fillRect(0, r * ch, 512, 3);
  }
  const buildingGlassMap = track(finalizeTexture(bgC, true, aniso, 1, 2));
  const buildingGlassEmissiveMap = track(finalizeTexture(bgEC, true, aniso, 1, 2));

  // 10. Bahraini sandstone/limestone architecture facade
  const [blC, blCtx] = makeCanvas(512, 512);
  blCtx.fillStyle = '#d4c3a3';
  blCtx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 8000; i++) {
    const v = Math.floor(rng() * 20 - 10);
    blCtx.fillStyle = `rgb(${210 + v},${194 + v},${162 + v})`;
    blCtx.fillRect(rng() * 512, rng() * 512, 3, 3);
  }
  // Subtle recessed architectural windows
  for (let r = 0; r < 6; r++) {
    for (let c = 0; c < 6; c++) {
      blCtx.fillStyle = '#8b7b63';
      blCtx.fillRect(c * 85 + 22, r * 85 + 22, 42, 48);
      blCtx.fillStyle = '#2d3b4a';
      blCtx.fillRect(c * 85 + 26, r * 85 + 26, 34, 40);
    }
    blCtx.fillStyle = '#baa786';
    blCtx.fillRect(0, r * 85 + 78, 512, 7);
  }
  const buildingLimestoneMap = track(finalizeTexture(blC, true, aniso, 1, 1));

  // 11. Concrete Jersey Barrier texture
  const [cbC, cbCtx] = makeCanvas(512, 256);
  cbCtx.fillStyle = '#9ca1a6';
  cbCtx.fillRect(0, 0, 512, 256);
  for (let i = 0; i < 8000; i++) {
    const v = 135 + Math.floor(rng() * 45);
    cbCtx.fillStyle = `rgb(${v},${v},${v - 2})`;
    cbCtx.fillRect(rng() * 512, rng() * 256, 3, 3);
  }
  cbCtx.fillStyle = 'rgba(0,0,0,0.22)';
  for (let x = 0; x < 512; x += 128) {
    cbCtx.fillRect(x, 0, 3, 256);
  }
  // Subtle bottom dust grime
  const grime = cbCtx.createLinearGradient(0, 170, 0, 256);
  grime.addColorStop(0, 'rgba(90,82,70,0)');
  grime.addColorStop(1, 'rgba(90,82,70,0.45)');
  cbCtx.fillStyle = grime;
  cbCtx.fillRect(0, 170, 512, 86);
  const concreteBarrierMap = track(finalizeTexture(cbC, true, aniso, 1, 1));

  // 12. Showroom garage polished dark concrete floor
  const [gfC, gfCtx] = makeCanvas(512, 512);
  const [gfRC, gfRCtx] = makeCanvas(512, 512);
  gfCtx.fillStyle = '#1b1e24';
  gfCtx.fillRect(0, 0, 512, 512);
  gfRCtx.fillStyle = '#4f4f4f';
  gfRCtx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 12000; i++) {
    const v = 22 + Math.floor(rng() * 18);
    gfCtx.fillStyle = `rgba(${v},${v + 2},${v + 5},0.55)`;
    gfCtx.fillRect(rng() * 512, rng() * 512, 6, 6);
    const rv = 48 + Math.floor(rng() * 48);
    gfRCtx.fillStyle = `rgba(${rv},${rv},${rv},0.45)`;
    gfRCtx.fillRect(rng() * 512, rng() * 512, 8, 8);
  }
  gfCtx.strokeStyle = 'rgba(255,255,255,0.06)';
  gfCtx.lineWidth = 2;
  gfCtx.strokeRect(0, 0, 256, 256);
  gfCtx.strokeRect(256, 0, 256, 256);
  gfCtx.strokeRect(0, 256, 256, 256);
  gfCtx.strokeRect(256, 256, 256, 256);
  const garageFloorMap = track(finalizeTexture(gfC, true, aniso, 10, 10));
  const garageFloorRoughnessMap = track(finalizeTexture(gfRC, false, aniso, 10, 10));

  // 13. Soft radial contact shadow
  const [csC, csCtx] = makeCanvas(256, 256);
  const csGrad = csCtx.createRadialGradient(128, 128, 22, 128, 128, 124);
  csGrad.addColorStop(0, 'rgba(0,0,0,0.9)');
  csGrad.addColorStop(0.58, 'rgba(0,0,0,0.58)');
  csGrad.addColorStop(0.85, 'rgba(0,0,0,0.18)');
  csGrad.addColorStop(1, 'rgba(0,0,0,0)');
  csCtx.fillStyle = csGrad;
  csCtx.fillRect(0, 0, 256, 256);
  const contactShadowMap = track(new THREE.CanvasTexture(csC));
  contactShadowMap.colorSpace = THREE.SRGBColorSpace;

  // 14. Rain streak sprite
  const [rdC, rdCtx] = makeCanvas(32, 64);
  const rdGrad = rdCtx.createLinearGradient(0, 0, 0, 64);
  rdGrad.addColorStop(0, 'rgba(200,220,255,0)');
  rdGrad.addColorStop(0.5, 'rgba(210,228,255,0.65)');
  rdGrad.addColorStop(1, 'rgba(220,235,255,0)');
  rdCtx.fillStyle = rdGrad;
  rdCtx.fillRect(14, 0, 4, 64);
  const rainDropMap = track(new THREE.CanvasTexture(rdC));
  rainDropMap.colorSpace = THREE.SRGBColorSpace;

  // 15. BMW Roundel badge
  const [bmC, bmCtx] = makeCanvas(256, 256);
  bmCtx.clearRect(0, 0, 256, 256);
  // Chrome outer ring
  bmCtx.beginPath();
  bmCtx.arc(128, 128, 122, 0, Math.PI * 2);
  bmCtx.fillStyle = '#d4dbe4';
  bmCtx.fill();
  // Black ring
  bmCtx.beginPath();
  bmCtx.arc(128, 128, 112, 0, Math.PI * 2);
  bmCtx.fillStyle = '#0e1014';
  bmCtx.fill();
  // Inner circle quarters
  bmCtx.beginPath();
  bmCtx.arc(128, 128, 78, 0, Math.PI * 2);
  bmCtx.fillStyle = '#f2f5f9';
  bmCtx.fill();
  bmCtx.beginPath();
  bmCtx.moveTo(128, 128);
  bmCtx.arc(128, 128, 76, Math.PI, Math.PI * 1.5);
  bmCtx.closePath();
  bmCtx.fillStyle = '#0066b1';
  bmCtx.fill();
  bmCtx.beginPath();
  bmCtx.moveTo(128, 128);
  bmCtx.arc(128, 128, 76, 0, Math.PI * 0.5);
  bmCtx.closePath();
  bmCtx.fillStyle = '#0066b1';
  bmCtx.fill();
  bmCtx.strokeStyle = '#d4dbe4';
  bmCtx.lineWidth = 4;
  bmCtx.beginPath();
  bmCtx.moveTo(52, 128);
  bmCtx.lineTo(204, 128);
  bmCtx.moveTo(128, 52);
  bmCtx.lineTo(128, 204);
  bmCtx.stroke();
  bmCtx.fillStyle = '#f2f5f9';
  bmCtx.font = 'bold 28px sans-serif';
  bmCtx.textAlign = 'center';
  bmCtx.textBaseline = 'middle';
  bmCtx.fillText('M', 128, 34);
  bmCtx.font = 'bold 24px sans-serif';
  bmCtx.fillText('B', 46, 86);
  bmCtx.fillText('W', 210, 86);
  const bmwRoundelMap = track(new THREE.CanvasTexture(bmC));
  bmwRoundelMap.colorSpace = THREE.SRGBColorSpace;
  bmwRoundelMap.anisotropy = aniso;

  // Additional crisp PBR Normal, Roughness, Clearcoat, Skid & Crack Maps
  const carbonNormalMap = track(
    finalizeTexture(heightCanvasToNormalCanvas(cfBC, 128, 0.045), false, aniso, 10, 10)
  );
  const sandNormalMap = track(
    finalizeTexture(heightCanvasToNormalCanvas(sC, 256, 0.032), false, aniso, 40, 40)
  );
  const buildingGlassNormalMap = track(
    finalizeTexture(heightCanvasToNormalCanvas(bgC, 256, 0.042), false, aniso, 1, 2)
  );
  const concreteNormalMap = track(
    finalizeTexture(heightCanvasToNormalCanvas(cbC, 256, 0.035), false, aniso, 1, 1)
  );
  const [concRC, concRCtx] = makeCanvas(256, 256);
  concRCtx.fillStyle = '#cfcfcf';
  concRCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 6000; i++) {
    const v = 170 + Math.floor(rng() * 75);
    concRCtx.fillStyle = `rgb(${v},${v},${v})`;
    concRCtx.fillRect(rng() * 256, rng() * 256, 3, 3);
  }
  const concreteRoughnessMap = track(finalizeTexture(concRC, false, aniso, 1, 1));

  // Subtle automotive micro-flake / clearcoat normal map
  const [ccC, ccCtx] = makeCanvas(128, 128);
  ccCtx.fillStyle = '#808080';
  ccCtx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 4500; i++) {
    const v = 114 + Math.floor(rng() * 28);
    ccCtx.fillStyle = `rgb(${v},${v},${v})`;
    ccCtx.fillRect(rng() * 128, rng() * 128, 1, 1);
  }
  const clearcoatNormalMap = track(
    finalizeTexture(heightCanvasToNormalCanvas(ccC, 128, 0.015), false, aniso, 12, 12)
  );

  // Spiderweb shattered windshield crack overlay map (Crash Rig!)
  const [crC, crCtx] = makeCanvas(512, 256);
  crCtx.clearRect(0, 0, 512, 256);
  for (const [cx0, cy0] of [
    [168, 132],
    [352, 108],
  ]) {
    crCtx.strokeStyle = 'rgba(235,245,255,0.92)';
    crCtx.lineWidth = 2.0;
    for (let r = 0; r < 14; r++) {
      const ang = (r / 14) * Math.PI * 2 + (rng() - 0.5) * 0.25;
      const len = 48 + rng() * 120;
      crCtx.beginPath();
      crCtx.moveTo(cx0, cy0);
      crCtx.lineTo(cx0 + Math.cos(ang) * len * 0.5 + (rng() - 0.5) * 14, cy0 + Math.sin(ang) * len * 0.5);
      crCtx.lineTo(cx0 + Math.cos(ang) * len, cy0 + Math.sin(ang) * len);
      crCtx.stroke();
    }
    crCtx.lineWidth = 1.2;
    for (const rad of [22, 46, 76, 108]) {
      crCtx.beginPath();
      crCtx.arc(cx0, cy0, rad, 0, Math.PI * 2);
      crCtx.stroke();
    }
  }
  const windshieldCrackMap = track(new THREE.CanvasTexture(crC));
  windshieldCrackMap.colorSpace = THREE.SRGBColorSpace;
  windshieldCrackMap.anisotropy = aniso;

  // Soft dark twin tire skid mark decal
  const [skC, skCtx] = makeCanvas(128, 128);
  skCtx.clearRect(0, 0, 128, 128);
  const skGrad = skCtx.createLinearGradient(0, 0, 128, 0);
  skGrad.addColorStop(0, 'rgba(8,8,10,0)');
  skGrad.addColorStop(0.22, 'rgba(8,8,10,0.85)');
  skGrad.addColorStop(0.5, 'rgba(8,8,10,0.35)');
  skGrad.addColorStop(0.78, 'rgba(8,8,10,0.85)');
  skGrad.addColorStop(1, 'rgba(8,8,10,0)');
  skCtx.fillStyle = skGrad;
  skCtx.fillRect(0, 0, 128, 128);
  const skidMarkMap = track(new THREE.CanvasTexture(skC));
  skidMarkMap.colorSpace = THREE.SRGBColorSpace;

  return {
    asphaltMap,
    asphaltRoughnessMap,
    asphaltNormalMap,
    shoulderMap,
    carbonMap,
    carbonBumpMap,
    carbonNormalMap,
    sandMap,
    sandRoughnessMap,
    sandNormalMap,
    brakeDiscMap,
    tireTreadMap,
    leatherMap,
    alcantaraMap,
    buildingGlassMap,
    buildingGlassEmissiveMap,
    buildingGlassNormalMap,
    buildingLimestoneMap,
    concreteBarrierMap,
    concreteNormalMap,
    concreteRoughnessMap,
    garageFloorMap,
    garageFloorRoughnessMap,
    contactShadowMap,
    rainDropMap,
    bmwRoundelMap,
    windshieldCrackMap,
    clearcoatNormalMap,
    skidMarkMap,
    dispose: () => {
      created.forEach((t) => t.dispose());
    },
  };
}

export function createBahrainPlateTexture(text: string): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 128);
  ctx.fillStyle = '#f4f6f9';
  ctx.fillRect(0, 0, 512, 128);
  // Subtle metallic frame
  ctx.strokeStyle = '#1b1f26';
  ctx.lineWidth = 8;
  ctx.strokeRect(4, 4, 504, 120);
  // Bahrain red band on left with white serrated edge inspired by flag
  ctx.fillStyle = '#ce1126';
  ctx.fillRect(8, 8, 92, 112);
  ctx.fillStyle = '#f4f6f9';
  ctx.beginPath();
  ctx.moveTo(100, 8);
  for (let i = 0; i < 5; i++) {
    const y0 = 8 + i * 22.4;
    ctx.lineTo(84, y0 + 11.2);
    ctx.lineTo(100, y0 + 22.4);
  }
  ctx.closePath();
  ctx.fill();
  // Text inside red band
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 20px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('BAH', 45, 52);
  ctx.font = 'bold 16px sans-serif';
  ctx.fillText('البحرين', 45, 84);
  // Number
  const clean = (text || '642891').toUpperCase().slice(0, 8);
  ctx.fillStyle = '#10141a';
  ctx.font = 'bold 74px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(clean, 304, 68);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

export function createBahrainSignTexture(
  englishMain: string,
  arabicMain: string,
  subText: string,
  exitLabel?: string
): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(1024, 320);
  // Official Bahrain highway blue/green sign aesthetic
  ctx.fillStyle = '#0d4e33';
  ctx.fillRect(0, 0, 1024, 320);
  // White reflective border
  ctx.strokeStyle = '#f0f4f8';
  ctx.lineWidth = 14;
  ctx.strokeRect(12, 12, 1000, 296);

  if (exitLabel) {
    ctx.fillStyle = '#e5a922';
    ctx.fillRect(28, 28, 195, 68);
    ctx.fillStyle = '#12151a';
    ctx.font = 'bold 34px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(exitLabel, 125, 62);
  }

  // Arabic title (top)
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 64px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(arabicMain, exitLabel ? 580 : 512, 108);

  // English title
  ctx.font = 'bold 58px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(englishMain, 512, 192);

  // Distance / direction subtext + downward arrows
  ctx.fillStyle = '#e2edf8';
  ctx.font = '600 34px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(subText, 512, 258);

  // Highway arrows
  ctx.fillStyle = '#ffffff';
  for (const ax of [120, 904]) {
    ctx.beginPath();
    ctx.moveTo(ax, 272);
    ctx.lineTo(ax - 22, 232);
    ctx.lineTo(ax - 8, 232);
    ctx.lineTo(ax - 8, 196);
    ctx.lineTo(ax + 8, 196);
    ctx.lineTo(ax + 8, 232);
    ctx.lineTo(ax + 22, 232);
    ctx.closePath();
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

export interface CockpitClusterRenderer {
  texture: THREE.CanvasTexture;
  update: (rpm: number, maxRpm: number, speedKmh: number, gear: number, mode: string, tempC: number, fuelPct: number, tcEnabled: boolean) => void;
  dispose: () => void;
}

export function createCockpitClusterRenderer(): CockpitClusterRenderer {
  const [canvas, ctx] = makeCanvas(512, 192);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;

  let lastDraw = 0;

  const update = (
    rpm: number,
    maxRpm: number,
    speedKmh: number,
    gear: number,
    mode: string,
    tempC: number,
    fuelPct: number,
    tcEnabled: boolean
  ) => {
    const now = performance.now();
    if (now - lastDraw < 45) return; // ~22 Hz smooth update without excessive upload
    lastDraw = now;

    ctx.fillStyle = '#06080d';
    ctx.fillRect(0, 0, 512, 192);

    // Subtle M tricolor top stripe
    ctx.fillStyle = '#0066b1';
    ctx.fillRect(0, 0, 170, 5);
    ctx.fillStyle = '#2e8be6';
    ctx.fillRect(170, 0, 170, 5);
    ctx.fillStyle = '#e31837';
    ctx.fillRect(340, 0, 172, 5);

    // Left/Right angular BMW Live Cockpit tach bars
    const rpmFrac = Math.min(1, Math.max(0, rpm / maxRpm));
    const segments = 24;
    for (let i = 0; i < segments; i++) {
      const f = i / segments;
      const lit = f <= rpmFrac;
      const col = f > 0.85 ? '#ef4444' : f > 0.72 ? '#f59e0b' : '#2e8be6';
      ctx.fillStyle = lit ? col : '#181e29';
      // Left ascending bar
      ctx.fillRect(14 + i * 7, 152 - i * 4.6, 5, 16 + i * 0.9);
      // Right mirrored bar
      ctx.fillRect(492 - i * 7, 152 - i * 4.6, 5, 16 + i * 0.9);
    }

    // Center speed
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 68px "Chakra Petch", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(Math.round(Math.abs(speedKmh))), 256, 76);

    ctx.fillStyle = '#94a3b8';
    ctx.font = '600 14px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('km/h', 256, 114);

    // Gear badge
    const gearText = gear === -1 ? 'R' : gear === 0 ? 'N' : String(gear);
    ctx.fillStyle = rpmFrac > 0.9 ? '#ef4444' : '#1c69d4';
    ctx.font = 'bold 34px "Chakra Petch", sans-serif';
    ctx.fillText(gearText, 256, 154);

    // Mode, temp, fuel, DSC
    ctx.fillStyle = '#94a3b8';
    ctx.font = '600 13px "JetBrains Mono", monospace';
    ctx.textAlign = 'left';
    ctx.fillText(`${Math.round(tempC)}°C`, 20, 178);
    ctx.fillText(mode.replace('_', ' ').toUpperCase(), 20, 28);

    ctx.textAlign = 'right';
    ctx.fillText(`FUEL ${Math.round(fuelPct)}%`, 492, 178);
    ctx.fillStyle = tcEnabled ? '#38bdf8' : '#f59e0b';
    ctx.fillText(tcEnabled ? 'DSC ON' : 'DSC OFF', 492, 28);

    texture.needsUpdate = true;
  };

  return {
    texture,
    update,
    dispose: () => texture.dispose(),
  };
}

export type FacadeVariant = 'glass_teal' | 'glass_gold' | 'residential_balcony' | 'modern_dark' | 'mall_limestone';

export function createBuildingFacadeTextures(
  variant: FacadeVariant,
  seed: number
): { map: THREE.CanvasTexture; emissiveMap: THREE.CanvasTexture } {
  const [c, ctx] = makeCanvas(512, 512);
  const [ec, ectx] = makeCanvas(512, 512);
  const rng = mulberry32(seed);

  ectx.fillStyle = '#000000';
  ectx.fillRect(0, 0, 512, 512);

  if (variant === 'glass_teal' || variant === 'glass_gold' || variant === 'modern_dark') {
    const base =
      variant === 'glass_teal' ? '#173e52' : variant === 'glass_gold' ? '#4a3d2b' : '#181e28';
    const mullion =
      variant === 'glass_teal' ? '#7a9aaa' : variant === 'glass_gold' ? '#b89f72' : '#434d5c';
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, 512, 512);

    const cols = 8;
    const rows = 12;
    const cw = 512 / cols;
    const rh = 512 / rows;
    for (let r = 0; r < rows; r++) {
      for (let col = 0; col < cols; col++) {
        const x = col * cw;
        const y = r * rh;
        const lit = rng() > 0.42;
        const tint = rng();
        ctx.fillStyle =
          variant === 'glass_teal'
            ? `rgba(${45 + tint * 55}, ${115 + tint * 55}, ${145 + tint * 50}, 0.82)`
            : variant === 'glass_gold'
            ? `rgba(${130 + tint * 70}, ${105 + tint * 55}, ${65 + tint * 40}, 0.8)`
            : `rgba(${35 + tint * 40}, ${52 + tint * 45}, ${74 + tint * 45}, 0.85)`;
        ctx.fillRect(x + 4, y + 4, cw - 8, rh - 8);

        if (lit) {
          const warm = rng() > 0.35;
          ectx.fillStyle = warm
            ? `rgba(255, ${205 + Math.floor(rng() * 40)}, ${135 + Math.floor(rng() * 40)}, ${0.55 + rng() * 0.45})`
            : `rgba(175, 220, 255, ${0.45 + rng() * 0.45})`;
          ectx.fillRect(x + 5, y + 6, cw - 10, rh - 10);
        }
      }
      // Slab floor band
      ctx.fillStyle = mullion;
      ctx.fillRect(0, r * rh, 512, 5);
    }
    ctx.fillStyle = mullion;
    for (let col = 0; col <= cols; col++) {
      ctx.fillRect(col * cw - 2, 0, 4, 512);
    }
  } else if (variant === 'residential_balcony') {
    ctx.fillStyle = '#ddd0bc';
    ctx.fillRect(0, 0, 512, 512);
    const cols = 4;
    const rows = 8;
    const cw = 512 / cols;
    const rh = 512 / rows;
    for (let r = 0; r < rows; r++) {
      const y = r * rh;
      // Balcony horizontal slab
      ctx.fillStyle = '#f0e6d6';
      ctx.fillRect(0, y + rh - 14, 512, 14);
      ctx.fillStyle = 'rgba(0,0,0,0.22)';
      ctx.fillRect(0, y + rh - 18, 512, 4);
      for (let col = 0; col < cols; col++) {
        const x = col * cw;
        // Sliding balcony door glass
        ctx.fillStyle = '#1b2c3b';
        ctx.fillRect(x + 18, y + 12, cw - 36, rh - 30);
        // Glass railing
        ctx.fillStyle = 'rgba(130, 175, 200, 0.48)';
        ctx.fillRect(x + 8, y + rh - 32, cw - 16, 18);
        ctx.strokeStyle = '#5c554b';
        ctx.lineWidth = 2;
        ctx.strokeRect(x + 8, y + rh - 32, cw - 16, 18);
        // Subtle warm interior light on some apartments
        if (rng() > 0.5) {
          ectx.fillStyle = `rgba(255, 210, 140, ${0.45 + rng() * 0.4})`;
          ectx.fillRect(x + 22, y + 16, cw - 44, rh - 38);
        }
      }
    }
  } else {
    // Mall limestone / sandstone decorative arches
    ctx.fillStyle = '#d6c3a4';
    ctx.fillRect(0, 0, 512, 512);
    for (let y = 0; y < 512; y += 32) {
      ctx.fillStyle = 'rgba(110, 88, 60, 0.14)';
      ctx.fillRect(0, y, 512, 2);
    }
    for (let col = 0; col < 4; col++) {
      const cx = col * 128 + 64;
      ctx.fillStyle = '#1b2e3d';
      ctx.beginPath();
      ctx.arc(cx, 330, 38, Math.PI, 0);
      ctx.lineTo(cx + 38, 490);
      ctx.lineTo(cx - 38, 490);
      ctx.closePath();
      ctx.fill();
      ectx.fillStyle = 'rgba(255, 224, 165, 0.8)';
      ectx.beginPath();
      ectx.arc(cx, 330, 34, Math.PI, 0);
      ectx.lineTo(cx + 34, 486);
      ectx.lineTo(cx - 34, 486);
      ectx.closePath();
      ectx.fill();
    }
  }

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = 4;
  const emissiveMap = new THREE.CanvasTexture(ec);
  emissiveMap.colorSpace = THREE.SRGBColorSpace;
  emissiveMap.wrapS = THREE.RepeatWrapping;
  emissiveMap.wrapT = THREE.RepeatWrapping;
  emissiveMap.anisotropy = 2;
  return { map, emissiveMap };
}

export function createBahrainStoreSignTexture(
  english: string,
  arabic: string,
  bgColor: string,
  accentColor: string,
  textColor = '#ffffff'
): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 160);
  ctx.fillStyle = bgColor;
  ctx.fillRect(0, 0, 512, 160);
  ctx.fillStyle = accentColor;
  ctx.fillRect(0, 0, 512, 14);
  ctx.fillRect(0, 146, 512, 14);
  ctx.strokeStyle = 'rgba(255,255,255,0.22)';
  ctx.lineWidth = 4;
  ctx.strokeRect(8, 20, 496, 120);

  ctx.fillStyle = textColor;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 40px sans-serif';
  ctx.fillText(arabic, 256, 58);
  ctx.font = 'bold 34px "Chakra Petch", sans-serif';
  ctx.fillText(english, 256, 110);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export function createBillboardTexture(
  headline: string,
  subline: string,
  colorA: string,
  colorB: string
): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 224);
  const g = ctx.createLinearGradient(0, 0, 512, 224);
  g.addColorStop(0, colorA);
  g.addColorStop(1, colorB);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 224);
  // Subtle geometric Gulf motif
  ctx.fillStyle = 'rgba(255,255,255,0.08)';
  ctx.beginPath();
  ctx.moveTo(380, 0);
  ctx.lineTo(512, 0);
  ctx.lineTo(512, 224);
  ctx.lineTo(290, 224);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'left';
  ctx.font = 'bold 42px "Chakra Petch", sans-serif';
  ctx.fillText(headline, 28, 96);
  ctx.fillStyle = 'rgba(255,255,255,0.88)';
  ctx.font = '600 22px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(subline, 28, 148);
  ctx.fillStyle = '#ce1126';
  ctx.fillRect(28, 174, 88, 6);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export function createCrosswalkTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 256);
  ctx.clearRect(0, 0, 512, 256);
  ctx.fillStyle = 'rgba(235, 240, 245, 0.88)';
  for (let i = 0; i < 8; i++) {
    ctx.fillRect(i * 64 + 10, 12, 34, 232);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export type RegulatorySignKind =
  | 'stop'
  | 'give_way'
  | 'no_entry'
  | 'speed_limit'
  | 'no_parking'
  | 'roundabout'
  | 'pedestrian'
  | 'school_zone'
  | 'road_works'
  | 'merging';

export function createRegulatorySignTexture(
  kind: RegulatorySignKind,
  arabicLabel: string,
  englishLabel: string,
  value?: string
): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 320);
  ctx.clearRect(0, 0, 256, 320);

  // Subtle metallic backing board
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(8, 8, 240, 304);
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 6;
  ctx.strokeRect(8, 8, 240, 304);

  const cx = 128;
  const cy = 114;

  if (kind === 'stop') {
    ctx.fillStyle = '#ce1126';
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
      const x = cx + Math.cos(a) * 82;
      const y = cy + Math.sin(a) * 82;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 6;
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.font = 'bold 34px sans-serif';
    ctx.fillText('قف', cx, cy - 12);
    ctx.font = 'bold 32px "Chakra Petch", sans-serif';
    ctx.fillText('STOP', cx, cy + 28);
  } else if (kind === 'no_entry') {
    ctx.fillStyle = '#ce1126';
    ctx.beginPath();
    ctx.arc(cx, cy, 78, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(cx - 56, cy - 14, 112, 28);
  } else if (kind === 'speed_limit') {
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(cx, cy, 78, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ce1126';
    ctx.lineWidth = 18;
    ctx.stroke();
    ctx.fillStyle = '#0f172a';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 74px "Chakra Petch", sans-serif';
    ctx.fillText(value ?? '100', cx, cy + 4);
  } else if (kind === 'no_parking') {
    ctx.fillStyle = '#1c69d4';
    ctx.beginPath();
    ctx.arc(cx, cy, 76, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ce1126';
    ctx.lineWidth = 18;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx - 50, cy - 50);
    ctx.lineTo(cx + 50, cy + 50);
    ctx.moveTo(cx + 50, cy - 50);
    ctx.lineTo(cx - 50, cy + 50);
    ctx.stroke();
  } else if (kind === 'roundabout') {
    ctx.fillStyle = '#1c69d4';
    ctx.beginPath();
    ctx.arc(cx, cy, 76, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 12;
    ctx.beginPath();
    ctx.arc(cx, cy, 38, 0.3, Math.PI * 1.85);
    ctx.stroke();
  } else {
    // Triangular Bahrain warning/give-way sign
    ctx.fillStyle = kind === 'road_works' ? '#facc15' : '#ffffff';
    ctx.beginPath();
    if (kind === 'give_way') {
      ctx.moveTo(cx - 76, cy - 56);
      ctx.lineTo(cx + 76, cy - 56);
      ctx.lineTo(cx, cy + 72);
    } else {
      ctx.moveTo(cx, cy - 72);
      ctx.lineTo(cx + 80, cy + 62);
      ctx.lineTo(cx - 80, cy + 62);
    }
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#ce1126';
    ctx.lineWidth = 14;
    ctx.stroke();
    ctx.fillStyle = '#0f172a';
    ctx.textAlign = 'center';
    ctx.font = 'bold 42px sans-serif';
    const glyph =
      kind === 'pedestrian'
        ? '🚶'
        : kind === 'school_zone'
        ? 'S'
        : kind === 'road_works'
        ? '!'
        : kind === 'merging'
        ? '↗'
        : '';
    if (glyph) ctx.fillText(glyph, cx, cy + 28);
  }

  // Bilingual bottom plaque
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(14, 214, 228, 92);
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 26px sans-serif';
  ctx.fillText(arabicLabel, cx, 244);
  ctx.font = 'bold 20px "Chakra Petch", sans-serif';
  ctx.fillStyle = '#e2e8f0';
  ctx.fillText(englishLabel, cx, 280);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}
