// 胖胖消消乐：木制零食柜画面、滑动手势、动画队列与音效。规则在 match-core.js
import { Match, MODES, SIZE } from './match-core.js';
import { INK, COATS, drawHead, drawLoaf, drawFish, drawPaw, rr, sprite, text } from './art.js';
import { play, buzz } from './audio.js';
import { store } from './store.js';
import { isDark } from './theme.js';
import { earn } from './stickers.js';
import { clamp } from './util.js';
import { canvasPoint } from './touch.js';
import { Fx } from './fx.js';

const VIEW_W = 420;
const VIEW_H = 524;
const CELL = 51;
const BOARD = SIZE * CELL; // 357
const BX = Math.floor((VIEW_W - BOARD) / 2); // 31
const BY = 128;

const BURST_COLORS = [
  '#E9C69D', // 0 punpun
  '#9DB8D2', // 1 blue
  '#FFA9A3', // 2 peach
  '#8FD9C6', // 3 mint
  '#FFFDF6', // 4 milk
  '#D49B6A', // 5 cocoa
];

const easeOutBack = (t) => {
  const c1 = 1.45;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
};

export class MatchGame {
  constructor({ canvas, ui }) {
    this.canvas = canvas;
    this.ui = ui;
    this.fx = new Fx();
    this.cache = new Map();
    this.anims = [];
    this.queuedSwap = null;
    this.sel = null;
    this.cur = null;
    this.idle = 0;
    this.forceHint = false;
    this.clock = 0;
    this.cheer = 0;
    this.ending = 0;
    this.pendingOver = false;
    this.bg = null;
    this.core = new Match('moves');
    this.demo = true;
    this.bindTouch();
  }

  get intro() {
    const saved = Match.restore(store.get('match.save'));
    return {
      title: '胖胖消消乐',
      lead: '把相邻的两样零食换个位，三只一样就能收走。凑出激光笔和彩虹猫罐头更过瘾！',
      modes: Object.entries(MODES).map(([id, m]) => ({
        id,
        ...m,
        best: store.best(`match.${id}`),
      })),
      resume: saved && {
        label: `接着上次（${MODES[saved.mode].name}，${saved.score} 分）`,
        go: () => this.start(saved.mode, saved),
      },
      help: [
        ['交换', '按住一格往上下左右滑一下，或者先后点相邻两格就能交换。'],
        ['逗猫激光笔', '四连会合出激光笔，再消除或直接拿它跟邻格交换，整排或整列一扫而空！'],
        ['彩虹猫罐头', '五连或 L/T 形五格以上合出彩虹罐头，跟旁边任一格交换就能收走全场同款！'],
        ['键盘', '方向键或 WASD 移动光标，空格选中后再按方向交换，H 闻一闻提示，P 暂停。'],
      ],
    };
  }

  hud = () => {
    if (this.core.mode === 'moves') return [['score', '得分'], ['left', '步数'], ['best', '最高']];
    if (this.core.mode === 'timed') return [['score', '得分'], ['left', '还剩'], ['best', '最高']];
    return [['score', '得分'], ['chain', '最高连消'], ['best', '最高']];
  };

  pads = [{ id: 'hint', label: '闻一闻提示', icon: 'hint' }];

  start(mode, saved) {
    this.cancelTouch?.();
    this.demo = false;
    this.core = saved || new Match(mode);
    if (!saved) store.del('match.save');
    this.fx.clear();
    this.anims = [];
    this.queuedSwap = null;
    this.sel = null;
    this.cur = null;
    this.idle = 0;
    this.forceHint = false;
    this.cheer = 0;
    this.ending = 0;
    this.pendingOver = false;
    this.ui.hud(this.hud());
    this.refresh();
  }

  pause() {
    this.cancelTouch?.();
    this.keep();
  }

  keep() {
    if (this.demo) return;
    const c = this.core;
    const s = c.save();
    if (s) store.set('match.save', s);
    if (c.mode === 'zen' && c.score > 0) {
      store.record('match.zen', c.score);
      earn({ top: { matchBest: c.score, matchChain: c.maxChain } });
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

  get locked() {
    return this.core.over || this.ending > 0 || this.pendingOver;
  }

  get busy() {
    return this.locked || this.anims.length > 0;
  }

  cellCenter(x, y) {
    return [BX + (x + 0.5) * CELL, BY + (y + 0.5) * CELL];
  }

  act(id, down = true) {
    if (!down) return;
    if (id === 'hint') this.triggerHint();
  }

  triggerHint() {
    if (this.busy || this.core.over) return;
    const h = this.core.findHint();
    if (!h) return;
    play('click');
    this.forceHint = true;
    this.idle = Math.max(this.idle, 5.2);
    const [ax, ay] = this.cellCenter(h.x1, h.y1);
    const [bx, by] = this.cellCenter(h.x2, h.y2);
    this.fx.burst((ax + bx) / 2, (ay + by) / 2, ['#FFD670', '#FFFDF7'], 8, 95);
    this.ui.say(`试试第 ${h.y1 + 1} 行第 ${h.x1 + 1} 格`);
  }

  key(code, down) {
    const step = {
      ArrowLeft: [-1, 0],
      KeyA: [-1, 0],
      ArrowRight: [1, 0],
      KeyD: [1, 0],
      ArrowUp: [0, -1],
      KeyW: [0, -1],
      ArrowDown: [0, 1],
      KeyS: [0, 1],
    }[code];
    if (!step && !['Space', 'Enter', 'KeyH'].includes(code)) return false;
    if (!down) return true;
    if (code === 'KeyH') {
      this.triggerHint();
      return true;
    }
    if (this.locked) return true;

    if (!this.cur) {
      this.cur = this.sel ? { ...this.sel } : { x: 3, y: 3 };
    }

    if (step) {
      if (this.sel) {
        const nx = this.sel.x + step[0];
        const ny = this.sel.y + step[1];
        if (nx >= 0 && nx < SIZE && ny >= 0 && ny < SIZE) {
          this.cur = { x: nx, y: ny };
          this.requestSwap(this.sel.x, this.sel.y, nx, ny);
        }
      } else {
        this.cur = {
          x: clamp(this.cur.x + step[0], 0, SIZE - 1),
          y: clamp(this.cur.y + step[1], 0, SIZE - 1),
        };
        play('move');
      }
      return true;
    }

    // Space / Enter 选中或取消选中当前格
    if (this.sel && this.sel.x === this.cur.x && this.sel.y === this.cur.y) {
      this.sel = null;
      play('unflag');
    } else if (this.sel && Math.abs(this.sel.x - this.cur.x) + Math.abs(this.sel.y - this.cur.y) === 1) {
      this.requestSwap(this.sel.x, this.sel.y, this.cur.x, this.cur.y);
    } else {
      this.sel = { ...this.cur };
      play('open');
    }
    return true;
  }

  bindTouch() {
    let p = null;
    this.cancelTouch = () => {
      p = null;
    };
    const toCell = (px, py) => {
      const cx = Math.floor((px - BX) / CELL);
      const cy = Math.floor((py - BY) / CELL);
      return cx >= 0 && cx < SIZE && cy >= 0 && cy < SIZE ? { x: cx, y: cy } : null;
    };

    this.canvas.addEventListener('pointerdown', (e) => {
      if (!this.ui.running() || e.button !== 0 || this.locked) return;
      const [px, py] = canvasPoint(this.canvas, e, VIEW_W, VIEW_H);
      const cell = toCell(px, py);
      if (!cell) {
        this.sel = null;
        return;
      }
      this.cur = null;
      try {
        this.canvas.setPointerCapture(e.pointerId);
      } catch (_) {}

      // 若已选中相邻的一格，直接交换（下落收尾期间自动入队无缝衔接）
      if (this.sel && Math.abs(this.sel.x - cell.x) + Math.abs(this.sel.y - cell.y) === 1) {
        this.requestSwap(this.sel.x, this.sel.y, cell.x, cell.y);
        p = null;
        return;
      }

      const wasSame = this.sel && this.sel.x === cell.x && this.sel.y === cell.y;
      this.sel = { ...cell };
      if (!wasSame) play('open');
      p = { id: e.pointerId, cell, sx: px, sy: py, wasSame, swapped: false };
    });

    this.canvas.addEventListener('pointermove', (e) => {
      if (!p || p.id !== e.pointerId || p.swapped || !this.ui.running() || this.locked) return;
      const [px, py] = canvasPoint(this.canvas, e, VIEW_W, VIEW_H);
      const dx = px - p.sx;
      const dy = py - p.sy;
      if (Math.max(Math.abs(dx), Math.abs(dy)) < CELL * 0.34) return;
      const dir = Math.abs(dx) >= Math.abs(dy) ? [Math.sign(dx), 0] : [0, Math.sign(dy)];
      const nx = p.cell.x + dir[0];
      const ny = p.cell.y + dir[1];
      p.swapped = true;
      if (nx >= 0 && nx < SIZE && ny >= 0 && ny < SIZE) {
        this.requestSwap(p.cell.x, p.cell.y, nx, ny);
      }
    });

    const end = (e) => {
      if (!p || p.id !== e.pointerId) return;
      if (e.type === 'pointerup' && !p.swapped && p.wasSame) {
        this.sel = null;
      }
      p = null;
    };
    this.canvas.addEventListener('pointerup', end);
    this.canvas.addEventListener('pointercancel', end);
    this.canvas.addEventListener('lostpointercapture', end);
  }

  requestSwap(x1, y1, x2, y2) {
    if (this.locked) return;
    if (this.anims.length > 0) {
      this.queuedSwap = [x1, y1, x2, y2];
      this.sel = null;
      return;
    }
    this.trySwap(x1, y1, x2, y2);
  }

  trySwap(x1, y1, x2, y2) {
    if (this.busy || this.core.over) return;
    const before = this.core.snapshot();
    const ok = this.core.swap(x1, y1, x2, y2);
    const evs = this.core.takeEvents();
    this.idle = 0;
    this.forceHint = false;

    if (!ok) {
      this.sel = null;
      play('bonk');
      buzz(12);
      this.anims.push({ type: 'badSwap', board: before, x1, y1, x2, y2, t: 0, dur: 0.18 });
      return;
    }

    this.sel = null;
    play('move');
    for (const e of evs) {
      if (e.t === 'swap') {
        this.anims.push({ type: 'swap', board: before, x1: e.x1, y1: e.y1, x2: e.x2, y2: e.y2, t: 0, dur: 0.12 });
      } else if (e.t === 'wave') {
        this.anims.push({ type: 'pop', wave: e, t: 0, dur: 0.15, started: false });
        this.anims.push({ type: 'drop', wave: e, t: 0, dur: 0.15, started: false });
      } else if (e.t === 'shuffle') {
        this.anims.push({ type: 'shuffle', board: e.board, t: 0, dur: 0.3, started: false });
      } else if (e.t === 'over') {
        this.pendingOver = true;
      }
    }
    this.keepSoon = true;
  }

  startWaveEffects(w) {
    this.cheer = 1.1;
    if (w.rainbows.length) {
      play('clear', 4);
      buzz([20, 25, 40]);
      this.fx.shake = Math.max(this.fx.shake, 0.45);
    } else if (w.lasers.length) {
      play('swish');
      play('clear', 2);
      buzz(16);
      this.fx.shake = Math.max(this.fx.shake, 0.3);
    } else {
      play('pop', Math.min(9, (w.chain - 1) * 2));
      if (w.chain >= 2) play('combo', Math.min(6, w.chain + 1));
      buzz(w.chain >= 2 ? 14 : 7);
      if (w.chain >= 3) this.fx.shake = Math.max(this.fx.shake, 0.24);
    }

    if (w.created.length) {
      const hasRb = w.created.some((s) => s.power === 'rainbow');
      play(hasRb ? 'hold' : 'flag');
    }

    let sumX = 0;
    let sumY = 0;
    for (const c of w.cleared) {
      const [px, py] = this.cellCenter(c.x, c.y);
      sumX += px;
      sumY += py;
      this.fx.burst(px, py, [BURST_COLORS[c.kind] || '#FFD670', '#FFFDF7'], 5, 130);
    }
    const mx = w.cleared.length ? sumX / w.cleared.length : VIEW_W / 2;
    const my = w.cleared.length ? sumY / w.cleared.length : BY + BOARD / 2;

    this.fx.word(`+${w.pts}`, mx, my - 8, {
      size: w.chain >= 3 || w.rainbows.length ? 28 : 21,
      color: w.chain >= 2 || w.rainbows.length ? '#FFD670' : '#FFF6D6',
      life: 0.9,
    });
    if (w.chain >= 2) {
      this.fx.word(`连消 ×${w.chain}`, mx, my + 20, { size: 20, color: '#FFA9A3', life: 1.0 });
      this.ui.say(`连消 ×${w.chain}，加 ${w.pts} 分`);
    }
    if (w.bonusMoves > 0) {
      this.fx.word(`步数 +${w.bonusMoves}`, VIEW_W / 2, BY + 18, { size: 22, color: '#9FE3D8', life: 1.2 });
    }
    if (w.bonusTime > 0) {
      this.fx.word(`+${Number(w.bonusTime.toFixed(1))} 秒`, VIEW_W - 70, 96, { size: 19, color: '#9FE3D8', life: 0.95 });
    }
  }

  frame(dt, running) {
    this.clock += dt;
    this.cheer = Math.max(0, this.cheer - dt);
    this.fx.tick(dt);

    if (running) {
      // 90 秒倒计时按真实时间持续推进，不会因连消动画停表导致无限拖堂
      if (!this.core.over) {
        this.core.tick(dt);
        for (const e of this.core.takeEvents()) {
          if (e.t === 'over') this.pendingOver = true;
        }
      }

      if (this.anims.length > 0) {
        const cur = this.anims[0];
        if (!cur.started) {
          cur.started = true;
          if (cur.type === 'pop') this.startWaveEffects(cur.wave);
          if (cur.type === 'shuffle') {
            play('spread', 5);
            this.fx.word('胖胖帮你重摆一下', VIEW_W / 2, BY + BOARD / 2, { size: 22, color: '#FFD670', life: 1.3 });
            this.ui.say('没有能凑的了，重新摆好啦');
          }
        }
        cur.t += dt;
        if (cur.t >= cur.dur) {
          this.anims.shift();
          if (!this.anims.length) {
            if (this.keepSoon) {
              this.keepSoon = false;
              this.keep();
            }
            if (this.queuedSwap && !this.locked) {
              const q = this.queuedSwap;
              this.queuedSwap = null;
              this.trySwap(q[0], q[1], q[2], q[3]);
            }
          }
        }
      } else if (!this.core.over) {
        if (this.queuedSwap && !this.locked) {
          const q = this.queuedSwap;
          this.queuedSwap = null;
          this.trySwap(q[0], q[1], q[2], q[3]);
        } else {
          this.idle += dt;
        }
      }

      if (this.pendingOver && !this.anims.length && this.ending <= 0) {
        this.pendingOver = false;
        this.queuedSwap = null;
        play('win');
        this.sel = null;
        this.ending = 0.85;
      }
    }

    if (this.ending > 0 && (this.ending -= dt) <= 0) this.finish();
    if (running) this.refresh();
    this.draw();
  }

  refresh() {
    const c = this.core;
    this.ui.set('score', c.score);
    if (c.mode === 'moves') this.ui.set('left', `${c.movesLeft} 步`);
    else if (c.mode === 'timed') this.ui.set('left', `${Math.ceil(c.left)} 秒`);
    else this.ui.set('chain', c.maxChain ? `${c.maxChain} 连` : '1 连');
    const best = store.best(`match.${c.mode}`);
    this.ui.set('best', Math.max(best, c.score));
  }

  finish() {
    const c = this.core;
    store.del('match.save');
    const fresh = store.record(`match.${c.mode}`, c.score);
    const got = earn({
      top: {
        matchBest: c.score,
        matchChain: c.maxChain,
      },
    });
    this.ui.result({
      title: c.mode === 'timed' ? '时间到，收罐头啦！' : '三十步圆满收工！',
      record: fresh,
      win: true,
      rows: [
        ['总得分', c.score],
        ['最高连消', `${Math.max(1, c.maxChain)} 连消`],
        ['收走零食', `${c.clearedTotal} 个`],
      ],
      stickers: got,
      again: () => this.start(c.mode),
    });
  }

  // ---------- 精灵缓存与绘制 ----------
  tileSprite(kind, power) {
    const dark = isDark();
    const key = `t:${kind}:${power || 'n'}:${dark ? 1 : 0}`;
    if (!this.cache.has(key)) {
      this.cache.set(
        key,
        sprite(CELL, CELL, this.k, (g) => this.paintTile(g, kind, power, dark)),
      );
    }
    return this.cache.get(key);
  }

  paintTile(g, kind, power, dark) {
    const edge = dark ? '#090e0c' : INK;
    const s = CELL - 6; // 45
    const h = s / 2;

    // 彩虹猫罐头专属造型
    if (power === 'rainbow') {
      rr(g, -h + 1, -h + 3, s - 2, s - 2, 12);
      g.fillStyle = 'rgba(0,0,0,.25)';
      g.fill();

      rr(g, -h + 1, -h + 1, s - 2, s - 3, 12);
      g.fillStyle = '#FFD670';
      g.fill();
      g.save();
      g.clip();
      const bands = ['#FF857D', '#FFD66B', '#8CE0C9', '#82B7F5', '#C99EF5'];
      const bh = (s - 8) / bands.length;
      bands.forEach((col, i) => {
        g.fillStyle = col;
        g.fillRect(-h, -h + 4 + i * bh, s, bh + 0.6);
      });
      // 罐头顶盖银边
      g.fillStyle = '#FFFDF7';
      g.fillRect(-h, -h + 1, s, 6);
      g.restore();

      rr(g, -h + 1, -h + 1, s - 2, s - 3, 12);
      g.strokeStyle = edge;
      g.lineWidth = 2.5;
      g.stroke();

      // 金色大星星徽章
      g.beginPath();
      for (let i = 0; i < 10; i++) {
        const a = -Math.PI / 2 + (i * Math.PI) / 5;
        const r = i % 2 === 0 ? 12.5 : 5.8;
        const px = Math.cos(a) * r;
        const py = Math.sin(a) * r + 1.5;
        if (i === 0) g.moveTo(px, py);
        else g.lineTo(px, py);
      }
      g.closePath();
      g.fillStyle = '#FFF9DC';
      g.fill();
      g.strokeStyle = edge;
      g.lineWidth = 2;
      g.lineJoin = 'round';
      g.stroke();
      return;
    }

    // 普通块与激光笔块的圆角饼干底座
    const pads = dark
      ? ['#3A2E23', '#23303D', '#3B2527', '#1E342E', '#302B3D', '#36291F']
      : ['#FFF3DF', '#E7F2FD', '#FFE9E7', '#E4FAF2', '#F3ECFF', '#FCEBD6'];
    const rims = dark
      ? ['#2A2018', '#18222C', '#2B1A1C', '#152521', '#221E2C', '#271C15']
      : ['#E5C9A1', '#BFD8F2', '#F4BFB9', '#B3E8D7', '#D6C7F7', '#E8C59E'];

    // 投影
    rr(g, -h + 1, -h + 3, s - 2, s - 3, 12);
    g.fillStyle = dark ? 'rgba(0,0,0,.38)' : 'rgba(60,38,18,.18)';
    g.fill();

    rr(g, -h + 1, -h + 1, s - 2, s - 4, 12);
    g.fillStyle = pads[kind];
    g.fill();
    g.save();
    g.clip();
    g.fillStyle = rims[kind];
    g.fillRect(-h, h - 7, s, 7);
    g.fillStyle = dark ? 'rgba(255,255,255,.08)' : 'rgba(255,255,255,.55)';
    g.fillRect(-h, -h + 1, s, 4);

    // 逗猫激光笔条纹光环背景
    if (power === 'lineH' || power === 'lineV') {
      g.strokeStyle = dark ? 'rgba(255,120,110,.32)' : 'rgba(235,75,65,.25)';
      g.lineWidth = 4;
      for (let d = -40; d <= 40; d += 12) {
        g.beginPath();
        g.moveTo(d - 16, -26);
        g.lineTo(d + 16, 26);
        g.stroke();
      }
    }
    g.restore();

    rr(g, -h + 1, -h + 1, s - 2, s - 4, 12);
    g.strokeStyle = power ? '#E0483E' : edge;
    g.lineWidth = power ? 2.6 : 2.1;
    g.stroke();

    // 6 种胖胖零食图案
    g.save();
    g.translate(0, -0.5);
    if (kind === 0) {
      g.translate(0, 2);
      drawHead(g, 15.2, 'punpun', 'open');
    } else if (kind === 1) {
      g.translate(0, 2);
      drawHead(g, 15.2, 'blue', 'open');
    } else if (kind === 2) {
      g.translate(0, 2);
      drawHead(g, 15.2, 'peach', 'happy');
    } else if (kind === 3) {
      g.rotate(-0.38);
      drawFish(g, 28, '#72D1BC', edge);
    } else if (kind === 4) {
      // 奶白软糯猫爪团子
      g.beginPath();
      g.arc(0, 1, 15, 0, Math.PI * 2);
      g.fillStyle = COATS.milk.bg;
      g.fill();
      g.strokeStyle = edge;
      g.lineWidth = 2;
      g.stroke();
      g.save();
      g.translate(0, 1.5);
      drawPaw(g, 19, '#F48B9B');
      g.restore();
    } else if (kind === 5) {
      // 可可金铃铛
      g.strokeStyle = '#D8433A';
      g.lineWidth = 5;
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(-11, -11);
      g.lineTo(11, -11);
      g.stroke();
      g.beginPath();
      g.arc(0, 2, 13.5, 0, Math.PI * 2);
      const bell = g.createRadialGradient(-4, -3, 2, 0, 2, 14);
      bell.addColorStop(0, '#FFE885');
      bell.addColorStop(0.7, '#F0B93E');
      bell.addColorStop(1, '#B97E1A');
      g.fillStyle = bell;
      g.fill();
      g.strokeStyle = edge;
      g.lineWidth = 2.1;
      g.stroke();
      g.strokeStyle = edge;
      g.lineWidth = 1.8;
      g.beginPath();
      g.moveTo(-13, 1);
      g.lineTo(13, 1);
      g.stroke();
      g.beginPath();
      g.arc(0, 7, 2.6, 0, Math.PI * 2);
      g.fillStyle = edge;
      g.fill();
      g.beginPath();
      g.moveTo(0, 7);
      g.lineTo(0, 14);
      g.stroke();
    }
    g.restore();

    // 逗猫激光笔双向发射头标记
    if (power === 'lineH' || power === 'lineV') {
      g.fillStyle = '#FF5247';
      g.strokeStyle = edge;
      g.lineWidth = 1.6;
      const pts = power === 'lineH' ? [[-h + 2, 0, -1, 0], [h - 2, 0, 1, 0]] : [[0, -h + 2, 0, -1], [0, h - 3, 0, 1]];
      for (const [px, py, dx, dy] of pts) {
        g.beginPath();
        if (dx !== 0) {
          g.moveTo(px + dx * 4, py);
          g.lineTo(px - dx * 4, py - 5);
          g.lineTo(px - dx * 4, py + 5);
        } else {
          g.moveTo(px, py + dy * 4);
          g.lineTo(px - 5, py - dy * 4);
          g.lineTo(px + 5, py - dy * 4);
        }
        g.closePath();
        g.fill();
        g.stroke();
      }
    }
  }

  paintBg() {
    const dark = isDark();
    const edge = dark ? '#090e0c' : INK;
    this.bg = sprite(VIEW_W, VIEW_H, this.k, (g) => {
      g.translate(-VIEW_W / 2, -VIEW_H / 2);

      // 奶油护墙板背景
      g.fillStyle = dark ? '#161F1C' : '#FFFDF7';
      g.fillRect(0, 0, VIEW_W, VIEW_H);
      g.strokeStyle = dark ? 'rgba(255,255,255,.035)' : 'rgba(160,130,95,.12)';
      g.lineWidth = 2;
      for (let x = 22; x < VIEW_W; x += 34) {
        g.beginPath();
        g.moveTo(x, 0);
        g.lineTo(x, VIEW_H);
        g.stroke();
      }

      // 木制零食柜外框与硬投影
      rr(g, BX - 12, BY - 22, BOARD + 24, BOARD + 38, 18);
      g.fillStyle = dark ? 'rgba(0,0,0,.48)' : 'rgba(30,42,36,.2)';
      g.fill();

      rr(g, BX - 14, BY - 26, BOARD + 28, BOARD + 38, 18);
      const wood = g.createLinearGradient(0, BY - 26, 0, BY + BOARD + 14);
      wood.addColorStop(0, dark ? '#4E3926' : '#DDA86E');
      wood.addColorStop(1, dark ? '#382719' : '#B98048');
      g.fillStyle = wood;
      g.fill();
      g.strokeStyle = edge;
      g.lineWidth = 3;
      g.stroke();

      // 零食柜顶檐横条
      rr(g, BX - 20, BY - 30, BOARD + 40, 16, 8);
      g.fillStyle = dark ? '#5F462F' : '#ECC08A';
      g.fill();
      g.strokeStyle = edge;
      g.lineWidth = 2.6;
      g.stroke();

      // 7x7 零食格内衬（深浅棋盘木格）
      rr(g, BX - 3, BY - 3, BOARD + 6, BOARD + 6, 12);
      g.fillStyle = edge;
      g.fill();

      for (let y = 0; y < SIZE; y++) {
        for (let x = 0; x < SIZE; x++) {
          const odd = (x + y) & 1;
          g.fillStyle = dark ? (odd ? '#1F2824' : '#25302B') : (odd ? '#F6E8D0' : '#FFF6E6');
          const px = BX + x * CELL;
          const py = BY + y * CELL;
          g.fillRect(px, py, CELL, CELL);
        }
      }

      rr(g, BX - 2, BY - 2, BOARD + 4, BOARD + 4, 10);
      g.strokeStyle = edge;
      g.lineWidth = 2.4;
      g.stroke();
    });
  }

  putTile(g, kind, power, cx, cy, scale = 1, alpha = 1) {
    if (scale <= 0.02 || alpha <= 0.01) return;
    const img = this.tileSprite(kind, power);
    g.save();
    g.globalAlpha = alpha;
    g.translate(cx, cy);
    if (scale !== 1) g.scale(scale, scale);
    g.drawImage(img, -CELL / 2, -CELL / 2, CELL, CELL);
    g.restore();
  }

  drawBoardState(g) {
    const c = this.core;
    const cur = this.anims[0];

    if (!cur) {
      const hint = !c.over && (this.forceHint || this.idle >= 5) ? c.findHint() : null;
      const pulse = hint && !this.ui.calm ? 1 + Math.sin(this.clock * 7) * 0.075 : 1.05;
      for (let y = 0; y < SIZE; y++) {
        for (let x = 0; x < SIZE; x++) {
          const t = c.grid[y][x];
          if (!t) continue;
          const isHint = hint && ((hint.x1 === x && hint.y1 === y) || (hint.x2 === x && hint.y2 === y));
          const [px, py] = this.cellCenter(x, y);
          this.putTile(g, t.kind, t.power, px, py, isHint ? pulse : 1);
          if (isHint) {
            rr(g, px - CELL / 2 + 3, py - CELL / 2 + 3, CELL - 6, CELL - 6, 12);
            g.strokeStyle = '#FFD670';
            g.lineWidth = 3;
            g.stroke();
          }
        }
      }
      return;
    }

    const p = clamp(cur.t / cur.dur, 0, 1);

    if (cur.type === 'swap' || cur.type === 'badSwap') {
      const k = cur.type === 'badSwap' ? Math.sin(p * Math.PI) * 0.72 : p;
      const b = cur.board;
      for (let y = 0; y < SIZE; y++) {
        for (let x = 0; x < SIZE; x++) {
          if ((x === cur.x1 && y === cur.y1) || (x === cur.x2 && y === cur.y2)) continue;
          const t = b[y][x];
          if (t) this.putTile(g, t.kind, t.power, ...this.cellCenter(x, y));
        }
      }
      const t1 = b[cur.y1][cur.x1];
      const t2 = b[cur.y2][cur.x2];
      const [ax, ay] = this.cellCenter(cur.x1, cur.y1);
      const [bx, by] = this.cellCenter(cur.x2, cur.y2);
      if (t2) this.putTile(g, t2.kind, t2.power, bx + (ax - bx) * k, by + (ay - by) * k, 1.03);
      if (t1) this.putTile(g, t1.kind, t1.power, ax + (bx - ax) * k, ay + (by - ay) * k, 1.08);
      return;
    }

    if (cur.type === 'pop') {
      const w = cur.wave;
      const b = w.boardBeforePop;
      const gone = new Set(w.cleared.map((item) => item.y * SIZE + item.x));
      for (let y = 0; y < SIZE; y++) {
        for (let x = 0; x < SIZE; x++) {
          const t = b[y][x];
          if (!t) continue;
          const [px, py] = this.cellCenter(x, y);
          if (gone.has(y * SIZE + x)) {
            const z = p < 0.25 ? 1 + p * 0.5 : Math.max(0, 1.125 * (1 - (p - 0.25) / 0.75));
            this.putTile(g, t.kind, t.power, px, py, z, 1 - p * 0.65);
          } else {
            this.putTile(g, t.kind, t.power, px, py);
          }
        }
      }
      // 新合成特殊块渐现
      for (const sp of w.created) {
        this.putTile(g, sp.kind, sp.power, ...this.cellCenter(sp.x, sp.y), easeOutBack(p), p);
      }
      // 逗猫激光笔光束特效
      for (const l of w.lasers) {
        g.save();
        g.globalAlpha = 1 - p * 0.85;
        if (l.axis === 'h') {
          const [, cy] = this.cellCenter(0, l.index);
          g.fillStyle = '#FF5247';
          g.fillRect(BX, cy - 10 * (1 - p * 0.5), BOARD, 20 * (1 - p * 0.5));
          g.fillStyle = '#FFF9DC';
          g.fillRect(BX, cy - 4, BOARD, 8);
        } else {
          const [cx] = this.cellCenter(l.index, 0);
          g.fillStyle = '#FF5247';
          g.fillRect(cx - 10 * (1 - p * 0.5), BY, 20 * (1 - p * 0.5), BOARD);
          g.fillStyle = '#FFF9DC';
          g.fillRect(cx - 4, BY, 8, BOARD);
        }
        g.restore();
      }
      // 彩虹猫罐头闪电连线特效
      for (const rb of w.rainbows) {
        const [fx, fy] = this.cellCenter(rb.from[0], rb.from[1]);
        g.save();
        g.globalAlpha = 1 - p * 0.8;
        g.lineCap = 'round';
        for (const [tx, ty] of rb.targets) {
          const [px, py] = this.cellCenter(tx, ty);
          g.strokeStyle = '#FFD670';
          g.lineWidth = 5 * (1 - p * 0.5);
          g.beginPath();
          g.moveTo(fx, fy);
          g.lineTo(px, py);
          g.stroke();
          g.strokeStyle = '#FFFDF7';
          g.lineWidth = 2;
          g.stroke();
        }
        g.restore();
      }
      return;
    }

    if (cur.type === 'drop') {
      const w = cur.wave;
      const b = w.boardAfterDrop;
      const fallMap = new Map();
      for (const m of w.moved) fallMap.set(m.toY * SIZE + m.x, m);
      const ease = easeOutBack(p);
      for (let y = 0; y < SIZE; y++) {
        for (let x = 0; x < SIZE; x++) {
          const t = b[y][x];
          if (!t) continue;
          const m = fallMap.get(y * SIZE + x);
          const drawY = m ? m.fromY + (m.toY - m.fromY) * ease : y;
          const [px, py] = this.cellCenter(x, drawY);
          this.putTile(g, t.kind, t.power, px, py);
        }
      }
      return;
    }

    if (cur.type === 'shuffle') {
      const b = cur.board;
      const bounce = 1 - Math.sin(p * Math.PI) * 0.35;
      for (let y = 0; y < SIZE; y++) {
        for (let x = 0; x < SIZE; x++) {
          const t = b[y][x];
          if (t) this.putTile(g, t.kind, t.power, ...this.cellCenter(x, y), bounce);
        }
      }
    }
  }

  draw() {
    if (!this.k) return;
    if (!this.bg) this.paintBg();
    const g = this.canvas.getContext('2d');
    const c = this.core;
    const dark = isDark();
    const edge = dark ? '#090e0c' : INK;

    g.setTransform(1, 0, 0, 1, 0, 0);
    g.drawImage(this.bg, 0, 0);

    const [sx, sy] = this.fx.offset(this.ui.calm);
    g.setTransform(this.k, 0, 0, this.k, 0, 0);

    // 趴在零食柜顶上看你理零食的胖胖
    g.save();
    g.translate(VIEW_W / 2, BY - 28);
    if (!this.ui.calm) g.scale(1, 1 + Math.sin(this.clock * 2.4) * 0.015);
    const mood = this.cheer > 0 ? 'happy' : this.idle > 5.5 || this.clock % 4.5 < 0.16 ? 'sleep' : 'open';
    drawLoaf(g, 92, mood);
    g.restore();

    // 九十秒限时进度条（嵌在柜檐上，一目了然）
    if (c.mode === 'timed' && !this.demo) {
      const pct = clamp(c.left / MODES.timed.limit, 0, 1);
      rr(g, BX + 4, BY - 26, BOARD - 8, 8, 4);
      g.fillStyle = dark ? '#221811' : '#8F5F31';
      g.fill();
      if (pct > 0) {
        rr(g, BX + 4, BY - 26, Math.max(8, (BOARD - 8) * pct), 8, 4);
        g.fillStyle = c.left <= 10 ? '#FF6B5E' : '#FFD670';
        g.fill();
      }
    }

    // 棋盘裁剪区（新零食从顶檐自然滑落进入柜格）
    g.save();
    rr(g, BX - 1, BY - 1, BOARD + 2, BOARD + 2, 9);
    g.clip();
    g.translate(sx, sy);

    this.drawBoardState(g);

    // 选中框（连消收尾时也即时显示预选反馈，方便快手衔接下一拍）与键盘光标
    if (this.sel && !this.locked) {
      const [px, py] = this.cellCenter(this.sel.x, this.sel.y);
      const z = this.ui.calm ? 0 : Math.sin(this.clock * 8) * 1.5;
      rr(g, px - CELL / 2 + 2 - z, py - CELL / 2 + 2 - z, CELL - 4 + z * 2, CELL - 4 + z * 2, 13);
      g.strokeStyle = edge;
      g.lineWidth = 4.5;
      g.stroke();
      g.strokeStyle = '#FFD670';
      g.lineWidth = 2.4;
      g.stroke();
    }
    if (this.cur && !this.anims.length) {
      const [px, py] = this.cellCenter(this.cur.x, this.cur.y);
      rr(g, px - CELL / 2 + 4, py - CELL / 2 + 4, CELL - 8, CELL - 8, 11);
      g.setLineDash([5, 4]);
      g.strokeStyle = dark ? '#FFF6D6' : INK;
      g.lineWidth = 2.2;
      g.stroke();
      g.setLineDash([]);
    }

    this.fx.draw(g, BX + 6, BX + BOARD - 6);
    g.restore();

    if (c.mode === 'timed' && c.left <= 5 && c.left > 0 && !this.demo) {
      text(g, String(Math.ceil(c.left)), VIEW_W - 48, 56, 38, '#FFD670', { stroke: edge, weight: 900 });
    }
  }
}
