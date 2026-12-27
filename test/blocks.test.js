import test from 'node:test';
import assert from 'node:assert/strict';
import { Blocks, COLS, KINDS, ROWS, SHAPES, cellsOf, linksOf } from '../js/blocks-core.js';
import { rngFrom } from '../js/util.js';

const fill = (g, y, gap = []) => {
  for (let x = 0; x < COLS; x++) g.grid[y][x] = gap.includes(x) ? null : { k: 'O', l: 0, p: 1 };
};
const put = (g, k, r, x, y) => Object.assign(g.active, { k, r, x, y });
const settle = (g) => {
  for (let i = 0; i < 40 && g.clearing; i++) g.tick(0.02);
};

test('七只猫的形状：都是四格连在一起，转四次回到原样', () => {
  for (const k of KINDS) {
    const { n } = SHAPES[k];
    for (let r = 0; r < 4; r++) {
      const cells = cellsOf(k, r);
      assert.equal(new Set(cells.map(String)).size, 4);
      assert.ok(cells.every(([x, y]) => x >= 0 && y >= 0 && x < n && y < n));
      assert.ok(linksOf(cells).every((l) => l > 0), `${k} 有落单的格子`);
    }
    assert.deepEqual(cellsOf(k, 4), cellsOf(k, 0));
  }
});

test('每七只为一组，一组里不重复', () => {
  const g = new Blocks('classic', rngFrom('bag'));
  const seen = [g.active.k];
  while (seen.length < 70) {
    g.next();
    seen.push(g.queue.shift());
  }
  for (let i = 0; i < 70; i += 7) assert.equal(new Set(seen.slice(i, i + 7)).size, 7);
});

test('消行：分数、行数、上面的往下落、被切断的身体不再相连', () => {
  const g = new Blocks('classic', rngFrom(1));
  fill(g, ROWS - 1, [9]);
  g.grid[ROWS - 2][0] = { k: 'I', l: 4, p: 0 };
  put(g, 'I', 1, 7, ROWS - 5); // 竖着放，落在第 9 列
  g.hardDrop();
  assert.deepEqual(g.clearing.rows, [ROWS - 1]);
  settle(g);
  assert.equal(g.lines, 1);
  assert.equal(g.score, 2 + 100);
  assert.equal(g.grid[ROWS - 1][0].l, 0);
  assert.equal(g.grid[ROWS - 1][9].l & 4, 0);
  assert.equal(g.grid.length, ROWS);
});

test('连着两次四行，第二次多一半；一只不剩有奖励', () => {
  const g = new Blocks('classic', rngFrom(2));
  const four = () => {
    for (let y = ROWS - 4; y < ROWS; y++) fill(g, y, [9]);
    g.grid[ROWS - 5][0] = { k: 'O', l: 0, p: 1 };
    put(g, 'I', 1, 7, ROWS - 4);
    const before = g.score;
    g.hardDrop();
    settle(g);
    return g.score - before;
  };
  assert.equal(four(), 800);
  assert.equal(four(), 1200 + 50);
  assert.equal(g.fours, 2);
  g.grid.forEach((r) => r.fill(null));
  g.combo = -1;
  fill(g, ROWS - 1, [3, 4, 5, 6]);
  put(g, 'I', 0, 3, ROWS - 2);
  const before = g.score;
  g.hardDrop();
  assert.equal(g.score - before, 100 + 1000);
});

test('贴着墙也能转身，转不过去就不动', () => {
  const g = new Blocks('classic', rngFrom(3));
  put(g, 'I', 1, -2, 8);
  assert.ok(g.rotate(1));
  assert.ok(cellsOf('I', g.active.r).every(([x]) => x + g.active.x >= 0));
  for (let y = 0; y < ROWS; y++) fill(g, y, [4]);
  put(g, 'I', 1, 2, 8);
  assert.equal(g.rotate(1), false);
  assert.equal(g.move(1), false);
});

test('换猫一次落地前只能用一回', () => {
  const g = new Blocks('classic', rngFrom(4));
  const [a, b] = [g.active.k, g.next(1)[0]];
  assert.ok(g.swapHold());
  assert.deepEqual([g.hold, g.active.k], [a, b]);
  assert.equal(g.swapHold(), false);
  g.hardDrop();
  settle(g);
  assert.ok(g.swapHold());
  assert.equal(g.active.k, a);
});

test('坐扁：压没底下两行，次数会用完，攒满 8 行加一次', () => {
  const g = new Blocks('classic', rngFrom(5));
  assert.equal(g.squash(), false, '空场地不浪费次数');
  fill(g, ROWS - 1, [2]);
  fill(g, ROWS - 2, [3]);
  g.grid[ROWS - 3][5] = { k: 'T', l: 0, p: 0 };
  assert.ok(g.squash());
  assert.equal(g.grid[ROWS - 1][5].k, 'T');
  assert.equal(g.grid.flat().filter(Boolean).length, 1);
  assert.equal(g.squash(), false);
  g.skillAt = 7;
  g.scoreClear([ROWS - 1]);
  assert.deepEqual([g.skill, g.skillAt], [1, 0]);
  assert.equal(new Blocks('sprint').skill, 0);
});

test('冲刺满 40 行就赢；慢慢堆永远不会结束', () => {
  const g = new Blocks('sprint', rngFrom(6));
  g.lines = 39;
  fill(g, ROWS - 1, [9]);
  put(g, 'I', 1, 7, ROWS - 5);
  g.hardDrop();
  settle(g);
  assert.ok(g.won && g.over);
  const z = new Blocks('zen', rngFrom(7));
  for (let i = 0; i < 3000; i++) {
    z.hardDrop();
    settle(z);
  }
  assert.equal(z.over, false);
  assert.ok(z.takeEvents().some((e) => e.t === 'rescue'));
});

test('乱按一万步：场地不会错位，结束得了，存档能原样读回', () => {
  for (let seed = 0; seed < 25; seed++) {
    const rng = rngFrom(seed);
    const g = new Blocks('classic', rng);
    for (let i = 0; i < 10000 && !g.over; i++) {
      const n = Math.floor(rng() * 9);
      [() => g.move(1), () => g.move(-1), () => g.rotate(1), () => g.rotate(-1), () => g.softStep(), () => g.hardDrop(), () => g.swapHold(), () => g.squash(), () => g.tick(0.05)][n]();
      g.tick(0.03);
      assert.ok(g.grid.length === ROWS && g.grid.every((r) => r.length === COLS));
      if (g.active) assert.ok(g.fits(g.active.k, g.active.r, g.active.x, g.active.y));
      if (i % 97 === 0) {
        const s = g.save();
        if (s) assert.deepEqual(Blocks.restore(JSON.parse(JSON.stringify(s))).save(), JSON.parse(JSON.stringify(s)));
      }
    }
    assert.ok(g.over);
  }
});

test('坏存档当没有', () => {
  const ok = new Blocks('classic').save();
  for (const bad of [null, 5, {}, { ...ok, mode: 'x' }, { ...ok, grid: [] }, { ...ok, score: 'a' }, { ...ok, queue: ['Q'] }, { ...ok, active: null }, { ...ok, active: { k: 'I', r: 0, x: 40, y: 0 } }]) assert.equal(Blocks.restore(bad), null);
});

test('等级越高落得越快，且满级依然保持休闲可玩的从容节奏', () => {
  const g = new Blocks('classic');
  let last = 9;
  for (g.level = 1; g.level <= 20; g.level++) {
    assert.ok(g.interval > 0 && g.interval < last);
    last = g.interval;
  }
  assert.ok(last >= 0.25, '满级下落间隔不应过快失控');
});
