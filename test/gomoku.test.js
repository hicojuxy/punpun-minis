import test from 'node:test';
import assert from 'node:assert/strict';
import { Gomoku, SIZE, CENTER, STAR_POINTS, PUNPUN, SESAME } from '../js/gomoku-core.js';
import { rngFrom } from '../js/util.js';

function setupBoard(mode, stones, rng = rngFrom('gomoku')) {
  const g = new Gomoku(mode, rng);
  for (const [x, y, who] of stones) {
    g.turn = who;
    assert.equal(g.place(x, y), true, `应在 (${x},${y}) 成功放置 ${who}`);
  }
  return g;
}

test('四个轴向五子连珠与长连判定：横、竖、正斜、反斜均准确返回 winLine', () => {
  const axes = [
    [[2, 6], [3, 6], [4, 6], [5, 6], [6, 6]], // 横向
    [[6, 1], [6, 2], [6, 3], [6, 4], [6, 5]], // 纵向
    [[1, 1], [2, 2], [3, 3], [4, 4], [5, 5]], // 正斜 \
    [[4, 6], [5, 5], [6, 4], [7, 3], [8, 2]], // 反斜 /
  ];

  for (const line of axes) {
    const g = new Gomoku('duo');
    for (let i = 0; i < 4; i++) {
      assert.ok(g.place(line[i][0], line[i][1])); // 胖胖
      assert.ok(g.place(i, 12)); // 黑猫垫步
    }
    assert.ok(g.place(line[4][0], line[4][1]));
    assert.equal(g.over, true);
    assert.equal(g.winner, PUNPUN);
    assert.equal(g.winLine.length, 5);
    assert.deepEqual(g.winLine, line);
  }

  // 六连长连同样判胜并返回全部 6 个坐标
  const overline = setupBoard('duo', [
    [2, 5, PUNPUN], [3, 5, PUNPUN], [4, 5, PUNPUN], [5, 5, PUNPUN],
    [7, 5, PUNPUN],
  ]);
  overline.turn = PUNPUN;
  overline.place(6, 5);
  assert.equal(overline.over, true);
  assert.equal(overline.winLine.length, 6);
});

test('26×26 棋盘的星位对称，开局居中，最远角落也能存盘和连五', () => {
  assert.equal(SIZE, 26);
  for (const [x, y] of STAR_POINTS) {
    assert.ok(STAR_POINTS.some(([a, b]) => a === SIZE - 1 - x && b === SIZE - 1 - y));
  }
  const g = new Gomoku('blue');
  assert.equal(g.board.length, 676);
  assert.deepEqual(g.hint(), { x: CENTER, y: CENTER });
  assert.ok(Math.abs(CENTER - 12.5) <= .5);
  for (let i = 0; i < 4; i++) {
    assert.ok(g.place(21 + i, 25));
    assert.ok(g.place(i, 0));
  }
  const restored = Gomoku.restore(g.save());
  assert.equal(restored.place(26, 25), false);
  assert.equal(restored.place(25, 26), false);
  assert.equal(restored.place(25, 25), true);
  assert.equal(restored.winner, PUNPUN);
});

test('只有人机对局的玩家回合能支招', () => {
  for (const mode of ['net', 'duo']) {
    const g = new Gomoku(mode);
    assert.equal(g.hint(), null);
    g.place(25, 25);
    assert.equal(g.hint(), null);
    assert.equal(g.lastHint, null);
    assert.equal(g.hints, 0);
    assert.deepEqual(g.takeEvents().map(e => e.t), ['place']);
  }
  for (const mode of ['milk', 'blue', 'punpun']) {
    const g = new Gomoku(mode);
    const h = g.hint();
    assert.ok(g.place(h.x, h.y));
    assert.equal(g.hint(), null);
    assert.equal(g.hints, 1);
  }
});

test('676 格下满无五连时判为平局', () => {
  const g = new Gomoku('duo');
  // 每两列翻转一次的 2×1 色块图案，保证横竖斜最多连 3 子绝不成 5
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const who = ((Math.floor(x / 2) + y) % 2 === 0) ? PUNPUN : SESAME;
      g.turn = who;
      assert.ok(g.place(x, y));
      if (g.moves.length < SIZE * SIZE) assert.equal(g.over, false, `第 ${g.moves.length} 手不应提前分胜负`);
    }
  }
  assert.equal(g.over, true);
  assert.equal(g.draw, true);
  assert.equal(g.winner, 0);
});

test('战术 AI：优先自己一步成五，严防对手冲四、连活三与跳活三，且单步耗时 < 15ms', () => {
  // 1. 自己有四连与对手有四连同时存在时，AI 必须果断自己成五获胜！
  const winNow = setupBoard('punpun', [
    [3, 4, SESAME], [4, 4, SESAME], [5, 4, SESAME], [6, 4, SESAME],
    [3, 8, PUNPUN], [4, 8, PUNPUN], [5, 8, PUNPUN], [6, 8, PUNPUN],
  ]);
  winNow.turn = SESAME;
  const t0 = performance.now();
  const mWin = winNow.aiMove();
  const elapsed = performance.now() - t0;
  assert.ok(elapsed < 15, `AI 计算应极快 (<15ms)，实际 ${elapsed.toFixed(2)}ms`);
  assert.ok((mWin.x === 2 || mWin.x === 7) && mWin.y === 4);
  assert.equal(winNow.winner, SESAME);

  // 2. 对手跳冲四（OO.OO）中间缺口必堵
  const gapFour = setupBoard('blue', [
    [3, 6, PUNPUN], [4, 6, PUNPUN], [6, 6, PUNPUN], [7, 6, PUNPUN],
    [5, 5, SESAME], [6, 5, SESAME],
  ]);
  gapFour.turn = SESAME;
  const mGap4 = gapFour.aiMove();
  assert.deepEqual(mGap4, { x: 5, y: 6 }, '蓝猫应精准堵住跳冲四缺口');

  // 3. 对手连活三（..OOO..）两端必堵其一
  for (const mode of ['blue', 'punpun']) {
    const openThree = setupBoard(mode, [
      [4, 6, PUNPUN], [5, 6, PUNPUN], [6, 6, PUNPUN],
      [5, 4, SESAME], [6, 4, SESAME],
    ]);
    openThree.turn = SESAME;
    const mBlock3 = openThree.aiMove();
    assert.equal(mBlock3.y, 6);
    assert.ok(mBlock3.x === 3 || mBlock3.x === 7, `${mode} 必须堵住对手活三两端，实际落在 (${mBlock3.x},${mBlock3.y})`);
  }

  // 4. 对手跳活三（..OO.O..）大胖胖精准卡位
  const jumpThree = setupBoard('punpun', [
    [4, 7, PUNPUN], [5, 7, PUNPUN], [7, 7, PUNPUN],
    [5, 5, SESAME], [6, 5, SESAME],
  ]);
  jumpThree.turn = SESAME;
  const mJump3 = jumpThree.aiMove();
  assert.equal(mJump3.y, 7);
  assert.ok([3, 6, 8].includes(mJump3.x), `大胖胖应封堵跳活三要害，实际 (${mJump3.x},${mJump3.y})`);

  // 5. 大胖胖主动找出双活三交点必杀，且边角满盘负位置分下蓝猫/大胖胖均不越界报错
  const forkBoard = setupBoard('punpun', [
    [5, 6, SESAME], [7, 6, SESAME],
    [6, 5, SESAME], [6, 7, SESAME],
    [2, 2, PUNPUN], [2, 3, PUNPUN], [9, 9, PUNPUN],
  ]);
  forkBoard.turn = SESAME;
  const tFork = performance.now();
  const mFork = forkBoard.aiMove();
  assert.ok(performance.now() - tFork < 25, '双三算杀应严格 < 25ms');
  assert.deepEqual(mFork, { x: 6, y: 6 }, '大胖胖应一击占住十字双活三交点');

  // 边角残局（仅剩边角负中心权重空位）蓝猫绝不返回 undefined
  const crowded = new Gomoku('blue', rngFrom('edge-safe'));
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      if ((x === 0 && y === 0) || (x === SIZE - 1 && y === SIZE - 1)) continue;
      crowded.board[y * SIZE + x] = ((Math.floor(x / 2) + y) % 2 === 0) ? PUNPUN : SESAME;
      crowded.moves.push([x, y, crowded.board[y * SIZE + x]]);
    }
  }
  crowded.turn = SESAME;
  const edgeMove = crowded.chooseMove('blue', SESAME);
  assert.ok(edgeMove && (edgeMove.x === 0 || edgeMove.x === SIZE - 1));
});

test('悔棋与支招：人机模式悔棋一次撤回一轮回到玩家，双人模式撤回一子；支招指向制胜点', () => {
  // 人机模式悔棋
  const vsAi = new Gomoku('blue', rngFrom('undo'));
  vsAi.place(6, 6);
  vsAi.aiMove();
  assert.equal(vsAi.moves.length, 2);
  assert.equal(vsAi.turn, PUNPUN);
  assert.equal(vsAi.undo(), true);
  assert.equal(vsAi.moves.length, 0);
  assert.equal(vsAi.turn, PUNPUN);
  assert.equal(vsAi.at(6, 6), 0);

  // 玩家刚落子、AI 还没落子时点悔棋：只撤回玩家刚下的那颗
  vsAi.place(5, 5);
  assert.equal(vsAi.turn, SESAME);
  assert.equal(vsAi.undo(), true);
  assert.equal(vsAi.moves.length, 0);
  assert.equal(vsAi.turn, PUNPUN);

  // 双人模式悔棋：每次只撤回 1 颗并切换回上一手棋手
  const duo = new Gomoku('duo');
  duo.place(6, 6);
  duo.place(7, 6);
  assert.equal(duo.undo(), true);
  assert.equal(duo.moves.length, 1);
  assert.equal(duo.turn, SESAME);
  assert.equal(duo.at(7, 6), 0);

  // 支一招：找出一步双活三 / 必胜要害点
  const puzzle = setupBoard('punpun', [
    [4, 6, PUNPUN], [5, 6, PUNPUN], [6, 6, PUNPUN], [7, 6, PUNPUN],
    [4, 5, SESAME], [5, 5, SESAME], [6, 5, SESAME],
  ]);
  puzzle.turn = PUNPUN;
  const h = puzzle.hint();
  assert.ok(h);
  assert.equal(h.y, 6);
  assert.ok(h.x === 3 || h.x === 8, '支一招应直接指出成五落点');
});

test('存档与读档：完整还原棋谱与计数，非法或已终局棋谱安全返回 null', () => {
  const g = new Gomoku('punpun', rngFrom('save'));
  g.place(6, 6);
  g.aiMove();
  g.place(5, 7);
  g.aiMove();
  g.hint();
  g.tick(12.5);

  const saved = JSON.parse(JSON.stringify(g.save()));
  assert.ok(saved);
  const restored = Gomoku.restore(saved);
  assert.ok(restored);
  assert.deepEqual(restored.save(), saved);

  for (const bad of [
    null,
    'bad',
    {},
    { ...saved, mode: 'invalid' },
    { ...saved, moves: [] },
    { ...saved, moves: [[6, 6, PUNPUN], [6, 6, SESAME]] }, // 重复占格
    { ...saved, moves: [[6, 6, SESAME]] }, // 先后手错乱
    { ...saved, moves: [[99, 0, PUNPUN]] }, // 越界
    { ...saved, turn: SESAME }, // turn 与 moves 数量不匹配
  ]) {
    assert.equal(Gomoku.restore(bad), null);
  }
});
