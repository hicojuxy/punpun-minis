import test from 'node:test';
import assert from 'node:assert/strict';
import {
  Pinball,
  VIEW_W,
  VIEW_H,
  LANE_WALL,
  BALL_R,
  PUN_LANES,
  BUMPERS_DEF,
  SNACK_TARGETS,
  SAVER_X,
  SAVER_Y,
} from '../js/pinball-core.js';
import { rngFrom } from '../js/util.js';

test('发球道蓄力与顶部圆拱单向门：弹珠顺利进场且不会倒灌回发球道', () => {
  const g = new Pinball('classic', rngFrom('plunge'));
  assert.equal(g.balls.length, 1);
  assert.equal(g.balls[0].inLane, true);

  g.setPlunger(true);
  for (let i = 0; i < 30; i++) g.tick(0.02);
  assert.ok(g.plungerCharge > 0.5, '按住发球应累积弹簧蓄力');
  g.setPlunger(false);

  let entered = false;
  for (let i = 0; i < 120; i++) {
    g.tick(0.016);
    if (!g.balls[0].inLane) {
      entered = true;
      break;
    }
  }
  assert.equal(entered, true, '发射后弹珠应沿顶部圆拱滑入主球台');
  assert.ok(g.graceTime > 0, '经典模式进场后应获得开球保护');

  // 验证 60% ~ 100% 蓄力区间全部 100% 顺畅出轨不卡发球道
  for (const pwr of [0.6, 0.75, 0.9, 1.0]) {
    const pTest = new Pinball('classic', rngFrom(`plunge-${pwr}`));
    pTest.launchPlunger(pwr);
    let ok = false;
    for (let i = 0; i < 160; i++) {
      pTest.tick(1 / 60);
      if (!pTest.balls[0].inLane) { ok = true; break; }
    }
    assert.equal(ok, true, `蓄力 ${pwr} 应 100% 顺畅驶出发球道`);
  }

  // 试图从主台面往右上发球口回撞，单向门必须挡住
  const b = g.balls[0];
  b.x = 320;
  b.y = 140;
  b.vx = 420;
  b.vy = -60;
  for (let i = 0; i < 25; i++) g.tick(0.01);
  assert.ok(b.x < LANE_WALL + 4, '单向门应阻止弹珠倒灌回右侧发球道');
});

test('子步进防穿模与猫爪角速度抽射：高速落球绝不穿透挡板，挥爪赋予强劲上冲力', () => {
  const g = new Pinball('classic', rngFrom('flipper'));
  const b = g.balls[0];
  b.inLane = false;

  // 1. 静止左猫爪接住 980px/s 高速坠落弹珠，绝不穿模漏到挡板下方
  b.x = 132;
  b.y = 492;
  b.vx = 0;
  b.vy = 980;
  g.tick(0.045); // 大步长帧测试多子步进防穿模
  assert.ok(b.y < 540, `高速弹珠不应穿透猫爪挡板 (实际 y=${b.y})`);

  // 2. 挥动左猫爪主动抽射，弹珠应获得显著向上的速度
  b.x = 138;
  b.y = 516;
  b.vx = 10;
  b.vy = 120;
  g.setFlipper('left', true);
  g.tick(0.02);
  g.tick(0.02);
  assert.ok(b.vy < -280, `挥爪击球应将弹珠强力向上抽出 (实际 vy=${b.vy})`);
});

test('大肚皮胖胖与三只猫友圆弹柱 + 左右成对零食倍率靶递进 ×1 -> ×2 -> ×3 -> ×5', () => {
  const g = new Pinball('classic', rngFrom('bumpers'));
  const b = g.balls[0];
  b.inLane = false;

  // 撞击中心大肚皮胖胖 (+45)
  const pang = BUMPERS_DEF.find((d) => d.id === 'pang');
  b.x = pang.x;
  b.y = pang.y + pang.r + BALL_R - 2;
  b.vx = 0;
  b.vy = -180;
  g.tick(0.016);
  assert.equal(g.score, 45);
  assert.ok(b.vy > 250, '大肚皮胖胖应将弹珠猛烈弹开');

  // 撞击蓝猫朋友弹柱 (+25)
  const blue = BUMPERS_DEF.find((d) => d.id === 'blue');
  b.x = blue.x + blue.r + BALL_R - 2;
  b.y = blue.y;
  b.vx = -150;
  b.vy = 0;
  g.tick(0.016);
  assert.equal(g.score, 70);

  // 依次成对打亮左右墙零食靶，倍率从 ×1 -> ×2 -> ×3 -> ×5
  const [leftTarget, rightTarget] = SNACK_TARGETS;
  for (const expectedMult of [2, 3, 5]) {
    for (const t of g.snacks) t.cd = 0;
    b.x = leftTarget.x1 + leftTarget.r + BALL_R - 2;
    b.y = (leftTarget.y1 + leftTarget.y2) / 2;
    b.vx = -220;
    b.vy = 0;
    g.tick(0.016);

    for (const t of g.snacks) t.cd = 0;
    b.x = rightTarget.x1 - rightTarget.r - BALL_R + 2;
    b.y = (rightTarget.y1 + rightTarget.y2) / 2;
    b.vx = 220;
    b.vy = 0;
    g.tick(0.016);
    assert.equal(g.multiplier, expectedMult);
  }

  // ×5 倍率下再撞大肚皮胖胖应得 +225 分
  g.takeEvents();
  for (const bmp of g.bumpers) bmp.hitT = 0;
  b.x = pang.x;
  b.y = pang.y - pang.r - BALL_R + 2;
  b.vx = 0;
  b.vy = 180;
  g.tick(0.016);
  const events = g.takeEvents();
  const pangHit = events.find((e) => e.t === 'bumper' && e.id === 'pang');
  assert.ok(pangHit);
  assert.equal(pangHit.pts, 225);
});

test('点亮顶部 P-U-N 三盏鱼灯触发双球狂欢与中央鱼干救球栓，且台面滞留自动轻推防卡死', () => {
  const g = new Pinball('classic', rngFrom('multiball'));
  const b = g.balls[0];
  b.inLane = false;
  g.saverTime = 0;

  for (let i = 0; i < 3; i++) {
    b.x = PUN_LANES[i].x;
    b.y = PUN_LANES[i].y;
    b.vx = 0;
    b.vy = 40;
    g.tick(0.016);
  }

  assert.equal(g.multisTriggered, 1, '点亮 P-U-N 应累计一次双球狂欢');
  assert.equal(g.balls.length, 2, '应召唤出第二颗金毛线球');
  assert.equal(g.balls[1].golden, true);
  assert.ok(g.saverTime >= 7.4, '应升起鱼干救球栓');
  assert.deepEqual(g.pun, [false, false, false], '触发后 P-U-N 灯重置以便再次挑战');

  // 零死角防卡死：若球在无重力低速死点停滞 > 1.2s，自动触发 nudge 轻推
  const stall = new Pinball('classic', rngFrom('nudge-test'));
  const sb = stall.balls[0];
  sb.inLane = false;
  let nudged = false;
  for (let i = 0; i < 80; i++) {
    sb.x = 183;
    sb.y = 320;
    sb.vx = 0;
    sb.vy = 0;
    stall.tick(0.02);
    if (stall.takeEvents().some((e) => e.t === 'nudge')) {
      nudged = true;
      break;
    }
  }
  assert.equal(nudged, true, '低速停滞超过 1.2s 应自动触发台面轻推解困');
});

test('落洞、鱼干救球栓物理拦截与三种模式结算规则', () => {
  // 1. 一球入魂模式：开局自带 15 秒鱼干救球栓，正中落球会被救球栓弹回
  const one = new Pinball('oneball', rngFrom('one'));
  assert.equal(one.ballsLeft, 1);
  assert.equal(one.saverTime, 15);
  const ob = one.balls[0];
  ob.inLane = false;
  ob.x = SAVER_X;
  ob.y = SAVER_Y - SAVER_R_TEST();
  ob.vx = 0;
  ob.vy = 260;
  one.tick(0.02);
  assert.ok(ob.vy < -200, '中央鱼干救球栓应把落向中缝的弹珠弹回场内');

  // 救球栓结束后漏球即结束
  one.saverTime = 0;
  one.graceTime = 0;
  ob.y = VIEW_H + 30;
  one.tick(0.016);
  assert.equal(one.over, true);
  assert.equal(one.ballsLeft, 0);

  // 2. 经典三球街机：8 秒开球保护期内漏球自动捞回不扣球数；保护期外扣球至 0 结束
  const cls = new Pinball('classic', rngFrom('cls'));
  cls.balls[0].inLane = false;
  cls.graceTime = 6;
  cls.balls[0].y = VIEW_H + 30;
  cls.tick(0.016);
  assert.equal(cls.ballsLeft, 3, '开球保护期内漏球不应扣除弹珠数');
  assert.equal(cls.over, false);

  for (let left = 2; left >= 0; left--) {
    cls.balls[0].inLane = false;
    cls.graceTime = 0;
    cls.saverTime = 0;
    cls.balls[0].y = VIEW_H + 30;
    cls.balls[0].vy = 200;
    cls.tick(0.016);
    assert.equal(cls.ballsLeft, left);
  }
  assert.equal(cls.over, true);

  // 3. 两分钟狂欢：漏球无限补发，满 120 秒才结算
  const timed = new Pinball('timed', rngFrom('timed'));
  timed.started = true;
  timed.balls[0].inLane = false;
  timed.balls[0].y = VIEW_H + 30;
  timed.tick(0.016);
  assert.equal(timed.over, false);
  assert.equal(timed.balls.length, 1);
  timed.timeLeft = 0.01;
  timed.tick(0.02);
  assert.equal(timed.over, true);
  assert.equal(timed.won, true);
});

function SAVER_R_TEST() {
  return 9 + BALL_R - 1;
}

test('存档与读档：完整还原台面状态，损坏存档安全返回 null', () => {
  const g = new Pinball('classic', rngFrom('save'));
  g.launchPlunger(0.85);
  for (let i = 0; i < 90; i++) {
    if (i % 15 === 0) g.setFlipper('left', i % 30 === 0);
    g.tick(0.016);
  }
  const snap = JSON.parse(JSON.stringify(g.save()));
  assert.ok(snap);
  const restored = Pinball.restore(snap, rngFrom('save2'));
  assert.ok(restored);
  assert.deepEqual(restored.save(), snap);

  for (const bad of [
    null,
    42,
    {},
    { ...snap, mode: 'unknown' },
    { ...snap, multIdx: 9 },
    { ...snap, pun: [true, false] },
    { ...snap, balls: [] },
    { ...snap, balls: [{ x: -50, y: 100, vx: 0, vy: 0 }] },
    { ...snap, score: -10 },
  ]) {
    assert.equal(Pinball.restore(bad), null);
  }
});

test('随机压力模拟两千帧：坐标速度始终有限且不越界卡死', () => {
  const rng = rngFrom('stress');
  const g = new Pinball('timed', rng);
  g.launchPlunger(0.8);
  for (let i = 0; i < 2000 && !g.over; i++) {
    if (rng() < 0.15) g.setFlipper('left', rng() < 0.5);
    if (rng() < 0.15) g.setFlipper('right', rng() < 0.5);
    if (g.hasBallInPlunger() && rng() < 0.2) g.launchPlunger(0.5 + rng() * 0.5);
    g.tick(0.016);
    for (const b of g.balls) {
      assert.ok(Number.isFinite(b.x) && Number.isFinite(b.y));
      assert.ok(Number.isFinite(b.vx) && Number.isFinite(b.vy));
      assert.ok(b.x >= 0 && b.x <= VIEW_W);
    }
  }
});
