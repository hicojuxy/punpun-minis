// 一副胖胖牌的编号和叫法，三款卡牌游戏共用，不碰画面
// 牌用 0..51 的整数表示：花色 * 13 + 点数 - 1。点数 1..13，1 是 A
import { shuffle } from './util.js';

export const SUITS = [
  { id: 'paw', name: '爪印', warm: false },
  { id: 'yarn', name: '毛线', warm: true },
  { id: 'moon', name: '月亮', warm: false },
  { id: 'fish', name: '小鱼', warm: true },
];
export const [PAW, YARN, MOON, FISH] = [0, 1, 2, 3];
const RANKS = ['', 'A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];

export const card = (suit, rank) => suit * 13 + rank - 1;
export const suitOf = (c) => Math.floor(c / 13);
export const rankOf = (c) => (c % 13) + 1;
export const isWarm = (c) => SUITS[suitOf(c)].warm;
export const rankName = (r) => RANKS[r];
export const cardName = (c) => `${SUITS[suitOf(c)].name} ${RANKS[rankOf(c)]}`;
export const isCard = (c) => Number.isInteger(c) && c >= 0 && c < 52;

export const freshDeck = (rng) => shuffle(Array.from({ length: 52 }, (_, i) => i), rng);

// 能存进存档的随机数：只有一个整数，读档后接着原来那串往下走
export class Dice {
  constructor(seed) {
    this.s = seed >>> 0;
  }

  next = () => {
    this.s = (this.s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(this.s ^ (this.s >>> 15), 1 | this.s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  int = (n) => Math.floor(this.next() * n);
  pick = (list) => list[this.int(list.length)];
}

export function seedFrom(text) {
  let h = 2166136261;
  for (const ch of String(text)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return h >>> 0;
}
