// 贪吃长胖胖：客厅编织地毯上的长条胖胖猫，画面、手势和声音。规则在 snake-core.js
import { Snake, MODES, COLS, ROWS, MINT_DURATION } from './snake-core.js';
import { INK, COATS, drawHead, drawLoaf, drawFish, drawPaw, rr, sprite, text } from './art.js';
import { play, buzz } from './audio.js';
import { store } from './store.js';
import { isDark } from './theme.js';
import { earn } from './stickers.js';
import { clamp } from './util.js';
import { canvasPoint } from './touch.js';
import { Fx } from './fx.js';

const VIEW_W = 420;
const VIEW_H = 552;
const CELL = 26;
const BX = 15;
const BY = 90;
const BW = COLS * CELL;
const BH = ROWS * CELL;
const SWIPE = 18;

export class SnakeGame {
  constructor({ canvas, ui }) {
    this.canvas = canvas;
    this.ui = ui;
    this.fx = new Fx();
    this.cache = new Map();
    this.bg = null;
    this.clock = 0;
    this.eatTimer = 0;
    this.shieldFlash = 0;
    this.ending = 0;
    this.core = new Snake('classic');
    this.countedFish = 0;
    this.demo = true;
    this.bindTouch();
  }

  get intro() {
    const saved = Snake.restore(store.get('snake.save'));
    return {
      title: '贪吃长胖胖',
      lead: '胖胖在地毯上闻着鱼干走，越吃身体越长。滑一下或点一下就能拐弯。',
      modes: Object.entries(MODES).map(([id, m]) => ({
        id,
        ...m,
        best: store.best(`snake.${id}`),
      })),
      resume: saved && {
        label: `接着上次（${MODES[saved.mode].name}，${saved.score} 分）`,
        go: () => this.start(saved.mode, saved),
      },
      help: [
        ['手机', '在画面上往哪边滑就往哪边拐，不松手也能连着拐弯；轻点胖胖头顶两侧也能直接转向。'],
        ['键盘', '方向键 ↑ ↓ ← → 或 W A S D 转向，快速连按两下也能顺滑折返，P 暂停。'],
        ['小零食', '每吃 5 条小鱼干会蹦出限时黄金冻干（+35 分）；吃到猫薄荷球会有 6 秒微醺护盾，能安全挡一次撞墙或咬尾巴。'],
      ],
    };
  }

  hud = () => [
    ['score', '得分'],
    ['len', '身长'],
    ['fish', '鱼干'],
    ['best', '最高'],
  ];

  pads = [
    { id: 'left', label: '左', icon: 'left' },
    { id: 'up', label: '上', icon: 'up' },
    { id: 'down', label: '下', icon: 'down' },
    { id: 'right', label: '右', icon: 'right' },
  ];

  start(mode, saved) {
    this.demo = false;
    this.core = saved || new Snake(mode);
    if (!saved) store.del('snake.save');
    this.fx.clear();
    this.eatTimer = 0;
    this.shieldFlash = 0;
    this.ending = 0;
    this.bg = null;
    this.cancelTouch?.();
    this.countedFish = this.core.fishEaten;
    this.ui.hud(this.hud());
    this.refresh();
  }

  pause() {
    this.cancelTouch?.();
    this.keep();
  }

  keep() {
    if (this.demo) return;
    const s = this.core.save();
    if (s) store.set('snake.save', s);
    const newlyEatenFish = Math.max(0, this.core.fishEaten - this.countedFish);
    if (newlyEatenFish > 0 || this.core.body.length > 3) {
      earn({ add: { snakeFish: newlyEatenFish }, top: { snakeLen: this.core.body.length } });
      this.countedFish = this.core.fishEaten;
    }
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
    this.core.queueName(id);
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
    }[code];
    if (!id) return false;
    if (down && !repeat) this.act(id, true);
    return true;
  }

  headPixel() {
    const c = this.core;
    const b = c.body[0];
    const p = c.prevBody[0] || b;
    let dx = b.x - p.x;
    let dy = b.y - p.y;
    if (dx > 1) dx -= COLS;
    if (dx < -1) dx += COLS;
    if (dy > 1) dy -= ROWS;
    if (dy < -1) dy += ROWS;
    const wx = (((p.x + dx * c.progress) % COLS) + COLS) % COLS;
    const wy = (((p.y + dy * c.progress) % ROWS) + ROWS) % ROWS;
    return [BX + (wx + 0.5) * CELL, BY + (wy + 0.5) * CELL];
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
      p = { id: e.pointerId, sx: x, sy: y, swiped: false, lastDir: '' };
      try {
        this.canvas.setPointerCapture(e.pointerId);
      } catch (_) {}
    });

    const move = (e) => {
      if (!p || p.id !== e.pointerId || !this.ui.running()) return;
      const [x, y] = pos(e);
      const dx = x - p.sx;
      const dy = y - p.sy;
      if (Math.hypot(dx, dy) < SWIPE) return;
      const dir = Math.abs(dx) >= Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up';
      p.sx = x;
      p.sy = y;
      p.swiped = true;
      if (dir !== p.lastDir) {
        p.lastDir = dir;
        this.core.queueName(dir);
      }
    };

    const end = (e) => {
      if (!p || p.id !== e.pointerId) return;
      if (e.type === 'pointerup') {
        move(e);
        if (p && !p.swiped && this.ui.running() && !this.core.over) {
          const [x, y] = pos(e);
          const [hx, hy] = this.headPixel();
          const vx = x - hx;
          const vy = y - hy;
          if (Math.hypot(vx, vy) >= 6) {
            const ref = this.core.turnQueue.length ? this.core.turnQueue[this.core.turnQueue.length - 1] : this.core.dir;
            if (ref.dx !== 0) {
              this.core.queueName(vy < 0 ? 'up' : 'down');
            } else {
              this.core.queueName(vx < 0 ? 'left' : 'right');
            }
          }
        }
      }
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
    this.eatTimer = Math.max(0, this.eatTimer - dt);
    this.shieldFlash = Math.max(0, this.shieldFlash - dt);
    this.fx.tick(dt);
    if (running) this.core.tick(dt);
    this.handle(this.core.takeEvents());
    if (this.ending > 0 && (this.ending -= dt) <= 0) this.finish();
    if (running) this.refresh();
    this.draw();
  }

  cellCenter(x, y) {
    return [BX + (x + 0.5) * CELL, BY + (y + 0.5) * CELL];
  }

  handle(events) {
    const c = this.core;
    for (const e of events) {
      if (e.t === 'turn') play('move');
      if (e.t === 'eat') {
        this.eatTimer = 0.34;
        const [px, py] = this.cellCenter(e.x, e.y);
        if (e.kind === 'gold') {
          play('level');
          buzz([14, 24, 18]);
          this.fx.burst(px, py, ['#FFD65A', '#FFF4B8', '#F29F38'], 14, 185);
          this.fx.word(`黄金冻干 +${e.pts}`, px, py - 12, { size: 22, color: '#FFD670', life: 1.05 });
          this.ui.say(`吃到黄金冻干，加 ${e.pts} 分`);
        } else if (e.kind === 'mint') {
          play('meow');
          buzz(16);
          this.fx.burst(px, py, ['#8FD9C6', '#D4F9EE', '#5BB59F'], 14, 175);
          this.fx.word(`微醺护盾 +${e.pts}`, px, py - 12, { size: 21, color: '#9FEAD7', life: 1.1 });
          this.ui.say('猫薄荷微醺护盾开启 6 秒');
        } else {
          play('eat');
          buzz(8);
          this.fx.burst(px, py, ['#6EC4B7', '#FFF6D6', '#E9C69D'], 7, 130);
          this.fx.word(`+${e.pts}`, px, py - 10, { size: 18, color: '#FFF6D6', life: 0.72 });
        }
        if (e.len === 25) {
          this.fx.word('一米长条猫！', BX + BW / 2, BY + 120, { size: 28, color: '#FFD670', life: 1.4 });
        }
      }
      if (e.t === 'bonus') {
        play('pop', e.type === 'gold' ? 5 : 3);
        const [px, py] = this.cellCenter(e.x, e.y);
        this.fx.burst(px, py, e.type === 'gold' ? '#FFD670' : '#8FD9C6', 8, 120);
      }
      if (e.t === 'shield') {
        play('bounce');
        buzz([18, 25, 18]);
        this.shieldFlash = 0.45;
        this.fx.shake = 0.35;
        const [px, py] = this.cellCenter(e.x, e.y);
        this.fx.burst(px, py, ['#8FD9C6', '#FFFFFF', '#FFD670'], 16, 190);
        this.fx.word(e.kind === 'wall' ? '护盾弹开啦！' : '软乎乎穿过去啦！', px, py - 16, {
          size: 21,
          color: '#9FEAD7',
          life: 1.1,
        });
        this.ui.say('猫薄荷护盾帮胖胖挡了一下');
      }
      if (e.t === 'crash') {
        play('bonk');
        buzz([35, 30, 55]);
        this.fx.shake = 0.55;
        const [px, py] = this.cellCenter(e.x, e.y);
        this.fx.burst(px, py, ['#FFB08A', '#FFFDF7', '#E9C69D'], 14, 175);
        this.fx.word(e.reason === 'wall' ? '咚！撞头啦' : '咬到尾巴啦', px, py - 18, {
          size: 23,
          color: '#FFB08A',
          life: 1.15,
        });
      }
      if (e.t === 'over' || e.t === 'win') {
        play(e.t === 'win' ? 'win' : 'over');
        this.cancelTouch?.();
        this.ending = 0.95;
      }
    }
  }

  refresh() {
    const c = this.core;
    this.ui.set('score', c.score);
    this.ui.set('len', `${c.body.length} 节`);
    this.ui.set('fish', c.fishEaten);
    this.ui.set('best', Math.max(store.best(`snake.${c.mode}`), c.score));
  }

  finish() {
    const c = this.core;
    store.del('snake.save');
    const fresh = store.record(`snake.${c.mode}`, c.score);
    const newlyEatenFish = Math.max(0, c.fishEaten - this.countedFish);
    const got = earn({
      add: { snakeFish: newlyEatenFish },
      top: { snakeLen: c.body.length },
    });
    this.countedFish = c.fishEaten;
    this.ui.result({
      title: c.won ? '整张毯子都塞满啦！' : '吃饱躺平歇一会儿',
      record: fresh,
      win: c.won,
      rows: [
        ['得分', c.score],
        ['身体长度', `${c.body.length} 节`],
        ['吃掉鱼干', `${c.fishEaten} 条`],
      ],
      stickers: got,
      again: () => this.start(c.mode),
    });
  }

  // ---------- 画面 ----------
  paintBg() {
    const dark = isDark();
    const edge = dark ? '#090e0c' : INK;
    const mode = this.core.mode;
    this.bg = sprite(VIEW_W, VIEW_H, this.k, (g) => {
      g.translate(-VIEW_W / 2, -VIEW_H / 2);

      // 客厅暖木地板底色
      const wood = g.createLinearGradient(0, 0, 0, VIEW_H);
      wood.addColorStop(0, dark ? '#261e18' : '#E5C294');
      wood.addColorStop(1, dark ? '#1d1712' : '#D3AA77');
      g.fillStyle = wood;
      g.fillRect(0, 0, VIEW_W, VIEW_H);

      g.strokeStyle = dark ? 'rgba(0,0,0,.26)' : 'rgba(115,68,26,.14)';
      g.lineWidth = 1.6;
      for (let y = 36; y < VIEW_H; y += 54) {
        g.beginPath();
        g.moveTo(0, y);
        g.lineTo(VIEW_W, y);
        g.stroke();
      }

      // 顶部状态卡片硬阴影与底板
      rr(g, BX, 12 + 4, BW, 64, 14);
      g.fillStyle = dark ? 'rgba(0,0,0,.42)' : 'rgba(30,42,36,.18)';
      g.fill();
      rr(g, BX, 12, BW, 64, 14);
      g.fillStyle = dark ? '#1f2924' : '#FFFDF7';
      g.fill();
      g.strokeStyle = edge;
      g.lineWidth = 2.5;
      g.stroke();

      // 地毯上下流苏穗子
      g.strokeStyle = dark ? '#4d463b' : '#FFF7E4';
      g.lineWidth = 3.2;
      g.lineCap = 'round';
      for (let x = BX + 12; x <= BX + BW - 12; x += 14) {
        g.beginPath();
        g.moveTo(x, BY - 9);
        g.lineTo(x, BY - 3);
        g.moveTo(x, BY + BH + 3);
        g.lineTo(x, BY + BH + 10);
        g.stroke();
      }

      // 编织地毯外框与硬阴影
      rr(g, BX - 4, BY - 4 + 5, BW + 8, BH + 8, 12);
      g.fillStyle = dark ? 'rgba(0,0,0,.45)' : 'rgba(30,42,36,.2)';
      g.fill();

      rr(g, BX - 4, BY - 4, BW + 8, BH + 8, 12);
      g.fillStyle = dark ? '#2d3a34' : '#C98A55';
      g.fill();
      g.strokeStyle = edge;
      g.lineWidth = 2.8;
      g.stroke();

      // 棋盘格榻榻米/奶油地毯纹
      g.save();
      rr(g, BX, BY, BW, BH, 8);
      g.clip();
      const cA = dark ? '#1a231f' : '#FFFDF7';
      const cB = dark ? '#151d1a' : '#F6E3BF';
      for (let y = 0; y < ROWS; y++) {
        for (let x = 0; x < COLS; x++) {
          g.fillStyle = (x + y) % 2 === 0 ? cA : cB;
          g.fillRect(BX + x * CELL, BY + y * CELL, CELL, CELL);
        }
      }
      // 柔和织物经纬细纹
      g.strokeStyle = dark ? 'rgba(255,255,255,.025)' : 'rgba(160,115,60,.08)';
      g.lineWidth = 1;
      for (let y = BY + 4; y < BY + BH; y += 6) {
        g.beginPath();
        g.moveTo(BX, y);
        g.lineTo(BX + BW, y);
        g.stroke();
      }
      g.restore();

      // 地毯内圈缝线（午后散步模式使用开口虚线提示可穿墙）
      rr(g, BX, BY, BW, BH, 8);
      g.strokeStyle = mode === 'zen' ? (dark ? '#6EC4B7' : '#3E8E80') : edge;
      g.lineWidth = 2.2;
      if (mode === 'zen') g.setLineDash([7, 6]);
      g.stroke();
      g.setLineDash([]);

      // 纸箱迷宫模式的对称瓦楞纸箱障碍
      if (mode === 'box') {
        for (const w of this.core.wallList) {
          this.drawCarton(g, BX + w.x * CELL, BY + w.y * CELL, CELL, dark, edge);
        }
      }
    });
  }

  drawCarton(g, x, y, s, dark, edge) {
    g.save();
    rr(g, x + 1.5, y + 1.5, s - 3, s - 3, 6);
    g.fillStyle = dark ? '#563e29' : '#DDA972';
    g.fill();
    // 底部立体暗边
    g.save();
    g.clip();
    g.fillStyle = dark ? '#3e2c1d' : '#BD8650';
    g.fillRect(x, y + s - 7, s, 7);
    // 封箱胶带
    g.fillStyle = dark ? 'rgba(245,222,179,.28)' : '#F8E7C6';
    g.fillRect(x + s * 0.36, y + 1.5, s * 0.28, s - 3);
    g.restore();
    rr(g, x + 1.5, y + 1.5, s - 3, s - 3, 6);
    g.strokeStyle = edge;
    g.lineWidth = 2;
    g.stroke();
    g.restore();
  }

  drawMintBall(g, r) {
    g.save();
    // 薄荷叶小尾巴
    g.fillStyle = '#48B38E';
    g.strokeStyle = '#1C4D3E';
    g.lineWidth = 1.8;
    for (const [ang, ox] of [[-0.55, -3], [0.5, 3]]) {
      g.save();
      g.translate(ox, -r * 0.85);
      g.rotate(ang);
      g.beginPath();
      g.ellipse(0, -3.5, 3.6, 5.8, 0, 0, Math.PI * 2);
      g.fill();
      g.stroke();
      g.restore();
    }
    g.beginPath();
    g.arc(0, 1, r, 0, Math.PI * 2);
    const grad = g.createRadialGradient(-r * 0.3, -r * 0.3, 1, 0, 1, r);
    grad.addColorStop(0, '#B5F4DF');
    grad.addColorStop(0.65, '#72D3B2');
    grad.addColorStop(1, '#43A385');
    g.fillStyle = grad;
    g.fill();
    g.strokeStyle = '#1C4D3E';
    g.lineWidth = 2;
    g.stroke();
    // 毛绒叶脉纹理
    g.strokeStyle = 'rgba(255,255,255,.55)';
    g.lineWidth = 1.5;
    g.beginPath();
    g.arc(-2, -1, r * 0.48, -2.3, -0.7);
    g.stroke();
    g.restore();
  }

  drawHeader(g, dark) {
    const c = this.core;
    const calm = this.ui.calm;
    const titleCol = dark ? '#ECE6D8' : INK;
    const subCol = dark ? '#9BA79E' : '#6A655B';

    // 趴在顶栏看热闹的揣手胖胖
    const mood =
      c.over && !c.won
        ? 'shock'
        : this.eatTimer > 0 || c.mintTime > 0 || c.won
          ? 'happy'
          : this.clock % 4.2 < 0.15
            ? 'sleep'
            : 'open';
    g.save();
    g.translate(BX + 46, 67);
    if (!calm) g.scale(1, 1 + Math.sin(this.clock * 2.5) * 0.015);
    drawLoaf(g, 58, mood);
    g.restore();

    const rx = BX + 90;
    if (c.mintTime > 0) {
      text(g, `猫薄荷微醺护盾 · ${c.mintTime.toFixed(1)} 秒`, rx, 33, 14, dark ? '#9FEAD7' : '#1E6A56', {
        align: 'left',
        weight: 800,
      });
      rr(g, rx, 47, 210, 11, 5.5);
      g.fillStyle = dark ? '#141d19' : '#E5EFEA';
      g.fill();
      rr(g, rx, 47, 210 * clamp(c.mintTime / MINT_DURATION, 0, 1), 11, 5.5);
      g.fillStyle = '#5ECAAC';
      g.fill();
      rr(g, rx, 47, 210, 11, 5.5);
      g.strokeStyle = dark ? '#090e0c' : INK;
      g.lineWidth = 1.6;
      g.stroke();
    } else if (c.bonus) {
      const isGold = c.bonus.type === 'gold';
      text(
        g,
        isGold ? '黄金冻干出现啦！快去抢' : '猫薄荷球出现啦！吃了有护盾',
        rx,
        33,
        14,
        isGold ? (dark ? '#FFD970' : '#9C6208') : dark ? '#9FEAD7' : '#1E6A56',
        { align: 'left', weight: 800 },
      );
      rr(g, rx, 47, 210, 11, 5.5);
      g.fillStyle = dark ? '#141d19' : '#EFE8D8';
      g.fill();
      rr(g, rx, 47, 210 * clamp(c.bonus.t / c.bonus.total, 0, 1), 11, 5.5);
      g.fillStyle = isGold ? '#F4B63A' : '#5ECAAC';
      g.fill();
      rr(g, rx, 47, 210, 11, 5.5);
      g.strokeStyle = dark ? '#090e0c' : INK;
      g.lineWidth = 1.6;
      g.stroke();
    } else {
      text(g, MODES[c.mode].name, rx, 33, 15, titleCol, { align: 'left', weight: 800 });
      const nextGold = 5 - (c.fishEaten % 5);
      const hint = MODES[c.mode].wrap
        ? `可穿地毯边 · 再吃 ${nextGold} 条出黄金冻干`
        : `再吃 ${nextGold} 条鱼干蹦出黄金冻干`;
      text(g, hint, rx, 54, 12.5, subCol, { align: 'left', weight: 700 });
    }

    // 右侧小爪印装饰
    g.save();
    g.translate(BX + BW - 26, 44);
    g.rotate(0.22);
    drawPaw(g, 20, dark ? 'rgba(233,198,157,.25)' : 'rgba(217,154,96,.32)');
    g.restore();
  }

  drawTreats(g, dark) {
    const c = this.core;
    const calm = this.ui.calm;
    const bob = calm ? 0 : Math.sin(this.clock * 5.2) * 1.8;

    if (c.food) {
      const [fx, fy] = this.cellCenter(c.food.x, c.food.y);
      g.save();
      g.translate(fx, fy);
      g.fillStyle = dark ? 'rgba(0,0,0,.35)' : 'rgba(30,42,36,.15)';
      g.beginPath();
      g.ellipse(0, 7, 9, 3.8, 0, 0, Math.PI * 2);
      g.fill();
      g.translate(0, bob);
      g.rotate(-0.22);
      drawFish(g, 21, '#6EC4B7', '#1E514A');
      g.restore();
    }

    if (c.bonus) {
      const [bx, by] = this.cellCenter(c.bonus.x, c.bonus.y);
      const ratio = clamp(c.bonus.t / c.bonus.total, 0, 1);
      const isGold = c.bonus.type === 'gold';
      const ringCol = isGold ? '#F5B82E' : '#52C7A5';

      g.save();
      g.translate(bx, by);
      // 倒计时圆环
      g.beginPath();
      g.arc(0, 0, CELL * 0.49, 0, Math.PI * 2);
      g.fillStyle = isGold
        ? dark
          ? 'rgba(245,184,46,.16)'
          : 'rgba(255,214,90,.28)'
        : dark
          ? 'rgba(82,199,165,.16)'
          : 'rgba(143,217,198,.28)';
      g.fill();

      g.beginPath();
      g.arc(0, 0, CELL * 0.49, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * ratio);
      g.strokeStyle = ringCol;
      g.lineWidth = 2.8;
      g.lineCap = 'round';
      g.stroke();

      const pulse = calm ? 1 : 1 + Math.sin(this.clock * 8) * 0.07;
      g.translate(0, bob * 0.8);
      g.scale(pulse, pulse);
      if (isGold) {
        g.rotate(-0.2);
        drawFish(g, 22.5, '#FFD449', '#6E4806');
      } else {
        this.drawMintBall(g, 8.6);
      }
      g.restore();
    }
  }

  // 连贯圆润的胖胖毛毛虫长条猫：帧间插值 + 虎斑纹 + 摇晃小尾巴 + 胖脸
  drawSnake(g) {
    const c = this.core;
    const coat = COATS.punpun;
    const calm = this.ui.calm;
    const u = c.progress;

    const pts = c.body.map((b, i) => {
      const p = c.prevBody[i] || b;
      let dx = b.x - p.x;
      let dy = b.y - p.y;
      if (dx > 1) dx -= COLS;
      if (dx < -1) dx += COLS;
      if (dy > 1) dy -= ROWS;
      if (dy < -1) dy += ROWS;
      const wx = (((p.x + dx * u) % COLS) + COLS) % COLS;
      const wy = (((p.y + dy * u) % ROWS) + ROWS) % ROWS;
      return { x: BX + (wx + 0.5) * CELL, y: BY + (wy + 0.5) * CELL };
    });

    if (!pts.length) return;

    // 按穿墙断点切分连续折线段，避免穿墙时拉出横跨全图的线
    const runs = [[pts[0]]];
    for (let i = 1; i < pts.length; i++) {
      const prev = pts[i - 1];
      const cur = pts[i];
      if (Math.hypot(cur.x - prev.x, cur.y - prev.y) > CELL * 1.8) {
        runs.push([cur]);
      } else {
        runs[runs.length - 1].push(cur);
      }
    }

    const strokeRun = (run, width, color) => {
      g.beginPath();
      g.moveTo(run[0].x, run[0].y);
      if (run.length === 1) {
        g.lineTo(run[0].x + 0.01, run[0].y);
      } else {
        for (let i = 1; i < run.length; i++) g.lineTo(run[i].x, run[i].y);
      }
      g.strokeStyle = color;
      g.lineWidth = width;
      g.lineCap = 'round';
      g.lineJoin = 'round';
      g.stroke();
    };

    // 摇晃的小尾巴先画在最底层
    if (pts.length >= 2) {
      const tail = pts[pts.length - 1];
      const before = pts[pts.length - 2];
      let tdx = tail.x - before.x;
      let tdy = tail.y - before.y;
      if (Math.abs(tdx) > BW / 2) tdx -= Math.sign(tdx) * BW;
      if (Math.abs(tdy) > BH / 2) tdy -= Math.sign(tdy) * BH;
      const baseAng = Math.atan2(tdy, tdx);
      const wag = calm || c.over ? 0 : Math.sin(this.clock * (c.mintTime > 0 ? 14 : 8.5)) * 0.42;
      const tipX = tail.x + Math.cos(baseAng + wag) * 13;
      const tipY = tail.y + Math.sin(baseAng + wag) * 13;

      g.save();
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(tail.x, tail.y);
      g.quadraticCurveTo(
        tail.x + Math.cos(baseAng) * 7,
        tail.y + Math.sin(baseAng) * 7,
        tipX,
        tipY,
      );
      g.strokeStyle = coat.rim;
      g.lineWidth = 11.5;
      g.stroke();
      g.strokeStyle = coat.dark;
      g.lineWidth = 7.5;
      g.stroke();
      g.restore();
    }

    // 猫薄荷微醺护盾柔和光晕
    if (c.mintTime > 0 || this.shieldFlash > 0) {
      const blink = c.mintTime > 0 && c.mintTime < 1.5 && !calm ? 0.55 + Math.sin(this.clock * 18) * 0.3 : 1;
      g.save();
      g.globalAlpha = 0.55 * blink;
      for (const run of runs) strokeRun(run, 26.5, '#7FE3C5');
      g.restore();
    }

    // 胖乎乎连贯猫身描边、奶油毛色与背部高光
    for (const run of runs) strokeRun(run, 21.5, coat.rim);
    for (const run of runs) strokeRun(run, 17, coat.bg);
    g.save();
    g.globalAlpha = 0.32;
    for (const run of runs) strokeRun(run, 7.5, coat.face);
    g.restore();

    // 每一节背上的软萌奶橘虎斑条纹与揣着的小白爪
    for (let i = 1; i < pts.length - 1; i++) {
      const prev = pts[i - 1];
      const next = pts[i + 1];
      let vx = prev.x - next.x;
      let vy = prev.y - next.y;
      if (Math.abs(vx) > CELL * 2.5 || Math.abs(vy) > CELL * 2.5) continue;
      const ang = Math.atan2(vy, vx);
      g.save();
      g.translate(pts[i].x, pts[i].y);
      g.rotate(ang);
      if (i % 3 === 1) {
        // 两侧探出一点点粉白小肉爪
        g.fillStyle = '#FFFDF9';
        g.strokeStyle = coat.rim;
        g.lineWidth = 1.5;
        for (const s of [-1, 1]) {
          g.beginPath();
          g.ellipse(0, s * 9.2, 3.6, 2.3, 0, 0, Math.PI * 2);
          g.fill();
          g.stroke();
        }
      }
      g.strokeStyle = coat.dark;
      g.lineWidth = 2.6;
      g.lineCap = 'round';
      for (const ox of [-2.2, 2.2]) {
        g.beginPath();
        g.moveTo(ox, -5.2);
        g.lineTo(ox, 5.2);
        g.stroke();
      }
      g.restore();
    }

    // 胖胖圆脑袋（吃鱼干时开心眯眼并Q弹放大，撞头时惊讶脸）
    const head = pts[0];
    const headMood =
      c.over && !c.won
        ? 'shock'
        : this.eatTimer > 0 || c.mintTime > 0 || c.won
          ? 'happy'
          : this.clock % 3.6 < 0.14
            ? 'sleep'
            : 'open';
    const chomp = this.eatTimer > 0 && !calm ? 1 + Math.sin((this.eatTimer / 0.34) * Math.PI) * 0.13 : 1;

    g.save();
    g.translate(head.x, head.y - 1);
    g.scale(chomp, chomp);
    drawHead(g, 14.5, 'punpun', headMood);
    // 微醺护盾期间头顶顶着一片可爱猫薄荷小嫩叶
    if (c.mintTime > 0) {
      g.save();
      g.translate(0, -14.5);
      g.rotate(calm ? 0.15 : Math.sin(this.clock * 6) * 0.18);
      g.fillStyle = '#58C9A4';
      g.strokeStyle = '#1B4F3E';
      g.lineWidth = 1.6;
      g.beginPath();
      g.ellipse(-3.2, -3, 3.2, 5.2, -0.45, 0, Math.PI * 2);
      g.fill();
      g.stroke();
      g.beginPath();
      g.ellipse(3.2, -2.6, 2.8, 4.6, 0.45, 0, Math.PI * 2);
      g.fill();
      g.stroke();
      g.restore();
    }
    g.restore();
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

    // 裁剪零食和身体在地毯内，猫头单独绘制以免耳朵被裁切
    g.save();
    rr(g, BX - 2, BY - 2, BW + 4, BH + 4, 9);
    g.clip();
    this.drawTreats(g, dark);
    g.restore();

    this.drawSnake(g);
    this.fx.draw(g, BX + 8, BX + BW - 8);
    g.restore();
  }
}
