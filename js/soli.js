// 胖胖接龙的画面和操作。规则和找路在 soli-core.js
import { Soli, MODES } from './soli-core.js';
import { INK, rr, text } from './art.js';
import { cardName, suitOf } from './cards-core.js';
import { CardTable } from './cards.js';
import { play, buzz } from './audio.js';
import { store } from './store.js';
import { isDark } from './theme.js';
import { earn } from './stickers.js';
import { clock, dayKey } from './util.js';

export class SoliGame extends CardTable {
  constructor(env) {
    super(env);
    this.core = new Soli('one', { seed: 3 });
    this.held = null; // 正拖着的牌 { from, cards, x, y, dx, dy }
    this.tip = null;
    this.tipT = 0;
    this.auto = 0;
    this.note = '';
    this.noteT = 0;
    this.focus = null;
    this.carry = null; // 键盘拿起来的牌
    this.fly = new Map(); // 刚动过的牌画在最上层
  }

  get intro() {
    const saved = Soli.restore(store.get('soli.save'));
    const today = dayKey();
    const doneToday = store.get('soli.day') === today;
    return {
      title: '胖胖接龙',
      lead: '一个人慢慢理牌。每一副都事先走通过，一定有办法全部收完。',
      modes: Object.entries(MODES).map(([id, m]) => ({ id, ...m, best: id === 'daily' ? (doneToday ? '今天收完啦' : 0) : store.best(`soli.${id}`) && clock(store.best(`soli.${id}`)) })),
      resume: saved && (saved.mode !== 'daily' || saved.day === today) && {
        label: `接着上次（${MODES[saved.mode].name}，${saved.moves} 步，${clock(saved.time)}）`,
        go: () => this.start(saved.mode, saved),
      },
      help: [
        ['怎么赢', '把四种花色各自从 A 收到 K。剩下的牌能直接收完时，就会自动飞进收牌区。'],
        ['怎么接', '下面七列从大往小接，冷色和暖色交替：爪印、月亮是冷色，毛线、小鱼是暖色。空出来的列只能放 K。'],
        ['操作', '点一下牌，它会自己去最合适的地方；也可以按住拖过去。点牌堆翻牌，翻完再点一下就重新来。'],
        ['卡住了', '「提示」会从你现在的局面往后找路，亮出能赢的下一步；真走不通了会告诉你，用「悔一步」退回去，不限次数。'],
        ['键盘', '方向键移动，空格拿起和放下，回车自动走，D 翻牌，Z 悔一步，H 提示，F 收牌。'],
      ],
    };
  }

  hud = () => [['found', '收好'], ['stock', '牌堆'], ['moves', '步数'], ['time', '用时']];

  pads = [
    { id: 'undo', label: '悔一步', icon: 'undo' },
    { id: 'hint', label: '提示', icon: 'hint' },
    { id: 'gather', label: '收牌', icon: 'up' },
    { id: 'fire', label: '翻牌', icon: 'open', main: true },
  ];

  start(mode, saved) {
    this.resetTable();
    this.core = saved || new Soli(mode, { day: dayKey() });
    if (!saved) store.del('soli.save');
    this.tip = null;
    this.auto = 0;
    this.focus = null;
    this.carry = null;
    this.note = '';
    this.fly.clear();
    this.ui.hud(this.hud());
    this.ui.pads(this.pads);
    if (!saved) play('spread', 6);
    else this.tryFinish();
    this.refresh();
  }

  pause() {
    this.cancelTouch();
    this.keep();
  }

  keep() {
    if (this.demo) return;
    const s = this.core.save();
    if (s) store.set('soli.save', s);
  }

  say(t) {
    this.note = t;
    this.noteT = 3.2;
    this.ui.say(t);
  }

  // ---------- 牌放在哪儿 ----------
  arrange() {
    if (this.wide) {
      this.cw = 66;
      this.ch = 92;
      const gap = 11;
      const span = 7 * this.cw + 6 * gap;
      this.x0 = (this.W - span) / 2;
      this.gap = gap;
      this.topY = 18;
      this.deckAt = [Math.max(16, this.x0 - this.cw - (this.W > 780 ? 62 : 22)), 18];
      this.wasteAt = [this.deckAt[0], 126];
      const fx = Math.min(this.W - 16 - this.cw, this.x0 + span + (this.W > 780 ? 62 : 22));
      this.foundAt = [0, 1, 2, 3].map((i) => [fx, 18 + i * (this.ch + 21)]);
      // 窄一点的横桌放不下四张竖着排的
      if (18 + 3 * (this.ch + 21) + this.ch > this.H - 12) this.foundAt = [0, 1, 2, 3].map((i) => [fx, 18 + i * ((this.H - 36 - this.ch) / 3)]);
    } else {
      this.cw = 54;
      this.ch = 76;
      this.gap = 4.6;
      this.x0 = (this.W - 7 * this.cw - 6 * this.gap) / 2;
      const col = (i) => this.x0 + i * (this.cw + this.gap);
      this.foundAt = [0, 1, 2, 3].map((i) => [col(i), 17]);
      this.deckAt = [col(6), 17];
      this.wasteAt = [col(5), 17];
      this.topY = 17 + this.ch + 22;
    }
  }

  colX(i) {
    return this.x0 + i * (this.cw + this.gap);
  }

  // 每列的行距：太长就挤一挤，点数那一条始终露出来
  rows(i) {
    const { piles, down } = this.core;
    const n = piles[i].length;
    const d = down[i];
    const room = this.H - this.topY - this.ch - 14;
    let back = this.wide ? 13 : 10;
    let face = this.wide ? 30 : 27;
    const need = d * back + Math.max(0, n - d - 1) * face;
    if (need > room) {
      back = Math.min(back, 6);
      face = Math.min(face, (room - d * back) / Math.max(1, n - d - 1));
    }
    return (at) => this.topY + Math.min(at, d) * back + Math.max(0, at - d) * face;
  }

  wasteX(k, shown) {
    // 翻三张时露出最近三张，竖桌往左摊，横桌往下摊
    const back = shown - 1 - k;
    return this.wide ? [this.wasteAt[0], this.wasteAt[1] + k * 28] : [this.wasteAt[0] - back * 17, this.wasteAt[1]];
  }

  spotAt(px, py) {
    const c = this.core;
    const inBox = (x, y, w = this.cw, h = this.ch) => px >= x - 3 && px < x + w + 3 && py >= y - 3 && py < y + h + 3;
    if (inBox(...this.deckAt)) return { p: 'deck' };
    for (let i = 0; i < 4; i++) if (inBox(...this.foundAt[i])) return { p: 'found', i };
    if (c.waste.length) {
      const n = Math.min(c.draw === 3 ? 3 : 1, c.waste.length);
      if (inBox(...this.wasteX(n - 1, n))) return { p: 'waste' };
    }
    for (let i = 0; i < 7; i++) {
      const x = this.colX(i);
      if (px < x - this.gap / 2 || px >= x + this.cw + this.gap / 2 || py < this.topY - 6) continue;
      const pile = c.piles[i];
      const y = this.rows(i);
      for (let at = pile.length - 1; at >= 0; at--) if (py >= y(at) && (at < pile.length - 1 || py < y(at) + this.ch + 6)) return { p: 'pile', i, at };
      return { p: 'pile', i, at: pile.length, empty: true };
    }
    return null;
  }

  // ---------- 点和拖 ----------
  down(px, py) {
    if (this.demo || this.ending || this.auto) return;
    this.focus = null;
    this.carry = null;
    const from = this.spotAt(px, py);
    this.press = from;
    if (!from || from.p === 'deck' || from.empty) return;
    const cards = this.core.lift(from);
    if (!cards) return;
    const p = this.glide.at.get(cards[0]) || { x: px, y: py };
    this.held = { from, cards, x: px, y: py, dx: px - p.x, dy: py - p.y, on: false };
  }

  move(px, py) {
    if (!this.held) return;
    this.held.on = true;
    this.held.x = px;
    this.held.y = py;
  }

  up(px, py, moved) {
    const h = this.held;
    const from = this.press;
    this.held = null;
    this.press = null;
    if (this.demo || this.ending || this.auto || !from) return;
    if (!moved) {
      if (from.p === 'deck') return this.turnDeck();
      if (!h) return;
      const to = this.core.best(from);
      if (to) return this.go(from, to);
      play('miss');
      return this.say(`${cardName(h.cards[0])} 现在没地方放`);
    }
    if (!h) return;
    // 看拖着的那张牌的中心落在哪一列、哪一格，手指偏一点也算
    const cx = px - h.dx + this.cw / 2;
    const cy = py - h.dy + this.ch / 2;
    const spots = [];
    for (let i = 0; i < 7; i++) {
      const y = this.rows(i)(Math.max(0, this.core.piles[i].length - 1));
      spots.push([{ p: 'pile', i }, this.colX(i) + this.cw / 2, Math.min(cy, y + this.ch * 1.1)]);
    }
    for (let i = 0; i < 4; i++) spots.push([{ p: 'found' }, this.foundAt[i][0] + this.cw / 2, this.foundAt[i][1] + this.ch / 2]);
    const near = spots
      .map(([to, x, y]) => [to, Math.hypot(x - cx, (y - cy) * 0.9)])
      .filter(([to, d]) => d < this.cw * 1.05 && this.core.can(h.from, to))
      .sort((a, b) => a[1] - b[1])[0];
    if (near) this.go(h.from, near[0]);
    else play('land');
  }

  drop() {
    this.held = null;
    this.press = null;
  }

  go(from, to) {
    const plan = this.core.plan?.steps[0];
    const ok = plan ? this.core.follow({ from: tidy(from), to: tidy(to) }) : this.core.move(from, to);
    if (!ok) return false;
    this.tip = null;
    if (from.p !== 'found') this.tryFinish();
    return true;
  }

  turnDeck() {
    const plan = this.core.plan?.steps[0];
    const ok = plan ? this.core.follow({ deal: true }) : this.core.deal();
    if (!ok) return this.say('牌堆已经空了');
    this.tip = null;
    this.tryFinish();
  }

  act(pad, down) {
    if (!down || this.demo || this.ending) return;
    if (this.auto) {
      this.auto = 0; // 自动收牌时按任何键都停下来
      return;
    }
    this.held = null;
    if (pad === 'fire') this.turnDeck();
    else if (pad === 'undo') {
      if (this.core.undo()) this.tip = null;
      else this.say('还没有可以悔的一步');
    } else if (pad === 'hint') this.doHint();
    else if (pad === 'gather') this.gather();
  }

  doHint() {
    const c = this.core;
    c.hints++;
    const h = c.hint();
    if (!h.deal && !h.from) {
      play('miss');
      return this.say('没有能动的牌了，悔几步换条路吧');
    }
    play('flag');
    this.tip = h;
    this.tipT = 6;
    if (!h.sure && h.dead) return this.say('从这儿往后走不通了，建议悔几步');
    const what = h.deal ? (c.stock.length ? '翻牌堆' : '把牌堆重新来一遍') : `${cardName(c.lift(h.from)[0])}${h.to.p === 'found' ? ' 可以收了' : c.piles[h.to.i].length ? ` 接到${cardName(c.piles[h.to.i].at(-1))} 下面` : ' 放到空列'}`;
    this.say(h.sure ? what : `一时没找到能赢的路，先试试${what}`);
  }

  // 只在玩家走完一步或读档时检查，让「停下」和悔棋生效。
  tryFinish() {
    if (!this.core.planFinish()) return;
    this.focus = null;
    this.carry = null;
    this.note = '';
    this.auto = 0.35; // 等最后一次移牌落稳再逐张收
  }

  // 全部翻开以后照着找好的路一口气收完；还没翻开时只收稳赚不赔的
  gather() {
    const c = this.core;
    if (c.open && c.hint(20000).sure) {
      this.auto = 0.01;
      return;
    }
    const from = c.safe();
    if (!from) return this.say('现在没有能放心收走的牌');
    this.auto = 0.01;
  }

  autoStep() {
    const c = this.core;
    if (c.won) return false;
    if (c.open) {
      const h = c.hint(20000);
      if (h.sure) return c.follow({ deal: h.deal, from: h.from, to: h.to });
    }
    const from = c.safe();
    return from ? c.move(from, { p: 'found' }) : false;
  }

  key(code, down) {
    const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[code];
    if (!step && !['Space', 'Enter', 'KeyD', 'KeyZ', 'KeyH', 'KeyF'].includes(code)) return false;
    if (!down) return true;
    const pad = { KeyD: 'fire', KeyZ: 'undo', KeyH: 'hint', KeyF: 'gather' }[code];
    if (pad) {
      this.carry = null;
      this.act(pad, true);
      return true;
    }
    if (this.demo || this.ending || this.auto) return true;
    const c = this.core;
    // 上面一排：0-3 收牌区，5 翻开的牌，6 牌堆；下面是七列
    const f = (this.focus ||= { row: 1, col: 0, at: Infinity });
    if (step) {
      const [dx, dy] = step;
      if (dx) {
        f.col = (f.col + dx + 7) % 7;
        if (f.row === 0 && f.col === 4) f.col += dx;
        f.at = Infinity;
      } else if (f.row === 0) {
        if (dy > 0) {
          f.row = 1;
          f.at = this.carry ? Infinity : c.down[f.col];
        }
      } else {
        const top = c.piles[f.col].length - 1;
        const at = Math.min(f.at, top) + dy;
        if (this.carry ? dy < 0 : at < c.down[f.col] || top < 0) {
          f.row = 0;
          if (f.col === 4) f.col = 5;
        } else f.at = Math.min(at, top);
      }
      play('move');
      const s = this.focusSpot();
      const cards = s.p === 'deck' ? null : c.lift(s);
      this.ui.say(s.p === 'deck' ? `牌堆还有 ${c.stock.length} 张` : cards ? cardName(cards[0]) : '空位');
      return true;
    }
    const s = this.focusSpot();
    if (s.p === 'deck') {
      this.carry = null;
      this.turnDeck();
    } else if (code === 'Enter') {
      this.carry = null;
      const to = c.best(s);
      if (!to || !this.go(s, to)) play('miss');
      f.at = Infinity;
    } else if (!this.carry) {
      if (c.lift(s)) {
        this.carry = s;
        play('hold');
      } else play('miss');
    } else {
      const from = this.carry;
      this.carry = null;
      if (from.p === s.p && from.i === s.i) play('land');
      else if (!this.go(from, s.p === 'found' ? { p: 'found' } : { p: 'pile', i: s.i })) {
        play('miss');
        this.say('这里接不上');
      }
      f.at = Infinity;
    }
    return true;
  }

  focusSpot() {
    const f = this.focus;
    if (f.row === 0) return f.col < 4 ? { p: 'found', i: f.col } : f.col === 5 ? { p: 'waste' } : { p: 'deck' };
    return { p: 'pile', i: f.col, at: Math.max(0, Math.min(f.at, this.core.piles[f.col].length - 1)) };
  }

  // ---------- 每一帧 ----------
  frame(dt, running) {
    this.clock += dt;
    this.dt = dt;
    this.fx.tick(dt);
    if (this.noteT > 0 && (this.noteT -= dt) <= 0) this.note = '';
    if (this.tipT > 0 && (this.tipT -= dt) <= 0) this.tip = null;
    for (const [c, t] of this.fly) t > dt ? this.fly.set(c, t - dt) : this.fly.delete(c);
    if (running && !this.demo) {
      this.core.tick(dt);
      if (this.auto > 0 && (this.auto -= dt) <= 0) this.auto = this.autoStep() ? 0.11 : 0;
    }
    this.handle(this.core.takeEvents());
    if (this.ending > 0 && (this.ending -= dt) <= 0) this.finish();
    if (running) this.refresh();
    this.draw();
  }

  handle(events) {
    const c = this.core;
    for (const e of events) {
      if (e.t === 'draw') play('swish');
      if (e.t === 'recycle') play('spread', 4);
      if (e.t === 'undo') play('unflag');
      if (e.t === 'flip') play('open');
      if (e.t === 'pile') {
        play('stone');
        e.cards.forEach((q) => this.fly.set(q, 0.4));
      }
      if (e.t === 'found') {
        play('pop', Math.min(9, c.found.reduce((a, b) => a + b, 0) / 5));
        buzz(6);
        this.fly.set(e.c, 0.4);
        const [x, y] = this.foundAt[suitOf(e.c)];
        this.fx.burst(x + this.cw / 2, y + this.ch / 2, ['#FFD670', '#fff'], 6, 90);
      }
      if (e.t === 'won') {
        play('win');
        buzz([20, 30, 45]);
        this.auto = 0;
        for (const [x, y] of this.foundAt) this.fx.burst(x + this.cw / 2, y + this.ch / 2, ['#FFD670', '#FFA9A3', '#8FD9C6'], 22, 230);
        this.fx.word('全部收好啦！', this.W / 2, this.H * 0.46, { size: 34, color: '#FFD670', life: 1.6 });
        this.ending = 1.7;
      }
    }
    if (events.length && !c.won) this.keep();
  }

  refresh() {
    const c = this.core;
    const n = c.found.reduce((a, b) => a + b, 0);
    this.setPads({
      undo: { off: !c.past.length || c.won },
      hint: { off: c.won },
      gather: { off: c.won, on: this.auto > 0 || c.open, label: this.auto > 0 ? '停下' : c.open ? '全收' : '收牌' },
      fire: { off: c.won || !(c.stock.length || c.waste.length), label: c.stock.length || !c.waste.length ? '翻牌' : '重新翻' },
    });
    this.ui.set('found', `${n}/52`);
    this.ui.set('stock', `${c.stock.length} 张`);
    this.ui.set('moves', c.moves);
    this.ui.set('time', clock(c.time));
  }

  finish() {
    const c = this.core;
    store.del('soli.save');
    const again = c.mode === 'daily' && store.get('soli.day') === c.day;
    if (c.mode === 'daily') store.set('soli.day', c.day);
    const fresh = store.record(`soli.${c.mode}`, Math.floor(c.time * 10) / 10, true);
    const got = earn({ add: { soliWins: 1, soliThree: c.mode === 'three' ? 1 : 0 } });
    this.ui.result({
      title: c.mode === 'daily' ? (again ? '今天这副又收了一遍' : '今天的牌理好了') : '一副牌理得整整齐齐',
      record: fresh && c.mode !== 'daily',
      win: true,
      rows: [['用时', clock(c.time, true)], ['步数', `${c.moves} 步`], ['提示', `${c.hints} 次`], ['悔棋', `${c.undos} 次`]],
      stickers: got,
      again: () => this.start(c.mode),
    });
  }

  // ---------- 画 ----------
  paintBg() {
    this.paintFelt(['#C5E2DB', '#A3CDC3'], ['#1a2a2a', '#132020']);
  }

  draw() {
    if (!this.k) return;
    const g = this.openFrame();
    const c = this.core;
    const { cw, ch } = this;
    const dark = isDark();
    const calm = this.ui.calm;
    const late = []; // 飞着的和拿着的牌最后画
    const held = this.held?.on ? this.held : null;
    const lifted = new Set(held?.cards || []);
    const carry = new Set((this.carry && c.lift(this.carry)) || []);
    const pulse = calm ? 1 : 0.65 + Math.sin(this.clock * 6) * 0.35;
    const tipFrom = this.tip?.from;
    const tipCards = new Set((tipFrom && c.lift(tipFrom)) || []);

    const put = (q, x, y, opt = {}) => {
      if (lifted.has(q)) return;
      const p = this.glide.to(q, x, y, this.dt, { from: opt.from, calm });
      const paint = () => this.card(g, q, p.x, p.y, cw, ch, { up: opt.up !== false, glow: tipCards.has(q) ? `rgba(245,166,35,${pulse})` : carry.has(q) ? '#2A9D8F' : '' });
      if (this.fly.has(q)) late.push([p, paint]);
      else paint();
    };

    // 收牌区
    c.found.forEach((n, i) => {
      const [x, y] = this.foundAt[i];
      this.slot(g, x, y, cw, ch, { suit: i });
      if (n > 1) this.card(g, i * 13 + n - 2, x, y, cw, ch);
      if (n) put(i * 13 + n - 1, x, y);
    });

    // 牌堆和翻开的牌
    const [dx, dy] = this.deckAt;
    if (c.stock.length) {
      if (c.stock.length > 1) this.card(g, 0, dx + 1.5, dy + 2, cw, ch, { up: false });
      this.card(g, 0, dx, dy, cw, ch, { up: false, glow: this.tip?.deal ? `rgba(245,166,35,${pulse})` : '' });
      for (const q of c.stock) this.glide.put(q, dx, dy);
    } else {
      this.slot(g, dx, dy, cw, ch, { label: c.waste.length ? '重新翻' : '空了' });
      if (this.tip?.deal) this.ring(g, dx, dy, pulse);
    }
    const shown = c.waste.slice(-(c.draw === 3 ? 3 : 1));
    if (!c.waste.length) this.slot(g, ...this.wasteAt, cw, ch);
    const under = c.waste[c.waste.length - shown.length - 1];
    if (under !== undefined) this.card(g, under, ...this.wasteX(0, shown.length), cw, ch);
    // 顶上那张被拿走时，露出下面那张
    shown.forEach((q, i) => put(q, ...this.wasteX(i, shown.length)));

    // 七列
    for (let i = 0; i < 7; i++) {
      const pile = c.piles[i];
      const y = this.rows(i);
      const x = this.colX(i);
      if (!pile.length || lifted.has(pile[0])) this.slot(g, x, this.topY, cw, ch, { label: 'K' });
      pile.forEach((q, at) => put(q, x, y(at), { up: at >= c.down[i], from: [dx, dy] }));
      if (this.tip?.to?.p === 'pile' && this.tip.to.i === i) this.ring(g, x, y(Math.max(0, pile.length - 1)), pulse);
    }
    if (this.tip?.to?.p === 'found') this.ring(g, ...this.foundAt[suitOf([...tipCards][0] ?? 0)], pulse);

    late.sort(([a], [b]) => a.y - b.y).forEach(([, paint]) => paint());
    held?.cards.forEach((q, n) => {
      const x = held.x - held.dx;
      const y = held.y - held.dy - 6 + n * (this.wide ? 30 : 27);
      this.glide.put(q, x, y);
      this.fly.set(q, 0.4);
      this.card(g, q, x, y, cw, ch, { lift: 7 });
    });

    if (this.focus && !this.demo) {
      const s = this.focusSpot();
      const at = s.p === 'deck' ? this.deckAt : s.p === 'found' ? this.foundAt[s.i] : s.p === 'waste' ? this.wasteX(Math.max(0, shown.length - 1), Math.max(1, shown.length)) : [this.colX(s.i), this.rows(s.i)(s.at)];
      this.ring(g, ...at, 1, '#2A9D8F');
    }
    if (this.note) {
      g.font = '700 15px system-ui';
      const w = Math.min(this.W - 24, g.measureText(this.note).width + 34);
      const y = this.H - 27;
      rr(g, this.W / 2 - w / 2, y - 15, w, 30, 15);
      g.fillStyle = dark ? '#2F3D36' : INK;
      g.fill();
      text(g, this.note, this.W / 2, y + 1, 15, '#FFF6D6', { weight: 700 });
    }
    this.fx.draw(g, 10, this.W - 10);
    this.dt = 0;
  }

  ring(g, x, y, a, color = '#F5A623') {
    g.save();
    g.globalAlpha = a;
    rr(g, x - 2, y - 2, this.cw + 4, this.ch + 4, 9);
    g.strokeStyle = color;
    g.lineWidth = 4;
    g.stroke();
    g.restore();
  }
}

const tidy = (s) => (s.p === 'pile' ? (s.at === undefined ? { p: s.p, i: s.i } : { p: s.p, i: s.i, at: s.at }) : s.p === 'found' && s.i === undefined ? { p: 'found' } : s.p === 'waste' ? { p: 'waste' } : s);
