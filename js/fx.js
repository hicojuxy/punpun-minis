// 飞出去的小碎片和浮起来的字，三个游戏共用
import { text, INK } from './art.js';

export class Fx {
  constructor() {
    this.bits = [];
    this.words = [];
    this.shake = 0;
  }

  burst(x, y, color, n = 10, power = 160) {
    for (let i = 0; i < n && this.bits.length < 260; i++) {
      const a = Math.random() * 6.283;
      const v = power * (0.35 + Math.random() * 0.75);
      this.bits.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - power * 0.4, r: 2 + Math.random() * 4, t: 0.5 + Math.random() * 0.4, c: Array.isArray(color) ? color[i % color.length] : color });
    }
  }

  word(str, x, y, { size = 22, color = '#fff6d6', stroke = INK, life = 1 } = {}) {
    if (this.words.length > 8) this.words.shift();
    this.words.push({ str, x, y, size, color, stroke, t: life, life });
  }

  tick(dt) {
    this.shake = Math.max(0, this.shake - dt * 2.6);
    for (const b of this.bits) {
      b.t -= dt;
      b.vy += 620 * dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
    }
    this.bits = this.bits.filter((b) => b.t > 0);
    for (const w of this.words) {
      w.t -= dt;
      w.y -= 34 * dt;
    }
    this.words = this.words.filter((w) => w.t > 0);
  }

  // 用户系统里关了动画就不晃屏
  offset(calm) {
    if (calm || !this.shake) return [0, 0];
    const k = this.shake * 9;
    return [Math.sin(this.shake * 61) * k, Math.cos(this.shake * 47) * k];
  }

  draw(g, minX = 0, maxX = 1e4) {
    for (const b of this.bits) {
      g.globalAlpha = Math.min(1, b.t * 3);
      g.fillStyle = b.c;
      g.beginPath();
      g.arc(b.x, b.y, b.r, 0, 6.283);
      g.fill();
    }
    for (const w of this.words) {
      const age = w.life - w.t;
      const size = w.size * (age < 0.12 ? 0.6 + (age / 0.12) * 0.5 : 1);
      g.globalAlpha = Math.min(1, w.t * 3);
      const half = w.str.length * w.size * 0.5;
      const x = Math.max(minX + Math.min(half, (maxX - minX) / 2), Math.min(maxX - Math.min(half, (maxX - minX) / 2), w.x));
      text(g, w.str, x, w.y, size, w.color, { stroke: w.stroke, weight: 900 });
    }
    g.globalAlpha = 1;
  }

  clear() {
    this.bits = [];
    this.words = [];
    this.shake = 0;
  }
}
