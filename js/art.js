// 所有画出来的东西：胖胖的脸、长条猫、水果。沿用《合成大胖胖》的毛色和深色描边
const TAU = Math.PI * 2;
export const INK = '#1e2a24';
export const FONT = '"PingFang SC","Hiragino Sans GB","Microsoft YaHei","WenQuanYi Zen Hei",system-ui,sans-serif';

export function rr(g, x, y, w, h, r) {
  const c = (typeof r === 'number' ? [r, r, r, r] : r).map((v) => Math.max(0, Math.min(v, w / 2, h / 2)));
  g.beginPath();
  g.moveTo(x + c[0], y);
  g.lineTo(x + w - c[1], y);
  g.arcTo(x + w, y, x + w, y + c[1], c[1]);
  g.lineTo(x + w, y + h - c[2]);
  g.arcTo(x + w, y + h, x + w - c[2], y + h, c[2]);
  g.lineTo(x + c[3], y + h);
  g.arcTo(x, y + h, x, y + h - c[3], c[3]);
  g.lineTo(x, y + c[0]);
  g.arcTo(x, y, x + c[0], y, c[0]);
  g.closePath();
}

const dot = (g, x, y, r, fill) => {
  g.beginPath();
  g.arc(x, y, r, 0, TAU);
  g.fillStyle = fill;
  g.fill();
};
const oval = (g, x, y, a, b, rot = 0) => {
  g.beginPath();
  g.ellipse(x, y, a, b, rot, 0, TAU);
};

// 毛色。punpun 是胖胖本尊，其余是他的朋友
export const COATS = {
  punpun: { bg: '#E9C69D', dark: '#C69970', rim: '#523722', eye: '#DC9A38', face: '#FFFDF9' },
  milk: { bg: '#FFFDF6', dark: '#E3D6BE', rim: '#5A4A3A', eye: '#5B9BC4' },
  blue: { bg: '#9DB8D2', dark: '#6F8FAE', rim: '#2C4056', eye: '#E3A23C' },
  cocoa: { bg: '#B98A62', dark: '#8A5F3C', rim: '#3E2616', eye: '#8FC1D8' },
  sesame: { bg: '#6A6478', dark: '#474256', rim: '#221E2E', eye: '#F0C245', line: '#F1E9DC' },
  peach: { bg: '#FFA9A3', dark: '#E67D78', rim: '#7D352D', eye: '#7D352D' },
  mint: { bg: '#8FD9C6', dark: '#5BB59F', rim: '#22594C', eye: '#22594C' },
};

// 五官。r 是头的半径，原点在头中心
// k 放大眼睛，格子里的小脸用得上
export function drawFace(g, r, coat, mood = 'open', k = 1) {
  const c = COATS[coat];
  const line = c.line || c.rim;
  const ex = r * 0.34;
  const ey = -r * 0.04;
  const lw = Math.max(1.4, r * 0.07 * (k > 1 ? 1.35 : 1));
  g.lineCap = g.lineJoin = 'round';
  g.globalAlpha = 0.5;
  for (const s of [-1, 1]) {
    oval(g, s * r * 0.54, r * 0.22, r * 0.15, r * 0.09);
    g.fillStyle = '#FF7F86';
    g.fill();
  }
  g.globalAlpha = 1;
  g.strokeStyle = line;
  g.lineWidth = lw;
  for (const s of [-1, 1]) {
    const x = s * ex;
    if (mood === 'sleep') {
      g.beginPath();
      g.arc(x, ey - r * 0.02, r * 0.14 * k, 0.25, Math.PI - 0.25);
      g.stroke();
    } else if (mood === 'happy') {
      g.beginPath();
      g.arc(x, ey + r * 0.08, r * 0.14 * k, Math.PI + 0.3, -0.3);
      g.stroke();
    } else if (mood === 'shock') {
      const q = r * 0.12 * k;
      g.beginPath();
      g.moveTo(x + s * q, ey - q);
      g.lineTo(x - s * q * 0.8, ey);
      g.lineTo(x + s * q, ey + q);
      g.stroke();
    } else {
      dot(g, x, ey, r * 0.165 * k, c.rim);
      dot(g, x, ey, r * 0.13 * k, c.eye);
      oval(g, x, ey, r * k * (mood === 'angry' ? 0.04 : 0.085), r * 0.115 * k);
      g.fillStyle = '#1d1410';
      g.fill();
      dot(g, x - r * 0.045 * k, ey - r * 0.05 * k, r * 0.045 * k, '#fff');
      if (mood === 'angry') {
        g.beginPath();
        g.moveTo(x + s * r * 0.2, ey - r * 0.3);
        g.lineTo(x - s * r * 0.17, ey - r * 0.13);
        g.lineWidth = lw * 1.3;
        g.stroke();
        g.lineWidth = lw;
      }
    }
  }
  // 鼻子和嘴
  const ny = r * 0.2;
  g.beginPath();
  g.moveTo(-r * 0.09, ny - r * 0.04);
  g.quadraticCurveTo(0, ny - r * 0.08, r * 0.09, ny - r * 0.04);
  g.quadraticCurveTo(0, ny + r * 0.1, -r * 0.09, ny - r * 0.04);
  g.fillStyle = '#F0788A';
  g.fill();
  g.strokeStyle = line;
  g.lineWidth = lw * 0.8;
  if (mood === 'angry' || mood === 'shock') {
    oval(g, 0, ny + r * 0.24, r * 0.13, r * (mood === 'angry' ? 0.14 : 0.1));
    g.fillStyle = '#8E2F36';
    g.fill();
    g.stroke();
  } else {
    g.beginPath();
    g.moveTo(-r * 0.17, ny + r * 0.1);
    g.quadraticCurveTo(-r * 0.08, ny + r * 0.2, 0, ny + r * 0.07);
    g.quadraticCurveTo(r * 0.08, ny + r * 0.2, r * 0.17, ny + r * 0.1);
    g.stroke();
  }
  if (r > 26) {
    g.globalAlpha = 0.5;
    g.lineWidth = Math.max(1, r * 0.03);
    for (const s of [-1, 1]) {
      g.beginPath();
      g.moveTo(s * r * 0.62, ny + r * 0.03);
      g.lineTo(s * r * 0.98, ny - r * 0.03);
      g.moveTo(s * r * 0.62, ny + r * 0.13);
      g.lineTo(s * r * 0.96, ny + r * 0.2);
      g.stroke();
    }
    g.globalAlpha = 1;
  }
}

function ears(g, r, c, w = 1) {
  g.lineJoin = 'round';
  for (const s of [-1, 1]) {
    g.beginPath();
    g.moveTo(s * r * 0.86 * w, -r * 0.4);
    g.quadraticCurveTo(s * r * 0.98 * w, -r * 1.02, s * r * 0.76 * w, -r * 1.12);
    g.quadraticCurveTo(s * r * 0.46 * w, -r * 1.02, s * r * 0.24 * w, -r * 0.8);
    g.closePath();
    g.fillStyle = c.dark;
    g.fill();
    g.strokeStyle = c.rim;
    g.lineWidth = Math.max(1.6, r * 0.07);
    g.stroke();
    g.beginPath();
    g.moveTo(s * r * 0.78 * w, -r * 0.6);
    g.quadraticCurveTo(s * r * 0.84 * w, -r * 0.92, s * r * 0.73 * w, -r * 0.96);
    g.quadraticCurveTo(s * r * 0.54 * w, -r * 0.92, s * r * 0.42 * w, -r * 0.78);
    g.closePath();
    g.fillStyle = '#FFAEC0';
    g.fill();
  }
}

// 整颗猫头
export function drawHead(g, r, coat = 'punpun', mood = 'open') {
  const c = COATS[coat];
  ears(g, r, c);
  g.save();
  oval(g, 0, 0, r * 1.06, r * 0.94);
  const lit = g.createRadialGradient(-r * 0.3, -r * 0.4, r * 0.1, 0, 0, r * 1.1);
  lit.addColorStop(0, c.bg);
  lit.addColorStop(0.75, c.bg);
  lit.addColorStop(1, c.dark);
  g.fillStyle = lit;
  g.fill();
  g.clip();
  if (c.face) {
    // 倒 V 的白包子脸
    g.beginPath();
    g.moveTo(0, -r * 0.42);
    g.quadraticCurveTo(r * 0.12, r * 0.02, r * 1.1, r * 0.2);
    g.lineTo(r * 1.1, r * 1.1);
    g.lineTo(-r * 1.1, r * 1.1);
    g.lineTo(-r * 1.1, r * 0.2);
    g.quadraticCurveTo(-r * 0.12, r * 0.02, 0, -r * 0.42);
    g.fillStyle = c.face;
    g.fill();
  }
  g.strokeStyle = c.dark;
  g.lineCap = 'round';
  g.lineWidth = r * 0.08;
  for (const x of [-0.24, 0, 0.24]) {
    g.beginPath();
    g.moveTo(x * r * 1.2, -r * 0.86);
    g.lineTo(x * r * 0.9, -r * (x ? 0.6 : 0.54));
    g.stroke();
  }
  g.restore();
  oval(g, 0, 0, r * 1.06, r * 0.94);
  g.strokeStyle = c.rim;
  g.lineWidth = Math.max(1.8, r * 0.065);
  g.stroke();
  drawFace(g, r, coat, mood);
}

// 揣手趴着的胖胖，原点在肚子底部中间，w 是身体宽
export function drawLoaf(g, w, mood = 'open') {
  const c = COATS.punpun;
  const h = w * 0.56;
  g.save();
  g.lineJoin = g.lineCap = 'round';
  g.lineWidth = Math.max(2, w * 0.018);
  // 尾巴
  g.beginPath();
  g.moveTo(w * 0.4, -h * 0.12);
  g.quadraticCurveTo(w * 0.66, -h * 0.06, w * 0.6, -h * 0.42);
  g.strokeStyle = c.rim;
  g.lineWidth = w * 0.125;
  g.stroke();
  g.strokeStyle = c.dark;
  g.lineWidth = w * 0.09;
  g.stroke();
  // 身子
  const body = () => {
    g.beginPath();
    g.moveTo(-w * 0.44, 0);
    g.bezierCurveTo(-w * 0.58, -h * 0.7, -w * 0.3, -h, 0, -h);
    g.bezierCurveTo(w * 0.34, -h, w * 0.6, -h * 0.66, w * 0.46, 0);
    g.closePath();
  };
  body();
  g.fillStyle = c.bg;
  g.fill();
  g.save();
  g.clip();
  g.fillStyle = c.face;
  oval(g, -w * 0.08, h * 0.02, w * 0.36, h * 0.52);
  g.fill();
  g.strokeStyle = c.dark;
  g.lineWidth = w * 0.03;
  for (const [x, y] of [[0.3, -0.92], [0.38, -0.76], [0.45, -0.58]]) {
    g.beginPath();
    g.moveTo(w * x, h * y);
    g.lineTo(w * (x - 0.1), h * (y + 0.2));
    g.stroke();
  }
  g.restore();
  body();
  g.strokeStyle = c.rim;
  g.lineWidth = Math.max(2, w * 0.018);
  g.stroke();
  for (const x of [-0.19, 0.03]) {
    oval(g, w * x, -h * 0.05, w * 0.09, h * 0.1);
    g.fillStyle = '#fff';
    g.fill();
    g.stroke();
  }
  g.translate(-w * 0.09, -h * 0.78);
  drawHead(g, w * 0.265, 'punpun', mood);
  g.restore();
}

// ---------- 长条猫 ----------
export const KIND_COAT = { I: 'blue', J: 'sesame', L: 'punpun', O: 'milk', S: 'mint', T: 'cocoa', Z: 'peach' };

// 一格身体。l 是和四周哪几格连着（1上 2右 4下 8左），O 形四格抱成一团，中间不留缝
export function drawBody(g, x, y, s, k, l, p) {
  const c = COATS[KIND_COAT[k]];
  const m = s * 0.04;
  const [n, e, b, w] = [l & 1, l & 2, l & 4, l & 8];
  const x0 = x + (w ? -0.5 : m);
  const y0 = y + (n ? -0.5 : m);
  const x1 = x + s + (e ? 0.5 : -m);
  const y1 = y + s + (b ? 0.5 : -m);
  const r = s * 0.36;
  const R = [n || w ? 0 : r, n || e ? 0 : r, b || e ? 0 : r, b || w ? 0 : r];
  rr(g, x0, y0, x1 - x0, y1 - y0, R);
  g.fillStyle = c.bg;
  g.fill();
  g.save();
  g.clip();
  // 底边一道暗，顶边一道亮，光从上面来
  if (!b) {
    g.fillStyle = c.dark;
    g.fillRect(x0, y1 - s * 0.16, x1 - x0, s * 0.16);
  }
  if (!n) {
    g.fillStyle = 'rgba(255,255,255,.34)';
    g.fillRect(x0, y0, x1 - x0, s * 0.13);
  }
  g.strokeStyle = c.dark;
  g.lineCap = 'round';
  g.lineWidth = s * 0.09;
  if (p === 1 || p === 2) {
    // 背上的花纹顺着身体方向
    const flat = (e || w) && !(n && b);
    for (const d of [0.32, 0.6]) {
      g.beginPath();
      if (flat) {
        g.moveTo(x + s * d, y + s * 0.14);
        g.lineTo(x + s * (d + 0.06), y + s * 0.4);
      } else {
        g.moveTo(x + s * 0.14, y + s * d);
        g.lineTo(x + s * 0.4, y + s * (d + 0.06));
      }
      g.stroke();
    }
  } else if (p === 3) {
    // 最后一格露出肉垫
    g.fillStyle = k === 'O' ? '#F7A9B4' : 'rgba(255,255,255,.72)';
    oval(g, x + s * 0.5, y + s * 0.58, s * 0.16, s * 0.13);
    g.fill();
    for (const [a, q] of [[-0.2, 0.38], [0, 0.31], [0.2, 0.38]]) dot(g, x + s * (0.5 + a), y + s * q, s * 0.065, g.fillStyle);
  }
  g.restore();
  // 只描没有相连的边
  g.strokeStyle = c.rim;
  g.lineWidth = Math.max(1.2, s * 0.065);
  g.lineCap = 'round';
  g.beginPath();
  if (!n) {
    g.moveTo(x0 + (R[0] || 0), y0);
    g.lineTo(x1 - R[1], y0);
  }
  if (R[1]) {
    g.moveTo(x1 - R[1], y0);
    g.arcTo(x1, y0, x1, y0 + R[1], R[1]);
  }
  if (!e) {
    g.moveTo(x1, y0 + R[1]);
    g.lineTo(x1, y1 - R[2]);
  }
  if (R[2]) {
    g.moveTo(x1, y1 - R[2]);
    g.arcTo(x1, y1, x1 - R[2], y1, R[2]);
  }
  if (!b) {
    g.moveTo(x1 - R[2], y1);
    g.lineTo(x0 + R[3], y1);
  }
  if (R[3]) {
    g.moveTo(x0 + R[3], y1);
    g.arcTo(x0, y1, x0, y1 - R[3], R[3]);
  }
  if (!w) {
    g.moveTo(x0, y1 - R[3]);
    g.lineTo(x0, y0 + R[0]);
  }
  if (R[0]) {
    g.moveTo(x0, y0 + R[0]);
    g.arcTo(x0, y0, x0 + R[0], y0, R[0]);
  }
  g.stroke();
}

// 头那一格：耳朵探出格子一点，脸永远是正的
export function drawBlockFace(g, x, y, s, k, mood) {
  const coat = KIND_COAT[k];
  const c = COATS[coat];
  g.save();
  g.translate(x + s / 2, y + s * 0.54);
  const r = s * 0.48;
  ears(g, r, c);
  if (c.face) {
    g.beginPath();
    g.moveTo(0, -r * 0.3);
    g.quadraticCurveTo(r * 0.1, r * 0.05, r * 0.78, r * 0.2);
    g.quadraticCurveTo(r * 0.7, r * 0.74, 0, r * 0.74);
    g.quadraticCurveTo(-r * 0.7, r * 0.74, -r * 0.78, r * 0.2);
    g.quadraticCurveTo(-r * 0.1, r * 0.05, 0, -r * 0.3);
    g.fillStyle = c.face;
    g.fill();
  }
  drawFace(g, r, coat, mood, 1.4);
  g.restore();
}

// ---------- 水果 ----------
const RIND = { gold: ['#F6C83C', '#D49A14'], ice: ['#A9DDF0', '#5FA9CC'], melon: ['#6FB55A', '#2F6E3A'] };

function shine(g, r) {
  g.save();
  oval(g, -r * 0.36, -r * 0.44, r * 0.3, r * 0.15, -0.6);
  g.fillStyle = 'rgba(255,255,255,.55)';
  g.fill();
  dot(g, -r * 0.62, -r * 0.14, r * 0.06, 'rgba(255,255,255,.5)');
  g.restore();
}

// 没切开的样子
export function drawFruit(g, type, r) {
  g.save();
  g.lineJoin = g.lineCap = 'round';
  const line = Math.max(2, r * 0.06);
  if (RIND[type]) {
    const [bg, dark] = RIND[type];
    dot(g, 0, 0, r, bg);
    g.save();
    g.beginPath();
    g.arc(0, 0, r, 0, TAU);
    g.clip();
    g.strokeStyle = dark;
    g.lineWidth = r * 0.15;
    for (const k of [-0.95, -0.5, 0, 0.5, 0.95]) {
      g.beginPath();
      g.moveTo(k * r * 0.35, -r * 1.05);
      for (let i = 1; i <= 8; i++) {
        const y = -r * 1.05 + (i * r * 2.1) / 8;
        const bulge = Math.sqrt(Math.max(0, 1 - (y / r) ** 2));
        g.lineTo(k * r * (0.35 + 0.72 * bulge) + (i % 2 ? 1 : -1) * r * 0.05, y);
      }
      g.stroke();
    }
    g.fillStyle = 'rgba(30,20,8,.14)';
    g.beginPath();
    g.arc(0, 0, r, 0, TAU);
    g.arc(-r * 0.18, -r * 0.2, r * 1.02, 0, TAU, true);
    g.fill();
    g.restore();
    g.beginPath();
    g.moveTo(0, -r * 0.96);
    g.quadraticCurveTo(r * 0.04, -r * 1.2, r * 0.22, -r * 1.2);
    g.strokeStyle = '#4C6B2B';
    g.lineWidth = r * 0.1;
    g.stroke();
  } else if (type === 'dragon') {
    g.fillStyle = '#7DBE4B';
    for (let i = 0; i < 9; i++) {
      g.save();
      g.rotate((i / 9) * TAU);
      g.beginPath();
      g.moveTo(-r * 0.2, -r * 0.86);
      g.quadraticCurveTo(-r * 0.02, -r * 1.06, r * 0.12, -r * 1.26);
      g.quadraticCurveTo(r * 0.24, -r * 1.02, r * 0.2, -r * 0.84);
      g.fill();
      g.strokeStyle = '#7E1746';
      g.lineWidth = line * 0.7;
      g.stroke();
      g.restore();
    }
    dot(g, 0, 0, r, '#E8458F');
    g.strokeStyle = '#B92A6C';
    g.lineWidth = r * 0.09;
    for (const [a, b] of [[-0.45, -0.2], [0.2, -0.45], [0.45, 0.25], [-0.2, 0.45]]) {
      g.beginPath();
      g.arc(a * r, b * r, r * 0.24, 0.4, 2.4);
      g.stroke();
    }
  } else if (type === 'lemon') {
    g.beginPath();
    g.moveTo(-r * 1.25, 0);
    g.bezierCurveTo(-r * 0.95, -r * 0.2, -r * 0.8, -r * 0.92, 0, -r * 0.92);
    g.bezierCurveTo(r * 0.8, -r * 0.92, r * 0.95, -r * 0.2, r * 1.25, 0);
    g.bezierCurveTo(r * 0.95, r * 0.2, r * 0.8, r * 0.92, 0, r * 0.92);
    g.bezierCurveTo(-r * 0.8, r * 0.92, -r * 0.95, r * 0.2, -r * 1.25, 0);
    g.fillStyle = '#FBE04B';
    g.fill();
    g.strokeStyle = '#8A6A10';
    g.lineWidth = line;
    g.stroke();
    shine(g, r * 0.9);
    g.restore();
    return;
  } else {
    const [bg, dark] = { orange: ['#FBA53B', '#E27F14'], peach: ['#FFC1B0', '#F3867F'], kiwi: ['#A98250', '#7C5A31'] }[type];
    const lit = g.createRadialGradient(-r * 0.3, -r * 0.35, r * 0.1, 0, 0, r);
    lit.addColorStop(0, bg);
    lit.addColorStop(0.65, bg);
    lit.addColorStop(1, dark);
    dot(g, 0, 0, r, lit);
    if (type === 'peach') {
      g.beginPath();
      g.moveTo(r * 0.05, -r * 0.95);
      g.quadraticCurveTo(-r * 0.42, 0, r * 0.08, r * 0.92);
      g.strokeStyle = '#DD6B69';
      g.lineWidth = r * 0.07;
      g.stroke();
    }
    if (type !== 'kiwi') {
      g.save();
      g.translate(r * 0.1, -r * 0.92);
      g.rotate(-0.5);
      oval(g, r * 0.26, 0, r * 0.3, r * 0.13);
      g.fillStyle = '#6FAE4A';
      g.fill();
      g.strokeStyle = '#33602A';
      g.lineWidth = line * 0.6;
      g.stroke();
      g.restore();
    } else {
      g.strokeStyle = dark;
      g.lineWidth = r * 0.05;
      for (let i = 0; i < 16; i++) {
        const a = i * 2.4;
        const d = r * (0.25 + (i % 5) * 0.14);
        g.beginPath();
        g.moveTo(Math.cos(a) * d, Math.sin(a) * d);
        g.lineTo(Math.cos(a) * d + r * 0.08, Math.sin(a) * d + r * 0.05);
        g.stroke();
      }
    }
  }
  g.beginPath();
  g.arc(0, 0, r, 0, TAU);
  g.strokeStyle = { melon: '#1F4427', gold: '#7A5406', ice: '#28607E', dragon: '#7E1746', orange: '#8A4508', peach: '#8E3B3B', kiwi: '#47301A' }[type];
  g.lineWidth = line;
  g.stroke();
  shine(g, r);
  g.restore();
}

// 切开后的果肉，画一整个圆，用的时候各取一半
export function drawFlesh(g, type, r) {
  const ring = (k, color) => dot(g, 0, 0, r * k, color);
  g.save();
  if (RIND[type]) {
    ring(1, RIND[type][1]);
    ring(0.93, type === 'gold' ? '#FFF1BE' : '#EAF6D4');
    ring(0.84, { melon: '#EF4B47', gold: '#FFC93A', ice: '#86D3EE' }[type]);
    ring(0.5, { melon: '#F9625B', gold: '#FFDA6B', ice: '#A9E3F5' }[type]);
    for (let i = 0; i < 11; i++) {
      const a = (i / 11) * TAU + 0.14;
      const d = r * (i % 2 ? 0.62 : 0.42);
      oval(g, Math.cos(a) * d, Math.sin(a) * d, r * 0.065, r * 0.038, a);
      g.fillStyle = '#2B1B12';
      g.fill();
    }
  } else if (type === 'orange' || type === 'lemon') {
    const y = type === 'lemon';
    ring(1, y ? '#F0C92B' : '#EE8B1E');
    ring(0.9, '#FFF7DF');
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * TAU + 0.35;
      g.beginPath();
      g.moveTo(Math.cos(a) * r * 0.1, Math.sin(a) * r * 0.1);
      g.arc(0, 0, r * 0.8, a - 0.29, a + 0.29);
      g.closePath();
      g.fillStyle = y ? '#FBE366' : '#FDAE43';
      g.fill();
    }
  } else if (type === 'kiwi') {
    ring(1, '#7C5A31');
    ring(0.92, '#9CCB45');
    ring(0.4, '#EEF3C8');
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * TAU + 0.1;
      oval(g, Math.cos(a) * r * 0.54, Math.sin(a) * r * 0.54, r * 0.07, r * 0.035, a);
      g.fillStyle = '#231A10';
      g.fill();
    }
  } else if (type === 'dragon') {
    ring(1, '#E8458F');
    ring(0.87, '#FFFAFB');
    for (let i = 0; i < 34; i++) {
      const a = i * 2.39996;
      dot(g, Math.cos(a) * r * 0.13 * Math.sqrt(i), Math.sin(a) * r * 0.13 * Math.sqrt(i), r * 0.035, '#2A2026');
    }
  } else {
    ring(1, '#F3867F');
    ring(0.92, '#FFE0B0');
    ring(0.5, '#F7A98C');
    oval(g, 0, 0, r * 0.3, r * 0.34);
    g.fillStyle = '#93502F';
    g.fill();
  }
  g.beginPath();
  g.arc(0, 0, r, 0, TAU);
  g.strokeStyle = 'rgba(40,20,10,.55)';
  g.lineWidth = Math.max(1.6, r * 0.05);
  g.stroke();
  g.restore();
}

export function drawFish(g, s, color = '#6EC4B7', rim = '#245B53') {
  g.save();
  g.lineJoin = 'round';
  g.lineWidth = Math.max(1.2, s * 0.08);
  g.strokeStyle = rim;
  g.fillStyle = color;
  g.beginPath();
  g.moveTo(s * 0.28, 0);
  g.lineTo(s * 0.62, -s * 0.26);
  g.lineTo(s * 0.56, 0);
  g.lineTo(s * 0.62, s * 0.26);
  g.closePath();
  g.fill();
  g.stroke();
  oval(g, -s * 0.1, 0, s * 0.46, s * 0.27);
  g.fill();
  g.stroke();
  dot(g, -s * 0.34, -s * 0.04, s * 0.05, rim);
  g.beginPath();
  g.arc(-s * 0.12, 0, s * 0.17, -1, 1);
  g.lineWidth = Math.max(1, s * 0.05);
  g.stroke();
  g.restore();
}

export function drawPaw(g, s, color) {
  oval(g, 0, s * 0.16, s * 0.3, s * 0.24);
  g.fillStyle = color;
  g.fill();
  for (const [x, y, a] of [[-0.36, -0.1, -0.4], [-0.13, -0.29, -0.1], [0.13, -0.29, 0.1], [0.36, -0.1, 0.4]]) {
    oval(g, x * s, y * s, s * 0.1, s * 0.14, a);
    g.fill();
  }
}

export function text(g, str, x, y, size, color, { align = 'center', stroke, weight = 800, base = 'middle' } = {}) {
  g.font = `${weight} ${size}px ${FONT}`;
  g.textAlign = align;
  g.textBaseline = base;
  if (stroke) {
    g.lineJoin = 'round';
    g.lineWidth = Math.max(3, size * 0.24);
    g.strokeStyle = stroke;
    g.strokeText(str, x, y);
  }
  g.fillStyle = color;
  g.fillText(str, x, y);
}

export function heart(g, s, color) {
  g.beginPath();
  g.moveTo(0, s * 0.42);
  g.bezierCurveTo(-s * 0.7, -s * 0.05, -s * 0.4, -s * 0.55, 0, -s * 0.2);
  g.bezierCurveTo(s * 0.4, -s * 0.55, s * 0.7, -s * 0.05, 0, s * 0.42);
  g.fillStyle = color;
  g.fill();
  g.strokeStyle = INK;
  g.lineWidth = Math.max(1.6, s * 0.09);
  g.stroke();
}

// 把画法存成一张小图，之后每帧只贴图
export function sprite(w, h, scale, paint) {
  const c = document.createElement('canvas');
  c.width = Math.ceil(w * scale);
  c.height = Math.ceil(h * scale);
  const g = c.getContext('2d');
  g.scale(scale, scale);
  g.translate(w / 2, h / 2);
  paint(g);
  return c;
}
