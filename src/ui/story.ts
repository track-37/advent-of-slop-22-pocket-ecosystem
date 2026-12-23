// Day 22 story scraps (round 7): the professor's paper trail, Portal-graffiti
// style (research/day22-ui.md §5). World meshes are scribbled paper; the
// readable text lives in the reader overlay, which soft-pauses the sim.

import * as THREE from 'three';

export interface Scrap {
  id: string;
  title: string;
  body: string;
  x: number;
  z: number;
}

export const SCRAPS: Scrap[] = [
  {
    id: 'label1',
    title: 'Faded jar label',
    body: 'FORMICARIUM №1 — Camponotus. Gentle excavators. Do not house near the fire ants. (The fire ants were already in the jar. I chose not to see it.)',
    x: -0.58,
    z: 0.16,
  },
  {
    id: 'note1',
    title: "Professor's note, March",
    body: 'The science fair was in March. Five jars, five colonies, one shelf. My daughter picked the bullet ants because they hurt the most. I have not won a prize since.',
    x: -0.29,
    z: -0.16,
  },
  {
    id: 'scrap1',
    title: 'Torn scrap',
    body: 'The sugar ran out first. Now they fight over the crumbs under the lamp, and the lamp is the only sun any of them will ever see.',
    x: 0.12,
    z: -0.17,
  },
  {
    id: 'note2',
    title: "Professor's note, June",
    body: 'The cracked jar is not an accident. I watched them widen it for a week, one grain at a time. They are not escaping. They are commuting.',
    x: 0.0,
    z: 0.17,
  },
  {
    id: 'lab1',
    title: 'Lab notebook, page 44',
    body: 'Colony odor: each jar smells like itself to its own ants, and like nothing at all to everyone else. Cross the smell and you cross a border. War is a smell dispute with mandibles.',
    x: 0.3,
    z: -0.16,
  },
  {
    id: 'scrap2',
    title: 'Torn scrap',
    body: 'The fallen jar: the lid popped on its own one night. Nobody opened it. Nobody. I have decided not to think about what that means for the others.',
    x: 0.45,
    z: 0.16,
  },
  {
    id: 'note3',
    title: "Professor's note, August",
    body: 'I put the dead spider on the shelf for the leafcutters. It was for everybody. It was for everybody and now four colonies have a claim to it and none of them will listen.',
    x: -0.15,
    z: -0.17,
  },
  {
    id: 'final',
    title: 'Last page, unreadable date',
    body: 'If you are reading this the shelf is quiet and the jars are empty. Feed them once more. It costs nothing and it means everything. — P.',
    x: 0.62,
    z: -0.15,
  },
];

const BOOK_KEY = 'pocket-scrapbook-v1';

export function readScrapbook(): string[] {
  try {
    const raw = localStorage.getItem(BOOK_KEY);
    if (raw === null) return [];
    return JSON.parse(raw) as string[];
  } catch {
    return [];
  }
}

export function markRead(id: string): void {
  try {
    const set = new Set(readScrapbook());
    set.add(id);
    localStorage.setItem(BOOK_KEY, JSON.stringify([...set]));
  } catch {
    /* ignore */
  }
}

function scrapTexture(seed: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 96;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#e4dcc6';
  ctx.fillRect(0, 0, 128, 96);
  // age stains
  ctx.fillStyle = 'rgba(150,130,90,0.25)';
  for (let i = 0; i < 5; i++) {
    const x = ((seed * 37 + i * 61) % 128);
    const y = ((seed * 53 + i * 29) % 96);
    ctx.beginPath();
    ctx.arc(x, y, 6 + (i % 3) * 4, 0, Math.PI * 2);
    ctx.fill();
  }
  // scribbled handwriting lines
  ctx.strokeStyle = 'rgba(60,50,40,0.75)';
  ctx.lineWidth = 1.4;
  for (let line = 0; line < 6; line++) {
    const y = 14 + line * 13;
    ctx.beginPath();
    ctx.moveTo(10, y);
    for (let x = 10; x < 118; x += 6) {
      const w = Math.sin(x * 0.7 + seed + line) * 2.2;
      ctx.lineTo(x, y + w);
    }
    ctx.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Flat paper scraps lying on the shelf boards; clickable. */
export function buildScrapMeshes(scene: THREE.Scene): THREE.Mesh[] {
  const meshes: THREE.Mesh[] = [];
  SCRAPS.forEach((s, i) => {
    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(0.055, 0.042),
      new THREE.MeshStandardMaterial({ map: scrapTexture(i + 1), roughness: 0.95 }),
    );
    mesh.rotation.x = -Math.PI / 2;
    mesh.rotation.z = (i * 1.7) % 1.2 - 0.6;
    mesh.position.set(s.x, 0.0012, s.z);
    mesh.userData.scrapId = s.id;
    scene.add(mesh);
    meshes.push(mesh);
  });
  return meshes;
}

export class ScrapReader {
  private el: HTMLElement;
  private openId: string | null = null;

  constructor(root: HTMLElement) {
    this.el = document.createElement('div');
    this.el.className = 'scrap-overlay';
    this.el.style.display = 'none';
    const card = document.createElement('div');
    card.className = 'scrap-card';
    const h = document.createElement('h2');
    const p = document.createElement('p');
    card.append(h, p);
    this.el.appendChild(card);
    this.el.addEventListener('click', () => this.close());
    root.appendChild(this.el);
  }

  get isOpen(): boolean {
    return this.openId !== null;
  }

  open(id: string): void {
    const scrap = SCRAPS.find((s) => s.id === id);
    if (scrap === undefined) return;
    this.openId = id;
    const card = this.el.querySelector('.scrap-card');
    if (card !== null) {
      const h = card.querySelector('h2');
      const p = card.querySelector('p');
      if (h !== null) h.textContent = scrap.title;
      if (p !== null) p.textContent = scrap.body;
    }
    this.el.style.display = '';
  }

  close(): void {
    this.openId = null;
    this.el.style.display = 'none';
  }
}