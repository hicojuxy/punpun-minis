// 首页和各款小游戏的外壳：换页、暂停、按钮、弹出的纸、主循环
import { play, toggleMute, muted } from './audio.js';
import { store } from './store.js';
import { applyTheme, isDark, toggleTheme } from './theme.js';
import { scrollAnchor, scrollOffset } from './touch.js';
import { clock } from './util.js';
import { drawPoster, drawThumb, moodURL, renderBook } from './home.js';
import { BlocksGame } from './blocks.js';
import { SliceGame } from './slice.js';
import { MinesGame } from './mines.js';
import { SnakeGame } from './snake.js';
import { Merge2048Game } from './merge2048.js';
import { BrickGame } from './brick.js';
import { SokobanGame } from './sokoban.js';
import { WhackGame } from './whack.js';
import { BubbleGame } from './bubble.js';
import { JumpGame } from './jump.js';
import { MatchGame } from './match.js';
import { PinballGame } from './pinball.js';
import { GomokuGame } from './gomoku.js';
import { PunshaGame } from './punsha.js';
import { RushGame } from './rush.js';
import { SoliGame } from './soli.js';
import { VigilGame } from './vigil.js';

const $ = (id) => document.getElementById(id);
const SITE = { label: '返回主页', href: 'https://punpunmaau.com/' };
const GAMES = {
  blocks: { name: '俄罗斯胖胖块', make: BlocksGame, best: () => store.best('blocks.classic') && `经典最高 ${store.best('blocks.classic')} 分` },
  slice: { name: '胖胖切西瓜', make: SliceGame, best: () => store.best('slice.classic') && `经典最高 ${store.best('slice.classic')} 分` },
  mines: { name: '胖胖扫雷', make: MinesGame, best: () => store.best('mines.small') && `小窝最快 ${clock(store.best('mines.small'), true)}` },
  merge: { name: '合成大胖胖', url: 'https://merge.punpunmaau.com/' },
  run: { name: '跑酷大胖胖', url: 'https://arcade.punpunmaau.com/?mode=run' },
  flap: { name: '飞天大胖胖', url: 'https://arcade.punpunmaau.com/?mode=flap' },
  snake: { name: '贪吃长胖胖', make: SnakeGame, best: () => store.best('snake.classic') && `经典最高 ${store.best('snake.classic')} 分` },
  merge2048: { name: '2048 揣手胖', make: Merge2048Game, best: () => store.best('merge2048.classic') && `经典最高 ${store.best('merge2048.classic')} 分` },
  brick: { name: '胖胖打砖块', make: BrickGame, best: () => store.best('brick.classic') && `拆家最高 ${store.best('brick.classic')} 分` },
  sokoban: { name: '胖胖推纸箱', make: SokobanGame, best: () => store.best('sokoban.tour') && `已推完 ${store.best('sokoban.tour')} 关` },
  whack: { name: '纸箱拍胖胖', make: WhackGame, best: () => store.best('whack.classic') && `一分钟 ${store.best('whack.classic')} 分` },
  bubble: { name: '胖胖泡泡龙', make: BubbleGame, best: () => store.best('bubble.classic') && `清顶最高 ${store.best('bubble.classic')} 分` },
  jump: { name: '胖胖跳猫爬架', make: JumpGame, best: () => store.best('jump.classic') && `最高跳到 ${store.best('jump.classic')} 米` },
  match: { name: '胖胖消消乐', make: MatchGame, best: () => (store.best('match.moves') || store.best('match.timed')) && `最高 ${Math.max(store.best('match.moves'), store.best('match.timed'))} 分` },
  pinball: { name: '胖胖弹珠台', make: PinballGame, best: () => store.best('pinball.classic') && `街机最高 ${store.best('pinball.classic')} 分` },
  gomoku: { name: '胖胖五子棋', make: GomokuGame, best: () => { const b = [store.best('gomoku.punpun'), store.best('gomoku.blue'), store.best('gomoku.milk')].filter(Boolean); return b.length ? `最快 ${Math.min(...b)} 手胜` : ''; } },
  punsha: { name: '胖胖杀', make: PunshaGame, best: () => store.best('punsha') && `赢过 ${store.best('punsha')} 局` },
  rush: { name: '胖胖争上游', make: RushGame, best: () => store.best('rush.hard') && `老猫桌连赢 ${store.best('rush.hard')} 局` },
  soli: { name: '胖胖接龙', make: SoliGame, best: () => store.best('soli.one') && `翻一张最快 ${clock(store.best('soli.one'))}` },
  vigil: { name: '胖胖守夜', make: VigilGame, best: () => store.best('vigil.night') && `最高 ${store.best('vigil.night')} 分` },
};

const P = {
  back: '<path d="M15 5l-7 7 7 7"/>',
  pause: '<path d="M8 5v14M16 5v14"/>',
  sound: '<path d="M4 10v4h4l5 4V6L8 10zM16.5 9a4 4 0 010 6M19 6.5a8 8 0 010 11"/>',
  mute: '<path d="M4 10v4h4l5 4V6L8 10zM17 10l4 4M21 10l-4 4"/>',
  moon: '<path d="M20 14.5A8.5 8.5 0 019.5 4a8.5 8.5 0 1010.5 10.5z"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2.5M12 19.5V22M4.9 4.9l1.8 1.8M17.3 17.3l1.8 1.8M2 12h2.5M19.5 12H22M4.9 19.1l1.8-1.8M17.3 6.7l1.8-1.8"/>',
  left: '<path d="M19 12H5M11 6l-6 6 6 6"/>',
  right: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  up: '<path d="M12 19V5M6 11l6-6 6 6"/>',
  down: '<path d="M12 5v14M6 13l6 6 6-6"/>',
  drop: '<path d="M12 3v11M6 9l6 6 6-6M5 20h14"/>',
  turn: '<path d="M19 12a7 7 0 11-2.2-5.1M19 3v5h-5"/>',
  swap: '<path d="M4 9h14M14 5l4 4-4 4M20 15H6M10 11l-4 4 4 4"/>',
  sit: '<path d="M4 20h16M6 16c0-5 2-9 6-9s6 4 6 9zM9 4v2M15 4v2"/>',
  open: '<path d="M4 8c5-3 11 3 16 0v10c-5 3-11-3-16 0zM15 8.6V3l5 2"/>',
  fish: '<path d="M15 12c-2 4-9 5-12 0 3-5 10-4 12 0zM15 12l5-4v8zM7 11.5h.01"/>',
  nose: '<path d="M8 8c2-1.5 6-1.5 8 0 0 3-2 4.5-4 4.5S8 11 8 8zM12 12.5V15M7 15c1 3 4 3 5 0 1 3 4 3 5 0"/>',
  minus: '<path d="M5 12h14"/>',
  plus: '<path d="M5 12h14M12 5v14"/>',
  heart: '<path d="M12 20C5 15 3 11.5 4.5 8 6 5 10 5 12 8.5 14 5 18 5 19.5 8 21 11.5 19 15 12 20z"/>',
  undo: '<path d="M9 7L4 12l5 5M4 12h11a4.5 4.5 0 010 9h-3"/>',
  retry: '<path d="M4 12a8 8 0 102.3-5.6L4 8.5M4 4v4.5h4.5"/>',
  fire: '<circle cx="12" cy="12" r="7.5"/><circle cx="12" cy="12" r="2.5"/>',
  hint: '<path d="M9 18h6M10 21h4M12 3a6 6 0 00-3.5 10.9c.7.6 1.2 1.4 1.3 2.1h4.4c.1-.7.6-1.5 1.3-2.1A6 6 0 0012 3z"/>',
  paw: '<circle cx="6.8" cy="9.2" r="1.6"/><circle cx="10.2" cy="6.6" r="1.6"/><circle cx="13.8" cy="6.6" r="1.6"/><circle cx="17.2" cy="9.2" r="1.6"/><path d="M8 15.5c0-2.4 1.8-3.8 4-3.8s4 1.4 4 3.8c0 1.7-1.5 2.8-4 2.8s-4-1.1-4-2.8z"/>',
};
const icon = (n, cls = '') => `<svg class="i ${cls}" viewBox="0 0 24 24" aria-hidden="true">${P[n]}</svg>`;
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

let id = null; // 现在是哪个游戏
let game = null;
let state = 'menu'; // menu 选玩法 | play 在玩 | pause 暂停 | end 结束
let hudAt = {};
let raf = 0;
let last = 0;

const calmQuery = window.matchMedia?.('(prefers-reduced-motion: reduce)');

// 游戏通过它和页面打交道
const ui = {
  running: () => state === 'play',
  get calm() {
    return !!calmQuery?.matches;
  },
  hud(list) {
    $('hud').innerHTML = list.map(([k, label]) => `<div><dt>${label}</dt><dd data-k="${k}"></dd></div>`).join('');
    hudAt = {};
  },
  set(k, v) {
    if (hudAt[k] === v) return;
    const el = $('hud').querySelector(`[data-k="${k}"]`);
    if (!el) return;
    hudAt[k] = v;
    el.textContent = v;
  },
  hearts(k, n, of) {
    if (hudAt[k] === n) return;
    const el = $('hud').querySelector(`[data-k="${k}"]`);
    if (!el) return;
    hudAt[k] = n;
    el.innerHTML = Array.from({ length: of }, (_, i) => icon('heart', i < n ? '' : 'lost')).join('');
    el.setAttribute('aria-label', `${n} 颗`);
  },
  pads(list) {
    $('pads').innerHTML = list.map((p) => `<button type="button" data-pad="${p.id}" class="${p.main ? 'main' : ''}">${icon(p.icon)}<span>${p.label}</span></button>`).join('');
  },
  pad(pid, { label, icon: ic, on, off }) {
    const b = $('pads').querySelector(`[data-pad="${pid}"]`);
    if (!b) return;
    if (label) b.querySelector('span').textContent = label;
    if (ic) b.querySelector('svg').outerHTML = icon(ic);
    if (on !== undefined) {
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', String(on));
    }
    if (off !== undefined) b.disabled = off;
  },
  boardCenter() {
    const st = $('stage');
    return [
      scrollAnchor(st.scrollWidth, st.clientWidth, st.scrollLeft),
      scrollAnchor(st.scrollHeight, st.clientHeight, st.scrollTop),
    ];
  },
  scrolls(on, anchor) {
    const st = $('stage');
    st.classList.toggle('scrolls', on);
    st.scrollLeft = on && anchor ? scrollOffset(st.scrollWidth, st.clientWidth, anchor[0]) : 0;
    st.scrollTop = on && anchor ? scrollOffset(st.scrollHeight, st.clientHeight, anchor[1]) : 0;
  },
  // 键盘光标走到看不见的地方时，把它滑进来
  reveal(x, y, s) {
    const st = $('stage');
    if (!st.classList.contains('scrolls')) return;
    if (x < st.scrollLeft + s) st.scrollLeft = x - s;
    if (x + s * 2 > st.scrollLeft + st.clientWidth) st.scrollLeft = x + s * 2 - st.clientWidth;
    if (y < st.scrollTop + s) st.scrollTop = y - s;
    if (y + s * 2 > st.scrollTop + st.clientHeight) st.scrollTop = y + s * 2 - st.clientHeight;
  },
  say(t) {
    $('live').textContent = t;
  },
  // 游戏自己摆一张纸，比如联机时等人
  paper(html, acts, cls) {
    state = 'menu';
    sheet(html, acts, cls);
  },
  enter: (fn) => begin(fn),
  menu: () => menu(),
  result(r) {
    state = 'end';
    if (r.stickers.length) play('sticker');
    sheet(
      `<img class="face" alt="" src="${moodURL(r.win || r.record ? 'happy' : id === 'mines' ? 'angry' : 'open')}">
       <h2 id="sheetTitle">${esc(r.title)}</h2>
       ${r.record ? '<p class="record">新纪录</p>' : ''}
       <dl class="rows">${r.rows.map(([a, b]) => `<div><dt>${esc(a)}</dt><dd>${esc(b)}</dd></div>`).join('')}</dl>
       ${r.stickers.length ? `<p class="won">拿到贴纸：<b>${r.stickers.map((s) => esc(s.name)).join('、')}</b></p>` : ''}${r.note ? `<p class="lead">${esc(r.note)}</p>` : ''}`,
      r.acts ? [...r.acts, { label: '换个游戏', href: '#home' }, SITE] : [
        { label: '再来一局', go: true, fn: () => begin(r.again) },
        { label: '换个玩法', fn: menu },
        { label: '换个游戏', href: '#home' },
        SITE,
      ],
      'done',
    );
  },
};

function sheet(html, acts, cls = '') {
  resetInput();
  $('pads').inert = true;
  const el = $('panel').firstElementChild;
  el.className = `sheet ${cls}`;
  el.innerHTML = `${html}<div class="acts">${acts.map((a, i) => (a.href ? `<a href="${a.href}">${a.label}</a>` : `<button type="button" data-act="${i}" class="${a.go ? 'go' : ''} ${a.mode ? 'mode' : ''}">${a.html || esc(a.label)}</button>`)).join('')}</div>`;
  const tail = el.querySelector('details');
  if (tail) el.append(tail);
  el.querySelectorAll('[data-act]').forEach((b) => {
    b.onclick = () => {
      play('click');
      acts[b.dataset.act].fn();
    };
  });
  $('panel').hidden = false;
  $('game').classList.add('covered');
  $('pauseBtn').disabled = state !== 'pause';
  $('panel').scrollTop = 0;
  el.focus({ preventScroll: true });
}

const helpHTML = (list, open) => `<details ${open ? 'open' : ''}><summary>怎么玩</summary><dl>${list.map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join('')}</dl></details>`;

function menu() {
  state = 'menu';
  const t = game.intro;
  const acts = t.modes.map((m) => ({
    mode: true,
    html: `<span><b>${m.name}</b><small>${m.desc}</small></span>${m.best ? `<em>最好<br>${m.best}</em>` : ''}`,
    fn: m.open || (() => begin(() => game.start(m.id))),
  }));
  if (t.resume) acts.unshift({ label: t.resume.label, go: true, fn: () => begin(t.resume.go) });
  acts.push(SITE);
  const known = store.get(`seen.${id}`, false);
  sheet(`<h2 id="sheetTitle">${t.title}</h2><p class="lead">${t.lead}</p>${helpHTML(t.help, !known)}`, acts);
}

function begin(fn) {
  store.set(`seen.${id}`, true);
  uncover();
  state = 'play';
  fn();
  layout();
  startLoop();
  $('stage').firstElementChild?.focus({ preventScroll: true });
}

// auto：不是玩家按的，是切走窗口、转屏这类。联机时对面还等着，不自动停
function pause(auto) {
  if (state !== 'play' || game.ending > 0 || (auto && game.live)) return;
  state = 'pause';
  game.pause();
  sheet(`<h2 id="sheetTitle">先歇一会儿</h2>${helpHTML(game.intro.help, false)}`, [
    { label: '接着玩', go: true, fn: resume },
    ...(game.pauseActs || [
      { label: '重新开始', fn: () => begin(() => game.start(game.level || game.core?.mode || game.mode)) },
      { label: '换个玩法', fn: menu },
    ]),
    { label: '换个游戏', href: '#home' },
    SITE,
  ]);
}

function uncover() {
  $('panel').hidden = true;
  $('game').classList.remove('covered');
  $('pads').inert = false;
  $('pauseBtn').disabled = false;
}

function resume() {
  state = 'play';
  uncover();
  startLoop();
}

function layout() {
  if (!game) return;
  const st = $('stage');
  // 边框 3 加影子 5
  const w = (st.clientWidth || innerWidth - 20) - 12;
  const h = (st.clientHeight || innerHeight - 200) - 12;
  game.layout(Math.max(100, w), Math.max(100, h), Math.min(window.devicePixelRatio || 1, 2));
  if (state !== 'play') game.draw();
}

// 菜单、暂停和结算界面只需要一张静止的底图。
function startLoop() {
  cancelAnimationFrame(raf);
  last = 0;
  raf = requestAnimationFrame(loop);
}

function loop(now) {
  if (!game || state !== 'play') return;
  raf = requestAnimationFrame(loop);
  const dt = last ? Math.min(0.05, (now - last) / 1000) : 0;
  last = now;
  game.frame(dt, state === 'play' && !(game.ending > 0));
}

function leave() {
  cancelAnimationFrame(raf);
  resetInput();
  if (game && (state === 'play' || state === 'pause')) game.keep();
  game?.quit?.();
  game = null;
  $('onlineStage').querySelector('iframe')?.remove();
  $('online').hidden = true;
  $('stage').innerHTML = '';
  $('panel').hidden = true;
}

// 联网游戏各自管理暂停、声音和存档。进入时才加载，离开时释放画面与声音。
function loadOnline() {
  const G = GAMES[id];
  const stage = $('onlineStage');
  if (!G?.url || stage.querySelector('iframe')) return;
  const status = $('onlineStatus');
  status.hidden = false;
  if (!navigator.onLine) {
    status.textContent = '这款游戏需要联网，连接后会自动打开。';
    return;
  }
  status.textContent = `正在加载${G.name}…`;
  const frame = document.createElement('iframe');
  frame.title = G.name;
  frame.allowFullscreen = true;
  frame.src = G.url;
  frame.onload = () => {
    if (!frame.isConnected) return;
    status.hidden = true;
    frame.focus();
  };
  stage.append(frame);
}
window.addEventListener('online', loadOnline);

let homeScroll = 0;
function open(next) {
  if (!id) homeScroll = window.scrollY;
  leave();
  id = next;
  const G = GAMES[id];
  document.title = `${G.name} · 胖胖小游戏`;
  document.body.classList.add('playing');
  $('home').hidden = true;
  $('game').hidden = !!G.url;
  state = 'menu';
  if (G.url) {
    $('onlineName').textContent = G.name;
    $('standalone').href = G.url;
    $('online').hidden = false;
    loadOnline();
    return;
  }
  $('game').dataset.id = id;
  $('gameName').textContent = G.name;
  const canvas = document.createElement('canvas');
  canvas.tabIndex = -1;
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', `${G.name}的画面`);
  $('stage').append(canvas);
  $('stage').className = id === 'mines' ? 'pan' : '';
  game = new G.make({ canvas, ui });
  ui.hud(game.hud());
  ui.pads(game.pads);
  // 先填上数字再量地方，不然信息栏会比实际矮
  game.refresh();
  layout();
  menu();
}

// 卡片顺序和介绍取自 HTML，按链接匹配封面与本机纪录。
function drawCards() {
  for (const card of $('games').querySelectorAll('a')) {
    const key = card.hash.slice(1);
    drawThumb(card.querySelector('canvas'), key);
    const best = GAMES[key].best?.();
    card.querySelector('strong')?.remove();
    if (best) {
      const record = document.createElement('strong');
      record.textContent = best;
      card.querySelector('div').append(record);
    }
  }
}

function home() {
  const previous = id;
  leave();
  id = null;
  document.title = '胖胖小游戏';
  document.body.classList.remove('playing');
  $('game').hidden = true;
  $('home').hidden = false;
  drawCards();
  renderBook($('book'), $('bookCount'));
  drawPoster($('poster'));
  if (previous) {
    window.scrollTo(0, homeScroll);
    $('games').querySelector(`a[href="#${previous}"]`)?.focus({ preventScroll: true });
  }
}

function route() {
  // 五子棋的邀请链接在后面带着房间号：#gomoku/123456
  const [h, extra] = (location.hash.slice(1) || document.body.dataset.start || '').split('/');
  if (Object.prototype.hasOwnProperty.call(GAMES, h)) {
    if (h !== id) open(h);
    if (extra) game?.invite?.(extra);
  } else home();
}

function syncSound() {
  document.querySelectorAll('.js-sound').forEach((b) => {
    b.innerHTML = icon(muted ? 'mute' : 'sound');
    b.setAttribute('aria-pressed', String(!muted));
  });
}

function syncTheme() {
  const dark = isDark();
  document.querySelectorAll('.js-theme').forEach((b) => {
    b.innerHTML = icon(dark ? 'sun' : 'moon');
    b.setAttribute('aria-pressed', String(dark));
    b.setAttribute('aria-label', dark ? '切回日间模式' : '开启黑夜模式');
    b.title = dark ? '切回日间模式' : '开启黑夜护眼模式';
  });
}

// ---------- 接线 ----------
applyTheme();
$('back').innerHTML = icon('back');
$('pauseBtn').innerHTML = icon('pause');
$('pauseBtn').onclick = () => {
  play('click');
  if (state === 'pause') resume();
  else pause();
  $('pauseBtn').blur();
};
document.querySelectorAll('.js-theme').forEach((b) => {
  b.onclick = () => {
    play('click');
    toggleTheme();
    syncTheme();
    if (game) {
      game.bg = null;
      game.cache?.clear();
      game.dirty = true;
      game.draw();
      b.blur();
    } else {
      drawPoster($('poster'));
      drawCards();
    }
  };
});
document.querySelectorAll('.js-sound').forEach((b) => {
  b.onclick = () => {
    toggleMute();
    syncSound();
    // 别把焦点留在这儿，不然空格会一直按到它
    if (game) b.blur();
  };
});
syncTheme();
syncSound();

const pads = $('pads');
const padOf = (e) => e.target.closest?.('[data-pad]');
const downPads = new Map();
pads.addEventListener('pointerdown', (e) => {
  const b = padOf(e);
  if (!b || b.disabled || state !== 'play') return;
  if (e.button !== 0) return;
  e.preventDefault();
  try { b.setPointerCapture(e.pointerId); } catch (_) {}
  pressPad(e.pointerId, b);
});
function pressPad(pointerId, b) {
  b.classList.add('pressed');
  downPads.set(pointerId, b);
  game.act(b.dataset.pad, true);
}
function releasePad(pointerId) {
  const b = downPads.get(pointerId);
  if (!b) return;
  downPads.delete(pointerId);
  if ([...downPads.values()].includes(b)) return;
  b.classList.remove('pressed');
  game?.act(b.dataset.pad, false);
}

// 按钮捕获了触点，拇指滑到相邻方向键时事件仍会发到原按钮。
const isDirection = (b) => ['left', 'right', 'up', 'down'].includes(b?.dataset.pad);
pads.addEventListener('pointermove', (e) => {
  if (state !== 'play') return;
  const current = downPads.get(e.pointerId);
  if (!isDirection(current)) return;
  const next = document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-pad]');
  if (next === current || !isDirection(next)) return;
  releasePad(e.pointerId);
  pressPad(e.pointerId, next);
});

function resetInput() {
  for (const id of downPads.keys()) releasePad(id);
  game?.cancelTouch?.();
}

for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) {
  window.addEventListener(ev, (e) => releasePad(e.pointerId));
}
// 用键盘按到这些按钮时没有 pointer 事件
pads.addEventListener('click', (e) => {
  const b = padOf(e);
  if (!b || e.detail !== 0 || state !== 'play') return;
  game.act(b.dataset.pad, true);
  game.act(b.dataset.pad, false);
});
pads.addEventListener('contextmenu', (e) => e.preventDefault());

window.addEventListener('keydown', (e) => {
  if (!game || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.code === 'KeyP' || e.code === 'Escape') {
    if (e.repeat) return;
    if (state === 'play') pause();
    else if (state === 'pause') resume();
    return;
  }
  if (state !== 'play') return;
  // 焦点在按钮上时，空格和回车归按钮
  if ((e.code === 'Space' || e.code === 'Enter') && e.target.closest?.('button,a')) return;
  if (game.key(e.code, true, e.repeat)) e.preventDefault();
});
window.addEventListener('keyup', (e) => {
  if (game && state === 'play') game.key(e.code, false, false);
});

window.addEventListener('blur', pause);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) pause(true);
});
window.addEventListener('pagehide', () => {
  pause(true);
  if (game && state === 'play') game.keep();
});

let sized = 0;
const onSize = () => {
  cancelAnimationFrame(sized);
  sized = requestAnimationFrame(() => {
    if (!id) return drawPoster($('poster'));
    if (!game) return;
    resetInput();
    layout();
  });
};
window.addEventListener('resize', onSize);
window.matchMedia('(orientation: landscape)').addEventListener?.('change', pause);
window.screen.orientation?.addEventListener?.('change', pause);
window.addEventListener('orientationchange', pause);
if (window.ResizeObserver) {
  // 手机地址栏收起和展开时，实际可用高度也会发生变化。
  const observer = new ResizeObserver(() => { if (game) onSize(); });
  observer.observe($('stage'));
}
if (location.protocol === 'file:') $('offline').hidden = true;
if (location.protocol === 'https:' && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  });
}
window.addEventListener('hashchange', route);
route();
