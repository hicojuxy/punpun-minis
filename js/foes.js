// 胖胖守夜里来捣乱的十样东西。原点在身体中心，r 大约是半身高
import { INK, rr } from './art.js';

const TAU = Math.PI * 2;
const fillStroke = (g, fill, lw) => {
  g.fillStyle = fill;
  g.fill();
  g.strokeStyle = INK;
  g.lineWidth = lw;
  g.stroke();
};
const oval = (g, x, y, a, b, rot = 0) => {
  g.beginPath();
  g.ellipse(x, y, a, b, rot, 0, TAU);
};
const line = (g, pts, color, lw) => {
  g.beginPath();
  pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.strokeStyle = color;
  g.lineWidth = lw;
  g.stroke();
};

// 坏脾气的脸：mood 是 mad / sleep / hurt
function face(g, x, y, s, mood) {
  g.save();
  g.translate(x, y);
  g.lineCap = g.lineJoin = 'round';
  g.strokeStyle = INK;
  g.lineWidth = s * 0.13;
  for (const d of [-1, 1]) {
    if (mood === 'sleep') {
      g.beginPath();
      g.arc(d * s * 0.5, 0, s * 0.2, 0.3, Math.PI - 0.3);
      g.stroke();
    } else if (mood === 'hurt') {
      line(g, [[d * s * 0.68, -s * 0.18], [d * s * 0.36, 0], [d * s * 0.68, s * 0.18]], INK, s * 0.13);
    } else {
      oval(g, d * s * 0.5, 0, s * 0.24, s * 0.27);
      g.fillStyle = '#fff';
      g.fill();
      g.lineWidth = s * 0.09;
      g.stroke();
      oval(g, d * s * 0.44, s * 0.05, s * 0.11, s * 0.13);
      g.fillStyle = INK;
      g.fill();
      line(g, [[d * s * 0.82, -s * 0.42], [d * s * 0.22, -s * 0.2]], INK, s * 0.15);
    }
  }
  g.lineWidth = s * 0.12;
  g.beginPath();
  if (mood === 'sleep') g.arc(0, s * 0.48, s * 0.12, 0, TAU);
  else if (mood === 'hurt') g.arc(0, s * 0.7, s * 0.22, Math.PI + 0.3, -0.3);
  else {
    g.moveTo(-s * 0.32, s * 0.52);
    g.lineTo(-s * 0.12, s * 0.42);
    g.lineTo(s * 0.08, s * 0.54);
    g.lineTo(s * 0.32, s * 0.42);
  }
  g.stroke();
  g.restore();
}

export function drawFoe(g, key, r, mood = 'mad', t = 0) {
  const lw = Math.max(2, r * 0.06);
  const sway = Math.sin(t * 3) * 0.05;
  g.save();
  g.lineCap = g.lineJoin = 'round';
  oval(g, 0, r * 0.98, r * 0.85, r * 0.13);
  g.fillStyle = 'rgba(0,0,0,.3)';
  g.fill();
  if (mood === 'mad') g.translate(0, Math.sin(t * 3.4) * r * 0.025);
  if (key === 'bag') {
    g.rotate(sway);
    for (const d of [-1, 1]) {
      g.beginPath();
      g.ellipse(d * r * 0.36, -r * 0.62, r * 0.17, r * 0.34, d * 0.15, 0, TAU);
      g.strokeStyle = INK;
      g.lineWidth = lw * 3;
      g.stroke();
      g.strokeStyle = '#F2F6F8';
      g.lineWidth = lw * 1.5;
      g.stroke();
    }
    g.beginPath();
    g.moveTo(-r * 0.68, -r * 0.46);
    g.quadraticCurveTo(-r * 0.4, -r * 0.3, 0, -r * 0.42);
    g.quadraticCurveTo(r * 0.4, -r * 0.3, r * 0.68, -r * 0.46);
    g.quadraticCurveTo(r * 0.92, r * 0.3, r * 0.7, r * 0.92);
    g.quadraticCurveTo(r * 0.3, r * 0.82, 0, r * 0.95);
    g.quadraticCurveTo(-r * 0.4, r * 0.82, -r * 0.72, r * 0.92);
    g.quadraticCurveTo(-r * 0.9, r * 0.3, -r * 0.68, -r * 0.46);
    fillStroke(g, '#F2F6F8', lw);
    line(g, [[-r * 0.5, r * 0.6], [-r * 0.36, r * 0.4], [-r * 0.42, r * 0.2]], '#B9C9D2', lw * 0.8);
    line(g, [[r * 0.5, r * 0.65], [r * 0.4, r * 0.48]], '#B9C9D2', lw * 0.8);
    face(g, 0, r * 0.12, r * 0.46, mood);
  } else if (key === 'cucumber') {
    g.rotate(0.16 + sway);
    rr(g, -r * 0.42, -r * 0.98, r * 0.84, r * 1.92, r * 0.42);
    fillStroke(g, '#5FA04E', lw);
    g.save();
    g.clip();
    for (const x of [-0.24, 0.02, 0.27]) line(g, [[r * x, -r], [r * x, r]], '#3E7A35', lw * 0.9);
    g.restore();
    g.fillStyle = '#CFE8A8';
    for (const [x, y] of [[-0.3, -0.5], [0.24, -0.62], [0.3, 0.5], [-0.26, 0.66], [0.02, 0.74]]) {
      g.beginPath();
      g.arc(r * x, r * y, r * 0.045, 0, TAU);
      g.fill();
    }
    line(g, [[0, -r * 0.96], [r * 0.1, -r * 1.16]], INK, lw * 2);
    face(g, 0, -r * 0.05, r * 0.4, mood);
  } else if (key === 'clock') {
    g.rotate(mood === 'mad' ? Math.sin(t * 26) * 0.035 : 0);
    for (const d of [-1, 1]) {
      line(g, [[d * r * 0.36, r * 0.6], [d * r * 0.54, r * 0.94]], INK, lw * 2);
      g.beginPath();
      g.ellipse(d * r * 0.46, -r * 0.68, r * 0.3, r * 0.22, d * 0.6, 0, TAU);
      fillStroke(g, '#F0B45E', lw);
    }
    line(g, [[0, -r * 0.7], [0, -r * 0.95]], INK, lw * 1.6);
    g.beginPath();
    g.arc(0, r * 0.08, r * 0.76, 0, TAU);
    fillStroke(g, '#E5605A', lw);
    g.beginPath();
    g.arc(0, r * 0.08, r * 0.58, 0, TAU);
    fillStroke(g, '#FFFDF7', lw * 0.7);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU;
      line(g, [[Math.cos(a) * r * 0.5, r * 0.08 + Math.sin(a) * r * 0.5], [Math.cos(a) * r * 0.55, r * 0.08 + Math.sin(a) * r * 0.55]], '#8A8171', lw * 0.6);
    }
    face(g, 0, r * 0.02, r * 0.4, mood);
  } else if (key === 'spray') {
    rr(g, -r * 0.5, -r * 0.16, r, r * 1.1, r * 0.2);
    fillStroke(g, '#8CCBE8', lw);
    g.save();
    g.clip();
    g.fillStyle = '#5BA9D0';
    g.fillRect(-r, r * 0.42 + Math.sin(t * 4) * r * 0.03, r * 2, r);
    g.restore();
    rr(g, -r * 0.2, -r * 0.44, r * 0.4, r * 0.3, r * 0.06);
    fillStroke(g, '#FFFDF7', lw);
    g.beginPath();
    g.moveTo(-r * 0.62, -r * 0.88);
    g.lineTo(r * 0.36, -r * 0.92);
    g.quadraticCurveTo(r * 0.5, -r * 0.6, r * 0.34, -r * 0.44);
    g.lineTo(-r * 0.22, -r * 0.44);
    g.lineTo(-r * 0.3, -r * 0.6);
    g.lineTo(-r * 0.62, -r * 0.64);
    g.closePath();
    fillStroke(g, '#EF6F6A', lw);
    line(g, [[-r * 0.2, -r * 0.44], [-r * 0.42, -r * 0.24]], INK, lw * 2);
    if (mood === 'mad') {
      g.fillStyle = '#BFE6F6';
      for (let i = 0; i < 4; i++) {
        const k = (t * 1.3 + i * 0.25) % 1;
        g.beginPath();
        g.arc(-r * (0.7 + k * 0.45), -r * 0.76 + (i - 1.5) * r * 0.16 * (0.4 + k), r * 0.055, 0, TAU);
        g.fill();
      }
    }
    face(g, 0, r * 0.24, r * 0.4, mood);
  } else if (key === 'vacuum') {
    g.beginPath();
    g.moveTo(r * 0.42, -r * 0.1);
    g.bezierCurveTo(r * 1.0, -r * 1.2, -r * 0.5, -r * 1.35, -r * 0.86, -r * 0.3);
    g.strokeStyle = INK;
    g.lineWidth = r * 0.27;
    g.stroke();
    g.strokeStyle = '#8D97A8';
    g.lineWidth = r * 0.17;
    g.stroke();
    line(g, [[-r * 0.86, -r * 0.3], [-r * 0.98, r * 0.74]], INK, r * 0.2);
    line(g, [[-r * 0.86, -r * 0.3], [-r * 0.98, r * 0.74]], '#F0B45E', r * 0.1);
    rr(g, -r * 1.32, r * 0.7, r * 0.72, r * 0.24, r * 0.08);
    fillStroke(g, '#4C566B', lw);
    for (const x of [-0.12, 0.72]) {
      g.beginPath();
      g.arc(r * x, r * 0.8, r * 0.2, 0, TAU);
      fillStroke(g, '#39414F', lw);
    }
    g.beginPath();
    g.moveTo(-r * 0.42, r * 0.78);
    g.quadraticCurveTo(-r * 0.52, -r * 0.3, r * 0.26, -r * 0.34);
    g.quadraticCurveTo(r * 1.04, -r * 0.3, r * 1.02, r * 0.78);
    g.closePath();
    fillStroke(g, '#D9534F', lw);
    line(g, [[-r * 0.38, r * 0.56], [r * 0.98, r * 0.56]], INK, lw);
    face(g, r * 0.28, r * 0.08, r * 0.48, mood);
  } else if (key === 'dryer') {
    g.rotate(-0.08 + sway);
    rr(g, r * 0.02, r * 0.1, r * 0.4, r * 0.86, r * 0.14);
    fillStroke(g, '#5B3FA0', lw);
    g.beginPath();
    g.moveTo(-r * 0.98, -r * 0.62);
    g.lineTo(-r * 0.3, -r * 0.72);
    g.quadraticCurveTo(r * 0.86, -r * 0.84, r * 0.86, -r * 0.16);
    g.quadraticCurveTo(r * 0.8, r * 0.42, -r * 0.3, r * 0.28);
    g.lineTo(-r * 0.98, r * 0.16);
    g.closePath();
    fillStroke(g, '#A98BE0', lw);
    line(g, [[-r * 0.72, -r * 0.64], [-r * 0.72, r * 0.2]], INK, lw);
    if (mood === 'mad') {
      for (let i = 0; i < 3; i++) {
        const y = -r * 0.5 + i * r * 0.27;
        const k = Math.sin(t * 9 + i) * r * 0.05;
        line(g, [[-r * 1.06, y], [-r * 1.22, y + k], [-r * 1.38, y - k]], '#FFC9A3', lw);
      }
    }
    face(g, r * 0.12, -r * 0.28, r * 0.42, mood);
  } else if (key === 'clipper') {
    const open = mood === 'mad' ? 0.1 + Math.abs(Math.sin(t * 5)) * 0.14 : 0.1;
    for (const d of [-1, 1]) {
      g.save();
      g.translate(0, r * 0.05);
      g.rotate(d * open);
      g.beginPath();
      g.moveTo(-d * r * 0.05, -r * 0.05);
      g.quadraticCurveTo(d * r * 0.5, -r * 0.5, d * r * 0.1, -r * 1.02);
      g.quadraticCurveTo(-d * r * 0.1, -r * 0.7, -d * r * 0.05, -r * 0.05);
      fillStroke(g, '#C9D3DC', lw);
      g.beginPath();
      g.ellipse(d * r * 0.42, r * 0.56, r * 0.3, r * 0.4, -d * 0.35, 0, TAU);
      g.strokeStyle = INK;
      g.lineWidth = r * 0.25;
      g.stroke();
      g.strokeStyle = '#E8746F';
      g.lineWidth = r * 0.15;
      g.stroke();
      g.restore();
    }
    g.beginPath();
    g.arc(0, r * 0.02, r * 0.42, 0, TAU);
    fillStroke(g, '#F3A6A1', lw);
    face(g, 0, -r * 0.02, r * 0.36, mood);
  } else if (key === 'robot') {
    g.beginPath();
    g.moveTo(-r, r * 0.12);
    g.lineTo(-r, r * 0.52);
    g.bezierCurveTo(-r, r * 1.08, r, r * 1.08, r, r * 0.52);
    g.lineTo(r, r * 0.12);
    fillStroke(g, '#39414F', lw);
    oval(g, 0, r * 0.12, r, r * 0.56);
    fillStroke(g, '#EDEFF2', lw);
    oval(g, 0, -r * 0.16, r * 0.3, r * 0.17);
    fillStroke(g, '#8FD9C6', lw * 0.8);
    g.beginPath();
    g.arc(0, -r * 0.19, r * 0.06, 0, TAU);
    g.fillStyle = Math.sin(t * 8) > 0 ? '#FF6B6B' : '#7B3030';
    g.fill();
    for (const d of [-1, 1]) for (const a of [-0.35, 0, 0.35]) line(g, [[d * r * 0.82, r * 0.78], [d * r * (1.12 + Math.cos(t * 10 + a) * 0.06), r * (0.84 + a * 0.4)]], '#F0B45E', lw * 0.8);
    face(g, 0, r * 0.28, r * 0.44, mood);
  } else if (key === 'tub') {
    g.fillStyle = '#FFFDF7';
    for (const [x, y, s] of [[-0.7, -0.34, 0.2], [-0.42, -0.5, 0.25], [-0.06, -0.46, 0.22], [0.28, -0.54, 0.26], [0.62, -0.38, 0.22]]) {
      g.beginPath();
      g.arc(r * x, r * (y + Math.sin(t * 2 + x * 5) * 0.03), r * s, 0, TAU);
      fillStroke(g, '#F4FBFF', lw * 0.7);
    }
    for (const d of [-1, 1]) {
      oval(g, d * r * 0.6, r * 0.84, r * 0.16, r * 0.12);
      fillStroke(g, '#F0B45E', lw);
    }
    g.beginPath();
    g.moveTo(-r * 1.02, -r * 0.2);
    g.quadraticCurveTo(-r * 0.96, r * 0.8, -r * 0.4, r * 0.8);
    g.lineTo(r * 0.4, r * 0.8);
    g.quadraticCurveTo(r * 0.96, r * 0.8, r * 1.02, -r * 0.2);
    g.closePath();
    fillStroke(g, '#7FC4D9', lw);
    rr(g, -r * 1.12, -r * 0.34, r * 2.24, r * 0.22, r * 0.11);
    fillStroke(g, '#FFFDF7', lw);
    face(g, 0, r * 0.24, r * 0.5, mood);
  } else {
    // 航空箱
    line(g, [[-r * 0.4, -r * 0.62], [-r * 0.34, -r * 0.92], [r * 0.34, -r * 0.92], [r * 0.4, -r * 0.62]], INK, lw * 3);
    line(g, [[-r * 0.4, -r * 0.62], [-r * 0.34, -r * 0.92], [r * 0.34, -r * 0.92], [r * 0.4, -r * 0.62]], '#F0B45E', lw * 1.4);
    rr(g, -r * 1.02, -r * 0.62, r * 2.04, r * 1.56, r * 0.28);
    fillStroke(g, '#6F8FAE', lw);
    line(g, [[-r * 1.0, r * 0.18], [r * 1.0, r * 0.18]], '#4E6B88', lw * 1.2);
    rr(g, -r * 0.7, -r * 0.4, r * 1.4, r * 1.16, r * 0.16);
    fillStroke(g, '#2A2F3A', lw);
    for (let i = -2; i <= 2; i++) if (Math.abs(i) === 2 || mood === 'hurt') line(g, [[i * r * 0.27, -r * 0.36], [i * r * 0.27, r * 0.72]], '#C9D3DC', lw);
    line(g, [[-r * 0.66, r * 0.52], [r * 0.66, r * 0.52]], '#C9D3DC', lw);
    g.save();
    g.beginPath();
    g.arc(0, r * 0.04, r * 0.44, 0, TAU);
    g.fillStyle = '#E9EDF2';
    g.fill();
    g.restore();
    face(g, 0, 0, r * 0.42, mood);
    rr(g, r * 0.6, -r * 0.9, r * 0.5, r * 0.5, r * 0.08);
    fillStroke(g, '#FFFDF7', lw);
    line(g, [[r * 0.85, -r * 0.78], [r * 0.85, -r * 0.52]], '#E5484D', r * 0.11);
    line(g, [[r * 0.72, -r * 0.65], [r * 0.98, -r * 0.65]], '#E5484D', r * 0.11);
  }
  g.restore();
}

// 玩具的小图标，s 是边长
export function drawToy(g, key, s) {
  const lw = Math.max(1.4, s * 0.06);
  g.save();
  g.lineCap = g.lineJoin = 'round';
  if (key === 'bell') {
    g.beginPath();
    g.arc(0, s * 0.04, s * 0.34, 0, TAU);
    fillStroke(g, '#FFD166', lw);
    line(g, [[-s * 0.33, s * 0.08], [s * 0.33, s * 0.08]], INK, lw);
    line(g, [[0, s * 0.18], [0, s * 0.34]], INK, lw * 1.5);
    g.beginPath();
    g.arc(0, -s * 0.36, s * 0.08, 0, TAU);
    g.stroke();
  } else if (key === 'board') {
    rr(g, -s * 0.26, -s * 0.42, s * 0.52, s * 0.84, s * 0.08);
    fillStroke(g, '#D69E66', lw);
    for (const x of [-0.1, 0.02, 0.14]) line(g, [[s * x, -s * 0.22], [s * (x - 0.08), s * 0.2]], '#6B4423', lw);
  } else if (key === 'basket') {
    g.beginPath();
    g.arc(-s * 0.14, -s * 0.1, s * 0.2, 0, TAU);
    fillStroke(g, '#EF6F6A', lw);
    g.beginPath();
    g.arc(s * 0.16, -s * 0.08, s * 0.18, 0, TAU);
    fillStroke(g, '#8FD9C6', lw);
    g.beginPath();
    g.moveTo(-s * 0.42, -s * 0.02);
    g.lineTo(s * 0.42, -s * 0.02);
    g.lineTo(s * 0.32, s * 0.38);
    g.lineTo(-s * 0.32, s * 0.38);
    g.closePath();
    fillStroke(g, '#E8C48E', lw);
  } else if (key === 'feeder') {
    rr(g, -s * 0.24, -s * 0.42, s * 0.48, s * 0.6, s * 0.1);
    fillStroke(g, '#DCEAF7', lw);
    g.beginPath();
    g.moveTo(-s * 0.42, s * 0.14);
    g.lineTo(s * 0.42, s * 0.14);
    g.lineTo(s * 0.32, s * 0.4);
    g.lineTo(-s * 0.32, s * 0.4);
    g.closePath();
    fillStroke(g, '#EF6F6A', lw);
  } else if (key === 'wand') {
    line(g, [[-s * 0.36, s * 0.38], [s * 0.12, -s * 0.16]], INK, lw * 1.8);
    for (const a of [-1.2, -0.7, -0.2]) {
      g.save();
      g.translate(s * 0.12, -s * 0.16);
      g.rotate(a);
      oval(g, s * 0.17, 0, s * 0.18, s * 0.07);
      fillStroke(g, '#FFA9A3', lw * 0.8);
      g.restore();
    }
  } else if (key === 'box') {
    rr(g, -s * 0.38, -s * 0.24, s * 0.76, s * 0.6, s * 0.06);
    fillStroke(g, '#D69E66', lw);
    g.fillStyle = '#F2D399';
    g.fillRect(-s * 0.07, -s * 0.22, s * 0.14, s * 0.56);
  } else if (key === 'lamp') {
    g.beginPath();
    g.arc(0, -s * 0.08, s * 0.3, Math.PI * 0.85, Math.PI * 0.15);
    g.closePath();
    fillStroke(g, '#FFE9A8', lw);
    rr(g, -s * 0.18, s * 0.1, s * 0.36, s * 0.26, s * 0.05);
    fillStroke(g, '#A98BE0', lw);
  } else if (key === 'laser') {
    g.save();
    g.rotate(-0.7);
    rr(g, -s * 0.42, -s * 0.1, s * 0.5, s * 0.2, s * 0.06);
    fillStroke(g, '#39414F', lw);
    line(g, [[s * 0.12, 0], [s * 0.42, 0]], '#FF5A5A', lw * 1.4);
    g.restore();
    g.beginPath();
    g.arc(s * 0.32, -s * 0.28, s * 0.08, 0, TAU);
    g.fillStyle = '#FF5A5A';
    g.fill();
  } else if (key === 'belly') {
    oval(g, 0, s * 0.02, s * 0.4, s * 0.34);
    fillStroke(g, '#FFFDF9', lw);
    g.beginPath();
    g.moveTo(0, s * 0.16);
    g.bezierCurveTo(-s * 0.3, -s * 0.04, -s * 0.14, -s * 0.2, 0, -s * 0.08);
    g.bezierCurveTo(s * 0.14, -s * 0.2, s * 0.3, -s * 0.04, 0, s * 0.16);
    g.fillStyle = '#FF8F96';
    g.fill();
  } else {
    for (const [a, c] of [[-0.7, '#7DBE4B'], [0.7, '#7DBE4B'], [0, '#9FD66B']]) {
      g.save();
      g.translate(0, s * 0.3);
      g.rotate(a);
      oval(g, 0, -s * 0.3, s * 0.14, s * 0.32);
      fillStroke(g, c, lw);
      g.restore();
    }
  }
  g.restore();
}
