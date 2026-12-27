// 胖胖切西瓜：画面、手势和声音。规则在 slice-core.js
import { Slice, MODES, FRUITS, H, GOLD_HITS } from './slice-core.js';
import { INK, drawFlesh, drawFruit, drawHead, rr, sprite, text } from './art.js';
import { play, buzz } from './audio.js';
import { store } from './store.js';
import { isDark } from './theme.js';
import { earn } from './stickers.js';
import { clamp } from './util.js';
import { canvasPoint } from './touch.js';
import { Fx } from './fx.js';

const TRAIL = 0.13;

export class SliceGame {
  constructor({ canvas, ui }) {
    this.canvas = canvas;
    this.ui = ui;
    this.fx = new Fx();
    this.cache = new Map();
    this.blades = new Map();
    this.w = 420;
    this.clock = 0;
    this.wipe();
    this.core = new Slice('zen', this.w);
    this.demo = true;
    this.bindTouch();
  }

  get intro() {
    return {
      title: '胖胖切西瓜',
      lead: '夏天到了，胖胖在厨房里抛西瓜。划一刀切开，可千万别碰到胖胖。',
      modes: Object.entries(MODES).map(([id, m]) => ({ id, ...m, best: store.best(`slice.${id}`) })),
      help: [
        ['怎么切', '手指或按住鼠标划过水果。一刀切开三个以上有连切加分。'],
        ['胖胖', '他会混在水果里跳出来。碰到他会炸毛，刀也会停一下。'],
        ['黄金西瓜', `很硬，要来回划 ${GOLD_HITS} 刀，每刀都有分，切开再加 50 分。`],
        ['冰镇西瓜', '切开以后，所有东西都会慢 4 秒。'],
        ['电脑', '这一款要用鼠标或触控板，P 键暂停。'],
      ],
    };
  }

  hud = () => (this.core.mode === 'classic' ? [['score', '得分'], ['lives', '爱心'], ['best', '最高']] : [['score', '得分'], ['left', '还剩'], ['best', '最高']]);

  pads = [];

  wipe() {
    this.halves = [];
    this.stains = [];
    this.runaway = [];
    this.ending = 0;
    this.pulse = 0;
  }

  start(mode) {
    this.demo = false;
    this.core = new Slice(mode, this.w);
    this.fx.clear();
    this.wipe();
    this.blades.clear();
    this.ui.hud(this.hud());
    this.refresh();
  }

  pause() {
    this.blades.clear();
  }

  keep() {}

  layout(aw, ah, dpr) {
    const h = Math.min(ah, 820);
    this.w = Math.round(clamp((aw / h) * H, 330, 1000));
    const k = Math.min(aw / this.w, h / H);
    this.canvas.style.width = `${Math.floor(this.w * k)}px`;
    this.canvas.style.height = `${Math.floor(H * k)}px`;
    this.css = k;
    this.k = k * dpr;
    this.canvas.width = Math.round(this.w * this.k);
    this.canvas.height = Math.round(H * this.k);
    this.core.resize(this.w);
    this.cache.clear();
    this.bg = null;
  }

  key() {
    return false;
  }

  act() {}

  bindTouch() {
    this.cancelTouch = () => this.blades.clear();
    this.canvas.addEventListener('pointerdown', (e) => {
      if (!this.ui.running() || e.button !== 0) return;
      const [x, y] = canvasPoint(this.canvas, e, this.w, H);
      this.blades.set(e.pointerId, [{ x, y, t: this.clock }]);
      try { this.canvas.setPointerCapture(e.pointerId); } catch (_) {}
    });
    const stroke = (e) => {
      const b = this.blades.get(e.pointerId);
      if (!b || !this.ui.running()) return;
      // 一批触点只量一次布局。快速划完松手可能没有中间的 pointermove。
      const r = this.canvas.getBoundingClientRect();
      const steps = e.getCoalescedEvents?.() || [];
      const add = (sample) => {
        const [x, y] = canvasPoint(this.canvas, sample, this.w, H, r);
        const last = b[b.length - 1];
        const d = Math.hypot(x - last.x, y - last.y);
        if (d < 4) return;
        b.push({ x, y, t: this.clock });
        if (d > 26) play('swish');
        this.core.cut(last.x, last.y, x, y);
      };
      for (const sample of steps) add(sample);
      add(e);
    };
    const end = (e) => this.blades.delete(e.pointerId);
    this.canvas.addEventListener('pointermove', stroke);
    this.canvas.addEventListener('pointerup', (e) => {
      stroke(e);
      end(e);
    });
    this.canvas.addEventListener('pointercancel', end);
    this.canvas.addEventListener('lostpointercapture', end);
  }

  frame(dt, running) {
    this.clock += dt;
    this.pulse = Math.max(0, this.pulse - dt);
    if (running) this.core.tick(dt);
    this.handle(this.core.takeEvents());
    const slow = this.core.slow > 0 ? 0.42 : 1;
    this.fx.tick(dt);
    for (const h of this.halves) {
      h.vy += 760 * dt * slow;
      h.x += h.vx * dt * slow;
      h.y += h.vy * dt * slow;
      h.rot += h.vr * dt * slow;
    }
    this.halves = this.halves.filter((h) => h.y < H + 90);
    for (const s of this.stains) s.t -= dt;
    this.stains = this.stains.filter((s) => s.t > 0);
    for (const [id, b] of this.blades) {
      while (b.length > 1 && this.clock - b[0].t > TRAIL) b.shift();
      if (b.length > 60) this.blades.set(id, b.slice(-60));
    }
    if (this.ending > 0 && (this.ending -= dt) <= 0) this.finish();
    if (running) this.refresh();
    this.draw();
  }

  splash(o, ang, color) {
    this.fx.burst(o.x, o.y, [color, color, '#ffffffcc'], 14, 230);
    if (this.stains.length > 13) this.stains.shift();
    const drops = Array.from({ length: 7 }, () => {
      const a = ang + (Math.random() - 0.5) * 1.1 + (Math.random() < 0.5 ? Math.PI : 0);
      const d = o.r * (0.5 + Math.random() * 1.1);
      return [Math.cos(a) * d, Math.sin(a) * d, o.r * (0.08 + Math.random() * 0.2)];
    });
    this.stains.push({ x: o.x, y: clamp(o.y, 30, H - 110), r: o.r * 0.55, drops, color, t: 5 });
  }

  handle(events) {
    for (const e of events) {
      if (e.t === 'cut') {
        const { o, ang } = e;
        const c = FRUITS[o.type].juice;
        play('slice', e.n);
        play('splat');
        buzz(10);
        for (const s of [-1, 1]) {
          const nx = -Math.sin(ang) * s;
          const ny = Math.cos(ang) * s;
          this.halves.push({ type: o.type, r: o.r, x: o.x + nx * 5, y: o.y + ny * 5, vx: o.vx * 0.5 + nx * 130, vy: o.vy * 0.35 + ny * 110 - 90, rot: ang, vr: s * (1.2 + Math.random() * 2), side: s });
        }
        this.splash(o, ang, c);
        this.fx.word(`+${e.pts}`, o.x, o.y - o.r * 0.6, { size: o.type === 'gold' ? 34 : 20, color: o.type === 'gold' ? '#FFD670' : '#FFFFFF', life: 0.8 });
        if (o.type === 'gold') this.fx.shake = 0.6;
        if (o.type === 'ice') {
          play('ice');
          this.fx.word('好凉快', this.w / 2, 150, { size: 30, color: '#BFEFFF', life: 1.4 });
        }
      }
      if (e.t === 'chip') {
        play('slice', Math.min(9, e.hits));
        buzz(6);
        this.fx.burst(e.x, e.y, FRUITS.gold.juice, 7, 200);
        this.fx.word('+5', e.x + (Math.random() - 0.5) * 60, e.y - 50, { size: 17, life: 0.6 });
        this.fx.shake = Math.max(this.fx.shake, 0.15);
      }
      if (e.t === 'combo') {
        play('combo', e.n);
        const name = e.n >= 6 ? '切疯了' : ['三', '四', '五'][e.n - 3] + '连切';
        this.fx.word(`${name} +${e.pts}`, e.x, e.y - 34, { size: 30, color: '#FFD670', life: 1.2 });
        this.ui.say(`${name}，加 ${e.pts} 分`);
      }
      if (e.t === 'cat') {
        play('angry');
        buzz([40, 30, 60]);
        this.fx.shake = 0.8;
        this.pulse = 0.5;
        this.fx.burst(e.x, e.y, ['#F3B474', '#FFFDF9', '#D98F47'], 18, 200);
        this.fx.word(this.core.mode === 'classic' ? '喵！！' : '喵！！ -30', e.x, e.y - 62, { size: 32, color: '#FF9C8A', life: 1.3 });
        this.ui.say('碰到胖胖了，他炸毛了');
      }
      if (e.t === 'hurt') {
        if (e.y > H - 60) {
          play('miss');
          this.fx.word('漏了一个', e.x, e.y, { size: 19, color: '#FFB08A' });
        }
        this.pulse = 0.5;
        this.ui.say(`还剩 ${Math.max(0, this.core.lives)} 颗心`);
      }
      if (e.t === 'heart') {
        play('level');
        this.fx.word('多了一颗心', this.w / 2, 120, { size: 26, color: '#FFB5C2', life: 1.4 });
      }
      if (e.t === 'over') {
        play(this.core.mode === 'classic' ? 'over' : 'win');
        this.blades.clear();
        this.ending = 1.1;
      }
    }
  }

  refresh() {
    const c = this.core;
    this.ui.set('score', c.score);
    this.ui.set('best', Math.max(store.best(`slice.${c.mode}`), c.score));
    if (c.mode === 'classic') this.ui.hearts('lives', c.lives, 3);
    else this.ui.set('left', `${Math.ceil(c.left)} 秒`);
  }

  finish() {
    const c = this.core;
    const s = c.stats;
    const fresh = store.record(`slice.${c.mode}`, c.score);
    const got = earn({ add: { melons: s.melon, gentle: c.mode === 'rush' && c.score >= 300 && !s.cats ? 1 : 0 }, top: { sliceCombo: s.maxCombo, sliceBest: c.mode === 'classic' ? c.score : 0 } });
    this.ui.result({
      title: c.mode === 'classic' ? '今天切到这儿' : '时间到',
      record: fresh,
      win: c.mode !== 'classic',
      rows: [['得分', c.score], ['切开', `${s.cut} 个`], ['最长连切', s.maxCombo], c.mode === 'zen' ? ['西瓜', `${s.melon} 个`] : ['碰到胖胖', `${s.cats} 次`]],
      stickers: got,
      again: () => this.start(c.mode),
    });
  }

  pic(key, size, paint) {
    if (!this.cache.has(key)) this.cache.set(key, { c: sprite(size, size, this.k, paint), size });
    return this.cache.get(key);
  }

  // 厨房：薄荷绿瓷砖墙（夜间切换为静谧深青瓷砖与暖灯台面），下面一条木台面
  paintBg() {
    const w = this.w;
    const dark = isDark();
    this.bg = sprite(w, H, this.k, (g) => {
      g.translate(-w / 2, -H / 2);
      const wall = g.createLinearGradient(0, 0, w * 0.4, H);
      wall.addColorStop(0, dark ? '#1c2b29' : '#D5F0E4');
      wall.addColorStop(1, dark ? '#131f1d' : '#A6D9C9');
      g.fillStyle = wall;
      g.fillRect(0, 0, w, H);
      const s = 70;
      for (let y = 0, row = 0; y < H; y += s, row++) {
        for (let x = 0, i = 0; x < w; x += s, i++) {
          if ((i * 7 + row * 5) % 11 === 0) {
            g.fillStyle = dark ? 'rgba(255,255,255,.03)' : 'rgba(255,255,255,.3)';
            g.fillRect(x, y, s, s);
          }
          g.fillStyle = dark ? 'rgba(255,255,255,.045)' : 'rgba(255,255,255,.4)';
          g.fillRect(x + 7, y + 7, s - 26, 4);
        }
      }
      g.strokeStyle = dark ? 'rgba(215,235,230,.09)' : 'rgba(255,255,255,.75)';
      g.lineWidth = 3;
      g.beginPath();
      for (let x = s; x < w; x += s) {
        g.moveTo(x, 0);
        g.lineTo(x, H);
      }
      for (let y = s; y < H; y += s) {
        g.moveTo(0, y);
        g.lineTo(w, y);
      }
      g.stroke();
      // 窗外斜进来的光 / 夜厨暖灯柔光
      g.fillStyle = dark ? 'rgba(245,205,130,.075)' : 'rgba(255,246,196,.3)';
      for (const x of [w * 0.12, w * 0.42]) {
        g.beginPath();
        g.moveTo(x, 0);
        g.lineTo(x + w * 0.18, 0);
        g.lineTo(x + w * 0.5, H);
        g.lineTo(x + w * 0.24, H);
        g.fill();
      }
      const y = H - 62;
      g.fillStyle = dark ? 'rgba(0,0,0,.35)' : 'rgba(30,42,36,.16)';
      g.fillRect(0, y - 10, w, 10);
      const wood = g.createLinearGradient(0, y, 0, H);
      wood.addColorStop(0, dark ? '#4a3623' : '#E8BF8B');
      wood.addColorStop(1, dark ? '#332417' : '#C48E55');
      g.fillStyle = wood;
      g.fillRect(0, y, w, 62);
      g.fillStyle = dark ? '#090e0c' : INK;
      g.fillRect(0, y - 2, w, 3);
      g.strokeStyle = dark ? 'rgba(20,12,6,.42)' : 'rgba(110,64,24,.32)';
      g.lineWidth = 2;
      for (let i = 0; i < w / 60; i++) {
        const x = i * 71 + 18;
        g.beginPath();
        g.moveTo(x, y + 16 + (i % 3) * 13);
        g.quadraticCurveTo(x + 24, y + 11 + (i % 3) * 13, x + 50, y + 17 + (i % 3) * 13);
        g.stroke();
      }
    });
  }

  draw() {
    if (!this.k) return;
    if (!this.bg) this.paintBg();
    const g = this.canvas.getContext('2d');
    const c = this.core;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.drawImage(this.bg, 0, 0);
    const [sx, sy] = this.fx.offset(this.ui.calm);
    g.setTransform(this.k, 0, 0, this.k, sx * this.k, sy * this.k);

    for (const s of this.stains) {
      g.globalAlpha = Math.min(0.5, s.t * 0.25);
      g.fillStyle = s.color;
      const slide = (5 - s.t) * 7;
      for (const [dx, dy, r] of [[0, 0, s.r], ...s.drops]) {
        g.beginPath();
        g.ellipse(s.x + dx, s.y + dy, r, r * 0.86, 0, 0, 6.283);
        g.fill();
      }
      rr(g, s.x - 3, s.y, 6, s.r + slide, 3);
      g.fill();
    }
    g.globalAlpha = 1;

    for (const h of this.halves) {
      const p = this.pic(`f${h.type}`, h.r * 2 + 6, (q) => drawFlesh(q, h.type, h.r));
      const half = p.c.height / 2;
      g.save();
      g.translate(h.x, h.y);
      g.rotate(h.rot);
      if (h.side > 0) g.drawImage(p.c, 0, half, p.c.width, half, -p.size / 2, 0, p.size, p.size / 2);
      else g.drawImage(p.c, 0, 0, p.c.width, half, -p.size / 2, -p.size / 2, p.size, p.size / 2);
      g.restore();
    }

    for (const o of c.things) {
      g.save();
      g.translate(o.x, o.y);
      if (o.type === 'cat') {
        g.rotate(Math.sin(o.rot) * 0.3);
        const mood = o.angry ? 'angry' : 'happy';
        const p = this.pic(`cat${mood}`, 150, (q) => {
          if (o.angry) this.fluff(q);
          drawHead(q, 42, 'punpun', mood);
          if (!o.angry) this.ribbon(q);
        });
        g.drawImage(p.c, -75, -75, 150, 150);
      } else {
        g.rotate(o.rot);
        const p = this.pic(`o${o.type}`, o.r * 2.9, (q) => drawFruit(q, o.type, o.r));
        const z = o.cool > 0 ? 1.1 : 1;
        g.drawImage(p.c, (-p.size / 2) * z, (-p.size / 2) * z, p.size * z, p.size * z);
        if (o.type === 'gold' && o.hits) {
          g.rotate(-o.rot);
          rr(g, -34, -o.r - 26, 68, 10, 5);
          g.fillStyle = INK;
          g.fill();
          rr(g, -32, -o.r - 24, 64 * (1 - o.hits / GOLD_HITS), 6, 3);
          g.fillStyle = '#FFD670';
          g.fill();
        }
      }
      g.restore();
    }

    for (const b of this.blades.values()) this.blade(g, b);
    if (c.slow > 0) {
      g.fillStyle = `rgba(120,200,235,${Math.min(0.24, c.slow * 0.2)})`;
      g.fillRect(-20, -20, this.w + 40, H + 40);
    }
    if (this.pulse > 0) {
      g.strokeStyle = `rgba(201,64,56,${this.pulse * 1.5})`;
      g.lineWidth = 16;
      g.strokeRect(0, 0, this.w, H);
    }
    this.fx.draw(g, 8, this.w - 8);
    if (c.stun > 0 && !c.over) text(g, '等他消消气', this.w / 2, H - 28, 18, '#FFF6D6', { stroke: INK });
    if (MODES[c.mode].limit && c.left <= 5 && c.left > 0 && !this.demo) text(g, String(Math.ceil(c.left)), this.w / 2, 90, 64, '#FFF6D6', { stroke: INK, weight: 900 });
  }

  // 炸毛
  fluff(g) {
    g.beginPath();
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * 6.283;
      const r = i % 2 ? 66 : 48;
      g.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    g.closePath();
    g.fillStyle = '#F3B474';
    g.fill();
    g.strokeStyle = '#4A2A12';
    g.lineWidth = 3;
    g.lineJoin = 'round';
    g.stroke();
  }

  // 红项圈和铃铛，一眼就能和水果分开
  ribbon(g) {
    g.beginPath();
    g.arc(0, 0, 45, 0.75, Math.PI - 0.75);
    g.strokeStyle = '#4A2A12';
    g.lineWidth = 11;
    g.stroke();
    g.strokeStyle = '#D8433A';
    g.lineWidth = 7;
    g.stroke();
    g.beginPath();
    g.arc(0, 47, 8, 0, 6.283);
    g.fillStyle = '#F6C84C';
    g.fill();
    g.strokeStyle = '#4A2A12';
    g.lineWidth = 2.4;
    g.stroke();
  }

  blade(g, b) {
    if (b.length < 2) return;
    const n = b.length;
    const dark = isDark();
    const layers = dark ? [[15, 'rgba(120,215,195,.38)'], [10, '#EAF6F2']] : [[15, 'rgba(30,42,36,.85)'], [10, '#FFFFFF']];
    for (const [w, color] of layers) {
      g.beginPath();
      const left = [];
      const right = [];
      for (let i = 0; i < n; i++) {
        const p = b[Math.max(0, i - 1)];
        const q = b[Math.min(n - 1, i + 1)];
        const a = Math.atan2(q.y - p.y, q.x - p.x) + Math.PI / 2;
        const r = (w / 2) * Math.sin((Math.min(i, n - 1.2) / (n - 1)) * Math.PI * 0.82);
        left.push([b[i].x + Math.cos(a) * r, b[i].y + Math.sin(a) * r]);
        right.unshift([b[i].x - Math.cos(a) * r, b[i].y - Math.sin(a) * r]);
      }
      [...left, ...right].forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
      g.closePath();
      g.fillStyle = color;
      g.fill();
    }
  }
}
