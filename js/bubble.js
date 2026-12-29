// 胖胖泡泡龙：阳光窗台、弹弓毛球、折线瞄准、悬空雪崩进饭碗与黑夜模式。规则在 bubble-core.js
import {
  Bubble, MODES, PUZZLES, MAX_ROWS, R, ROW_H,
  FIELD_X, FIELD_Y, FIELD_W, LAUNCH_X, LAUNCH_Y, DANGER_Y, MAX_ANGLE, RAINBOW,
} from './bubble-core.js';
import { INK, COATS, drawHead, drawLoaf, drawFish, drawPaw, rr, sprite, text } from './art.js';
import { play, buzz } from './audio.js';
import { store } from './store.js';
import { isDark } from './theme.js';
import { earn } from './stickers.js';
import { clamp } from './util.js';
import { canvasPoint } from './touch.js';
import { Fx } from './fx.js';

const VIEW_W = 400;
const VIEW_H = 620;
const SILL_Y = 588;
const SWAP_X = LAUNCH_X - 96;
const SWAP_Y = LAUNCH_Y + 6;
const AIM_SPEED = 1.85;

export class BubbleGame {
  constructor({ canvas, ui }) {
    this.canvas = canvas;
    this.ui = ui;
    this.fx = new Fx();
    this.cache = new Map();
    this.bg = null;
    this.clock = 0;
    this.ending = 0;
    this.held = { dir: 0, keys: new Map() };
    this.fallers = [];
    this.rings = [];
    this.aiming = false;
    this.core = new Bubble('classic');
    this.demo = true;
    this.bindTouch();
  }

  get intro() {
    const saved = Bubble.restore(store.get('bubble.save'));
    return {
      title: '胖胖泡泡龙',
      lead: '窗台上挂满了圆滚滚的猫毛球！拉动小木弹弓凑齐三颗同色就能消掉，切断顶上挂钩还能整串掉进胖胖饭碗里。',
      modes: Object.entries(MODES).map(([id, m]) => ({ id, ...m, best: store.best(`bubble.${id}`) })),
      resume: saved && { label: `接着上次（${MODES[saved.mode].name}，${saved.score} 分）`, go: () => this.start(saved.mode, saved) },
      help: [
        ['手机触屏', '按住画面任意位置拖动瞄准（虚线会预览墙壁反弹落点），松手发射！点左下角胖胖或预备球可随时换球。'],
        ['雪崩进碗', '消掉顶上的支撑球后，底下悬空的整串毛球会哗啦啦掉进胖胖的猫碗里，拿超高雪崩加分！'],
        ['彩虹毛线星', '稀有的彩虹星毛球碰到哪种颜色就变哪种颜色，两边夹击还能同时引爆两簇。'],
        ['键盘与按键', '← → 或 A D 连续微调角度，空格 / ↑ / W 发射，C 或左 Shift 换球，P 暂停。'],
      ],
    };
  }

  hud = () => (this.core.mode === 'endless'
    ? [['score', '得分'], ['drop', '最大雪崩'], ['best', '最高']]
    : [['score', '得分'], ['stage', '关卡'], ['best', '最高']]);

  pads = [
    { id: 'left', label: '左瞄', icon: 'left' },
    { id: 'right', label: '右瞄', icon: 'right' },
    { id: 'fire', label: '发射', icon: 'fire', main: true },
    { id: 'swap', label: '换球', icon: 'swap' },
  ];

  start(mode, saved) {
    this.demo = false;
    this.core = saved || new Bubble(mode);
    if (!saved) store.del('bubble.save');
    this.fx.clear();
    this.fallers = [];
    this.rings = [];
    this.ending = 0;
    this.release();
    this.ui.hud(this.hud());
    this.refresh();
  }

  release() {
    this.cancelTouch?.();
    this.held.dir = 0;
    this.held.keys.clear();
    this.aiming = false;
  }

  pause() {
    this.release();
    this.keep();
  }

  keep() {
    if (this.demo) return;
    const s = this.core.save();
    if (s) store.set('bubble.save', s);
  }

  layout(aw, ah, dpr) {
    const k = Math.min(aw / VIEW_W, ah / VIEW_H, 1.6);
    this.canvas.style.width = `${Math.floor(VIEW_W * k)}px`;
    this.canvas.style.height = `${Math.floor(VIEW_H * k)}px`;
    this.css = k;
    this.k = k * dpr;
    this.canvas.width = Math.round(VIEW_W * this.k);
    this.canvas.height = Math.round(VIEW_H * this.k);
    this.cache.clear();
    this.bg = null;
  }

  act(id, down = true, source = id) {
    const c = this.core;
    if (id === 'left' || id === 'right') {
      const h = this.held;
      if (down) h.keys.set(source, id === 'left' ? -1 : 1);
      else h.keys.delete(source);
      const dir = [...h.keys.values()].at(-1) ?? 0;
      if (down && dir !== h.dir) c.aim(dir * 0.03);
      h.dir = dir;
      return;
    }
    if (!down || c.over || this.ending > 0) return;
    if (id === 'fire') c.fire();
    if (id === 'swap') c.swap();
  }

  key(code, down, repeat) {
    const id = {
      ArrowLeft: 'left', KeyA: 'left',
      ArrowRight: 'right', KeyD: 'right',
      Space: 'fire', ArrowUp: 'fire', KeyW: 'fire',
      KeyC: 'swap', ShiftLeft: 'swap',
    }[code];
    if (!id) return false;
    if (!repeat) this.act(id, down, code);
    return true;
  }

  aimFromPoint(x, y) {
    // 无论手指在发射器上方还是下方左右拖动，方向一致无跳变
    const dx = x - LAUNCH_X;
    const dy = y < LAUNCH_Y - 14 ? Math.max(24, LAUNCH_Y - y) : Math.max(46, 14 + (y - (LAUNCH_Y - 14)) * 0.9);
    this.core.setAngle(Math.atan2(dx, dy));
  }

  bindTouch() {
    let p = null;
    this.cancelTouch = () => {
      p = null;
      this.aiming = false;
    };
    const pos = (e) => canvasPoint(this.canvas, e, VIEW_W, VIEW_H);

    this.canvas.addEventListener('pointerdown', (e) => {
      if (!this.ui.running() || p || (e.pointerType === 'mouse' && e.button !== 0) || this.core.over || this.ending > 0) return;
      const [x, y] = pos(e);
      const nearSwap = Math.hypot(x - SWAP_X, y - (SWAP_Y + 6)) < 50;
      p = { id: e.pointerId, swapTap: nearSwap, sx: x, sy: y };
      if (!nearSwap) {
        this.aiming = true;
        this.aimFromPoint(x, y);
      }
      try {
        this.canvas.setPointerCapture(e.pointerId);
      } catch (_) {}
    });

    this.canvas.addEventListener('pointermove', (e) => {
      if (!p || p.id !== e.pointerId || !this.ui.running()) return;
      const [x, y] = pos(e);
      if (p.swapTap && Math.hypot(x - p.sx, y - p.sy) > 18) p.swapTap = false;
      if (!p.swapTap) {
        this.aiming = true;
        this.aimFromPoint(x, y);
      }
    });

    const end = (e) => {
      if (!p || p.id !== e.pointerId) return;
      const q = p;
      p = null;
      this.aiming = false;
      if (e.type !== 'pointerup' || !this.ui.running() || this.core.over) return;
      const [x, y] = pos(e);
      if (q.swapTap && Math.hypot(x - q.sx, y - q.sy) <= 18) {
        this.core.swap();
      } else {
        this.aimFromPoint(x, y);
        this.core.fire();
      }
    };

    this.canvas.addEventListener('pointerup', end);
    this.canvas.addEventListener('pointercancel', end);
    this.canvas.addEventListener('lostpointercapture', end);
  }

  frame(dt, running) {
    this.clock += dt;
    if (running) {
      if (this.held.dir) this.core.aim(this.held.dir * AIM_SPEED * dt);
      this.core.tick(dt);
    }
    this.handle(this.core.takeEvents());
    this.fx.tick(dt);

    for (const r of this.rings) r.t += dt;
    this.rings = this.rings.filter((r) => r.t < 0.28);

    const bowlTop = SILL_Y - 22;
    for (const f of this.fallers) {
      f.vy += 940 * dt;
      f.x += f.vx * dt;
      f.y += f.vy * dt;
      f.rot += f.vr * dt;
      if (f.x < FIELD_X + R) {
        f.x = FIELD_X + R;
        f.vx = Math.abs(f.vx) * 0.6;
      } else if (f.x > FIELD_X + FIELD_W - R) {
        f.x = FIELD_X + FIELD_W - R;
        f.vx = -Math.abs(f.vx) * 0.6;
      }
      if (!f.bounced && f.y >= bowlTop) {
        f.y = bowlTop;
        f.vy = -Math.abs(f.vy) * 0.46;
        f.vx *= 0.7;
        f.bounced = true;
        f.fade = 0.28;
        play('pop', Math.floor(Math.random() * 7) + 2);
        const col = f.color === RAINBOW ? '#FFD670' : COATS[f.color]?.bg || '#FFF6D6';
        this.fx.burst(f.x, bowlTop, [col, '#FFFDF7', '#FFD670'], 7, 130);
      } else if (f.bounced) {
        f.fade -= dt;
      }
    }
    this.fallers = this.fallers.filter((f) => !f.bounced || f.fade > 0);

    if (this.ending > 0 && (this.ending -= dt) <= 0) this.finish();
    if (running) this.refresh();
    this.draw();
  }

  handle(events) {
    const c = this.core;
    for (const e of events) {
      if (e.t === 'fire') {
        play('spring');
        buzz(6);
      }
      if (e.t === 'swap') {
        play('hold');
      }
      if (e.t === 'bounce') {
        play('bounce');
        this.rings.push({ x: e.x, y: e.y, t: 0, color: '#FFF6D6' });
      }
      if (e.t === 'land') {
        play('land');
        this.keep();
      }
      if (e.t === 'popped') {
        play('spread', Math.min(6, e.count));
        buzz(12);
        let mx = 0;
        let my = 0;
        for (const cell of e.cells) {
          mx += cell.x;
          my += cell.y;
          const col = cell.color === RAINBOW ? '#FFD670' : COATS[cell.color]?.bg || '#FFFDF7';
          this.fx.burst(cell.x, cell.y, [col, '#FFFDF7'], 8, 150);
          this.rings.push({ x: cell.x, y: cell.y, t: 0, color: col });
        }
        mx /= e.cells.length;
        my /= e.cells.length;
        this.fx.word(`+${e.pts}`, mx, my, { size: 21, color: '#FFF6D6', life: 0.85 });
      }
      if (e.t === 'dropped') {
        play('combo', Math.min(5, e.count));
        if (e.count >= 5) play('meow');
        buzz(e.count >= 5 ? [20, 30, 40] : 18);
        this.fx.shake = Math.min(0.55, 0.14 + e.count * 0.04);
        let mx = 0;
        let my = 0;
        for (const cell of e.cells) {
          mx += cell.x;
          my += cell.y;
          this.fallers.push({
            x: cell.x,
            y: cell.y,
            vx: (Math.random() - 0.5) * 90,
            vy: -40 - Math.random() * 70,
            rot: 0,
            vr: (Math.random() - 0.5) * 5,
            color: cell.color,
            bounced: false,
            fade: 0.3,
          });
        }
        mx /= e.cells.length;
        my /= e.cells.length;
        this.fx.word(`雪崩 ×${e.count}  +${e.pts}`, mx, my + 12, {
          size: e.count >= 5 ? 27 : 22,
          color: '#FFD670',
          life: 1.25,
        });
        this.ui.say(`震落 ${e.count} 颗悬空毛球，加 ${e.pts} 分`);
      }
      if (e.t === 'ceilingWarn') {
        this.ui.say(c.mode === 'endless' ? '注意！下一发顶上要推下新毛球啦' : '注意！下一发屋檐要往下压一行啦');
      }
      if (e.t === 'ceiling' || e.t === 'pushRow') {
        play('push');
        this.fx.shake = Math.max(this.fx.shake, 0.18);
      }
      if (e.t === 'stageClear') {
        play('level');
        this.fx.word(`清顶过关 +${e.bonus}`, VIEW_W / 2, 210, { size: 28, color: '#9FE3D8', life: 1.4 });
        this.keep();
      }
      if (e.t === 'win' || e.t === 'over') {
        play(e.t === 'win' ? 'win' : 'over');
        this.release();
        this.ending = 1.05;
      }
    }
  }

  refresh() {
    const c = this.core;
    this.ui.set('score', c.score);
    this.ui.set('best', Math.max(store.best(`bubble.${c.mode}`), c.score));
    if (c.mode === 'endless') {
      this.ui.set('drop', `${c.maxDrop} 颗`);
    } else {
      const total = MODES[c.mode].stages;
      this.ui.set('stage', `${Math.min(c.stage, total)}/${total}`);
    }
    this.ui.pad('fire', { off: !!c.shot || c.over });
    this.ui.pad('swap', { off: !!c.shot || c.over });
  }

  finish() {
    const c = this.core;
    store.del('bubble.save');
    const fresh = store.record(`bubble.${c.mode}`, c.score);
    const got = earn({
      add: { bubbleWins: c.won ? 1 : 0 },
      top: { bubbleDrop: c.maxDrop },
    });
    this.ui.result({
      title: c.won ? '窗台毛球全清光啦！' : '毛球压过毛线警戒线啦',
      record: fresh,
      win: c.won,
      rows: [
        ['得分', c.score],
        ['消除毛球', `${c.stats.popped} 颗`],
        ['雪崩进碗', `${c.stats.dropped} 颗`],
        ['单发最大雪崩', `${c.maxDrop} 颗`],
      ],
      stickers: got,
      again: () => this.start(c.mode),
    });
  }

  ballPic(type, mood = 'open') {
    const key = `ball:${type}:${mood}`;
    if (this.cache.has(key)) return this.cache.get(key);
    const s = R * 2 + 12;
    const img = sprite(s, s, this.k, (g) => {
      if (type === RAINBOW) {
        // 彩虹毛线星：五彩毛线团 + 金色星星徽章
        const bands = ['#FF9AA2', '#FFD670', '#8FD9C6', '#9DB8D2', '#D8B4F8'];
        g.save();
        g.beginPath();
        g.arc(0, 0, R * 0.96, 0, Math.PI * 2);
        g.clip();
        bands.forEach((col, i) => {
          g.fillStyle = col;
          const y0 = -R + (i * 2 * R) / bands.length;
          g.fillRect(-R - 2, y0, R * 2 + 4, (2 * R) / bands.length + 1);
        });
        g.strokeStyle = 'rgba(255,255,255,.55)';
        g.lineWidth = 1.6;
        for (const a of [-0.5, 0.5]) {
          g.beginPath();
          g.arc(a * 8, 0, R * 0.9, -1.2, 1.2);
          g.stroke();
        }
        g.restore();
        g.beginPath();
        g.arc(0, 0, R * 0.96, 0, Math.PI * 2);
        g.strokeStyle = INK;
        g.lineWidth = 2.3;
        g.stroke();
        // 中心五角星
        g.beginPath();
        for (let i = 0; i < 10; i++) {
          const a = (i * Math.PI) / 5 - Math.PI / 2;
          const d = i % 2 ? R * 0.25 : R * 0.56;
          if (i === 0) g.moveTo(Math.cos(a) * d, Math.sin(a) * d);
          else g.lineTo(Math.cos(a) * d, Math.sin(a) * d);
        }
        g.closePath();
        g.fillStyle = '#FFF9DB';
        g.fill();
        g.strokeStyle = INK;
        g.lineWidth = 1.8;
        g.lineJoin = 'round';
        g.stroke();
      } else {
        g.translate(0, 1);
        drawHead(g, R * 0.87, type, mood);
      }
    });
    this.cache.set(key, img);
    return img;
  }

  drawBall(g, x, y, type, mood = 'open', scale = 1) {
    const pic = this.ballPic(type, mood);
    const s = (R * 2 + 12) * scale;
    g.drawImage(pic, x - s / 2, y - s / 2, s, s);
  }

  paintBg() {
    const dark = isDark();
    const edge = dark ? '#090e0c' : INK;
    this.bg = sprite(VIEW_W, VIEW_H, this.k, (g) => {
      g.translate(-VIEW_W / 2, -VIEW_H / 2);
      // 奶油纸张墙面 / 夜间护眼暗青墙面
      g.fillStyle = dark ? '#1a2320' : '#FFFDF7';
      g.fillRect(0, 0, VIEW_W, VIEW_H);

      // 木窗外框投影与框体
      rr(g, FIELD_X - 10, FIELD_Y - 8, FIELD_W + 20, SILL_Y - FIELD_Y + 14, 14);
      g.fillStyle = dark ? 'rgba(0,0,0,.4)' : 'rgba(30,42,36,.16)';
      g.fill();

      rr(g, FIELD_X - 12, FIELD_Y - 10, FIELD_W + 24, SILL_Y - FIELD_Y + 12, 13);
      g.fillStyle = dark ? '#4d3926' : '#DDA974';
      g.fill();
      g.strokeStyle = edge;
      g.lineWidth = 2.8;
      g.stroke();

      // 窗内天空背景
      rr(g, FIELD_X, FIELD_Y, FIELD_W, SILL_Y - FIELD_Y - 2, 7);
      const sky = g.createLinearGradient(0, FIELD_Y, 0, SILL_Y);
      sky.addColorStop(0, dark ? '#111b22' : '#DCF3EE');
      sky.addColorStop(0.58, dark ? '#17242b' : '#F6FBF5');
      sky.addColorStop(1, dark ? '#1e2826' : '#FFF8E6');
      g.fillStyle = sky;
      g.fill();

      g.save();
      g.clip();
      // 窗格木条淡淡衬在远处
      g.strokeStyle = dark ? 'rgba(220,235,240,.05)' : 'rgba(130,175,165,.22)';
      g.lineWidth = 4;
      g.beginPath();
      g.moveTo(VIEW_W / 2, FIELD_Y);
      g.lineTo(VIEW_W / 2, DANGER_Y);
      g.moveTo(FIELD_X, FIELD_Y + 180);
      g.lineTo(FIELD_X + FIELD_W, FIELD_Y + 180);
      g.stroke();

      if (dark) {
        // 夜空小星星与弯月柔光
        g.fillStyle = 'rgba(255,244,195,.32)';
        for (const [sx, sy, sr] of [[86, 82, 2], [308, 108, 2.4], [142, 152, 1.8], [268, 66, 1.7], [98, 240, 2]]) {
          g.beginPath();
          g.arc(sx, sy, sr, 0, Math.PI * 2);
          g.fill();
        }
      } else {
        // 软绵绵白云
        g.fillStyle = 'rgba(255,255,255,.72)';
        for (const [cx, cy, cr] of [[105, 112, 26], [128, 108, 32], [152, 114, 24], [285, 156, 22], [308, 152, 28]]) {
          g.beginPath();
          g.arc(cx, cy, cr, 0, Math.PI * 2);
          g.fill();
        }
      }
      g.restore();

      rr(g, FIELD_X, FIELD_Y, FIELD_W, SILL_Y - FIELD_Y - 2, 7);
      g.strokeStyle = edge;
      g.lineWidth = 2.6;
      g.stroke();

      // 底部厚实木窗台
      rr(g, 16, SILL_Y - 6, VIEW_W - 32, 24, 9);
      const wood = g.createLinearGradient(0, SILL_Y - 6, 0, SILL_Y + 18);
      wood.addColorStop(0, dark ? '#5d442d' : '#ECC28E');
      wood.addColorStop(1, dark ? '#422f1f' : '#C9955C');
      g.fillStyle = wood;
      g.fill();
      g.strokeStyle = edge;
      g.lineWidth = 2.6;
      g.stroke();

      // 窗台边接雪崩毛球的三只胖胖小饭碗
      for (const [bx, col] of [[86, '#FFB5A7'], [200, '#FFD670'], [314, '#9FE3D8']]) {
        g.save();
        g.translate(bx, SILL_Y - 6);
        g.beginPath();
        g.moveTo(-25, -10);
        g.lineTo(25, -10);
        g.lineTo(20, 4);
        g.lineTo(-20, 4);
        g.closePath();
        g.fillStyle = col;
        g.fill();
        g.strokeStyle = edge;
        g.lineWidth = 2.2;
        g.lineJoin = 'round';
        g.stroke();
        drawFish(g, 11, '#FFFDF7', edge);
        g.restore();
      }
    });
  }

  drawCeilingBeam(g, c) {
    const warnJitter = c.ceilingWarning && !this.ui.calm ? Math.sin(this.clock * 34) * 2 : 0;
    if (c.roof <= 0) {
      if (c.ceilingWarning) {
        g.save();
        g.translate(warnJitter, 0);
        rr(g, FIELD_X + 4, FIELD_Y + 2, FIELD_W - 8, 8, 4);
        g.fillStyle = 'rgba(226,85,72,.35)';
        g.fill();
        g.restore();
      }
      return;
    }
    const dark = isDark();
    const edge = dark ? '#090e0c' : INK;
    const h = c.roof * ROW_H;
    g.save();
    g.translate(warnJitter, 0);
    // 压下来的木横梁与挂绳
    g.fillStyle = dark ? 'rgba(20,28,25,.78)' : 'rgba(244,228,198,.85)';
    g.fillRect(FIELD_X + 2, FIELD_Y + 2, FIELD_W - 4, h - 2);

    g.strokeStyle = edge;
    g.lineWidth = 2.2;
    for (const rx of [FIELD_X + 46, FIELD_X + FIELD_W - 46]) {
      g.beginPath();
      g.moveTo(rx, FIELD_Y);
      g.lineTo(rx, FIELD_Y + h - 8);
      g.stroke();
    }

    rr(g, FIELD_X + 2, FIELD_Y + h - 14, FIELD_W - 4, 14, 5);
    g.fillStyle = c.ceilingWarning ? (dark ? '#8a4a3c' : '#F29F7E') : (dark ? '#694d34' : '#E3B27C');
    g.fill();
    g.strokeStyle = edge;
    g.lineWidth = 2.4;
    g.stroke();
    g.restore();
  }

  drawAimGuide(g, c) {
    if (c.shot || c.over) return;
    const pts = c.aimPath(c.angle, 3);
    if (pts.length < 2) return;
    const dark = isDark();
    const dotCol = c.current === RAINBOW ? '#FFD670' : COATS[c.current]?.bg || '#FFFDF7';

    // 沿着折线等距画圆点瞄准线
    const step = 15;
    let carry = 24;
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      const seg = Math.hypot(b.x - a.x, b.y - a.y);
      if (seg < 1) continue;
      const ux = (b.x - a.x) / seg;
      const uy = (b.y - a.y) / seg;
      let d = carry;
      while (d < seg) {
        const px = a.x + ux * d;
        const py = a.y + uy * d;
        g.beginPath();
        g.arc(px, py, 3.6, 0, Math.PI * 2);
        g.fillStyle = dotCol;
        g.fill();
        g.strokeStyle = dark ? '#090e0c' : INK;
        g.lineWidth = 1.5;
        g.stroke();
        d += step;
      }
      carry = d - seg;
    }

    const end = pts[pts.length - 1];
    if (end.terminal !== false) {
      g.beginPath();
      g.arc(end.x, end.y, R * 0.72, 0, Math.PI * 2);
      g.strokeStyle = dotCol;
      g.lineWidth = 2.2;
      g.setLineDash([4, 4]);
      g.stroke();
      g.setLineDash([]);
    }
  }

  drawLauncher(g, c) {
    const dark = isDark();
    const edge = dark ? '#090e0c' : INK;
    const calm = this.ui.calm;

    // 左边趴着抱预备球的胖胖（点按可换球）
    g.save();
    g.translate(SWAP_X + 6, LAUNCH_Y + 34);
    if (!calm) g.scale(1, 1 + Math.sin(this.clock * 2.4) * 0.014);
    const loafMood = c.over && !c.won ? 'shock' : c.won ? 'happy' : c.danger > 0.65 ? 'shock' : this.clock % 4 < 0.16 ? 'sleep' : 'open';
    drawLoaf(g, 72, loafMood);
    g.restore();

    // 预备球小软垫 + 换球标签
    rr(g, SWAP_X - 24, SWAP_Y - 12, 48, 36, 12);
    g.fillStyle = dark ? 'rgba(32,44,39,.9)' : 'rgba(255,253,247,.92)';
    g.fill();
    g.strokeStyle = edge;
    g.lineWidth = 2.1;
    g.stroke();
    this.drawBall(g, SWAP_X, SWAP_Y - 2, c.nextBubble, 'open', 0.72);
    text(g, '换球', SWAP_X, SWAP_Y + 17, 11, dark ? '#b8c2b9' : '#5B5247', { weight: 800 });

    // 右边下压倒计时小爪牌（剩 1 发时轻颤预警）
    const warn = c.ceilingWarning;
    const jx = warn && !calm ? Math.sin(this.clock * 32) * 1.6 : 0;
    const px = LAUNCH_X + 96 + jx;
    const py = SWAP_Y + 4;
    rr(g, px - 38, py - 18, 76, 36, 11);
    g.fillStyle = warn
      ? (dark ? 'rgba(84,38,34,.92)' : 'rgba(255,235,228,.96)')
      : (dark ? 'rgba(32,44,39,.88)' : 'rgba(255,253,247,.9)');
    g.fill();
    g.strokeStyle = warn ? '#E25548' : edge;
    g.lineWidth = warn ? 2.5 : 2;
    g.stroke();
    drawPaw(g, 11, c.shotsLeftToStep <= 2 ? '#FF8B7B' : '#E59A4C');
    const stepWord = c.mode === 'endless' ? `${c.shotsLeftToStep} 发添新` : `${c.shotsLeftToStep} 发下压`;
    text(g, stepWord, px, py + 7, 11, c.shotsLeftToStep <= 2 ? '#E25548' : dark ? '#c7d0c8' : '#5B5247', { weight: 800 });

    // 中央小木弹弓 + 随瞄准旋转的发射指针
    g.save();
    g.translate(LAUNCH_X, LAUNCH_Y);
    g.save();
    g.rotate(c.angle);
    g.beginPath();
    g.moveTo(0, -R - 18);
    g.lineTo(-8, -R - 4);
    g.lineTo(8, -R - 4);
    g.closePath();
    g.fillStyle = '#FFD670';
    g.fill();
    g.strokeStyle = edge;
    g.lineWidth = 2.2;
    g.lineJoin = 'round';
    g.stroke();
    g.restore();

    // 弹弓 Y 字木叉
    g.strokeStyle = edge;
    g.lineCap = 'round';
    g.lineJoin = 'round';
    for (const [lw, col] of [[11, edge], [6.5, dark ? '#826040' : '#C88D55']]) {
      g.strokeStyle = col;
      g.lineWidth = lw;
      g.beginPath();
      g.moveTo(0, 32);
      g.lineTo(0, 12);
      g.moveTo(-22, -8);
      g.quadraticCurveTo(-18, 12, 0, 12);
      g.quadraticCurveTo(18, 12, 22, -8);
      g.stroke();
    }

    // 弹弓皮筋与待发射毛球
    const pullX = c.shot ? 0 : -Math.sin(c.angle) * 5;
    const pullY = c.shot ? 0 : Math.cos(c.angle) * 4;
    g.beginPath();
    g.moveTo(-21, -7);
    g.lineTo(pullX, pullY + 3);
    g.lineTo(21, -7);
    g.strokeStyle = '#D85A4E';
    g.lineWidth = 3;
    g.stroke();

    if (!c.shot && !c.over) {
      this.drawBall(g, pullX, pullY - 2, c.current, 'open', 1);
    }
    g.restore();
  }

  draw() {
    if (!this.k) return;
    if (!this.bg) this.paintBg();
    const g = this.canvas.getContext('2d');
    const c = this.core;
    const dark = isDark();

    g.setTransform(1, 0, 0, 1, 0, 0);
    g.drawImage(this.bg, 0, 0);

    const [sx, sy] = this.fx.offset(this.ui.calm);
    g.setTransform(this.k, 0, 0, this.k, sx * this.k, sy * this.k);

    this.drawCeilingBeam(g, c);

    // 红色毛线虚线警戒线
    const warn = c.danger > 0.45 && !c.over;
    g.save();
    g.beginPath();
    g.moveTo(FIELD_X + 6, DANGER_Y);
    g.lineTo(FIELD_X + FIELD_W - 6, DANGER_Y);
    const alpha = warn ? 0.65 + (this.ui.calm ? 0 : Math.sin(this.clock * 7) * 0.25) : 0.38;
    g.strokeStyle = `rgba(218,74,64,${alpha})`;
    g.lineWidth = warn ? 3.2 : 2.2;
    g.setLineDash([8, 6]);
    g.stroke();
    g.setLineDash([]);
    g.restore();

    this.drawAimGuide(g, c);

    // 场上所有六角猫毛球（剩 1 发下压时整串毛球轻轻发颤预警）
    const gridJitter = c.ceilingWarning && !this.ui.calm ? Math.sin(this.clock * 34) * 1.5 : 0;
    const gridMood = c.over && !c.won ? 'shock' : c.danger > 0.7 || c.ceilingWarning ? 'shock' : 'open';
    for (let r = 0; r < c.grid.length; r++) {
      const row = c.grid[r];
      for (let col = 0; col < row.length; col++) {
        const type = row[col];
        if (!type) continue;
        const bx = c.cellX(r, col) + gridJitter;
        const by = c.cellY(r);
        const blink = (r * 7 + col * 3 + Math.floor(this.clock * 2)) % 29 === 0 && gridMood === 'open' ? 'sleep' : gridMood;
        this.drawBall(g, bx, by, type, blink);
      }
    }

    // 飞行中的毛球
    if (c.shot) {
      this.drawBall(g, c.shot.x, c.shot.y, c.shot.color, 'happy');
    }

    // 悬空雪崩掉落中的毛球
    for (const f of this.fallers) {
      g.save();
      if (f.bounced) g.globalAlpha = clamp(f.fade / 0.28, 0, 1);
      g.translate(f.x, f.y);
      g.rotate(f.rot);
      this.drawBall(g, 0, 0, f.color, 'happy');
      g.restore();
    }

    for (const r of this.rings) {
      const p = r.t / 0.28;
      g.save();
      g.globalAlpha = 1 - p;
      g.beginPath();
      g.arc(r.x, r.y, R * (0.5 + p * 0.9), 0, Math.PI * 2);
      g.strokeStyle = r.color;
      g.lineWidth = 3 * (1 - p);
      g.stroke();
      g.restore();
    }

    this.drawLauncher(g, c);

    // 残局关卡名小提示
    if (c.mode === 'puzzle' && !this.demo) {
      const pName = PUZZLES[(c.stage - 1) % PUZZLES.length]?.name || '';
      text(g, `第 ${c.stage} 局 · ${pName}`, VIEW_W / 2, FIELD_Y - 1, 12, dark ? '#d5dfd9' : '#FFFDF7', {
        stroke: dark ? '#090e0c' : INK,
        weight: 800,
      });
    }

    this.fx.draw(g, FIELD_X + 6, FIELD_X + FIELD_W - 6);
  }
}
