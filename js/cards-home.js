// 三款卡牌游戏在首页的小图和贴纸图案
import { INK, drawHead, rr, sprite } from './art.js';
import { FISH, MOON, PAW, YARN, card } from './cards-core.js';
import { drawSuit, paintBack, paintCard } from './cards.js';
import { drawFoe } from './foes.js';

function lay(g, c, x, y, w, rot = 0, fan = false) {
  g.save();
  g.translate(x, y);
  g.rotate(rot);
  rr(g, -w / 2 + 3, -w * 0.7 + 4, w, w * 1.4, w / 8);
  g.fillStyle = 'rgba(20,26,22,.25)';
  g.fill();
  if (c < 0) paintBack(g, w, w * 1.4);
  else paintCard(g, c, w, w * 1.4, fan);
  g.restore();
}

export const CARD_THUMBS = {
  rush(g, w, h, dark) {
    g.fillStyle = dark ? '#1d2a22' : '#CFE3C4';
    g.fillRect(0, 0, w, h);
    [['blue', 60], ['cocoa', 150], ['sesame', 240]].forEach(([coat, x], i) => {
      g.save();
      g.translate(x, 40);
      drawHead(g, 23, coat, i === 2 ? 'shock' : 'open');
      g.restore();
    });
    [card(YARN, 9), card(PAW, 10), card(FISH, 11), card(MOON, 12), card(YARN, 13)].forEach((c, i) => lay(g, c, 74 + i * 38, 140 + Math.abs(i - 2) * 6, 66, (i - 2) * 0.1, true));
  },
  soli(g, w, h, dark) {
    g.fillStyle = dark ? '#1a2a2a' : '#B4D8CF';
    g.fillRect(0, 0, w, h);
    lay(g, card(FISH, 1), 52, 58, 62);
    lay(g, card(PAW, 13), 126, 58, 62);
    lay(g, card(YARN, 12), 126, 88, 62);
    lay(g, card(MOON, 11), 126, 118, 62);
    lay(g, card(FISH, 10), 126, 148, 62);
    lay(g, -1, 200, 58, 62);
    lay(g, card(PAW, 6), 200, 78, 62);
    lay(g, card(YARN, 5), 200, 108, 62);
    lay(g, -1, 268, 58, 62);
  },
  vigil(g, w, h) {
    const sky = g.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#2B3462');
    sky.addColorStop(1, '#4A4F86');
    g.fillStyle = sky;
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#FFF3C8';
    for (const [x, y, r] of [[262, 34, 17], [30, 24, 2], [92, 44, 1.6], [150, 18, 2], [206, 52, 1.6], [120, 82, 1.4]]) {
      g.beginPath();
      g.arc(x, y, r, 0, 6.283);
      g.fill();
    }
    g.save();
    g.translate(214, 96);
    drawFoe(g, 'vacuum', 54, 'mad', 0.4);
    g.restore();
    g.save();
    g.translate(66, 92);
    drawHead(g, 36, 'punpun', 'angry');
    g.restore();
    [card(PAW, 4), card(YARN, 5), card(MOON, 5)].forEach((c, i) => lay(g, c, 60 + i * 44, 178, 58, (i - 1) * 0.1, true));
  },
};

export const cardSeals = () => ({
  rush: sprite(44, 44, 2, (g) => {
    paintCard(g, card(YARN, 13), 30, 42);
  }).toDataURL(),
  soli: sprite(44, 44, 2, (g) => {
    paintCard(g, card(FISH, 1), 30, 42);
  }).toDataURL(),
  vigil: sprite(44, 44, 2, (g) => {
    g.beginPath();
    g.arc(0, 0, 19, 0, 6.283);
    g.fillStyle = '#39426B';
    g.fill();
    g.strokeStyle = INK;
    g.lineWidth = 2.2;
    g.stroke();
    drawSuit(g, MOON, 28, '#FFE9A8');
  }).toDataURL(),
});
