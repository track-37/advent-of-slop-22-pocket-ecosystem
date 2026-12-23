// Instanced ants: one merged <=350-tri geometry per variant, shader leg wiggle,
// per-instance colour/scale, zero per-frame allocations (render spec §9c).

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { COLONY_COLORS, type JarInfo } from './world';
import { SHELF } from './world';

/** Per-species size multipliers (carpenter, bullet, fire, leafcutter, slave-maker). */
const SPECIES_SCALE = [1.5, 1.2, 0.85, 1.1, 0.9];
const BASE_LENGTH = 0.0045; // metres per geometry unit -> ~5 mm ants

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

interface Ant {
  x: number;
  z: number;
  heading: number;
  speed: number;
  scale: number;
  colony: number;
  tx: number;
  tz: number;
}

export interface AntSwarm {
  mesh: THREE.InstancedMesh;
  update: (dt: number, t: number) => void;
  count: number;
}

function pickTarget(jars: JarInfo[], colony: number): [number, number] {
  // Half the time head somewhere near the ant's own jar mouth, half anywhere.
  if (Math.random() < 0.5) {
    const jar = jars[colony];
    if (jar !== undefined) {
      const a = Math.random() * Math.PI * 2;
      const r = 0.09 + Math.random() * 0.1;
      return [jar.mouth.x + Math.cos(a) * r, jar.mouth.z + Math.sin(a) * r];
    }
  }
  return [(Math.random() - 0.5) * 1.4, (Math.random() - 0.5) * 0.34];
}

export function createAntSwarm(scene: THREE.Scene, jars: JarInfo[], count = 600): AntSwarm {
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

  const mesh = new THREE.InstancedMesh(geo, mat, count);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.frustumCulled = false; // stale bounding sphere pitfall (render spec §4.5)
  mesh.matrixAutoUpdate = false;
  mesh.castShadow = false;
  mesh.receiveShadow = false;

  const ants: Ant[] = [];
  const color = new THREE.Color();
  for (let i = 0; i < count; i++) {
    // Spawn clustered near a random jar mouth (colony territory), some rovers.
    const colony = i % jars.length;
    const jar = jars[colony]!;
    const a = Math.random() * Math.PI * 2;
    const r = 0.05 + Math.random() * 0.16;
    const x = THREE.MathUtils.clamp(jar.mouth.x + Math.cos(a) * r, -0.72, 0.72);
    const z = THREE.MathUtils.clamp(jar.mouth.z + Math.sin(a) * r, -0.17, 0.18);
    const [tx, tz] = pickTarget(jars, colony);
    ants.push({
      x,
      z,
      heading: Math.random() * Math.PI * 2,
      speed: 0.015 + Math.random() * 0.02,
      scale:
        BASE_LENGTH *
        (SPECIES_SCALE[colony] ?? 1) *
        (0.9 + Math.random() * 0.2),
      colony,
      tx,
      tz,
    });
    const tint = COLONY_COLORS[colony] ?? 0x8b3a2e;
    color.setHex(tint).multiplyScalar(0.85 + Math.random() * 0.3);
    mesh.setColorAt(i, color);
  }
  if (mesh.instanceColor !== null) mesh.instanceColor.needsUpdate = true;

  // Preallocated temps: zero per-frame allocations.
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  const pos = new THREE.Vector3();
  const scl = new THREE.Vector3();

  function update(dt: number, t: number): void {
    uTime.value = t;
    for (let i = 0; i < ants.length; i++) {
      const ant = ants[i]!;
      // Steer toward target.
      const dx = ant.tx - ant.x;
      const dz = ant.tz - ant.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 0.02) {
        const [nx, nz] = pickTarget(jars, ant.colony);
        ant.tx = nx;
        ant.tz = nz;
      } else {
        const desired = Math.atan2(dx, dz);
        let diff = desired - ant.heading;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        ant.heading += THREE.MathUtils.clamp(diff, -1, 1) * Math.min(1, dt * 4);
      }
      ant.x += Math.sin(ant.heading) * ant.speed * dt;
      ant.z += Math.cos(ant.heading) * ant.speed * dt;

      // Keep on the shelf board; nudge away from upright jar footprints.
      ant.x = THREE.MathUtils.clamp(ant.x, -0.72, 0.72);
      ant.z = THREE.MathUtils.clamp(ant.z, -0.17, 0.18);
      for (const jar of jars) {
        if (jar.state === 'fallen') continue;
        const jx = ant.x - jar.mouth.x;
        const jz = ant.z - jar.mouth.z;
        const d = Math.hypot(jx, jz);
        const minD = 0.082;
        if (d < minD && d > 1e-5) {
          ant.x = jar.mouth.x + (jx / d) * minD;
          ant.z = jar.mouth.z + (jz / d) * minD;
        }
      }

      pos.set(ant.x, SHELF.boardY + 0.0006, ant.z);
      q.setFromAxisAngle(up, ant.heading);
      scl.setScalar(ant.scale);
      m.compose(pos, q, scl);
      mesh.setMatrixAt(i, m);
    }
    mesh.instanceMatrix.needsUpdate = true;
  }

  scene.add(mesh);
  return { mesh, update, count };
}