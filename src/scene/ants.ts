// Instanced ants: one merged <=350-tri geometry, shader leg wiggle, per-instance
// colour/scale, zero per-frame allocations (render spec §9c). Movement lives in
// the simulation (src/sim/sim.ts); this file only renders agents.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { COLONY_COLORS } from './world';
import { SHELF } from './world';

/** Per-species size multipliers (carpenter, bullet, fire, leafcutter, slave-maker). */
const SPECIES_SCALE = [1.5, 1.2, 0.85, 1.1, 0.9];
const BASE_LENGTH = 0.008; // metres per geometry unit -> ~9-12 mm on screen

/** What the renderer needs from a sim agent each frame. */
export interface RenderAgent {
  colony: number;
  x: number;
  z: number;
  heading: number;
  scale: number;
  carrying: boolean;
  soldier: boolean;
}

function withPhase(geo: THREE.BufferGeometry, phase: number): THREE.BufferGeometry {
  const pos = geo.attributes.position;
  if (pos === undefined) throw new Error('geometry without position attribute');
  geo.setAttribute('aLegPhase', new THREE.BufferAttribute(new Float32Array(pos.count).fill(phase), 1));
  return geo;
}

/** Build one ant: head/thorax/gaster + petiole + mandibles + antennae + 6 legs. */
function buildAntGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];

  const sphere = (r: number, sx: number, sy: number, sz: number, z: number) => {
    const g = new THREE.SphereGeometry(r, 5, 4);
    g.scale(sx, sy, sz);
    g.translate(0, 0, z);
    return withPhase(g, 0);
  };
  parts.push(sphere(0.16, 1.0, 0.85, 0.9, 0.42)); // head
  parts.push(sphere(0.13, 0.9, 0.9, 1.1, 0.1)); // thorax
  parts.push(sphere(0.2, 0.95, 0.95, 1.25, -0.34)); // gaster

  const petiole = new THREE.BoxGeometry(0.05, 0.06, 0.14);
  petiole.translate(0, 0.02, -0.06);
  parts.push(withPhase(petiole, 0));

  // Mandibles.
  for (const side of [-1, 1]) {
    const m = new THREE.BoxGeometry(0.03, 0.02, 0.09);
    m.translate(side * 0.02, 0, 0.045);
    m.rotateY(side * -0.25);
    m.translate(side * 0.05, -0.03, 0.56);
    parts.push(withPhase(m, 0));
  }

  // Antennae (phases 7/8 get a gentle sway from the same shader).
  for (const side of [-1, 1]) {
    const a = new THREE.BoxGeometry(0.17, 0.014, 0.014);
    a.translate(0.085, 0, 0);
    a.rotateZ(0.4);
    a.rotateY(side * -0.55);
    a.translate(side * 0.04, 0.12, 0.52);
    parts.push(withPhase(a, side < 0 ? 7 : 8));
  }

  // Six legs: phases 1..6. Right side angles from +X toward +Z; left mirrored.
  const legAngles = [0.55, 0.05, -0.5];
  const attachZ = [0.18, 0.08, -0.02];
  let phase = 1;
  for (const side of [1, -1]) {
    for (let i = 0; i < 3; i++) {
      const leg = new THREE.BoxGeometry(0.3, 0.022, 0.022);
      leg.translate(0.15, 0, 0); // root at origin, extends +X
      leg.rotateZ(-0.5); // tip droops
      const phi = side > 0 ? legAngles[i]! : Math.PI - legAngles[i]!;
      leg.rotateY(-phi);
      leg.translate(side * 0.06, 0.02, attachZ[i]!);
      parts.push(withPhase(leg, phase));
      phase++;
    }
  }

  const merged = mergeGeometries(parts, false);
  if (merged === null) throw new Error('ant geometry merge failed');
  return merged;
}

export interface AntSwarm {
  mesh: THREE.InstancedMesh;
  sync: (agents: RenderAgent[], t: number, selected?: Set<RenderAgent>) => void;
}

export function createAntSwarm(scene: THREE.Scene, maxCount: number): AntSwarm {
  const geo = buildAntGeometry();
  const uTime = { value: 0 };

  const mat = new THREE.MeshStandardMaterial({
    color: 0xffffff, // per-instance colour multiplies this
    roughness: 0.55,
    metalness: 0.05,
  });
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = uTime;
    shader.vertexShader =
      'attribute float aLegPhase;\nuniform float uTime;\n' + shader.vertexShader;
    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
       if (aLegPhase > 0.5) {
         float wig = sin(uTime * 22.0 + aLegPhase * 2.1);
         transformed.y += wig * 0.035;
         transformed.x += cos(uTime * 22.0 + aLegPhase * 1.7) * 0.02;
       }`,
    );
  };

  const mesh = new THREE.InstancedMesh(geo, mat, maxCount);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.frustumCulled = false; // stale bounding sphere pitfall (render spec §4.5)
  mesh.matrixAutoUpdate = false;
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  // Pre-allocate instance colours so setColorAt has a buffer.
  mesh.setColorAt(0, new THREE.Color(0xffffff));

  // Preallocated temps: zero per-frame allocations.
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  const pos = new THREE.Vector3();
  const scl = new THREE.Vector3();
  const color = new THREE.Color();
  const loadColor = new THREE.Color(0xe8dcc0);
  const white = new THREE.Color(0xffffff);

  function sync(agents: RenderAgent[], t: number, selected?: Set<RenderAgent>): void {
    uTime.value = t;
    const n = Math.min(agents.length, maxCount);
    for (let i = 0; i < n; i++) {
      const a = agents[i]!;
      const scale =
        BASE_LENGTH *
        (SPECIES_SCALE[a.colony] ?? 1) *
        a.scale *
        (a.carrying ? 1.15 : 1);
      pos.set(a.x, SHELF.boardY + 0.0006, a.z);
      q.setFromAxisAngle(up, a.heading);
      scl.setScalar(scale);
      m.compose(pos, q, scl);
      mesh.setMatrixAt(i, m);
      const tint = COLONY_COLORS[a.colony] ?? 0x8b3a2e;
      color.setHex(tint);
      if (a.soldier) color.multiplyScalar(0.55); // soldiers read darker
      if (a.carrying) color.lerp(loadColor, 0.35); // load reads pale
      if (selected !== undefined && selected.has(a)) color.lerp(white, 0.65);
      mesh.setColorAt(i, color);
    }
    mesh.count = n;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor !== null) mesh.instanceColor.needsUpdate = true;
  }

  scene.add(mesh);
  return { mesh, sync };
}