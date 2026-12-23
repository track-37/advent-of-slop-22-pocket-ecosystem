// Day 22 autosave (round 7). Colony-level state only; rendered agents respawn
// at their jar mouths from the worker count on load. Node lists must match the
// running sim exactly (trickle nodes change the count), else the save is dropped.

import type { Simulation } from './sim';

const KEY = 'pocket-ecosystem-save-v1';

interface SavedColony {
  food: number;
  workers: number;
  soldiers: number;
  brood: number;
  queenHp: number;
  alive: boolean;
  doctrine: 'grow' | 'war' | 'hoard';
  tech: Record<string, boolean>;
  research: { id: string; left: number } | null;
  queue: { worker: number; soldier: number };
  aggression: number;
}

interface SavedRel {
  opinion: number;
  trust: number;
  treaty: string;
  war: boolean;
  debt: number;
  hostage: boolean;
  protectedUntil: number;
}

interface SavedNode {
  kind: string;
  x: number;
  z: number;
  stock: number;
  alive: boolean;
}

interface SaveData {
  v: 1;
  time: number;
  playerColony: number | null;
  colonies: SavedColony[];
  relations: SavedRel[][];
  nodes: SavedNode[];
}

export function hasSave(): boolean {
  try {
    return localStorage.getItem(KEY) !== null;
  } catch {
    return false;
  }
}

export function clearSave(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* private mode etc. */
  }
}

export function saveGame(sim: Simulation): void {
  try {
    const data: SaveData = {
      v: 1,
      time: sim.time,
      playerColony: sim.playerColony,
      colonies: sim.colonies.map((c) => ({
        food: c.food,
        workers: c.workers,
        soldiers: c.soldiers,
        brood: c.brood,
        queenHp: c.queenHp,
        alive: c.alive,
        doctrine: c.doctrine,
        tech: c.tech,
        research: c.research,
        queue: c.queue,
        aggression: c.aggression,
      })),
      relations: sim.colonies.map((c) =>
        c.relations.map((r) => ({
          opinion: r.opinion,
          trust: r.trust,
          treaty: r.treaty,
          war: r.war,
          debt: r.debt,
          hostage: r.hostage,
          protectedUntil: r.protectedUntil,
        })),
      ),
      nodes: sim.nodes.map((n) => ({
        kind: n.kind,
        x: n.x,
        z: n.z,
        stock: n.stock,
        alive: n.alive,
      })),
    };
    localStorage.setItem(KEY, JSON.stringify(data));
  } catch {
    /* storage full / blocked: the game keeps playing unsaved */
  }
}

export function loadGame(sim: Simulation): boolean {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw === null) return false;
    const data = JSON.parse(raw) as SaveData;
    if (data.v !== 1) return false;
    if (data.nodes.length !== sim.nodes.length) return false;
    if (data.colonies.length !== sim.colonies.length) return false;
    sim.time = data.time;
    sim.playerColony = data.playerColony;
    sim.colonies.forEach((c, i) => {
      const s = data.colonies[i]!;
      c.food = s.food;
      c.workers = s.workers;
      c.soldiers = s.soldiers;
      c.brood = s.brood;
      c.queenHp = s.queenHp;
      c.alive = s.alive;
      c.doctrine = s.doctrine;
      c.tech = s.tech;
      c.research = s.research;
      c.queue = s.queue;
      c.aggression = s.aggression;
      c.agents = [];
      c.soldierAgents = [];
    });
    sim.colonies.forEach((c, i) => {
      c.relations.forEach((r, j) => {
        const s = data.relations[i]![j];
        if (s === undefined) return;
        r.opinion = s.opinion;
        r.trust = s.trust;
        r.treaty = s.treaty as typeof r.treaty;
        r.war = s.war;
        r.debt = s.debt;
        r.hostage = s.hostage;
        r.protectedUntil = s.protectedUntil;
      });
    });
    sim.nodes.forEach((n, i) => {
      const s = data.nodes[i]!;
      n.stock = s.stock;
      n.alive = s.alive;
      n.mesh.visible = s.alive;
      const frac = n.stock / n.maxStock;
      n.mesh.scale.setScalar(0.4 + 0.6 * frac);
    });
    sim.fightSpots.clear();
    sim.offers = [];
    sim.events = [];
    return true;
  } catch {
    return false;
  }
}