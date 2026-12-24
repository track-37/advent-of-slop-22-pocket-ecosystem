// Day 22 diplomacy engine (round 5).
// Model per research/day22-politics.md: per-pair opinion/trust/fear/grievance,
// treaty state machine, betrayal debt with paydown, costly-signal hostages,
// balance-of-threat coalitions against the leader, tribute-as-protection, and
// spy missions with detection risk + counter-intel. The AI acts only on what it
// believes (observed values carry error bars), so it can be wrong.

import type { Colony, Simulation } from './sim';
import { SPECIES } from './sim';

export type Treaty = 'none' | 'nap' | 'trade' | 'alliance';

export interface Relation {
  opinion: number; // -100..+100
  trust: number; // 0..1, EMA of observed cooperation
  fear: number; // 0..1
  grievance: number;
  treaty: Treaty;
  debt: number; // betrayal debt; blocks treaties, raises war scores
  hostage: boolean; // they hold larvae of ours (costly signal)
  war: boolean;
  protectedUntil: number; // tribute protection window
  lastIncident: number;
  spyCooldown: number;
  counterIntel: number;
  observedFood: number;
  observedSoldiers: number;
  observedAt: number;
  obsError: number; // 0..1 fraction
  log: string[]; // recent opinion deltas, newest first
}

export interface Offer {
  id: number;
  from: number;
  to: number;
  kind: 'peace' | 'tribute' | 'nap';
  amount: number;
  expires: number;
}

export type Mission = 'observe' | 'discord' | 'poison' | 'forge';

const MISSION_INFO: Record<Mission, { cost: number; brood: number; success: number; detect: number }> = {
  observe: { cost: 5, brood: 0, success: 0.9, detect: 0.1 },
  discord: { cost: 8, brood: 0, success: 0.7, detect: 0.3 },
  poison: { cost: 25, brood: 5, success: 0.4, detect: 0.6 },
  forge: { cost: 10, brood: 0, success: 0.65, detect: 0.4 },
};

/** Species xenophobia: slave-makers are feared by all; fire ants vs leafcutters. */
function xeno(i: number, j: number): number {
  if (i === 4) return -10; // everyone distrusts slave-makers
  if (j === 4) return 0;
  if (i === 2 && j === 3) return -8; // fire burns fungus
  if (i === 3 && j === 2) return -4;
  return 0;
}

/** Success/detection for a mission against a relation (counter-intel applied). */
export function missionStats(r: Relation, id: Mission): { success: number; detect: number } {
  const info = MISSION_INFO[id];
  return {
    success: Math.max(0.05, info.success - r.counterIntel * 0.05),
    detect: Math.min(0.9, info.detect + r.counterIntel * 0.1),
  };
}

let offerId = 0;

export function rel(sim: Simulation, i: number, j: number): Relation {
  return sim.colonies[i]!.relations[j]!;
}

function logPair(r: Relation, text: string): void {
  r.log.unshift(text);
  if (r.log.length > 6) r.log.pop();
}

export function initRelations(sim: Simulation): void {
  for (const c of sim.colonies) {
    c.relations = [];
    for (let j = 0; j < sim.colonies.length; j++) {
      c.relations.push({
        opinion: xeno(c.species, j === c.id ? c.species : sim.colonies[j]!.species),
        trust: 0.3,
        fear: 0,
        grievance: 0,
        treaty: 'none',
        debt: 0,
        hostage: false,
        war: false,
        protectedUntil: -1,
        lastIncident: -100,
        spyCooldown: 0,
        counterIntel: 0,
        observedFood: -1,
        observedSoldiers: -1,
        observedAt: -100,
        obsError: 0.25,
        log: [],
      });
    }
  }
}

/** Slow diplomatic clock: opinions drift, treaties work, fears update. */
export function tickRelations(sim: Simulation, dt: number): void {
  for (const c of sim.colonies) {
    for (let j = 0; j < c.relations.length; j++) {
      const r = c.relations[j]!;
      if (j === c.id) continue;
      const o = sim.colonies[j]!;
      // Drift.
      r.opinion *= 1 - 0.02 * dt;
      r.grievance *= 1 - 0.03 * dt;
      r.spyCooldown = Math.max(0, r.spyCooldown - dt);
      // Betrayal debt pays down only while cooperating.
      if (r.debt > 0 && (r.treaty !== 'none' || r.opinion > -50)) {
        r.debt *= 1 - 0.05 * dt;
        if (r.debt < 0.5) r.debt = 0;
      }
      // Treaty benefits.
      if (r.treaty === 'trade') r.opinion += 8 * dt;
      if (r.treaty === 'alliance') r.opinion += 6 * dt;
      if (r.war) r.opinion -= 2 * dt;
      // Fear: their power near you, minus treaties.
      const pi = c.workers * 0.2 + c.soldiers;
      const pj = o.workers * 0.2 + o.soldiers;
      const dist = Math.hypot(c.jar.mouth.x - o.jar.mouth.x, c.jar.mouth.z - o.jar.mouth.z);
      const proximity = 1 / (1 + dist * 2);
      const raw = (pj / Math.max(1, pi)) * proximity * 2 - 0.5;
      r.fear = Math.min(1, Math.max(0, raw + (r.treaty !== 'none' ? -0.3 : 0)));
      // Joint war bonds.
      for (let k = 0; k < sim.colonies.length; k++) {
        if (k === c.id || k === j) continue;
        if (r.war && c.relations[k]!.war && sim.colonies[k]!.alive) {
          const d = Math.hypot(c.jar.mouth.x - o.jar.mouth.x, c.jar.mouth.z - o.jar.mouth.z);
          if (d < 0.5) r.opinion += 6 * dt;
        }
      }
      r.opinion = Math.min(100, Math.max(-100, r.opinion));
    }
  }
}

/** Betrayal: break a treaty or attack a protected/holding partner. */
export function betray(sim: Simulation, i: number, j: number, severity: number): void {
  const a = rel(sim, i, j);
  const b = rel(sim, j, i);
  const hit = 40 * (0.5 + a.trust) + (a.hostage ? 30 : 0);
  a.opinion = Math.max(-100, a.opinion - hit);
  b.opinion = Math.max(-100, b.opinion - hit * 0.6);
  a.debt += severity;
  a.trust = Math.max(0, a.trust - 0.5);
  a.treaty = 'none';
  logPair(a, `Betrayal — opinion −${Math.round(hit)}`);
  logPair(b, `Betrayed by ${SPECIES[sim.colonies[i]!.species]!.name} — −${Math.round(hit * 0.6)}`);
}

export function setWar(sim: Simulation, i: number, j: number, on: boolean): void {
  rel(sim, i, j).war = on;
  rel(sim, j, i).war = on;
}

export function canDeclareWar(sim: Simulation, i: number, j: number): boolean {
  const a = rel(sim, i, j);
  if (a.war) return false;
  if (sim.time < a.protectedUntil) return false;
  return true;
}

/** Player (or AI) proposes a treaty/tribute; returns accept probability. */
export function propose(
  sim: Simulation,
  i: number,
  j: number,
  kind: 'nap' | 'trade' | 'alliance' | 'tribute' | 'joint' | 'hostage' | 'peace',
  amount = 0,
): { accepted: boolean; reason: string } {
  const a = rel(sim, i, j);
  const me = sim.colonies[i]!;
  const them = sim.colonies[j]!;
  const accept = (p: number, reason: string) => {
    const ok = Math.random() < p;
    if (ok) {
      a.opinion = Math.min(100, a.opinion + 4);
      logPair(a, `Accepted ${kind} — +4`);
    }
    return { accepted: ok, reason };
  };
  switch (kind) {
    case 'nap':
      if (a.debt > 0) return { accepted: false, reason: 'They remember your debt.' };
      return accept(a.opinion > -10 ? 0.7 : 0.2, 'Needs opinion above −10.');
    case 'trade':
      if (a.debt > 0) return { accepted: false, reason: 'They remember your debt.' };
      return accept(a.opinion > 10 ? 0.7 : 0.15, 'Needs opinion above +10.');
    case 'alliance':
      if (a.debt > 0) return { accepted: false, reason: 'They remember your debt.' };
      return accept(a.opinion > 25 ? 0.6 : 0.1, 'Needs opinion above +25.');
    case 'tribute': {
      const threshold = 10 + them.soldiers * 2;
      if (amount < threshold) return { accepted: false, reason: `Tribute below their price (${Math.round(threshold)}).` };
      me.food -= amount;
      them.food += amount;
      a.opinion = Math.min(100, a.opinion + 4);
      // Protection lives in the payer's view of the protected: they may not
      // declare war on us while the window runs.
      rel(sim, j, i).protectedUntil = sim.time + 120;
      logPair(a, `Tribute of ${Math.round(amount)} paid — +4`);
      return { accepted: true, reason: 'Paid.' };
    }
    case 'joint': {
      if (a.opinion < 20) return { accepted: false, reason: 'Needs opinion above +20.' };
      // Find a shared enemy.
      let enemy = -1;
      for (let k = 0; k < sim.colonies.length; k++) {
        if (k === i || k === j || !sim.colonies[k]!.alive) continue;
        if (a.war && rel(sim, j, k).war) enemy = k;
        else if (!a.war && rel(sim, j, k).war) enemy = k;
      }
      if (enemy < 0) return { accepted: false, reason: 'No shared enemy.' };
      setWar(sim, i, enemy, true);
      return { accepted: true, reason: `Joint war on ${SPECIES[sim.colonies[enemy]!.species]!.name}.` };
    }
    case 'hostage': {
      if (me.brood < 5) return { accepted: false, reason: 'Needs 5 brood to exchange.' };
      me.brood -= 5;
      a.hostage = true;
      a.trust = Math.min(1, a.trust + 0.3);
      a.opinion = Math.min(100, a.opinion + 10);
      logPair(a, 'Hostage larvae exchanged — +10, trust +0.3');
      return { accepted: true, reason: 'Larvae exchanged.' };
    }
    case 'peace': {
      const p = a.opinion > -30 ? 0.8 : 0.4;
      const ok = Math.random() < p;
      if (ok) {
        setWar(sim, i, j, false);
        a.opinion = Math.min(100, a.opinion + 5);
        logPair(a, 'Peace — +5');
      }
      return { accepted: ok, reason: ok ? 'Peace.' : 'They refuse.' };
    }
  }
}

/** Spy mission; detection raises counter-intel and can start a war. */
export function espionage(
  sim: Simulation,
  i: number,
  j: number,
  mission: Mission,
): { ok: boolean; reason: string } {
  const info = MISSION_INFO[mission];
  const me = sim.colonies[i]!;
  const a = rel(sim, i, j);
  if (a.spyCooldown > 0) return { ok: false, reason: `Cooldown ${Math.ceil(a.spyCooldown)}s.` };
  if (me.food < info.cost) return { ok: false, reason: 'Not enough food.' };
  if (me.brood < info.brood) return { ok: false, reason: 'Not enough brood.' };
  me.food -= info.cost;
  me.brood -= info.brood;
  a.spyCooldown = 45;
  const detect = Math.min(0.9, info.detect + a.counterIntel * 0.1);
  const success = Math.min(0.95, info.success - a.counterIntel * 0.05);
  if (Math.random() < detect) {
    a.counterIntel += 1;
    a.opinion = Math.max(-100, a.opinion - 25);
    rel(sim, j, i).opinion = Math.max(-100, rel(sim, j, i).opinion - 25);
    logPair(a, `Spy caught by ${SPECIES[sim.colonies[j]!.species]!.name} — −25`);
    if (mission === 'poison' || mission === 'forge') {
      setWar(sim, i, j, true);
      return { ok: false, reason: 'Spy caught — casus belli!' };
    }
    return { ok: false, reason: 'Spy caught.' };
  }
  if (Math.random() < success) {
    switch (mission) {
      case 'observe': {
        a.observedFood = themFood(sim, j);
        a.observedSoldiers = Math.max(0, sim.colonies[j]!.soldiers + (Math.random() - 0.5) * 4);
        a.observedAt = sim.time;
        a.obsError = 0.25;
        return { ok: true, reason: 'Intel gathered.' };
      }
      case 'discord': {
        // Pick their current enemy (or the leader) and push them apart.
        let target = -1;
        for (let k = 0; k < sim.colonies.length; k++) {
          if (k === i || k === j) continue;
          if (a.war && rel(sim, j, k).war) target = k;
        }
        if (target < 0) target = leaderId(sim, j);
        if (target >= 0) {
          const r = rel(sim, j, target);
          r.opinion = Math.max(-100, r.opinion - 15);
          logPair(r, `Sowed discord — −15`);
          return { ok: true, reason: `Discord sown against ${SPECIES[sim.colonies[target]!.species]!.name}.` };
        }
        return { ok: true, reason: 'No one to turn them against.' };
      }
      case 'poison': {
        sim.colonies[j]!.queenHp -= 40;
        return { ok: true, reason: 'Queen poisoned — −40 hp.' };
      }
      case 'forge': {
        const r = rel(sim, j, i);
        r.opinion = Math.max(-100, r.opinion - 20);
        logPair(r, `Forged trail read as hostility — −20`);
        return { ok: true, reason: 'Forged trail landed.' };
      }
    }
  }
  return { ok: false, reason: 'Mission failed.' };
}

function themFood(sim: Simulation, j: number): number {
  const c = sim.colonies[j]!;
  return Math.max(0, c.food + (Math.random() - 0.5) * 20);
}

export function leaderId(sim: Simulation, except = -1): number {
  let best = -1;
  let bestPop = 0;
  for (const c of sim.colonies) {
    if (!c.alive || c.id === except) continue;
    const pop = c.workers + c.soldiers;
    if (pop > bestPop) {
      bestPop = pop;
      best = c.id;
    }
  }
  return best;
}

/** AI diplomatic decisions on the slow clock. */
export function tickAIDiplomacy(sim: Simulation, dt: number): void {
  for (const c of sim.colonies) {
    if (!c.alive || c.player) continue;
    c.aiDiploTimer -= dt;
    if (c.aiDiploTimer > 0) continue;
    c.aiDiploTimer = 20;

    // Peace when losing.
    for (let j = 0; j < sim.colonies.length; j++) {
      const r = rel(sim, c.id, j);
      if (!r.war) continue;
      const o = sim.colonies[j]!;
      if (!o.alive) continue;
      if (c.soldiers < 3) {
        if (o.player) {
          sim.offers.push({ id: offerId++, from: c.id, to: j, kind: 'peace', amount: 0, expires: sim.time + 60 });
        } else {
          setWar(sim, c.id, j, false);
          r.opinion += 5;
        }
      }
    }

    // Tribute offer to a feared player (protection racket, inverted).
    const player = sim.colonies[sim.playerColony ?? -1];
    if (player !== undefined && player.alive) {
      const rp = rel(sim, c.id, player.id);
      if (!rp.war && c.food > 40 && rp.fear > 0.55 && rp.opinion > -20 && sim.time > rp.protectedUntil) {
        const amount = Math.min(30, Math.floor(c.food * 0.3));
        if (!sim.offers.some((o) => o.from === c.id && o.to === player.id && o.kind === 'tribute')) {
          sim.offers.push({ id: offerId++, from: c.id, to: player.id, kind: 'tribute', amount, expires: sim.time + 90 });
        }
      }
    }

    // Balance of threat: coalition against the runaway leader.
    const leader = leaderId(sim, c.id);
    if (leader >= 0) {
      const L = sim.colonies[leader]!;
      const myPop = c.workers + c.soldiers;
      const rl = rel(sim, c.id, leader);
      if (!rl.war && L.workers + L.soldiers > myPop * 1.6 && rl.opinion > -20 && rl.debt === 0) {
        setWar(sim, c.id, leader, true);
        sim.emitEvent(
          c,
          `${SPECIES[c.species]!.name} joins a coalition against ${SPECIES[L.species]!.name}.`,
          'bad',
        );
      }
    }

    // Respect treaties when declaring new wars (Round 4 war AI checks this).
  }
}

/** War AI gate: no new wars against treaty partners without debt. */
export function mayAttack(sim: Simulation, i: number, j: number): boolean {
  const r = rel(sim, i, j);
  if (r.war) return true;
  if (r.treaty !== 'none' && r.debt === 0) return false;
  return true;
}