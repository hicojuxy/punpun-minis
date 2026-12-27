import test from 'node:test';
import assert from 'node:assert/strict';
import { FRUITS, GOLD_HITS, H, MODES, Slice, segDist } from '../js/slice-core.js';
import { rngFrom } from '../js/util.js';

const thing = (type, x, y) => ({ id: 1, type, r: type === 'cat' ? 46 : FRUITS[type].r, x, y, vx: 0, vy: 0, rot: 0, vr: 0, hits: 0, cool: 0 });
const quiet = (mode, ...things) => {
  const g = new Slice(mode, 420, rngFrom(1));
  g.wait = 1e9;
  g.things = things;
  return g;
};

test('点到线段的距离', () => {
  assert.equal(segDist(5, 5, 0, 0, 10, 0), 5);
  assert.equal(segDist(-3, 4, 0, 0, 10, 0), 5);
  assert.equal(segDist(3, 4, 0, 0, 0, 0), 5);
});

test('划到才算，三个以上有连切分', () => {
  const g = quiet('zen', thing('melon', 80, 300), thing('orange', 200, 300), thing('kiwi', 320, 300), thing('lemon', 200, 500));
  assert.equal(g.cut(0, 100, 420, 100).length, 0);
  assert.equal(g.cut(0, 300, 420, 300).length, 3);
  assert.equal(g.score, 35);
  for (let i = 0; i < 20; i++) g.tick(0.02);
  assert.equal(g.score, 35 + 30);
  assert.equal(g.stats.maxCombo, 3);
  assert.equal(g.things.length, 1);
});

test('经典：漏水果少一颗心，碰胖胖也少一颗，三颗没了就结束', () => {
  const g = quiet('classic', thing('melon', 100, H + 60), thing('gold', 200, H + 70), thing('cat', 300, H + 60));
  g.things.forEach((o) => (o.vy = 50));
  g.tick(0.05);
  g.tick(0.05);
  assert.equal(g.lives, 2, '黄金和胖胖自己掉下去不扣');
  g.things = [thing('cat', 200, 300)];
  g.cut(100, 300, 300, 300);
  assert.equal(g.lives, 1);
  g.things.push(thing('melon', 200, 300));
  assert.equal(g.cut(100, 300, 300, 300).length, 0, '炸毛时刀停一下');
  g.stun = 0;
  assert.equal(g.cut(100, 300, 300, 300).length, 1);
  assert.equal(g.lives, 1, '同一只不会连着扣');
  g.things = [thing('cat', 200, 300)];
  g.cut(100, 300, 300, 300);
  assert.ok(g.over);
});

test('抢瓜碰胖胖扣 30 分但不会变负数', () => {
  const g = quiet('rush', thing('cat', 200, 300));
  g.score = 20;
  g.cut(100, 300, 300, 300);
  assert.equal(g.score, 0);
  assert.equal(g.over, false);
});

test('黄金西瓜要切满次数', () => {
  const g = quiet('zen', thing('gold', 200, 300));
  let n = 0;
  while (g.things.length && n < 50) {
    g.things[0].x = 200;
    g.things[0].y = 300;
    g.cut(100, 300, 300, 300);
    g.cut(100, 300, 300, 300);
    if (g.things[0]) g.things[0].cool = 0;
    n++;
  }
  assert.equal(n, GOLD_HITS);
  assert.equal(g.score, GOLD_HITS * 5 + 50);
});

test('每 500 分补一颗心，不会超过三颗', () => {
  const g = quiet('classic');
  g.lives = 1;
  g.add(1600);
  assert.equal(g.lives, 3);
});

test('限时玩法到点就停；发呆里没有胖胖', () => {
  for (const mode of ['rush', 'zen']) {
    const g = new Slice(mode, 420, rngFrom(mode));
    let t = 0;
    let cats = 0;
    while (!g.over && t < 200) {
      g.tick(0.02);
      t += 0.02;
      cats += g.takeEvents().filter((e) => e.t === 'toss' && e.type === 'cat').length;
    }
    assert.ok(Math.abs(t - MODES[mode].limit) < 0.1);
    assert.ok(mode === 'zen' ? cats === 0 : cats > 0);
  }
});

test('抛出来的东西都飞得到中间，也不会从两边跑出去', () => {
  for (const w of [330, 420, 1000]) {
    const g = new Slice('rush', w, rngFrom(w));
    const top = new Map();
    for (let i = 0; i < 2900; i++) {
      g.tick(0.02);
      for (const o of g.things) {
        assert.ok(o.x > -5 && o.x < w + 5);
        top.set(o.id, Math.min(top.get(o.id) ?? 1e9, o.y));
      }
    }
    const live = new Set(g.things.map((o) => o.id));
    for (const [id, y] of top) if (!live.has(id)) assert.ok(y > 20 && y < H * 0.5, `最高只到 ${y}`);
  }
});
