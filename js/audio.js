// 音效都是现场合成的，只有扫雷里被踩醒的那声喵是胖胖的真声
import { store } from './store.js';
import { MEOW } from './voice.js';

let ctx = null;
let out = null;
let voice = null; // 解码好的真猫叫
let lastTick = 0;
export let muted = !!store.get('muted', false);

function ready() {
  if (muted) return false;
  try {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      if (navigator.audioSession) navigator.audioSession.type = 'ambient';
      ctx = new AC();
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -14;
      comp.ratio.value = 6;
      out = ctx.createGain();
      out.gain.value = 0.8;
      out.connect(comp).connect(ctx.destination);
      ctx.decodeAudioData(Uint8Array.from(atob(MEOW), (c) => c.charCodeAt(0)).buffer, (b) => { voice = b; }, () => {});
    }
    if (ctx.state !== 'running') ctx.resume().catch(() => {});
    return true;
  } catch (_) {
    return false;
  }
}

// 手机浏览器要等第一次触碰才许出声
if (typeof window !== 'undefined') {
  for (const ev of ['pointerdown', 'touchend', 'keydown']) window.addEventListener(ev, () => ready(), { capture: true, passive: true });
}

function tone(from, to, dur, { type = 'triangle', vol = 0.35, at = 0 } = {}) {
  const t = ctx.currentTime + at;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(from, t);
  o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + dur);
  g.gain.setValueAtTime(0.001, t);
  g.gain.linearRampToValueAtTime(vol, t + 0.008);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g).connect(out);
  o.start(t);
  o.stop(t + dur + 0.02);
}

function noise(dur, freq, vol = 0.3, at = 0) {
  const t = ctx.currentTime + at;
  const n = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buf = ctx.createBuffer(1, n, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
  const src = ctx.createBufferSource();
  const f = ctx.createBiquadFilter();
  const g = ctx.createGain();
  src.buffer = buf;
  f.type = 'bandpass';
  f.frequency.value = freq;
  f.Q.value = 0.9;
  g.gain.value = vol;
  src.connect(f).connect(g).connect(out);
  src.start(t);
}

function meow(pitch = 1, at = 0, angry = false) {
  const t = ctx.currentTime + at;
  const o = ctx.createOscillator();
  const f = ctx.createBiquadFilter();
  const g = ctx.createGain();
  const f0 = 560 * pitch;
  const len = angry ? 0.5 : 0.32;
  o.type = 'sawtooth';
  o.frequency.setValueAtTime(f0 * 0.92, t);
  o.frequency.exponentialRampToValueAtTime(f0 * (angry ? 1.7 : 1.36), t + len * 0.3);
  o.frequency.exponentialRampToValueAtTime(f0 * 0.8, t + len);
  f.type = 'bandpass';
  f.frequency.value = 1150 * pitch;
  f.Q.value = 2.4;
  g.gain.setValueAtTime(0.001, t);
  g.gain.linearRampToValueAtTime(0.32, t + 0.045);
  g.gain.exponentialRampToValueAtTime(0.002, t + len);
  o.connect(f).connect(g).connect(out);
  o.start(t);
  o.stop(t + len + 0.02);
}

// 踩醒胖胖：放两声真的喵喵。还没解码好就先用合成的顶上
function realMeow() {
  if (!voice) {
    meow(1.15, 0, true);
    return;
  }
  const src = ctx.createBufferSource();
  const g = ctx.createGain();
  src.buffer = voice;
  g.gain.value = 0.6;
  src.connect(g).connect(out);
  src.start();
}

const SCALE = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.51, 1567.98, 1760];
const note = (i) => SCALE[Math.min(SCALE.length - 1, Math.max(0, i))];

const FX = {
  click: () => tone(620, 980, 0.08, { vol: 0.26 }),
  move: () => tone(420, 460, 0.04, { vol: 0.13 }),
  turn: () => tone(520, 720, 0.07, { vol: 0.2 }),
  drop: () => { tone(240, 110, 0.12, { vol: 0.4 }); noise(0.06, 500, 0.12); },
  land: () => tone(260, 170, 0.08, { vol: 0.24 }),
  hold: () => { tone(500, 760, 0.07, { vol: 0.22 }); tone(760, 1000, 0.07, { vol: 0.18, at: 0.06 }); },
  clear: (n = 1) => { for (let i = 0; i < n + 1; i++) tone(note(i + n - 1), note(i + n - 1), 0.26, { vol: 0.34, at: i * 0.055 }); if (n >= 4) meow(1.1, 0.2); },
  level: () => [2, 4, 5, 7].forEach((i, k) => tone(note(i), note(i), 0.22, { vol: 0.3, at: k * 0.07 })),
  squash: () => { tone(200, 60, 0.35, { vol: 0.55, type: 'sine' }); noise(0.2, 260, 0.35); meow(0.8, 0.12); },
  swish: () => noise(0.09, 2600, 0.1),
  slice: (n = 1) => { noise(0.1, 1500, 0.32); tone(note(n), note(n) * 1.3, 0.12, { vol: 0.26 }); },
  splat: () => { noise(0.16, 700, 0.35); tone(300, 120, 0.12, { vol: 0.2 }); },
  combo: (n = 3) => { for (let i = 0; i < Math.min(5, n); i++) tone(note(i + 3), note(i + 3), 0.18, { vol: 0.28, at: i * 0.05 }); },
  miss: () => tone(300, 150, 0.25, { vol: 0.26, type: 'sine' }),
  ice: () => [9, 7, 5].forEach((i, k) => tone(note(i), note(i) * 0.98, 0.4, { vol: 0.18, type: 'sine', at: k * 0.08 })),
  angry: () => { meow(1.15, 0, true); noise(0.3, 3200, 0.12, 0.1); },
  woken: () => realMeow(),
  meow: () => meow(1.12),
  open: () => tone(480, 640, 0.05, { vol: 0.16 }),
  spread: (n = 6) => { for (let i = 0; i < Math.min(6, n); i++) tone(note(i), note(i), 0.1, { vol: 0.16, at: i * 0.03 }); },
  flag: () => { tone(740, 990, 0.07, { vol: 0.22 }); },
  unflag: () => tone(700, 480, 0.07, { vol: 0.18 }),
  eat: () => { tone(560, 920, 0.08, { vol: 0.26 }); noise(0.05, 1800, 0.16); },
  bounce: () => tone(320, 560, 0.09, { type: 'sine', vol: 0.26 }),
  pop: (n = 0) => tone(note(n), note(n) * 1.42, 0.09, { type: 'sine', vol: 0.28 }),
  push: () => { noise(0.08, 420, 0.22); tone(190, 235, 0.07, { vol: 0.18 }); },
  bonk: () => { tone(430, 210, 0.09, { vol: 0.3 }); tone(680, 940, 0.06, { vol: 0.18, at: 0.03 }); },
  spring: () => tone(260, 980, 0.18, { type: 'triangle', vol: 0.32 }),
  stone: () => { noise(0.03, 2400, 0.24); tone(820, 540, 0.045, { vol: 0.25 }); },
  flipper: () => { tone(180, 430, 0.06, { vol: 0.3 }); noise(0.04, 1100, 0.15); },
  win: () => [0, 2, 3, 5, 7, 8].forEach((i, k) => tone(note(i), note(i), 0.42, { vol: 0.34, at: k * 0.08 })),
  over: () => [493.88, 440, 392, 329.63].forEach((f, k) => tone(f, f * 0.98, 0.28, { vol: 0.3, at: k * 0.13 })),
  sticker: () => [4, 6, 8].forEach((i, k) => tone(note(i), note(i), 0.22, { vol: 0.28, at: 0.25 + k * 0.06 })),
};

export function play(name, arg) {
  if (name === 'move' || name === 'swish') {
    const now = performance.now();
    if (now - lastTick < 40) return;
    lastTick = now;
  }
  if (!ready()) return;
  try {
    FX[name]?.(arg);
  } catch (_) {}
}

export function buzz(pattern) {
  if (muted) return;
  try {
    navigator.vibrate?.(pattern);
  } catch (_) {}
}

export function toggleMute() {
  muted = !muted;
  store.set('muted', muted);
  if (!muted) play('level');
  return muted;
}
