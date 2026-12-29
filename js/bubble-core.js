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

// 略小于 2R（< √3·R ≈ 1.732R），让 30°~45° 斜角擦边球能顺滑钻进六角窝袋而不挂在前沿唇边
export const HIT_DIST = R * 1.72;
const STEP = 3;
const SPEED = 880;

// 两块场地：sill 是原来的小窗台，wall 是整面落地窗。毛球一样大，画面跟着场地走
const field = (cols, rows, x, speed) => {
  const w = cols * R * 2;
  const danger = FIELD_Y + R * 2 + (rows - 1) * ROW_H;
  const launchY = Math.round(danger + 103);
  return { cols, rows, cap: rows + 4, x, w, danger, launchX: x + w / 2, launchY, sill: launchY + 36, viewW: w + x * 2, viewH: launchY + 68, speed };
};
export const FIELDS = {
  sill: field(COLS, MAX_ROWS, FIELD_X, SPEED),
  wall: field(12, 17, 20, 1240),
};

export const MODES = {
  classic: { name: '窗台清泡泡', desc: '清空窗台上的三关毛球，每 8 发未清顶屋檐会往下压一行。', stages: 3, stepEvery: 8 },
  endless: { name: '源源毛球', desc: '每 6 发从顶上推下一行新毛球，切断挂钩制造大串雪崩！', stepEvery: 6 },
  puzzle: { name: '巧射十局', desc: '5 局精巧悬空残局，借墙壁反弹切断顶上挂钩，一发震落满碗毛球！', stages: 5, stepEvery: 8 },
  wall: { name: '整面落地窗', desc: '场地大了一倍多，四幅毛球拼成的大画，一幅比一幅满。', stages: 4, stepEvery: 8, field: 'wall' },
  tower: { name: '猫别墅长卷', desc: '同样的大窗，一整栋楼的毛球。清掉底下的，楼上的才会放下来。', stepEvery: 6, field: 'wall', rows: 40 },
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

// 落地窗的四幅画。字母是画，减号是背景，背景由几种颜色成对斜着铺满
const WALL_STAGES = [
  {
    name: '两条小鱼干',
    fill: 'BMK',
    rows: [
      '------------',
      '-E--EEE----',
      '-EEEEEEE----',
      '-E--EEE--E-',
      '-----EEEEEEE',
      '------EEE-E',
      '------------',
    ],
  },
  {
    name: '一颗真心',
    fill: 'BMKP',
    rows: [
      '------------',
      '--EE---EE--',
      '-EEEE--EEEE-',
      '-EEEEEEEEE-',
      '--EEEKKEEE--',
      '---EEEEE---',
      '----EEEE----',
      '-----E-----',
    ],
  },
  {
    name: '胖胖大头照',
    fill: 'BEM',
    rows: [
      '-PP------PP-',
      '-PPP---PPP-',
      '-PKKPPPPKKP-',
      'KKKKKKKKKKK',
      'PPSSPPPPSSPP',
      'KKSKKKKKSKK',
      'PPPPPEEPPPPP',
      '-KKKEEEKKK-',
      '--PPPPPPPP--',
    ],
  },
  {
    name: '雨后的彩虹',
    fill: 'BKSM',
    rows: [
      '--SS-*--SS--',
      '---EEEEE---',
      '--EPPPPPPE--',
      '-EPMMMMMPE-',
      '-EPMBBBBMPE-',
      'EPMBKKKBMPE',
      'EPMBK--KBMPE',
      'EPMB---BMPE',
      '-KK------KK-',
      'KKKK---KKKK',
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
    this.field = FIELDS[MODES[mode].field || 'sill'];
    this.rng = rng;
    this.grid = [];
    this.above = []; // 长卷里还没放下来的行，第一行紧挨着现在的顶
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
    return this.isOddRow(r) ? this.field.cols - 1 : this.field.cols;
  }

  emptyRow(r) {
    return Array(this.colsOf(r)).fill(null);
  }

  resetGrid() {
    this.grid = Array.from({ length: this.field.cap }, (_, r) => this.emptyRow(r));
  }

  cellX(r, c) {
    return this.field.x + R + c * R * 2 + (this.isOddRow(r) ? R : 0);
  }

  cellY(r) {
    return FIELD_Y + (r + this.roof) * ROW_H + R;
  }

  get ceilY() {
    return FIELD_Y + this.roof * ROW_H + R;
  }

  get clearable() {
    return this.mode !== 'endless';
  }

  get shotsLeftToStep() {
    return Math.max(1, MODES[this.mode].stepEvery - this.stepShots);
  }

  get ceilingWarning() {
    return !this.over && this.shotsLeftToStep === 1;
  }

  initMode() {
    this.parity = 0;
    this.roof = 0;
    this.stepShots = 0;
    if (this.mode === 'classic') this.loadStage(1);
    else if (this.mode === 'puzzle') this.loadPuzzle(1);
    else if (this.mode === 'wall') this.loadWall(1);
    else if (this.mode === 'tower') this.loadTower();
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

  loadWall(n) {
    this.stage = n;
    const p = WALL_STAGES[(n - 1) % WALL_STAGES.length];
    this.applyPattern(p.rows.map((line, r) => [...line].map((ch, c) => (ch === '-' ? p.fill[((c >> 1) + r) % p.fill.length] : ch)).join('')));
    this.current = this.pickColor(false);
    this.nextBubble = this.pickColor(true);
  }

  get stageName() {
    if (this.mode === 'puzzle') return `第 ${this.stage} 局 · ${PUZZLES[(this.stage - 1) % PUZZLES.length].name}`;
    if (this.mode === 'wall') return `第 ${this.stage} 幅 · ${WALL_STAGES[(this.stage - 1) % WALL_STAGES.length].name}`;
    return '';
  }

  // 一整栋楼的毛球从下往上排好，窗口里先看到最底下几行。每行都是满的，所以放下来时不会有悬空球
  loadTower() {
    this.parity = 0;
    this.roof = 0;
    this.stepShots = 0;
    this.resetGrid();
    const { cols } = this.field;
    const total = MODES.tower.rows;
    const rows = [];
    for (let k = 0; k < total; k++) {
      // 越往上颜色越多，每十行换一层楼的主色
      const kinds = Math.min(6, 4 + Math.floor(k / 14));
      const lead = COLORS[Math.floor(k / 10) % COLORS.length];
      const pool = [...new Set([lead, ...COLORS])].slice(0, kinds);
      const n = k % 2 ? cols - 1 : cols;
      const below = rows[k - 1];
      const row = [];
      for (let c = 0; c < n; c++) {
        const luck = this.rng();
        if (c && luck < 0.3) row.push(row[c - 1]);
        else if (below && luck < 0.55) row.push(below[Math.min(c, below.length - 1)]);
        else row.push(pool[Math.floor(this.rng() * pool.length)]);
      }
      if (k % 9 === 8) row[Math.floor(this.rng() * n)] = RAINBOW;
      rows.push(row);
    }
    const seen = 9;
    for (let r = 0; r < seen; r++) this.grid[r] = rows[seen - 1 - r];
    this.above = rows.slice(seen);
    this.current = this.pickColor(false);
    this.nextBubble = this.pickColor(true);
  }

  // 楼上放一行下来
  lower() {
    this.parity ^= 1;
    this.grid.unshift(this.above.shift());
    this.grid.length = this.field.cap;
  }

  // 底下腾出地方就接着往下放，相当于镜头跟着往上爬
  climb() {
    let n = 0;
    while (this.above.length && this.deepest < 8) {
      this.lower();
      n++;
    }
    if (n) this.emit('climb', { rows: n, left: this.above.length });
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
    while (this.grid.length > this.field.cap) this.grid.pop();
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
    // 可清顶模式下绝不生成场上已不存在的废色；无尽模式也优先从场上已有颜色抽取
    const pool = this.clearable
      ? (onBoard.length > 0 ? onBoard : COLORS)
      : (onBoard.length >= 3 ? onBoard : COLORS.slice(0, 5));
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
    let best = HIT_DIST + 1e-5;
    for (let r = r0; r <= r1; r++) {
      const cy = this.cellY(r);
      if (Math.abs(cy - y) > HIT_DIST + 1e-5) continue;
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

  // 连续几何射线求交：瞄准预览 aimPath 与逐帧飞行 stepShot 100% 共用同一碰撞核，杜绝帧率误差与瞄准撒谎
  traceNextHit(x, y, dx, dy) {
    const minX = this.field.x + R;
    const maxX = this.field.x + this.field.w - R;
    const topY = this.ceilY;

    let tWall = Infinity;
    let wallX = x;
    if (dx < -1e-9) {
      tWall = Math.max(0, (minX - x) / dx);
      wallX = minX;
    } else if (dx > 1e-9) {
      tWall = Math.max(0, (maxX - x) / dx);
      wallX = maxX;
    }

    const tCeil = dy < -1e-9 ? Math.max(0, (topY - y) / dy) : Infinity;

    let tBubble = Infinity;
    let bestD2 = Infinity;
    let bestHit = null;
    const r2 = HIT_DIST * HIT_DIST;

    for (let r = 0; r < this.grid.length; r++) {
      const row = this.grid[r];
      const cy = this.cellY(r);
      const oy = cy - y;
      for (let c = 0; c < row.length; c++) {
        if (!row[c]) continue;
        const cx = this.cellX(r, c);
        const ox = cx - x;
        const d2 = ox * ox + oy * oy;
        const proj = ox * dx + oy * dy;
        if (d2 <= r2) {
          if (proj > -R * 0.35 && (tBubble > 0 || d2 < bestD2)) {
            tBubble = 0;
            bestD2 = d2;
            bestHit = [r, c];
          }
          continue;
        }
        if (proj <= 0) continue;
        const perp2 = d2 - proj * proj;
        if (perp2 > r2) continue;
        const t = proj - Math.sqrt(Math.max(0, r2 - perp2));
        if (t >= 0 && (t < tBubble - 1e-7 || (Math.abs(t - tBubble) <= 1e-7 && d2 < bestD2))) {
          tBubble = t;
          bestD2 = d2;
          bestHit = [r, c];
        }
      }
    }

    if (tBubble <= tCeil && tBubble <= tWall) {
      return {
        type: 'bubble',
        t: tBubble,
        x: clamp(x + dx * tBubble, minX, maxX),
        y: y + dy * tBubble,
        hit: bestHit,
      };
    }
    if (tCeil <= tWall) {
      return {
        type: 'ceil',
        t: tCeil,
        x: clamp(x + dx * tCeil, minX, maxX),
        y: topY,
        hit: null,
      };
    }
    return {
      type: 'wall',
      t: tWall,
      x: wallX,
      y: y + dy * tWall,
      hit: null,
    };
  }

  // 返回折线轨迹点：发射口 ->（至多 maxBounces 次墙壁反弹点）-> 落点
  aimPath(angle = this.angle, maxBounces = 1) {
    const a = clamp(angle, -MAX_ANGLE, MAX_ANGLE);
    let x = this.field.launchX;
    let y = this.field.launchY;
    let dx = Math.sin(a);
    let dy = -Math.cos(a);
    let bounces = 0;
    const pts = [{ x, y }];

    for (let guard = 0; guard < 24; guard++) {
      const ev = this.traceNextHit(x, y, dx, dy);
      if (!Number.isFinite(ev.t)) break;
      pts.push({ x: ev.x, y: ev.y, terminal: ev.type !== 'wall', hit: ev.hit });
      if (ev.type === 'wall') {
        if (bounces >= maxBounces) return pts;
        bounces++;
        x = ev.x;
        y = ev.y;
        dx = -dx;
      } else {
        return pts;
      }
    }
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
      if (r + this.roof < this.field.rows) continue;
      if (this.grid[r].some(Boolean)) return true;
    }
    return false;
  }

  // 最低那颗毛球在第几行，算上压下来的屋檐；空场是 -1
  get deepest() {
    let deepest = -1;
    for (let r = 0; r < this.grid.length; r++) {
      if (this.grid[r].some(Boolean)) deepest = r + this.roof;
    }
    return deepest;
  }

  get danger() {
    const { deepest } = this;
    return deepest < 0 ? 0 : clamp((deepest - (this.field.rows - 4)) / 3, 0, 1);
  }

  fire(angle = this.angle) {
    if (this.over || this.shot) return false;
    const a = this.setAngle(angle);
    const color = this.current;
    this.shot = {
      x: this.field.launchX,
      y: this.field.launchY,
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
    let left = dist;
    let guard = 0;

    while (left > 1e-7 && this.shot && guard++ < 32) {
      const ev = this.traceNextHit(s.x, s.y, s.dx, s.dy);
      if (!Number.isFinite(ev.t) || ev.t > left) {
        s.x += s.dx * left;
        s.y += s.dy * left;
        return;
      }
      s.x = ev.x;
      s.y = ev.y;
      left -= ev.t;
      if (ev.type === 'wall') {
        s.dx = -s.dx;
        this.emit('bounce', { x: ev.x, y: ev.y });
      } else {
        const landed = s;
        this.shot = null;
        this.landShot(landed.x, landed.y, landed.color, ev.hit);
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

    this.climb();
    if (this.isBoardEmpty()) {
      this.stats.stages++;
      if (this.mode === 'tower') {
        this.score += 2000;
        this.won = true;
        this.over = true;
        this.emit('stageClear', { stage: 1, bonus: 2000 });
        this.emit('win');
        return;
      }
      if (this.mode === 'wall') {
        const last = this.stage >= MODES.wall.stages;
        const bonus = 400 * this.stage + (last ? 800 : 0);
        this.score += bonus;
        this.emit('stageClear', { stage: this.stage, bonus });
        if (last) {
          this.won = true;
          this.over = true;
          this.emit('win');
        } else this.loadWall(this.stage + 1);
        return;
      }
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
      } else if (this.above.length) {
        this.lower();
        this.emit('climb', { rows: 1, left: this.above.length, pushed: true });
      } else {
        this.roof++;
        this.emit('ceiling', { roof: this.roof });
      }
    } else if (this.shotsLeftToStep === 1) {
      this.emit('ceilingWarn', { left: 1 });
    }

    // 清顶模式下顺手把预备球里已经绝迹的颜色换成场上还剩的颜色，杜绝发废球
    if (this.clearable) {
      const rem = this.boardColors();
      if (rem.length > 0) {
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
    if (this.shot) this.stepShot(this.field.speed * dt);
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
      ...(this.mode === 'tower' && { above: this.above.map((row) => [...row]) }),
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
      if (g.roof < 0 || g.roof > g.field.rows || g.score < 0 || g.shots < 0 || g.stepShots < 0 || g.stage < 1 || g.maxDrop < 0) return null;
      g.angle = clamp(g.angle, -MAX_ANGLE, MAX_ANGLE);
      if (!ALL_TYPES.includes(d.current) || !ALL_TYPES.includes(d.nextBubble)) return null;
      g.current = d.current;
      g.nextBubble = d.nextBubble;
      if (!Array.isArray(d.grid) || d.grid.length !== g.field.cap) return null;
      g.grid = d.grid.map((row, r) => {
        if (!Array.isArray(row) || row.length !== g.colsOf(r)) throw 0;
        return row.map((c) => {
          if (c === null) return null;
          if (!ALL_TYPES.includes(c)) throw 0;
          return c;
        });
      });
      if (d.mode === 'tower') {
        if (!Array.isArray(d.above) || d.above.length >= MODES.tower.rows) return null;
        g.above = d.above.map((row, k) => {
          // 隔一行缩半格，长度要和现在的顶行对得上
          if (!Array.isArray(row) || row.length !== g.colsOf(k + 1) || !row.every((c) => ALL_TYPES.includes(c))) throw 0;
          return [...row];
        });
      }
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
