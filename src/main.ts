// Day 22 — Pocket ecosystem. Entry point: renderer, camera, world, ants, loop.
import './style.css';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { buildWorld } from './scene/world';
import { createAntSwarm } from './scene/ants';
import { Simulation, type Colony, type Agent } from './sim/sim';
import { SPECIES } from './sim/sim';
import { Audio } from './audio';
import { Hud } from './ui/hud';
import { DiplomaticPanel } from './ui/diplomacy';
import { TechPanel } from './ui/tech';
import { buildScrapMeshes, ScrapReader, markRead } from './ui/story';
import { HelpPanel, startTour, tourDone } from './ui/help';
import { saveGame, loadGame, hasSave, clearSave } from './sim/save';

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
const scraps = buildScrapMeshes(scene);
const reader = new ScrapReader(app);
const help = new HelpPanel(app, sim);

/** Frame the player's own jar: orbit target + a comfortable front-3/4 distance. */
function focusColony(): void {
  const c = playerColony();
  if (c === undefined) return;
  const p = c.jar.group.position;
  controls.target.set(p.x, 0.1, p.z);
  camera.position.set(p.x, 0.52, p.z + 0.85);
  controls.update();
}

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
    focusColony();
    if (!tourDone()) startTour(sim);
  },
  getSpeed: () => speed,
  onCommand: (x, z) => {
    const w = window as unknown as { cmdCount?: number };
    w.cmdCount = (w.cmdCount ?? 0) + 1;
    const c = playerColony();
    if (c === undefined || !c.alive) return;
    const workers: Agent[] = [];
    const soldiers: Agent[] = [];
    for (const a of hud.selected) {
      if (a.colony !== c.id) continue;
      if (a.soldier) soldiers.push(a);
      else workers.push(a);
    }
    if (workers.length > 0) sim.commandWorkers(c, workers, x, z);
    if (soldiers.length > 0) {
      let target = -1;
      for (const j of sim.colonies) {
        if (j.id === c.id || !j.alive) continue;
        if (Math.hypot(j.jar.mouth.x - x, j.jar.mouth.z - z) < 0.1) {
          target = j.id;
          break;
        }
      }
      sim.orderAttack(c, target, x, z);
    }
    const n = workers.length + soldiers.length;
    if (n > 0) sim.emitEvent(c, `${n} ants obeyed.`, 'info');
  },
  onRetreat: () => {
    const c = playerColony();
    if (c !== undefined) sim.retreat(c);
  },
  onOpenDiplomacy: (focus) => panel.toggle(focus),
  onOpenTech: () => techPanel.toggle(),
  onScrap: (id) => {
    reader.open(id);
    markRead(id);
  },
  onOpenHelp: () => help.toggle(),
  onToggleMute: () => audio.toggleMute(),
  onHome: () => focusColony(),
}, scraps);

// Audio starts on the first gesture (autoplay policy), then follows the sim.
const audio = new Audio();
let audioStarted = false;
const startAudio = () => {
  if (audioStarted) return;
  audioStarted = true;
  audio.start(sim);
};
window.addEventListener('pointerdown', startAudio, { once: true });
window.addEventListener('keydown', startAudio, { once: true });
document.addEventListener(
  'click',
  (e) => {
    const t = e.target;
    if (t instanceof HTMLElement && t.tagName === 'BUTTON') audio.click();
  },
  true,
);

// Continue a saved shelf, or start fresh from the colony picker.
if (hasSave()) {
  const grid = document.querySelector('.start-grid');
  if (grid !== null) {
    const cont = document.createElement('button');
    cont.className = 'start-colony';
    const s = document.createElement('strong');
    s.textContent = 'Continue shelf';
    const e = document.createElement('em');
    e.textContent = 'Resume the autosaved run.';
    cont.append(s, e);
    cont.addEventListener('click', () => {
      if (loadGame(sim)) {
        document.querySelector('.start-overlay')?.remove();
        hud.show();
      }
    });
    grid.prepend(cont);
  }
}

// ---------------------------------------------------------------- loop

const clock = new THREE.Clock();
let simTime = 0;
let shadowsBaked = false;
let saveAcc = 0;
let gameOver = false;
let seenEvents = 0;

const watermark = document.createElement('div');
watermark.className = 'watermark';
watermark.textContent = 'reading — the shelf waits at a quarter speed';
watermark.style.display = 'none';
app.appendChild(watermark);

function showEndgame(survivors: number): void {
  const ov = document.createElement('div');
  ov.className = 'endgame';
  const box = document.createElement('div');
  box.className = 'endgame-box';
  const h = document.createElement('h2');
  if (survivors === 1) {
    const winner = sim.colonies.find((c) => c.alive);
    h.textContent =
      winner === undefined
        ? 'The shelf takes everyone'
        : `${SPECIES[winner.species]!.name} colony rules the shelf`;
  } else {
    h.textContent = 'The shelf takes everyone';
  }
  const p = document.createElement('p');
  p.textContent = `Season length ${Math.round(sim.time / 60)} min · survivors ${survivors} · the jars stay on the shelf.`;
  const btn = document.createElement('button');
  btn.textContent = 'New shelf';
  btn.addEventListener('click', () => {
    clearSave();
    location.reload();
  });
  box.append(h, p, btn);
  ov.appendChild(box);
  document.body.appendChild(ov);
}

function frame(): void {
  try {
    const dt = Math.min(clock.getDelta(), 0.05);
    const factor = reader.isOpen ? 0.25 : 1;
    const simDt = paused ? 0 : dt * speed * factor;
    simTime += simDt;
    if (simDt > 0) sim.tick(simDt);
    watermark.style.display = reader.isOpen ? '' : 'none';
    saveAcc += simDt;
    if (saveAcc > 10) {
      saveAcc = 0;
      saveGame(sim);
      hud.autosaved();
    }
    if (!gameOver && sim.time > 60) {
      const survivors = sim.colonies.filter((c) => c.alive).length;
      if (survivors <= 1) {
        gameOver = true;
        paused = true;
        showEndgame(survivors);
      }
    }
    swarm.sync(sim.agents(), simTime, hud.selected);
    hud.update(sim, dt);
    audio.update(sim);
    while (seenEvents < sim.events.length) {
      const ev = sim.events[seenEvents];
      seenEvents++;
      if (ev === undefined) continue;
      if (ev.kind === 'bad' && /marches|breaks|coalition|caught|falls/.test(ev.text)) audio.stinger();
      else if (ev.kind === 'good' && /complete|Peace|pact|tribute|rules/.test(ev.text)) audio.chime();
    }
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
  reader,
  save: () => saveGame(sim),
  audio,
  project: (x: number, z: number) => {
    // matrixWorldInverse only refreshes inside render(); update it here or
    // projections between frames come back stale (off-screen clicks).
    camera.updateMatrixWorld();
    const v = new THREE.Vector3(x, 0, z).project(camera);
    return {
      x: (v.x * 0.5 + 0.5) * window.innerWidth,
      y: (-v.y * 0.5 + 0.5) * window.innerHeight,
    };
  },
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