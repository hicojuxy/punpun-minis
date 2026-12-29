import test from 'node:test';
import assert from 'node:assert/strict';
import {
  Whack, MODES, BOXES, FRIENDS, FEVER_COMBO, FEVER_TIME, HEART_EVERY,
} from '../js/whack-core.js';
import { rngFrom } from '../js/util.js';

test('九宫格探头周期：up -> peek -> down 平滑过渡', () => {
  const g = new Whack('classic', rngFrom('cycle'));
  g.wait = 999; // 暂停自动刷怪，单独测 4 号箱
  const v = g.spawnIn(4, 'friend', 'blue');
  assert.ok(v);
  assert.equal(v.phase, 'up');
  assert.equal(v.h, 0);

  g.tick(v.upDur * 0.5);
  assert.equal(v.phase, 'up');
  assert.ok(v.h > 0.4 && v.h < 0.6);

  g.tick(v.upDur * 0.6);
  assert.equal(v.phase, 'peek');
  assert.equal(v.h, 1);

  g.tick(v.peekDur + 0.01);
  assert.equal(v.phase, 'down');

  g.tick(v.downDur + 0.02);
  assert.equal(g.slots[4], null);
  assert.equal(g.stats.missed, 1);
});

test('拍中馋猫与金鱼干猫：连击加分、金鱼干两连拍与攒狂欢槽', () => {
  const g = new Whack('classic', rngFrom('boop'));
  g.wait = 999;

  g.spawnIn(0, 'friend', 'peach');
  g.tick(0.2);
  assert.equal(g.boop(0), true);
  assert.equal(g.score, 10);
  assert.equal(g.combo, 1);
  assert.equal(g.slots[0].mood, 'happy');

  g.spawnIn(1, 'friend', 'mint');
  g.tick(0.2);
  assert.equal(g.boop(1), true);
  assert.equal(g.score, 10 + 12);
  assert.equal(g.combo, 2);

  // 金鱼干猫：第 1 拍 +15，第 2 拍 +35，快速攒狂欢值
  g.spawnIn(2, 'gold', 'milk');
  g.tick(0.2);
  const meterBefore = g.feverMeter;
  assert.equal(g.boop(2), true);
  assert.equal(g.slots[2].hp, 1);
  assert.equal(g.score, 22 + 15);
  assert.equal(g.boop(2), true);
  assert.equal(g.score, 37 + 35);
  assert.equal(g.combo, 4);
  assert.equal(g.maxCombo, 4);
  assert.ok(g.feverMeter >= meterBefore + 6);
});

test('贪睡胖胖：拍醒断连扣分/扣心，不打扰睡醒给 +5 安静奖', () => {
  // 经典模式：扣 25 分且最低到 0
  const c = new Whack('classic', rngFrom('sleep-classic'));
  c.wait = 999;
  c.score = 15;
  c.combo = 6;
  c.spawnIn(3, 'sleep', 'punpun');
  c.tick(0.2);
  assert.equal(c.boop(3), true);
  assert.equal(c.combo, 0);
  assert.equal(c.score, 0, '扣分不能跌破 0');
  assert.ok(c.takeEvents().some((e) => e.t === 'wake'));

  // 让胖胖安稳睡完退回纸箱：+5 分
  const v = c.spawnIn(5, 'sleep', 'punpun');
  c.tick(v.upDur + v.peekDur + v.downDur + 0.05);
  assert.equal(c.slots[5], null);
  assert.equal(c.score, 5);
  assert.equal(c.stats.peaceful, 1);
  assert.ok(c.takeEvents().some((e) => e.t === 'peace' && e.pts === 5));

  // 爱心模式：拍醒胖胖扣 1 颗心
  const lv = new Whack('lives', rngFrom('sleep-lives'));
  lv.wait = 999;
  assert.equal(lv.lives, 3);
  lv.spawnIn(7, 'sleep', 'punpun');
  lv.tick(0.2);
  lv.boop(7);
  assert.equal(lv.lives, 2);
});

test('鱼干狂欢（Fever）：10 连击开启 6 秒双倍分、双倍刷怪率、不出睡眠陷阱', () => {
  const g = new Whack('classic', rngFrom('fever'));
  g.wait = 999;

  for (let i = 0; i < FEVER_COMBO; i++) {
    const box = i % BOXES;
    g.slots[box] = null;
    g.spawnIn(box, 'friend', FRIENDS[i % FRIENDS.length]);
    g.tick(0.18);
    g.boop(box);
  }
  assert.equal(g.combo, FEVER_COMBO);
  assert.equal(g.fever, FEVER_TIME);
  assert.ok(g.takeEvents().some((e) => e.t === 'fever'));

  // 狂欢期间分数翻倍，且不会刷出 sleep 陷阱
  g.slots[8] = null;
  g.spawnIn(8, 'gold', 'milk');
  g.tick(0.18);
  const before = g.score;
  g.boop(8); // 15 * 2 = 30
  g.boop(8); // 35 * 2 = 70
  assert.equal(g.score - before, 100);

  for (let k = 0; k < 40; k++) assert.notEqual(g.pickKind(), 'sleep');

  // 双倍刷怪计时推进：wait=1.0 在狂欢下只需 0.5 秒就触发刷怪
  g.slots.fill(null);
  g.wait = 1.0;
  g.tick(0.52);
  assert.ok(g.slots.some(Boolean), '狂欢期间刷怪速度翻倍');

  // 跑完剩余狂欢时间后恢复常态，且狂欢进行中的拍击不会无限重置狂欢倒计时
  g.slots[1] = null;
  g.spawnIn(1, 'friend', 'blue');
  g.tick(1.5);
  const feverLeft = g.fever;
  g.boop(1);
  assert.equal(g.fever, feverLeft, '狂欢期间拍中不应重置为满额狂欢，杜绝永动锁死');

  g.tick(FEVER_TIME);
  assert.equal(g.fever, 0);
  assert.ok(g.takeEvents().some((e) => e.t === 'feverEnd'));
});

test('探头可见时长曲线：起步从容约 1.35s，满难度收紧仍保底 >= 0.80s 适合手机拇指', () => {
  const early = new Whack('classic', () => 0.5);
  const v0 = early.spawnIn(0, 'friend', 'blue');
  const win0 = v0.upDur + v0.peekDur + v0.downDur;
  assert.ok(win0 >= 1.3 && win0 <= 1.4, `起步可见窗口应约 1.35s，实为 ${win0}`);

  const late = new Whack('classic', () => 0);
  late.time = 60; // hard = 1
  const v1 = late.spawnIn(1, 'friend', 'blue');
  const win1 = v1.upDur + v1.peekDur + v1.downDur;
  assert.ok(win1 >= 0.8 && win1 <= 0.9, `满难度保底可见窗口应约 0.80s 且绝不低于 0.55s，实为 ${win1}`);
});

test('三种模式规则：限时结束、爱心逃跑扣心（狂欢奖励波除外）与满 280 分回心、呼噜模式零陷阱', () => {
  // 1. 经典模式 60 秒结束
  const classic = new Whack('classic', rngFrom('m1'));
  classic.tick(60.1);
  assert.ok(classic.over && classic.won);

  // 2. 爱心模式：漏掉偷鱼猫扣心，每 400 分回 1 颗心（上限 3），扣光结束
  const lives = new Whack('lives', rngFrom('m2'));
  lives.wait = 999;
  const thief = lives.spawnIn(0, 'friend', 'cocoa');
  lives.tick(thief.upDur + thief.peekDur + thief.downDur + 0.05);
  assert.equal(lives.lives, 2);

  lives.addScore(HEART_EVERY);
  assert.equal(lives.lives, 3);
  lives.addScore(HEART_EVERY);
  assert.equal(lives.lives, 3, '爱心不超过上限 3');

  // 狂欢奖励波刷出的馋猫缩回不扣心
  lives.startFever();
  const feverCat = lives.spawnIn(4, 'friend', 'peach');
  lives.fever = 0; // 即使缩回瞬间狂欢刚结束，狂欢波刷出的猫也不扣心
  lives.tick(feverCat.upDur + feverCat.peekDur + feverCat.downDur + 0.05);
  assert.equal(lives.lives, 3, '狂欢奖励波馋猫缩回不应扣心');

  for (let i = 0; i < 3; i++) {
    lives.slots[i] = null;
    lives.spawnIn(i, 'sleep', 'punpun');
    lives.tick(0.18);
    lives.boop(i);
  }
  assert.equal(lives.lives, 0);
  assert.ok(lives.over && !lives.won);

  // 3. 呼噜摸摸头（zen）：胖胖也会出来求摸头，绝无 sleep 陷阱，漏掉也不扣分不断连
  const zen = new Whack('zen', rngFrom('m3'));
  const coats = new Set();
  for (let i = 0; i < 80; i++) {
    const kind = zen.pickKind();
    assert.notEqual(kind, 'sleep');
    coats.add(zen.pickCoat('friend'));
  }
  assert.ok(coats.has('punpun'), '呼噜模式里胖胖也会探头求摸摸');
  zen.wait = 999;
  zen.combo = 5;
  const zv = zen.spawnIn(2, 'friend', 'punpun');
  zen.tick(zv.upDur + zv.peekDur + zv.downDur + 0.05);
  assert.equal(zen.combo, 5, '呼噜模式零惩罚不断连');
});

test('存档与读档校验：完整还原，坏数据安全返回 null', () => {
  const rng = rngFrom('save-whack');
  const g = new Whack('lives', rng);
  for (let i = 0; i < 35; i++) {
    g.tick(0.15);
    const idx = g.slots.findIndex((s) => s && s.kind !== 'sleep' && !s.done && s.h > 0.2);
    if (idx >= 0) g.boop(idx);
  }
  const saved = JSON.parse(JSON.stringify(g.save()));
  assert.ok(saved);
  const back = Whack.restore(saved);
  assert.ok(back);
  assert.deepEqual(back.save(), saved);

  for (const bad of [
    null,
    42,
    {},
    { ...saved, mode: 'unknown' },
    { ...saved, slots: [] },
    { ...saved, score: -10 },
    { ...saved, lives: 9 },
    { ...saved, feverMeter: 999 },
    { ...saved, slots: saved.slots.map((_, i) => (i === 0 ? { box: 0, kind: 'alien', coat: 'blue', phase: 'up' } : null)) },
  ]) {
    assert.equal(Whack.restore(bad), null);
  }
});

test('多随机种子连续模拟：状态不越界、存档随时可恢复且正常结束', () => {
  for (const mode of Object.keys(MODES)) {
    for (let seed = 0; seed < 8; seed++) {
      const rng = rngFrom(`${mode}:${seed}`);
      const g = new Whack(mode, rng);
      for (let step = 0; step < 2500 && !g.over; step++) {
        g.tick(0.04);
        if (rng() < 0.45) g.boop(Math.floor(rng() * BOXES));
        assert.ok(g.score >= 0 && g.combo >= 0 && g.maxCombo >= g.combo);
        assert.equal(g.slots.length, BOXES);
        if (step % 113 === 0 && !g.over) {
          const snap = JSON.parse(JSON.stringify(g.save()));
          assert.deepEqual(Whack.restore(snap).save(), snap);
        }
      }
      assert.ok(g.over, `${mode} 种子 ${seed} 应当能够正常结束`);
    }
  }
});

