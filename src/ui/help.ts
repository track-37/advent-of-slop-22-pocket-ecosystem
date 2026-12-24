// Day 22 help menu + first-run tutorial (round 7).
// Help per research/day22-ui.md §8d: one sentence per zone, full hotkey table,
// diplomacy/espionage summaries, scrapbook, options. Tutorial: nine
// single-sentence spotlight callouts, persisted/skippable/re-runnable.

import { SCRAPS, readScrapbook } from './story';
import { clearSave, hasSave } from '../sim/save';
import type { Simulation } from '../sim/sim';

const TOUR_KEY = 'pocket-tour-done-v1';

export function tourDone(): boolean {
  try {
    return localStorage.getItem(TOUR_KEY) === '1';
  } catch {
    return false;
  }
}

function markTourDone(): void {
  try {
    localStorage.setItem(TOUR_KEY, '1');
  } catch {
    /* ignore */
  }
}

interface Step {
  sel?: string;
  rect?: { x: number; y: number; w: number; h: number }; // viewport fractions
  text: string;
}

const STEPS: Step[] = [
  { sel: '.topbar', text: 'The top bar is your colony at a glance: food and its rate, brood, population, queen.' },
  { sel: '.strip', text: 'These five chips are the other colonies — click one to open diplomacy on it.' },
  { sel: '.command', text: 'The command card trains workers and soldiers and opens the brood tree.' },
  { sel: '.seatmap', text: 'The seat map is the professor’s graph paper: jars, food piles and every ant.' },
  { rect: { x: 0.3, y: 0.35, w: 0.4, h: 0.25 }, text: 'The jars are homes; the shelf between them is the battlefield.' },
  { rect: { x: 0.15, y: 0.55, w: 0.7, h: 0.15 }, text: 'Drag a box on the shelf to select ants; right-click to command them.' },
  { sel: '.diplo-panel', text: 'Diplomacy is half the war: treaties, tribute and hostages beat armies that never come.' },
  { rect: { x: 0.4, y: 0.5, w: 0.2, h: 0.1 }, text: 'Paper scraps on the shelf hold the professor’s notes — click one to read.' },
  { sel: '.topbar', text: 'The shelf autosaves; Space pauses when you need to think.' },
];

export class HelpPanel {
  private el: HTMLElement;
  private bodyEl: HTMLElement;
  private tab = 'basics';

  constructor(root: HTMLElement, private sim: Simulation) {
    this.el = document.createElement('div');
    this.el.className = 'diplo-panel help-panel';
    this.el.style.display = 'none';
    root.appendChild(this.el);
    const tabs = document.createElement('div');
    tabs.className = 'diplo-tabs';
    for (const t of ['basics', 'controls', 'diplomacy', 'espionage', 'story', 'options']) {
      const b = document.createElement('button');
      b.textContent = t[0]!.toUpperCase() + t.slice(1);
      b.addEventListener('click', () => {
        this.tab = t;
        this.render();
      });
      tabs.appendChild(b);
    }
    this.el.appendChild(tabs);
    this.bodyEl = document.createElement('div');
    this.bodyEl.className = 'help-body';
    this.el.appendChild(this.bodyEl);
    const close = document.createElement('button');
    close.className = 'diplo-close';
    close.textContent = '×';
    close.addEventListener('click', () => this.close());
    this.el.appendChild(close);
  }

  open(): void {
    this.el.style.display = '';
    this.render();
  }

  close(): void {
    this.el.style.display = 'none';
  }

  get isOpen(): boolean {
    return this.el.style.display !== 'none';
  }

  toggle(): void {
    if (this.isOpen) this.close();
    else this.open();
  }

  private render(): void {
    const me = this.sim.colonies[this.sim.playerColony ?? 0];
    this.bodyEl.textContent = '';
    for (const b of this.el.querySelectorAll('.diplo-tabs button')) {
      b.classList.toggle('on', b.textContent?.toLowerCase() === this.tab);
    }
    const p = (text: string) => {
      const d = document.createElement('p');
      d.textContent = text;
      this.bodyEl.appendChild(d);
    };
    if (this.tab === 'basics') {
      p('Top bar: food, brood, population, queen, speed.');
      p('Brood = eggs, larvae and pupae maturing into workers and soldiers.');
      p('Doctrine: Grow breeds fast with few soldiers; War arms 40% of brood; Hoard keeps full larders.');
      p('Right-click food to assign workers there until the source empties; right-click shelf to move them.');
      p('Colony strip: the five colonies and their standing with you.');
      p('Colony strip: the five colonies and their standing with you.');
      p('Command card: train castes, set doctrine, open the brood tree.');
      p('Seat map: the whole shelf on graph paper.');
      p('Shelf: jars are homes; the open board is where wars happen.');
      p('Scraps: the professor’s paper trail — click to read, soft-paused.');
      const replay = document.createElement('button');
      replay.className = 'diplo-card';
      replay.textContent = 'Replay tour';
      replay.addEventListener('click', () => {
        this.close();
        startTour(this.sim);
      });
      this.bodyEl.appendChild(replay);
    } else if (this.tab === 'controls') {
      const table: [string, string][] = [
        ['Left drag', 'box-select ants'],
        ['Left click', 'deselect / read a scrap'],
        ['Right click', 'command selected soldiers'],
        ['Right drag / middle drag', 'orbit / pan the camera'],
        ['Wheel', 'zoom'],
        ['Q / W', 'train worker / soldier'],
        ['T', 'brood tree (research)'],
        ['O', 'diplomacy panel'],
        ['U', 'this help'],
        ['F', 'retreat army'],
        ['Space', 'pause'],
        ['Home', 'recenter on your colony'],
        ['1-4', 'speed 0.5x-4x'],
      ];
      for (const [k, v] of table) {
        const row = document.createElement('div');
        row.className = 'help-row';
        const a = document.createElement('strong');
        a.textContent = k;
        const b = document.createElement('span');
        b.textContent = v;
        row.append(a, b);
        this.bodyEl.appendChild(row);
      }
    } else if (this.tab === 'diplomacy') {
      p('Every colony holds an opinion of you, shaped by trade, tribute, joint wars — and betrayals.');
      p('Betrayal is priced: opinion crashes, debt blocks treaties, and everyone remembers longer than you like.');
      p('The strongest colony attracts coalitions: win too big and the shelf will gang up on you.');
    } else if (this.tab === 'espionage') {
      p('Observe shows their stores and armies with error bars until the intel goes stale.');
      p('Sow discord and forge trails move opinions; poison queen ends colonies slowly and loudly.');
      p('Caught spies crash opinion and can start wars; their counter-intel makes the next attempt worse.');
    } else if (this.tab === 'story') {
      const read = readScrapbook();
      const unread = SCRAPS.length - read.length;
      p(`Scrapbook: ${read.length} of ${SCRAPS.length} scraps read${unread > 0 ? ` — ${unread} still on the shelf` : ''}.`);
      for (const s of SCRAPS) {
        if (!read.includes(s.id)) continue;
        const h = document.createElement('h3');
        h.textContent = s.title;
        const b = document.createElement('p');
        b.textContent = s.body;
        this.bodyEl.append(h, b);
      }
    } else {
      p('The shelf autosaves every ten seconds to this browser.');
      const wipe = document.createElement('button');
      wipe.className = 'diplo-card';
      wipe.textContent = hasSave() ? 'Wipe the save' : 'No save stored';
      wipe.addEventListener('click', () => {
        clearSave();
        wipe.textContent = 'Wiped. Reload for a fresh shelf.';
      });
      this.bodyEl.appendChild(wipe);
      if (me === undefined) p('No colony chosen yet.');
    }
  }
}

/** Nine single-sentence spotlight callouts; skip/next persisted. */
export function startTour(sim: Simulation): void {
  void sim;
  markTourDone();
  let i = 0;
  const spot = document.createElement('div');
  spot.className = 'tour-spot';
  const card = document.createElement('div');
  card.className = 'tour-card';
  const text = document.createElement('p');
  const next = document.createElement('button');
  next.textContent = 'Next';
  const skip = document.createElement('button');
  skip.textContent = 'Skip';
  const btns = document.createElement('div');
  btns.append(next, skip);
  card.append(text, btns);
  document.body.append(spot, card);

  const finish = () => {
    spot.remove();
    card.remove();
    window.removeEventListener('keydown', onKey);
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape') finish();
  };
  window.addEventListener('keydown', onKey);

  const show = () => {
    const step = STEPS[i];
    if (step === undefined) {
      finish();
      return;
    }
    text.textContent = step.text;
    next.textContent = i === STEPS.length - 1 ? 'Done' : 'Next';
    let rect: DOMRect | null = null;
    if (step.sel !== undefined) {
      const el = document.querySelector(step.sel);
      if (el !== null) rect = el.getBoundingClientRect();
    }
    if (rect === null && step.rect !== undefined) {
      rect = new DOMRect(
        step.rect.x * window.innerWidth,
        step.rect.y * window.innerHeight,
        step.rect.w * window.innerWidth,
        step.rect.h * window.innerHeight,
      );
    }
    if (rect === null) rect = new DOMRect(window.innerWidth / 2 - 100, window.innerHeight / 2 - 60, 200, 120);
    spot.style.left = `${rect.x - 6}px`;
    spot.style.top = `${rect.y - 6}px`;
    spot.style.width = `${rect.width + 12}px`;
    spot.style.height = `${rect.height + 12}px`;
    card.style.left = `${Math.min(window.innerWidth - 340, Math.max(10, rect.x))}px`;
    card.style.top = `${Math.min(window.innerHeight - 120, rect.y + rect.height + 14)}px`;
  };
  next.addEventListener('click', () => {
    i++;
    show();
  });
  skip.addEventListener('click', finish);
  show();
}