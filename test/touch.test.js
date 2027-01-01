import test from 'node:test';
import assert from 'node:assert/strict';
import { canvasPoint, scrollAnchor, scrollOffset } from '../js/touch.js';
import { BlocksGame } from '../js/blocks.js';
import { SliceGame } from '../js/slice.js';
import { MinesGame } from '../js/mines.js';
import { GomokuGame } from '../js/gomoku.js';
import { SIZE } from '../js/gomoku-core.js';

function setup(Game) {
  const handlers = {};
  const canvas = {
    clientLeft: 3, clientTop: 3, clientWidth: 300, clientHeight: 400, style: {},
    getBoundingClientRect: () => ({ left: 20, top: 80 }),
    addEventListener(type, handler) { handlers[type] = handler; },
    setPointerCapture() {},
  };
  const ui = { running: () => true, scrolls() {}, pad() {}, boardCenter: () => [0.5, 0.5] };
  const game = new Game({ canvas, ui });
  const send = (type, x, y, props) => handlers[type]({
    type, button: 0, isPrimary: true, pointerId: 1, clientX: x + 23, clientY: y + 83, ...props,
  });
  return { canvas, game, send };
}

test('边框内侧是坐标原点，手机缩放后仍能点到格子中心', () => {
  const { canvas } = setup(BlocksGame);
  assert.deepEqual(canvasPoint(canvas, { clientX: 23, clientY: 83 }, 420, 620), [0, 0]);
  assert.deepEqual(canvasPoint(canvas, { clientX: 173, clientY: 283 }, 420, 620), [210, 310]);
});

test('五子棋同屏和联机都不能用按钮、H 键或落子支招', () => {
  const { game } = setup(GomokuGame);
  Object.assign(game.ui, { hud() {}, pads() {}, set() {}, say() {} });
  for (const mode of ['duo', 'net']) {
    game.room = mode === 'net' ? { myTurn: true, wins: [0, 0], seat: 0 } : null;
    game.start(mode);
    assert.ok(!JSON.stringify(game.intro.help).includes('支一招'));
    game.core.place(0, 0);
    game.core.chooseMove = () => assert.fail('双人对局不应自动推荐落点');
    game.aim = { x: 0, y: 0, active: false };
    assert.ok(!game.pads.some(p => p.id === 'hint'));
    assert.equal(game.key('KeyH', true), false);
    game.act('hint');
    game.act('fire');
    assert.equal(game.aim.active, false);
    assert.equal(game.core.moves.length, 1);
  }
  game.room = null;
  game.start('milk');
  assert.ok(game.pads.some(p => p.id === 'hint'));
});

test('五子棋放大后仍能瞄准四角，拖动后松手不落子', () => {
  const { game, send } = setup(GomokuGame);
  game.layout(300, 400, 1);
  const step = () => game.pixelOf(1, 0)[0] - game.pixelOf(0, 0)[0];
  const fit = step();
  game.toggleZoom();
  assert.ok(Math.abs(step() - 2 * fit) < 1e-6);
  const before = game.panX;
  const length = game.core.moves.length;
  send('pointerdown', 150, 205);
  send('pointermove', 210, 202);
  send('pointerup', 210, 202);
  assert.ok(game.panX < before);
  assert.equal(game.core.moves.length, length);
  for (const x of [0, SIZE - 1]) for (const y of [0, SIZE - 1]) {
    game.reveal(x, y);
    assert.deepEqual(game.coordAt(...game.pixelOf(x, y)), { x, y });
  }
  game.toggleZoom();
  assert.equal(step(), fit);
});

test('快速切瓜松手补齐最后一段，不会重复计算同一触点', () => {
  const { game, send } = setup(SliceGame);
  const cuts = [];
  game.core.cut = (...line) => cuts.push(line);
  send('pointerdown', 0, 100);
  send('pointerup', 300, 100);
  assert.deepEqual(cuts, [[0, 160, 420, 160]]);
  send('pointerdown', 0, 0);
  send('pointermove', 100, 100, { getCoalescedEvents: () => [{ clientX: 123, clientY: 183 }] });
  send('pointerup', 100, 100);
  assert.equal(cuts.length, 2);
  assert.equal(game.blades.size, 0);
});

test('切瓜多指互不串线，取消触摸后清空轨迹', () => {
  const { game, send } = setup(SliceGame);
  send('pointerdown', 20, 20);
  send('pointerdown', 70, 70, { pointerId: 2 });
  send('pointercancel', 90, 20);
  assert.deepEqual([...game.blades.keys()], [2]);
  game.cancelTouch();
  assert.equal(game.blades.size, 0);
});

test('方块失去捕获或暂停时，清除手势并允许下一次点按', () => {
  const { game, send } = setup(BlocksGame);
  let turns = 0;
  game.core.rotate = () => turns++;
  send('pointerdown', 10, 60);
  send('lostpointercapture', 10, 60);
  send('pointerdown', 10, 60);
  game.release();
  send('pointerup', 10, 60);
  send('pointerdown', 115, 75);
  send('pointerup', 115, 75);
  assert.equal(turns, 1);
});

function blocks() {
  const setupGame = setup(BlocksGame);
  const { game, canvas } = setupGame;
  canvas.clientWidth = 420;
  canvas.clientHeight = 620;
  Object.assign(game.core.active, { k: 'T', x: 3, y: 5 });
  game.draw = game.refresh = () => {};
  const advance = n => { for (let i = 0; i < n; i++) game.frame(0.01, true); };
  return { ...setupGame, advance };
}

test('方块连点棋盘左右两侧只横移，碰墙也不旋转，只有中间点按转身', () => {
  const { game, send } = blocks();
  const a = game.core.active;
  const tap = (x) => {
    send('pointerdown', x, 260);
    send('pointerup', x + 2, 261);
  };
  for (let i = 0; i < 5; i++) tap(55);
  assert.deepEqual([a.x, a.r], [0, 0]);
  for (let i = 0; i < 9; i++) tap(265);
  assert.deepEqual([a.x, a.r], [7, 0]);
  tap(360); // 预告栏
  assert.equal(a.r, 0);
  tap(160);
  assert.equal(a.r, 1);
});

test('方块在棋盘中间短横滑只移动一格，不当作旋转', () => {
  const { game, send } = blocks();
  send('pointerdown', 160, 230);
  send('pointerup', 143, 232);
  assert.deepEqual([game.core.active.x, game.core.active.r], [2, 0]);
});

test('方块左右移动防误转：微短横拨、斜向跟随横移、来回横拖回中与中偏左右点按均不旋转', () => {
  const { game, send } = blocks();
  const a = game.core.active;
  // 1. 棋盘中间 8px 微短横拨：只左移 1 格，不旋转
  send('pointerdown', 160, 230);
  send('pointerup', 152, 231);
  assert.deepEqual([a.x, a.r], [2, 0]);

  // 2. 跟随下落方块的斜向横移（|dy| 略大于 |dx|，如 dx=+14, dy=+16）：右移 1 格，绝不旋转
  send('pointerdown', 160, 230);
  send('pointerup', 174, 246);
  assert.deepEqual([a.x, a.r], [3, 0]);

  // 3. 在中间小幅左拖再拖回起点附近（净位移极小但手指移动过）：绝不当成原地点按旋转
  send('pointerdown', 160, 230);
  send('pointermove', 147, 231);
  send('pointerup', 159, 231);
  assert.equal(a.r, 0);

  // 4. 在棋盘中线偏左（x=118，第 3.6 列）和中线偏右（x=200，第 6.33 列）点按移动：分别左移和右移，不旋转
  const xBefore = a.x;
  send('pointerdown', 118, 230);
  send('pointerup', 119, 230);
  assert.deepEqual([a.x, a.r], [xBefore - 1, 0]);
  send('pointerdown', 200, 230);
  send('pointerup', 201, 230);
  assert.deepEqual([a.x, a.r], [xBefore, 0]);
});

test('方块轻按一步，长按才连移，松开后不再多走', () => {
  const { game, advance } = blocks();
  const a = game.core.active;
  game.act('right');
  advance(18);
  assert.equal(a.x, 4);
  advance(8);
  assert.equal(a.x, 5);
  game.act('right', false);
  advance(40);
  assert.equal(a.x, 5);
});

test('快落不沿用普通下落的计时，长按有缓冲，松开恢复正常速度', () => {
  for (const level of [1, 10, 20]) {
    const { game, advance } = blocks();
    const c = game.core;
    c.level = level;
    c.tick(c.interval - 0.01);
    const y = c.active.y;
    game.act('soft');
    advance(17);
    assert.equal(c.active.y, y + 1);
    advance(5);
    assert.equal(c.active.y, y + 2);
    advance(30);
    assert.equal(c.active.y, y + 5);
    assert.equal(c.score, 5);
    game.act('soft', false);
    advance(25);
    assert.equal(c.active.y, y + 5);
    c.tick(c.interval - 0.24);
    assert.equal(c.active.y, y + 6);
    assert.equal(c.score, 5);
  }
});

test('键盘快落轻点只下一格，按键重复事件和暂停不会多落', () => {
  const { game, advance } = blocks();
  const a = game.core.active;
  game.key('ArrowDown', true, false);
  game.key('ArrowDown', true, true);
  game.release();
  advance(60);
  assert.equal(a.y, 6);
  assert.equal(game.core.score, 1);
});

test('方块双指交替按方向，最后按下的优先，松开后仍能往原方向走', () => {
  const { game, advance } = blocks();
  const a = game.core.active;
  game.act('left');
  game.act('right');
  assert.equal(a.x, 3);
  game.act('right', false);
  advance(28);
  assert.ok(a.x < 3);
  game.release();
  const x = a.x;
  advance(40);
  assert.equal(a.x, x);
});

test('方块快速横滑会补上松手前的位移，横移后手指偏下不会误落地', () => {
  const { game, send } = blocks();
  const a = game.core.active;
  send('pointerdown', 120, 200);
  send('pointerup', 180, 200);
  assert.equal(a.x, 5);
  send('pointerdown', 180, 200);
  send('pointermove', 120, 205);
  send('pointerup', 120, 290);
  assert.equal(a.x, 3);
  assert.equal(game.core.active, a);
  assert.deepEqual([a.r, a.y], [0, 5]);
});

test('方块横滑碰墙后反向一格即退，换下一只后旧手势失效', () => {
  const { game, send } = blocks();
  const a = game.core.active;
  send('pointerdown', 160, 210);
  send('pointermove', 0, 210);
  assert.equal(a.x, 0);
  send('pointermove', 30, 210);
  assert.equal(a.x, 1);
  game.core.hardDrop();
  const next = { ...game.core.active };
  send('pointermove', 100, 210);
  send('pointerup', 100, 210);
  assert.deepEqual(game.core.active, next);
});

test('方块快速上下划与轻点仍分别触发换猫、落地和旋转', () => {
  const { game, send } = blocks();
  send('pointerdown', 160, 210);
  send('pointerup', 160, 210);
  assert.equal(game.core.active.r, 1);
  send('pointerdown', 160, 210);
  send('pointerup', 158, 130);
  assert.equal(game.core.hold, 'T');
  send('pointerdown', 160, 210);
  send('pointerup', 167, 280);
  assert.equal(game.core.grid.flat().filter(Boolean).length, 4);
});

test('扫雷 99 只大图随屏幕方向开局，最后一格翻完立即清零', () => {
  const { game } = setup(MinesGame);
  const hud = {};
  Object.assign(game.ui, {
    hud() {}, pads() {}, say() {},
    set(key, value) { hud[key] = value; },
  });
  game.layout(360, 600, 2);
  game.start('big');
  assert.deepEqual([game.core.w, game.core.h, hud.cats], [18, 32, 99]);
  game.layout(1300, 520, 1);
  game.start('big');
  const m = game.core;
  assert.deepEqual([m.w, m.h, hud.cats], [32, 18, 99]);
  assert.ok(game.cell * m.h + 12 <= 520, '电脑上默认能看全大图');
  m.reveal(0);
  const last = m.cat.findIndex((cat, i) => !cat && !m.open[i]);
  for (let i = 0; i < m.size; i++) m.open[i] = Number(!m.cat[i] && i !== last);
  game.tap(last, false);
  assert.equal(m.state, 'won');
  assert.equal(hud.cats, 0);
});

test('扫雷拖动、跨格松手和取消都不翻格', () => {
  const { game, canvas, send } = setup(MinesGame);
  game.layout(300, 420, 2);
  canvas.clientWidth = parseInt(canvas.style.width);
  canvas.clientHeight = parseInt(canvas.style.height);
  const cells = [];
  game.tap = (i) => cells.push(i);
  send('pointerdown', 20, 20);
  send('pointermove', 70, 20);
  send('pointerup', 20, 20);
  send('pointerdown', game.cell + 4, 20);
  send('pointerup', game.cell + 8, 20);
  send('pointerdown', 20, 20);
  game.cancelTouch();
  send('pointerup', 20, 20);
  send('pointerdown', 20, 20);
  send('pointerup', 20, 20);
  assert.deepEqual(cells, [0]);
  assert.equal(game.press, -1);
});

test('放大时保持中心，缩小后不会越过棋盘边缘', () => {
  assert.equal(scrollOffset(600, 300, scrollAnchor(300, 300, 0)), 150);
  assert.equal(scrollOffset(900, 300, scrollAnchor(600, 300, 240)), 435);
  assert.equal(scrollOffset(400, 300, 0.95), 100);
  assert.equal(scrollOffset(200, 300, 0.95), 0);
});
