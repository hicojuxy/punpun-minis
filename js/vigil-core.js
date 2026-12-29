// 胖胖守夜的规则：一副会越攒越顺的牌，守过八关到天亮。不碰画面
import { PAW, YARN, MOON, FISH, Dice, seedFrom, rankName, SUITS } from './cards-core.js';

export const MODES = {
  night: { name: '平常的晚上', desc: '守过八关，等到天亮', hp: 0.94, atk: 0.9 },
  storm: { name: '雷雨夜', desc: '捣乱的更结实，下手也更重', hp: 1.2, atk: 1.25 },
  daily: { name: '今晚的班', desc: '每天一套固定的对手和奖励', hp: 1, atk: 1 },
};
export const FLOORS = 8;
export const MAX_HP = 50;

// 意图：atk 打多少，times 打几下，block 挡多少，grow 往后每下多打多少，fuzz 塞几个毛球，wind 只蓄力
export const FOES = {
  bag: { name: '哗啦塑料袋', hp: 24, doze: 8, moves: [{ atk: 7 }, { atk: 5, block: 5 }, { atk: 9 }] },
  cucumber: { name: '背后的黄瓜', hp: 27, doze: 8, moves: [{ wind: 1 }, { atk: 15 }, { atk: 6 }] },
  clock: { name: '乱响的闹钟', hp: 29, doze: 9, moves: [{ atk: 4, grow: 2 }, { atk: 6 }, { atk: 3, times: 2 }] },
  spray: { name: '喷水壶', hp: 38, doze: 11, moves: [{ atk: 3, times: 3 }, { block: 8, grow: 1 }, { atk: 10 }] },
  vacuum: { name: '吸尘器', hp: 66, doze: 14, boss: true, moves: [{ atk: 8, fuzz: 1 }, { wind: 1, block: 8 }, { atk: 19 }, { atk: 5, times: 2 }] },
  dryer: { name: '呼呼吹风机', hp: 60, doze: 14, moves: [{ atk: 10, fuzz: 1 }, { atk: 15 }, { block: 10, grow: 2 }] },
  clipper: { name: '咔嚓指甲钳', hp: 62, doze: 14, moves: [{ atk: 7, times: 2 }, { atk: 16 }, { atk: 5, times: 3 }] },
  robot: { name: '扫地机器人', hp: 74, doze: 17, moves: [{ atk: 12, block: 8 }, { atk: 8, times: 2 }, { atk: 7, fuzz: 2 }] },
  tub: { name: '放好水的澡盆', hp: 80, doze: 18, moves: [{ wind: 1, block: 8 }, { atk: 26 }, { atk: 11, fuzz: 1 }] },
  carrier: { name: '去医院的航空箱', hp: 138, doze: 22, boss: true, moves: [{ atk: 13, fuzz: 1 }, { atk: 8, times: 2, block: 8 }, { wind: 1, block: 12, grow: 2 }, { atk: 28 }] },
};
const ORDER = [['bag', 'cucumber', 'clock'], ['bag', 'cucumber', 'clock'], ['spray', 'clock', 'cucumber'], ['vacuum'], ['dryer', 'clipper', 'spray'], ['robot', 'clipper', 'dryer'], ['tub', 'robot'], ['carrier']];

export const TOYS = {
  bell: { name: '旧铃铛', text: '每场第一回合多抽 2 张牌' },
  board: { name: '猫抓板', text: '每回合第一张爪印多打 4' },
  basket: { name: '毛线筐', text: '没用完的毛线墙，最多留 6 点到下回合' },
  feeder: { name: '自动喂食器', text: '每守过一关，胆量回 5' },
  wand: { name: '逗猫棒', text: '一回合里第三次接上时，抽 1 张牌' },
  box: { name: '快递纸箱', text: '每场开头先有 8 点毛线墙' },
  lamp: { name: '小夜灯', text: '月亮牌多催眠 2 点' },
  laser: { name: '激光笔', text: '一回合打出第五张牌时，另外打 9' },
  belly: { name: '软肚皮', text: '胆量上限加 12，并马上回满这 12 点' },
  mint: { name: '猫薄荷', text: '每场第一回合多 1 点力气' },
};

export const HAND = 5;
export const ENERGY = 3;
const FUZZ = -1;

export const isFuzz = (c) => c.s === FUZZ;
export const label = (c) => (isFuzz(c) ? '毛球' : `${SUITS[c.s].name} ${rankName(c.r)}`);
// 三只伙伴牌有自己固定的分量，其余看点数
const weight = (r) => ({ 11: 5, 12: 6, 13: 12 })[r] || r;

export class Vigil {
  constructor(mode, { day = '', seed = Math.floor(Math.random() * 2 ** 32) } = {}) {
    this.mode = mode;
    this.day = mode === 'daily' ? day : '';
    this.dice = new Dice(mode === 'daily' ? seedFrom(`vigil-${day}`) : seed);
    this.uid = 0;
    this.deck = [
      [PAW, 2], [PAW, 3], [PAW, 4], [PAW, 5], [PAW, 6],
      [YARN, 3], [YARN, 4], [YARN, 5], [YARN, 6],
      [MOON, 4], [FISH, 5],
    ].map(([s, r]) => this.make(s, r));
    this.hp = this.maxHp = MAX_HP;
    this.toys = [];
    this.floor = 0;
    this.time = 0;
    this.bestChain = 0;
    this.offer = null; // 眼前要选的东西
    this.events = [];
    const used = new Set();
    this.route = ORDER.map((list) => {
      const fresh = list.filter((k) => !used.has(k));
      const k = this.dice.pick(fresh.length ? fresh : list);
      used.add(k);
      return k;
    });
    this.fight();
  }

  make(s, r) {
    return { id: ++this.uid, s, r };
  }

  has(toy) {
    return this.toys.includes(toy);
  }

  tick(dt) {
    if (this.phase !== 'over') this.time += dt;
  }

  takeEvents() {
    const e = this.events;
    this.events = [];
    return e;
  }

  // ---------- 一场 ----------
  fight() {
    const key = this.route[this.floor];
    const f = FOES[key];
    const hp = Math.round(f.hp * MODES[this.mode].hp);
    this.phase = 'fight';
    this.offer = null;
    this.foe = { key, hp, max: hp, block: 0, grow: 0, step: 0, doze: 0, dozeMax: f.doze, asleep: false };
    this.draw = this.shuffle(this.deck.slice());
    this.hand = [];
    this.used = []; // 这回合出过的，回合结束才进弃牌堆
    this.disc = [];
    this.turn = 0;
    this.block = this.has('box') ? 8 : 0;
    this.events.push({ t: 'fight', key });
    this.beginTurn();
  }

  shuffle(list) {
    for (let i = list.length - 1; i > 0; i--) {
      const j = this.dice.int(i + 1);
      [list[i], list[j]] = [list[j], list[i]];
    }
    return list;
  }

  beginTurn() {
    if (this.turn) this.block = this.has('basket') ? Math.min(6, this.block) : 0;
    this.turn++;
    this.energy = ENERGY + (this.turn === 1 && this.has('mint') ? 1 : 0);
    this.last = 0; // 上一张的点数
    this.chain = 0; // 连着接上了几次
    this.links = 0; // 这回合一共接上几次
    this.count = 0;
    this.pawUsed = false;
    this.take(HAND + (this.turn === 1 && this.has('bell') ? 2 : 0));
    this.events.push({ t: 'turn', n: this.turn });
  }

  take(n) {
    let got = 0;
    for (; n > 0 && this.hand.length < 10; n--) {
      if (!this.draw.length) {
        if (!this.disc.length) break;
        this.draw = this.shuffle(this.disc);
        this.disc = [];
      }
      this.hand.push(this.draw.pop());
      got++;
    }
    if (got) this.events.push({ t: 'take', n: got });
  }

  // 这张能不能顺着上一张接：点数一样或正好大一点，小奶猫 J 接谁都行
  linked(c) {
    return !isFuzz(c) && this.last > 0 && (c.r === this.last || c.r === this.last + 1 || c.r === 11);
  }

  // 现在打出这张会怎样，画面和对局都用它算
  look(c) {
    if (isFuzz(c)) return { cost: 1, link: false, value: 0, ok: this.energy >= 1, text: '毛球：花 1 点力气吐掉，这一关不再出现' };
    const link = this.linked(c);
    const cost = link ? 0 : c.r === 13 ? 2 : 1;
    const bonus = link ? this.chain + 1 : 0;
    let value = weight(c.r) + bonus;
    if (c.s === PAW && !this.pawUsed && this.has('board')) value += 4;
    if (c.s === MOON && this.has('lamp')) value += 2;
    if (c.s === FISH) value = Math.ceil(value / 2);
    const main = [`打 ${value}`, `毛线墙 +${value}`, `催眠 ${value}，抽 1 张`, `胆量 +${value}，这一关只能吃一次`][c.s];
    const extra = c.r === 11 ? '，再抽 1 张；接谁都行' : c.r === 12 ? '，力气 +1' : '';
    return { cost, link, bonus, value, ok: this.energy >= cost, text: `${label(c)}：${main}${extra}` };
  }

  play(id) {
    if (this.phase !== 'fight') return false;
    const i = this.hand.findIndex((c) => c.id === id);
    if (i < 0) return false;
    const c = this.hand[i];
    const v = this.look(c);
    if (!v.ok) return false;
    this.hand.splice(i, 1);
    this.energy -= v.cost;
    this.count++;
    this.events.push({ t: 'play', c, ...v });
    if (isFuzz(c)) {
      this.last = 0;
      this.chain = 0;
    } else {
      this.chain = v.link ? this.chain + 1 : 0;
      if (v.link) this.links++;
      this.bestChain = Math.max(this.bestChain, this.chain);
      this.last = c.r;
      if (c.s !== FISH) this.used.push(c);
      if (c.s === PAW) {
        this.pawUsed = true;
        this.hurt(v.value);
      } else if (c.s === YARN) this.block += v.value;
      else if (c.s === MOON) {
        this.lull(v.value);
        this.take(1);
      } else this.heal(v.value);
      if (c.r === 11) this.take(1);
      if (c.r === 12) this.energy++;
      if (v.link && this.links === 3 && this.has('wand')) this.take(1);
      if (this.count === 5 && this.has('laser')) this.hurt(9);
    }
    if (this.foe.hp <= 0) this.winFight();
    return true;
  }

  hurt(n) {
    const f = this.foe;
    const stop = Math.min(f.block, n);
    f.block -= stop;
    f.hp = Math.max(0, f.hp - (n - stop));
    this.events.push({ t: 'hurt', n: n - stop, stop });
  }

  lull(n) {
    const f = this.foe;
    if (f.asleep) return;
    f.doze += n;
    if (f.doze >= f.dozeMax) {
      f.asleep = true;
      f.doze = 0;
      f.dozeMax = Math.round(f.dozeMax * 1.6);
      this.events.push({ t: 'sleep' });
    }
  }

  heal(n) {
    const was = this.hp;
    this.hp = Math.min(this.maxHp, this.hp + n);
    this.events.push({ t: 'heal', n: this.hp - was });
  }

  // 对手下一步要干什么，数字已经算好
  get intent() {
    const f = this.foe;
    const list = FOES[f.key].moves;
    const m = list[f.step % list.length];
    return { ...m, times: m.times || 1, atk: m.atk ? Math.round(m.atk * MODES[this.mode].atk) + f.grow : 0, asleep: f.asleep };
  }

  endTurn() {
    if (this.phase !== 'fight') return false;
    this.disc.push(...this.hand, ...this.used);
    this.hand = [];
    this.used = [];
    const f = this.foe;
    const m = this.intent;
    f.block = 0;
    if (f.asleep) {
      f.asleep = false;
      this.events.push({ t: 'snore' });
    } else {
      f.step++;
      for (let i = 0; m.atk && i < m.times && this.hp > 0; i++) {
        const stop = Math.min(this.block, m.atk);
        this.block -= stop;
        this.hp = Math.max(0, this.hp - (m.atk - stop));
        this.events.push({ t: 'hit', n: m.atk - stop, stop, i });
      }
      if (m.block) f.block = m.block;
      if (m.grow) f.grow += m.grow;
      for (let i = 0; i < (m.fuzz || 0); i++) this.disc.push(this.make(FUZZ, 0));
      this.events.push({ t: 'foe', ...m });
    }
    if (this.hp <= 0) this.finish(false);
    else this.beginTurn();
    return true;
  }

  // ---------- 两场之间 ----------
  winFight() {
    this.floor++;
    this.events.push({ t: 'win', floor: this.floor });
    this.hand = [];
    this.used = [];
    if (this.floor >= FLOORS) return this.finish(true);
    if (this.has('feeder')) this.heal(5);
    this.phase = 'card';
    const cards = [];
    while (cards.length < 3) {
      const c = this.roll();
      if (!cards.some((x) => x.s === c.s && x.r === c.r)) cards.push(c);
    }
    this.offer = { cards };
  }

  roll() {
    const helper = this.dice.next() < 0.13 + this.floor * 0.02;
    const r = helper ? 11 + this.dice.int(3) : 2 + this.dice.int(this.floor < 3 ? 7 : 9);
    const s = this.dice.pick([PAW, PAW, PAW, YARN, YARN, YARN, MOON, MOON, FISH]);
    return { s, r };
  }

  // i 是第几张；不要牌就传 -1，歇口气回 4
  takeCard(i) {
    if (this.phase !== 'card' || i >= this.offer.cards.length) return false;
    if (i < 0) this.heal(4);
    else {
      const { s, r } = this.offer.cards[i];
      this.deck.push(this.make(s, r));
    }
    this.events.push({ t: 'got' });
    if (this.floor % 2 === 0) {
      const left = Object.keys(TOYS).filter((k) => !this.has(k));
      this.phase = 'toy';
      this.offer = { toys: this.shuffle(left).slice(0, 3) };
    } else {
      this.phase = 'rest';
      this.offer = {};
    }
    return true;
  }

  takeToy(key) {
    if (this.phase !== 'toy' || !this.offer.toys.includes(key)) return false;
    this.toys.push(key);
    if (key === 'belly') {
      this.maxHp += 12;
      this.heal(12);
    }
    this.fight();
    return true;
  }

  // 歇脚：nap 打盹回胆量；comb 梳毛，把一张牌的点数加一或减一，做两张；toss 断舍离，扔掉一张
  nap() {
    if (this.phase !== 'rest' || this.offer.combs) return false;
    this.heal(Math.round(this.maxHp * 0.3));
    this.fight();
    return true;
  }

  comb(id, d) {
    const c = this.deck.find((x) => x.id === id);
    if (this.phase !== 'rest' || !c || Math.abs(d) !== 1 || c.r + d < 1 || c.r + d > 13) return false;
    c.r += d;
    this.offer.combs = (this.offer.combs || 0) + 1;
    this.events.push({ t: 'comb' });
    if (this.offer.combs >= 2) this.fight();
    return true;
  }

  toss(id) {
    if (this.phase !== 'rest' || this.offer.combs || this.deck.length <= 6) return false;
    const i = this.deck.findIndex((x) => x.id === id);
    if (i < 0) return false;
    this.deck.splice(i, 1);
    this.events.push({ t: 'toss' });
    this.fight();
    return true;
  }

  // 只梳了一张就想走
  leave() {
    if (this.phase !== 'rest' || !this.offer.combs) return false;
    this.fight();
    return true;
  }

  finish(won) {
    this.phase = 'over';
    this.won = won;
    this.events.push({ t: 'over', won });
  }

  get score() {
    return this.floor * 100 + (this.won ? this.hp * 5 : 0) + this.bestChain * 10;
  }

  // ---------- 存档 ----------
  save() {
    if (this.phase === 'over') return null;
    const { events, dice, ...rest } = this;
    return structuredClone({ v: 1, seed: dice.s, ...rest });
  }

  static restore(s) {
    try {
      if (s?.v !== 1 || !Object.hasOwn(MODES, s.mode)) return null;
      const okCard = (c) => Number.isInteger(c.id) && ((c.s === FUZZ && c.r === 0) || (c.s >= 0 && c.s < 4 && c.r >= 1 && c.r <= 13));
      for (const k of ['deck', 'draw', 'hand', 'used', 'disc']) if (!s[k].every(okCard)) return null;
      if (!s.deck.length || !['fight', 'card', 'toy', 'rest'].includes(s.phase)) return null;
      if (!(s.hp > 0 && s.hp <= s.maxHp) || !(s.floor >= 0 && s.floor < FLOORS)) return null;
      if (s.route.length !== FLOORS || !s.route.every((k) => FOES[k]) || !FOES[s.foe.key]) return null;
      if (!s.toys.every((k) => TOYS[k]) || (s.phase === 'toy' && !s.offer.toys.every((k) => TOYS[k])) || (s.phase === 'card' && !s.offer.cards.length)) return null;
      const g = new Vigil(s.mode, { day: s.day, seed: 1 });
      const { v, seed, ...rest } = structuredClone(s);
      Object.assign(g, rest);
      g.dice = new Dice(seed);
      g.events = [];
      return g;
    } catch (_) {
      return null;
    }
  }
}
