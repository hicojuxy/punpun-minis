import test from 'node:test';
import assert from 'node:assert/strict';
import {
  Bubble, COLS, MAX_ROWS, R, FIELD_X, FIELD_W, LAUNCH_X, LAUNCH_Y, MAX_ANGLE, COLORS, RAINBOW, PUZZLES, FIELDS, MODES,
} from '../js/bubble-core.js';
import { rngFrom } from '../js/util.js';

const clearBoard = (b) => b.grid.forEach((row) => row.fill(null));

test('交错六角网格几何：偶数行 8 列，奇数行 7 列，相邻圆心距严格等于 2R', () => {
  const b = new Bubble('classic', rngFrom('hex'));
  assert.equal(b.colsOf(0), 8);
  assert.equal(b.colsOf(1), 7);
  assert.equal(b.colsOf(2), 8);

  for (let r = 0; r < 6; r++) {
    for (let c = 0; c < b.colsOf(r); c++) {
      for (const [nr, nc] of b.neighbors(r, c)) {
        const dist = Math.hypot(b.cellX(r, c) - b.cellX(nr, nc), b.cellY(r) - b.cellY(nr));
        assert.ok(Math.abs(dist - 2 * R) < 1e-6, `(${r},${c})->(${nr},${nc}) 距离应为 ${2 * R}`);
      }
    }
  }
});

test('角度钳制与墙壁反弹预览线 aimPath：左/右墙精准反射到落点', () => {
  const b = new Bubble('classic', rngFrom('aim'));
  clearBoard(b);

  assert.equal(b.setAngle(-Math.PI), -MAX_ANGLE);
  assert.equal(b.setAngle(Math.PI), MAX_ANGLE);

  // 垂直向上无反弹：两点直线直达顶棚
  const straight = b.aimPath(0);
  assert.equal(straight.length, 2);
  assert.equal(straight[0].x, LAUNCH_X);
  assert.equal(straight[0].y, LAUNCH_Y);
  assert.ok(Math.abs(straight[1].x - LAUNCH_X) < 1e-6);
  assert.ok(Math.abs(straight[1].y - b.ceilY) < 1);

  // 向左斜射撞左墙反弹：返回 [起点, 左墙反弹点, 落点]
  const bounceLeft = b.aimPath(-0.72);
  assert.equal(bounceLeft.length, 3);
  assert.equal(bounceLeft[1].x, FIELD_X + R);
  assert.ok(bounceLeft[2].x > bounceLeft[1].x, '撞左墙后向右上方反射');

  // 实际发射沿相同折线反弹落入顶棚
  b.current = 'blue';
  assert.equal(b.fire(-0.72), true);
  b.resolveShot();
  assert.ok(b.takeEvents().some((e) => e.t === 'bounce'));
  assert.ok(b.grid[0].includes('blue'));
});

test('三消与悬空雪崩掉落：切断顶棚挂钩，底下整串掉落并按 25 * count * 1.2 计分', () => {
  const b = new Bubble('classic', rngFrom('avalanche'));
  clearBoard(b);
  // 顶行挂两颗 punpun，下面挂 6 颗不同色毛球（不会自消，全靠顶行两颗吊着）
  b.grid[0][3] = 'punpun';
  b.grid[0][4] = 'punpun';
  b.grid[1][3] = 'blue';
  b.grid[2][3] = 'peach';
  b.grid[2][4] = 'mint';
  b.grid[3][2] = 'milk';
  b.grid[3][3] = 'sesame';
  b.grid[3][4] = 'blue';

  // 借右墙反弹绕过下方果篮，精准命中顶行 (0, 5) 凑齐 3 颗 punpun
  b.current = 'punpun';
  b.nextBubble = 'milk';
  const maxX = FIELD_X + FIELD_W - R;
  const mirrorX = maxX + (maxX - b.cellX(0, 5));
  const ang = Math.atan2(mirrorX - LAUNCH_X, LAUNCH_Y - b.cellY(0));
  b.fire(ang);
  b.resolveShot();

  const evs = b.takeEvents();
  const popped = evs.find((e) => e.t === 'popped');
  const dropped = evs.find((e) => e.t === 'dropped');
  assert.ok(popped && popped.count === 3);
  assert.ok(dropped && dropped.count === 6);
  assert.equal(dropped.pts, Math.round(25 * 6 * 1.2));
  assert.equal(b.maxDrop, 6);
});

test('彩虹毛线星（rainbow）与 <= 4 色智能滤色 & 换球 swap', () => {
  const b = new Bubble('puzzle', rngFrom('rainbow'));
  // 第 4 局「彩虹毛线结」：正中一发彩虹球同时引爆 milk 与 sesame 两对顶钩，震落 8 颗球直接清盘
  b.loadPuzzle(4);
  assert.equal(b.current, RAINBOW);
  assert.equal(b.nextBubble, 'milk');
  assert.equal(b.swap(), true);
  assert.equal(b.current, 'milk');
  assert.equal(b.swap(), true);
  assert.equal(b.current, RAINBOW);

  b.fire(0);
  b.resolveShot();
  const evs = b.takeEvents();
  const popped = evs.find((e) => e.t === 'popped');
  const dropped = evs.find((e) => e.t === 'dropped');
  assert.ok(popped && popped.count === 5, '彩虹星同时消除左右两对不同色挂钩');
  assert.ok(dropped && dropped.count === 8, '底下 8 颗悬空球全部雪崩入碗');
  assert.equal(b.stage, 5, '清盘自动进入下一局');

  // 智能滤色：可清顶模式下无论剩 5 色还是 2 色，绝不生成场上已不存在的废色
  const s2 = new Bubble('classic', rngFrom('filter5'));
  s2.loadStage(2); // 第 2 关仅含 5 色（不含 sesame）
  for (let i = 0; i < 80; i++) {
    assert.notEqual(s2.pickColor(false), 'sesame', '5 色关卡不应刷出场上不存在的第 6 色');
  }

  const c = new Bubble('classic', rngFrom('filter'));
  clearBoard(c);
  c.grid[0][0] = 'mint';
  c.grid[0][1] = 'peach';
  for (let i = 0; i < 60; i++) {
    const picked = c.pickColor(false);
    assert.ok(picked === 'mint' || picked === 'peach', `不应生成场上不存在的颜色: ${picked}`);
  }
});

test('瞄准预览 aimPath 与 60fps 飞行碰撞 1:1 完全一致，绝不欺骗玩家', () => {
  for (let i = 0; i < 40; i++) {
    const g1 = new Bubble('classic', rngFrom(`sync-${i}`));
    const g2 = Bubble.restore(JSON.parse(JSON.stringify(g1.save())));
    const ang = -MAX_ANGLE + (2 * MAX_ANGLE * i) / 39;
    const pts = g1.aimPath(ang, 6);
    const end = pts[pts.length - 1];
    assert.equal(end.terminal, true);
    const pred = g1.snapCell(end.x, end.y, end.hit);

    g2.fire(ang);
    while (g2.shot && !g2.over) g2.tick(1 / 60);
    const land = g2.takeEvents().find((e) => e.t === 'land');
    assert.ok(land && pred);
    assert.deepEqual([land.r, land.c], pred, `angle=${ang.toFixed(3)} 预览落点与实际飞行不一致`);
  }
});

test('模式推进：经典每 8 发下压屋檐（第 7 发预警）与三关通关、无尽每 6 发顶上添新行且拓扑不变、越警戒线失败', () => {
  // 1. 经典模式第 7 发触发 1 发下压预警，第 8 发未清顶屋檐下压 1 行
  const c = new Bubble('classic', rngFrom('roof'));
  clearBoard(c);
  c.grid[0][0] = 'punpun';
  const colors = ['blue', 'peach', 'mint', 'milk', 'sesame', 'blue', 'peach', 'mint'];
  for (let i = 0; i < 7; i++) {
    c.current = colors[i];
    c.fire(0.35 - (i % 3) * 0.25);
    c.resolveShot();
  }
  assert.equal(c.roof, 0);
  assert.equal(c.ceilingWarning, true, '剩 1 发下压时应激活预警震动状态');
  assert.ok(c.takeEvents().some((e) => e.t === 'ceilingWarn'));
  c.current = colors[7];
  c.fire(0.1);
  c.resolveShot();
  assert.equal(c.roof, 1);

  // 2. 经典模式三关全清获胜
  const w = new Bubble('classic', rngFrom('win3'));
  w.stage = 3;
  clearBoard(w);
  w.grid[0][3] = 'blue';
  w.grid[0][4] = 'blue';
  w.current = 'blue';
  w.fire(0);
  w.resolveShot();
  assert.ok(w.won && w.over);

  // 3. 无尽模式每 6 发从顶部推下一行，原有球的横坐标保持不变
  const e = new Bubble('endless', rngFrom('endless'));
  clearBoard(e);
  e.grid[0][2] = 'sesame';
  const oldX = e.cellX(0, 2);
  for (let i = 0; i < 6; i++) {
    e.current = i % 2 ? 'blue' : 'peach';
    e.fire(-0.5 + i * 0.16);
    e.resolveShot();
  }
  assert.equal(e.parity, 1);
  assert.equal(e.grid[1][2], 'sesame');
  assert.equal(e.cellX(1, 2), oldX, '推下新行后旧行奇偶缩进不乱位');

  // 4. 压过 MAX_ROWS 警戒线游戏结束
  clearBoard(e);
  e.parity = 0;
  e.grid[0][0] = 'punpun';
  e.grid[MAX_ROWS - 1][3] = 'blue';
  e.current = 'peach';
  e.fire(0);
  e.resolveShot();
  assert.ok(e.over && !e.won);
});

test('5 局巧射残局初始均稳固挂载，存档与读档严密校验', () => {
  for (let i = 1; i <= PUZZLES.length; i++) {
    const p = new Bubble('puzzle', rngFrom(`p${i}`));
    p.loadPuzzle(i);
    assert.equal(p.findUnanchored().length, 0, `第 ${i} 局初始不应有悬空球`);
  }

  const g = new Bubble('classic', rngFrom('save-bubble'));
  g.fire(0.25);
  g.resolveShot();
  g.aim(-0.4);
  const saved = JSON.parse(JSON.stringify(g.save()));
  assert.ok(saved);
  const back = Bubble.restore(saved);
  assert.ok(back);
  assert.deepEqual(back.save(), saved);

  for (const bad of [
    null,
    'bad',
    {},
    { ...saved, mode: 'nope' },
    { ...saved, parity: 3 },
    { ...saved, current: 'gold' },
    { ...saved, grid: [] },
    { ...saved, roof: MAX_ROWS + 2 },
  ]) {
    assert.equal(Bubble.restore(bad), null);
  }
});

test('多随机种子高频射击模拟：六角格永不越界、无悬空残留、存档随时可恢复', () => {
  for (const mode of Object.keys(MODES)) {
    for (let seed = 0; seed < 6; seed++) {
      const rng = rngFrom(`fuzz:${mode}:${seed}`);
      const g = new Bubble(mode, rng);
      for (let step = 0; step < 300 && !g.over; step++) {
        if (rng() < 0.25) g.swap();
        const ang = (rng() * 2 - 1) * MAX_ANGLE;
        g.fire(ang);
        g.resolveShot();
        for (let r = 0; r < g.grid.length; r++) {
          assert.equal(g.grid[r].length, g.colsOf(r));
          for (const cell of g.grid[r]) {
            assert.ok(cell === null || COLORS.includes(cell) || cell === RAINBOW);
          }
        }
        assert.equal(g.findUnanchored().length, 0, '任何结算后场上不应残留悬空球');
        if (step % 19 === 0 && !g.over) {
          const snap = JSON.parse(JSON.stringify(g.save()));
          assert.deepEqual(Bubble.restore(snap).save(), snap);
        }
      }
    }
  }
});


test('大场地：每行多四颗、多五行，瞄准线和实际落点照样一致', () => {
  assert.deepEqual([FIELDS.sill.cols, FIELDS.sill.rows], [COLS, MAX_ROWS]);
  assert.ok(FIELDS.wall.cols * FIELDS.wall.rows > COLS * MAX_ROWS * 2);
  for (const mode of ['wall', 'tower']) {
    for (let i = 0; i < 40; i++) {
      const g1 = new Bubble(mode, rngFrom(`${mode}-${i}`));
      const g2 = Bubble.restore(JSON.parse(JSON.stringify(g1.save())));
      const ang = -MAX_ANGLE + (2 * MAX_ANGLE * i) / 39;
      const end = g1.aimPath(ang, 9).at(-1);
      assert.equal(end.terminal, true);
      const pred = g1.snapCell(end.x, end.y, end.hit);
      g2.fire(ang);
      while (g2.shot) g2.tick(1 / 60);
      const land = g2.takeEvents().find((e) => e.t === 'land');
      assert.deepEqual([land.r, land.c], pred);
    }
  }
});

test('落地窗四幅画：每幅都铺得下、挂得住，清完四幅才算赢', () => {
  const g = new Bubble('wall', rngFrom('wall'));
  for (let n = 1; n <= 4; n++) {
    g.loadWall(n);
    assert.equal(g.findUnanchored().length, 0, `第 ${n} 幅有悬空球`);
    assert.ok(g.deepest < g.field.rows - 5, `第 ${n} 幅离警戒线太近`);
    assert.ok(g.stageName.startsWith(`第 ${n} 幅`));
    clearBoard(g);
    g.grid[0][5] = g.grid[0][6] = g.current = 'blue';
    g.fire(0);
    g.resolveShot();
    assert.equal(g.over, n === 4);
  }
  assert.ok(g.won);
});

test('猫别墅长卷：清掉底下才放下来，顶楼清光算赢，中途存档接得上', () => {
  const g = new Bubble('tower', rngFrom('tower'));
  const total = g.above.length;
  assert.equal(total + 9, MODES.tower.rows);
  // 底下只留一行，楼上要补到看得见的深度，半格错位不能乱
  for (let r = 1; r < g.grid.length; r++) g.grid[r].fill(null);
  g.climb();
  assert.equal(g.above.length, total - 8);
  assert.equal(g.deepest, 8);
  g.grid.forEach((row, r) => assert.equal(row.length, g.colsOf(r)));
  assert.equal(g.findUnanchored().length, 0);

  const snap = JSON.parse(JSON.stringify(g.save()));
  assert.deepEqual(Bubble.restore(snap).save(), snap);
  for (const above of [undefined, [['blue']], snap.above.slice(1), [...snap.above, ...snap.above]]) {
    assert.equal(Bubble.restore({ ...snap, above }), null);
  }

  g.above = [];
  clearBoard(g);
  g.parity = 0;
  g.grid[0] = g.emptyRow(0);
  g.grid[0][5] = g.grid[0][6] = g.current = 'mint';
  g.fire(0);
  g.resolveShot();
  assert.ok(g.won && g.over);
});
