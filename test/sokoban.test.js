import test from 'node:test';
import assert from 'node:assert/strict';
import { Sokoban, LEVELS, MODES } from '../js/sokoban-core.js';

const STEP_DIRS = [
  [0, -1],
  [1, 0],
  [0, 1],
  [-1, 0],
];

// 推箱级 BFS 求解器 + 精确步行路径还原，证明任意关卡可从起点一步步合法通关！
function solveSokoban(game) {
  const { w, h, walls, goals } = game;
  const size = w * h;
  const nBoxes = game.boxes.length;

  // 四角死锁剪枝：非目标格且相邻两正交方向都是墙，箱子推进去必死
  const deadCorner = new Uint8Array(size);
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      if (walls[i] || goals[i]) continue;
      const u = walls[(y - 1) * w + x];
      const d = walls[(y + 1) * w + x];
      const l = walls[y * w + (x - 1)];
      const r = walls[y * w + (x + 1)];
      if ((u && l) || (u && r) || (d && l) || (d && r)) deadCorner[i] = 1;
    }
  }

  const boxStamp = new Int32Array(size);
  let stampId = 1;

  const markBoxes = (boxes) => {
    const id = ++stampId;
    for (let i = 0; i < nBoxes; i++) boxStamp[boxes[i]] = id;
    return id;
  };

  // 2x2 实心冻结死锁剪枝：推入 destIdx 后若与墙或其他箱子拼成 2x2 块且含非目标箱子，则必死
  const is2x2Freeze = (destIdx, bid) => {
    const x = destIdx % w;
    const y = (destIdx / w) | 0;
    const solid = (cx, cy) => {
      const idx = cy * w + cx;
      return walls[idx] === 1 || idx === destIdx || boxStamp[idx] === bid;
    };
    const ungoaledBox = (cx, cy) => {
      const idx = cy * w + cx;
      return (idx === destIdx || boxStamp[idx] === bid) && !goals[idx];
    };
    for (const ox of [-1, 0]) {
      for (const oy of [-1, 0]) {
        const x0 = x + ox;
        const y0 = y + oy;
        if (x0 < 0 || y0 < 0 || x0 + 1 >= w || y0 + 1 >= h) continue;
        if (
          solid(x0, y0) &&
          solid(x0 + 1, y0) &&
          solid(x0, y0 + 1) &&
          solid(x0 + 1, y0 + 1) &&
          (ungoaledBox(x0, y0) || ungoaledBox(x0 + 1, y0) || ungoaledBox(x0, y0 + 1) || ungoaledBox(x0 + 1, y0 + 1))
        ) {
          return true;
        }
      }
    }
    return false;
  };

  const qBuf = new Int32Array(size);
  function floodPlayer(px, py, bid) {
    const start = py * w + px;
    const prev = new Int32Array(size).fill(-1);
    const dirUsed = new Int8Array(size).fill(-1);
    let qLen = 0;
    qBuf[qLen++] = start;
    prev[start] = start;
    let minCell = start;
    for (let head = 0; head < qLen; head++) {
      const cur = qBuf[head];
      if (cur < minCell) minCell = cur;
      const cx = cur % w;
      const cy = (cur / w) | 0;
      for (let k = 0; k < 4; k++) {
        const nx = cx + STEP_DIRS[k][0];
        const ny = cy + STEP_DIRS[k][1];
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        const ni = ny * w + nx;
        if (walls[ni] || prev[ni] !== -1 || boxStamp[ni] === bid) continue;
        prev[ni] = cur;
        dirUsed[ni] = k;
        qBuf[qLen++] = ni;
      }
    }
    return { prev, dirUsed, minCell, start };
  }

  function walkSteps(flood, target) {
    const seq = [];
    for (let cur = target; cur !== flood.start; cur = flood.prev[cur]) {
      seq.push(STEP_DIRS[flood.dirUsed[cur]]);
    }
    seq.reverse();
    return seq;
  }

  // 将 (minCell, sortedBoxes) 编码为 53 位以内安全整数，零字符串分配
  const encodeState = (minP, boxes) => {
    let code = minP;
    for (let i = 0; i < nBoxes; i++) code = code * size + boxes[i];
    return code;
  };

  const initBoxes = game.boxes.map((b) => b.y * w + b.x).sort((a, b) => a - b);
  const initBid = markBoxes(initBoxes);
  const initFlood = floodPlayer(game.px, game.py, initBid);

  const nodes = [{
    px: game.px,
    py: game.py,
    boxes: initBoxes,
    parent: -1,
    standIdx: -1,
    pushDir: -1,
  }];
  const visited = new Set([encodeState(initFlood.minCell, initBoxes)]);

  for (let head = 0; head < nodes.length; head++) {
    const cur = nodes[head];
    let allOnGoal = true;
    for (let i = 0; i < nBoxes; i++) {
      if (!goals[cur.boxes[i]]) {
        allOnGoal = false;
        break;
      }
    }
    if (allOnGoal) {
      const chain = [];
      for (let idx = head; idx > 0; idx = nodes[idx].parent) chain.push(nodes[idx]);
      chain.reverse();
      const fullMoves = [];
      let ppx = game.px;
      let ppy = game.py;
      let curB = initBoxes;
      for (const step of chain) {
        const bid = markBoxes(curB);
        const fl = floodPlayer(ppx, ppy, bid);
        fullMoves.push(...walkSteps(fl, step.standIdx), STEP_DIRS[step.pushDir]);
        ppx = step.px;
        ppy = step.py;
        curB = step.boxes;
      }
      return fullMoves;
    }

    const bid = markBoxes(cur.boxes);
    const flood = floodPlayer(cur.px, cur.py, bid);

    for (let bi = 0; bi < nBoxes; bi++) {
      const bPos = cur.boxes[bi];
      const bx = bPos % w;
      const by = (bPos / w) | 0;

      for (let k = 0; k < 4; k++) {
        const [dx, dy] = STEP_DIRS[k];
        const standX = bx - dx;
        const standY = by - dy;
        const destX = bx + dx;
        const destY = by + dy;
        if (standX < 0 || standY < 0 || standX >= w || standY >= h) continue;
        if (destX < 0 || destY < 0 || destX >= w || destY >= h) continue;
        const standIdx = standY * w + standX;
        const destIdx = destY * w + destX;
        if (flood.prev[standIdx] === -1) continue;
        if (walls[destIdx] || deadCorner[destIdx] || boxStamp[destIdx] === bid) continue;

        // 临时移动箱子做 2x2 冻结检测
        boxStamp[bPos] = 0;
        const frozen = is2x2Freeze(destIdx, bid);
        boxStamp[bPos] = bid;
        if (frozen) continue;

        const nextBoxes = cur.boxes.slice();
        nextBoxes[bi] = destIdx;
        nextBoxes.sort((a, b) => a - b);

        const nextBid = markBoxes(nextBoxes);
        const nextMin = floodPlayer(bx, by, nextBid).minCell;
        // 恢复当前节点箱子标记供循环继续使用
        for (let m = 0; m < nBoxes; m++) boxStamp[nextBoxes[m]] = 0;
        for (let m = 0; m < nBoxes; m++) boxStamp[cur.boxes[m]] = bid;

        const stateCode = encodeState(nextMin, nextBoxes);
        if (visited.has(stateCode)) continue;
        visited.add(stateCode);

        nodes.push({
          px: bx,
          py: by,
          boxes: nextBoxes,
          parent: head,
          standIdx,
          pushDir: k,
        });
      }
    }
  }
  return null;
}

test('全部 12 关胖胖推纸箱：箱数与阳光垫数一致，且经 BFS 求解器 100% 验证可通关！', () => {
  assert.equal(LEVELS.length, 12);
  for (let i = 0; i < LEVELS.length; i++) {
    const s = new Sokoban('tour', { level: i });
    let goalCount = 0;
    for (const v of s.goals) if (v) goalCount++;
    assert.equal(s.boxes.length, goalCount, `第 ${i + 1} 关箱子数与目标数必须相等`);
    assert.ok(s.boxes.length >= 2 && s.boxes.length <= 5);
    assert.equal(s.won, false, `第 ${i + 1} 关初始不应已通关`);

    const solution = solveSokoban(s);
    assert.ok(solution && solution.length > 0, `第 ${i + 1} 关（${s.levelName}）必须有解！`);

    // 逐步重放求出的解，验证真正触发通关
    for (const [dx, dy] of solution) {
      assert.equal(s.move(dx, dy), true);
    }
    assert.equal(s.won, true, `第 ${i + 1} 关重放解后应判定通关`);
    assert.equal(s.goalsDone, s.boxes.length);
  }
});

test('关卡难度梯度与死角检测：箱数单调递增、同箱数推箱步数循序渐进，推入死角立即标记', () => {
  let prevBoxes = 0;
  let prevPushesInTier = 0;
  for (let i = 0; i < LEVELS.length; i++) {
    const s = new Sokoban('tour', { level: i });
    assert.ok(s.boxes.length >= prevBoxes, `第 ${i + 1} 关箱数不应少于前一关`);
    // 统计最优解中的推箱次数
    const sol = solveSokoban(s);
    const probe = new Sokoban('tour', { level: i });
    for (const [dx, dy] of sol) probe.move(dx, dy);
    if (s.boxes.length === prevBoxes && s.boxes.length >= 3) {
      assert.ok(probe.pushes >= prevPushesInTier, `第 ${i + 1} 关最少推箱数 (${probe.pushes}) 应不低于同档前一关 (${prevPushesInTier})`);
    }
    prevBoxes = s.boxes.length;
    prevPushesInTier = probe.pushes;
  }

  // 死角检测：把第 1 关左侧箱子 (2,3) 向左推到墙边 (1,3)，再向下推入左下死角 (1,4)
  const d = new Sokoban('tour', { level: 0 });
  assert.equal(d.hasDeadlock(), false);
  d.move(-1, 0); // 推 (2,3) -> (1,3)，玩家到 (2,3)
  assert.equal(d.hasDeadlock(), false);
  d.move(0, -1); // (2,2)
  d.move(-1, 0); // (1,2)
  d.takeEvents();
  d.move(0, 1); // 把 (1,3) 向下推入左下两面实墙死角 (1,4)
  const pushEv = d.takeEvents().find((e) => e.t === 'push');
  assert.ok(pushEv && pushEv.deadlock === true, '推入两面墙死角应触发 deadlock 提醒');
  assert.equal(d.hasDeadlock(), true);
  d.undo();
  assert.equal(d.hasDeadlock(), false, '退一步后死角告警应立即解除');
});

test('每日一箱：同一日期确定性生成，不同日期旋转镜像变化且同样可解', () => {
  const d1 = Sokoban.daily('2026-12-29');
  const d2 = Sokoban.daily('2026-12-29');
  assert.equal(d1.levelIndex, d2.levelIndex);
  assert.equal(d1.sym, d2.sym);
  assert.ok(d1.sym >= 1 && d1.sym <= 7);

  const sol = solveSokoban(d1);
  assert.ok(sol && sol.length > 0, '每日一箱对称变换后必须完全可解');
  for (const [dx, dy] of sol) d1.move(dx, dy);
  assert.equal(d1.won, true);
});

test('无限制退一步（undo）与重摆（restart）精确还原玩家和纸箱位置', () => {
  const s = new Sokoban('tour', { level: 0 });
  const initSnap = JSON.stringify(s.save());

  assert.equal(s.move(0, -1), true); // 推箱上移
  assert.equal(s.pushes, 1);
  assert.equal(s.steps, 1);

  assert.equal(s.move(-1, 0), true); // 空走左移
  assert.equal(s.steps, 2);

  assert.equal(s.undo(), true);
  assert.equal(s.steps, 1);
  assert.equal(s.pushes, 1);

  assert.equal(s.undo(), true);
  assert.equal(s.steps, 0);
  assert.equal(s.pushes, 0);
  assert.equal(s.undo(), false);
  assert.equal(JSON.stringify(s.save()), initSnap);

  s.move(0, -1);
  s.restart();
  assert.equal(JSON.stringify(s.save()), initSnap);
});

test('智能点按寻路 tapCell：点紧邻箱子可推，点远处空地板自动绕墙走过去', () => {
  const s = new Sokoban('tour', { level: 0 });
  // (3,3) 紧邻上方 (3,2) 是纸箱，点一下直接向上推
  assert.equal(s.tapCell(3, 2), 1);
  assert.equal(s.pushes, 1);
  assert.deepEqual([s.px, s.py], [3, 2]);

  // 点远处空地板 (1, 3)，自动 BFS 绕过去
  const moved = s.tapCell(1, 3);
  assert.ok(moved >= 3);
  assert.deepEqual([s.px, s.py], [1, 3]);

  // 点紧邻右方纸箱 (2, 3) 两次，推上阳光毯 (4, 3) 赢下本关
  assert.equal(s.tapCell(2, 3), 1);
  assert.equal(s.tapCell(3, 3), 1);
  assert.equal(s.won, true);
});

test('三关连推累计总步数，以及存档读档防呆校验', () => {
  const sp = new Sokoban('sprint');
  for (let stage = 0; stage < 3; stage++) {
    assert.equal(sp.levelIndex, stage);
    const sol = solveSokoban(sp);
    assert.ok(sol);
    for (const [dx, dy] of sol) sp.move(dx, dy);
    assert.equal(sp.won, true);
    if (stage < 2) {
      assert.equal(sp.advanceSprint(), true);
      assert.equal(sp.won, false);
    }
  }
  assert.ok(sp.totalSteps > sp.steps, '三关连推应累计前三关总步数');

  const live = new Sokoban('tour', { level: 4 });
  live.move(-1, 0);
  const raw = JSON.parse(JSON.stringify(live.save()));
  const back = Sokoban.restore(raw);
  assert.ok(back);
  assert.deepEqual(JSON.parse(JSON.stringify(back.save())), raw);

  for (const bad of [
    null,
    {},
    { ...raw, mode: 'bad' },
    { ...raw, levelIndex: 99 },
    { ...raw, px: 0, py: 0 }, // 墙里
    { ...raw, boxes: [] },
    { ...raw, boxes: [raw.boxes[0], raw.boxes[0], raw.boxes[2]] }, // 重叠箱子
  ]) {
    assert.equal(Sokoban.restore(bad), null);
  }
});
