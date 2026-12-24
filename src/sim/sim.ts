// Pocket ecosystem — simulation core (round 2).
// Five colonies run the same rules: queen lays, brood matures into castes,
// workers forage depleting shelf nodes, starvation kills. Economy numbers are
// game-compressed per research/day22-rts.md pacing (shelf food ~half gone by
// ~15 min at 1x) and research/day22-ants.md (brood development, trophallaxis).

import * as THREE from 'three';
import type { JarInfo } from '../scene/world';
import { createFoodNodeMesh } from '../scene/world';
import {
  initRelations,
  tickRelations,
  tickAIDiplomacy,
  mayAttack,
  betray,
  setWar,
  rel,
  type Relation,
  type Offer,
} from './diplomacy';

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

export type AgentState =
  | 'idle'
  | 'out'
  | 'harvest'
  | 'back'
  | 'deposit'
  | 'guard'
  | 'march'
  | 'fight'
  | 'siege'
  | 'return'
  | 'flee'
  | 'goto';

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
  // Soldier / command fields:
  soldier: boolean;
  tx: number;
  tz: number;
  targetColony: number; // -1 = none
  home: FoodNode | null; // persistent gather assignment (player order)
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
  soldierAgents: Agent[];
  // Round 3 command layer:
  player: boolean;
  doctrine: 'grow' | 'war' | 'hoard';
  queue: { worker: number; soldier: number };
  netRate: number; // food per second, smoothed
  lastFood: number;
  criticalFlagged: boolean;
  // Round 4 war layer:
  aggression: number; // personality 0..1
  aiTimer: number;
  // Round 5 diplomacy:
  relations: Relation[];
  aiDiploTimer: number;
  // Round 6 tech:
  tech: Record<string, boolean>;
  research: { id: string; left: number } | null;
}

export interface SimEvent {
  t: number;
  text: string;
  kind: 'bad' | 'good' | 'info';
}

/** Species traits (research/day22-ants.md trait sheets): lay rate, strike,
 *  resilience, foraging speed, load size. */
const TRAITS = [
  { lay: 1.0, atk: 1.0, def: 1.0, forage: 0.9, load: 1.0 }, // carpenter
  { lay: 0.7, atk: 1.15, def: 1.0, forage: 1.0, load: 1.0 }, // bullet
  { lay: 1.2, atk: 1.1, def: 1.1, forage: 1.0, load: 1.0 }, // fire
  { lay: 1.15, atk: 0.9, def: 1.0, forage: 1.25, load: 1.35 }, // leafcutter
  { lay: 0.9, atk: 1.0, def: 0.95, forage: 1.0, load: 1.0 }, // slave-maker
];

/** The researched counter-cycle: row beats column (1.15x kill rate).
 *  fire>slave-maker>leafcutter>bullet>carpenter>fire. */
const BEATS = [
  [0, 0, 1, 0, 0], // carpenter > fire
  [0, 0, 0, 0, 0],
  [0, 0, 0, 0, 1], // fire > slave-maker
  [0, 1, 0, 0, 0], // leafcutter > bullet
  [0, 0, 0, 1, 0], // slave-maker > leafcutter
];

export interface TechNode {
  id: string;
  name: string;
  cost: number;
  time: number;
  desc: string;
}

export const TECH_NODES: TechNode[] = [
  { id: 'trails', name: 'Pheromone trails', cost: 20, time: 30, desc: 'Foragers 25% faster' },
  { id: 'broodcare', name: 'Brood care', cost: 25, time: 35, desc: 'Brood matures 25% faster' },
  { id: 'mandibles', name: 'Heavy mandibles', cost: 30, time: 40, desc: 'Soldiers strike 30% harder' },
  { id: 'cuticle', name: 'Thick cuticle', cost: 30, time: 40, desc: 'Soldiers take 25% less loss' },
  { id: 'jelly', name: 'Royal jelly', cost: 35, time: 45, desc: 'Queen lays 40% faster' },
  { id: 'granary', name: 'Granary', cost: 30, time: 40, desc: 'Foraging loads 50% heavier' },
  { id: 'tunnels', name: 'Deep tunnels', cost: 25, time: 35, desc: 'Guards defend from further out' },
  { id: 'alert', name: 'Alarm pheromones', cost: 20, time: 30, desc: 'Workers flee battles faster' },
  { id: 'scent', name: 'Scent of war', cost: 25, time: 35, desc: 'Armies march 30% faster' },
  { id: 'phero', name: 'Queen pheromones', cost: 30, time: 40, desc: 'Starvation kills half as fast' },
];

const TRAIN_COST = { worker: 2, soldier: 3 } as const;

// Round 4 combat constants (research/day22-ants.md: Lanchester linear vs
// square law; chokepoints fight linearly, the open shelf quadratically).
const K_PAIR = 0.004; // losses per engaged pair per second (square law)
const K_LIN = 0.3; // losses per colony per second inside a chokepoint
const HOME_BONUS = 1.6; // attacker losses multiplier at the defender's door
const SIEGE = 2.0; // queen hp lost per besieging soldier per second
const STEAL = 2; // brood stolen per second by slave-makers
const SOLDIER_CAP = 60;
const FORAGING_STATES: AgentState[] = ['out', 'harvest', 'back', 'deposit'];
const CHOKE_POINTS: [number, number, number][] = [
  [0.0, -0.02, 0.1], // the cracked jar
  [0.3, 0.06, 0.12], // the fallen jar
];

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
  offers: Offer[] = [];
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
        soldierAgents: [],
        player: false,
        doctrine: 'grow',
        queue: { worker: 0, soldier: 0 },
        netRate: 0,
        lastFood: 30,
        criticalFlagged: false,
        aggression: [0.5, 0.85, 0.6, 0.3, 0.55][i]!,
        aiTimer: 2 + i,
        relations: [],
        aiDiploTimer: 8 + i * 3,
        tech: {},
        research: null,
      });
    }
    initRelations(this);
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
    for (const c of this.colonies) {
      for (const a of c.agents) out.push(a);
      for (const a of c.soldierAgents) out.push(a);
    }
    return out;
  }

  /** Active battle spots for the seat map: key "i-j" -> {x, z, until}. */
  fightSpots: Map<string, { x: number; z: number; until: number }> = new Map();

  totalStock(): number {
    return this.nodes.reduce((s, n) => s + (n.alive ? n.stock : 0), 0);
  }

  tick(dt: number): void {
    this.time += dt;
    for (const c of this.colonies) this.tickColony(c, dt);
    this.combat(dt);
    tickRelations(this, dt);
    tickAIDiplomacy(this, dt);
    this.offers = this.offers.filter((o) => o.expires > this.time);
    this.tickNodes(dt);
  }

  private tickColony(c: Colony, dt: number): void {
    if (!c.alive) return;
    const pop = c.workers + c.soldiers + c.brood;
    const doc = DOCTRINE[c.doctrine];

    // Research progresses.
    if (c.research !== null) {
      c.research.left -= dt;
      if (c.research.left <= 0) {
        c.tech[c.research.id] = true;
        const node = TECH_NODES.find((n) => n.id === c.research?.id);
        c.research = null;
        if (node !== undefined) {
          this.emitEvent(c, `${node.name} complete.`, 'good');
        }
      }
    }

    // Consumption (brood included: workers feed the larvae first).
    c.food -= (c.workers * EAT_WORKER + c.soldiers * EAT_SOLDIER + c.brood * EAT_BROOD) * dt;
    if (c.food <= 0) {
      c.food = 0;
      c.workers = Math.max(0, c.workers - 0.4 * dt * (c.tech.phero ? 0.5 : 1));
      c.queenHp -= 2 * dt;
    }
    if (c.food < 15 && !c.criticalFlagged) {
      c.criticalFlagged = true;
      this.emitEvent(c, c.player ? 'Your food stores are critical.' : `Colony ${c.id} is starving.`, 'bad');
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
      const tr = TRAITS[c.species]!;
      const foodFactor = c.food < 50 ? c.food / 50 : 1;
      const rate = 0.11 * tr.lay * doc.layMult * (c.tech.jelly ? 1.4 : 1) * foodFactor;
      const eggs = rate * dt;
      c.brood += eggs;
      c.food -= eggs * EGG_FOOD_COST;
      c.broodProgress += dt;
    }
    // Brood matures into castes (doctrine sets the share).
    const broodTime = BROOD_TIME * (c.tech.broodcare ? 0.75 : 1);
    while (c.broodProgress >= broodTime && c.brood >= 1) {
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
      this.emitEvent(c, c.player ? 'Your colony has fallen.' : `Colony ${c.id} (${SPECIES[c.species]!.name}) is eliminated.`, 'bad');
    }

    this.syncAgents(c);
    this.syncSoldiers(c);
    this.tickAgents(c, dt);
    this.tickSoldiers(c, dt);
    this.tickAI(c, dt);
  }

  /** Queue caste training (player command). */
  train(c: Colony, caste: 'worker' | 'soldier'): void {
    if (c.alive && c.queue[caste] < 10) c.queue[caste] += 1;
  }

  /** Public event emitter (diplomacy + HUD toasts). */
  emitEvent(c: Colony, text: string, kind: SimEvent['kind']): void {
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
        soldier: false,
        tx: 0,
        tz: 0,
        targetColony: -1,
        home: null,
      });
    }
    if (c.agents.length > want) c.agents.length = want;
  }

  /** Keep the rendered soldier pool in step with the soldier count. */
  private syncSoldiers(c: Colony): void {
    const want = Math.min(Math.floor(c.soldiers), SOLDIER_CAP);
    while (c.soldierAgents.length < want) {
      const m = c.jar.mouth;
      c.soldierAgents.push({
        colony: c.id,
        x: m.x + (Math.random() - 0.5) * 0.05,
        z: m.z + (Math.random() - 0.5) * 0.05,
        heading: Math.random() * Math.PI * 2,
        speed: WORKER_SPEED * 0.8 * (0.9 + Math.random() * 0.2),
        scale: 1.25,
        state: 'guard',
        timer: 0,
        node: null,
        carrying: false,
        soldier: true,
        tx: m.x,
        tz: m.z,
        targetColony: -1,
        home: null,
      });
    }
    if (c.soldierAgents.length > want) c.soldierAgents.length = want;
  }

  private tickSoldiers(c: Colony, dt: number): void {
    for (const sa of c.soldierAgents) {
      switch (sa.state) {
        case 'guard': {
          // Defend the home mouth: charge the nearest enemy soldier in range.
          let target: Agent | null = null;
          let bd = c.tech.tunnels ? 0.18 : 0.12;
          for (const o of this.colonies) {
            if (o.id === c.id || !o.alive) continue;
            for (const e of o.soldierAgents) {
              const d = Math.hypot(e.x - sa.x, e.z - sa.z);
              if (d < bd) {
                bd = d;
                target = e;
              }
            }
          }
          if (target !== null) {
            this.walkTo(sa, target.x, target.z, dt);
            break;
          }
          const m = c.jar.mouth;
          if (Math.hypot(m.x - sa.x, m.z - sa.z) > 0.06) {
            this.walkTo(sa, m.x, m.z, dt);
          } else {
            sa.heading += (Math.random() - 0.5) * 1.5 * dt;
            sa.x += Math.sin(sa.heading) * sa.speed * 0.25 * dt;
            sa.z += Math.cos(sa.heading) * sa.speed * 0.25 * dt;
          }
          break;
        }
        case 'march': {
          this.walkTo(sa, sa.tx, sa.tz, dt, c.tech.scent ? 1.3 : 1);
          if (sa.targetColony >= 0) {
            const t = this.colonies[sa.targetColony];
            if (t === undefined || !t.alive) {
              sa.state = 'guard';
              sa.targetColony = -1;
              break;
            }
            const tm = t.jar.mouth;
            if (Math.hypot(tm.x - sa.x, tm.z - sa.z) < 0.06) sa.state = 'siege';
          } else if (Math.hypot(sa.tx - sa.x, sa.tz - sa.z) < 0.04) {
            sa.state = 'guard';
          }
          break;
        }
        case 'siege': {
          const t = this.colonies[sa.targetColony];
          if (t === undefined || !t.alive) {
            sa.state = 'guard';
            sa.targetColony = -1;
            break;
          }
          if (c.species === 4) {
            // Slave-maker: steal brood and assimilate it as workers.
            t.brood = Math.max(0, t.brood - STEAL * dt);
            if (c.workers + c.soldiers < POP_CAP) c.workers += 0.5 * dt;
          } else {
            t.queenHp -= SIEGE * dt;
          }
          if (c.soldiers < t.soldiers * 0.6) sa.state = 'return';
          break;
        }
        case 'return': {
          const m = c.jar.mouth;
          this.walkTo(sa, m.x, m.z, dt);
          if (Math.hypot(m.x - sa.x, m.z - sa.z) < 0.05) {
            sa.state = 'guard';
            sa.targetColony = -1;
          }
          break;
        }
        case 'fight': {
          // Losses are applied in combat(); here they just scrum.
          sa.heading += (Math.random() - 0.5) * 6 * dt;
          break;
        }
        default:
          break;
      }
    }
  }

  /** Pairwise attrition: every enemy pair trades blows (square law);
   *  chokepoint pairs collapse to one linear loss per colony. */
  private combat(dt: number): void {
    const losses = new Map<number, number>();
    const chokeLoss = new Set<number>();
    const marked = new Set<Agent>();
    for (let i = 0; i < this.colonies.length; i++) {
      const A = this.colonies[i]!;
      if (!A.alive) continue;
      for (let j = i + 1; j < this.colonies.length; j++) {
        const B = this.colonies[j]!;
        if (!B.alive) continue;
        let pairs = 0;
        let sx = 0;
        let sz = 0;
        for (const a of A.soldierAgents) {
          for (const b of B.soldierAgents) {
            if (Math.hypot(a.x - b.x, a.z - b.z) < 0.06) {
              pairs++;
              sx += (a.x + b.x) / 2;
              sz += (a.z + b.z) / 2;
              a.state = 'fight';
              b.state = 'fight';
              marked.add(a);
              marked.add(b);
            }
          }
        }
        if (pairs === 0) continue;
        const midX = sx / pairs;
        const midZ = sz / pairs;
        if (this.inChoke(midX, midZ)) {
          chokeLoss.add(i);
          chokeLoss.add(j);
        } else {
          // Fighting at a door favours the defender.
          const homeA =
            Math.hypot(midX - A.jar.mouth.x, midZ - A.jar.mouth.z) < 0.09;
          const homeB =
            Math.hypot(midX - B.jar.mouth.x, midZ - B.jar.mouth.z) < 0.09;
          let la = pairs * K_PAIR * dt;
          let lb = pairs * K_PAIR * dt;
          if (homeB) la *= HOME_BONUS;
          if (homeA) lb *= HOME_BONUS;
          // Species strike/resilience, tech, and the counter-cycle.
          const trA = TRAITS[A.species]!;
          const trB = TRAITS[B.species]!;
          la *=
            trA.atk *
            (BEATS[A.species]![B.species!] === 1 ? 1.15 : 1) *
            (A.tech.mandibles ? 1.3 : 1) *
            trB.def *
            (B.tech.cuticle ? 0.75 : 1);
          lb *=
            trB.atk *
            (BEATS[B.species]![A.species!] === 1 ? 1.15 : 1) *
            (B.tech.mandibles ? 1.3 : 1) *
            trA.def *
            (A.tech.cuticle ? 0.75 : 1);
          losses.set(i, (losses.get(i) ?? 0) + la);
          losses.set(j, (losses.get(j) ?? 0) + lb);
        }
        this.fightSpots.set(`${i}-${j}`, { x: midX, z: midZ, until: this.time + 2 });
      }
    }
    // Soldiers marked fight without a partner this tick fall back.
    for (const c of this.colonies) {
      for (const sa of c.soldierAgents) {
        if (sa.state === 'fight' && !marked.has(sa)) {
          sa.state = sa.targetColony >= 0 ? 'march' : 'guard';
        }
      }
    }
    const ratio = (c: Colony) =>
      c.soldierAgents.length > 0 ? c.soldiers / c.soldierAgents.length : 0;
    for (const [ci, l] of losses) {
      const c = this.colonies[ci]!;
      c.soldiers = Math.max(0, c.soldiers - l * ratio(c));
    }
    for (const ci of chokeLoss) {
      const c = this.colonies[ci]!;
      c.soldiers = Math.max(0, c.soldiers - K_LIN * dt * ratio(c));
    }
    for (const [k, v] of this.fightSpots) {
      if (v.until < this.time) this.fightSpots.delete(k);
    }
  }

  private inChoke(x: number, z: number): boolean {
    for (const [cx, cz, r] of CHOKE_POINTS) {
      if (Math.hypot(x - cx, z - cz) < r) return true;
    }
    return false;
  }

  /** Order a colony's army at a target colony (siege) or a shelf point.
   *  Attacking a treaty partner is a betrayal; attacking anyone starts war. */
  orderAttack(c: Colony, targetColony: number, px?: number, pz?: number): void {
    const t = targetColony >= 0 ? this.colonies[targetColony] : undefined;
    if (t !== undefined && t.alive && t.id !== c.id) {
      const r = rel(this, c.id, t.id);
      if (!r.war) {
        if (r.treaty !== 'none') {
          betray(this, c.id, t.id, 20);
          this.emitEvent(
            c,
            `${SPECIES[c.species]!.name} breaks the treaty with ${SPECIES[t.species]!.name}.`,
            'bad',
          );
        }
        setWar(this, c.id, t.id, true);
      }
    }
    const tx = t !== undefined ? t.jar.mouth.x : (px ?? 0);
    const tz = t !== undefined ? t.jar.mouth.z : (pz ?? 0);
    let announced = false;
    for (const sa of c.soldierAgents) {
      if (sa.state === 'fight') continue;
      sa.state = 'march';
      sa.targetColony = targetColony;
      sa.tx = tx + (Math.random() - 0.5) * 0.06;
      sa.tz = tz + (Math.random() - 0.5) * 0.06;
      if (!announced && sa.targetColony === targetColony) announced = true;
    }
    if (announced && t !== undefined) {
      this.emitEvent(c, `${SPECIES[c.species]!.name} marches on ${SPECIES[t.species]!.name}.`, 'bad');
    }
  }

  retreat(c: Colony): void {
    for (const sa of c.soldierAgents) {
      if (sa.state === 'march' || sa.state === 'siege' || sa.state === 'fight') {
        sa.state = 'return';
        sa.targetColony = -1;
      }
    }
  }

  /** AI war decisions every few seconds (research/day22-rts.md §c). */
  private tickAI(c: Colony, dt: number): void {
    c.aiTimer -= dt;
    if (c.aiTimer > 0 || !c.alive || c.player) return;
    c.aiTimer = 4;

    // Keep a standing army proportional to aggression.
    const armyTarget = 8 + c.aggression * 24;
    if (c.soldiers < armyTarget && c.food > 15 && c.brood >= 1 && c.queue.soldier < 4) {
      this.train(c, 'soldier');
    }

    // Research by doctrine priority.
    if (c.research === null) {
      const prio =
        c.doctrine === 'war'
          ? ['mandibles', 'cuticle', 'scent', 'tunnels']
          : c.doctrine === 'hoard'
            ? ['granary', 'trails', 'phero', 'cuticle']
            : ['broodcare', 'jelly', 'trails', 'granary'];
      for (const id of prio) {
        if (c.tech[id] !== true) {
          this.startResearch(c, id);
          break;
        }
      }
    }
    const army = c.soldiers;
    if (army < 6) return;

    let leader: Colony | null = null;
    for (const x of this.colonies) {
      if (!x.alive) continue;
      if (leader === null || x.workers + x.soldiers > leader.workers + leader.soldiers) leader = x;
    }
    let best: Colony | null = null;
    let bestScore = 0;
    for (const j of this.colonies) {
      if (j.id === c.id || !j.alive) continue;
      const ratio = army / (j.soldiers + 2);
      const timing =
        c.doctrine === 'war' ||
        c.food > 70 ||
        (c.aggression > 0.7 && this.time > 480 && this.time < 900);
      if (!timing || ratio < 1.05) continue;
      const preferLeader = leader !== null && leader.id === j.id;
      const score =
        ratio + (preferLeader ? 0.5 : 0) + (c.aggression > 0.6 ? -j.soldiers * 0.01 : 0);
      if (score > bestScore) {
        bestScore = score;
        best = j;
      }
    }
    if (best !== null && mayAttack(this, c.id, best.id)) this.orderAttack(c, best.id);
  }

  /** Player declares war (betrayal if a treaty stands). */
  declareWar(c: Colony, targetId: number): void {
    const t = this.colonies[targetId];
    if (t === undefined || !t.alive || t.id === c.id) return;
    const r = rel(this, c.id, targetId);
    if (r.war) return;
    if (r.treaty !== 'none') {
      betray(this, c.id, targetId, 20);
      this.emitEvent(
        c,
        `${SPECIES[c.species]!.name} breaks the treaty with ${SPECIES[t.species]!.name}.`,
        'bad',
      );
    }
    setWar(this, c.id, targetId, true);
    r.opinion -= 10;
    rel(this, targetId, c.id).opinion -= 10;
  }

  /** Player accepts an incoming offer (peace / tribute / nap). */
  acceptOffer(id: number): void {
    const idx = this.offers.findIndex((o) => o.id === id);
    if (idx < 0) return;
    const o = this.offers[idx]!;
    this.offers.splice(idx, 1);
    const from = this.colonies[o.from];
    const me = this.colonies[this.playerColony ?? -1];
    if (from === undefined || me === undefined) return;
    if (o.kind === 'peace') {
      setWar(this, me.id, from.id, false);
      this.emitEvent(me, `Peace with ${SPECIES[from.species]!.name}.`, 'good');
    } else if (o.kind === 'tribute') {
      const amount = Math.min(o.amount, from.food);
      from.food -= amount;
      me.food += amount;
      rel(this, from.id, me.id).opinion += 4;
      rel(this, from.id, me.id).protectedUntil = this.time + 120;
      this.emitEvent(
        me,
        `${SPECIES[from.species]!.name} pays ${Math.round(amount)} food as tribute.`,
        'good',
      );
    } else if (o.kind === 'nap') {
      rel(this, from.id, me.id).treaty = 'nap';
      rel(this, me.id, from.id).treaty = 'nap';
      this.emitEvent(me, `Non-aggression pact with ${SPECIES[from.species]!.name}.`, 'good');
    }
  }

  private tickAgents(c: Colony, dt: number): void {
    const foraging = c.alive && c.food < DOCTRINE[c.doctrine].forageTarget;
    // Demand-limited foraging: only as many ants out as the colony's appetite
    // needs (else everyone overshoots the target and the shelf goes quiet).
    const eatRate =
      c.workers * EAT_WORKER + c.soldiers * EAT_SOLDIER + c.brood * EAT_BROOD;
    const perAgent = this.loadFor(c) / 12; // average round trip ~12 s
    const outTarget = Math.min(
      c.agents.length,
      Math.max(2, Math.ceil((eatRate / perAgent) * 1.6)),
    );
    let outCount = 0;
    for (const a of c.agents) if (FORAGING_STATES.includes(a.state)) outCount++;

    for (const a of c.agents) {
      // Workers flee battles (they are not combatants).
      if (FORAGING_STATES.includes(a.state) && this.nearFight(a.x, a.z, c.tech.alert ? 0.12 : 0.09)) {
        a.state = 'flee';
        a.node = null;
        a.carrying = false;
      }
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
          // Persistent assignment: keep shuttling to the ordered source
          // (bypasses the appetite gate) until it empties or is re-ordered.
          // The node must be re-set here too, or 'out' bounces straight back.
          if (a.home !== null) {
            if (a.home.alive && a.home.stock > 0) {
              a.node = a.home;
              a.state = 'out';
              outCount++;
              break;
            }
            a.home = null;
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
          const tr = TRAITS[c.species]!;
          this.walkTo(a, n.x, n.z, dt, tr.forage * (c.tech.trails ? 1.25 : 1));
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
            const load = this.loadFor(c);
            const n = a.node;
            if (n !== null && n.alive) n.stock = Math.max(0, n.stock - load);
            c.food += load;
            a.state = 'idle';
            a.timer = 0.4 + Math.random();
            a.node = null;
          }
          break;
        }
        case 'flee': {
          const m = c.jar.mouth;
          this.walkTo(a, m.x, m.z, dt, c.tech.alert ? 2.0 : 1.6);
          if (Math.hypot(m.x - a.x, m.z - a.z) < 0.04) {
            a.state = 'idle';
            a.timer = 0.5 + Math.random();
          }
          break;
        }
        case 'goto': {
          // Player move order for workers.
          this.walkTo(a, a.tx, a.tz, dt);
          if (Math.hypot(a.tx - a.x, a.tz - a.z) < 0.03) {
            a.state = 'idle';
            a.timer = 0.3;
          }
          break;
        }
      }
    }
  }

  /** Player gather/move order for workers: a click near a food node harvests
   *  it; anywhere else is a move order. Bypasses the forage appetite gate. */
  commandWorkers(c: Colony, workers: Agent[], x: number, z: number): void {
    let node: FoodNode | null = null;
    let bd = 0.07;
    for (const n of this.nodes) {
      if (!n.alive || n.stock <= 0) continue;
      const d = Math.hypot(n.x - x, n.z - z);
      if (d < bd) {
        bd = d;
        node = n;
      }
    }
    for (const a of workers) {
      if (a.carrying) continue; // let them finish the load in hand
      if (node !== null) {
        a.node = node;
        a.home = node; // persistent until the source empties or is re-ordered
        a.state = 'out';
      } else {
        a.home = null;
        a.tx = x;
        a.tz = z;
        a.state = 'goto';
      }
    }
  }

  private nearFight(x: number, z: number, radius: number): boolean {
    for (const v of this.fightSpots.values()) {
      if (Math.hypot(v.x - x, v.z - z) < radius) return true;
    }
    return false;
  }

  /** Food carried per foraging trip (species + granary). */
  private loadFor(c: Colony): number {
    return LOAD * (c.tech.granary ? 1.5 : 1) * TRAITS[c.species]!.load;
  }

  /** Queue a tech node (player or AI). */
  startResearch(c: Colony, id: string): boolean {
    const node = TECH_NODES.find((n) => n.id === id);
    if (node === undefined || c.tech[id] === true || c.research !== null) return false;
    if (c.food < node.cost) return false;
    c.food -= node.cost;
    c.research = { id, left: node.time };
    return true;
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

  private walkTo(a: Agent, tx: number, tz: number, dt: number, mul = 1): void {
    const dx = tx - a.x;
    const dz = tz - a.z;
    const desired = Math.atan2(dx, dz);
    let diff = desired - a.heading;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    a.heading += THREE.MathUtils.clamp(diff, -1.5, 1.5) * Math.min(1, dt * 5);
    // Slight wander so lines don't look robotic.
    a.heading += (Math.random() - 0.5) * 0.6 * dt;
    a.x += Math.sin(a.heading) * a.speed * mul * dt;
    a.z += Math.cos(a.heading) * a.speed * mul * dt;
    a.x = THREE.MathUtils.clamp(a.x, -0.74, 0.74);
    a.z = THREE.MathUtils.clamp(a.z, -0.18, 0.19);
    // Slide around upright jar footprints instead of through them.
    for (const c of this.colonies) {
      if (c.jar.state === 'fallen') continue;
      const gp = c.jar.group.position;
      const dx = a.x - gp.x;
      const dz = a.z - gp.z;
      const d = Math.hypot(dx, dz);
      if (d < 0.07 && d > 1e-5) {
        a.x = gp.x + (dx / d) * 0.07;
        a.z = gp.z + (dz / d) * 0.07;
      }
    }
  }

  private tickNodes(dt: number): void {
    for (const n of this.nodes) {
      if (!n.alive) continue;
      if (n.stock <= 0) {
        n.alive = false;
        n.mesh.visible = false;
        for (const c of this.colonies) {
          for (const a of c.agents) if (a.home === n) a.home = null;
          for (const a of c.soldierAgents) if (a.home === n) a.home = null;
        }
        this.emitEvent(this.colonies[0]!, `A food source ran dry (${n.kind}).`, 'info');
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