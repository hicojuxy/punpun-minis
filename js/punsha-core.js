// 胖胖杀的规则。不碰画面、不读时间，同一个种子加同一串回答永远打出同一局，
// 所以存档只要记下种子和回答，以后做联机也只要同步回答
import { CARDS, CATS, KINDS, MODES, isWarm } from './punsha-cards.js';
import { rngFrom, shuffle } from './util.js';

export const VERSION = 1;

// ---------- 只看台面就能算的规则。画面、电脑对手和裁判用的是同一份 ----------
export const count = (p) => (p.hand ? p.hand.length : p.n);
export const alive = (T) => T.seats.filter((p) => !p.out);
const gearKind = (p, slot) => (p.gear[slot] === undefined ? null : CARDS[p.gear[slot]].k);
export const wears = (p, k) => gearKind(p, KINDS[k].slot) === k;
export const reach = (p) => (p.gear.toy === undefined ? 1 : KINDS[gearKind(p, 'toy')].reach);
export const belongings = (p) => count(p) + Object.keys(p.gear).length + p.delays.length;
export const handLimit = (p) => Math.max(0, p.hp) + (p.cat === 'tortie' ? 1 : 0);

export function distance(T, a, b) {
  const ring = alive(T).map((p) => p.seat);
  const d = Math.abs(ring.indexOf(a) - ring.indexOf(b));
  const far = Math.min(d, ring.length - d) + (T.seats[b].gear.perch !== undefined ? 1 : 0) - (T.seats[a].gear.ride !== undefined ? 1 : 0);
  return Math.max(1, far);
}

export const clawLimit = (p) => (wears(p, 'buzzer') ? Infinity : p.cat === 'tabby' ? 2 : 1);

// 自己回合里，这张手牌当什么用
export const playedAs = (p, id) => (p.cat === 'leopard' && CARDS[id].k === 'dodge' ? 'claw' : CARDS[id].k);

function targetsOf(T, me, k) {
  const others = alive(T).filter((p) => p.seat !== me.seat);
  const near = (p, r) => distance(T, me.seat, p.seat) <= r;
  if (k === 'claw') return others.filter((p) => near(p, reach(me)));
  if (k === 'nudge') return others.filter((p) => p.cat !== 'persian' && belongings(p));
  if (k === 'steal') return others.filter((p) => p.cat !== 'persian' && belongings(p) && near(p, 1));
  if (k === 'stare') return others;
  if (k === 'trap') return others.filter((p) => !p.delays.some((d) => CARDS[d].k === 'trap'));
  if (k === 'bowl') return others.filter((p) => near(p, 1) && !p.delays.some((d) => CARDS[d].k === 'bowl'));
  return null;
}

// 这张手牌现在能不能主动用。能用时给出 { card, as, targets }，不用选目标的 targets 是 null；不能用时给出 why
export function playable(T, seat, id) {
  const me = T.seats[seat];
  const as = playedAs(me, id);
  const no = (why) => ({ card: id, as, why });
  if (as === 'dodge') return no('「闪身」要等别人朝你挥爪时才能用');
  if (as === 'ignore') return no('「装没听见」要等点子牌生效时才能用');
  if (as === 'claw' && T.use.claws >= clawLimit(me)) return no('这回合的挥爪次数用完了');
  if (as === 'can' && me.hp >= me.max) return no('元气是满的，先留着吧');
  if (as === 'mint' && T.use.minted) return no('这回合已经吃过猫薄荷了');
  if (as === 'dinner' && alive(T).every((p) => p.hp >= p.max)) return no('大家元气都是满的');
  if (as === 'bath' && me.delays.some((d) => CARDS[d].k === 'bath')) return no('身上已经有一盆洗澡水了');
  const list = targetsOf(T, me, as);
  if (list && !list.length) return no(as === 'claw' || as === 'steal' || as === 'bowl' ? '没有够得着的猫' : '没有可以选的猫');
  return { card: id, as, targets: list && list.map((p) => p.seat) };
}

// 要自己点的本领。cards 是可以弃的手牌，null 表示不用弃牌
export function skillPlay(T, seat) {
  const me = T.seats[seat];
  if (!CATS[me.cat]?.act) return null;
  const no = (why) => ({ why });
  if (T.use.skill) return no('这回合已经用过了');
  const out = { cards: null, targets: null };
  if (me.cat === 'ragdoll') {
    out.cards = [...me.hand];
    out.targets = alive(T).filter((p) => p.hp < p.max).map((p) => p.seat);
    if (!out.targets.length) return no('大家元气都是满的');
  } else if (me.cat === 'cow') {
    out.cards = [...me.hand];
  } else if (me.cat === 'sphynx') {
    out.targets = alive(T).filter((p) => p.seat !== seat && count(p) > count(me)).map((p) => p.seat);
    if (!out.targets.length) return no('没有手牌比你多的猫');
  } else if (me.cat === 'shorthair') {
    out.cards = me.hand.filter((id) => !isWarm(id));
    out.targets = targetsOf(T, me, 'nudge').map((p) => p.seat);
    if (!out.cards.length) return no('手里没有冷色牌');
    if (!out.targets.length) return no('没有可以选的猫');
  }
  if (out.cards && !out.cards.length) return no('手里没有牌了');
  return out;
}

// 手里哪些牌可以拿来回应
export function answersFor(me, need, who = null) {
  return me.hand.filter((id) => {
    const k = CARDS[id].k;
    if (need === 'save') return k === 'can' || (k === 'mint' && who === me.seat);
    if (k === need) return true;
    if (need === 'dodge') return (me.cat === 'coal' && !isWarm(id)) || (me.cat === 'leopard' && k === 'claw');
    if (need === 'claw') return me.cat === 'leopard' && k === 'dodge';
    return false;
  });
}

const HARMFUL = new Set(['nudge', 'steal', 'stare', 'vacuum', 'zoom', 'trap', 'bowl', 'bath']);
export const isHarmful = (k) => HARMFUL.has(k);

class Over extends Error {}

export class Punsha {
  constructor({ mode = 'five', seed = 1, role = null, humans = [0], log = [], beats = 0 } = {}) {
    if (!MODES[mode]) throw new Error(`没有这个玩法：${mode}`);
    this.opts = { mode, seed, role, humans };
    this.mode = mode;
    this.rng = rngFrom(`punsha:${seed}`);
    this.log = [];
    this.beats = 0; // 上次回答之后过了几拍
    this.events = [];
    this.acts = []; // 大家都看得见的好意和敌意，电脑靠它猜身份
    this.deck = shuffle(CARDS.map((_, i) => i), this.rng);
    this.pile = [];
    this.open = []; // 拆快递时摊开的牌
    this.held = []; // 正在翻的牌
    this.turn = 0;
    this.phase = 'deal';
    this.round = 0;
    this.useNo = 0;
    this.use = { claws: 0, mint: 0, minted: false, skill: 0, heard: false };
    this.over = null;
    this.pending = null;
    this.seats = MODES[mode].roles.map((_, seat) => ({ seat, cat: null, role: null, hp: 0, max: 0, hand: [], gear: {}, delays: [], out: false, shown: false, nine: false, downed: 0 }));
    this.gen = this.main();
    this.step();
    for (const a of log) {
      this.skipBeats();
      if (!this.answer(a)) throw new Error('存档接不上');
    }
    for (let i = 0; i < beats && this.pending?.kind === 'beat'; i++) this.answer();
    if (log.length) this.events = [];
  }

  // ---------- 对外 ----------
  step(a) {
    const r = this.gen.next(a);
    this.pending = r.done ? null : r.value;
  }

  // 回答当前的问题。不合规矩的回答不理会，返回 false
  answer(a = null) {
    if (!this.pending) return false;
    if (this.pending.kind === 'beat') {
      this.beats++;
      this.step();
      return true;
    }
    if (!this.allows(a)) return false;
    this.log.push(a);
    this.beats = 0;
    this.step(a);
    return true;
  }

  skipBeats() {
    while (this.pending?.kind === 'beat') this.step();
  }

  allows(a) {
    const q = this.pending;
    const me = this.seats[q.seat];
    const own = (id) => Number.isInteger(id) && me.hand.includes(id);
    if (q.kind === 'cat') return q.options.includes(a?.cat);
    if (q.kind === 'play') {
      if (a?.t === 'end') return true;
      if (a?.t === 'card') {
        if (!own(a.card)) return false;
        const p = playable(this, q.seat, a.card);
        return !p.why && (p.targets ? p.targets.includes(a.to) : a.to === undefined);
      }
      if (a?.t === 'skill') {
        const s = skillPlay(this, q.seat);
        return !!s && !s.why && (s.cards ? s.cards.includes(a.card) : a.card === undefined) && (s.targets ? s.targets.includes(a.to) : a.to === undefined);
      }
      return false;
    }
    if (q.kind === 'discard') return Array.isArray(a?.cards) && a.cards.length === q.n && new Set(a.cards).size === q.n && a.cards.every(own);
    if (q.kind === 'grab') return a?.hand === true ? q.hand > 0 : q.gear.includes(a?.id) || q.delays.includes(a?.id);
    if (q.kind === 'draft') return this.open.includes(a?.card);
    // 剩下的都可以不回应
    return a === null || (own(a?.card) && q.cards.includes(a.card));
  }

  save() {
    return this.over || this.phase === 'deal' ? null : { v: VERSION, mode: this.mode, seed: this.opts.seed, role: this.opts.role, humans: this.opts.humans, log: this.log, beats: this.beats };
  }

  static restore(s) {
    if (!s || s.v !== VERSION || !MODES[s.mode] || !Array.isArray(s.log)) return null;
    try {
      const g = new Punsha(s);
      return g.over ? null : g;
    } catch (_) {
      return null;
    }
  }

  // 某只猫看得见的一切。电脑对手和画面都只拿得到这个
  view(me) {
    const q = this.pending;
    const quiet = q && (q.kind === 'ignore' || q.kind === 'save') && q.seat !== me;
    return JSON.parse(JSON.stringify({
      me,
      mode: this.mode,
      roles: MODES[this.mode].roles,
      turn: this.turn,
      phase: this.phase,
      round: this.round,
      use: this.use,
      deck: this.deck.length,
      pile: this.pile,
      open: this.open,
      acts: this.acts,
      over: this.over,
      seats: this.seats.map((p) => ({
        seat: p.seat, cat: p.cat, hp: p.hp, max: p.max, n: p.hand.length, gear: p.gear, delays: p.delays, out: p.out, nine: p.nine,
        role: p.shown || p.seat === me || this.over ? p.role : null,
        ...(p.seat === me ? { hand: p.hand } : {}),
      })),
      pending: !q ? null : q.seat === me ? q : { kind: 'wait', on: quiet || q.kind === 'beat' ? null : q.kind, seat: quiet || q.kind === 'beat' ? null : q.seat },
    }));
  }

  // 取走攒下的事件。摸到什么、偷到什么，只告诉该知道的猫
  take(me) {
    const list = this.events;
    this.events = [];
    return list.map((e) => (e.secret && !e.secret.includes(me) ? { ...e, cards: undefined, secret: undefined } : e));
  }

  // ---------- 小动作 ----------
  say(t, data = {}) {
    this.events.push({ t, ...data });
  }

  beat(ms = 1) {
    return { kind: 'beat', ms };
  }

  *ring(from) {
    for (let i = 0; i < this.seats.length; i++) {
      const s = (from + i) % this.seats.length;
      if (!this.seats[s].out) yield s;
    }
  }

  mood(by, to, w) {
    if (by !== to && by !== null) this.acts.push([by, to, w]);
  }

  top() {
    if (!this.deck.length) {
      this.deck = shuffle(this.pile, this.rng);
      this.pile = [];
      if (this.deck.length) this.say('shuffle');
    }
    return this.deck.pop();
  }

  draw(seat, n, why = null) {
    const got = [];
    while (got.length < n) {
      const id = this.top();
      if (id === undefined) break;
      got.push(id);
    }
    this.seats[seat].hand.push(...got);
    if (got.length) this.say('draw', { seat, n: got.length, cards: got, secret: [seat], why });
  }

  spend(seat, id) {
    const p = this.seats[seat];
    p.hand.splice(p.hand.indexOf(id), 1);
    this.pile.push(id);
  }

  // 手牌打出去以后：太妃的最后一张
  spent(seat) {
    const p = this.seats[seat];
    if (p.cat === 'persian' && !p.hand.length && !p.out) {
      this.say('skill', { seat });
      this.draw(seat, 1, 'skill');
    }
  }

  heal(seat, n, by = null) {
    const p = this.seats[seat];
    const got = Math.min(n, p.max - p.hp);
    if (got <= 0) return;
    p.hp += got;
    this.say('heal', { seat, n: got, by });
  }

  // 取下一件装备，牌归谁由调用的地方决定
  unwear(seat, slot) {
    const p = this.seats[seat];
    const id = p.gear[slot];
    delete p.gear[slot];
    if (CARDS[id].k === 'cone' && !p.out) this.heal(seat, 1);
    return id;
  }

  // 随机一张手牌或装备
  dropRandom(seat, handOnly = false) {
    const p = this.seats[seat];
    const slots = handOnly ? [] : Object.keys(p.gear);
    const i = Math.floor(this.rng() * (p.hand.length + slots.length));
    if (!p.hand.length && !slots.length) return;
    let id;
    if (i < p.hand.length) {
      id = p.hand[i];
      this.spend(seat, id);
    } else {
      id = this.unwear(seat, slots[i - p.hand.length]);
      this.pile.push(id);
    }
    this.say('drop', { seat, cards: [id] });
    this.spent(seat);
  }

  // 用了一张点子牌
  chatter(seat) {
    if (this.seats[seat].cat === 'siamese' && !this.seats[seat].out) {
      this.say('skill', { seat });
      this.draw(seat, 1, 'skill');
    }
  }

  canOpened(seat) {
    for (const s of this.ring(this.turn)) {
      if (s !== seat && this.seats[s].cat === 'punpun' && !this.use.heard) {
        this.use.heard = true;
        this.say('skill', { seat: s });
        this.draw(s, 1, 'skill');
      }
    }
  }

  // ---------- 一整局 ----------
  *main() {
    try {
      yield* this.deal();
      const first = this.seats.findIndex((p) => p.role === 'owner');
      let s = first;
      for (;;) {
        if (s === first || !this.round) this.round++;
        if (!this.seats[s].out) yield* this.turnOf(s);
        s = (s + 1) % this.seats.length;
      }
    } catch (e) {
      if (!(e instanceof Over)) throw e;
    }
    this.phase = 'over';
    this.say('over', this.over);
  }

  *deal() {
    const roles = shuffle([...MODES[this.mode].roles], this.rng);
    if (this.opts.role && roles.includes(this.opts.role)) {
      const i = roles.indexOf(this.opts.role);
      [roles[0], roles[i]] = [roles[i], roles[0]];
    }
    this.seats.forEach((p, i) => {
      p.role = roles[i];
      p.shown = p.role === 'owner';
    });
    const pool = shuffle(Object.keys(CATS), this.rng);
    // 窝主先挑猫，别人挑的时候已经看得见窝主是谁
    const first = roles.indexOf('owner');
    for (let i = 0; i < this.seats.length; i++) {
      const p = this.seats[(first + i) % this.seats.length];
      const options = pool.splice(0, this.opts.humans.includes(p.seat) ? 3 : 1);
      let cat = options[0];
      if (options.length > 1) {
        cat = (yield { kind: 'cat', seat: p.seat, options }).cat;
        pool.push(...options.filter((c) => c !== cat));
      }
      p.cat = cat;
      p.max = CATS[cat].hp + (p.role === 'owner' ? MODES[this.mode].bonus : 0);
      p.hp = p.max;
    }
    this.phase = 'start';
    this.turn = first;
    this.say('start', { owner: first });
    for (const s of this.ring(first)) this.draw(s, 4, 'deal');
    yield this.beat(2);
  }

  *turnOf(s) {
    const p = this.seats[s];
    this.turn = s;
    this.phase = 'ready';
    this.use = { claws: 0, mint: 0, minted: false, skill: 0, heard: false };
    this.say('turn', { seat: s });
    yield this.beat(1);
    // 玩得太久天就亮了，谁都会犯困，牌局一定收得了尾
    if (this.round >= MODES[this.mode].dawn) {
      this.say('dawn', { seat: s });
      yield* this.hurt(s, 1, null);
      if (p.out) return;
    }
    let noDraw = false;
    let noPlay = false;
    for (const id of [...p.delays].reverse()) {
      const k = CARDS[id].k;
      p.delays.splice(p.delays.indexOf(id), 1);
      this.held.push(id);
      const off = yield* this.ignored(k, null, s);
      let stay = true;
      if (!off) {
        const f = yield* this.flip(s, k);
        const suit = CARDS[f].suit;
        if (k === 'trap') noPlay = suit !== 'fish';
        else if (k === 'bowl') noDraw = suit !== 'bell';
        else if (suit === 'paw') stay = false;
        this.say('flipped', { seat: s, k, card: f, hit: k === 'trap' ? noPlay : k === 'bowl' ? noDraw : !stay });
        yield this.beat(1);
      }
      this.held.splice(this.held.indexOf(id), 1);
      if (k === 'bath' && stay) this.passBath(s, id);
      else this.pile.push(id);
      if (k === 'bath' && !stay) yield* this.hurt(s, 2, null);
      if (p.out) return;
    }
    this.phase = 'draw';
    if (!noDraw) {
      // 一对一时先手少摸一张
      const less = this.round === 1 && this.seats.length === 2 && p.role === 'owner' ? 1 : 0;
      this.draw(s, 2 + (p.cat === 'tortie' ? 1 : 0) - less, 'turn');
      yield this.beat(1);
    }
    this.phase = 'play';
    while (!noPlay) {
      const a = yield { kind: 'play', seat: s };
      if (a.t === 'end') break;
      if (a.t === 'skill') yield* this.useSkill(s, a);
      else yield* this.useCard(s, a.card, a.to);
      if (p.out) return;
    }
    this.phase = 'discard';
    const extra = p.hand.length - handLimit(p);
    if (extra > 0) {
      const { cards } = yield { kind: 'discard', seat: s, n: extra };
      for (const id of cards) this.spend(s, id);
      this.say('drop', { seat: s, cards, tidy: true });
      yield this.beat(1);
    }
    this.phase = 'end';
    if (p.cat === 'punpun' && !this.use.claws && p.hand.length < p.hp) {
      this.say('skill', { seat: s });
      this.draw(s, 1, 'skill');
      yield this.beat(1);
    }
  }

  passBath(s, id) {
    for (const n of this.ring((s + 1) % this.seats.length)) {
      if (this.seats[n].delays.some((d) => CARDS[d].k === 'bath')) continue;
      this.seats[n].delays.push(id);
      this.say('pass', { seat: n, card: id });
      return;
    }
  }

  // 翻开牌堆顶
  *flip(seat, why) {
    let id = this.top();
    // 牌全在大家手里时，借弃牌堆外的随机一张花色，不会卡住
    if (id === undefined) id = Math.floor(this.rng() * CARDS.length);
    else this.pile.push(id);
    this.say('flip', { seat, card: id, why });
    yield this.beat(1);
    return id;
  }

  // 有没有猫装没听见。from 是出牌的猫，to 是要被影响的猫
  *ignored(k, from, to) {
    let off = false;
    let last = null; // 上一个装没听见的猫
    for (;;) {
      let hit = null;
      for (const s of this.ring(this.turn)) {
        const cards = answersFor(this.seats[s], 'ignore');
        if (!cards.length) continue;
        const a = yield { kind: 'ignore', seat: s, k, from, to, off, last, use: this.useNo, cards };
        if (!a) continue;
        this.spend(s, a.card);
        this.say('ignore', { seat: s, card: a.card, k, to, off });
        const good = isHarmful(k) !== off;
        this.mood(s, to, good ? 1 : -1);
        this.chatter(s);
        this.spent(s);
        hit = s;
        yield this.beat(1);
        break;
      }
      if (hit === null) return off;
      off = !off;
      last = hit;
    }
  }

  // 要求一只猫打出闪身或挥爪。返回打没打出来
  *demand(seat, need, info) {
    const p = this.seats[seat];
    if (need === 'dodge' && wears(p, 'box') && !info.pierce) {
      const f = yield* this.flip(seat, 'box');
      const ok = isWarm(f);
      this.say('flipped', { seat, k: 'box', card: f, hit: ok });
      yield this.beat(1);
      if (ok) return true;
    }
    if (!p.hand.length) return false;
    const a = yield { kind: 'respond', seat, need, ...info, cards: answersFor(p, need) };
    if (!a) return false;
    this.spend(seat, a.card);
    this.say('respond', { seat, card: a.card, as: need });
    if (need === 'dodge' && p.cat === 'coal' && CARDS[a.card].k !== 'dodge') {
      this.say('skill', { seat });
      this.draw(seat, 1, 'skill');
    }
    this.spent(seat);
    yield this.beat(1);
    return true;
  }

  *hurt(to, n, from, pierce = false) {
    const p = this.seats[to];
    if (p.out) return;
    if (n > 1 && wears(p, 'cone') && !pierce) {
      n = 1;
      this.say('guard', { seat: to, k: 'cone' });
    }
    p.hp -= n;
    this.say('hurt', { seat: to, n, from });
    yield this.beat(1);
    if (p.hp <= 0) yield* this.sleepy(to, from);
    if (!p.out && p.cat === 'calico' && from !== null && from !== to && !this.seats[from].out && count(this.seats[from]) + Object.keys(this.seats[from].gear).length) {
      this.say('skill', { seat: to });
      this.dropRandom(from);
      yield this.beat(1);
    }
  }

  // 元气见底，等人来救
  *sleepy(to, from) {
    const p = this.seats[to];
    if (p.cat === 'kitten' && !p.nine) {
      p.nine = true;
      this.say('skill', { seat: to });
      this.heal(to, 2 - p.hp);
      this.draw(to, 2, 'skill');
      yield this.beat(1);
      return;
    }
    this.say('sleepy', { seat: to });
    yield this.beat(1);
    for (const s of [...this.ring(this.turn)]) {
      for (;;) {
        const cards = answersFor(this.seats[s], 'save', to);
        if (!cards.length) break;
        const a = yield { kind: 'save', seat: s, who: to, need: 1 - p.hp, cards };
        if (!a) break;
        this.spend(s, a.card);
        const can = CARDS[a.card].k === 'can';
        this.say('save', { seat: s, card: a.card, to });
        this.mood(s, to, 1.5);
        this.heal(to, can && s === to && p.cat === 'orange' ? 2 : 1, s);
        if (can) this.canOpened(s);
        this.spent(s);
        yield this.beat(1);
        if (p.hp > 0) return;
      }
    }
    yield* this.asleep(to, from);
  }

  *asleep(to, from) {
    const p = this.seats[to];
    const lost = [...p.hand, ...Object.values(p.gear), ...p.delays];
    p.out = true;
    p.shown = true;
    p.hp = 0;
    p.hand = [];
    p.gear = {};
    p.delays = [];
    this.pile.push(...lost);
    if (from !== null && from !== to) this.seats[from].downed++;
    this.say('asleep', { seat: to, role: p.role, from });
    this.judge();
    yield this.beat(2);
    if (from === null || from === to || this.seats[from].out) return;
    if (p.role === 'rebel') {
      this.say('reward', { seat: from });
      this.draw(from, 3, 'reward');
      yield this.beat(1);
    } else if (p.role === 'guard' && this.seats[from].role === 'owner') {
      const q = this.seats[from];
      const cards = [...q.hand, ...Object.keys(q.gear).map((slot) => this.unwear(from, slot))];
      q.hand = [];
      this.pile.push(...cards);
      this.say('sorry', { seat: from });
      if (cards.length) this.say('drop', { seat: from, cards });
      yield this.beat(1);
    }
  }

  judge() {
    const on = alive(this);
    const owner = this.seats.find((p) => p.role === 'owner');
    let side = null;
    if (owner.out) side = on.length === 1 && on[0].role === 'loner' ? 'loner' : 'rebel';
    else if (!on.some((p) => p.role === 'rebel' || p.role === 'loner')) side = 'owner';
    if (!side) return;
    const wins = (r) => (side === 'owner' ? r === 'owner' || r === 'guard' : r === side);
    this.over = { side, winners: this.seats.filter((p) => wins(p.role)).map((p) => p.seat) };
    throw new Over();
  }

  // ---------- 出牌 ----------
  *useCard(s, id, to) {
    const me = this.seats[s];
    const k = playedAs(me, id);
    const kind = KINDS[k];
    this.useNo++;
    if (kind.type === 'gear') {
      me.hand.splice(me.hand.indexOf(id), 1);
      if (me.gear[kind.slot] !== undefined) this.pile.push(this.unwear(s, kind.slot));
      me.gear[kind.slot] = id;
      this.say('wear', { seat: s, card: id });
      this.spent(s);
      yield this.beat(1);
      return;
    }
    if (kind.type === 'later') {
      const on = k === 'bath' ? s : to;
      me.hand.splice(me.hand.indexOf(id), 1);
      this.seats[on].delays.push(id);
      this.say('use', { seat: s, card: id, as: k, to: on === s ? undefined : on });
      if (on !== s) this.mood(s, on, -1);
      this.spent(s);
      yield this.beat(1);
      return;
    }
    this.spend(s, id);
    this.say('use', { seat: s, card: id, as: k, to });
    if (kind.type === 'idea') this.chatter(s);
    if (k === 'claw') this.use.claws++;
    if (k === 'claw' || k === 'stare') this.mood(s, to, -1);
    this.spent(s);
    yield this.beat(1);
    yield* this[`do_${k}`](s, to, id);
  }

  *do_claw(s, to, id) {
    const me = this.seats[s];
    const p = this.seats[to];
    const pierce = wears(me, 'laser');
    const extra = this.use.mint;
    this.use.mint = 0;
    if (p.cat === 'fold') {
      this.say('skill', { seat: to });
      const a = me.hand.length ? yield { kind: 'cost', seat: s, who: to, cards: [...me.hand] } : null;
      if (!a) {
        this.say('miss', { seat: to, why: 'fold' });
        yield this.beat(1);
        return;
      }
      this.spend(s, a.card);
      this.say('drop', { seat: s, cards: [a.card] });
      this.spent(s);
      yield this.beat(1);
    }
    if (wears(p, 'quilt') && !pierce && !isWarm(id)) {
      this.say('miss', { seat: to, why: 'quilt' });
      yield this.beat(1);
      return;
    }
    if (yield* this.demand(to, 'dodge', { from: s, why: 'claw', pierce })) {
      this.say('miss', { seat: to, why: 'dodge' });
      if (wears(me, 'swatter') && p.hand.length) {
        this.say('guard', { seat: s, k: 'swatter' });
        this.dropRandom(to, true);
      }
      if (me.cat === 'tabby') {
        this.say('skill', { seat: s });
        this.draw(s, 1, 'skill');
      }
      yield this.beat(1);
      return;
    }
    let n = 1 + extra;
    if (me.cat === 'maine' && me.hp <= 2) {
      n++;
      this.say('skill', { seat: s });
    }
    if (wears(me, 'duster') && !p.hand.length) {
      n++;
      this.say('guard', { seat: s, k: 'duster' });
    }
    const wand = wears(me, 'wand');
    yield* this.hurt(to, n, s, pierce);
    if (wand && !me.out) {
      this.draw(s, 1, 'wand');
      yield this.beat(1);
    }
  }

  *do_can(s) {
    this.heal(s, this.seats[s].cat === 'orange' ? 2 : 1, s);
    this.canOpened(s);
    yield this.beat(1);
  }

  *do_mint(s) {
    this.use.mint = 1;
    this.use.minted = true;
    this.say('minty', { seat: s });
  }

  *do_snack(s) {
    if (yield* this.ignored('snack', s, s)) return;
    this.draw(s, 2, 'snack');
    yield this.beat(1);
  }

  *do_nudge(s, to) {
    if (yield* this.ignored('nudge', s, to)) return;
    yield* this.grab(s, to, 'nudge');
  }

  *do_steal(s, to) {
    if (yield* this.ignored('steal', s, to)) return;
    yield* this.grab(s, to, 'steal');
  }

  // 推下桌和叼走：挑对方的一张牌
  *grab(s, to, k) {
    const p = this.seats[to];
    const gear = Object.values(p.gear);
    if (!belongings(p)) return;
    let a = { hand: true };
    if (gear.length + p.delays.length) a = yield { kind: 'grab', seat: s, who: to, k, hand: p.hand.length, gear, delays: [...p.delays] };
    let id;
    let hidden = false;
    let good = false;
    if (a.hand) {
      id = p.hand.splice(Math.floor(this.rng() * p.hand.length), 1)[0];
      hidden = true;
    } else if (p.delays.includes(a.id)) {
      id = a.id;
      p.delays.splice(p.delays.indexOf(id), 1);
      good = true;
    } else {
      id = this.unwear(to, KINDS[CARDS[a.id].k].slot);
    }
    this.mood(s, to, good ? 1 : -0.8);
    if (k === 'nudge') {
      this.pile.push(id);
      this.say('drop', { seat: to, cards: [id], by: s });
    } else {
      this.seats[s].hand.push(id);
      this.say('taken', { seat: to, by: s, cards: [id], secret: hidden ? [s, to] : null });
    }
    this.spent(to);
    yield this.beat(1);
  }

  *do_stare(s, to) {
    if (yield* this.ignored('stare', s, to)) return;
    let now = to;
    let other = s;
    while (yield* this.demand(now, 'claw', { from: other, why: 'stare' })) [now, other] = [other, now];
    yield* this.hurt(now, 1, other);
  }

  *everyone(s, k, need) {
    for (const t of [...this.ring((s + 1) % this.seats.length)]) {
      if (t === s || this.seats[t].out) continue;
      this.say('facing', { seat: t, k });
      if (yield* this.ignored(k, s, t)) continue;
      if (!(yield* this.demand(t, need, { from: s, why: k }))) yield* this.hurt(t, 1, s);
      if (this.seats[s].out) return;
    }
  }

  *do_vacuum(s) {
    yield* this.everyone(s, 'vacuum', 'claw');
  }

  *do_zoom(s) {
    yield* this.everyone(s, 'zoom', 'dodge');
  }

  *do_dinner(s) {
    for (const t of [...this.ring(s)]) {
      if (this.seats[t].hp >= this.seats[t].max) continue;
      if (yield* this.ignored('dinner', s, t)) continue;
      this.heal(t, 1, s);
    }
    yield this.beat(1);
  }

  *do_parcel(s) {
    for (let i = alive(this).length; i > 0; i--) {
      const id = this.top();
      if (id !== undefined) this.open.push(id);
    }
    this.say('parcel', { seat: s, cards: [...this.open] });
    yield this.beat(1);
    for (const t of [...this.ring(s)]) {
      if (!this.open.length) break;
      if (yield* this.ignored('parcel', s, t)) continue;
      const card = this.open.length > 1 ? (yield { kind: 'draft', seat: t, cards: [...this.open] }).card : this.open[0];
      this.open.splice(this.open.indexOf(card), 1);
      this.seats[t].hand.push(card);
      this.say('picked', { seat: t, card });
      yield this.beat(1);
    }
    this.pile.push(...this.open.splice(0));
  }

  // ---------- 要自己点的本领 ----------
  *useSkill(s, a) {
    const me = this.seats[s];
    this.use.skill++;
    this.useNo++;
    this.say('skill', { seat: s, to: a.to });
    if (a.card !== undefined) {
      this.spend(s, a.card);
      this.say(me.cat === 'shorthair' ? 'use' : 'drop', me.cat === 'shorthair' ? { seat: s, card: a.card, as: 'nudge', to: a.to } : { seat: s, cards: [a.card] });
    }
    yield this.beat(1);
    if (me.cat === 'ragdoll') {
      this.mood(s, a.to, 1);
      this.heal(a.to, 1, s);
    } else if (me.cat === 'cow') {
      const f = yield* this.flip(s, 'cow');
      if (isWarm(f)) {
        this.say('flipped', { seat: s, k: 'cow', card: f, hit: true });
        this.draw(s, 2, 'skill');
      } else {
        const on = alive(this);
        const t = on[Math.floor(this.rng() * on.length)].seat;
        this.say('flipped', { seat: s, k: 'cow', card: f, hit: false, to: t });
        yield this.beat(1);
        yield* this.hurt(t, 1, s);
      }
    } else if (me.cat === 'sphynx') {
      const p = this.seats[a.to];
      const id = p.hand.splice(Math.floor(this.rng() * p.hand.length), 1)[0];
      me.hand.push(id);
      this.mood(s, a.to, -0.6);
      this.say('taken', { seat: a.to, by: s, cards: [id], secret: [s, a.to] });
      this.spent(a.to);
    } else if (me.cat === 'shorthair') {
      yield* this.do_nudge(s, a.to);
      this.draw(s, 1, 'skill');
    }
    yield this.beat(1);
  }
}
