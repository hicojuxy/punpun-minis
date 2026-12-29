// 胖胖守夜的画面和操作。规则在 vigil-core.js，对手的样子在 foes.js
import { Vigil, MODES, FLOORS, FOES, TOYS, isFuzz } from './vigil-core.js';
import { INK, drawHead, drawPaw, heart, rr, text } from './art.js';
import { SUITS, rankName } from './cards-core.js';
import { CardTable, drawSuit, wrapText } from './cards.js';
import { drawFoe, drawToy } from './foes.js';
import { play, buzz } from './audio.js';
import { store } from './store.js';
import { isDark } from './theme.js';
import { earn } from './stickers.js';
import { clamp, clock, dayKey } from './util.js';

const PAPER = '#FFF6E0';
const SOFT = '#B9C2DE';
const code = (c) => c.s * 13 + c.r - 1;

export class VigilGame extends CardTable {
  constructor(env) {
    super(env);
    this.core = new Vigil('night', { seed: 12 });
    this.core.takeEvents();
    this.clearLook();
  }

  clearLook() {
    this.sel = null; // 选中的手牌编号
    this.hover = -1;
    this.lock = 0; // 正在演，先别收操作
    this.after = null; // 演完要做的事
    this.scene = this.core.phase;
    this.view = ''; // deck 看牌组；comb、toss 歇脚时挑牌
    this.pick = null; // 牌组里选中的那张
    this.cursor = -1;
    this.lunge = 0;
    this.ouch = 0;
    this.flies = [];
    this.note = '';
    this.noteT = 0;
    this.shown = { hp: this.core.hp, foe: this.core.foe.hp };
    this.bg = null;
  }

  get intro() {
    const saved = Vigil.restore(store.get('vigil.save'));
    const today = dayKey();
    const best = (id) => store.best(`vigil.${id}`);
    return {
      title: '胖胖守夜',
      lead: '家里人都睡了。你带着一副牌守到天亮，每过一关，牌组都会变一点。',
      modes: Object.entries(MODES).map(([id, m]) => ({ id, ...m, best: id === 'daily' ? (store.get('vigil.day') === today ? `今晚 ${store.get('vigil.dayBest', 0)} 分` : 0) : best(id) && `${best(id)} 分` })),
      resume: saved && (saved.mode !== 'daily' || saved.day === today) && {
        label: `接着上次（${MODES[saved.mode].name}，第 ${saved.floor + 1} 关，胆量 ${saved.hp}）`,
        go: () => this.start(saved.mode, saved),
      },
      help: [
        ['一回合', '抽 5 张牌，有 3 点力气，一张牌花 1 点。出完点「结束」，对手就照头顶写的那样动手。'],
        ['顺毛接', '下一张和上一张点数一样，或者正好大 1，就不花力气，效果还会越接越高。发亮的牌就是现在能接的。'],
        ['四种花色', '爪印打对手；毛线织一道墙，挡这回合的伤害；月亮给对手催眠，攒满就睡过去一回合，还能抽 1 张；小鱼回胆量，每关只能吃一次。'],
        ['伙伴牌', '小奶猫 J 接谁都行，再抽 1 张；蓝猫 Q 多给 1 点力气；大胖胖 K 分量最重，不接的时候要花 2 点。'],
        ['两关之间', '挑一张新牌，再选打盹、梳毛或断舍离。梳毛能把牌的点数改大或改小 1，让牌组更容易接上。'],
        ['操作', '点一下牌看说明，再点一次打出去，也可以往上拖。用鼠标时，移上去看说明，单击打出。键盘用左右键选、空格出牌、E 结束、V 看牌组。'],
      ],
    };
  }

  hud = () => [['floor', '第几关'], ['hp', '胆量'], ['deck', '牌组'], ['time', '用时']];

  pads = [
    { id: 'deck', label: '牌组', icon: 'open' },
    { id: 'end', label: '结束', icon: 'moon' },
    { id: 'fire', label: '出牌', icon: 'paw', main: true },
  ];

  start(mode, saved) {
    this.resetTable();
    this.core = saved || new Vigil(mode, { day: dayKey() });
    if (!saved) store.del('vigil.save');
    this.core.takeEvents();
    this.clearLook();
    play('spread', 5);
    if (this.scene === 'fight') this.say(`${FOES[this.core.foe.key].name}来了`);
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
    if (s) store.set('vigil.save', s);
  }

  say(t, life = 2.6) {
    this.note = t;
    this.noteT = life;
    if (t) this.ui.say(t);
  }

  arrange() {
    const { W, H, wide } = this;
    this.cw = wide ? 74 : 62;
    this.ch = wide ? 104 : 87;
    this.handY = H - this.ch - 16;
    if (wide) {
      this.me = { x: 22, y: 62, w: Math.min(270, W * 0.36) };
      const left = this.me.x + this.me.w;
      this.foeAt = [left + (W - left) * 0.5, 158];
      this.foeR = 62;
    } else {
      this.me = { x: 14, y: this.handY - 150, w: W - 28 };
      const top = 48;
      this.foeR = clamp((this.me.y - top - 88) / 2, 42, 100);
      this.foeAt = [W / 2, top + 22 + this.foeR + (this.me.y - top - 88 - this.foeR * 2) / 2];
    }
  }

  slots() {
    const n = this.core.hand.length;
    const step = n > 1 ? Math.min(this.cw + 6, (this.W - 28 - this.cw) / (n - 1)) : 0;
    return { step, x0: (this.W - this.cw - step * (n - 1)) / 2, n };
  }

  get mine() {
    return !this.demo && !this.lock && !this.ending && this.scene === 'fight' && this.core.phase === 'fight' && !this.view;
  }

  // ---------- 点和拖 ----------
  cardAt(px, py) {
    if (py < this.handY - 26 || !this.core.hand.length) return -1;
    const { step, x0, n } = this.slots();
    if (px < x0 || px > x0 + step * (n - 1) + this.cw) return -1;
    return clamp(Math.floor((px - x0) / (step || this.cw)), 0, n - 1);
  }

  down(px, py, type) {
    this.cursor = -1;
    if (!this.mine) return;
    const i = this.cardAt(px, py);
    this.grab = null;
    if (i < 0) return;
    const c = this.core.hand[i];
    this.grab = { c, was: this.sel === c.id || (type === 'mouse' && this.hover === i), py };
    this.choose(c);
  }

  move(px, py) {
    if (!this.grab || !this.mine) return;
    this.grab.up = this.grab.py - py > 46;
    // 横着滑就是在挑牌
    const i = this.cardAt(px, Math.max(py, this.handY));
    if (!this.grab.up && i >= 0 && this.core.hand[i] !== this.grab.c) {
      this.grab.c = this.core.hand[i];
      this.choose(this.grab.c);
    }
  }

  up(px, py, moved) {
    const q = this.grab;
    this.grab = null;
    if (q && this.mine) {
      if (moved ? q.up : q.was) this.throwCard(q.c);
      return;
    }
    if (moved || this.lock || this.ending || this.demo) return;
    this.hit(px, py)?.fn?.();
  }

  // 鼠标移上去就看得到说明，单击直接打出
  over(px, py) {
    const i = this.mine ? this.cardAt(px, py) : -1;
    if (i === this.hover) return;
    this.hover = i;
    const c = this.core.hand[i];
    if (c) {
      this.sel = null;
      this.choose(c, true);
    } else if (this.mine) {
      this.sel = null;
      this.note = '';
    }
  }

  drop() {
    this.grab = null;
  }

  choose(c, quiet = false) {
    if (this.sel === c.id) return;
    this.sel = c.id;
    if (!quiet) play('move');
    const v = this.core.look(c);
    this.say(v.ok ? `${v.text}${v.link ? '（接上了，不花力气）' : v.cost > 1 ? `（花 ${v.cost} 点力气）` : ''}` : `${v.text}（力气不够了）`, 99);
  }

  throwCard(c) {
    if (!c || !this.mine) return;
    const v = this.core.look(c);
    if (!v.ok) {
      play('miss');
      return this.say('力气不够了，挑发亮的牌接，或者结束这回合');
    }
    const p = this.glide.at.get(`h${c.id}`) || { x: this.W / 2, y: this.handY };
    this.flies.push({ c, x: p.x, y: p.y, t: 0 });
    this.sel = null;
    this.hover = -1;
    this.say('');
    this.core.play(c.id);
  }

  act(pad, down) {
    if (!down || this.demo || this.ending) return;
    if (pad === 'deck') {
      play('click');
      if (this.view) this.back();
      else {
        this.view = 'deck';
        this.cursor = -1;
        this.pick = null;
      }
      return;
    }
    if (!this.mine) return;
    if (pad === 'fire') {
      const c = this.core.hand.find((q) => q.id === this.sel);
      if (c) this.throwCard(c);
      else this.say('先点一张牌');
    } else if (pad === 'end') {
      this.sel = null;
      this.say('');
      this.lock = 0.32;
      this.lunge = this.core.foe.asleep ? 0 : 0.5;
      play('unflag');
      this.after = () => this.core.endTurn();
    }
  }

  back() {
    this.view = '';
    this.pick = null;
    this.cursor = -1;
  }

  key(code, down) {
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space', 'Enter', 'KeyE', 'KeyV'].includes(code)) return false;
    if (!down) return true;
    if (code === 'KeyV') this.act('deck', true);
    else if (code === 'KeyE') this.act('end', true);
    else if (this.lock || this.ending || this.demo) return true;
    else if (this.mine) {
      const hand = this.core.hand;
      if (!hand.length) return true;
      if (code === 'Space' || code === 'Enter' || code === 'ArrowUp') this.act('fire', true);
      else {
        const at = hand.findIndex((c) => c.id === this.sel);
        const d = code === 'ArrowRight' ? 1 : -1;
        this.choose(hand[at < 0 ? (d > 0 ? 0 : hand.length - 1) : (at + d + hand.length) % hand.length]);
      }
    } else {
      const list = this.zones.filter((z) => z.fn);
      if (!list.length) return true;
      if (code === 'Space' || code === 'Enter') {
        list[this.cursor]?.fn();
      } else {
        const d = code === 'ArrowRight' || code === 'ArrowDown' ? 1 : -1;
        this.cursor = this.cursor < 0 ? (d > 0 ? 0 : list.length - 1) : (this.cursor + d + list.length) % list.length;
        play('move');
        if (list[this.cursor].say) this.ui.say(list[this.cursor].say);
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
    this.lunge = Math.max(0, this.lunge - dt);
    this.ouch = Math.max(0, this.ouch - dt);
    for (const f of this.flies) f.t += dt / 0.26;
    this.flies = this.flies.filter((f) => f.t < 1);
    const k = 1 - Math.exp(-dt * 9);
    this.shown.hp += (this.core.hp - this.shown.hp) * k;
    this.shown.foe += (this.core.foe.hp - this.shown.foe) * k;
    if (running && !this.demo) {
      this.core.tick(dt);
      if (this.lock > 0 && (this.lock -= dt) <= 0) {
        this.lock = 0;
        const fn = this.after;
        this.after = null;
        fn?.();
      }
    }
    this.handle(this.core.takeEvents());
    if (this.ending > 0 && (this.ending -= dt) <= 0) this.finish();
    if (running) this.refresh();
    this.draw();
  }

  handle(events) {
    const c = this.core;
    const [fx, fy] = this.foeAt;
    const mx = this.wide ? this.me.x + 60 : 60;
    const my = this.me.y + 30;
    for (const e of events) {
      if (e.t === 'play') {
        if (e.link) {
          play('combo', Math.min(5, c.chain + 1));
          if (c.chain >= 2) this.fx.word(`连接 ${c.chain}`, this.W / 2, this.handY - 60, { size: 20 + Math.min(12, c.chain * 2), color: '#9FE3D8', life: 0.8 });
        } else play('stone');
        if (e.c.s === 1) this.fx.word(`墙 +${e.value}`, mx + 40, my, { size: 20, color: '#FFC9C2' });
      }
      if (e.t === 'hurt') {
        if (e.n) {
          play('slice', 2);
          buzz(10);
          this.ouch = 0.3;
          this.fx.shake = Math.min(0.4, e.n / 60);
          this.fx.burst(fx, fy, ['#FFD670', '#fff'], Math.min(22, 5 + e.n), 190);
          this.fx.word(`-${e.n}`, fx + 26, fy - 20, { size: 22 + Math.min(16, e.n / 2), color: '#FFD670' });
        } else this.fx.word('挡住了', fx, fy - 20, { size: 19, color: '#C9D3E8' });
      }
      if (e.t === 'sleep') {
        play('ice');
        this.fx.word('睡着啦', fx, fy - this.foeR, { size: 26, color: '#C8B6FF', life: 1.2 });
      }
      if (e.t === 'heal' && e.n) {
        play('eat');
        this.fx.word(`+${e.n}`, mx + 40, my, { size: 22, color: '#9BE8A8' });
      }
      if (e.t === 'hit') {
        const x = mx + 30 + e.i * 34;
        if (e.n) {
          play('bonk');
          buzz(20);
          this.fx.shake = 0.3;
          this.fx.word(`-${e.n}`, x, my, { size: 25, color: '#FF9A84' });
        } else {
          play('land');
          this.fx.word('挡住了', x, my, { size: 18, color: '#FFC9C2' });
        }
      }
      if (e.t === 'foe' && e.fuzz) this.say(`塞进来 ${e.fuzz} 个毛球，抽到时花 1 点力气能吐掉`, 3);
      if (e.t === 'snore') this.say('它睡过去了，这回合什么都没干');
      if (e.t === 'win') {
        play(e.floor >= FLOORS ? 'win' : 'level');
        this.fx.burst(fx, fy, ['#FFD670', '#FFA9A3', '#8FD9C6', '#C8B6FF'], 34, 250);
        this.sel = null;
        if (e.floor < FLOORS) {
          this.lock = 0.95;
          this.after = () => this.toScene();
        }
      }
      if (e.t === 'over') {
        this.sel = null;
        if (!e.won) {
          play('over');
          this.fx.word('吓得钻进被窝', this.W / 2, this.H * 0.4, { size: 30, color: '#FFC9C2', life: 1.4 });
        } else this.fx.word('天亮啦！', this.W / 2, this.H * 0.4, { size: 38, color: '#FFD670', life: 1.6 });
        this.ending = 1.6;
        this.bg = null;
      }
      if (e.t === 'got' || e.t === 'comb') play('hold');
      if (e.t === 'toss') play('swish');
      if (e.t === 'fight') {
        this.shown.foe = c.foe.hp;
        play('spread', 5);
        this.say(`${FOES[e.key].name}来了`);
      }
    }
    if (events.length && c.phase !== 'over') this.keep();
  }

  toScene() {
    this.scene = this.core.phase;
    this.view = '';
    this.pick = null;
    this.cursor = -1;
    this.glide.clear();
    this.bg = null;
  }

  refresh() {
    const c = this.core;
    const chosen = c.hand.find((q) => q.id === this.sel);
    const can = this.mine && c.hand.some((q) => c.look(q).ok);
    this.setPads({
      deck: { on: this.view === 'deck', label: this.view === 'deck' ? '收起' : '牌组', off: !!this.lock || (!!this.view && this.view !== 'deck') },
      end: { off: !this.mine, on: this.mine && !can },
      fire: { off: !this.mine || !chosen || !c.look(chosen).ok },
    });
    this.ui.set('floor', `${Math.min(FLOORS, c.floor + (this.scene === 'fight' && c.phase === 'fight' ? 1 : 0))}/${FLOORS}`);
    this.ui.set('hp', `${c.hp}/${c.maxHp}`);
    this.ui.set('deck', `${c.deck.length} 张`);
    this.ui.set('time', clock(c.time));
  }

  finish() {
    const c = this.core;
    store.del('vigil.save');
    let fresh = false;
    if (c.mode === 'daily') {
      const same = store.get('vigil.day') === c.day;
      store.set('vigil.dayBest', Math.max(same ? store.get('vigil.dayBest', 0) : 0, c.score));
      store.set('vigil.day', c.day);
    } else fresh = store.record(`vigil.${c.mode}`, c.score);
    const got = earn({ add: { vigilWins: c.won ? 1 : 0 }, top: { vigilChain: c.bestChain } });
    this.ui.result({
      title: c.won ? '天亮了，家里人都睡得很香' : `守到了第 ${c.floor + 1} 关，先钻被窝`,
      record: fresh,
      win: c.won,
      rows: [['得分', `${c.score}`], ['守过', `${c.floor} 关`], ['最长连接', `${c.bestChain} 次`], ['用时', clock(c.time)]],
      stickers: got,
      again: () => this.start(c.mode),
    });
  }

  // ---------- 画 ----------
  paintBg() {
    // 不管白天黑夜模式，这里都是晚上；守过的关越多，窗外越亮
    const dark = isDark();
    const k = this.core.won ? 1 : (this.core.floor / FLOORS) * 0.62;
    const mix = (a, b) => `rgb(${a.map((v, i) => Math.round((v + (b[i] - v) * k) * (dark ? 0.72 : 1))).join(',')})`;
    this.paintFelt([mix([58, 68, 110], [150, 128, 150]), mix([38, 44, 78], [104, 84, 112])], [mix([58, 68, 110], [150, 128, 150]), mix([38, 44, 78], [104, 84, 112])], 'rgba(255,255,255,.035)');
    const g = this.bg.getContext('2d');
    g.save();
    g.setTransform(this.k, 0, 0, this.k, 0, 0);
    const [fx, fy] = this.foeAt;
    const w = this.wide ? 250 : Math.max(236, this.foeR * 2.9);
    const h = this.foeR * 2 + 26;
    const x = fx - w / 2;
    const y = fy - h / 2 - 8;
    // 窗户
    rr(g, x, y, w, h, 14);
    const sky = g.createLinearGradient(0, y, 0, y + h);
    sky.addColorStop(0, mix([24, 30, 66], [120, 150, 210]));
    sky.addColorStop(1, mix([52, 58, 112], [255, 190, 140]));
    g.fillStyle = sky;
    g.fill();
    g.save();
    g.clip();
    g.fillStyle = `rgba(255,250,220,${0.8 * (1 - k)})`;
    for (let i = 0; i < 16; i++) {
      g.beginPath();
      g.arc(x + ((i * 67) % w), y + ((i * 41) % (h * 0.7)), i % 3 ? 1.2 : 2, 0, 6.283);
      g.fill();
    }
    g.beginPath();
    g.arc(x + w * 0.84, y + h * 0.24 + k * h * 0.5, 17, 0, 6.283);
    g.fillStyle = k > 0.9 ? '#FFD166' : '#FFF3C8';
    g.fill();
    g.restore();
    g.strokeStyle = 'rgba(10,14,32,.75)';
    g.lineWidth = 5;
    rr(g, x, y, w, h, 14);
    g.stroke();
    g.fillStyle = 'rgba(10,14,32,.6)';
    g.fillRect(x - 10, y + h - 2, w + 20, 9);
    g.restore();
  }

  panel(g, x, y, w, h, fill = 'rgba(16,20,42,.6)') {
    rr(g, x, y, w, h, 13);
    g.fillStyle = fill;
    g.fill();
    g.strokeStyle = 'rgba(255,255,255,.16)';
    g.lineWidth = 1.5;
    g.stroke();
  }

  bar(g, x, y, w, h, now, max, color, label) {
    rr(g, x, y, w, h, h / 2);
    g.fillStyle = 'rgba(8,10,24,.75)';
    g.fill();
    const v = clamp(now / max, 0, 1) * w;
    if (v > 1) {
      g.save();
      rr(g, x, y, w, h, h / 2);
      g.clip();
      g.fillStyle = color;
      g.fillRect(x, y, v, h);
      g.restore();
    }
    rr(g, x, y, w, h, h / 2);
    g.strokeStyle = '#0A0E20';
    g.lineWidth = 2;
    g.stroke();
    if (label) text(g, label, x + w / 2, y + h / 2 + 1, Math.min(14, h - 3), '#fff', { stroke: 'rgba(10,14,32,.85)' });
  }

  drawRoute(g) {
    const c = this.core;
    const y = 27;
    const gap = Math.min(40, (this.W - 60) / (FLOORS - 1));
    const x0 = this.W / 2 - (gap * (FLOORS - 1)) / 2;
    g.strokeStyle = 'rgba(255,255,255,.22)';
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(x0, y);
    g.lineTo(x0 + gap * (FLOORS - 1), y);
    g.stroke();
    for (let i = 0; i < FLOORS; i++) {
      const boss = FOES[c.route[i]].boss;
      const r = boss ? 13 : 10;
      const x = x0 + i * gap;
      g.beginPath();
      g.arc(x, y, r, 0, 6.283);
      g.fillStyle = i < c.floor ? '#8FD9C6' : i === c.floor ? '#FFD166' : '#39426B';
      g.fill();
      g.strokeStyle = '#0A0E20';
      g.lineWidth = 2;
      g.stroke();
      if (i < c.floor) {
        g.save();
        g.translate(x, y);
        drawPaw(g, 14, INK);
        g.restore();
      } else text(g, String(i + 1), x, y + 1, boss ? 14 : 12.5, i === c.floor ? INK : SOFT);
    }
  }

  drawFoeZone(g) {
    const c = this.core;
    const f = c.foe;
    const [x, y] = this.foeAt;
    const r = this.foeR;
    const beaten = f.hp <= 0;
    const calm = this.ui.calm;
    if (!(beaten && this.lock <= 0 && !this.ending)) {
      g.save();
      const gone = beaten ? clamp(1 - (this.ending ? this.ending / 1.6 : this.lock / 0.95), 0, 1) : 0;
      g.globalAlpha = 1 - gone * 0.95;
      const push = !calm && this.lunge > 0 ? Math.sin((1 - this.lunge / 0.5) * Math.PI) * 26 : 0;
      const shake = !calm && this.ouch > 0 ? Math.sin(this.ouch * 70) * 5 : 0;
      g.translate(x + shake - (this.wide ? push : 0), y + (this.wide ? 0 : push) + gone * 30);
      drawFoe(g, f.key, r * 0.86, beaten || this.ouch > 0 ? 'hurt' : f.asleep ? 'sleep' : 'mad', calm ? 0 : this.clock);
      g.restore();
    }
    if (f.asleep) text(g, 'Zzz', x + r * 0.95, y - r * 0.75 + (calm ? 0 : Math.sin(this.clock * 2) * 4), 20, '#C8B6FF');
    // 名字、体力、困意
    const w = this.wide ? 250 : 236;
    const by = y + r + 12;
    text(g, FOES[f.key].name, x - w / 2, by + 6, 15, PAPER, { align: 'left' });
    g.save();
    g.translate(x + w / 2 - 62, by + 5);
    drawSuit(g, 2, 16, '#C8B6FF');
    g.restore();
    text(g, f.asleep ? '睡着了' : `困 ${f.doze}/${f.dozeMax}`, x + w / 2, by + 6, 13.5, '#C8B6FF', { align: 'right', weight: 700 });
    this.bar(g, x - w / 2, by + 17, w, 18, this.shown.foe, f.max, '#E5605A', `${f.hp} / ${f.max}`);
    if (f.block) this.shield(g, x - w / 2 - 6, by + 26, f.block, '#8FA7C8');
    // 头顶写着下一步
    if (!beaten && c.phase === 'fight') {
      const [line, hot] = this.intentText();
      g.font = '800 15px system-ui';
      const tw = g.measureText(line).width + 30;
      const ty = Math.max(this.wide ? 60 : 56, y - r - 6);
      rr(g, x - tw / 2, ty - 14, tw, 28, 14);
      g.fillStyle = hot ? '#FFD9CF' : '#FFF6E0';
      g.fill();
      g.strokeStyle = '#0A0E20';
      g.lineWidth = 2;
      g.stroke();
      text(g, line, x, ty + 1, 15, hot ? '#A8281A' : INK);
    }
  }

  intentText() {
    const c = this.core;
    const m = c.intent;
    if (m.asleep) return ['睡着了，这回合不动', false];
    const parts = [];
    if (m.atk) parts.push(`打 ${m.atk}${m.times > 1 ? ` × ${m.times}` : ''}`);
    if (m.wind) {
      const list = FOES[c.foe.key].moves;
      const next = list[(c.foe.step + 1) % list.length];
      parts.push(`憋着劲，下回合打 ${Math.round(next.atk * MODES[c.mode].atk) + c.foe.grow + (m.grow || 0)}`);
    }
    if (m.block) parts.push(`挡 ${m.block}`);
    if (m.grow) parts.push(`以后每下 +${m.grow}`);
    if (m.fuzz) parts.push(`塞 ${m.fuzz} 个毛球`);
    return [parts.join('，'), m.atk * m.times > c.block];
  }

  shield(g, x, y, n, color) {
    g.beginPath();
    g.arc(x, y, 15, 0, 6.283);
    g.fillStyle = color;
    g.fill();
    g.strokeStyle = '#0A0E20';
    g.lineWidth = 2.2;
    g.stroke();
    text(g, String(n), x, y + 1, 15, INK, { weight: 900 });
  }

  drawMe(g) {
    const c = this.core;
    const { x, y, w } = this.me;
    const wide = this.wide;
    const h = wide ? 176 : 70;
    this.panel(g, x, y, w, h);
    const low = c.hp <= c.maxHp * 0.3;
    g.save();
    g.translate(x + 34, y + 40);
    drawHead(g, 21, 'punpun', this.lunge > 0 ? 'shock' : c.chain >= 2 ? 'happy' : low ? 'angry' : 'open');
    g.restore();
    const bx = x + 70;
    this.bar(g, bx, y + 12, w - 84, 18, this.shown.hp, c.maxHp, low ? '#E5605A' : '#5DB075', `胆量 ${c.hp} / ${c.maxHp}`);
    if (c.block) this.shield(g, x + 58, y + 55, c.block, '#F6A5A0');
    // 力气
    const ey = y + 50;
    text(g, '力气', bx + 8, ey + 1, 14, SOFT, { align: 'left', weight: 700 });
    for (let i = 0; i < Math.max(3, c.energy); i++) {
      g.save();
      g.translate(bx + 54 + i * 23, ey);
      drawPaw(g, 20, i < c.energy ? '#FFD166' : 'rgba(255,255,255,.18)');
      g.restore();
    }
    // 上一张是什么，接下来能接什么
    const last = c.last;
    const line = last ? `上一张 ${rankName(last)}，${last < 13 ? `接 ${rankName(last)} 或 ${rankName(last + 1)}` : '接 K'}` : '先出一张起头';
    if (wide) {
      text(g, line, x + 18, y + 88, 15, last ? '#9FE3D8' : SOFT, { align: 'left', weight: 700 });
      text(g, c.chain ? `已经接上 ${c.chain} 次，下一张 +${c.chain + 1}` : `牌堆 ${c.draw.length}，弃牌 ${c.disc.length + c.used.length}`, x + 18, y + 112, 14, SOFT, { align: 'left', weight: 600 });
      c.toys.forEach((k, i) => {
        g.save();
        g.translate(x + 34 + i * 40, y + 148);
        drawToy(g, k, 32);
        g.restore();
      });
    } else {
      text(g, line, x + w - 14, ey + 1, 14, last ? '#9FE3D8' : SOFT, { align: 'right', weight: 700 });
      c.toys.forEach((k, i) => {
        g.save();
        g.translate(26, 66 + i * 36);
        drawToy(g, k, 28);
        g.restore();
      });
    }
  }

  // 一张对局里的牌：毛球单独画
  face(g, c, x, y, w, h, opt = {}) {
    if (!isFuzz(c)) return this.card(g, code(c), x, y, w, h, opt);
    const img = this.art('fuzz', w, h, (q) => {
      rr(q, -w / 2 + 1, -h / 2 + 1, w - 2, h - 2, w / 8);
      q.fillStyle = '#CFC8BC';
      q.fill();
      q.strokeStyle = INK;
      q.lineWidth = 1.8;
      q.stroke();
      q.strokeStyle = '#8A7F70';
      q.lineWidth = 2;
      for (let i = 0; i < 16; i++) {
        q.beginPath();
        q.arc(Math.cos(i * 2.4) * w * 0.09, h * 0.1 + Math.sin(i * 1.7) * w * 0.09, w * (0.12 + (i % 4) * 0.04), i, i + 2.4);
        q.stroke();
      }
      text(q, '毛球', -w * 0.18, -h * 0.34, 14, '#5F574B');
    });
    g.save();
    if (opt.lift) {
      rr(g, x + opt.lift * 0.5, y + opt.lift, w, h, w / 8);
      g.fillStyle = 'rgba(10,14,32,.35)';
      g.fill();
    }
    g.drawImage(img, x - 2, y - 2, w + 4, h + 4);
    if (opt.dim) {
      rr(g, x + 1, y + 1, w - 2, h - 2, w / 8);
      g.fillStyle = 'rgba(24,32,28,.34)';
      g.fill();
    }
    g.restore();
  }

  drawHand(g) {
    const c = this.core;
    const { step, x0 } = this.slots();
    const pulse = this.ui.calm ? 1 : 0.72 + Math.sin(this.clock * 5) * 0.28;
    c.hand.forEach((q, i) => {
      const v = c.look(q);
      const on = this.sel === q.id;
      const lift = on ? (this.grab?.up ? 60 : 24) : this.hover === i ? 12 : v.link ? 7 : 0;
      const p = this.glide.to(`h${q.id}`, x0 + i * step, this.handY - lift, this.dt, { from: [this.W + 10, this.handY + 20], calm: this.ui.calm, speed: 17 });
      this.face(g, q, p.x, p.y, this.cw, this.ch, { fan: true, dim: !v.ok, lift: 3, glow: on ? '#F5A623' : v.link ? `rgba(110,240,205,${pulse})` : '' });
    });
    for (const f of this.flies) {
      const k = f.t * f.t * (3 - 2 * f.t);
      const [tx, ty] = f.c.s === 0 || f.c.s === 2 ? [this.foeAt[0] - this.cw / 2, this.foeAt[1] - this.ch / 2] : [this.me.x + 10, this.me.y];
      g.save();
      g.globalAlpha = 1 - k * 0.7;
      const s = 1 - k * 0.45;
      g.translate(f.x + (tx - f.x) * k + this.cw / 2, f.y + (ty - f.y) * k + this.ch / 2);
      g.scale(s, s);
      this.face(g, f.c, -this.cw / 2, -this.ch / 2, this.cw, this.ch);
      g.restore();
    }
  }

  drawNote(g) {
    if (!this.note) return;
    const max = this.W - 26;
    g.font = '700 14.5px system-ui';
    const full = g.measureText(this.note).width;
    const two = full > max - 26;
    const w = two ? max : full + 32;
    const h = two ? 46 : 28;
    // 放在手牌上方，不挡住升起来的牌
    const y = this.handY - 29 - h;
    rr(g, this.W / 2 - w / 2, y, w, h, 14);
    g.fillStyle = 'rgba(10,14,32,.93)';
    g.fill();
    g.strokeStyle = 'rgba(255,255,255,.2)';
    g.lineWidth = 1.4;
    g.stroke();
    if (two) wrapText(g, this.note, this.W / 2 - w / 2 + 14, y + 13, w - 26, 14.5, '#FFF6D6', { weight: 700, line: 1.38 });
    else text(g, this.note, this.W / 2, y + h / 2 + 1, 14.5, '#FFF6D6', { weight: 700 });
  }

  // 牌组里各个点数有几张：攒连接时最用得上的一张图
  drawSpread(g, x, y, w, h) {
    const c = this.core;
    this.panel(g, x, y, w, h);
    text(g, '你的牌组，按点数排', x + 14, y + 16, 13.5, SOFT, { align: 'left', weight: 700 });
    const cell = (w - 24) / 13;
    for (let r = 1; r <= 13; r++) {
      const cx = x + 12 + (r - 0.5) * cell;
      text(g, rankName(r), cx, y + h - 13, 14, PAPER, { weight: 700 });
      const list = c.deck.filter((q) => q.r === r);
      const gap = Math.min(16.5, (h - 62) / Math.max(1, list.length - 1));
      list.forEach((q, i) => {
        g.save();
        g.translate(cx, y + h - 32 - i * gap);
        g.beginPath();
        g.arc(0, 0, 8, 0, 6.283);
        g.fillStyle = '#FFFDF7';
        g.fill();
        drawSuit(g, q.s, 11);
        g.restore();
      });
    }
  }

  // 两关之间的几页：竖桌很高时往下挪一点，别全挤在上面
  get top() {
    return 72 + (this.wide ? 0 : Math.max(0, this.H - 590) * 0.42);
  }

  title(g, main, sub, y = this.top) {
    text(g, main, this.W / 2, y, 22, PAPER, { weight: 900 });
    if (sub) text(g, sub, this.W / 2, y + 27, 14.5, SOFT, { weight: 600 });
  }

  tap(x, y, w, h, fn, say) {
    this.zone(x, y, w, h, {
      say,
      fn: () => {
        fn();
        this.cursor = -1;
      },
    });
  }

  drawCardPick(g) {
    const c = this.core;
    const { W, H, wide } = this;
    this.title(g, '挑一张放进牌组', `守过了 ${c.floor} 关，点数挨着的牌多，更容易接上`);
    const w = wide ? 96 : 104;
    const h = Math.round(w * 1.4);
    const gap = wide ? 34 : 24;
    const side = wide && W >= 740; // 横桌够宽时，牌组分布放在右边
    const mid = side ? W * 0.29 : W / 2;
    const x0 = mid - (w * 3 + gap * 2) / 2;
    const y = this.top + 50;
    const what = ['打对手', '织毛线墙', '催眠，抽 1', '回胆量'];
    c.offer.cards.forEach((q, i) => {
      const x = x0 + i * (w + gap);
      this.card(g, code(q), x, y, w, h, { lift: 5 });
      const v = [q.r === 11 ? 5 : q.r === 12 ? 6 : q.r === 13 ? 12 : q.r][0];
      text(g, `${SUITS[q.s].name} ${rankName(q.r)}`, x + w / 2, y + h + 20, 15.5, PAPER);
      text(g, `${what[q.s]} ${q.s === 2 ? '' : q.s === 3 ? Math.ceil(v / 2) : v}`.trim(), x + w / 2, y + h + 41, 14, SOFT, { weight: 600 });
      const more = { 11: '接谁都行，抽 1', 12: '力气 +1', 13: '分量重，费 2' }[q.r];
      if (more) text(g, more, x + w / 2, y + h + 60, 13, '#FFD670', { weight: 700 });
      this.tap(x - 8, y - 6, w + 16, h + 72, () => this.choice(() => c.takeCard(i)), `${SUITS[q.s].name} ${rankName(q.r)}`);
    });
    const by = y + h + 78;
    const bw = Math.min(280, W - 60);
    this.button(g, '都不要，歇口气，胆量 +4', mid - bw / 2, by, bw, 42);
    this.tap(mid - bw / 2, by, bw, 42, () => this.choice(() => c.takeCard(-1)), '都不要，胆量加 4');
    const sy = by + 56;
    if (side) this.drawSpread(g, W * 0.56, y, W * 0.42, 210);
    else if (H - sy > 100) this.drawSpread(g, 14, sy, W - 28, Math.min(170, H - sy - 14));
  }

  drawToyPick(g) {
    const c = this.core;
    this.title(g, '翻玩具箱，挑一件带上', '带上以后一直有用');
    const w = Math.min(400, this.W - 32);
    const h = 82;
    const x = (this.W - w) / 2;
    c.offer.toys.forEach((k, i) => {
      const y = this.top + 54 + i * (h + 16);
      this.button(g, '', x, y, w, h);
      g.save();
      g.translate(x + 44, y + h / 2);
      drawToy(g, k, 52);
      g.restore();
      const dark = isDark();
      text(g, TOYS[k].name, x + 88, y + 24, 17, dark ? '#EFE8D8' : INK, { align: 'left' });
      wrapText(g, TOYS[k].text, x + 88, y + 47, w - 104, 14, dark ? '#A9B5AC' : '#5A6256', { line: 1.35 });
      this.tap(x, y, w, h, () => this.choice(() => c.takeToy(k)), `${TOYS[k].name}，${TOYS[k].text}`);
    });
  }

  drawRest(g) {
    const c = this.core;
    const { W, H } = this;
    this.title(g, '歇歇脚，做一件事', `下一个是${FOES[c.route[c.floor]].name}`);
    const w = Math.min(400, W - 32);
    const x = (W - w) / 2;
    const heal = Math.min(c.maxHp - c.hp, Math.round(c.maxHp * 0.3));
    const list = [
      ['打个盹', heal ? `胆量回 ${heal} 点` : '胆量已经是满的', () => this.choice(() => c.nap()), !!c.offer.combs],
      ['梳梳毛', '把牌的点数改大或改小 1，可以改两次', () => this.openPick('comb'), false],
      ['断舍离', c.deck.length > 6 ? '扔掉一张不顺手的牌' : '牌已经很少了', () => this.openPick('toss'), !!c.offer.combs || c.deck.length <= 6],
    ];
    list.forEach(([name, sub, fn, off], i) => {
      const y = this.top + 50 + i * 74;
      this.button(g, name, x, y, w, 60, { sub, off, size: 17 });
      if (!off) this.tap(x, y, w, 60, fn, `${name}，${sub}`);
    });
    const sy = this.top + 50 + 3 * 74 + 6;
    if (H - sy > 100) this.drawSpread(g, 14, sy, W - 28, Math.min(170, H - sy - 14));
  }

  openPick(view) {
    play('click');
    this.view = view;
    this.pick = null;
    this.cursor = -1;
  }

  choice(fn) {
    fn();
    if (this.core.phase === 'rest' && this.view === 'comb') return; // 还能再梳一次
    this.toScene();
  }

  // 摊开整副牌：看牌组、梳毛、断舍离都用它
  drawDeck(g) {
    const c = this.core;
    const { W, H, wide } = this;
    g.fillStyle = 'rgba(18,22,46,.95)';
    g.fillRect(0, 0, W, H);
    const v = this.view;
    const left = 2 - (c.offer?.combs || 0);
    this.title(g, { deck: '你的牌组', comb: '梳哪一张？', toss: '扔掉哪一张？' }[v], v === 'comb' ? `点一张牌，再选加 1 或减 1，还能改 ${left} 次` : v === 'toss' ? '扔掉以后，这一晚都不会再抽到' : `一共 ${c.deck.length} 张`, 34);
    const list = c.deck.slice().sort((a, b) => a.r - b.r || a.s - b.s);
    const cols = wide ? 11 : 7;
    const w = wide ? 52 : 50;
    const h = Math.round(w * 1.4);
    const gap = wide ? 9 : 7;
    const x0 = (W - cols * w - (cols - 1) * gap) / 2;
    const rows = Math.ceil(list.length / cols);
    const foot = v === 'deck' ? (c.toys.length ? 62 + Math.ceil(c.toys.length / (wide ? 2 : 1)) * 24 : 62) : 122;
    const lineH = Math.min(h + 9, (H - 84 - foot - h) / Math.max(1, rows - 1));
    list.forEach((q, i) => {
      const x = x0 + (i % cols) * (w + gap);
      const y = 84 + Math.floor(i / cols) * lineH;
      this.card(g, code(q), x, y, w, h, { glow: this.pick === q.id ? '#F5A623' : '' });
      if (v !== 'deck') {
        this.tap(x - gap / 2, y, w + gap, lineH > h ? h : lineH, () => {
          this.pick = q.id;
          play('move');
        }, `${SUITS[q.s].name} ${rankName(q.r)}`);
      }
    });
    const chosen = c.deck.find((q) => q.id === this.pick);
    const bw = (Math.min(420, W - 32) - 12) / 2;
    const bx = W / 2 - bw - 6;
    const by = H - 112;
    if (v === 'comb') {
      const ok = (d) => chosen && chosen.r + d >= 1 && chosen.r + d <= 13;
      for (const [k, d] of [[0, -1], [1, 1]]) {
        const lab = ok(d) ? `${rankName(chosen.r)} 改成 ${rankName(chosen.r + d)}` : d > 0 ? '点数 +1' : '点数 -1';
        this.button(g, lab, bx + k * (bw + 12), by, bw, 44, { main: true, off: !ok(d) });
        if (ok(d)) this.tap(bx + k * (bw + 12), by, bw, 44, () => this.choice(() => c.comb(chosen.id, d)), lab);
      }
    } else if (v === 'toss') {
      this.button(g, chosen ? `扔掉${SUITS[chosen.s].name} ${rankName(chosen.r)}` : '先点一张牌', bx, by, bw * 2 + 12, 44, { main: true, off: !chosen });
      if (chosen) this.tap(bx, by, bw * 2 + 12, 44, () => this.choice(() => c.toss(chosen.id)), '扔掉');
    } else {
      c.toys.forEach((k, i) => {
        const x = wide ? 30 + (i % 2) * (W / 2 - 20) : 26;
        const y = H - 62 - (Math.ceil(c.toys.length / (wide ? 2 : 1)) - Math.floor(i / (wide ? 2 : 1))) * 24 + 6;
        g.save();
        g.translate(x, y);
        drawToy(g, k, 20);
        g.restore();
        text(g, `${TOYS[k].name}：${TOYS[k].text}`, x + 18, y + 1, 13, SOFT, { align: 'left', weight: 600 });
      });
    }
    const half = v === 'comb' && c.offer.combs;
    this.button(g, half ? '就改这些，去下一关' : v === 'deck' ? '收起来' : '再想想', bx, H - 56, bw * 2 + 12, 40);
    this.tap(bx, H - 56, bw * 2 + 12, 40, () => {
      play('click');
      if (half) this.choice(() => c.leave());
      else this.back();
    }, '返回');
  }

  draw() {
    if (!this.k) return;
    const g = this.openFrame();
    if (this.view) this.drawDeck(g);
    else {
      this.drawRoute(g);
      if (this.scene === 'fight') {
        this.drawFoeZone(g);
        this.drawMe(g);
        this.drawNote(g);
        this.drawHand(g);
      } else {
        g.fillStyle = 'rgba(18,22,46,.86)';
        g.fillRect(0, 46, this.W, this.H - 46);
        if (this.scene === 'card' && this.core.offer?.cards) this.drawCardPick(g);
        else if (this.scene === 'toy' && this.core.offer?.toys) this.drawToyPick(g);
        else if (this.scene === 'rest') this.drawRest(g);
      }
    }
    if (this.cursor >= 0) {
      const z = this.zones.filter((q) => q.fn)[this.cursor];
      if (z) {
        rr(g, z.x - 3, z.y - 3, z.w + 6, z.h + 6, 12);
        g.strokeStyle = '#9FE3D8';
        g.lineWidth = 4;
        g.stroke();
      }
    }
    this.fx.draw(g, 10, this.W - 10);
    this.dt = 0;
  }
}

