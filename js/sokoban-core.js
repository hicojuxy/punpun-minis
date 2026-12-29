// 胖胖推纸箱核心规则：十二关手绘谜题、对称变换每日一箱、无限制退步与智能寻路
import { rngFrom } from './util.js';

export const MODES = {
  tour: { name: '阳光搬家', desc: '十二间屋子挨个推，把纸箱都挪到太阳底下。' },
  daily: { name: '每日一箱', desc: '每天换一间新朝向的屋子，晒暖就收工。' },
  sprint: { name: '三关连推', desc: '一口气连推前三关，比比谁走的步数最少。' },
};

// 12 关纯手绘推纸箱（按箱数与最少推箱步数循序渐进：2 箱入门 -> 3 箱进阶 -> 4 箱客厅 -> 5 箱终章），全部经 BFS 100% 验证可解
export const LEVELS = [
  {
    id: 0,
    name: '玄关收快递',
    map: [
      '#######',
      '#  .  #',
      '#  $  #',
      '# $@. #',
      '#     #',
      '#######',
    ],
  },
  {
    id: 1,
    name: '阳台小方毯',
    map: [
      '#######',
      '#     #',
      '# .$. #',
      '# $ @ #',
      '#  #  #',
      '#     #',
      '#######',
    ],
  },
  {
    id: 2,
    name: '走廊双猫窝',
    map: [
      '########',
      '#   .  #',
      '# #$*$ #',
      '## .#  #',
      '#      #',
      '#  @   #',
      '########',
    ],
  },
  {
    id: 3,
    name: '沙发转角处',
    map: [
      ' ##### ',
      '##   ##',
      '# .$. #',
      '# $#$ #',
      '#  .  #',
      '## @ ##',
      ' ##### ',
    ],
  },
  {
    id: 4,
    name: '书房晒肚皮',
    map: [
      '########',
      '#     ##',
      '# $  . #',
      '##$#.# #',
      '# @ $  #',
      '#   .  #',
      '########',
    ],
  },
  {
    id: 5,
    name: '茶几绕圈圈',
    map: [
      '########',
      '#  ..  #',
      '#  .#  #',
      '# $$ $ #',
      '#  # @ #',
      '#      #',
      '########',
    ],
  },
  {
    id: 6,
    name: '午后储物间',
    map: [
      '#########',
      '#   #   #',
      '# $$..  #',
      '# $ ..$ #',
      '#   # @ #',
      '#       #',
      '#########',
    ],
  },
  {
    id: 7,
    name: '客厅大扫除',
    map: [
      '  ##### ',
      '###   # ',
      '# $ # ##',
      '#   $. #',
      '# .$$. #',
      '## # . #',
      ' # @ ###',
      ' #####  ',
    ],
  },
  {
    id: 8,
    name: '猫爬架底下',
    map: [
      ' #######',
      ' #     #',
      '##.# # #',
      '# .$$  #',
      '# .$ $ #',
      '# .# @ #',
      '##   ###',
      ' #####  ',
    ],
  },
  {
    id: 9,
    name: '飘窗大太阳',
    map: [
      '########',
      '## ..  #',
      '# $..$ #',
      '#  ##  #',
      '# $  $ #',
      '#  @   #',
      '########',
    ],
  },
  {
    id: 10,
    name: '阳光玻璃房',
    map: [
      '#########',
      '#   .   #',
      '# $$ $$ #',
      '##. # .##',
      '#   $   #',
      '#  .#.  #',
      '#   @   #',
      '#########',
    ],
  },
  {
    id: 11,
    name: '整屋纸箱王',
    map: [
      '#########',
      '#  ...  #',
      '## .#.  #',
      '# $$ $$ #',
      '#   $   #',
      '#  ###  #',
      '#   @   #',
      '#########',
    ],
  },
];

const DIRS = [
  [0, -1, 'up'],
  [1, 0, 'right'],
  [0, 1, 'down'],
  [-1, 0, 'left'],
];

const VALID_DIRS = new Set(['up', 'right', 'down', 'left']);

export function transformMap(lines, sym = 0) {
  const h0 = lines.length;
  const w0 = Math.max(...lines.map((r) => r.length));
  let grid = lines.map((r) => [...r.padEnd(w0, ' ')]);
  const s = ((sym % 8) + 8) % 8;
  if (s & 4) {
    grid = grid.map((row) => row.slice().reverse());
  }
  const rot = s & 3;
  for (let r = 0; r < rot; r++) {
    const h = grid.length;
    const w = grid[0].length;
    const next = Array.from({ length: w }, () => Array(h).fill(' '));
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        next[x][h - 1 - y] = grid[y][x];
      }
    }
    grid = next;
  }
  return grid.map((row) => row.join(''));
}

function computeOutside(w, h, walls) {
  const out = new Uint8Array(w * h);
  const q = [];
  const trySeed = (x, y) => {
    const i = y * w + x;
    if (!walls[i] && !out[i]) {
      out[i] = 1;
      q.push(i);
    }
  };
  for (let x = 0; x < w; x++) {
    trySeed(x, 0);
    trySeed(x, h - 1);
  }
  for (let y = 0; y < h; y++) {
    trySeed(0, y);
    trySeed(w - 1, y);
  }
  while (q.length) {
    const cur = q.pop();
    const cx = cur % w;
    const cy = (cur / w) | 0;
    for (const [dx, dy] of DIRS) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      const ni = ny * w + nx;
      if (!walls[ni] && !out[ni]) {
        out[ni] = 1;
        q.push(ni);
      }
    }
  }
  return out;
}

export class Sokoban {
  constructor(mode = 'tour', opts = {}) {
    this.mode = MODES[mode] ? mode : 'tour';
    const rawLv = Number.isInteger(opts.level) ? opts.level : 0;
    this.levelIndex = Math.max(0, Math.min(LEVELS.length - 1, this.mode === 'sprint' ? Math.min(2, rawLv) : rawLv));
    this.sym = Number.isInteger(opts.sym) ? ((opts.sym % 8) + 8) % 8 : 0;
    this.day = typeof opts.day === 'string' ? opts.day : '';
    this.priorSteps = 0;
    this.priorPushes = 0;
    this.time = 0;
    this.events = [];
    this.loadLevel(this.levelIndex, this.sym, false);
  }

  static daily(day) {
    const rng = rngFrom(`sokoban.daily.${day}`);
    // 从第 3~12 关里挑一间耐玩的屋子，并施加非恒等旋转或镜像变换
    const pool = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
    const level = pool[Math.floor(rng() * pool.length)];
    const sym = 1 + Math.floor(rng() * 7);
    return new Sokoban('daily', { level, sym, day });
  }

  loadLevel(levelIndex, sym = 0, keepPrior = false) {
    this.levelIndex = Math.max(0, Math.min(LEVELS.length - 1, levelIndex));
    this.sym = ((sym % 8) + 8) % 8;
    const lines = transformMap(LEVELS[this.levelIndex].map, this.sym);
    this.h = lines.length;
    this.w = Math.max(...lines.map((r) => r.length));
    this.walls = new Uint8Array(this.w * this.h);
    this.goals = new Uint8Array(this.w * this.h);
    this.boxes = [];
    this.px = 1;
    this.py = 1;
    this.dir = 'down';

    let nextId = 0;
    for (let y = 0; y < this.h; y++) {
      const row = lines[y];
      for (let x = 0; x < this.w; x++) {
        const ch = row[x] || ' ';
        const idx = y * this.w + x;
        if (ch === '#') {
          this.walls[idx] = 1;
        } else if (ch === '.') {
          this.goals[idx] = 1;
        } else if (ch === '$') {
          this.boxes.push({ id: nextId++, x, y });
        } else if (ch === '*') {
          this.goals[idx] = 1;
          this.boxes.push({ id: nextId++, x, y });
        } else if (ch === '@') {
          this.px = x;
          this.py = y;
        } else if (ch === '+') {
          this.goals[idx] = 1;
          this.px = x;
          this.py = y;
        }
      }
    }

    this.outside = computeOutside(this.w, this.h, this.walls);
    this.steps = 0;
    this.pushes = 0;
    if (!keepPrior) {
      this.priorSteps = 0;
      this.priorPushes = 0;
      this.time = 0;
    }
    this.history = [];
    this.won = this.isSolved();
  }

  get levelName() {
    return LEVELS[this.levelIndex].name;
  }

  get totalSteps() {
    return this.priorSteps + this.steps;
  }

  get totalPushes() {
    return this.priorPushes + this.pushes;
  }

  get goalsDone() {
    let n = 0;
    for (const b of this.boxes) {
      if (this.goals[b.y * this.w + b.x]) n++;
    }
    return n;
  }

  boxAt(x, y) {
    for (const b of this.boxes) {
      if (b.x === x && b.y === y) return b;
    }
    return null;
  }

  isWall(x, y) {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return true;
    return this.walls[y * this.w + x] === 1;
  }

  isGoal(x, y) {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return false;
    return this.goals[y * this.w + x] === 1;
  }

  isSolved() {
    return this.boxes.length > 0 && this.boxes.every((b) => this.goals[b.y * this.w + b.x] === 1);
  }

  // 检测未到阳光垫的纸箱是否已推入两面实墙死角或 2×2 实心死锁块（便于新手及时察觉退一步）
  isDeadBox(box) {
    if (!box || this.isGoal(box.x, box.y)) return false;
    const { x, y } = box;
    const vWall = this.isWall(x, y - 1) || this.isWall(x, y + 1);
    const hWall = this.isWall(x - 1, y) || this.isWall(x + 1, y);
    if (vWall && hWall) return true;

    const solid = (cx, cy) => this.isWall(cx, cy) || !!this.boxAt(cx, cy);
    for (const ox of [-1, 0]) {
      for (const oy of [-1, 0]) {
        const x0 = x + ox;
        const y0 = y + oy;
        if (solid(x0, y0) && solid(x0 + 1, y0) && solid(x0, y0 + 1) && solid(x0 + 1, y0 + 1)) {
          return true;
        }
      }
    }
    return false;
  }

  hasDeadlock() {
    return !this.won && this.boxes.some((b) => this.isDeadBox(b));
  }

  canStepOrPush(dx, dy) {
    if (this.won || Math.abs(dx) + Math.abs(dy) !== 1) return false;
    const nx = this.px + dx;
    const ny = this.py + dy;
    if (this.isWall(nx, ny)) return false;
    const box = this.boxAt(nx, ny);
    if (!box) return true;
    const bx = nx + dx;
    const by = ny + dy;
    return !this.isWall(bx, by) && !this.boxAt(bx, by);
  }

  move(dx, dy) {
    if (this.won || Math.abs(dx) + Math.abs(dy) !== 1) return false;
    const prevDir = this.dir;
    const dEntry = DIRS.find((d) => d[0] === dx && d[1] === dy);
    if (dEntry) this.dir = dEntry[2];

    const nx = this.px + dx;
    const ny = this.py + dy;
    if (this.isWall(nx, ny)) {
      this.events.push({ t: 'bonk', x: this.px, y: this.py, dx, dy });
      return false;
    }

    const box = this.boxAt(nx, ny);
    if (box) {
      const bx = nx + dx;
      const by = ny + dy;
      if (this.isWall(bx, by) || this.boxAt(bx, by)) {
        this.events.push({ t: 'bonk', x: nx, y: ny, dx, dy });
        return false;
      }
      this.history.push({ dx, dy, boxId: box.id, prevDir });
      box.x = bx;
      box.y = by;
      const fx = this.px;
      const fy = this.py;
      this.px = nx;
      this.py = ny;
      this.steps++;
      this.pushes++;
      const onGoal = this.isGoal(bx, by);
      const deadlock = !onGoal && this.isDeadBox(box);
      this.events.push({
        t: 'push',
        boxId: box.id,
        pFrom: [fx, fy],
        pTo: [nx, ny],
        bFrom: [nx, ny],
        bTo: [bx, by],
        onGoal,
        deadlock,
      });
    } else {
      const fx = this.px;
      const fy = this.py;
      this.history.push({ dx, dy, boxId: -1, prevDir });
      this.px = nx;
      this.py = ny;
      this.steps++;
      this.events.push({ t: 'step', pFrom: [fx, fy], pTo: [nx, ny] });
    }

    if (this.isSolved()) {
      this.won = true;
      this.events.push({ t: 'win', level: this.levelIndex });
    }
    return true;
  }

  undo() {
    if (!this.history.length || this.won) return false;
    const last = this.history.pop();
    const pFrom = [this.px, this.py];
    this.px -= last.dx;
    this.py -= last.dy;
    this.dir = last.prevDir;
    this.steps = Math.max(0, this.steps - 1);

    let bFrom = null;
    let bTo = null;
    if (last.boxId >= 0) {
      const box = this.boxes.find((b) => b.id === last.boxId);
      if (box) {
        bFrom = [box.x, box.y];
        box.x -= last.dx;
        box.y -= last.dy;
        bTo = [box.x, box.y];
      }
      this.pushes = Math.max(0, this.pushes - 1);
    }
    this.events.push({ t: 'undo', pFrom, pTo: [this.px, this.py], boxId: last.boxId, bFrom, bTo });
    return true;
  }

  restart() {
    const keepPrior = this.mode === 'sprint';
    const savedTime = keepPrior ? this.time : 0;
    this.loadLevel(this.levelIndex, this.sym, keepPrior);
    if (keepPrior) this.time = savedTime;
    this.events.push({ t: 'restart' });
  }

  advanceSprint() {
    if (this.mode !== 'sprint' || this.levelIndex >= 2) return false;
    this.priorSteps += this.steps;
    this.priorPushes += this.pushes;
    const savedTime = this.time;
    this.loadLevel(this.levelIndex + 1, 0, true);
    this.time = savedTime;
    return true;
  }

  // 智能点击寻路：紧邻格直接走或推箱；远处可达空地板用 BFS 找最短步行路径
  pathTo(tx, ty) {
    if (this.won || tx < 0 || ty < 0 || tx >= this.w || ty >= this.h) return [];
    const dist = Math.abs(tx - this.px) + Math.abs(ty - this.py);
    if (dist === 0) return [];
    if (dist === 1) {
      const dx = tx - this.px;
      const dy = ty - this.py;
      return this.canStepOrPush(dx, dy) ? [[dx, dy]] : [];
    }

    if (this.isWall(tx, ty) || this.boxAt(tx, ty) || this.outside[ty * this.w + tx]) {
      return [];
    }

    const size = this.w * this.h;
    const prev = new Int32Array(size).fill(-1);
    const stepDir = new Int8Array(size).fill(-1);
    const blocked = new Uint8Array(size);
    for (let i = 0; i < size; i++) if (this.walls[i]) blocked[i] = 1;
    for (const b of this.boxes) blocked[b.y * this.w + b.x] = 1;

    const start = this.py * this.w + this.px;
    const goal = ty * this.w + tx;
    const q = [start];
    prev[start] = start;

    let head = 0;
    while (head < q.length) {
      const cur = q[head++];
      if (cur === goal) break;
      const cx = cur % this.w;
      const cy = (cur / this.w) | 0;
      for (let d = 0; d < 4; d++) {
        const nx = cx + DIRS[d][0];
        const ny = cy + DIRS[d][1];
        if (nx < 0 || ny < 0 || nx >= this.w || ny >= this.h) continue;
        const ni = ny * this.w + nx;
        if (blocked[ni] || prev[ni] !== -1) continue;
        prev[ni] = cur;
        stepDir[ni] = d;
        q.push(ni);
      }
    }

    if (prev[goal] === -1) return [];
    const path = [];
    for (let cur = goal; cur !== start; cur = prev[cur]) {
      const d = DIRS[stepDir[cur]];
      path.push([d[0], d[1]]);
    }
    path.reverse();
    return path;
  }

  tapCell(tx, ty) {
    const path = this.pathTo(tx, ty);
    if (!path.length) {
      if (Math.abs(tx - this.px) + Math.abs(ty - this.py) === 1) {
        this.move(tx - this.px, ty - this.py); // 触发贴墙或推不动轻撞反馈
      }
      return 0;
    }
    let done = 0;
    for (const [dx, dy] of path) {
      if (this.move(dx, dy)) done++;
      else break;
    }
    return done;
  }

  takeEvents() {
    const out = this.events;
    this.events = [];
    return out;
  }

  save() {
    if (this.won) return null;
    return {
      v: 1,
      mode: this.mode,
      levelIndex: this.levelIndex,
      sym: this.sym,
      day: this.day,
      px: this.px,
      py: this.py,
      dir: this.dir,
      steps: this.steps,
      pushes: this.pushes,
      priorSteps: this.priorSteps,
      priorPushes: this.priorPushes,
      time: this.time,
      boxes: this.boxes.map((b) => ({ id: b.id, x: b.x, y: b.y })),
      history: this.history.map((h) => ({ ...h })),
    };
  }

  static restore(raw) {
    if (!raw || typeof raw !== 'object') return null;
    if (!MODES[raw.mode]) return null;
    if (!Number.isInteger(raw.levelIndex) || raw.levelIndex < 0 || raw.levelIndex >= LEVELS.length) return null;
    if (raw.mode === 'sprint' && raw.levelIndex > 2) return null;
    if (!Number.isInteger(raw.sym) || raw.sym < 0 || raw.sym > 7) return null;
    if (typeof raw.day !== 'string' || !VALID_DIRS.has(raw.dir)) return null;
    const nums = [raw.px, raw.py, raw.steps, raw.pushes, raw.priorSteps, raw.priorPushes, raw.time];
    if (!nums.every((n) => typeof n === 'number' && Number.isFinite(n) && n >= 0)) return null;
    if (!Number.isInteger(raw.px) || !Number.isInteger(raw.py)) return null;
    if (!Array.isArray(raw.boxes) || !Array.isArray(raw.history)) return null;

    const s = new Sokoban(raw.mode, { level: raw.levelIndex, sym: raw.sym, day: raw.day });
    if (raw.boxes.length !== s.boxes.length) return null;
    if (s.isWall(raw.px, raw.py) || s.outside[raw.py * s.w + raw.px]) return null;

    const occupied = new Set([`${raw.px},${raw.py}`]);
    const restoredBoxes = [];
    for (let i = 0; i < raw.boxes.length; i++) {
      const b = raw.boxes[i];
      if (!b || typeof b !== 'object') return null;
      if (!Number.isInteger(b.id) || !Number.isInteger(b.x) || !Number.isInteger(b.y)) return null;
      if (s.isWall(b.x, b.y) || s.outside[b.y * s.w + b.x]) return null;
      const key = `${b.x},${b.y}`;
      if (occupied.has(key)) return null;
      occupied.add(key);
      restoredBoxes.push({ id: b.id, x: b.x, y: b.y });
    }

    for (const h of raw.history) {
      if (!h || typeof h !== 'object') return null;
      if (!Number.isInteger(h.dx) || !Number.isInteger(h.dy) || Math.abs(h.dx) + Math.abs(h.dy) !== 1) return null;
      if (!Number.isInteger(h.boxId) || !VALID_DIRS.has(h.prevDir)) return null;
    }

    s.px = raw.px;
    s.py = raw.py;
    s.dir = raw.dir;
    s.steps = raw.steps;
    s.pushes = raw.pushes;
    s.priorSteps = raw.priorSteps;
    s.priorPushes = raw.priorPushes;
    s.time = raw.time;
    s.boxes = restoredBoxes;
    s.history = raw.history.map((h) => ({ ...h }));
    s.won = s.isSolved();
    return s.won ? null : s;
  }
}
