// 首页的大图、三张小图和贴纸册
import { INK, drawBlockFace, drawBody, drawFlesh, drawFruit, drawHead, drawLoaf, rr, sprite } from './art.js';
import { cellsOf, linksOf } from './blocks-core.js';
import { STICKERS, stats } from './stickers.js';
import { isDark } from './theme.js';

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
  if (id === 'blocks') {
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
  } else {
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
    blocks: sprite(44, 44, 2, (g) => {
      drawBody(g, -20, -18, 40, 'L', 0, 0);
      drawBlockFace(g, -20, -18, 40, 'L', 'sleep');
    }).toDataURL(),
    slice: sprite(44, 44, 2, (g) => drawFlesh(g, 'melon', 20)).toDataURL(),
    mines: moodURL('sleep', 44),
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
