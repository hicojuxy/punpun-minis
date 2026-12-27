// 胖胖扫雷的规则：被窝里藏着睡觉的胖胖，别把他踩醒
import { rngFrom } from './util.js';

export const LEVELS = {
  small: { name: '小窝', w: 8, h: 10, cats: 10, desc: '8×10，藏了 10 只，热热身。' },
  mid: { name: '客厅', w: 10, h: 16, cats: 28, desc: '10×16，藏了 28 只，刚刚好。' },
  big: { name: '整间屋子', w: 16, h: 30, cats: 99, desc: '480 格藏了 99 只，要坐下来慢慢玩。' },
  daily: { name: '每日一窝', w: 10, h: 14, cats: 24, desc: '每天一张新图，同一天大家都一样。' },
};

export class Mines {
  constructor(w, h, cats, rng = Math.random) {
    Object.assign(this, { w, h, cats, rng });
    this.size = w * h;
    this.cat = new Uint8Array(this.size);
    this.num = new Uint8Array(this.size);
    this.open = new Uint8Array(this.size);
    this.flag = new Uint8Array(this.size);
    this.near = Array.from({ length: this.size }, (_, i) => {
      const x = i % w;
      const y = (i / w) | 0;
      const out = [];
      for (let b = y - 1; b <= y + 1; b++) for (let a = x - 1; a <= x + 1; a++) if (a >= 0 && b >= 0 && a < w && b < h && (a !== x || b !== y)) out.push(b * w + a);
      return out;
    });
    this.state = 'ready';
    this.time = 0;
    this.hints = 0;
    this.woke = -1;
    this.noGuess = false;
  }

  get flags() {
    return this.flag.reduce((a, b) => a + b, 0);
  }

  count() {
    for (let i = 0; i < this.size; i++) this.num[i] = this.near[i].reduce((s, j) => s + this.cat[j], 0);
  }

  // 摆猫。起手格和周围一圈一定是空的；然后让推理器从头走一遍，
  // 走不通就把卡住的地方的猫挪走再试，直到全程不用猜
  place(start, budget = 1200) {
    const safe = new Set([start, ...this.near[start]]);
    const spots = [];
    for (let i = 0; i < this.size; i++) if (!safe.has(i)) spots.push(i);
    const t0 = Date.now();
    const pick = (list) => list[Math.floor(this.rng() * list.length)];
    this.noGuess = false;
    while (!this.noGuess) {
      this.cat.fill(0);
      for (let n = 0; n < this.cats; ) {
        const i = pick(spots);
        if (!this.cat[i]) {
          this.cat[i] = 1;
          n++;
        }
      }
      this.count();
      for (let tries = 0; tries < 80; tries++) {
        const r = this.solve(start);
        if (r.done) {
          this.noGuess = true;
          break;
        }
        const edge = r.stuck.filter((i) => this.cat[i]);
        const free = spots.filter((i) => !this.cat[i] && !r.open[i] && !r.stuck.includes(i));
        const blank = free.length ? free : spots.filter((i) => !this.cat[i] && r.open[i]);
        if (!edge.length || !blank.length) break;
        this.cat[pick(edge)] = 0;
        this.cat[pick(blank)] = 1;
        this.count();
      }
      if (Date.now() - t0 > budget) break;
    }
    return this.noGuess;
  }

  // 只用看得见的数字往下推。返回确定安全的格子和确定有猫的格子
  deduce(open) {
    const cats = new Set();
    const safe = new Set();
    let grew = true;
    while (grew && !safe.size) {
      grew = false;
      const rules = [];
      for (let i = 0; i < this.size; i++) {
        if (!open[i]) continue;
        const u = [];
        let left = this.num[i];
        for (const j of this.near[i]) {
          if (open[j]) continue;
          if (cats.has(j)) left--;
          else u.push(j);
        }
        if (!u.length) continue;
        if (left === 0) u.forEach((j) => safe.add(j));
        else if (left === u.length) {
          u.forEach((j) => cats.add(j));
          grew = true;
        } else rules.push({ i, u, left });
      }
      if (safe.size || grew) continue;
      // 两条线索互相包含时，差出来的那几格也能定
      const at = new Map(rules.map((r) => [r.i, r]));
      for (const a of rules) {
        const ax = a.i % this.w;
        const ay = (a.i / this.w) | 0;
        for (let dy = -2; dy <= 2; dy++) {
          for (let dx = -2; dx <= 2; dx++) {
            if ((!dx && !dy) || ax + dx < 0 || ax + dx >= this.w) continue;
            const b = at.get((ay + dy) * this.w + ax + dx);
            if (!b || b.u.length <= a.u.length || !a.u.every((j) => b.u.includes(j))) continue;
            const rest = b.u.filter((j) => !a.u.includes(j));
            const n = b.left - a.left;
            if (n === 0) rest.forEach((j) => safe.add(j));
            else if (n === rest.length) {
              for (const j of rest) {
                if (!cats.has(j)) {
                  cats.add(j);
                  grew = true;
                }
              }
            }
          }
        }
      }
      if (safe.size || grew) continue;
      // 最后看总数：猫全找齐了，剩下的都安全
      if (cats.size === this.cats) {
        for (let i = 0; i < this.size; i++) if (!open[i] && !cats.has(i)) safe.add(i);
      }
    }
    return { safe, cats };
  }

  solve(start) {
    const open = new Uint8Array(this.size);
    let left = this.size - this.cats;
    const spread = (i) => {
      const st = [i];
      while (st.length) {
        const j = st.pop();
        if (open[j]) continue;
        open[j] = 1;
        left--;
        if (!this.num[j]) st.push(...this.near[j]);
      }
    };
    spread(start);
    while (left > 0) {
      const { safe } = this.deduce(open);
      if (!safe.size) break;
      safe.forEach(spread);
    }
    const stuck = [];
    if (left > 0) for (let i = 0; i < this.size; i++) if (!open[i] && this.near[i].some((j) => open[j])) stuck.push(i);
    return { done: left === 0, open, stuck };
  }

  begin(start) {
    this.place(start);
    this.state = 'playing';
  }

  // 掀被子。返回这一下翻开的格子
  reveal(i) {
    if (this.state === 'ready') this.begin(i);
    if (this.state !== 'playing' || this.open[i] || this.flag[i]) return [];
    if (this.cat[i]) {
      this.state = 'lost';
      this.woke = i;
      return [i];
    }
    const out = [];
    const st = [i];
    while (st.length) {
      const j = st.pop();
      if (this.open[j] || this.flag[j]) continue;
      this.open[j] = 1;
      out.push(j);
      if (!this.num[j]) st.push(...this.near[j]);
    }
    let shut = 0;
    for (let k = 0; k < this.size; k++) if (!this.open[k]) shut++;
    if (shut === this.cats) {
      this.state = 'won';
      for (let k = 0; k < this.size; k++) this.flag[k] = this.cat[k];
    }
    return out;
  }

  // 点数字：周围鱼干数对上了，就把剩下的一起掀开
  chord(i) {
    if (this.state !== 'playing' || !this.open[i] || !this.num[i]) return [];
    const flags = this.near[i].filter((j) => this.flag[j]).length;
    if (flags !== this.num[i]) return [];
    const out = [];
    for (const j of this.near[i]) {
      out.push(...this.reveal(j));
      if (this.state !== 'playing') break;
    }
    return out;
  }

  toggleFlag(i) {
    if (this.state === 'won' || this.state === 'lost' || this.open[i]) return false;
    this.flag[i] ^= 1;
    return true;
  }

  // 提示：优先给能推出来的那一格，插错的鱼干顺手拔掉
  hint() {
    if (this.state !== 'playing') return -1;
    const { safe } = this.deduce(this.open);
    let list = [...safe].filter((i) => !this.cat[i]);
    if (!list.length) for (let i = 0; i < this.size; i++) if (!this.open[i] && !this.cat[i]) list.push(i);
    const i = list[0];
    this.flag[i] = 0;
    this.hints++;
    this.reveal(i);
    return i;
  }

  // 每日一窝：日期定图，起手格也定好并直接掀开
  static daily(key) {
    const { w, h, cats } = LEVELS.daily;
    const m = new Mines(w, h, cats, rngFrom(`daily-${key}`));
    const start = Math.floor(h / 2) * w + Math.floor(w / 2);
    m.place(start, Infinity);
    m.state = 'playing';
    m.reveal(start);
    return m;
  }

  save() {
    if (this.state !== 'playing') return null;
    const s = (a) => Array.from(a).join('');
    return { w: this.w, h: this.h, cats: this.cats, cat: s(this.cat), open: s(this.open), flag: s(this.flag), time: this.time, hints: this.hints, noGuess: this.noGuess };
  }

  static restore(d) {
    try {
      const n = d.w * d.h;
      if (![d.cat, d.open, d.flag].every((s) => typeof s === 'string' && s.length === n && /^[01]+$/.test(s))) return null;
      if (d.cat.split('1').length - 1 !== d.cats || !Number.isFinite(d.time)) return null;
      const m = new Mines(d.w, d.h, d.cats);
      for (const k of ['cat', 'open', 'flag']) m[k] = Uint8Array.from(d[k], Number);
      if (m.cat.some((c, i) => c && m.open[i])) return null;
      m.count();
      Object.assign(m, { state: 'playing', time: d.time, hints: d.hints | 0, noGuess: !!d.noGuess });
      return m;
    } catch (_) {
      return null;
    }
  }
}
