// 纸箱拍胖胖：九个瓦楞纸箱、绒球逗猫棒、鱼干狂欢与护眼黑夜模式。规则在 whack-core.js
import { Whack, MODES, BOXES, FEVER_MAX, FEVER_TIME } from './whack-core.js';
import { INK, COATS, drawHead, drawFish, drawPaw, heart, rr, sprite, text } from './art.js';
import { play, buzz } from './audio.js';
import { store } from './store.js';
import { isDark } from './theme.js';
import { earn } from './stickers.js';
import { clamp } from './util.js';
import { canvasPoint } from './touch.js';
import { Fx } from './fx.js';

const VIEW_W = 432;
const VIEW_H = 576;
const COL_X = [82, 216, 350];
const ROW_Y = [170, 332, 494];
const BW = 104;
const BH = 60;
const BD = 24;

const KEY_BOX = {
  Digit1: 0, Digit2: 1, Digit3: 2,
  Digit4: 3, Digit5: 4, Digit6: 5,
  Digit7: 6, Digit8: 7, Digit9: 8,
  Numpad1: 0, Numpad2: 1, Numpad3: 2,
  Numpad4: 3, Numpad5: 4, Numpad6: 5,
  Numpad7: 6, Numpad8: 7, Numpad9: 8,
  KeyQ: 0, KeyW: 1, KeyE: 2,
  KeyA: 3, KeyS: 4, KeyD: 5,
  KeyZ: 6, KeyX: 7, KeyC: 8,
};

function easePop(t) {
  const c1 = 1.55;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
}

export class WhackGame {
  constructor({ canvas, ui }) {
    this.canvas = canvas;
    this.ui = ui;
    this.fx = new Fx();
    this.cache = new Map();
    this.bg = null;
    this.clock = 0;
    this.ending = 0;
    this.pulse = 0;
    this.wands = [];
    this.charms = [];
    this.bops = Array(BOXES).fill(0);
    this.core = new Whack('zen');
    this.demo = true;
    this.bindTouch();
  }

  get intro() {
    const saved = Whack.restore(store.get('whack.save'));
    return {
      title: '纸箱拍胖胖',
      lead: '朋友们钻进九个纸箱偷小鱼干啦！快用绒球逗猫棒拍回去，千万别吵醒戴睡帽打呼噜的胖胖。',
      modes: Object.entries(MODES).map(([id, m]) => ({ id, ...m, best: store.best(`whack.${id}`) })),
      resume: saved && { label: `接着上次（${MODES[saved.mode].name}，${saved.score} 分）`, go: () => this.start(saved.mode, saved) },
      help: [
        ['怎么拍', '直接点探出头的馋嘴小猫，连续拍中会叠连击。攒满 10 连击开启 6 秒双倍「鱼干狂欢」！'],
        ['别吵胖胖', '戴着条纹睡帽冒 Zzz 的是胖胖，千万别拍他！让他安稳睡醒退回纸箱反而会加 5 分。'],
        ['金鱼干猫', '抱着大金鱼干的馋猫要连拍两下（+15 / +35 分），还能快速攒满狂欢槽。'],
        ['键盘', '数字键 1–9，或 Q W E（上排）、A S D（中排）、Z X C（下排）对应九个纸箱，P 暂停。'],
      ],
    };
  }

  hud = () => (this.core.mode === 'lives'
    ? [['score', '得分'], ['lives', '爱心'], ['combo', '连拍'], ['best', '最高']]
    : [['score', '得分'], ['left', '还剩'], ['combo', '连拍'], ['best', '最高']]);

  pads = [];

  start(mode, saved) {
    this.demo = false;
    this.core = saved || new Whack(mode);
    if (!saved) store.del('whack.save');
    this.fx.clear();
    this.wands = [];
    this.charms = [];
    this.bops.fill(0);
    this.pulse = 0;
    this.ending = 0;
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
    if (s) store.set('whack.save', s);
  }

  layout(aw, ah, dpr) {
    const k = Math.min(aw / VIEW_W, ah / VIEW_H, 1.65);
    this.canvas.style.width = `${Math.floor(VIEW_W * k)}px`;
    this.canvas.style.height = `${Math.floor(VIEW_H * k)}px`;
    this.css = k;
    this.k = k * dpr;
    this.canvas.width = Math.round(VIEW_W * this.k);
    this.canvas.height = Math.round(VIEW_H * this.k);
    this.cache.clear();
    this.bg = null;
  }

  act() {}

  key(code, down, repeat) {
    const box = KEY_BOX[code];
    if (box === undefined) return false;
    if (down && !repeat && this.ui.running() && !(this.ending > 0)) {
      this.tapBox(box);
    }
    return true;
  }

  boxPos(box) {
    const c = box % 3;
    const r = Math.floor(box / 3);
    return [COL_X[c], ROW_Y[r]];
  }

  boxAt(x, y) {
    let pick = -1;
    let best = Infinity;
    for (let i = 0; i < BOXES; i++) {
      const [cx, ry] = this.boxPos(i);
      if (Math.abs(x - cx) > 65) continue;
      if (y < ry - 82 || y > ry + BH + 12) continue;
      const d = Math.hypot(x - cx, y - (ry - 6));
      if (d < best) {
        best = d;
        pick = i;
      }
    }
    return pick;
  }

  tapBox(box, tx, ty) {
    if (box < 0 || box >= BOXES || this.core.over) return;
    const [cx, ry] = this.boxPos(box);
    const before = this.core.slots[box];
    const hit = this.core.boop(box);
    this.bops[box] = 0.18;
    this.wands.push({
      box,
      x: tx !== undefined ? clamp(tx, cx - 28, cx + 28) : cx,
      y: ty !== undefined ? clamp(ty, ry - 44, ry + 8) : ry - 18,
      t: 0,
      hit,
      angry: !!(before && before.kind === 'sleep'),
    });
  }

  bindTouch() {
    this.cancelTouch = () => {};
    this.canvas.addEventListener('pointerdown', (e) => {
      if (!this.ui.running() || (e.pointerType === 'mouse' && e.button !== 0) || this.ending > 0) return;
      const [x, y] = canvasPoint(this.canvas, e, VIEW_W, VIEW_H);
      const box = this.boxAt(x, y);
      if (box >= 0) this.tapBox(box, x, y);
    });
  }

  spawnCharm(x, y, kind) {
    if (this.charms.length > 28) return;
    for (let i = 0; i < (kind === 'heart' ? 3 : 4); i++) {
      const a = -Math.PI / 2 + (Math.random() - 0.5) * 1.5;
      const sp = 70 + Math.random() * 90;
      this.charms.push({
        x: x + (Math.random() - 0.5) * 26,
        y: y - 10,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 35,
        t: 0.65 + Math.random() * 0.25,
        kind,
        s: 9 + Math.random() * 5,
      });
    }
  }

  frame(dt, running) {
    this.clock += dt;
    this.pulse = Math.max(0, this.pulse - dt);
    for (let i = 0; i < BOXES; i++) this.bops[i] = Math.max(0, this.bops[i] - dt);
    for (const w of this.wands) w.t += dt;
    this.wands = this.wands.filter((w) => w.t < 0.28);
    for (const ch of this.charms) {
      ch.t -= dt;
      ch.vy += 220 * dt;
      ch.x += ch.vx * dt;
      ch.y += ch.vy * dt;
    }
    this.charms = this.charms.filter((ch) => ch.t > 0);
    if (running) this.core.tick(dt);
    this.handle(this.core.takeEvents());
    this.fx.tick(dt);
    if (this.ending > 0 && (this.ending -= dt) <= 0) this.finish();
    if (running) this.refresh();
    this.draw();
  }

  handle(events) {
    const c = this.core;
    for (const e of events) {
      if (e.t === 'pop') {
        if (!this.demo) play('open');
      }
      if (e.t === 'whiff') {
        play('move');
      }
      if (e.t === 'boop') {
        const [cx, ry] = this.boxPos(e.box);
        const noteIdx = Math.min(9, (e.combo - 1) % 10);
        play('pop', noteIdx);
        if (e.kind === 'gold' && e.done) play('eat');
        else if (e.combo > 0 && e.combo % 5 === 0) play('meow');
        buzz(e.kind === 'gold' ? 14 : 8);
        const coatCol = COATS[e.coat]?.bg || '#FFD670';
        this.fx.burst(cx, ry - 26, [coatCol, '#FFF6D6', '#FFB5C2'], e.kind === 'gold' ? 14 : 9, 170);
        this.spawnCharm(cx, ry - 30, e.kind === 'gold' ? 'star' : 'heart');
        const tag = e.fever ? `+${e.pts} ×2` : `+${e.pts}`;
        this.fx.word(tag, cx, ry - 52, {
          size: e.kind === 'gold' ? 26 : 21,
          color: e.kind === 'gold' || e.fever ? '#FFD670' : '#FFFDF7',
          life: 0.78,
        });
        if (e.combo >= 5 && e.combo % 5 === 0) {
          this.fx.word(`${e.combo} 连拍！`, cx, ry - 76, { size: 19, color: '#FFB08A', life: 0.9 });
        }
      }
      if (e.t === 'fever') {
        play('combo', 5);
        buzz([20, 25, 35]);
        this.fx.shake = 0.35;
        this.fx.word('鱼干狂欢 ×2！', VIEW_W / 2, 92, { size: 30, color: '#FFD670', life: 1.4 });
        this.ui.say('开启鱼干狂欢，分数双倍');
      }
      if (e.t === 'peace') {
        const [cx, ry] = this.boxPos(e.box);
        this.fx.word('好梦 +5', cx, ry - 24, { size: 17, color: '#BFEFFF', life: 0.85 });
      }
      if (e.t === 'wake') {
        const [cx, ry] = this.boxPos(e.box);
        play('angry');
        buzz([40, 30, 60]);
        this.fx.shake = 0.65;
        this.pulse = 0.45;
        this.fx.burst(cx, ry - 24, ['#F3B474', '#FF9C8A', '#FFFDF9'], 16, 190);
        this.fx.word(c.mode === 'classic' ? '吵醒啦 -25' : '喵呜！！', cx, ry - 54, { size: 25, color: '#FF9C8A', life: 1.2 });
        this.ui.say('吵醒胖胖了，连击中断');
      }
      if (e.t === 'escape') {
        const [cx, ry] = this.boxPos(e.box);
        if (c.mode === 'lives') {
          play('miss');
          this.fx.word('偷走鱼干啦', cx, ry - 22, { size: 17, color: '#FFB08A', life: 0.9 });
        }
      }
      if (e.t === 'hurt') {
        this.pulse = 0.45;
        this.ui.say(`还剩 ${c.lives} 颗心`);
      }
      if (e.t === 'heart') {
        play('level');
        this.fx.word('爱心 +1', VIEW_W / 2, 96, { size: 25, color: '#FFB5C2', life: 1.3 });
      }
      if (e.t === 'win' || e.t === 'over') {
        play(e.t === 'win' ? 'win' : 'over');
        this.ending = 0.95;
      }
    }
  }

  refresh() {
    const c = this.core;
    this.ui.set('score', c.score);
    this.ui.set('combo', c.combo > 1 ? `×${c.combo}` : c.combo);
    this.ui.set('best', Math.max(store.best(`whack.${c.mode}`), c.score));
    if (c.mode === 'lives') this.ui.hearts('lives', c.lives, 3);
    else this.ui.set('left', `${Math.ceil(c.left)} 秒`);
  }

  finish() {
    const c = this.core;
    store.del('whack.save');
    const s = c.stats;
    const fresh = store.record(`whack.${c.mode}`, c.score);
    const got = earn({ top: { whackBest: c.score, whackCombo: c.maxCombo } });
    this.ui.result({
      title: c.mode === 'lives' ? '胖胖翻身继续睡' : c.mode === 'zen' ? '呼噜呼噜摸够啦' : '时间到，收起逗猫棒！',
      record: fresh,
      win: c.won || c.score >= 300,
      rows: [
        ['得分', c.score],
        ['拍中馋猫', `${s.booped} 只`],
        ['最高连拍', c.maxCombo],
        c.mode === 'zen' ? ['金鱼干猫', `${s.gold} 只`] : ['安稳好梦', `${s.peaceful} 次`],
      ],
      stickers: got,
      again: () => this.start(c.mode),
    });
  }

  pic(key, w, h, paint) {
    if (!this.cache.has(key)) this.cache.set(key, sprite(w, h, this.k, paint));
    return this.cache.get(key);
  }

  catPic(coat, mood) {
    return this.pic(`cat:${coat}:${mood}`, 92, 92, (g) => drawHead(g, 33, coat, mood));
  }

  boxBackPic() {
    const dark = isDark();
    const edge = dark ? '#090e0c' : INK;
    return this.pic(`back:${dark}`, 136, 90, (g) => {
      // 地板投影
      g.fillStyle = dark ? 'rgba(0,0,0,.42)' : 'rgba(30,42,36,.18)';
      rr(g, -BW * 0.52 + 4, 8, BW * 1.04, 24, 10);
      g.fill();
      // 后翻盖（斜向上敞开）
      g.beginPath();
      g.moveTo(-BW * 0.45, -BD);
      g.lineTo(-BW * 0.39, -BD - 17);
      g.lineTo(BW * 0.39, -BD - 17);
      g.lineTo(BW * 0.45, -BD);
      g.closePath();
      g.fillStyle = dark ? '#5b432c' : '#D9AA74';
      g.fill();
      g.strokeStyle = edge;
      g.lineWidth = 2.4;
      g.lineJoin = 'round';
      g.stroke();
      // 箱口内部暗腔
      g.beginPath();
      g.moveTo(-BW * 0.5, 0);
      g.lineTo(-BW * 0.45, -BD);
      g.lineTo(BW * 0.45, -BD);
      g.lineTo(BW * 0.5, 0);
      g.lineTo(BW * 0.5, 14);
      g.lineTo(-BW * 0.5, 14);
      g.closePath();
      const cav = g.createLinearGradient(0, -BD, 0, 10);
      cav.addColorStop(0, dark ? '#261a10' : '#7A532F');
      cav.addColorStop(1, dark ? '#160f09' : '#4E331B');
      g.fillStyle = cav;
      g.fill();
      g.strokeStyle = edge;
      g.lineWidth = 2.5;
      g.stroke();
      // 内壁折痕线
      g.strokeStyle = dark ? 'rgba(0,0,0,.45)' : 'rgba(40,22,8,.35)';
      g.lineWidth = 1.8;
      g.beginPath();
      g.moveTo(-BW * 0.45, -BD);
      g.lineTo(-BW * 0.42, 6);
      g.moveTo(BW * 0.45, -BD);
      g.lineTo(BW * 0.42, 6);
      g.stroke();
    });
  }

  boxFrontPic(num) {
    const dark = isDark();
    const edge = dark ? '#090e0c' : INK;
    return this.pic(`front:${dark}:${num}`, 142, 92, (g) => {
      g.translate(0, -BH / 2 + 4);
      // 地板硬阴影
      rr(g, -BW / 2 + 4, 5, BW, BH, [4, 4, 11, 11]);
      g.fillStyle = dark ? 'rgba(0,0,0,.45)' : 'rgba(30,42,36,.22)';
      g.fill();

      // 纸箱正面主体
      rr(g, -BW / 2, 0, BW, BH, [3, 3, 10, 10]);
      const front = g.createLinearGradient(0, 0, 0, BH);
      front.addColorStop(0, dark ? '#745539' : '#ECC393');
      front.addColorStop(1, dark ? '#5a4029' : '#D5A26C');
      g.fillStyle = front;
      g.fill();

      // 瓦楞横纹
      g.save();
      g.clip();
      g.strokeStyle = dark ? 'rgba(20,12,6,.24)' : 'rgba(120,72,28,.13)';
      g.lineWidth = 1.5;
      for (let y = 10; y < BH; y += 7) {
        g.beginPath();
        g.moveTo(-BW / 2, y);
        g.lineTo(BW / 2, y);
        g.stroke();
      }
      // 封箱胶带
      g.fillStyle = dark ? 'rgba(235,215,175,.22)' : 'rgba(255,248,225,.58)';
      g.fillRect(-16, 0, 32, 22);
      g.strokeStyle = dark ? 'rgba(255,255,255,.12)' : 'rgba(140,95,45,.22)';
      g.strokeRect(-16, -1, 32, 23);
      g.restore();

      rr(g, -BW / 2, 0, BW, BH, [3, 3, 10, 10]);
      g.strokeStyle = edge;
      g.lineWidth = 2.6;
      g.stroke();

      // 前沿外翻的小纸舌（左右两片）
      for (const s of [-1, 1]) {
        g.beginPath();
        g.moveTo(s * 3, 0);
        g.lineTo(s * (BW / 2 + 2), 0);
        g.lineTo(s * (BW / 2 + 8), 12);
        g.lineTo(s * 6, 11);
        g.closePath();
        g.fillStyle = dark ? '#826142' : '#F4D2A6';
        g.fill();
        g.strokeStyle = edge;
        g.lineWidth = 2.2;
        g.lineJoin = 'round';
        g.stroke();
      }

      // 爪印贴纸
      g.save();
      g.translate(-BW / 2 + 22, BH - 20);
      g.rotate(-0.18);
      drawPaw(g, 16, dark ? 'rgba(35,22,12,.55)' : 'rgba(130,78,36,.38)');
      g.restore();

      // 右下角键位编号 1..9
      rr(g, BW / 2 - 25, BH - 23, 18, 17, 5);
      g.fillStyle = dark ? 'rgba(15,20,18,.42)' : 'rgba(255,253,247,.68)';
      g.fill();
      text(g, String(num), BW / 2 - 16, BH - 14, 12, dark ? '#d5cec0' : '#5A4128', { weight: 800 });
    });
  }

  paintBg() {
    const dark = isDark();
    this.bg = sprite(VIEW_W, VIEW_H, this.k, (g) => {
      g.translate(-VIEW_W / 2, -VIEW_H / 2);
      // 温暖木地板 / 夜间静谧暖棕木地
      const floor = g.createLinearGradient(0, 0, 0, VIEW_H);
      floor.addColorStop(0, dark ? '#1a2320' : '#FFFBF0');
      floor.addColorStop(0.18, dark ? '#1f2622' : '#F7E9D0');
      floor.addColorStop(1, dark ? '#181e1b' : '#EBD4B0');
      g.fillStyle = floor;
      g.fillRect(0, 0, VIEW_W, VIEW_H);

      // 木地板拼接纹理
      g.strokeStyle = dark ? 'rgba(255,255,255,.04)' : 'rgba(145,98,50,.11)';
      g.lineWidth = 2;
      for (let y = 76; y < VIEW_H; y += 54) {
        g.beginPath();
        g.moveTo(0, y);
        g.lineTo(VIEW_W, y);
        g.stroke();
      }
      // 午后窗台斜阳
      g.fillStyle = dark ? 'rgba(245,205,130,.055)' : 'rgba(255,252,224,.46)';
      g.beginPath();
      g.moveTo(36, 0);
      g.lineTo(195, 0);
      g.lineTo(350, VIEW_H);
      g.lineTo(155, VIEW_H);
      g.closePath();
      g.fill();

      // 中央米白地毯垫
      rr(g, 16, 74, VIEW_W - 32, VIEW_H - 90, 22);
      g.fillStyle = dark ? 'rgba(36,48,43,.72)' : 'rgba(255,253,247,.66)';
      g.fill();
      g.strokeStyle = dark ? 'rgba(220,210,190,.12)' : 'rgba(165,125,80,.28)';
      g.lineWidth = 2.5;
      g.setLineDash([8, 7]);
      g.stroke();
      g.setLineDash([]);
    });
  }

  drawNightcap(g) {
    // 胖胖睡觉戴的蓝白条纹小睡帽
    g.save();
    g.translate(2, -26);
    g.rotate(0.15);
    g.beginPath();
    g.moveTo(-25, 4);
    g.quadraticCurveTo(-8, -28, 26, -12);
    g.quadraticCurveTo(14, -2, 22, 6);
    g.quadraticCurveTo(0, 1, -25, 4);
    g.closePath();
    g.fillStyle = '#7E9AD8';
    g.fill();
    g.save();
    g.clip();
    g.strokeStyle = '#FFFDF7';
    g.lineWidth = 4.5;
    for (const x of [-12, 0, 12]) {
      g.beginPath();
      g.moveTo(x, -26);
      g.lineTo(x - 6, 12);
      g.stroke();
    }
    g.restore();
    g.strokeStyle = INK;
    g.lineWidth = 2.2;
    g.lineJoin = 'round';
    g.stroke();
    // 帽檐软边与绒球
    rr(g, -27, 0, 44, 8, 4);
    g.fillStyle = '#FFFDF7';
    g.fill();
    g.stroke();
    g.beginPath();
    g.arc(26, -11, 6.5, 0, Math.PI * 2);
    g.fillStyle = '#FFFDF7';
    g.fill();
    g.stroke();
    g.restore();
  }

  drawVisitor(g, v, cx, ry, bop) {
    const calm = this.ui.calm;
    const rise = v.phase === 'up' ? easePop(v.h) : v.h;
    const py = ry + 48 - rise * 68;
    const sq = bop > 0 ? 1 - Math.sin((bop / 0.18) * Math.PI) * 0.18 : 1;

    g.save();
    // 严格裁剪在纸箱前口沿之上，让小猫真从箱口里钻出来
    g.beginPath();
    g.rect(cx - BW * 0.62, ry - 122, BW * 1.24, 123);
    g.clip();

    g.translate(cx, py);
    g.scale(2 - sq, sq);

    if (v.kind === 'gold' && !v.done) {
      g.beginPath();
      g.arc(0, -2, 41, 0, Math.PI * 2);
      g.fillStyle = 'rgba(255,214,102,.32)';
      g.fill();
    }
    if (v.woken) {
      // 被吵醒炸毛锯齿圈
      g.beginPath();
      for (let i = 0; i < 20; i++) {
        const a = (i / 20) * Math.PI * 2;
        const r = i % 2 ? 46 : 35;
        if (i === 0) g.moveTo(Math.cos(a) * r, Math.sin(a) * r);
        else g.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      g.closePath();
      g.fillStyle = '#F3B474';
      g.fill();
      g.strokeStyle = INK;
      g.lineWidth = 2.4;
      g.stroke();
    }

    // 圆滚滚上半身小肩膀
    const coat = COATS[v.coat] || COATS.punpun;
    g.beginPath();
    g.ellipse(0, 32, 27, 24, 0, 0, Math.PI * 2);
    g.fillStyle = coat.bg;
    g.fill();
    g.strokeStyle = coat.rim;
    g.lineWidth = 2.3;
    g.stroke();

    const pic = this.catPic(v.coat, v.mood);
    g.drawImage(pic, -46, -46, 92, 92);

    if (v.kind === 'sleep' && !v.woken) {
      this.drawNightcap(g);
      const drift = calm ? 0 : (this.clock * 1.4 + v.box) % 1;
      text(g, 'Z', 30 + drift * 8, -28 - drift * 14, 15, '#8EB4F0', { stroke: INK });
      text(g, 'z', 41 + drift * 5, -16 - drift * 10, 12, '#BFD6FA', { stroke: INK });
    } else if (v.kind === 'gold' && !v.done) {
      g.save();
      g.translate(18, 19);
      g.rotate(-0.28 + (calm ? 0 : Math.sin(this.clock * 7) * 0.1));
      drawFish(g, 28, '#FFD34E', '#7A520A');
      g.restore();
      if (v.hp > 1) {
        rr(g, -18, -50, 36, 15, 7);
        g.fillStyle = '#FFD670';
        g.fill();
        g.strokeStyle = INK;
        g.lineWidth = 1.8;
        g.stroke();
        text(g, '×2', 0, -42, 11, '#5A3A00', { weight: 900 });
      }
    } else if (v.kind === 'friend' && !v.done && this.core.mode !== 'zen') {
      g.save();
      g.translate(19, 18);
      g.rotate(-0.22);
      drawFish(g, 21, '#6EC4B7', '#245B53');
      g.restore();
    }

    g.restore();
  }

  drawRimPaws(g, v, cx, ry) {
    if (!v || v.h < 0.72 || v.woken) return;
    const coat = COATS[v.coat] || COATS.punpun;
    const fill = v.coat === 'punpun' || v.coat === 'milk' ? '#FFFDF9' : coat.bg;
    for (const s of [-1, 1]) {
      g.save();
      g.translate(cx + s * 22, ry + 2);
      g.beginPath();
      g.ellipse(0, 0, 8.5, 6.2, 0, 0, Math.PI * 2);
      g.fillStyle = fill;
      g.fill();
      g.strokeStyle = coat.rim;
      g.lineWidth = 2;
      g.stroke();
      g.restore();
    }
  }

  drawWand(g, w) {
    const p = clamp(w.t / 0.28, 0, 1);
    const swing = p < 0.35 ? p / 0.35 : 1 - ((p - 0.35) / 0.65) * 0.45;
    const alpha = p > 0.55 ? 1 - (p - 0.55) / 0.45 : 1;

    g.save();
    g.globalAlpha = alpha;
    g.translate(w.x, w.y);

    // 软噗噗拍击波纹
    g.beginPath();
    g.arc(0, 0, 12 + p * 26, 0, Math.PI * 2);
    g.strokeStyle = w.angry ? '#FF8B7B' : '#FFE08A';
    g.lineWidth = Math.max(1, 3.5 * (1 - p));
    g.stroke();

    // 逗猫棒木杆 + 羽毛 + 粉肉垫绒球头
    g.rotate(0.55 - swing * 0.68);
    g.beginPath();
    g.moveTo(4, 3);
    g.lineTo(54, 42);
    g.strokeStyle = INK;
    g.lineWidth = 8;
    g.lineCap = 'round';
    g.stroke();
    g.strokeStyle = '#D99B5E';
    g.lineWidth = 4.6;
    g.stroke();

    // 彩色小羽毛
    for (const [ang, col] of [[-0.5, '#8FD9C6'], [0.4, '#FFA9A3']]) {
      g.save();
      g.rotate(ang);
      g.beginPath();
      g.ellipse(-10, -4, 11, 5, -0.3, 0, Math.PI * 2);
      g.fillStyle = col;
      g.fill();
      g.strokeStyle = INK;
      g.lineWidth = 1.6;
      g.stroke();
      g.restore();
    }

    // 软乎乎大猫爪绒球
    g.beginPath();
    g.arc(0, 0, 15, 0, Math.PI * 2);
    g.fillStyle = '#FFFDF7';
    g.fill();
    g.strokeStyle = INK;
    g.lineWidth = 2.4;
    g.stroke();
    g.save();
    g.scale(0.95, 0.95);
    drawPaw(g, 19, '#FF94A8');
    g.restore();

    g.restore();
  }

  drawFeverBar(g) {
    const c = this.core;
    const dark = isDark();
    const edge = dark ? '#090e0c' : INK;
    const hot = c.fever > 0;
    const ratio = hot ? clamp(c.fever / FEVER_TIME, 0, 1) : clamp(c.feverMeter / FEVER_MAX, 0, 1);

    const bx = 56;
    const by = 22;
    const bw = VIEW_W - 112;
    const bh = 24;

    rr(g, bx, by, bw, bh, 12);
    g.fillStyle = dark ? '#26322d' : '#EFE5D2';
    g.fill();

    if (ratio > 0) {
      g.save();
      rr(g, bx, by, bw, bh, 12);
      g.clip();
      const fillW = Math.max(16, bw * ratio);
      const grad = g.createLinearGradient(bx, 0, bx + bw, 0);
      grad.addColorStop(0, hot ? '#FFB347' : '#8FD9C6');
      grad.addColorStop(1, hot ? '#FFE066' : '#FFD670');
      g.fillStyle = grad;
      g.fillRect(bx, by, fillW, bh);
      g.restore();
    }

    rr(g, bx, by, bw, bh, 12);
    g.strokeStyle = edge;
    g.lineWidth = 2.4;
    g.stroke();

    g.save();
    g.translate(bx - 16, by + bh / 2);
    g.rotate(-0.2);
    drawFish(g, 24, hot ? '#FFD34E' : '#6EC4B7', edge);
    g.restore();

    const label = hot
      ? `鱼干狂欢 ×2 · ${c.fever.toFixed(1)}s`
      : c.combo >= 2
        ? `连拍 ×${c.combo}（狂欢槽 ${c.feverMeter}/${FEVER_MAX}）`
        : '连拍攒满开启鱼干狂欢';
    text(g, label, VIEW_W / 2, by + bh / 2 + 0.5, 13, hot ? '#FFFDF7' : dark ? '#d7d2c6' : '#4A3B2A', {
      stroke: hot ? edge : undefined,
      weight: 800,
    });
  }

  drawStar(g, x, y, r, color) {
    g.save();
    g.translate(x, y);
    g.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = (i * Math.PI) / 5 - Math.PI / 2;
      const d = i % 2 ? r * 0.45 : r;
      if (i === 0) g.moveTo(Math.cos(a) * d, Math.sin(a) * d);
      else g.lineTo(Math.cos(a) * d, Math.sin(a) * d);
    }
    g.closePath();
    g.fillStyle = color;
    g.fill();
    g.strokeStyle = INK;
    g.lineWidth = 1.6;
    g.stroke();
    g.restore();
  }

  draw() {
    if (!this.k) return;
    if (!this.bg) this.paintBg();
    const g = this.canvas.getContext('2d');
    const c = this.core;

    g.setTransform(1, 0, 0, 1, 0, 0);
    g.drawImage(this.bg, 0, 0);

    const [sx, sy] = this.fx.offset(this.ui.calm);
    g.setTransform(this.k, 0, 0, this.k, sx * this.k, sy * this.k);

    if (c.fever > 0) {
      g.fillStyle = `rgba(255,214,102,${0.12 + (this.ui.calm ? 0 : Math.sin(this.clock * 8) * 0.05)})`;
      g.fillRect(-16, -16, VIEW_W + 32, VIEW_H + 32);
    }

    this.drawFeverBar(g);

    const backPic = this.boxBackPic();
    // 从上排到下排依次画：箱口后壁 -> 箱内钻出的猫 -> 纸箱前壁与扒边小爪
    for (let r = 0; r < 3; r++) {
      for (let col = 0; col < 3; col++) {
        const i = r * 3 + col;
        const cx = COL_X[col];
        const bop = this.bops[i];
        const dy = bop > 0 ? Math.sin((bop / 0.18) * Math.PI) * 3.5 : 0;
        const ry = ROW_Y[r] + dy;

        g.drawImage(backPic, cx - 68, ry - 45, 136, 90);
        const v = c.slots[i];
        if (v && v.h > 0.01) this.drawVisitor(g, v, cx, ry, bop);
        const frontPic = this.boxFrontPic(i + 1);
        g.drawImage(frontPic, cx - 71, ry - 16, 142, 92);
        this.drawRimPaws(g, v, cx, ry);
      }
    }

    for (const ch of this.charms) {
      g.save();
      g.globalAlpha = Math.min(1, ch.t * 2.4);
      if (ch.kind === 'heart') {
        g.translate(ch.x, ch.y);
        heart(g, ch.s, '#FF8DA1');
      } else {
        this.drawStar(g, ch.x, ch.y, ch.s * 0.72, '#FFD670');
      }
      g.restore();
    }

    for (const w of this.wands) this.drawWand(g, w);

    if (this.pulse > 0) {
      g.strokeStyle = `rgba(201,64,56,${this.pulse * 1.4})`;
      g.lineWidth = 14;
      g.strokeRect(0, 0, VIEW_W, VIEW_H);
    }

    this.fx.draw(g, 14, VIEW_W - 14);

    if (MODES[c.mode].limit && c.left <= 5 && c.left > 0 && !this.demo) {
      text(g, String(Math.ceil(c.left)), VIEW_W / 2, 102, 54, '#FFF6D6', { stroke: INK, weight: 900 });
    }
  }
}
