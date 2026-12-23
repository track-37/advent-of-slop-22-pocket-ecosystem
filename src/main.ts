// Day 22 — Pocket ecosystem. Entry point: renderer, camera, world, ants, loop.
import './style.css';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { buildWorld } from './scene/world';
import { createAntSwarm } from './scene/ants';
import { Simulation, type Colony } from './sim/sim';
import { Hud } from './ui/hud';
import { DiplomaticPanel } from './ui/diplomacy';
import { TechPanel } from './ui/tech';

const app = document.querySelector<HTMLElement>('#app');
if (app === null) throw new Error('Missing #app in index.html');

// ---------------------------------------------------------------- renderer

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
// Static scene: bake shadows once (render spec §5).
renderer.shadowMap.autoUpdate = false;
renderer.transmissionResolutionScale = 1.0;
app.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0c0a08);
scene.fog = new THREE.Fog(0x0c0a08, 2.5, 7);
scene.userData.renderer = renderer; // PMREM in buildLights needs it

const camera = new THREE.PerspectiveCamera(
  40,
  window.innerWidth / window.innerHeight,
  0.05,
  20,
);
camera.position.set(0, 0.62, 1.45);

const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(0, 0.08, 0);
controls.enableDamping = true;
controls.dampingFactor = 0.08;
controls.minDistance = 0.5;
controls.maxDistance = 3.2;
controls.minPolarAngle = 0.45;
controls.maxPolarAngle = 1.32; // keep the 3/4 diorama read
// RTS mouse convention: left-drag is the selection box, right-drag orbits,
// middle pans (wheel zooms). Without this the box-select also orbits.
controls.mouseButtons = {
  MIDDLE: THREE.MOUSE.PAN,
  RIGHT: THREE.MOUSE.ROTATE,
};
controls.update();

// ---------------------------------------------------------------- world

const world = buildWorld(scene);
const swarm = createAntSwarm(scene, 600);
const sim = new Simulation(scene, world.jars);
sim.setSceneAdd((m) => scene.add(m));

// ---------------------------------------------------------------- HUD + speed

let speed = 1;
let paused = false;
const playerColony = (): Colony | undefined =>
  sim.playerColony === null ? undefined : sim.colonies[sim.playerColony];

const panel = new DiplomaticPanel(app, sim);
const techPanel = new TechPanel(app, sim);

const hud = new Hud(app, sim, camera, renderer.domElement, {
  onTrain: (caste) => {
    const c = playerColony();
    if (c !== undefined) sim.train(c, caste);
  },
  onDoctrine: (d) => {
    const c = playerColony();
    if (c !== undefined) c.doctrine = d;
  },
  onSpeed: (s) => {
    if (s === 0) {
      paused = true;
    } else {
      paused = false;
      speed = s;
    }
  },
  onPickColony: (id) => {
    sim.playerColony = id;
    const c = sim.colonies[id];
    if (c !== undefined) c.player = true;
  },
  getSpeed: () => speed,
  onCommand: (x, z) => {
    const c = playerColony();
    if (c === undefined || !c.alive) return;
    let anySoldier = false;
    for (const a of hud.selected) {
      if (a.soldier && a.colony === c.id) anySoldier = true;
    }
    if (!anySoldier) return;
    let target = -1;
    for (const j of sim.colonies) {
      if (j.id === c.id || !j.alive) continue;
      if (Math.hypot(j.jar.mouth.x - x, j.jar.mouth.z - z) < 0.1) {
        target = j.id;
        break;
      }
    }
    sim.orderAttack(c, target, x, z);
  },
  onRetreat: () => {
    const c = playerColony();
    if (c !== undefined) sim.retreat(c);
  },
  onOpenDiplomacy: (focus) => panel.toggle(focus),
  onOpenTech: () => techPanel.toggle(),
});

// ---------------------------------------------------------------- loop

const clock = new THREE.Clock();
let simTime = 0;
let shadowsBaked = false;

function frame(): void {
  try {
    const dt = Math.min(clock.getDelta(), 0.05);
    const simDt = paused ? 0 : dt * speed;
    simTime += simDt;
    if (simDt > 0) sim.tick(simDt);
    swarm.sync(sim.agents(), simTime, hud.selected);
    hud.update(sim, dt);
    world.updateDust(simTime);
    controls.update();
    renderer.render(scene, camera);
    if (!shadowsBaked) {
      renderer.shadowMap.needsUpdate = true;
      shadowsBaked = true;
    }
  } catch (err) {
    // Keep the loop alive; surface the stack (workspace rule, day 14).
    (window as unknown as { lastFrameError?: string }).lastFrameError =
      err instanceof Error ? (err.stack ?? err.message) : String(err);
    console.error(err);
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// Debug handle for headless probes (workspace convention).
(window as unknown as { pocket?: unknown }).pocket = {
  renderer,
  scene,
  camera,
  controls,
  swarm,
  jars: world.jars,
  sim,
  hud,
  panel,
  techPanel,
};

// ---------------------------------------------------------------- mobile warning

const coarse = window.matchMedia('(pointer: coarse)').matches;
const noHover = window.matchMedia('(hover: none)').matches;
if (coarse || noHover) {
  const overlay = document.createElement('div');
  overlay.className = 'mobile-warning';
  const box = document.createElement('div');
  box.className = 'mobile-warning-box';
  const h = document.createElement('h2');
  h.textContent = 'Pocket ecosystem';
  const p = document.createElement('p');
  p.textContent =
    'This shelf is built for a mouse and keyboard — five colonies, diplomacy, and war are hard to command on a phone. Please play on desktop.';
  const btn = document.createElement('button');
  btn.textContent = 'Show the shelf anyway';
  btn.addEventListener('click', () => overlay.remove());
  box.append(h, p, btn);
  overlay.appendChild(box);
  document.body.appendChild(overlay);
}