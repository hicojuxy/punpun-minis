// 胖胖推纸箱：阳光木地板、睡箱猫咪、滑动/点击寻路与音效。核心规则在 sokoban-core.js
import { Sokoban, MODES, LEVELS } from './sokoban-core.js';
import { INK, COATS, drawHead, drawPaw, rr, sprite, text } from './art.js';
import { play, buzz } from './audio.js';
import { store } from './store.js';
import { isDark } from './theme.js';
import { earn } from './stickers.js';
import { clamp, clock, dayKey } from './util.js';
import { canvasPoint } from './touch.js';
import { Fx } from './fx.js';

const VIEW_W = 420;
const VIEW_H = 510;
const HEAD_H = 50;
const DAS = 0.24;
const ARR = 0.1;
const BOX_COATS = ['punpun', 'milk', 'blue', 'peach', 'mint'];

function loadCleared() {
  const a = store.get('sokoban.cleared', []);
  const b = store.get('sokoban.done', []);
  const merged = new Set();
  for (const list of [a, b]) {
    if (!Array.isArray(list)) continue;
    for (const v of list) {
      if (Number.isInteger(v) && v >= 0 && v < LEVELS.length) merged.add(v);
    }
  }
  return [...merged].sort((x, y) => x - y);
}

function saveCleared(list) {
  store.set('sokoban.cleared', list);
  store.set('sokoban.done', list);
}

export class SokobanGame {
  constructor({ canvas, ui }) {
    this.canvas = canvas;
    this.ui = ui;
    this.fx = new Fx();
    this.cache = new Map();
    this.day = dayKey();
    this.core = new Sokoban('tour', { level: 0 });
    this.held = { dir: null, t: 0, keys: new Map() };
    this.pAnim = null;
    this.bAnim = new Map();
    this.boxPop = new Map();
    this.bonk = null;
    this.walkQueue = [];
    this.walkTimer = 0;
    this.walkTarget = null;
    this.transition = 0;
    this.pendingStickers = [];
    this.ending = 0;
    this.padFlags = '';
    this.t = 0;
    this.demo = true;
    this.bindTouch();
  }

  get intro() {
    const raw = store.get('sokoban.save');
    const saved = raw && (raw.mode !== 'daily' || raw.day === dayKey()) ? Sokoban.restore(raw) : null;
    const cleared = loadCleared();
    const dailyBest = store.best(`sokoban.daily.${dayKey()}`);
    const sprintBest = store.best('sokoban.sprint');
    return {
      title: '胖胖推纸箱',
      lead: '快递纸箱堆了一屋子。帮胖胖把纸箱都推到阳光地毯上，好钻进去晒肚皮睡觉！',
      modes: Object.entries(MODES).map(([id, m]) => {
        let best = 0;
        if (id === 'tour') best = cleared.length ? `${cleared.length}/${LEVELS.length} 关` : 0;
        else if (id === 'daily') best = dailyBest ? `${dailyBest} 步` : 0;
        else if (id === 'sprint') best = sprintBest ? `${sprintBest} 步` : 0;
        return { id, ...m, best };
      }),
      resume: saved && {
        label: `接着上次（${MODES[saved.mode].name} 第 ${saved.levelIndex + 1} 关，${saved.totalSteps} 步）`,
        go: () => this.start(saved.mode, saved),
      },
      help: [
        ['触屏与鼠标', '朝四个方向滑动一步步推；也可以直接点紧邻的纸箱推它，或点远处的空地板让胖胖自己走过去。'],
        ['退步与重摆', '推错了随时按「退一步」（不限次数），或者点画面右上角「重摆」把纸箱恢复原位。'],
        ['选关与键盘', '方向键或 WASD 移动，Z / 退格键退一步，R 重摆，阳光搬家下用 [ ] 或点顶部关卡条切换已解锁关卡。'],
      ],
    };
  }

  hud = () => [
    ['level', '关卡'],
    ['steps', '步数'],
    ['time', '用时'],
    ['best', '最佳'],
  ];

  pads = [
    { id: 'left', label: '左', icon: 'left' },
    { id: 'up', label: '上', icon: 'up' },
    { id: 'down', label: '下', icon: 'down' },
    { id: 'right', label: '右', icon: 'right' },
    { id: 'undo', label: '退一步', icon: 'undo', main: true },
  ];

  maxUnlocked() {
    const cleared = loadCleared();
    if (!cleared.length) return 0;
    return Math.min(LEVELS.length - 1, Math.max(...cleared) + 1);
  }

  firstUncleared() {
    const set = new Set(loadCleared());
    for (let i = 0; i < LEVELS.length; i++) {
      if (!set.has(i)) return i;
    }
    return 0;
  }

  start(mode, saved, explicitLevel = null) {
    this.demo = false;
    this.day = dayKey();
    if (saved) {
      this.core = saved;
    } else if (mode === 'daily') {
      this.core = Sokoban.daily(this.day);
    } else if (mode === 'sprint') {
      this.core = new Sokoban('sprint', { level: 0 });
    } else {
      const lv = Number.isInteger(explicitLevel) ? explicitLevel : this.firstUncleared();
      this.core = new Sokoban('tour', { level: lv });
    }
    if (!saved) store.del('sokoban.save');

    this.resetVisuals();
    this.ending = 0;
    this.transition = 0;
    this.pendingStickers = [];
    this.padFlags = '';
    this.release();
    this.ui.hud(this.hud());
    this.ui.pads(this.pads);
    this.refresh();
  }

  resetVisuals() {
    this.fx.clear();
    this.pAnim = null;
    this.bAnim.clear();
    this.boxPop.clear();
    this.bonk = null;
    this.walkQueue = [];
    this.walkTimer = 0;
    this.walkTarget = null;
    this.bg = null;
  }

  release() {
    this.cancelTouch?.();
    this.held.dir = null;
    this.held.keys.clear();
    this.walkQueue = [];
    this.walkTarget = null;
  }

  pause() {
    this.release();
    this.keep();
  }

  keep() {
    if (this.demo) return;
    const s = this.core.save();
    if (s) store.set('sokoban.save', s);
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

  boardMetrics() {
    const c = this.core;
    const availW = VIEW_W - 24;
    const availH = VIEW_H - HEAD_H - 20;
    const cell = Math.min(54, Math.floor(Math.min(availW / c.w, availH / c.h)));
    const ox = Math.floor((VIEW_W - c.w * cell) / 2);
    const oy = HEAD_H + Math.floor((VIEW_H - HEAD_H - c.h * cell) / 2);
    return { cell, ox, oy };
  }

  cycleLevel(delta = 1) {
    const c = this.core;
    if (c.mode !== 'tour' || this.ending > 0 || this.transition > 0) return;
    const maxLv = this.maxUnlocked();
    if (maxLv <= 0) {
      this.ui.say('先推完第 1 关就能解锁新屋子啦');
      this.fx.word('通关解锁下一间屋子', VIEW_W / 2, HEAD_H + 36, { size: 17, color: '#FFD670', life: 1.1 });
      return;
    }
    const count = maxLv + 1;
    const next = (((c.levelIndex + delta) % count) + count) % count;
    if (next === c.levelIndex) return;
    play('click');
    c.loadLevel(next, 0, false);
    this.resetVisuals();
    this.keep();
    this.refresh();
    this.ui.say(`第 ${next + 1} 关：${c.levelName}`);
  }

  doRestart() {
    const c = this.core;
    if (this.ending > 0 || this.transition > 0) return;
    this.walkQueue = [];
    this.walkTarget = null;
    play('turn');
    c.restart();
    this.handle(c.takeEvents());
    this.resetVisuals();
    this.keep();
    this.refresh();
    this.ui.say('纸箱重新摆好啦');
  }

  doUndo() {
    const c = this.core;
    if (this.ending > 0 || this.transition > 0) return;
    this.walkQueue = [];
    this.walkTarget = null;
    if (c.steps === 0 && c.mode === 'tour' && this.maxUnlocked() > 0) {
      this.cycleLevel(1);
      return;
    }
    if (c.undo()) {
      this.handle(c.takeEvents());
      this.keep();
      this.refresh();
    }
  }

  stepDir(dx, dy) {
    const c = this.core;
    if (c.won || this.ending > 0 || this.transition > 0) return false;
    const ok = c.move(dx, dy);
    this.handle(c.takeEvents());
    if (ok && !c.won) this.keep();
    return ok;
  }

  act(id, down = true, source = id) {
    const dirMap = {
      left: [-1, 0],
      right: [1, 0],
      up: [0, -1],
      down: [0, 1],
    };
    if (dirMap[id]) {
      const h = this.held;
      if (down) {
        this.walkQueue = [];
        this.walkTarget = null;
        h.keys.set(source, dirMap[id]);
      } else {
        h.keys.delete(source);
      }
      const next = [...h.keys.values()].at(-1) || null;
      const same = h.dir && next && h.dir[0] === next[0] && h.dir[1] === next[1];
      if (same) return;
      h.dir = next;
      h.t = down ? 0 : DAS - ARR;
      if (down && next) this.stepDir(next[0], next[1]);
      return;
    }
    if (!down) return;
    if (id === 'undo') this.doUndo();
    else if (id === 'retry') this.doRestart();
    else if (id === 'next') this.cycleLevel(1);
    else if (id === 'prev') this.cycleLevel(-1);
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
      Backspace: 'undo',
      KeyR: 'retry',
      BracketLeft: 'prev',
      BracketRight: 'next',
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
      if (!this.ui.running() || ptr || e.button !== 0 || this.ending > 0 || this.transition > 0) return;
      const [x, y] = pos(e);
      ptr = { id: e.pointerId, sx: x, sy: y, ax: x, ay: y, swiped: false, lastStepT: -9, pushedLast: false };
      try {
        this.canvas.setPointerCapture(e.pointerId);
      } catch (_) {}
    });

    this.canvas.addEventListener('pointermove', (e) => {
      if (!ptr || ptr.id !== e.pointerId || !this.ui.running()) return;
      const [x, y] = pos(e);
      const { cell } = this.boardMetrics();
      // 刚推过纸箱后提高下一格拖拽距离与时间节拍，防止一次快速挥指连推两三格直接撞进死角
      const thresh = ptr.swiped
        ? cell * (ptr.pushedLast ? 1.12 : 0.92)
        : Math.max(20, cell * 0.52);
      const dx = x - ptr.ax;
      const dy = y - ptr.ay;
      if (Math.hypot(dx, dy) < thresh) return;

      const minGap = ptr.pushedLast ? 0.18 : 0.085;
      if (ptr.swiped && this.t - ptr.lastStepT < minGap) return;

      ptr.swiped = true;
      this.walkQueue = [];
      this.walkTarget = null;
      const pushesBefore = this.core.pushes;
      if (Math.abs(dx) >= Math.abs(dy)) {
        const s = Math.sign(dx);
        this.stepDir(s, 0);
      } else {
        const s = Math.sign(dy);
        this.stepDir(0, s);
      }
      ptr.pushedLast = this.core.pushes > pushesBefore;
      ptr.lastStepT = this.t;
      ptr.ax = x;
      ptr.ay = y;
    });

    const end = (e) => {
      if (!ptr || ptr.id !== e.pointerId) return;
      const q = ptr;
      ptr = null;
      if (e.type !== 'pointerup' || q.swiped || !this.ui.running()) return;

      const [x, y] = pos(e);
      if (Math.hypot(x - q.sx, y - q.sy) > 16) return;

      // 顶部画布按钮区：右侧重摆、左侧选关
      if (y <= HEAD_H - 2) {
        if (x >= VIEW_W - 82) {
          this.doRestart();
        } else if (this.core.mode === 'tour' && x <= 264) {
          this.cycleLevel(x < 72 ? -1 : 1);
        }
        return;
      }

      const { cell, ox, oy } = this.boardMetrics();
      const tx = Math.floor((x - ox) / cell);
      const ty = Math.floor((y - oy) / cell);
      const c = this.core;
      if (tx < 0 || ty < 0 || tx >= c.w || ty >= c.h) return;

      this.walkQueue = [];
      this.walkTarget = null;
      const dist = Math.abs(tx - c.px) + Math.abs(ty - c.py);
      if (dist === 1) {
        this.stepDir(tx - c.px, ty - c.py);
      } else if (dist > 1) {
        const path = c.pathTo(tx, ty);
        if (path.length) {
          this.walkQueue = path;
          this.walkTimer = 0;
          this.walkTarget = [tx, ty];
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
    this.fx.tick(dt);

    if (this.pAnim && (this.pAnim.t += dt) >= this.pAnim.dur) this.pAnim = null;
    for (const [id, a] of this.bAnim) if ((a.t += dt) >= a.dur) this.bAnim.delete(id);
    for (const [id, a] of this.boxPop) if ((a.t += dt) >= a.dur) this.boxPop.delete(id);
    if (this.bonk && (this.bonk.t += dt) >= 0.14) this.bonk = null;

    if (running && !c.won && this.transition <= 0 && this.ending <= 0) {
      c.time += dt;
      const h = this.held;
      if (h.dir) {
        h.t += dt;
        while (h.t > DAS) {
          h.t -= ARR;
          if (!this.stepDir(h.dir[0], h.dir[1])) {
            h.t = DAS;
            break;
          }
        }
      } else if (this.walkQueue.length) {
        this.walkTimer -= dt;
        if (this.walkTimer <= 0) {
          this.walkTimer = 0.048;
          const [dx, dy] = this.walkQueue.shift();
          if (!this.stepDir(dx, dy) || !this.walkQueue.length) {
            this.walkQueue = [];
            this.walkTarget = null;
          }
        }
      }
    }

    if (this.transition > 0 && (this.transition -= dt) <= 0) {
      this.advanceNextStage();
    }
    if (this.ending > 0 && (this.ending -= dt) <= 0) {
      this.finish();
    }
    if (running) this.refresh();
    this.draw();
  }

  cellCenter(gx, gy) {
    const { cell, ox, oy } = this.boardMetrics();
    return [ox + (gx + 0.5) * cell, oy + (gy + 0.5) * cell];
  }

  handle(events) {
    const c = this.core;
    for (const e of events) {
      if (e.t === 'step') {
        play('move');
        this.pAnim = { fx: e.pFrom[0], fy: e.pFrom[1], tx: e.pTo[0], ty: e.pTo[1], t: 0, dur: 0.095 };
      } else if (e.t === 'push') {
        play(e.onGoal ? 'pop' : 'push', e.onGoal ? 4 : 0);
        if (e.onGoal) buzz(10);
        this.pAnim = { fx: e.pFrom[0], fy: e.pFrom[1], tx: e.pTo[0], ty: e.pTo[1], t: 0, dur: 0.11 };
        this.bAnim.set(e.boxId, { fx: e.bFrom[0], fy: e.bFrom[1], tx: e.bTo[0], ty: e.bTo[1], t: 0, dur: 0.11 });
        if (e.onGoal) {
          this.boxPop.set(e.boxId, { t: 0, dur: 0.36 });
          const [cx, cy] = this.cellCenter(e.bTo[0], e.bTo[1]);
          this.fx.burst(cx, cy, ['#FFD166', '#FFF3B8', '#FFA9A3'], 8, 110);
        } else if (e.deadlock) {
          const [cx, cy] = this.cellCenter(e.bTo[0], e.bTo[1]);
          this.fx.word('死角啦·可退一步', cx, cy - 16, { size: 15, color: '#FFB08A', life: 1.15 });
          this.ui.say('纸箱推到死角啦，按「退一步」就能撤回');
        }
      } else if (e.t === 'undo') {
        play('unflag');
        this.pAnim = { fx: e.pFrom[0], fy: e.pFrom[1], tx: e.pTo[0], ty: e.pTo[1], t: 0, dur: 0.08 };
        if (e.boxId >= 0 && e.bFrom && e.bTo) {
          this.bAnim.set(e.boxId, { fx: e.bFrom[0], fy: e.bFrom[1], tx: e.bTo[0], ty: e.bTo[1], t: 0, dur: 0.08 });
        }
      } else if (e.t === 'bonk') {
        play('land');
        this.bonk = { dx: e.dx, dy: e.dy, t: 0 };
      } else if (e.t === 'win') {
        this.onLevelWin();
      }
    }
  }

  recordLevelCleared(levelIdx) {
    const cleared = loadCleared();
    if (!cleared.includes(levelIdx)) {
      cleared.push(levelIdx);
      cleared.sort((a, b) => a - b);
      saveCleared(cleared);
    }
    store.record('sokoban.tour', cleared.length);
    store.record(`sokoban.lv.${levelIdx}`, this.core.steps, true);
    const got = earn({ top: { sokoWins: cleared.length, sokoAll: cleared.length } });
    return { cleared, got };
  }

  onLevelWin() {
    const c = this.core;
    this.release();
    for (const b of c.boxes) {
      const [cx, cy] = this.cellCenter(b.x, b.y);
      this.fx.burst(cx, cy, ['#FFD166', '#EF6F6A', '#8FD9C6'], 9, 150);
      this.boxPop.set(b.id, { t: 0, dur: 0.5 });
    }

    const { got } = this.recordLevelCleared(c.levelIndex);
    if (got.length) this.pendingStickers.push(...got);

    if (c.mode === 'sprint' && c.levelIndex < 2) {
      play('level');
      buzz([16, 24]);
      this.fx.word(`第 ${c.levelIndex + 1} 关搞定！下一间`, VIEW_W / 2, VIEW_H / 2 - 20, { size: 25, color: '#FFD670', life: 1.1 });
      this.ui.say(`第 ${c.levelIndex + 1} 关完成，进入第 ${c.levelIndex + 2} 关`);
      this.transition = 1.05;
      return;
    }

    if (c.mode === 'tour' && c.levelIndex < LEVELS.length - 1) {
      play('level');
      buzz([16, 24, 30]);
      this.fx.word(`第 ${c.levelIndex + 1} 关晒暖啦！`, VIEW_W / 2, VIEW_H / 2 - 24, { size: 26, color: '#FFD670', life: 1.15 });
      if (got.length) {
        play('sticker');
        this.fx.word(`拿到贴纸：${got.map((s) => s.name).join('、')}`, VIEW_W / 2, VIEW_H / 2 + 16, { size: 18, color: '#9FE3D8', life: 1.25 });
        this.pendingStickers = [];
      }
      this.ui.say(`第 ${c.levelIndex + 1} 关完成，前往第 ${c.levelIndex + 2} 关`);
      this.transition = 1.15;
      return;
    }

    play('win');
    buzz([20, 30, 45]);
    this.ending = 1.2;
  }

  advanceNextStage() {
    const c = this.core;
    if (c.mode === 'sprint') {
      c.advanceSprint();
    } else if (c.mode === 'tour' && c.levelIndex < LEVELS.length - 1) {
      c.loadLevel(c.levelIndex + 1, 0, false);
    }
    this.resetVisuals();
    this.keep();
    this.refresh();
  }

  refresh() {
    const c = this.core;
    const cleared = loadCleared();
    const canSwap = c.mode === 'tour' && c.steps === 0 && this.maxUnlocked() > 0;
    const offUndo = c.steps === 0 && !canSwap;
    const pFlag = `${canSwap ? 1 : 0}:${offUndo ? 1 : 0}`;
    if (pFlag !== this.padFlags) {
      this.padFlags = pFlag;
      this.ui.pad('undo', {
        label: canSwap ? '换关' : '退一步',
        icon: canSwap ? 'swap' : 'undo',
        off: offUndo,
      });
    }

    if (c.mode === 'tour') {
      this.ui.set('level', `${c.levelIndex + 1}/${LEVELS.length}`);
      this.ui.set('steps', c.steps);
      this.ui.set('time', clock(c.time));
      const lvBest = store.best(`sokoban.lv.${c.levelIndex}`);
      this.ui.set('best', lvBest ? `${lvBest} 步` : `${cleared.length} 关`);
    } else if (c.mode === 'sprint') {
      this.ui.set('level', `${c.levelIndex + 1}/3`);
      this.ui.set('steps', c.totalSteps);
      this.ui.set('time', clock(c.time));
      const sb = store.best('sokoban.sprint');
      this.ui.set('best', sb ? `${sb} 步` : '还没有');
    } else {
      this.ui.set('level', '今日');
      this.ui.set('steps', c.steps);
      this.ui.set('time', clock(c.time));
      const db = store.best(`sokoban.daily.${this.day}`);
      this.ui.set('best', db ? `${db} 步` : '还没有');
    }
  }

  finish() {
    const c = this.core;
    store.del('sokoban.save');
    const cleared = loadCleared();
    let fresh = false;
    let title = '纸箱全晒到太阳啦！';
    let rows = [];
    let again = () => this.start(c.mode);

    if (c.mode === 'daily') {
      fresh = store.record(`sokoban.daily.${this.day}`, c.steps, true);
      title = '今日份阳光晒够啦！';
      rows = [
        ['步数', `${c.steps} 步`],
        ['推箱', `${c.pushes} 次`],
        ['用时', clock(c.time, true)],
      ];
    } else if (c.mode === 'sprint') {
      fresh = store.record('sokoban.sprint', c.totalSteps, true);
      title = '三间屋子一口气搬完！';
      rows = [
        ['总步数', `${c.totalSteps} 步`],
        ['总推箱', `${c.totalPushes} 次`],
        ['总用时', clock(c.time, true)],
      ];
    } else {
      fresh = cleared.length >= LEVELS.length;
      title = cleared.length >= LEVELS.length ? '十二间屋子全晒暖啦！' : `第 ${c.levelIndex + 1} 关晒到太阳啦！`;
      rows = [
        ['已通关', `${cleared.length} / ${LEVELS.length} 关`],
        ['本关步数', `${c.steps} 步`],
        ['用时', clock(c.time, true)],
      ];
      const nextLv = this.firstUncleared();
      again = () => this.start('tour', null, nextLv);
    }

    const got = this.pendingStickers.slice();
    this.pendingStickers = [];
    this.ui.result({
      title,
      record: fresh,
      win: true,
      rows,
      stickers: got,
      again,
    });
  }

  // ---------- 画面 ----------
  paintBg() {
    const c = this.core;
    const dark = isDark();
    const edge = dark ? '#090e0c' : INK;
    const { cell, ox, oy } = this.boardMetrics();

    this.bg = sprite(VIEW_W, VIEW_H, this.k, (g) => {
      g.translate(-VIEW_W / 2, -VIEW_H / 2);
      // 柔和奶油底墙纸
      const roomBg = g.createLinearGradient(0, 0, 0, VIEW_H);
      roomBg.addColorStop(0, dark ? '#18211e' : '#FBF5E6');
      roomBg.addColorStop(1, dark ? '#131a17' : '#EFE3C8');
      g.fillStyle = roomBg;
      g.fillRect(0, 0, VIEW_W, VIEW_H);

      // 先画室内木地板
      for (let y = 0; y < c.h; y++) {
        for (let x = 0; x < c.w; x++) {
          const i = y * c.w + x;
          if (c.outside[i]) continue;
          const px = ox + x * cell;
          const py = oy + y * cell;
          const odd = (x + y) % 2;
          g.fillStyle = dark ? (odd ? '#2c231a' : '#261e16') : odd ? '#ECD3A5' : '#E3C794';
          g.fillRect(px, py, cell + 0.6, cell + 0.6);

          // 木地板纹理与拼接缝
          g.strokeStyle = dark ? 'rgba(255,235,200,.06)' : 'rgba(115,72,26,.14)';
          g.lineWidth = 1.2;
          g.strokeRect(px + 0.5, py + 0.5, cell - 1, cell - 1);
          g.beginPath();
          g.moveTo(px + 5, py + cell * 0.5);
          g.lineTo(px + cell - 5, py + cell * 0.5);
          g.stroke();
        }
      }

      // 阳光地毯目标格
      for (let y = 0; y < c.h; y++) {
        for (let x = 0; x < c.w; x++) {
          const i = y * c.w + x;
          if (!c.goals[i]) continue;
          const px = ox + x * cell;
          const py = oy + y * cell;
          const pad = Math.max(4, cell * 0.1);
          rr(g, px + pad, py + pad, cell - pad * 2, cell - pad * 2, cell * 0.2);
          g.fillStyle = dark ? 'rgba(255,212,102,.22)' : '#FFF4BC';
          g.fill();
          g.strokeStyle = dark ? '#d89a3c' : '#E09A36';
          g.lineWidth = 2.2;
          g.setLineDash([5, 3.5]);
          g.stroke();
          g.setLineDash([]);

          g.save();
          g.translate(px + cell / 2, py + cell / 2);
          drawPaw(g, cell * 0.44, dark ? 'rgba(255,214,112,.45)' : 'rgba(224,154,54,.5)');
          g.restore();
        }
      }

      // 木柜墙壁与盆栽绿植点缀
      for (let y = 0; y < c.h; y++) {
        for (let x = 0; x < c.w; x++) {
          const i = y * c.w + x;
          if (!c.walls[i]) continue;
          const px = ox + x * cell;
          const py = oy + y * cell;

          // 底部阴影
          if (y + 1 < c.h && !c.walls[(y + 1) * c.w + x] && !c.outside[(y + 1) * c.w + x]) {
            g.fillStyle = dark ? 'rgba(0,0,0,.36)' : 'rgba(70,40,14,.18)';
            g.fillRect(px + 2, py + cell - 1, cell - 4, 6);
          }

          rr(g, px + 1.5, py + 1.5, cell - 3, cell - 3, cell * 0.18);
          g.fillStyle = dark ? '#3e2f22' : '#9C6B43';
          g.fill();

          g.save();
          g.clip();
          g.fillStyle = dark ? '#4d3b2b' : '#B78358';
          g.fillRect(px, py, cell, cell * 0.24);
          g.fillStyle = dark ? '#2b2017' : '#7A502F';
          g.fillRect(px, py + cell * 0.76, cell, cell * 0.24);

          // 木柜内嵌框线
          rr(g, px + cell * 0.16, py + cell * 0.2, cell * 0.68, cell * 0.56, cell * 0.1);
          g.strokeStyle = dark ? 'rgba(20,14,10,.45)' : 'rgba(90,52,22,.35)';
          g.lineWidth = 1.4;
          g.stroke();
          g.restore();

          rr(g, px + 1.5, py + 1.5, cell - 3, cell - 3, cell * 0.18);
          g.strokeStyle = edge;
          g.lineWidth = 2.2;
          g.stroke();

          // 部分墙顶摆一盆圆叶小绿植
          if ((x * 7 + y * 13 + c.levelIndex * 3) % 8 === 0) {
            const cx = px + cell / 2;
            const cy = py + cell * 0.5;
            g.save();
            g.translate(cx, cy);
            for (const [ang, oxLeaf, oyLeaf] of [[-0.6, -4, -3], [0.6, 4, -3], [0, 0, -6]]) {
              g.save();
              g.translate(oxLeaf, oyLeaf);
              g.rotate(ang);
              g.beginPath();
              g.ellipse(0, 0, cell * 0.13, cell * 0.08, 0, 0, 6.283);
              g.fillStyle = dark ? '#58a87f' : '#74C696';
              g.fill();
              g.strokeStyle = edge;
              g.lineWidth = 1.4;
              g.stroke();
              g.restore();
            }
            rr(g, -cell * 0.13, 0, cell * 0.26, cell * 0.17, 3);
            g.fillStyle = dark ? '#b5674c' : '#D97D5B';
            g.fill();
            g.strokeStyle = edge;
            g.lineWidth = 1.5;
            g.stroke();
            g.restore();
          }
        }
      }
    });
  }

  drawHeader(g, c, dark) {
    const edge = dark ? '#090e0c' : INK;
    const cleared = loadCleared();
    const isDone = cleared.includes(c.levelIndex);

    // 左侧关卡铭牌（阳光搬家下可点击切换已解锁关卡）
    const canSwitch = c.mode === 'tour' && this.maxUnlocked() > 0;
    const pillW = c.mode === 'tour' ? 248 : 264;
    rr(g, 12, 10, pillW, 32, 10);
    g.fillStyle = dark ? '#24302a' : '#FFFDF7';
    g.fill();
    g.strokeStyle = edge;
    g.lineWidth = 2;
    g.stroke();

    let label = '';
    if (c.mode === 'tour') {
      const mark = isDone ? ' ★' : '';
      label = `${canSwitch ? '◀ ' : ''}第 ${c.levelIndex + 1} 关 · ${c.levelName}${mark}${canSwitch ? ' ▶' : ''}`;
    } else if (c.mode === 'sprint') {
      label = `连推 ${c.levelIndex + 1}/3 · ${c.levelName}`;
    } else {
      label = `每日一箱 · ${c.levelName}`;
    }
    text(g, label, 12 + pillW / 2, 26.5, 13.5, dark ? '#e6dfd2' : INK, { weight: 800 });

    // 右侧重摆按钮
    rr(g, VIEW_W - 76, 10, 64, 32, 10);
    g.fillStyle = dark ? '#29352f' : '#FFF4D8';
    g.fill();
    g.strokeStyle = edge;
    g.lineWidth = 2;
    g.stroke();
    text(g, '重摆', VIEW_W - 44, 26.5, 13.5, dark ? '#ffd670' : '#523722', { weight: 800 });
  }

  drawBox(g, b, cell, ox, oy, dark) {
    const c = this.core;
    const edge = dark ? '#090e0c' : INK;
    const anim = this.bAnim.get(b.id);
    let gx = b.x;
    let gy = b.y;
    if (anim) {
      const u = clamp(anim.t / anim.dur, 0, 1);
      const ease = 1 - (1 - u) * (1 - u);
      gx = anim.fx + (anim.tx - anim.fx) * ease;
      gy = anim.fy + (anim.ty - anim.fy) * ease;
    }

    const onGoal = c.isGoal(b.x, b.y);
    const pop = this.boxPop.get(b.id);
    const popScale = pop ? 1 + Math.sin(clamp(pop.t / pop.dur, 0, 1) * Math.PI) * 0.12 : 1;

    const cx = ox + (gx + 0.5) * cell;
    const cy = oy + (gy + 0.5) * cell;
    const bs = cell * 0.84;

    g.save();
    g.translate(cx, cy);
    g.scale(popScale, popScale);

    // 地面投影
    rr(g, -bs / 2 + 1.5, -bs / 2 + 3.5, bs, bs, cell * 0.16);
    g.fillStyle = dark ? 'rgba(0,0,0,.4)' : 'rgba(90,52,16,.22)';
    g.fill();

    if (!onGoal) {
      const dead = c.isDeadBox(b);
      // 封着胶带的快递纸箱（若卡进死角则泛暗并亮起小叉号提醒）
      rr(g, -bs / 2, -bs / 2, bs, bs, cell * 0.16);
      g.fillStyle = dead ? (dark ? '#7a5d48' : '#BC9676') : dark ? '#bf8954' : '#D89F66';
      g.fill();

      g.save();
      g.clip();
      g.fillStyle = dead ? 'rgba(255,255,255,.13)' : 'rgba(255,255,255,.26)';
      g.fillRect(-bs / 2, -bs / 2, bs, bs * 0.14);
      g.fillStyle = 'rgba(90,48,14,.22)';
      g.fillRect(-bs / 2, bs / 2 - bs * 0.16, bs, bs * 0.16);

      // 竖向米黄封箱胶带与快递单小贴纸
      const tw = bs * 0.22;
      g.fillStyle = dead ? (dark ? '#b69f79' : '#DFCAA5') : dark ? '#e5c991' : '#F6DCAA';
      g.fillRect(-tw / 2, -bs / 2 + 2, tw, bs - 4);

      rr(g, bs * 0.14, -bs * 0.34, bs * 0.24, bs * 0.2, 2.5);
      g.fillStyle = dead ? '#FFE3DC' : '#FFFDF7';
      g.fill();
      g.restore();

      rr(g, -bs / 2, -bs / 2, bs, bs, cell * 0.16);
      g.strokeStyle = dead ? (dark ? '#E88373' : '#B84738') : edge;
      g.lineWidth = 2.3;
      g.stroke();

      if (dead) {
        const xr = bs * 0.26;
        const yr = -bs * 0.24;
        const r = Math.max(3, bs * 0.065);
        g.strokeStyle = '#C94234';
        g.lineWidth = 2;
        g.lineCap = 'round';
        g.beginPath();
        g.moveTo(xr - r, yr - r);
        g.lineTo(xr + r, yr + r);
        g.moveTo(xr + r, yr - r);
        g.lineTo(xr - r, yr + r);
        g.stroke();
      }
    } else {
      // 推到阳光地毯上：纸箱打开，小猫钻出来晒太阳打盹！
      rr(g, -bs / 2, -bs / 2 + bs * 0.12, bs, bs * 0.88, cell * 0.15);
      g.fillStyle = dark ? '#d99e4e' : '#EAA956';
      g.fill();
      g.strokeStyle = edge;
      g.lineWidth = 2.3;
      g.stroke();

      // 箱口深色内衬
      rr(g, -bs * 0.4, -bs * 0.32, bs * 0.8, bs * 0.44, cell * 0.1);
      g.fillStyle = dark ? '#3a2718' : '#7A4E2D';
      g.fill();

      // 左右翻开的纸箱盖耳朵
      for (const s of [-1, 1]) {
        g.save();
        g.translate(s * (bs * 0.46), -bs * 0.16);
        g.rotate(s * 0.36);
        rr(g, -bs * 0.11, -bs * 0.2, bs * 0.22, bs * 0.4, 3);
        g.fillStyle = dark ? '#e8b566' : '#F4BE72';
        g.fill();
        g.strokeStyle = edge;
        g.lineWidth = 1.8;
        g.stroke();
        g.restore();
      }

      // 窝在纸箱里晒太阳的小猫咪！刚推进去时眯眼开心笑，随后香甜睡着
      const coat = BOX_COATS[b.id % BOX_COATS.length];
      const mood = c.won || pop ? 'happy' : 'sleep';
      g.save();
      g.translate(0, -bs * 0.1);
      drawHead(g, cell * 0.28, coat, mood);
      g.restore();

      // 前挡板压住下巴，更有钻在箱子里的包裹感
      rr(g, -bs / 2, bs * 0.08, bs, bs * 0.42, [4, 4, cell * 0.15, cell * 0.15]);
      g.fillStyle = dark ? '#d99e4e' : '#EAA956';
      g.fill();
      g.strokeStyle = edge;
      g.lineWidth = 2.2;
      g.stroke();

      // 金色阳光小爪印徽章
      g.save();
      g.translate(0, bs * 0.29);
      drawPaw(g, cell * 0.2, dark ? '#523510' : '#FFF4BC');
      g.restore();
    }

    g.restore();
  }

  drawPlayer(g, c, cell, ox, oy, dark) {
    let gx = c.px;
    let gy = c.py;
    let hop = 0;
    if (this.pAnim) {
      const u = clamp(this.pAnim.t / this.pAnim.dur, 0, 1);
      gx = this.pAnim.fx + (this.pAnim.tx - this.pAnim.fx) * u;
      gy = this.pAnim.fy + (this.pAnim.ty - this.pAnim.fy) * u;
      hop = this.ui.calm ? 0 : Math.sin(u * Math.PI) * cell * 0.09;
    }

    let nudgeX = 0;
    let nudgeY = 0;
    if (this.bonk) {
      const bump = Math.sin((this.bonk.t / 0.14) * Math.PI) * cell * 0.11;
      nudgeX = this.bonk.dx * bump;
      nudgeY = this.bonk.dy * bump;
    }

    const cx = ox + (gx + 0.5) * cell + nudgeX;
    const cy = oy + (gy + 0.5) * cell + nudgeY;
    const coat = COATS.punpun;
    const edge = dark ? '#090e0c' : coat.rim;

    const dirVec = {
      up: [0, -1],
      down: [0, 1],
      left: [-1, 0],
      right: [1, 0],
    }[c.dir] || [0, 1];

    g.save();
    g.translate(cx, cy);

    // 脚下影子
    g.beginPath();
    g.ellipse(0, cell * 0.34, cell * 0.32, cell * 0.12, 0, 0, 6.283);
    g.fillStyle = dark ? 'rgba(0,0,0,.45)' : 'rgba(90,52,16,.24)';
    g.fill();

    g.translate(0, -hop);

    // 朝身后摇晃的小尾巴
    const wag = this.ui.calm ? 0 : Math.sin(this.t * 6) * 0.18;
    g.save();
    g.rotate(Math.atan2(-dirVec[1], -dirVec[0]) + wag);
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(cell * 0.18, 0);
    g.quadraticCurveTo(cell * 0.42, -cell * 0.08, cell * 0.38, -cell * 0.22);
    g.strokeStyle = edge;
    g.lineWidth = cell * 0.15;
    g.stroke();
    g.strokeStyle = coat.dark;
    g.lineWidth = cell * 0.095;
    g.stroke();
    g.restore();

    // 圆滚滚小身子
    g.beginPath();
    g.ellipse(0, cell * 0.11, cell * 0.33, cell * 0.26, 0, 0, 6.283);
    g.fillStyle = coat.bg;
    g.fill();
    g.lineWidth = 2.1;
    g.strokeStyle = edge;
    g.stroke();

    // 两只用力推纸箱的白手套小爪子
    for (const s of [-1, 1]) {
      const px = dirVec[0] * cell * 0.24 - dirVec[1] * s * cell * 0.17;
      const py = cell * 0.08 + dirVec[1] * cell * 0.2 + dirVec[0] * s * cell * 0.15;
      g.beginPath();
      g.arc(px, py, cell * 0.085, 0, 6.283);
      g.fillStyle = '#FFFDF9';
      g.fill();
      g.lineWidth = 1.6;
      g.strokeStyle = edge;
      g.stroke();
    }

    // 朝向移动方向微倾的大脸胖胖（有箱子卡在死角时露出呆萌惊讶表情提醒悔步）
    g.save();
    g.translate(dirVec[0] * cell * 0.06, -cell * 0.07 + dirVec[1] * cell * 0.05);
    const mood = c.won ? 'happy' : this.bonk || c.hasDeadlock() ? 'shock' : this.t % 4.4 < 0.14 ? 'sleep' : 'open';
    drawHead(g, cell * 0.33, 'punpun', mood);
    g.restore();

    g.restore();
  }

  draw() {
    if (!this.k) return;
    if (!this.bg) this.paintBg();
    const g = this.canvas.getContext('2d');
    const c = this.core;
    const dark = isDark();
    const { cell, ox, oy } = this.boardMetrics();

    g.setTransform(1, 0, 0, 1, 0, 0);
    g.drawImage(this.bg, 0, 0);

    const [sx, sy] = this.fx.offset(this.ui.calm);
    g.setTransform(this.k, 0, 0, this.k, sx * this.k, sy * this.k);

    this.drawHeader(g, c, dark);

    // 自动寻路终点轻提示
    if (this.walkTarget) {
      const [wx, wy] = this.cellCenter(this.walkTarget[0], this.walkTarget[1]);
      g.beginPath();
      g.arc(wx, wy, cell * 0.18, 0, 6.283);
      g.fillStyle = dark ? 'rgba(159,227,216,.38)' : 'rgba(46,125,82,.26)';
      g.fill();
    }

    // 按 y 从上到下画纸箱与胖胖，遮挡层次自然立体
    const entities = [
      ...c.boxes.map((b) => ({ kind: 'box', y: b.y, obj: b })),
      { kind: 'player', y: c.py + 0.01 },
    ].sort((a, b) => a.y - b.y);

    for (const ent of entities) {
      if (ent.kind === 'box') this.drawBox(g, ent.obj, cell, ox, oy, dark);
      else this.drawPlayer(g, c, cell, ox, oy, dark);
    }

    this.fx.draw(g, 12, VIEW_W - 12);
  }
}
