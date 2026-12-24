// Day 22 diplomacy + espionage panel (round 5).
// Layout per research/day22-ui.md §8c: colony list + offers left, selected
// colony (opinion breakdown, treaties, action cards, spy cards) centre, intel
// right. The game keeps running behind at current speed.

import {
  propose,
  espionage,
  missionStats,
  rel,
  type Mission,
  type Relation,
} from '../sim/diplomacy';
import { SPECIES, type Simulation } from '../sim/sim';

const MISSIONS: { id: Mission; label: string; cost: string; risk: string }[] = [
  { id: 'observe', label: 'Observe', cost: '5 food', risk: 'low risk' },
  { id: 'discord', label: 'Sow discord', cost: '8 food', risk: 'medium risk' },
  { id: 'forge', label: 'Forge trail', cost: '10 food', risk: 'medium risk' },
  { id: 'poison', label: 'Poison queen', cost: '25 food + 5 brood', risk: 'high risk' },
];

function hex(n: number): string {
  return '#' + n.toString(16).padStart(6, '0');
}

export class DiplomaticPanel {
  private root: HTMLElement;
  private sim: Simulation;
  private el: HTMLElement;
  private listEl: HTMLElement;
  private centerEl: HTMLElement;
  private intelEl: HTMLElement;
  private offersEl: HTMLElement;
  private selected = 0;
  private tab: 'diplo' | 'spy' = 'diplo';
  private timer: number | null = null;
  private tribute = 20;
  private renders = 0;
  private lastSig = '';

  /** Rebuild count (debug/probe hook). */
  get renderCount(): number {
    return this.renders;
  }

  constructor(root: HTMLElement, sim: Simulation) {
    this.root = root;
    this.sim = sim;
    this.el = document.createElement('div');
    this.el.className = 'diplo-panel';
    this.el.style.display = 'none';
    root.appendChild(this.el);
    this.listEl = document.createElement('div');
    this.listEl.className = 'diplo-list';
    this.centerEl = document.createElement('div');
    this.centerEl.className = 'diplo-center';
    this.intelEl = document.createElement('div');
    this.intelEl.className = 'diplo-intel';
    this.offersEl = document.createElement('div');
    this.offersEl.className = 'diplo-offers';
    this.el.append(this.listEl, this.centerEl, this.intelEl, this.offersEl);
    const close = document.createElement('button');
    close.className = 'diplo-close';
    close.textContent = '×';
    close.addEventListener('click', () => this.close());
    this.el.appendChild(close);
  }

  open(focus: number | null): void {
    const pid = this.sim.playerColony ?? 0;
    this.selected = focus ?? (pid === 0 ? 1 : 0);
    this.el.style.display = '';
    this.render(true);
    if (this.timer === null) this.timer = window.setInterval(() => this.render(false), 500);
  }

  close(): void {
    this.el.style.display = 'none';
    if (this.timer !== null) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  get isOpen(): boolean {
    return this.el.style.display !== 'none';
  }

  toggle(focus: number | null): void {
    if (this.isOpen) this.close();
    else this.open(focus);
  }

  private signature(): string {
    const sim = this.sim;
    const parts: string[] = [this.tab, String(this.selected), String(this.tribute)];
    for (const c of sim.colonies) {
      for (const r of c.relations) {
        parts.push(
          `${Math.round(r.opinion)}${r.treaty}${r.war ? 'w' : ''}${Math.round(r.debt)}${r.hostage ? 'h' : ''}${Math.ceil(r.spyCooldown)}${r.observedAt >= 0 ? Math.floor(sim.time - r.observedAt) : ''}`,
        );
      }
    }
    parts.push(String(sim.offers.length), sim.offers.map((o) => o.id).join(','));
    return parts.join('|');
  }

  private me() {
    return this.sim.colonies[this.sim.playerColony ?? 0]!;
  }

  private render(force = false): void {
    // Dirty-signature gate: the 500 ms timer only rebuilds when something on
    // screen actually changed (the blind rebuild made tab clicks feel laggy).
    const sig = this.signature();
    if (!force && sig === this.lastSig) return;
    this.lastSig = sig;
    this.renders++;
    const sim = this.sim;
    const me = this.me();
    if (me === undefined) return;

    // ---- left: colony list + offers
    this.listEl.textContent = '';
    for (const c of sim.colonies) {
      if (c.id === me.id) continue;
      const r = rel(sim, me.id, c.id);
      const row = document.createElement('button');
      row.className = 'diplo-row' + (c.id === this.selected ? ' sel' : '');
      const dot = document.createElement('span');
      dot.className = 'swatch';
      dot.style.background = hex(SPECIES[c.species]!.color);
      const name = document.createElement('span');
      name.textContent = SPECIES[c.species]!.name;
      const status = document.createElement('span');
      status.className = 'diplo-status';
      status.textContent = !c.alive
        ? '✝'
        : r.war
          ? '⚔ war'
          : r.treaty !== 'none'
            ? r.treaty
            : '—';
      row.append(dot, name, status);
      const bar = document.createElement('span');
      bar.className = 'op-bar';
      const fill = document.createElement('span');
      fill.style.width = `${Math.abs(r.opinion) / 2}%`;
      fill.style.background = r.opinion >= 0 ? '#7aa05a' : '#a05040';
      fill.style.marginLeft = r.opinion >= 0 ? '50%' : `${50 - Math.abs(r.opinion) / 2}%`;
      bar.appendChild(fill);
      row.appendChild(bar);
      if (r.observedAt > sim.time - 120) {
        const eye = document.createElement('span');
        eye.className = 'diplo-eye';
        eye.textContent = '👁';
        row.appendChild(eye);
      }
      row.addEventListener('click', () => {
        this.selected = c.id;
        this.render(true);
      });
      this.listEl.appendChild(row);
    }

    // offers
    this.offersEl.textContent = '';
    for (const o of sim.offers) {
      if (o.to !== me.id) continue;
      const from = sim.colonies[o.from]!;
      const card = document.createElement('div');
      card.className = 'offer-card';
      const label = document.createElement('span');
      label.textContent =
        o.kind === 'peace'
          ? `${SPECIES[from.species]!.name} offers peace`
          : o.kind === 'tribute'
            ? `${SPECIES[from.species]!.name} pays ${Math.round(o.amount)} food for protection`
            : `${SPECIES[from.species]!.name} offers a pact`;
      const yes = document.createElement('button');
      yes.textContent = 'Accept';
      yes.addEventListener('click', () => {
        sim.acceptOffer(o.id);
        this.render(true);
      });
      const no = document.createElement('button');
      no.textContent = 'Refuse';
      no.addEventListener('click', () => {
        const idx = sim.offers.findIndex((x) => x.id === o.id);
        if (idx >= 0) sim.offers.splice(idx, 1);
        rel(sim, o.from, me.id).opinion -= 2;
        this.render(true);
      });
      card.append(label, yes, no);
      this.offersEl.appendChild(card);
    }

    // ---- centre: selected colony
    const t = sim.colonies[this.selected];
    this.centerEl.textContent = '';
    if (t === undefined) return;
    const r = rel(sim, me.id, t.id);
    const head = document.createElement('div');
    head.className = 'diplo-head';
    const hname = document.createElement('strong');
    hname.textContent = `${SPECIES[t.species]!.name} colony`;
    const hop = document.createElement('span');
    hop.textContent = ` opinion ${Math.round(r.opinion)} · trust ${r.trust.toFixed(2)} · fear ${r.fear.toFixed(2)}`;
    if (r.debt > 0.5) {
      const debt = document.createElement('span');
      debt.className = 'diplo-debt';
      debt.textContent = ` · oathbreaker debt ${Math.round(r.debt)}`;
      head.append(hname, hop, debt);
    } else head.append(hname, hop);
    this.centerEl.appendChild(head);

    const tabs = document.createElement('div');
    tabs.className = 'diplo-tabs';
    for (const tab of ['diplo', 'spy'] as const) {
      const b = document.createElement('button');
      b.textContent = tab === 'diplo' ? 'Treaties' : 'Espionage';
      b.className = this.tab === tab ? 'on' : '';
      b.addEventListener('click', () => {
        this.tab = tab;
        this.render(true);
      });
      tabs.appendChild(b);
    }
    this.centerEl.appendChild(tabs);

    if (this.tab === 'diplo') {
      const log = document.createElement('div');
      log.className = 'diplo-log';
      for (const line of r.log) {
        const p = document.createElement('div');
        p.textContent = line;
        log.appendChild(p);
      }
      if (r.log.length === 0) log.textContent = 'No shared history yet — trade or tribute builds ties.';
      this.centerEl.appendChild(log);

      const cards = document.createElement('div');
      cards.className = 'diplo-cards';
      const act = (label: string, hint: string, fn: () => void) => {
        const b = document.createElement('button');
        b.className = 'diplo-card';
        const s = document.createElement('strong');
        s.textContent = label;
        const e = document.createElement('em');
        e.textContent = hint;
        b.append(s, e);
        b.addEventListener('click', () => {
          fn();
          this.render(true);
        });
        cards.appendChild(b);
      };
      act('Non-aggression', 'Accepted if opinion > −10', () => {
        const res = propose(sim, me.id, t.id, 'nap');
        this.toast(res.reason);
        if (res.accepted) rel(sim, me.id, t.id).treaty = 'nap';
      });
      act('Trade', 'Accepted if opinion > +10', () => {
        const res = propose(sim, me.id, t.id, 'trade');
        this.toast(res.reason);
        if (res.accepted) rel(sim, me.id, t.id).treaty = 'trade';
      });
      act('Alliance', 'Accepted if opinion > +25', () => {
        const res = propose(sim, me.id, t.id, 'alliance');
        this.toast(res.reason);
        if (res.accepted) rel(sim, me.id, t.id).treaty = 'alliance';
      });
      const price = Math.round(10 + t.soldiers * 2);
      const tlabel = document.createElement('div');
      tlabel.className = 'diplo-slider-label';
      tlabel.textContent = `Tribute offered: ${this.tribute} food — they charge ~${price}; paid tribute buys 2 min of peace.`;
      this.centerEl.appendChild(tlabel);
      act(
        `Tribute ${this.tribute} food`,
        `They charge ~${price} food`,
        () => {
          const res = propose(sim, me.id, t.id, 'tribute', this.tribute);
          this.toast(res.reason);
        },
      );
      const slider = document.createElement('input');
      slider.type = 'range';
      slider.min = '5';
      slider.max = '100';
      slider.step = '5';
      slider.value = String(this.tribute);
      slider.className = 'diplo-slider';
      slider.addEventListener('input', () => {
        this.tribute = Number(slider.value);
        this.render();
      });
      this.centerEl.appendChild(slider);
      act('Joint war', 'Needs opinion > +20 and a shared enemy', () => {
        const res = propose(sim, me.id, t.id, 'joint');
        this.toast(res.reason);
      });
      act('Hostage larvae', 'Costs 5 brood; raises their trust', () => {
        const res = propose(sim, me.id, t.id, 'hostage');
        this.toast(res.reason);
      });
      if (r.war) {
        act('Offer peace', 'They accept when tired or fond of you', () => {
          const res = propose(sim, me.id, t.id, 'peace');
          this.toast(res.reason);
        });
      } else {
        act('Declare war', r.treaty !== 'none' ? 'BETRAYAL: breaks the treaty, debt + reputation' : 'Starts the war', () => {
          sim.declareWar(me, t.id);
        });
      }
      this.centerEl.appendChild(cards);
    } else {
      const cards = document.createElement('div');
      cards.className = 'diplo-cards';
      for (const m of MISSIONS) {
        const b = document.createElement('button');
        b.className = 'diplo-card';
        const s = document.createElement('strong');
        s.textContent = m.label;
        const e = document.createElement('em');
        const stats = missionStats(r, m.id);
        e.textContent = `${m.cost} · ${Math.round(stats.success * 100)}% success · ${Math.round(stats.detect * 100)}% caught${r.spyCooldown > 0 ? ` · cooldown ${Math.ceil(r.spyCooldown)}s` : ''}`;
        b.append(s, e);
        b.addEventListener('click', () => {
          const res = espionage(sim, me.id, t.id, m.id);
          this.toast(res.reason);
          this.render(true);
        });
        cards.appendChild(b);
      }
      this.centerEl.appendChild(cards);
    }

    // ---- right: intel
    this.intelEl.textContent = '';
    const ih = document.createElement('strong');
    ih.textContent = 'Intel';
    this.intelEl.appendChild(ih);
    if (r.observedAt < 0) {
      const p = document.createElement('div');
      p.textContent = 'No eyes on them yet. Send an observer.';
      this.intelEl.appendChild(p);
    } else {
      const stale = Math.round(sim.time - r.observedAt);
      const lines = [
        `food ~${Math.round(r.observedFood)} ±${Math.round(r.observedFood * r.obsError)}`,
        `soldiers ~${Math.round(r.observedSoldiers)} ±4`,
        `stale by ${stale}s`,
        `counter-intel ${r.counterIntel}`,
      ];
      for (const line of lines) {
        const p = document.createElement('div');
        p.textContent = line;
        this.intelEl.appendChild(p);
      }
    }
  }

  private lastToast = '';
  private toast(text: string): void {
    if (text === this.lastToast) return;
    this.lastToast = text;
    const t = document.createElement('div');
    t.className = 'diplo-toast';
    t.textContent = text;
    this.el.appendChild(t);
    setTimeout(() => t.remove(), 3000);
    setTimeout(() => {
      this.lastToast = '';
    }, 300);
  }
}

export type { Relation };