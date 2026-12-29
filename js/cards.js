// 胖胖牌面和牌桌：花色、牌面、牌背、滑动和自适应的桌子，三款卡牌游戏共用
import { INK, drawHead, drawPaw, rr, sprite, text } from './art.js';
import { SUITS, rankName, rankOf, suitOf } from './cards-core.js';
import { Fx } from './fx.js';
import { isDark } from './theme.js';
import { clamp } from './util.js';
import { canvasPoint } from './touch.js';

const TAU = Math.PI * 2;
// 冷色两门、暖色两门，除了颜色，形状也各不相同
export const SUIT_COLORS = ['#24528C', '#CF3B3B', '#5B3FA0', '#C9590F'];
const TINT = ['#DFE9F6', '#FBE0DB', '#E8E1F6', '#FCE6CF'];
const FACE = { 11: 'milk', 12: 'blue', 13: 'punpun' };

export function drawSuit(g, suit, s, color = SUIT_COLORS[suit]) {
  g.save();
  g.lineCap = g.lineJoin = 'round';
  if (suit === 0) drawPaw(g, s * 1.06, color);
  else if (suit === 1) {
    g.beginPath();
    g.arc(0, 0, s * 0.42, 0, TAU);
    g.fillStyle = color;
    g.fill();
    g.save();
    g.clip();
    g.strokeStyle = 'rgba(255,255,255,.85)';
    g.lineWidth = Math.max(0.9, s * 0.065);
    for (const [r, a, b] of [[0.5, 2.7, 3.95], [0.72, 2.75, 3.85], [0.95, 2.82, 3.72]]) {
      g.beginPath();
      g.arc(s * 0.36, s * 0.3, s * r * 0.82, a, b);
      g.stroke();
    }
    g.restore();
    g.strokeStyle = color;
    g.lineWidth = Math.max(1.2, s * 0.085);
    g.beginPath();
    g.moveTo(s * 0.16, s * 0.4);
    g.quadraticCurveTo(s * 0.36, s * 0.54, s * 0.56, s * 0.36);
    g.stroke();
  } else if (suit === 2) {
    // 大圆减去右上方的小圆，两段弧在交点上接好
    const [R, r, d, tilt] = [s * 0.46, s * 0.37, s * 0.22, -0.4];
    const a = Math.acos((R * R + d * d - r * r) / (2 * R * d));
    const b = Math.acos((r * r + d * d - R * R) / (2 * r * d));
    g.beginPath();
    g.arc(0, 0, R, tilt + a, tilt - a + TAU);
    g.arc(Math.cos(tilt) * d, Math.sin(tilt) * d, r, tilt + Math.PI + b, tilt + Math.PI - b, true);
    g.closePath();
    g.fillStyle = color;
    g.fill();
    g.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU;
      const r = i % 2 ? s * 0.055 : s * 0.16;
      g.lineTo(s * 0.3 + Math.cos(a) * r, -s * 0.06 + Math.sin(a) * r);
    }
    g.closePath();
    g.fill();
  } else {
    g.fillStyle = color;
    g.beginPath();
    g.moveTo(s * 0.18, 0);
    g.lineTo(s * 0.54, -s * 0.27);
    g.lineTo(s * 0.46, 0);
    g.lineTo(s * 0.54, s * 0.27);
    g.closePath();
    g.fill();
    g.beginPath();
    g.ellipse(-s * 0.12, 0, s * 0.42, s * 0.27, 0, 0, TAU);
    g.fill();
    g.beginPath();
    g.arc(-s * 0.32, -s * 0.05, s * 0.055, 0, TAU);
    g.fillStyle = '#fff';
    g.fill();
    g.strokeStyle = 'rgba(255,255,255,.85)';
    g.lineWidth = Math.max(0.9, s * 0.06);
    g.beginPath();
    g.arc(-s * 0.2, 0, s * 0.19, -0.9, 0.9);
    g.stroke();
  }
  g.restore();
}

function crown(g, s) {
  g.beginPath();
  g.moveTo(-s * 0.5, s * 0.3);
  g.lineTo(-s * 0.56, -s * 0.26);
  g.lineTo(-s * 0.22, 0);
  g.lineTo(0, -s * 0.4);
  g.lineTo(s * 0.22, 0);
  g.lineTo(s * 0.56, -s * 0.26);
  g.lineTo(s * 0.5, s * 0.3);
  g.closePath();
  g.fillStyle = '#FFD166';
  g.fill();
  g.strokeStyle = INK;
  g.lineWidth = Math.max(1.2, s * 0.13);
  g.lineJoin = 'round';
  g.stroke();
}

function bow(g, s, color) {
  g.fillStyle = color;
  g.strokeStyle = INK;
  g.lineWidth = Math.max(1, s * 0.14);
  g.lineJoin = 'round';
  for (const d of [-1, 1]) {
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(d * s * 0.62, -s * 0.34);
    g.lineTo(d * s * 0.62, s * 0.34);
    g.closePath();
    g.fill();
    g.stroke();
  }
  g.beginPath();
  g.arc(0, 0, s * 0.18, 0, TAU);
  g.fill();
  g.stroke();
}

// 画一张牌，原点在牌中心。fan 为真时小花色放在点数下面，横着叠也看得见
export function paintCard(g, c, w, h, fan = false) {
  const suit = suitOf(c);
  const rank = rankOf(c);
  const col = SUIT_COLORS[suit];
  const dark = isDark();
  const u = w / 56;
  g.save();
  g.translate(-w / 2, -h / 2);
  rr(g, 1, 1, w - 2, h - 2, 7 * u);
  g.fillStyle = dark ? '#EFE6D4' : '#FFFDF7';
  g.fill();
  g.save();
  g.clip();
  // 下半张染成花色的浅色，远看也分得出冷暖
  g.beginPath();
  g.moveTo(0, h * 0.52);
  g.quadraticCurveTo(w * 0.5, h * 0.36, w, h * 0.46);
  g.lineTo(w, h);
  g.lineTo(0, h);
  g.closePath();
  g.fillStyle = TINT[suit];
  g.fill();
  if (dark) {
    g.fillStyle = 'rgba(70,50,20,.1)';
    g.fillRect(0, 0, w, h);
  }
  g.restore();
  const cx = fan ? w * 0.6 : w * 0.5;
  const cy = h * 0.68;
  g.save();
  g.translate(cx, cy);
  if (FACE[rank]) {
    const r = w * (fan ? 0.265 : 0.3);
    drawHead(g, r, FACE[rank], rank === 13 ? 'happy' : 'open');
    if (rank === 13) {
      g.translate(0, -r * 1.02);
      crown(g, r * 0.72);
    } else {
      g.translate(rank === 12 ? r * 0.62 : 0, rank === 12 ? -r * 0.72 : r * 1.0);
      bow(g, r * 0.62, col);
    }
  } else {
    if (rank === 1) {
      g.beginPath();
      g.arc(0, 0, w * 0.32, 0, TAU);
      g.fillStyle = '#FFD166';
      g.fill();
      g.strokeStyle = INK;
      g.lineWidth = 1.6 * u;
      g.stroke();
    }
    drawSuit(g, suit, w * (rank === 1 ? 0.44 : 0.52));
  }
  g.restore();
  const name = rankName(rank);
  text(g, name, w * 0.245, h * 0.195, (name.length > 1 ? 21 : 25) * u, col, { weight: 900 });
  g.save();
  g.translate(fan ? w * 0.245 : w * 0.76, fan ? h * 0.43 : h * 0.18);
  drawSuit(g, suit, 17 * u);
  g.restore();
  rr(g, 1, 1, w - 2, h - 2, 7 * u);
  g.strokeStyle = dark ? '#0b110f' : INK;
  g.lineWidth = 1.8 * u;
  g.stroke();
  g.restore();
}

export function paintBack(g, w, h) {
  const dark = isDark();
  const u = w / 56;
  g.save();
  g.translate(-w / 2, -h / 2);
  rr(g, 1, 1, w - 2, h - 2, 7 * u);
  g.fillStyle = dark ? '#EFE6D4' : '#FFFDF7';
  g.fill();
  rr(g, 4.5 * u, 4.5 * u, w - 9 * u, h - 9 * u, 4.5 * u);
  g.fillStyle = dark ? '#3F7C6A' : '#7CC7B2';
  g.fill();
  g.save();
  g.clip();
  for (let y = 0; y < 5; y++) {
    for (let x = 0; x < 4; x++) {
      g.save();
      g.translate((x + (y % 2) * 0.5) * w * 0.3, (y + 0.4) * h * 0.21);
      g.rotate(-0.35);
      drawPaw(g, 9 * u, 'rgba(255,255,255,.42)');
      g.restore();
    }
  }
  g.restore();
  g.save();
  g.translate(w / 2, h / 2 + 2 * u);
  drawHead(g, w * 0.23, 'punpun', 'sleep');
  g.restore();
  rr(g, 1, 1, w - 2, h - 2, 7 * u);
  g.strokeStyle = dark ? '#0b110f' : INK;
  g.lineWidth = 1.8 * u;
  g.stroke();
  g.restore();
}

// 每张牌记着自己现在画在哪儿，慢慢滑到该去的地方
export class Glide {
  constructor() {
    this.at = new Map();
  }

  put(id, x, y) {
    this.at.set(id, { x, y });
  }

  // 返回这一帧该画的位置；没见过的牌从 from 出发
  to(id, x, y, dt, { from, speed = 15, calm = false } = {}) {
    let p = this.at.get(id);
    if (!p) this.at.set(id, (p = from ? { x: from[0], y: from[1] } : { x, y }));
    if (calm) {
      p.x = x;
      p.y = y;
    } else {
      const k = 1 - Math.exp(-speed * dt);
      p.x += (x - p.x) * k;
      p.y += (y - p.y) * k;
      if (Math.abs(x - p.x) + Math.abs(y - p.y) < 0.4) {
        p.x = x;
        p.y = y;
      }
    }
    return p;
  }

  clear() {
    this.at.clear();
  }
}

// 三张桌子共用的部分。画布按能用的地方选竖桌或横桌，坐标都用 this.W × this.H
export class CardTable {
  constructor({ canvas, ui }) {
    this.canvas = canvas;
    this.ui = ui;
    this.fx = new Fx();
    this.cache = new Map();
    this.glide = new Glide();
    this.bg = null;
    this.clock = 0;
    this.dt = 0;
    this.ending = 0;
    this.demo = true;
    this.padFlags = '';
    this.W = 428;
    this.H = 600;
    this.wide = false;
    this.k = 0;
    this.zones = []; // 画的时候登记能点的地方，后画的在上面
    this.bindPointer();
  }

  layout(aw, ah, dpr) {
    const r = aw / ah;
    this.wide = r > 1.15;
    if (this.wide) {
      this.H = 480;
      this.W = Math.round(clamp(480 * r, 600, 880));
    } else {
      this.W = 428;
      this.H = Math.round(clamp(428 / r, 520, 740));
    }
    const css = Math.min(aw / this.W, ah / this.H, 1.6);
    this.canvas.style.width = `${Math.floor(this.W * css)}px`;
    this.canvas.style.height = `${Math.floor(this.H * css)}px`;
    this.k = css * dpr;
    this.canvas.width = Math.round(this.W * this.k);
    this.canvas.height = Math.round(this.H * this.k);
    this.cache.clear();
    this.bg = null;
    this.glide.clear();
    this.arrange?.();
  }

  resetTable() {
    this.cancelTouch?.();
    this.demo = false;
    this.fx.clear();
    this.glide.clear();
    this.ending = 0;
    this.padFlags = '';
  }

  art(key, w, h, paint) {
    const id = `${key}:${w}:${h}`;
    if (!this.cache.has(id)) this.cache.set(id, sprite(w + 4, h + 4, this.k, paint));
    return this.cache.get(id);
  }

  // x y 是牌的左上角
  card(g, c, x, y, w, h, { up = true, fan = false, glow, dim = false, rot = 0, scale = 1, lift = 0, alpha = 1 } = {}) {
    const img = up ? this.art(`c${c}${fan ? 'f' : ''}`, w, h, (q) => paintCard(q, c, w, h, fan)) : this.art('back', w, h, (q) => paintBack(q, w, h));
    g.save();
    if (alpha < 1) g.globalAlpha = alpha;
    g.translate(x + w / 2, y + h / 2);
    if (rot) g.rotate(rot);
    if (scale !== 1) g.scale(scale, scale);
    if (lift) {
      rr(g, -w / 2 + lift * 0.5, -h / 2 + lift, w, h, w / 8);
      g.fillStyle = 'rgba(20,26,22,.24)';
      g.fill();
    }
    if (glow) {
      rr(g, -w / 2 - 2.5, -h / 2 - 2.5, w + 5, h + 5, w / 7 + 2);
      g.fillStyle = glow;
      g.fill();
    }
    g.drawImage(img, -w / 2 - 2, -h / 2 - 2, w + 4, h + 4);
    if (dim) {
      rr(g, -w / 2 + 1, -h / 2 + 1, w - 2, h - 2, w / 8);
      g.fillStyle = 'rgba(24,32,28,.34)';
      g.fill();
    }
    g.restore();
  }

  // 空位：虚线框
  slot(g, x, y, w, h, { suit = -1, label = '' } = {}) {
    const dark = isDark();
    rr(g, x + 1, y + 1, w - 2, h - 2, w / 8);
    g.fillStyle = dark ? 'rgba(255,255,255,.05)' : 'rgba(255,255,255,.3)';
    g.fill();
    g.strokeStyle = dark ? 'rgba(230,223,210,.3)' : 'rgba(30,42,36,.36)';
    g.lineWidth = 1.6;
    g.setLineDash([5, 4]);
    g.stroke();
    g.setLineDash([]);
    if (suit >= 0) {
      g.save();
      g.translate(x + w / 2, y + h / 2);
      drawSuit(g, suit, w * 0.46, dark ? 'rgba(230,223,210,.3)' : 'rgba(30,42,36,.26)');
      g.restore();
    }
    if (label) text(g, label, x + w / 2, y + h / 2, 13, dark ? 'rgba(230,223,210,.65)' : 'rgba(30,42,36,.6)', { weight: 700 });
  }

  // 画布里的按钮，返回同一个矩形方便登记
  button(g, label, x, y, w, h, { main = false, off = false, sub = '', size = 15 } = {}) {
    const dark = isDark();
    g.save();
    if (off) g.globalAlpha = 0.5;
    rr(g, x + 2, y + 3, w, h, 11);
    g.fillStyle = dark ? '#070b09' : INK;
    g.fill();
    rr(g, x, y, w, h, 11);
    g.fillStyle = main ? '#F0B45E' : dark ? '#29352F' : '#FFFDF7';
    g.fill();
    g.strokeStyle = dark ? '#070b09' : INK;
    g.lineWidth = 2;
    g.stroke();
    const ink = main ? INK : dark ? '#EFE8D8' : INK;
    text(g, label, x + w / 2, y + h / 2 + (sub ? -9 : 1), size, ink, { weight: 800 });
    if (sub) text(g, sub, x + w / 2, y + h / 2 + 11, 12.5, main ? INK : dark ? '#A9B5AC' : '#5A6256', { weight: 600 });
    g.restore();
  }

  zone(x, y, w, h, data) {
    this.zones.push({ x, y, w, h, ...data });
  }

  hit(px, py) {
    for (let i = this.zones.length - 1; i >= 0; i--) {
      const z = this.zones[i];
      if (px >= z.x && py >= z.y && px < z.x + z.w && py < z.y + z.h) return z;
    }
    return null;
  }

  // 子类实现 down(px, py, type) move(px, py) up(px, py, moved) drop() 里用得到的几个
  bindPointer() {
    let live = null;
    this.cancelTouch = () => {
      live = null;
      this.drop?.();
    };
    const at = (e) => canvasPoint(this.canvas, e, this.W, this.H);
    this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    this.canvas.addEventListener('pointerdown', (e) => {
      if (!this.ui.running() || e.button !== 0 || live) return;
      const [x, y] = at(e);
      live = { id: e.pointerId, x, y, moved: false };
      try {
        this.canvas.setPointerCapture(e.pointerId);
      } catch (_) {}
      this.down?.(x, y, e.pointerType);
    });
    this.canvas.addEventListener('pointermove', (e) => {
      if (!this.ui.running()) return;
      const [x, y] = at(e);
      if (!live) {
        if (e.pointerType === 'mouse') this.over?.(x, y);
        return;
      }
      if (live.id !== e.pointerId) return;
      if (!live.moved && Math.hypot(x - live.x, y - live.y) > 9) live.moved = true;
      if (live.moved) this.move?.(x, y, live);
    });
    this.canvas.addEventListener('pointerup', (e) => {
      if (live?.id !== e.pointerId) return;
      const q = live;
      live = null;
      if (this.ui.running()) this.up?.(...at(e), q.moved, q, e.pointerType);
    });
    this.canvas.addEventListener('pointercancel', (e) => {
      if (live?.id === e.pointerId) this.cancelTouch();
    });
    this.canvas.addEventListener('pointerleave', () => {
      if (!live) this.over?.(-1, -1);
    });
  }

  paintFelt([day0, day1], [night0, night1], stripe = isDark() ? 'rgba(255,255,255,.028)' : 'rgba(255,255,255,.3)') {
    const dark = isDark();
    this.bg = sprite(this.W, this.H, this.k, (g) => {
      g.translate(-this.W / 2, -this.H / 2);
      const wash = g.createLinearGradient(0, 0, 0, this.H);
      wash.addColorStop(0, dark ? night0 : day0);
      wash.addColorStop(1, dark ? night1 : day1);
      g.fillStyle = wash;
      g.fillRect(0, 0, this.W, this.H);
      g.strokeStyle = stripe;
      g.lineWidth = 1.4;
      g.beginPath();
      for (let i = -this.H; i < this.W; i += 16) {
        g.moveTo(i, 0);
        g.lineTo(i + this.H, this.H);
      }
      g.stroke();
      rr(g, 7, 7, this.W - 14, this.H - 14, 12);
      g.strokeStyle = dark ? 'rgba(255,255,255,.09)' : 'rgba(30,42,36,.17)';
      g.lineWidth = 1.6;
      g.setLineDash([7, 5]);
      g.stroke();
      g.setLineDash([]);
    });
  }

  // 开始画一帧：铺底、归零坐标、清掉上一帧登记的点按区
  openFrame() {
    if (!this.bg) this.paintBg();
    const g = this.canvas.getContext('2d');
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.drawImage(this.bg, 0, 0);
    const [sx, sy] = this.fx.offset(this.ui.calm);
    g.setTransform(this.k, 0, 0, this.k, sx * this.k, sy * this.k);
    this.zones = [];
    return g;
  }

  setPads(flags) {
    const key = JSON.stringify(flags);
    if (key === this.padFlags) return;
    this.padFlags = key;
    for (const [id, f] of Object.entries(flags)) this.ui.pad(id, f);
  }
}

// 一行写不下就折行，返回画了几行
export function wrapText(g, str, x, y, width, size, color, { weight = 600, line = 1.4, align = 'left' } = {}) {
  g.font = `${weight} ${size}px system-ui`;
  const rows = [''];
  for (const ch of str) {
    if (ch === '\n' || g.measureText(rows[rows.length - 1] + ch).width > width) {
      // 句读不放在行首
      if (ch !== '\n' && '，。；：、！？）'.includes(ch)) rows[rows.length - 1] += ch;
      else rows.push(ch === '\n' ? '' : ch);
    } else rows[rows.length - 1] += ch;
  }
  rows.forEach((r, i) => text(g, r, x, y + i * size * line, size, color, { weight, align }));
  return rows.length;
}

export const suitName = (s) => SUITS[s].name;
