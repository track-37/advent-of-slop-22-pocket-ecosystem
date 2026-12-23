// Procedural material recipes for the basement shelf, per research/day22-render.md §9a.
// All textures are generated on canvases at load time — no downloaded assets.

import * as THREE from 'three';
import { fbm, valueNoise, valueNoise3, heightToNormal } from './noise';

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')!];
}

function tex(canvas: HTMLCanvasElement, repeatX = 1, repeatY = 1, srgb = false): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(canvas);
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeatX, repeatY);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

// ---------------------------------------------------------------- wood

export interface WoodMaps {
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
}

let woodCache: WoodMaps | null = null;

export function woodMaps(): WoodMaps {
  if (woodCache) return woodCache;
  const S = 512;
  const [colorC, cctx] = makeCanvas(S, S);
  const [heightC, hctx] = makeCanvas(S, S);
  const [roughC, rctx] = makeCanvas(S, S);
  const cimg = cctx.createImageData(S, S);
  const himg = hctx.createImageData(S, S);
  const rimg = rctx.createImageData(S, S);

  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const u = x / S;
      const v = y / S;
      // Grain runs along x: stretch noise, add growth-ring bands.
      const stretch = fbm(u * 3, v * 24, 4);
      const rings = 0.5 + 0.5 * Math.sin((v * 14 + stretch * 3.5) * Math.PI * 2);
      const pore = valueNoise(u * 220, v * 220) > 0.82 ? 0.35 : 0;
      const grain = Math.min(1, rings * 0.4 + stretch * 0.5 + pore);
      // Color ramp: pale oak -> mid brown, gentle grain lines.
      const t = grain;
      const r = 116 + t * 52;
      const g = 86 + t * 40;
      const b = 58 + t * 28;
      const i = (y * S + x) * 4;
      cimg.data[i] = r;
      cimg.data[i + 1] = g;
      cimg.data[i + 2] = b;
      cimg.data[i + 3] = 255;
      const hv = Math.round(120 + grain * 100);
      himg.data[i] = hv;
      himg.data[i + 1] = hv;
      himg.data[i + 2] = hv;
      himg.data[i + 3] = 255;
      // Grain lines are rougher than the polished between.
      const rv = Math.round(140 + grain * 90);
      rimg.data[i] = rv;
      rimg.data[i + 1] = rv;
      rimg.data[i + 2] = rv;
      rimg.data[i + 3] = 255;
    }
  }
  cctx.putImageData(cimg, 0, 0);
  hctx.putImageData(himg, 0, 0);
  rctx.putImageData(rimg, 0, 0);

  woodCache = {
    map: tex(colorC, 1, 1, true),
    normalMap: tex(heightToNormal(heightC, 0.9)),
    roughnessMap: tex(roughC),
  };
  return woodCache;
}

export function woodMaterial(): THREE.MeshPhysicalMaterial {
  const m = woodMaps();
  return new THREE.MeshPhysicalMaterial({
    map: m.map,
    normalMap: m.normalMap,
    normalScale: new THREE.Vector2(0.4, 0.4),
    roughnessMap: m.roughnessMap,
    roughness: 1.0,
    metalness: 0,
    clearcoat: 0.55,
    clearcoatRoughness: 0.3,
  });
}

// ---------------------------------------------------------------- rusted metal

export interface RustMaps {
  map: THREE.CanvasTexture;
  metalnessMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
}

let rustCache: RustMaps | null = null;

export function rustMaps(): RustMaps {
  if (rustCache) return rustCache;
  const S = 256;
  const [colorC, cctx] = makeCanvas(S, S);
  const [metalC, mctx] = makeCanvas(S, S);
  const [roughC, rctx] = makeCanvas(S, S);
  const [heightC, hctx] = makeCanvas(S, S);
  const cimg = cctx.createImageData(S, S);
  const mimg = mctx.createImageData(S, S);
  const rimg = rctx.createImageData(S, S);
  const himg = hctx.createImageData(S, S);

  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const u = x / S;
      const v = y / S;
      // Rust blooms: fbm patches; bare metal shows through.
      const bloom = fbm(u * 6, v * 6, 5);
      const rust = Math.min(1, Math.max(0, (bloom - 0.42) * 3.2));
      const speck = valueNoise3(u * 90, v * 90, 7) * 0.25;
      const i = (y * S + x) * 4;
      // Bare: grey-blue steel; rust: orange-brown blooms.
      cimg.data[i] = 118 + rust * 78 + speck * 40;
      cimg.data[i + 1] = 116 + rust * 30 + speck * 22;
      cimg.data[i + 2] = 118 - rust * 52 + speck * 12;
      cimg.data[i + 3] = 255;
      const mv = Math.round(255 * (1 - rust * 0.8));
      mimg.data[i] = mv;
      mimg.data[i + 1] = mv;
      mimg.data[i + 2] = mv;
      mimg.data[i + 3] = 255;
      const rv = Math.round(90 + rust * 140 + speck * 30);
      rimg.data[i] = rv;
      rimg.data[i + 1] = rv;
      rimg.data[i + 2] = rv;
      rimg.data[i + 3] = 255;
      const hv = Math.round(110 + rust * 90 + speck * 50);
      himg.data[i] = hv;
      himg.data[i + 1] = hv;
      himg.data[i + 2] = hv;
      himg.data[i + 3] = 255;
    }
  }
  cctx.putImageData(cimg, 0, 0);
  mctx.putImageData(mimg, 0, 0);
  rctx.putImageData(rimg, 0, 0);
  hctx.putImageData(himg, 0, 0);

  rustCache = {
    map: tex(colorC, 2, 2, true),
    metalnessMap: tex(metalC, 2, 2),
    roughnessMap: tex(roughC, 2, 2),
    normalMap: tex(heightToNormal(heightC, 2.2), 2, 2),
  };
  return rustCache;
}

export function rustMaterial(): THREE.MeshStandardMaterial {
  const m = rustMaps();
  return new THREE.MeshStandardMaterial({
    map: m.map,
    metalnessMap: m.metalnessMap,
    roughnessMap: m.roughnessMap,
    normalMap: m.normalMap,
    normalScale: new THREE.Vector2(0.6, 0.6),
    metalness: 1.0,
    roughness: 1.0,
  });
}

// ---------------------------------------------------------------- soil

export interface SoilMaps {
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
}

let soilCache: SoilMaps | null = null;

export function soilMaps(): SoilMaps {
  if (soilCache) return soilCache;
  const S = 256;
  const [colorC, cctx] = makeCanvas(S, S);
  const [heightC, hctx] = makeCanvas(S, S);
  const [roughC, rctx] = makeCanvas(S, S);
  const cimg = cctx.createImageData(S, S);
  const himg = hctx.createImageData(S, S);
  const rimg = rctx.createImageData(S, S);

  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const u = x / S;
      const v = y / S;
      const clumps = fbm(u * 10, v * 10, 5);
      const grit = valueNoise3(u * 160, v * 160, 3);
      const damp = fbm(u * 3 + 9, v * 3 + 4, 3); // damp patches
      const i = (y * S + x) * 4;
      const base = 0.6 + clumps * 0.4 + (grit > 0.8 ? 0.25 : 0);
      const dark = 1 - damp * 0.4; // damp soil is darker
      cimg.data[i] = Math.round(46 * base * dark + 10);
      cimg.data[i + 1] = Math.round(34 * base * dark + 8);
      cimg.data[i + 2] = Math.round(24 * base * dark + 6);
      cimg.data[i + 3] = 255;
      const hv = Math.round(clumps * 160 + grit * 90);
      himg.data[i] = hv;
      himg.data[i + 1] = hv;
      himg.data[i + 2] = hv;
      himg.data[i + 3] = 255;
      // Damp patches are smoother (lower roughness).
      const rv = Math.round(230 - damp * 120 + grit * 20);
      rimg.data[i] = rv;
      rimg.data[i + 1] = rv;
      rimg.data[i + 2] = rv;
      rimg.data[i + 3] = 255;
    }
  }
  cctx.putImageData(cimg, 0, 0);
  hctx.putImageData(himg, 0, 0);
  rctx.putImageData(rimg, 0, 0);

  // Tunnel channels: winding dark grooves painted INTO the soil skin (a real
  // formicarium reads its tunnels as dark channels under the packed surface),
  // plus chamber blobs. No extra geometry, no draw calls.
  const channels = (ctx: CanvasRenderingContext2D, style: string, width: number) => {
    ctx.strokeStyle = style;
    ctx.lineWidth = width;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const rnd = (n: number) => {
      const x = Math.sin(n * 91.7 + 13.1) * 43758.5453;
      return x - Math.floor(x);
    };
    for (let c = 0; c < 5; c++) {
      ctx.beginPath();
      const x0 = 20 + rnd(c) * (S - 40);
      const amp = 14 + rnd(c + 5) * 22;
      const ph = rnd(c + 9) * 6.28;
      for (let y = -8; y <= S + 8; y += 8) {
        const x = x0 + Math.sin(y * 0.045 + ph) * amp + Math.sin(y * 0.013 + ph * 2) * 10;
        if (y === -8) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    // A few horizontal connectors + chamber blobs.
    for (let c = 0; c < 4; c++) {
      const y = 30 + rnd(c + 20) * (S - 60);
      const x = 30 + rnd(c + 30) * (S - 90);
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + 30, y + (rnd(c + 40) - 0.5) * 30, x + 60 + rnd(c + 50) * 40, y);
      ctx.stroke();
    }
    for (let c = 0; c < 6; c++) {
      const x = 20 + rnd(c + 60) * (S - 40);
      const y = 20 + rnd(c + 70) * (S - 40);
      ctx.beginPath();
      ctx.arc(x, y, 4 + rnd(c + 80) * 5, 0, Math.PI * 2);
      ctx.fill();
    }
  };
  cctx.fillStyle = 'rgba(16,11,7,0.85)';
  channels(cctx, 'rgba(16,11,7,0.85)', 6);
  hctx.fillStyle = 'rgb(30,30,30)';
  channels(hctx, 'rgb(30,30,30)', 6);
  rctx.fillStyle = 'rgb(110,110,110)';
  channels(rctx, 'rgb(110,110,110)', 6);

  soilCache = {
    map: tex(colorC, 1, 1, true),
    normalMap: tex(heightToNormal(heightC, 1.8)),
    roughnessMap: tex(roughC),
  };
  return soilCache;
}

export function soilMaterial(): THREE.MeshPhysicalMaterial {
  const m = soilMaps();
  return new THREE.MeshPhysicalMaterial({
    map: m.map,
    normalMap: m.normalMap,
    normalScale: new THREE.Vector2(0.8, 0.8),
    roughnessMap: m.roughnessMap,
    roughness: 0.9,
    metalness: 0,
    sheen: 0.25,
    sheenColor: new THREE.Color(0x3a2c20),
    sheenRoughness: 0.6,
  });
}

// ---------------------------------------------------------------- glass + dust

let dustRoughCache: THREE.CanvasTexture | null = null;

function dustRoughness(): THREE.CanvasTexture {
  if (dustRoughCache) return dustRoughCache;
  const S = 128;
  const [c, ctx] = makeCanvas(S, S);
  const img = ctx.createImageData(S, S);
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const blotch = fbm(x / S * 5, y / S * 5, 4);
      const i = (y * S + x) * 4;
      const v = Math.round(14 + blotch * 60); // mostly glossy, dusty patches
      img.data[i] = v;
      img.data[i + 1] = v;
      img.data[i + 2] = v;
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  dustRoughCache = tex(c, 3, 3);
  return dustRoughCache;
}

export function glassMaterial(jarRadius: number, jarHeight: number): THREE.MeshPhysicalMaterial {
  return new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    metalness: 0,
    roughness: 0.06,
    ior: 1.52,
    transmission: 1.0,
    // Thin wall: mason jar glass lenses very little. A big thickness smears
    // the soil behind it into bands (verified in headless diag).
    thickness: 0.012,
    attenuationColor: new THREE.Color(0xd8e8dc),
    attenuationDistance: 1.2,
    specularIntensity: 1,
    transparent: true,
    side: THREE.FrontSide,
    roughnessMap: dustRoughness(),
  });
}

// ---------------------------------------------------------------- misc props

export function plasticMaterial(color: number): THREE.MeshPhysicalMaterial {
  return new THREE.MeshPhysicalMaterial({
    color,
    roughness: 0.35,
    metalness: 0,
    clearcoat: 0.8,
    clearcoatRoughness: 0.15,
  });
}

export function paperMaterial(color: number): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.95, metalness: 0 });
}

export function cobwebMaterial(): THREE.MeshBasicMaterial {
  // Radial-streak web canvas: strands from one corner + connecting arcs.
  const S = 128;
  const [c, ctx] = makeCanvas(S, S);
  ctx.clearRect(0, 0, S, S);
  ctx.strokeStyle = 'rgba(220,214,200,0.9)';
  ctx.lineWidth = 1;
  // Strands fan out from the top-left corner.
  for (let i = 0; i <= 8; i++) {
    const a = (i / 8) * (Math.PI / 2);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(a) * S * 1.4, Math.sin(a) * S * 1.4);
    ctx.stroke();
  }
  // Connecting arcs between adjacent strands.
  for (let r = 18; r < S * 1.3; r += 22) {
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI / 2);
    ctx.stroke();
  }
  return new THREE.MeshBasicMaterial({
    map: tex(c, 1, 1, true),
    transparent: true,
    opacity: 0.5,
    side: THREE.DoubleSide,
    depthWrite: false,
    alphaTest: 0.02,
  });
}

/** Soft round sprite for dust motes. */
export function moteSprite(): THREE.CanvasTexture {
  const S = 32;
  const [c, ctx] = makeCanvas(S, S);
  const g = ctx.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  g.addColorStop(0, 'rgba(255,244,224,0.9)');
  g.addColorStop(0.5, 'rgba(255,244,224,0.35)');
  g.addColorStop(1, 'rgba(255,244,224,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, S, S);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}