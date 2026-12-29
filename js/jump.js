// 胖胖跳猫爬架：画面、触控与音效。规则在 jump-core.js
import { Jump, MODES, VIEW_W, VIEW_H, PX_PER_METER, RACE_GOAL } from './jump-core.js';
import { INK, COATS, drawHead, drawFish, drawPaw, rr, sprite, text } from './art.js';
import { play, buzz } from './audio.js';
import { store } from './store.js';
import { isDark } from './theme.js';
import { earn } from './stickers.js';
import { clamp, clock } from './util.js';
import { canvasPoint } from './touch.js';
import { Fx } from './fx.js';

const lerp = (a, b, t) => a + (b - a) * t;
const mixHex = (c1, c2, t) => {
  const p = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
  const [r1, g1, b1] = p(c1);
  const [r2, g2, b2] = p(c2);
  return `rgb(${Math.round(lerp(r1, r2, t))},${Math.round(lerp(g1, g2, t))},${Math.round(lerp(b1, b2, t))})`;
};

const ZONES_LIGHT = [
  { at: 0, top: '#FFFDF7', bot: '#F6EBD8' },
  { at: 260, top: '#E9F7F3', bot: '#FFF7E5' },
  { at: 620, top: '#FFD8BD', bot: '#FFF0D8' },
  { at: 1000, top: '#2B3856', bot: '#566488' },
];
const ZONES_DARK = [
  { at: 0, top: '#18211E', bot: '#211E1A' },
  { at: 260, top: '#162627', bot: '#1D2522' },
  { at: 620, top: '#261F2D', bot: '#2D2322' },
  { at: 1000, top: '#0E1422', bot: '#1B253A' },
];

function skyColors(meters, dark) {
  const list = dark ? ZONES_DARK : ZONES_LIGHT;
  if (meters <= list[0].at) return [list[0].top, list[0].bot];
  for (let i = 1; i < list.length; i++) {
    if (meters <= list[i].at) {
      const t = (meters - list[i - 1].at) / (list[i].at - list[i - 1].at);
      return [mixHex(list[i - 1].top, list[i].top, t), mixHex(list[i - 1].bot, list[i].bot, t)];
    }
  }
  const last = list[list.length - 1];
  return [last.top, last.bot];
}

export class JumpGame {
  constructor({ canvas, ui }) {
    this.canvas = canvas;
    this.ui = ui;
    this.fx = new Fx();
    this.cache = new Map();
    this.held = new Map();
    this.debris = [];
    this.clock = 0;
    this.ending = 0;
    this.bg = null;
    this.core = new Jump('classic');
    this.demo = true;
    this.bindTouch();
  }

  get intro() {
    const saved = Jump.restore(store.get('jump.save'));
    return {
      title: '胖胖跳猫爬架',
      lead: '踩稳猫爬架一路往上蹦！左右穿墙能踩到对面的踏板，小心脆皮快递盒只够踩一脚。',
      modes: Object.entries(MODES).map(([id, m]) => {
        const b = store.best(`jump.${id}`);
        const best = id === 'race' ? (b ? clock(b, true) : 0) : (b ? `${b} 米` : 0);
        return { id, ...m, best };
      }),
      resume: saved && {
        label: `接着上次（${MODES[saved.mode].name}，${saved.meters} 米）`,
        go: () => this.start(saved.mode, saved),
      },
      help: [
        ['手机', '按住画面左半边往左跳，按住右半边往右跳，也可以手指左右拖动带着胖胖走。'],
        ['穿墙', '从左边跳出屏幕会立刻从右边钻出来，隔得远的踏板穿墙更好踩。'],
        ['机关', '木踏板最稳；扫地机会左右滑行；脆皮快递盒蹦一下就会塌掉。'],
        ['道具', '弹簧软垫蹦近两倍高；猫薄荷喷气包无敌直冲近 280 米；小鱼干加额外得分。'],
        ['键盘', '← → 或 A D 控制左右方向，P 键暂停。'],
      ],
    };
  }

  hud = () =>
    this.core.mode === 'race'
      ? [['meters', '高度'], ['time', '用时'], ['best', '最快']]
      : [['meters', '高度'], ['score', '得分'], ['best', '最高']];

  pads = [
    { id: 'left', label: '往左跳', icon: 'left' },
    { id: 'right', label: '往右跳', icon: 'right' },
  ];

  start(mode, saved) {
    this.demo = false;
    this.core = saved || new Jump(mode);
    if (!saved) store.del('jump.save');
    this.fx.clear();
    this.debris = [];
    this.ending = 0;
    this.saveWait = 0;
    this.release();
    this.ui.hud(this.hud());
    this.refresh();
  }

  release() {
    this.cancelTouch?.();
    this.held.clear();
    this.core.setDir(0);
    this.core.clearSteer();
  }

  pause() {
    this.release();
    this.keep();
  }

  keep() {
    if (this.demo) return;
    const s = this.core.save();
    if (s) store.set('jump.save', s);
  }

  layout(aw, ah, dpr) {
    const k = Math.min(aw / VIEW_W, ah / VIEW_H, 1.55);
    this.canvas.style.width = `${Math.floor(VIEW_W * k)}px`;
    this.canvas.style.height = `${Math.floor(VIEW_H * k)}px`;
    this.css = k;
    this.k = k * dpr;
    this.canvas.width = Math.round(VIEW_W * this.k);
    this.canvas.height = Math.round(VIEW_H * this.k);
    this.cache.clear();
    this.bg = null;
  }

  syncDir() {
    const dir = [...this.held.values()].at(-1) ?? 0;
    this.core.setDir(dir);
  }

  act(id, down = true, source = id) {
    if (id !== 'left' && id !== 'right') return;
    if (down) this.held.set(source, id === 'left' ? -1 : 1);
    else this.held.delete(source);
    this.syncDir();
  }

  key(code, down, repeat) {
    const id = { ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right' }[code];
    if (!id) return false;
    if (!repeat) this.act(id, down, code);
    return true;
  }

  bindTouch() {
    let p = null;
    this.cancelTouch = () => {
      p = null;
      this.held.delete('touch');
      this.core?.clearSteer();
      this.syncDir();
    };
    const pos = (e) => canvasPoint(this.canvas, e, VIEW_W, VIEW_H);

    this.canvas.addEventListener('pointerdown', (e) => {
      if (!this.ui.running() || p || e.button !== 0 || this.core.over) return;
      const [x, y] = pos(e);
      p = { id: e.pointerId, sx: x, sy: y, dragging: false };
      this.held.set('touch', x < VIEW_W / 2 ? -1 : 1);
      this.syncDir();
      try {
        this.canvas.setPointerCapture(e.pointerId);
      } catch (_) {}
    });

    this.canvas.addEventListener('pointermove', (e) => {
      if (!p || p.id !== e.pointerId || !this.ui.running()) return;
      const [x] = pos(e);
      if (!p.dragging && Math.abs(x - p.sx) >= 12) {
        p.dragging = true;
        this.held.delete('touch');
      }
      if (p.dragging) {
        this.core.steerTo(x);
      }
    });

    const end = (e) => {
      if (!p || p.id !== e.pointerId) return;
      p = null;
      this.held.delete('touch');
      this.core.clearSteer();
      this.syncDir();
    };
    this.canvas.addEventListener('pointerup', end);
    this.canvas.addEventListener('pointercancel', end);
    this.canvas.addEventListener('lostpointercapture', end);
  }

  frame(dt, running) {
    this.clock += dt;
    this.fx.tick(dt);
    for (const d of this.debris) {
      d.t -= dt;
      d.vy += 820 * dt;
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      d.rot += d.vr * dt;
    }
    this.debris = this.debris.filter((d) => d.t > 0);

    if (running) {
      this.core.tick(dt);
      if (this.core.rocketT > 0 && Math.random() < 0.65) {
        const sy = this.core.y - this.core.camY;
        this.fx.burst(this.core.x, sy + 6, ['#FFD670', '#FF9C6E', '#FFFDF7'], 2, 120);
      }
      this.saveWait += dt;
      if (this.saveWait > 2.5 && !this.core.over) {
        this.saveWait = 0;
        this.keep();
      }
    }

    this.handle(this.core.takeEvents());
    if (this.ending > 0 && (this.ending -= dt) <= 0) this.finish();
    if (running) this.refresh();
    this.draw();
  }

  handle(events) {
    const c = this.core;
    for (const e of events) {
      const sy = e.y !== undefined ? e.y - c.camY : VIEW_H / 2;
      if (e.t === 'bounce') {
        play('bounce');
        this.fx.burst(e.x, sy, ['#FFF6D6', '#E9C69D'], 4, 80);
      }
      if (e.t === 'fragile') {
        play('bounce');
        play('push');
        buzz(8);
        this.fx.burst(e.x, sy, ['#D9A673', '#BA8550', '#FFF3DF'], 8, 140);
        for (const s of [-1, 1]) {
          this.debris.push({
            x: e.x + s * (e.w * 0.22),
            y: e.y,
            w: e.w * 0.48,
            vx: s * (55 + Math.random() * 45),
            vy: -40 + Math.random() * 40,
            rot: 0,
            vr: s * (2.6 + Math.random() * 2),
            t: 0.7,
          });
        }
      }
      if (e.t === 'spring') {
        play('spring');
        buzz(14);
        this.fx.burst(e.x, sy, ['#FFA9A3', '#FFD670', '#FFFDF7'], 10, 170);
        this.fx.word('弹～！', e.x, sy - 20, { size: 22, color: '#FFD670', life: 0.85 });
      }
      if (e.t === 'rocket') {
        play('level');
        play('meow');
        buzz([18, 25, 35]);
        this.fx.shake = 0.35;
        this.fx.burst(e.x, sy, ['#8FD9C6', '#FFD670', '#FF8E72'], 16, 220);
        this.fx.word('猫薄荷冲刺！', VIEW_W / 2, 160, { size: 26, color: '#9FE3D8', life: 1.2 });
        this.ui.say('背上猫薄荷喷气包，直冲云霄');
      }
      if (e.t === 'fish') {
        play('eat');
        buzz(8);
        this.fx.burst(e.x, sy, ['#8FD9C6', '#FFD670'], 8, 140);
        this.fx.word('+50', e.x, sy - 12, { size: 19, color: '#9FE3D8', life: 0.75 });
      }
      if (e.t === 'win') {
        play('win');
        buzz([25, 30, 50]);
        this.release();
        this.fx.burst(VIEW_W / 2, 180, ['#FFD670', '#FFA9A3', '#8FD9C6', '#FFFDF7'], 28, 240);
        this.fx.word('到云端猫窝啦！', VIEW_W / 2, 210, { size: 28, color: '#FFD670', life: 1.3 });
        this.ending = 1.0;
      }
      if (e.t === 'over') {
        play('over');
        buzz([30, 40]);
        this.release();
        this.ending = 0.85;
      }
    }
  }

  refresh() {
    const c = this.core;
    const isRace = c.mode === 'race';
    this.ui.set('meters', isRace ? `${Math.min(c.meters, RACE_GOAL)}/${RACE_GOAL} 米` : `${c.meters} 米`);
    if (isRace) {
      this.ui.set('time', clock(c.time, true));
      const best = store.best('jump.race');
      this.ui.set('best', best ? clock(best, true) : '还没有');
    } else {
      this.ui.set('score', c.score);
      const best = store.best(`jump.${c.mode}`);
      this.ui.set('best', `${Math.max(best, c.meters)} 米`);
    }
  }

  finish() {
    const c = this.core;
    store.del('jump.save');
    const isRace = c.mode === 'race';
    const fresh = isRace
      ? c.won && store.record('jump.race', Math.round(c.time * 100) / 100, true)
      : store.record(`jump.${c.mode}`, c.meters);
    const got = earn({
      top: {
        jumpBest: c.meters,
        jumpRocket: isRace && c.won ? 1200 : c.meters,
      },
    });
    this.ui.result({
      title: c.won ? '窝进云端大猫窝！' : isRace ? '差一点就到云端啦' : c.meters >= 500 ? '爬得好高呀！' : '扑通掉回猫垫上',
      record: fresh,
      win: c.won || (!isRace && fresh),
      rows: isRace
        ? [['高度', `${Math.min(c.meters, RACE_GOAL)} 米`], ['用时', clock(c.time, true)], ['小鱼干', `${c.fish} 条`]]
        : [['最高高度', `${c.meters} 米`], ['总得分', c.score], ['小鱼干', `${c.fish} 条`]],
      stickers: got,
      again: () => this.start(c.mode),
    });
  }

  pic(key, w, h, paint) {
    if (!this.cache.has(key)) this.cache.set(key, { c: sprite(w, h, this.k, paint), w, h });
    return this.cache.get(key);
  }

  drawBackdrop(g) {
    const c = this.core;
    const dark = isDark();
    const edge = dark ? '#090e0c' : INK;
    const [topCol, botCol] = skyColors(c.meters, dark);

    const sky = g.createLinearGradient(0, 0, 0, VIEW_H);
    sky.addColorStop(0, topCol);
    sky.addColorStop(1, botCol);
    g.fillStyle = sky;
    g.fillRect(0, 0, VIEW_W, VIEW_H);

    // 低处：温馨客厅墙裙与猫爪暗纹（0 ~ 180m）
    if (c.meters < 220) {
      const a = clamp(1 - c.meters / 200, 0, 1);
      g.save();
      g.globalAlpha = a * (dark ? 0.08 : 0.1);
      const pawColor = dark ? '#e6dfd2' : '#9c7d58';
      const shift = ((-c.camY * 0.35) % 120 + 120) % 120;
      for (let y = -120 + shift; y < VIEW_H + 60; y += 120) {
        for (let x = 44; x < VIEW_W; x += 104) {
          g.save();
          g.translate(x + ((Math.round((y - shift) / 120) & 1) ? 46 : 0), y);
          g.rotate(-0.2);
          drawPaw(g, 20, pawColor);
          g.restore();
        }
      }
      g.restore();

      const wainscotY = 470 - c.camY;
      if (wainscotY < VIEW_H + 40) {
        g.fillStyle = dark ? '#241d17' : '#EAD4B2';
        g.fillRect(0, wainscotY, VIEW_W, VIEW_H - wainscotY + 60);
        g.fillStyle = edge;
        g.fillRect(0, wainscotY, VIEW_W, 3);
        g.strokeStyle = dark ? 'rgba(255,255,255,.06)' : 'rgba(110,72,34,.18)';
        g.lineWidth = 2;
        for (let x = 28; x < VIEW_W; x += 56) {
          rr(g, x - 18, wainscotY + 14, 36, 90, 6);
          g.stroke();
        }
      }
    }

    // 中空：阳光高窗与斜照暖光（150m ~ 580m）
    if (c.meters > 110 && c.meters < 640) {
      const a = Math.sin(clamp((c.meters - 110) / 530, 0, 1) * Math.PI);
      g.save();
      g.globalAlpha = a * (dark ? 0.1 : 0.28);
      g.fillStyle = dark ? '#F5CE85' : '#FFF7C2';
      g.beginPath();
      g.moveTo(40, 0);
      g.lineTo(145, 0);
      g.lineTo(295, VIEW_H);
      g.lineTo(160, VIEW_H);
      g.closePath();
      g.fill();
      g.restore();
    }

    // 高处：屋顶霞云（240m 以上始终有轻盈云朵飘过）
    if (c.meters > 180) {
      const a = clamp((c.meters - 180) / 180, 0, 1);
      const shift = ((-c.camY * 0.28) % 260 + 260) % 260;
      g.save();
      g.globalAlpha = a * (c.meters > 850 ? 0.35 : 0.78);
      for (let i = -1; i < 3; i++) {
        const cy = i * 260 + shift;
        const cx = (i & 1) ? 305 : 95;
        this.drawCloud(g, cx, cy, dark);
      }
      g.restore();
    }

    // 星夜猫城堡（720m 以上闪烁星光与猫耳弯月）
    if (c.meters > 680) {
      const a = clamp((c.meters - 680) / 260, 0, 1);
      g.save();
      g.globalAlpha = a;
      // 猫耳小月亮
      const mx = 322;
      const my = 88;
      g.fillStyle = '#FFE484';
      g.beginPath();
      g.arc(mx, my, 26, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = topCol;
      g.beginPath();
      g.arc(mx + 10, my - 6, 21, 0, Math.PI * 2);
      g.fill();

      const shift = ((-c.camY * 0.16) % 200 + 200) % 200;
      g.fillStyle = '#FFF4B8';
      for (let i = 0; i < 14; i++) {
        const sx = (i * 73 + 29) % (VIEW_W - 30) + 15;
        const sy = ((i * 97 + shift) % (VIEW_H + 40)) - 20;
        const pulse = this.ui.calm ? 1 : 0.65 + 0.35 * Math.sin(this.clock * 3.2 + i);
        const r = (i % 3 === 0 ? 4.2 : 2.6) * pulse;
        g.beginPath();
        g.moveTo(sx, sy - r * 1.5);
        g.lineTo(sx + r * 0.55, sy - r * 0.55);
        g.lineTo(sx + r * 1.5, sy);
        g.lineTo(sx + r * 0.55, sy + r * 0.55);
        g.lineTo(sx, sy + r * 1.5);
        g.lineTo(sx - r * 0.55, sy + r * 0.55);
        g.lineTo(sx - r * 1.5, sy);
        g.lineTo(sx - r * 0.55, sy - r * 0.55);
        g.closePath();
        g.fill();
      }
      g.restore();
    }

    // 高度里程碑刻度线（每 100 米一道柔和横标）
    const firstMark = Math.max(100, Math.floor((c.startY - (c.camY + VIEW_H)) / (100 * PX_PER_METER)) * 100);
    const lastMark = Math.ceil((c.startY - c.camY) / (100 * PX_PER_METER)) * 100;
    for (let m = firstMark; m <= lastMark; m += 100) {
      if (m <= 0) continue;
      const sy = c.startY - m * PX_PER_METER - c.camY;
      if (sy < -20 || sy > VIEW_H + 20) continue;
      const night = c.meters > 780 || dark;
      g.strokeStyle = night ? 'rgba(255,248,225,.16)' : 'rgba(30,42,36,.13)';
      g.lineWidth = 1.5;
      g.setLineDash([6, 6]);
      g.beginPath();
      g.moveTo(14, sy);
      g.lineTo(VIEW_W - 14, sy);
      g.stroke();
      g.setLineDash([]);
      rr(g, 12, sy - 11, 58, 22, 11);
      g.fillStyle = night ? 'rgba(20,28,38,.72)' : 'rgba(255,253,247,.85)';
      g.fill();
      text(g, `${m}m`, 41, sy, 12, night ? '#E9E2D0' : '#5B6358', { weight: 800 });
    }
  }

  drawCloud(g, x, y, dark) {
    g.save();
    g.translate(x, y);
    g.fillStyle = dark ? '#27333A' : '#FFFDF7';
    g.strokeStyle = dark ? '#0D1417' : 'rgba(30,42,36,.22)';
    g.lineWidth = 2;
    g.beginPath();
    g.arc(-26, 4, 18, Math.PI * 0.5, Math.PI * 1.6);
    g.arc(-4, -8, 24, Math.PI * 0.95, Math.PI * 1.95);
    g.arc(24, 0, 19, Math.PI * 1.2, Math.PI * 0.5);
    g.closePath();
    g.fill();
    g.stroke();
    g.restore();
  }

  drawPlatform(g, p, dark) {
    const edge = dark ? '#090e0c' : INK;
    const sy = p.y - this.core.camY + (p.boing > 0 ? Math.sin((p.boing / 0.34) * Math.PI) * 5 : 0);
    const hw = p.w / 2;

    if (p.type === 'goal') {
      // 1000 米云端大猫窝
      g.save();
      g.translate(p.x, sy);
      rr(g, -hw, 3, p.w, 24, 12);
      g.fillStyle = 'rgba(0,0,0,.22)';
      g.fill();
      rr(g, -hw, -4, p.w, 24, 12);
      g.fillStyle = '#FFD670';
      g.fill();
      g.strokeStyle = edge;
      g.lineWidth = 2.6;
      g.stroke();
      for (let x = -hw + 26; x <= hw - 26; x += 36) {
        g.beginPath();
        g.arc(x, -5, 16, Math.PI, 0);
        g.fillStyle = '#FFFDF7';
        g.fill();
        g.strokeStyle = edge;
        g.lineWidth = 2.2;
        g.stroke();
      }
      text(g, '1000m 云端大猫窝', 0, 8, 13, INK, { weight: 900 });
      g.restore();
      return;
    }

    g.save();
    g.translate(p.x, sy);
    // 硬阴影
    rr(g, -hw + 2, 4, p.w, 16, 8);
    g.fillStyle = dark ? 'rgba(0,0,0,.45)' : 'rgba(30,42,36,.2)';
    g.fill();

    if (p.type === 'wood' || p.type === 'base') {
      // 剑麻猫爬架踏板
      rr(g, -hw, 0, p.w, 16, 8);
      g.fillStyle = dark ? '#8C6743' : '#E7BD88';
      g.fill();
      g.save();
      g.clip();
      g.fillStyle = dark ? '#6E4E30' : '#C9965E';
      g.fillRect(-hw, 10, p.w, 6);
      g.fillStyle = 'rgba(255,255,255,.3)';
      g.fillRect(-hw, 0, p.w, 4);
      // 剑麻斜绳纹
      g.strokeStyle = dark ? 'rgba(40,24,10,.45)' : 'rgba(130,82,36,.32)';
      g.lineWidth = 2;
      for (let x = -hw + 10; x < hw - 6; x += 11) {
        g.beginPath();
        g.moveTo(x, 1);
        g.lineTo(x - 5, 15);
        g.stroke();
      }
      g.restore();
      rr(g, -hw, 0, p.w, 16, 8);
      g.strokeStyle = edge;
      g.lineWidth = 2.4;
      g.stroke();
    } else if (p.type === 'move') {
      // 滑行扫地机
      rr(g, -hw, 0, p.w, 17, 9);
      g.fillStyle = dark ? '#4F6D7A' : '#8FD9C6';
      g.fill();
      g.save();
      g.clip();
      g.fillStyle = dark ? '#374E58' : '#5BB59F';
      g.fillRect(-hw, 10, p.w, 7);
      g.fillStyle = 'rgba(255,255,255,.36)';
      g.fillRect(-hw, 0, p.w, 4);
      g.restore();
      rr(g, -hw, 0, p.w, 17, 9);
      g.strokeStyle = edge;
      g.lineWidth = 2.4;
      g.stroke();
      // 扫地机指示灯与小边刷
      g.beginPath();
      g.arc(0, 8.5, 4, 0, Math.PI * 2);
      g.fillStyle = '#FFD670';
      g.fill();
      g.strokeStyle = edge;
      g.lineWidth = 1.6;
      g.stroke();
      const spin = this.ui.calm ? 0.4 : this.clock * 9;
      for (const s of [-1, 1]) {
        g.strokeStyle = edge;
        g.lineWidth = 1.8;
        g.beginPath();
        g.moveTo(s * (hw - 7), 16);
        g.lineTo(s * (hw - 7) + Math.cos(spin) * 6, 19);
        g.stroke();
      }
    } else if (p.type === 'fragile') {
      // 脆皮快递盒
      rr(g, -hw, 0, p.w, 17, 5);
      g.fillStyle = dark ? '#7A593A' : '#D9A773';
      g.fill();
      g.save();
      g.clip();
      g.fillStyle = dark ? '#5E4229' : '#B88450';
      g.fillRect(-hw, 11, p.w, 6);
      // 封箱胶带
      g.fillStyle = dark ? '#C29B61' : '#FFF1CC';
      g.fillRect(-10, 0, 20, 9);
      g.restore();
      rr(g, -hw, 0, p.w, 17, 5);
      g.strokeStyle = edge;
      g.lineWidth = 2.3;
      g.stroke();
      // 脆皮裂纹提示
      g.strokeStyle = edge;
      g.lineWidth = 1.6;
      g.beginPath();
      g.moveTo(-2, 3);
      g.lineTo(3, 8);
      g.lineTo(-3, 12);
      g.lineTo(2, 16);
      g.stroke();
    }

    // 踏板上的道具
    if (p.item === 'cushion') {
      const stretch = p.boing > 0 ? Math.sin((p.boing / 0.34) * Math.PI) * 7 : 0;
      g.strokeStyle = edge;
      g.lineWidth = 2.2;
      g.beginPath();
      g.moveTo(-7, 0);
      g.lineTo(7, -4 - stretch * 0.5);
      g.lineTo(-7, -8 - stretch);
      g.stroke();
      rr(g, -16, -17 - stretch, 32, 11, 6);
      g.fillStyle = '#FFA9A3';
      g.fill();
      g.strokeStyle = edge;
      g.lineWidth = 2.2;
      g.stroke();
      g.fillStyle = 'rgba(255,255,255,.45)';
      g.fillRect(-10, -15 - stretch, 20, 3);
    } else if (p.item === 'rocket' && !p.itemTaken) {
      g.save();
      g.translate(0, -18 + (this.ui.calm ? 0 : Math.sin(this.clock * 4.5 + p.id) * 2.5));
      this.drawRocketPack(g, 1, edge);
      g.restore();
    } else if (p.item === 'fish' && !p.itemTaken) {
      const bob = this.ui.calm ? 0 : Math.sin(this.clock * 4 + p.id) * 3.5;
      g.save();
      g.translate(0, -26 + bob);
      g.beginPath();
      g.arc(0, 0, 15, 0, Math.PI * 2);
      g.fillStyle = dark ? 'rgba(255,214,112,.16)' : 'rgba(255,214,112,.34)';
      g.fill();
      drawFish(g, 24, '#8FD9C6', edge);
      g.restore();
    }

    g.restore();
  }

  drawRocketPack(g, s, edge) {
    g.save();
    g.scale(s, s);
    for (const side of [-1, 1]) {
      rr(g, side * 8 - 6, -11, 12, 22, 5);
      g.fillStyle = '#8FD9C6';
      g.fill();
      g.strokeStyle = edge;
      g.lineWidth = 2.2;
      g.stroke();
      g.fillStyle = '#FF7A68';
      g.fillRect(side * 8 - 4, -3, 8, 5);
    }
    rr(g, -6, -7, 12, 14, 4);
    g.fillStyle = '#FFD670';
    g.fill();
    g.strokeStyle = edge;
    g.lineWidth = 2;
    g.stroke();
    g.restore();
  }

  drawDebris(g, dark) {
    const edge = dark ? '#090e0c' : INK;
    for (const d of this.debris) {
      const sy = d.y - this.core.camY;
      g.save();
      g.globalAlpha = Math.min(1, d.t * 2.2);
      g.translate(d.x, sy);
      g.rotate(d.rot);
      rr(g, -d.w / 2, -6, d.w, 12, 3);
      g.fillStyle = dark ? '#7A593A' : '#D9A773';
      g.fill();
      g.strokeStyle = edge;
      g.lineWidth = 2;
      g.stroke();
      g.restore();
    }
  }

  // 画跳跃中的圆滚滚胖胖：上升伸爪竖耳、下落揣爪找落点、喷气包喷星星火苗
  drawPangpang(g, x, sy, dark) {
    const c = this.core;
    const coat = COATS.punpun;
    const edge = dark ? '#090e0c' : coat.rim;
    const rising = c.vy < 0;
    const rocketing = c.rocketT > 0;
    const mood = rocketing ? 'happy' : c.vy > 680 ? 'shock' : rising ? 'happy' : 'open';

    g.save();
    g.translate(x, sy);
    if (c.facing < 0) g.scale(-1, 1);

    const stretch = rocketing ? 1.08 : clamp(1 - c.vy * 0.00014, 0.91, 1.09);
    g.scale(2 - stretch, stretch);

    // 猫薄荷喷气包与尾焰
    if (rocketing) {
      g.save();
      g.translate(-14, -22);
      const flick = this.ui.calm ? 1 : 0.85 + Math.sin(this.clock * 38) * 0.22;
      g.beginPath();
      g.moveTo(-8, 10);
      g.lineTo(0, 34 * flick);
      g.lineTo(8, 10);
      g.closePath();
      g.fillStyle = '#FF7A45';
      g.fill();
      g.beginPath();
      g.moveTo(-4, 10);
      g.lineTo(0, 23 * flick);
      g.lineTo(4, 10);
      g.closePath();
      g.fillStyle = '#FFE37A';
      g.fill();
      this.drawRocketPack(g, 0.95, edge);
      g.restore();
    }

    // 尾巴
    g.lineCap = 'round';
    g.beginPath();
    const tailWag = this.ui.calm ? 0 : Math.sin(this.clock * 9) * 4;
    g.moveTo(-14, -12);
    g.quadraticCurveTo(-28, -16 + tailWag, -24, rising ? -4 : -26);
    g.strokeStyle = edge;
    g.lineWidth = 8.5;
    g.stroke();
    g.strokeStyle = coat.dark;
    g.lineWidth = 5.5;
    g.stroke();

    // 后脚小肉垫
    for (const lx of [-9, 8]) {
      g.beginPath();
      g.ellipse(lx, rising ? -2 : -4, 6.5, rising ? 7.5 : 5, 0, 0, Math.PI * 2);
      g.fillStyle = '#FFFDF9';
      g.fill();
      g.strokeStyle = edge;
      g.lineWidth = 2.1;
      g.stroke();
    }

    // 圆肚皮身体
    g.beginPath();
    g.ellipse(0, -19, 19, 16, 0, 0, Math.PI * 2);
    g.fillStyle = coat.bg;
    g.fill();
    g.strokeStyle = edge;
    g.lineWidth = 2.3;
    g.stroke();

    g.beginPath();
    g.ellipse(2, -17, 12, 11, 0, 0, Math.PI * 2);
    g.fillStyle = coat.face;
    g.fill();

    if (rocketing) {
      // 喷气包红色小背带
      g.strokeStyle = '#D8433A';
      g.lineWidth = 3.5;
      g.beginPath();
      g.moveTo(-14, -24);
      g.lineTo(13, -15);
      g.stroke();
    }

    // 前爪：上升时高举欢呼，下落时往下探准备踩踏板
    for (const px of [-12, 13]) {
      g.save();
      g.translate(px, rising ? -30 : -14);
      g.rotate(rising ? (px < 0 ? -0.45 : 0.45) : 0);
      g.beginPath();
      g.ellipse(0, 0, 5.5, 6.8, 0, 0, Math.PI * 2);
      g.fillStyle = '#FFFDF9';
      g.fill();
      g.strokeStyle = edge;
      g.lineWidth = 2;
      g.stroke();
      g.restore();
    }

    // 胖胖大脑袋
    g.save();
    g.translate(1, -36);
    drawHead(g, 17.5, 'punpun', mood);
    g.restore();

    g.restore();
  }

  draw() {
    if (!this.k) return;
    const g = this.canvas.getContext('2d');
    const c = this.core;
    const dark = isDark();

    g.setTransform(this.k, 0, 0, this.k, 0, 0);
    this.drawBackdrop(g);

    const [sx, sy] = this.fx.offset(this.ui.calm);
    g.save();
    g.translate(sx, sy);

    for (const p of c.platforms) {
      if (p.broken) continue;
      const py = p.y - c.camY;
      if (py < -60 || py > VIEW_H + 70) continue;
      this.drawPlatform(g, p, dark);
    }

    this.drawDebris(g, dark);

    const catSy = c.y - c.camY;
    this.drawPangpang(g, c.x, catSy, dark);
    // 穿墙边缘双影无缝过渡
    if (c.x < 28) this.drawPangpang(g, c.x + VIEW_W, catSy, dark);
    else if (c.x > VIEW_W - 28) this.drawPangpang(g, c.x - VIEW_W, catSy, dark);

    this.fx.draw(g, 10, VIEW_W - 10);
    g.restore();

    // 冲顶进度小胶囊（仅千米冲顶模式）
    if (c.mode === 'race' && !this.demo) {
      const pct = clamp(c.meters / RACE_GOAL, 0, 1);
      rr(g, VIEW_W - 22, 18, 10, 130, 5);
      g.fillStyle = dark ? 'rgba(15,22,20,.65)' : 'rgba(255,253,247,.82)';
      g.fill();
      g.strokeStyle = dark ? '#090e0c' : INK;
      g.lineWidth = 1.8;
      g.stroke();
      const fillH = Math.max(8, Math.round(124 * pct));
      rr(g, VIEW_W - 20, 18 + 127 - fillH, 6, fillH, 3);
      g.fillStyle = '#FFD670';
      g.fill();
    }
  }
}
