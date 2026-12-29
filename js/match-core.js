// 胖胖消消乐核心规则：纯逻辑无 DOM/Canvas，支持注入随机源与确定性测试
export const SIZE = 7;
export const KINDS = 6;
// 0 英短胖胖 | 1 蓝猫朋友 | 2 粉桃小猫 | 3 薄荷小鱼 | 4 奶白猫团 | 5 可可铃铛
export const TILE_NAMES = ['punpun', 'blue', 'peach', 'mint', 'milk', 'cocoa'];

export const MODES = {
  moves: { name: '三十步精选', desc: '30 步内凑出连消与彩虹猫罐头，每次五连再奖 1 步。', moves: 30 },
  timed: { name: '九十秒抢罐头', desc: '90 秒眼疾手快大扫荡，连消会奖励额外加时。', limit: 90 },
  zen: { name: '慢慢理零食', desc: '不限步数也不限时，随时存档接着摆。' },
};

export const MAX_TIMED_BONUS = 30;

const POWERS = new Set([null, 'lineH', 'lineV', 'rainbow']);

export class Match {
  constructor(mode = 'moves', rng = Math.random) {
    this.mode = MODES[mode] ? mode : 'moves';
    this.rng = rng;
    this.score = 0;
    this.moves = 0;
    this.movesLeft = MODES[this.mode].moves || 0;
    this.left = MODES[this.mode].limit || 0;
    this.time = 0;
    this.bonusTimeTotal = 0;
    this.chain = 0;
    this.maxChain = 0;
    this.clearedTotal = 0;
    this.shuffles = 0;
    this.over = false;
    this.nextId = 1;
    this.events = [];
    this.grid = [];
    this.initBoard();
  }

  emit(t, data = {}) {
    this.events.push({ t, ...data });
  }

  takeEvents() {
    const out = this.events;
    this.events = [];
    return out;
  }

  makeTile(kind, power = null) {
    return { kind, power, id: this.nextId++ };
  }

  snapshot() {
    return this.grid.map((row) => row.map((c) => (c ? { kind: c.kind, power: c.power, id: c.id } : null)));
  }

  // 生成初始无三连且至少存在一步可行解的 7x7 棋盘
  initBoard() {
    for (let attempt = 0; attempt < 60; attempt++) {
      this.grid = Array.from({ length: SIZE }, () => Array(SIZE).fill(null));
      for (let y = 0; y < SIZE; y++) {
        for (let x = 0; x < SIZE; x++) {
          const banned = new Set();
          if (x >= 2 && this.grid[y][x - 1].kind === this.grid[y][x - 2].kind) {
            banned.add(this.grid[y][x - 1].kind);
          }
          if (y >= 2 && this.grid[y - 1][x].kind === this.grid[y - 2][x].kind) {
            banned.add(this.grid[y - 1][x].kind);
          }
          const choices = [];
          for (let k = 0; k < KINDS; k++) {
            if (!banned.has(k)) choices.push(k);
          }
          const pick = choices[Math.floor(this.rng() * choices.length)];
          this.grid[y][x] = this.makeTile(pick, null);
        }
      }
      if (!this.hasAnyMatch() && this.findHint()) return;
    }
    // 兜底：强制构造一步无初消的可交换三连
    this.grid[0][0].kind = 0;
    this.grid[0][1].kind = 0;
    this.grid[0][2].kind = 1;
    this.grid[0][3].kind = 0;
    if (this.hasAnyMatch()) this.autoShuffle();
  }

  hasAnyMatch(grid = this.grid) {
    for (let y = 0; y < SIZE; y++) {
      for (let x = 0; x < SIZE - 2; x++) {
        const a = grid[y][x];
        const b = grid[y][x + 1];
        const c = grid[y][x + 2];
        if (a && b && c && a.power !== 'rainbow' && b.power !== 'rainbow' && c.power !== 'rainbow') {
          if (a.kind === b.kind && a.kind === c.kind) return true;
        }
      }
    }
    for (let x = 0; x < SIZE; x++) {
      for (let y = 0; y < SIZE - 2; y++) {
        const a = grid[y][x];
        const b = grid[y + 1][x];
        const c = grid[y + 2][x];
        if (a && b && c && a.power !== 'rainbow' && b.power !== 'rainbow' && c.power !== 'rainbow') {
          if (a.kind === b.kind && a.kind === c.kind) return true;
        }
      }
    }
    return false;
  }

  // 查找所有横向/纵向 >=3 的连续串，并把同色连通（L/T/十字/五连）合并成组
  findMatchGroups(grid = this.grid) {
    const runs = [];

    for (let y = 0; y < SIZE; y++) {
      let x = 0;
      while (x < SIZE) {
        const start = grid[y][x];
        if (!start || start.power === 'rainbow') {
          x++;
          continue;
        }
        let end = x + 1;
        while (end < SIZE && grid[y][end] && grid[y][end].power !== 'rainbow' && grid[y][end].kind === start.kind) {
          end++;
        }
        if (end - x >= 3) {
          const cells = [];
          for (let i = x; i < end; i++) cells.push([i, y]);
          runs.push({ axis: 'h', kind: start.kind, cells });
        }
        x = end;
      }
    }

    for (let x = 0; x < SIZE; x++) {
      let y = 0;
      while (y < SIZE) {
        const start = grid[y][x];
        if (!start || start.power === 'rainbow') {
          y++;
          continue;
        }
        let end = y + 1;
        while (end < SIZE && grid[end][x] && grid[end][x].power !== 'rainbow' && grid[end][x].kind === start.kind) {
          end++;
        }
        if (end - y >= 3) {
          const cells = [];
          for (let i = y; i < end; i++) cells.push([x, i]);
          runs.push({ axis: 'v', kind: start.kind, cells });
        }
        y = end;
      }
    }

    if (!runs.length) return [];

    // 合并同色且共享格子或正交相邻的消除串（覆盖 L 型、T 型、十字型）
    const used = new Array(runs.length).fill(false);
    const groups = [];

    const touches = (c1, c2) => {
      for (const [x1, y1] of c1) {
        for (const [x2, y2] of c2) {
          if (Math.abs(x1 - x2) + Math.abs(y1 - y2) <= 1) return true;
        }
      }
      return false;
    };

    for (let i = 0; i < runs.length; i++) {
      if (used[i]) continue;
      used[i] = true;
      const comp = [runs[i]];
      for (let q = 0; q < comp.length; q++) {
        const cur = comp[q];
        for (let j = i + 1; j < runs.length; j++) {
          if (!used[j] && runs[j].kind === cur.kind && touches(cur.cells, runs[j].cells)) {
            used[j] = true;
            comp.push(runs[j]);
          }
        }
      }

      const cellMap = new Map();
      const countMap = new Map();
      let hasH = false;
      let hasV = false;
      for (const r of comp) {
        if (r.axis === 'h') hasH = true;
        if (r.axis === 'v') hasV = true;
        for (const [cx, cy] of r.cells) {
          const key = cy * SIZE + cx;
          cellMap.set(key, [cx, cy]);
          countMap.set(key, (countMap.get(key) || 0) + 1);
        }
      }
      let junction = null;
      for (const [key, cnt] of countMap) {
        if (cnt > 1) {
          junction = cellMap.get(key);
          break;
        }
      }
      groups.push({
        kind: runs[i].kind,
        axis: hasH && !hasV ? 'h' : hasV && !hasH ? 'v' : 'cross',
        cells: [...cellMap.values()],
        junction,
      });
    }

    return groups;
  }

  chooseAnchor(group, focus = []) {
    for (const [fx, fy] of focus) {
      if (group.cells.some(([cx, cy]) => cx === fx && cy === fy)) return [fx, fy];
    }
    if (group.junction) return group.junction;
    return group.cells[Math.floor((group.cells.length - 1) / 2)];
  }

  // 查找一步合法交换提示（优先找三消，其次特殊道具交换）
  findHint() {
    let specialFallback = null;
    const tryPair = (x1, y1, x2, y2) => {
      const a = this.grid[y1][x1];
      const b = this.grid[y2][x2];
      if (!a || !b) return false;
      if (a.power || b.power) {
        if (!specialFallback) specialFallback = { x1, y1, x2, y2 };
      }
      this.grid[y1][x1] = b;
      this.grid[y2][x2] = a;
      const matched = this.hasAnyMatch();
      this.grid[y1][x1] = a;
      this.grid[y2][x2] = b;
      return matched;
    };

    for (let y = 0; y < SIZE; y++) {
      for (let x = 0; x < SIZE; x++) {
        if (x + 1 < SIZE && tryPair(x, y, x + 1, y)) return { x1: x, y1: y, x2: x + 1, y2: y };
        if (y + 1 < SIZE && tryPair(x, y, x, y + 1)) return { x1: x, y1: y, x2: x, y2: y + 1 };
      }
    }
    return specialFallback;
  }

  // 死局自动洗牌：保持特殊块，不产生直接三连且必定有下一步可走
  autoShuffle() {
    this.shuffles++;
    const flat = this.grid.flat();
    for (let attempt = 0; attempt < 50; attempt++) {
      for (let i = flat.length - 1; i > 0; i--) {
        const j = Math.floor(this.rng() * (i + 1));
        [flat[i], flat[j]] = [flat[j], flat[i]];
      }
      for (let y = 0; y < SIZE; y++) {
        for (let x = 0; x < SIZE; x++) {
          this.grid[y][x] = flat[y * SIZE + x];
        }
      }
      if (!this.hasAnyMatch() && this.findHint()) return;
    }

    // 极端情形兜底：保留已有特殊块，重排普通块花色
    const specials = [];
    for (let y = 0; y < SIZE; y++) {
      for (let x = 0; x < SIZE; x++) {
        if (this.grid[y][x]?.power) specials.push([x, y, this.grid[y][x]]);
      }
    }
    this.initBoard();
    for (const [x, y, tile] of specials) {
      this.grid[y][x] = tile;
    }
    if (this.hasAnyMatch()) {
      for (let y = 0; y < SIZE; y++) {
        for (let x = 0; x < SIZE; x++) {
          const c = this.grid[y][x];
          if (c.power) continue;
          for (let k = 0; k < KINDS; k++) {
            c.kind = k;
            if (!this.hasAnyMatch()) break;
          }
        }
      }
    }
    if (!this.findHint()) {
      // 7x7 放入两颗同色与一颗隔位同色必可一步成三连且无初消
      this.grid[0][0].kind = 0;
      this.grid[0][1].kind = 0;
      this.grid[0][2].kind = 1;
      this.grid[0][3].kind = 0;
      if (SIZE > 1) {
        this.grid[1][0].kind = 2;
        this.grid[1][1].kind = 3;
        this.grid[1][2].kind = 2;
        this.grid[1][3].kind = 4;
      }
    }
  }

  mostFrequentKind(exclude = new Set()) {
    const counts = new Array(KINDS).fill(0);
    for (let y = 0; y < SIZE; y++) {
      for (let x = 0; x < SIZE; x++) {
        const c = this.grid[y][x];
        if (c && c.power !== 'rainbow' && !exclude.has(y * SIZE + x)) {
          counts[c.kind]++;
        }
      }
    }
    let bestK = 0;
    for (let k = 1; k < KINDS; k++) {
      if (counts[k] > counts[bestK]) bestK = k;
    }
    return bestK;
  }

  dropAndRefill() {
    const moved = [];
    for (let x = 0; x < SIZE; x++) {
      let writeY = SIZE - 1;
      for (let y = SIZE - 1; y >= 0; y--) {
        const tile = this.grid[y][x];
        if (tile) {
          if (y !== writeY) {
            this.grid[writeY][x] = tile;
            this.grid[y][x] = null;
            moved.push({ id: tile.id, kind: tile.kind, power: tile.power, x, fromY: y, toY: writeY });
          }
          writeY--;
        }
      }
      const emptyCount = writeY + 1;
      for (let y = writeY; y >= 0; y--) {
        const fresh = this.makeTile(Math.floor(this.rng() * KINDS), null);
        this.grid[y][x] = fresh;
        moved.push({ id: fresh.id, kind: fresh.kind, power: null, x, fromY: y - emptyCount, toY: y });
      }
    }
    return moved;
  }

  swap(x1, y1, x2, y2) {
    if (this.over) return false;
    if (
      !Number.isInteger(x1) || !Number.isInteger(y1) ||
      !Number.isInteger(x2) || !Number.isInteger(y2) ||
      x1 < 0 || x1 >= SIZE || y1 < 0 || y1 >= SIZE ||
      x2 < 0 || x2 >= SIZE || y2 < 0 || y2 >= SIZE
    ) {
      return false;
    }
    if (Math.abs(x1 - x2) + Math.abs(y1 - y2) !== 1) return false;

    const tileA = this.grid[y1][x1];
    const tileB = this.grid[y2][x2];
    this.grid[y1][x1] = tileB;
    this.grid[y2][x2] = tileA;

    const specialInvolved = Boolean(tileA.power || tileB.power);
    let groups = this.findMatchGroups();
    if (!specialInvolved && groups.length === 0) {
      this.grid[y1][x1] = tileA;
      this.grid[y2][x2] = tileB;
      this.emit('badSwap', { x1, y1, x2, y2 });
      return false;
    }

    this.moves++;
    if (this.mode === 'moves') this.movesLeft = Math.max(0, this.movesLeft - 1);
    this.emit('swap', { x1, y1, x2, y2, board: this.snapshot() });

    // 注意交换后：tileA 位于 (x2, y2)，tileB 位于 (x1, y1)
    let chain = 1;
    while (chain <= 40) {
      const toClear = new Set();
      const triggered = new Set();
      const lasers = [];
      const rainbows = [];
      const created = [];

      if (chain === 1 && specialInvolved) {
        if (tileA.power === 'rainbow' && tileB.power === 'rainbow') {
          const targets = [];
          for (let y = 0; y < SIZE; y++) {
            for (let x = 0; x < SIZE; x++) {
              toClear.add(y * SIZE + x);
              targets.push([x, y]);
            }
          }
          triggered.add(y2 * SIZE + x2);
          triggered.add(y1 * SIZE + x1);
          rainbows.push({ from: [x2, y2], targetKind: -1, targets });
        } else if (tileA.power === 'rainbow' || tileB.power === 'rainbow') {
          const rbAtA = tileA.power === 'rainbow';
          const rbPos = rbAtA ? [x2, y2] : [x1, y1];
          const otherPos = rbAtA ? [x1, y1] : [x2, y2];
          const otherTile = rbAtA ? tileB : tileA;
          const targetKind = otherTile.kind;
          triggered.add(rbPos[1] * SIZE + rbPos[0]);
          toClear.add(rbPos[1] * SIZE + rbPos[0]);
          toClear.add(otherPos[1] * SIZE + otherPos[0]);
          const targets = [];
          for (let y = 0; y < SIZE; y++) {
            for (let x = 0; x < SIZE; x++) {
              const c = this.grid[y][x];
              if (c && c.power !== 'rainbow' && c.kind === targetKind) {
                toClear.add(y * SIZE + x);
                targets.push([x, y]);
              }
            }
          }
          rainbows.push({ from: rbPos, targetKind, targets });
        } else if ((tileA.power === 'lineH' || tileA.power === 'lineV') && (tileB.power === 'lineH' || tileB.power === 'lineV')) {
          // 两支逗猫激光笔互换：直接打出十字横竖全清
          triggered.add(y2 * SIZE + x2);
          triggered.add(y1 * SIZE + x1);
          lasers.push({ axis: 'h', index: y2, x: x2, y: y2 });
          lasers.push({ axis: 'v', index: x2, x: x2, y: y2 });
          for (let i = 0; i < SIZE; i++) {
            toClear.add(y2 * SIZE + i);
            toClear.add(i * SIZE + x2);
          }
          toClear.add(y1 * SIZE + x1);
        } else {
          if (tileA.power) toClear.add(y2 * SIZE + x2);
          if (tileB.power) toClear.add(y1 * SIZE + x1);
        }
      }

      const focus = chain === 1 ? [[x2, y2], [x1, y1]] : [];
      for (const grp of groups) {
        for (const [cx, cy] of grp.cells) {
          toClear.add(cy * SIZE + cx);
        }
        if (grp.cells.length >= 5) {
          const [ax, ay] = this.chooseAnchor(grp, focus);
          created.push({ x: ax, y: ay, kind: grp.kind, power: 'rainbow' });
        } else if (grp.cells.length === 4) {
          const [ax, ay] = this.chooseAnchor(grp, focus);
          const pwr = grp.axis === 'v' ? 'lineV' : 'lineH';
          created.push({ x: ax, y: ay, kind: grp.kind, power: pwr });
        }
      }

      // BFS 连锁引爆所有被卷入消除集合的激光笔与彩虹猫罐头
      let expanded = true;
      while (expanded) {
        expanded = false;
        for (const key of [...toClear]) {
          if (triggered.has(key)) continue;
          const cx = key % SIZE;
          const cy = (key / SIZE) | 0;
          const t = this.grid[cy][cx];
          if (!t || !t.power) continue;
          triggered.add(key);
          expanded = true;
          if (t.power === 'lineH') {
            lasers.push({ axis: 'h', index: cy, x: cx, y: cy });
            for (let ix = 0; ix < SIZE; ix++) toClear.add(cy * SIZE + ix);
          } else if (t.power === 'lineV') {
            lasers.push({ axis: 'v', index: cx, x: cx, y: cy });
            for (let iy = 0; iy < SIZE; iy++) toClear.add(iy * SIZE + cx);
          } else if (t.power === 'rainbow') {
            const targetKind = this.mostFrequentKind(toClear);
            const targets = [];
            for (let iy = 0; iy < SIZE; iy++) {
              for (let ix = 0; ix < SIZE; ix++) {
                const c = this.grid[iy][ix];
                if (c && c.power !== 'rainbow' && c.kind === targetKind) {
                  toClear.add(iy * SIZE + ix);
                  targets.push([ix, iy]);
                }
              }
            }
            rainbows.push({ from: [cx, cy], targetKind, targets });
          }
        }
      }

      if (toClear.size === 0) break;

      const boardBeforePop = this.snapshot();
      const cleared = [...toClear].map((key) => {
        const cx = key % SIZE;
        const cy = (key / SIZE) | 0;
        const c = this.grid[cy][cx];
        return { x: cx, y: cy, kind: c.kind, power: c.power, id: c.id };
      });

      for (const key of toClear) {
        this.grid[(key / SIZE) | 0][key % SIZE] = null;
      }

      // 放置新合成的特殊道具块（去重防同格冲突）
      const placedSpecials = [];
      const usedAnchors = new Set();
      for (const sp of created) {
        const aKey = sp.y * SIZE + sp.x;
        if (usedAnchors.has(aKey)) continue;
        usedAnchors.add(aKey);
        const tile = this.makeTile(sp.kind, sp.power);
        this.grid[sp.y][sp.x] = tile;
        placedSpecials.push({ ...sp, id: tile.id });
      }

      this.chain = chain;
      this.maxChain = Math.max(this.maxChain, chain);
      this.clearedTotal += cleared.length;

      const rainbowsMade = placedSpecials.filter((s) => s.power === 'rainbow').length;
      const linesMade = placedSpecials.length - rainbowsMade;
      const extraCleared = Math.max(0, cleared.length - 3);
      const basePts = cleared.length * 3 + extraCleared * 3 + linesMade * 22 + rainbowsMade * 55;
      const pts = Math.round(basePts * (1 + (chain - 1) * 0.38));
      this.score += pts;

      let bonusMoves = 0;
      let bonusTime = 0;
      if (this.mode === 'moves' && rainbowsMade > 0) {
        bonusMoves = rainbowsMade;
        this.movesLeft += bonusMoves;
      }
      if (this.mode === 'timed' && chain >= 2) {
        // 60 秒后连消加时平滑衰减，且单局累计加时上限 30 秒，让 90 秒抢罐头爽快收官不拖堂
        const decay = this.time <= 60 ? 1 : Math.max(0, 1 - (this.time - 60) / 40);
        const rawBonus = Math.round(1.5 * decay * 100) / 100;
        const grant = Math.round(Math.min(rawBonus, Math.max(0, MAX_TIMED_BONUS - this.bonusTimeTotal)) * 100) / 100;
        if (grant >= 0.1) {
          bonusTime = grant;
          this.bonusTimeTotal = Math.round((this.bonusTimeTotal + grant) * 100) / 100;
          this.left = Math.min(MODES.timed.limit, this.left + bonusTime);
        }
      }

      const moved = this.dropAndRefill();
      const boardAfterDrop = this.snapshot();

      this.emit('wave', {
        chain,
        cleared,
        created: placedSpecials,
        lasers,
        rainbows,
        moved,
        boardBeforePop,
        boardAfterDrop,
        pts,
        bonusMoves,
        bonusTime,
      });

      groups = this.findMatchGroups();
      if (!groups.length) break;
      chain++;
    }

    if (!this.findHint()) {
      this.autoShuffle();
      this.emit('shuffle', { board: this.snapshot() });
    }

    if (this.mode === 'moves' && this.movesLeft <= 0) {
      this.over = true;
      this.emit('over');
    }

    return true;
  }

  tick(dt) {
    if (this.over || !(dt > 0)) return;
    this.time += dt;
    if (this.mode === 'timed') {
      this.left = Math.max(0, this.left - dt);
      if (this.left <= 0) {
        this.over = true;
        this.emit('over');
      }
    }
  }

  save() {
    if (this.over) return null;
    return {
      mode: this.mode,
      score: this.score,
      moves: this.moves,
      movesLeft: this.movesLeft,
      left: this.left,
      time: this.time,
      bonusTimeTotal: this.bonusTimeTotal,
      maxChain: this.maxChain,
      clearedTotal: this.clearedTotal,
      shuffles: this.shuffles,
      nextId: this.nextId,
      grid: this.grid.map((row) => row.map((c) => [c.kind, c.power, c.id])),
    };
  }

  static restore(raw, rng = Math.random) {
    try {
      if (!raw || typeof raw !== 'object' || !MODES[raw.mode]) return null;
      const nums = ['score', 'moves', 'movesLeft', 'left', 'time', 'maxChain', 'clearedTotal', 'shuffles', 'nextId'];
      for (const k of nums) {
        if (!Number.isFinite(raw[k]) || raw[k] < 0) return null;
      }
      if (raw.mode === 'moves' && raw.movesLeft <= 0) return null;
      if (raw.mode === 'timed' && raw.left <= 0) return null;
      if (!Array.isArray(raw.grid) || raw.grid.length !== SIZE) return null;

      const g = new Match(raw.mode, rng);
      g.grid = raw.grid.map((row) => {
        if (!Array.isArray(row) || row.length !== SIZE) throw 0;
        return row.map((cell) => {
          if (!Array.isArray(cell) || cell.length < 3) throw 0;
          const [kind, power, id] = cell;
          if (!Number.isInteger(kind) || kind < 0 || kind >= KINDS) throw 0;
          if (!POWERS.has(power ?? null) || !Number.isFinite(id)) throw 0;
          return { kind, power: power ?? null, id };
        });
      });

      for (const k of nums) g[k] = raw[k];
      const bonusTotal = raw.bonusTimeTotal ?? 0;
      if (!Number.isFinite(bonusTotal) || bonusTotal < 0) return null;
      g.bonusTimeTotal = bonusTotal;
      g.chain = 0;
      g.over = false;
      g.events = [];
      if (!g.findHint()) g.autoShuffle();
      return g;
    } catch (_) {
      return null;
    }
  }
}
