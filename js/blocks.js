// 俄罗斯胖胖块：画面、操作和声音。规则在 blocks-core.js
import { Blocks, MODES, COLS, ROWS, HIDDEN, SKILL_MAX, cellsOf, linksOf } from './blocks-core.js';
import { INK, KIND_COAT, COATS, drawBlockFace, drawBody, drawHead, drawLoaf, rr, sprite, text } from './art.js';
import { play, buzz } from './audio.js';
import { store } from './store.js';
import { isDark } from './theme.js';
import { earn } from './stickers.js';
import { clock } from './util.js';
import { canvasPoint } from './touch.js';
import { Fx } from './fx.js';

const CELL = 30;
const BX = 10;
const BY = 10;
const VIEW_W = 420;
const VIEW_H = 620;
const SIDE = 322;
const DAS = 0.23;
const ARR = 0.08;

export class BlocksGame {
  constructor({ canvas, ui }) {
    this.canvas = canvas;
    this.ui = ui;
    this.fx = new Fx();
    this.cache = new Map();
    this.held = { dir: 0, t: 0, keys: new Map() };
    this.sit = null;
    this.bump = [];
    this.blink = 0;
    this.core = new Blocks('classic');
    this.demo = true;
    this.bindTouch();
  }

  get intro() {
    const saved = Blocks.restore(store.get('blocks.save'));
    return {
      title: '俄罗斯胖胖块',
      lead: '点棋盘左侧左移，右侧右移，中间转身。排满一行就能消掉。',
      modes: Object.entries(MODES).map(([id, m]) => ({ id, ...m, best: id === 'sprint' ? store.best('blocks.sprint') && clock(store.best('blocks.sprint'), true) : store.best(`blocks.${id}`) })),
      resume: saved && { label: `接着上次（${MODES[saved.mode].name}，${saved.score} 分）`, go: () => this.start(saved.mode, saved) },
      help: [
        ['手机', '点棋盘两侧挪一格，点中间转身。左右拖动或长按方向键连续移动，下甩落地，上划换猫。'],
        ['键盘', '← → 挪动，↑ 或 X 转身，Z 反着转，↓ 快落，空格直接落地，C 换猫，V 坐扁，P 暂停。'],
        ['坐扁', '每消 8 行攒一次，最多攒 2 次。胖胖一屁股坐下来，压没最底下两行。'],
      ],
    };
  }

  hud = () => (this.core.mode === 'sprint' ? [['time', '用时'], ['lines', '已消'], ['best', '最快']] : [['score', '得分'], ['level', '等级'], ['lines', '行数'], ['best', '最高']]);

  pads = [
    { id: 'left', label: '左移', icon: 'left', repeat: true },
    { id: 'right', label: '右移', icon: 'right', repeat: true },
    { id: 'soft', label: '快落', icon: 'down', repeat: true },
    { id: 'turn', label: '转身', icon: 'turn' },
    { id: 'drop', label: '落地', icon: 'drop', main: true },
    { id: 'hold', label: '换猫', icon: 'swap' },
    { id: 'squash', label: '坐扁', icon: 'sit' },
  ];

  start(mode, saved) {
    this.demo = false;
    this.core = saved || new Blocks(mode);
    if (!saved) store.del('blocks.save');
    this.fx.clear();
    this.sit = null;
    this.bump = [];
    this.ending = 0;
    this.release();
    this.counted = this.core.lines;
    this.padFlags = null;
    this.ui.hud(this.hud());
    this.refresh();
  }

  release() {
    this.cancelTouch?.();
    this.held.dir = 0;
    this.held.keys.clear();
    this.core.setSoft(false);
  }

  pause() {
    this.release();
    this.keep();
  }

  keep() {
    if (this.demo) return;
    const s = this.core.save();
    if (s) store.set('blocks.save', s);
    // 中途离开也把消掉的行数记进贴纸册
    if (this.core.lines > this.counted) {
      earn({ add: { lines: this.core.lines - this.counted } });
      this.counted = this.core.lines;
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
  act(id, down = true, source = id) {
    const c = this.core;
    if (id === 'left' || id === 'right') {
      // 两个方向同时按着时听最后按下的，松开它后恢复仍按着的方向。
      const h = this.held;
      if (down) h.keys.set(source, id === 'left' ? -1 : 1);
      else h.keys.delete(source);
      const dir = [...h.keys.values()].at(-1) ?? 0;
      if (dir === h.dir) return;
      h.dir = dir;
      h.t = down ? 0 : DAS - ARR;
      if (down) c.move(dir);
      return;
    }
    if (id === 'soft') {
      c.setSoft(down);
      return;
    }
    if (!down) return;
    if (id === 'turn') c.rotate(1);
    if (id === 'back') c.rotate(-1);
    if (id === 'drop') c.hardDrop();
    if (id === 'hold') c.swapHold();
    if (id === 'squash' && !c.squash() && !c.busy) this.ui.say('还没有攒到坐扁');
  }

  key(code, down, repeat) {
    const id = { ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', ArrowDown: 'soft', KeyS: 'soft', ArrowUp: 'turn', KeyX: 'turn', KeyW: 'turn', KeyZ: 'back', Space: 'drop', KeyC: 'hold', ShiftLeft: 'hold', KeyV: 'squash' }[code];
    if (!id) return false;
    if (!repeat) this.act(id, down, code);
    return true;
  }

  bindTouch() {
    let p = null;
    this.cancelTouch = () => { p = null; };
    const pos = (e) => canvasPoint(this.canvas, e, VIEW_W, VIEW_H);
    this.canvas.addEventListener('pointerdown', (e) => {
      if (!this.ui.running() || p || e.button !== 0 || this.core.busy) return;
      const [x, y] = pos(e);
      p = {
        id: e.pointerId,
        piece: this.core.active,
        x, y,
        lx: x, ly: y,
        sx: x, sy: y,
        max: 0,
        travel: 0,
        moved: false,
        t: performance.now(),
        axis: '',
      };
      try {
        this.canvas.setPointerCapture(e.pointerId);
      } catch (_) {}
    });
    // 快速滑动有时只收到按下和松开。两者共用同一套步进，避免漏掉或重复算最后一格。
    const drag = (e) => {
      if (!p || p.id !== e.pointerId) return;
      if (p.piece !== this.core.active || !this.ui.running()) { p = null; return; }
      const [x, y] = pos(e);
      p.travel += Math.hypot(x - p.lx, y - p.ly);
      p.lx = x;
      p.ly = y;
      const dx = Math.abs(x - p.sx), dy = Math.abs(y - p.sy);
      p.max = Math.max(p.max, Math.hypot(dx, dy));
      if (!p.axis) {
        if (dx >= CELL * 0.45 && dx >= dy * 0.8) p.axis = 'x';
        else if (dy >= CELL * 0.7 && dy > dx * 1.25) p.axis = 'y';
      }
      if (p.axis === 'x') {
        while (Math.abs(x - p.x) >= CELL * 0.6) {
          const d = Math.sign(x - p.x);
          if (!this.core.move(d)) { p.x = x; break; }
          p.x += d * CELL;
          p.moved = true;
        }
        return;
      }
      if (p.axis !== 'y') return;
      if (p.sy - y > CELL * 2 && dx < CELL * 1.5) {
        this.core.swapHold();
        p = null;
        return;
      }
      while (y - p.y >= CELL) {
        // 往下拖得慢是快落，甩得快留给松手时判断
        if (performance.now() - p.t > 170) this.core.softStep();
        p.y += CELL;
      }
    };
    this.canvas.addEventListener('pointermove', drag);
    const end = (e) => {
      if (!p || p.id !== e.pointerId) return;
      if (e.type !== 'pointerup') { p = null; return; }
      drag(e);
      if (!p) return;
      const q = p;
      p = null;
      const [x, y] = pos(e);
      const dx = x - q.sx, dy = y - q.sy;
      if (q.axis === 'x') {
        if (!q.moved && Math.abs(dx) >= CELL * 0.23) this.core.move(Math.sign(dx));
        return;
      }
      const ms = performance.now() - q.t;
      if (dy > CELL * 1.6 && ms < 260 && Math.abs(dx) < dy) {
        this.core.hardDrop();
        return;
      }
      if (q.axis) return;
      // 短促横拨或带轻微下落弧线的横移一律算左右移动，绝不误触发旋转
      if (Math.abs(dx) >= CELL * 0.23 && Math.abs(dx) >= Math.abs(dy) * 0.8) {
        this.core.move(Math.sign(dx));
        return;
      }
      // 只有手指/鼠标几乎没移动过的原地点按才按区域触发左移、右移或中间转身；
      // 来回横拖后回到起点或斜向滑动均不再落入转身分支。
      if (q.max < CELL * 0.22 && q.travel < CELL * 0.3) {
        if (q.sx > SIDE - 6) {
          if (q.sy < 104) this.act('hold');
          else if (q.sy > 336 && q.sy < 452) this.act('squash');
          return;
        }
        const col = (q.sx - BX) / CELL;
        if (col < 3.8) this.core.move(-1);
        else if (col >= 6.2) this.core.move(1);
        else this.core.rotate(1);
      }
    };
    this.canvas.addEventListener('pointerup', end);
    this.canvas.addEventListener('pointercancel', end);
    this.canvas.addEventListener('lostpointercapture', end);
  }

  // ---------- 每一帧 ----------
  frame(dt, running) {
    this.blink += dt;
    this.fx.tick(dt);
    this.bump = this.bump.filter((b) => (b.t -= dt) > 0);
    if (this.sit) {
      this.sit.t += dt;
      if (this.sit.t > 0.75) this.sit = null;
    }
    if (running && !(this.sit && this.sit.t < 0.4)) {
      const h = this.held;
      if (h.dir) {
        h.t += dt;
        while (h.t > DAS) {
          h.t -= ARR;
          if (!this.core.move(h.dir)) {
            h.t = DAS;
            break;
          }
        }
      }
      this.core.tick(dt);
    }
    this.handle(this.core.takeEvents());
    if (this.ending > 0 && (this.ending -= dt) <= 0) this.finish();
    if (running) this.refresh();
    this.draw();
  }

  at(x, y) {
    return [BX + (x + 0.5) * CELL, BY + (y - HIDDEN + 0.5) * CELL];
  }

  handle(events) {
    const c = this.core;
    for (const e of events) {
      if (e.t === 'move') play('move');
      if (e.t === 'turn') play('turn');
      if (e.t === 'hold') play('hold');
      if (e.t === 'drop') {
        play('drop');
        buzz(10);
        this.fx.shake = Math.max(this.fx.shake, 0.16);
      }
      if (e.t === 'lock') {
        play('land');
        this.bump.push({ t: 0.16, cells: new Set(e.cells.map(([x, y]) => y * COLS + x)) });
        this.keepSoon = true;
      }
      if (e.t === 'clear') {
        play('clear', e.n);
        buzz(e.n >= 4 ? [20, 30, 40] : 16);
        this.fx.shake = Math.max(this.fx.shake, e.n * 0.12);
        for (const y of e.rows) {
          for (let x = 0; x < COLS; x++) {
            const cell = c.grid[y][x];
            const [px, py] = this.at(x, y);
            this.fx.burst(px, py, cell ? COATS[KIND_COAT[cell.k]].bg : '#fff', 3, 130);
          }
        }
        const mid = this.at(4.5, e.rows[0]);
        const name = ['', '挪走一行', '两行一起', '三行大搬家', '四只一起睡！'][e.n];
        this.fx.word(e.spotless ? '一只都不剩！' : e.chain ? '又是四行！' : name, mid[0], mid[1], { size: e.n >= 4 ? 30 : 22, color: e.n >= 4 ? '#FFD670' : '#FFF6D6', life: 1.2 });
        if (e.combo > 0) this.fx.word(`连消 ×${e.combo + 1}`, mid[0], mid[1] + 34, { size: 18, color: '#FFB08A' });
        this.ui.say(`${name}，${c.score} 分`);
      }
      if (e.t === 'level') {
        play('level');
        this.fx.word(`第 ${e.level} 级`, BX + 150, BY + 200, { size: 32, color: '#9FE3D8', life: 1.4 });
      }
      if (e.t === 'skillup') this.fx.word('坐扁 +1', SIDE + 45, 330, { size: 17, color: '#FFD670' });
      if (e.t === 'squash') {
        this.sit = { t: 0, rows: e.lost.length };
        play('squash');
        buzz([30, 40, 60]);
        for (const [, row] of e.lost) row.forEach((cell, x) => cell && this.fx.burst(...this.at(x, ROWS - 1), COATS[KIND_COAT[cell.k]].bg, 4, 220));
      }
      if (e.t === 'rescue') {
        play('meow');
        this.fx.word('胖胖帮你清了一半', BX + 150, BY + 300, { size: 24, color: '#FFD670', life: 1.8 });
        this.fx.shake = 0.5;
      }
      if (e.t === 'over' || e.t === 'win') {
        play(e.t === 'win' ? 'win' : 'over');
        this.release();
        this.ending = 0.9;
      }
    }
    if (this.keepSoon && !c.clearing) {
      this.keepSoon = false;
      this.keep();
    }
  }

  refresh() {
    const c = this.core;
    // 能力状态变化时才更新实体按键。
    const flags = [c.canHold, c.skill, MODES[c.mode].skill].join('/');
    if (flags !== this.padFlags) {
      this.padFlags = flags;
      this.ui.pad('hold', { off: !c.canHold });
      this.ui.pad('squash', { off: !c.skill, label: c.skill ? '坐扁 ×' + c.skill : '坐扁' });
    }
    this.ui.set('score', c.score);
    this.ui.set('level', c.level);
    this.ui.set('lines', c.mode === 'sprint' ? `${Math.min(c.lines, 40)}/40` : c.lines);
    this.ui.set('time', clock(c.time, true));
    const best = store.best(`blocks.${c.mode}`);
    this.ui.set('best', c.mode === 'sprint' ? (best ? clock(best, true) : '还没有') : Math.max(best, c.score));
  }

  finish() {
    const c = this.core;
    store.del('blocks.save');
    const sprint = c.mode === 'sprint';
    const fresh = sprint ? c.won && store.record('blocks.sprint', Math.round(c.time * 100) / 100, true) : store.record(`blocks.${c.mode}`, c.score);
    const got = earn({ add: { lines: c.lines - this.counted, fours: c.fours, sprints: sprint && c.won ? 1 : 0 }, top: { level: c.mode === 'classic' ? c.level : 0 } });
    this.counted = c.lines;
    this.ui.result({
      title: c.won ? '四十行收工！' : sprint ? '差一点就到了' : '堆到天花板啦',
      record: fresh,
      win: c.won,
      rows: sprint ? [['用时', clock(c.time, true)], ['消掉', `${Math.min(c.lines, 40)} 行`]] : [['得分', c.score], ['消掉', `${c.lines} 行`], ['等级', c.level]],
      stickers: got,
      again: () => this.start(c.mode),
    });
  }

  // ---------- 画 ----------
  body(k, l, p) {
    const key = `${k}${l}${p}`;
    if (!this.cache.has(key)) this.cache.set(key, sprite(CELL + 6, CELL + 6, this.k, (g) => drawBody(g, -CELL / 2, -CELL / 2, CELL, k, l, p)));
    return this.cache.get(key);
  }

  face(k, mood) {
    const key = `${k}:${mood}`;
    if (!this.cache.has(key)) this.cache.set(key, sprite(CELL + 20, CELL + 24, this.k, (g) => drawBlockFace(g, -CELL / 2, -CELL / 2, CELL, k, mood)));
    return this.cache.get(key);
  }

  putBody(g, x, y, k, l, p) {
    g.drawImage(this.body(k, l, p), x - 3, y - 3, CELL + 6, CELL + 6);
  }

  putFace(g, x, y, k, mood) {
    g.drawImage(this.face(k, mood), x - 10, y - 12, CELL + 20, CELL + 24);
  }

  paintBg() {
    const dark = isDark();
    const edge = dark ? '#090e0c' : INK;
    this.bg = sprite(VIEW_W, VIEW_H, this.k, (g) => {
      g.translate(-VIEW_W / 2, -VIEW_H / 2);
      g.fillStyle = dark ? '#2a221b' : '#D9B083';
      g.fillRect(0, 0, VIEW_W, VIEW_H);
      // 纸箱的瓦楞纹
      g.strokeStyle = dark ? 'rgba(8,6,4,.32)' : 'rgba(120,76,36,.16)';
      g.lineWidth = 2;
      for (let y = 6; y < VIEW_H; y += 9) {
        g.beginPath();
        g.moveTo(0, y);
        g.lineTo(VIEW_W, y);
        g.stroke();
      }
      rr(g, BX - 4, BY - 4, COLS * CELL + 8, (ROWS - HIDDEN) * CELL + 8, 9);
      g.fillStyle = edge;
      g.fill();
      rr(g, BX - 1, BY - 1, COLS * CELL + 2, (ROWS - HIDDEN) * CELL + 2, 6);
      const lit = g.createLinearGradient(0, 0, 200, VIEW_H);
      lit.addColorStop(0, dark ? '#18201d' : '#FFFBF0');
      lit.addColorStop(1, dark ? '#131917' : '#F0E2C6');
      g.fillStyle = lit;
      g.fill();
      g.strokeStyle = dark ? 'rgba(230,223,210,.065)' : 'rgba(30,42,36,.07)';
      g.lineWidth = 1;
      g.beginPath();
      for (let x = 1; x < COLS; x++) {
        g.moveTo(BX + x * CELL, BY);
        g.lineTo(BX + x * CELL, BY + 600);
      }
      for (let y = 1; y < ROWS - HIDDEN; y++) {
        g.moveTo(BX, BY + y * CELL);
        g.lineTo(BX + 300, BY + y * CELL);
      }
      g.stroke();
      for (const [y, h, label] of [[BY - 4, 98, '换猫'], [112, 218, '接下来'], [338, 112, '坐扁']]) {
        rr(g, SIDE - 2, y, 94, h, 11);
        g.fillStyle = dark ? '#1f2924' : '#FFFDF7';
        g.fill();
        g.strokeStyle = edge;
        g.lineWidth = 2.4;
        g.stroke();
        text(g, label, SIDE + 45, y + 15, 13, dark ? '#9aa59b' : '#5f675b');
      }
    });
  }

  mini(g, k, cx, cy, s, dim) {
    const cells = cellsOf(k, 0);
    const links = linksOf(cells);
    const xs = cells.map((c) => c[0]);
    const ys = cells.map((c) => c[1]);
    const ox = cx - ((Math.min(...xs) + Math.max(...xs) + 1) / 2) * s;
    const oy = cy - ((Math.min(...ys) + Math.max(...ys) + 1) / 2) * s;
    g.globalAlpha = dim ? 0.4 : 1;
    const q = s / CELL;
    cells.forEach(([x, y], i) => g.drawImage(this.body(k, links[i], i), ox + x * s - 3 * q, oy + y * s - 3 * q, s + 6 * q, s + 6 * q));
    g.drawImage(this.face(k, 'open'), ox + cells[0][0] * s - 10 * q, oy + cells[0][1] * s - 12 * q, s + 20 * q, s + 24 * q);
    g.globalAlpha = 1;
  }

  draw() {
    const g = this.canvas.getContext('2d');
    const c = this.core;
    if (!this.k) return;
    if (!this.bg) this.paintBg();
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.drawImage(this.bg, 0, 0);
    g.setTransform(this.k, 0, 0, this.k, 0, 0);

    // 右边：换猫、接下来、坐扁
    const dark = isDark();
    const mutedCol = dark ? '#8f9b91' : '#6d7468';
    if (c.hold) this.mini(g, c.hold, SIDE + 45, 66, 19, !c.canHold);
    else text(g, '空着', SIDE + 45, 66, 14, mutedCol, { weight: 600 });
    c.next(3).forEach((k, i) => this.mini(g, k, SIDE + 45, 160 + i * 66, i ? 17 : 21));
    if (MODES[c.mode].skill) {
      for (let i = 0; i < SKILL_MAX; i++) {
        g.save();
        g.translate(SIDE + 25 + i * 40, 388);
        g.globalAlpha = i < c.skill ? 1 : 0.22;
        drawHead(g, 15, 'punpun', i < c.skill ? 'happy' : 'sleep');
        g.restore();
      }
      rr(g, SIDE + 9, 420, 72, 11, 6);
      g.fillStyle = dark ? '#2d3833' : '#EBE4D4';
      g.fill();
      if (c.skillAt) {
        rr(g, SIDE + 9, 420, 9 * c.skillAt, 11, 6);
        g.fillStyle = '#E59A4C';
        g.fill();
      }
      rr(g, SIDE + 9, 420, 72, 11, 6);
      g.strokeStyle = dark ? '#090e0c' : INK;
      g.lineWidth = 1.6;
      g.stroke();
    } else text(g, '冲刺不能用', SIDE + 45, 396, 13, mutedCol, { weight: 600 });
    // 蹲在角落看你玩的胖胖
    const danger = c.danger;
    const calm = this.ui.calm;
    g.save();
    g.translate(SIDE + 38, 602);
    if (!calm) g.scale(1, 1 + Math.sin(this.blink * 2.2) * 0.012);
    drawLoaf(g, 78, c.over && !c.won ? 'shock' : c.won || c.clearing ? 'happy' : danger > 0.6 ? 'shock' : this.blink % 4 < 0.16 ? 'sleep' : 'open');
    g.restore();

    // 场地
    const [sx, sy] = this.fx.offset(calm);
    g.save();
    rr(g, BX - 1, BY - 1, 302, 602, 6);
    g.clip();
    g.translate(sx, sy);
    const gone = new Set(c.clearing ? c.clearing.rows : []);
    const wave = c.clearing ? 1 - c.clearing.t / c.clearing.total : 0;
    const heads = [];
    for (let y = HIDDEN; y < ROWS; y++) {
      for (let x = 0; x < COLS; x++) {
        const cell = c.grid[y][x];
        if (!cell) continue;
        const px = BX + x * CELL;
        let py = BY + (y - HIDDEN) * CELL;
        for (const b of this.bump) if (b.cells.has(y * COLS + x)) py += Math.sin((b.t / 0.16) * Math.PI) * 3;
        if (gone.has(y)) {
          // 从中间往两边缩成一团再不见
          const k = Math.max(0, 1 - wave * 1.6 + Math.abs(x - 4.5) * 0.09);
          if (k <= 0) continue;
          const z = Math.min(1, k);
          g.save();
          g.translate(px + CELL / 2, py + CELL / 2);
          g.scale(z, z);
          this.putBody(g, -CELL / 2, -CELL / 2, cell.k, cell.l, cell.p);
          if (cell.p === 0) this.putFace(g, -CELL / 2, -CELL / 2, cell.k, 'happy');
          g.restore();
          continue;
        }
        this.putBody(g, px, py, cell.k, cell.l, cell.p);
        if (cell.p === 0) heads.push([px, py, cell.k]);
      }
    }
    // 落定的猫都睡着了，快堆满时全被吓醒
    const mood = c.over && !c.won ? 'shock' : danger > 0.72 ? 'open' : 'sleep';
    for (const h of heads) this.putFace(g, ...h, mood);

    const a = c.active;
    if (a) {
      const cells = cellsOf(a.k, a.r);
      const links = linksOf(cells);
      const gy = c.ghostY();
      g.fillStyle = COATS[KIND_COAT[a.k]].bg;
      g.strokeStyle = dark ? 'rgba(235,230,220,.72)' : COATS[KIND_COAT[a.k]].rim;
      g.lineWidth = 1.6;
      for (const [x, y] of cells) {
        const px = BX + (a.x + x) * CELL;
        const py = BY + (gy + y - HIDDEN) * CELL;
        rr(g, px + 3, py + 3, CELL - 6, CELL - 6, 8);
        g.globalAlpha = dark ? 0.18 : 0.24;
        g.fill();
        g.globalAlpha = dark ? 0.55 : 0.5;
        g.stroke();
      }
      g.globalAlpha = 1;
      cells.forEach(([x, y], i) => this.putBody(g, BX + (a.x + x) * CELL, BY + (a.y + y - HIDDEN) * CELL, a.k, links[i], i));
      this.putFace(g, BX + (a.x + cells[0][0]) * CELL, BY + (a.y + cells[0][1] - HIDDEN) * CELL, a.k, this.blink % 3 < 0.12 ? 'sleep' : 'open');
    }
    // 坐扁：胖胖从天而降
    if (this.sit) {
      const t = this.sit.t;
      const fall = Math.min(1, t / 0.2);
      const y = BY + 600 * fall * fall;
      g.save();
      g.globalAlpha = t > 0.55 ? Math.max(0, 1 - (t - 0.55) / 0.2) : 1;
      g.translate(BX + 140, y + 4);
      const squish = t > 0.2 && t < 0.45 ? 1 - Math.sin(((t - 0.2) / 0.25) * Math.PI) * 0.22 : 1;
      g.scale(2 - squish, squish);
      drawLoaf(g, 230, 'happy');
      g.restore();
      if (t >= 0.2 && !this.sit.hit) {
        this.sit.hit = true;
        this.fx.shake = 0.7;
      }
    }
    this.fx.draw(g, BX, BX + 300);
    g.restore();
    if (danger > 0.72 && !c.over && !this.demo) {
      rr(g, BX - 1, BY - 1, 302, 602, 6);
      g.strokeStyle = `rgba(201,64,56,${0.45 + (calm ? 0 : Math.sin(this.blink * 6) * 0.25)})`;
      g.lineWidth = 5;
      g.stroke();
    }
  }
}
