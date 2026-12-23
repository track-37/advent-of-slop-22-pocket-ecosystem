// Day 22 brood tree (round 6): the ~10-node research panel. Nodes are queued
// one at a time; cost is food, time is seconds at 1x.

import { TECH_NODES, type Simulation } from '../sim/sim';

export class TechPanel {
  private sim: Simulation;
  private el: HTMLElement;
  private gridEl: HTMLElement;
  private timer: number | null = null;

  constructor(root: HTMLElement, sim: Simulation) {
    this.sim = sim;
    this.el = document.createElement('div');
    this.el.className = 'diplo-panel tech-panel';
    this.el.style.display = 'none';
    this.el.style.gridTemplateColumns = '1fr';
    root.appendChild(this.el);
    const head = document.createElement('div');
    head.className = 'diplo-head';
    head.textContent = 'Brood tree — spend food, raise the next generation';
    this.el.appendChild(head);
    this.gridEl = document.createElement('div');
    this.gridEl.className = 'tech-grid';
    this.el.appendChild(this.gridEl);
    const close = document.createElement('button');
    close.className = 'diplo-close';
    close.textContent = '×';
    close.addEventListener('click', () => this.close());
    this.el.appendChild(close);
  }

  open(): void {
    this.el.style.display = '';
    this.render();
    if (this.timer === null) this.timer = window.setInterval(() => this.render(), 500);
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

  toggle(): void {
    if (this.isOpen) this.close();
    else this.open();
  }

  private render(): void {
    const sim = this.sim;
    const me = sim.colonies[sim.playerColony ?? 0];
    if (me === undefined) return;
    this.gridEl.textContent = '';
    for (const node of TECH_NODES) {
      const card = document.createElement('button');
      card.className = 'tech-card';
      const done = me.tech[node.id] === true;
      const researching = me.research?.id === node.id;
      if (done) card.classList.add('done');
      else if (researching) card.classList.add('ing');
      else if (me.food < node.cost || me.research !== null) card.classList.add('off');
      const s = document.createElement('strong');
      s.textContent = node.name;
      const e = document.createElement('em');
      e.textContent = done
        ? 'complete'
        : researching
          ? `${Math.ceil(me.research?.left ?? 0)}s left`
          : `${node.cost} food · ${node.time}s — ${node.desc}`;
      card.append(s, e);
      if (!done && !researching) {
        card.addEventListener('click', () => {
          sim.startResearch(me, node.id);
          this.render();
        });
      }
      this.gridEl.appendChild(card);
    }
  }
}