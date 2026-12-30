import { readFileSync } from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { clock, dayKey, rngFrom } from '../js/util.js';
import { store } from '../js/store.js';
import { STICKERS, earn, stats } from '../js/stickers.js';

test('时间和日期的写法', () => {
  assert.deepEqual([0, 9.96, 59.99, 65.24].map((s) => clock(s, true)), ['0:00.0', '0:09.9', '0:59.9', '1:05.2']);
  assert.deepEqual([0, 61, 600].map((s) => clock(s)), ['0:00', '1:01', '10:00']);
  assert.equal(dayKey(new Date(2026, 0, 5, 0, 30)), '2026-01-05');
  const a = rngFrom('a');
  const b = rngFrom('a');
  assert.deepEqual([a(), a()], [b(), b()]);
});

test('没有 localStorage 也能记；用时越小越好，分数越大越好', () => {
  assert.equal(store.record('t', 30, true), true);
  assert.equal(store.record('t', 31, true), false);
  assert.equal(store.record('t', 29, true), true);
  assert.equal(store.best('t'), 29);
  assert.equal(store.record('s', 0), false);
  assert.equal(store.record('s', 10), true);
  assert.equal(store.record('s', 10), false);
});

test('贴纸只发一次，每日按不同的日子算', () => {
  assert.equal(new Set(STICKERS.map((s) => s.id)).size, STICKERS.length);
  assert.deepEqual(earn({ add: { fours: 1 } }).map((s) => s.id), ['four']);
  assert.deepEqual(earn({ add: { fours: 1 } }), []);
  earn({ daily: 'a' });
  earn({ daily: 'a' });
  earn({ daily: 'b' });
  assert.equal(stats().dailyDays, 2);
  assert.deepEqual(earn({ daily: 'c' }).map((s) => s.id), ['daily']);
  store.set('stats', { fours: 'x', got: 5 });
  assert.deepEqual([stats().fours, stats().got], [0, []]);
});

test('网页版和离线版都有返回个人主页的链接', () => {
  const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
  const site = 'https://punpunmaau.com/';
  for (const p of ['../index.html', '../lite/index.html']) assert.ok(read(p).includes(`<a href="${site}">`), p);
  assert.ok(read('../js/main.js').includes(`href: '${site}'`));
  assert.ok(read('../lite/index.html').split('<script>')[1].includes(site));
});

test('两版合集都保留十七款本地游戏，三个联网入口分别直达合成、跑酷和飞天', () => {
  const urls = {
    merge: 'https://merge.punpunmaau.com/',
    run: 'https://arcade.punpunmaau.com/?mode=run',
    flap: 'https://arcade.punpunmaau.com/?mode=flap',
  };
  const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
  const routes = [...read('../js/main.js').matchAll(/^  (\w+): \{ name: '([^']+)', (make|url): ([^,}]+)/gm)];
  assert.equal(routes.filter(([, , , kind]) => kind === 'make').length, 17);
  for (const page of ['../index.html', '../lite/index.html']) {
    const html = read(page);
    const cards = [...html.matchAll(/<a href="#(\w+)"><canvas[^>]*><\/canvas><div><h2>([^<]+)(<small>联网<\/small>)?<\/h2>/g)];
    assert.equal(new Set(cards.map(([, id]) => id)).size, 20);
    assert.deepEqual(cards.map(([, id, title, tag]) => [id, title, !!tag]),
      routes.map(([, id, title, kind]) => [id, title, kind === 'url']));
    assert.ok(!html.includes('<iframe'), '打开首页时不加载联网游戏');
    for (const [id, url] of Object.entries(urls)) {
      assert.equal(routes.find(([, key]) => key === id)[4].trim(), `'${url}'`);
      if (page.includes('lite')) assert.ok(html.includes(url));
    }
  }
});
