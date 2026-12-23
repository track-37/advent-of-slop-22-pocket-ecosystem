// Day 22 audio (round 8): all-synth WebAudio per research/day22-ui.md §8e.
// No samples: pre-rendered loop buffers (stridulation click trains, battle
// texture, basement ambience) + pooled one-shots, hard voice caps, compressor
// on master, context created on first gesture.

import type { Simulation } from './sim/sim';

const STRID_SECONDS = 3;
const BATTLE_SECONDS = 5;

function noiseBuffer(ctx: AudioContext, seconds: number): AudioBuffer {
  const len = Math.floor(ctx.sampleRate * seconds);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  return buf;
}

/** Click-train stridulation: noise -> bandpass -> AM by a square click train. */
function makeStridBuffer(ctx: AudioContext): AudioBuffer {
  const sr = ctx.sampleRate;
  const len = Math.floor(sr * STRID_SECONDS);
  const buf = ctx.createBuffer(1, len, sr);
  const d = buf.getChannelData(0);
  const noise = noiseBuffer(ctx, STRID_SECONDS).getChannelData(0);
  const rate = 220; // clicks per second
  const width = Math.floor(sr / rate);
  for (let i = 0; i < len; i++) {
    const phase = i % width;
    const env = phase < width * 0.35 ? 1 : 0.12; // click envelope
    const jitter = 0.7 + 0.3 * Math.sin(i * 0.001);
    d[i] = noise[i]! * env * jitter * 0.5;
  }
  return buf;
}

/** Battle texture: faster trains + snap bursts. */
function makeBattleBuffer(ctx: AudioContext): AudioBuffer {
  const sr = ctx.sampleRate;
  const len = Math.floor(sr * BATTLE_SECONDS);
  const buf = ctx.createBuffer(1, len, sr);
  const d = buf.getChannelData(0);
  const noise = noiseBuffer(ctx, BATTLE_SECONDS).getChannelData(0);
  const rate = 420;
  const width = Math.floor(sr / rate);
  for (let i = 0; i < len; i++) {
    const phase = i % width;
    const env = phase < width * 0.3 ? 1 : 0.08;
    d[i] = noise[i]! * env * 0.6;
  }
  // a few snap bursts
  for (let s = 0; s < 14; s++) {
    const at = Math.floor((s / 14) * len + (Math.random() - 0.5) * 2000);
    if (at < 0 || at >= len) continue;
    const n = Math.floor(sr * 0.02);
    for (let i = 0; i < n; i++) {
      const idx = at + i;
      if (idx >= len) break;
      d[idx] = (d[idx] ?? 0) + (Math.random() * 2 - 1) * (1 - i / n) * 0.8;
    }
  }
  return buf;
}

/** Brown-noise basement rumble with a fridge hum. */
function makeAmbBuffer(ctx: AudioContext): AudioBuffer {
  const sr = ctx.sampleRate;
  const seconds = 6;
  const len = Math.floor(sr * seconds);
  const buf = ctx.createBuffer(1, len, sr);
  const d = buf.getChannelData(0);
  let last = 0;
  for (let i = 0; i < len; i++) {
    const white = Math.random() * 2 - 1;
    last = (last + 0.02 * white) / 1.02;
    const hum = Math.sin((i / sr) * Math.PI * 2 * 120) * 0.08;
    d[i] = last * 3 + hum;
  }
  return buf;
}

export class Audio {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private stridGain: GainNode | null = null;
  private battleGain: GainNode | null = null;
  private ambGain: GainNode | null = null;
  muted = false;

  /** True once the context exists (first gesture). */
  get started(): boolean {
    return this.ctx !== null;
  }

  /** Call from a user gesture. */
  start(sim: Simulation): void {
    if (this.ctx !== null) return;
    const Ctor = window.AudioContext;
    if (Ctor === undefined) return;
    const ctx = new Ctor();
    this.ctx = ctx;
    const comp = ctx.createDynamicsCompressor();
    comp.connect(ctx.destination);
    this.master = ctx.createGain();
    this.master.gain.value = 0.8;
    this.master.connect(comp);

    const band = (freq: number, q: number) => {
      const f = ctx.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.value = freq;
      f.Q.value = q;
      return f;
    };

    // Stridulation bed: one loop, gain follows colony activity.
    const stridSrc = ctx.createBufferSource();
    stridSrc.buffer = makeStridBuffer(ctx);
    stridSrc.loop = true;
    const stridFilter = band(4200, 6);
    this.stridGain = ctx.createGain();
    this.stridGain.gain.value = 0;
    stridSrc.connect(stridFilter).connect(this.stridGain).connect(this.master);
    stridSrc.start();

    // Battle bed.
    const battleSrc = ctx.createBufferSource();
    battleSrc.buffer = makeBattleBuffer(ctx);
    battleSrc.loop = true;
    const battleFilter = band(6500, 4);
    this.battleGain = ctx.createGain();
    this.battleGain.gain.value = 0;
    battleSrc.connect(battleFilter).connect(this.battleGain).connect(this.master);
    battleSrc.start();

    // Ambience.
    const ambSrc = ctx.createBufferSource();
    ambSrc.buffer = makeAmbBuffer(ctx);
    ambSrc.loop = true;
    const ambFilter = ctx.createBiquadFilter();
    ambFilter.type = 'lowpass';
    ambFilter.frequency.value = 220;
    this.ambGain = ctx.createGain();
    this.ambGain.gain.value = 0.12;
    ambSrc.connect(ambFilter).connect(this.ambGain).connect(this.master);
    ambSrc.start();
    void sim;
  }

  toggleMute(): boolean {
    this.muted = !this.muted;
    if (this.master !== null && this.ctx !== null) {
      this.master.gain.setTargetAtTime(this.muted ? 0 : 0.8, this.ctx.currentTime, 0.05);
    }
    return this.muted;
  }

  /** Beds follow the sim: activity -> stridulation, fights -> battle bed. */
  update(sim: Simulation): void {
    if (this.ctx === null || this.stridGain === null || this.battleGain === null) return;
    const t = this.ctx.currentTime;
    const me = sim.colonies[sim.playerColony ?? 0];
    const activity = me === undefined ? 0.3 : Math.min(1, me.agents.length / 120);
    this.stridGain.gain.setTargetAtTime(this.muted ? 0 : 0.05 + activity * 0.1, t, 0.5);
    const fights = Math.min(1, sim.fightSpots.size / 3);
    this.battleGain.gain.setTargetAtTime(this.muted ? 0 : fights * 0.22, t, 0.4);
  }

  /** UI click: short bandpassed noise blip. */
  click(): void {
    const ctx = this.ctx;
    if (ctx === null || this.master === null || this.muted) return;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer(ctx, 0.02);
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = 2000;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.25, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.05);
    src.connect(f).connect(g).connect(this.master);
    src.start();
  }

  /** Two-note chime (research complete / treaty signed). */
  chime(): void {
    const ctx = this.ctx;
    if (ctx === null || this.master === null || this.muted) return;
    for (const [freq, at] of [
      [660, 0],
      [990, 0.12],
    ] as const) {
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.value = freq;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, ctx.currentTime + at);
      g.gain.exponentialRampToValueAtTime(0.18, ctx.currentTime + at + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + at + 0.5);
      o.connect(g).connect(this.master);
      o.start(ctx.currentTime + at);
      o.stop(ctx.currentTime + at + 0.6);
    }
  }

  /** Low swell for war declarations / betrayals. */
  stinger(): void {
    const ctx = this.ctx;
    if (ctx === null || this.master === null || this.muted) return;
    const o = ctx.createOscillator();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(90, ctx.currentTime);
    o.frequency.exponentialRampToValueAtTime(45, ctx.currentTime + 1.2);
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.setValueAtTime(600, ctx.currentTime);
    f.frequency.exponentialRampToValueAtTime(120, ctx.currentTime + 1.2);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.3, ctx.currentTime + 0.15);
    g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 1.4);
    o.connect(f).connect(g).connect(this.master);
    o.start();
    o.stop(ctx.currentTime + 1.5);
  }
}