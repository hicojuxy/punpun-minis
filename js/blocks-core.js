// 俄罗斯胖胖块的规则。只有数据和计算，不碰画面和声音，可以直接在 Node 里测
import { shuffle } from './util.js';

export const COLS = 10;
export const ROWS = 22; // 最上面两行藏在屏幕外
export const HIDDEN = 2;
export const N = 1, E = 2, S = 4, W = 8;

// 每只长条猫的四格，第 0 格是头，第 3 格是尾巴。转动时头还是那个头
export const SHAPES = {
  I: { n: 4, cells: [[0, 1], [1, 1], [2, 1], [3, 1]] },
  J: { n: 3, cells: [[0, 0], [0, 1], [1, 1], [2, 1]] },
  L: { n: 3, cells: [[2, 0], [2, 1], [1, 1], [0, 1]] },
  O: { n: 2, cells: [[0, 0], [1, 0], [1, 1], [0, 1]] },
  S: { n: 3, cells: [[2, 0], [1, 0], [1, 1], [0, 1]] },
  T: { n: 3, cells: [[1, 0], [1, 1], [0, 1], [2, 1]] },
  Z: { n: 3, cells: [[0, 0], [1, 0], [1, 1], [2, 1]] },
};
export const KINDS = Object.keys(SHAPES);

// 贴墙转身时依次尝试的位移（x 向右，y 向上）
const KICK = {
  '01': [[0, 0], [-1, 0], [-1, 1], [0, -2], [-1, -2]],
  '10': [[0, 0], [1, 0], [1, -1], [0, 2], [1, 2]],
  '12': [[0, 0], [1, 0], [1, -1], [0, 2], [1, 2]],
  '21': [[0, 0], [-1, 0], [-1, 1], [0, -2], [-1, -2]],
  '23': [[0, 0], [1, 0], [1, 1], [0, -2], [1, -2]],
  '32': [[0, 0], [-1, 0], [-1, -1], [0, 2], [-1, 2]],
  '30': [[0, 0], [-1, 0], [-1, -1], [0, 2], [-1, 2]],
  '03': [[0, 0], [1, 0], [1, 1], [0, -2], [1, -2]],
};
const KICK_I = {
  '01': [[0, 0], [-2, 0], [1, 0], [-2, -1], [1, 2]],
  '10': [[0, 0], [2, 0], [-1, 0], [2, 1], [-1, -2]],
  '12': [[0, 0], [-1, 0], [2, 0], [-1, 2], [2, -1]],
  '21': [[0, 0], [1, 0], [-2, 0], [1, -2], [-2, 1]],
  '23': [[0, 0], [2, 0], [-1, 0], [2, 1], [-1, -2]],
  '32': [[0, 0], [-2, 0], [1, 0], [-2, -1], [1, 2]],
  '30': [[0, 0], [1, 0], [-2, 0], [1, -2], [-2, 1]],
  '03': [[0, 0], [-1, 0], [2, 0], [-1, 2], [2, -1]],
};

export function cellsOf(kind, rot) {
  const { n, cells } = SHAPES[kind];
  return cells.map(([x, y]) => {
    for (let i = 0; i < rot; i++) [x, y] = [n - 1 - y, x];
    return [x, y];
  });
}

// 四格之间谁挨着谁，用来把身体画成连着的一条
export function linksOf(cells) {
  return cells.map(([x, y]) => {
    let m = 0;
    for (const [a, b] of cells) {
      if (a === x && b === y - 1) m |= N;
      if (a === x + 1 && b === y) m |= E;
      if (a === x && b === y + 1) m |= S;
      if (a === x - 1 && b === y) m |= W;
    }
    return m;
  });
}

export const MODES = {
  classic: { name: '经典', desc: '越消越快，堆到顶就结束。', skill: true },
  sprint: { name: '四十行冲刺', desc: '消掉 40 行，比谁用时短。', goal: 40 },
  zen: { name: '慢慢堆', desc: '一直很慢，堆满了胖胖会帮你清掉一半。', skill: true },
};

const LOCK = 0.5;
const CLEAR_TIME = 0.3;
const SOFT_DELAY = 0.2;
const SOFT_INTERVAL = 0.1;
const SKILL_EVERY = 8;
export const SKILL_MAX = 2;
const emptyRow = () => Array(COLS).fill(null);

export class Blocks {
  constructor(mode = 'classic', rng = Math.random) {
    this.mode = mode;
    this.rng = rng;
    this.grid = Array.from({ length: ROWS }, emptyRow);
    this.queue = [];
    this.hold = null;
    this.canHold = true;
    this.score = 0;
    this.lines = 0;
    this.level = 1;
    this.combo = -1;
    this.b2b = false;
    this.fours = 0;
    this.time = 0;
    this.skill = MODES[mode].skill ? 1 : 0;
    this.skillAt = 0;
    this.soft = false;
    this.softDelay = false;
    this.over = false;
    this.won = false;
    this.clearing = null;
    this.events = [];
    this.active = null;
    this.spawn();
  }

  emit(t, data = {}) {
    this.events.push({ t, ...data });
  }

  takeEvents() {
    const e = this.events;
    this.events = [];
    return e;
  }

  next(n = 3) {
    while (this.queue.length < n + 1) this.queue.push(...shuffle([...KINDS], this.rng));
    return this.queue.slice(0, n);
  }

  fits(kind, rot, x, y) {
    return cellsOf(kind, rot).every(([cx, cy]) => {
      const gx = x + cx;
      const gy = y + cy;
      return gx >= 0 && gx < COLS && gy >= 0 && gy < ROWS && !this.grid[gy][gx];
    });
  }

  spawn(kind) {
    if (!kind) {
      this.next();
      kind = this.queue.shift();
    }
    const x = Math.floor((COLS - SHAPES[kind].n) / 2);
    this.active = { k: kind, r: 0, x, y: 0 };
    this.acc = 0;
    this.lockT = 0;
    this.resets = 0;
    this.low = 0;
    if (!this.fits(kind, 0, x, 0)) {
      if (this.mode === 'zen') {
        this.dropRows(Array.from({ length: 11 }, (_, i) => ROWS - 1 - i));
        this.emit('rescue');
      } else {
        this.active = null;
        this.over = true;
        this.emit('over');
        return;
      }
    }
    if (this.fits(kind, 0, x, 1)) this.active.y = 1;
  }

  get busy() {
    return this.over || !!this.clearing || !this.active;
  }

  grounded() {
    const a = this.active;
    return !!a && !this.fits(a.k, a.r, a.x, a.y + 1);
  }

  // 落地后每次成功挪动能多等一会儿，最多 15 次，免得无限拖
  touched() {
    if (this.resets < 15) {
      this.lockT = 0;
      this.resets++;
    }
  }

  move(dx) {
    if (this.busy) return false;
    const a = this.active;
    if (!this.fits(a.k, a.r, a.x + dx, a.y)) return false;
    a.x += dx;
    this.touched();
    this.emit('move');
    return true;
  }

  rotate(dir = 1) {
    if (this.busy) return false;
    const a = this.active;
    if (a.k === 'O') return false;
    const to = (a.r + (dir > 0 ? 1 : 3)) % 4;
    const table = (a.k === 'I' ? KICK_I : KICK)[`${a.r}${to}`];
    for (const [dx, dy] of table) {
      if (this.fits(a.k, to, a.x + dx, a.y - dy)) {
        a.r = to;
        a.x += dx;
        a.y -= dy;
        this.touched();
        this.emit('turn');
        return true;
      }
    }
    return false;
  }

  stepDown() {
    const a = this.active;
    if (!this.fits(a.k, a.r, a.x, a.y + 1)) return false;
    a.y++;
    if (a.y > this.low) {
      this.low = a.y;
      this.resets = 0;
    }
    this.lockT = 0;
    return true;
  }

  softStep() {
    if (this.busy || !this.stepDown()) return false;
    this.score += 1;
    this.acc = 0;
    return true;
  }

  setSoft(down) {
    if (this.soft === down) return;
    this.soft = down;
    // 普通下落已等的时间不能拿来补快落。轻点走一格，按住稍等再连落。
    this.acc = 0;
    this.softDelay = down;
    if (down) this.softStep();
  }

  ghostY() {
    const a = this.active;
    let y = a.y;
    while (this.fits(a.k, a.r, a.x, y + 1)) y++;
    return y;
  }

  hardDrop() {
    if (this.busy) return false;
    const y = this.ghostY();
    this.score += (y - this.active.y) * 2;
    this.active.y = y;
    this.emit('drop');
    this.lock();
    return true;
  }

  swapHold() {
    if (this.busy || !this.canHold) return false;
    const old = this.hold;
    this.hold = this.active.k;
    this.spawn(old || undefined);
    this.canHold = false;
    this.emit('hold');
    return true;
  }

  lock() {
    const a = this.active;
    const cells = cellsOf(a.k, a.r);
    const links = linksOf(cells);
    const placed = [];
    cells.forEach(([cx, cy], i) => {
      this.grid[a.y + cy][a.x + cx] = { k: a.k, l: links[i], p: i };
      placed.push([a.x + cx, a.y + cy]);
    });
    this.active = null;
    this.canHold = true;
    this.emit('lock', { cells: placed });
    const rows = [];
    this.grid.forEach((row, y) => row.every(Boolean) && rows.push(y));
    if (rows.length) {
      this.clearing = { rows, t: CLEAR_TIME, total: CLEAR_TIME };
      this.scoreClear(rows);
    } else {
      this.combo = -1;
      this.spawn();
    }
  }

  scoreClear(rows) {
    const n = rows.length;
    const four = n === 4;
    this.combo++;
    let pts = [0, 100, 300, 500, 800][n] * this.level;
    const chain = four && this.b2b;
    if (chain) pts = Math.floor(pts * 1.5);
    this.b2b = four;
    if (four) this.fours++;
    pts += Math.max(0, this.combo) * 50 * this.level;
    const spotless = this.grid.every((row, y) => rows.includes(y) || row.every((c) => !c));
    if (spotless) pts += 1000 * this.level;
    this.score += pts;
    this.lines += n;
    this.emit('clear', { rows, n, pts, combo: this.combo, chain, spotless });
    if (MODES[this.mode].skill) {
      this.skillAt += n;
      while (this.skillAt >= SKILL_EVERY) {
        this.skillAt -= SKILL_EVERY;
        if (this.skill < SKILL_MAX) {
          this.skill++;
          this.emit('skillup');
        }
      }
    }
    const lv = this.mode === 'classic' ? Math.min(20, Math.floor(this.lines / 10) + 1) : 1;
    if (lv > this.level) {
      this.level = lv;
      this.emit('level', { level: lv });
    }
  }

  // 拿掉几行，上面的往下落；被切断的身体不再相连
  dropRows(rows) {
    const gone = new Set(rows);
    for (const y of gone) {
      if (y > 0 && !gone.has(y - 1)) this.grid[y - 1].forEach((c) => c && (c.l &= ~S));
      if (y < ROWS - 1 && !gone.has(y + 1)) this.grid[y + 1].forEach((c) => c && (c.l &= ~N));
    }
    const keep = this.grid.filter((_, y) => !gone.has(y));
    while (keep.length < ROWS) keep.unshift(emptyRow());
    this.grid = keep;
  }

  // 胖胖一屁股坐下来，压没最底下两行
  squash() {
    if (this.busy || this.skill <= 0) return false;
    const rows = [ROWS - 1, ROWS - 2].filter((y) => this.grid[y].some(Boolean));
    if (!rows.length) return false;
    this.skill--;
    const lost = rows.map((y) => [y, this.grid[y]]);
    this.dropRows(rows);
    this.emit('squash', { lost });
    return true;
  }

  // 平缓渐进的休闲下落间隔：1 级 0.95 秒，10 级约 0.51 秒，20 级满级约 0.31 秒，循序渐进不失控
  get interval() {
    const l = this.level - 1;
    return 0.18 + 0.77 * Math.pow(0.91, l);
  }

  // 堆得越高越紧张，0 到 1
  get danger() {
    const top = this.grid.findIndex((row) => row.some(Boolean));
    return top < 0 ? 0 : Math.max(0, Math.min(1, (10 - top) / 6));
  }

  tick(dt) {
    if (this.over) return;
    this.time += dt;
    if (this.clearing) {
      this.clearing.t -= dt;
      if (this.clearing.t > 0) return;
      this.dropRows(this.clearing.rows);
      this.clearing = null;
      const goal = MODES[this.mode].goal;
      if (goal && this.lines >= goal) {
        this.over = true;
        this.won = true;
        this.emit('win');
        return;
      }
      this.spawn();
      return;
    }
    if (!this.active) return;
    let gap = this.soft ? (this.softDelay ? SOFT_DELAY : SOFT_INTERVAL) : this.interval;
    this.acc += dt;
    while (this.acc >= gap && this.active) {
      this.acc -= gap;
      if (this.softDelay) {
        this.softDelay = false;
        gap = SOFT_INTERVAL;
      }
      if (!this.stepDown()) {
        this.acc = 0;
        break;
      }
      if (this.soft) this.score += 1;
    }
    if (this.grounded()) {
      this.lockT += dt;
      if (this.lockT >= LOCK) this.lock();
    }
  }

  save() {
    if (this.over || this.clearing) return null;
    const { mode, grid, queue, hold, canHold, score, lines, level, combo, b2b, fours, time, skill, skillAt, active } = this;
    return { mode, grid: grid.map((r) => r.map((c) => (c ? [c.k, c.l, c.p] : 0))), queue, hold, canHold, score, lines, level, combo, b2b, fours, time, skill, skillAt, active };
  }

  // 存档坏了就返回 null，当没有存过
  static restore(d) {
    try {
      if (!d || !MODES[d.mode] || d.grid.length !== ROWS) return null;
      const g = new Blocks(d.mode);
      g.grid = d.grid.map((r) => {
        if (r.length !== COLS) throw 0;
        return r.map((c) => {
          if (!c) return null;
          if (!SHAPES[c[0]]) throw 0;
          return { k: c[0], l: c[1] & 15, p: c[2] & 3 };
        });
      });
      for (const k of ['score', 'lines', 'level', 'combo', 'fours', 'time', 'skill', 'skillAt']) {
        if (!Number.isFinite(d[k])) throw 0;
        g[k] = d[k];
      }
      if (!d.queue.every((k) => SHAPES[k]) || (d.hold && !SHAPES[d.hold])) throw 0;
      const a = d.active;
      if (!a || !SHAPES[a.k] || ![0, 1, 2, 3].includes(a.r) || !g.fits(a.k, a.r, a.x, a.y)) throw 0;
      Object.assign(g, { queue: [...d.queue], hold: d.hold, canHold: !!d.canHold, b2b: !!d.b2b, active: { k: a.k, r: a.r, x: a.x, y: a.y }, events: [] });
      return g;
    } catch (_) {
      return null;
    }
  }
}
