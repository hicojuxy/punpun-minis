// 胖胖五子棋：榧木棋盘、圆滚滚猫团子棋子、防误触瞄准光标与表情联动。规则与 AI 在 gomoku-core.js
import { Gomoku, MODES, SIZE, CENTER, EMPTY, PUNPUN, SESAME, STAR_POINTS } from './gomoku-core.js';
import { INK, COATS, drawHead, drawPaw, rr, sprite, text } from './art.js';
import { play, buzz } from './audio.js';
import { store } from './store.js';
import { isDark } from './theme.js';
import { earn } from './stickers.js';
import { clamp, clock } from './util.js';
import { canvasPoint } from './touch.js';
import { Fx } from './fx.js';
import { gomokuURL } from './gomoku-link.js';
import { Room } from './gomoku-room.js';

const VIEW_W = 428;
const VIEW_H = 504;
const CELL = 31;
const SPAN = (SIZE - 1) * CELL;
const BOARD_PAD = 20;
const SIDE = SPAN + BOARD_PAD * 2;
const BOARD_X = 8;
const BOARD_W = VIEW_W - BOARD_X * 2;
const BOARD_Y = 82;
const FIT = BOARD_W / SIDE;

// 联机的座位钥匙：这一页自己的放 sessionStorage，刷新还在；另存一份，关掉页面后能从菜单回去
const SEAT = 'punpun_gomoku_seat';
const seatHere = {
  get() {
    try {
      return JSON.parse(sessionStorage.getItem(SEAT));
    } catch (_) {
      return null;
    }
  },
  set(v) {
    try {
      if (v) sessionStorage.setItem(SEAT, JSON.stringify(v));
      else sessionStorage.removeItem(SEAT);
    } catch (_) {}
  },
};

// 在自己电脑上用 http 打开时没有 clipboard，退回老办法
async function copyText(value) {
  if (navigator.clipboard) return navigator.clipboard.writeText(value);
  const t = document.createElement('textarea');
  t.value = value;
  document.body.append(t);
  t.select();
  const ok = document.execCommand('copy');
  t.remove();
  if (!ok) throw new Error('copy');
}

export class GomokuGame {
  constructor({ canvas, ui }) {
    this.canvas = canvas;
    this.ui = ui;
    this.fx = new Fx();
    this.cache = new Map();
    this.bg = null;
    this.pops = new Map();
    this.aim = { x: CENTER, y: CENTER, active: false };
    this.hover = null;
    this.aiWait = 0;
    this.aiPulse = 0;
    this.threatened = false;
    this.clock = 0;
    this.ending = 0;
    this.scale = FIT;
    this.panX = this.panY = 0;
    this.padFlags = '';
    this.core = new Gomoku('blue');
    this.room = null; // 联机时的房间
    this.url = gomokuURL();
    this.demo = true;
    this.seedDemo();
    this.bindTouch();
  }

  seedDemo() {
    for (const [dx, dy] of [[0, 0], [1, 0], [0, -1], [0, 1], [-1, 0], [1, -1]]) {
      this.core.place(CENTER + dx, CENTER + dy);
    }
    this.core.takeEvents();
  }

  get intro() {
    const saved = Gomoku.restore(store.get('gomoku.save'));
    return {
      title: '胖胖五子棋',
      lead: `${SIZE}×${SIZE} 棋盘，乳白胖胖先手。横、竖、斜连成五只猫就赢啦！`,
      modes: Object.entries(MODES).filter(([id]) => id !== 'net' || this.url).map(([id, m]) => {
        if (id === 'net') return { id, ...m, open: () => this.lobby() };
        const b = store.best(`gomoku.${id}`);
        return { id, ...m, best: b ? `最快 ${b} 手` : 0 };
      }),
      resume: saved && {
        label: `接着上次（${MODES[saved.mode].name}，第 ${saved.moves.length + 1} 手）`,
        go: () => this.start(saved.mode, saved),
      },
      help: [
        ['手机防误触', '触屏点一下空交叉点会挪动金色猫爪准星，再点同一点（或点下方「落子」按钮）才正式放猫，绝不手滑下错。'],
        ['电脑鼠标', '鼠标移到交叉点会预览半透明猫团子，单击直接落子。'],
        ['放大棋盘', '点「放大」看清局部，拖动查看四周，点「全盘」回到整张棋盘。'],
        ['键盘操作', '方向键或 WASD 移动准星，空格或回车落子，P 暂停。'],
        ...(this.url ? [['和朋友联机', '开房后把六位房间号或链接发给朋友。每局对调先手，掉线后自动重连。联机不能悔棋。']] : []),
        ...(!this.room ? [['悔一步', '按 Z 或点「悔一步」，人机撤回一轮，同屏撤回一子。']] : []),
        ...(this.core.isAI && !this.room ? [['人机对局', '和电脑下棋时，按 H 或点「支一招」可以查看推荐落点。']] : []),
      ],
    };
  }

  hud = () => [['turn', '当前'], ['moves', '手数'], ['time', '用时'], ['best', this.room ? '比分' : '最快']];

  get pads() {
    return [
      { id: 'fire', label: '落子', icon: 'paw', main: true },
      { id: 'zoom', label: '放大', icon: 'plus' },
      ...(!this.room && this.core.mode !== 'net' ? [{ id: 'undo', label: '悔一步', icon: 'undo' }] : []),
      ...(this.core.isAI && !this.room ? [{ id: 'hint', label: '支一招', icon: 'hint' }] : []),
    ];
  }

  // ---------- 联机 ----------

  // 正在联机对局，切走窗口时不自动暂停
  get live() {
    return Boolean(this.room);
  }

  get pauseActs() {
    return this.room && [{ label: '离开房间', fn: () => this.leaveRoom() }];
  }

  lobby(note = '') {
    this.quit();
    const back = store.get('gomoku.room');
    const recent = back && Date.now() - back.at < 86400000;
    this.ui.paper(
      `<h2 id="sheetTitle">和朋友联机</h2>
       <p class="lead">${note || '两个人各用各的手机或电脑。一个人开房间，另一个人输入房间号。'}</p>
       <label class="code">房间号<input id="roomCode" inputmode="numeric" autocomplete="off" maxlength="6" placeholder="六位数字"></label>`,
      [
        { label: '加入房间', fn: () => this.joinTyped() },
        { label: '开一个新房间', go: true, fn: () => this.enterRoom({ t: 'new' }) },
        ...(recent ? [{ label: `回到房间 ${back.code}`, fn: () => this.enterRoom({ t: 'join', room: back.code, key: back.key }) }] : []),
        { label: '换个玩法', fn: this.ui.menu },
      ],
    );
    const input = document.getElementById('roomCode');
    if (input) {
      input.onkeydown = (e) => {
        if (e.key === 'Enter') this.joinTyped();
      };
    }
  }

  joinTyped() {
    const code = document.getElementById('roomCode').value.replace(/\D/g, '');
    if (code.length === 6) this.enterRoom(this.ticket(code));
    else this.lobby('房间号是六位数字，再看一眼。');
  }

  // 有这间房的钥匙就带上。别的页面留下的钥匙只算试试看，免得自己跟自己抢座位
  ticket(code) {
    const mine = seatHere.get();
    if (mine?.code === code) return { t: 'join', room: code, key: mine.key };
    const back = store.get('gomoku.room');
    if (back?.code === code) return { t: 'join', room: code, key: back.key, soft: true };
    return { t: 'join', room: code };
  }

  // 点邀请链接进来
  invite(code) {
    if (!this.url || !/^\d{6}$/.test(code) || (this.room && this.room.code === code)) return;
    this.enterRoom(this.ticket(code));
  }

  enterRoom(open) {
    this.quit();
    this.ui.paper('<h2 id="sheetTitle">正在连接</h2><p class="lead">在找联机服务，稍等一下。</p>', [{ label: '不等了', fn: () => this.lobby() }]);
    this.slow = setTimeout(() => {
      this.ui.paper('<h2 id="sheetTitle">还没连上</h2><p class="lead">联机服务暂时连不上，可能是网络的问题。会一直试，你也可以先玩别的。</p>', [{ label: '不等了', fn: () => this.lobby() }]);
    }, 9000);
    const room = new Room({ url: this.url, open, on: (what, why) => room === this.room && this.onRoom(what, why) });
    this.room = room;
  }

  onRoom(what, why) {
    const { room } = this;
    if (what === 'no' || what === 'gone' || what === 'moved') {
      const told = { missing: '没有这个房间，可能散了，或者号码不对。', full: '这个房间已经坐满两个人了。', busy: '现在房间太多，过一会儿再开。' };
      // 号码打错或房间满了，不该把另一间还在下的忘掉
      if (what === 'gone' || (why === 'missing' && store.get('gomoku.room')?.code === room.code)) this.forget();
      else seatHere.set(null);
      this.lobby(what === 'gone' ? '对方离开了，房间散了。' : what === 'moved' ? '你在另一个页面打开了这个房间，这边就停了。' : told[why]);
      return;
    }
    if (what === 'seated') {
      clearTimeout(this.slow);
      seatHere.set({ code: room.code, key: room.key });
      store.set('gomoku.room', { code: room.code, key: room.key, at: Date.now() });
      history.replaceState(null, '', `#gomoku/${room.code}`);
      if (!room.full) this.waitPaper();
    }
    if (what === 'round') {
      this.ui.enter(() => this.start('net', room.core));
      // 回来时这局已经下完了，直接给结果，不重复记贴纸
      this.old = room.core.over && !room.core.events.length;
      if (this.old) this.ending = 0.6;
      const text = room.core.over || room.core.moves.length ? '接着上次的棋' : room.me === PUNPUN ? '你先手，执白' : '对方先手，你执黑';
      this.fx.word(text, VIEW_W / 2, BOARD_Y + 46, { size: 26, color: '#FFD670', life: 1.8 });
      this.ui.say(text);
      play('level');
    }
    if (what === 'other') this.ui.say(room.other ? '对方回来了' : '对方掉线了，座位给他留着');
    if (what === 'asked') play('sticker');
    if (what === 'sync') {
      if (this.core !== room.core) {
        // 整盘重摆过，准星和动画从头来
        this.core = room.core;
        this.pops.clear();
        this.ending = 0;
      }
      if (this.done) this.overPaper();
    }
  }

  get inviteURL() {
    return location.protocol.startsWith('http') ? location.href.replace(/#.*/, `#gomoku/${this.room.code}`) : '';
  }

  waitPaper(copied = false) {
    const link = this.inviteURL;
    const acts = [{ label: '不等了', fn: () => this.leaveRoom() }];
    if (link) {
      acts.unshift({
        label: copied ? '复制好了，发给对方吧' : navigator.share ? '把链接发给对方' : '复制邀请链接',
        go: true,
        fn: async () => {
          try {
            if (navigator.share) await navigator.share({ title: '胖胖五子棋', text: `来下五子棋，房间号 ${this.room.code}`, url: link });
            else {
              await copyText(link);
              if (this.room && !this.room.full) this.waitPaper(true);
            }
          } catch (_) {
            // 取消了分享，或者浏览器不让复制：号码就在上面，照着念也行
          }
        },
      });
    }
    this.ui.paper(`<h2 id="sheetTitle">等对方进来</h2><p class="lead">把这个房间号告诉对方，他进来就自动开局。</p><p class="room-code">${this.room.code}</p>`, acts);
  }

  forget(all = true) {
    seatHere.set(null);
    if (all) store.del('gomoku.room');
  }

  leaveRoom() {
    this.room?.bye();
    this.forget();
    this.lobby();
  }

  // 断开但不散房间，回来还能接着下
  quit() {
    clearTimeout(this.slow);
    if (!this.room) return;
    this.room.quit();
    this.room = null;
    this.done = null;
    this.ending = 0;
    this.core = new Gomoku('blue');
    this.demo = true;
    this.seedDemo();
    this.bg = null;
    if (location.hash.startsWith('#gomoku/')) history.replaceState(null, '', '#gomoku');
  }

  overPaper() {
    const { room } = this;
    const asked = room.again[1 - room.seat];
    const waiting = room.want === room.round;
    this.ui.result({
      ...this.done,
      note: waiting ? '等对方也点再来一局' : asked ? '对方想再来一局' : room.other ? '' : '对方现在不在线',
      acts: [
        ...(waiting ? [] : [{ label: asked ? '好，再来一局' : '再来一局', go: true, fn: () => { room.askAgain(); this.overPaper(); } }]),
        { label: '离开房间', fn: () => this.leaveRoom() },
      ],
    });
    this.done.stickers = [];
  }

  start(mode, saved) {
    this.cancelTouch?.();
    this.demo = false;
    this.done = null;
    this.core = saved || new Gomoku(mode);
    if (!saved) store.del('gomoku.save');
    this.fx.clear();
    this.pops.clear();
    this.hover = null;
    this.ending = 0;
    this.aiPulse = 0;
    this.padFlags = '';
    const last = this.core.lastMove();
    this.aim = { x: last?.[0] ?? CENTER, y: last?.[1] ?? CENTER, active: false };
    this.scale = FIT;
    this.panX = this.panY = 0;
    this.bg = null;
    this.aiWait = this.core.isAI && this.core.turn === SESAME && !this.core.over ? 0.28 : 0;
    this.updateThreatMood();
    this.ui.hud(this.hud());
    this.ui.pads(this.pads);
    this.refresh();
  }

  pause() {
    this.cancelTouch?.();
    this.keep();
  }

  keep() {
    if (this.demo || this.room) return;
    const s = this.core.save();
    if (s) store.set('gomoku.save', s);
  }

  layout(aw, ah, dpr) {
    const k = Math.min(aw / VIEW_W, ah / VIEW_H, 2.2);
    this.canvas.style.width = `${Math.floor(VIEW_W * k)}px`;
    this.canvas.style.height = `${Math.floor(VIEW_H * k)}px`;
    this.css = k;
    this.k = k * dpr;
    this.canvas.width = Math.round(VIEW_W * this.k);
    this.canvas.height = Math.round(VIEW_H * this.k);
    this.cache.clear();
    this.bg = null;
  }

  canHumanAct() {
    const c = this.core;
    if (c.over || this.ending > 0) return false;
    if (this.room) return this.room.myTurn;
    if (c.isAI && c.turn !== PUNPUN) return false;
    return true;
  }

  coordAt(px, py) {
    if (px < BOARD_X || px > BOARD_X + BOARD_W || py < BOARD_Y || py > BOARD_Y + BOARD_W) return null;
    const x = Math.round(((px - BOARD_X + this.panX) / this.scale - BOARD_PAD) / CELL);
    const y = Math.round(((py - BOARD_Y + this.panY) / this.scale - BOARD_PAD) / CELL);
    if (!this.core.inBounds(x, y)) return null;
    return { x, y };
  }

  pixelOf(x, y) {
    return [
      BOARD_X + (BOARD_PAD + x * CELL) * this.scale - this.panX,
      BOARD_Y + (BOARD_PAD + y * CELL) * this.scale - this.panY,
    ];
  }

  pan(x, y) {
    const limit = Math.max(0, SIDE * this.scale - BOARD_W);
    this.panX = clamp(x, 0, limit);
    this.panY = clamp(y, 0, limit);
  }

  reveal(x, y, center = false) {
    if (this.scale === FIT) return;
    const [px, py] = this.pixelOf(x, y);
    const margin = center ? BOARD_W / 2 : CELL * 1.5;
    const shift = v => v - clamp(v, margin, BOARD_W - margin);
    this.pan(this.panX + shift(px - BOARD_X), this.panY + shift(py - BOARD_Y));
  }

  toggleZoom() {
    this.cancelTouch();
    const zoom = this.scale === FIT;
    this.scale = zoom ? FIT * 2 : FIT;
    this.pan(0, 0);
    if (zoom) {
      const last = this.core.lastMove();
      if (this.aim.active || !last) this.reveal(this.aim.x, this.aim.y, true);
      else this.reveal(last[0], last[1], true);
    }
    this.bg = null;
    this.cache.clear();
    this.ui.pad('zoom', { label: zoom ? '全盘' : '放大', icon: zoom ? 'minus' : 'plus', on: zoom });
  }

  commitMove(x, y) {
    const c = this.core;
    if (!this.canHumanAct()) return false;
    if (c.at(x, y) !== EMPTY) {
      this.ui.say('这里已经坐着一只猫啦');
      return false;
    }
    if (!(this.room ? this.room.put(x, y) : c.place(x, y))) return false;
    this.aim = { x, y, active: false };
    this.hover = null;
    if (c.isAI && !c.over && c.turn === SESAME) {
      this.aiWait = 0.28;
    }
    return true;
  }

  act(id, down = true) {
    if (!down || this.core.over) return;
    if (id === 'zoom') return this.toggleZoom();
    if (id === 'fire') {
      if (!this.canHumanAct()) return;
      if (!this.aim.active) {
        this.ui.say('请先选一个空位再落子');
        return;
      }
      this.commitMove(this.aim.x, this.aim.y);
      return;
    }
    if (id === 'undo') {
      this.doUndo();
      return;
    }
    if (id === 'hint') {
      this.doHint();
    }
  }

  doUndo() {
    const c = this.core;
    if (c.over || this.room || (c.isAI && this.aiWait > 0)) return;
    this.aiWait = 0;
    this.aiPulse = 0;
    if (!c.undo()) {
      this.ui.say('还没有可以悔的棋');
      return;
    }
    play('unflag');
    const last = c.lastMove();
    this.aim = { x: last?.[0] ?? CENTER, y: last?.[1] ?? CENTER, active: false };
    this.reveal(this.aim.x, this.aim.y);
    this.updateThreatMood();
    this.keep();
    this.refresh();
    this.ui.say('悔了一步，重新落子吧');
  }

  doHint() {
    const c = this.core;
    if (!c.isAI || this.room || !this.canHumanAct()) return;
    const h = c.hint();
    if (!h) return;
    play('flag');
    this.aim = { x: h.x, y: h.y, active: true };
    this.reveal(h.x, h.y);
    const [px, py] = this.pixelOf(h.x, h.y);
    this.fx.burst(px, py, '#FFD670', 10, 110);
    this.ui.say(`胖胖建议下在第 ${h.y + 1} 行第 ${h.x + 1} 列，点落子即可放下`);
    this.refresh();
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

    if (code === 'KeyH' && (!this.core.isAI || this.room)) return false;
    if (!step && !['Space', 'Enter', 'KeyZ', 'KeyH'].includes(code)) return false;
    if (!down) return true;
    if (code === 'KeyZ') {
      this.doUndo();
      return true;
    }
    if (code === 'KeyH') {
      this.doHint();
      return true;
    }
    if (!this.canHumanAct()) return true;
    if (step) {
      this.aim.x = clamp(this.aim.x + step[0], 0, SIZE - 1);
      this.aim.y = clamp(this.aim.y + step[1], 0, SIZE - 1);
      this.aim.active = true;
      this.reveal(this.aim.x, this.aim.y);
      play('move');
      const v = this.core.at(this.aim.x, this.aim.y);
      const desc = v === EMPTY ? '空位' : v === PUNPUN ? '乳白胖胖' : '芝麻黑猫';
      this.ui.say(`第 ${this.aim.y + 1} 行第 ${this.aim.x + 1} 列，${desc}`);
      return true;
    }
    this.act('fire', true);
    return true;
  }

  bindTouch() {
    let downPt = null;
    this.cancelTouch = () => {
      downPt = null;
      this.hover = null;
    };
    this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());

    this.canvas.addEventListener('pointermove', (e) => {
      if (!this.ui.running()) return;
      if (downPt?.id === e.pointerId) {
        const dx = e.clientX - downPt.sx;
        const dy = e.clientY - downPt.sy;
        if (Math.hypot(dx, dy) > 6) downPt.drag = true;
        if (downPt.drag && this.scale !== FIT) {
          this.pan(downPt.left - dx / this.css, downPt.top - dy / this.css);
          this.hover = null;
          this.aim.active = false;
        }
        return;
      }
      if (e.pointerType !== 'mouse') return;
      const [px, py] = canvasPoint(this.canvas, e, VIEW_W, VIEW_H);
      this.hover = this.coordAt(px, py);
    });

    this.canvas.addEventListener('pointerleave', () => {
      this.hover = null;
    });

    this.canvas.addEventListener('pointerdown', (e) => {
      if (!this.ui.running() || e.button !== 0 || downPt) return;
      const [px, py] = canvasPoint(this.canvas, e, VIEW_W, VIEW_H);
      const cell = this.coordAt(px, py);
      if (!cell || (!this.canHumanAct() && this.scale === FIT)) return;
      downPt = { id: e.pointerId, ...cell, sx: e.clientX, sy: e.clientY, type: e.pointerType,
        left: this.panX, top: this.panY, mayPlace: this.canHumanAct() };
      try {
        this.canvas.setPointerCapture(e.pointerId);
      } catch (_) {}
    });

    this.canvas.addEventListener('pointerup', (e) => {
      if (!downPt || downPt.id !== e.pointerId) return;
      const q = downPt;
      downPt = null;
      if (q.drag || !q.mayPlace || !this.ui.running() || !this.canHumanAct()) return;
      if (Math.hypot(e.clientX - q.sx, e.clientY - q.sy) > 6) return;
      const [px, py] = canvasPoint(this.canvas, e, VIEW_W, VIEW_H);
      const cell = this.coordAt(px, py);
      if (!cell || cell.x !== q.x || cell.y !== q.y) return;

      if (q.type === 'mouse') {
        this.commitMove(cell.x, cell.y);
        return;
      }

      // 触屏两步防误触：点空位先移动猫爪准星，再点同一格确认落子
      if (this.core.at(cell.x, cell.y) !== EMPTY) {
        this.aim = { x: cell.x, y: cell.y, active: true };
        play('move');
        this.ui.say('这里已经有棋子了，点旁边的空位试试');
        return;
      }
      if (this.aim.active && this.aim.x === cell.x && this.aim.y === cell.y) {
        this.commitMove(cell.x, cell.y);
      } else {
        this.aim = { x: cell.x, y: cell.y, active: true };
        play('move');
        buzz(5);
        this.ui.say(`已瞄准第 ${cell.y + 1} 行第 ${cell.x + 1} 列，再点一次落子`);
      }
    });

    this.canvas.addEventListener('pointercancel', () => {
      downPt = null;
    });
  }

  updateThreatMood() {
    const c = this.core;
    this.threatened = c.isAI && !c.over && c.hasUrgentThreat(PUNPUN);
  }

  frame(dt, running) {
    this.clock += dt;
    if (this.aiPulse > 0) this.aiPulse = Math.max(0, this.aiPulse - dt);
    this.fx.tick(dt);
    for (const [k, t] of this.pops) {
      if (t + dt >= 0.24) this.pops.delete(k);
      else this.pops.set(k, t + dt);
    }

    if (running) {
      this.core.tick(dt);
      if (this.aiWait > 0 && !this.core.over) {
        this.aiWait -= dt;
        if (this.aiWait <= 0) {
          this.core.aiMove();
        }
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
      if (e.t === 'place') {
        if (e.who !== (this.room?.me ?? PUNPUN) && (this.room || c.isAI)) {
          this.aim = { x: e.x, y: e.y, active: false };
          this.reveal(e.x, e.y);
        }
        play('stone');
        buzz(8);
        this.pops.set(e.y * SIZE + e.x, 0);
        if (c.isAI && e.who === SESAME) {
          this.aiPulse = 1.9;
        }
        this.updateThreatMood();
        if (!c.over) this.keep();
      }
      if (e.t === 'win') {
        const humanWon = c.mode === 'duo' || e.winner === (this.room ? this.room.me : PUNPUN);
        play(humanWon ? 'win' : 'over');
        buzz(humanWon ? [20, 30, 45] : 30);
        this.fx.shake = 0.28;
        for (const [wx, wy] of e.winLine) {
          const [px, py] = this.pixelOf(wx, wy);
          this.fx.burst(px, py, ['#FFD670', '#FFA9A3', '#8FD9C6'], 9, 155);
        }
        const label = this.room ? (humanWon ? '你连成五子，赢了！' : '对方先连成五子') : e.winner === PUNPUN ? '乳白胖胖连成五子！' : c.mode === 'duo' ? '芝麻黑猫连成五子！' : '被对手连成五子啦！';
        this.fx.word('五子连珠！', VIEW_W / 2, BOARD_Y + 46, { size: 30, color: '#FFD670', life: 1.5 });
        this.ui.say(label);
        this.ending = 1.45;
      }
      if (e.t === 'draw') {
        play('level');
        this.fx.word('棋逢对手平局！', VIEW_W / 2, BOARD_Y + 46, { size: 26, color: '#9FE3D8', life: 1.5 });
        this.ui.say('棋盘坐满啦，平局收场');
        this.ending = 1.3;
      }
    }
  }

  refresh() {
    const c = this.core;
    const canUndo = !c.over && !(c.isAI && this.aiWait > 0) && (c.isAI ? c.moves.length >= (c.turn === SESAME ? 1 : 2) : c.moves.length >= 1);
    const canAct = this.canHumanAct();
    const aimReady = canAct && this.aim.active && c.at(this.aim.x, this.aim.y) === EMPTY;
    const flags = `${canUndo}/${canAct}/${aimReady}`;
    if (flags !== this.padFlags) {
      this.padFlags = flags;
      this.ui.pad('undo', { off: !canUndo });
      if (c.isAI) this.ui.pad('hint', { off: !canAct });
      this.ui.pad('fire', { off: !aimReady, on: aimReady });
    }

    const turnName = this.room
      ? c.over ? (c.draw ? '平局' : c.winner === this.room.me ? '你赢了' : '对方赢') : c.turn === this.room.me ? '你' : '对方'
      : c.over
      ? c.draw
        ? '平局'
        : c.winner === PUNPUN
          ? '胖胖胜'
          : '黑猫胜'
      : c.turn === PUNPUN
        ? '胖胖'
        : c.isAI
          ? '思考中'
          : '黑猫';
    this.ui.set('turn', turnName);
    this.ui.set('moves', `${c.moves.length} 手`);
    this.ui.set('time', clock(c.time));
    const b = store.best(`gomoku.${c.mode}`);
    this.ui.set('best', this.room ? `${this.room.wins[this.room.seat]} : ${this.room.wins[1 - this.room.seat]}` : b ? `${b} 手` : '还没有');
  }

  finish() {
    const c = this.core;
    if (this.room) {
      const won = c.winner === this.room.me;
      const { wins, seat } = this.room;
      this.done = {
        title: c.draw ? '坐满一棋盘，平分秋色！' : won ? '漂亮！这局你赢了！' : '这局对方先连成五只',
        win: won || c.draw,
        rows: [['比分（你 : 对方）', `${wins[seat]} : ${wins[1 - seat]}`], ['总手数', `${c.moves.length} 手`], ['对局用时', clock(c.time, true)]],
        stickers: this.old ? [] : earn({ add: { gomokuWins: won ? 1 : 0 } }),
      };
      this.overPaper();
      return;
    }
    store.del('gomoku.save');
    const won = (c.mode === 'duo' ? c.winner > 0 : c.winner === PUNPUN) ? 1 : 0;
    const beatHard = c.mode === 'punpun' && c.winner === PUNPUN ? 1 : 0;
    const winMoves = won ? c.movesOf(c.winner) : 0;
    const fresh = Boolean(won) && store.record(`gomoku.${c.mode}`, winMoves, true);
    const got = earn({ add: { gomokuWins: won, gomokuHard: beatHard } });

    const title = c.draw
      ? '坐满一棋盘，平分秋色！'
      : c.mode === 'duo'
        ? c.winner === PUNPUN
          ? '乳白胖胖五子连珠！'
          : '芝麻黑猫五子连珠！'
        : won
          ? '漂亮！五只胖胖排排坐！'
          : '喵呜，被抢先连成五只啦';

    this.ui.result({
      title,
      record: fresh,
      win: Boolean(won || c.draw),
      rows: [
        ['胜方手数', c.draw ? '平局' : `${c.movesOf(c.winner)} 手`],
        ['总手数', `${c.moves.length} 手`],
        ['对局用时', clock(c.time, true)],
        c.isAI ? ['支招 / 悔棋', `${c.hints} / ${c.undos} 次`] : ['悔棋', `${c.undos} 次`],
      ],
      stickers: got,
      again: () => this.start(c.mode),
    });
  }

  stoneSprite(who, mood) {
    const key = `st:${who}:${mood}:${isDark() ? 'd' : 'l'}`;
    if (!this.cache.has(key)) {
      const coat = who === PUNPUN ? 'punpun' : 'sesame';
      this.cache.set(
        key,
        sprite(36, 36, Math.max(1, this.k * this.scale), (g) => {
          // 棋子投影
          g.beginPath();
          g.arc(1, 2.2, 13.6, 0, Math.PI * 2);
          g.fillStyle = 'rgba(15,12,8,.28)';
          g.fill();

          // 温润玉石底托让黑白双猫在日夜棋盘上都泾渭分明
          g.beginPath();
          g.arc(0, 0.5, 13.6, 0, Math.PI * 2);
          g.fillStyle = who === PUNPUN ? '#FFFDF6' : '#322E40';
          g.fill();
          g.strokeStyle = who === PUNPUN ? '#523722' : isDark() ? '#C9C1D8' : '#1B1726';
          g.lineWidth = 2;
          g.stroke();

          // 圆滚滚猫头团子
          g.save();
          g.translate(0, 1.2);
          drawHead(g, 11.2, coat, mood);
          g.restore();
        }),
      );
    }
    return this.cache.get(key);
  }

  paintBg() {
    const dark = isDark();
    // 缓存整张木纹与网格，拖动时只改变取景位置。
    this.bg = sprite(SIDE, SIDE, this.k * this.scale, (g) => {
      g.translate(-SIDE / 2, -SIDE / 2);
      const wood = g.createLinearGradient(0, 0, SIDE, SIDE);
      wood.addColorStop(0, dark ? '#3e2f21' : '#ECC68E');
      wood.addColorStop(0.5, dark ? '#35271b' : '#E2B679');
      wood.addColorStop(1, dark ? '#2c2016' : '#D1A061');
      g.fillStyle = wood;
      g.fillRect(0, 0, SIDE, SIDE);

      // 细腻木纹
      g.strokeStyle = dark ? 'rgba(15,10,6,.26)' : 'rgba(130,78,30,.12)';
      g.lineWidth = 2;
      for (let i = 0; i * 26 < SIDE; i++) {
        const y = 14 + i * 26;
        g.beginPath();
        g.moveTo(0, y);
        g.quadraticCurveTo(SIDE / 2, y + (i % 2 ? 6 : -6), SIDE, y);
        g.stroke();
      }

      g.translate(BOARD_PAD, BOARD_PAD);
      const lineCol = dark ? 'rgba(238,220,190,.42)' : 'rgba(48,32,16,.68)';
      g.strokeStyle = lineCol;
      g.lineWidth = Math.max(1.4, 1 / (this.k * this.scale));
      g.beginPath();
      for (let i = 0; i < SIZE; i++) {
        const p = i * CELL;
        g.moveTo(p, 0);
        g.lineTo(p, SPAN);
        g.moveTo(0, p);
        g.lineTo(SPAN, p);
      }
      g.stroke();

      // 外围加粗框线更有传统棋盘质感
      g.strokeStyle = dark ? 'rgba(245,228,198,.62)' : 'rgba(48,32,16,.88)';
      g.lineWidth = 2.2;
      g.strokeRect(0, 0, SPAN, SPAN);

      g.fillStyle = dark ? '#EAD4AE' : '#3A2613';
      for (const [sx, sy] of STAR_POINTS) {
        g.beginPath();
        g.arc(sx * CELL, sy * CELL, 3.8, 0, Math.PI * 2);
        g.fill();
      }
    });
  }

  drawBanner(g) {
    const c = this.core;
    const dark = isDark();
    const edge = dark ? '#080d0b' : INK;
    const cardBg = dark ? '#202b27' : '#FFFDF7';

    // 顶部对战横幅卡片
    rr(g, BOARD_X, 10, BOARD_W, 62, 13);
    g.fillStyle = cardBg;
    g.fill();
    g.strokeStyle = edge;
    g.lineWidth = 2.6;
    g.stroke();

    // 左侧：先手乳白胖胖
    const p1Turn = !c.over && c.turn === PUNPUN;
    const p1Mood = c.over ? (c.winner === PUNPUN ? 'happy' : c.draw ? 'open' : 'shock') : p1Turn ? 'open' : 'sleep';
    if (p1Turn) {
      rr(g, BOARD_X + 6, 16, 126, 50, 10);
      g.fillStyle = dark ? 'rgba(255,214,112,.14)' : '#FFF3CC';
      g.fill();
    }
    g.save();
    g.translate(BOARD_X + 32, 43);
    drawHead(g, 16, 'punpun', p1Mood);
    g.restore();
    text(g, this.room ? (this.room.me === PUNPUN ? '你' : '对方') : '乳白胖胖', BOARD_X + 86, 33, 13, dark ? '#EFE8D8' : INK, { weight: 800 });
    text(g, `${c.movesOf(PUNPUN)} 子`, BOARD_X + 86, 51, 11.5, dark ? '#98a69e' : '#6a7266', { weight: 700 });

    // 右侧：对手猫头像（随战局实时变换表情！）
    const p2Turn = !c.over && c.turn === SESAME;
    const oppCoat = MODES[c.mode].coat || 'sesame';
    const oppName = this.room ? (this.room.me === SESAME ? '你' : '对方') : { milk: '小奶猫', blue: '蓝猫棋友', punpun: '黑猫宗师', duo: '芝麻黑猫' }[c.mode];
    const p2Mood = c.over
      ? c.winner === SESAME
        ? 'happy'
        : c.draw
          ? 'open'
          : 'shock'
      : this.threatened
        ? 'shock'
        : p2Turn
          ? 'open'
          : this.clock % 4.5 < 0.18
            ? 'sleep'
            : 'open';

    if (p2Turn) {
      rr(g, BOARD_X + BOARD_W - 132, 16, 126, 50, 10);
      g.fillStyle = dark ? 'rgba(143,217,198,.14)' : '#E7F6F0';
      g.fill();
    }
    g.save();
    g.translate(BOARD_X + BOARD_W - 32, 43);
    drawHead(g, 16, oppCoat, p2Mood);
    g.restore();
    text(g, oppName, BOARD_X + BOARD_W - 86, 33, 13, dark ? '#EFE8D8' : INK, { weight: 800 });
    text(g, `${c.movesOf(SESAME)} 子`, BOARD_X + BOARD_W - 86, 51, 11.5, dark ? '#98a69e' : '#6a7266', { weight: 700 });

    // 中间回合状态胶囊
    const badge = this.room
      ? !this.room.up ? '正在重连…' : c.over ? (c.draw ? '握手言和' : c.winner === this.room.me ? '你赢了！' : '对方赢了') : !this.room.other ? '对方掉线了' : c.turn === this.room.me ? '轮到你落子' : '等对方落子'
      : c.over
      ? c.draw
        ? '握手言和'
        : c.winner === PUNPUN
          ? '胖胖获胜！'
          : `${oppName}胜！`
      : p1Turn
        ? c.isAI
          ? '轮到你落子'
          : '胖胖落子'
        : c.isAI
          ? '思考中…'
          : '黑猫落子';

    rr(g, VIEW_W / 2 - 54, 25, 108, 32, 16);
    g.fillStyle = c.over ? '#FFD670' : p1Turn ? (dark ? '#2d3f38' : '#F4E6C8') : dark ? '#2f3848' : '#E3EAF4';
    g.fill();
    g.strokeStyle = edge;
    g.lineWidth = 2;
    g.stroke();
    text(g, badge, VIEW_W / 2, 41, 13, c.over ? INK : dark ? '#F3EDE0' : INK, { weight: 900 });
  }

  draw() {
    if (!this.k) return;
    if (!this.bg) this.paintBg();
    const g = this.canvas.getContext('2d');
    const c = this.core;
    const dark = isDark();

    const scale = this.scale;
    g.setTransform(this.k, 0, 0, this.k, 0, 0);
    g.fillStyle = dark ? '#161f1c' : '#F6EFE0';
    g.fillRect(0, 0, VIEW_W, VIEW_H);

    const [sx, sy] = this.fx.offset(this.ui.calm);
    g.setTransform(this.k, 0, 0, this.k, sx * this.k, sy * this.k);

    this.drawBanner(g);
    rr(g, BOARD_X + 2, BOARD_Y + 4, BOARD_W, BOARD_W, 14);
    g.fillStyle = dark ? 'rgba(0,0,0,.45)' : 'rgba(30,42,36,.22)';
    g.fill();
    g.save();
    rr(g, BOARD_X, BOARD_Y, BOARD_W, BOARD_W, 14);
    g.clip();
    g.drawImage(this.bg, BOARD_X - this.panX, BOARD_Y - this.panY, SIDE * scale, SIDE * scale);

    const winSet = new Set(c.winLine.map(([x, y]) => y * SIZE + x));

    // 1. 获胜五子连线金光带
    if (c.winLine.length >= 2) {
      const [x0, y0] = this.pixelOf(...c.winLine[0]);
      const [x1, y1] = this.pixelOf(...c.winLine[c.winLine.length - 1]);
      g.save();
      g.beginPath();
      g.moveTo(x0, y0);
      g.lineTo(x1, y1);
      g.lineCap = 'round';
      g.strokeStyle = 'rgba(255,214,112,.55)';
      g.lineWidth = 18 * scale;
      g.stroke();
      g.strokeStyle = '#FFD670';
      g.lineWidth = 6 * scale;
      g.stroke();
      g.restore();
    }

    // 2. 支一招推荐点位闪烁鱼光环
    if (c.isAI && c.lastHint && !c.over && c.at(c.lastHint.x, c.lastHint.y) === EMPTY) {
      const [hx, hy] = this.pixelOf(c.lastHint.x, c.lastHint.y);
      const pulse = this.ui.calm ? 1 : 0.88 + Math.sin(this.clock * 6) * 0.14;
      g.save();
      g.translate(hx, hy);
      g.scale(pulse * scale, pulse * scale);
      g.beginPath();
      g.arc(0, 0, 15, 0, Math.PI * 2);
      g.fillStyle = dark ? 'rgba(143,217,198,.26)' : 'rgba(110,196,183,.32)';
      g.fill();
      g.strokeStyle = '#2A9D8F';
      g.lineWidth = 2.6;
      g.setLineDash([4, 3]);
      g.stroke();
      g.restore();
    }

    // 3. 桌面鼠标悬停半透明猫团子预览
    if (this.hover && !this.demo && this.canHumanAct() && c.at(this.hover.x, this.hover.y) === EMPTY) {
      const [hx, hy] = this.pixelOf(this.hover.x, this.hover.y);
      g.save();
      g.globalAlpha = 0.48;
      g.translate(hx, hy);
      g.scale(scale, scale);
      g.drawImage(this.stoneSprite(c.turn, 'open'), -18, -18, 36, 36);
      g.restore();
    }

    // 4. 棋盘上已落下的所有圆滚滚猫团子
    const last = c.lastMove();
    for (let y = 0; y < SIZE; y++) {
      for (let x = 0; x < SIZE; x++) {
        const idx = y * SIZE + x;
        const who = c.board[idx];
        if (!who) continue;
        const [px, py] = this.pixelOf(x, y);
        const isWin = winSet.has(idx);
        const mood = isWin ? 'happy' : c.over && c.winner && c.winner !== who ? 'shock' : 'open';
        const popT = this.pops.get(idx);
        const pop = popT !== undefined && !this.ui.calm ? 0.72 + Math.sin(Math.min(1, popT / 0.24) * Math.PI * 0.75) * 0.36 : 1;

        g.save();
        g.translate(px, py);
        g.scale(scale * pop, scale * pop);

        if (isWin) {
          g.beginPath();
          g.arc(0, 0.5, 16.5, 0, Math.PI * 2);
          g.fillStyle = 'rgba(255,214,112,.45)';
          g.fill();
          g.strokeStyle = '#FFD670';
          g.lineWidth = 2.8;
          g.stroke();
        }

        g.drawImage(this.stoneSprite(who, mood), -18, -18, 36, 36);

        // 最新一手高亮呼吸光环 + 小红领结圆点标记（AI 刚落子时附带醒目扩散波纹）
        if (last && last[0] === x && last[1] === y && !isWin) {
          const isAiLatest = c.isAI && who === SESAME;
          const ringPulse = this.ui.calm ? 0 : Math.sin(this.clock * 7.5) * 1.4;
          if (isAiLatest && this.aiPulse > 0 && !this.ui.calm) {
            const p = 1 - this.aiPulse / 1.9;
            const wave = (p * 2.4) % 1;
            g.beginPath();
            g.arc(0, 0.5, 14.5 + wave * 11, 0, Math.PI * 2);
            g.strokeStyle = `rgba(255,107,107,${(1 - wave) * 0.72})`;
            g.lineWidth = 2.6;
            g.stroke();
          }
          g.beginPath();
          g.arc(0, 0.5, 15.2 + ringPulse, 0, Math.PI * 2);
          g.strokeStyle = isAiLatest ? '#FF6B6B' : '#FFD670';
          g.lineWidth = 2.4;
          g.stroke();

          g.beginPath();
          g.arc(10.5, -10.5, 4.4, 0, Math.PI * 2);
          g.fillStyle = '#FF6B6B';
          g.fill();
          g.strokeStyle = '#FFFDF7';
          g.lineWidth = 1.6;
          g.stroke();
        }
        g.restore();
      }
    }

    // 5. 触屏 / 键盘金色猫爪瞄准准星（防误触核心交互反馈）
    if (!this.demo && this.aim.active && this.canHumanAct()) {
      const [ax, ay] = this.pixelOf(this.aim.x, this.aim.y);
      const empty = c.at(this.aim.x, this.aim.y) === EMPTY;
      const breath = this.ui.calm ? 0 : Math.sin(this.clock * 7) * 1.5;
      g.save();
      g.translate(ax, ay);
      g.scale(scale, scale);
      if (empty) {
        g.globalAlpha = 0.38;
        g.drawImage(this.stoneSprite(c.turn, 'open'), -18, -18, 36, 36);
        g.globalAlpha = 1;
        drawPaw(g, 13, dark ? 'rgba(255,214,112,.78)' : 'rgba(215,130,35,.72)');
      }
      const b = 15 + breath;
      const len = 5.5;
      g.strokeStyle = INK;
      g.lineWidth = 4.2;
      g.lineCap = 'round';
      this.aimCorners(g, b, len);
      g.strokeStyle = empty ? '#FFD670' : '#FF8A80';
      g.lineWidth = 2.2;
      this.aimCorners(g, b, len);
      g.restore();
    }

    this.fx.draw(g, BOARD_X + 10, BOARD_X + BOARD_W - 10);
    g.restore();
    rr(g, BOARD_X, BOARD_Y, BOARD_W, BOARD_W, 14);
    g.strokeStyle = dark ? '#080d0b' : INK;
    g.lineWidth = 3;
    g.stroke();
  }

  aimCorners(g, b, len) {
    g.beginPath();
    for (const sx of [-1, 1]) {
      for (const sy of [-1, 1]) {
        g.moveTo(sx * b, sy * (b - len));
        g.lineTo(sx * b, sy * b);
        g.lineTo(sx * (b - len), sy * b);
      }
    }
    g.stroke();
  }
}
