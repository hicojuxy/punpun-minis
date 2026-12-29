// 胖胖争上游的规则和三只猫的打法。四个人各拿 13 张，先出完的是上游
import { card, isCard, rankOf, freshDeck, Dice } from './cards-core.js';

// 大小：3 最小，然后到 K、A，2 最大
export const power = (c) => (rankOf(c) < 3 ? rankOf(c) + 13 : rankOf(c));
export const powerName = (p) => ({ 11: 'J', 12: 'Q', 13: 'K', 14: 'A', 15: '2' })[p] || String(p);

export const MODES = {
  easy: { name: '小奶猫桌', desc: '一局定名次，对手想到哪儿出到哪儿', rounds: 1, smart: false },
  hard: { name: '老猫桌', desc: '一局定名次，对手会算牌，也会留炸弹', rounds: 1, smart: true },
  cup: { name: '五局赛', desc: '和老猫打五局，上游 5 分，二游 3 分，三游 1 分', rounds: 5, smart: true },
};
export const POINTS = [5, 3, 1, 0];
export const PLACES = ['上游', '二游', '三游', '末游'];
export const KINDS = { single: '单张', pair: '对子', triple: '三张', full: '三带二', straight: '顺子', pairs: '连对', bomb: '炸弹' };

const countsOf = (cards) => {
  const n = Array(16).fill(0);
  for (const c of cards) n[power(c)]++;
  return n;
};

// 认牌型。认不出返回 null
export function analyze(cards) {
  const n = countsOf(cards);
  const ps = [];
  for (let p = 3; p <= 15; p++) if (n[p]) ps.push(p);
  const len = cards.length;
  const lo = ps[0];
  if (!len) return null;
  if (ps.length === 1) {
    const kind = [0, 'single', 'pair', 'triple', 'bomb'][len];
    return kind ? { kind, n: len, key: lo } : null;
  }
  if (len === 5 && ps.length === 2) {
    const three = ps.find((p) => n[p] === 3);
    if (three) return { kind: 'full', n: 5, key: three };
  }
  const hi = ps[ps.length - 1];
  const run = hi - lo === ps.length - 1 && hi <= 14;
  if (run && len >= 5 && ps.every((p) => n[p] === 1)) return { kind: 'straight', n: len, key: hi };
  if (run && ps.length >= 3 && ps.every((p) => n[p] === 2)) return { kind: 'pairs', n: len, key: hi };
  return null;
}

export function beats(a, b) {
  if (!b) return true;
  if (a.kind === 'bomb') return b.kind !== 'bomb' || a.key > b.key;
  return a.kind === b.kind && a.n === b.n && a.key > b.key;
}

// 按点数张数列出能出的牌。use 是 [点数, 张数] 的列表；must 限定一定要用到哪个点数
function plays(n, last, must = 0) {
  const out = [];
  const add = (kind, len, key, use) => {
    const t = { kind, n: len, key, use };
    if (!beats(t, last)) return;
    if (must && !use.some(([p]) => p === must)) return;
    out.push(t);
  };
  for (let p = 3; p <= 15; p++) {
    if (n[p] >= 1) add('single', 1, p, [[p, 1]]);
    if (n[p] >= 2) add('pair', 2, p, [[p, 2]]);
    if (n[p] >= 3) {
      add('triple', 3, p, [[p, 3]]);
      for (let q = 3; q <= 15; q++) if (q !== p && n[q] >= 2) add('full', 5, p, [[p, 3], [q, 2]]);
    }
    if (n[p] === 4) add('bomb', 4, p, [[p, 4]]);
  }
  for (const [each, min, kind] of [[1, 5, 'straight'], [2, 3, 'pairs']]) {
    for (let a = 3; a <= 14; a++) {
      const use = [];
      for (let p = a; p <= 14 && n[p] >= each; p++) {
        use.push([p, each]);
        if (use.length >= min) add(kind, use.length * each, p, use.slice());
      }
    }
  }
  return out;
}

// 这手牌多半能不能拿回出牌权：0 肯定被压，1 肯定没人要得起
function grip({ kind, n, key }) {
  if (kind === 'bomb') return 1.25;
  if (kind === 'single') return key === 15 ? 0.85 : key === 14 ? 0.4 : key === 13 ? 0.15 : 0;
  if (kind === 'pair') return key === 15 ? 1 : key >= 13 ? 0.65 : key >= 11 ? 0.35 : key >= 9 ? 0.12 : 0;
  if (kind === 'triple') return key >= 12 ? 0.85 : key >= 8 ? 0.55 : 0.3;
  if (kind === 'full') return key >= 11 ? 0.9 : key >= 7 ? 0.65 : 0.45;
  if (kind === 'straight') return Math.min(0.95, 0.25 + (key - 7) * 0.08 + (n - 5) * 0.12);
  return Math.min(0.95, 0.5 + (key - 5) * 0.05 + (n - 6) * 0.1);
}

// 把一手牌出完大约要费几次出牌权，越小越好
const memo = new Map();
export function handCost(n) {
  let low = 0;
  for (let p = 3; p <= 15; p++) if (n[p]) { low = p; break; }
  if (!low) return 0;
  const key = n.join('');
  const known = memo.get(key);
  if (known !== undefined) return known;
  let best = Infinity;
  for (const t of plays(n, null, low)) {
    for (const [p, k] of t.use) n[p] -= k;
    const v = 1 - grip(t) + handCost(n);
    for (const [p, k] of t.use) n[p] += k;
    if (v < best) best = v;
  }
  if (memo.size > 60000) memo.clear();
  memo.set(key, best);
  return best;
}

export class Rush {
  constructor(mode, seed = Math.floor(Math.random() * 2 ** 32)) {
    this.mode = mode;
    this.dice = new Dice(seed);
    this.round = 0;
    this.scores = [0, 0, 0, 0];
    this.places = []; // 每局我的名次
    this.time = 0;
    this.hints = 0;
    this.events = [];
    this.over = false;
    this.deal();
  }

  deal() {
    const deck = freshDeck(this.dice.next);
    this.hands = [0, 1, 2, 3].map((i) => deck.slice(i * 13, i * 13 + 13).sort(byPower));
    this.turn = this.hands.findIndex((h) => h.includes(card(0, 3)));
    this.last = null; // { who, cards, combo }
    this.passes = 0;
    this.out = []; // 出完的先后
    this.said = [null, null, null, null]; // 每家这一圈最后做了什么
    this.done = false;
    this.round++;
    this.bombs = 0;
    this.events.push({ t: 'deal', first: this.turn });
  }

  tick(dt) {
    if (!this.done) this.time += dt;
  }

  takeEvents() {
    const e = this.events;
    this.events = [];
    return e;
  }

  // 选中的牌现在能不能出；不能的话说清为什么
  check(who, cards) {
    if (this.done || this.turn !== who) return { ok: false, why: '还没轮到你' };
    if (!cards.length) return { ok: false, why: '先点几张牌' };
    if (!cards.every((c) => this.hands[who].includes(c))) return { ok: false, why: '手里没有这张牌' };
    const combo = analyze(cards);
    if (!combo) return { ok: false, why: '这几张凑不成牌型' };
    if (this.last && !beats(combo, this.last.combo)) {
      const b = this.last.combo;
      return { ok: false, why: combo.kind !== b.kind || combo.n !== b.n ? `要出${b.n > 3 ? ` ${b.n} 张的` : ''}${KINDS[b.kind]}，或者用炸弹` : '点数不够大' };
    }
    return { ok: true, combo };
  }

  play(who, cards) {
    const r = this.check(who, cards);
    if (!r.ok) return false;
    this.hands[who] = this.hands[who].filter((c) => !cards.includes(c));
    this.last = { who, cards: cards.slice().sort(byPower), combo: r.combo };
    this.passes = 0;
    this.said = this.said.map((s) => (s === 'pass' ? null : s));
    this.said[who] = 'play';
    if (r.combo.kind === 'bomb') this.bombs++;
    this.events.push({ t: 'play', who, cards: this.last.cards, combo: r.combo });
    if (!this.hands[who].length) {
      this.out.push(who);
      this.events.push({ t: 'out', who, place: this.out.length - 1 });
      if (this.out.length === 3) {
        this.finishRound();
        return true;
      }
    }
    this.advance();
    return true;
  }

  pass(who) {
    if (this.done || this.turn !== who || !this.last) return false;
    this.passes++;
    this.said[who] = 'pass';
    this.events.push({ t: 'pass', who });
    this.advance();
    return true;
  }

  advance() {
    const alive = [0, 1, 2, 3].filter((i) => this.hands[i].length);
    // 除了出牌的那家，其他还有牌的都不要：清台，由他（或者他的下家）接着出
    const need = alive.filter((i) => i !== this.last.who).length;
    if (this.passes >= need) {
      this.turn = this.last.who;
      this.last = null;
      this.passes = 0;
      this.said = [null, null, null, null];
      while (!this.hands[this.turn].length) this.turn = (this.turn + 1) % 4;
      this.events.push({ t: 'clear', who: this.turn });
      return;
    }
    do this.turn = (this.turn + 1) % 4;
    while (!this.hands[this.turn].length || this.turn === this.last.who);
  }

  finishRound() {
    this.out.push([0, 1, 2, 3].find((i) => this.hands[i].length));
    this.out.forEach((who, i) => (this.scores[who] += POINTS[i]));
    this.places.push(this.out.indexOf(0));
    this.done = true;
    this.over = this.round >= MODES[this.mode].rounds;
    this.events.push({ t: 'round', place: this.out.indexOf(0), over: this.over });
  }

  next() {
    if (this.done && !this.over) this.deal();
  }

  // 总名次：分数比我高的有几家。同分算我靠前
  get rank() {
    return this.scores.filter((s, i) => i && s > this.scores[0]).length;
  }

  // 所有出得了的牌，配好具体是哪几张
  options(who) {
    const hand = this.hands[who];
    return plays(countsOf(hand), this.last?.combo).map((t) => ({ ...t, cards: pick(hand, t.use) }));
  }

  // 只看自己的牌、台面和各家剩几张，不偷看别人的牌
  choose(who, smart = MODES[this.mode].smart) {
    const hand = this.hands[who];
    const list = this.options(who);
    if (!list.length) return null;
    const all = list.find((t) => t.n === hand.length);
    if (all) return all.cards;
    if (!smart) return this.chooseLoose(list, hand);

    const n = countsOf(hand);
    const now = handCost(n);
    const rest = [0, 1, 2, 3].filter((i) => i !== who && this.hands[i].length).map((i) => this.hands[i].length);
    const near = Math.min(...rest);
    const threat = this.last ? this.hands[this.last.who].length : 0;
    let best = null;
    let score = -Infinity;
    for (const t of list) {
      for (const [p, k] of t.use) n[p] -= k;
      const after = handCost(n);
      for (const [p, k] of t.use) n[p] += k;
      let v = now - after; // 出掉以后省下多少
      if (!this.last) {
        // 先手：先走小的、张数多的，大牌留着收尾
        v += (1 - grip(t)) * 0.23 + t.n * 0.03 - t.key * 0.03;
        if (t.kind === 'bomb') v -= 0.47;
        if (near === 1 && t.kind === 'single') v -= t.key >= 14 ? 0.1 : 1.2 - t.key * 0.05;
        if (near === 2 && t.kind === 'pair') v -= 0.5 - t.key * 0.02;
      } else {
        v += grip(t) * 0.54 - t.key * 0.023;
        if (t.kind === 'bomb') v -= 0.95;
        if (threat <= 3) v += 1.09 + (threat === 1 ? 0.6 : 0);
        else if (near <= 2) v += 0.2;
        // 压完就只剩一两手了，值得花大牌
        if (after <= 1.05) v += 0.82;
      }
      if (v > score) {
        score = v;
        best = t;
      }
    }
    if (this.last && score < -0.43) return null;
    return best.cards;
  }

  // 上面那几个系数是让四只老猫互相打几万局挑出来的
  chooseLoose(list, hand) {
    if (this.last && this.dice.next() < 0.22) return null;
    const plain = list.filter((t) => t.kind !== 'bomb');
    if (!plain.length) return hand.length <= 6 || this.dice.next() < 0.3 ? list[0].cards : null;
    if (this.last) return plain.reduce((a, b) => (b.key < a.key ? b : a)).cards;
    // 先手时从最小的那张出发，随手挑一种带上它的出法
    const low = Math.min(...hand.map(power));
    const start = plain.filter((t) => t.use.some(([p]) => p === low));
    return this.dice.pick(start).cards;
  }

  // 给人的提示：老猫会怎么出。老猫不想要但其实要得起时，也告诉你能出的最小一手
  hint() {
    this.hints++;
    const best = this.choose(0, true);
    if (best) return { cards: best, wise: true };
    const list = this.options(0);
    if (!list.length) return null;
    const t = list.reduce((a, b) => ((a.kind === 'bomb') - (b.kind === 'bomb') || a.key - b.key) <= 0 ? a : b);
    return { cards: t.cards, wise: false };
  }

  save() {
    if (this.over) return null;
    const { mode, round, scores, places, time, hints, hands, turn, last, passes, out, said, done, bombs } = this;
    return { v: 1, mode, seed: this.dice.s, round, scores, places, time, hints, hands, turn, last, passes, out, said, done, bombs };
  }

  static restore(s) {
    try {
      if (s?.v !== 1 || !Object.hasOwn(MODES, s.mode)) return null;
      const all = s.hands.flat();
      if (s.hands.length !== 4 || !all.every(isCard) || new Set(all).size !== all.length || !all.length) return null;
      if (!(s.turn >= 0 && s.turn < 4) || s.scores.length !== 4 || !s.scores.every(Number.isFinite)) return null;
      if (!(s.round >= 1 && s.round <= MODES[s.mode].rounds)) return null;
      const g = new Rush(s.mode, s.seed);
      const last = s.last && { who: s.last.who, cards: s.last.cards, combo: analyze(s.last.cards) };
      if (last && (!last.combo || !(last.who >= 0 && last.who < 4))) return null;
      if (!s.done && !s.hands[s.turn].length) return null;
      g.events = [];
      for (const k of ['round', 'scores', 'places', 'turn', 'passes', 'out', 'said']) g[k] = structuredClone(s[k]);
      g.hands = s.hands.map((h) => h.slice().sort(byPower));
      g.last = last || null;
      g.dice = new Dice(s.seed);
      g.time = Number(s.time) || 0;
      g.hints = Number(s.hints) || 0;
      g.bombs = Number(s.bombs) || 0;
      g.done = Boolean(s.done);
      return g;
    } catch (_) {
      return null;
    }
  }
}

export const byPower = (a, b) => power(b) - power(a) || a - b;

function pick(hand, use) {
  const out = [];
  for (const [p, k] of use) out.push(...hand.filter((c) => power(c) === p).slice(-k));
  return out;
}
