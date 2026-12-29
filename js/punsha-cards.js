// 胖胖杀的牌、猫和身份。只有数据，不碰规则和画面。所有名字、文案和效果都是给胖胖一家写的

// 四种花色：鱼和铃是暖色，线和爪是冷色。翻牌和一部分本领会看颜色
export const SUITS = {
  fish: { name: '鱼', warm: true },
  bell: { name: '铃', warm: true },
  yarn: { name: '线', warm: false },
  paw: { name: '爪', warm: false },
};

// type：base 基本牌 | idea 点子（打出去就生效） | later 留在猫身上，轮到它时才翻牌 | gear 装备
export const KINDS = {
  claw: { name: '挥爪', type: 'base', short: '对方要闪身', text: '对够得着的一只猫用。它要打出「闪身」，不然掉 1 点元气。每回合只能挥一次。' },
  dodge: { name: '闪身', type: 'base', short: '躲开挥爪', text: '别人朝你挥爪时打出来躲开。自己的回合不能主动用。' },
  can: { name: '罐头', type: 'base', short: '回 1 点元气', text: '自己的回合吃掉，回 1 点元气。有猫快睡着时，谁都可以喂它一个。' },
  mint: { name: '猫薄荷', type: 'base', short: '下一爪更疼', text: '这回合下一次挥爪多掉 1 点元气，每回合限用一次。自己快睡着时也能吃它撑住。' },

  snack: { name: '翻零食柜', type: 'idea', short: '摸两张牌', text: '摸两张牌。' },
  nudge: { name: '推下桌', type: 'idea', short: '弄掉别人一张牌', text: '选一只猫，把它的一张手牌、装备或身上的牌推下桌（弃掉）。' },
  steal: { name: '叼走', type: 'idea', short: '拿走近处一张牌', text: '选一只距离 1 的猫，把它的一张手牌、装备或身上的牌叼到自己手里。' },
  stare: { name: '互瞪', type: 'idea', short: '轮流打挥爪', text: '和一只猫互瞪。从它开始轮流打出「挥爪」，先打不出来的掉 1 点元气。' },
  vacuum: { name: '吸尘器来了', type: 'idea', short: '大家要打挥爪', text: '其他猫依次要打出「挥爪」赶跑它，不然掉 1 点元气。' },
  zoom: { name: '凌晨跑酷', type: 'idea', short: '大家要闪身', text: '其他猫依次要打出「闪身」让路，不然掉 1 点元气。' },
  dinner: { name: '开饭啦', type: 'idea', short: '全体回 1 点', text: '所有猫各回 1 点元气，包括你的对手。' },
  parcel: { name: '拆快递', type: 'idea', short: '每猫挑一张', text: '翻开和在场猫数一样多的牌，从你开始每只猫挑走一张。' },
  ignore: { name: '装没听见', type: 'idea', short: '让点子失效', text: '一张点子牌或身上的牌要对某只猫生效时打出来，让它对这只猫没用。也能拿来抵消别人的「装没听见」。' },

  trap: { name: '纸箱陷阱', type: 'later', short: '可能跳过出牌', text: '放到一只猫身上。轮到它时翻一张牌，不是「鱼」就赖在箱子里不出来，跳过出牌。' },
  bowl: { name: '空碗', type: 'later', short: '可能跳过摸牌', text: '放到距离 1 的一只猫身上。轮到它时翻一张牌，不是「铃」就没饭吃，跳过摸牌。' },
  bath: { name: '洗澡水', type: 'later', short: '轮流躲洗澡', text: '先放在自己身上。轮到时翻一张牌，是「爪」就被拎去洗澡，掉 2 点元气；不是就端给下一只猫。' },

  wand: { name: '逗猫棒', type: 'gear', slot: 'toy', reach: 2, short: '打中摸一张', text: '挥爪能够到距离 2。挥爪打中以后，摸一张牌。' },
  buzzer: { name: '电动逗猫器', type: 'gear', slot: 'toy', reach: 1, short: '挥爪不限次', text: '挥爪只够到距离 1，但一回合想挥几次就挥几次。' },
  swatter: { name: '苍蝇拍', type: 'gear', slot: 'toy', reach: 3, short: '躲开也要丢牌', text: '挥爪能够到距离 3。挥爪被躲开时，对方随机弃掉一张手牌。' },
  duster: { name: '鸡毛掸子', type: 'gear', slot: 'toy', reach: 3, short: '专打空手', text: '挥爪能够到距离 3。打中没有手牌的猫时，多掉 1 点元气。' },
  laser: { name: '激光笔', type: 'gear', slot: 'toy', reach: 4, short: '无视护具', text: '挥爪能够到距离 4，而且对方的护具不起作用。' },

  box: { name: '快递箱', type: 'gear', slot: 'guard', short: '一半机会自动闪', text: '需要「闪身」时先翻一张牌，是暖色（鱼、铃）就算闪开了。' },
  quilt: { name: '厚毛毯', type: 'gear', slot: 'guard', short: '挡冷色挥爪', text: '冷色（线、爪）的「挥爪」对你没用。' },
  cone: { name: '伊丽莎白圈', type: 'gear', slot: 'guard', short: '每次最多掉 1 点', text: '每次最多掉 1 点元气。这个圈离开你的时候，松口气回 1 点元气。' },

  tree: { name: '猫爬架', type: 'gear', slot: 'perch', short: '别人离你远 1', text: '你蹲在高处，别人算到你的距离多 1。' },
  roomba: { name: '扫地机', type: 'gear', slot: 'ride', short: '你离别人近 1', text: '你坐着它巡逻，算到别人的距离少 1（最少是 1）。' },
};

export const SLOTS = { toy: '玩具', guard: '护具', perch: '高处', ride: '座驾' };
export const TYPES = { base: '基本牌', idea: '点子牌', later: '留在身上', gear: '装备牌' };

// 每种牌的张数按 鱼 / 铃 / 线 / 爪 排
const COUNT = {
  claw: [6, 6, 10, 10], dodge: [8, 9, 0, 0], can: [5, 4, 0, 0], mint: [0, 0, 2, 2],
  snack: [2, 1, 1, 0], nudge: [1, 1, 2, 2], steal: [0, 1, 2, 2], stare: [0, 1, 1, 1],
  vacuum: [0, 0, 2, 1], zoom: [1, 0, 0, 0], dinner: [1, 0, 0, 0], parcel: [1, 1, 0, 0], ignore: [1, 1, 1, 2],
  trap: [1, 0, 1, 1], bowl: [0, 0, 1, 1], bath: [0, 0, 0, 1],
  wand: [0, 1, 0, 0], buzzer: [0, 1, 0, 1], swatter: [0, 0, 1, 0], duster: [0, 0, 0, 1], laser: [1, 0, 0, 0],
  box: [0, 0, 1, 1], quilt: [0, 0, 1, 0], cone: [1, 0, 0, 0],
  tree: [1, 0, 1, 0], roomba: [0, 1, 0, 1],
};

// 牌的编号就是它在这张表里的位置，永远不变
export const CARDS = Object.entries(COUNT).flatMap(([k, n]) => Object.keys(SUITS).flatMap((suit, i) => Array.from({ length: n[i] }, () => ({ k, suit }))));

// 十六只猫。hp 是元气上限，act 表示要自己点的本领
export const CATS = {
  punpun: { name: '胖胖', breed: '英短乳白', hp: 4, skill: '开罐耳', text: '听见别的猫吃「罐头」就摸一张牌，每个回合最多一次。自己回合里没挥过爪、结束时手牌又比元气少，就揣着手再摸一张。' },
  coal: { name: '煤球', breed: '黑猫', hp: 4, skill: '夜行', text: '冷色（线、爪）的手牌都可以当「闪身」用，这样闪开后摸一张牌。' },
  orange: { name: '橘座', breed: '大橘', hp: 5, skill: '干饭', text: '元气比谁都多。自己吃「罐头」时多回 1 点。' },
  calico: { name: '花卷', breed: '三花', hp: 4, skill: '记仇', text: '谁让你掉了元气，谁就随机弃掉一张牌。' },
  ragdoll: { name: '棉花糖', breed: '布偶', hp: 3, skill: '撒娇', act: true, text: '每回合一次：弃一张手牌，让任意一只猫回 1 点元气。' },
  siamese: { name: '话梅', breed: '暹罗', hp: 3, skill: '话痨', text: '每用一张点子牌（包括「装没听见」），就摸一张牌。' },
  tabby: { name: '虎子', breed: '狸花', hp: 4, skill: '连环爪', text: '每回合可以挥两次爪。挥爪被躲开时，摸一张牌。' },
  cow: { name: '奶盖', breed: '奶牛猫', hp: 4, skill: '发癫', act: true, text: '每回合一次：弃一张手牌再翻一张牌。暖色就摸两张，冷色就满屋乱撞，随机一只猫掉 1 点元气，也可能是自己。' },
  sphynx: { name: '光光', breed: '无毛猫', hp: 3, skill: '蹭暖', act: true, text: '每回合一次：选一只手牌比你多的猫，随机拿走它一张手牌。' },
  maine: { name: '大毛', breed: '缅因', hp: 4, skill: '护短', text: '元气剩 2 点或更少时，你的挥爪多掉 1 点元气。' },
  fold: { name: '圆圆', breed: '折耳', hp: 4, skill: '装可怜', text: '别的猫朝你挥爪，要先多弃一张手牌，不然这一爪不算数。' },
  tortie: { name: '芝麻糊', breed: '玳瑁', hp: 3, skill: '囤货', text: '摸牌时多摸一张，手牌上限也多 1。' },
  leopard: { name: '闪电', breed: '豹猫', hp: 4, skill: '翻身', text: '「挥爪」可以当「闪身」用，「闪身」也可以当「挥爪」用。' },
  persian: { name: '太妃', breed: '波斯', hp: 3, skill: '高冷', text: '别的猫不能对你用「推下桌」和「叼走」。用掉最后一张手牌时，摸一张牌。' },
  kitten: { name: '豆豆', breed: '小奶猫', hp: 3, skill: '九条命', text: '每局一次：快睡着时一骨碌爬起来，元气变成 2 点，再摸两张牌。' },
  shorthair: { name: '铁蛋', breed: '美短', hp: 3, skill: '拆家', act: true, text: '每回合一次：把一张冷色手牌当「推下桌」用，然后摸一张牌。' },
};

export const ROLES = {
  owner: { name: '窝主', goal: '身份公开。让捣蛋猫和独行猫都去睡觉。' },
  guard: { name: '守窝猫', goal: '护住窝主，一起把捣蛋猫和独行猫送去睡觉。' },
  rebel: { name: '捣蛋猫', goal: '让窝主去睡觉。' },
  loner: { name: '独行猫', goal: '撑到最后，先送走别的猫，最后再和窝主一对一。' },
};

export const MODES = {
  duel: { name: '一对一', desc: '两只猫，几分钟一局，适合先学规则', roles: ['owner', 'rebel'], dawn: 14, bonus: 0 },
  five: { name: '五猫局', desc: '猜身份、找队友，最推荐', roles: ['owner', 'guard', 'rebel', 'rebel', 'loner'], dawn: 14, bonus: 0 },
  eight: { name: '八猫大乱斗', desc: '一屋子猫，局面更乱也更久', roles: ['owner', 'guard', 'guard', 'rebel', 'rebel', 'rebel', 'loner', 'loner'], dawn: 10, bonus: 1 },
};

export const kindOf = (id) => KINDS[CARDS[id].k];
export const isWarm = (id) => SUITS[CARDS[id].suit].warm;
