// 胖胖打砖块：客厅猫爬架画面、触控跟随与音效。核心规则在 brick-core.js
import {
  Brick,
  MODES,
  VIEW_W,
  VIEW_H,
  WALL_L,
  WALL_R,
  WALL_T,
  PADDLE_Y,
  PADDLE_H,
  PADDLE_WIDE_W,
  WIDE_DURATION,
  WHISKER_Y,
  ENDLESS_BOUNCE_STEP,
} from './brick-core.js';
import { INK, COATS, drawFish, drawPaw, rr, sprite, text } from './art.js';
import { play, buzz } from './audio.js';
import { store } from './store.js';
import { isDark } from './theme.js';
import { earn } from './stickers.js';
import { clamp } from './util.js';
import { canvasPoint } from './touch.js';
import { Fx } from './fx.js';

const YARN_COLORS = [
  { bg: '#EF6F6A', line: '#AE3631', hi: '#FFD7D4', tail: 'rgba(239,111,106,.55)' },
  { bg: '#F4B942', line: '#A66F0E', hi: '#FFF1BD', tail: 'rgba(244,185,66,.55)' },
  { bg: '#73CBB6', line: '#297362', hi: '#D9FAF0', tail: 'rgba(115,203,182,.55)' },
];

const DROP_STYLE = {
  wide: { bg: '#FFB870', label: '变长' },
  multi: { bg: '#EF6F6A', label: '三球' },
  catch: { bg: '#9FD8CB', label: '抱球' },
  fish: { bg: '#FFE07D', label: '鱼干' },
};

export class BrickGame {
  constructor({ canvas, ui }) {
    this.canvas = canvas;
    this.ui = ui;
    this.fx = new Fx();
    this.cache = new Map();
    this.heldKeys = new Map();
    this.trails = new WeakMap();
    this.core = new Brick('classic');
    this.visW = this.core.paddleW;
    this.squish = 0;
    this.hurtT = 0;
    this.t = 0;
    this.ending = 0;
    this.padFlags = '';
    this.countedBricks = 0;
    this.countedClears = 0;
    this.demo = true;
    this.bindTouch();
  }

  get intro() {
    const saved = Brick.restore(store.get('brick.save'));
    return {
      title: '胖胖打砖块',
      lead: '胖胖仰躺在地板上当软垫，用圆滚滚的肚皮把毛线球弹上猫爬架拆纸箱！',
      modes: Object.entries(MODES).map(([id, m]) => ({
        id,
        ...m,
        best: store.best(`brick.${id}`),
      })),
      resume: saved && {
        label: `接着上次（${MODES[saved.mode].name}，${saved.score} 分）`,
        go: () => this.start(saved.mode, saved),
      },
      help: [
        ['手机与鼠标', '按住画面左右滑动，胖胖会跟着手指走。球停在爪子上时，瞄准后松手或轻点发球。'],
        ['键盘', '← → 或 A D 左右移动，空格、↑ 或 W 发球，P 暂停。'],
        ['货架砖块', '快递纸箱一撞就开；鱼罐头要撞两下；黄金猫抓板必掉道具；软垫立柱撞不碎也不挡过关。'],
        ['掉落道具', '吃胖拉长（变宽 14 秒）、三球毛线、猫爪抱球（接住重瞄，4 秒自动弹出）、小鱼干（+50 分，每满 1500 分回 1 颗心）。'],
      ],
    };
  }

  hud = () => [
    ['score', '得分'],
    ['stage', '关卡'],
    ['lives', '体力'],
    ['best', '最高'],
  ];

  pads = [
    { id: 'left', label: '左移', icon: 'left' },
    { id: 'fire', label: '发球', icon: 'fire', main: true },
    { id: 'right', label: '右移', icon: 'right' },
  ];

  start(mode, saved) {
    this.demo = false;
    this.core = saved || new Brick(mode);
    if (!saved) store.del('brick.save');
    this.fx.clear();
    this.trails = new WeakMap();
    this.visW = this.core.paddleW;
    this.squish = 0;
    this.hurtT = 0;
    this.ending = 0;
    this.padFlags = '';
    this.release();
    this.countedBricks = this.core.broken;
    this.countedClears = this.core.stagesCleared;
    this.ui.hud(this.hud());
    this.ui.pads(this.pads);
    this.refresh();
  }

  release() {
    this.cancelTouch?.();
    this.heldKeys.clear();
    this.core.setDir(0);
  }

  pause() {
    this.release();
    this.keep();
  }

  syncStickers() {
    const c = this.core;
    const db = Math.max(0, c.broken - this.countedBricks);
    const dc = Math.max(0, c.stagesCleared - this.countedClears);
    if (!db && !dc) return [];
    this.countedBricks = c.broken;
    this.countedClears = c.stagesCleared;
    return earn({ add: { bricksBroken: db, brickClear: dc } });
  }

  keep() {
    if (this.demo) return;
    const s = this.core.save();
    if (s) store.set('brick.save', s);
    this.syncStickers();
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

  act(id, down = true, source = id) {
    const c = this.core;
    if (id === 'left' || id === 'right') {
      if (down) this.heldKeys.set(source, id === 'left' ? -1 : 1);
      else this.heldKeys.delete(source);
      const dir = [...this.heldKeys.values()].at(-1) ?? 0;
      c.setDir(dir);
      return;
    }
    if (!down) return;
    if (id === 'fire') {
      c.launch();
    }
  }

  key(code, down, repeat) {
    const id = {
      ArrowLeft: 'left',
      KeyA: 'left',
      ArrowRight: 'right',
      KeyD: 'right',
      Space: 'fire',
      ArrowUp: 'fire',
      KeyW: 'fire',
    }[code];
    if (!id) return false;
    if (!repeat) this.act(id, down, code);
    return true;
  }

  bindTouch() {
    let ptr = null;
    this.cancelTouch = () => {
      ptr = null;
    };
    const pos = (e) => canvasPoint(this.canvas, e, VIEW_W, VIEW_H);

    this.canvas.addEventListener('pointerdown', (e) => {
      if (!this.ui.running() || ptr || e.button !== 0 || this.core.over) return;
      const [x, y] = pos(e);
      ptr = { id: e.pointerId, sx: x, sy: y, dockedAtDown: this.core.hasDockedBall() };
      this.core.moveTo(x);
      try {
        this.canvas.setPointerCapture(e.pointerId);
      } catch (_) {}
    });

    this.canvas.addEventListener('pointermove', (e) => {
      if (!ptr || ptr.id !== e.pointerId || !this.ui.running()) return;
      const [x] = pos(e);
      this.core.moveTo(x);
    });

    const end = (e) => {
      if (!ptr || ptr.id !== e.pointerId) return;
      const wasDocked = ptr.dockedAtDown;
      ptr = null;
      if (e.type === 'pointerup' && this.ui.running()) {
        const [x] = pos(e);
        this.core.moveTo(x);
        if (wasDocked || this.core.hasDockedBall()) {
          this.core.launch();
        }
      }
    };

    this.canvas.addEventListener('pointerup', end);
    this.canvas.addEventListener('pointercancel', end);
    this.canvas.addEventListener('lostpointercapture', end);
  }

  frame(dt, running) {
    const c = this.core;
    this.t += dt;
    this.squish = Math.max(0, this.squish - dt * 4.5);
    this.hurtT = Math.max(0, this.hurtT - dt * 2);
    this.visW += (c.paddleW - this.visW) * Math.min(1, dt * 14);
    this.fx.tick(dt);

    if (running) {
      c.tick(dt);
      for (const b of c.balls) {
        let tr = this.trails.get(b);
        if (!tr) {
          tr = [];
          this.trails.set(b, tr);
        }
        if (b.docked) {
          tr.length = 0;
        } else {
          const last = tr[tr.length - 1];
          if (!last || Math.hypot(b.x - last.x, b.y - last.y) >= 3.5) {
            tr.push({ x: b.x, y: b.y });
            if (tr.length > 12) tr.shift();
          }
        }
      }
    }

    this.handle(c.takeEvents());
    if (this.ending > 0 && (this.ending -= dt) <= 0) this.finish();
    if (running) this.refresh();
    this.draw();
  }

  handle(events) {
    const c = this.core;
    for (const e of events) {
      if (e.t === 'launch') {
        play('bounce');
        this.squish = 0.7;
      } else if (e.t === 'paddle') {
        play('bounce');
        this.squish = 1;
      } else if (e.t === 'catch') {
        play('hold');
        this.squish = 0.85;
        this.fx.word('抱住啦！', e.x, e.y - 16, { size: 17, color: '#9FE3D8', life: 0.75 });
      } else if (e.t === 'pillar') {
        play('bonk');
        this.fx.burst(e.x, e.y, '#D5CBB8', 4, 80);
      } else if (e.t === 'crack') {
        play('stone');
        this.fx.burst(e.x, e.y, '#9FD8CB', 5, 110);
      } else if (e.t === 'break') {
        play('pop', Math.min(9, e.combo - 1));
        buzz(8);
        const col = e.type === 'gold' ? ['#FFD166', '#FFF3B0'] : e.type === 'tin' ? ['#8ED5C5', '#E8F7F3'] : ['#DFAF7B', '#F5DCAB'];
        this.fx.burst(e.x, e.y, col, e.type === 'gold' ? 12 : 7, 150);
        if (e.combo >= 4) {
          this.fx.word(`连撞 ×${e.combo}`, e.x, e.y - 8, { size: 18, color: '#FFD670', life: 0.8 });
        }
      } else if (e.t === 'powerup') {
        play('eat');
        buzz(12);
        const msg = {
          wide: '吃胖拉长！',
          multi: '三球毛线！',
          catch: '猫爪抱球！',
          fish: '小鱼干 +50',
        }[e.kind];
        this.fx.word(msg, e.x, e.y - 24, { size: 21, color: '#FFD670', life: 1.05 });
        this.ui.say(msg);
      } else if (e.t === 'robo') {
        play('bonk');
        buzz(10);
        this.fx.burst(e.x, e.y, ['#9FD8CB', '#FFD166'], 9, 140);
        this.fx.word('叮！掉鱼干', e.x, e.y - 22, { size: 17, color: '#FFE07D', life: 0.85 });
      } else if (e.t === 'slide') {
        play('push');
        this.fx.shake = Math.max(this.fx.shake, 0.14);
      } else if (e.t === 'heart') {
        play('level');
        this.fx.word('体力 +1 ♥', VIEW_W / 2, 220, { size: 26, color: '#FFB5C2', life: 1.3 });
        this.ui.say('体力恢复了一颗心');
      } else if (e.t === 'stageClear') {
        play('clear', 3);
        buzz([18, 26, 36]);
        this.fx.shake = 0.25;
        this.fx.burst(VIEW_W / 2, 160, ['#FFD166', '#EF6F6A', '#8FD9C6'], 22, 220);
        this.fx.word(`第 ${e.stage} 关清空 +${e.bonus}`, VIEW_W / 2, 210, { size: 26, color: '#FFD670', life: 1.4 });
        this.ui.say(`第 ${e.stage} 关货架清空，奖赏 ${e.bonus} 分`);
        const got = this.syncStickers();
        if (got.length) {
          play('sticker');
          this.fx.word(`拿到贴纸：${got.map((s) => s.name).join('、')}`, VIEW_W / 2, 252, { size: 18, color: '#9FE3D8', life: 1.8 });
        }
        this.keep();
      } else if (e.t === 'hurt') {
        play('miss');
        buzz([30, 30]);
        this.hurtT = 1;
        this.fx.shake = 0.35;
        this.fx.word('球掉啦…', c.paddleX, PADDLE_Y - 36, { size: 21, color: '#FFB08A', life: 1.1 });
        this.ui.say(`还剩 ${e.lives} 颗心`);
        this.keep();
      } else if (e.t === 'over') {
        play('over');
        buzz([45, 35, 65]);
        this.hurtT = 1.4;
        this.fx.shake = 0.55;
        if (e.reason === 'whiskers') {
          this.fx.word('压到胡须啦！', VIEW_W / 2, WHISKER_Y - 24, { size: 26, color: '#FF9C8A', life: 1.3 });
        }
        this.release();
        this.ending = 1.05;
      }
    }
  }

  refresh() {
    const c = this.core;
    const docked = c.hasDockedBall();
    const flag = String(docked);
    if (flag !== this.padFlags) {
      this.padFlags = flag;
      this.ui.pad('fire', { off: !docked });
    }
    this.ui.set('score', c.score);
    if (c.mode === 'endless') {
      const waves = Math.floor(c.paddleBounces / ENDLESS_BOUNCE_STEP) + 1;
      this.ui.set('stage', `${waves} 层`);
    } else {
      this.ui.set('stage', `第 ${c.stage} 关`);
    }
    this.ui.hearts('lives', c.lives, 3);
    this.ui.set('best', Math.max(store.best(`brick.${c.mode}`), c.score));
  }

  finish() {
    const c = this.core;
    store.del('brick.save');
    const fresh = store.record(`brick.${c.mode}`, c.score);
    const got = this.syncStickers();
    this.ui.result({
      title: c.stagesCleared > 0 ? '拆了满满一地纸箱！' : '胖胖肚皮弹累啦',
      record: fresh,
      win: c.stagesCleared > 0,
      rows: [
        ['得分', c.score],
        ['撞开纸箱', `${c.broken} 个`],
        c.mode === 'endless'
          ? ['撑过层数', `${Math.floor(c.paddleBounces / ENDLESS_BOUNCE_STEP) + 1} 层`]
          : ['清空货架', `${c.stagesCleared} 关`],
      ],
      stickers: got,
      again: () => this.start(c.mode),
    });
  }

  // ---------- 画面 ----------
  pic(key, w, h, paint) {
    if (!this.cache.has(key)) this.cache.set(key, sprite(w, h, this.k, paint));
    return this.cache.get(key);
  }

  paintBg() {
    const dark = isDark();
    const edge = dark ? '#090e0c' : INK;
    this.bg = sprite(VIEW_W, VIEW_H, this.k, (g) => {
      g.translate(-VIEW_W / 2, -VIEW_H / 2);
      // 书房木框外墙
      g.fillStyle = dark ? '#2a2018' : '#C99867';
      g.fillRect(0, 0, VIEW_W, VIEW_H);

      // 室内米白墙纸底面
      rr(g, WALL_L - 2, WALL_T - 2, WALL_R - WALL_L + 4, VIEW_H - WALL_T + 14, 10);
      g.fillStyle = edge;
      g.fill();
      rr(g, WALL_L, WALL_T, WALL_R - WALL_L, VIEW_H - WALL_T + 12, 8);
      const wall = g.createLinearGradient(0, WALL_T, 0, VIEW_H);
      wall.addColorStop(0, dark ? '#192320' : '#FFFDF7');
      wall.addColorStop(0.84, dark ? '#151d1a' : '#F6ECDA');
      wall.addColorStop(1, dark ? '#261d15' : '#E7C89E');
      g.fillStyle = wall;
      g.fill();

      // 墙纸淡淡竖条纹与斜阳光
      g.save();
      rr(g, WALL_L, WALL_T, WALL_R - WALL_L, VIEW_H - WALL_T, 8);
      g.clip();
      g.fillStyle = dark ? 'rgba(255,255,255,.018)' : 'rgba(190,145,90,.07)';
      for (let x = WALL_L + 14; x < WALL_R; x += 28) {
        g.fillRect(x, WALL_T, 10, VIEW_H - 90);
      }
      g.fillStyle = dark ? 'rgba(245,205,130,.05)' : 'rgba(255,245,190,.35)';
      g.beginPath();
      g.moveTo(70, WALL_T);
      g.lineTo(175, WALL_T);
      g.lineTo(310, VIEW_H);
      g.lineTo(170, VIEW_H);
      g.fill();

      // 背景木书架横隔板装饰（衬托砖块货架）
      for (const sy of [102, 174, 246]) {
        g.fillStyle = dark ? 'rgba(12,16,14,.35)' : 'rgba(145,98,52,.13)';
        g.fillRect(WALL_L + 8, sy, WALL_R - WALL_L - 16, 5);
      }

      // 底部木地板踢脚线
      const floorY = PADDLE_Y + 14;
      g.fillStyle = dark ? '#36271b' : '#DFB480';
      g.fillRect(WALL_L, floorY, WALL_R - WALL_L, VIEW_H - floorY);
      g.fillStyle = dark ? 'rgba(0,0,0,.35)' : 'rgba(90,52,18,.22)';
      g.fillRect(WALL_L, floorY, WALL_R - WALL_L, 3);
      g.restore();
    });
  }

  brickSprite(type, hp) {
    const dark = isDark();
    const key = `br:${type}:${hp}:${dark ? 1 : 0}`;
    const w = 44;
    const h = 24;
    return this.pic(key, w, h, (g) => {
      const bw = 40;
      const bh = 20;
      const x = -bw / 2;
      const y = -bh / 2;
      const edge = dark ? '#090e0c' : INK;

      if (type === 'box') {
        rr(g, x, y, bw, bh, 5);
        g.fillStyle = dark ? '#b88655' : '#DFAF7B';
        g.fill();
        g.save();
        g.clip();
        g.fillStyle = dark ? 'rgba(255,245,225,.16)' : 'rgba(255,255,255,.34)';
        g.fillRect(x, y, bw, 4);
        g.fillStyle = dark ? 'rgba(40,22,8,.28)' : 'rgba(120,68,24,.2)';
        g.fillRect(x, y + bh - 4, bw, 4);
        // 封箱胶带
        g.fillStyle = dark ? '#dfc189' : '#F7E0B2';
        g.fillRect(-5, y, 10, bh * 0.56);
        g.strokeStyle = dark ? 'rgba(50,30,12,.45)' : 'rgba(110,66,26,.35)';
        g.lineWidth = 1.2;
        g.beginPath();
        g.moveTo(x + 4, 1);
        g.lineTo(x + bw - 4, 1);
        g.stroke();
        g.restore();
        rr(g, x, y, bw, bh, 5);
        g.strokeStyle = edge;
        g.lineWidth = 2;
        g.stroke();
      } else if (type === 'tin') {
        rr(g, x, y, bw, bh, 6);
        g.fillStyle = hp > 1 ? (dark ? '#5ca899' : '#8ED5C5') : (dark ? '#4c887d' : '#73B9AA');
        g.fill();
        g.save();
        g.clip();
        // 罐头上下银边
        g.fillStyle = dark ? '#c7d2ce' : '#F4F7F5';
        g.fillRect(x, y, bw, 3.5);
        g.fillRect(x, y + bh - 3.5, bw, 3.5);
        drawFish(g, 15, dark ? '#ffe082' : '#FFFDF7', edge);
        if (hp === 1) {
          // 第一下撞裂纹
          g.strokeStyle = edge;
          g.lineWidth = 1.7;
          g.beginPath();
          g.moveTo(-11, -9);
          g.lineTo(-5, -1);
          g.lineTo(-9, 6);
          g.moveTo(9, -8);
          g.lineTo(4, 1);
          g.lineTo(11, 8);
          g.stroke();
        }
        g.restore();
        rr(g, x, y, bw, bh, 6);
        g.strokeStyle = edge;
        g.lineWidth = 2;
        g.stroke();
      } else if (type === 'gold') {
        rr(g, x, y, bw, bh, 5);
        g.fillStyle = dark ? '#e5b347' : '#FFD166';
        g.fill();
        g.save();
        g.clip();
        g.fillStyle = 'rgba(255,255,255,.45)';
        g.fillRect(x, y, bw, 4);
        g.strokeStyle = dark ? 'rgba(130,80,10,.35)' : 'rgba(196,125,18,.32)';
        g.lineWidth = 1.5;
        for (let sx = x + 5; sx < x + bw; sx += 5) {
          g.beginPath();
          g.moveTo(sx, y);
          g.lineTo(sx, y + bh);
          g.stroke();
        }
        drawPaw(g, 13, dark ? '#5c3b09' : '#8A5612');
        g.restore();
        rr(g, x, y, bw, bh, 5);
        g.strokeStyle = edge;
        g.lineWidth = 2.1;
        g.stroke();
      } else {
        // 软垫立柱
        rr(g, x, y, bw, bh, 6);
        g.fillStyle = dark ? '#4c5650' : '#C8BDA8';
        g.fill();
        rr(g, x + 3, y + 3, bw - 6, bh - 6, 4);
        g.strokeStyle = dark ? 'rgba(255,255,255,.16)' : 'rgba(255,255,255,.5)';
        g.lineWidth = 1.3;
        g.stroke();
        g.fillStyle = dark ? '#202723' : '#6D6456';
        for (const [rx, ry] of [[-14, -5], [14, -5], [-14, 5], [14, 5]]) {
          g.beginPath();
          g.arc(rx, ry, 1.8, 0, 6.283);
          g.fill();
        }
        rr(g, x, y, bw, bh, 6);
        g.strokeStyle = edge;
        g.lineWidth = 2;
        g.stroke();
      }
    });
  }

  drawRobo(g, rb, dark) {
    const edge = dark ? '#090e0c' : INK;
    g.save();
    g.translate(rb.x, rb.y);
    const s = rb.bonkT > 0 ? 1 + Math.sin((rb.bonkT / 0.25) * Math.PI) * 0.16 : 1;
    g.scale(s, 2 - s);

    // 旋转边刷
    g.strokeStyle = dark ? '#9aa59b' : '#5f675b';
    g.lineWidth = 2;
    for (const side of [-1, 1]) {
      g.save();
      g.translate(side * rb.r * 0.72, -rb.r * 0.62);
      g.rotate(this.t * 8 * side);
      for (let k = 0; k < 3; k++) {
        const a = (k / 3) * 6.283;
        g.beginPath();
        g.moveTo(0, 0);
        g.lineTo(Math.cos(a) * 8, Math.sin(a) * 8);
        g.stroke();
      }
      g.restore();
    }

    // 圆机身
    g.beginPath();
    g.arc(0, 0, rb.r, 0, 6.283);
    g.fillStyle = dark ? '#d5d0c5' : '#FFFDF7';
    g.fill();
    g.lineWidth = 2.4;
    g.strokeStyle = edge;
    g.stroke();

    // 防撞缓冲圈与指示灯
    g.beginPath();
    g.arc(0, 0, rb.r - 4, Math.PI * 1.12, Math.PI * 1.88);
    g.strokeStyle = '#73CBB6';
    g.lineWidth = 3.2;
    g.stroke();

    g.beginPath();
    g.arc(0, 2, 7.5, 0, 6.283);
    g.fillStyle = rb.bonkT > 0 ? '#FFD166' : '#8FD9C6';
    g.fill();
    g.lineWidth = 1.8;
    g.strokeStyle = edge;
    g.stroke();

    // 呆萌小眼睛
    g.fillStyle = edge;
    for (const sx of [-3, 3]) {
      g.beginPath();
      g.arc(sx, 2, 1.3, 0, 6.283);
      g.fill();
    }
    g.restore();
  }

  drawDrop(g, d, dark) {
    const edge = dark ? '#090e0c' : INK;
    const st = DROP_STYLE[d.type];
    g.save();
    g.translate(d.x, d.y);
    rr(g, -17, -12, 34, 24, 12);
    g.fillStyle = st.bg;
    g.fill();
    g.strokeStyle = edge;
    g.lineWidth = 2.1;
    g.stroke();

    if (d.type === 'fish') {
      drawFish(g, 19, '#6EC4B7', edge);
    } else if (d.type === 'catch') {
      drawPaw(g, 15, '#3E2616');
    } else if (d.type === 'multi') {
      for (const [ox, oy, c] of [[-6, 3, '#FFFDF7'], [6, 3, '#FFD166'], [0, -4, '#8FD9C6']]) {
        g.beginPath();
        g.arc(ox, oy, 4.2, 0, 6.283);
        g.fillStyle = c;
        g.fill();
        g.lineWidth = 1.3;
        g.stroke();
      }
    } else {
      // wide 双向箭头
      g.strokeStyle = '#3E2616';
      g.lineWidth = 2.2;
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(-10, 0);
      g.lineTo(10, 0);
      g.moveTo(-6, -4);
      g.lineTo(-10, 0);
      g.lineTo(-6, 4);
      g.moveTo(6, -4);
      g.lineTo(10, 0);
      g.lineTo(6, 4);
      g.stroke();
    }
    g.restore();
  }

  drawYarnBall(g, b, dark) {
    const pal = YARN_COLORS[b.color % YARN_COLORS.length];
    const edge = dark ? '#090e0c' : INK;
    const tr = this.trails.get(b);
    if (tr && tr.length > 1 && !this.ui.calm) {
      g.save();
      g.lineCap = 'round';
      for (let i = 1; i < tr.length; i++) {
        const p0 = tr[i - 1];
        const p1 = tr[i];
        const u = i / tr.length;
        g.strokeStyle = pal.tail;
        g.globalAlpha = u * 0.72;
        g.lineWidth = 1.5 + u * 4.5;
        g.beginPath();
        g.moveTo(p0.x, p0.y);
        g.lineTo(p1.x, p1.y);
        g.stroke();
      }
      g.restore();
    }

    g.save();
    g.translate(b.x, b.y);
    const spin = b.docked ? 0 : (b.x + b.y) * 0.045;
    g.rotate(spin);

    g.beginPath();
    g.arc(0, 0, b.r, 0, 6.283);
    g.fillStyle = pal.bg;
    g.fill();

    g.save();
    g.clip();
    // 高光与毛线缠绕纹理
    g.beginPath();
    g.arc(-b.r * 0.3, -b.r * 0.3, b.r * 0.55, 0, 6.283);
    g.fillStyle = pal.hi;
    g.globalAlpha = 0.45;
    g.fill();
    g.globalAlpha = 1;

    g.strokeStyle = pal.line;
    g.lineWidth = 1.5;
    for (const [ax, ay, bx, by] of [
      [-8, -3, 8, 5],
      [-7, 4, 7, -5],
      [-2, -9, 4, 9],
    ]) {
      g.beginPath();
      g.moveTo(ax, ay);
      g.quadraticCurveTo(0, 0, bx, by);
      g.stroke();
    }
    g.restore();

    g.beginPath();
    g.arc(0, 0, b.r, 0, 6.283);
    g.strokeStyle = edge;
    g.lineWidth = 2;
    g.stroke();
    g.restore();
  }

  drawPaddle(g, c, dark) {
    const coat = COATS.punpun;
    const edge = dark ? '#090e0c' : coat.rim;
    const w = Math.max(72, this.visW);
    const h = PADDLE_H + 4;
    const half = w / 2;

    // 找最低的一颗毛线球，让胖胖的眼珠跟着看
    let target = c.balls[0] || { x: c.paddleX, y: 240 };
    for (const b of c.balls) {
      if (b.y > target.y) target = b;
    }

    g.save();
    g.translate(c.paddleX, PADDLE_Y + 2);
    const sq = Math.sin(this.squish * Math.PI);
    g.scale(1 + sq * 0.12, 1 - sq * 0.2);

    // 地面投影
    g.beginPath();
    g.ellipse(0, h * 0.5 + 3, half * 0.96, 5, 0, 0, 6.283);
    g.fillStyle = dark ? 'rgba(0,0,0,.45)' : 'rgba(92,52,16,.22)';
    g.fill();

    // 摇晃的小尾巴
    const wag = this.ui.calm ? 0 : Math.sin(this.t * 4.6) * 4;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(half - 8, 2);
    g.quadraticCurveTo(half + 16, 4 + wag, half + 13, -10 + wag * 0.5);
    g.strokeStyle = edge;
    g.lineWidth = 10;
    g.stroke();
    g.strokeStyle = coat.dark;
    g.lineWidth = 6.5;
    g.stroke();

    // 小猫耳（在左侧头部后方探出）
    const headX = -half + 25;
    const headY = -2;
    for (const s of [-1, 1]) {
      g.beginPath();
      g.moveTo(headX + s * 13, headY - 8);
      g.quadraticCurveTo(headX + s * 16, headY - 21, headX + s * 10, headY - 22);
      g.quadraticCurveTo(headX + s * 4, headY - 18, headX + s * 3, headY - 11);
      g.closePath();
      g.fillStyle = coat.dark;
      g.fill();
      g.strokeStyle = edge;
      g.lineWidth = 2;
      g.stroke();
      g.beginPath();
      g.arc(headX + s * 10, headY - 15, 3, 0, 6.283);
      g.fillStyle = '#FFAEC0';
      g.fill();
    }

    // 圆润长条猫肚皮主体
    rr(g, -half, -h / 2, w, h, h / 2);
    g.fillStyle = coat.bg;
    g.fill();

    g.save();
    g.clip();
    // 顶部软糯白肚皮反弹区
    g.beginPath();
    g.ellipse(8, -h * 0.36, half * 0.68, h * 0.56, 0, 0, 6.283);
    g.fillStyle = coat.face;
    g.fill();
    // 背部虎斑纹
    g.strokeStyle = coat.dark;
    g.lineWidth = 3.2;
    for (const ox of [half * 0.35, half * 0.55, half * 0.72]) {
      g.beginPath();
      g.moveTo(ox, h * 0.14);
      g.lineTo(ox - 4, h * 0.5);
      g.stroke();
    }
    g.restore();

    rr(g, -half, -h / 2, w, h, h / 2);
    g.strokeStyle = edge;
    g.lineWidth = 2.4;
    g.stroke();

    // 胖胖小脸（眼睛盯住毛线球！）
    const dx = target.x - (c.paddleX + headX);
    const dy = target.y - (PADDLE_Y + headY);
    const dist = Math.hypot(dx, dy) || 1;
    const lookX = (dx / dist) * 1.9;
    const lookY = clamp((dy / dist) * 1.6, -2.1, 1.2);
    const blinking = this.t % 4.2 < 0.14;

    // 腮红
    g.fillStyle = 'rgba(255,127,134,.5)';
    for (const s of [-1, 1]) {
      g.beginPath();
      g.ellipse(headX + s * 11, headY + 4, 3.2, 2, 0, 0, 6.283);
      g.fill();
    }

    g.strokeStyle = edge;
    g.lineWidth = 1.8;
    for (const s of [-1, 1]) {
      const ex = headX + s * 6.8;
      const ey = headY - 1.5;
      if (this.hurtT > 0) {
        // 掉球吓一跳 > <
        g.beginPath();
        g.moveTo(ex + s * 2.5, ey - 2.5);
        g.lineTo(ex - s * 2, ey);
        g.lineTo(ex + s * 2.5, ey + 2.5);
        g.stroke();
      } else if (blinking) {
        g.beginPath();
        g.arc(ex, ey + 1, 3, 0.2, Math.PI - 0.2);
        g.stroke();
      } else {
        g.beginPath();
        g.arc(ex, ey, 3.7, 0, 6.283);
        g.fillStyle = coat.eye;
        g.fill();
        g.lineWidth = 1.3;
        g.stroke();
        g.beginPath();
        g.arc(ex + lookX, ey + lookY, 1.9, 0, 6.283);
        g.fillStyle = '#1d1410';
        g.fill();
        g.beginPath();
        g.arc(ex + lookX - 0.8, ey + lookY - 0.9, 0.85, 0, 6.283);
        g.fillStyle = '#fff';
        g.fill();
      }
    }

    // 小粉鼻与 ω 嘴
    g.beginPath();
    g.arc(headX, headY + 3.2, 1.9, 0, 6.283);
    g.fillStyle = '#F0788A';
    g.fill();
    g.strokeStyle = edge;
    g.lineWidth = 1.5;
    g.beginPath();
    g.moveTo(headX - 3.6, headY + 5.2);
    g.quadraticCurveTo(headX - 1.8, headY + 7.2, headX, headY + 4.8);
    g.quadraticCurveTo(headX + 1.8, headY + 7.2, headX + 3.6, headY + 5.2);
    g.stroke();

    // 小肉垫爪子（猫爪抱球就绪时举高发光）
    const armed = c.catchArmed || c.hasDockedBall();
    for (const px of [6, half - 18]) {
      const py = armed ? -h / 2 - 2 : h / 2 - 3;
      g.beginPath();
      g.ellipse(px, py, 6.5, 4.4, 0, 0, 6.283);
      g.fillStyle = '#FFFDF9';
      g.fill();
      g.strokeStyle = edge;
      g.lineWidth = 1.7;
      g.stroke();
      g.beginPath();
      g.arc(px, py - 0.4, 2.2, 0, 6.283);
      g.fillStyle = '#F7A9B4';
      g.fill();
    }

    if (c.catchArmed) {
      rr(g, -half - 3, -h / 2 - 5, w + 6, h + 10, h / 2 + 4);
      g.strokeStyle = dark ? 'rgba(159,227,216,.75)' : 'rgba(62,163,142,.65)';
      g.lineWidth = 2;
      g.setLineDash([5, 4]);
      g.stroke();
      g.setLineDash([]);
    }
    g.restore();

    // 吃胖拉长剩余时间细条
    if (c.wideTimer > 0) {
      const barW = PADDLE_WIDE_W * 0.72;
      const ratio = clamp(c.wideTimer / WIDE_DURATION, 0, 1);
      const bx = c.paddleX - barW / 2;
      const by = PADDLE_Y + 21;
      rr(g, bx, by, barW, 5, 2.5);
      g.fillStyle = dark ? 'rgba(0,0,0,.4)' : 'rgba(90,55,20,.18)';
      g.fill();
      rr(g, bx, by, barW * ratio, 5, 2.5);
      g.fillStyle = '#FFB870';
      g.fill();
    }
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

    // 无尽模式胡须警戒虚线
    if (c.mode === 'endless') {
      const leftToSlide = ENDLESS_BOUNCE_STEP - (c.paddleBounces % ENDLESS_BOUNCE_STEP);
      g.save();
      g.strokeStyle = dark ? 'rgba(242,121,114,.42)' : 'rgba(194,59,52,.36)';
      g.lineWidth = 1.8;
      g.setLineDash([6, 5]);
      g.beginPath();
      g.moveTo(WALL_L + 8, WHISKER_Y);
      g.lineTo(WALL_R - 8, WHISKER_Y);
      g.stroke();
      g.setLineDash([]);
      text(
        g,
        `再弹 ${leftToSlide} 下压低一层`,
        VIEW_W - 78,
        WHISKER_Y - 10,
        11.5,
        dark ? '#e59a92' : '#A34D36',
        { weight: 700 },
      );
      g.restore();
    }

    // 货架砖块
    for (const br of c.bricks) {
      const img = this.brickSprite(br.type, br.hp);
      g.drawImage(img, br.x - 2, br.y - 2, 44, 24);
    }

    // 巡逻扫地机
    if (c.robo) this.drawRobo(g, c.robo, dark);

    // 掉落道具
    for (const d of c.drops) this.drawDrop(g, d, dark);

    // 胖胖肚皮挡板
    this.drawPaddle(g, c, dark);

    // 毛线球与发球提示
    for (const b of c.balls) this.drawYarnBall(g, b, dark);

    if (c.hasDockedBall() && !this.demo && !c.over) {
      text(
        g,
        '滑动瞄准 · 松手或按发球弹出毛线球',
        VIEW_W / 2,
        PADDLE_Y - 46,
        13,
        dark ? '#cfc8b8' : '#6A5641',
        { weight: 700 },
      );
    }

    this.fx.draw(g, WALL_L + 6, WALL_R - 6);
  }
}
