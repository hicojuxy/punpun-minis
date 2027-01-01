// 胖胖接龙的规则和找路。七列牌，冷暖交替往下接，同花色从 A 收到 K
import { card, freshDeck, isCard, isWarm, rankOf, suitOf, seedFrom } from './cards-core.js';
import { rngFrom } from './util.js';
import { ONE, THREE } from './soli-deals.js';

export const MODES = {
  one: { name: '翻一张', desc: '牌堆每次翻一张，轻松理牌', draw: 1 },
  three: { name: '翻三张', desc: '每次翻三张，要多想几步', draw: 3 },
  daily: { name: '每日一副', desc: '今天所有人都是同一副牌，翻一张', draw: 1 },
};

export const dealOf = (seed) => freshDeck(rngFrom(`punpun-soli-${seed}`));
export const dailySeed = (day) => ONE[seedFrom(`daily-${day}`) % ONE.length];

const fits = (c, on) => (on === undefined ? rankOf(c) === 13 : rankOf(on) === rankOf(c) + 1 && isWarm(on) !== isWarm(c));

export class Soli {
  constructor(mode, { day = '', seed, rng = Math.random } = {}) {
    this.mode = mode;
    this.day = mode === 'daily' ? day : '';
    const list = mode === 'three' ? THREE : ONE;
    this.seed = seed ?? (mode === 'daily' ? dailySeed(day) : list[Math.floor(rng() * list.length)]);
    this.draw = MODES[mode].draw;
    const deck = dealOf(this.seed);
    this.piles = [];
    this.down = []; // 每列底下还有几张没翻开
    for (let i = 0; i < 7; i++) {
      this.piles.push(deck.splice(0, i + 1));
      this.down.push(i);
    }
    this.stock = deck; // 末尾是最上面
    this.waste = [];
    this.found = [0, 0, 0, 0]; // 每门收到几了
    this.moves = 0;
    this.time = 0;
    this.hints = 0;
    this.undos = 0;
    this.past = [];
    this.plan = null; // 找好的路，{ at, steps }
    this.events = [];
  }

  get won() {
    return this.found.every((n) => n === 13);
  }

  get open() {
    return this.down.every((n) => n === 0);
  }

  tick(dt) {
    if (this.moves && !this.won) this.time += dt;
  }

  takeEvents() {
    const e = this.events;
    this.events = [];
    return e;
  }

  look() {
    return JSON.stringify([this.piles, this.down, this.stock, this.waste, this.found]);
  }

  remember() {
    this.past.push(this.look());
    if (this.past.length > 400) this.past.shift();
    this.moves++;
  }

  undo() {
    if (!this.past.length || this.won) return false;
    [this.piles, this.down, this.stock, this.waste, this.found] = JSON.parse(this.past.pop());
    this.undos++;
    this.moves++;
    this.events.push({ t: 'undo' });
    return true;
  }

  // 翻牌堆。空了就把翻过的整摞扣回去
  deal() {
    if (!this.stock.length && !this.waste.length) return false;
    this.remember();
    if (!this.stock.length) {
      this.stock = this.waste.reverse();
      this.waste = [];
      this.events.push({ t: 'recycle' });
    } else {
      const n = Math.min(this.draw, this.stock.length);
      for (let i = 0; i < n; i++) this.waste.push(this.stock.pop());
      this.events.push({ t: 'draw', n });
    }
    return true;
  }

  // from: { p: 'waste' } { p: 'found', i } { p: 'pile', i, at }；拿起来的是哪几张，不能拿就是 null
  lift(from) {
    if (from.p === 'waste') return this.waste.length ? [this.waste[this.waste.length - 1]] : null;
    if (from.p === 'found') return this.found[from.i] ? [card(from.i, this.found[from.i])] : null;
    const pile = this.piles[from.i];
    // 翻开的部分一定是接好的，所以从哪张拿都行
    return pile && from.at >= this.down[from.i] && from.at < pile.length ? pile.slice(from.at) : null;
  }

  can(from, to) {
    const cards = this.lift(from);
    if (!cards) return false;
    if (to.p === 'found') return from.p !== 'found' && cards.length === 1 && this.found[suitOf(cards[0])] === rankOf(cards[0]) - 1;
    if (from.p === 'pile' && from.i === to.i) return false;
    const pile = this.piles[to.i];
    return fits(cards[0], pile[pile.length - 1]);
  }

  move(from, to) {
    if (!this.can(from, to)) return false;
    const cards = this.lift(from);
    this.remember();
    if (from.p === 'waste') this.waste.pop();
    else if (from.p === 'found') this.found[from.i]--;
    else {
      const pile = this.piles[from.i];
      pile.length = from.at;
      if (pile.length && this.down[from.i] === pile.length) {
        this.down[from.i]--;
        this.events.push({ t: 'flip', c: pile[pile.length - 1], i: from.i });
      }
    }
    if (to.p === 'found') {
      this.found[suitOf(cards[0])]++;
      this.events.push({ t: 'found', c: cards[0] });
    } else {
      this.piles[to.i].push(...cards);
      this.events.push({ t: 'pile', cards, i: to.i });
    }
    if (this.won) this.events.push({ t: 'won' });
    return true;
  }

  // 点一下牌时它最该去哪儿：能收就收，其次接到有牌的列，最后才占空列
  best(from) {
    const cards = this.lift(from);
    if (!cards) return null;
    if (this.can(from, { p: 'found' })) return { p: 'found' };
    const spots = [0, 1, 2, 3, 4, 5, 6].filter((i) => this.can(from, { p: 'pile', i }));
    const full = spots.find((i) => this.piles[i].length);
    if (full !== undefined) return { p: 'pile', i: full };
    // K 本来就在列首，换个空列没有意义
    if (!spots.length || (from.p === 'pile' && from.at === 0)) return null;
    return { p: 'pile', i: spots[0] };
  }

  // 收了也绝不会后悔的牌：比它小一点的异色牌都已经收好了
  safe() {
    const ok = (c) => {
      const r = rankOf(c);
      if (this.found[suitOf(c)] !== r - 1) return false;
      return r <= 2 || [0, 1, 2, 3].every((s) => isWarm(card(s, 1)) === isWarm(c) || this.found[s] >= r - 1);
    };
    const w = this.waste[this.waste.length - 1];
    if (w !== undefined && ok(w)) return { p: 'waste' };
    for (let i = 0; i < 7; i++) {
      const pile = this.piles[i];
      if (pile.length && ok(pile[pile.length - 1])) return { p: 'pile', i, at: pile.length - 1 };
    }
    return null;
  }

  // 只试从列尾和翻牌区直接收牌。每次收走一张只会露出更多牌，不必回溯。
  planFinish() {
    if (this.stock.length || !this.open || this.won) return false;
    const stacks = [...this.piles, this.waste].map(p => p.slice());
    const found = this.found.slice();
    const steps = [];
    while (!found.every(n => n === 13)) {
      const i = stacks.findIndex(p => {
        const c = p.at(-1);
        return c !== undefined && found[suitOf(c)] === rankOf(c) - 1;
      });
      if (i < 0) return false; // 还得挪牌或重新翻，留给玩家
      const pile = stacks[i];
      found[suitOf(pile.pop())]++;
      const from = i === this.piles.length ? { p: 'waste' } : { p: 'pile', i, at: pile.length };
      steps.push({ from, to: { p: 'found' } });
    }
    this.plan = { at: this.look(), steps };
    return true;
  }

  // 下一步：{ deal: true } 或 { from, to }，sure 表示这条路确实能走到全部收完
  hint(limit = 9000) {
    const at = this.look();
    if (this.plan?.at !== at) {
      const r = solve(this, limit);
      this.plan = r.steps ? { at, steps: r.steps } : null;
      if (!r.steps) return { ...this.guess(), sure: false, dead: r.done };
    }
    return { ...this.plan.steps[0], sure: true };
  }

  // 照着找好的路走一步，并把剩下的路留着给下一次提示
  follow(step) {
    const steps = this.plan?.steps;
    const ok = step.deal ? this.deal() : this.move(step.from, step.to);
    if (ok && steps && steps[0] && same(steps[0], step)) this.plan = { at: this.look(), steps: steps.slice(1) };
    return ok;
  }

  // 没找到能赢的路时，给一步看着有用的
  guess() {
    const s = this.safe();
    if (s) return { from: s, to: { p: 'found' } };
    for (let i = 0; i < 7; i++) {
      if (!this.down[i]) continue;
      const from = { p: 'pile', i, at: this.down[i] };
      const to = this.best(from);
      if (to) return { from, to };
    }
    const w = this.best({ p: 'waste' });
    if (w) return { from: { p: 'waste' }, to: w };
    return this.stock.length || this.waste.length ? { deal: true } : {};
  }

  save() {
    if (this.won || !this.moves) return null;
    const { mode, day, seed, piles, down, stock, waste, found, moves, time, hints, undos } = this;
    return { v: 1, mode, day, seed, piles, down, stock, waste, found, moves, time, hints, undos, past: this.past.slice(-60) };
  }

  static restore(s) {
    try {
      if (s?.v !== 1 || !Object.hasOwn(MODES, s.mode)) return null;
      const seen = [...s.piles.flat(), ...s.stock, ...s.waste];
      s.found.forEach((n, i) => {
        for (let r = 1; r <= n; r++) seen.push(card(i, r));
      });
      if (seen.length !== 52 || new Set(seen).size !== 52 || !seen.every(isCard)) return null;
      if (s.piles.length !== 7 || s.down.length !== 7 || s.found.length !== 4) return null;
      if (!s.down.every((n, i) => Number.isInteger(n) && n >= 0 && (n < s.piles[i].length || (n === 0 && !s.piles[i].length)))) return null;
      const g = new Soli(s.mode, { day: s.day, seed: s.seed });
      for (const k of ['piles', 'down', 'stock', 'waste', 'found']) g[k] = structuredClone(s[k]);
      for (const k of ['moves', 'time', 'hints', 'undos']) g[k] = Math.max(0, Number(s[k]) || 0);
      g.past = Array.isArray(s.past) ? s.past.filter((p) => typeof p === 'string') : [];
      return g.won ? null : g;
    } catch (_) {
      return null;
    }
  }
}

const same = (a, b) => JSON.stringify([a.deal, a.from, a.to]) === JSON.stringify([b.deal, b.from, b.to]);

// ---------- 找路 ----------
// 最好优先搜索。牌堆可以无限次重翻，所以把“翻几次再拿走某张”当成一步。
// 只看玩家翻开过全部牌也会知道的走法，不走“从收牌区拿回来”这一种，因此找不到不等于一定无解。
export function solve(game, limit = 9000) {
  const draw = game.draw;
  const root = {
    piles: game.piles.map((p) => p.slice()),
    down: game.down.slice(),
    // 牌堆按翻出来的先后排好，pos 是已经翻出来几张
    talon: [...game.waste, ...game.stock.slice().reverse()],
    pos: game.waste.length,
    found: game.found.slice(),
    up: null,
    step: null,
  };
  const seen = new Set([keyOf(root, draw)]);
  const heap = new Heap();
  heap.push(root, 0);
  let count = 0;
  while (heap.size) {
    const s = heap.pop();
    if (s.found[0] + s.found[1] + s.found[2] + s.found[3] === 52) return { steps: trace(s), count };
    if (++count > limit) return { steps: null, done: false, count };
    for (const m of movesOf(s, draw)) {
      const t = apply(s, m);
      const k = keyOf(t, draw);
      if (seen.has(k)) continue;
      seen.add(k);
      heap.push(t, value(t));
    }
  }
  return { steps: null, done: true, count };
}

const value = (s) => {
  let v = 0;
  for (const n of s.found) v += n * 5;
  for (let i = 0; i < 7; i++) {
    v -= s.down[i] * 9 + s.down[i] * s.down[i] * 0.6;
    if (!s.piles[i].length) v += 4;
  }
  return v - s.talon.length * 3 - s.depth * 0.25;
};

const keyOf = (s, draw) => {
  const cols = s.piles.map((p, i) => `${s.down[i]}.${String.fromCharCode(...p.map((c) => c + 48))}`).sort().join('|');
  return `${cols}#${String.fromCharCode(...s.talon.map((c) => c + 48))}#${draw === 1 ? '' : s.pos}#${s.found}`;
};

// 从现在的位置一直翻下去，能停在哪几张上：[下标, 要翻几次]
function reach(s, draw) {
  const L = s.talon.length;
  const out = new Map();
  if (s.pos) out.set(s.pos - 1, 0);
  let n = 0;
  for (let p = s.pos; p < L;) {
    p = Math.min(L, p + draw);
    n++;
    if (!out.has(p - 1)) out.set(p - 1, n);
  }
  n++; // 扣回去也算一次
  for (let p = 0; p < L;) {
    p = Math.min(L, p + draw);
    n++;
    if (!out.has(p - 1)) out.set(p - 1, n);
  }
  return out;
}

function movesOf(s, draw) {
  const out = [];
  const tops = s.piles.map((p) => p[p.length - 1]);
  const least = [Math.min(s.found[1], s.found[3]), Math.min(s.found[0], s.found[2])]; // 冷色牌看暖色，暖色牌看冷色
  const empty = tops.indexOf(undefined);
  for (let i = 0; i < 7; i++) {
    const c = tops[i];
    if (c === undefined || s.found[suitOf(c)] !== rankOf(c) - 1) continue;
    const m = { k: 'pf', i, at: s.piles[i].length - 1 };
    if (rankOf(c) <= 2 || least[+isWarm(c)] >= rankOf(c) - 1) return [m]; // 稳赚不赔的先收
    out.push(m);
  }
  const goes = reach(s, draw);
  for (const [at, turns] of goes) {
    const c = s.talon[at];
    if (s.found[suitOf(c)] === rankOf(c) - 1) out.push({ k: 'wf', at, turns });
    for (let j = 0; j < 7; j++) {
      if (tops[j] === undefined ? j === empty && rankOf(c) === 13 : fits(c, tops[j])) out.push({ k: 'wp', at, turns, j });
    }
  }
  for (let i = 0; i < 7; i++) {
    const p = s.piles[i];
    for (let at = s.down[i]; at < p.length; at++) {
      for (let j = 0; j < 7; j++) {
        if (j === i) continue;
        if (tops[j] === undefined) {
          if (j === empty && rankOf(p[at]) === 13 && at > 0) out.push({ k: 'pp', i, at, j });
        } else if (fits(p[at], tops[j])) {
          // 从中间拆开只有一种用处：露出来的那张马上能收
          const bare = p[at - 1];
          if (at > s.down[i] && s.found[suitOf(bare)] !== rankOf(bare) - 1) continue;
          out.push({ k: 'pp', i, at, j });
        }
      }
    }
  }
  return out;
}

function apply(s, m) {
  const t = { piles: s.piles.slice(), down: s.down, talon: s.talon, pos: s.pos, found: s.found, up: s, step: m, depth: (s.depth || 0) + 1 };
  let cards;
  if (m.k[0] === 'w') {
    cards = [s.talon[m.at]];
    t.talon = s.talon.slice(0, m.at).concat(s.talon.slice(m.at + 1));
    t.pos = m.at;
  } else {
    cards = s.piles[m.i].slice(m.at);
    t.piles[m.i] = s.piles[m.i].slice(0, m.at);
    if (m.at && s.down[m.i] === m.at) {
      t.down = s.down.slice();
      t.down[m.i]--;
    }
  }
  if (m.k[1] === 'f') {
    t.found = s.found.slice();
    t.found[suitOf(cards[0])]++;
  } else t.piles[m.j] = s.piles[m.j].concat(cards);
  return t;
}

function trace(s) {
  const steps = [];
  for (; s.up; s = s.up) {
    const m = s.step;
    const from = m.k[0] === 'w' ? { p: 'waste' } : { p: 'pile', i: m.i, at: m.at };
    steps.push({ from, to: m.k[1] === 'f' ? { p: 'found' } : { p: 'pile', i: m.j } });
    for (let n = m.turns || 0; n > 0; n--) steps.push({ deal: true });
  }
  return steps.reverse();
}

class Heap {
  constructor() {
    this.a = [];
    this.n = 0;
  }

  get size() {
    return this.a.length;
  }

  push(s, v) {
    const e = { s, v, n: this.n++ };
    const a = this.a;
    let i = a.length;
    while (i) {
      const p = (i - 1) >> 1;
      if (!above(e, a[p])) break;
      a[i] = a[p];
      i = p;
    }
    a[i] = e;
  }

  pop() {
    const a = this.a;
    const top = a[0].s;
    const e = a.pop();
    if (a.length) {
      let i = 0;
      for (;;) {
        let c = i * 2 + 1;
        if (c >= a.length) break;
        if (c + 1 < a.length && above(a[c + 1], a[c])) c++;
        if (!above(a[c], e)) break;
        a[i] = a[c];
        i = c;
      }
      a[i] = e;
    }
    return top;
  }
}
const above = (x, y) => x.v > y.v || (x.v === y.v && x.n > y.n);
