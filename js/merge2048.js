// 2048 揣手胖：软垫猫窝上的滑块合成，画面、手势和声音。规则在 merge2048-core.js
import { Merge2048, MODES, UNDO_MAX, tierOf } from './merge2048-core.js';
import { INK, drawHead, drawLoaf, drawFish, drawPaw, rr, sprite, text } from './art.js';
import { play, buzz } from './audio.js';
import { store } from './store.js';
import { isDark } from './theme.js';
import { earn } from './stickers.js';
import { clamp } from './util.js';
import { canvasPoint } from './touch.js';
import { Fx } from './fx.js';

const VIEW_W = 420;
const VIEW_H = 540;
const BX = 10;
const BY = 118;
const BSIZE = 400;
const SLIDE_T = 0.11;
const TOTAL_T = 0.22;
const SWIPE = 24;

// 11 阶温暖配色：日间奶油暖色与夜间柔和护眼色兼顾清晰对比度
const PALETTE = {
  2: { bg: '#FFFDF7', rim: '#DFCFAF', num: '#2A3832', sub: '#6A6558', darkBg: '#27322D', darkRim: '#3F4F48', darkNum: '#EFE9DC', darkSub: '#A7B4AC' },
  4: { bg: '#FFF2C6', rim: '#E5BE63', num: '#5A3A10', sub: '#876026', darkBg: '#3A3220', darkRim: '#6B582D', darkNum: '#FFE7A3', darkSub: '#D3BA7A' },
  8: { bg: '#FFE0C2', rim: '#E69F67', num: '#662C12', sub: '#8F4A28', darkBg: '#3E2B21', darkRim: '#754C36', darkNum: '#FFD2AD', darkSub: '#D6A481' },
  16: { bg: '#FFD3D8', rim: '#DF8792', num: '#6B1F2C', sub: '#923D4B', darkBg: '#3E262B', darkRim: '#75424D', darkNum: '#FFC6CF', darkSub: '#D696A1' },
  32: { bg: '#FFF6E0', rim: '#D7AF74', num: '#4C351E', sub: '#7A5B3B', darkBg: '#363026', darkRim: '#695941', darkNum: '#FFF2D6', darkSub: '#CDBE9F' },
  64: { bg: '#E3DEF3', rim: '#9A8FBC', num: '#2C2444', sub: '#584E76', darkBg: '#2D2A3B', darkRim: '#585174', darkNum: '#E4DDF7', darkSub: '#B3ABD0' },
  128: { bg: '#CEE7FA', rim: '#72A4CE', num: '#193B58', sub: '#3B6588', darkBg: '#233443', darkRim: '#486C8B', darkNum: '#CFE9FF', darkSub: '#9AC0DF' },
  256: { bg: '#F4D5B2', rim: '#C68C56', num: '#4A2910', sub: '#784A27', darkBg: '#3B2D21', darkRim: '#725338', darkNum: '#FFDAB5', darkSub: '#CFA47C' },
  512: { bg: '#FFC5B6', rim: '#DE7763', num: '#5C1B14', sub: '#8B392F', darkBg: '#412723', darkRim: '#7D473E', darkNum: '#FFC9BC', darkSub: '#DBA094' },
  1024: { bg: '#BFEFE0', rim: '#53B797', num: '#114837', sub: '#2B6E59', darkBg: '#1F3A32', darkRim: '#3F7A68', darkNum: '#C6F7E7', darkSub: '#8ED3BD' },
  2048: { bg: '#FFE074', rim: '#CE8316', num: '#4B2403', sub: '#7B420B', darkBg: '#473617', darkRim: '#9C7222', darkNum: '#FFE89A', darkSub: '#E6C265' },
};

const styleOf = (v) => PALETTE[v] || PALETTE[2048];

function boardMetrics(size) {
  return size === 5 ? { pad: 11, gap: 7, tile: 70 } : { pad: 12, gap: 8, tile: 88 };
}

export class Merge2048Game {
  constructor({ canvas, ui }) {
    this.canvas = canvas;
    this.ui = ui;
    this.fx = new Fx();
    this.cache = new Map();
    this.bg = null;
    this.clock = 0;
    this.cheerTimer = 0;
    this.anim = null;
    this.ending = 0;
    this.padFlags = '';
    this.earnedRun = [];
    this.core = new Merge2048('classic');
    this.demo = true;
    this.bindTouch();
  }

  get intro() {
    const saved = Merge2048.restore(store.get('merge2048.save'));
    return {
      title: '2048 揣手胖',
      lead: '把两样相同的零食或小猫滑到一块儿，一步步合成皇冠真神大胖胖。',
      modes: Object.entries(MODES).map(([id, m]) => ({
        id,
        ...m,
        best: store.best(`merge2048.${id}`),
      })),
      resume: saved && {
        label: `接着上次（${MODES[saved.mode].name}，${saved.score} 分）`,
        go: () => this.start(saved.mode, saved),
      },
      help: [
        ['怎么玩', '上下左右滑动软垫，所有方块会顺着方向滑过去，相同的两块撞在一起就会升级。'],
        ['拍垫悔步', '开局自带 1 次悔步；每次合出 128（蓝胖友）或更高阶形态就再送 1 次，最多攒 2 次。'],
        ['键盘', '方向键 ↑ ↓ ← → 或 W A S D 滑动，Z / U / 退格键悔一步，P 暂停。'],
      ],
    };
  }

  hud = () =>
    this.core.mode === 'steps'
      ? [
          ['score', '得分'],
          ['left', '剩步'],
          ['max', '最高阶'],
          ['best', '最高'],
        ]
      : [
          ['score', '得分'],
          ['max', '最高阶'],
          ['moves', '步数'],
          ['best', '最高'],
        ];

  pads = [
    { id: 'left', label: '左滑', icon: 'left' },
    { id: 'up', label: '上滑', icon: 'up' },
    { id: 'down', label: '下滑', icon: 'down' },
    { id: 'right', label: '右滑', icon: 'right' },
    { id: 'undo', label: '悔一步', icon: 'undo' },
  ];

  start(mode, saved) {
    this.demo = false;
    this.core = saved || new Merge2048(mode);
    if (!saved) store.del('merge2048.save');
    this.fx.clear();
    this.anim = null;
    this.cheerTimer = 0;
    this.ending = 0;
    this.padFlags = '';
    this.earnedRun = [];
    this.bg = null;
    this.cancelTouch?.();
    this.ui.hud(this.hud());
    this.refresh();
  }

  pause() {
    this.cancelTouch?.();
    this.keep();
  }

  recordStickers() {
    const c = this.core;
    const got = earn({
      top: {
        tileBest: c.maxTile,
        tile2048: c.maxTile >= 2048 ? 2048 : 0,
      },
    });
    for (const s of got) {
      if (!this.earnedRun.some((x) => x.id === s.id)) this.earnedRun.push(s);
    }
    return got;
  }

  keep() {
    if (this.demo) return;
    const s = this.core.save();
    if (s) store.set('merge2048.save', s);
    this.recordStickers();
  }

  layout(aw, ah, dpr) {
    const k = Math.min(aw / VIEW_W, ah / VIEW_H, 1.5);
    this.canvas.style.width = `${Math.floor(VIEW_W * k)}px`;
    this.canvas.style.height = `${Math.floor(VIEW_H * k)}px`;
    this.css = k;
    this.k = k * dpr;
    this.canvas.width = Math.round(VIEW_W * this.k);
    this.canvas.height = Math.round(VIEW_H * this.k);
    this.cache.clear();
    this.bg = null;
  }

  // ---------- 操作 ----------
  act(id, down = true) {
    if (!down || this.ending > 0) return;
    if (id === 'undo') {
      if (!this.core.undo()) {
        this.ui.say(this.core.undos <= 0 ? '悔步次数用完啦，合出 128 能再攒' : '现在还没有上一步可退');
      }
      return;
    }
    this.core.slide(id);
  }

  key(code, down, repeat) {
    const id = {
      ArrowLeft: 'left',
      KeyA: 'left',
      ArrowRight: 'right',
      KeyD: 'right',
      ArrowUp: 'up',
      KeyW: 'up',
      ArrowDown: 'down',
      KeyS: 'down',
      KeyZ: 'undo',
      KeyU: 'undo',
      Backspace: 'undo',
    }[code];
    if (!id) return false;
    if (down && !repeat) this.act(id, true);
    return true;
  }

  bindTouch() {
    let p = null;
    this.cancelTouch = () => {
      p = null;
    };
    const pos = (e) => canvasPoint(this.canvas, e, VIEW_W, VIEW_H);

    this.canvas.addEventListener('pointerdown', (e) => {
      if (!this.ui.running() || p || e.button !== 0 || this.core.over || this.ending > 0) return;
      const [x, y] = pos(e);
      p = { id: e.pointerId, sx: x, sy: y, done: false };
      try {
        this.canvas.setPointerCapture(e.pointerId);
      } catch (_) {}
    });

    const move = (e) => {
      if (!p || p.id !== e.pointerId || p.done || !this.ui.running()) return;
      const [x, y] = pos(e);
      const dx = x - p.sx;
      const dy = y - p.sy;
      if (Math.hypot(dx, dy) < SWIPE) return;
      p.done = true;
      const dir = Math.abs(dx) >= Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up';
      this.act(dir, true);
    };

    const end = (e) => {
      if (!p || p.id !== e.pointerId) return;
      if (e.type === 'pointerup') move(e);
      p = null;
    };

    this.canvas.addEventListener('pointermove', move);
    this.canvas.addEventListener('pointerup', end);
    this.canvas.addEventListener('pointercancel', end);
    this.canvas.addEventListener('lostpointercapture', end);
  }

  // ---------- 每一帧 ----------
  frame(dt, running) {
    this.clock += dt;
    this.cheerTimer = Math.max(0, this.cheerTimer - dt);
    this.fx.tick(dt);
    if (this.anim) {
      this.anim.t += dt;
      if (this.anim.t >= TOTAL_T) this.anim = null;
    }
    this.handle(this.core.takeEvents());
    if (this.ending > 0 && (this.ending -= dt) <= 0) this.finish();
    if (running) this.refresh();
    this.draw();
  }

  cellCenter(r, c) {
    const { pad, gap, tile } = boardMetrics(this.core.size);
    return [
      BX + pad + c * (tile + gap) + tile / 2,
      BY + pad + r * (tile + gap) + tile / 2,
    ];
  }

  handle(events) {
    const c = this.core;
    for (const e of events) {
      if (e.t === 'move') {
        this.anim = { t: 0, moved: e.moved, merged: e.merged, spawned: e.spawned };
        if (e.merged.length) {
          const topMerge = Math.max(...e.merged.map((m) => m.value));
          const pitch = clamp(Math.round(Math.log2(topMerge)) - 2, 0, 9);
          play('pop', pitch);
          if (topMerge >= 128) {
            this.cheerTimer = 1.1;
            buzz(topMerge >= 512 ? [16, 24, 24] : 10);
            if (topMerge >= 512) play('meow');
            for (const m of e.merged) {
              if (m.value >= 128) {
                const [px, py] = this.cellCenter(m.at[0], m.at[1]);
                const st = styleOf(m.value);
                this.fx.burst(px, py, [st.bg, st.rim, '#FFD670'], m.value >= 512 ? 16 : 10, 175);
                this.fx.word(`${tierOf(m.value).name}！`, px, py - 14, {
                  size: m.value >= 512 ? 23 : 19,
                  color: '#FFF6D6',
                  life: 0.95,
                });
              }
            }
          }
          if (e.undoGain > 0) {
            this.fx.word(`悔一步 +${e.undoGain}`, VIEW_W - 82, 96, { size: 17, color: '#FFD670', life: 1 });
          }
        } else {
          play('move');
        }
        this.keep();
      }
      if (e.t === 'milestone') {
        play('win');
        buzz([24, 30, 40]);
        this.cheerTimer = 2.4;
        this.fx.shake = 0.45;
        this.fx.burst(BX + BSIZE / 2, BY + BSIZE / 2, ['#FFE074', '#FFB940', '#FFFDF7', '#FFA9A3'], 28, 230);
        this.fx.word('真神大胖胖驾到！', BX + BSIZE / 2, BY + 150, { size: 30, color: '#FFD670', life: 1.7 });
        const freshStickers = this.recordStickers();
        if (freshStickers.length) play('sticker');
        this.ui.say('合出 2048 真神大胖胖啦！可以继续挑战更高分');
      }
      if (e.t === 'undo') {
        this.anim = null;
        play('hold');
        buzz(8);
        this.fx.word('拍垫退一步', BX + BSIZE / 2, BY + 36, { size: 19, color: '#9FEAD7', life: 0.8 });
        this.keep();
      }
      if (e.t === 'over') {
        play(c.maxTile >= 2048 || e.reason === 'steps' ? 'win' : 'over');
        this.cancelTouch?.();
        this.ending = 0.95;
      }
    }
  }

  refresh() {
    const c = this.core;
    const flags = `${c.canUndo}/${c.undos}`;
    if (flags !== this.padFlags) {
      this.padFlags = flags;
      this.ui.pad('undo', {
        off: !c.canUndo,
        label: c.undos ? `悔一步 ×${c.undos}` : '悔一步',
      });
    }
    this.ui.set('score', c.score);
    this.ui.set('max', `${c.maxTile}·${tierOf(c.maxTile).name}`);
    if (c.mode === 'steps') this.ui.set('left', `${c.stepsLeft} 步`);
    else this.ui.set('moves', c.moves);
    this.ui.set('best', Math.max(store.best(`merge2048.${c.mode}`), c.score));
  }

  finish() {
    const c = this.core;
    store.del('merge2048.save');
    const fresh = store.record(`merge2048.${c.mode}`, c.score);
    this.recordStickers();
    const win = c.maxTile >= 2048 || c.mode === 'steps';
    this.ui.result({
      title:
        c.maxTile >= 2048
          ? '真神大胖胖圆满收工！'
          : c.mode === 'steps' && c.stepsLeft === 0
            ? '一百步走完啦！'
            : '猫窝塞得满满当当啦',
      record: fresh,
      win,
      rows: [
        ['得分', c.score],
        ['最高形态', `${c.maxTile}（${tierOf(c.maxTile).name}）`],
        ['总步数', `${c.moves} 步`],
      ],
      stickers: this.earnedRun,
      again: () => this.start(c.mode),
    });
  }

  // ---------- 棋盘与 11 阶萌猫方块绘制 ----------
  paintBg() {
    const dark = isDark();
    const edge = dark ? '#090e0c' : INK;
    const n = this.core.size;
    const { pad, gap, tile } = boardMetrics(n);

    this.bg = sprite(VIEW_W, VIEW_H, this.k, (g) => {
      g.translate(-VIEW_W / 2, -VIEW_H / 2);

      // 柔和榻榻米底墙
      const bgGrad = g.createLinearGradient(0, 0, 0, VIEW_H);
      bgGrad.addColorStop(0, dark ? '#18211d' : '#FAF0DC');
      bgGrad.addColorStop(1, dark ? '#121916' : '#ECD7B4');
      g.fillStyle = bgGrad;
      g.fillRect(0, 0, VIEW_W, VIEW_H);

      // 顶部胖胖陪伴卡
      rr(g, 10, 12 + 4, 400, 92, 16);
      g.fillStyle = dark ? 'rgba(0,0,0,.4)' : 'rgba(30,42,36,.16)';
      g.fill();
      rr(g, 10, 12, 400, 92, 16);
      g.fillStyle = dark ? '#1f2924' : '#FFFDF7';
      g.fill();
      g.strokeStyle = edge;
      g.lineWidth = 2.5;
      g.stroke();

      // 绗缝软垫大棋盘与硬阴影
      rr(g, BX, BY + 6, BSIZE, BSIZE, 20);
      g.fillStyle = dark ? 'rgba(0,0,0,.48)' : 'rgba(30,42,36,.22)';
      g.fill();

      rr(g, BX, BY, BSIZE, BSIZE, 20);
      g.fillStyle = dark ? '#24302b' : '#DFBE92';
      g.fill();

      // 软垫斜向绗缝压线
      g.save();
      rr(g, BX, BY, BSIZE, BSIZE, 20);
      g.clip();
      g.strokeStyle = dark ? 'rgba(255,255,255,.035)' : 'rgba(255,250,240,.32)';
      g.lineWidth = 1.5;
      g.setLineDash([5, 5]);
      for (let d = -BSIZE; d < BSIZE * 2; d += 48) {
        g.beginPath();
        g.moveTo(BX + d, BY);
        g.lineTo(BX + d - BSIZE, BY + BSIZE);
        g.stroke();
      }
      g.setLineDash([]);
      g.restore();

      rr(g, BX, BY, BSIZE, BSIZE, 20);
      g.strokeStyle = edge;
      g.lineWidth = 3;
      g.stroke();

      // 每个格子里的软窝凹槽与浅浅猫爪印
      for (let r = 0; r < n; r++) {
        for (let c = 0; c < n; c++) {
          const x = BX + pad + c * (tile + gap);
          const y = BY + pad + r * (tile + gap);
          rr(g, x, y, tile, tile, n === 5 ? 11 : 13);
          g.fillStyle = dark ? 'rgba(10,16,13,.45)' : 'rgba(130,86,42,.18)';
          g.fill();
          g.save();
          g.translate(x + tile / 2, y + tile / 2 + 2);
          drawPaw(g, tile * 0.34, dark ? 'rgba(255,255,255,.04)' : 'rgba(120,76,34,.11)');
          g.restore();
        }
      }
    });
  }

  drawCrown(g, s) {
    g.save();
    g.beginPath();
    g.moveTo(-s * 0.72, s * 0.32);
    g.lineTo(-s * 0.86, -s * 0.42);
    g.lineTo(-s * 0.32, -s * 0.04);
    g.lineTo(0, -s * 0.62);
    g.lineTo(s * 0.32, -s * 0.04);
    g.lineTo(s * 0.86, -s * 0.42);
    g.lineTo(s * 0.72, s * 0.32);
    g.closePath();
    g.fillStyle = '#FFD447';
    g.fill();
    g.strokeStyle = '#6E4508';
    g.lineWidth = Math.max(1.5, s * 0.14);
    g.lineJoin = 'round';
    g.stroke();
    // 皇冠小红宝石
    g.beginPath();
    g.arc(0, s * 0.06, s * 0.16, 0, Math.PI * 2);
    g.fillStyle = '#E84855';
    g.fill();
    g.restore();
  }

  drawScarf(g, r) {
    g.save();
    g.translate(0, r * 0.76);
    rr(g, -r * 0.82, -r * 0.22, r * 1.64, r * 0.42, r * 0.2);
    g.fillStyle = '#E0483E';
    g.fill();
    g.strokeStyle = '#5A1B16';
    g.lineWidth = Math.max(1.4, r * 0.09);
    g.stroke();
    // 垂下来的小围巾尾
    rr(g, r * 0.18, r * 0.05, r * 0.36, r * 0.52, r * 0.12);
    g.fillStyle = '#F26457';
    g.fill();
    g.stroke();
    g.restore();
  }

  drawSnackArt(g, kind, s) {
    g.save();
    g.lineJoin = g.lineCap = 'round';
    if (kind === 'fish') {
      g.rotate(-0.18);
      drawFish(g, s * 0.92, '#6EC4B7', '#21544D');
    } else if (kind === 'cheese') {
      // 芝士冻干小方块
      const w = s * 0.78;
      rr(g, -w / 2, -w * 0.42, w, w * 0.84, w * 0.2);
      g.fillStyle = '#FFD04D';
      g.fill();
      g.strokeStyle = '#784E0A';
      g.lineWidth = Math.max(1.8, s * 0.075);
      g.stroke();
      for (const [ox, oy, cr] of [[-0.2, -0.1, 0.11], [0.18, 0.12, 0.13], [0.16, -0.16, 0.07]]) {
        g.beginPath();
        g.arc(w * ox, w * oy, w * cr, 0, Math.PI * 2);
        g.fillStyle = '#E39D1C';
        g.fill();
      }
    } else if (kind === 'can') {
      // 美味猫罐头
      const w = s * 0.88;
      const h = s * 0.62;
      rr(g, -w / 2, -h * 0.36, w, h * 0.88, h * 0.22);
      g.fillStyle = '#F27959';
      g.fill();
      g.strokeStyle = '#5E2716';
      g.lineWidth = Math.max(1.8, s * 0.07);
      g.stroke();
      // 银色罐头顶盖
      g.beginPath();
      g.ellipse(0, -h * 0.34, w * 0.48, h * 0.24, 0, 0, Math.PI * 2);
      g.fillStyle = '#EEF2F3';
      g.fill();
      g.stroke();
      // 小鱼标贴
      drawFish(g, s * 0.38, '#FFF7E4', '#5E2716');
    } else if (kind === 'yarn') {
      // 毛线球
      const r = s * 0.4;
      g.beginPath();
      g.moveTo(r * 0.6, r * 0.65);
      g.quadraticCurveTo(r * 1.25, r * 0.95, r * 1.35, r * 0.35);
      g.strokeStyle = '#6B1F2C';
      g.lineWidth = Math.max(2, s * 0.08);
      g.stroke();
      g.beginPath();
      g.arc(0, 0, r, 0, Math.PI * 2);
      g.fillStyle = '#EE647A';
      g.fill();
      g.strokeStyle = '#6B1F2C';
      g.lineWidth = Math.max(1.8, s * 0.07);
      g.stroke();
      g.strokeStyle = '#FFA3B1';
      g.lineWidth = Math.max(1.4, s * 0.055);
      for (const [ax, ay, s0, s1] of [[-0.2, -0.1, -0.7, 1.5], [0.25, 0.15, 2.2, 4.3]]) {
        g.beginPath();
        g.arc(r * ax, r * ay, r * 0.72, s0, s1);
        g.stroke();
      }
    }
    g.restore();
  }

  tileSprite(val, tileSize) {
    const dark = isDark();
    const key = `${tileSize}:${val}:${dark ? 1 : 0}`;
    if (this.cache.has(key)) return this.cache.get(key);

    const st = styleOf(val);
    const tier = tierOf(val);
    const edge = dark ? '#090e0c' : INK;
    const rad = tileSize <= 72 ? 11 : 13;

    const sp = sprite(tileSize + 4, tileSize + 4, this.k, (g) => {
      const x = -tileSize / 2;
      const y = -tileSize / 2;

      // 方块立体底边与卡面
      rr(g, x, y, tileSize, tileSize, rad);
      g.fillStyle = dark ? st.darkRim : st.rim;
      g.fill();

      rr(g, x, y, tileSize, tileSize - 3.5, rad);
      if (val >= 2048 && !dark) {
        const gd = g.createLinearGradient(x, y, x + tileSize, y + tileSize);
        gd.addColorStop(0, '#FFF1A8');
        gd.addColorStop(0.5, '#FFE070');
        gd.addColorStop(1, '#FFC342');
        g.fillStyle = gd;
      } else {
        g.fillStyle = dark ? st.darkBg : st.bg;
      }
      g.fill();

      // 2048+ 暖金柔光放射纹
      if (val >= 2048) {
        g.save();
        rr(g, x, y, tileSize, tileSize - 3.5, rad);
        g.clip();
        g.fillStyle = dark ? 'rgba(255,224,116,.1)' : 'rgba(255,255,255,.35)';
        for (let i = 0; i < 8; i++) {
          g.save();
          g.rotate((i * Math.PI) / 4);
          g.beginPath();
          g.moveTo(0, 0);
          g.lineTo(-9, -tileSize);
          g.lineTo(9, -tileSize);
          g.closePath();
          g.fill();
          g.restore();
        }
        g.restore();
      }

      rr(g, x, y, tileSize, tileSize, rad);
      g.strokeStyle = edge;
      g.lineWidth = 2.2;
      g.stroke();

      // 左上角醒目数字徽章
      const digits = String(val).length;
      const numSize = Math.round(tileSize * (digits >= 4 ? 0.195 : digits === 3 ? 0.215 : 0.235));
      text(g, String(val), x + 8, y + numSize * 0.72 + 4, numSize, dark ? st.darkNum : st.num, {
        align: 'left',
        weight: 900,
      });

      // 中央萌猫或小零食插画
      g.save();
      g.translate(0, tileSize * 0.03);
      if (tier.kind === 'loaf') {
        g.translate(2, tileSize * 0.19);
        drawLoaf(g, tileSize * 0.64, 'happy');
        g.translate(-tileSize * 0.06, -tileSize * 0.44);
        this.drawCrown(g, tileSize * 0.12);
      } else if (tier.kind === 'cat') {
        const hr = tileSize * 0.225;
        const mood = val >= 128 ? 'happy' : 'open';
        if (tier.acc === 'scarf') {
          drawHead(g, hr, tier.coat, mood);
          this.drawScarf(g, hr);
        } else if (tier.acc === 'crown') {
          drawHead(g, hr, tier.coat, mood);
          g.translate(0, -hr * 1.12);
          this.drawCrown(g, tileSize * 0.115);
        } else {
          drawHead(g, hr, tier.coat, mood);
        }
      } else {
        this.drawSnackArt(g, tier.kind, tileSize * 0.44);
      }
      g.restore();

      // 底部形态小标题
      const capSize = Math.max(10, Math.round(tileSize * 0.145));
      text(g, tier.name, 0, y + tileSize - capSize * 0.82 - 3, capSize, dark ? st.darkSub : st.sub, {
        weight: 800,
      });
    });

    this.cache.set(key, sp);
    return sp;
  }

  putTile(g, val, cx, cy, tileSize, scale = 1) {
    const sp = this.tileSprite(val, tileSize);
    const w = (tileSize + 4) * scale;
    g.drawImage(sp, cx - w / 2, cy - w / 2, w, w);
  }

  drawHeader(g, dark) {
    const c = this.core;
    const calm = this.ui.calm;
    const tier = tierOf(c.maxTile);
    const edge = dark ? '#090e0c' : INK;

    // 蹲在顶栏看你合成的揣手胖胖
    const mood =
      c.over && c.maxTile < 512
        ? 'shock'
        : this.cheerTimer > 0 || c.maxTile >= 512
          ? 'happy'
          : this.clock % 4.2 < 0.15
            ? 'sleep'
            : 'open';

    g.save();
    g.translate(64, 92);
    if (!calm) g.scale(1, 1 + Math.sin(this.clock * 2.4) * 0.014);
    drawLoaf(g, 76, mood);
    if (c.maxTile >= 2048) {
      g.translate(-7, -53);
      this.drawCrown(g, 10);
    }
    g.restore();

    const rx = 118;
    const st = styleOf(c.maxTile);
    text(g, `当前最高：${c.maxTile} · ${tier.name}`, rx, 38, 15.5, dark ? '#EFE9DC' : INK, {
      align: 'left',
      weight: 900,
    });

    // 小色块徽章圆点
    g.beginPath();
    g.arc(388, 38, 9, 0, Math.PI * 2);
    g.fillStyle = dark ? st.darkRim : st.rim;
    g.fill();
    g.strokeStyle = edge;
    g.lineWidth = 1.6;
    g.stroke();

    // 拍垫悔步猫爪槽位
    text(g, '拍垫悔步', rx, 72, 13, dark ? '#9DA9A0' : '#666258', { align: 'left', weight: 800 });
    for (let i = 0; i < UNDO_MAX; i++) {
      const on = i < c.undos;
      g.save();
      g.translate(rx + 68 + i * 28, 71);
      rr(g, -11, -11, 22, 22, 7);
      g.fillStyle = on ? (dark ? '#38574A' : '#FFE5A3') : dark ? '#161E1A' : '#EFE8D8';
      g.fill();
      g.strokeStyle = on ? edge : dark ? '#2E3B35' : '#CFC5B2';
      g.lineWidth = 1.6;
      g.stroke();
      drawPaw(g, 12.5, on ? (dark ? '#9FEAD7' : '#C96E28') : dark ? '#34423B' : '#D3C9B6');
      g.restore();
    }

    text(
      g,
      c.mode === 'steps' ? `限 100 步冲高分` : '合出 128+ 攒悔步',
      394,
      72,
      12,
      dark ? '#8B9890' : '#7A7367',
      { align: 'right', weight: 700 },
    );
  }

  drawBoardTiles(g) {
    const c = this.core;
    const n = c.size;
    const { pad, gap, tile } = boardMetrics(n);
    const cellXY = (row, col) => [
      BX + pad + col * (tile + gap) + tile / 2,
      BY + pad + row * (tile + gap) + tile / 2,
    ];

    const a = this.anim;
    if (!a || this.ui.calm) {
      for (let r = 0; r < n; r++) {
        for (let col = 0; col < n; col++) {
          const v = c.grid[r][col];
          if (v) this.putTile(g, v, ...cellXY(r, col), tile);
        }
      }
      return;
    }

    if (a.t < SLIDE_T) {
      const p = 1 - Math.pow(1 - a.t / SLIDE_T, 3);
      const destCount = new Map();
      for (const m of a.moved) {
        const k = m.to[0] * n + m.to[1];
        destCount.set(k, (destCount.get(k) || 0) + 1);
      }
      const mergedMap = new Map();
      for (const m of a.merged) mergedMap.set(m.at[0] * n + m.at[1], m.value);
      const spawnKey = a.spawned ? a.spawned.at[0] * n + a.spawned.at[1] : -1;

      // 先画原地未动的方块（包括合并目标格上原地等待被撞的那一块）
      for (let r = 0; r < n; r++) {
        for (let col = 0; col < n; col++) {
          const v = c.grid[r][col];
          const k = r * n + col;
          if (!v || k === spawnKey) continue;
          if (mergedMap.has(k)) {
            if (destCount.get(k) === 1) {
              this.putTile(g, v / 2, ...cellXY(r, col), tile);
            }
          } else if (!destCount.get(k)) {
            this.putTile(g, v, ...cellXY(r, col), tile);
          }
        }
      }

      // 再画正在顺滑位移的方块
      for (const m of a.moved) {
        const row = m.from[0] + (m.to[0] - m.from[0]) * p;
        const col = m.from[1] + (m.to[1] - m.from[1]) * p;
        this.putTile(g, m.value, ...cellXY(row, col), tile);
      }
      return;
    }

    // 110ms 到位后的果冻弹跳放大与新块冒出阶段
    const q = clamp((a.t - SLIDE_T) / (TOTAL_T - SLIDE_T), 0, 1);
    const mergedSet = new Set(a.merged.map((m) => m.at[0] * n + m.at[1]));
    const spawnKey = a.spawned ? a.spawned.at[0] * n + a.spawned.at[1] : -1;

    for (let r = 0; r < n; r++) {
      for (let col = 0; col < n; col++) {
        const v = c.grid[r][col];
        if (!v) continue;
        const k = r * n + col;
        let scale = 1;
        if (mergedSet.has(k)) {
          scale = 1 + Math.sin(q * Math.PI) * 0.16;
        } else if (k === spawnKey) {
          scale = 0.25 + 0.75 * (1 - Math.pow(1 - q, 3));
        }
        this.putTile(g, v, ...cellXY(r, col), tile, scale);
      }
    }
  }

  draw() {
    if (!this.k) return;
    if (!this.bg) this.paintBg();
    const g = this.canvas.getContext('2d');
    const dark = isDark();

    g.setTransform(1, 0, 0, 1, 0, 0);
    g.drawImage(this.bg, 0, 0);
    g.setTransform(this.k, 0, 0, this.k, 0, 0);

    this.drawHeader(g, dark);

    const [sx, sy] = this.fx.offset(this.ui.calm);
    g.save();
    g.translate(sx, sy);
    this.drawBoardTiles(g);
    this.fx.draw(g, BX + 8, BX + BSIZE - 8);
    g.restore();
  }
}
