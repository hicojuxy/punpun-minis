import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { serve } from '../server/node.js';
import { Room } from '../js/gomoku-room.js';
import { PUNPUN, SESAME, SIZE } from '../js/gomoku-core.js';

const until = async (ok, what) => {
  for (let i = 0; i < 400; i++) {
    if (ok()) return;
    await new Promise((r) => setTimeout(r, 10));
  }
  assert.fail(`等不到：${what}`);
};

async function start(t, o) {
  const app = await serve(o);
  t.after(() => app.close());
  const url = `${app.url.replace('http', 'ws')}/api/gomoku`;
  const enter = (open) => {
    const heard = [];
    const room = new Room({ url, open, on: (what, why) => what !== 'line' && heard.push(why ? `${what}:${why}` : what) });
    room.heard = heard;
    t.after(() => room.quit());
    return room;
  };
  // 两个互不相干的客户端坐下
  const pair = async () => {
    const a = enter({ t: 'new' });
    await until(() => a.code, '房间号');
    const b = enter({ t: 'join', room: a.code });
    await until(() => a.full && b.full, '两个人都到');
    return [a, b];
  };
  // 不走客户端，直接说原话
  const raw = async () => {
    const s = new WebSocket(url);
    const got = [];
    s.onmessage = (e) => e.data !== 'pong' && got.push(JSON.parse(e.data));
    await new Promise((r) => (s.onopen = r));
    return { got, s, say: (m) => s.send(typeof m === 'string' ? m : JSON.stringify(m)) };
  };
  return { app, url, enter, pair, raw };
}

const same = (a, b) => assert.deepEqual(a.core.moves, b.core.moves);
async function play(a, b, list) {
  for (const [x, y] of list) {
    const who = a.myTurn ? a : b;
    const n = who.core.moves.length;
    assert.ok(who.put(x, y), `(${x},${y}) 应该能落`);
    await until(() => a.core.moves.length > n && b.core.moves.length > n && !a.pending && !b.pending, '两边都看到这一手');
  }
}
const WIN = [[2, 6], [2, 1], [3, 6], [3, 1], [4, 6], [4, 1], [5, 6], [5, 1], [6, 6]];

test('联机双方在新棋盘右下角连五，棋谱与比分一致', async (t) => {
  const { pair } = await start(t);
  const [a, b] = await pair();
  await play(a, b, [[25, 25], [13, 13], [24, 24], [14, 13], [23, 23], [15, 13], [22, 22], [16, 13], [21, 21]]);
  same(a, b);
  for (const p of [a, b]) {
    assert.equal(p.core.winner, PUNPUN);
    assert.equal(p.core.at(25, 25), PUNPUN);
    assert.deepEqual(p.wins, [1, 0]);
    assert.equal(p.core.hint(), null);
  }
});

test('两个客户端完整下一局：轮流落子、判胜负、再来一局先后手对调', async (t) => {
  const { pair } = await start(t);
  const [a, b] = await pair();
  assert.match(a.code, /^\d{6}$/);
  assert.deepEqual([a.me, b.me], [PUNPUN, SESAME]);
  assert.ok(a.myTurn && !b.myTurn);
  assert.equal(b.put(0, 0), false, '没轮到不能下');
  await play(a, b, WIN);
  same(a, b);
  for (const p of [a, b]) {
    assert.ok(p.core.over);
    assert.equal(p.core.winner, PUNPUN);
    assert.deepEqual(p.wins, [1, 0]);
  }
  a.askAgain();
  await until(() => b.heard.includes('asked'), '对面看到想再来');
  assert.equal(b.round, 1, '只有一边点不开新局');
  b.askAgain();
  await until(() => a.round === 2 && b.round === 2, '新的一局');
  assert.deepEqual([a.me, b.me, a.core.moves.length], [SESAME, PUNPUN, 0]);
  await play(a, b, WIN);
  assert.deepEqual(a.wins, [1, 1]);
});

test('不合规矩的一手服务器不认：抢着下、占了的格子、棋盘外、旧的一局、下完还下', async (t) => {
  const { raw } = await start(t);
  const a = await raw();
  a.say({ t: 'new' });
  await until(() => a.got.length, '开房间');
  const { code } = a.got[0];
  a.say({ t: 'put', round: 1, n: 0, x: 6, y: 6 });
  await until(() => a.got.length === 2, '人没到齐');
  assert.ok(a.got[1].refused);
  const b = await raw();
  b.say({ t: 'join', room: code });
  await until(() => b.got.length, '进房间');

  const bad = async (p, m) => {
    const n = p.got.length;
    p.say({ t: 'put', round: 1, n: 0, x: 6, y: 6, ...m });
    await until(() => p.got.length > n, '回话');
    assert.ok(p.got.at(-1).refused, JSON.stringify(m));
    return p.got.at(-1).moves;
  };
  assert.deepEqual(await bad(b, {}), []);
  await bad(a, { x: SIZE });
  await bad(a, { y: SIZE });
  await bad(a, { x: 1.5 });
  await bad(a, { x: '3' });
  await bad(a, { round: 2 });
  await bad(a, { n: 1 });
  a.say({ t: 'put', round: 1, n: 0, x: 6, y: 6 });
  await until(() => b.got.at(-1).moves.length === 1, '第一手');
  await bad(a, { n: 1, x: 7 });
  assert.deepEqual(await bad(b, { n: 1, x: 6, y: 6 }), [[6, 6]]);
  b.say('不是 JSON');
  b.say('null');
  b.say({ t: 'again', round: 1 });
  b.say({ t: 'put', round: 1, n: 1, x: 0, y: 0 });
  await until(() => a.got.at(-1).moves.length === 2, '乱说话不影响后面');
  assert.ok(!a.got.at(-1).again.some(Boolean), '没下完不能再来一局');
  assert.ok(!JSON.stringify(b.got).includes(a.got[0].key), '不会把别人的钥匙发出来');
});

test('掉线：对面看得到，自己连回来棋还在，掉线那一下落的子不丢也不重复', async (t) => {
  const { app, pair } = await start(t);
  const [a, b] = await pair();
  await play(a, b, [[6, 6], [7, 7]]);

  const cut = (p) => [...app.live].find((c) => c.seat?.n === p.seat).close();
  cut(b);
  await until(() => a.heard.includes('other') && !a.other, '甲看到乙掉线');
  await until(() => b.up && a.other, '乙自己连回来');
  same(a, b);

  // 甲落子的同时断线：这一手没送到，连回来要补送
  a.link.socket.send = () => {};
  assert.ok(a.put(5, 5));
  cut(a);
  await until(() => b.core.moves.length === 3, '补送的一手');
  await until(() => !a.pending, '甲收到确认');
  same(a, b);

  // 线没断但那句话丢了：等一会儿自己再说一次
  await play(a, b, [[9, 9]]);
  a.patience = 80;
  const real = a.link.socket;
  const send = real.send.bind(real);
  real.send = () => {
    real.send = send;
  };
  assert.ok(a.put(3, 3));
  await until(() => b.core.moves.length === 5 && !a.pending, '再说一次的一手');

  // 送到了、回话没收到：连回来不能变成两手
  const s = a.link.socket;
  await play(a, b, [[8, 8]]);
  s.onmessage = () => {};
  assert.ok(a.put(4, 4));
  await until(() => b.core.moves.length === 7, '乙看到第七手');
  cut(a);
  await until(() => !a.pending && a.up, '甲对上了');
  same(a, b);
  assert.equal(a.core.moves.length, 7);
});

test('座位：第三个人进不来，刷新能回原位，另开一页就让旧的停下', async (t) => {
  const { enter, pair } = await start(t);
  const [a, b] = await pair();
  await play(a, b, [[6, 6]]);
  const c = enter({ t: 'join', room: a.code });
  await until(() => c.heard.length, '第三个人的回话');
  assert.deepEqual(c.heard, ['no:full']);
  const wrong = enter({ t: 'join', room: a.code === '000000' ? '000001' : '000000' });
  await until(() => wrong.heard.length, '错号码的回话');
  assert.deepEqual(wrong.heard, ['no:missing']);

  const a2 = enter({ t: 'join', room: a.code, key: a.key });
  await until(() => a2.seat === 0, '回到原位');
  assert.deepEqual(a2.core.moves, b.core.moves);
  await until(() => a.ended, '旧的那页停下');
  assert.ok(a.heard.includes('moved'));
  await until(() => b.other, '乙看到甲还在');
  await play(a2, b, [[7, 7]]);
});

test('同一个浏览器开两页点邀请链接，坐的是两个位子', async (t) => {
  const { enter } = await start(t);
  const a = enter({ t: 'new' });
  await until(() => a.code, '房间号');
  const b = enter({ t: 'join', room: a.code, key: a.key, soft: true });
  await until(() => a.full && b.full, '两个位子');
  assert.deepEqual([a.seat, b.seat, a.ended], [0, 1, false]);
});

test('离开房间会告诉对面，房间也散了', async (t) => {
  const { enter, pair } = await start(t);
  const [a, b] = await pair();
  a.bye();
  await until(() => b.heard.includes('gone'), '乙知道甲走了');
  assert.ok(b.ended);
  const c = enter({ t: 'join', room: a.code, key: b.key });
  await until(() => c.heard.length, '回话');
  assert.deepEqual(c.heard, ['no:missing']);
});

test('服务重启后棋还在；放了一天以上的房间会清掉', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'hall-'));
  const file = join(dir, 'a.db');
  const one = await serve({ file });
  const url = `${one.url.replace('http', 'ws')}/api/gomoku`;
  const quiet = { on: () => {} };
  const a = new Room({ url, open: { t: 'new' }, ...quiet });
  await until(() => a.code, '房间号');
  const b = new Room({ url, open: { t: 'join', room: a.code }, ...quiet });
  await until(() => a.full && b.full, '到齐');
  await play(a, b, [[6, 6], [5, 5]]);
  const { code, key } = a;
  a.quit();
  b.quit();
  one.close();

  const { enter } = await start(t, { file });
  // after 按注册顺序执行。Windows 需要先由 start 关闭 SQLite，再删除目录。
  t.after(() => rmSync(dir, { recursive: true }));
  const back = enter({ t: 'join', room: code, key });
  await until(() => back.full, '重启后回来');
  assert.equal(back.core.moves.length, 2);

  let now = Date.now();
  const later = await start(t, { now: () => now });
  const old = later.enter({ t: 'new' });
  await until(() => old.code, '房间号');
  now += 25 * 3600 * 1000;
  const late = later.enter({ t: 'join', room: old.code });
  await until(() => late.heard.length, '过期的回话');
  assert.deepEqual(late.heard, ['no:missing']);
});

test('说话太快或一直乱猜房间号，会被断开', async (t) => {
  const { raw } = await start(t);
  const a = await raw();
  for (let i = 0; i < 60; i++) a.say('ping');
  await until(() => a.s.readyState === 3, '说太快断开');
  const b = await raw();
  for (let i = 0; i < 10; i++) b.say({ t: 'join', room: '123456' });
  await until(() => b.s.readyState === 3, '乱猜断开');
});

test('自己电脑上开的服务只发网页要用的文件，页面里的联机地址指向自己', async (t) => {
  const { app } = await start(t);
  const get = async (p) => {
    const r = await fetch(app.url + p);
    return [r.status, await r.text()];
  };
  const [ok, html] = await get('/');
  assert.equal(ok, 200);
  assert.match(html, /<meta name="gomoku-api" content="\/"/);
  assert.equal((await get('/js/main.js'))[0], 200);
  assert.equal((await get('/punsha.css'))[0], 200);
  for (const p of ['/server/node.js', '/package.json', '/.git/config', '/js/..%2fpackage.json', '/js/%2e%2e/package.json']) assert.equal((await get(p))[0], 404, p);
});
