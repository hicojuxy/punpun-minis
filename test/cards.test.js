import test from 'node:test';
import assert from 'node:assert/strict';
import { Dice, card, cardName, freshDeck, isWarm, rankOf, suitOf } from '../js/cards-core.js';
import { Rush, POINTS, analyze, beats, power } from '../js/rush-core.js';
import { Soli, dailySeed, solve } from '../js/soli-core.js';
import { SoliGame } from '../js/soli.js';
import { ONE, THREE } from '../js/soli-deals.js';
import { FLOORS, FOES, MAX_HP, MODES as NIGHTS, TOYS, Vigil, isFuzz } from '../js/vigil-core.js';

const of = (...ranks) => {
  const seen = {};
  return ranks.map((r) => card((seen[r] = (seen[r] ?? -1) + 1), r));
};

test('一副牌 52 张不重不漏，随机数存下来能接着走', () => {
  const deck = freshDeck(new Dice(7).next);
  assert.equal(new Set(deck).size, 52);
  assert.deepEqual([suitOf(card(3, 13)), rankOf(card(3, 13)), cardName(card(2, 1))], [3, 13, '月亮 A']);
  assert.deepEqual([0, 1, 2, 3].map((s) => isWarm(card(s, 5))), [false, true, false, true]);
  const a = new Dice(99);
  a.next();
  const b = new Dice(a.s);
  assert.deepEqual([a.next(), a.next()], [b.next(), b.next()]);
});

// ---------- 争上游 ----------
test('争上游：认得出每种牌型，也认得出不是牌型的', () => {
  const kind = (...r) => analyze(of(...r))?.kind;
  assert.deepEqual([kind(5), kind(5, 5), kind(5, 5, 5), kind(5, 5, 5, 5), kind(5, 5, 5, 9, 9)], ['single', 'pair', 'triple', 'bomb', 'full']);
  assert.equal(kind(3, 4, 5, 6, 7), 'straight');
  assert.equal(kind(10, 11, 12, 13, 1), 'straight', 'A 可以接在 K 后面');
  assert.equal(kind(3, 3, 4, 4, 5, 5), 'pairs');
  for (const bad of [[3, 4], [3, 4, 5, 6], [11, 12, 13, 1, 2], [2, 3, 4, 5, 6], [3, 3, 4, 4], [13, 13, 1, 1, 2, 2], [5, 5, 5, 6], [5, 5, 5, 5, 6], [3, 4, 5, 6, 8]]) {
    assert.equal(kind(...bad), undefined, bad.join(' '));
  }
  assert.equal(analyze([]), null);
});

test('争上游：同型同张数比大小，2 最大，炸弹压一切', () => {
  const b = (x, y) => beats(analyze(of(...x)), analyze(of(...y)));
  assert.equal(b([2], [1]), true);
  assert.equal(b([1], [13]), true);
  assert.equal(b([3], [2]), false);
  assert.equal(b([4, 5, 6, 7, 8], [3, 4, 5, 6, 7]), true);
  assert.equal(b([4, 5, 6, 7, 8, 9], [3, 4, 5, 6, 7]), false, '张数不同不能比');
  assert.equal(b([6, 6], [5]), false);
  assert.equal(b([3, 3, 3, 3], [1, 1, 1, 2, 2]), true);
  assert.equal(b([3, 3, 3, 3], [4, 4, 4, 4]), false);
  assert.equal(b([6, 6, 6, 3, 3], [5, 5, 5, 1, 1]), true, '三带二只看三张那部分');
});

test('争上游：不该出的都出不了，三家不要就重新起头', () => {
  const g = new Rush('easy', 1);
  g.hands = [of(5, 9), of(6, 7).map((c) => c + 13), of(8, 10).map((c) => c + 13), of(11, 12).map((c) => c + 13)];
  g.turn = 0;
  g.last = null;
  assert.equal(g.pass(0), false, '起头不能不要');
  assert.equal(g.play(1, [g.hands[1][0]]), false, '没轮到');
  assert.equal(g.play(0, [card(3, 13)]), false, '手里没有');
  assert.equal(g.play(0, of(9)), true);
  assert.equal(g.play(1, [g.hands[1][0]]), false, '压不过');
  for (const who of [1, 2, 3]) assert.equal(g.pass(who), true);
  assert.deepEqual([g.turn, g.last], [0, null]);
  assert.equal(g.play(0, of(5)), true, '出完最后一张');
  assert.deepEqual([g.out, g.turn], [[0], 1]);
  for (const who of [1, 2, 3]) assert.equal(g.pass(who), true);
  assert.deepEqual([g.turn, g.last], [1, null], '出完的人没人压，由下家接着起头');
});

test('争上游：三种桌都能打到底，牌一张不多一张不少', () => {
  for (const mode of ['easy', 'hard', 'cup']) {
    for (let seed = 0; seed < 25; seed++) {
      const g = new Rush(mode, seed * 31 + 5);
      let gone = 0;
      let guard = 0;
      while (!g.over) {
        assert.ok(++guard < 3000, '卡住了');
        if (g.done) {
          assert.equal(new Set(g.out).size, 4);
          gone = 0;
          g.next();
          continue;
        }
        const who = g.turn;
        assert.ok(g.hands[who].length);
        const cards = g.choose(who);
        if (cards) {
          assert.equal(g.play(who, cards), true);
          gone += cards.length;
        } else assert.equal(g.pass(who), true);
        assert.equal(gone + g.hands.flat().length, 52);
      }
      const rounds = mode === 'cup' ? 5 : 1;
      assert.equal(g.scores.reduce((a, b) => a + b), rounds * POINTS.reduce((a, b) => a + b));
      assert.equal(g.places.length, rounds);
      assert.equal(g.save(), null);
    }
  }
});

test('争上游：老猫比随手出的强，存档接得上，坏存档不收', () => {
  let first = 0;
  for (let seed = 0; seed < 240; seed++) {
    const g = new Rush('hard', seed * 7 + 3);
    const rookie = seed % 4;
    while (!g.over) {
      const cards = g.choose(g.turn, g.turn !== rookie);
      cards ? g.play(g.turn, cards) : g.pass(g.turn);
    }
    first += g.out[0] === rookie;
  }
  assert.ok(first / 240 < 0.22, `随手出的拿第一太多：${first}`);

  const g = new Rush('cup', 8);
  for (let i = 0; i < 9; i++) {
    const cards = g.choose(g.turn);
    cards ? g.play(g.turn, cards) : g.pass(g.turn);
  }
  const s = JSON.parse(JSON.stringify(g.save()));
  const back = Rush.restore(s);
  while (!g.over || !back.over) {
    for (const x of [g, back]) {
      if (x.done) x.next();
      else {
        const cards = x.choose(x.turn);
        cards ? x.play(x.turn, cards) : x.pass(x.turn);
      }
    }
  }
  assert.deepEqual(back.scores, g.scores);
  for (const bad of [null, {}, { ...s, mode: 'constructor' }, { ...s, hands: [[1], [1], [2], [3]] }, { ...s, turn: 9 }, { ...s, round: 99 }]) assert.equal(Rush.restore(bad), null);
});

test('争上游：要得起时提示一定给得出能出的牌', () => {
  for (let seed = 0; seed < 40; seed++) {
    const g = new Rush('hard', seed);
    while (!g.over) {
      if (g.turn === 0) {
        const can = g.options(0).length > 0;
        const h = g.hint();
        assert.equal(Boolean(h), can);
        if (h) assert.equal(g.check(0, h.cards).ok, true);
      }
      const cards = g.choose(g.turn);
      cards ? g.play(g.turn, cards) : g.pass(g.turn);
    }
    assert.ok(g.hands.flat().every((c) => power(c) >= 3));
  }
});

// ---------- 接龙 ----------
const go = (g, s) => (s.deal ? g.deal() : g.move(s.from, s.to));

test('接龙：每个编号都照着找到的路走到收完', () => {
  assert.equal(new Set([...ONE, ...THREE]).size, ONE.length + THREE.length);
  for (const [mode, list] of [['one', ONE], ['three', THREE]]) {
    assert.ok(list.length >= 300);
    for (const seed of list) {
      const g = new Soli(mode, { seed });
      const r = solve(g, 2600);
      assert.ok(r.steps, `${mode} ${seed} 没走通`);
      for (const s of r.steps) assert.equal(go(g, s), true);
      assert.equal(g.won, true, `${mode} ${seed}`);
    }
  }
});

test('接龙：只能冷暖交替往下接，空列只收 K，收牌区按顺序', () => {
  const g = new Soli('one', { seed: ONE[0] });
  const [P, Y, M, F] = [0, 1, 2, 3];
  g.piles = [[card(P, 7)], [card(Y, 6)], [card(M, 6)], [card(F, 13), card(P, 12)], [], [card(Y, 1)], [card(Y, 3)]];
  g.down = [0, 0, 0, 0, 0, 0, 0];
  const pile = (i, at = 0) => ({ p: 'pile', i, at });
  assert.equal(g.can(pile(1), pile(0)), true);
  assert.equal(g.can(pile(2), pile(0)), false, '冷色接冷色');
  assert.equal(g.can(pile(0), pile(1)), false, '大的接不到小的下面');
  assert.equal(g.can(pile(1), pile(4)), false, '空列只收 K');
  assert.equal(g.can(pile(3), pile(4)), true, '整串一起搬');
  assert.equal(g.can(pile(6), { p: 'found' }), false);
  assert.equal(g.move(pile(5), { p: 'found' }), true);
  assert.equal(g.found[Y], 1);
  assert.equal(g.move(pile(3), pile(4)), true);
  assert.deepEqual(g.piles[4], [card(F, 13), card(P, 12)]);
  assert.equal(g.best({ p: 'pile', i: 4, at: 0 }), null, 'K 已经在列首，不来回搬');
});

function nearFinish(mode = 'one') {
  const g = new Soli(mode, { seed: ONE[0] });
  g.stock = [];
  g.down.fill(0);
  g.found.fill(10);
  g.moves = 70;
  g.piles = [0, 1, 2, 3].map(i => [card(i, 13), card(i ^ 1, 12), card(i, 11)]).concat([[], [], []]);
  return g;
}

function table(g) {
  const results = [];
  const ui = { hud() {}, pads() {}, pad() {}, set() {}, result(r) { results.push(r); } };
  const game = new SoliGame({ canvas: { addEventListener() {} }, ui });
  game.arrange();
  game.start(g.mode, Soli.restore(g.save()));
  const advance = n => { for (let i = 0; i < n; i++) game.frame(0.02, !game.ending); };
  return { game, advance, results };
}

test('接龙：最后一张暗牌翻开后逐张飞回收牌区，收齐只结算一次', () => {
  const g = nearFinish();
  g.down[0] = 1;
  const { game, advance, results } = table(g);
  advance(30);
  assert.equal(game.core.moves, 70);
  assert.equal(game.auto, 0);
  game.go({ p: 'pile', i: 0, at: 2 }, { p: 'found' });
  game.go({ p: 'pile', i: 1, at: 2 }, { p: 'found' });
  game.go({ p: 'pile', i: 0, at: 1 }, { p: 'found' });
  assert.ok(game.core.open);
  advance(30);
  assert.ok(game.core.moves > 73 && game.core.moves < 82);
  assert.ok(game.fly.size > 0);
  advance(200);
  assert.deepEqual(game.core.found, [13, 13, 13, 13]);
  assert.equal(game.core.hints, 0);
  assert.equal(results.length, 1);
  assert.ok(results[0].win);
});

test('接龙：读档自动收牌，点停后能悔棋和手动全收', () => {
  const { game, advance } = table(nearFinish('daily'));
  advance(30);
  assert.ok(game.core.moves > 70);
  game.act('gather', true);
  const stopped = game.core.look();
  advance(60);
  assert.equal(game.core.look(), stopped);
  game.act('undo', true);
  advance(60);
  assert.equal(game.auto, 0);
  assert.equal(game.core.undos, 1);
  game.key('KeyF', true);
  advance(120);
  assert.ok(game.core.won);
});

test('接龙：翻三张等牌堆翻完才自动收，还要重新翻的不会擅自移动', () => {
  const g = nearFinish('three');
  g.stock = g.piles[0].splice(1).reverse();
  const { game, advance } = table(g);
  advance(30);
  assert.equal(game.core.moves, 70);
  game.turnDeck();
  advance(120);
  assert.ok(game.core.won);

  const blocked = nearFinish('three');
  blocked.waste = [blocked.piles[0].pop(), blocked.piles[1].pop(), blocked.piles[1].pop()];
  const other = table(blocked);
  other.advance(90);
  assert.equal(other.game.core.look(), blocked.look());
});

test('接龙：翻三张、重新翻、悔棋都原样回得去', () => {
  const g = new Soli('three', { seed: THREE[3] });
  const start = g.look();
  assert.equal(g.stock.length, 24);
  g.deal();
  assert.deepEqual([g.stock.length, g.waste.length], [21, 3]);
  for (let i = 0; i < 7; i++) g.deal();
  assert.deepEqual([g.stock.length, g.waste.length], [0, 24]);
  g.deal();
  assert.equal(g.look(), start, '扣回去以后顺序不变');
  while (g.past.length) assert.equal(g.undo(), true);
  assert.equal(g.look(), start);
  assert.equal(g.undo(), false);
});

test('接龙：乱走一阵以后，提示说能赢就真的能照着赢', () => {
  let sure = 0;
  let total = 0;
  for (let k = 0; k < 24; k++) {
    const mode = k % 2 ? 'three' : 'one';
    const g = new Soli(mode, { seed: (k % 2 ? THREE : ONE)[k * 5] });
    const dice = new Dice(k + 1);
    for (let n = 0; n < 30 && !g.won; n++) {
      const spots = [{ p: 'waste' }];
      g.piles.forEach((p, i) => p.length && spots.push({ p: 'pile', i, at: g.down[i] }, { p: 'pile', i, at: p.length - 1 }));
      const from = dice.pick(spots);
      const to = g.best(from);
      if (to && dice.next() < 0.7) g.move(from, to);
      else g.deal();
    }
    total++;
    const h = g.hint(12000);
    if (!h.sure) continue;
    sure++;
    let guard = 0;
    while (!g.won) {
      assert.ok(++guard < 900);
      const s = g.hint(12000);
      assert.equal(s.sure, true);
      assert.equal(g.follow({ deal: s.deal, from: s.from, to: s.to }), true);
    }
  }
  assert.ok(sure / total > 0.6, `${sure}/${total}`);
});

test('接龙：存档完整还原，坏存档不收；同一天同一副', () => {
  const g = new Soli('daily', { day: '2026-12-29' });
  assert.equal(g.seed, dailySeed('2026-12-29'));
  assert.equal(g.save(), null, '还没动过不用存');
  g.deal();
  g.time = 12.5;
  const s = JSON.parse(JSON.stringify(g.save()));
  const back = Soli.restore(s);
  assert.equal(back.look(), g.look());
  assert.deepEqual([back.day, back.time, back.past.length], ['2026-12-29', 12.5, 1]);
  assert.equal(back.undo(), true);
  for (const bad of [null, {}, { ...s, waste: [] }, { ...s, mode: 'x' }, { ...s, down: [9, 1, 2, 3, 4, 5, 6] }, { ...s, piles: [] }]) assert.equal(Soli.restore(bad), null);
});

// ---------- 守夜 ----------
const hand = (g, ...list) => {
  g.hand = list.map(([s, r]) => g.make(s, r));
  return g.hand.map((c) => c.id);
};

test('守夜：点数一样或大 1 不花力气，越接越高；断了就从头算', () => {
  const g = new Vigil('night', { seed: 3 });
  g.foe.hp = g.foe.max = 500;
  const [a, b, c, d] = hand(g, [0, 4], [0, 5], [0, 5], [0, 2]);
  g.play(a);
  assert.deepEqual([g.energy, 500 - g.foe.hp], [2, 4]);
  g.play(b);
  assert.deepEqual([g.energy, 500 - g.foe.hp], [2, 4 + 6]);
  g.play(c);
  assert.deepEqual([g.energy, 500 - g.foe.hp, g.chain], [2, 4 + 6 + 7, 2]);
  g.play(d);
  assert.deepEqual([g.energy, 500 - g.foe.hp, g.chain], [1, 4 + 6 + 7 + 2, 0]);
});

test('守夜：四种花色和伙伴牌各做各的事', () => {
  const g = new Vigil('night', { seed: 4 });
  g.foe = { ...g.foe, hp: 500, max: 500, dozeMax: 9, doze: 0, block: 3 };
  g.hp = 20;
  g.energy = 9;
  const [paw, yarn, fish, moon, jack, queen, king] = hand(g, [0, 8], [1, 6], [3, 9], [2, 10], [1, 11], [1, 12], [1, 13]);
  g.play(paw);
  assert.deepEqual([g.foe.hp, g.foe.block], [495, 0], '先打掉对手的挡');
  g.play(yarn);
  assert.equal(g.block, 6);
  const before = g.hand.length;
  g.play(moon);
  assert.equal(g.foe.asleep, true);
  assert.equal(g.hand.length, before, '月亮补一张');
  g.play(fish);
  assert.equal(g.hp, 25);
  assert.ok(![...g.used, ...g.disc, ...g.draw].some((c) => c.id === fish), '小鱼吃掉就没了');
  g.last = 3;
  g.chain = 0;
  assert.equal(g.look(g.hand.find((c) => c.id === jack)).cost, 0, 'J 接谁都行');
  g.play(jack);
  const e = g.energy;
  g.play(queen);
  assert.equal(g.energy, e + 1);
  assert.equal(g.look(g.hand.find((c) => c.id === king)).cost, 0);
  g.last = 0;
  assert.equal(g.look(g.hand.find((c) => c.id === king)).cost, 2);
  const hp = g.hp;
  g.endTurn();
  assert.equal(g.hp, hp, '睡着的对手不动手');
  assert.equal(g.foe.asleep, false);
});

test('守夜：毛线墙先挡，头顶写多少就打多少；毛球吐掉就不再来', () => {
  const g = new Vigil('storm', { seed: 5 });
  for (let i = 0; i < 6; i++) {
    g.hp = g.maxHp = 999;
    g.block = 4;
    const m = g.intent;
    g.endTurn();
    // 分几下打时，墙只挡一次
    assert.equal(999 - g.hp, m.atk ? Math.max(0, m.atk * m.times - 4) : 0);
  }
  g.energy = 1;
  const [f] = hand(g, [-1, 0]);
  assert.equal(isFuzz(g.hand[0]), true);
  g.play(f);
  assert.equal(g.energy, 0);
  assert.ok(![...g.used, ...g.disc].some((c) => c.id === f));
});

test('守夜：一直接也停得下来，出过的牌回合结束才回牌堆', () => {
  const g = new Vigil('night', { seed: 6 });
  g.deck = Array.from({ length: 8 }, () => g.make(2, 5));
  g.fight();
  g.foe.dozeMax = 1e6;
  let n = 0;
  for (; n < 50; n++) {
    const c = g.hand.find((q) => g.look(q).ok);
    if (!c) break;
    g.play(c.id);
  }
  assert.equal(n, 8);
});

// 随手接着出的玩家，走完一整晚
function night(mode, seed) {
  const g = new Vigil(mode, { seed });
  let guard = 0;
  while (g.phase !== 'over') {
    assert.ok(++guard < 3000, '卡住了');
    assert.ok(g.hp >= 0 && g.hp <= g.maxHp && g.energy >= 0 && g.hand.length <= 10);
    if (g.phase === 'fight') {
      const ok = g.hand.filter((c) => g.look(c).ok).sort((a, b) => g.look(b).link - g.look(a).link || b.r - a.r);
      if (!ok.length || !g.play(ok[0].id)) g.endTurn();
    } else if (g.phase === 'card') g.takeCard(guard % 4 === 0 ? -1 : 0);
    else if (g.phase === 'toy') g.takeToy(g.offer.toys[0]);
    else if (g.hp < g.maxHp * 0.6) g.nap();
    else if (guard % 2 || !g.toss(g.deck[0].id)) {
      g.comb(g.deck[0].id, 1);
      if (g.phase === 'rest') g.comb(g.deck[1].id, -1);
      if (g.phase === 'rest') g.leave() || g.nap();
    }
    // 每一步都存一次再读回来，得一模一样
    if (guard % 7 === 0 && g.phase !== 'over') {
      const s = JSON.parse(JSON.stringify(g.save()));
      assert.deepEqual(JSON.parse(JSON.stringify(Vigil.restore(s).save())), s);
    }
  }
  return g;
}

test('守夜：整晚都能走到头，平常的晚上比雷雨夜好守', () => {
  const floors = { night: 0, storm: 0 };
  let far = 0;
  for (const mode of ['night', 'storm']) {
    for (let seed = 0; seed < 80; seed++) {
      const g = night(mode, seed * 13 + 1);
      floors[mode] += g.floor;
      if (mode === 'night') far += g.floor >= 6;
      assert.equal(g.won, g.floor === FLOORS);
      assert.equal(g.save(), null);
    }
  }
  assert.ok(floors.night > floors.storm);
  assert.ok(far >= 20, `随手玩也该常常守到第七关，实际 ${far}/80`);
});

test('守夜：每天的班固定，坏存档不收，名单里的东西都齐全', () => {
  const a = new Vigil('daily', { day: '2026-12-29' });
  const b = new Vigil('daily', { day: '2026-12-29' });
  assert.deepEqual([a.route, a.hand], [b.route, b.hand]);
  assert.equal(a.route.at(-1), 'carrier');
  assert.equal(a.hp, MAX_HP);
  assert.deepEqual([Object.keys(FOES).length, Object.keys(TOYS).length, Object.keys(NIGHTS).length], [10, 10, 3]);
  const s = JSON.parse(JSON.stringify(a.save()));
  for (const bad of [null, {}, { ...s, mode: 'toString' }, { ...s, hp: 0 }, { ...s, route: ['bag'] }, { ...s, deck: [{ id: 1, s: 9, r: 1 }] }, { ...s, phase: 'over' }, { ...s, toys: ['nope'] }]) assert.equal(Vigil.restore(bad), null);
});
