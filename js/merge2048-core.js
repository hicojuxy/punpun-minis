// 2048 揣手胖的规则：纯逻辑与数据，不依赖 DOM 或 Canvas，可在 Node 中直接测试

export const UNDO_MAX = 2;

export const MODES = {
  classic: { name: '经典四格窝', desc: '4×4 软垫滑出大胖胖，合出 2048 后还能继续冲高分。', size: 4, limit: 0 },
  big: { name: '大猫别墅', desc: '5×5 宽敞猫窝，更容易蹦出 4 和 8，爽快合成大家族！', size: 5, limit: 0 },
  steps: { name: '百步冲分', desc: '4×4 软垫限走 100 步，高阶零食起步，步步精打细算拿高分。', size: 4, limit: 100 },
};

// 11 阶萌趣形态（超过 2048 的更高阶继续沿用真神大胖胖皇冠造型）
export const TIERS = {
  2: { name: '小鱼干', kind: 'fish' },
  4: { name: '芝士冻干', kind: 'cheese' },
  8: { name: '猫罐头', kind: 'can' },
  16: { name: '毛线球', kind: 'yarn' },
  32: { name: '小奶猫', kind: 'cat', coat: 'milk' },
  64: { name: '芝麻猫', kind: 'cat', coat: 'sesame' },
  128: { name: '蓝胖友', kind: 'cat', coat: 'blue' },
  256: { name: '可可猫', kind: 'cat', coat: 'cocoa' },
  512: { name: '围巾胖', kind: 'cat', coat: 'peach', acc: 'scarf' },
  1024: { name: '皇冠胖', kind: 'cat', coat: 'mint', acc: 'crown' },
  2048: { name: '真神大胖胖', kind: 'loaf', coat: 'punpun', acc: 'crown' },
};

export function tierOf(v) {
  return TIERS[v] || TIERS[2048];
}

const isPowerTile = (v) => v === 0 || (Number.isInteger(v) && v >= 2 && (v & (v - 1)) === 0);
const cloneGrid = (grid) => grid.map((r) => [...r]);
const maxInGrid = (grid) => {
  let m = 0;
  for (const row of grid) for (const v of row) if (v > m) m = v;
  return m;
};

export class Merge2048 {
  constructor(mode = 'classic', rng = Math.random) {
    this.mode = MODES[mode] ? mode : 'classic';
    this.size = MODES[this.mode].size;
    this.rng = rng;
    this.grid = Array.from({ length: this.size }, () => Array(this.size).fill(0));
    this.score = 0;
    this.moves = 0;
    this.undos = 1;
    this.undoRewardedMove = 0;
    this.prev = null;
    this.reached2048 = false;
    this.maxTile = 0;
    this.over = false;
    this.events = [];

    this.spawnTile();
    this.spawnTile();
    this.maxTile = maxInGrid(this.grid);
  }

  emit(t, data = {}) {
    this.events.push({ t, ...data });
  }

  takeEvents() {
    const list = this.events;
    this.events = [];
    return list;
  }

  get stepsLeft() {
    const lim = MODES[this.mode].limit;
    return lim ? Math.max(0, lim - this.moves) : Infinity;
  }

  get canUndo() {
    return !this.over && !!this.prev && this.undos > 0;
  }

  spawnValue() {
    const r = this.rng();
    if (this.mode === 'steps') {
      if (r < 0.12) return 8;
      if (r < 0.56) return 16;
      return 32;
    }
    if (this.mode === 'big') {
      if (r < 0.72) return 2;
      if (r < 0.94) return 4;
      return 8;
    }
    return r < 0.9 ? 2 : 4;
  }

  spawnTile() {
    const empty = [];
    for (let r = 0; r < this.size; r++) {
      for (let c = 0; c < this.size; c++) {
        if (this.grid[r][c] === 0) empty.push([r, c]);
      }
    }
    if (!empty.length) return null;
    const [r, c] = empty[Math.floor(this.rng() * empty.length)];
    const value = this.spawnValue();
    this.grid[r][c] = value;
    if (value > this.maxTile) this.maxTile = value;
    return { at: [r, c], value };
  }

  canMove() {
    const n = this.size;
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        const v = this.grid[r][c];
        if (v === 0) return true;
        if (r + 1 < n && this.grid[r + 1][c] === v) return true;
        if (c + 1 < n && this.grid[r][c + 1] === v) return true;
      }
    }
    return false;
  }

  // 标准 2048 滑动与单次合并：每块在一拍内最多参与一次合并
  slide(dir) {
    if (this.over) return false;
    if (dir !== 'left' && dir !== 'right' && dir !== 'up' && dir !== 'down') return false;

    const n = this.size;
    const next = Array.from({ length: n }, () => Array(n).fill(0));
    const moved = [];
    const merged = [];
    let gained = 0;
    let highMerges = 0;
    let changed = false;

    const horiz = dir === 'left' || dir === 'right';
    const rev = dir === 'right' || dir === 'down';

    for (let line = 0; line < n; line++) {
      const cells = [];
      for (let i = 0; i < n; i++) {
        const idx = rev ? n - 1 - i : i;
        const r = horiz ? line : idx;
        const c = horiz ? idx : line;
        const v = this.grid[r][c];
        if (v !== 0) cells.push({ r, c, v });
      }

      let target = 0;
      for (let k = 0; k < cells.length; k++) {
        const tIdx = rev ? n - 1 - target : target;
        const tr = horiz ? line : tIdx;
        const tc = horiz ? tIdx : line;
        const cur = cells[k];

        if (k + 1 < cells.length && cells[k + 1].v === cur.v) {
          const nxt = cells[k + 1];
          const val = cur.v * 2;
          next[tr][tc] = val;
          gained += val;
          if (val >= 128) highMerges++;
          if (cur.r !== tr || cur.c !== tc) moved.push({ from: [cur.r, cur.c], to: [tr, tc], value: cur.v });
          if (nxt.r !== tr || nxt.c !== tc) moved.push({ from: [nxt.r, nxt.c], to: [tr, tc], value: nxt.v });
          merged.push({ at: [tr, tc], value: val });
          changed = true;
          k++;
        } else {
          next[tr][tc] = cur.v;
          if (cur.r !== tr || cur.c !== tc) {
            moved.push({ from: [cur.r, cur.c], to: [tr, tc], value: cur.v });
            changed = true;
          }
        }
        target++;
      }
    }

    if (!changed) return false;

    this.prev = {
      grid: cloneGrid(this.grid),
      score: this.score,
      moves: this.moves,
      reached2048: this.reached2048,
    };

    this.grid = next;
    this.score += gained;
    this.moves++;

    let undoGain = 0;
    if (highMerges > 0 && this.moves > this.undoRewardedMove) {
      this.undoRewardedMove = this.moves;
      if (this.undos < UNDO_MAX) {
        const before = this.undos;
        this.undos = Math.min(UNDO_MAX, this.undos + highMerges);
        undoGain = this.undos - before;
      }
    }

    const spawned = this.spawnTile();
    this.maxTile = maxInGrid(this.grid);

    this.emit('move', {
      dir,
      moved,
      merged,
      spawned,
      gained,
      undoGain,
      maxTile: this.maxTile,
    });

    if (!this.reached2048 && this.maxTile >= 2048) {
      this.reached2048 = true;
      this.emit('milestone', { value: 2048 });
    }

    const lim = MODES[this.mode].limit;
    if (lim && this.moves >= lim) {
      this.over = true;
      this.emit('over', { reason: 'steps' });
    } else if (!this.canMove()) {
      this.over = true;
      this.emit('over', { reason: 'stuck' });
    }

    return true;
  }

  // 拍垫悔步：退回上一步棋盘与分数，每次消耗 1 点悔步次数
  undo() {
    if (!this.prev || this.undos <= 0) return false;
    this.grid = cloneGrid(this.prev.grid);
    this.score = this.prev.score;
    this.moves = this.prev.moves;
    this.reached2048 = this.prev.reached2048;
    this.maxTile = maxInGrid(this.grid);
    this.over = false;
    this.prev = null;
    this.undos--;
    this.emit('undo', { undos: this.undos });
    return true;
  }

  save() {
    if (this.over) return null;
    return {
      mode: this.mode,
      grid: cloneGrid(this.grid),
      score: this.score,
      moves: this.moves,
      undos: this.undos,
      undoRewardedMove: this.undoRewardedMove,
      reached2048: this.reached2048,
      prev: this.prev
        ? {
            grid: cloneGrid(this.prev.grid),
            score: this.prev.score,
            moves: this.prev.moves,
            reached2048: this.prev.reached2048,
          }
        : null,
    };
  }

  static restore(d, rng = Math.random) {
    try {
      if (!d || typeof d !== 'object' || !MODES[d.mode]) return null;
      const g = new Merge2048(d.mode, rng);
      const n = g.size;

      const checkGrid = (grid) => {
        if (!Array.isArray(grid) || grid.length !== n) return false;
        let hasTile = false;
        for (const row of grid) {
          if (!Array.isArray(row) || row.length !== n) return false;
          for (const v of row) {
            if (!isPowerTile(v)) return false;
            if (v > 0) hasTile = true;
          }
        }
        return hasTile;
      };

      if (!checkGrid(d.grid)) return null;
      if (!Number.isInteger(d.score) || d.score < 0) return null;
      if (!Number.isInteger(d.moves) || d.moves < 0) return null;
      const lim = MODES[d.mode].limit;
      if (lim && d.moves >= lim) return null;
      if (!Number.isInteger(d.undos) || d.undos < 0 || d.undos > UNDO_MAX) return null;
      const undoRewardedMove = d.undoRewardedMove === undefined ? 0 : d.undoRewardedMove;
      if (!Number.isInteger(undoRewardedMove) || undoRewardedMove < 0) return null;
      if (typeof d.reached2048 !== 'boolean') return null;

      let prev = null;
      if (d.prev !== null && d.prev !== undefined) {
        if (typeof d.prev !== 'object' || !checkGrid(d.prev.grid)) return null;
        if (!Number.isInteger(d.prev.score) || d.prev.score < 0) return null;
        if (!Number.isInteger(d.prev.moves) || d.prev.moves < 0) return null;
        if (typeof d.prev.reached2048 !== 'boolean') return null;
        prev = {
          grid: cloneGrid(d.prev.grid),
          score: d.prev.score,
          moves: d.prev.moves,
          reached2048: d.prev.reached2048,
        };
      }

      g.grid = cloneGrid(d.grid);
      g.score = d.score;
      g.moves = d.moves;
      g.undos = d.undos;
      g.undoRewardedMove = undoRewardedMove;
      g.reached2048 = d.reached2048;
      g.prev = prev;
      g.maxTile = maxInGrid(g.grid);
      g.over = false;
      g.events = [];

      if (!g.canMove()) return null;
      return g;
    } catch (_) {
      return null;
    }
  }
}
