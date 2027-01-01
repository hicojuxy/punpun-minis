// 胖胖五子棋核心棋盘与战术 AI：纯逻辑无 DOM/Canvas，支持注入 rng 在 Node 中确定性测试
export const SIZE = 26;
const MID = (SIZE - 1) / 2;
export const CENTER = Math.floor(MID); // 偶数路取中央四点中靠左上的一点作为初始准星
export const EMPTY = 0;
export const PUNPUN = 1; // 先手：乳白胖胖
export const SESAME = 2; // 后手：芝麻黑猫

const stars = [5, 10, SIZE - 11, SIZE - 6];
export const STAR_POINTS = stars.flatMap(x => stars.map(y => [x, y]));

export const MODES = {
  milk: { name: '陪小奶猫下', desc: '奶猫爱扑蝴蝶，偶尔会看漏一步，轻松上手。', ai: 'milk', coat: 'milk' },
  blue: { name: '和蓝猫切磋', desc: '攻守稳健，会堵你的活三也会主动做杀。', ai: 'blue', coat: 'blue' },
  punpun: { name: '挑战大胖胖', desc: '目光如炬的猫中棋圣，算路严密善抓双杀。', ai: 'punpun', coat: 'sesame' },
  duo: { name: '双人同屏', desc: '乳白胖胖对阵芝麻黑猫，两人轮流落子。', ai: null, coat: 'sesame' },
  net: { name: '和朋友联机', desc: '各用各的手机或电脑，开个房间把号码发给对方。', ai: null, coat: 'sesame' },
};

const DIRS = [
  [1, 0],
  [0, 1],
  [1, 1],
  [1, -1],
];

function hasFive1D(line, who) {
  let run = 0;
  for (let i = 0; i < 9; i++) {
    if (line[i] === who) {
      if (++run >= 5) return true;
    } else {
      run = 0;
    }
  }
  return false;
}

function countWinSpots1D(line, who) {
  let wins = 0;
  for (let i = 0; i < 9; i++) {
    if (line[i] !== 0) continue;
    line[i] = who;
    if (hasFive1D(line, who)) wins++;
    line[i] = 0;
  }
  return wins;
}

// 评估在空位 (cx, cy) 落下 who 棋子后，四个方向形成的棋型数量
export function analyzePoint(board, cx, cy, who) {
  let fives = 0;
  let open4s = 0;
  let half4s = 0;
  let open3s = 0;
  let pureOpen3s = 0;
  let sleep3s = 0;
  let open2s = 0;
  let sleep2s = 0;

  const line = new Int8Array(9);
  for (let d = 0; d < 4; d++) {
    const dx = DIRS[d][0];
    const dy = DIRS[d][1];
    for (let k = -4; k <= 4; k++) {
      if (k === 0) {
        line[4] = who;
        continue;
      }
      const nx = cx + k * dx;
      const ny = cy + k * dy;
      line[k + 4] = nx < 0 || nx >= SIZE || ny < 0 || ny >= SIZE ? 3 : board[ny * SIZE + nx];
    }

    if (hasFive1D(line, who)) {
      fives++;
      continue;
    }

    const wins = countWinSpots1D(line, who);
    if (wins >= 2) {
      open4s++;
      continue;
    }
    if (wins === 1) {
      half4s++;
      continue;
    }

    // 检查再补一手能否形成活四或冲四（涵盖连活三 ..XXX.. 与跳活三 .XX.X.）
    let toOpen4 = 0;
    let toHalf4 = 0;
    for (let i = 1; i <= 7; i++) {
      if (line[i] !== 0) continue;
      line[i] = who;
      const w2 = countWinSpots1D(line, who);
      line[i] = 0;
      if (w2 >= 2) toOpen4++;
      else if (w2 === 1) toHalf4++;
    }
    if (toOpen4 >= 1) {
      open3s++;
      if (toOpen4 >= 2) pureOpen3s++;
      continue;
    }
    if (toHalf4 >= 1) {
      sleep3s++;
      continue;
    }

    // 检查活二 / 眠二：自身周围可用无阻挡区间 >= 5
    let L = 4;
    let R = 4;
    while (L > 0 && (line[L - 1] === 0 || line[L - 1] === who)) L--;
    while (R < 8 && (line[R + 1] === 0 || line[R + 1] === who)) R++;
    if (R - L + 1 >= 5) {
      let stones = 0;
      const s0 = Math.max(L, 2);
      const s1 = Math.min(R, 6);
      for (let i = s0; i <= s1; i++) if (line[i] === who) stones++;
      if (stones >= 2) {
        if (L < 4 && R > 4 && line[Math.max(0, 3)] !== 3 && line[Math.min(8, 5)] !== 3) open2s++;
        else sleep2s++;
      }
    }
  }

  return { fives, open4s, half4s, open3s, pureOpen3s, sleep3s, open2s, sleep2s };
}

function offensiveValue(p) {
  if (p.fives >= 1) return 20_000_000;
  if (p.open4s >= 1 || p.half4s >= 2 || (p.half4s >= 1 && p.open3s >= 1)) return 2_400_000 + p.open4s * 200_000 + p.open3s * 40_000;
  if (p.open3s >= 2) return 420_000 + p.pureOpen3s * 25_000;
  return (
    p.half4s * 18_500 +
    p.pureOpen3s * 22_000 +
    p.open3s * 16_000 +
    p.sleep3s * 2_600 +
    p.open2s * 1_650 +
    p.sleep2s * 260
  );
}

function combinedCellScore(board, x, y, me, defenseWeight = 1.0, spotEnemyForks = true) {
  const opp = 3 - me;
  const att = analyzePoint(board, x, y, me);
  if (att.fives >= 1) return 20_000_000;

  const def = analyzePoint(board, x, y, opp);
  // 按到棋盘中心的相对距离计分，扩大棋盘后边线附近的棋型仍然重要。
  const center = 504 * (1 - ((x - MID) ** 2 + (y - MID) ** 2) / MID ** 2);
  const attVal = offensiveValue(att);

  // 对手已有四子（一步成五）必堵
  if (def.fives >= 1) return 8_500_000 + attVal * 0.25 + center;
  // 我方一步成活四/双冲四/冲四活三必下
  if (att.open4s >= 1 || att.half4s >= 2 || (att.half4s >= 1 && att.open3s >= 1)) {
    return 2_500_000 + attVal * 0.2 + center;
  }
  // 对手已有活三（下一步变活四）必堵；对手未成型的双冲四/冲四活三潜在交点仅宗师级提前预判封锁
  if (def.open4s >= 1 || (spotEnemyForks && (def.half4s >= 2 || (def.half4s >= 1 && def.open3s >= 1)))) {
    return 1_050_000 + def.open4s * 120_000 + attVal * 0.45 + center;
  }
  // 我方双三杀招优先；对手潜在双三交点仅宗师级提前卡位
  if (att.open3s >= 2) return 450_000 + attVal * 0.25 + center;
  if (spotEnemyForks && def.open3s >= 2) return 310_000 + attVal * 0.45 + center;

  // 注意：def.open3s 表示对手目前只有「二子」、占此点才会变活三；进攻争先做活三/冲四必须明显高于被动贴堵二子，否则双方只会把棋盘堵死和棋
  const defVal =
    def.half4s * 5_800 +
    def.pureOpen3s * 7_200 +
    def.open3s * 5_400 +
    def.sleep3s * 950 +
    def.open2s * 420 +
    def.sleep2s * 90;

  return attVal + defVal * defenseWeight + center;
}

export class Gomoku {
  constructor(mode = 'blue', rng = Math.random) {
    this.mode = MODES[mode] ? mode : 'blue';
    this.rng = rng;
    this.board = new Uint8Array(SIZE * SIZE);
    this.moves = []; // [[x, y, who], ...]
    this.turn = PUNPUN;
    this.winner = 0;
    this.draw = false;
    this.over = false;
    this.winLine = [];
    this.time = 0;
    this.hints = 0;
    this.undos = 0;
    this.lastHint = null;
    this.events = [];
  }

  get isAI() {
    return Boolean(MODES[this.mode].ai);
  }

  emit(t, data = {}) {
    this.events.push({ t, ...data });
  }

  takeEvents() {
    const e = this.events;
    this.events = [];
    return e;
  }

  inBounds(x, y) {
    return Number.isInteger(x) && Number.isInteger(y) && x >= 0 && x < SIZE && y >= 0 && y < SIZE;
  }

  at(x, y) {
    return this.inBounds(x, y) ? this.board[y * SIZE + x] : -1;
  }

  lastMove() {
    return this.moves.length ? this.moves[this.moves.length - 1] : null;
  }

  movesOf(who) {
    let n = 0;
    for (const m of this.moves) if (m[2] === who) n++;
    return n;
  }

  checkWinAt(x, y, who) {
    let bestLine = null;
    for (const [dx, dy] of DIRS) {
      const line = [[x, y]];
      for (let s = 1; s < SIZE; s++) {
        const nx = x - dx * s;
        const ny = y - dy * s;
        if (this.at(nx, ny) === who) line.unshift([nx, ny]);
        else break;
      }
      for (let s = 1; s < SIZE; s++) {
        const nx = x + dx * s;
        const ny = y + dy * s;
        if (this.at(nx, ny) === who) line.push([nx, ny]);
        else break;
      }
      if (line.length >= 5 && (!bestLine || line.length > bestLine.length)) {
        bestLine = line;
      }
    }
    return bestLine;
  }

  place(x, y) {
    if (this.over || !this.inBounds(x, y) || this.board[y * SIZE + x] !== EMPTY) return false;
    const who = this.turn;
    this.board[y * SIZE + x] = who;
    this.moves.push([x, y, who]);
    this.lastHint = null;

    const winLine = this.checkWinAt(x, y, who);
    if (winLine) {
      this.winner = who;
      this.winLine = winLine;
      this.over = true;
      this.emit('place', { x, y, who });
      this.emit('win', { winner: who, winLine });
      return true;
    }

    if (this.moves.length >= SIZE * SIZE) {
      this.winner = 0;
      this.draw = true;
      this.over = true;
      this.emit('place', { x, y, who });
      this.emit('draw');
      return true;
    }

    this.turn = who === PUNPUN ? SESAME : PUNPUN;
    this.emit('place', { x, y, who });
    return true;
  }

  undo() {
    if (this.over || this.moves.length === 0) return false;
    if (this.isAI) {
      // AI 尚未落子（玩家刚下完还在等 AI 思考）时撤回 1 步；轮到玩家时撤回 AI+玩家共 2 步
      if (this.turn === SESAME) {
        const m = this.moves.pop();
        this.board[m[1] * SIZE + m[0]] = EMPTY;
        this.turn = PUNPUN;
      } else {
        if (this.moves.length < 2) return false;
        const m2 = this.moves.pop();
        const m1 = this.moves.pop();
        this.board[m2[1] * SIZE + m2[0]] = EMPTY;
        this.board[m1[1] * SIZE + m1[0]] = EMPTY;
        this.turn = PUNPUN;
      }
    } else {
      const m = this.moves.pop();
      this.board[m[1] * SIZE + m[0]] = EMPTY;
      this.turn = m[2];
    }
    this.lastHint = null;
    this.undos++;
    this.emit('undo');
    return true;
  }

  // 收集已有棋子切比雪夫距离 <= 2 内的候选空交叉点
  candidates(radius = 2) {
    if (this.moves.length === 0) return [[CENTER, CENTER]];
    const seen = new Uint8Array(SIZE * SIZE);
    const list = [];
    for (const [mx, my] of this.moves) {
      const x0 = Math.max(0, mx - radius);
      const x1 = Math.min(SIZE - 1, mx + radius);
      const y0 = Math.max(0, my - radius);
      const y1 = Math.min(SIZE - 1, my + radius);
      for (let y = y0; y <= y1; y++) {
        for (let x = x0; x <= x1; x++) {
          const idx = y * SIZE + x;
          if (!seen[idx] && this.board[idx] === EMPTY) {
            seen[idx] = 1;
            list.push([x, y]);
          }
        }
      }
    }
    if (list.length === 0) {
      for (let i = 0; i < SIZE * SIZE; i++) {
        if (this.board[i] === EMPTY) list.push([i % SIZE, Math.floor(i / SIZE)]);
      }
    }
    return list;
  }

  // 检测某方在当前盘面上是否拥有一步成五或活四威胁（供头像表情联动）
  hasUrgentThreat(who) {
    if (this.over || this.moves.length < 4) return false;
    const cands = this.candidates(2);
    for (const [x, y] of cands) {
      const p = analyzePoint(this.board, x, y, who);
      if (p.fives >= 1 || p.open4s >= 1) return true;
    }
    return false;
  }

  chooseMove(level = 'punpun', me = this.turn) {
    if (this.over) return null;
    if (this.moves.length === 0) return { x: CENTER, y: CENTER };
    // 第二手在首子周围一圈落子
    if (this.moves.length === 1 && level !== 'punpun') {
      const [fx, fy] = this.moves[0];
      const around = [];
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          if (!dx && !dy) continue;
          const nx = fx + dx;
          const ny = fy + dy;
          if (this.inBounds(nx, ny)) around.push({ x: nx, y: ny });
        }
      }
      if (around.length) return around[Math.floor(this.rng() * around.length)];
    }

    const cands = this.candidates(2);
    const defWeight = level === 'milk' ? 0.55 : level === 'blue' ? 0.96 : 1.08;
    const spotForks = level === 'punpun';
    const scored = cands.map(([x, y]) => ({
      x,
      y,
      score: combinedCellScore(this.board, x, y, me, defWeight, spotForks),
    }));
    scored.sort((a, b) => b.score - a.score);

    // 1. 一步成五必下（所有难度都不错过眼前直接连五，小奶猫也有 96% 概率看到）
    if (scored[0].score >= 20_000_000) {
      if (level !== 'milk' || this.rng() < 0.96 || scored.length === 1) {
        return { x: scored[0].x, y: scored[0].y };
      }
    }

    // 2. 对手一步成五必堵（小奶猫 91% 会堵住明摆着的四连，其余难度 100% 严防）
    if (scored[0].score >= 8_000_000) {
      if (level !== 'milk' || this.rng() < 0.91 || scored.length === 1) {
        return { x: scored[0].x, y: scored[0].y };
      }
    }

    // 3. 小奶猫（Easy）：爱扑蝴蝶追自己的棋子，约三成时候会看漏对手刚搭起的间接活三，给新手 45%~70% 舒适胜率
    if (level === 'milk') {
      if (scored[0].score >= 1_000_000 && this.rng() < 0.7) {
        return { x: scored[0].x, y: scored[0].y };
      }
      const nonUrgent = scored.filter((c) => c.score < 1_000_000);
      const baseList = nonUrgent.length > 0 && this.rng() < 0.62 ? nonUrgent : scored;
      const k = Math.min(baseList.length, 3);
      const pick = baseList[Math.floor(this.rng() * k)] || scored[0];
      return { x: pick.x, y: pick.y };
    }

    // 4. 蓝猫（Normal）：稳健俱乐部棋手，可靠封堵对手已成型的活三与冲四，也可被精巧双三设计击败
    if (level === 'blue') {
      const best = scored[0];
      if (best.score >= 440_000 || scored.length === 1) return { x: best.x, y: best.y };
      const margin = Math.max(1200, Math.abs(best.score) * 0.14);
      const close = scored.filter((c) => c.score >= best.score - margin).slice(0, 3);
      const pick = close[Math.floor(this.rng() * close.length)] || best;
      return { x: pick.x, y: pick.y };
    }

    // 5. 大胖胖（Hard / Hint）：全候选无盲区 2 层攻防 + 冲四强制应手算路，精准识破/构造双三与冲四活三杀棋
    if (scored[0].score >= 2_400_000 || scored.length === 1) {
      return { x: scored[0].x, y: scored[0].y };
    }

    const opp = 3 - me;
    const topK = scored.slice(0, Math.min(12, scored.length));
    let bestMove = topK[0];
    let bestVal = -Infinity;

    for (const m1 of topK) {
      const idx1 = m1.y * SIZE + m1.x;
      this.board[idx1] = me;

      let oppCanWinNow = false;
      let oppMaxOff = 0;
      let myBestNext = 0;
      let mySecondNext = 0;
      const checked = new Uint8Array(SIZE * SIZE);
      const myWinSpots = [];

      const inspectReply = (rx, ry) => {
        const rIdx = ry * SIZE + rx;
        if (checked[rIdx] || this.board[rIdx] !== EMPTY) return;
        checked[rIdx] = 1;
        const oppAtt = analyzePoint(this.board, rx, ry, opp);
        if (oppAtt.fives >= 1) {
          oppCanWinNow = true;
          return;
        }
        const oppOff = offensiveValue(oppAtt);
        if (oppOff > oppMaxOff) oppMaxOff = oppOff;
        const myNext = analyzePoint(this.board, rx, ry, me);
        if (myNext.fives >= 1) {
          myWinSpots.push([rx, ry, oppOff]);
        } else {
          const myOff = offensiveValue(myNext);
          if (myOff > myBestNext) {
            mySecondNext = myBestNext;
            myBestNext = myOff;
          } else if (myOff > mySecondNext) {
            mySecondNext = myOff;
          }
        }
      };

      // 扫描全盘活跃候选点 + m1 四轴延伸点，彻底消除 2 层视野盲区
      for (const m2 of scored) inspectReply(m2.x, m2.y);
      for (const [dx, dy] of DIRS) {
        for (let k = -4; k <= 4; k++) {
          if (!k) continue;
          const nx = m1.x + dx * k;
          const ny = m1.y + dy * k;
          if (this.inBounds(nx, ny)) inspectReply(nx, ny);
        }
      }

      let val;
      if (oppCanWinNow) {
        val = -18_000_000 + m1.score * 0.01;
      } else if (myWinSpots.length >= 2) {
        val = 6_000_000 + m1.score;
      } else if (myWinSpots.length === 1) {
        const [bx, by, oppForcedOff] = myWinSpots[0];
        if (oppForcedOff >= 20_000_000) {
          val = -16_000_000;
        } else {
          const bIdx = by * SIZE + bx;
          this.board[bIdx] = opp;
          let myFollowUp = 0;
          for (const f of topK) {
            if ((f.x === m1.x && f.y === m1.y) || (f.x === bx && f.y === by)) continue;
            const fv = offensiveValue(analyzePoint(this.board, f.x, f.y, me));
            if (fv > myFollowUp) myFollowUp = fv;
          }
          for (const [dx, dy] of DIRS) {
            for (let k = -3; k <= 3; k++) {
              if (!k) continue;
              const fx = m1.x + dx * k;
              const fy = m1.y + dy * k;
              if (!this.inBounds(fx, fy) || this.board[fy * SIZE + fx] !== EMPTY) continue;
              const fv = offensiveValue(analyzePoint(this.board, fx, fy, me));
              if (fv > myFollowUp) myFollowUp = fv;
            }
          }
          this.board[bIdx] = EMPTY;
          // 若冲四被挡后我方不能立即连出活四必杀，则对手原有的活三/冲四威胁依然有效，绝不盲目乱冲四漏防
          const residualOpp = myFollowUp >= 2_400_000 ? oppForcedOff : Math.max(oppMaxOff, oppForcedOff);
          val = m1.score + myFollowUp * 0.78 - residualOpp * 0.95;
        }
      } else {
        // 非先手：奖励构造双杀网络（mySecondNext 代表对手堵掉最强点后我方仍保留的第二杀点），同时压制对手最强反击
        val = m1.score + myBestNext * 0.24 + mySecondNext * 0.62 - oppMaxOff * 0.92;
      }

      this.board[idx1] = EMPTY;
      if (val > bestVal) {
        bestVal = val;
        bestMove = m1;
      }
    }

    return { x: bestMove.x, y: bestMove.y };
  }

  aiMove() {
    if (this.over || !this.isAI || this.turn !== SESAME) return null;
    const choice = this.chooseMove(MODES[this.mode].ai, SESAME);
    if (!choice) return null;
    this.place(choice.x, choice.y);
    return choice;
  }

  hint() {
    if (!this.isAI || this.over || this.turn !== PUNPUN) return null;
    const choice = this.chooseMove('punpun', this.turn);
    if (!choice) return null;
    this.hints++;
    this.lastHint = choice;
    this.emit('hint', choice);
    return choice;
  }

  tick(dt) {
    if (!this.over && dt > 0) this.time += dt;
  }

  save() {
    if (this.over || this.moves.length === 0) return null;
    return {
      mode: this.mode,
      moves: this.moves.map(([x, y, w]) => [x, y, w]),
      turn: this.turn,
      time: this.time,
      hints: this.hints,
      undos: this.undos,
    };
  }

  static restore(raw, rng = Math.random) {
    try {
      if (!raw || typeof raw !== 'object' || !MODES[raw.mode]) return null;
      if (!Array.isArray(raw.moves) || raw.moves.length < 1 || raw.moves.length >= SIZE * SIZE) return null;
      for (const k of ['time', 'hints', 'undos']) {
        if (!Number.isFinite(raw[k]) || raw[k] < 0) return null;
      }

      const g = new Gomoku(raw.mode, rng);
      for (const m of raw.moves) {
        if (!Array.isArray(m) || m.length !== 3) return null;
        const [x, y, who] = m;
        if (who !== g.turn || !g.inBounds(x, y) || g.at(x, y) !== EMPTY) return null;
        if (!g.place(x, y) || g.over) return null;
      }
      if (raw.turn !== g.turn) return null;
      g.time = raw.time;
      g.hints = Math.floor(raw.hints);
      g.undos = Math.floor(raw.undos);
      g.events = [];
      return g;
    } catch (_) {
      return null;
    }
  }
}
