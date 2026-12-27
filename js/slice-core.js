// 胖胖切西瓜的规则：抛水果、判断划没划到、算分。画面和声音在 slice.js
import { clamp } from './util.js';

export const H = 640; // 场地高度固定，宽度跟着屏幕变
const G = 640;

export const FRUITS = {
  melon: { name: '西瓜', r: 50, pts: 10, juice: '#E8413F', weight: 40 },
  orange: { name: '橘子', r: 33, pts: 10, juice: '#F6921E', weight: 14 },
  peach: { name: '桃子', r: 35, pts: 10, juice: '#F58E8A', weight: 14 },
  kiwi: { name: '猕猴桃', r: 30, pts: 15, juice: '#8DBB3A', weight: 12 },
  lemon: { name: '柠檬', r: 28, pts: 20, juice: '#F2D338', weight: 10 },
  dragon: { name: '火龙果', r: 38, pts: 15, juice: '#D9307F', weight: 10 },
  gold: { name: '黄金西瓜', r: 56, pts: 5, juice: '#F2B21B', weight: 0 },
  ice: { name: '冰镇西瓜', r: 48, pts: 10, juice: '#6CC4E8', weight: 0 },
};
const COMMON = Object.entries(FRUITS).filter(([, f]) => f.weight);
const SUM = COMMON.reduce((s, [, f]) => s + f.weight, 0);

export const MODES = {
  classic: { name: '经典', desc: '三颗心。漏掉水果或碰到胖胖都会少一颗。', lives: 3 },
  rush: { name: '一分钟抢瓜', desc: '60 秒，漏了不扣，碰到胖胖扣 30 分。', limit: 60 },
  zen: { name: '夏日发呆', desc: '90 秒，没有胖胖来捣乱，只管切。', limit: 90 },
};

export const GOLD_HITS = 10;
const HEART_EVERY = 500;

// 点到线段的距离
export function segDist(px, py, ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  const len = dx * dx + dy * dy;
  const t = len ? clamp(((px - ax) * dx + (py - ay) * dy) / len, 0, 1) : 0;
  return Math.hypot(px - ax - t * dx, py - ay - t * dy);
}

export class Slice {
  constructor(mode = 'classic', width = 420, rng = Math.random) {
    const m = MODES[mode];
    Object.assign(this, { mode, w: width, rng });
    this.things = [];
    this.pending = [];
    this.score = 0;
    this.lives = m.lives || 0;
    this.left = m.limit || 0;
    this.time = 0;
    this.wait = 0.5;
    this.slow = 0;
    this.stun = 0;
    this.swipe = { n: 0, t: 0, x: 0, y: 0 };
    this.stats = { cut: 0, melon: 0, maxCombo: 0, cats: 0, missed: 0 };
    this.nextHeart = HEART_EVERY;
    this.over = false;
    this.events = [];
    this.id = 0;
  }

  emit(t, data = {}) {
    this.events.push({ t, ...data });
  }

  takeEvents() {
    const e = this.events;
    this.events = [];
    return e;
  }

  get hard() {
    return clamp(this.time / 80, 0, 1);
  }

  pickFruit() {
    let n = this.rng() * SUM;
    for (const [k, f] of COMMON) if ((n -= f.weight) < 0) return k;
    return 'melon';
  }

  toss(type) {
    const r = type === 'cat' ? 46 : FRUITS[type].r;
    const x = r + 20 + this.rng() * (this.w - 2 * r - 40);
    const peak = H * (0.14 + this.rng() * 0.3);
    const vy = -Math.sqrt(2 * G * (H + r - peak));
    const air = (-2 * vy) / G;
    // 往场地里面飘，落点不会跑出两边
    const to = clamp(this.w / 2 + (this.rng() - 0.5) * this.w * 0.9, r, this.w - r);
    this.things.push({ id: ++this.id, type, r, x, y: H + r, vx: (to - x) / air, vy, rot: this.rng() * 6.28, vr: (this.rng() - 0.5) * (type === 'cat' ? 1.2 : 4), hits: 0, cool: 0 });
    this.emit('toss', { type });
  }

  wave() {
    const n = 1 + Math.floor(this.rng() * (1.6 + this.hard * 3.4 + (this.mode === 'classic' ? 0 : 1.2)));
    const list = Array.from({ length: n }, () => this.pickFruit());
    if (this.time > 12 && this.rng() < 0.07) list.push('gold');
    if (this.time > 8 && this.rng() < 0.08) list.push('ice');
    if (this.mode !== 'zen' && this.time > 7 && this.rng() < 0.22 + this.hard * 0.28) {
      list.push('cat');
      if (this.hard > 0.7 && this.rng() < 0.3) list.push('cat');
    }
    const gap = this.rng() < 0.5 ? 0.06 : 0.24;
    list.sort(() => this.rng() - 0.5).forEach((type, i) => this.pending.push({ type, t: i * gap }));
    this.wait = list.length * gap + 1.5 - this.hard * 0.75 + this.rng() * 0.5;
  }

  // 手指从 (ax,ay) 划到 (bx,by)
  cut(ax, ay, bx, by) {
    if (this.over || this.stun > 0) return [];
    const got = [];
    for (const o of this.things) {
      if (o.cool > 0 || o.gone) continue;
      const cat = o.type === 'cat';
      if (segDist(o.x, o.y, ax, ay, bx, by) > o.r * (cat ? 0.62 : 0.92)) continue;
      const ang = Math.atan2(by - ay, bx - ax);
      if (cat) {
        if (o.angry) continue;
        o.angry = true;
        o.vy = Math.min(o.vy, -220);
        this.stats.cats++;
        this.endCombo();
        this.stun = 0.45;
        if (this.mode === 'classic') this.hurt(o.x, o.y);
        else this.score = Math.max(0, this.score - 30);
        this.emit('cat', { x: o.x, y: o.y });
        break;
      }
      got.push(o);
      const f = FRUITS[o.type];
      if (o.type === 'gold') {
        o.hits++;
        o.cool = 0.09;
        o.vy = Math.min(o.vy * 0.4, -60);
        o.vx *= 0.7;
        this.add(f.pts);
        if (o.hits < GOLD_HITS) {
          this.emit('chip', { x: o.x, y: o.y, ang, o, hits: o.hits });
          continue;
        }
        this.add(50);
      } else this.add(f.pts);
      o.gone = true;
      this.stats.cut++;
      if (o.type === 'melon' || o.type === 'gold' || o.type === 'ice') this.stats.melon++;
      if (o.type === 'ice') this.slow = 4;
      const s = this.swipe;
      s.n++;
      s.t = 0.24;
      s.x = o.x;
      s.y = o.y;
      this.emit('cut', { o, ang, n: s.n, pts: o.type === 'gold' ? 50 : f.pts });
    }
    this.things = this.things.filter((o) => !o.gone);
    return got;
  }

  add(n) {
    this.score += n;
    if (this.mode !== 'classic') return;
    while (this.score >= this.nextHeart) {
      this.nextHeart += HEART_EVERY;
      if (this.lives < MODES.classic.lives) {
        this.lives++;
        this.emit('heart');
      }
    }
  }

  endCombo() {
    const s = this.swipe;
    if (s.n >= 3) {
      const pts = s.n * 10;
      this.add(pts);
      this.emit('combo', { n: s.n, pts, x: s.x, y: s.y });
    }
    this.stats.maxCombo = Math.max(this.stats.maxCombo, s.n);
    s.n = 0;
    s.t = 0;
  }

  hurt(x, y) {
    this.lives--;
    this.emit('hurt', { x, y });
    if (this.lives <= 0) this.finish();
  }

  finish() {
    if (this.over) return;
    this.over = true;
    this.endCombo();
    this.emit('over');
  }

  tick(real) {
    if (this.over) return;
    const dt = this.slow > 0 ? real * 0.42 : real;
    this.slow = Math.max(0, this.slow - real);
    this.stun = Math.max(0, this.stun - real);
    this.time += dt;
    if (this.swipe.n && (this.swipe.t -= real) <= 0) this.endCombo();
    if (MODES[this.mode].limit) {
      this.left -= real;
      if (this.left <= 0) {
        this.left = 0;
        this.finish();
        return;
      }
    }
    this.wait -= dt;
    if (this.wait <= 0) this.wave();
    this.pending = this.pending.filter((p) => {
      p.t -= dt;
      if (p.t > 0) return true;
      this.toss(p.type);
      return false;
    });
    for (const o of this.things) {
      o.cool = Math.max(0, o.cool - real);
      o.vy += G * dt;
      o.x += o.vx * dt;
      o.y += o.vy * dt;
      o.rot += o.vr * dt;
      if (o.vy > 0 && o.y > H + o.r + 10) {
        o.gone = true;
        // 黄金和冰镇是送的，漏了不算
        if (o.type !== 'cat' && o.type !== 'gold' && o.type !== 'ice') {
          this.stats.missed++;
          if (this.mode === 'classic' && !this.over) this.hurt(clamp(o.x, 30, this.w - 30), H - 30);
        }
      }
    }
    this.things = this.things.filter((o) => !o.gone);
  }

  resize(w) {
    const k = w / this.w;
    this.w = w;
    for (const o of this.things) {
      o.x *= k;
      o.vx *= k;
    }
  }
}
