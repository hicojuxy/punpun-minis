// 贴纸册：各款胖胖小游戏共用的小目标
import { store } from './store.js';

export const STICKERS = [
  { id: 'four', game: 'blocks', name: '四只一起睡', text: '俄罗斯胖胖块一次消掉四行', goal: 1, of: (s) => s.fours },
  { id: 'lines', game: 'blocks', name: '收纳冠军', text: '俄罗斯胖胖块累计消掉 200 行', goal: 200, of: (s) => s.lines },
  { id: 'level', game: 'blocks', name: '越堆越快', text: '俄罗斯胖胖块经典玩法升到第 8 级', goal: 8, of: (s) => s.level },
  { id: 'sprint', game: 'blocks', name: '四十行收工', text: '俄罗斯胖胖块完成一次四十行冲刺', goal: 1, of: (s) => s.sprints },
  { id: 'combo', game: 'slice', name: '一刀五个', text: '胖胖切西瓜一刀切开五个水果', goal: 5, of: (s) => s.sliceCombo },
  { id: 'juice', game: 'slice', name: '西瓜汁自由', text: '胖胖切西瓜累计切开 200 个西瓜', goal: 200, of: (s) => s.melons },
  { id: 'slice800', game: 'slice', name: '夏天的主角', text: '胖胖切西瓜经典玩法拿到 800 分', goal: 800, of: (s) => s.sliceBest },
  { id: 'gentle', game: 'slice', name: '绕着猫切', text: '胖胖切西瓜抢瓜 300 分以上且没碰胖胖', goal: 1, of: (s) => s.gentle },
  { id: 'small', game: 'mines', name: '嘘，小声点', text: '胖胖扫雷小窝全部翻完', goal: 1, of: (s) => s.winSmall },
  { id: 'mid', game: 'mines', name: '踮脚过客厅', text: '胖胖扫雷客厅全部翻完', goal: 1, of: (s) => s.winMid },
  { id: 'big', game: 'mines', name: '一屋子都没醒', text: '胖胖扫雷整间屋子全部翻完', goal: 1, of: (s) => s.winBig },
  { id: 'daily', game: 'mines', name: '天天来看你', text: '在 3 个不同的日子完成每日一窝', goal: 3, of: (s) => s.dailyDays },
  { id: 'snake25', game: 'snake', name: '一米长条猫', text: '贪吃长胖胖单局身体达到 25 节', goal: 25, of: (s) => s.snakeLen },
  { id: 'snakefish', game: 'snake', name: '鱼干清盘手', text: '贪吃长胖胖累计吃掉 80 条鱼干', goal: 80, of: (s) => s.snakeFish },
  { id: 't512', game: 'merge2048', name: '围巾大胖胖', text: '2048 揣手胖合出 512 或更高形态', goal: 512, of: (s) => s.tileBest },
  { id: 't2048', game: 'merge2048', name: '真神大胖胖', text: '2048 揣手胖合出 2048 终极胖胖', goal: 2048, of: (s) => s.tile2048 },
  { id: 'bricks120', game: 'brick', name: '拆家小能手', text: '胖胖打砖块累计撞开 120 个纸箱砖', goal: 120, of: (s) => s.bricksBroken },
  { id: 'brickstage', game: 'brick', name: '货架清空啦', text: '胖胖打砖块清空一整关货架', goal: 1, of: (s) => s.brickClear },
  { id: 'soko3', game: 'sokoban', name: '阳光搬运工', text: '胖胖推纸箱通关 3 个不同关卡', goal: 3, of: (s) => s.sokoWins },
  { id: 'soko10', game: 'sokoban', name: '纸箱收纳师', text: '胖胖推纸箱通关 10 个不同关卡', goal: 10, of: (s) => s.sokoAll },
  { id: 'whack300', game: 'whack', name: '逗猫棒大师', text: '纸箱拍胖胖单局拿到 800 分', goal: 800, of: (s) => s.whackBest },
  { id: 'whack15', game: 'whack', name: '手速摸猫王', text: '纸箱拍胖胖达成 15 连击', goal: 15, of: (s) => s.whackCombo },
  { id: 'bubbledrop', game: 'bubble', name: '一串掉进碗', text: '胖胖泡泡龙一发震落 5 颗以上悬空球', goal: 5, of: (s) => s.bubbleDrop },
  { id: 'bubblewin', game: 'bubble', name: '窗台清泡泡', text: '胖胖泡泡龙完成一次清顶过关', goal: 1, of: (s) => s.bubbleWins },
  { id: 'jump500', game: 'jump', name: '跳上高书柜', text: '胖胖跳猫爬架爬到 500 米高', goal: 500, of: (s) => s.jumpBest },
  { id: 'jump1000', game: 'jump', name: '云端猫窝王', text: '胖胖跳猫爬架爬到 1200 米或完成冲顶', goal: 1200, of: (s) => s.jumpRocket },
  { id: 'match1000', game: 'match', name: '零食柜大厨', text: '胖胖消消乐单局拿到 1200 分', goal: 1200, of: (s) => s.matchBest },
  { id: 'matchchain', game: 'match', name: '哗啦啦连消', text: '胖胖消消乐一次交换触发 4 连消以上', goal: 4, of: (s) => s.matchChain },
  { id: 'pin2000', game: 'pinball', name: '肚皮弹球手', text: '胖胖弹珠台单局拿到 3000 分', goal: 3000, of: (s) => s.pinBest },
  { id: 'pinmulti', game: 'pinball', name: '双球大狂欢', text: '胖胖弹珠台触发一次双球狂欢', goal: 1, of: (s) => s.pinMulti },
  { id: 'gomoku1', game: 'gomoku', name: '五只排排坐', text: '胖胖五子棋赢下一局对弈', goal: 1, of: (s) => s.gomokuWins },
  { id: 'gomokuhard', game: 'gomoku', name: '猫中棋圣', text: '胖胖五子棋击败「挑战大胖胖」难度', goal: 1, of: (s) => s.gomokuHard },
  { id: 'rush5', game: 'rush', name: '手快有鱼干', text: '胖胖争上游累计拿到 5 次上游', goal: 5, of: (s) => s.rushFirst },
  { id: 'rushcup', game: 'rush', name: '五局总冠军', text: '胖胖争上游拿下一次五局赛总冠军', goal: 1, of: (s) => s.rushCup },
  { id: 'soli1', game: 'soli', name: '整整齐齐', text: '胖胖接龙收完一副牌', goal: 1, of: (s) => s.soliWins },
  { id: 'soli3', game: 'soli', name: '三张也难不倒', text: '胖胖接龙用翻三张收完 3 副牌', goal: 3, of: (s) => s.soliThree },
  { id: 'vigil1', game: 'vigil', name: '守到天亮', text: '胖胖守夜守过全部八关', goal: 1, of: (s) => s.vigilWins },
  { id: 'vigilchain', game: 'vigil', name: '越摸越顺', text: '胖胖守夜一口气接上 6 次', goal: 6, of: (s) => s.vigilChain },
];

const FIELDS = [
  'fours', 'lines', 'level', 'sprints',
  'sliceCombo', 'melons', 'sliceBest', 'gentle',
  'winSmall', 'winMid', 'winBig', 'dailyDays',
  'snakeLen', 'snakeFish',
  'tileBest', 'tile2048',
  'bricksBroken', 'brickClear',
  'sokoWins', 'sokoAll',
  'whackBest', 'whackCombo',
  'bubbleDrop', 'bubbleWins',
  'jumpBest', 'jumpRocket',
  'matchBest', 'matchChain',
  'pinBest', 'pinMulti',
  'gomokuWins', 'gomokuHard',
  'rushFirst', 'rushCup',
  'soliWins', 'soliThree',
  'vigilWins', 'vigilChain',
];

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
