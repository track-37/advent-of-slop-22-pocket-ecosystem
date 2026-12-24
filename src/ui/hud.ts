// Day 22 HUD: top bar, colony strip, command card, seat-map minimap, alerts,
// start-screen colony pick, box-select. Layout per research/day22-ui.md §8a.
// All DOM lives over the WebGL canvas; the canvas keeps pointer events except
// where a HUD element claims them.

import * as THREE from 'three';
import { SPECIES, type Simulation, type Colony, type Agent } from '../sim/sim';
import type { RenderAgent } from '../scene/ants';

const SPEEDS = [0.5, 1, 2, 4] as const;

const TRAIT_LINES = [
  'Tanky excavators. Strong soldiers, steady stores.',
  'Elite warriors with a paralyzing sting. Fewer, fiercer.',
  'Swarming aggression. Breeds fast, stings often.',
  'Fungus farmers. The shelf’s breadbasket.',
  'Steals brood. Grows with conquest, feared by all.',
];

export interface HudHooks {
  onTrain: (caste: 'worker' | 'soldier') => void;
  onDoctrine: (d: 'grow' | 'war' | 'hoard') => void;
  onSpeed: (s: number) => void; // 0 = pause
  onPickColony: (id: number) => void;
  getSpeed: () => number;
  onCommand: (x: number, z: number) => void; // right-click on the shelf
  onRetreat: () => void;
  onOpenDiplomacy: (focus: number | null) => void;
  onOpenTech: () => void;
  onScrap: (id: string) => void;
  onOpenHelp: () => void;
  onToggleMute: () => boolean;
  onHome: () => void;
}

function el(tag: string, cls: string, parent: HTMLElement): HTMLElement {
  const e = document.createElement(tag);
  e.className = cls;
  parent.appendChild(e);
  return e;
}

export class Hud {
  selected: Set<Agent> = new Set();
  private sim: Simulation;
  private hooks: HudHooks;
  private camera: THREE.Camera;
  private canvas: HTMLCanvasElement;
  private scraps: THREE.Mesh[];

  private root: HTMLElement;
  private hud: HTMLElement;
  private foodEl: HTMLElement;
  private rateEl: HTMLElement;
  private broodEl: HTMLElement;
  private popEl: HTMLElement;
  private queenEl: HTMLElement;
  private nameEl: HTMLElement;
  private speedBtns: HTMLElement[] = [];
  private chipEls: HTMLElement[] = [];
  private selEl: HTMLElement;
  private docLine: HTMLElement;
  private trainW: HTMLElement;
  private trainS: HTMLElement;
  private queueW: HTMLElement;
  private queueS: HTMLElement;
  private docBtns: Record<string, HTMLElement> = {};
  private alertsEl: HTMLElement;
  private selbox: HTMLElement;
  private autosaveEl: HTMLElement;
  private muteBtn: HTMLElement;
  private seat: HTMLCanvasElement;
  private seenEvents = 0;
  private acc = 0;
  private paused = false;

  constructor(
    root: HTMLElement,
    sim: Simulation,
    camera: THREE.Camera,
    canvas: HTMLCanvasElement,
    hooks: HudHooks,
    scraps: THREE.Mesh[],
  ) {
    this.sim = sim;
    this.hooks = hooks;
    this.camera = camera;
    this.canvas = canvas;
    this.scraps = scraps;
    this.root = root;

    // ---- start overlay
    const overlay = el('div', 'start-overlay', root);
    const card = el('div', 'start-card', overlay);
    el('h1', '', card).textContent = 'Pocket ecosystem';
    el('p', 'start-sub', card).textContent =
      'Five colonies. One shelf. Dwindling food. Choose whose mandibles you close on.';
    const grid = el('div', 'start-grid', card);
    SPECIES.forEach((sp, i) => {
      const b = el('button', 'start-colony', grid);
      const dot = el('span', 'swatch', b);
      dot.style.background = '#' + SPECIES[i]!.color.toString(16).padStart(6, '0');
      el('strong', '', b).textContent = sp.name;
      el('em', '', b).textContent = TRAIT_LINES[i]!;
      b.addEventListener('click', () => {
        overlay.remove();
        this.hud.style.display = '';
        hooks.onPickColony(i);
      });
    });

    // ---- HUD root (hidden until a colony is picked)
    this.hud = el('div', 'hud', root);
    this.hud.style.display = 'none';

    // Top bar
    const top = el('div', 'topbar', this.hud);
    this.nameEl = el('div', 'crest', top);
    const stats = el('div', 'stats', top);
    this.foodEl = el('div', 'stat', stats);
    this.rateEl = el('div', 'stat rate', stats);
    this.broodEl = el('div', 'stat', stats);
    this.popEl = el('div', 'stat', stats);
    this.queenEl = el('div', 'stat queen', stats);
    const speeds = el('div', 'speeds', top);
    const pauseBtn = el('button', 'speed', speeds);
    pauseBtn.textContent = '⏸';
    pauseBtn.addEventListener('click', () => this.setPaused(!this.paused));
    this.pauseBtn = pauseBtn;
    this.autosaveEl = el('div', 'autosave', top);
    this.muteBtn = el('button', 'speed', top);
    this.muteBtn.textContent = '🔊';
    this.muteBtn.addEventListener('click', () => {
      this.muteBtn.textContent = this.hooks.onToggleMute() ? '🔇' : '🔊';
    });
    for (const s of SPEEDS) {
      const b = el('button', 'speed', speeds);
      b.textContent = `${s}×`;
      b.addEventListener('click', () => {
        this.paused = false;
        hooks.onSpeed(s);
      });
      this.speedBtns.push(b);
    }

    // Colony strip
    const strip = el('div', 'strip', this.hud);
    for (const c of sim.colonies) {
      const chip = el('button', 'chip', strip);
      const d = el('span', 'swatch', chip);
      d.style.background = '#' + SPECIES[c.species]!.color.toString(16).padStart(6, '0');
      el('span', 'chip-name', chip).textContent = SPECIES[c.species]!.name;
      el('span', 'chip-pop', chip);
      this.chipEls.push(chip);
      chip.addEventListener('click', () => this.hooks.onOpenDiplomacy(c.id));
    }

    // Bottom pane
    const bottom = el('div', 'bottom', this.hud);
    const left = el('div', 'bottom-left', bottom);
    this.selEl = el('div', 'selinfo', left);
    this.selEl.textContent = 'Drag on the shelf to select ants.';
    const cmd = el('div', 'command', left);
    this.trainW = el('button', 'cmd', cmd);
    this.trainW.innerHTML = '<strong>Worker</strong><span>2 food · Q</span>';
    this.trainW.addEventListener('click', () => hooks.onTrain('worker'));
    this.trainS = el('button', 'cmd', cmd);
    this.trainS.innerHTML = '<strong>Soldier</strong><span>4 food · W</span>';
    this.trainS.addEventListener('click', () => hooks.onTrain('soldier'));
    this.queueW = el('span', 'queue', this.trainW);
    this.queueS = el('span', 'queue', this.trainS);
    const techBtn = el('button', 'cmd', cmd);
    techBtn.innerHTML = '<strong>Research</strong><span>brood tree · T</span>';
    techBtn.addEventListener('click', () => hooks.onOpenTech());
    const doc = el('div', 'doctrine', cmd);
    for (const d of ['grow', 'war', 'hoard'] as const) {
      const b = el('button', 'doc', doc);
      b.textContent = d[0]!.toUpperCase() + d.slice(1);
      b.addEventListener('click', () => hooks.onDoctrine(d));
      this.docBtns[d] = b;
    }
    this.docLine = el('div', 'doctrine-line', left);
    this.seat = el('canvas', 'seatmap', bottom) as HTMLCanvasElement;
    this.seat.width = 220;
    this.seat.height = 140;

    // Alerts
    this.alertsEl = el('div', 'alerts', this.hud);

    // Selection box
    this.selbox = el('div', 'selbox', root);
    this.selbox.style.display = 'none';

    this.bindPointer();
    this.bindKeys();
  }

  private pauseBtn: HTMLElement;

  private setPaused(p: boolean): void {
    this.paused = p;
    this.hooks.onSpeed(p ? 0 : 1);
  }

  /** Show the HUD after a colony pick or a loaded save. */
  show(): void {
    this.hud.style.display = '';
  }

  /** Flash the "autosaved" indicator (fades after 2 s). */
  autosaved(): void {
    this.autosaveEl.textContent = '✓ autosaved';
    this.autosaveEl.classList.add('show');
    window.setTimeout(() => this.autosaveEl.classList.remove('show'), 2000);
  }

  // ---------------------------------------------------------- box select

  private dragStart: { x: number; y: number } | null = null;
  private rightStart: { x: number; y: number } | null = null;

  /** Project a screen point onto the shelf plane (y = 0). */
  private shelfPoint(e: { clientX: number; clientY: number }): { x: number; z: number } | null {
    const rect = this.canvas.getBoundingClientRect();
    const ndc = new THREE.Vector2(
      ((e.clientX - rect.left) / rect.width) * 2 - 1,
      -((e.clientY - rect.top) / rect.height) * 2 + 1,
    );
    const ray = new THREE.Raycaster();
    ray.setFromCamera(ndc, this.camera);
    const hit = new THREE.Vector3();
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    if (ray.ray.intersectPlane(plane, hit) === null) return null;
    return { x: hit.x, z: hit.z };
  }

  private bindPointer(): void {
    this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    this.canvas.addEventListener('pointerdown', (e) => {
      if (e.button === 2) {
        this.rightStart = { x: e.clientX, y: e.clientY };
        const rw = window as unknown as { rightDownCount?: number };
        rw.rightDownCount = (rw.rightDownCount ?? 0) + 1;
      }
    });
    window.addEventListener('pointerup', (e) => {
      if (e.button === 2 && this.rightStart !== null) {
        const rw = window as unknown as { rightUpCount?: number };
        rw.rightUpCount = (rw.rightUpCount ?? 0) + 1;
        const moved = Math.hypot(e.clientX - this.rightStart.x, e.clientY - this.rightStart.y);
        this.rightStart = null;
        if (moved < 6) {
          const p = this.shelfPoint(e);
          if (p !== null) this.hooks.onCommand(p.x, p.z);
        }
      }
    });
    this.canvas.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      this.dragStart = { x: e.clientX, y: e.clientY };
    });
    window.addEventListener('pointermove', (e) => {
      if (this.dragStart === null) return;
      const x = Math.min(this.dragStart.x, e.clientX);
      const y = Math.min(this.dragStart.y, e.clientY);
      this.selbox.style.display = '';
      this.selbox.style.left = `${x}px`;
      this.selbox.style.top = `${y}px`;
      this.selbox.style.width = `${Math.abs(e.clientX - this.dragStart.x)}px`;
      this.selbox.style.height = `${Math.abs(e.clientY - this.dragStart.y)}px`;
    });
    window.addEventListener('pointerup', (e) => {
      if (this.dragStart === null) return;
      const start = this.dragStart;
      this.dragStart = null;
      this.selbox.style.display = 'none';
      if (Math.abs(e.clientX - start.x) < 6 && Math.abs(e.clientY - start.y) < 6) {
        // plain click: a scrap under the cursor opens its reader, else deselect
        const rect = this.canvas.getBoundingClientRect();
        const ndc = new THREE.Vector2(
          ((e.clientX - rect.left) / rect.width) * 2 - 1,
          -((e.clientY - rect.top) / rect.height) * 2 + 1,
        );
        const ray = new THREE.Raycaster();
        ray.setFromCamera(ndc, this.camera);
        const hits = ray.intersectObjects(this.scraps, false);
        const hit = hits[0];
        if (hit !== undefined) {
          const id = hit.object.userData.scrapId;
          if (typeof id === 'string') this.hooks.onScrap(id);
          return;
        }
        this.selected.clear();
        return;
      }
      this.selectInBox(start, { x: e.clientX, y: e.clientY });
    });
  }

  private selectInBox(start: { x: number; y: number }, end: { x: number; y: number }): void {
    const rect = this.canvas.getBoundingClientRect();
    const x0 = Math.min(start.x, end.x) - rect.left;
    const x1 = Math.max(start.x, end.x) - rect.left;
    const y0 = Math.min(start.y, end.y) - rect.top;
    const y1 = Math.max(start.y, end.y) - rect.top;
    this.selected.clear();
    const v = new THREE.Vector3();
    for (const a of this.sim.agents()) {
      v.set(a.x, 0.001, a.z).project(this.camera);
      const sx = (v.x * 0.5 + 0.5) * rect.width;
      const sy = (-v.y * 0.5 + 0.5) * rect.height;
      if (sx >= x0 && sx <= x1 && sy >= y0 && sy <= y1) this.selected.add(a);
    }
  }

  private bindKeys(): void {
    window.addEventListener('keydown', (e) => {
      if (e.repeat) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (e.code === 'Space') {
        e.preventDefault();
        this.setPaused(!this.paused);
      } else if (e.key === 'q' || e.key === 'Q') this.hooks.onTrain('worker');
      else if (e.key === 'w' || e.key === 'W') this.hooks.onTrain('soldier');
      else if (e.key === 'f' || e.key === 'F') this.hooks.onRetreat();
      else if (e.key === 'o' || e.key === 'O') this.hooks.onOpenDiplomacy(null);
      else if (e.key === 't' || e.key === 'T') this.hooks.onOpenTech();
      else if (e.key === 'u' || e.key === 'U') this.hooks.onOpenHelp();
      else if (e.key === 'Home') this.hooks.onHome();
      else if (e.key >= '1' && e.key <= '4') {
        this.paused = false;
        this.hooks.onSpeed(SPEEDS[Number(e.key) - 1]!);
      }
    });
  }

  // ---------------------------------------------------------- per-frame

  update(sim: Simulation, dt: number): void {
    this.acc += dt;
    this.drainEvents();
    if (this.acc < 0.2) return;
    this.acc = 0;
    const c = sim.playerColony !== null ? sim.colonies[sim.playerColony] : null;
    if (c === null || c === undefined) return;

    this.nameEl.textContent = `${SPECIES[c.species]!.name} colony`;
    this.foodEl.textContent = `Food ${Math.round(c.food)}`;
    const rate = c.netRate * 60;
    this.rateEl.textContent = `${rate >= 0 ? '+' : ''}${rate.toFixed(1)}/min`;
    this.rateEl.classList.toggle('neg', rate < -0.5);
    this.broodEl.textContent = `Brood ${Math.floor(c.brood)}`;
    this.popEl.textContent = `Pop ${Math.round(c.workers + c.soldiers)}/${150}`;
    this.queenEl.textContent = `Queen ${Math.max(0, Math.round(c.queenHp))}%`;

    for (const b of this.speedBtns) {
      b.classList.toggle(
        'on',
        !this.paused && Number(b.textContent?.replace('×', '')) === this.hooks.getSpeed(),
      );
    }
    this.pauseBtn.classList.toggle('on', this.paused);

    this.chipEls.forEach((chip, i) => {
      const col = sim.colonies[i]!;
      chip.classList.toggle('dead', !col.alive);
      chip.classList.toggle('me', i === sim.playerColony);
      const pop = chip.querySelector('.chip-pop');
      if (pop !== null) pop.textContent = col.alive ? String(Math.round(col.workers + col.soldiers)) : '✝';
    });

    this.queueW.textContent = c.queue.worker > 0 ? `×${c.queue.worker}` : '';
    this.queueS.textContent = c.queue.soldier > 0 ? `×${c.queue.soldier}` : '';
    this.trainW.classList.toggle('off', c.brood < 1 || c.food < 2);
    this.trainS.classList.toggle('off', c.brood < 1 || c.food < 4);
    for (const d of Object.keys(this.docBtns)) {
      this.docBtns[d]!.classList.toggle('on', c.doctrine === d);
    }

    const sel = this.selected.size;
    let w = 0;
    let s = 0;
    let carrying = 0;
    const kinds = new Map<string, number>();
    for (const a of this.selected) {
      if (a.soldier) s++;
      else w++;
      if (a.carrying) carrying++;
      if (a.home !== null) kinds.set(a.home.kind, (kinds.get(a.home.kind) ?? 0) + 1);
    }
    const assigned = [...kinds.entries()].map(([k, n]) => `${n} on ${k}`).join(', ');
    this.selEl.textContent =
      sel > 0
        ? `${sel} selected (${w} workers, ${s} soldiers, ${carrying} carrying${assigned !== '' ? `, ${assigned}` : ''})`
        : 'Drag on the shelf to select ants.';

    // Doctrine description line: what the current choice actually does.
    const doc = c.doctrine;
    this.docLine.textContent =
      doc === 'grow'
        ? 'Doctrine — Grow: queen lays 30% faster, fewest soldiers, lean stores (foragers stop at 30 food).'
        : doc === 'war'
          ? 'Doctrine — War: 40% of brood becomes soldiers, breeding slows.'
          : 'Doctrine — Hoard: full larders — foragers stop at 70 food, modest army.';

    this.drawSeat(sim, c);
  }

  private drainEvents(): void {
    const evs = this.sim.events;
    while (this.seenEvents < evs.length) {
      const ev = evs[this.seenEvents]!;
      this.seenEvents++;
      const toast = el('div', `toast ${ev.kind}`, this.alertsEl);
      toast.textContent = ev.text;
      setTimeout(() => toast.remove(), 6000);
      while (this.alertsEl.children.length > 5) this.alertsEl.firstChild?.remove();
    }
  }

  private drawSeat(sim: Simulation, me: Colony): void {
    const ctx = this.seat.getContext('2d');
    if (ctx === null) return;
    const W = this.seat.width;
    const H = this.seat.height;
    // Professor's graph paper.
    ctx.fillStyle = '#e6dcc4';
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = 'rgba(120,110,90,0.35)';
    ctx.lineWidth = 1;
    for (let x = 0; x <= W; x += 10) {
      ctx.beginPath();
      ctx.moveTo(x + 0.5, 0);
      ctx.lineTo(x + 0.5, H);
      ctx.stroke();
    }
    for (let y = 0; y <= H; y += 10) {
      ctx.beginPath();
      ctx.moveTo(0, y + 0.5);
      ctx.lineTo(W, y + 0.5);
      ctx.stroke();
    }
    const mx = (x: number) => ((x + 0.8) / 1.6) * W;
    const mz = (z: number) => ((z + 0.25) / 0.5) * H;

    // Food nodes.
    for (const n of sim.nodes) {
      if (!n.alive) continue;
      ctx.fillStyle =
        n.kind === 'sugar' ? '#ffffff' : n.kind === 'spider' ? '#4a3a2a' : n.kind === 'seeds' ? '#b99a5a' : '#c8a878';
      ctx.beginPath();
      ctx.arc(mx(n.x), mz(n.z), 2 + 4 * (n.stock / n.maxStock), 0, Math.PI * 2);
      ctx.fill();
    }
    // Battles.
    ctx.strokeStyle = '#a03020';
    ctx.lineWidth = 2;
    for (const v of sim.fightSpots.values()) {
      ctx.beginPath();
      ctx.moveTo(mx(v.x) - 4, mz(v.z) - 4);
      ctx.lineTo(mx(v.x) + 4, mz(v.z) + 4);
      ctx.moveTo(mx(v.x) + 4, mz(v.z) - 4);
      ctx.lineTo(mx(v.x) - 4, mz(v.z) + 4);
      ctx.stroke();
    }
    // Ants (sparse sample).
    for (const a of sim.agents()) {
      if (Math.random() < 0.66) continue;
      ctx.fillStyle = '#' + SPECIES[a.colony]!.color.toString(16).padStart(6, '0');
      ctx.fillRect(mx(a.x), mz(a.z), 1.5, 1.5);
    }
    // Jars.
    for (const col of sim.colonies) {
      const x = mx(col.jar.group.position.x);
      const z = mz(col.jar.group.position.z);
      ctx.strokeStyle = col.alive ? '#3a3226' : '#a03020';
      ctx.lineWidth = col.id === me.id ? 2.5 : 1.5;
      ctx.beginPath();
      ctx.arc(x, z, 7, 0, Math.PI * 2);
      ctx.stroke();
      if (!col.alive) {
        ctx.beginPath();
        ctx.moveTo(x - 5, z - 5);
        ctx.lineTo(x + 5, z + 5);
        ctx.moveTo(x + 5, z - 5);
        ctx.lineTo(x - 5, z + 5);
        ctx.stroke();
      }
    }
  }
}