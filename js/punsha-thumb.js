// 首页上胖胖杀的小图：三张扇开的身份牌
import { INK, drawHead, drawPaw, rr } from './art.js';

export function drawPunshaThumb(g, w, h, dark) {
  g.fillStyle = dark ? '#24403a' : '#B9DCCB';
  g.fillRect(0, 0, w, h);
  g.fillStyle = dark ? '#1f3833' : '#A5CFBC';
  for (let x = 0; x < w; x += 52) g.fillRect(x + 26, 0, 26, h);
  const card = (x, y, rot, bg, paint) => {
    g.save();
    g.translate(x, y);
    g.rotate(rot);
    rr(g, -43 + 4, -62 + 4, 86, 124, 13);
    g.fillStyle = INK;
    g.fill();
    rr(g, -43, -62, 86, 124, 13);
    g.fillStyle = '#FFFDF7';
    g.fill();
    g.strokeStyle = INK;
    g.lineWidth = 3;
    g.stroke();
    rr(g, -35, -54, 70, 108, 8);
    g.fillStyle = bg;
    g.fill();
    paint();
    g.restore();
  };
  const cat = (coat, mood) => () => {
    g.translate(0, 8);
    drawHead(g, 28, coat, mood);
  };
  card(72, 116, -0.2, '#8E83C4', cat('sesame', 'angry'));
  card(228, 116, 0.2, '#3B7A68', () => drawPaw(g, 58, '#F0D9A6'));
  card(150, 104, 0, '#F0B45E', () => {
    cat('punpun', 'happy')();
    g.beginPath();
    g.moveTo(-18, -34);
    g.lineTo(-22, -54);
    g.lineTo(-10, -45);
    g.lineTo(0, -58);
    g.lineTo(10, -45);
    g.lineTo(22, -54);
    g.lineTo(18, -34);
    g.closePath();
    g.fillStyle = '#FFD24F';
    g.fill();
    g.strokeStyle = INK;
    g.lineWidth = 2.6;
    g.stroke();
  });
}
