// 胖胖泡泡龙纯逻辑：交错六角网格、墙壁反弹瞄准线、三消与悬空毛球雪崩掉落
import { clamp } from './util.js';

export const COLS = 8;
export const MAX_ROWS = 12;
export const R = 20;
export const ROW_H = R * Math.sqrt(3);
export const FIELD_X = 40;
export const FIELD_Y = 28;
export const FIELD_W = COLS * R * 2; // 320
export const LAUNCH_X = FIELD_X + FIELD_W / 2; // 200
export const LAUNCH_Y = 552;
export const DANGER_Y = FIELD_Y + R * 2 + (MAX_ROWS - 1) * ROW_H;
export const MAX_ANGLE = (78 * Math.PI) / 180;

export const COLORS = ['punpun', 'blue', 'peach', 'mint', 'milk', 'sesame'];
export const RAINBOW = 'rainbow';
const ALL_TYPES = [...COLORS, RAINBOW];

const HIT_DIST = R * 1.78;
const STEP = 3;
const SPEED = 880;
const GRID_CAP = MAX_ROWS + 4;

export const MODES = {
  classic: { name: '窗台清泡泡', desc: '清空窗台上的三关毛球，每 7 发未清顶屋檐会往下压一行。', stages: 3, stepEvery: 7 },
  endless: { name: '源源毛球', desc: '每 6 发从顶上推下一行新毛球，切断挂钩制造大串雪崩！', stepEvery: 6 },
  puzzle: { name: '巧射十局', desc: '5 局精巧悬空残局，借墙壁反弹切断顶上挂钩，一发震落满碗毛球！', stages: 5, stepEvery: 7 },
};

// P=punpun, B=blue, E=peach, M=mint, K=milk, S=sesame, *=rainbow, .=空
const CODE_COLOR = { P: 'punpun', B: 'blue', E: 'peach', M: 'mint', K: 'milk', S: 'sesame', '*': RAINBOW };

// 5 个精巧悬空残局（偶数行 8 列，奇数行 7 列）
export const PUZZLES = [
  {
    name: '双钩挂果篮',
    current: 'punpun',
    next: 'blue',
    rows: [
      '...PP...',
      '...B...',
      '...EM...',
      '..KSB..',
      '...PE...',
    ],
  },
  {
    name: '左墙折线桥',
    current: 'blue',
    next: 'peach',
    rows: [
      '.BB.....',
      '.E.....',
      '.SKM....',
      '.PEB...',
      '..MK....',
    ],
  },
  {
    name: '双串葡萄藤',
    current: 'peach',
    next: 'mint',
    rows: [
      '..E..M..',
      '.E...M.',
      '.BK..SP.',
      '.PM..KE',
    ],
  },
  {
    name: '彩虹毛线结',
    current: RAINBOW,
    next: 'milk',
    rows: [
      '...KS...',
      '..K.S..',
      '.BP..EM.',
      'SK...BP',
    ],
  },
  {
    name: '阁楼大吊灯',
    current: 'sesame',
    next: 'punpun',
    rows: [
      '.....SS.',
      '.....P.',
      '....BEM.',
      '...KSPB',
      '....EMK.',
    ],
  },
];

const CLASSIC_STAGES = [
  // 第 1 关：4 色清爽开局
  [
    'PPBBEEEM',
    'PBBEEMM',
    'MMBBPPEE',
    '.MB.PE.',
  ],
  // 第 2 关：5 色错落挂串
  [
    'KKPPBBEE',
    'KMPBEMK',
    'MMKKEEBB',
    '.MP.BE.',
    '..K..P..',
  ],
  // 第 3 关：6 色带彩虹毛线星
  [
    'SSKKPPBB',
    'SME*PBK',
    'EEMMKKSS',
    '.EP.KS.',
    '..B..M..',
  ],
];

export class Bubble {
  constructor(mode = 'classic', rng = Math.random) {
    if (!MODES[mode]) mode = 'classic';
    this.mode = mode;
    this.rng = rng;
    this.grid = [];
    this.parity = 0;
    this.roof = 0;
    this.angle = 0;
    this.score = 0;
    this.shots = 0;
    this.stepShots = 0;
    this.stage = 1;
    this.maxDrop = 0;
    this.over = false;
    this.won = false;
    this.shot = null;
    this.current = 'punpun';
    this.nextBubble = 'blue';
    this.stats = { popped: 0, dropped: 0, stages: 0 };
    this.events = [];
    this.initMode();
  }

  emit(t, data = {}) {
    this.events.push({ t, ...data });
  }

  takeEvents() {
    const e = this.events;
    this.events = [];
    return e;
  }

  isOddRow(r) {
    return ((r + this.parity) & 1) === 1;
  }

  colsOf(r) {
    return this.isOddRow(r) ? COLS - 1 : COLS;
  }

  emptyRow(r) {
    return Array(this.colsOf(r)).fill(null);
  }

  resetGrid() {
    this.grid = Array.from({ length: GRID_CAP }, (_, r) => this.emptyRow(r));
  }

  cellX(r, c) {
    return FIELD_X + R + c * R * 2 + (this.isOddRow(r) ? R : 0);
  }

  cellY(r) {
    return FIELD_Y + (r + this.roof) * ROW_H + R;
  }

  get ceilY() {
    return FIELD_Y + this.roof * ROW_H + R;
  }

  get clearable() {
    return this.mode === 'classic' || this.mode === 'puzzle';
  }

  get shotsLeftToStep() {
    return Math.max(1, MODES[this.mode].stepEvery - this.stepShots);
  }

  initMode() {
    this.parity = 0;
    this.roof = 0;
    this.stepShots = 0;
    if (this.mode === 'classic') this.loadStage(1);
    else if (this.mode === 'puzzle') this.loadPuzzle(1);
    else this.loadEndless();
  }

  applyPattern(rows) {
    this.parity = 0;
    this.roof = 0;
    this.stepShots = 0;
    this.resetGrid();
    rows.forEach((line, r) => {
      const n = this.colsOf(r);
      for (let c = 0; c < n && c < line.length; c++) {
        this.grid[r][c] = CODE_COLOR[line[c]] || null;
      }
    });
  }

  loadStage(n) {
    this.stage = n;
    this.applyPattern(CLASSIC_STAGES[(n - 1) % CLASSIC_STAGES.length]);
    this.current = this.pickColor(false);
    this.nextBubble = this.pickColor(true);
  }

  loadPuzzle(n) {
    this.stage = n;
    const p = PUZZLES[(n - 1) % PUZZLES.length];
    this.applyPattern(p.rows);
    this.current = p.current;
    this.nextBubble = p.next;
  }

  makeRandomRow(cols, colorCount = 6) {
    const pool = COLORS.slice(0, colorCount);
    const row = [];
    for (let c = 0; c < cols; c++) {
      // 适度成对，既有连消机会又不白送
      if (c > 0 && this.rng() < 0.34) row.push(row[c - 1]);
      else row.push(pool[Math.floor(this.rng() * pool.length)]);
    }
    return row;
  }

  loadEndless() {
    this.parity = 0;
    this.roof = 0;
    this.stepShots = 0;
    this.resetGrid();
    for (let r = 0; r < 5; r++) this.grid[r] = this.makeRandomRow(this.colsOf(r), 5);
    this.current = this.pickColor(false);
    this.nextBubble = this.pickColor(true);
  }

  pushTopRow() {
    this.parity ^= 1;
    const top = this.makeRandomRow(this.colsOf(0), 6);
    if (this.rng() < 0.12) top[Math.floor(this.rng() * top.length)] = RAINBOW;
    this.grid.unshift(top);
    while (this.grid.length > GRID_CAP) this.grid.pop();
  }

  boardColors() {
    const set = new Set();
    for (const row of this.grid) {
      for (const c of row) if (c && c !== RAINBOW) set.add(c);
    }
    return [...set];
  }

  isBoardEmpty() {
    return this.grid.every((row) => row.every((c) => !c));
  }

  pickColor(allowRainbow = true) {
    if (allowRainbow && this.rng() < 0.055) return RAINBOW;
    const onBoard = this.boardColors();
    // 可清顶模式下，场上只剩 <= 4 种颜色时，只生成场上还存在的颜色
    const pool = this.clearable && onBoard.length > 0 && onBoard.length <= 4 ? onBoard : COLORS;
    return pool[Math.floor(this.rng() * pool.length)];
  }

  setAngle(angle) {
    this.angle = clamp(angle, -MAX_ANGLE, MAX_ANGLE);
    return this.angle;
  }

  aim(delta) {
    return this.setAngle(this.angle + delta);
  }

  swap() {
    if (this.over || this.shot) return false;
    [this.current, this.nextBubble] = [this.nextBubble, this.current];
    this.emit('swap', { current: this.current, next: this.nextBubble });
    return true;
  }

  neighbors(r, c) {
    const odd = this.isOddRow(r);
    const d0 = odd ? 0 : -1;
    const d1 = odd ? 1 : 0;
    const raw = [
      [r, c - 1],
      [r, c + 1],
      [r - 1, c + d0],
      [r - 1, c + d1],
      [r + 1, c + d0],
      [r + 1, c + d1],
    ];
    return raw.filter(([nr, nc]) => nr >= 0 && nr < this.grid.length && nc >= 0 && nc < this.colsOf(nr));
  }

  findHitBubble(x, y) {
    const approx = Math.floor((y - this.ceilY) / ROW_H);
    const r0 = Math.max(0, approx - 2);
    const r1 = Math.min(this.grid.length - 1, approx + 2);
    let hit = null;
    let best = HIT_DIST;
    for (let r = r0; r <= r1; r++) {
      const cy = this.cellY(r);
      if (Math.abs(cy - y) > HIT_DIST) continue;
      const row = this.grid[r];
      for (let c = 0; c < row.length; c++) {
        if (!row[c]) continue;
        const d = Math.hypot(this.cellX(r, c) - x, cy - y);
        if (d <= best) {
          best = d;
          hit = [r, c];
        }
      }
    }
    return hit;
  }

  // 返回折线轨迹点：发射口 ->（至多 maxBounces 次墙壁反弹点）-> 落点
  aimPath(angle = this.angle, maxBounces = 1) {
    const a = clamp(angle, -MAX_ANGLE, MAX_ANGLE);
    const minX = FIELD_X + R;
    const maxX = FIELD_X + FIELD_W - R;
    const topY = this.ceilY;
    let x = LAUNCH_X;
    let y = LAUNCH_Y;
    let dx = Math.sin(a);
    let dy = -Math.cos(a);
    let bounces = 0;
    const pts = [{ x, y }];

    for (let i = 0; i < 600; i++) {
      const nx = x + dx * STEP;
      const ny = y + dy * STEP;
      if (nx < minX || nx > maxX) {
        const wallX = nx < minX ? minX : maxX;
        const frac = dx !== 0 ? (wallX - x) / (nx - x) : 0;
        const wallY = y + (ny - y) * clamp(frac, 0, 1);
        pts.push({ x: wallX, y: wallY });
        if (bounces >= maxBounces) return pts;
        bounces++;
        x = nx < minX ? minX + (minX - nx) : maxX - (nx - maxX);
        y = ny;
        dx = -dx;
      } else {
        x = nx;
        y = ny;
      }
      if (y <= topY) {
        pts.push({ x: clamp(x, minX, maxX), y: topY });
        return pts;
      }
      if (this.findHitBubble(x, y)) {
        pts.push({ x, y });
        return pts;
      }
    }
    pts.push({ x, y });
    return pts;
  }

  snapCell(px, py, hitCell = null) {
    let best = null;
    let bestDist = Infinity;

    const consider = (r, c) => {
      if (r < 0 || r >= this.grid.length || c < 0 || c >= this.colsOf(r)) return;
      if (this.grid[r][c]) return;
      const anchored = r === 0 || this.neighbors(r, c).some(([nr, nc]) => !!this.grid[nr][nc]);
      if (!anchored) return;
      const d = Math.hypot(this.cellX(r, c) - px, this.cellY(r) - py);
      if (d < bestDist) {
        bestDist = d;
        best = [r, c];
      }
    };

    if (hitCell) {
      for (const [nr, nc] of this.neighbors(hitCell[0], hitCell[1])) consider(nr, nc);
    }
    if (!best) {
      const approx = clamp(Math.round((py - this.ceilY) / ROW_H), 0, this.grid.length - 1);
      for (let r = Math.max(0, approx - 2); r <= Math.min(this.grid.length - 1, approx + 2); r++) {
        for (let c = 0; c < this.colsOf(r); c++) consider(r, c);
      }
    }
    if (!best) {
      for (let r = 0; r < this.grid.length; r++) {
        for (let c = 0; c < this.colsOf(r); c++) consider(r, c);
      }
    }
    return best;
  }

  clusterOfColor(sr, sc, targetColor) {
    const seen = new Set([`${sr},${sc}`]);
    const q = [[sr, sc]];
    while (q.length) {
      const [r, c] = q.shift();
      for (const [nr, nc] of this.neighbors(r, c)) {
        const key = `${nr},${nc}`;
        if (seen.has(key)) continue;
        const col = this.grid[nr][nc];
        if (col === targetColor || col === RAINBOW) {
          seen.add(key);
          q.push([nr, nc]);
        }
      }
    }
    return q.length === 0 ? [...seen].map((k) => k.split(',').map(Number)) : [];
  }

  findMatch(sr, sc) {
    const placed = this.grid[sr][sc];
    if (!placed) return [];
    if (placed !== RAINBOW) {
      const cl = this.clusterOfColor(sr, sc, placed);
      return cl.length >= 3 ? cl : [];
    }
    // 彩虹毛线星会匹配它碰到的任意毛色
    const adjColors = new Set();
    for (const [nr, nc] of this.neighbors(sr, sc)) {
      const col = this.grid[nr][nc];
      if (col && col !== RAINBOW) adjColors.add(col);
    }
    const picked = new Map();
    for (const col of adjColors) {
      const cl = this.clusterOfColor(sr, sc, col);
      if (cl.length >= 3) {
        for (const cell of cl) picked.set(`${cell[0]},${cell[1]}`, cell);
      }
    }
    if (!picked.size) {
      const rainOnly = this.clusterOfColor(sr, sc, RAINBOW);
      if (rainOnly.length >= 3) return rainOnly;
    }
    return [...picked.values()];
  }

  findUnanchored() {
    const anchored = new Set();
    const q = [];
    for (let c = 0; c < this.colsOf(0); c++) {
      if (this.grid[0][c]) {
        anchored.add(`0,${c}`);
        q.push([0, c]);
      }
    }
    while (q.length) {
      const [r, c] = q.shift();
      for (const [nr, nc] of this.neighbors(r, c)) {
        const key = `${nr},${nc}`;
        if (!anchored.has(key) && this.grid[nr][nc]) {
          anchored.add(key);
          q.push([nr, nc]);
        }
      }
    }
    const loose = [];
    for (let r = 0; r < this.grid.length; r++) {
      for (let c = 0; c < this.colsOf(r); c++) {
        if (this.grid[r][c] && !anchored.has(`${r},${c}`)) loose.push([r, c]);
      }
    }
    return loose;
  }

  hasCrossedDanger() {
    for (let r = 0; r < this.grid.length; r++) {
      if (r + this.roof < MAX_ROWS) continue;
      if (this.grid[r].some(Boolean)) return true;
    }
    return false;
  }

  get danger() {
    let deepest = -1;
    for (let r = 0; r < this.grid.length; r++) {
      if (this.grid[r].some(Boolean)) deepest = r + this.roof;
    }
    return deepest < 0 ? 0 : clamp((deepest - (MAX_ROWS - 4)) / 3, 0, 1);
  }

  fire(angle = this.angle) {
    if (this.over || this.shot) return false;
    const a = this.setAngle(angle);
    const color = this.current;
    this.shot = {
      x: LAUNCH_X,
      y: LAUNCH_Y,
      dx: Math.sin(a),
      dy: -Math.cos(a),
      color,
    };
    this.current = this.nextBubble;
    this.nextBubble = this.pickColor(true);
    this.emit('fire', { angle: a, color });
    return true;
  }

  shoot(angle = this.angle) {
    return this.fire(angle);
  }

  stepShot(dist) {
    const s = this.shot;
    if (!s) return;
    const minX = FIELD_X + R;
    const maxX = FIELD_X + FIELD_W - R;
    const topY = this.ceilY;
    let left = dist;

    while (left > 0 && this.shot) {
      const d = Math.min(STEP, left);
      left -= d;
      s.x += s.dx * d;
      s.y += s.dy * d;
      if (s.x < minX) {
        s.x = minX + (minX - s.x);
        s.dx = -s.dx;
        this.emit('bounce', { x: minX, y: s.y });
      } else if (s.x > maxX) {
        s.x = maxX - (s.x - maxX);
        s.dx = -s.dx;
        this.emit('bounce', { x: maxX, y: s.y });
      }
      if (s.y <= topY) {
        s.y = topY;
        const landed = s;
        this.shot = null;
        this.landShot(landed.x, landed.y, landed.color, null);
        return;
      }
      const hit = this.findHitBubble(s.x, s.y);
      if (hit) {
        const landed = s;
        this.shot = null;
        this.landShot(landed.x, landed.y, landed.color, hit);
        return;
      }
    }
  }

  resolveShot() {
    let guard = 0;
    while (this.shot && !this.over && guard++ < 400) this.stepShot(STEP * 6);
  }

  landShot(px, py, color, hitCell) {
    const cell = this.snapCell(px, py, hitCell);
    if (!cell) {
      this.over = true;
      this.emit('over');
      return;
    }
    const [r, c] = cell;
    this.grid[r][c] = color;
    this.emit('land', { r, c, x: this.cellX(r, c), y: this.cellY(r), color });

    const match = this.findMatch(r, c);
    if (match.length >= 3) {
      const popped = match.map(([mr, mc]) => ({
        r: mr,
        c: mc,
        x: this.cellX(mr, mc),
        y: this.cellY(mr),
        color: this.grid[mr][mc],
      }));
      for (const [mr, mc] of match) this.grid[mr][mc] = null;
      const popPts = popped.length * 10 + Math.max(0, popped.length - 3) * 5;
      this.score += popPts;
      this.stats.popped += popped.length;
      this.emit('popped', { cells: popped, count: popped.length, pts: popPts, color });

      const loose = this.findUnanchored();
      if (loose.length > 0) {
        const dropped = loose.map(([dr, dc]) => ({
          r: dr,
          c: dc,
          x: this.cellX(dr, dc),
          y: this.cellY(dr),
          color: this.grid[dr][dc],
        }));
        for (const [dr, dc] of loose) this.grid[dr][dc] = null;
        const dropPts = Math.round(25 * dropped.length * 1.2);
        this.score += dropPts;
        this.maxDrop = Math.max(this.maxDrop, dropped.length);
        this.stats.dropped += dropped.length;
        this.emit('dropped', { cells: dropped, count: dropped.length, pts: dropPts });
      }
    }

    if (this.isBoardEmpty()) {
      this.stats.stages++;
      if (this.mode === 'classic') {
        const bonus = 300 * this.stage;
        this.score += bonus;
        if (this.stage >= MODES.classic.stages) {
          this.score += 500;
          this.won = true;
          this.over = true;
          this.emit('stageClear', { stage: this.stage, bonus: bonus + 500 });
          this.emit('win');
          return;
        }
        this.emit('stageClear', { stage: this.stage, bonus });
        this.stage++;
        this.loadStage(this.stage);
        return;
      }
      if (this.mode === 'puzzle') {
        const bonus = 250;
        this.score += bonus;
        if (this.stage >= MODES.puzzle.stages) {
          this.score += 500;
          this.won = true;
          this.over = true;
          this.emit('stageClear', { stage: this.stage, bonus: bonus + 500 });
          this.emit('win');
          return;
        }
        this.emit('stageClear', { stage: this.stage, bonus });
        this.stage++;
        this.loadPuzzle(this.stage);
        return;
      }
      // 无尽模式意外清屏也给大奖励，再补三行继续玩
      this.score += 300;
      this.emit('stageClear', { stage: this.stage, bonus: 300 });
      this.stage++;
      for (let k = 0; k < 3; k++) this.pushTopRow();
      return;
    }

    this.shots++;
    this.stepShots++;
    if (this.stepShots >= MODES[this.mode].stepEvery) {
      this.stepShots = 0;
      if (this.mode === 'endless') {
        this.pushTopRow();
        this.emit('pushRow');
      } else {
        this.roof++;
        this.emit('ceiling', { roof: this.roof });
      }
    }

    // 清顶模式剩 <= 4 色时，顺手把预备球里已经绝迹的颜色换成场上还剩的颜色
    if (this.clearable) {
      const rem = this.boardColors();
      if (rem.length > 0 && rem.length <= 4) {
        if (this.current !== RAINBOW && !rem.includes(this.current)) {
          this.current = rem[Math.floor(this.rng() * rem.length)];
        }
        if (this.nextBubble !== RAINBOW && !rem.includes(this.nextBubble)) {
          this.nextBubble = rem[Math.floor(this.rng() * rem.length)];
        }
      }
    }

    if (this.hasCrossedDanger()) {
      this.over = true;
      this.won = false;
      this.emit('over');
    }
  }

  tick(dt) {
    if (this.over || dt <= 0) return;
    if (this.shot) this.stepShot(SPEED * dt);
  }

  save() {
    if (this.over) return null;
    return {
      mode: this.mode,
      parity: this.parity,
      roof: this.roof,
      angle: this.angle,
      score: this.score,
      shots: this.shots,
      stepShots: this.stepShots,
      stage: this.stage,
      maxDrop: this.maxDrop,
      current: this.current,
      nextBubble: this.nextBubble,
      shot: this.shot ? { ...this.shot } : null,
      stats: { ...this.stats },
      grid: this.grid.map((row) => [...row]),
    };
  }

  static restore(d) {
    try {
      if (!d || typeof d !== 'object' || !MODES[d.mode]) return null;
      if (![0, 1].includes(d.parity)) return null;
      const g = new Bubble(d.mode);
      g.parity = d.parity;
      for (const k of ['roof', 'angle', 'score', 'shots', 'stepShots', 'stage', 'maxDrop']) {
        if (!Number.isFinite(d[k])) return null;
        g[k] = d[k];
      }
      if (g.roof < 0 || g.roof > MAX_ROWS || g.score < 0 || g.shots < 0 || g.stepShots < 0 || g.stage < 1 || g.maxDrop < 0) return null;
      g.angle = clamp(g.angle, -MAX_ANGLE, MAX_ANGLE);
      if (!ALL_TYPES.includes(d.current) || !ALL_TYPES.includes(d.nextBubble)) return null;
      g.current = d.current;
      g.nextBubble = d.nextBubble;
      if (!Array.isArray(d.grid) || d.grid.length !== GRID_CAP) return null;
      g.grid = d.grid.map((row, r) => {
        if (!Array.isArray(row) || row.length !== g.colsOf(r)) throw 0;
        return row.map((c) => {
          if (c === null) return null;
          if (!ALL_TYPES.includes(c)) throw 0;
          return c;
        });
      });
      if (g.hasCrossedDanger()) return null;
      if (d.shot !== null) {
        if (!d.shot || typeof d.shot !== 'object' || !ALL_TYPES.includes(d.shot.color)) return null;
        for (const sk of ['x', 'y', 'dx', 'dy']) if (!Number.isFinite(d.shot[sk])) return null;
        g.shot = { x: d.shot.x, y: d.shot.y, dx: d.shot.dx, dy: d.shot.dy, color: d.shot.color };
      } else {
        g.shot = null;
      }
      if (!d.stats || typeof d.stats !== 'object') return null;
      for (const st of ['popped', 'dropped', 'stages']) {
        if (!Number.isFinite(d.stats[st]) || d.stats[st] < 0) return null;
        g.stats[st] = d.stats[st];
      }
      g.events = [];
      return g;
    } catch (_) {
      return null;
    }
  }
}
