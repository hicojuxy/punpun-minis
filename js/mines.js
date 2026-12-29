// 胖胖扫雷：画面和操作。规则在 mines-core.js
import { Mines, LEVELS } from './mines-core.js';
import { INK, drawFish, drawHead, drawPaw, rr, sprite, text } from './art.js';
import { play, buzz } from './audio.js';
import { store } from './store.js';
import { isDark } from './theme.js';
import { earn } from './stickers.js';
import { clamp, clock, dayKey } from './util.js';
import { canvasPoint } from './touch.js';
import { Fx } from './fx.js';

const NUM = ['', '#2F6FB3', '#2E7D52', '#C23B34', '#5B3F9E', '#9A4A14', '#137C84', '#1E2A24', '#6A6F68'];
const NUM_DARK = ['', '#6CB4F5', '#68CE8E', '#F27972', '#B79AF7', '#EA9E5E', '#56D0D8', '#E5DFD2', '#9AA59B'];
const HINTS = 3;

export class MinesGame {
  constructor({ canvas, ui }) {
    this.canvas = canvas;
    this.ui = ui;
    this.fx = new Fx();
    this.cache = new Map();
    this.level = 'small';
    this.core = new Mines(8, 10, 10);
    this.zoom = 1;
    this.pop = new Map();
    this.cur = -1;
    this.tool = 'open';
    this.t = 0;
    this.awake = 0;
    this.demo = true;
    this.bindTouch();
  }

  get intro() {
    const d = store.get('mines.save');
    const saved = d && LEVELS[d.level] && (d.level !== 'daily' || d.day === dayKey()) && Mines.restore(d);
    return {
      title: '胖胖扫雷',
      lead: '被窝里藏着好多只睡着的胖胖。数字告诉你旁边藏了几只，别把他们踩醒。',
      modes: Object.entries(LEVELS).map(([id, m]) => {
        const b = store.best(id === 'daily' ? `mines.daily.${dayKey()}` : `mines.${id}`);
        return { id, ...m, best: b ? clock(b, true) : 0 };
      }),
      resume: saved && { label: `接着上次（${LEVELS[d.level].name}，${clock(saved.time)}）`, go: () => this.start(d.level, saved) },
      help: [
        ['翻开', '首点和周围一圈都安全。翻完所有安全格就赢，鱼干不用放满。'],
        ['放鱼干', '觉得底下有胖胖，就长按放一条鱼干，或者点下面的按钮换成放鱼干。电脑上用右键。'],
        ['缩放', '除了小窝，都可以用加减键调大小。棋盘超出屏幕时，拖动查看其他格子。'],
        ['加难的两张', '阁楼和整栋楼同样不用猜，不过常常要把旁边两个数字对着比，才知道哪格安全。'],
        ['点数字', '旁边的鱼干数对上了，点数字能一次翻开其余的。'],
        ['闻一闻', `胖胖的鼻子帮你找一格安全的，每局 ${HINTS} 次。用过的那局不记最快用时。`],
        ['键盘', '方向键移动，空格翻开，F 放鱼干，H 闻一闻，P 暂停。'],
      ],
    };
  }

  hud = () => [['cats', '还藏着'], ['time', '用时'], ['best', '最快']];

  get pads() {
    const list = [
      { id: 'tool', label: '翻开', icon: 'open', main: true },
      { id: 'hint', label: `闻一闻 ${HINTS}`, icon: 'nose' },
    ];
    if (this.level !== 'small') list.push({ id: 'out', label: '缩小', icon: 'minus' }, { id: 'in', label: '放大', icon: 'plus' });
    return list;
  }

  start(level, saved) {
    this.cancelTouch();
    this.demo = false;
    this.level = level;
    const L = LEVELS[level];
    this.day = dayKey();
    if (saved) this.core = saved;
    else if (level === 'daily') this.core = Mines.daily(this.day);
    else {
      // 大图在宽屏上横过来放
      const wide = L.w >= 16 && this.aw > this.ah;
      this.core = new Mines(wide ? L.h : L.w, wide ? L.w : L.h, L.cats, Math.random, L.brain);
    }
    if (!saved) store.del('mines.save');
    this.zoom = 1;
    this.tool = 'open';
    this.pop.clear();
    this.fx.clear();
    this.cur = -1;
    this.awake = 0;
    this.ending = 0;
    this.ui.hud(this.hud());
    this.ui.pads(this.pads);
    this.fitCells(false);
    if (level === 'daily' && !saved) {
      const mid = Math.floor(this.core.h / 2) * this.core.w + Math.floor(this.core.w / 2);
      this.animate(mid, [...this.core.open.keys()].filter((i) => this.core.open[i]));
      this.keepSoon = true;
    }
    this.refresh();
  }

  pause() {
    this.cancelTouch();
    this.keep();
  }

  keep() {
    if (this.demo) return;
    const s = this.core.save();
    if (s) store.set('mines.save', { ...s, level: this.level, day: this.day });
  }

  layout(aw, ah, dpr) {
    Object.assign(this, { aw, ah, dpr });
    this.fitCells();
  }

  fitCells(preserve = true) {
    const c = this.core;
    if (!this.aw) return;
    const fit = Math.min((this.aw - 12) / c.w, (this.ah - 12) / c.h);
    this.cancelTouch();
    const anchor = preserve && this.cell ? this.ui.boardCenter() : null;
    const big = LEVELS[this.level].w >= 16;
    // 电脑优先显示整张图，触屏保留易点的默认格宽，缩小后可以看全局。
    const touch = globalThis.matchMedia?.('(pointer: coarse)').matches;
    const base = Math.max(fit, big ? (touch ? 32 : 20) : 24);
    this.minZoom = Math.min(1, Math.max(big ? 12 : 16, fit) / base);
    this.maxZoom = Math.max(1, 58 / base);
    this.zoom = clamp(this.zoom, this.minZoom, this.maxZoom);
    this.cell = Math.min(58, Math.floor(base * this.zoom + 1e-6));
    const w = c.w * this.cell + 12;
    const h = c.h * this.cell + 12;
    this.canvas.style.width = `${w}px`;
    this.canvas.style.height = `${h}px`;
    this.canvas.width = Math.round(w * this.dpr);
    this.canvas.height = Math.round(h * this.dpr);
    this.ui.scrolls(w > this.aw + 1 || h > this.ah + 1, anchor);
    this.syncPads();
    this.cache.clear();
    this.dirty = true;
  }

  act(id, down = true) {
    if (!down) return;
    if (id === 'tool') {
      this.tool = this.tool === 'open' ? 'flag' : 'open';
      play('click');
      this.syncPads();
    }
    if (id === 'hint') this.hint();
    if (id === 'in' || id === 'out') {
      this.zoom = clamp(this.zoom * (id === 'in' ? 1.2 : 1 / 1.2), this.minZoom, this.maxZoom);
      this.fitCells();
    }
  }

  syncPads() {
    const flag = this.tool === 'flag';
    this.ui.pad('tool', { label: flag ? '放鱼干' : '翻开', icon: flag ? 'fish' : 'open', on: flag });
    this.ui.pad('in', { off: this.zoom >= this.maxZoom });
    this.ui.pad('out', { off: this.zoom <= this.minZoom });
    const left = HINTS - this.core.hints;
    this.ui.pad('hint', { label: `闻一闻 ${left}`, off: left <= 0 });
  }

  key(code, down) {
    const c = this.core;
    const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[code];
    if (!step && !['Space', 'Enter', 'KeyF', 'KeyH'].includes(code)) return false;
    if (!down) return true;
    if (code === 'KeyH') this.hint();
    else if (this.cur < 0) this.cur = Math.floor(c.h / 2) * c.w + Math.floor(c.w / 2);
    else if (step) {
      const x = clamp((this.cur % c.w) + step[0], 0, c.w - 1);
      const y = clamp(Math.floor(this.cur / c.w) + step[1], 0, c.h - 1);
      this.cur = y * c.w + x;
    } else if (code === 'KeyF') this.flag(this.cur);
    else this.tap(this.cur, false);
    if (this.cur >= 0) {
      const i = this.cur;
      this.ui.say(`第 ${Math.floor(i / c.w) + 1} 行第 ${(i % c.w) + 1} 格，${c.open[i] ? (c.num[i] ? `旁边有 ${c.num[i]} 只` : '空的') : c.flag[i] ? '放了鱼干' : '还没翻'}`);
      this.ui.reveal(6 + (i % c.w) * this.cell, 6 + Math.floor(i / c.w) * this.cell, this.cell);
    }
    this.dirty = true;
    return true;
  }

  bindTouch() {
    const at = (e) => {
      const [px, py] = canvasPoint(this.canvas, e, this.core.w * this.cell + 12, this.core.h * this.cell + 12);
      const x = Math.floor((px - 6) / this.cell);
      const y = Math.floor((py - 6) / this.cell);
      return x < 0 || y < 0 || x >= this.core.w || y >= this.core.h ? -1 : y * this.core.w + x;
    };
    let p = null;
    const drop = () => {
      if (p) clearTimeout(p.timer);
      p = null;
      this.press = -1;
      this.dirty = true;
    };
    this.cancelTouch = drop;
    this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    this.canvas.addEventListener('pointerdown', (e) => {
      drop();
      if (!this.ui.running() || e.isPrimary === false) return;
      const i = at(e);
      if (i < 0) return;
      this.cur = -1;
      if (e.button === 2) {
        this.flag(i);
        return;
      }
      if (e.button) return;
      try { this.canvas.setPointerCapture(e.pointerId); } catch (_) {}
      p = { i, x: e.clientX, y: e.clientY, id: e.pointerId };
      // 长按做另一件事：平时是放鱼干，切到放鱼干时是翻开
      p.timer = setTimeout(() => {
        drop();
        if (!this.ui.running() || this.core.open[i]) return;
        if (this.tool === 'open') this.flag(i);
        else this.tap(i, false);
        buzz(18);
      }, 360);
      this.press = i;
      this.dirty = true;
    });
    this.canvas.addEventListener('pointermove', (e) => {
      if (p && p.id === e.pointerId && Math.hypot(e.clientX - p.x, e.clientY - p.y) > 9) drop();
    });
    this.canvas.addEventListener('pointerup', (e) => {
      if (!p || p.id !== e.pointerId) return;
      const { i, x, y } = p;
      drop();
      if (this.ui.running() && at(e) === i && Math.hypot(e.clientX - x, e.clientY - y) <= 9) {
        this.tap(i, this.tool === 'flag');
      }
    });
    this.canvas.addEventListener('pointercancel', drop);
    this.canvas.addEventListener('lostpointercapture', drop);
  }

  tap(i, flagging) {
    const c = this.core;
    if (c.state === 'won' || c.state === 'lost') return;
    if (c.open[i]) {
      this.opened(i, c.chord(i));
      return;
    }
    if (flagging) {
      this.flag(i);
      return;
    }
    if (c.flag[i]) return;
    this.opened(i, c.reveal(i));
  }

  flag(i) {
    const c = this.core;
    if (!c.toggleFlag(i)) return;
    play(c.flag[i] ? 'flag' : 'unflag');
    this.pop.set(i, { t: 0, dur: 0.2 });
    this.keepSoon = true;
    this.dirty = true;
  }

  hint() {
    const c = this.core;
    if (c.state === 'ready') {
      this.ui.say('先随便翻一格，第一下一定安全');
      this.fx.word('先翻一格，第一下一定安全', (c.w * this.cell) / 2, 60, { size: 17, life: 1.6 });
      return;
    }
    if (c.state !== 'playing' || c.hints >= HINTS) return;
    const before = c.open.slice();
    const i = c.hint();
    if (i < 0) return;
    const [x, y] = this.mid(i);
    this.ui.reveal(x - this.cell / 2, y - this.cell / 2, this.cell);
    this.fx.burst(x, y, '#FFD670', 12, 130);
    this.opened(i, [...c.open.keys()].filter((j) => c.open[j] && !before[j]));
    this.syncPads();
  }

  mid(i) {
    return [6 + ((i % this.core.w) + 0.5) * this.cell, 6 + (Math.floor(i / this.core.w) + 0.5) * this.cell];
  }

  animate(from, list) {
    const [fx, fy] = this.mid(from);
    for (const j of list) {
      const [x, y] = this.mid(j);
      this.pop.set(j, { t: -Math.min(0.45, Math.hypot(x - fx, y - fy) / this.cell / 26), dur: 0.2 });
    }
  }

  opened(i, list) {
    const c = this.core;
    if (!list.length) return;
    this.dirty = true;
    this.animate(i, list);
    if (c.state === 'lost') {
      const [x, y] = this.mid(c.woke);
      play('woken');
      buzz([50, 40, 80]);
      this.fx.shake = 0.9;
      this.fx.word('喵！！', x, y - this.cell, { size: 34, color: '#FF9C8A', life: 1.5 });
      this.awake = 0.001;
      this.ending = 1.7;
      this.ui.say('把胖胖踩醒了');
    } else if (c.state === 'won') {
      this.refresh();
      play('win');
      this.ending = 1.5;
      for (let k = 0; k < c.size; k++) if (c.cat[k] && k % 3 === 0) this.fx.burst(...this.mid(k), ['#FFD670', '#FFA9A3', '#8FD9C6'], 5, 150);
      this.ui.say('全部翻完，一只都没醒');
    } else {
      play(list.length > 3 ? 'spread' : 'open', list.length);
      this.keepSoon = true;
    }
  }

  frame(dt, running) {
    const c = this.core;
    this.t += dt;
    if (running && c.state === 'playing') c.time += dt;
    this.fx.tick(dt);
    for (const [i, a] of this.pop) if ((a.t += dt) >= a.dur) this.pop.delete(i);
    if (this.awake) this.awake += dt;
    if (this.keepSoon) {
      this.keepSoon = false;
      this.keep();
    }
    if (this.ending > 0 && (this.ending -= dt) <= 0) this.finish();
    if (running) this.refresh();
    const live = this.pop.size || this.awake || this.fx.bits.length || this.fx.words.length || this.fx.shake > 0;
    if (live || this.dirty || this.wasLive) this.draw();
    this.wasLive = live;
    this.dirty = false;
  }

  get bestKey() {
    return this.level === 'daily' ? `mines.daily.${this.day}` : `mines.${this.level}`;
  }

  refresh() {
    const c = this.core;
    this.ui.set('cats', c.cats - c.flags);
    this.ui.set('time', clock(c.time));
    const b = store.best(this.bestKey);
    this.ui.set('best', b ? clock(b, true) : '还没有');
  }

  finish() {
    const c = this.core;
    const won = c.state === 'won';
    store.del('mines.save');
    const fresh = won && !c.hints && store.record(this.bestKey, Math.round(c.time * 100) / 100, true);
    const field = { small: 'winSmall', mid: 'winMid', big: 'winBig' }[this.level];
    const got = won ? earn(field ? { add: { [field]: 1 } } : this.level === 'daily' ? { daily: this.day } : {}) : [];
    const shut = c.size - c.cats - c.open.reduce((a, b) => a + b, 0);
    this.ui.result({
      title: won ? '一只都没醒！' : '胖胖醒了，很不高兴',
      record: fresh,
      win: won,
      rows: [['用时', clock(c.time, true)], won ? ['闻一闻', `${c.hints} 次`] : ['还差', `${shut} 格`], ['胖胖', `${c.cats} 只`]],
      stickers: got,
      again: () => this.start(this.level),
    });
  }

  pic(key, paint) {
    if (!this.cache.has(key)) this.cache.set(key, sprite(this.cell, this.cell, this.dpr, paint));
    return this.cache.get(key);
  }

  // 没翻开的一格是鼓鼓的小被子，两种花色交替（夜间为柔和暗莓果绒被，久看不晃眼）
  quilt(g, odd, down) {
    const s = this.cell;
    const h = s / 2 - 1;
    const dark = isDark();
    rr(g, -h, -h, h * 2, h * 2, s * 0.2);
    g.fillStyle = dark ? (odd ? '#5b3a3b' : '#684344') : (odd ? '#F4B7B0' : '#F9CFC6');
    g.fill();
    g.save();
    g.clip();
    g.fillStyle = dark ? (odd ? '#452b2c' : '#513334') : (odd ? '#DB8F88' : '#E5A79E');
    g.fillRect(-h, h - s * 0.1, h * 2, s * 0.1);
    if (!down) {
      g.fillStyle = dark ? 'rgba(255,245,235,.12)' : 'rgba(255,255,255,.45)';
      g.fillRect(-h, -h, h * 2, s * 0.09);
    }
    // 小碎花
    g.fillStyle = dark ? 'rgba(242,233,220,.56)' : 'rgba(255,253,247,.85)';
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * 6.283;
      g.beginPath();
      g.arc(Math.cos(a) * s * 0.085, Math.sin(a) * s * 0.085, s * 0.055, 0, 6.283);
      g.fill();
    }
    g.fillStyle = dark ? '#d89e3c' : '#F2B544';
    g.beginPath();
    g.arc(0, 0, s * 0.045, 0, 6.283);
    g.fill();
    if (down) {
      g.fillStyle = dark ? 'rgba(0,0,0,.28)' : 'rgba(120,40,40,.18)';
      g.fillRect(-h, -h, h * 2, h * 2);
    }
    g.restore();
    rr(g, -h, -h, h * 2, h * 2, s * 0.2);
    g.strokeStyle = dark ? '#261515' : '#8C4A44';
    g.lineWidth = Math.max(1.2, s * 0.045);
    g.stroke();
  }

  draw() {
    if (!this.aw) return;
    const g = this.canvas.getContext('2d');
    const c = this.core;
    const s = this.cell;
    const dark = isDark();
    const numPalette = dark ? NUM_DARK : NUM;
    const [sx, sy] = this.fx.offset(this.ui.calm);
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    g.fillStyle = dark ? '#1a221f' : '#FFFDF6';
    g.fillRect(0, 0, c.w * s + 12, c.h * s + 12);
    g.translate(sx, sy);
    g.strokeStyle = dark ? 'rgba(230,223,210,.09)' : 'rgba(90,70,50,.17)';
    g.lineWidth = 1;
    g.beginPath();
    for (let x = 0; x <= c.w; x++) {
      g.moveTo(6 + x * s, 6);
      g.lineTo(6 + x * s, 6 + c.h * s);
    }
    for (let y = 0; y <= c.h; y++) {
      g.moveTo(6, 6 + y * s);
      g.lineTo(6 + c.w * s, 6 + y * s);
    }
    g.stroke();
    for (let i = 0; i < c.size; i++) {
      const x = i % c.w;
      const y = (i / c.w) | 0;
      const px = 6 + x * s;
      const py = 6 + y * s;
      const odd = (x + y) % 2;
      const a = this.pop.get(i);
      const p = a ? clamp(a.t / a.dur, 0, 1) : 1;
      // 醒来的顺序从踩到的那只往外传
      const seen = this.awake && c.cat[i] && !c.flag[i] && this.awake > (i === c.woke ? 0 : 0.25 + Math.hypot(x - (c.woke % c.w), y - Math.floor(c.woke / c.w)) * 0.05);
      if (seen) {
        if (i === c.woke) {
          g.fillStyle = dark ? '#7d3632' : '#F2A29A';
          g.fillRect(px + 1, py + 1, s - 2, s - 2);
        }
        g.drawImage(this.pic(i === c.woke ? 'mad' : 'up', (q) => {
          q.translate(0, s * 0.06);
          drawHead(q, s * 0.36, 'punpun', i === c.woke ? 'angry' : 'open');
        }), px, py, s, s);
        continue;
      }
      const shown = c.open[i] && !(a && a.t < 0);
      if (shown) {
        if (c.num[i]) g.drawImage(this.pic(`n${c.num[i]}`, (q) => text(q, String(c.num[i]), 0, s * 0.04, s * 0.62, numPalette[c.num[i]], { weight: 900 })), px, py, s, s);
        if (p < 1) {
          // 被子往上掀走
          g.globalAlpha = 1 - p;
          g.drawImage(this.pic(`q${odd}`, (q) => this.quilt(q, odd)), px, py - p * s * 0.5, s, s * (1 - p * 0.4));
          g.globalAlpha = 1;
        }
        continue;
      }
      const down = this.press === i && !c.flag[i] && c.state !== 'lost' && c.state !== 'won';
      g.drawImage(this.pic(`q${odd}${down ? 'd' : ''}`, (q) => this.quilt(q, odd, down)), px, py, s, s);
      if (c.state === 'won' && c.cat[i]) {
        g.drawImage(this.pic('zz', (q) => {
          q.translate(0, s * 0.06);
          drawHead(q, s * 0.36, 'punpun', 'sleep');
        }), px, py, s, s);
      } else if (c.flag[i]) {
        const z = p < 1 ? 0.5 + p * 0.5 + Math.sin(p * Math.PI) * 0.25 : 1;
        const wrong = this.awake > 0.3 && !c.cat[i];
        g.save();
        g.translate(px + s / 2, py + s / 2);
        g.scale(z, z);
        g.drawImage(this.pic(wrong ? 'bad' : 'fish', (q) => {
          rr(q, -s * 0.4, -s * 0.34, s * 0.8, s * 0.68, s * 0.18);
          q.fillStyle = dark ? '#26322d' : '#FFFDF6';
          q.fill();
          drawFish(q, s * 0.52);
          if (wrong) {
            q.strokeStyle = dark ? '#F27972' : '#C23B34';
            q.lineWidth = s * 0.1;
            q.lineCap = 'round';
            q.beginPath();
            q.moveTo(-s * 0.26, -s * 0.24);
            q.lineTo(s * 0.26, s * 0.24);
            q.moveTo(s * 0.26, -s * 0.24);
            q.lineTo(-s * 0.26, s * 0.24);
            q.stroke();
          }
        }), -s / 2, -s / 2, s, s);
        g.restore();
      }
    }
    if (c.state === 'ready' && !this.demo) {
      // 还没开始：在中间放个爪印
      g.save();
      g.translate(...this.mid(Math.floor(c.h / 2) * c.w + Math.floor(c.w / 2)));
      drawPaw(g, s * 0.8, dark ? 'rgba(230,223,210,.42)' : 'rgba(30,42,36,.55)');
      g.restore();
    }
    if (this.cur >= 0) {
      const [x, y] = this.mid(this.cur);
      rr(g, x - s / 2, y - s / 2, s, s, s * 0.2);
      g.strokeStyle = INK;
      g.lineWidth = 4;
      g.stroke();
      g.strokeStyle = '#FFD670';
      g.lineWidth = 2;
      g.stroke();
    }
    this.fx.draw(g, 6, 6 + c.w * s);
  }
}
