// 贴纸册：三个游戏共用的十二个小目标
import { store } from './store.js';

export const STICKERS = [
  { id: 'four', game: 'blocks', name: '四只一起睡', text: '一次消掉四行', goal: 1, of: (s) => s.fours },
  { id: 'lines', game: 'blocks', name: '收纳冠军', text: '累计消掉 200 行', goal: 200, of: (s) => s.lines },
  { id: 'level', game: 'blocks', name: '越堆越快', text: '经典玩法升到第 8 级', goal: 8, of: (s) => s.level },
  { id: 'sprint', game: 'blocks', name: '四十行收工', text: '完成一次四十行冲刺', goal: 1, of: (s) => s.sprints },
  { id: 'combo', game: 'slice', name: '一刀五个', text: '一刀切开五个水果', goal: 5, of: (s) => s.sliceCombo },
  { id: 'juice', game: 'slice', name: '西瓜汁自由', text: '累计切开 200 个西瓜', goal: 200, of: (s) => s.melons },
  { id: 'slice800', game: 'slice', name: '夏天的主角', text: '经典玩法拿到 800 分', goal: 800, of: (s) => s.sliceBest },
  { id: 'gentle', game: 'slice', name: '绕着猫切', text: '抢瓜 300 分以上，一次都没碰到胖胖', goal: 1, of: (s) => s.gentle },
  { id: 'small', game: 'mines', name: '嘘，小声点', text: '小窝全部翻完', goal: 1, of: (s) => s.winSmall },
  { id: 'mid', game: 'mines', name: '踮脚过客厅', text: '客厅全部翻完', goal: 1, of: (s) => s.winMid },
  { id: 'big', game: 'mines', name: '一屋子都没醒', text: '整间屋子全部翻完', goal: 1, of: (s) => s.winBig },
  { id: 'daily', game: 'mines', name: '天天来看你', text: '在 3 个不同的日子完成每日一窝', goal: 3, of: (s) => s.dailyDays },
];

const FIELDS = ['fours', 'lines', 'level', 'sprints', 'sliceCombo', 'melons', 'sliceBest', 'gentle', 'winSmall', 'winMid', 'winBig', 'dailyDays'];

export function stats() {
  const raw = store.get('stats', {});
  const s = { lastDaily: typeof raw.lastDaily === 'string' ? raw.lastDaily : '', got: Array.isArray(raw.got) ? raw.got : [] };
  for (const k of FIELDS) s[k] = Math.max(0, Number(raw[k]) || 0);
  return s;
}

// add 里的数往上加，top 里的取较大的，返回这次新拿到的贴纸
export function earn({ add = {}, top = {}, daily } = {}) {
  const s = stats();
  for (const k in add) s[k] += add[k];
  for (const k in top) s[k] = Math.max(s[k], top[k]);
  if (daily && daily !== s.lastDaily) {
    s.lastDaily = daily;
    s.dailyDays++;
  }
  const fresh = STICKERS.filter((t) => !s.got.includes(t.id) && t.of(s) >= t.goal);
  s.got = [...s.got, ...fresh.map((t) => t.id)];
  store.set('stats', s);
  return fresh;
}
