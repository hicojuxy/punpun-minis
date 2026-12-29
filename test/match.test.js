import test from 'node:test';
import assert from 'node:assert/strict';
import { Match, SIZE, KINDS, MAX_TIMED_BONUS } from '../js/match-core.js';
import { rngFrom } from '../js/util.js';

// 用指定花色矩阵设置棋盘（确保可控测试）
function setBoard(g, rows) {
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      g.grid[y][x] = { kind: rows[y][x], power: null, id: g.nextId++ };
    }
  }
}

// 构造一张完全无三连的底板（(x*2 + y) % 6 任何横竖相邻三格都不相同）
function cleanRows() {
  return Array.from({ length: SIZE }, (_, y) =>
    Array.from({ length: SIZE }, (__, x) => (x * 2 + y) % KINDS),
  );
}

test('初始棋盘：绝对没有预存三连，且至少存在一步可行提示', () => {
  for (let seed = 0; seed < 30; seed++) {
    const g = new Match('moves', rngFrom(`init-${seed}`));
    assert.equal(g.grid.length, SIZE);
    assert.ok(g.grid.every((r) => r.length === SIZE));
    assert.equal(g.hasAnyMatch(), false, `seed=${seed} 出现了初始三连`);
    const hint = g.findHint();
    assert.ok(hint, `seed=${seed} 初始无解`);
    assert.equal(Math.abs(hint.x1 - hint.x2) + Math.abs(hint.y1 - hint.y2), 1);
  }
});

test('合法与非法交换：非法交换回弹且不扣步数，合法交换消除并计分', () => {
  const g = new Match('moves', rngFrom('swap'));
  const rows = cleanRows();
  // 在第 0 行构造 [0, 0, 2, 0, ...] -> 交换 (2,0) 和 (3,0) 成三连
  rows[0][0] = 0;
  rows[0][1] = 0;
  rows[0][2] = 2;
  rows[0][3] = 0;
  rows[1][2] = 4;
  rows[1][3] = 5;
  setBoard(g, rows);
  assert.equal(g.hasAnyMatch(), false);

  // 非法交换 (0,4) 与 (1,4)
  const beforeMoves = g.movesLeft;
  const kA = g.grid[4][0].kind;
  const kB = g.grid[4][1].kind;
  assert.equal(g.swap(0, 4, 1, 4), false);
  assert.ok(g.takeEvents().some((e) => e.t === 'badSwap'));
  assert.equal(g.movesLeft, beforeMoves, '非法交换不应扣步数');
  assert.equal(g.grid[4][0].kind, kA);
  assert.equal(g.grid[4][1].kind, kB);

  // 合法交换 (2,0) 与 (3,0)
  assert.equal(g.swap(2, 0, 3, 0), true);
  assert.equal(g.movesLeft, beforeMoves - 1);
  assert.ok(g.score >= 9);
  assert.equal(g.hasAnyMatch(), false, '结算后棋盘应稳定无残留三连');
});

test('四连合成逗猫激光笔（lineH / lineV），再次交换或消除时清空整行/整列', () => {
  const g = new Match('zen', rngFrom('laser'));
  const rows = cleanRows();
  // 第 2 行构造横向四连：x=0,1 为 3，x=3 为 3，把 (2,1) 的 3 跟 (2,2) 换下来 -> x=0,1,2,3 四连！
  rows[2][0] = 3;
  rows[2][1] = 3;
  rows[2][2] = 1;
  rows[2][3] = 3;
  rows[2][4] = 4;
  rows[1][2] = 3;
  rows[0][2] = 5;
  setBoard(g, rows);
  assert.equal(g.hasAnyMatch(), false);

  assert.equal(g.swap(2, 1, 2, 2), true);
  const waves1 = g.takeEvents().filter((e) => e.t === 'wave');
  assert.ok(waves1[0].created.some((s) => s.power === 'lineH'), '横向四连应生成 lineH 激光笔');

  // 找到棋盘上的 lineH 激光笔，直接与相邻格交换即可触发整行横扫
  let lx = -1;
  let ly = -1;
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      if (g.grid[y][x].power === 'lineH') {
        lx = x;
        ly = y;
      }
    }
  }
  assert.ok(lx >= 0, '激光笔应留在棋盘上');
  const nx = lx + 1 < SIZE ? lx + 1 : lx - 1;
  assert.equal(g.swap(lx, ly, nx, ly), true);
  const waves2 = g.takeEvents().filter((e) => e.t === 'wave');
  assert.ok(waves2[0].lasers.some((l) => l.axis === 'h' && l.index === ly));
  assert.ok(waves2[0].cleared.length >= SIZE, '激光笔应至少清空整行 7 格');
});

test('五连合成彩虹猫罐头（奖 1 步），与任一邻格交换清空全场同款', () => {
  const g = new Match('moves', rngFrom('rainbow'));
  const rows = cleanRows();
  // 第 3 行构造五连：x=0,1 为 0，x=3,4 为 0，把 (2,2) 的 0 换到 (2,3) -> 0..4 五连！
  rows[3][0] = 0;
  rows[3][1] = 0;
  rows[3][2] = 4;
  rows[3][3] = 0;
  rows[3][4] = 0;
  rows[3][5] = 2;
  rows[2][2] = 0;
  rows[1][2] = 5;
  setBoard(g, rows);
  assert.equal(g.hasAnyMatch(), false);

  const startMoves = g.movesLeft;
  assert.equal(g.swap(2, 2, 2, 3), true);
  const firstWaves = g.takeEvents().filter((e) => e.t === 'wave');
  assert.ok(firstWaves[0].created.some((s) => s.power === 'rainbow'));
  // 用掉 1 步但五连奖励 +1 步，剩余步数应等于起始步数（若连锁又出五连则更多）
  assert.ok(g.movesLeft >= startMoves, '三十步模式下五连应奖励 +1 步');

  let rx = -1;
  let ry = -1;
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      if (g.grid[y][x].power === 'rainbow') {
        rx = x;
        ry = y;
      }
    }
  }
  assert.ok(rx >= 0, '五连应生成彩虹猫罐头');

  const nx = rx + 1 < SIZE ? rx + 1 : rx - 1;
  const targetKind = g.grid[ry][nx].kind;
  let targetCount = 0;
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      if (g.grid[y][x].power !== 'rainbow' && g.grid[y][x].kind === targetKind) targetCount++;
    }
  }

  assert.equal(g.swap(rx, ry, nx, ry), true);
  const wave = g.takeEvents().find((e) => e.t === 'wave');
  assert.ok(wave.rainbows.length >= 1);
  assert.equal(wave.rainbows[0].targetKind, targetKind);
  assert.ok(wave.cleared.length >= targetCount + 1, '彩虹猫罐头应清掉全场所有该花色零食');
});

test('重力下落连锁与九十秒模式连消加时', () => {
  const g = new Match('timed', rngFrom('cascade'));
  g.left = 50;
  const rows = cleanRows();
  // 精心布置两层：消除第 4 行 x=1,2,3 后，上面的块掉下来在第 4 行拼成第二波三连！
  // 第 4 行: x=0(2), x=1(1), x=2(1), x=3(4), x=4(1) -> 交换 (3,4) 与 (4,4) 使 x=1,2,3 全为 1 消除
  // 消除后 x=1,2,3 各自下落 1 格：让原先在 y=3 的 x=1(2), x=2(2) 落到 y=4 与 x=0(2) 凑成 [2,2,2] 二连消！
  rows[4] = [2, 1, 1, 4, 1, 5, 3];
  rows[3] = [5, 2, 2, 0, 3, 4, 1];
  rows[2] = [1, 4, 5, 3, 2, 0, 4];
  rows[5] = [3, 4, 5, 0, 2, 1, 5];
  rows[6] = [0, 3, 4, 2, 5, 3, 0];
  setBoard(g, rows);
  assert.equal(g.hasAnyMatch(), false);

  assert.equal(g.swap(3, 4, 4, 4), true);
  assert.ok(g.maxChain >= 2, `应触发至少 2 连消，实际 maxChain=${g.maxChain}`);
  assert.ok(g.left > 50, '九十秒玩法下连消应奖励 +1.5 秒');

  // 超过 60 秒后连消加时衰减，且累计加时严格不超过 MAX_TIMED_BONUS (30s)
  const late = new Match('timed', rngFrom('late-cap'));
  late.time = 110;
  late.left = 20;
  const rows2 = cleanRows();
  rows2[4] = [2, 1, 1, 4, 1, 5, 3];
  rows2[3] = [5, 2, 2, 0, 3, 4, 1];
  rows2[2] = [1, 4, 5, 3, 2, 0, 4];
  rows2[5] = [3, 4, 5, 0, 2, 1, 5];
  rows2[6] = [0, 3, 4, 2, 5, 3, 0];
  setBoard(late, rows2);
  late.swap(3, 4, 4, 4);
  assert.equal(late.left, 20, '100 秒后连消不再无限续命拖堂');
  assert.ok(late.bonusTimeTotal <= MAX_TIMED_BONUS);
});

test('死局检测与自动洗牌：无路可走时自动重排并保证有解无预消', () => {
  const g = new Match('zen', rngFrom('deadlock'));
  // 构造棋盘：每一种花色最多只放不相邻的散点？7x7 共 49 格 6 色必有同色 >=9，
  // 用周期 [0,1,2,3,4,5] 错位排列使得任何相邻交换都凑不出三连：
  // grid[y][x] = (x + y * 2) % 6 中同色最近曼哈顿距离为 3（差 1 行 2 列），交换仅移动 1 格无法将 3 颗聚成同行同列！
  const dead = Array.from({ length: SIZE }, (_, y) =>
    Array.from({ length: SIZE }, (__, x) => (x + y * 2) % KINDS),
  );
  setBoard(g, dead);
  assert.equal(g.hasAnyMatch(), false);
  assert.equal(g.findHint(), null, '构造的错位盘应当完全死局');

  g.autoShuffle();
  assert.equal(g.shuffles, 1);
  assert.equal(g.hasAnyMatch(), false, '洗牌后不能有现成三连');
  assert.ok(g.findHint(), '洗牌后必须存在可行交换');
});

test('存档与读档校验：正常存档无损还原，坏数据返回 null', () => {
  const g = new Match('moves', rngFrom('save'));
  const h = g.findHint();
  assert.equal(g.swap(h.x1, h.y1, h.x2, h.y2), true);
  const raw = JSON.parse(JSON.stringify(g.save()));
  assert.ok(raw);

  const restored = Match.restore(raw, rngFrom('save'));
  assert.ok(restored);
  assert.deepEqual(restored.save(), raw);

  for (const bad of [
    null,
    'bad',
    {},
    { ...raw, mode: 'nope' },
    { ...raw, movesLeft: 0 },
    { ...raw, grid: [] },
    { ...raw, grid: raw.grid.map((r, y) => (y === 0 ? r.slice(1) : r)) },
    { ...raw, grid: raw.grid.map((r) => r.map((c) => [99, null, 1])) },
  ]) {
    assert.equal(Match.restore(bad), null);
  }
});

test('L 型 5 格连通也能合出彩虹猫罐头，且长局连续按提示走完 30 步全流程无错', () => {
  const g = new Match('zen', rngFrom('l-shape'));
  const rows = cleanRows();
  // L 型：第 2 行 x=1,2 为 4；第 3、4 行 x=0 为 4；把 (0,1) 的 4 与 (0,2) 交换 -> (0,2),(1,2),(2,2) + (0,2),(0,3),(0,4) 共 5 格 L 型！
  rows[2][0] = 2;
  rows[2][1] = 4;
  rows[2][2] = 4;
  rows[2][3] = 5;
  rows[3][0] = 4;
  rows[4][0] = 4;
  rows[5][0] = 1;
  rows[1][0] = 4;
  rows[0][0] = 3;
  rows[1][1] = 0;
  rows[1][2] = 1;
  setBoard(g, rows);
  assert.equal(g.hasAnyMatch(), false);
  assert.equal(g.swap(0, 1, 0, 2), true);
  const w = g.takeEvents().find((e) => e.t === 'wave');
  assert.ok(w.created.some((s) => s.power === 'rainbow'), 'L 型 5 格应合出彩虹猫罐头');

  // 连续用 findHint 跑完多局 30 步精选模式
  for (let seed = 0; seed < 10; seed++) {
    const m = new Match('moves', rngFrom(`play-${seed}`));
    let safety = 0;
    while (!m.over && safety++ < 120) {
      assert.equal(m.hasAnyMatch(), false);
      const hint = m.findHint();
      assert.ok(hint, '未结束时必须始终有解');
      assert.equal(m.swap(hint.x1, hint.y1, hint.x2, hint.y2), true);
      if (!m.over && safety % 5 === 0) {
        const snap = JSON.parse(JSON.stringify(m.save()));
        assert.deepEqual(Match.restore(snap).save(), snap);
      }
    }
    assert.equal(m.over, true);
    assert.equal(m.movesLeft, 0);
    assert.equal(m.save(), null);
  }
});
