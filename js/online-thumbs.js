// 和首页其他小图一样，在 300 × 200 的画布上画，不用下载实机资源。
import { COATS, drawFish, drawHead, rr } from './art.js';

function paint(g, fill, edge, width = 3) {
  g.fillStyle = fill;
  g.fill();
  if (edge) {
    g.strokeStyle = edge;
    g.lineWidth = width;
    g.stroke();
  }
}

function oval(g, x, y, rx, ry, fill, edge, angle = 0) {
  g.beginPath();
  g.ellipse(x, y, rx, ry, angle, 0, Math.PI * 2);
  paint(g, fill, edge);
}

function line(g, x, y, x2, y2, color, width) {
  g.beginPath();
  g.moveTo(x, y);
  g.lineTo(x2, y2);
  g.strokeStyle = color;
  g.lineWidth = width;
  g.stroke();
}

function glint(g, x, y, r) {
  g.beginPath();
  g.moveTo(x, y - r);
  g.quadraticCurveTo(x + 1, y - 1, x + r * .7, y);
  g.quadraticCurveTo(x + 1, y + 1, x, y + r);
  g.quadraticCurveTo(x - 1, y + 1, x - r * .7, y);
  g.quadraticCurveTo(x - 1, y - 1, x, y - r);
  paint(g, '#FFBC42');
}

export function drawMerge(g, dark) {
  g.lineCap = 'round';
  const rim = dark ? '#85BAAB' : '#326753';
  g.fillStyle = dark ? '#2E2523' : '#F9E2B9';
  g.fillRect(0, 0, 300, 200);
  rr(g, 29, -35, 242, 224, 28);
  paint(g, dark ? '#1B302B' : '#FFF9E7', rim, 4);
  line(g, 39, 25, 39, 93, dark ? '#3D5952' : '#DAEBDF', 5);
  line(g, 261, 25, 261, 93, dark ? '#3D5952' : '#DAEBDF', 5);
  g.setLineDash([3, 7]);
  line(g, 228, 55, 228, 94, rim, 3);
  g.setLineDash([]);
  for (const [x, y, r, coat, mood, angle] of [
    [70, 154, 34, 'mint', 'sleep', -.26],
    [149, 137, 52, 'punpun', 'happy', .06],
    [232, 155, 32, 'milk', 'open', .25],
    [228, 99, 24, 'peach', 'happy', -.15],
    [228, 35, 24, 'peach', 'open', .12],
    [76, 94, 23, 'sesame', 'open', -.18],
  ]) {
    g.save();
    g.translate(x, y);
    g.rotate(angle);
    drawHead(g, r, coat, mood);
    g.restore();
  }
  glint(g, 140, 42, 18);
  glint(g, 164, 56, 10);
  glint(g, 63, 43, 9);
}

function sky(g, dark, flying) {
  const horizon = flying ? 165 : 122;
  const sky = g.createLinearGradient(0, 0, 0, horizon);
  sky.addColorStop(0, dark ? '#182B42' : flying ? '#8ACEEA' : '#FFBA8B');
  sky.addColorStop(1, dark ? (flying ? '#46637D' : '#88554D') : '#FFF0C5');
  g.fillStyle = sky;
  g.fillRect(0, 0, 300, horizon);
  oval(g, 53, 44, 22, 22, dark ? '#FFF1B9' : '#FFFBD7');
  const cloud = dark ? '#547084' : '#FFFDF4';
  for (const [x, y] of [[5, 65], [180, 38], [278, 103]]) {
    oval(g, x, y, 45, 7, cloud);
    oval(g, x - 10, y - 6, 19, 11, cloud);
    oval(g, x + 10, y - 5, 13, 9, cloud);
  }
  g.fillStyle = dark ? '#21445C' : '#60BDBC';
  g.fillRect(0, horizon, 300, 200 - horizon);
  const coast = dark ? '#234340' : '#5D9D80';
  for (const [x, r] of [[0, 38], [36, 26], [280, 31], [316, 44]]) {
    oval(g, x, horizon - 2, 46, r, coast);
  }
  for (const [x, y, w] of [[36, 13, 27], [70, 24, 40], [150, 11, 51], [248, 22, 30]]) {
    line(g, x, horizon + y, x + w, horizon + y, dark ? '#498199' : '#B2EDE4', 3);
  }
}

// 从侧面看，跑酷时四脚蹬开，飞天时两只爪子向前伸。
function punpun(g, flying) {
  const { rim, dark, bg, face } = COATS.punpun;
  g.save();
  g.translate(flying ? 133 : 138, flying ? 113 : 92);
  g.rotate(flying ? .06 : -.18);
  g.beginPath();
  g.moveTo(-34, 2);
  g.bezierCurveTo(-78, 2, -48, -34, -84, -31);
  for (const [color, width] of [[rim, 18], [dark, 12]]) {
    g.strokeStyle = color;
    g.lineWidth = width;
    g.stroke();
  }
  oval(g, -33, 26, 11, 20, dark, rim, flying ? .6 : -.1);
  oval(g, 25, 26, 10, 20, face, rim, flying ? 1.35 : .45);
  oval(g, -8, 4, 49, 30, bg, rim);
  oval(g, 2, 14, 33, 18, face);
  for (const x of [-33, -20, -7]) line(g, x, -16, x - 4, -6, dark, 5);
  oval(g, -47, 21, 22, 11, bg, rim, flying ? -.18 : -.59);
  oval(g, 40, 24, 22, 11, face, rim, flying ? .06 : -.39);
  g.translate(33, -13);
  drawHead(g, 37, 'punpun', flying ? 'happy' : 'open');
  if (flying) {
    line(g, 0, -37, 0, -57, rim, 5);
    oval(g, -18, -59, 22, 6, '#FFD069', rim, .08);
    oval(g, 18, -59, 22, 6, '#FFD069', rim, -.08);
    oval(g, 0, -59, 6, 6, '#F27661', rim);
  }
  g.restore();
}

function beacon(g, y, direction) {
  g.save();
  g.translate(253, y);
  g.scale(1, direction);
  rr(g, -19, 0, 38, 100, 3);
  paint(g, '#FFFAE7', '#482E33');
  g.fillStyle = '#DC5B53';
  g.fillRect(-17, 16, 34, 21);
  g.fillRect(-17, 59, 34, 21);
  rr(g, -26, -7, 52, 16, 6);
  paint(g, '#E8765D', '#482E33');
  g.restore();
}

export function drawBay(g, dark, flying) {
  g.lineCap = g.lineJoin = 'round';
  sky(g, dark, flying);
  if (flying) {
    beacon(g, 36, -1);
    beacon(g, 153, 1);
  } else {
    const edge = '#58392A';
    for (let i = -1; i < 6; i++) {
      rr(g, i * 58, 163, 58, 46, 4);
      paint(g, i % 2 ? '#C3895F' : '#DEA774', edge);
      line(g, i * 58 + 9, 171, i * 58 + 42, 171, '#F9CD8A', 3);
    }
    for (const x of [175, 232]) line(g, x, 142, x, 162, edge, 9);
    rr(g, 158, 122, 91, 25, 5);
    paint(g, '#FFF8DC', edge);
    for (const x of [169, 193, 217]) {
      g.fillStyle = '#EC6956';
      g.beginPath();
      g.moveTo(x, 145); g.lineTo(x + 12, 124);
      g.lineTo(x + 25, 124); g.lineTo(x + 13, 145);
      g.fill();
    }
  }
  const y = flying ? 92 : 65;
  for (const [x, dy, w] of [[20, 4, 23], [4, 16, 48], [29, 28, 28]]) {
    line(g, x, y + dy, x + w, y + dy, '#FFF6D9', 3);
  }
  punpun(g, flying);
  g.translate(flying ? 253 : 250, y);
  g.rotate(-.16);
  drawFish(g, 42, '#FFD569', '#7A480B');
  glint(g, -15, -22, 8);
  glint(g, 26, 19, 6);
}
