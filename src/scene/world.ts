// The basement shelf world: multi-layered storage shelf, five 1-gallon mason
// jars (soil-filled, tunnels through the soil), clutter, lights, dust.
// Layout per AGENTS.md day-22 plan; materials per research/day22-render.md.

import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  woodMaterial,
  rustMaterial,
  soilMaterial,
  glassMaterial,
  plasticMaterial,
  paperMaterial,
  cobwebMaterial,
  moteSprite,
} from './materials';

export const SHELF = {
  width: 1.6, // x extent
  depth: 0.45, // z extent
  boardY: 0, // battlefield board top surface
  boardThickness: 0.03,
  upperY: 0.55,
  lowerY: -0.45,
  floorY: -0.95,
};

export type JarState = 'lidded' | 'lidAskew' | 'cracked' | 'fallen' | 'open';

export interface JarInfo {
  index: number;
  species: number; // 0 carpenter, 1 bullet, 2 fire, 3 leafcutter, 4 slave-maker
  state: JarState;
  group: THREE.Group;
  mouth: THREE.Vector3; // world position of the jar mouth / tunnel entrance
  soilTop: number; // world y of the soil surface
}

const JAR_RADIUS = 0.065;
const JAR_HEIGHT = 0.21;

/** Colony tints (visual only for round 1; species traits come later). */
export const COLONY_COLORS = [0x8b3a2e, 0x26221e, 0xa33b20, 0x6b4a2f, 0xc7a34a];

function jarProfile(): THREE.Vector2[] {
  // 1-gallon wide-mouth mason jar silhouette (r, y), lathed around Y.
  const pts: [number, number][] = [
    [0.0, 0.0],
    [0.052, 0.0],
    [0.062, 0.006],
    [JAR_RADIUS, 0.014],
    [JAR_RADIUS, 0.148],
    [0.062, 0.162],
    [0.052, 0.178],
    [0.045, 0.19],
    [0.044, 0.2],
    [0.046, 0.204],
    [0.046, JAR_HEIGHT],
  ];
  return pts.map(([r, y]) => new THREE.Vector2(r, y));
}

function makeLid(rust: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.047, 0.047, 0.008, 32), rust);
  disc.position.y = 0.004;
  const band = new THREE.Mesh(
    new THREE.CylinderGeometry(0.048, 0.048, 0.016, 32, 1, true),
    rust,
  );
  band.position.y = -0.004;
  disc.castShadow = true;
  band.castShadow = true;
  g.add(disc, band);
  return g;
}

function makeCrack(): THREE.Group {
  // Jagged dark line on the glass: thin line segments just outside the surface.
  const g = new THREE.Group();
  const mat = new THREE.LineBasicMaterial({ color: 0x223028, transparent: true, opacity: 0.75 });
  const pts: THREE.Vector3[] = [];
  let a = 0.4;
  let y = 0.12;
  for (let i = 0; i < 7; i++) {
    const r = JAR_RADIUS + 0.0012;
    pts.push(new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r));
    a += 0.12 + (i % 2) * 0.1;
    y -= 0.016 + (i % 3) * 0.004;
  }
  const geo = new THREE.BufferGeometry().setFromPoints(pts);
  g.add(new THREE.Line(geo, mat));
  return g;
}

function buildJar(
  scene: THREE.Scene,
  index: number,
  species: number,
  state: JarState,
  x: number,
  z: number,
  glassMat: THREE.Material,
  rust: THREE.Material,
  soil: THREE.Material,
): JarInfo {
  const group = new THREE.Group();
  group.position.set(x, SHELF.boardY, z);

  const glass = new THREE.Mesh(new THREE.LatheGeometry(jarProfile(), 48), glassMat);
  glass.castShadow = false; // transmission objects: no shadow cast (render spec)
  glass.receiveShadow = false;
  group.add(glass);

  // Soil fill: bottom ~70% of the jar.
  const soilH = 0.145;
  const soilMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(JAR_RADIUS - 0.008, JAR_RADIUS - 0.008, soilH, 40),
    soil,
  );
  soilMesh.position.y = soilH / 2 + 0.004;
  soilMesh.castShadow = true;
  soilMesh.receiveShadow = true;
  group.add(soilMesh);

  if (state === 'cracked') group.add(makeCrack());

  const mouth = new THREE.Vector3(x, SHELF.boardY + JAR_HEIGHT, z);
  if (state !== 'fallen') {
    // Upright jars: the colony enters at the base (crack / tube gap), not the
    // lid — so the milling entrance reads on the shelf. Sits OUTSIDE the
    // jar-avoidance radius, or sieges could never reach it.
    mouth.set(x, SHELF.boardY + 0.004, z + JAR_RADIUS + 0.015);
  }
  if (state === 'lidded' || state === 'lidAskew' || state === 'cracked') {
    const lid = makeLid(rust);
    lid.position.y = JAR_HEIGHT;
    if (state === 'lidAskew') {
      lid.rotation.z = 0.12;
      lid.position.x = 0.006;
    }
    group.add(lid);
  }
  if (state === 'fallen') {
    // Lie on its side; mouth faces +x; lid popped off onto the shelf.
    group.rotation.z = -Math.PI / 2;
    group.position.y = SHELF.boardY + JAR_RADIUS;
    mouth.set(x + JAR_HEIGHT * 0.9, SHELF.boardY + JAR_RADIUS, z);
    const lid = makeLid(rust);
    lid.position.set(x + 0.16, SHELF.boardY + 0.004, z + 0.05);
    lid.rotation.z = Math.PI; // upside-down disc on the shelf
    scene.add(lid);
  }

  scene.add(group);
  return { index, species, state, group, mouth, soilTop: SHELF.boardY + soilH + 0.004 };
}

function buildShelf(scene: THREE.Scene): void {
  const wood = woodMaterial();
  const { width, depth, boardY, boardThickness, upperY, lowerY, floorY } = SHELF;

  const plank = (w: number, h: number, d: number, x: number, y: number, z: number) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wood);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    scene.add(m);
    return m;
  };

  // Battlefield board + upper storage board + lower board.
  plank(width, boardThickness, depth, 0, boardY - boardThickness / 2, 0);
  plank(width, boardThickness, depth, 0, upperY - boardThickness / 2, 0);
  plank(width, boardThickness, depth * 0.9, 0, lowerY - boardThickness / 2, -0.02);

  // Side panels + back panel.
  const sideH = upperY - floorY + 0.06;
  plank(0.025, sideH, depth, -width / 2 + 0.0125, (upperY + floorY) / 2, 0);
  plank(0.025, sideH, depth, width / 2 - 0.0125, (upperY + floorY) / 2, 0);
  const back = plank(width, sideH, 0.015, 0, (upperY + floorY) / 2, -depth / 2 + 0.0075);
  back.castShadow = false;

  // Floor + dim back wall for fog depth.
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(8, 8),
    new THREE.MeshStandardMaterial({ color: 0x14100c, roughness: 0.95 }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = floorY;
  floor.receiveShadow = true;
  scene.add(floor);

  const wall = new THREE.Mesh(
    new THREE.PlaneGeometry(8, 4),
    new THREE.MeshStandardMaterial({ color: 0x191512, roughness: 1 }),
  );
  wall.position.set(0, 0.5, -1.6);
  scene.add(wall);
}

function buildClutter(scene: THREE.Scene): void {
  const { width, depth, boardY, upperY, lowerY } = SHELF;

  // --- upper board: books, Rubik's cube, coke bottle, post-its
  const bookColors = [0x5d3a3a, 0x3a4a5d, 0x4a5d3a, 0x6b5a3a, 0x443a5d];
  let bx = -width / 2 + 0.12;
  for (let i = 0; i < 5; i++) {
    const h = 0.16 + (i % 3) * 0.025;
    const t = 0.028 + (i % 2) * 0.012;
    const book = new THREE.Mesh(
      new THREE.BoxGeometry(t, h, 0.13 + (i % 2) * 0.02),
      new THREE.MeshStandardMaterial({ color: bookColors[i]!, roughness: 0.8 }),
    );
    book.position.set(bx, upperY + h / 2, -0.04);
    book.rotation.z = i === 4 ? -0.16 : 0; // last one leaning
    book.castShadow = true;
    book.receiveShadow = true;
    scene.add(book);
    bx += t + 0.006;
  }
  // One book lying flat on top of the row.
  const flat = new THREE.Mesh(
    new THREE.BoxGeometry(0.14, 0.03, 0.1),
    new THREE.MeshStandardMaterial({ color: 0x7a4a3a, roughness: 0.85 }),
  );
  flat.position.set(-width / 2 + 0.2, upperY + 0.185, -0.03);
  flat.rotation.y = 0.2;
  flat.castShadow = true;
  scene.add(flat);

  // Rubik's cube: canvas sticker texture.
  const cubeC = document.createElement('canvas');
  cubeC.width = 96;
  cubeC.height = 96;
  const cctx = cubeC.getContext('2d')!;
  const sticker = ['#c23b2e', '#e8a03c', '#e8d44d', '#3f9e4d', '#2e6dc2', '#e8e8e2'];
  cctx.fillStyle = '#141414';
  cctx.fillRect(0, 0, 96, 96);
  for (let gy = 0; gy < 3; gy++) {
    for (let gx = 0; gx < 3; gx++) {
      cctx.fillStyle = sticker[(gx * 3 + gy * 5 + gx * gy) % 6]!;
      cctx.fillRect(gx * 32 + 3, gy * 32 + 3, 26, 26);
    }
  }
  const cubeTex = new THREE.CanvasTexture(cubeC);
  cubeTex.colorSpace = THREE.SRGBColorSpace;
  const cube = new THREE.Mesh(
    new THREE.BoxGeometry(0.055, 0.055, 0.055),
    new THREE.MeshStandardMaterial({ map: cubeTex, roughness: 0.4 }),
  );
  cube.position.set(-0.1, upperY + 0.0275, 0.06);
  cube.rotation.y = 0.5;
  cube.castShadow = true;
  scene.add(cube);

  // Old coke bottle, standing, dark plastic + label band.
  const bottle = new THREE.Group();
  const body = new THREE.Mesh(
    new THREE.CylinderGeometry(0.032, 0.034, 0.16, 20),
    plasticMaterial(0x2a1408),
  );
  body.position.y = 0.08;
  const shoulder = new THREE.Mesh(
    new THREE.CylinderGeometry(0.014, 0.032, 0.05, 20),
    plasticMaterial(0x2a1408),
  );
  shoulder.position.y = 0.185;
  const neck = new THREE.Mesh(
    new THREE.CylinderGeometry(0.013, 0.013, 0.03, 16),
    plasticMaterial(0x2a1408),
  );
  neck.position.y = 0.225;
  const label = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0345, 0.0345, 0.06, 20, 1, true),
    new THREE.MeshStandardMaterial({ color: 0xb8322e, roughness: 0.6, side: THREE.DoubleSide }),
  );
  label.position.y = 0.09;
  body.castShadow = shoulder.castShadow = neck.castShadow = true;
  bottle.add(body, shoulder, neck, label);
  bottle.position.set(0.32, upperY, -0.08);
  scene.add(bottle);

  // Post-it notes: upper board + one on the battlefield board edge.
  const postItColors = [0xe8d44d, 0xe89ab0, 0x9ad4e8];
  for (let i = 0; i < 3; i++) {
    const note = new THREE.Mesh(
      new THREE.PlaneGeometry(0.042, 0.042),
      paperMaterial(postItColors[i]!),
    );
    note.rotation.x = -Math.PI / 2;
    note.rotation.z = (i - 1) * 0.4;
    note.position.set(0.62 + i * 0.05, upperY + 0.001, 0.08 - i * 0.03);
    scene.add(note);
  }
  const battleNote = new THREE.Mesh(
    new THREE.PlaneGeometry(0.05, 0.05),
    paperMaterial(0xe8d44d),
  );
  battleNote.rotation.x = -Math.PI / 2;
  battleNote.rotation.z = 0.3;
  battleNote.position.set(-0.45, boardY + 0.001, 0.16);
  scene.add(battleNote);

  // --- lower board: dirty plate + a tin
  const plate = new THREE.Mesh(
    new THREE.CylinderGeometry(0.09, 0.07, 0.012, 28),
    new THREE.MeshStandardMaterial({ color: 0xcfc8b8, roughness: 0.75 }),
  );
  plate.position.set(-0.3, lowerY + 0.006, 0.0);
  plate.castShadow = true;
  plate.receiveShadow = true;
  scene.add(plate);
  const stain = new THREE.Mesh(
    new THREE.CircleGeometry(0.045, 20),
    new THREE.MeshStandardMaterial({ color: 0x8a7a5a, roughness: 1 }),
  );
  stain.rotation.x = -Math.PI / 2;
  stain.position.set(-0.29, lowerY + 0.0125, 0.01);
  scene.add(stain);
  const tin = new THREE.Mesh(
    new THREE.CylinderGeometry(0.035, 0.035, 0.11, 20),
    rustMaterial(),
  );
  tin.position.set(0.25, lowerY + 0.055, -0.05);
  tin.castShadow = true;
  scene.add(tin);

  // --- battlefield board: food nodes are sim-owned (see createFoodNodeMesh);
  // cobwebs stay as static dressing.
  const web = cobwebMaterial();
  const webGeo = new THREE.PlaneGeometry(0.16, 0.16);
  const web1 = new THREE.Mesh(webGeo, web);
  // Strands fan from the canvas top-left corner: anchor at the shelf's top-left.
  web1.position.set(-width / 2 + 0.08, upperY - 0.08, -depth / 2 + 0.02);
  scene.add(web1);
  const web2 = new THREE.Mesh(webGeo, web);
  // Mirror horizontally so the fan hangs from the top-right corner.
  web2.scale.x = -1;
  web2.position.set(width / 2 - 0.08, boardY + 0.18, -depth / 2 + 0.02);
  scene.add(web2);
}

/** Visual for a sim-owned food node; the sim scales the group as it depletes. */
export function createFoodNodeMesh(
  kind: 'sugar' | 'crumbs' | 'spider' | 'seeds',
): THREE.Group {
  const g = new THREE.Group();
  if (kind === 'sugar') {
    const pile = new THREE.Mesh(
      new THREE.SphereGeometry(0.035, 18, 12, 0, Math.PI * 2, 0, Math.PI / 2),
      new THREE.MeshStandardMaterial({ color: 0xf2efe6, roughness: 0.95 }),
    );
    pile.scale.y = 0.45;
    pile.castShadow = true;
    g.add(pile);
  } else if (kind === 'crumbs') {
    const mat = new THREE.MeshStandardMaterial({ color: 0xc8a878, roughness: 0.9 });
    const geo = new THREE.TetrahedronGeometry(0.006);
    for (let i = 0; i < 9; i++) {
      const m = new THREE.Mesh(geo, mat);
      const a = i * 2.4;
      m.position.set(Math.cos(a) * (0.015 + (i % 4) * 0.012), 0.003, Math.sin(a) * (0.012 + (i % 3) * 0.012));
      m.rotation.set(i, i * 2, i * 3);
      g.add(m);
    }
  } else if (kind === 'spider') {
    // A dead spider: dark body + eight thin legs, the protein prize.
    const mat = new THREE.MeshStandardMaterial({ color: 0x2a2018, roughness: 0.7 });
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.016, 10, 8), mat);
    body.scale.set(1.2, 0.8, 1.4);
    body.position.y = 0.01;
    body.castShadow = true;
    g.add(body);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.009, 8, 6), mat);
    head.position.set(0, 0.009, 0.02);
    g.add(head);
    const legGeo = new THREE.BoxGeometry(0.026, 0.002, 0.002);
    for (let i = 0; i < 8; i++) {
      const leg = new THREE.Mesh(legGeo, mat);
      const side = i < 4 ? 1 : -1;
      const a = 0.4 + (i % 4) * 0.5;
      leg.position.set(side * 0.014, 0.006, -0.01 + (i % 4) * 0.008);
      leg.rotation.y = side * a;
      leg.rotation.z = side * -0.5;
      g.add(leg);
    }
  } else {
    // Seeds: a scattered pile of tan ellipsoids.
    const mat = new THREE.MeshStandardMaterial({ color: 0xb99a5a, roughness: 0.85 });
    const geo = new THREE.SphereGeometry(0.005, 6, 5);
    for (let i = 0; i < 14; i++) {
      const m = new THREE.Mesh(geo, mat);
      const a = i * 2.39996;
      const r = 0.008 + (i % 5) * 0.008;
      m.position.set(Math.cos(a) * r, 0.004, Math.sin(a) * r);
      m.scale.set(1, 0.7, 1.4);
      m.rotation.y = a;
      g.add(m);
    }
  }
  return g;
}

function buildLights(scene: THREE.Scene): void {
  // Warm key spot (the basement bulb) + cool hemisphere fill + dim IBL.
  const key = new THREE.SpotLight(0xffd99a, 55, 0, Math.PI / 3.2, 0.45, 2);
  key.position.set(0.9, 1.4, 0.9);
  key.target.position.set(0, 0, 0);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.bias = -0.0004;
  key.shadow.normalBias = 0.03;
  key.shadow.camera.near = 0.3;
  key.shadow.camera.far = 5;
  scene.add(key, key.target);

  const fill = new THREE.HemisphereLight(0x51617e, 0x241b12, 0.3);
  scene.add(fill);

  // Cool rim from behind-left: glass edges and lid rims catch a highlight so
  // the jars read as glass, not barrels (look-dev: every material class needs
  // a specular cue at the silhouette).
  const rim = new THREE.DirectionalLight(0x8fa3c8, 0.9);
  rim.position.set(-1.2, 0.9, -0.9);
  rim.castShadow = false;
  scene.add(rim);

  // Visible bulb + cord for the diorama read.
  const bulb = new THREE.Mesh(
    new THREE.SphereGeometry(0.02, 12, 8),
    new THREE.MeshBasicMaterial({ color: 0xffe9b8 }),
  );
  bulb.position.copy(key.position);
  scene.add(bulb);
  const cord = new THREE.Mesh(
    new THREE.CylinderGeometry(0.002, 0.002, 0.5, 6),
    new THREE.MeshStandardMaterial({ color: 0x1a1a1a, roughness: 0.9 }),
  );
  cord.position.set(key.position.x, key.position.y + 0.25, key.position.z);
  scene.add(cord);

  // Dim studio IBL so PBR materials have something to reflect.
  const pmrem = new THREE.PMREMGenerator(scene.userData.renderer as THREE.WebGLRenderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  // r187: scene.environmentIntensity overrides per-material envMapIntensity.
  scene.environmentIntensity = 0.25;
}

function buildDust(scene: THREE.Scene): { update: (t: number) => void } {
  const N = 400;
  const pos = new Float32Array(N * 3);
  const seed = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    pos[i * 3] = (Math.random() - 0.5) * 1.9;
    pos[i * 3 + 1] = -0.2 + Math.random() * 1.0;
    pos[i * 3 + 2] = -0.3 + Math.random() * 0.8;
    seed[i] = Math.random() * 100;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const mat = new THREE.PointsMaterial({
    size: 0.006,
    map: moteSprite(),
    transparent: true,
    opacity: 0.35,
    depthWrite: false,
    blending: THREE.NormalBlending,
    sizeAttenuation: true,
  });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  scene.add(points);

  const posAttr = geo.attributes.position;
  if (posAttr === undefined) throw new Error('dust geometry without position');
  const base = pos.slice();
  return {
    update(t: number) {
      const arr = posAttr.array as Float32Array;
      for (let i = 0; i < N; i++) {
        const s = seed[i]!;
        arr[i * 3] = base[i * 3]! + Math.sin(t * 0.11 + s) * 0.03;
        arr[i * 3 + 1] =
          ((base[i * 3 + 1]! + t * 0.008 + s * 0.01) % 1.0) + -0.2 + (s % 0.2);
        arr[i * 3 + 2] = base[i * 3 + 2]! + Math.cos(t * 0.09 + s * 1.7) * 0.03;
      }
      posAttr.needsUpdate = true;
    },
  };
}

export interface World {
  jars: JarInfo[];
  updateDust: (t: number) => void;
}

export function buildWorld(scene: THREE.Scene): World {
  buildShelf(scene);
  buildClutter(scene);
  buildLights(scene);

  const glass = glassMaterial(JAR_RADIUS, JAR_HEIGHT);
  const rust = rustMaterial();
  const soil = soilMaterial();

  // Five colonies, one jar each. States give the map its chokepoints.
  const jars: JarInfo[] = [
    buildJar(scene, 0, 0, 'lidded', -0.58, 0.0, glass, rust, soil),
    buildJar(scene, 1, 1, 'lidAskew', -0.29, 0.03, glass, rust, soil),
    buildJar(scene, 2, 2, 'cracked', 0.0, -0.02, glass, rust, soil),
    buildJar(scene, 3, 3, 'fallen', 0.3, 0.06, glass, rust, soil),
    buildJar(scene, 4, 4, 'open', 0.58, 0.0, glass, rust, soil),
  ];

  const dust = buildDust(scene);
  return { jars, updateDust: dust.update };
}