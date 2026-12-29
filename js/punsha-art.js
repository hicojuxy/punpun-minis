// 胖胖杀的画：十六只猫的头像、二十六种牌的插图、花色和小图标。全是现场拼出来的 SVG，没有外部图片
import { CATS, KINDS } from './punsha-cards.js';

const INK = '#1e2a24';
let uid = 0;

const el = (d, fill = 'none', w = 0, stroke = INK, more = '') => `<path d="${d}" fill="${fill}"${w ? ` stroke="${stroke}" stroke-width="${w}"` : ''}${more}/>`;
const oval = (x, y, a, b, fill, w = 0, stroke = INK, more = '') => `<ellipse cx="${x}" cy="${y}" rx="${a}" ry="${b}" fill="${fill}"${w ? ` stroke="${stroke}" stroke-width="${w}"` : ''}${more}/>`;
const box = (x, y, w, h, r, fill, s = 0, stroke = INK, more = '') => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}"${s ? ` stroke="${stroke}" stroke-width="${s}"` : ''}${more}/>`;
const mirror = (s) => s + `<g transform="matrix(-1 0 0 1 100 0)">${s}</g>`;
const g = (t, s) => `<g transform="${t}">${s}</g>`;

// ---------- 猫 ----------
// 头在 (50,56)，左右对称的东西只画左半边
const STRIPES = (c) => el('M50 24v13M41 25l2 11M59 25l-2 11', 'none', 3.6, c) + mirror(el('M13 52l12 3M13 62l11 0', 'none', 3.4, c));
const LOOK = {
  punpun: { bg: '#f0b45e', fur: '#e9c69d', ear: '#c69970', rim: '#523722', eye: '#dc9a38', mark: el('M50 36Q53 54 92 66V96H8V66Q47 54 50 36Z', '#fffdf9') + el('M50 24v10M42 25l2 9M58 25l-2 9', 'none', 3.4, '#c69970') },
  coal: { bg: '#5d6f9e', fur: '#454052', ear: '#322e3d', rim: '#16131d', eye: '#f7cf4a', line: '#efe8da', back: oval(80, 19, 11, 11, '#ffe9a8') + oval(75.5, 16.5, 9.5, 9.5, '#5d6f9e') },
  orange: { bg: '#8fcab8', fur: '#f4a953', ear: '#d97e2a', rim: '#6b3410', eye: '#5f9a4c', wide: 1.09, mark: STRIPES('#d97e2a') + oval(50, 75, 21, 14, '#fff3df') },
  calico: { bg: '#f4b7b0', fur: '#fffaf0', ear: '#ef9a4a', rim: '#4b3527', eye: '#79a84d', mark: el('M50 18Q30 22 10 40Q14 58 34 54Q48 44 50 18Z', '#ef9a4a') + el('M54 18Q76 20 92 42Q90 58 74 56Q58 46 54 18Z', '#463c3a'), earR: '#463c3a' },
  ragdoll: { bg: '#b9d3f0', fur: '#fbf2e6', ear: '#8c6f63', rim: '#4f3b36', eye: '#4c94d6', fluff: '#fbf2e6', mark: el('M50 34Q42 52 14 62Q4 40 24 26Q40 20 50 34Q60 20 76 26Q96 40 86 62Q58 52 50 34Z', '#b39486'), front: g('translate(50 95)', el('M0 0Q-18-12-17 3Q-16 12 0 2Q16 12 17 3Q18-12 0 0Z', '#e4697b', 2.4) + oval(0, 0, 4, 4, '#ffd670', 2)) },
  siamese: { bg: '#ffd98a', fur: '#f6e7cf', ear: '#5b4237', rim: '#3c2a22', eye: '#3f92d2', mark: oval(50, 66, 29, 27, '#6a4d40') + oval(50, 72, 18, 17, '#4b352b'), line: '#fff3e2', mouth: 'talk' },
  tabby: { bg: '#a9cf8e', fur: '#b79f7c', ear: '#7d6444', rim: '#33261a', eye: '#a8c23e', mark: STRIPES('#4c3a28') + el('M34 40l7-9 9 8 9-8 7 9', 'none', 3.4, '#4c3a28') + oval(50, 75, 18, 12, '#ecdcc0'), mood: 'sharp' },
  cow: { bg: '#c9b3e4', fur: '#fffdf8', ear: '#2e2b30', rim: '#26232a', eye: '#e2b13a', mark: el('M50 16Q20 14 6 46Q12 66 32 62Q46 54 50 34Q54 54 68 62Q88 66 94 46Q80 14 50 16Z', '#37333a') + oval(43, 80, 7, 5, '#37333a'), mood: 'wild', line: '#26232a', eyeRim: '#fffdf8' },
  sphynx: { bg: '#8ec6d8', fur: '#f1c6b3', ear: '#dda38f', rim: '#6d3f35', eye: '#7db7a0', big: true, bare: true, mark: el('M36 32q14 6 28 0M39 38q11 5 22 0M43 44q7 3 14 0', 'none', 2.2, '#cf9482'), front: el('M20 90Q50 104 80 90L84 104H16Z', '#d9534f', 2.6) + el('M64 94l6 14 10-4-6-14Z', '#e8716b', 2.4) },
  maine: { bg: '#d5a06d', fur: '#8d6a4a', ear: '#5e4129', rim: '#2c1c10', eye: '#e4b23c', fluff: '#c39b73', tuft: true, mark: STRIPES('#4d3420') + oval(50, 76, 21, 14, '#e6cfb1') },
  fold: { bg: '#f6c9d5', fur: '#a3b6c8', ear: '#7f95aa', rim: '#2f4153', eye: '#e79a34', folded: true, mark: oval(50, 76, 20, 13, '#c4d2de'), mood: 'plead' },
  tortie: { bg: '#e8c26a', fur: '#4a3a36', ear: '#33261f', rim: '#1d1411', eye: '#e8a63a', line: '#f7e6cf', mark: el('M50 20Q70 22 88 40Q84 52 66 48Q52 42 50 20Z', '#d98238') + el('M12 60Q24 54 34 66Q34 82 20 80Z', '#d98238') + el('M50 62Q64 62 70 80Q58 94 50 90Z', '#c97530') + el('M28 30q8-4 12 4q-4 8-12 4Z', '#d98238') },
  leopard: { bg: '#7fbf9f', fur: '#ecba66', ear: '#b9812f', rim: '#4a2c0c', eye: '#6aa84f', mark: [[36, 30], [50, 25], [64, 30], [19, 50], [81, 50], [22, 68], [78, 68], [43, 37], [57, 37]].map(([x, y]) => oval(x, y, 4.6, 3.8, '#b9812f', 2.4, '#5a3511')).join('') + oval(50, 76, 18, 12, '#fff0d2'), mood: 'sharp' },
  persian: { bg: '#b56b86', fur: '#f8efe2', ear: '#e3d2bb', rim: '#6a5142', eye: '#e08a2c', fluff: '#fffaf1', wide: 1.06, flat: true, mark: oval(50, 74, 24, 15, '#fffdf8'), mood: 'bored', front: el('M36 17l3-13 6 7 5-10 5 10 6-7 3 13Z', '#ffd24f', 2.6) + oval(50, 13, 2.4, 2.4, '#e4697b') },
  kitten: { bg: '#ffe49a', fur: '#e4ddd2', ear: '#b9aea0', rim: '#54483d', eye: '#5d9ec7', small: true, mark: STRIPES('#a89b8b') + oval(50, 75, 18, 12, '#fffdf8'), mood: 'plead', front: el('M61 79q5 7 0 10q-6-3 0-10Z', '#ffffff', 2) },
  shorthair: { bg: '#e98f6f', fur: '#ccd2d4', ear: '#8d979c', rim: '#2f3a3f', eye: '#7fae4a', mark: STRIPES('#4d585d') + el('M34 40l7-8 9 7 9-7 7 8', 'none', 3, '#4d585d') + oval(50, 75, 19, 12, '#f4f6f4'), front: el('M22 40Q50 27 78 40L76 32Q50 19 24 32Z', '#d9534f', 2.6) + el('M77 36l13-5-3 10Z', '#d9534f', 2.6) },
};

function eyes(c, mood) {
  const rim = c.eyeRim || c.rim;
  const y = c.flat ? 60 : 56;
  if (mood === 'sleep') return mirror(el(`M27 ${y}q7 6 14 0`, 'none', 3.6, c.line || c.rim));
  if (mood === 'hurt') return mirror(el(`M28 ${y - 6}l11 6-11 6`, 'none', 3.6, c.line || c.rim));
  if (mood === 'happy') return mirror(el(`M27 ${y + 3}q7-9 14 0`, 'none', 3.6, c.line || c.rim));
  const r = c.mood === 'plead' ? 10 : 8.4;
  const eye = (x, pw, ph) => oval(x, y, r, r, c.eye, 2.6, rim) + oval(x, y, pw, ph, '#1d1410') + oval(x - 2.6, y - 3.2, 2.5, 2.5, '#fff');
  if (c.mood === 'wild') return eye(34, 1.8, 5.5) + eye(66, 5.6, 6.2);
  if (c.mood === 'plead') return eye(34, 6.4, 7) + eye(66, 6.4, 7) + oval(37.6, y + 4, 1.6, 1.6, '#fff') + oval(69.6, y + 4, 1.6, 1.6, '#fff');
  const both = eye(34, c.mood === 'sharp' ? 2.2 : 4.4, 6) + eye(66, c.mood === 'sharp' ? 2.2 : 4.4, 6);
  if (c.mood === 'bored') return both + mirror(el(`M24 ${y - 3}h20v-8H24Z`, c.fur) + el(`M25 ${y - 3}h18`, 'none', 3, c.rim));
  if (c.mood === 'sharp') return both + mirror(el(`M24 ${y - 9}l18 5`, 'none', 3.2, c.rim));
  return both;
}

// 一只猫的头像。mood: open | sleep | hurt | happy
export function catSVG(id, mood = 'open', bare = false) {
  const c = LOOK[id];
  const n = `psc${++uid}`;
  const line = c.line || c.rim;
  const earD = c.big ? 'M8 44Q-2 6 14 2Q32 12 40 30Z' : c.folded ? 'M15 40Q14 18 30 20Q40 26 38 32Q26 32 21 45Z' : 'M13 44Q8 12 18 7Q34 14 42 27Z';
  const inner = c.folded ? '' : c.big ? el('M13 36Q8 14 16 11Q27 18 32 28Z', '#f4a9a6') : el('M19 35Q16 18 21 15Q30 20 34 27Z', '#ffaec0');
  const ear = (col) => el(earD, col, 3.2, c.rim, ' stroke-linejoin="round"') + inner + (c.tuft ? el('M18 9l-4-8M20 9l1-8', 'none', 2.6, c.rim) : '');
  const ny = c.flat ? 64 : 68;
  const head = [
    c.fluff ? mirror(el('M22 40Q4 46 6 58L1 66l8 3-3 9 10 1 1 9 14-2Z', c.fluff, 3, c.rim, ' stroke-linejoin="round"')) : '',
    ear(c.ear),
    `<g transform="matrix(-1 0 0 1 100 0)">${ear(c.earR || c.ear)}</g>`,
    `<clipPath id="${n}">${oval(50, 58, 40, 35, '#000')}</clipPath>`,
    oval(50, 58, 40, 35, c.fur),
    `<g clip-path="url(#${n})">${c.mark || ''}${oval(50, 100, 46, 14, 'rgba(30,20,10,.09)')}</g>`,
    oval(50, 58, 40, 35, 'none', 3.2, c.rim),
    mirror(oval(24, 70, 6, 3.6, '#ff7f86', 0, '', ' opacity=".5"')),
    eyes(c, mood),
    el(`M45.5 ${ny}Q50 ${ny - 2.5} 54.5 ${ny}Q50 ${ny + 6} 45.5 ${ny}Z`, '#f0788a'),
    mood === 'hurt' || c.mouth === 'talk'
      ? oval(50, ny + 11, 6, mood === 'hurt' ? 4.6 : 6.4, '#8e2f36', 2.4, line)
      : el(`M41 ${ny + 6}Q45.5 ${ny + 11} 50 ${ny + 4.5}Q54.5 ${ny + 11} 59 ${ny + 6}`, 'none', 2.6, line),
    c.bare ? '' : mirror(el(`M21 ${ny + 1}L5 ${ny - 2}M21 ${ny + 6}L6 ${ny + 10}`, 'none', 1.8, line, ' opacity=".55"')),
    c.front || '',
  ].join('');
  const k = c.small ? 0.84 : 0.93;
  const w = c.wide || 1;
  return `<svg viewBox="0 0 100 100" aria-hidden="true" stroke-linecap="round" preserveAspectRatio="xMidYMid slice">${bare ? '' : box(0, 0, 100, 100, 0, c.bg) + (c.back || '')}${g(`translate(${50 - 50 * k * w} ${c.small ? 16 : 6}) scale(${k * w} ${k})`, head)}</svg>`;
}

const mini = (id, x, y, s, mood) => `<svg x="${x}" y="${y}" width="${s}" height="${s}" viewBox="0 0 100 100">${catSVG(id, mood, true)}</svg>`;

// ---------- 小零件 ----------
const fish = (x, y, s, c = '#6ec4b7', r = 0) => g(`translate(${x} ${y}) rotate(${r}) scale(${s})`, el('M9 0L20-8 18 0 20 8Z', c, 2.4, INK, ' stroke-linejoin="round"') + oval(-3, 0, 15, 9, c, 2.4) + oval(-11, -2, 1.7, 1.7, INK) + el('M-4-5q4 5 0 10', 'none', 2, INK));
const pads = (x, y, s, c, r = 0) => g(`translate(${x} ${y}) rotate(${r}) scale(${s})`, oval(0, 4, 8, 6.4, c) + oval(-9, -3, 2.9, 4, c, 0, '', ' transform="rotate(-24 -9 -3)"') + oval(-3.4, -8, 2.9, 4.2, c) + oval(3.4, -8, 2.9, 4.2, c) + oval(9, -3, 2.9, 4, c, 0, '', ' transform="rotate(24 9 -3)"'));
const arm = (c = '#e9c69d', p = '#fffdf9') => el('M-10-60V0Q-14 18 0 20Q14 18 10 0V-60Z', c, 3) + el('M-11 4Q-13 18 0 20Q13 18 11 4Q0-3-11 4Z', p, 3) + el('M-4 19v-6M4 19v-6', 'none', 2.4);
const star = (x, y, s, c) => g(`translate(${x} ${y}) scale(${s})`, el('M0-9L2.6-2.6 9 0 2.6 2.6 0 9-2.6 2.6-9 0-2.6-2.6Z', c));
const feather = (x, y, r, c, s = 1) => g(`translate(${x} ${y}) rotate(${r}) scale(${s})`, el('M0 0Q-12-14-5-34Q10-22 0 0Z', c, 2.4, INK, ' stroke-linejoin="round"') + el('M-1-3L-4-24', 'none', 1.8));

// ---------- 牌面插图，画布 100×80 ----------
const ART = {
  claw: () => el('M20 8Q30 38 18 70M37 5Q48 38 35 74M54 7Q64 36 53 70', 'none', 6, '#e2594b') + g('translate(74 34) rotate(38) scale(1.12)', arm()),
  dodge: () => el('M8 62Q30 14 62 22', 'none', 3, '#8ab8ae', ' stroke-dasharray="6 7"') + el('M6 40h16M4 52h12M12 28h14', 'none', 3.4, '#8ab8ae') + el('M40 52Q38 30 60 28Q84 30 86 46Q92 60 84 62Q80 54 74 52Q60 56 54 54Q48 66 42 62Z', '#e9c69d', 3) + el('M42 46Q26 48 28 30', 'none', 7, '#523722') + el('M42 46Q26 48 28 30', 'none', 3.6, '#c69970') + mini('punpun', 60, 8, 38, 'happy'),
  can: () => oval(50, 65, 30, 8, 'rgba(30,42,36,.14)') + el('M22 34V60Q50 72 78 60V34Z', '#ef8d6b', 3) + el('M22 42Q50 53 78 42V54Q50 65 22 54Z', '#fff4d8', 2.6) + fish(50, 54, 0.72, '#6ec4b7') + oval(50, 34, 28, 9, '#e8ecec', 3) + oval(50, 34, 21, 6, '#f6c07a', 2.4) + el('M72 28Q92 20 88 8Q70 4 62 18Q62 27 72 28Z', '#f4f6f4', 3) + oval(78, 14, 4, 3, 'none', 2.4),
  mint: () => el('M50 76Q46 52 52 24', 'none', 3.6, '#2f6b45') + [[50, 58, -58, 1.1], [50, 56, 56, 1.1], [50, 42, -48, 0.95], [51, 40, 50, 0.95], [52, 28, 0, 0.9]].map(([x, y, r, s]) => g(`translate(${x} ${y}) rotate(${r}) scale(${s})`, el('M0 2Q-14-10 0-28Q14-10 0 2Z', '#79c37a', 2.8) + el('M0-1V-20', 'none', 1.8, '#2f6b45'))).join('') + star(16, 22, 0.9, '#f2a7c3') + star(86, 18, 1.1, '#f2a7c3') + star(88, 60, 0.7, '#ffd670'),
  snack: () => el('M24 14H70L74 72H20Z', '#f0b45e', 3, INK, ' stroke-linejoin="round"') + el('M24 14l5 6 5-6 5 6 5-6 5 6 5-6 5 6 5-6 6 6', 'none', 2.6) + oval(47, 46, 17, 15, '#fff4d8', 2.6) + fish(48, 46, 0.72, '#ef8d6b') + g('translate(84 62)', fish(0, 0, 0.6, '#9fd8cb', -18)) + g('translate(82 30)', fish(0, 0, 0.5, '#9fd8cb', 14)),
  nudge: () => box(-4, 56, 62, 9, 2, '#c08a53', 3) + box(4, 65, 8, 18, 0, '#a5713e', 3) + g('translate(38 45) rotate(-82) scale(.95)', arm('#454052', '#5b556b')) + g('translate(74 40) rotate(28)', el('M-13-13H11V10Q-1 17-13 10Z', '#9cc7e8', 3, INK, ' stroke-linejoin="round"') + el('M11-7q11 0 9 8t-9 6', 'none', 3)) + el('M66 14l4 7M80 10l1 8M92 18l-5 6', 'none', 3, '#e2594b') + oval(88, 68, 3, 4.4, '#9cc7e8') + oval(78, 72, 2.2, 3.4, '#9cc7e8'),
  steal: () => mini('cow', 12, -2, 74) + fish(50, 62, 1.35, '#ef8d6b', -6) + el('M4 28h10M2 42h8M6 56h8', 'none', 3.4, '#8ab8ae'),
  stare: () => mini('coal', -4, 14, 54) + mini('tabby', 50, 14, 54) + el('M52 6l-7 14h8l-5 14', 'none', 4.6, '#e2594b', ' stroke-linejoin="round"') + star(50, 62, 0.9, '#f0b45e'),
  vacuum: () => el('M70 20Q92 10 88 44Q86 60 74 62', 'none', 8, '#5a6256') + el('M70 20Q92 10 88 44Q86 60 74 62', 'none', 3.4, '#9aa59b') + el('M16 62Q12 24 42 20Q72 20 74 62Z', '#e2594b', 3) + el('M22 38Q44 28 70 40', 'none', 3, '#a83a30') + oval(26, 64, 8, 8, '#37413c', 3) + oval(64, 64, 8, 8, '#37413c', 3) + oval(36, 46, 5, 5, '#fff', 2.4) + oval(56, 46, 5, 5, '#fff', 2.4) + oval(37, 47, 2, 2, INK) + oval(55, 47, 2, 2, INK) + el('M29 38l10 3M63 38l-10 3M40 57l3-3 3 3 3-3 3 3', 'none', 2.6) + oval(8, 70, 3, 2, '#b8ad95') + oval(4, 60, 2, 2, '#b8ad95'),
  zoom: () => box(0, 0, 100, 80, 0, '#33416b') + oval(82, 16, 10, 10, '#ffe9a8') + oval(78, 13, 8.6, 8.6, '#33416b') + star(16, 14, 0.6, '#ffe9a8') + star(48, 8, 0.45, '#ffe9a8') + el('M0 66H100V80H0Z', '#4f6093') + el('M2 34h22M0 46h16M4 58h18', 'none', 3.4, '#8fa3d8') + el('M34 48Q28 26 14 32', 'none', 7, '#3c2205') + el('M34 48Q28 26 14 32', 'none', 3.8, '#d97e2a') + el('M30 46Q34 34 56 36Q74 36 78 48L88 60 80 64 68 54Q52 58 44 54L30 66 24 60Z', '#f4a953', 3, '#3c2205', ' stroke-linejoin="round"') + mini('orange', 54, 16, 40),
  dinner: () => oval(50, 66, 38, 7, 'rgba(30,42,36,.14)') + el('M12 42H88L78 66H22Z', '#7fc3b0', 3, INK, ' stroke-linejoin="round"') + pads(50, 54, 0.8, '#fff') + el('M16 42Q22 24 36 30Q44 16 56 27Q72 20 84 42Z', '#c98a4e', 3) + fish(40, 34, 0.5, '#ef8d6b', -20) + fish(62, 33, 0.5, '#f0b45e', 16) + el('M32 16q-5-6 0-11M50 12q-5-6 0-11M68 16q-5-6 0-11', 'none', 3, '#b8ad95'),
  parcel: () => fish(38, 22, 0.7, '#ef8d6b', -40) + g('translate(60 20)', oval(0, 0, 10, 10, '#9cc7e8', 2.8) + el('M-8-5q8 4 16 8M-9 3q8-8 16-9', 'none', 2)) + el('M20 38H80V74H20Z', '#d9a467', 3) + el('M20 38L6 28 34 24 44 38ZM80 38L94 28 68 24 56 38Z', '#eabd84', 3, INK, ' stroke-linejoin="round"') + box(44, 38, 12, 36, 0, '#f3dcae') + el('M44 38V74M56 38V74', 'none', 2) + pads(30, 60, 0.55, '#a5713e'),
  ignore: () => mini('fold', 4, 2, 74, 'sleep') + box(66, 8, 30, 24, 9, '#fffdf7', 2.8) + el('M72 31l-4 9 11-8', '#fffdf7', 2.8, INK, ' stroke-linejoin="round"') + el('M67.5 30H80V26H68Z', '#fffdf7') + oval(74, 20, 2.2, 2.2, INK) + oval(81, 20, 2.2, 2.2, INK) + oval(88, 20, 2.2, 2.2, INK),
  trap: () => oval(48, 70, 42, 6, 'rgba(30,42,36,.14)') + fish(34, 64, 0.75, '#ef8d6b') + el('M66 70L76 40', 'none', 4.4, '#8a5f3c') + g('translate(46 34) rotate(-19)', box(-36, -20, 66, 38, 2, '#d9a467', 3) + box(-10, -20, 14, 38, 0, '#f3dcae') + el('M-10-20V18M4-20V18', 'none', 2) + el('M12-10h10M12-4h7', 'none', 2.4, '#a5713e')),
  bowl: () => oval(50, 66, 38, 7, 'rgba(30,42,36,.14)') + el('M12 40H88L78 66H22Z', '#b7c4cf', 3, INK, ' stroke-linejoin="round"') + oval(50, 40, 38, 9, '#8897a5', 3) + el('M30 41q8 4 16 2', 'none', 2.4, '#b7c4cf') + el('M44 56q6-5 12 0', 'none', 3) + oval(38, 52, 2, 2, INK) + oval(62, 52, 2, 2, INK) + el('M50 8q-9 0-9 7M50 24v.5', 'none', 0) + el('M43 14q0-8 8-8t8 7q0 5-8 8v3', 'none', 4, '#e2594b') + oval(51, 30.5, 2.4, 2.4, '#e2594b'),
  bath: () => el('M10 40H90Q90 70 70 70H30Q10 70 10 40Z', '#fffdf7', 3) + el('M26 70l-4 7M74 70l4 7', 'none', 4) + [[20, 38, 9], [34, 33, 11], [50, 37, 10], [66, 33, 11], [80, 38, 8], [44, 24, 6], [73, 20, 5], [24, 20, 4]].map(([x, y, r]) => oval(x, y, r, r, '#bfe3f2', 2.6, '#4d86a3') + oval(x - r * 0.3, y - r * 0.35, r * 0.24, r * 0.2, '#fff')).join('') + g('translate(56 20)', el('M-10 8Q-14-3-4-4Q-6-14 4-14Q13-13 11-4L18-3 12 1Q14 10 2 11Q-7 12-10 8Z', '#ffd24f', 2.6) + oval(5, -7, 1.6, 1.6, INK)),
  wand: () => el('M10 72L62 20', 'none', 7, INK) + el('M10 72L62 20', 'none', 3, '#e9a13f') + el('M62 20Q82 16 78 34', 'none', 2.6) + feather(78, 34, 160, '#ef6f6a') + feather(78, 34, 200, '#6ec4b7') + feather(78, 34, 180, '#ffd670', 1.1) + oval(78, 35, 4.5, 4.5, '#ffd24f', 2.4),
  buzzer: () => oval(46, 60, 34, 13, '#5a8fa8', 3) + oval(46, 54, 34, 13, '#9cd0e0', 3) + oval(46, 54, 9, 4, '#fffdf7', 2.4) + el('M46 54Q48 28 66 26', 'none', 3) + feather(66, 26, 60, '#ef6f6a') + feather(66, 26, 100, '#ffd670') + el('M20 14l-7 13h8l-5 12', 'none', 4.4, '#f0b45e', ' stroke-linejoin="round"') + el('M80 48q8 4 6 12M88 44q9 6 6 18', 'none', 3, '#8ab8ae'),
  swatter: () => el('M16 74L50 38', 'none', 7, INK) + el('M16 74L50 38', 'none', 3, '#6ec4b7') + g('translate(64 26) rotate(45)', box(-17, -21, 34, 40, 8, '#ef8d6b', 3) + el('M-17-10H17M-17 0H17M-17 10H17M-8-21V19M1-21V19M10-21V19', 'none', 2, '#a5452f')) + g('translate(20 24)', oval(0, 0, 4.4, 3.4, INK) + oval(-3, -5, 4, 2.6, '#cfe5ea', 1.6) + oval(4, -5, 4, 2.6, '#cfe5ea', 1.6)),
  duster: () => el('M14 74L42 48', 'none', 8, INK) + el('M14 74L42 48', 'none', 4, '#b9713a') + [[40, 50, 20], [44, 46, 74], [42, 46, 47], [52, 38, 14], [56, 36, 80], [56, 32, 46], [64, 26, 24], [66, 24, 70], [66, 22, 46]].map(([x, y, r], i) => feather(x, y, r, ['#c77b43', '#a65b2c', '#e0a162'][i % 3], 0.95)).join(''),
  laser: () => g('translate(28 50) rotate(-28)', box(-22, -8, 40, 16, 5, '#5b6b8c', 3) + box(18, -5, 7, 10, 2, '#c7ced8', 2.6) + oval(-4, -8, 5, 3, '#ef6f6a', 2.2)) + el('M52 38L82 20', 'none', 3, '#ef4b47', ' stroke-dasharray="2 6"') + oval(84, 19, 11, 11, 'rgba(239,75,71,.25)') + oval(84, 19, 5.4, 5.4, '#ef4b47') + pads(74, 62, 0.95, '#c69970', -20) + pads(50, 70, 0.7, '#c69970', -10),
  box: () => el('M14 34H86V74H14Z', '#d9a467', 3) + mini('punpun', 24, -2, 52) + el('M14 44Q50 48 86 44V74H14Z', '#e3b177', 3) + el('M14 44L4 56 12 60ZM86 44L96 56 88 60Z', '#eabd84', 3, INK, ' stroke-linejoin="round"') + el('M40 60l5-6 5 6M45 54v13M58 56v11M54 60l4-5 4 5', 'none', 2.6, '#8a5f3c'),
  quilt: () => el('M12 26Q50 14 88 26V62Q50 76 12 62Z', '#b9a4dc', 3) + el('M12 38Q50 26 88 38M12 50Q50 39 88 50M31 21V67M50 19V70M69 21V67', 'none', 2.2, '#7f68ab') + [[22, 32], [60, 27], [40, 44], [78, 44], [22, 56], [60, 57]].map(([x, y]) => star(x, y, 0.62, '#ffe49a')).join('') + el('M12 62Q50 76 88 62V70Q50 84 12 70Z', '#937dc0', 3),
  cone: () => el('M6 16Q50-8 94 16L70 70Q50 78 30 70Z', '#dff0f4', 3) + mini('shorthair', 27, 14, 46) + el('M6 16Q50 40 94 16L70 70Q50 78 30 70Z', 'rgba(190,226,236,.42)', 3) + el('M30 70Q50 78 70 70', 'none', 6, '#e4697b') + el('M20 24l8 26', 'none', 3, '#fff'),
  tree: () => g('translate(9 13) scale(.84)', box(16, 70, 68, 8, 3, '#b98a5b', 3) + box(30, 28, 9, 42, 0, '#ecd2a4', 3) + el('M30 36l9 4M30 44l9 4M30 52l9 4M30 60l9 4', 'none', 2, '#b98a5b') + box(64, 46, 9, 24, 0, '#ecd2a4', 3) + el('M64 52l9 4M64 60l9 4', 'none', 2, '#b98a5b') + box(12, 22, 44, 8, 3, '#7fc3b0', 3) + box(50, 40, 38, 8, 3, '#7fc3b0', 3) + mini('coal', 16, -9, 34, 'happy') + el('M80 48v9', 'none', 2.4) + oval(80, 61, 5, 5, '#ef6f6a', 2.4)),
  roomba: () => el('M4 44h10M2 54h9M6 64h10', 'none', 3.4, '#8ab8ae') + oval(56, 64, 36, 11, '#37413c', 3) + oval(56, 58, 36, 11, '#dfe6e4', 3) + oval(76, 58, 4, 2, '#79c37a') + el('M34 54Q30 28 52 30Q78 30 78 56Q56 62 34 54Z', '#fffaf0', 3) + el('M62 32q12 4 14 16q-10 0-14-16Z', '#463c3a') + mini('calico', 30, 2, 42),
};

const memo = new Map();
export function cardArt(k) {
  if (!memo.has(k)) memo.set(k, ART[k]());
  return `<svg viewBox="0 0 100 80" aria-hidden="true" stroke-linecap="round">${memo.get(k)}</svg>`;
}

export const SUIT_COLOR = { fish: '#d9503f', bell: '#c27a10', yarn: '#2f74ad', paw: '#5b4c93' };
const SUIT = {
  fish: (c) => el('M13 12L22 5 20.5 12 22 19Z', c) + oval(9.5, 12, 8, 5.6, c) + oval(5.6, 10.8, 1.2, 1.2, '#fff'),
  bell: (c) => el('M12 3a6.6 6.6 0 016.6 6.6V16l2.4 3H3l2.4-3V9.6A6.6 6.6 0 0112 3Z', c) + oval(12, 20.6, 2.6, 1.9, c),
  yarn: (c) => oval(12, 12, 9, 9, c) + el('M5 8q7 2 13 9M8 4.5q7 3 11.5 9M4 13q5 1 8.5 6.5', 'none', 1.5, '#fff') + el('M19 18q3 2 3.5 4', 'none', 2, c),
  paw: (c) => pads(12, 13.4, 0.98, c),
};
export const suitSVG = (s) => `<svg class="suit" viewBox="0 0 24 24" aria-hidden="true">${SUIT[s](SUIT_COLOR[s])}</svg>`;

export const ROLE_COLOR = { owner: '#e0a020', guard: '#2f8a63', rebel: '#d9503f', loner: '#6b5ba5' };
const ROLE = {
  owner: el('M3 18L4.6 7l4.6 5L12 4l2.8 8 4.6-5L21 18Z', '#fff'),
  guard: el('M12 3l8 3v6c0 5-3.6 7.6-8 9-4.4-1.4-8-4-8-9V6Z', '#fff'),
  rebel: el('M13.5 2L5 13.5h5.6L9.4 22 19 9.8h-6Z', '#fff'),
  loner: el('M15.6 3.4A9 9 0 1020.6 15 7.4 7.4 0 0115.6 3.4Z', '#fff'),
};
export const roleSVG = (r) => `<svg viewBox="0 0 24 24" aria-hidden="true">${ROLE[r]}</svg>`;

export const backSVG = () => `<svg viewBox="0 0 24 32" aria-hidden="true">${box(1, 1, 22, 30, 4, '#3b7a68', 2)}${pads(12, 17, 0.72, '#f0d9a6')}</svg>`;

// 给首页小图和测试用：哪些猫、哪些牌有画
export const drawn = () => ({ cats: Object.keys(CATS).filter((c) => LOOK[c]), kinds: Object.keys(KINDS).filter((k) => ART[k]) });
