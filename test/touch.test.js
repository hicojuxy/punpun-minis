import test from 'node:test';
import assert from 'node:assert/strict';
import { canvasPoint, scrollAnchor, scrollOffset } from '../js/touch.js';
import { BlocksGame } from '../js/blocks.js';
import { SliceGame } from '../js/slice.js';
import { MinesGame } from '../js/mines.js';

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
  send('pointerdown', 30, 75);
  send('pointerup', 30, 75);
  assert.equal(turns, 1);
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
