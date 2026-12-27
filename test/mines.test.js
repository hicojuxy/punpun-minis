import test from 'node:test';
import assert from 'node:assert/strict';
import { LEVELS, Mines } from '../js/mines-core.js';
import { rngFrom } from '../js/util.js';

const sum = (a) => a.reduce((x, y) => x + y, 0);

test('四种大小：猫的数量对，起手一圈安全，全程不用猜', () => {
  for (const [id, L] of Object.entries(LEVELS)) {
    for (let s = 0; s < (id === 'big' ? 8 : 60); s++) {
      const rng = rngFrom(`${id}${s}`);
      const m = new Mines(L.w, L.h, L.cats, rng);
      const start = Math.floor(rng() * m.size);
      m.begin(start);
      assert.equal(sum(m.cat), L.cats);
      assert.equal(m.num[start] + m.cat[start], 0);
      assert.ok(m.noGuess, `${id} 第 ${s} 张要靠猜`);
      assert.ok(m.solve(start).done);
    }
  }
});

test('推理器不会冤枉：说安全的一定没猫，说有猫的一定有', () => {
  for (let s = 0; s < 80; s++) {
    const rng = rngFrom(s);
    const m = new Mines(10, 16, 34, rng);
    m.begin(80);
    m.reveal(80);
    for (let k = 0; k < 40 && m.state === 'playing'; k++) {
      const { safe, cats } = m.deduce(m.open);
      for (const i of safe) assert.equal(m.cat[i], 0);
      for (const i of cats) assert.equal(m.cat[i], 1);
      if (!safe.size) break;
      m.reveal([...safe][0]);
    }
  }
});

test('每日一窝：同一天一样，换一天不一样，已经翻开一片', () => {
  const a = Mines.daily('2026-12-27');
  const b = Mines.daily('2026-12-27');
  assert.deepEqual([...a.cat], [...b.cat]);
  assert.deepEqual([...a.open], [...b.open]);
  assert.notDeepEqual([...a.cat], [...Mines.daily('2026-12-28').cat]);
  for (let d = 1; d <= 60; d++) {
    const m = Mines.daily(`2027-${d}`);
    assert.ok(m.noGuess && m.state === 'playing' && sum(m.open) >= 9);
  }
});

test('踩到就输，翻完就赢，赢了自动放好鱼干', () => {
  const m = new Mines(8, 10, 10, rngFrom('x'));
  m.reveal(0);
  const cat = m.cat.indexOf(1);
  const w = Mines.restore(m.save());
  m.reveal(cat);
  assert.deepEqual([m.state, m.woke], ['lost', cat]);
  assert.deepEqual(m.reveal(5), []);
  for (let i = 0; i < w.size; i++) if (!w.cat[i]) w.reveal(i);
  assert.equal(w.state, 'won');
  assert.equal(w.flags, 10);
});

test('放了鱼干的格子翻不开；点数字翻开周围，鱼干放错会踩醒', () => {
  const m = new Mines(8, 10, 10, rngFrom('y'));
  m.reveal(0);
  const i = [...m.open.keys()].find((k) => m.open[k] && m.num[k] && m.near[k].some((j) => !m.open[j] && !m.cat[j]));
  const cats = m.near[i].filter((j) => m.cat[j]);
  assert.deepEqual(m.chord(i), [], '鱼干不够时不动');
  cats.forEach((j) => m.toggleFlag(j));
  assert.deepEqual(m.reveal(cats[0]), []);
  const wrong = Mines.restore(m.save());
  assert.ok(m.chord(i).length > 0);
  assert.equal(m.state, 'playing');
  wrong.toggleFlag(cats[0]);
  wrong.toggleFlag(wrong.near[i].find((j) => !wrong.open[j] && !wrong.cat[j]));
  wrong.chord(i);
  assert.equal(wrong.state, 'lost');
});

test('闻一闻永远给安全的格子，一路闻到底能通关', () => {
  for (let s = 0; s < 30; s++) {
    const m = new Mines(10, 16, 28, rngFrom(`h${s}`));
    m.reveal(3);
    for (let k = 0; k < 200 && m.state === 'playing'; k++) assert.equal(m.cat[m.hint()], 0);
    assert.equal(m.state, 'won');
  }
});

test('存档能读回，坏的当没有', () => {
  const m = new Mines(8, 10, 10, rngFrom('z'));
  assert.equal(m.save(), null, '还没开始不用存');
  m.reveal(12);
  m.time = 12.5;
  const s = JSON.parse(JSON.stringify(m.save()));
  assert.deepEqual(Mines.restore(s).save(), s);
  for (const bad of [null, {}, { ...s, cat: '1' }, { ...s, cats: 3 }, { ...s, open: s.cat }, { ...s, time: null }]) assert.equal(Mines.restore(bad), null);
});
