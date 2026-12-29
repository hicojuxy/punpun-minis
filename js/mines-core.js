// 胖胖扫雷的规则：被窝里藏着睡觉的胖胖，别把他踩醒
import { rngFrom } from './util.js';

export const LEVELS = {
  small: { name: '小窝', w: 8, h: 10, cats: 10, desc: '8×10，藏了 10 只，热热身。' },
  mid: { name: '客厅', w: 10, h: 16, cats: 28, desc: '10×16，藏了 28 只，刚刚好。' },
  big: { name: '整间屋子', w: 18, h: 32, cats: 99, desc: '18×32，576 格藏了 99 只。' },
  attic: { name: '黑漆漆的阁楼', w: 16, h: 30, cats: 115, brain: 60, desc: '480 格挤了 115 只，要把两条线索对着看。' },
  tower: { name: '整栋楼', w: 24, h: 40, cats: 205, brain: 80, desc: '960 格藏了 205 只，最大也最费脑子。' },
  daily: { name: '每日一窝', w: 10, h: 14, cats: 24, desc: '每天一张新图，同一天大家都一样。' },
};

// 每个格子只记录覆盖它的区域，放猫时就能检查密度，不必反复扫整张图。
function placementLimits(w, h, near) {
  const zones = [];
  const byCell = near.map(() => []);
  function add(cells, max) {
    const zone = { count: 0, max };
    zones.push(zone);
    for (const i of cells) byCell[i].push(zone);
  }

  // 以每格为中心，四角 2×2 最多两只，边上 2×3 最多四只，内部 3×3 最多五只。
  // 这样连角落也一定挨着能翻开的格子。
  near.forEach((cells, i) => add([i, ...cells], cells.length === 3 ? 2 : cells.length === 5 ? 4 : 5));

  // 不铺满小方块，不排成四连墙，也不把一大片猫集中在同一区域。
  for (const [width, height, max] of [[2, 2, 3], [1, 4, 3], [4, 1, 3], [5, 5, 9]]) {
    for (let y = 0; y <= h - height; y++) {
      for (let x = 0; x <= w - width; x++) {
        const cells = [];
        for (let b = y; b < y + height; b++) {
          for (let a = x; a < x + width; a++) cells.push(b * w + a);
        }
        add(cells, max);
      }
    }
  }
  return { zones, byCell };
}

export class Mines {
  // brain 是想要的费脑子程度：至少要对照这么多次线索才推得完，0 表示不挑
  constructor(w, h, cats, rng = Math.random, brain = 0) {
    Object.assign(this, { w, h, cats, rng, brain });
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

  // 起手和周围一圈留空。先按密度上限随机摆，再只凭相邻数字验算。
  place(start, attempts = 48) {
    const safe = new Set([start, ...this.near[start]]);
    const spots = [];
    for (let i = 0; i < this.size; i++) if (!safe.has(i)) spots.push(i);
    const { zones, byCell } = placementLimits(this.w, this.h, this.near);
    // 起手至少给九格线索，最多翻开一半安全格，大图最多九十格。
    const maxOpening = Math.min(90, Math.floor((this.size - this.cats) / 2));
    const repairs = this.cats > LEVELS.big.cats ? 48 : 8;
    const goodStart = (r) => this.size < LEVELS.small.w * LEVELS.small.h || (r.opening >= 9 && r.opening <= maxOpening);

    // 初摆、调整、加难共用同一套上限，任何一步都不能封角或堆雷。
    const fits = (i) => !this.cat[i] && byCell[i].every((zone) => zone.count < zone.max);
    const set = (i, value) => {
      const delta = value - this.cat[i];
      this.cat[i] = value;
      for (const zone of byCell[i]) zone.count += delta;
      for (const j of this.near[i]) this.num[j] += delta;
    };
    const swap = (a, b) => {
      set(a, 0);
      set(b, 1);
    };
    const generate = (rng, limit) => {
      if (spots.length < this.cats) return false;
      const pick = (list) => list[Math.floor(rng() * list.length)];
      for (let attempt = 0; attempt < limit; attempt++) {
        this.cat.fill(0);
        this.num.fill(0);
        for (const zone of zones) zone.count = 0;
        let left = this.cats;
        for (let draws = 0; left && draws < spots.length * 2; draws++) {
          const i = pick(spots);
          if (!fits(i)) continue;
          set(i, 1);
          left--;
        }
        if (left) continue;
        let r = this.solve(start, false);
        // 卡住时只往已经推开的空地挪，避开未探索区。没有进展就重新摆。
        for (let k = 0; !r.done && k < repairs; k++) {
          const edge = r.stuck.filter((i) => this.cat[i]);
          const free = spots.filter((i) => r.open[i]);
          if (!edge.length || !free.length) break;
          const a = pick(edge);
          const b = pick(free);
          if (!fits(b)) continue;
          swap(a, b);
          const next = this.solve(start, false);
          if (next.shut <= r.shut) r = next;
          else swap(b, a);
        }
        if (!r.done || !goodStart(r)) continue;

        // 阁楼和整栋楼尽量多留需要对照两条数字的步骤。
        for (let k = 0; r.leaps < this.brain && k < 4000; k++) {
          const a = pick(spots);
          const b = pick(spots);
          if (!this.cat[a] || !fits(b)) continue;
          swap(a, b);
          const next = this.solve(start, false);
          if (next.done && goodStart(next) && next.leaps >= r.leaps) r = next;
          else swap(b, a);
        }
        return true;
      }
      return false;
    };

    // 备用种子按起手格固定，仍然要通过相同的检查，不能减猫或交出需要猜的图。
    this.noGuess = generate(this.rng, attempts) ||
      generate(rngFrom(`reserve-${this.w}-${this.h}-${this.cats}-${start}`), 128);
    if (!this.noGuess) {
      this.cat.fill(0);
      this.num.fill(0);
    }
    return this.noGuess;
  }

  // 只用看得见的数字往下推。返回确定安全的格子和确定有猫的格子
  deduce(open, useTotal = true) {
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
      if (useTotal && cats.size === this.cats) {
        for (let i = 0; i < this.size; i++) if (!open[i] && !cats.has(i)) safe.add(i);
      }
    }
    return { safe, cats };
  }

  // 从起手格一路推到底，用的规则和 deduce 一样，但只重看刚变过的数字，造大图时才等得起
  solve(start, useTotal = true) {
    const { w, size, near, num } = this;
    const UNKNOWN = 0;
    const OPEN = 1;
    const CAT = 2;
    const known = new Uint8Array(size);
    const left = Int16Array.from(num); // 数字旁边还没认出来的猫
    const wait = Uint8Array.from(near, (n) => n.length); // 数字旁边还没定的格子
    const queued = new Uint8Array(size);
    const queue = [];
    const later = []; // 单看一个数字定不下来的，等简单的都推完再两两对照
    let leaps = 0; // 对照成功的次数，用来估一张图有多费脑子
    let shut = size - this.cats;
    let found = 0;
    const push = (i) => {
      if (known[i] === OPEN && num[i] && !queued[i]) {
        queued[i] = 1;
        queue.push(i);
      }
    };
    const settle = (j) => {
      for (const k of near[j]) {
        wait[k]--;
        push(k);
      }
    };
    const open = (i) => {
      const st = [i];
      while (st.length) {
        const j = st.pop();
        if (known[j]) continue;
        known[j] = OPEN;
        shut--;
        settle(j);
        push(j);
        if (!num[j]) st.push(...near[j]);
      }
    };
    const mark = (j) => {
      if (known[j]) return;
      known[j] = CAT;
      found++;
      for (const k of near[j]) left[k]--;
      settle(j);
    };
    const touches = (i, j) => Math.abs((i % w) - (j % w)) <= 1 && Math.abs(((i / w) | 0) - ((j / w) | 0)) <= 1;
    // a 剩下的格子全在 b 旁边时，b 多出来的那几格也能定
    const compare = (a, b) => {
      if (wait[b] <= wait[a]) return false;
      for (const j of near[a]) if (!known[j] && !touches(j, b)) return false;
      const n = left[b] - left[a];
      if (n !== 0 && n !== wait[b] - wait[a]) return false;
      for (const j of near[b].filter((k) => !known[k] && !touches(k, a))) (n ? mark : open)(j);
      return true;
    };
    open(start);
    const opening = this.size - this.cats - shut;
    while (shut > 0) {
      if (queue.length) {
        const i = queue.pop();
        queued[i] = 0;
        if (!wait[i]) continue;
        if (left[i] && left[i] !== wait[i]) later.push(i);
        else {
          const go = left[i] ? mark : open;
          for (const j of near[i]) if (!known[j]) go(j);
        }
      } else if (later.length) {
        const i = later.pop();
        if (!wait[i]) continue;
        const x = i % w;
        const y = (i / w) | 0;
        search: for (let b = Math.max(0, y - 2); b <= y + 2 && b < this.h; b++) {
          for (let a = Math.max(0, x - 2); a <= x + 2 && a < w; a++) {
            const k = b * w + a;
            if (k === i || known[k] !== OPEN || !wait[k]) continue;
            if (compare(i, k) || compare(k, i)) {
              leaps++;
              push(i);
              push(k);
              break search;
            }
          }
        }
      } else {
        // 最后看总数：猫全找齐了，剩下的都安全
        if (!useTotal || found !== this.cats) break;
        for (let i = 0; i < size; i++) if (known[i] === UNKNOWN) open(i);
      }
    }
    const seen = Uint8Array.from(known, (v) => (v === OPEN ? 1 : 0));
    const stuck = [];
    // 平时只调整还没推出来的边界。只差一格时保留整个边界的抽取顺序，兼容每日图。
    if (shut > 0) {
      for (let i = 0; i < size; i++) {
        if (seen[i] || (shut > 1 && known[i] === CAT)) continue;
        if (near[i].some((j) => seen[j])) stuck.push(i);
      }
    }
    return { done: shut === 0, open: seen, stuck, leaps, opening, shut };
  }

  begin(start) {
    if (this.place(start)) this.state = 'playing';
  }

  // 掀被子。返回这一下翻开的格子
  reveal(i) {
    if (this.flag[i]) return [];
    if (this.state === 'ready') this.begin(i);
    if (this.state !== 'playing' || this.open[i]) return [];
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
