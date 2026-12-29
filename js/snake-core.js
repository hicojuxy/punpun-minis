// 贪吃长胖胖的规则：纯逻辑与数据，不依赖 DOM 或 Canvas，可在 Node 中直接测试
import { clamp } from './util.js';

export const COLS = 15;
export const ROWS = 17;

export const GOLD_EVERY = 5;
export const MINT_OFFSET = 3;
export const BONUS_TIME = 10;
export const MINT_DURATION = 6;

export const DIRS = {
  up: { dx: 0, dy: -1 },
  down: { dx: 0, dy: 1 },
  left: { dx: -1, dy: 0 },
  right: { dx: 1, dy: 0 },
};

export const MODES = {
  classic: { name: '经典抢鱼干', desc: '吃掉小鱼干越长越长，节奏循序渐进，撞墙或咬到自己就停下。', bonus: 0, wrap: false },
  box: { name: '纸箱迷宫', desc: '地毯上摆着对称纸箱，绕过纸箱抢零食每口都有额外加分。', bonus: 5, wrap: false },
  zen: { name: '午后散步', desc: '走到毯子边会从对面钻出来，悠闲散步不怕撞墙。', bonus: 0, wrap: true },
};

// 15×17 对称纸箱布局：留出宽敞走廊与中央安全出生带（y = 8），没有任何死胡同
const BOX_WALLS = [
  [2, 2], [3, 2], [2, 3],
  [12, 2], [11, 2], [12, 3],
  [2, 14], [3, 14], [2, 13],
  [12, 14], [11, 14], [12, 13],
  [6, 5], [7, 5], [8, 5],
  [6, 11], [7, 11], [8, 11],
];

export function wallsFor(mode) {
  return mode === 'box' ? BOX_WALLS.map(([x, y]) => ({ x, y })) : [];
}

const keyOf = (x, y) => y * COLS + x;
const isCardinal = (dx, dy) => Number.isInteger(dx) && Number.isInteger(dy) && Math.abs(dx) + Math.abs(dy) === 1;

function adjacent(a, b, wrap) {
  const dx = Math.abs(a.x - b.x);
  const dy = Math.abs(a.y - b.y);
  if (wrap) {
    const wx = Math.min(dx, COLS - dx);
    const wy = Math.min(dy, ROWS - dy);
    return wx + wy === 1;
  }
  return dx + dy === 1;
}

export class Snake {
  constructor(mode = 'classic', rng = Math.random) {
    this.mode = MODES[mode] ? mode : 'classic';
    this.rng = rng;
    this.wallList = wallsFor(this.mode);
    this.wallSet = new Set(this.wallList.map((w) => keyOf(w.x, w.y)));

    // 出生在客厅地毯正中走廊，朝右舒展 3 节身体
    this.body = [
      { x: 7, y: 8 },
      { x: 6, y: 8 },
      { x: 5, y: 8 },
    ];
    this.prevBody = this.body.map((p) => ({ x: p.x, y: p.y }));
    this.dir = { dx: 1, dy: 0 };
    this.turnQueue = [];

    this.score = 0;
    this.fishEaten = 0;
    this.grow = 0;
    this.mintTime = 0;
    this.time = 0;
    this.acc = 0;

    this.food = null;
    this.bonus = null;
    this.over = false;
    this.won = false;
    this.events = [];

    this.spawnFood();
  }

  emit(t, data = {}) {
    this.events.push({ t, ...data });
  }

  takeEvents() {
    const list = this.events;
    this.events = [];
    return list;
  }

  isWall(x, y) {
    return this.wallSet.has(keyOf(x, y));
  }

  // 平缓好上手的步进间隔：0.19s 轻快起步，随鱼干数柔和提速，满速保底 0.105s 触屏滑动从容可控
  get stepTime() {
    if (this.mode === 'zen') {
      return 0.14 + 0.06 * Math.pow(0.965, this.fishEaten);
    }
    return 0.105 + 0.085 * Math.pow(0.95, this.fishEaten);
  }

  get progress() {
    return this.over ? 1 : clamp(this.acc / this.stepTime, 0, 1);
  }

  // 两步转向输入队列：快速连按「上 -> 左」不会误判成 180 度原地回头撞脖子
  queueDir(dx, dy) {
    if (this.over || !isCardinal(dx, dy)) return false;
    if (this.turnQueue.length >= 2) return false;
    const ref = this.turnQueue.length ? this.turnQueue[this.turnQueue.length - 1] : this.dir;
    if (dx === ref.dx && dy === ref.dy) return false;
    if (dx === -ref.dx && dy === -ref.dy) return false;
    this.turnQueue.push({ dx, dy });
    this.emit('turn', { dx, dy });
    return true;
  }

  queueName(name) {
    const d = DIRS[name];
    return d ? this.queueDir(d.dx, d.dy) : false;
  }

  emptyCells(includeBonus = true) {
    const taken = new Set(this.wallSet);
    for (const p of this.body) taken.add(keyOf(p.x, p.y));
    if (this.food) taken.add(keyOf(this.food.x, this.food.y));
    if (includeBonus && this.bonus) taken.add(keyOf(this.bonus.x, this.bonus.y));
    const free = [];
    for (let y = 0; y < ROWS; y++) {
      for (let x = 0; x < COLS; x++) {
        if (!taken.has(keyOf(x, y))) free.push({ x, y });
      }
    }
    return free;
  }

  spawnFood() {
    const free = this.emptyCells(true);
    if (!free.length) {
      this.food = null;
      if (!this.bonus) {
        this.won = true;
        this.over = true;
        this.emit('win');
      }
      return false;
    }
    const pick = free[Math.floor(this.rng() * free.length)];
    this.food = { x: pick.x, y: pick.y };
    return true;
  }

  spawnBonus(type) {
    // 生成新限时奖励时若场上没有空位则跳过
    const free = this.emptyCells(false);
    if (!free.length) return false;
    const pick = free[Math.floor(this.rng() * free.length)];
    this.bonus = { type, x: pick.x, y: pick.y, t: BONUS_TIME, total: BONUS_TIME };
    this.emit('bonus', { type, x: pick.x, y: pick.y });
    return true;
  }

  // 障碍碰撞时微醺护盾自动挑一个最通畅的侧向安全方向偏转弹开
  bounceDir() {
    const head = this.body[0];
    const { dx, dy } = this.dir;
    const candidates = [
      { dx: -dy || 0, dy: dx || 0 },
      { dx: dy || 0, dy: -dx || 0 },
    ];
    const bodySet = new Set(this.body.map((p) => keyOf(p.x, p.y)));
    let best = null;
    let bestScore = -1;

    for (const c of candidates) {
      let nx = head.x + c.dx;
      let ny = head.y + c.dy;
      if (MODES[this.mode].wrap) {
        nx = (nx + COLS) % COLS;
        ny = (ny + ROWS) % ROWS;
      } else if (nx < 0 || nx >= COLS || ny < 0 || ny >= ROWS) {
        continue;
      }
      if (this.isWall(nx, ny)) continue;
      let score = bodySet.has(keyOf(nx, ny)) ? 1 : 10;
      // 往前多看两格，优先弹向更开阔的一侧
      for (let step = 2; step <= 3; step++) {
        const fx = head.x + c.dx * step;
        const fy = head.y + c.dy * step;
        if (fx >= 0 && fx < COLS && fy >= 0 && fy < ROWS && !this.isWall(fx, fy) && !bodySet.has(keyOf(fx, fy))) {
          score += 2;
        }
      }
      if (score > bestScore) {
        bestScore = score;
        best = c;
      }
    }
    return best;
  }

  step() {
    if (this.over) return false;
    this.prevBody = this.body.map((p) => ({ x: p.x, y: p.y }));
    if (this.turnQueue.length) {
      this.dir = this.turnQueue.shift();
    }

    const head = this.body[0];
    let nx = head.x + this.dir.dx;
    let ny = head.y + this.dir.dy;
    let hitWall = false;

    if (MODES[this.mode].wrap) {
      nx = (nx + COLS) % COLS;
      ny = (ny + ROWS) % ROWS;
    } else if (nx < 0 || nx >= COLS || ny < 0 || ny >= ROWS) {
      hitWall = true;
    }
    if (!hitWall && this.isWall(nx, ny)) {
      hitWall = true;
    }

    if (hitWall) {
      if (this.mintTime > 0) {
        this.mintTime = 0;
        this.turnQueue = [];
        const deflected = this.bounceDir();
        if (deflected) {
          this.dir = deflected;
        } else if (this.body.length >= 2) {
          // 极端死胡同下直接掉头脱困
          this.body.reverse();
          this.prevBody = this.body.map((p) => ({ x: p.x, y: p.y }));
          const h0 = this.body[0];
          const h1 = this.body[1];
          let rdx = h0.x - h1.x;
          let rdy = h0.y - h1.y;
          if (Math.abs(rdx) > 1) rdx = -Math.sign(rdx);
          if (Math.abs(rdy) > 1) rdy = -Math.sign(rdy);
          this.dir = isCardinal(rdx, rdy) ? { dx: rdx || 0, dy: rdy || 0 } : { dx: -this.dir.dx || 0, dy: -this.dir.dy || 0 };
        }
        this.emit('shield', { kind: 'wall', x: head.x, y: head.y });
        return true;
      }
      this.over = true;
      this.emit('crash', { reason: 'wall', x: head.x, y: head.y });
      this.emit('over');
      return false;
    }

    const eatFish = !!(this.food && this.food.x === nx && this.food.y === ny);
    const eatBonus = !!(this.bonus && this.bonus.x === nx && this.bonus.y === ny) ? this.bonus.type : '';
    const willGrow = this.grow > 0 || eatFish || eatBonus === 'gold';

    // 不增长时尾巴这一拍会腾出格子，追着自己尾巴转圈不算咬到自己
    const checkLen = willGrow ? this.body.length : this.body.length - 1;
    let hitSelf = false;
    for (let i = 0; i < checkLen; i++) {
      if (this.body[i].x === nx && this.body[i].y === ny) {
        hitSelf = true;
        break;
      }
    }

    if (hitSelf) {
      if (this.mintTime > 0) {
        this.mintTime = 0;
        this.emit('shield', { kind: 'self', x: nx, y: ny });
      } else {
        this.over = true;
        this.emit('crash', { reason: 'self', x: nx, y: ny });
        this.emit('over');
        return false;
      }
    }

    this.body.unshift({ x: nx, y: ny });
    if (eatFish || eatBonus === 'gold') {
      this.grow++;
    }

    if (this.grow > 0) {
      this.grow--;
      const tail = this.prevBody[this.prevBody.length - 1];
      this.prevBody.push({ x: tail.x, y: tail.y });
    } else {
      this.body.pop();
    }

    const extra = MODES[this.mode].bonus;
    if (eatFish) {
      const pts = 10 + extra;
      this.score += pts;
      this.fishEaten++;
      this.emit('eat', { kind: 'fish', pts, x: nx, y: ny, len: this.body.length });
      this.spawnFood();
      if (!this.over) {
        if (this.fishEaten % GOLD_EVERY === 0) {
          this.spawnBonus('gold');
        } else if (this.fishEaten % GOLD_EVERY === MINT_OFFSET && !this.bonus && this.mintTime <= 0) {
          this.spawnBonus('mint');
        }
      }
    }

    if (eatBonus) {
      this.bonus = null;
      if (eatBonus === 'gold') {
        const pts = 35 + extra;
        this.score += pts;
        this.emit('eat', { kind: 'gold', pts, x: nx, y: ny, len: this.body.length });
      } else if (eatBonus === 'mint') {
        const pts = 20 + extra;
        this.score += pts;
        this.mintTime = MINT_DURATION;
        this.emit('eat', { kind: 'mint', pts, x: nx, y: ny, len: this.body.length });
      }
      if (!this.food && !this.over) this.spawnFood();
    }

    return true;
  }

  tick(dt) {
    if (this.over || dt <= 0) return;
    this.time += dt;
    if (this.mintTime > 0) {
      this.mintTime = Math.max(0, this.mintTime - dt);
    }
    if (this.bonus) {
      this.bonus.t -= dt;
      if (this.bonus.t <= 0) {
        const expired = this.bonus;
        this.bonus = null;
        this.emit('expire', { type: expired.type, x: expired.x, y: expired.y });
      }
    }
    this.acc += dt;
    while (!this.over && this.acc >= this.stepTime) {
      this.acc -= this.stepTime;
      this.step();
    }
    if (this.over) this.acc = 0;
  }

  save() {
    if (this.over) return null;
    return {
      mode: this.mode,
      body: this.body.map((p) => [p.x, p.y]),
      dir: [this.dir.dx, this.dir.dy],
      turnQueue: this.turnQueue.map((d) => [d.dx, d.dy]),
      food: this.food ? [this.food.x, this.food.y] : null,
      bonus: this.bonus ? { type: this.bonus.type, x: this.bonus.x, y: this.bonus.y, t: this.bonus.t, total: this.bonus.total } : null,
      score: this.score,
      fishEaten: this.fishEaten,
      grow: this.grow,
      mintTime: this.mintTime,
      time: this.time,
      acc: this.acc,
    };
  }

  static restore(d, rng = Math.random) {
    try {
      if (!d || typeof d !== 'object' || !MODES[d.mode]) return null;
      const g = new Snake(d.mode, rng);
      const wrap = MODES[d.mode].wrap;

      if (!Array.isArray(d.body) || d.body.length < 3 || d.body.length > COLS * ROWS) return null;
      const body = d.body.map((seg) => {
        if (!Array.isArray(seg) || seg.length !== 2) throw 0;
        const [x, y] = seg;
        if (!Number.isInteger(x) || !Number.isInteger(y) || x < 0 || x >= COLS || y < 0 || y >= ROWS) throw 0;
        if (g.isWall(x, y)) throw 0;
        return { x, y };
      });
      for (let i = 0; i < body.length - 1; i++) {
        if (!adjacent(body[i], body[i + 1], wrap)) return null;
      }

      if (!Array.isArray(d.dir) || d.dir.length !== 2 || !isCardinal(d.dir[0], d.dir[1])) return null;
      const dir = { dx: d.dir[0], dy: d.dir[1] };

      if (!Array.isArray(d.turnQueue) || d.turnQueue.length > 2) return null;
      const turnQueue = d.turnQueue.map((q) => {
        if (!Array.isArray(q) || q.length !== 2 || !isCardinal(q[0], q[1])) throw 0;
        return { dx: q[0], dy: q[1] };
      });

      const bodyKeys = new Set(body.map((p) => keyOf(p.x, p.y)));
      let food = null;
      if (d.food !== null) {
        if (!Array.isArray(d.food) || d.food.length !== 2) return null;
        const [fx, fy] = d.food;
        if (!Number.isInteger(fx) || !Number.isInteger(fy) || fx < 0 || fx >= COLS || fy < 0 || fy >= ROWS) return null;
        if (g.isWall(fx, fy) || bodyKeys.has(keyOf(fx, fy))) return null;
        food = { x: fx, y: fy };
      }

      let bonus = null;
      if (d.bonus !== null && d.bonus !== undefined) {
        const b = d.bonus;
        if (typeof b !== 'object' || (b.type !== 'gold' && b.type !== 'mint')) return null;
        if (!Number.isInteger(b.x) || !Number.isInteger(b.y) || b.x < 0 || b.x >= COLS || b.y < 0 || b.y >= ROWS) return null;
        if (g.isWall(b.x, b.y) || bodyKeys.has(keyOf(b.x, b.y))) return null;
        if (food && food.x === b.x && food.y === b.y) return null;
        if (!Number.isFinite(b.t) || !Number.isFinite(b.total) || b.t <= 0 || b.total <= 0 || b.t > b.total) return null;
        bonus = { type: b.type, x: b.x, y: b.y, t: b.t, total: b.total };
      }

      for (const k of ['score', 'fishEaten', 'grow']) {
        if (!Number.isInteger(d[k]) || d[k] < 0) return null;
      }
      for (const k of ['mintTime', 'time', 'acc']) {
        if (!Number.isFinite(d[k]) || d[k] < 0) return null;
      }
      if (d.mintTime > MINT_DURATION + 0.01) return null;

      g.body = body;
      g.prevBody = body.map((p) => ({ x: p.x, y: p.y }));
      g.dir = dir;
      g.turnQueue = turnQueue;
      g.food = food;
      g.bonus = bonus;
      g.score = d.score;
      g.fishEaten = d.fishEaten;
      g.grow = d.grow;
      g.mintTime = d.mintTime;
      g.time = d.time;
      g.acc = Math.min(d.acc, g.stepTime);
      g.events = [];
      return g;
    } catch (_) {
      return null;
    }
  }
}
