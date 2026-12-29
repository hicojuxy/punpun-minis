// 胖胖争上游的画面和操作。规则和对手在 rush-core.js
import { Rush, MODES, KINDS, PLACES, POINTS, analyze, powerName } from './rush-core.js';
import { INK, drawHead, rr, text } from './art.js';
import { cardName } from './cards-core.js';
import { CardTable } from './cards.js';
import { play, buzz } from './audio.js';
import { store } from './store.js';
import { isDark } from './theme.js';
import { earn } from './stickers.js';
import { clamp, clock } from './util.js';

const CATS = {
  easy: [null, ['小奶', 'milk'], ['桃桃', 'peach'], ['薄荷', 'mint']],
  hard: [null, ['蓝猫', 'blue'], ['可可', 'cocoa'], ['芝麻', 'sesame']],
};
const comboName = (c) => (c.kind === 'single' ? `单张 ${powerName(c.key)}` : c.kind === 'pair' ? `一对 ${powerName(c.key)}` : c.kind === 'triple' ? `三张 ${powerName(c.key)}` : KINDS[c.kind]);

export class RushGame extends CardTable {
  constructor(env) {
    super(env);
    this.core = new Rush('hard', 20261229);
    this.core.takeEvents();
    this.picked = new Set();
    this.cursor = -1;
    this.wait = 0;
    this.note = '';
    this.noteT = 0;
    this.moods = [0, 0, 0, 0];
  }

  get cats() {
    return CATS[this.core.mode === 'easy' ? 'easy' : 'hard'];
  }

  get intro() {
    const saved = Rush.restore(store.get('rush.save'));
    const best = (id) => store.best(`rush.${id}`);
    return {
      title: '胖胖争上游',
      lead: '四只猫抢着把手里的牌出完，第一个出完的就是上游。',
      modes: Object.entries(MODES).map(([id, m]) => ({ id, ...m, best: best(id) && (id === 'cup' ? `${best(id)} 分` : `连赢 ${best(id)} 局`) })),
      resume: saved && {
        label: `接着上次（${MODES[saved.mode].name}${MODES[saved.mode].rounds > 1 ? `，第 ${saved.round} 局` : ''}，剩 ${saved.hands[0].length} 张）`,
        go: () => this.start(saved.mode, saved),
      },
      help: [
        ['怎么赢', '每人 13 张，拿到爪印 3 的先出。轮到你时要么出同样牌型、更大的牌，要么说不要。三家都不要，就由最后出牌的那只重新起头。'],
        ['大小', '3 最小，依次到 K、A，2 最大。花色不分大小。'],
        ['牌型', '单张、对子、三张、三带二；顺子至少五张，连对至少三对，2 不能放进顺子和连对。四张一样的是炸弹，什么都能压。'],
        ['操作', '点牌选中，按住横着划可以连选几张，再点「出牌」。实在要不起时会自动跳过。'],
        ['键盘', '左右键移动，空格选牌，回车出牌，X 不要，H 提示。'],
      ],
    };
  }

  hud = () => [['left', '手牌'], ['score', MODES[this.core.mode].rounds > 1 ? '得分' : '名次'], ['round', '局数'], ['time', '用时']];

  pads = [
    { id: 'pass', label: '不要', icon: 'right' },
    { id: 'hint', label: '提示', icon: 'hint' },
    { id: 'fire', label: '出牌', icon: 'paw', main: true },
  ];

  start(mode, saved) {
    this.resetTable();
    this.core = saved || new Rush(mode);
    if (!saved) store.del('rush.save');
    this.picked.clear();
    this.cursor = -1;
    this.moods = [0, 0, 0, 0];
    this.wait = 0.9;
    this.say('');
    this.ui.hud(this.hud());
    this.ui.pads(this.pads);
    this.arrange();
    this.refresh();
  }

  pause() {
    this.cancelTouch();
    this.keep();
  }

  keep() {
    if (this.demo) return;
    const s = this.core.save();
    if (s) store.set('rush.save', s);
  }

  say(t, life = 2.4) {
    this.note = t;
    this.noteT = life;
    if (t) this.ui.say(t);
  }

  arrange() {
    const wide = this.wide;
    this.cw = wide ? 74 : 60;
    this.ch = wide ? 104 : 84;
    // 桌子中间的牌，竖桌地方大就画大一点
    this.pw = wide ? 62 : this.H > 580 ? 66 : 54;
    this.ph = Math.round(this.pw * 1.4);
    this.handY = this.H - this.ch - 18;
    const w = wide ? 176 : 130;
    const gap = wide ? 26 : 7;
    const x0 = (this.W - w * 3 - gap * 2) / 2;
    this.seats = [null, 0, 1, 2].map((i, seat) => (seat ? { x: x0 + i * (w + gap), y: 15, w, h: 62 } : null));
    this.midY = (77 + this.handY - 44) / 2 + 8;
  }

  // 手牌从左到右的位置
  slots() {
    const n = this.core.hands[0].length;
    const step = Math.min(this.cw * (this.wide ? 0.72 : 0.74), n > 1 ? (this.W - 28 - this.cw) / (n - 1) : 0);
    const x0 = (this.W - this.cw - step * (n - 1)) / 2;
    return { step, x0, n };
  }

  get mine() {
    return !this.demo && !this.core.done && this.core.turn === 0 && !this.ending;
  }

  indexAt(px, py) {
    if (py < this.handY - 24 || py > this.H) return -1;
    const { step, x0, n } = this.slots();
    if (!n || px < x0 || px > x0 + step * (n - 1) + this.cw) return -1;
    return clamp(Math.floor((px - x0) / (step || this.cw)), 0, n - 1);
  }

  // ---------- 点和划 ----------
  down(px, py) {
    const i = this.core.done ? -1 : this.indexAt(px, py);
    this.sweep = i < 0 ? null : { from: i, to: i, on: !this.picked.has(this.core.hands[0][i]), base: new Set(this.picked) };
    if (i >= 0) {
      this.cursor = -1;
      this.applySweep();
    }
  }

  move(px) {
    if (!this.sweep) return;
    const i = this.indexAt(px, this.handY + 10);
    if (i < 0 || i === this.sweep.to) return;
    this.sweep.to = i;
    this.applySweep();
  }

  up(px, py, moved) {
    if (this.sweep) {
      this.sweep = null;
      return;
    }
    if (moved) return;
    const z = this.hit(px, py);
    if (z?.act === 'next') this.act('fire', true);
    else if (z?.act === 'pile' && this.picked.size) this.act('fire', true);
  }

  drop() {
    this.sweep = null;
  }

  applySweep() {
    const { from, to, on, base } = this.sweep;
    const hand = this.core.hands[0];
    this.picked = new Set(base);
    for (let i = Math.min(from, to); i <= Math.max(from, to); i++) on ? this.picked.add(hand[i]) : this.picked.delete(hand[i]);
    play('move');
    this.tellPick();
  }

  tellPick() {
    const cards = [...this.picked];
    if (!cards.length) return this.say('');
    const combo = analyze(cards);
    if (!this.mine) return this.say(combo ? comboName(combo) : '', 99);
    const r = this.core.check(0, cards);
    this.say(r.ok ? `${comboName(r.combo)}，可以出` : r.why, 99);
  }

  act(pad, down) {
    if (!down || this.demo) return;
    if (this.core.done) {
      if (pad === 'fire' && !this.core.over) {
        play('hold');
        this.core.next();
        this.glide.clear();
        this.picked.clear();
        this.wait = 0.9;
        this.say('');
        this.keep();
      }
      return;
    }
    if (!this.mine) return;
    if (pad === 'pass') {
      if (!this.core.last) return this.say('这一圈由你起头，不能不要');
      this.core.pass(0);
      this.picked.clear();
      this.say('');
    } else if (pad === 'hint') {
      const h = this.core.hint();
      if (!h) return this.say('没有压得过的牌');
      play('flag');
      this.picked = new Set(h.cards);
      this.say(h.wise ? `试试${comboName(analyze(h.cards))}` : `能出${comboName(analyze(h.cards))}，不过留着也行`, 99);
    } else if (pad === 'fire') {
      const cards = [...this.picked];
      const r = this.core.check(0, cards);
      if (!r.ok) {
        play('miss');
        return this.say(r.why);
      }
      this.core.play(0, cards);
      this.picked.clear();
      this.say('');
    }
  }

  key(code, down) {
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space', 'Enter', 'KeyX', 'KeyH'].includes(code)) return false;
    if (!down) return true;
    if (code === 'Enter') this.act('fire', true);
    else if (code === 'KeyX') this.act('pass', true);
    else if (code === 'KeyH') this.act('hint', true);
    else {
      const hand = this.core.hands[0];
      if (!hand.length || this.core.done) return true;
      if (code === 'ArrowLeft' || code === 'ArrowRight') {
        const d = code === 'ArrowRight' ? 1 : -1;
        this.cursor = this.cursor < 0 ? (d > 0 ? 0 : hand.length - 1) : (this.cursor + d + hand.length) % hand.length;
        play('move');
        this.ui.say(cardName(hand[this.cursor]));
      } else {
        this.cursor = clamp(this.cursor, 0, hand.length - 1);
        const c = hand[this.cursor];
        this.picked.has(c) ? this.picked.delete(c) : this.picked.add(c);
        play('open');
        this.tellPick();
      }
    }
    return true;
  }

  // ---------- 每一帧 ----------
  frame(dt, running) {
    this.clock += dt;
    this.dt = dt;
    this.fx.tick(dt);
    if (this.noteT > 0 && (this.noteT -= dt) <= 0) this.note = '';
    this.moods = this.moods.map((t) => Math.max(0, t - dt));
    if (running && !this.demo) {
      const c = this.core;
      c.tick(dt);
      if (!c.done) {
        const stuck = c.turn === 0 && c.last && !this.canPlay();
        if (c.turn || stuck) {
          this.wait -= dt;
          if (this.wait <= 0) {
            if (stuck) {
              c.pass(0);
              this.picked.clear();
              this.say('要不起', 1.2);
            } else {
              const cards = c.choose(c.turn);
              cards ? c.play(c.turn, cards) : c.pass(c.turn);
            }
          }
        }
      }
    }
    this.handle(this.core.takeEvents());
    if (this.ending > 0 && (this.ending -= dt) <= 0) this.finish();
    if (running) this.refresh();
    this.draw();
  }

  canPlay() {
    const { last } = this.core;
    if (this.asked?.last !== last || this.asked.hand !== this.core.hands[0]) this.asked = { last, hand: this.core.hands[0], ok: this.core.options(0).length > 0 };
    return this.asked.ok;
  }

  handle(events) {
    const c = this.core;
    for (const e of events) {
      this.wait = !c.hands[0].length ? 0.34 : c.turn === 0 ? 0.95 : 0.8;
      if (e.t === 'deal') play('spread', 6);
      if (e.t === 'pass') play(e.who ? 'land' : 'unflag');
      if (e.t === 'play') {
        play('stone');
        if (!e.who) buzz(8);
        if (e.combo.kind === 'bomb') {
          play('squash');
          this.fx.shake = 0.5;
          this.fx.burst(this.W / 2, this.midY, ['#FFD670', '#EF6F6A', '#fff'], 34, 260);
          this.fx.word('炸弹！', this.W / 2, this.midY - 58, { size: 34, color: '#FFD670', life: 1.2 });
          this.moods = this.moods.map((t, i) => (i === e.who ? t : 1.6));
        } else if (e.combo.n >= 6) this.fx.word(KINDS[e.combo.kind], this.W / 2, this.midY - 54, { size: 26, color: '#fff6d6', life: 0.9 });
        if (e.who) this.ui.say(`${this.cats[e.who][0]}出了${comboName(e.combo)}`);
      }
      if (e.t === 'out') {
        play(e.who ? 'combo' : 'level', 4);
        const at = e.who ? this.seats[e.who] : { x: this.W / 2 - 60, y: this.handY - 20, w: 120 };
        this.fx.burst(at.x + at.w / 2, at.y + 30, ['#FFD670', '#FFA9A3', '#8FD9C6'], 18, 170);
        if (!e.who) this.say(`你是${PLACES[e.place]}！`, 3);
      }
      if (e.t === 'clear' && !e.who) this.say('都不要，你来起头', 2);
      if (e.t === 'round') {
        play(e.place < 2 ? 'win' : 'over');
        this.picked.clear();
        if (e.over) this.ending = MODES[c.mode].rounds > 1 ? 1.8 : 1.3;
      }
      if (!c.over) this.keep();
    }
  }

  refresh() {
    const c = this.core;
    const mine = this.mine;
    const next = c.done && !c.over;
    this.setPads({
      pass: { off: !mine || !c.last, on: mine && !!c.last && !this.canPlay() },
      hint: { off: !mine },
      fire: { off: !next && (!mine || !this.picked.size), label: next ? '下一局' : '出牌' },
    });
    const cup = MODES[c.mode].rounds > 1;
    this.ui.set('left', `${c.hands[0].length} 张`);
    this.ui.set('score', cup ? `${c.scores[0]} 分` : c.out.includes(0) ? PLACES[c.out.indexOf(0)] : '还在打');
    this.ui.set('round', `${c.round}/${MODES[c.mode].rounds}`);
    this.ui.set('time', clock(c.time));
  }

  finish() {
    const c = this.core;
    store.del('rush.save');
    const cup = MODES[c.mode].rounds > 1;
    const place = cup ? c.rank : c.places[0];
    const firsts = c.places.filter((p) => p === 0).length;
    let fresh;
    let run = 0;
    if (cup) fresh = store.record('rush.cup', c.scores[0]);
    else {
      run = place === 0 ? store.get(`rush.run.${c.mode}`, 0) + 1 : 0;
      store.set(`rush.run.${c.mode}`, run);
      fresh = store.record(`rush.${c.mode}`, run);
    }
    const got = earn({ add: { rushFirst: firsts, rushCup: cup && place === 0 ? 1 : 0 } });
    this.ui.result({
      title: cup ? ['五局总冠军是你！', '差一点就是总冠军', '第三名，也有鱼干吃', '今天手气留着下次用'][place] : ['第一个出完，上游！', '二游，稳稳的', '三游，还行还行', '末游，牌都舍不得出'][place],
      record: fresh,
      win: place < 2,
      rows: cup
        ? [['总分', `${c.scores[0]} 分`], ['名次', `第 ${place + 1}`], ['拿到上游', `${firsts} 局`], ['用时', clock(c.time)]]
        : [['这一局', PLACES[place]], ['连着上游', `${run} 局`], ['看过提示', `${c.hints} 次`], ['用时', clock(c.time)]],
      stickers: got,
      again: () => this.start(c.mode),
    });
  }

  // ---------- 画 ----------
  paintBg() {
    this.paintFelt(['#D6E8CC', '#B9D7B4'], ['#1d2a22', '#151f19']);
    // 桌子中间铺一块圆垫子，出的牌都落在上面
    const g = this.bg.getContext('2d');
    g.save();
    g.setTransform(this.k, 0, 0, this.k, 0, 0);
    const a = Math.min(300, this.W * 0.455);
    const b = Math.min(125, (this.handY - 150) / 2);
    for (const [k, color] of isDark() ? [[1, '#2A3B2F'], [0.93, '#24332A']] : [[1, '#8FBE92'], [0.93, '#A9CFA6']]) {
      g.beginPath();
      g.ellipse(this.W / 2, this.midY - 4, a * k, b * k, 0, 0, 6.283);
      g.fillStyle = color;
      g.fill();
    }
    g.restore();
  }

  drawSeat(g, seat) {
    const c = this.core;
    const s = this.seats[seat];
    const dark = isDark();
    const [name, coat] = this.cats[seat];
    const n = c.hands[seat].length;
    const place = c.out.indexOf(seat);
    const turn = !c.done && c.turn === seat && !this.demo;
    rr(g, s.x + 2, s.y + 3, s.w, s.h, 13);
    g.fillStyle = dark ? '#070b09' : INK;
    g.fill();
    rr(g, s.x, s.y, s.w, s.h, 13);
    g.fillStyle = turn ? (dark ? '#4A3E22' : '#FFE9A8') : dark ? '#202B27' : '#FFFDF7';
    g.fill();
    g.strokeStyle = dark ? '#070b09' : INK;
    g.lineWidth = 2.2;
    g.stroke();
    const mood = place === 0 || (n && n <= 2) ? 'happy' : place >= 0 ? 'sleep' : this.moods[seat] ? 'shock' : (this.clock + seat * 1.3) % 4.6 < 0.16 ? 'sleep' : 'open';
    g.save();
    g.translate(s.x + 29, s.y + 34);
    drawHead(g, 19, coat, mood);
    g.restore();
    const tx = s.x + 56;
    text(g, name, tx, s.y + 21, 15, dark ? '#EFE8D8' : INK, { align: 'left' });
    text(g, place >= 0 ? PLACES[place] : `剩 ${n} 张`, tx, s.y + 43, 14, place >= 0 ? (dark ? '#FFD670' : '#A34D36') : n <= 3 ? (dark ? '#FF9A84' : '#C4351F') : dark ? '#A9B5AC' : '#5A6256', { align: 'left', weight: 700 });
    if (c.said[seat] === 'pass') {
      const bx = s.x + s.w / 2;
      const by = s.y + s.h + 17;
      rr(g, bx - 27, by - 13, 54, 26, 13);
      g.fillStyle = dark ? '#2F3D36' : '#FFFDF7';
      g.fill();
      g.strokeStyle = dark ? '#070b09' : INK;
      g.lineWidth = 1.8;
      g.stroke();
      text(g, '不要', bx, by + 1, 14, dark ? '#EFE8D8' : INK);
    }
  }

  drawPile(g) {
    const c = this.core;
    const dark = isDark();
    const ink = dark ? '#DCE5DC' : '#30402F';
    const y = this.midY - this.ph / 2;
    this.zone(30, y - 30, this.W - 60, this.ph + 50, { act: 'pile' });
    if (!c.last) {
      if (!this.demo && !c.done) {
        const who = c.turn ? `等${this.cats[c.turn][0]}起头` : '你来起头，出什么都行';
        text(g, who, this.W / 2, this.midY, 17, ink, { weight: 700 });
      }
      return;
    }
    const { cards, who, combo } = c.last;
    const step = cards.length > 1 ? Math.min(this.pw * 0.62, (this.W - 64 - this.pw) / (cards.length - 1)) : 0;
    const x0 = (this.W - this.pw - step * (cards.length - 1)) / 2;
    const from = who ? [this.seats[who].x + this.seats[who].w / 2 - this.pw / 2, this.seats[who].y] : [this.W / 2 - this.pw / 2, this.handY];
    text(g, `${who ? this.cats[who][0] : '你'}出的${comboName(combo)}`, this.W / 2, y - 17, 15, ink, { weight: 700 });
    cards.forEach((q, i) => {
      const p = this.glide.to(`p${q}`, x0 + i * step, y, this.dt, { from, calm: this.ui.calm });
      this.card(g, q, p.x, p.y, this.pw, this.ph, { fan: true, lift: 2 });
    });
  }

  drawHand(g) {
    const c = this.core;
    const hand = c.hands[0];
    const { step, x0 } = this.slots();
    const dark = isDark();
    if (this.note) {
      g.font = '700 15px system-ui';
      const w = Math.min(this.W - 30, g.measureText(this.note).width + 34);
      const y = this.handY - 40;
      rr(g, this.W / 2 - w / 2, y - 14, w, 28, 14);
      g.fillStyle = dark ? '#2F3D36' : '#1E2A24';
      g.fill();
      text(g, this.note, this.W / 2, y + 1, 15, '#FFF6D6', { weight: 700 });
    }
    hand.forEach((q, i) => {
      const up = this.picked.has(q);
      const p = this.glide.to(`h${q}`, x0 + i * step, this.handY - (up ? 17 : 0), this.dt, { from: [this.W / 2 - this.cw / 2, this.midY - 40], calm: this.ui.calm, speed: 18 });
      this.card(g, q, p.x, p.y, this.cw, this.ch, { fan: true, glow: up ? '#F5A623' : i === this.cursor ? '#2A9D8F' : '', lift: 2 });
    });
    if (!hand.length && !this.demo && !c.done) text(g, `你已经是${PLACES[c.out.indexOf(0)]}了，看看他们怎么收场`, this.W / 2, this.handY + this.ch / 2, 16, dark ? '#DCE5DC' : '#30402F', { weight: 700 });
  }

  // 五局赛每局之间的成绩单
  drawTally(g) {
    const c = this.core;
    const dark = isDark();
    const w = Math.min(340, this.W - 40);
    const h = 268;
    const x = (this.W - w) / 2;
    const y = (this.H - h) / 2 + 20;
    rr(g, x + 4, y + 5, w, h, 16);
    g.fillStyle = dark ? '#070b09' : INK;
    g.fill();
    rr(g, x, y, w, h, 16);
    g.fillStyle = dark ? '#1F2924' : '#FFFDF7';
    g.fill();
    g.strokeStyle = dark ? '#070b09' : INK;
    g.lineWidth = 2.4;
    g.stroke();
    const ink = dark ? '#EFE8D8' : INK;
    text(g, `第 ${c.round} 局打完了`, this.W / 2, y + 28, 19, ink, { weight: 900 });
    const rows = [0, 1, 2, 3].sort((a, b) => c.scores[b] - c.scores[a] || a - b);
    rows.forEach((who, i) => {
      const ry = y + 64 + i * 35;
      if (!who) {
        rr(g, x + 14, ry - 16, w - 28, 32, 9);
        g.fillStyle = dark ? '#3A3320' : '#FFF0C2';
        g.fill();
      }
      g.save();
      g.translate(x + 38, ry + 2);
      drawHead(g, 12, who ? this.cats[who][1] : 'punpun', i ? 'open' : 'happy');
      g.restore();
      const place = c.out.indexOf(who);
      text(g, who ? this.cats[who][0] : '你', x + 60, ry + 1, 16, ink, { align: 'left' });
      text(g, `${PLACES[place]} +${POINTS[place]}`, x + w * 0.64, ry + 1, 14, dark ? '#A9B5AC' : '#5A6256', { weight: 700 });
      text(g, `${c.scores[who]} 分`, x + w - 24, ry + 1, 16, ink, { align: 'right' });
    });
    this.button(g, `打第 ${c.round + 1} 局`, x + 24, y + h - 58, w - 48, 42, { main: true });
    this.zone(x + 24, y + h - 58, w - 48, 42, { act: 'next' });
  }

  draw() {
    if (!this.k) return;
    const g = this.openFrame();
    for (const s of [1, 2, 3]) this.drawSeat(g, s);
    this.drawPile(g);
    this.drawHand(g);
    if (this.core.done && !this.core.over && !this.demo) this.drawTally(g);
    this.fx.draw(g, 10, this.W - 10);
    this.dt = 0;
  }
}
