// 胖胖杀的牌桌：只负责摆牌、问话和动画。规则在 punsha-core.js，电脑对手在 punsha-ai.js
import { CARDS, CATS, KINDS, MODES, ROLES, SLOTS, SUITS, TYPES } from './punsha-cards.js';
import { Punsha, distance, handLimit, playable, skillPlay } from './punsha-core.js';
import { decide } from './punsha-ai.js';
import { ROLE_COLOR, backSVG, cardArt, catSVG, roleSVG, suitSVG } from './punsha-art.js';
import { buzz, play } from './audio.js';
import { store } from './store.js';

const ME = 0;
const SPEEDS = [{ name: '慢', k: 1.45 }, { name: '中', k: 1 }, { name: '快', k: 0.5 }];
const ICON = {
  heart: '<path d="M12 20C5 15 3 11.5 4.5 8 6 5 10 5 12 8.5 14 5 18 5 19.5 8 21 11.5 19 15 12 20z"/>',
  book: '<path d="M5 4h10a3 3 0 013 3v13H8a3 3 0 01-3-3zM5 17a3 3 0 013-3h10M9 8h5"/>',
  log: '<path d="M5 6h14M5 12h14M5 18h9"/>',
  speed: '<path d="M4 6l7 6-7 6zM12 6l7 6-7 6z"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
};
const icon = (n, cls = '') => `<svg class="i ${cls}" viewBox="0 0 24 24" aria-hidden="true">${ICON[n]}</svg>`;

// 第一次遇到时说一句，每句只说一次
const TIPS = {
  play: '轮到你啦。点一张牌会先告诉你它的用处，再点一只亮起来的猫，最后按大按钮打出去。不想出了就结束回合。',
  far: '挥爪默认只够得着左右邻居。装上「玩具」够得更远，坐上扫地机也能离别人更近。',
  dodge: '有猫朝你挥爪。打出「闪身」就躲开了，不想用也可以挨着。',
  roles: '只有窝主的身份是公开的。看谁打了窝主、谁护着窝主，慢慢就猜得出其他猫是哪边的。点一下猫的头像可以看本领、记下你的猜测。',
  discard: '回合结束时，手牌不能比剩下的元气多，多的要丢掉。',
  save: '有猫快睡着了。喂它一个罐头就能救回来，救不救看它是不是你这边的。',
};

const cardFace = (id, { tag = 'button', cls = '', attrs = '' } = {}) => {
  const c = CARDS[id];
  const k = KINDS[c.k];
  return `<${tag} ${tag === 'button' ? 'type="button"' : ''} class="pk ${k.type} ${cls}" data-card="${id}" aria-label="${k.name}，${SUITS[c.suit].name}" ${attrs}>
    <span class="pk-side">${suitSVG(c.suit)}<b>${k.name}</b></span><span class="pk-art">${cardArt(c.k)}</span><small>${k.short}</small></${tag}>`;
};
const hearts = (p) => (p.max > 6 ? `<b>${p.hp}</b>${icon('heart')}` : Array.from({ length: p.max }, (_, i) => icon('heart', i < p.hp ? '' : 'lost')).join(''));

export class PunshaGame {
  constructor({ canvas, ui }) {
    this.ui = ui;
    this.demo = true;
    this.ending = 0;
    this.lines = [];
    this.pads = [];
    canvas.hidden = true;
    this.root = document.createElement('div');
    this.root.className = 'ps';
    this.root.tabIndex = -1;
    canvas.parentElement.prepend(this.root);
    this.root.innerHTML = `
      <div class="ps-cats"></div>
      <div class="ps-rug"><div class="ps-tools">
          <span class="ps-deck">${backSVG()}<b></b></span><span class="ps-round"></span><i></i>
          <button type="button" data-do="speed" aria-label="出牌快慢">${icon('speed')}<span></span></button>
          <button type="button" data-do="log" aria-label="刚才发生了什么">${icon('log')}<span>记录</span></button>
          <button type="button" data-do="book" aria-label="查牌和本领">${icon('book')}<span>查牌</span></button>
        </div><div class="ps-table"></div><p class="ps-news" aria-live="polite"></p></div>
      <div class="ps-log"><h2>刚才发生的</h2><ol></ol></div>
      <div class="ps-ask"></div>
      <div class="ps-me"></div>
      <div class="ps-hand"></div>
      <svg class="ps-arrows" aria-hidden="true"></svg>
      <div class="ps-over" hidden></div>`;
    this.$ = (s) => this.root.querySelector(s);
    this.root.addEventListener('click', (e) => this.tap(e));
    this.reset(new Punsha({ mode: 'five', seed: 'demo', humans: [] }));
    this.core.skipBeats();
    this.core.take(ME);
    this.render();
  }

  get level() { return this.core.mode; }

  get intro() {
    const saved = Punsha.restore(store.get('punsha.save'));
    const won = (id) => store.get('punsha.won', {})[id];
    return {
      title: '胖胖杀',
      lead: '一屋子猫抢窝。每只猫都藏着自己的身份，出牌、猜人、找队友，撑到自己这边赢。',
      modes: Object.entries(MODES).map(([id, m]) => ({ id, name: m.name, desc: m.desc, best: won(id) ? `赢过 ${won(id)} 局` : 0 })),
      resume: saved && { label: `接着上次（${MODES[saved.mode].name}，第 ${saved.round} 轮）`, go: () => this.start(saved.mode, saved) },
      help: [
        ['怎么算赢', '窝主和守窝猫要让捣蛋猫、独行猫都去睡觉；捣蛋猫只要让窝主睡觉；独行猫要撑到只剩自己。只有窝主的身份是公开的。'],
        ['一个回合', '先摸两张牌，再随便出牌，最后把手牌丢到不超过剩下的元气。挥爪每回合只能用一次。'],
        ['元气', '掉光了就会犯困。这时谁喂一个罐头就能救回来，没人救就去睡觉，身份也会亮出来。'],
        ['距离', '猫围成一圈坐，挨着的距离是 1。挥爪默认只够得着距离 1，玩具和扫地机能帮你够得更远。'],
        ['天亮', '打得太久天会亮，之后每只猫回合开始都掉 1 点元气。'],
        ['键盘', '数字键选牌，左右键换目标，回车打出去，Q 用本领，E 结束回合，P 暂停。'],
      ],
    };
  }

  hud = () => [];
  refresh() {}
  draw() {}

  reset(core) {
    this.core = core;
    this.wait = 0;
    this.sel = null;
    this.to = null;
    this.skill = false;
    this.drop = new Set();
    this.hushed = -1;
    this.played = [];
    this.lines = [];
    this.guess = {};
    this.peek = null;
    this.rush = false;
    this.ending = 0;
    this.told = '';
    this.tip = '';
  }

  start(mode, saved) {
    this.demo = false;
    if (!saved) store.del('punsha.save');
    this.reset(saved || new Punsha({ mode, seed: `${Date.now()}-${Math.random()}` }));
    if (saved) {
      const old = store.get('punsha.save');
      this.guess = old.guess || {};
      this.lines = old.lines || [];
      this.news('接着上次继续打。');
    }
    this.closeSheet();
    this.sync();
  }

  pause() { this.keep(); }

  keep() {
    if (this.demo || this.core.over) return;
    const s = this.core.save();
    if (s) store.set('punsha.save', { ...s, guess: this.guess, lines: this.lines.slice(-40), round: this.core.round });
  }

  cancelTouch() {}

  layout(w, h) {
    this.root.style.width = `${Math.min(w + 7, 1120)}px`;
    this.root.style.height = `${h + 7}px`;
    // tall 手机竖着 | flat 手机横着 | wide 电脑和平板
    this.root.dataset.shape = h < 430 && w > h ? 'flat' : w < 760 ? 'tall' : 'wide';
    this.root.classList.toggle('low', h < 640);
    this.fan();
  }

  get pace() { return SPEEDS[store.get('punsha.speed', 1)].k * (this.rush ? 0.12 : 1); }

  // ---------- 时间往前走 ----------
  frame(dt) {
    if (this.demo) return;
    if (this.ending > 0) {
      if ((this.ending -= dt) <= 0) this.finish();
      return;
    }
    const q = this.core.pending;
    if (!q || this.peek) return;
    if (this.wait > 0) {
      this.wait -= dt;
      return;
    }
    if (q.kind === 'beat') {
      this.core.answer();
      this.sync();
    } else if (q.seat !== ME) {
      this.core.answer(decide(this.core.view(q.seat)));
      this.sync();
    } else if (this.auto(q)) {
      this.core.answer(null);
      this.sync();
    }
  }

  // 不用问你的情况：没有能用的牌，或者你说过这张牌都不管
  auto(q) {
    return (q.kind === 'respond' && !q.cards.length) || (q.kind === 'ignore' && q.use === this.hushed);
  }

  // 局面变了：放动画、记一笔、重画
  sync() {
    const evs = this.core.take(ME);
    for (const e of evs) this.tell(e);
    const q = this.core.pending;
    const mine = q?.seat === ME && q.kind !== 'beat';
    this.sel = null;
    this.to = null;
    this.skill = false;
    this.drop.clear();
    this.tip = '';
    if (!q) this.wait = 0;
    else if (q.kind === 'beat') this.wait = 0.6 * q.ms * this.pace;
    else if (mine) this.wait = this.auto(q) ? (q.kind === 'ignore' ? 0 : 0.7 * this.pace) : 0;
    else this.wait = (q.kind === 'play' ? 0.5 : q.kind === 'ignore' || q.kind === 'save' ? 0.06 : 0.34) * this.pace;
    if (mine && !this.auto(q)) {
      this.hintFor(q);
      // 能回应的牌先帮忙选上一张
      if (['respond', 'ignore', 'save'].includes(q.kind)) this.sel = q.cards[0];
      if (q.kind !== 'play') buzz(12);
    }
    this.render();
    this.popups(evs);
    if (this.core.over && !this.ending) {
      store.del('punsha.save');
      this.ending = this.rush ? 1.6 : 2.8;
      const win = this.core.over.winners.includes(ME);
      play(win ? 'win' : 'over');
    }
  }

  hintFor(q) {
    const seen = store.get('punsha.tips', []);
    const k = q.kind === 'respond' && q.need === 'dodge' ? 'dodge' : q.kind === 'save' && q.who !== ME ? 'save' : q.kind === 'discard' ? 'discard' : q.kind === 'play' ? ['play', 'far', 'roles'].find((t) => !seen.includes(t) && (t !== 'roles' || this.core.mode !== 'duel')) : null;
    if (!k || seen.includes(k)) return;
    store.set('punsha.tips', [...seen, k]);
    this.tip = TIPS[k];
  }

  answer(a) {
    if (!this.core.answer(a)) return;
    this.sync();
    this.keep();
  }

  // ---------- 说话 ----------
  name(s) { return s === ME && !this.demo ? '你' : CATS[this.core.seats[s].cat].name; }

  news(t, log = true) {
    this.told = t;
    if (log) {
      this.lines.push(t);
      if (this.lines.length > 200) this.lines.splice(0, 100);
    }
  }

  tell(e) {
    const n = (s) => this.name(s);
    const card = (id) => `「${KINDS[CARDS[id].k].name}」`;
    const suit = (id) => SUITS[CARDS[id].suit].name;
    const cards = (l) => l.map(card).join('');
    switch (e.t) {
      case 'start': this.news(`${n(e.owner)}是窝主，先出牌。`); play('level'); break;
      case 'turn':
        this.played.forEach((x) => { x.old = true; });
        this.news(`轮到${n(e.seat)}了。`);
        if (e.seat === ME) play('flag');
        break;
      case 'dawn': this.news(`天亮了，${n(e.seat)}困得掉了 1 点元气。`); break;
      case 'draw': {
        const why = { skill: `靠「${CATS[this.core.seats[e.seat].cat].skill}」`, wand: '靠「逗猫棒」', reward: '' }[e.why] || '';
        if (e.why !== 'deal') this.news(e.cards ? `${n(e.seat)}${why}摸到${cards(e.cards)}。` : `${n(e.seat)}${why}摸了 ${e.n} 张牌。`);
        if (e.seat === ME) play('open');
        break;
      }
      case 'use': {
        const real = CARDS[e.card].k === e.as ? '' : `把${card(e.card)}当`;
        this.news(`${n(e.seat)}${e.to === undefined ? '' : `对${n(e.to)}`}${real ? `${real}「${KINDS[e.as].name}」用` : `用了「${KINDS[e.as].name}」`}。`);
        this.show(e.card, n(e.seat), e.to === undefined ? '' : n(e.to));
        play({ claw: 'swish', vacuum: 'splat', zoom: 'spring', can: 'eat', mint: 'eat', stare: 'angry', parcel: 'spread', trap: 'land', bath: 'land' }[e.as] || 'hold');
        break;
      }
      case 'wear': this.news(`${n(e.seat)}装备了${card(e.card)}。`); this.show(e.card, n(e.seat)); play('hold'); break;
      case 'respond': this.news(`${n(e.seat)}打出「${KINDS[e.as].name}」${CARDS[e.card].k === e.as ? '' : `（用的是${card(e.card)}）`}。`); this.show(e.card, n(e.seat)); play(e.as === 'dodge' ? 'bounce' : 'slice', 1); break;
      case 'ignore': this.news(`${n(e.seat)}装没听见，${e.off ? `「${KINDS[e.k].name}」又对${n(e.to)}生效了` : `「${KINDS[e.k].name}」对${n(e.to)}没用了`}。`); this.show(e.card, n(e.seat)); play('unflag'); break;
      case 'save': this.news(`${n(e.seat)}给${e.seat === e.to ? '自己' : n(e.to)}喂了${card(e.card)}。`); this.show(e.card, n(e.seat), e.seat === e.to ? '' : n(e.to)); play('eat'); break;
      case 'skill': this.news(`${n(e.seat)}${e.to === undefined || e.to === e.seat ? '' : `对${n(e.to)}`}用了本领「${CATS[this.core.seats[e.seat].cat].skill}」。`); break;
      case 'guard': this.news({ cone: `${n(e.seat)}戴着伊丽莎白圈，只掉 1 点。`, swatter: `${n(e.seat)}的苍蝇拍把牌拍掉了。`, duster: `${n(e.seat)}的鸡毛掸子专打空手，多掉 1 点。` }[e.k]); break;
      case 'minty': this.news(`${n(e.seat)}精神了，下一次挥爪更疼。`); break;
      case 'drop': this.news(e.by === undefined ? `${n(e.seat)}${e.tidy ? '手牌太多，丢掉' : '弃掉'}${cards(e.cards)}。` : `${n(e.by)}把${n(e.seat)}的${card(e.cards[0])}推下了桌。`); play('drop'); break;
      case 'taken': this.news(`${n(e.by)}从${n(e.seat)}那儿拿走了${e.cards ? card(e.cards[0]) : '一张手牌'}。`); play('push'); break;
      case 'pass': this.news(`洗澡水端给了${n(e.seat)}。`); break;
      case 'flip': this.show(e.card, `为${n(e.seat)}翻牌`); play('stone'); break;
      case 'flipped': {
        const what = {
          trap: e.hit ? '赖在箱子里，不出牌了' : '从箱子里钻出来了',
          bowl: e.hit ? '碗还是空的，不能摸牌' : '碗里有饭了',
          bath: e.hit ? '被拎去洗澡了' : '躲过了洗澡',
          box: e.hit ? '躲进快递箱，闪开了' : '没能躲进快递箱',
          cow: e.hit ? '发癫发出了好东西' : `满屋乱撞，撞上了${e.to === undefined ? '' : n(e.to)}`,
        }[e.k];
        this.news(`翻到「${suit(e.card)}」，${n(e.seat)}${what}。`);
        break;
      }
      case 'miss': this.news({ fold: `${n(e.seat)}一脸可怜，这一爪没挥下去。`, quilt: `厚毛毯挡住了冷色的挥爪。`, dodge: `${n(e.seat)}躲开了。` }[e.why]); break;
      case 'hurt': this.news(`${n(e.seat)}掉了 ${e.n} 点元气。`); play('bonk'); if (e.seat === ME) buzz(30); break;
      case 'heal': this.news(`${n(e.seat)}回了 ${e.n} 点元气。`); break;
      case 'sleepy': this.news(`${n(e.seat)}快睡着了，有谁喂个罐头吗？`); play('miss'); break;
      case 'asleep': this.news(`${n(e.seat)}去睡觉了，原来是${ROLES[e.role].name}。`); play('meow'); break;
      case 'reward': this.news(`${n(e.seat)}送走了一只捣蛋猫，摸三张牌。`); break;
      case 'sorry': this.news(`${n(e.seat)}误伤了守窝猫，把手牌和装备都丢了。`); break;
      case 'parcel': this.news(`快递里有${cards(e.cards)}。`); break;
      case 'picked': this.news(`${n(e.seat)}挑走了${card(e.card)}。`); play('open'); break;
      case 'shuffle': this.news('牌堆空了，把弃牌重新洗好。'); play('spread'); break;
      case 'over': this.news({ owner: '窝保住了，窝主和守窝猫赢了。', rebel: '窝主睡着了，捣蛋猫赢了。', loner: '屋里只剩独行猫，它赢了。' }[e.side]); break;
      default:
    }
  }

  show(card, by, to = '') {
    this.played.push({ card, by, to });
    if (this.played.length > 8) this.played.shift();
  }

  // ---------- 画 ----------
  render() {
    const V = this.core.view(ME);
    this.V = V;
    const me = V.seats[ME];
    const q = this.demo ? null : V.pending;
    const mine = q && q.kind !== 'wait';
    this.root.dataset.n = V.seats.length;
    this.root.classList.toggle('mine', !!mine);
    if (V.phase === 'deal') {
      this.renderPick(q);
      return;
    }
    const ring = V.seats.slice(1);
    const want = this.wanted(V, q);
    this.$('.ps-cats').innerHTML = ring.map((p) => this.seatHTML(V, p, want)).join('');
    this.$('.ps-me').innerHTML = this.meHTML(V, me, want, q);
    this.$('.ps-deck b').textContent = V.deck;
    this.$('.ps-round').textContent = `第 ${V.round} 轮${V.round >= MODES[V.mode].dawn ? '，天亮了' : ''}`;
    this.$('[data-do="speed"] span').textContent = `速度${SPEEDS[store.get('punsha.speed', 1)].name}`;
    const shown = this.played.slice(this.root.dataset.shape === 'wide' ? -4 : -3);
    this.$('.ps-table').innerHTML = shown.map((x, i) => `<figure class="${i === shown.length - 1 && !x.old ? 'new' : ''}">${cardFace(x.card, { tag: 'div' })}<figcaption>${x.by}${x.to ? `<br>→ ${x.to}` : ''}</figcaption></figure>`).join('');
    this.$('.ps-news').textContent = this.told;
    this.$('.ps-log ol').innerHTML = this.lines.slice(-40).map((l) => `<li>${l}</li>`).join('');
    const ol = this.$('.ps-log ol');
    ol.scrollTop = ol.scrollHeight;
    this.renderAsk(V, q);
    this.renderHand(V, me, q);
    this.renderSheet(V, q);
  }

  // 现在该亮起哪些猫
  wanted(V, q) {
    if (q?.kind !== 'play') return null;
    if (this.skill) return skillPlay(V, ME)?.targets || null;
    if (this.sel === null) return null;
    return playable(V, ME, this.sel).targets || null;
  }

  roleTag(V, p) {
    if (p.role) return `<span class="ps-role" style="--c:${ROLE_COLOR[p.role]}">${roleSVG(p.role)}${ROLES[p.role].name}</span>`;
    const g = this.guess[p.seat];
    return g ? `<span class="ps-role guess" style="--c:${ROLE_COLOR[g]}">${ROLES[g].name}？</span>` : '<span class="ps-role dark">？</span>';
  }

  bits(p) {
    const one = (id, cls) => `<span class="ps-bit ${cls}" title="${KINDS[CARDS[id].k].name}">${cardArt(CARDS[id].k)}<b>${KINDS[CARDS[id].k].name}</b></span>`;
    return Object.keys(SLOTS).filter((s) => p.gear[s] !== undefined).map((s) => one(p.gear[s], 'gear')).join('') + p.delays.map((id) => one(id, 'later')).join('');
  }

  seatHTML(V, p, want) {
    const can = want?.includes(p.seat);
    const on = V.pending?.kind === 'wait' && V.pending.seat === p.seat;
    const mood = p.out ? 'sleep' : V.over?.winners.includes(p.seat) ? 'happy' : p.hp <= 1 ? 'hurt' : 'open';
    const cls = ['ps-cat', p.out && 'out', V.turn === p.seat && !p.out && 'turn', on && 'think', want && (can ? 'can' : 'dim'), this.to === p.seat && 'aim'].filter(Boolean).join(' ');
    return `<button type="button" class="${cls}" data-seat="${p.seat}" aria-label="${CATS[p.cat].name}，元气 ${p.hp}，手牌 ${p.n} 张${p.role ? `，${ROLES[p.role].name}` : ''}${can ? '，可以选' : ''}">
      <span class="ps-face">${catSVG(p.cat, mood)}${this.roleTag(V, p)}</span>
      <span class="ps-name"><b>${CATS[p.cat].name}</b><i class="ps-n">${backSVG()}${p.n}</i></span>
      <span class="ps-hp">${p.out ? '睡着了' : hearts(p)}</span><span class="ps-bits">${this.bits(p)}</span></button>`;
  }

  meHTML(V, p, want, q) {
    const c = CATS[p.cat];
    const s = c.act && q?.kind === 'play' ? skillPlay(V, ME) : null;
    const mood = p.out ? 'sleep' : V.over?.winners.includes(ME) ? 'happy' : p.hp <= 1 ? 'hurt' : 'open';
    const can = want?.includes(ME);
    return `<button type="button" class="ps-face ${can ? 'can' : ''} ${this.to === ME ? 'aim' : ''}" data-seat="${ME}" aria-label="你是${c.name}，点开看本领">${catSVG(p.cat, mood)}</button>
      <div class="ps-mine"><p><b>${c.name}</b>${this.roleTag(V, p)}<span class="ps-hp">${p.out ? '睡着了' : hearts(p)}</span></p>
      <div class="ps-bits">${this.bits(p) || '<em>还没有装备</em>'}</div></div>
      <button type="button" class="ps-skill ${c.act ? 'act' : ''} ${this.skill ? 'on' : ''}" data-do="skill" ${c.act && s && !s.why ? 'data-ready="1"' : ''}><b>${c.skill}</b><small>${c.act ? (p.out ? '' : s ? s.why || '点一下使用' : '自己回合能用') : '自动生效'}</small></button>`;
  }

  // 眼下能点哪些手牌
  usable(V, q) {
    const me = V.seats[ME];
    if (!q) return [];
    if (q.kind === 'play') return this.skill ? skillPlay(V, ME).cards || [] : me.hand.filter((id) => !playable(V, ME, id).why);
    if (q.kind === 'discard') return me.hand;
    return q.cards && q.kind !== 'draft' ? q.cards : [];
  }

  renderHand(V, me, q) {
    const live = this.usable(V, q);
    const picky = q && !['wait', 'grab', 'draft'].includes(q.kind);
    const order = Object.keys(KINDS);
    this.order = [...me.hand].sort((a, b) => order.indexOf(CARDS[a].k) - order.indexOf(CARDS[b].k) || a - b);
    const fresh = this.known;
    this.$('.ps-hand').innerHTML = this.order.map((id) => cardFace(id, {
      cls: [picky && !live.includes(id) && 'off', (this.sel === id || this.drop.has(id)) && 'up', fresh && !fresh.has(id) && 'new'].filter(Boolean).join(' '),
      attrs: `aria-pressed="${this.sel === id || this.drop.has(id)}"`,
    })).join('') || (me.out ? '<p>你先睡了，看看谁会赢。</p>' : '<p>手里没有牌</p>');
    this.known = new Set(me.hand);
    this.fan();
  }

  // 手牌多了就叠起来，总能放进一排
  fan() {
    const box = this.$('.ps-hand');
    const list = [...box.querySelectorAll('.pk')];
    if (!list.length) return;
    const w = list[0].offsetWidth;
    const gap = list.length > 1 ? Math.min(6, (box.clientWidth - 12 - w * list.length) / (list.length - 1)) : 0;
    list.forEach((c, i) => { c.style.marginLeft = i ? `${gap}px` : 0; });
  }

  // 当前要问什么：一句话加几个按钮
  question(V, q) {
    const n = (s) => this.name(s);
    const me = V.seats[ME];
    if (V.over) return { text: this.told, acts: [] };
    if (me.out) return { text: `你去睡觉了。${ROLES[me.role].name}的输赢还没定，可以接着看。`, acts: this.rush ? [] : [{ id: 'rush', label: '快进看结果', go: true }] };
    if (!q || q.kind === 'wait') {
      const on = q?.seat ?? V.turn;
      return { text: on === ME ? '等一下……' : `${n(on)}在想……`, acts: [], idle: true };
    }
    const kind = this.sel === null ? null : KINDS[CARDS[this.sel].k];
    if (q.kind === 'play') {
      const end = { id: 'end', label: '结束回合' };
      const back = { id: 'back', label: '取消' };
      if (this.skill) {
        const s = skillPlay(V, ME);
        const c = CATS[me.cat];
        const ok = (!s.cards || this.sel !== null) && (!s.targets || this.to !== null);
        const need = s.cards && this.sel === null ? '先选一张要弃的牌。' : s.targets && this.to === null ? '再选一只亮起来的猫。' : '';
        return { text: `<b>${c.skill}</b>${c.text}${need ? `<em>${need}</em>` : ''}`, acts: [back, { id: 'go', label: `${c.skill}${this.to === null ? '' : ` → ${n(this.to)}`}`, go: true, off: !ok }] };
      }
      if (!kind) {
        const left = me.hand.some((id) => !playable(V, ME, id).why);
        return { text: left ? '轮到你了，点一张牌出吧。' : '没有能出的牌了，可以结束回合。', acts: [{ ...end, go: !left }] };
      }
      const p = playable(V, ME, this.sel);
      const as = KINDS[p.as];
      const text = `<b>${kind.name}${as === kind ? '' : `（当「${as.name}」用）`}</b>${as.text}`;
      if (p.why) return { text: `${text}<em>${p.why}。</em>`, acts: [back, end] };
      const need = p.targets && this.to === null;
      return { text: need ? `${text}<em>选一只亮起来的猫。</em>` : text, acts: [end, { id: 'go', label: `${as.name}${this.to === null ? '' : ` → ${n(this.to)}`}`, go: true, off: need }] };
    }
    if (q.kind === 'discard') return { text: `手牌上限是 ${handLimit(me)} 张，要丢 ${q.n} 张。<em>已选 ${this.drop.size} 张。</em>`, acts: [{ id: 'go', label: '丢掉', go: true, off: this.drop.size !== q.n }] };
    if (q.kind === 'respond') {
      const what = { claw: `${n(q.from)}朝你挥爪。`, stare: `${n(q.from)}和你互瞪。`, vacuum: '吸尘器冲过来了。', zoom: `${n(q.from)}在凌晨跑酷，朝你冲过来了。` }[q.why];
      const need = KINDS[q.need].name;
      if (!q.cards.length) return { text: `${what}你没有能当「${need}」用的牌。`, acts: [] };
      return { text: `${what}要打出「${need}」吗？`, acts: [{ id: 'no', label: '不出' }, { id: 'go', label: `打出「${need}」`, go: true, off: this.sel === null }] };
    }
    if (q.kind === 'save') return { text: q.who === ME ? `你快睡着了，还差 ${q.need} 点元气。` : `${n(q.who)}快睡着了，还差 ${q.need} 点元气，要救吗？`, acts: [{ id: 'no', label: q.who === ME ? '睡觉' : '不救' }, { id: 'go', label: kind ? `喂「${kind.name}」` : '喂一个', go: true, off: !kind }] };
    if (q.kind === 'ignore') {
      const k = `「${KINDS[q.k].name}」`;
      const who = q.to === ME ? '你' : n(q.to);
      const text = q.off ? `${k}对${who}已经失效了。要装没听见，让它重新生效吗？` : `${q.from === null || q.from === q.to ? '' : n(q.from)}${k}要对${who}生效了。要装没听见，挡掉它吗？`;
      return { text, acts: [...(['vacuum', 'zoom', 'dinner', 'parcel'].includes(q.k) ? [{ id: 'hush', label: '这张都不管' }] : []), { id: 'no', label: '不管' }, { id: 'go', label: '装没听见', go: true, off: this.sel === null }] };
    }
    if (q.kind === 'cost') return { text: `${n(q.who)}在装可怜。弃一张手牌，这一爪才挥得下去。`, acts: [{ id: 'no', label: '算了' }, { id: 'go', label: '弃掉再挥', go: true, off: this.sel === null }] };
    return { text: q.kind === 'grab' ? '挑一张牌。' : '挑一张带走。', acts: [] };
  }

  renderAsk(V, q) {
    const a = this.question(V, q);
    this.acts = a.acts;
    this.$('.ps-ask').className = `ps-ask ${a.idle ? 'idle' : ''}`;
    this.$('.ps-ask').innerHTML = `${this.tip ? `<p class="ps-tip">${this.tip}</p>` : ''}<p>${a.text}</p><div>${a.acts.map((b) => `<button type="button" data-do="${b.id}" class="${b.go ? 'go' : ''}" ${b.off ? 'disabled' : ''}>${b.label}</button>`).join('')}</div>`;
  }

  // ---------- 弹出来的纸 ----------
  sheet(html, cls = '') {
    const o = this.$('.ps-over');
    o.hidden = false;
    o.className = `ps-over ${cls}`;
    o.innerHTML = `<div class="ps-paper" role="dialog" tabindex="-1">${html}</div>`;
  }

  closeSheet() {
    this.peek = null;
    this.$('.ps-over').hidden = true;
    this.$('.ps-over').innerHTML = '';
  }

  renderSheet(V, q) {
    if (this.peek) return;
    if (q?.kind === 'grab') {
      const row = (t, l) => (l.length ? `<h3>${t}</h3><div class="ps-row">${l.map((id) => cardFace(id, { attrs: 'data-grab="1"' })).join('')}</div>` : '');
      this.sheet(`<h2>${q.k === 'nudge' ? '把哪张推下桌？' : '叼走哪张？'}</h2><p>${this.name(q.who)}的牌。手牌看不见，只能随便拿一张。</p>
        ${q.hand ? `<h3>手牌 ${q.hand} 张</h3><div class="ps-row"><button type="button" class="ps-blind" data-grab="hand">${backSVG()}随便一张</button></div>` : ''}${row('装备', q.gear)}${row('留在身上的牌', q.delays)}`, 'pick');
    } else if (q?.kind === 'draft') {
      this.sheet(`<h2>拆快递</h2><p>挑一张带走。</p><div class="ps-row">${q.cards.map((id) => cardFace(id, { attrs: 'data-draft="1"' })).join('')}</div><p class="ps-what"></p>`, 'pick');
    } else this.closeSheet();
  }

  renderPick(q) {
    for (const s of ['.ps-cats', '.ps-me', '.ps-hand', '.ps-ask', '.ps-table']) this.$(s).innerHTML = '';
    this.$('.ps-news').textContent = '';
    if (q?.kind !== 'cat') return;
    const me = this.V.seats[ME];
    const boss = this.V.seats.find((p) => p.role === 'owner');
    this.sheet(`<div class="ps-youare" style="--c:${ROLE_COLOR[me.role]}">${roleSVG(me.role)}<div><h2>你是${ROLES[me.role].name}</h2><p>${ROLES[me.role].goal}</p></div></div>
      ${boss.seat !== ME && boss.cat ? `<p>窝主是${CATS[boss.cat].name}（${CATS[boss.cat].breed}）。</p>` : ''}
      <h3>挑一只猫出场</h3><div class="ps-choose">${q.options.map((c) => `<button type="button" data-cat="${c}">${catSVG(c)}<span><b>${CATS[c].name}</b><i>${CATS[c].breed}，元气 ${CATS[c].hp + (me.role === 'owner' ? MODES[this.V.mode].bonus : 0)}</i><strong>${CATS[c].skill}</strong>${CATS[c].text}</span></button>`).join('')}</div>`, 'cats');
  }

  openCat(s) {
    this.peek = 'cat';
    const V = this.V;
    const p = V.seats[s];
    const c = CATS[p.cat];
    const things = [...Object.values(p.gear), ...p.delays];
    const far = s === ME || p.out ? '' : `，你到它距离 ${distance(V, ME, s)}，它到你距离 ${distance(V, s, ME)}`;
    this.sheet(`<div class="ps-who">${catSVG(p.cat, p.out ? 'sleep' : 'open')}<div><h2>${c.name}</h2><p>${c.breed}，元气 ${p.hp}/${p.max}，手牌 ${p.n} 张${far}</p>${this.roleTag(V, p)}</div></div>
      <dl><dt>本领：${c.skill}${p.cat === 'kitten' && p.nine ? '（用过了）' : ''}</dt><dd>${c.text}</dd>${p.role ? `<dt>${ROLES[p.role].name}</dt><dd>${ROLES[p.role].goal}</dd>` : ''}
      ${things.map((id) => `<dt>${KINDS[CARDS[id].k].name}<small>${KINDS[CARDS[id].k].slot ? SLOTS[KINDS[CARDS[id].k].slot] : TYPES.later}</small></dt><dd>${KINDS[CARDS[id].k].text}</dd>`).join('')}</dl>
      ${p.role ? '' : `<h3>你猜它是</h3><div class="ps-guess">${['guard', 'rebel', 'loner'].map((r) => `<button type="button" data-guess="${r}" data-for="${s}" class="${this.guess[s] === r ? 'on' : ''}" style="--c:${ROLE_COLOR[r]}">${ROLES[r].name}</button>`).join('')}</div>`}
      <button type="button" class="go" data-do="close">知道了</button>`);
  }

  openBook() {
    this.peek = 'book';
    const all = Object.entries(KINDS);
    this.sheet(`<h2>查牌</h2><p>花色只在翻牌和看冷暖时有用：鱼${suitSVG('fish')}铃${suitSVG('bell')}是暖色，线${suitSVG('yarn')}爪${suitSVG('paw')}是冷色。</p>
      ${Object.entries(TYPES).map(([t, name]) => `<h3>${name}</h3><ul class="ps-book">${all.filter(([, k]) => k.type === t).map(([k, v]) => `<li>${cardArt(k)}<div><b>${v.name}</b><small>${v.slot ? `${SLOTS[v.slot]}，` : ''}共 ${CARDS.filter((c) => c.k === k).length} 张</small>${v.text}</div></li>`).join('')}</ul>`).join('')}
      <h3>身份</h3><ul class="ps-book">${Object.values(ROLES).map((r) => `<li><div><b>${r.name}</b>${r.goal}</div></li>`).join('')}</ul>
      <h3>猫和本领</h3><ul class="ps-book">${Object.entries(CATS).map(([k, c]) => `<li>${catSVG(k)}<div><b>${c.name}</b><small>${c.breed}，元气 ${c.hp}</small>「${c.skill}」${c.text}</div></li>`).join('')}</ul>
      <button type="button" class="go" data-do="close">接着打</button>`, 'book');
  }

  openLog() {
    this.peek = 'log';
    this.sheet(`<h2>刚才发生的</h2><ol class="ps-lines">${this.lines.slice(-60).map((l) => `<li>${l}</li>`).join('')}</ol><button type="button" class="go" data-do="close">接着打</button>`, 'book');
    const ol = this.$('.ps-lines');
    ol.scrollTop = ol.scrollHeight;
  }

  // ---------- 点 ----------
  tap(e) {
    if (this.demo || !this.ui.running()) return;
    const b = e.target.closest('button');
    if (!b) {
      if (e.target.classList.contains('ps-over') && this.peek) this.shut();
      return;
    }
    const q = this.core.pending;
    const mine = q?.seat === ME && q.kind !== 'beat';
    if (b.dataset.do) return this.act(b.dataset.do);
    if (b.dataset.cat) {
      play('meow');
      return this.answer({ cat: b.dataset.cat });
    }
    if (b.dataset.guess) {
      const s = b.dataset.for;
      this.guess[s] = this.guess[s] === b.dataset.guess ? undefined : b.dataset.guess;
      play('flag');
      this.shut();
      return this.keep();
    }
    if (b.dataset.grab && mine) return this.answer(b.dataset.grab === 'hand' ? { hand: true } : { id: +b.dataset.card });
    if (b.dataset.draft && mine) {
      // 先点看说明，再点一次拿走
      if (b.classList.contains('up')) return this.answer({ card: +b.dataset.card });
      this.root.querySelectorAll('.ps-over .pk').forEach((x) => x.classList.toggle('up', x === b));
      const k = KINDS[CARDS[+b.dataset.card].k];
      this.$('.ps-what').innerHTML = `<b>${k.name}</b>${k.text}<em>再点一次就拿走。</em>`;
      return play('click');
    }
    if (b.dataset.seat !== undefined) return this.pickSeat(+b.dataset.seat);
    if (b.dataset.card !== undefined && b.closest('.ps-hand')) this.pickCard(+b.dataset.card);
  }

  pickSeat(s) {
    const want = this.wanted(this.V, this.core.pending?.seat === ME ? this.core.pending : null);
    if (want?.includes(s)) {
      if (this.to === s) return this.act('go');
      this.to = s;
      play('click');
      this.render();
    } else {
      play('click');
      this.openCat(s);
    }
  }

  pickCard(id) {
    const q = this.core.pending;
    const mine = q?.seat === ME && q.kind !== 'beat';
    const V = this.V;
    play('click');
    if (mine && q.kind === 'discard') {
      if (this.drop.has(id)) this.drop.delete(id);
      else {
        if (this.drop.size >= q.n) this.drop.delete([...this.drop][0]);
        this.drop.add(id);
      }
    } else if (mine && q.kind === 'play') {
      if (this.skill) {
        if (!(skillPlay(V, ME).cards || []).includes(id)) return;
        this.sel = this.sel === id ? null : id;
      } else {
        // 再点一次选好的牌就是打出去
        if (this.sel === id) return this.ready() ? this.act('go') : this.act('back');
        this.sel = id;
        const p = playable(V, ME, id);
        if (!p.targets?.includes(this.to)) this.to = p.targets?.length === 1 ? p.targets[0] : null;
      }
    } else if (mine && q.cards) {
      if (!q.cards.includes(id)) return;
      this.sel = this.sel === id ? null : id;
    } else {
      const k = KINDS[CARDS[id].k];
      this.$('.ps-ask').innerHTML = `<p><b>${k.name}</b>${k.text}</p>`;
      return;
    }
    this.tip = '';
    this.render();
  }

  ready() {
    const b = this.acts?.find((x) => x.id === 'go');
    return !!b && !b.off;
  }

  act(id, down = true) {
    if (!down || this.demo) return;
    const q = this.core.pending;
    const mine = q?.seat === ME && q.kind !== 'beat';
    if (id === 'close') return this.shut();
    if (id === 'book' || id === 'log') {
      play('click');
      return id === 'book' ? this.openBook() : this.openLog();
    }
    if (id === 'speed') {
      store.set('punsha.speed', (store.get('punsha.speed', 1) + 1) % SPEEDS.length);
      play('click');
      return this.render();
    }
    if (id === 'rush') {
      this.rush = true;
      this.wait = 0;
      return this.render();
    }
    if (id === 'skill') {
      const s = mine && q.kind === 'play' ? skillPlay(this.V, ME) : null;
      if (!s || s.why) {
        play('click');
        return this.openCat(ME);
      }
      play('click');
      this.skill = !this.skill;
      this.sel = null;
      this.to = this.skill && s.targets?.length === 1 ? s.targets[0] : null;
      this.tip = '';
      return this.render();
    }
    if (!mine || !this.acts?.some((x) => x.id === id && !x.off)) return;
    if (id === 'back') {
      this.sel = this.to = null;
      this.skill = false;
      play('unflag');
      return this.render();
    }
    if (id === 'end') return this.answer({ t: 'end' });
    if (id === 'no') return this.answer(null);
    if (id === 'hush') {
      this.hushed = q.use;
      return this.answer(null);
    }
    if (id !== 'go') return;
    if (q.kind === 'discard') return this.answer({ cards: [...this.drop] });
    if (q.kind !== 'play') return this.answer({ card: this.sel });
    const a = this.skill ? { t: 'skill' } : { t: 'card' };
    if (this.sel !== null) a.card = this.sel;
    if (this.to !== null) a.to = this.to;
    this.answer(a);
  }

  shut() {
    play('click');
    this.closeSheet();
    this.render();
  }

  key(code, down, repeat) {
    if (!down || this.demo) return false;
    if (this.peek) {
      if (['Enter', 'Space'].includes(code)) this.shut();
      return true;
    }
    const n = /^(?:Digit|Numpad)([1-9])$/.exec(code)?.[1];
    const q = this.core.pending;
    if (n) {
      if (q?.kind === 'cat' && q.seat === ME && q.options[n - 1]) this.answer({ cat: q.options[n - 1] });
      else if (this.order?.[n - 1] !== undefined && !this.V.seats[ME].out) this.pickCard(this.order[n - 1]);
      return true;
    }
    if (code === 'ArrowLeft' || code === 'ArrowRight') {
      const want = this.wanted(this.V, q?.seat === ME ? q : null);
      if (!want) return false;
      const i = want.indexOf(this.to);
      this.to = want[(i + (code === 'ArrowRight' ? 1 : i < 0 ? 0 : -1) + want.length) % want.length];
      play('move');
      this.render();
      return true;
    }
    if (repeat) return ['Enter', 'Space', 'KeyE', 'KeyQ'].includes(code);
    if (code === 'Enter' || code === 'Space') this.act('go');
    else if (code === 'KeyE') this.act(this.acts?.some((x) => x.id === 'end') ? 'end' : 'no');
    else if (code === 'KeyQ') this.act('skill');
    else return false;
    return true;
  }

  // ---------- 飘字和箭头 ----------
  spot(s) {
    const el = this.root.querySelector(s === ME ? '.ps-me .ps-face' : `.ps-cats [data-seat="${s}"]`);
    if (!el) return null;
    const a = el.getBoundingClientRect();
    const b = this.root.getBoundingClientRect();
    return [a.left - b.left + a.width / 2, a.top - b.top + a.height / 2, el];
  }

  popups(evs) {
    if (this.rush) return;
    const lines = [];
    const stack = {};
    for (const e of evs) {
      if ((e.t === 'use' || e.t === 'save') && e.to !== undefined && e.to !== e.seat) lines.push([e.seat, e.to, ['can', 'mint'].includes(CARDS[e.card].k) ? '#2f8a63' : '#d9503f']);
      if (e.t === 'taken') lines.push([e.seat, e.by, '#c27a10']);
      const word = { hurt: () => [`-${e.n}`, 'bad'], heal: () => [`+${e.n}`, 'good'], miss: () => [{ dodge: '闪开', quilt: '挡住', fold: '下不去爪' }[e.why], ''], skill: () => [CATS[this.core.seats[e.seat].cat].skill, 'skill'], ignore: () => ['装没听见', ''], respond: () => [KINDS[e.as].name, ''], sleepy: () => ['好困', 'bad'], asleep: () => ['睡着了', 'bad'] }[e.t]?.();
      if (!word) continue;
      const at = this.spot(e.seat);
      if (!at) continue;
      const s = document.createElement('span');
      stack[e.seat] = (stack[e.seat] ?? -1) + 1;
      s.className = `ps-pop ${word[1]}`;
      s.textContent = word[0];
      s.style.left = `${Math.max(36, Math.min(this.root.clientWidth - 36, at[0]))}px`;
      s.style.top = `${at[1] - 8 + stack[e.seat] * 24}px`;
      this.root.append(s);
      setTimeout(() => s.remove(), 1100);
      if (e.t === 'hurt') at[2].classList.add('shake');
    }
    const svg = this.$('.ps-arrows');
    svg.innerHTML = lines.map(([a, b, c]) => {
      const p = this.spot(a);
      const t = this.spot(b);
      if (!p || !t) return '';
      const mx = (p[0] + t[0]) / 2 + (t[1] - p[1]) * 0.12;
      const my = (p[1] + t[1]) / 2 + Math.abs(t[0] - p[0]) * 0.16 + 14;
      const r = Math.atan2(t[1] - my, t[0] - mx);
      const head = [0.5, -0.5].map((d) => `L${t[0]} ${t[1]}L${t[0] - Math.cos(r + d) * 16} ${t[1] - Math.sin(r + d) * 16}`).join('');
      return `<path d="M${p[0]} ${p[1]}Q${mx} ${my} ${t[0]} ${t[1]}${head}" pathLength="1" stroke="${c}"/>`;
    }).join('');
  }

  // ---------- 收尾 ----------
  finish() {
    const c = this.core;
    const me = c.seats[ME];
    const win = c.over.winners.includes(ME);
    const won = store.get('punsha.won', {});
    if (win) {
      won[c.mode] = (won[c.mode] || 0) + 1;
      store.set('punsha.won', won);
      store.record('punsha', Object.values(won).reduce((a, b) => a + b, 0));
    }
    this.demo = true;
    const mode = c.mode;
    this.ui.result({
      title: win ? '你这边赢了' : '这局没守住',
      win,
      record: false,
      stickers: [],
      rows: [
        [{ owner: '窝主和守窝猫赢了', rebel: '捣蛋猫赢了', loner: '独行猫赢了' }[c.over.side], `你是${ROLES[me.role].name}`],
        ['打了', `${c.round} 轮`],
        ['送睡', `${me.downed} 只`],
        ['共赢过', `${store.best('punsha')} 局`],
      ],
      again: () => this.start(mode),
    });
  }
}

