// 胖胖弹珠台：木框街机台面、猫爪挡板、大肚皮弹柱与声光反馈。物理与规则在 pinball-core.js
import {
  Pinball,
  MODES,
  VIEW_W,
  VIEW_H,
  WALL_L,
  LANE_WALL,
  WALL_R,
  CX,
  LANE_X,
  ARCH_CX,
  ARCH_CY,
  ARCH_R,
  BALL_R,
  FLIP_LEN,
  FLIP_R,
  SAVER_X,
  SAVER_Y,
  SAVER_R,
  PUN_LANES,
  LANE_DIVIDERS,
  ONE_WAY_GATE,
  MULTIPLIERS,
} from './pinball-core.js';
import { INK, COATS, drawFish, drawHead, drawPaw, rr, sprite, text } from './art.js';
import { play, buzz } from './audio.js';
import { store } from './store.js';
import { isDark } from './theme.js';
import { earn } from './stickers.js';
import { clamp, clock } from './util.js';
import { canvasPoint } from './touch.js';
import { Fx } from './fx.js';

export class PinballGame {
  constructor({ canvas, ui }) {
    this.canvas = canvas;
    this.ui = ui;
    this.fx = new Fx();
    this.cache = new Map();
    this.bg = null;
    this.trails = new Map();
    this.touches = new Map();
    this.heldKeys = { left: new Set(), right: new Set(), fire: new Set() };
    this.heldPads = { left: false, right: false, fire: false };
    this.clock = 0;
    this.ending = 0;
    this.countedMultis = 0;
    this.padFlags = '';
    this.core = new Pinball('classic');
    this.demo = true;
    this.bindTouch();
  }

  get intro() {
    const saved = Pinball.restore(store.get('pinball.save'));
    return {
      title: '胖胖弹珠台',
      lead: '拉弹簧把弹珠打上拱顶，左右挥动猫爪挡板，往胖胖圆滚滚的大肚皮上弹！',
      modes: Object.entries(MODES).map(([id, m]) => ({
        id,
        ...m,
        best: store.best(`pinball.${id}`) ? `${store.best(`pinball.${id}`)} 分` : 0,
      })),
      resume: saved && {
        label: `接着上次（${MODES[saved.mode].name}，${saved.score} 分）`,
        go: () => this.start(saved.mode, saved),
      },
      help: [
        ['手机触屏', '按住画面左半边抬起左猫爪，右半边抬起右猫爪，支持双手同时按。球在右侧发球道时，点按或按住右边蓄力松手即可发射。'],
        ['键盘操作', '← / A / Z / 左Shift 控制左猫爪，→ / D / / / 右Shift 控制右猫爪，空格 / ↓ / S 蓄力发球，P 暂停。'],
        ['双球狂欢', '滚过顶部 P - U - N 三盏小鱼灯即可召唤第二颗金毛线球，并升起 12 秒中央鱼干救球栓！'],
        ['翻倍秘诀', '打中左右两侧墙上的猫饼干靶子，能让全场得分从 ×1 一路升到 ×2、×3、×5。'],
      ],
    };
  }

  hud = () => {
    const m = this.core.mode;
    if (m === 'timed') return [['score', '得分'], ['mult', '倍率'], ['left', '还剩'], ['best', '最高']];
    if (m === 'oneball') return [['score', '得分'], ['mult', '倍率'], ['saver', '救球栓'], ['best', '最高']];
    return [['score', '得分'], ['mult', '倍率'], ['balls', '弹珠'], ['best', '最高']];
  };

  pads = [
    { id: 'left', label: '左猫爪', icon: 'left' },
    { id: 'fire', label: '发球', icon: 'fire', main: true },
    { id: 'right', label: '右猫爪', icon: 'right' },
  ];

  start(mode, saved) {
    this.demo = false;
    this.core = saved || new Pinball(mode);
    if (!saved) store.del('pinball.save');
    this.fx.clear();
    this.trails.clear();
    this.ending = 0;
    this.countedMultis = this.core.multisTriggered;
    this.padFlags = '';
    this.releaseAll();
    this.ui.hud(this.hud());
    this.ui.pads(this.pads);
    this.refresh();
  }

  releaseAll() {
    this.cancelTouch?.();
    this.heldKeys.left.clear();
    this.heldKeys.right.clear();
    this.heldKeys.fire.clear();
    this.heldPads.left = false;
    this.heldPads.right = false;
    this.heldPads.fire = false;
    this.core.setFlipper('left', false);
    this.core.setFlipper('right', false);
    if (this.core.plungerHeld) {
      this.core.plungerHeld = false;
      this.core.plungerCharge = 0;
    }
  }

  pause() {
    this.releaseAll();
    this.keep();
  }

  keep() {
    if (this.demo) return;
    const s = this.core.save();
    if (s) store.set('pinball.save', s);
    if (this.core.multisTriggered > this.countedMultis) {
      earn({ add: { pinMulti: this.core.multisTriggered - this.countedMultis } });
      this.countedMultis = this.core.multisTriggered;
    }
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

  syncInputs() {
    let left = this.heldPads.left || this.heldKeys.left.size > 0;
    let right = this.heldPads.right || this.heldKeys.right.size > 0;
    let fire = this.heldPads.fire || this.heldKeys.fire.size > 0;
    for (const t of this.touches.values()) {
      if (t.left) left = true;
      if (t.right) right = true;
      if (t.plunger) fire = true;
    }
    this.core.setFlipper('left', left);
    this.core.setFlipper('right', right);
    this.core.setPlunger(fire);
  }

  act(id, down = true) {
    if (this.core.over) return;
    if (id === 'left' || id === 'right' || id === 'fire') {
      this.heldPads[id] = Boolean(down);
      this.syncInputs();
    }
  }

  key(code, down) {
    const id = {
      ArrowLeft: 'left',
      KeyA: 'left',
      KeyZ: 'left',
      ShiftLeft: 'left',
      ArrowRight: 'right',
      KeyD: 'right',
      Slash: 'right',
      ShiftRight: 'right',
      Space: 'fire',
      ArrowDown: 'fire',
      KeyS: 'fire',
    }[code];
    if (!id) return false;
    if (down) this.heldKeys[id].add(code);
    else this.heldKeys[id].delete(code);
    this.syncInputs();
    return true;
  }

  bindTouch() {
    this.cancelTouch = () => {
      this.touches.clear();
    };
    this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    this.canvas.addEventListener('pointerdown', (e) => {
      if (!this.ui.running() || e.button > 0 || this.core.over) return;
      const [x, y] = canvasPoint(this.canvas, e, VIEW_W, VIEW_H);
      const waiting = this.core.hasBallInPlunger();
      const onRight = x >= VIEW_W * 0.5;
      const inChute = x >= LANE_WALL - 14;
      const t = {
        sx: x,
        sy: y,
        left: !onRight,
        right: onRight && (!inChute || !waiting),
        plunger: waiting && (onRight || inChute),
      };
      this.touches.set(e.pointerId, t);
      try {
        this.canvas.setPointerCapture(e.pointerId);
      } catch (_) {}
      this.syncInputs();
    });

    this.canvas.addEventListener('pointermove', (e) => {
      const t = this.touches.get(e.pointerId);
      if (!t || !this.ui.running()) return;
      if (t.plunger && this.core.hasBallInPlunger()) {
        const [, y] = canvasPoint(this.canvas, e, VIEW_W, VIEW_H);
        const pull = clamp((y - t.sy) / 72, 0, 1);
        if (pull > this.core.plungerCharge) this.core.plungerCharge = pull;
      }
    });

    const end = (e) => {
      if (!this.touches.has(e.pointerId)) return;
      this.touches.delete(e.pointerId);
      this.syncInputs();
    };
    this.canvas.addEventListener('pointerup', end);
    this.canvas.addEventListener('pointercancel', end);
    this.canvas.addEventListener('lostpointercapture', end);
  }

  frame(dt, running) {
    this.clock += dt;
    this.fx.tick(dt);
    if (running) {
      this.core.tick(dt);
      this.recordTrails();
    }
    this.handle(this.core.takeEvents());
    if (this.ending > 0 && (this.ending -= dt) <= 0) this.finish();
    if (running) this.refresh();
    this.draw();
  }

  recordTrails() {
    const alive = new Set();
    for (const b of this.core.balls) {
      alive.add(b.id);
      let list = this.trails.get(b.id);
      if (!list) {
        list = [];
        this.trails.set(b.id, list);
      }
      const last = list[list.length - 1];
      if (!last || Math.hypot(b.x - last.x, b.y - last.y) > 2.5) {
        list.push({ x: b.x, y: b.y });
        if (list.length > 8) list.shift();
      }
    }
    for (const k of this.trails.keys()) if (!alive.has(k)) this.trails.delete(k);
  }

  handle(events) {
    const c = this.core;
    for (const e of events) {
      if (e.t === 'flip') play('flipper');
      if (e.t === 'flipHit') {
        buzz(6);
      }
      if (e.t === 'launch') {
        play('spring');
        buzz(12);
      }
      if (e.t === 'bumper') {
        if (e.big) {
          play('bounce');
          if (c.bumperHits % 4 === 1) play('meow');
          buzz(14);
          this.fx.shake = Math.max(this.fx.shake, 0.22);
          this.fx.burst(e.x, e.y, ['#FFD670', '#FFF6D6', '#F3B474'], 9, 165);
          this.fx.word(`+${e.pts}`, e.x, e.y - 34, { size: 22, color: '#FFD670', life: 0.75 });
        } else {
          play('pop', e.coat === 'blue' ? 2 : e.coat === 'peach' ? 4 : 6);
          buzz(8);
          this.fx.burst(e.x, e.y, COATS[e.coat].bg, 6, 130);
          this.fx.word(`+${e.pts}`, e.x, e.y - 22, { size: 17, color: '#FFFDF7', life: 0.6 });
        }
      }
      if (e.t === 'sling') {
        play('bonk');
        buzz(7);
        this.fx.burst(e.x, e.y, '#FFB08A', 5, 110);
      }
      if (e.t === 'lane') {
        play('flag');
        if (e.fresh) {
          this.fx.burst(e.x, e.y, '#FFD670', 7, 110);
          this.fx.word(`${e.letter}!`, e.x, e.y - 18, { size: 18, color: '#FFD670', life: 0.7 });
        }
      }
      if (e.t === 'snack') {
        play('eat');
        buzz(10);
        this.fx.burst(e.x, e.y, ['#FFA9A3', '#FFD670'], 8, 135);
      }
      if (e.t === 'multiplier') {
        play('level');
        this.fx.word(`倍率 ×${e.mult}！`, CX, 355, { size: 26, color: '#FFD670', life: 1.25 });
        this.ui.say(`得分翻倍，现在是 ${e.mult} 倍`);
      }
      if (e.t === 'jackpot') {
        play('combo', 4);
        this.fx.word(`零食大奖 +${e.pts}`, CX, 355, { size: 23, color: '#9FE3D8', life: 1.1 });
      }
      if (e.t === 'spinnerHit') {
        play('turn');
      }
      if (e.t === 'multiball') {
        play('clear', 4);
        buzz([20, 30, 45]);
        this.fx.shake = Math.max(this.fx.shake, 0.42);
        this.fx.burst(CX, 120, ['#FFD670', '#FFA9A3', '#8FD9C6'], 20, 210);
        this.fx.word('双球狂欢！', CX, 178, { size: 30, color: '#FFD670', life: 1.6 });
        this.ui.say('P-U-N 全亮，双球狂欢开启鱼干救球栓');
        this.keep();
      }
      if (e.t === 'saverBounce') {
        play('bounce');
        buzz(10);
        this.fx.burst(e.x, e.y, '#8FD9C6', 8, 140);
        this.fx.word('鱼干救球！', CX, 505, { size: 19, color: '#9FE3D8', life: 0.85 });
      }
      if (e.t === 'ballSaved') {
        play('meow');
        this.fx.word('胖胖把球捞回来啦！', CX, 430, { size: 22, color: '#FFD670', life: 1.35 });
        this.ui.say('开球保护生效，胖胖把弹珠捞回来了');
      }
      if (e.t === 'relaunch') {
        play('spring');
        this.fx.word('补发弹珠！', CX, 460, { size: 19, color: '#9FE3D8', life: 0.8 });
      }
      if (e.t === 'drain') {
        play('miss');
        if (e.ballsLeft > 0) {
          this.fx.word(`还剩 ${e.ballsLeft} 颗弹珠`, CX, 440, { size: 21, color: '#FFB08A', life: 1.1 });
          this.ui.say(`漏了一颗，还剩 ${e.ballsLeft} 颗弹珠`);
          this.keep();
        }
      }
      if (e.t === 'nudge') {
        play('move');
        this.fx.word('扒拉一下', e.x, e.y - 18, { size: 16, color: '#FFF6D6', life: 0.7 });
      }
      if (e.t === 'over') {
        play(e.won || c.score >= 1500 ? 'win' : 'over');
        this.releaseAll();
        this.ending = 1.05;
      }
    }
  }

  refresh() {
    const c = this.core;
    const waiting = c.hasBallInPlunger();
    const flag = `${waiting}/${c.plungerHeld}`;
    if (flag !== this.padFlags) {
      this.padFlags = flag;
      this.ui.pad('fire', {
        off: !waiting && !c.plungerHeld,
        label: waiting ? '发球' : '已在场',
      });
    }
    this.ui.set('score', c.score);
    this.ui.set('mult', `×${c.multiplier}`);
    if (c.mode === 'timed') {
      this.ui.set('left', `${Math.ceil(c.timeLeft)} 秒`);
    } else if (c.mode === 'oneball') {
      this.ui.set('saver', c.saverTime > 0 ? `${Math.ceil(c.saverTime)} 秒` : '已收起');
    } else {
      this.ui.set('balls', `${c.ballsLeft} 颗`);
    }
    this.ui.set('best', Math.max(store.best(`pinball.${c.mode}`), c.score));
  }

  finish() {
    const c = this.core;
    store.del('pinball.save');
    const fresh = store.record(`pinball.${c.mode}`, c.score);
    const got = earn({
      add: { pinMulti: Math.max(0, c.multisTriggered - this.countedMultis) },
      top: { pinBest: c.score },
    });
    this.countedMultis = c.multisTriggered;
    this.ui.result({
      title: c.mode === 'timed' ? '两分钟狂欢收工！' : c.score >= 3000 ? '肚皮弹得咕噜响！' : '弹珠滚进窝里啦',
      record: fresh,
      win: c.mode === 'timed' || c.score >= 1500,
      rows: [
        ['总得分', `${c.score} 分`],
        ['最高倍率', `×${c.maxMult}`],
        ['肚皮弹射', `${c.bumperHits} 次`],
        ['双球狂欢', `${c.multisTriggered} 次`],
      ],
      stickers: got,
      again: () => this.start(c.mode),
    });
  }

  pic(key, w, h, paint) {
    if (!this.cache.has(key)) this.cache.set(key, sprite(w, h, this.k, paint));
    return this.cache.get(key);
  }

  paintBg() {
    const dark = isDark();
    const edge = dark ? '#080d0b' : INK;
    this.bg = sprite(VIEW_W, VIEW_H, this.k, (g) => {
      g.translate(-VIEW_W / 2, -VIEW_H / 2);

      // 木质街机外框底色与木纹
      const wood = g.createLinearGradient(0, 0, VIEW_W, VIEW_H);
      wood.addColorStop(0, dark ? '#38281b' : '#D5A066');
      wood.addColorStop(1, dark ? '#241911' : '#AC763E');
      g.fillStyle = wood;
      g.fillRect(0, 0, VIEW_W, VIEW_H);

      g.strokeStyle = dark ? 'rgba(0,0,0,.28)' : 'rgba(95,55,20,.18)';
      g.lineWidth = 2;
      for (let y = 14; y < VIEW_H; y += 22) {
        g.beginPath();
        g.moveTo(0, y);
        g.quadraticCurveTo(VIEW_W * 0.5, y + (y % 44 === 0 ? 7 : -6), VIEW_W, y);
        g.stroke();
      }

      // 球台内腔轮廓（顶部半圆拱 + 左右直墙到底部）
      const tablePath = (inset = 0) => {
        g.beginPath();
        g.arc(ARCH_CX, ARCH_CY, ARCH_R - inset, Math.PI, 0, false);
        g.lineTo(WALL_R - inset, VIEW_H - 12);
        g.lineTo(WALL_L + inset, VIEW_H - 12);
        g.closePath();
      };

      // 外层深墨色硬边阴影框
      tablePath(-3);
      g.fillStyle = edge;
      g.fill();

      // 台面主底色（日间暖奶油纸，夜间护眼深松石夜光台面）
      tablePath(1);
      const felt = g.createLinearGradient(0, 18, 0, VIEW_H);
      felt.addColorStop(0, dark ? '#182420' : '#FFFDF7');
      felt.addColorStop(0.6, dark ? '#141e1b' : '#FBF2DF');
      felt.addColorStop(1, dark ? '#0f1715' : '#EFE1C4');
      g.fillStyle = felt;
      g.fill();

      g.save();
      g.clip();

      // 发球道底槽分区底色
      g.fillStyle = dark ? 'rgba(0,0,0,.26)' : 'rgba(180,145,95,.14)';
      g.fillRect(LANE_WALL, 150, WALL_R - LANE_WALL, VIEW_H - 150);

      // 台面装饰几何环纹与大猫爪水印
      g.beginPath();
      g.arc(CX, 242, 102, 0, Math.PI * 2);
      g.strokeStyle = dark ? 'rgba(143,217,198,.08)' : 'rgba(46,106,86,.09)';
      g.lineWidth = 10;
      g.stroke();

      g.beginPath();
      g.arc(CX, 242, 84, 0, Math.PI * 2);
      g.strokeStyle = dark ? 'rgba(255,214,112,.09)' : 'rgba(229,154,76,.14)';
      g.lineWidth = 3;
      g.stroke();

      // 中下部街机指引箭头纹样
      for (let i = 0; i < 3; i++) {
        const ay = 398 + i * 24;
        g.beginPath();
        g.moveTo(CX - 28, ay + 12);
        g.lineTo(CX, ay);
        g.lineTo(CX + 28, ay + 12);
        g.strokeStyle = dark ? `rgba(143,217,198,${0.18 - i * 0.04})` : `rgba(46,106,86,${0.18 - i * 0.04})`;
        g.lineWidth = 4;
        g.lineCap = 'round';
        g.lineJoin = 'round';
        g.stroke();
      }

      // 底部左右护裙（Apron）装饰块
      g.fillStyle = dark ? '#24352f' : '#356E59';
      g.beginPath();
      g.moveTo(WALL_L, 464);
      g.lineTo(118, 534);
      g.lineTo(126, VIEW_H);
      g.lineTo(WALL_L, VIEW_H);
      g.closePath();
      g.fill();
      g.strokeStyle = edge;
      g.lineWidth = 2.6;
      g.stroke();

      g.beginPath();
      g.moveTo(LANE_WALL, 464);
      g.lineTo(248, 534);
      g.lineTo(240, VIEW_H);
      g.lineTo(LANE_WALL, VIEW_H);
      g.closePath();
      g.fill();
      g.stroke();

      // 发球道刻度尺
      for (let i = 0; i < 6; i++) {
        const ty = 532 + i * 6;
        g.fillStyle = i >= 4 ? '#E67D78' : i >= 2 ? '#F4C14B' : '#8FD9C6';
        g.fillRect(LANE_WALL + 4, ty, 6, 3);
        g.fillRect(WALL_R - 10, ty, 6, 3);
      }

      g.restore();

      // 台面内边框描线
      tablePath(1);
      g.strokeStyle = edge;
      g.lineWidth = 3;
      g.stroke();

      // 发球道内侧隔墙
      g.strokeStyle = edge;
      g.lineCap = 'round';
      g.lineJoin = 'round';
      g.lineWidth = 7;
      g.beginPath();
      g.moveTo(330, 156);
      g.lineTo(LANE_WALL, 184);
      g.lineTo(LANE_WALL, 572);
      g.stroke();
      g.strokeStyle = dark ? '#6e9a8b' : '#E8BF8B';
      g.lineWidth = 3;
      g.stroke();

      // 顶部 P-U-N 通道隔板
      for (const d of LANE_DIVIDERS) {
        g.strokeStyle = edge;
        g.lineWidth = 8;
        g.beginPath();
        g.moveTo(d.x1, d.y1);
        g.lineTo(d.x2, d.y2);
        g.stroke();
        g.strokeStyle = dark ? '#8FD9C6' : '#F4C14B';
        g.lineWidth = 3.6;
        g.stroke();
      }

      // 左右底部导流斜轨（Inlanes）金属护栏
      for (const [x1, y1, x2, y2] of [[WALL_L + 2, 456, 104, 515.5], [LANE_WALL - 2, 456, 262, 515.5]]) {
        g.strokeStyle = edge;
        g.lineWidth = 9;
        g.beginPath();
        g.moveTo(x1, y1);
        g.lineTo(x2, y2);
        g.stroke();
        g.strokeStyle = dark ? '#d9b578' : '#FFF6D6';
        g.lineWidth = 4;
        g.stroke();
      }
    });
  }

  draw() {
    if (!this.k) return;
    if (!this.bg) this.paintBg();
    const g = this.canvas.getContext('2d');
    const c = this.core;
    const dark = isDark();
    const edge = dark ? '#080d0b' : INK;

    g.setTransform(1, 0, 0, 1, 0, 0);
    g.drawImage(this.bg, 0, 0);

    const [sx, sy] = this.fx.offset(this.ui.calm);
    g.setTransform(this.k, 0, 0, this.k, sx * this.k, sy * this.k);

    // 1. 单向发球门（球在发球道时半透虚线开启，进场后合拢挡住回流）
    const gateClosed = c.balls.some((b) => !b.inLane) && !c.hasBallInPlunger();
    g.save();
    g.beginPath();
    g.moveTo(ONE_WAY_GATE.x1, ONE_WAY_GATE.y1);
    g.lineTo(ONE_WAY_GATE.x2, ONE_WAY_GATE.y2);
    g.lineCap = 'round';
    if (gateClosed) {
      g.strokeStyle = edge;
      g.lineWidth = 6;
      g.stroke();
      g.strokeStyle = dark ? '#8FD9C6' : '#9DB8D2';
      g.lineWidth = 2.6;
      g.stroke();
    } else {
      g.setLineDash([4, 4]);
      g.strokeStyle = dark ? 'rgba(143,217,198,.38)' : 'rgba(30,42,36,.32)';
      g.lineWidth = 2.4;
      g.stroke();
    }
    g.restore();

    // 2. 顶部 P - U - N 三盏小鱼灯
    for (const lane of PUN_LANES) {
      const lit = c.pun[lane.id] || (c.multiFlash > 0 && Math.floor(this.clock * 12) % 2 === 0);
      g.save();
      g.translate(lane.x, lane.y);
      if (lit) {
        g.beginPath();
        g.arc(0, 0, 18, 0, Math.PI * 2);
        g.fillStyle = dark ? 'rgba(255,214,112,.26)' : 'rgba(246,200,60,.36)';
        g.fill();
      }
      rr(g, -14, -17, 28, 34, 10);
      g.fillStyle = lit ? '#FFD670' : dark ? '#22312c' : '#EFE5CE';
      g.fill();
      g.strokeStyle = edge;
      g.lineWidth = 2;
      g.stroke();
      g.save();
      g.translate(0, -6);
      drawFish(g, 16, lit ? '#E86F58' : dark ? '#556c64' : '#A9B2A6', edge);
      g.restore();
      text(g, lane.letter, 0, 9, 13, lit ? INK : dark ? '#83968e' : '#6c7367', { weight: 900 });
      g.restore();
    }

    // 3. 左轨道旋转小鱼风车（Spinner）
    g.save();
    g.translate(c.spinner.x, c.spinner.y);
    g.beginPath();
    g.arc(0, 0, 15, 0, Math.PI * 2);
    g.fillStyle = dark ? 'rgba(143,217,198,.12)' : 'rgba(110,196,183,.18)';
    g.fill();
    g.rotate(c.spinner.angle);
    for (let i = 0; i < 3; i++) {
      g.rotate((Math.PI * 2) / 3);
      rr(g, 2, -3.2, 13, 6.4, 3);
      g.fillStyle = i === 0 ? '#FFD670' : '#8FD9C6';
      g.fill();
      g.strokeStyle = edge;
      g.lineWidth = 1.6;
      g.stroke();
    }
    g.beginPath();
    g.arc(0, 0, 4.5, 0, Math.PI * 2);
    g.fillStyle = '#FFA9A3';
    g.fill();
    g.strokeStyle = edge;
    g.lineWidth = 1.8;
    g.stroke();
    g.restore();

    // 4. 左右墙猫饼干零食倍率靶（成对点亮升一级倍率）
    for (let ti = 0; ti < c.snacks.length; ti++) {
      const t = c.snacks[ti];
      const lit = c.snackLit?.[ti];
      const pop = t.hitT > 0 ? Math.sin((t.hitT / 0.32) * Math.PI) * 3 : 0;
      const mx = (t.x1 + t.x2) / 2 + t.nx * pop;
      const my = (t.y1 + t.y2) / 2;
      g.save();
      g.translate(mx, my);
      rr(g, -5.5, -24, 11, 48, 5);
      g.fillStyle = t.hitT > 0 ? '#FFD670' : lit ? '#8FD9C6' : '#FFA9A3';
      g.fill();
      g.strokeStyle = edge;
      g.lineWidth = 2.2;
      g.stroke();
      g.rotate(t.nx > 0 ? -Math.PI / 2 : Math.PI / 2);
      text(g, lit ? '★ON' : '×UP', 0, 0, 9.5, INK, { weight: 900 });
      g.restore();
    }

    // 5. 中场倍率指示灯盘（×1 ×2 ×3 ×5）
    g.save();
    g.translate(CX, 356);
    for (let i = 0; i < MULTIPLIERS.length; i++) {
      const m = MULTIPLIERS[i];
      const ox = (i - 1.5) * 36;
      const on = c.multIdx >= i;
      const cur = c.multIdx === i;
      rr(g, ox - 15, -11, 30, 22, 8);
      g.fillStyle = cur ? '#FFD670' : on ? '#8FD9C6' : dark ? '#202d28' : '#EAE0CA';
      g.fill();
      g.strokeStyle = edge;
      g.lineWidth = cur ? 2.4 : 1.7;
      g.stroke();
      text(g, `×${m}`, ox, 1, 11.5, on ? INK : dark ? '#798c84' : '#747a6e', { weight: 900 });
    }
    g.restore();

    // 6. 左右斜向三角弹射器（Slingshots）
    for (const s of c.slings) {
      const pulse = s.hitT > 0 ? Math.sin((s.hitT / 0.22) * Math.PI) : 0;
      const [v0, v1, v2] = s.verts;
      g.save();
      g.beginPath();
      g.moveTo(v0[0], v0[1]);
      g.lineTo(v1[0], v1[1]);
      g.lineTo(v2[0], v2[1]);
      g.closePath();
      g.fillStyle = pulse > 0 ? '#FFD670' : dark ? '#2b3e37' : '#F4D5A6';
      g.fill();
      g.lineJoin = 'round';
      g.strokeStyle = edge;
      g.lineWidth = 5.5;
      g.stroke();

      // 弹射斜边亮色橡皮筋
      g.beginPath();
      g.moveTo(v0[0], v0[1]);
      g.lineTo(v2[0], v2[1]);
      g.strokeStyle = pulse > 0 ? '#FFFDF7' : '#FFA9A3';
      g.lineWidth = 4;
      g.lineCap = 'round';
      g.stroke();
      g.restore();
    }

    // 7. 中心大肚皮胖胖 Bumper 与三只猫友圆弹柱
    for (const bmp of c.bumpers) {
      const hit = bmp.hitT > 0;
      const w = hit ? Math.sin((bmp.hitT / 0.26) * Math.PI) : 0;
      g.save();
      g.translate(bmp.x, bmp.y);
      if (!this.ui.calm && w > 0) {
        g.scale(1 + w * 0.16, 1 - w * 0.11);
      }

      if (bmp.big) {
        // 大肚皮胖胖：外圈发光软垫 + 胖乎乎圆肚皮 + 小白爪与猫头
        if (hit || c.multiFlash > 0) {
          g.beginPath();
          g.arc(0, 0, bmp.r + 8, 0, Math.PI * 2);
          g.fillStyle = dark ? 'rgba(255,214,112,.25)' : 'rgba(246,200,60,.38)';
          g.fill();
        }
        const spr = this.pic(`pang:${hit ? 'h' : 'o'}`, 84, 84, (q) => {
          // 硬阴影底座
          q.beginPath();
          q.arc(0, 3, 30, 0, Math.PI * 2);
          q.fillStyle = 'rgba(30,42,36,.24)';
          q.fill();
          // 外弹力圈
          q.beginPath();
          q.arc(0, 0, 30, 0, Math.PI * 2);
          q.fillStyle = hit ? '#FFD670' : COATS.punpun.bg;
          q.fill();
          q.strokeStyle = INK;
          q.lineWidth = 3;
          q.stroke();
          // 圆滚滚白肚皮
          q.beginPath();
          q.ellipse(0, 6, 21, 18, 0, 0, Math.PI * 2);
          q.fillStyle = COATS.punpun.face;
          q.fill();
          // 两只揣着的小白手
          for (const px of [-10, 10]) {
            q.beginPath();
            q.ellipse(px, 2, 5.5, 4, 0, 0, Math.PI * 2);
            q.fillStyle = '#FFFFFF';
            q.fill();
            q.strokeStyle = COATS.punpun.rim;
            q.lineWidth = 1.6;
            q.stroke();
          }
          q.save();
          q.translate(0, -10);
          drawHead(q, 16, 'punpun', hit ? 'happy' : 'open');
          q.restore();
          text(q, '45', 0, 15, 10.5, COATS.punpun.rim, { weight: 900 });
        });
        g.drawImage(spr, -42, -42, 84, 84);
      } else {
        // 猫友圆弹柱（blue / peach / mint）
        const coat = bmp.coat;
        if (hit) {
          g.beginPath();
          g.arc(0, 0, bmp.r + 6, 0, Math.PI * 2);
          g.fillStyle = 'rgba(255,214,112,.34)';
          g.fill();
        }
        const spr = this.pic(`bmp:${coat}:${hit ? 'h' : 'o'}`, 52, 52, (q) => {
          q.beginPath();
          q.arc(0, 2.5, 19, 0, Math.PI * 2);
          q.fillStyle = 'rgba(30,42,36,.22)';
          q.fill();
          q.beginPath();
          q.arc(0, 0, 19, 0, Math.PI * 2);
          q.fillStyle = hit ? '#FFF6D6' : COATS[coat].bg;
          q.fill();
          q.strokeStyle = INK;
          q.lineWidth = 2.6;
          q.stroke();
          q.save();
          q.translate(0, 1);
          drawHead(q, 12.5, coat, hit ? 'happy' : 'open');
          q.restore();
        });
        g.drawImage(spr, -26, -26, 52, 52);
      }
      g.restore();
    }

    // 8. 中央鱼干救球栓（Ball Saver）与开球保护盾
    g.save();
    g.translate(SAVER_X, SAVER_Y);
    if (c.saverTime > 0) {
      const blink = c.saverTime > 3 || Math.floor(this.clock * 8) % 2 === 0;
      g.beginPath();
      g.arc(0, 0, SAVER_R + 6, 0, Math.PI * 2);
      g.fillStyle = blink ? 'rgba(143,217,198,.32)' : 'rgba(255,214,112,.18)';
      g.fill();
      g.beginPath();
      g.arc(0, 0, SAVER_R, 0, Math.PI * 2);
      g.fillStyle = blink ? '#8FD9C6' : '#FFD670';
      g.fill();
      g.strokeStyle = edge;
      g.lineWidth = 2.4;
      g.stroke();
      drawFish(g, 11, '#FFFDF7', INK);
    } else {
      // 未升起时的嵌入式圆槽与开球保护提示
      g.beginPath();
      g.arc(0, 0, SAVER_R - 1, 0, Math.PI * 2);
      g.fillStyle = dark ? 'rgba(255,255,255,.05)' : 'rgba(30,42,36,.08)';
      g.fill();
      g.strokeStyle = c.graceTime > 0 ? '#FFD670' : dark ? 'rgba(255,255,255,.12)' : 'rgba(30,42,36,.18)';
      g.lineWidth = c.graceTime > 0 ? 2.2 : 1.4;
      g.stroke();
      if (c.graceTime > 0) {
        text(g, `护球 ${Math.ceil(c.graceTime)}s`, 0, -16, 10.5, dark ? '#FFD670' : '#9A5B1A', { weight: 800 });
      }
    }
    g.restore();

    // 9. 左右猫爪挡板（Cat-Paw Flippers）
    this.drawPawFlipper(g, c.flippers.left, edge);
    this.drawPawFlipper(g, c.flippers.right, edge);

    // 10. 右侧发球弹簧栓（Spring Plunger）
    this.drawPlunger(g, c, dark, edge);

    // 11. 弹珠残影与弹珠（普通银亮珠 vs 双球狂欢金毛线球）
    for (const b of c.balls) {
      const trail = this.trails.get(b.id);
      if (trail && !this.ui.calm) {
        for (let i = 0; i < trail.length; i++) {
          const p = trail[i];
          const ratio = (i + 1) / (trail.length + 1);
          g.beginPath();
          g.arc(p.x, p.y, BALL_R * ratio * 0.78, 0, Math.PI * 2);
          g.fillStyle = b.golden ? `rgba(255,214,112,${ratio * 0.36})` : `rgba(180,215,210,${ratio * 0.3})`;
          g.fill();
        }
      }
      this.drawBall(g, b, edge);
    }

    // 发球提示轻引导
    if (!this.demo && c.hasBallInPlunger() && !c.plungerHeld && c.score === 0) {
      const bob = this.ui.calm ? 0 : Math.sin(this.clock * 5) * 3;
      text(g, '按「发球」弹出 →', 274, 560 + bob, 12.5, dark ? '#FFD670' : '#7A4918', { weight: 800 });
    }

    this.fx.draw(g, WALL_L + 6, LANE_WALL - 6);
  }

  drawPawFlipper(g, f, edge) {
    g.save();
    g.translate(f.x, f.y);
    g.rotate(f.angle);

    // 挡板投影
    g.save();
    g.translate(0, 2.5);
    this.flipperOutline(g, FLIP_LEN, FLIP_R + 1.8, FLIP_R - 0.6);
    g.fillStyle = 'rgba(20,28,24,.26)';
    g.fill();
    g.restore();

    // 橘白猫臂主体
    this.flipperOutline(g, FLIP_LEN, FLIP_R + 2, FLIP_R - 0.5);
    g.fillStyle = COATS.punpun.bg;
    g.fill();

    g.save();
    g.clip();
    // 猫爪前端白手套
    g.beginPath();
    g.arc(FLIP_LEN - 4, 0, 17, 0, Math.PI * 2);
    g.fillStyle = '#FFFDF9';
    g.fill();
    // 虎斑条纹
    g.strokeStyle = COATS.punpun.dark;
    g.lineWidth = 3.2;
    g.lineCap = 'round';
    for (const sx of [16, 26]) {
      g.beginPath();
      g.moveTo(sx, -8);
      g.lineTo(sx - 2, -2);
      g.stroke();
    }
    g.restore();

    this.flipperOutline(g, FLIP_LEN, FLIP_R + 2, FLIP_R - 0.5);
    g.strokeStyle = edge;
    g.lineWidth = 2.4;
    g.stroke();

    // 转轴处粉红小肉垫
    g.save();
    g.rotate(Math.PI / 2);
    drawPaw(g, 11, '#F593A2');
    g.restore();

    // 爪尖三颗小粉豆
    g.fillStyle = '#F593A2';
    for (const py of [-3.2, 0, 3.2]) {
      g.beginPath();
      g.arc(FLIP_LEN - 2.5, py, 1.5, 0, Math.PI * 2);
      g.fill();
    }
    g.restore();
  }

  flipperOutline(g, len, r0, r1) {
    const a = Math.asin(clamp((r0 - r1) / len, -0.9, 0.9));
    g.beginPath();
    g.arc(0, 0, r0, Math.PI / 2 + a, Math.PI * 1.5 - a, false);
    g.arc(len, 0, r1, Math.PI * 1.5 - a, Math.PI / 2 + a, false);
    g.closePath();
  }

  drawPlunger(g, c, dark, edge) {
    const topY = c.plungerTopY() - (c.plungerSnap > 0 ? Math.sin((c.plungerSnap / 0.22) * Math.PI) * 8 : 0);
    const botY = 582;
    const x = LANE_X;

    // 螺旋弹簧圈
    g.save();
    g.strokeStyle = c.plungerCharge > 0.65 ? '#E67D78' : c.plungerCharge > 0.25 ? '#F4C14B' : dark ? '#98aba4' : '#7A8680';
    g.lineWidth = 2.4;
    g.lineJoin = 'round';
    g.beginPath();
    const coils = 7;
    const span = Math.max(10, botY - (topY + 7));
    for (let i = 0; i <= coils; i++) {
      const y = topY + 7 + (span * i) / coils;
      const dx = i === 0 || i === coils ? 0 : i % 2 ? 7.5 : -7.5;
      if (i === 0) g.moveTo(x, y);
      else g.lineTo(x + dx, y);
    }
    g.stroke();

    // 中心推杆与顶部软垫头
    g.strokeStyle = edge;
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(x, topY + 5);
    g.lineTo(x, VIEW_H - 4);
    g.stroke();

    rr(g, x - 11, topY, 22, 8, 3.5);
    g.fillStyle = '#FFA9A3';
    g.fill();
    g.strokeStyle = edge;
    g.lineWidth = 2;
    g.stroke();
    g.restore();
  }

  drawBall(g, b, edge) {
    g.save();
    g.translate(b.x, b.y);
    // 投影
    g.beginPath();
    g.arc(1.2, 2, BALL_R, 0, Math.PI * 2);
    g.fillStyle = 'rgba(20,28,24,.24)';
    g.fill();

    if (b.golden) {
      // 金毛线球
      const grad = g.createRadialGradient(-3, -3, 1.5, 0, 0, BALL_R);
      grad.addColorStop(0, '#FFF6C8');
      grad.addColorStop(0.55, '#FFD159');
      grad.addColorStop(1, '#D48A1C');
      g.beginPath();
      g.arc(0, 0, BALL_R, 0, Math.PI * 2);
      g.fillStyle = grad;
      g.fill();
      g.save();
      g.clip();
      g.strokeStyle = 'rgba(130,72,10,.45)';
      g.lineWidth = 1.4;
      for (const off of [-4, 0, 4]) {
        g.beginPath();
        g.arc(off, 2, BALL_R * 0.9, -1.2, 1.2);
        g.stroke();
      }
      g.restore();
    } else {
      // 经典亮银奶油钢珠
      const grad = g.createRadialGradient(-3.2, -3.5, 1.2, 0, 0, BALL_R);
      grad.addColorStop(0, '#FFFFFF');
      grad.addColorStop(0.55, '#DCE6E2');
      grad.addColorStop(1, '#8CA09A');
      g.beginPath();
      g.arc(0, 0, BALL_R, 0, Math.PI * 2);
      g.fillStyle = grad;
      g.fill();
      g.beginPath();
      g.arc(-3, -3, 2.6, 0, Math.PI * 2);
      g.fillStyle = 'rgba(255,255,255,.85)';
      g.fill();
    }

    g.beginPath();
    g.arc(0, 0, BALL_R, 0, Math.PI * 2);
    g.strokeStyle = edge;
    g.lineWidth = 1.9;
    g.stroke();
    g.restore();
  }
}
