import test from 'node:test';
import assert from 'node:assert/strict';
import { CARDS, CATS, KINDS, MODES, ROLES, SUITS, isWarm } from '../js/punsha-cards.js';
import { Punsha, answersFor, clawLimit, distance, handLimit, playable, skillPlay } from '../js/punsha-core.js';
import { decide, feelings, guessRoles } from '../js/punsha-ai.js';
import { cardArt, catSVG, drawn } from '../js/punsha-art.js';

const all = (g) => [...g.deck, ...g.pile, ...g.open, ...g.held, ...g.seats.flatMap((p) => [...p.hand, ...Object.values(p.gear), ...p.delays])];
const find = (k, suit) => CARDS.findIndex((c) => c.k === k && (!suit || c.suit === suit));

function auto(g, stop = () => false, each = () => {}) {
  for (let n = 0; !g.over && !stop(g); n++) {
    assert.ok(n < 60000, '打不完');
    each(g, n);
    if (g.pending.kind === 'beat') g.answer();
    else assert.ok(g.answer(decide(g.view(g.pending.seat))), JSON.stringify(g.pending));
  }
  return g;
}

// 摆一个局面：n 只猫，都没有手牌，轮到 0 号出牌。cards 按座位给手牌，写成 [牌名, 花色]
function scene({ cats, roles, hands = [], hp = [], gear = [], deck = [] }) {
  const mode = Object.keys(MODES).find((m) => MODES[m].roles.length === cats.length);
  const g = new Punsha({ mode, seed: 'scene', humans: [] });
  const used = new Set();
  const get = ([k, suit]) => {
    const id = CARDS.findIndex((c, i) => c.k === k && (!suit || c.suit === suit) && !used.has(i));
    assert.ok(id >= 0, `没有这张牌 ${k} ${suit}`);
    used.add(id);
    return id;
  };
  g.seats.forEach((p, i) => {
    p.cat = cats[i];
    p.role = roles[i];
    p.shown = p.role === 'owner';
    p.max = CATS[p.cat].hp;
    p.hp = hp[i] ?? p.max;
    p.hand = (hands[i] || []).map(get);
    p.gear = Object.fromEntries((gear[i] || []).map((k) => [KINDS[k].slot, get([k])]));
    p.delays = [];
  });
  const top = deck.map(get);
  g.pile = [];
  g.deck = [...CARDS.keys()].filter((i) => !used.has(i)).concat(top.reverse());
  g.round = 2;
  g.events = [];
  g.acts = [];
  g.gen = (function* () {
    try { for (;;) yield* g.turnOf(0); } catch (e) { if (!g.over) throw e; }
  }());
  // 跳过摸牌，手里只留摆好的
  const keep = g.draw;
  g.draw = () => {};
  g.step();
  g.skipBeats();
  g.draw = keep;
  return g;
}
const five = ['owner', 'rebel', 'guard', 'loner', 'rebel'];
const plain = ['tabby', 'maine', 'orange', 'leopard', 'punpun'];
const play = (g, seat, k, to) => {
  const card = g.seats[seat].hand.find((id) => CARDS[id].k === k);
  const ok = g.answer(to === undefined ? { t: 'card', card } : { t: 'card', card, to });
  g.skipBeats();
  return ok;
};
const reply = (g, a) => {
  const ok = g.answer(a);
  g.skipBeats();
  return ok;
};

test('牌表齐全：每种牌有张数、说明和画，每只猫有本领和画', () => {
  const d = drawn();
  assert.deepEqual(d.cats, Object.keys(CATS));
  assert.deepEqual(d.kinds, Object.keys(KINDS));
  for (const [k, v] of Object.entries(KINDS)) {
    assert.ok(CARDS.some((c) => c.k === k), k);
    assert.ok(v.name && v.text && v.short.length <= 7, k);
    assert.ok(!/NaN|undefined/.test(cardArt(k)), k);
  }
  for (const c of Object.keys(CATS)) for (const m of ['open', 'sleep', 'hurt', 'happy']) assert.ok(!/NaN|undefined/.test(catSVG(c, m)), c);
  assert.equal(new Set(Object.values(CATS).map((c) => c.name)).size, 16);
  assert.equal(new Set(Object.values(KINDS).map((c) => c.name)).size, 26);
  assert.ok(CARDS.every((c) => SUITS[c.suit]));
  for (const m of Object.values(MODES)) assert.ok(m.roles.every((r) => ROLES[r]) && m.roles.filter((r) => r === 'owner').length === 1);
});

for (const [mode, n] of [['duel', 60], ['five', 40], ['eight', 16]]) {
  test(`${MODES[mode].name}：电脑自己打 ${n} 局都能分出胜负，牌一张不多一张不少`, () => {
    for (let i = 0; i < n; i++) {
      const g = auto(new Punsha({ mode, seed: `t${i}`, humans: [] }), undefined, (x, k) => {
        if (k % 23) return;
        const ids = all(x);
        assert.equal(ids.length, CARDS.length);
        assert.equal(new Set(ids).size, CARDS.length);
        for (const p of x.seats) assert.ok(p.hp <= p.max && (!p.out || !p.hand.length));
      });
      const { side, winners } = g.over;
      const owner = g.seats.find((p) => p.role === 'owner');
      if (side === 'owner') assert.ok(!owner.out && g.seats.every((p) => p.out || p.role === 'owner' || p.role === 'guard'));
      else assert.ok(owner.out);
      if (side === 'loner') assert.equal(g.seats.filter((p) => !p.out).length, 1);
      assert.ok(winners.length);
      assert.equal(g.pending, null);
      assert.equal(g.save(), null);
    }
  });
}

test('看得见的只有该看见的：别人的手牌、身份、牌堆都不在视野里', () => {
  const g = auto(new Punsha({ mode: 'five', seed: 'peek', humans: [] }), (x) => x.round > 1 && x.pending.kind === 'play');
  const me = (g.turn + 1) % 5;
  const V = g.view(me);
  assert.equal(typeof V.deck, 'number');
  for (const p of V.seats) {
    assert.equal(p.hand !== undefined, p.seat === me);
    if (p.seat !== me && !g.seats[p.seat].shown) assert.equal(p.role, null);
  }
  assert.equal(V.pending.kind, 'wait');
  assert.equal(JSON.stringify(V).includes(g.opts.seed), false);
  // 换掉别人的手牌和暗身份，电脑的决定不变
  const seat = g.turn;
  const before = JSON.stringify(decide(g.view(seat)));
  const dark = g.seats.filter((p) => p.seat !== seat && !p.shown && !p.out);
  dark.forEach((p) => { p.hand = p.hand.map((_, i) => g.deck[i]); p.role = 'loner'; });
  assert.equal(JSON.stringify(decide(g.view(seat))), before);
});

test('摸到什么、偷到什么只告诉当事的猫', () => {
  const g = new Punsha({ mode: 'duel', seed: 'secret', humans: [] });
  const evs = g.take(0).filter((e) => e.t === 'draw');
  assert.ok(evs.some((e) => e.seat === 0 && e.cards.length === 4));
  assert.ok(evs.some((e) => e.seat === 1 && e.cards === undefined && e.n === 4));
});

test('存档：打到一半存下来，接上以后一模一样，坏存档不会出错', () => {
  for (const at of [5, 40, 120]) {
    const g = auto(new Punsha({ mode: 'five', seed: `save${at}`, humans: [0] }), (x) => x.log.length >= at);
    if (g.over) continue;
    g.skipBeats();
    const s = JSON.parse(JSON.stringify(g.save()));
    const r = Punsha.restore(s);
    r.skipBeats();
    assert.deepEqual(r.view(0), g.view(0));
    assert.deepEqual(all(r), all(g));
    auto(g);
    auto(r);
    assert.deepEqual(r.over, g.over);
  }
  // 正在翻牌、摸牌的时候关掉，回来也停在同一拍
  const g = new Punsha({ mode: 'eight', seed: 'beat', humans: [] });
  for (let n = 0; n < 160 && !g.over; n++) {
    g.answer(g.pending.kind === 'beat' ? null : decide(g.view(g.pending.seat)));
    if (g.over || !g.log.length) continue;
    assert.deepEqual(Punsha.restore(JSON.parse(JSON.stringify(g.save()))).view(0), g.view(0));
  }
  for (const bad of [null, {}, { v: 0 }, { v: 1, mode: 'x', log: [] }, { v: 1, mode: 'five', seed: 1, log: [{ t: 'end' }] }]) assert.equal(Punsha.restore(bad), null);
});

test('不合规矩的回答不理会', () => {
  const g = scene({ cats: plain, roles: five, hands: [[['claw'], ['dodge'], ['can']]] });
  const n = g.log.length;
  const [claw, dodge, can] = g.seats[0].hand;
  for (const a of [null, {}, { t: 'card', card: claw }, { t: 'card', card: claw, to: 2 }, { t: 'card', card: claw, to: 0 }, { t: 'card', card: dodge }, { t: 'card', card: can }, { t: 'card', card: 999 }, { t: 'skill' }]) assert.equal(g.answer(a), false);
  assert.equal(g.log.length, n);
  assert.equal(g.answer({ t: 'card', card: claw, to: 1 }), true);
});

test('距离：围成一圈算，爬架、扫地机、睡着的猫都会影响', () => {
  const g = scene({ cats: plain, roles: five });
  assert.deepEqual([1, 2, 3, 4].map((s) => distance(g, 0, s)), [1, 2, 2, 1]);
  g.seats[1].gear.perch = find('tree');
  assert.deepEqual([distance(g, 0, 1), distance(g, 1, 0)], [2, 1]);
  g.seats[0].gear.ride = find('roomba');
  assert.deepEqual([distance(g, 0, 1), distance(g, 0, 4), distance(g, 0, 2)], [1, 1, 1]);
  delete g.seats[0].gear.ride;
  g.seats[4].out = true;
  assert.equal(distance(g, 0, 3), 1);
});

test('挥爪：闪开不掉，闪不开掉一点；次数、猫薄荷、电动逗猫器', () => {
  const g = scene({ cats: ['orange', 'maine', 'tabby', 'leopard', 'punpun'], roles: five, hands: [[['claw'], ['claw'], ['mint']], [['dodge']]] });
  play(g, 0, 'claw', 1);
  assert.equal(g.pending.need, 'dodge');
  reply(g, { card: g.pending.cards[0] });
  assert.equal(g.seats[1].hp, 4);
  assert.ok(playable(g, 0, g.seats[0].hand[0]).why);
  g.seats[0].gear.toy = find('buzzer');
  play(g, 0, 'mint');
  play(g, 0, 'claw', 1);
  assert.equal(g.seats[1].hp, 2);
  assert.equal(g.use.mint, 0);
  assert.equal(clawLimit({ cat: 'tabby', gear: {} }), 2);
});

test('护具：毛毯挡冷色，快递箱翻暖色闪开，伊丽莎白圈封顶，激光笔都不认', () => {
  const setup = (guard, suit, toy, deck) => scene({ cats: plain, roles: five, hands: [[['claw', suit], ['mint']]], gear: [toy ? [toy] : [], [guard]], deck });
  let g = setup('quilt', 'paw');
  play(g, 0, 'claw', 1);
  assert.equal(g.seats[1].hp, 4);
  g = setup('quilt', 'fish');
  play(g, 0, 'claw', 1);
  assert.equal(g.seats[1].hp, 3);
  g = setup('quilt', 'paw', 'laser');
  play(g, 0, 'claw', 1);
  assert.equal(g.seats[1].hp, 3);
  g = setup('box', 'paw', null, [['can', 'fish']]);
  play(g, 0, 'claw', 1);
  assert.equal(g.seats[1].hp, 4);
  g = setup('box', 'paw', null, [['mint', 'paw']]);
  play(g, 0, 'claw', 1);
  assert.equal(g.seats[1].hp, 3);
  g = setup('cone', 'paw');
  play(g, 0, 'mint');
  play(g, 0, 'claw', 1);
  assert.equal(g.seats[1].hp, 3);
});

test('装没听见：挡得掉，也能再被挡回来', () => {
  const g = scene({ cats: plain, roles: five, hands: [[['snack'], ['ignore']], [['ignore']]] });
  play(g, 0, 'snack');
  assert.equal(g.pending.kind, 'ignore');
  assert.equal(g.pending.seat, 0);
  reply(g, null);
  assert.equal(g.pending.seat, 1);
  reply(g, { card: g.pending.cards[0] });
  assert.equal(g.pending.off, true);
  reply(g, { card: g.pending.cards[0] });
  assert.equal(g.seats[0].hand.length, 2);
});

test('吸尘器和互瞪：打不出挥爪就掉元气', () => {
  let g = scene({ cats: ['orange', 'maine', 'tabby', 'leopard', 'punpun'], roles: five, hands: [[['vacuum'], ['stare'], ['claw']], [['claw']], [], [['dodge']]] });
  play(g, 0, 'vacuum');
  reply(g, { card: g.pending.cards[0] });
  assert.equal(g.pending.seat, 3);
  assert.equal(g.pending.cards.length, 1, '豹猫的闪身能当挥爪');
  reply(g, null);
  assert.deepEqual(g.seats.map((p) => p.hp), [5, 4, 3, 3, 3]);
  g.seats[2].hand = [find('claw', 'bell')];
  g.deck = g.deck.filter((id) => id !== g.seats[2].hand[0]);
  play(g, 0, 'stare', 2);
  reply(g, { card: g.pending.cards[0] });
  reply(g, { card: g.pending.cards[0] });
  assert.equal(g.seats[2].hp, 2);
});

test('留在身上的牌：轮到时翻牌，箱子跳过出牌，洗澡水会传下去', () => {
  const run = (k, top, tail = []) => {
    const g = scene({ cats: plain, roles: five, deck: [top, ...tail] });
    const id = find(k);
    g.deck = g.deck.filter((x) => x !== id);
    g.seats[0].delays = [id];
    g.gen = (function* () { yield* g.turnOf(0); g.done = true; yield { kind: 'stop', seat: 0 }; }());
    g.step();
    g.skipBeats();
    return g;
  };
  assert.equal(run('trap', ['can', 'fish']).pending.kind, 'play');
  assert.equal(run('trap', ['claw', 'paw']).done, true);
  assert.equal(run('bowl', ['claw', 'bell']).seats[0].hand.length, 2);
  assert.equal(run('bowl', ['claw', 'yarn']).seats[0].hand.length, 0);
  let g = run('bath', ['claw', 'yarn']);
  assert.equal(g.seats[1].delays.length, 1);
  g = run('bath', ['claw', 'paw']);
  assert.equal(g.seats[0].hp, 2);
});

test('快睡着时能救回来；没人救就亮身份，捣蛋猫睡了送走它的猫摸三张', () => {
  let g = scene({ cats: plain, roles: five, hands: [[['claw']], [], [['can']]], hp: [4, 1] });
  play(g, 0, 'claw', 1);
  assert.equal(g.pending.kind, 'save');
  assert.equal(g.pending.seat, 2);
  reply(g, { card: g.pending.cards[0] });
  assert.equal(g.seats[1].hp, 1);
  assert.equal(g.seats[4].hand.length, 1, '胖胖听见开罐头摸一张');
  g = scene({ cats: plain, roles: five, hands: [[['claw']], [], [['can']]], hp: [4, 1] });
  play(g, 0, 'claw', 1);
  reply(g, null);
  assert.ok(g.seats[1].out && g.seats[1].shown);
  assert.equal(g.seats[0].hand.length, 3);
});

test('窝主误伤守窝猫要丢光牌', () => {
  const g = scene({ cats: plain, roles: ['owner', 'guard', 'rebel', 'loner', 'rebel'], hands: [[['claw'], ['dodge'], ['can']]], hp: [4, 1], gear: [['wand']] });
  play(g, 0, 'claw', 1);
  reply(g, null);
  assert.ok(g.seats[1].out);
  assert.equal(Object.keys(g.seats[0].gear).length, 0);
  assert.ok(g.seats[0].hand.length <= 1);
});

test('胜负：窝主睡了捣蛋猫赢，只剩独行猫时独行猫赢，坏猫都睡了窝主赢', () => {
  const end = (roles, out, victim) => {
    const g = scene({ cats: plain, roles, hands: [[['claw']]], hp: [4, 1, 1, 1, 1] });
    out.forEach((s) => { g.seats[s].out = true; });
    play(g, 0, 'claw', victim);
    return g.over?.side;
  };
  assert.equal(end(['rebel', 'owner', 'guard', 'loner', 'rebel'], [], 1), 'rebel');
  assert.equal(end(['loner', 'owner', 'guard', 'rebel', 'rebel'], [2, 3, 4], 1), 'loner');
  assert.equal(end(['loner', 'owner', 'guard', 'rebel', 'rebel'], [3, 4], 1), 'rebel');
  assert.equal(end(['owner', 'rebel', 'guard', 'loner', 'rebel'], [3, 4], 1), 'owner');
});

test('本领', () => {
  const me = (cat, hand) => ({ seat: 0, cat, hand, gear: {} });
  assert.deepEqual(answersFor(me('coal', [find('claw', 'paw'), find('claw', 'fish')]), 'dodge'), [find('claw', 'paw')]);
  assert.equal(answersFor(me('leopard', [find('claw')]), 'dodge').length, 1);
  assert.equal(handLimit({ cat: 'tortie', hp: 2 }), 3);
  // 九条命
  let g = scene({ cats: ['tabby', 'kitten', 'orange', 'leopard', 'punpun'], roles: five, hands: [[['claw'], ['claw']]], hp: [4, 1] });
  play(g, 0, 'claw', 1);
  assert.deepEqual([g.seats[1].hp, g.seats[1].nine, g.seats[1].hand.length], [2, true, 2]);
  // 装可怜：不弃牌这一爪就不算
  g = scene({ cats: ['tabby', 'fold', 'orange', 'leopard', 'punpun'], roles: five, hands: [[['claw'], ['claw'], ['can']]] });
  play(g, 0, 'claw', 1);
  assert.equal(g.pending.kind, 'cost');
  reply(g, null);
  assert.equal(g.seats[1].hp, 4);
  // 撒娇、蹭暖、拆家
  g = scene({ cats: ['ragdoll', 'maine', 'orange', 'leopard', 'punpun'], roles: five, hands: [[['dodge']]], hp: [3, 4, 2] });
  assert.deepEqual(skillPlay(g, 0).targets, [2]);
  reply(g, { t: 'skill', card: g.seats[0].hand[0], to: 2 });
  assert.equal(g.seats[2].hp, 3);
  assert.ok(skillPlay(g, 0).why);
  g = scene({ cats: ['sphynx', 'maine', 'orange', 'leopard', 'punpun'], roles: five, hands: [[], [['dodge']]] });
  reply(g, { t: 'skill', to: 1 });
  assert.deepEqual([g.seats[0].hand.length, g.seats[1].hand.length], [1, 0]);
  g = scene({ cats: ['shorthair', 'maine', 'persian', 'leopard', 'punpun'], roles: five, hands: [[['claw', 'paw']], [['dodge']], [['dodge']]] });
  assert.deepEqual(skillPlay(g, 0).targets, [1], '高冷的猫不能选');
  reply(g, { t: 'skill', card: g.seats[0].hand[0], to: 1 });
  assert.deepEqual([g.seats[0].hand.length, g.seats[1].hand.length], [1, 0]);
});

test('电脑会按身份行动：打窝主的像捣蛋猫，捣蛋猫护着它，守窝猫想打它', () => {
  const g = scene({ cats: plain, roles: ['owner', 'rebel', 'guard', 'loner', 'rebel'] });
  g.acts = [[1, 0, -1], [1, 0, -1], [2, 1, -1]];
  const { odds } = guessRoles(g.view(0));
  assert.ok(odds[1].rebel > 0.75);
  assert.ok(odds[2].guard > odds[1].guard);
  for (const p of [1, 2, 3, 4]) assert.ok(Math.abs(Object.values(odds[p]).reduce((a, b) => a + b, 0) - 1) < 1e-9);
  assert.ok(feelings(g.view(2))[1] > 0.5);
  assert.ok(feelings(g.view(4))[1] < 0);
  assert.ok(feelings(g.view(4))[0] > 1);
  assert.ok(feelings(g.view(3))[0] < 0, '独行猫先留着窝主');
});

test('冷暖色', () => {
  assert.ok(isWarm(find('can')) && !isWarm(find('mint')));
});
