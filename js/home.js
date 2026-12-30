// 首页的大图、各款小图和贴纸册
import { INK, COATS, drawBlockFace, drawBody, drawFish, drawFlesh, drawFruit, drawHead, drawLoaf, drawPaw, rr, sprite, text } from './art.js';
import { cellsOf, linksOf } from './blocks-core.js';
import { STICKERS, stats } from './stickers.js';
import { isDark } from './theme.js';
import { drawPunshaThumb } from './punsha-thumb.js';
import { CARD_THUMBS, cardSeals } from './cards-home.js';
import { drawMerge, drawBay } from './online-thumbs.js';

function cat(g, k, rot, x, y, s, mood = 'sleep') {
  const cells = cellsOf(k, rot);
  const links = linksOf(cells);
  cells.forEach(([a, b], i) => drawBody(g, x + a * s, y + b * s, s, k, links[i], i));
  drawBlockFace(g, x + cells[0][0] * s, y + cells[0][1] * s, s, k, mood);
}

function setup(canvas, w, h) {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  const g = canvas.getContext('2d');
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  return g;
}

// 半个西瓜，切面朝上
function wedge(g, x, y, r, rot = 0) {
  g.save();
  g.translate(x, y);
  g.rotate(rot);
  g.beginPath();
  g.rect(-r - 4, 0, r * 2 + 8, r + 6);
  g.clip();
  drawFlesh(g, 'melon', r);
  g.restore();
  g.save();
  g.translate(x, y);
  g.rotate(rot);
  g.beginPath();
  g.moveTo(-r, 0);
  g.lineTo(r, 0);
  g.strokeStyle = '#1F4427';
  g.lineWidth = 3;
  g.stroke();
  g.restore();
}

export function drawPoster(canvas) {
  const w = canvas.clientWidth || 720;
  const h = canvas.clientHeight || 380;
  const g = setup(canvas, w, h);
  const dark = isDark();
  const floor = h * 0.72;
  const wall = g.createLinearGradient(0, 0, 0, floor);
  wall.addColorStop(0, dark ? '#1d2d2a' : '#CDEBDD');
  wall.addColorStop(1, dark ? '#14201e' : '#A3D6C5');
  g.fillStyle = wall;
  g.fillRect(0, 0, w, h);
  // 斜进来的阳光 / 深夜暖台灯光束
  g.fillStyle = dark ? 'rgba(245,205,130,.12)' : 'rgba(255,244,190,.42)';
  for (const [a, b] of [[0.34, 0.14], [0.56, 0.2]]) {
    g.beginPath();
    g.moveTo(w * a, 0);
    g.lineTo(w * (a + b), 0);
    g.lineTo(w * (a + b) + h * 0.55, h);
    g.lineTo(w * a + h * 0.3, h);
    g.fill();
  }
  // 地上的席子
  g.fillStyle = dark ? '#382c20' : '#EFC98F';
  g.fillRect(0, floor, w, h - floor);
  g.strokeStyle = dark ? 'rgba(18,12,8,.42)' : 'rgba(142,88,34,.26)';
  g.lineWidth = 2;
  for (let y = floor + 9; y < h; y += 10) {
    g.beginPath();
    g.moveTo(0, y);
    g.lineTo(w, y);
    g.stroke();
  }
  g.fillStyle = dark ? '#090e0c' : INK;
  g.fillRect(0, floor - 1.5, w, 3);

  const u = Math.min(w / 720, h / 380, 1.25);
  const s = Math.max(24, 40 * u);
  const base = h - Math.max(48, 60 * u);
  const mid = w * 0.52;
  const loaf = Math.min(300 * u, w * 0.44);
  const shade = (x, y, a, b) => {
    g.beginPath();
    g.ellipse(x, y, a, b, 0, 0, 6.283);
    g.fillStyle = dark ? 'rgba(8,10,9,.45)' : 'rgba(92,52,16,.24)';
    g.fill();
  };
  // 左边：摞起来睡觉的长条猫
  const left = Math.max(8, mid - loaf * 0.62 - s * 4.1);
  shade(left + s * 2, base + 2, s * 2.2, s * 0.24);
  cat(g, 'I', 0, left, base - s * 2, s);
  cat(g, 'L', 0, left, base - s * 3, s);
  cat(g, 'O', 0, left, base - s * 4, s);
  // 中间：胖胖
  shade(mid + 6, base + 14 * u, loaf * 0.6, 15 * u);
  g.save();
  g.translate(mid, base + 14 * u);
  drawLoaf(g, loaf, 'happy');
  g.restore();
  // 右边：西瓜
  const r = Math.max(28, 56 * u);
  const right = Math.min(w - r * 1.3, mid + loaf * 0.68 + r);
  shade(right, base + 4, r * 1.1, r * 0.2);
  g.save();
  g.translate(right, base - r + 4);
  drawFruit(g, 'melon', r);
  g.restore();
  wedge(g, right - r * 0.9, base + 6 * u, r * 0.62, -0.16);
}

export function drawThumb(canvas, id) {
  const w = 300;
  const h = 200;
  const g = setup(canvas, w, h);
  const dark = isDark();
  if (CARD_THUMBS[id]) CARD_THUMBS[id](g, w, h, dark);
  else if (id === 'merge') drawMerge(g, dark);
  else if (id === 'run' || id === 'flap') drawBay(g, dark, id === 'flap');
  else if (id === 'blocks') {
    g.fillStyle = dark ? '#1d2420' : '#F6E3BF';
    g.fillRect(0, 0, w, h);
    g.strokeStyle = dark ? 'rgba(230,223,210,.08)' : 'rgba(30,42,36,.08)';
    g.beginPath();
    for (let x = 0; x <= w; x += 40) {
      g.moveTo(x + 10, 0);
      g.lineTo(x + 10, h);
    }
    for (let y = 0; y <= h; y += 40) {
      g.moveTo(0, y);
      g.lineTo(w, y);
    }
    g.stroke();
    cat(g, 'I', 0, 50, 120, 40);
    cat(g, 'J', 0, 210, 120, 40);
    cat(g, 'Z', 0, 10, 80, 40);
    cat(g, 'S', 0, -30, 120, 40);
    cat(g, 'L', 1, 130, -4, 40, 'open');
  } else if (id === 'slice') {
    g.fillStyle = dark ? '#1a2927' : '#A6D9C9';
    g.fillRect(0, 0, w, h);
    g.strokeStyle = dark ? 'rgba(215,235,230,.12)' : 'rgba(255,255,255,.7)';
    g.lineWidth = 3;
    g.beginPath();
    for (let x = 30; x < w; x += 60) {
      g.moveTo(x, 0);
      g.lineTo(x, h);
    }
    for (let y = 40; y < h; y += 60) {
      g.moveTo(0, y);
      g.lineTo(w, y);
    }
    g.stroke();
    g.fillStyle = 'rgba(232,65,63,.4)';
    for (const [x, y, r] of [[120, 92, 34], [86, 60, 12], [176, 142, 15], [70, 126, 9]]) {
      g.beginPath();
      g.arc(x, y, r, 0, 6.283);
      g.fill();
    }
    wedge(g, 138, 122, 58, -0.5);
    wedge(g, 108, 66, 58, Math.PI - 0.5);
    g.beginPath();
    g.moveTo(18, 156);
    g.quadraticCurveTo(130, 96, 238, 22);
    g.quadraticCurveTo(134, 108, 18, 156);
    g.fillStyle = dark ? '#e8f4f0' : '#fff';
    g.fill();
    g.strokeStyle = dark ? '#090e0c' : INK;
    g.lineWidth = 2.4;
    g.stroke();
    g.save();
    g.translate(246, 136);
    g.rotate(0.14);
    drawHead(g, 38, 'punpun', 'shock');
    g.restore();
  } else if (id === 'mines') {
    g.fillStyle = dark ? '#1a211e' : '#FFFDF6';
    g.fillRect(0, 0, w, h);
    const s = 50;
    const map = ['qqqqqq', 'q2cq1q', 'q1112q', '....1q'];
    map.forEach((row, y) => [...row].forEach((ch, x) => {
      const px = x * s;
      const py = y * s;
      if (ch === 'q') {
        rr(g, px + 1.5, py + 1.5, s - 3, s - 3, 11);
        g.fillStyle = dark ? ((x + y) % 2 ? '#5e3c3d' : '#6c4546') : ((x + y) % 2 ? '#F4B7B0' : '#F9CFC6');
        g.fill();
        g.strokeStyle = dark ? '#261515' : '#8C4A44';
        g.lineWidth = 2.2;
        g.stroke();
        g.fillStyle = dark ? 'rgba(242,233,220,.58)' : 'rgba(255,253,247,.9)';
        for (let i = 0; i < 5; i++) {
          g.beginPath();
          g.arc(px + 25 + Math.cos(i * 1.257) * 4.4, py + 25 + Math.sin(i * 1.257) * 4.4, 2.8, 0, 6.283);
          g.fill();
        }
      } else if (ch === 'c') {
        g.save();
        g.translate(px + 25, py + 28);
        drawHead(g, 24, 'punpun', 'sleep');
        g.restore();
      } else if (ch !== '.') {
        g.font = `900 30px system-ui,sans-serif`;
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillStyle = ch === '1' ? (dark ? '#6CB4F5' : '#2F6FB3') : (dark ? '#68CE8E' : '#2E7D52');
        g.fillText(ch, px + 25, py + 27);
      }
    }));
  } else if (id === 'snake') {
    const c1 = dark ? '#1a2821' : '#D5E8C8';
    const c2 = dark ? '#15221c' : '#C6DFB7';
    for (let y = 0; y < 5; y++) {
      for (let x = 0; x < 8; x++) {
        g.fillStyle = (x + y) % 2 ? c1 : c2;
        g.fillRect(x * 40 - 10, y * 40, 40, 40);
      }
    }
    const pts = [[38, 152], [78, 152], [118, 152], [118, 112], [118, 72], [158, 72], [198, 72]];
    g.lineCap = g.lineJoin = 'round';
    g.beginPath();
    pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.strokeStyle = COATS.punpun.rim;
    g.lineWidth = 42;
    g.stroke();
    g.strokeStyle = COATS.punpun.bg;
    g.lineWidth = 35;
    g.stroke();
    g.fillStyle = COATS.punpun.dark;
    for (const [x, y] of [[78, 152], [118, 112], [158, 72]]) {
      g.beginPath();
      g.ellipse(x, y, 5, 13, 0.3, 0, 6.283);
      g.fill();
    }
    g.save();
    g.translate(198, 70);
    drawHead(g, 24, 'punpun', 'happy');
    g.restore();
    g.save();
    g.translate(256, 74);
    g.rotate(-0.2);
    drawFish(g, 38, '#F6C844', '#7A5406');
    g.restore();
  } else if (id === 'merge2048') {
    g.fillStyle = dark ? '#1d2420' : '#EAE0CC';
    g.fillRect(0, 0, w, h);
    const tiles = [
      [18, 14, '#DCEAF7', '#2C4056', '128', 'blue', 'open'],
      [156, 14, '#FFE1DC', '#7D352D', '512', 'peach', 'happy'],
      [18, 106, '#D6F2E8', '#22594C', '1024', 'mint', 'open'],
      [156, 106, '#FFE08A', '#523722', '2048', 'punpun', 'happy'],
    ];
    for (const [x, y, bg, col, num, coat, mood] of tiles) {
      rr(g, x, y, 126, 80, 14);
      g.fillStyle = dark ? '#2a3530' : bg;
      g.fill();
      g.strokeStyle = dark ? '#090e0c' : INK;
      g.lineWidth = 2.8;
      g.stroke();
      if (num === '2048' && !dark) {
        rr(g, x + 3, y + 3, 120, 74, 11);
        g.strokeStyle = '#F5A623';
        g.lineWidth = 2;
        g.stroke();
      }
      g.save();
      g.translate(x + 38, y + 44);
      drawHead(g, 22, coat, mood);
      g.restore();
      text(g, num, x + 88, y + 43, num.length > 3 ? 20 : 23, dark ? '#ffd670' : col, { weight: 900 });
    }
  } else if (id === 'brick') {
    g.fillStyle = dark ? '#192220' : '#F6ECDA';
    g.fillRect(0, 0, w, h);
    const cols = ['#F4B183', '#9FD8CB', '#F7C96E', '#F29F99'];
    for (let r = 0; r < 2; r++) {
      for (let c = 0; c < 4; c++) {
        if (r === 1 && c === 2) continue;
        const bx = 18 + c * 68, by = 18 + r * 32;
        rr(g, bx, by, 60, 24, 7);
        g.fillStyle = cols[(r + c) % 4];
        g.fill();
        g.strokeStyle = dark ? '#090e0c' : INK;
        g.lineWidth = 2.2;
        g.stroke();
      }
    }
    g.strokeStyle = dark ? 'rgba(255,214,112,.45)' : 'rgba(229,110,90,.45)';
    g.lineWidth = 4;
    g.setLineDash([6, 6]);
    g.beginPath();
    g.moveTo(150, 146);
    g.lineTo(182, 74);
    g.stroke();
    g.setLineDash([]);
    g.beginPath();
    g.arc(178, 82, 13, 0, 6.283);
    g.fillStyle = '#EF6F6A';
    g.fill();
    g.strokeStyle = dark ? '#090e0c' : INK;
    g.lineWidth = 2.4;
    g.stroke();
    g.save();
    g.translate(148, 186);
    g.scale(1.18, 0.88);
    drawLoaf(g, 118, 'happy');
    g.restore();
  } else if (id === 'sokoban') {
    g.fillStyle = dark ? '#241e17' : '#ECD2A4';
    g.fillRect(0, 0, w, h);
    g.strokeStyle = dark ? 'rgba(255,240,210,.07)' : 'rgba(110,70,25,.14)';
    g.lineWidth = 2;
    for (let x = 0; x <= w; x += 50) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); }
    for (let y = 0; y <= h; y += 50) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
    // 暖阳垫子目标格
    rr(g, 212, 72, 58, 58, 12);
    g.fillStyle = dark ? 'rgba(255,210,102,.22)' : '#FFF3B8';
    g.fill();
    g.strokeStyle = '#E09F3E';
    g.lineWidth = 2.6;
    g.setLineDash([6, 4]);
    g.stroke();
    g.setLineDash([]);
    g.save();
    g.translate(241, 101);
    drawPaw(g, 28, 'rgba(224,159,62,.55)');
    g.restore();
    // 纸箱
    const box = (bx, by) => {
      rr(g, bx, by, 56, 56, 10);
      g.fillStyle = '#D69E66';
      g.fill();
      g.strokeStyle = dark ? '#090e0c' : INK;
      g.lineWidth = 2.6;
      g.stroke();
      g.fillStyle = '#F2D399';
      g.fillRect(bx + 22, by + 3, 12, 50);
    };
    box(134, 73);
    g.save();
    g.translate(76, 104);
    drawHead(g, 28, 'punpun', 'open');
    g.restore();
  } else if (id === 'whack') {
    g.fillStyle = dark ? '#221c18' : '#F5E1C8';
    g.fillRect(0, 0, w, h);
    const hole = (cx, cy, coat, mood, up) => {
      g.beginPath();
      g.ellipse(cx, cy + 16, 42, 13, 0, 0, 6.283);
      g.fillStyle = '#4A3222';
      g.fill();
      if (coat) {
        g.save();
        g.beginPath();
        g.rect(cx - 48, cy - 70, 96, 88);
        g.clip();
        g.translate(cx, cy - up);
        drawHead(g, 25, coat, mood);
        g.restore();
      }
      rr(g, cx - 44, cy + 12, 88, 38, 8);
      g.fillStyle = '#D59B62';
      g.fill();
      g.strokeStyle = dark ? '#090e0c' : INK;
      g.lineWidth = 2.4;
      g.stroke();
    };
    hole(76, 124, 'blue', 'happy', 18);
    hole(222, 132, 'punpun', 'sleep', 8);
    text(g, 'Zzz', 258, 92, 16, dark ? '#ffd670' : '#7A5432', { weight: 800 });
    // 逗猫软爪棒
    g.strokeStyle = dark ? '#e6dfd2' : INK;
    g.lineWidth = 5;
    g.beginPath();
    g.moveTo(156, 18);
    g.lineTo(108, 66);
    g.stroke();
    g.beginPath();
    g.arc(104, 70, 17, 0, 6.283);
    g.fillStyle = '#FFA9A3';
    g.fill();
    g.lineWidth = 2.4;
    g.stroke();
  } else if (id === 'bubble') {
    g.fillStyle = dark ? '#162429' : '#CDE8EE';
    g.fillRect(0, 0, w, h);
    const balls = [
      [54, 32, 'peach'], [98, 32, 'peach'], [142, 32, 'blue'], [186, 32, 'mint'], [230, 32, 'punpun'],
      [76, 70, 'peach'], [120, 70, 'blue'], [164, 70, 'punpun'], [208, 70, 'punpun'],
    ];
    for (const [x, y, coat] of balls) {
      g.save();
      g.translate(x, y);
      g.beginPath();
      g.arc(0, 0, 20, 0, 6.283);
      g.fillStyle = COATS[coat].bg;
      g.fill();
      g.strokeStyle = dark ? '#090e0c' : INK;
      g.lineWidth = 2.2;
      g.stroke();
      drawHead(g, 14, coat, 'open');
      g.restore();
    }
    g.strokeStyle = dark ? '#ffd670' : '#A34D36';
    g.lineWidth = 2.6;
    g.setLineDash([6, 5]);
    g.beginPath();
    g.moveTo(150, 168);
    g.lineTo(42, 114);
    g.lineTo(82, 86);
    g.stroke();
    g.setLineDash([]);
    g.save();
    g.translate(150, 174);
    drawHead(g, 22, 'peach', 'happy');
    g.restore();
    g.save();
    g.translate(232, 190);
    drawLoaf(g, 82, 'open');
    g.restore();
  } else if (id === 'jump') {
    const sky = g.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, dark ? '#16252b' : '#C9EAF3');
    sky.addColorStop(1, dark ? '#1f2823' : '#F8F2DF');
    g.fillStyle = sky;
    g.fillRect(0, 0, w, h);
    const pads = [[32, 162, '#D59B62'], [178, 134, '#8FD9C6'], [74, 68, '#D59B62']];
    for (const [x, y, col] of pads) {
      rr(g, x, y, 82, 15, 7);
      g.fillStyle = col;
      g.fill();
      g.strokeStyle = dark ? '#090e0c' : INK;
      g.lineWidth = 2.3;
      g.stroke();
    }
    // 弹簧软垫
    rr(g, 58, 151, 30, 11, 5);
    g.fillStyle = '#EF6F6A';
    g.fill();
    g.stroke();
    g.save();
    g.translate(150, 88);
    g.rotate(-0.12);
    drawLoaf(g, 88, 'happy');
    g.restore();
    g.save();
    g.translate(232, 46);
    drawFish(g, 30, '#FFD166', '#7A5406');
    g.restore();
  } else if (id === 'match') {
    g.fillStyle = dark ? '#211d19' : '#EADAC2';
    g.fillRect(0, 0, w, h);
    const items = [
      ['blue', 'punpun', 'mint', 'peach'],
      ['peach', 'punpun', 'punpun', 'milk'],
    ];
    for (let r = 0; r < 2; r++) {
      for (let c = 0; c < 4; c++) {
        const x = 16 + c * 68, y = 24 + r * 80;
        const glow = (r === 1 && (c === 1 || c === 2)) || (r === 0 && c === 1);
        rr(g, x, y, 60, 68, 13);
        g.fillStyle = glow ? '#FFE082' : (dark ? '#2b342f' : '#FFFDF7');
        g.fill();
        g.strokeStyle = dark ? '#090e0c' : INK;
        g.lineWidth = glow ? 3 : 2.2;
        g.stroke();
        g.save();
        g.translate(x + 30, y + 37);
        drawHead(g, 20, items[r][c], glow ? 'happy' : 'open');
        g.restore();
      }
    }
  } else if (id === 'pinball') {
    g.fillStyle = dark ? '#142a22' : '#2D614E';
    g.fillRect(0, 0, w, h);
    // 中央胖胖弹柱
    g.beginPath();
    g.arc(150, 74, 38, 0, 6.283);
    g.fillStyle = '#FFD166';
    g.fill();
    g.strokeStyle = dark ? '#090e0c' : INK;
    g.lineWidth = 3;
    g.stroke();
    g.save();
    g.translate(150, 77);
    drawHead(g, 25, 'punpun', 'happy');
    g.restore();
    for (const [bx, coat] of [[70, 'blue'], [230, 'peach']]) {
      g.beginPath();
      g.arc(bx, 54, 20, 0, 6.283);
      g.fillStyle = COATS[coat].bg;
      g.fill();
      g.stroke();
    }
    // 左右猫爪挡板
    for (const [fx, dir, ang] of [[76, 1, 0.28], [224, -1, -0.42]]) {
      g.save();
      g.translate(fx, 162);
      g.rotate(ang);
      rr(g, dir > 0 ? -10 : -54, -10, 64, 20, 10);
      g.fillStyle = '#FFFDF7';
      g.fill();
      g.strokeStyle = dark ? '#090e0c' : INK;
      g.lineWidth = 2.6;
      g.stroke();
      g.restore();
    }
    g.beginPath();
    g.arc(182, 128, 11, 0, 6.283);
    g.fillStyle = '#FFFDF7';
    g.fill();
    g.stroke();
  } else if (id === 'punsha') {
    drawPunshaThumb(g, w, h, dark);
  } else if (id === 'gomoku') {
    g.fillStyle = dark ? '#36291b' : '#E7BF82';
    g.fillRect(0, 0, w, h);
    g.strokeStyle = dark ? 'rgba(240,225,200,.28)' : 'rgba(50,32,14,.45)';
    g.lineWidth = 1.6;
    for (let x = 30; x < w; x += 48) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); }
    for (let y = 28; y < h; y += 48) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
    const stones = [
      [78, 76, 'sesame', 'open', false],
      [126, 76, 'sesame', 'shock', false],
      [174, 124, 'sesame', 'open', false],
      [78, 124, 'punpun', 'happy', true],
      [126, 124, 'punpun', 'happy', true],
      [174, 76, 'punpun', 'open', false],
      [222, 124, 'punpun', 'happy', true],
    ];
    for (const [sx, sy, coat, mood, win] of stones) {
      g.save();
      g.translate(sx, sy);
      if (win) {
        g.beginPath();
        g.arc(0, 0, 23, 0, 6.283);
        g.fillStyle = 'rgba(255,214,102,.65)';
        g.fill();
      }
      drawHead(g, 17, coat, mood);
      g.restore();
    }
  }
}

export function moodURL(mood, size = 92) {
  return sprite(size, size, 2, (g) => {
    g.translate(0, size * 0.06);
    drawHead(g, size * 0.38, 'punpun', mood);
  }).toDataURL();
}

let seals = null;
export function renderBook(list, count) {
  seals ||= {
    ...cardSeals(),
    blocks: sprite(44, 44, 2, (g) => {
      drawBody(g, -20, -18, 40, 'L', 0, 0);
      drawBlockFace(g, -20, -18, 40, 'L', 'sleep');
    }).toDataURL(),
    slice: sprite(44, 44, 2, (g) => drawFlesh(g, 'melon', 20)).toDataURL(),
    mines: moodURL('sleep', 44),
    snake: sprite(44, 44, 2, (g) => drawFish(g, 34, '#F6C844', '#7A5406')).toDataURL(),
    merge2048: moodURL('happy', 44),
    brick: sprite(44, 44, 2, (g) => {
      g.beginPath(); g.arc(0, 0, 15, 0, 6.283);
      g.fillStyle = '#EF6F6A'; g.fill();
      g.strokeStyle = INK; g.lineWidth = 2.4; g.stroke();
    }).toDataURL(),
    sokoban: sprite(44, 44, 2, (g) => {
      rr(g, -15, -15, 30, 30, 6);
      g.fillStyle = '#D69E66'; g.fill();
      g.strokeStyle = INK; g.lineWidth = 2.4; g.stroke();
      g.fillStyle = '#F2D399'; g.fillRect(-4, -13, 8, 26);
    }).toDataURL(),
    whack: sprite(44, 44, 2, (g) => drawPaw(g, 34, '#523722')).toDataURL(),
    bubble: sprite(44, 44, 2, (g) => {
      g.translate(0, 2);
      drawHead(g, 16, 'peach', 'happy');
    }).toDataURL(),
    jump: sprite(44, 44, 2, (g) => {
      g.translate(0, 2);
      drawHead(g, 16, 'mint', 'happy');
    }).toDataURL(),
    match: sprite(44, 44, 2, (g) => {
      g.translate(0, 2);
      drawHead(g, 16, 'blue', 'happy');
    }).toDataURL(),
    pinball: sprite(44, 44, 2, (g) => {
      g.beginPath(); g.arc(0, 0, 17, 0, 6.283);
      g.fillStyle = '#FFD166'; g.fill();
      g.strokeStyle = INK; g.lineWidth = 2.2; g.stroke();
      drawPaw(g, 20, '#523722');
    }).toDataURL(),
    gomoku: sprite(44, 44, 2, (g) => {
      g.translate(0, 2);
      drawHead(g, 16, 'sesame', 'happy');
    }).toDataURL(),
  };
  const s = stats();
  count.textContent = `${s.got.length} / ${STICKERS.length} 张`;
  list.innerHTML = STICKERS.map((t) => {
    const got = s.got.includes(t.id);
    const now = Math.min(t.goal, t.of(s));
    const more = !got && t.goal > 1 && now ? `（${now}/${t.goal}）` : '';
    return `<li data-game="${t.game}" class="${got ? 'got' : ''}"><div class="seal"><img src="${seals[t.game]}" alt="${got ? '已拿到' : '还没拿到'}"></div><div><b>${t.name}</b><span>${t.text}${more}</span></div></li>`;
  }).join('');
}
