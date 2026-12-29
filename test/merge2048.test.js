import test from 'node:test';
import assert from 'node:assert/strict';
import { Merge2048, MODES, TIERS, UNDO_MAX, tierOf } from '../js/merge2048-core.js';
import { rngFrom } from '../js/util.js';

const countTiles = (grid) => grid.flat().filter((v) => v > 0).length;

test('初始状态与 11 阶萌猫形态定义完整', () => {
  const g = new Merge2048('classic', rngFrom('init'));
  assert.equal(g.size, 4);
  assert.equal(countTiles(g.grid), 2);
  assert.equal(g.undos, 1);
  assert.equal(g.moves, 0);
  assert.equal(Object.keys(TIERS).length, 11);
  assert.equal(tierOf(2).name, '小鱼干');
  assert.equal(tierOf(512).name, '围巾胖');
  assert.equal(tierOf(2048).name, '真神大胖胖');
  assert.equal(tierOf(4096).name, '真神大胖胖');

  const big = new Merge2048('big', rngFrom('big'));
  assert.equal(big.size, 5);
  assert.equal(countTiles(big.grid), 2);
});

test('标准 2048 滑动与单次合并规则：每块每步最多合并一次，盘面未变不刷块', () => {
  const g = new Merge2048('classic', () => 0); // 固定刷在第一个空格，值为 2
  g.grid = [
    [2, 2, 2, 2],
    [4, 2, 2, 0],
    [0, 2, 2, 2],
    [0, 0, 0, 0],
  ];
  g.takeEvents();

  // 向左滑：[2,2,2,2] -> [4,4,0,0]；[4,2,2,0] -> [4,4,0,0]（不会二次连合成 8）；[0,2,2,2] -> [4,2,0,0]
  assert.equal(g.slide('left'), true);
  assert.deepEqual(g.grid[0].slice(0, 2), [4, 4]);
  assert.deepEqual(g.grid[1].slice(0, 2), [4, 4]);
  assert.deepEqual(g.grid[2].slice(0, 2), [4, 2]);
  assert.equal(g.score, 4 + 4 + 4 + 4);
  assert.equal(g.moves, 1);

  const ev = g.takeEvents().find((e) => e.t === 'move');
  assert.ok(ev && ev.moved.length > 0 && ev.merged.length === 4 && ev.spawned);

  // 向右滑验证优先靠右合并：[0, 2, 2, 2] -> [0, 0, 2, 4]
  g.grid = [
    [0, 2, 2, 2],
    [0, 0, 0, 0],
    [0, 0, 0, 0],
    [0, 0, 0, 0],
  ];
  assert.equal(g.slide('right'), true);
  assert.equal(g.grid[0][2], 2);
  assert.equal(g.grid[0][3], 4);

  // 盘面完全贴边且无可合并块时，继续同向滑动返回 false，不加步数、不刷块
  g.grid = [
    [2, 4, 0, 0],
    [8, 0, 0, 0],
    [0, 0, 0, 0],
    [0, 0, 0, 0],
  ];
  const movesBefore = g.moves;
  assert.equal(g.slide('left'), false);
  assert.equal(g.moves, movesBefore);
  assert.equal(countTiles(g.grid), 3);
});

test('拍垫悔步：开局 1 次，合出 128+ 奖励 +1（上限 2 次），退回上一步盘面与分数', () => {
  const g = new Merge2048('classic', rngFrom('undo'));
  g.grid = [
    [64, 64, 0, 0],
    [2, 0, 0, 0],
    [0, 0, 0, 0],
    [0, 0, 0, 0],
  ];
  g.score = 500;
  g.undos = 1;

  const snap = g.grid.map((r) => [...r]);
  assert.equal(g.slide('left'), true);
  assert.equal(g.grid[0][0], 128);
  assert.equal(g.score, 628);
  assert.equal(g.undos, 2, '合出 128 应增加 1 次悔步并达上限 2');

  // 再合出 256 也不会超过上限 2
  g.grid[0][1] = 128;
  assert.equal(g.slide('left'), true);
  assert.equal(g.undos, UNDO_MAX);

  // 悔一步退回刚才滑之前的状态，消耗 1 次
  const prevScore = 628;
  assert.equal(g.undo(), true);
  assert.equal(g.score, prevScore);
  assert.equal(g.undos, 1);
  // 不能连续悔两步
  assert.equal(g.undo(), false);

  // 用完最后 1 次悔步
  g.grid = snap.map((r) => [...r]);
  g.score = 500;
  g.undos = 1;
  g.slide('down');
  assert.equal(g.undo(), true);
  assert.deepEqual(g.grid, snap);
  assert.equal(g.score, 500);
  assert.equal(g.undos, 0);
  assert.equal(g.undo(), false);

  // 防刷悔步经济校验：反复撤销并重合同一手 64+64->128 不会无限白嫖悔步次数
  const farm = new Merge2048('classic', rngFrom('no-farm'));
  farm.grid = [
    [64, 64, 0, 0],
    [2, 0, 0, 0],
    [0, 0, 0, 0],
    [0, 0, 0, 0],
  ];
  farm.undos = 1;
  assert.equal(farm.slide('left'), true); // 首次合出 128：1 -> 2
  assert.equal(farm.undos, 2);
  assert.equal(farm.undo(), true); // 消耗 1 次：2 -> 1
  assert.equal(farm.undos, 1);
  assert.equal(farm.slide('left'), true); // 同一拍重滑合出 128 不重复发放：保持 1
  assert.equal(farm.undos, 1);
  assert.equal(farm.undo(), true); // 消耗最后 1 次：1 -> 0
  assert.equal(farm.undos, 0);
  assert.equal(farm.slide('left'), true); // 仍不发放：保持 0
  assert.equal(farm.undos, 0);
  assert.equal(farm.undo(), false);
});

test('达成 2048 触发庆祝里程碑且不中断游戏，无路可走才结束', () => {
  const g = new Merge2048('classic', rngFrom('2048'));
  g.grid = [
    [1024, 1024, 0, 0],
    [4, 8, 0, 0],
    [0, 0, 0, 0],
    [0, 0, 0, 0],
  ];
  g.takeEvents();
  assert.equal(g.slide('left'), true);
  const events = g.takeEvents();
  assert.ok(events.some((e) => e.t === 'milestone' && e.value === 2048));
  assert.equal(g.reached2048, true);
  assert.equal(g.over, false, '合出 2048 后仍可继续冲击更高分');

  // 只剩最后一步合并后满盘死局 -> 触发 over
  g.grid = [
    [2, 2, 8, 16],
    [32, 64, 128, 256],
    [4, 16, 32, 64],
    [8, 128, 256, 512],
  ];
  const fixed = new Merge2048('classic', () => 0.99); // 新刷出 4 填在唯一空位 [0,3]
  fixed.grid = g.grid.map((r) => [...r]);
  assert.equal(fixed.slide('left'), true); // 第一行变 [4, 8, 16, 新刷的 4]，全盘无相邻同值
  assert.equal(fixed.over, true);
  assert.ok(fixed.takeEvents().some((e) => e.t === 'over' && e.reason === 'stuck'));
});

test('百步冲分与大猫别墅模式：100 步准时收工，5×5 可刷出 4 与 8', () => {
  const steps = new Merge2048('steps', rngFrom('steps'));
  steps.moves = 99;
  steps.grid = [
    [2, 2, 0, 0],
    [0, 0, 0, 0],
    [0, 0, 0, 0],
    [0, 0, 0, 0],
  ];
  steps.takeEvents();
  assert.equal(steps.slide('left'), true);
  assert.equal(steps.moves, 100);
  assert.equal(steps.stepsLeft, 0);
  assert.equal(steps.over, true);
  assert.ok(steps.takeEvents().some((e) => e.t === 'over' && e.reason === 'steps'));

  // 百步冲分刷出 8/16/32 高阶起步块，保证 100 步内有充足数值上限冲刺 512~2048
  const stepSpawns = new Set();
  let stepSum = 0;
  const stepRng = rngFrom('steps-spawn');
  const stepsCheck = new Merge2048('steps', stepRng);
  for (let i = 0; i < 100; i++) {
    const v = stepsCheck.spawnValue();
    stepSpawns.add(v);
    stepSum += v;
  }
  assert.ok(stepSpawns.has(8) && stepSpawns.has(16) && stepSpawns.has(32));
  assert.ok(stepSum >= 1500, '百步冲分 100 步总刷块量应足以合出 1024~2048');

  // 大猫别墅刷块分布包含 2、4、8
  const big = new Merge2048('big', rngFrom('big-spawn'));
  const spawned = new Set();
  for (let i = 0; i < 120; i++) spawned.add(big.spawnValue());
  assert.ok(spawned.has(2) && spawned.has(4) && spawned.has(8));
});

test('随机模拟与存档校验：完整恢复棋盘与悔步快照，坏存档返回 null', () => {
  const dirs = ['left', 'right', 'up', 'down'];
  for (const mode of Object.keys(MODES)) {
    const rng = rngFrom(`sim-${mode}`);
    const g = new Merge2048(mode, rng);
    for (let i = 0; i < 350 && !g.over; i++) {
      g.slide(dirs[Math.floor(rng() * 4)]);
      if (rng() < 0.08) g.undo();
      if (!g.over && i % 19 === 0) {
        const raw = JSON.parse(JSON.stringify(g.save()));
        const restored = Merge2048.restore(raw, rngFrom('restore'));
        assert.ok(restored);
        assert.deepEqual(restored.save(), raw);
      }
    }
  }

  const g = new Merge2048('classic', rngFrom('save-ok'));
  g.slide('left') || g.slide('down');
  const ok = g.save();
  const stuckGrid = [
    [2, 4, 8, 16],
    [32, 64, 128, 256],
    [4, 8, 16, 32],
    [64, 128, 256, 512],
  ];
  const badCases = [
    null,
    'corrupt',
    {},
    { ...ok, mode: 'nope' },
    { ...ok, grid: [[2, 0], [0, 2]] }, // 尺寸不对
    { ...ok, grid: ok.grid.map((r, i) => (i === 0 ? [3, 0, 0, 0] : r)) }, // 非 2 的幂
    { ...ok, grid: Array.from({ length: 4 }, () => [0, 0, 0, 0]) }, // 全空棋盘
    { ...ok, grid: stuckGrid }, // 已死局棋盘
    { ...ok, undos: 5 }, // 超过上限
    { ...ok, score: -4 },
    { ...ok, mode: 'steps', moves: 100 }, // 步数已耗尽
    { ...ok, prev: { grid: [], score: 0, moves: 0, reached2048: false } },
  ];
  for (const bad of badCases) {
    assert.equal(Merge2048.restore(bad), null);
  }
});
