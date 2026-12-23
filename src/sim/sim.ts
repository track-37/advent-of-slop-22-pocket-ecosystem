// Pocket ecosystem — simulation core (round 2).
// Five colonies run the same rules: queen lays, brood matures into castes,
// workers forage depleting shelf nodes, starvation kills. Economy numbers are
// game-compressed per research/day22-rts.md pacing (shelf food ~half gone by
// ~15 min at 1x) and research/day22-ants.md (brood development, trophallaxis).

import * as THREE from 'three';
import type { JarInfo } from '../scene/world';
import { createFoodNodeMesh } from '../scene/world';

export const SPECIES = [
  { name: 'Carpenter', lay: 1.0, color: 0x8b3a2e },
  { name: 'Bullet', lay: 0.7, color: 0x26221e },
  { name: 'Fire', lay: 1.2, color: 0xa33b20 },
  { name: 'Leafcutter', lay: 1.0, color: 0x6b4a2f },
  { name: 'Slave-maker', lay: 0.9, color: 0xc7a34a },
] as const;

const POP_CAP = 150;
const BROOD_TIME = 18; // seconds egg->adult at 1x
const EGG_FOOD_COST = 0.02;
const EAT_WORKER = 0.0012; // food per worker per second
const EAT_SOLDIER = 0.002;
const EAT_BROOD = 0.004; // larvae eat: foraging primarily feeds the brood
const LOAD = 0.2; // food per foraging trip (light loads -> many trips -> busy shelf)
const SOLDIER_SHARE = 0.15;
const AGENT_CAP = 120; // rendered foragers per colony
const WORKER_SPEED = 0.035;

export type NodeKind = 'sugar' | 'crumbs' | 'spider' | 'seeds';

export interface FoodNode {
  id: number;
  kind: NodeKind;
  x: number;
  z: number;
  stock: number;
  maxStock: number;
  mesh: THREE.Group;
  alive: boolean;
}

export type AgentState = 'idle' | 'out' | 'harvest' | 'back' | 'deposit';

export interface Agent {
  colony: number;
  x: number;
  z: number;
  heading: number;
  speed: number;
  scale: number;
  state: AgentState;
  timer: number;
  node: FoodNode | null;
  carrying: boolean;
}

export interface Colony {
  id: number;
  species: number;
  jar: JarInfo;
  food: number;
  brood: number;
  broodProgress: number;
  workers: number;
  soldiers: number;
  queenHp: number;
  alive: boolean;
  agents: Agent[];
  // Round 3 command layer:
  player: boolean;
  doctrine: 'grow' | 'war' | 'hoard';
  queue: { worker: number; soldier: number };
  netRate: number; // food per second, smoothed
  lastFood: number;
  criticalFlagged: boolean;
}

export interface SimEvent {
  t: number;
  text: string;
  kind: 'bad' | 'good' | 'info';
}

const TRAIN_COST = { worker: 2, soldier: 4 } as const;

const DOCTRINE = {
  grow: { soldierShare: 0.05, layMult: 1.3, forageTarget: 30 },
  war: { soldierShare: 0.4, layMult: 0.8, forageTarget: 40 },
  hoard: { soldierShare: 0.15, layMult: 1.0, forageTarget: 70 },
} as const;

let nodeId = 0;

function makeNode(kind: NodeKind, x: number, z: number, stock: number): FoodNode {
  const mesh = createFoodNodeMesh(kind);
  mesh.position.set(x, 0, z);
  return { id: nodeId++, kind, x, z, stock, maxStock: stock, mesh, alive: true };
}

export class Simulation {
  colonies: Colony[] = [];
  nodes: FoodNode[] = [];
  time = 0;
  events: SimEvent[] = [];
  playerColony: number | null = null;
  private trickleTimer = 0;
  private initialStock = 0;

  constructor(scene: THREE.Scene, jars: JarInfo[]) {
    for (let i = 0; i < jars.length; i++) {
      const jar = jars[i]!;
      this.colonies.push({
        id: i,
        species: jar.species,
        jar,
        food: 30, // hungry start: foraging begins immediately (no dead shelf)
        brood: 0,
        broodProgress: 0,
        workers: 40,
        soldiers: 0,
        queenHp: 100,
        alive: true,
        agents: [],
        player: false,
        doctrine: 'grow',
        queue: { worker: 0, soldier: 0 },
        netRate: 0,
        lastFood: 30,
        criticalFlagged: false,
      });
    }
    this.nodes.push(
      makeNode('sugar', 0.12, 0.14, 260),
      makeNode('crumbs', -0.45, 0.16, 90),
      makeNode('crumbs', 0.45, -0.1, 80),
      makeNode('spider', -0.15, -0.12, 300),
      makeNode('seeds', 0.62, 0.12, 140),
    );
    for (const n of this.nodes) scene.add(n.mesh);
    this.initialStock = this.nodes.reduce((s, n) => s + n.stock, 0);
  }

  /** All rendered agents across colonies (for the instanced swarm). */
  agents(): Agent[] {
    const out: Agent[] = [];
    for (const c of this.colonies) for (const a of c.agents) out.push(a);
    return out;
  }

  totalStock(): number {
    return this.nodes.reduce((s, n) => s + (n.alive ? n.stock : 0), 0);
  }

  tick(dt: number): void {
    this.time += dt;
    for (const c of this.colonies) this.tickColony(c, dt);
    this.tickNodes(dt);
  }

  private tickColony(c: Colony, dt: number): void {
    if (!c.alive) return;
    const pop = c.workers + c.soldiers + c.brood;
    const doc = DOCTRINE[c.doctrine];

    // Consumption (brood included: workers feed the larvae first).
    c.food -= (c.workers * EAT_WORKER + c.soldiers * EAT_SOLDIER + c.brood * EAT_BROOD) * dt;
    if (c.food <= 0) {
      c.food = 0;
      c.workers = Math.max(0, c.workers - 0.4 * dt);
      c.queenHp -= 2 * dt;
    }
    if (c.food < 15 && !c.criticalFlagged) {
      c.criticalFlagged = true;
      this.emit(c, c.player ? 'Your food stores are critical.' : `Colony ${c.id} is starving.`, 'bad');
    }
    if (c.food > 25) c.criticalFlagged = false;

    // Smoothed net rate for the HUD arrow.
    const inst = (c.food - c.lastFood) / Math.max(dt, 1e-4);
    c.netRate += (inst - c.netRate) * Math.min(1, dt * 1.5);
    c.lastFood = c.food;

    // Training queues convert brood into castes for food.
    for (const caste of ['worker', 'soldier'] as const) {
      while (c.queue[caste] > 0 && c.brood >= 1 && c.food >= TRAIN_COST[caste]) {
        c.queue[caste] -= 1;
        c.brood -= 1;
        c.food -= TRAIN_COST[caste];
        if (caste === 'worker') c.workers += 1;
        else c.soldiers += 1;
      }
    }

    // Queen lays while fed and there is chamber space.
    if (c.food > 20 && pop < POP_CAP) {
      const sp = SPECIES[c.species]!;
      const foodFactor = c.food < 50 ? c.food / 50 : 1;
      const rate = 0.06 * sp.lay * doc.layMult * foodFactor;
      const eggs = rate * dt;
      c.brood += eggs;
      c.food -= eggs * EGG_FOOD_COST;
      c.broodProgress += dt;
    }
    // Brood matures into castes (doctrine sets the share).
    while (c.broodProgress >= BROOD_TIME && c.brood >= 1) {
      c.broodProgress -= BROOD_TIME;
      c.brood -= 1;
      const soldierTarget = (c.workers + c.soldiers) * (doc.soldierShare / (1 - doc.soldierShare));
      if (c.soldiers < soldierTarget && Math.random() < 0.5) c.soldiers += 1;
      else c.workers += 1;
    }

    // Elimination.
    if (c.queenHp <= 0 || c.workers + c.soldiers + c.brood < 1) {
      c.alive = false;
      for (const a of c.agents) a.state = 'idle';
      this.emit(c, c.player ? 'Your colony has fallen.' : `Colony ${c.id} (${SPECIES[c.species]!.name}) is eliminated.`, 'bad');
    }

    this.syncAgents(c);
    this.tickAgents(c, dt);
  }

  /** Queue caste training (player command). */
  train(c: Colony, caste: 'worker' | 'soldier'): void {
    if (c.alive && c.queue[caste] < 10) c.queue[caste] += 1;
  }

  private emit(c: Colony, text: string, kind: SimEvent['kind']): void {
    this.events.push({ t: this.time, text, kind });
    if (this.events.length > 40) this.events.shift();
  }

  /** Keep the rendered agent pool in step with the worker count. */
  private syncAgents(c: Colony): void {
    const want = Math.min(Math.floor(c.workers), AGENT_CAP);
    while (c.agents.length < want) {
      const a = c.jar.mouth;
      c.agents.push({
        colony: c.id,
        x: a.x + (Math.random() - 0.5) * 0.06,
        z: a.z + (Math.random() - 0.5) * 0.06,
        heading: Math.random() * Math.PI * 2,
        speed: WORKER_SPEED * (0.9 + Math.random() * 0.2),
        scale: 1,
        state: 'idle',
        timer: Math.random() * 2,
        node: null,
        carrying: false,
      });
    }
    if (c.agents.length > want) c.agents.length = want;
  }

  private tickAgents(c: Colony, dt: number): void {
    const foraging = c.alive && c.food < DOCTRINE[c.doctrine].forageTarget;
    // Demand-limited foraging: only as many ants out as the colony's appetite
    // needs (else everyone overshoots the target and the shelf goes quiet).
    const eatRate =
      c.workers * EAT_WORKER + c.soldiers * EAT_SOLDIER + c.brood * EAT_BROOD;
    const perAgent = LOAD / 12; // average round trip ~12 s
    const outTarget = Math.min(
      c.agents.length,
      Math.max(2, Math.ceil((eatRate / perAgent) * 1.6)),
    );
    let outCount = 0;
    for (const a of c.agents) if (a.state !== 'idle') outCount++;

    for (const a of c.agents) {
      switch (a.state) {
        case 'idle': {
          // Mill about the mouth while waiting (a live entrance, not a statue).
          const m = c.jar.mouth;
          const dm = Math.hypot(m.x - a.x, m.z - a.z);
          if (dm > 0.05) {
            this.walkTo(a, m.x, m.z, dt);
          } else {
            a.heading += (Math.random() - 0.5) * 2 * dt;
            a.x += Math.sin(a.heading) * a.speed * 0.3 * dt;
            a.z += Math.cos(a.heading) * a.speed * 0.3 * dt;
          }
          // Wait at the mouth; go out when the colony wants food and we are
          // under the foraging share.
          a.timer -= dt;
          if (foraging && outCount < outTarget && a.timer <= 0) {
            const n = this.pickNode(a);
            if (n !== null) {
              a.node = n;
              a.state = 'out';
              outCount++;
            } else {
              a.timer = 1 + Math.random() * 2;
            }
          }
          break;
        }
        case 'out': {
          const n = a.node;
          if (n === null || !n.alive || n.stock <= 0) {
            a.state = 'idle';
            a.timer = 0.5;
            break;
          }
          this.walkTo(a, n.x, n.z, dt);
          if (Math.hypot(n.x - a.x, n.z - a.z) < 0.02) {
            a.state = 'harvest';
            a.timer = 1.2;
          }
          break;
        }
        case 'harvest': {
          a.timer -= dt;
          if (a.timer <= 0) {
            a.carrying = true;
            a.state = 'back';
          }
          break;
        }
        case 'back': {
          const m = c.jar.mouth;
          this.walkTo(a, m.x, m.z, dt);
          if (Math.hypot(m.x - a.x, m.z - a.z) < 0.03) {
            a.state = 'deposit';
            a.timer = 0.6;
          }
          break;
        }
        case 'deposit': {
          a.timer -= dt;
          if (a.timer <= 0) {
            a.carrying = false;
            const n = a.node;
            if (n !== null && n.alive) n.stock = Math.max(0, n.stock - LOAD);
            c.food += LOAD;
            a.state = 'idle';
            a.timer = 0.4 + Math.random();
            a.node = null;
          }
          break;
        }
      }
    }
  }

  private pickNode(a: Agent): FoodNode | null {
    // Nearest node with stock, slight preference spread so colonies don't all
    // pile onto one node.
    let best: FoodNode | null = null;
    let bestD = Infinity;
    for (const n of this.nodes) {
      if (!n.alive || n.stock <= 0) continue;
      const d = Math.hypot(n.x - a.x, n.z - a.z) * (0.8 + ((n.id + a.colony) % 3) * 0.15);
      if (d < bestD) {
        bestD = d;
        best = n;
      }
    }
    return best;
  }

  private walkTo(a: Agent, tx: number, tz: number, dt: number): void {
    const dx = tx - a.x;
    const dz = tz - a.z;
    const desired = Math.atan2(dx, dz);
    let diff = desired - a.heading;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    a.heading += THREE.MathUtils.clamp(diff, -1.5, 1.5) * Math.min(1, dt * 5);
    // Slight wander so lines don't look robotic.
    a.heading += (Math.random() - 0.5) * 0.6 * dt;
    a.x += Math.sin(a.heading) * a.speed * dt;
    a.z += Math.cos(a.heading) * a.speed * dt;
    a.x = THREE.MathUtils.clamp(a.x, -0.74, 0.74);
    a.z = THREE.MathUtils.clamp(a.z, -0.18, 0.19);
    // Slide around upright jar footprints instead of through them.
    for (const c of this.colonies) {
      if (c.jar.state === 'fallen') continue;
      const gp = c.jar.group.position;
      const dx = a.x - gp.x;
      const dz = a.z - gp.z;
      const d = Math.hypot(dx, dz);
      if (d < 0.075 && d > 1e-5) {
        a.x = gp.x + (dx / d) * 0.075;
        a.z = gp.z + (dz / d) * 0.075;
      }
    }
  }

  private tickNodes(dt: number): void {
    for (const n of this.nodes) {
      if (!n.alive) continue;
      if (n.stock <= 0) {
        n.alive = false;
        n.mesh.visible = false;
        this.emit(this.colonies[0]!, `A food source ran dry (${n.kind}).`, 'info');
        continue;
      }
      const frac = n.stock / n.maxStock;
      const s = 0.4 + 0.6 * frac;
      n.mesh.scale.setScalar(s);
    }
    // Slow trickle of new sources when the shelf runs low (RTS spec §8).
    this.trickleTimer += dt;
    if (this.trickleTimer > 240) {
      this.trickleTimer = 0;
      if (this.totalStock() < this.initialStock * 0.6) {
        for (let tries = 0; tries < 8; tries++) {
          const x = (Math.random() - 0.5) * 1.3;
          const z = (Math.random() - 0.5) * 0.3;
          let clear = true;
          for (const c of this.colonies) {
            if (Math.hypot(c.jar.mouth.x - x, c.jar.mouth.z - z) < 0.14) clear = false;
          }
          if (clear) {
            const n = makeNode('crumbs', x, z, 70);
            this.nodes.push(n);
            // attach to the scene via the renderer's scene reference
            this.sceneAdd(n.mesh);
            break;
          }
        }
      }
    }
  }

  // Set by main so trickle nodes can join the scene.
  private sceneAdd: (m: THREE.Object3D) => void = () => {};
  setSceneAdd(fn: (m: THREE.Object3D) => void): void {
    this.sceneAdd = fn;
  }
}