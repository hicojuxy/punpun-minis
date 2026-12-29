import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { LEVELS, Mines } from '../js/mines-core.js';
import { rngFrom } from '../js/util.js';

const sum = (a) => a.reduce((x, y) => x + y, 0);

test('六种大小：猫的数量对，起手一圈安全，全程不用猜', () => {
  for (const [id, L] of Object.entries(LEVELS)) {
    for (let s = 0; s < (L.w >= 16 ? 8 : 60); s++) {
      const rng = rngFrom(`${id}${s}`);
      const m = new Mines(L.w, L.h, L.cats, rng, L.brain);
      const start = Math.floor(rng() * m.size);
      m.begin(start);
      assert.equal(sum(m.cat), L.cats);
      assert.equal(m.num[start] + m.cat[start], 0);
      assert.ok(m.noGuess, `${id} 第 ${s} 张要靠猜`);
      assert.ok(m.solve(start).done);
    }
  }
});

test('新局不封角、不堆雷，横竖屏都能只凭相邻数字翻完', () => {
  // corner0 在旧算法里能把横屏大图的一整块 5×5 填满。
  for (const [w, h, cats, brain] of [[32, 18, 99], [18, 32, 99], [30, 16, 99], [8, 10, 10], [10, 16, 28], [10, 14, 24], [16, 30, 115, 60], [40, 24, 205, 80]]) {
    const corners = [0, w - 1, w * (h - 1), w * h - 1];
    for (let s = 0; s < (brain ? 7 : 28); s++) {
      const rng = rngFrom(`corner${s}`);
      const starts = [...corners, w * (h / 2) + w / 2, Math.floor(rng() * w * h), w / 2];
      const start = starts[s % starts.length];
      const m = new Mines(w, h, cats, rng, brain);
      const first = m.reveal(start).length;
      assert.ok(first >= 9 && first <= Math.min(90, (m.size - cats) / 2));
      assert.equal(sum(m.cat), cats);
      assert.equal(m.num[start] + m.cat[start], 0);
      for (let i = 0; i < m.size; i++) {
        assert.equal(m.num[i], m.near[i].filter((j) => m.cat[j]).length);
        assert.ok(m.near[i].some((j) => !m.cat[j]), `第 ${i} 格被包围`);
      }
      for (const [a, b, max] of [[2, 2, 3], [4, 1, 3], [1, 4, 3], [3, 3, 5], [5, 5, 9]]) {
        for (let y = 0; y <= h - b; y++) for (let x = 0; x <= w - a; x++) {
          let count = 0;
          for (let r = y; r < y + b; r++) for (let c = x; c < x + a; c++) count += m.cat[r * w + c];
          assert.ok(count <= max, `${w}×${h} 第 ${s} 局，(${x},${y}) 的 ${a}×${b} 有 ${count} 只`);
        }
      }
      for (const i of corners) assert.ok(m.num[i] + m.cat[i] <= 2);
      while (m.state === 'playing') {
        const { safe } = m.deduce(m.open, false);
        assert.ok(safe.size, '不靠剩余总数或提示也能推进');
        safe.forEach((i) => m.reveal(i));
      }
      assert.equal(m.state, 'won');
      assert.equal(m.flags, cats);
    }
  }
});

test('随机尝试耗尽时仍校验备用图', () => {
  const m = new Mines(32, 18, 99, rngFrom(1));
  assert.ok(m.place(544, 0));
  assert.equal(sum(m.cat), 99);
  assert.equal(m.num[544] + m.cat[544], 0);
  assert.ok(m.solve(544).done);
  for (const i of [0, 31, 544, 575]) assert.ok(m.num[i] + m.cat[i] <= 2);
});

test('首点保护区外放不下指定数量时，不开一局未经验证的图', () => {
  const m = new Mines(4, 4, 9, rngFrom(0));
  assert.deepEqual(m.reveal(5), []);
  assert.equal(m.noGuess, false);
  assert.equal(m.state, 'ready');
  assert.equal(sum(m.cat), 0);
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

test('加难的两张真的更费脑子：要对照的线索比整间屋子多好几倍', () => {
  const leaps = (id, s) => {
    const L = LEVELS[id];
    const m = new Mines(L.w, L.h, L.cats, rngFrom(`hard${s}`), L.brain);
    m.begin(200);
    const r = m.solve(200);
    assert.ok(r.done);
    return r.leaps;
  };
  const avg = (id) => [0, 1, 2, 3, 4].reduce((a, s) => a + leaps(id, s), 0) / 5;
  const big = avg('big');
  for (const id of ['attic', 'tower']) assert.ok(avg(id) > big * 3, `${id} 没有比整间屋子难多少`);
});

test('高密度备用图也保留指定数量且不用猜', () => {
  for (let s = 0; s < 20; s++) {
    const m = new Mines(24, 40, 230, rngFrom(`slow${s}`));
    m.place(500, -1);
    assert.equal(m.cats, 230);
    assert.ok(m.noGuess && m.solve(500).done);
    assert.equal(sum(m.cat), m.cats);
  }
});

test('推理器和提示用的规则一样强，翻开的格子一格不差', () => {
  for (let s = 0; s < 300; s++) {
    const rng = rngFrom(`same${s}`);
    const m = new Mines(12, 14, 34, rng);
    for (let n = 0; n < 34; ) {
      const i = Math.floor(rng() * m.size);
      if (i !== 40 && !m.near[40].includes(i) && !m.cat[i]) n += m.cat[i] = 1;
    }
    m.count();
    m.state = 'playing';
    m.reveal(40);
    for (let safe; (safe = m.deduce(m.open).safe).size; ) safe.forEach((i) => m.reveal(i));
    assert.deepEqual([...m.solve(40).open], [...m.open]);
  }
});

test('改过推理器后，每日一窝还是原来那张图', () => {
  assert.equal(createHash('sha1').update(Mines.daily('2026-12-29').save().cat).digest('hex'), '6702b5fc92260a154b9f5af26d5e5999daddbd82');
});
