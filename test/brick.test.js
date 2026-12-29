import test from 'node:test';
import assert from 'node:assert/strict';
import {
  Brick,
  MODES,
  STAGES,
  VIEW_W,
  VIEW_H,
  PADDLE_Y,
  PADDLE_H,
  PADDLE_BASE_W,
  PADDLE_WIDE_W,
  WHISKER_Y,
  ENDLESS_BOUNCE_STEP,
} from '../js/brick-core.js';
import { rngFrom } from '../js/util.js';

test('胖胖打砖块：六个关卡布局完整且均含可拆砖块', () => {
  assert.equal(STAGES.length, 6);
  for (let i = 0; i < STAGES.length; i++) {
    const g = new Brick('classic', rngFrom(`stage-${i}`));
    g.loadStage(i + 1);
    assert.ok(g.breakableCount() >= 20, `第 ${i + 1} 关应有充足可拆砖块`);
    assert.ok(g.bricks.every((b) => b.x >= 12 && b.x + b.w <= VIEW_W - 12));
  }
});

test('胖胖肚皮反弹：击球点决定反弹角度，且边缘反弹永不陷入水平卡死', () => {
  const g = new Brick('classic', rngFrom('bounce'));
  g.bricks = []; // 单独测挡板物理
  const b = g.balls[0];
  b.docked = false;

  // 偏左击中肚皮 -> 向左上方反弹
  b.x = g.paddleX - g.paddleW * 0.35;
  b.y = PADDLE_Y - PADDLE_H / 2 - b.r + 1;
  b.vx = 20;
  b.vy = 300;
  g.tick(0.01);
  assert.ok(b.vx < -80, '左腹应向左弹');
  assert.ok(b.vy < -100, '应向上弹起');

  // 极右边缘击中肚皮 -> 向右上方反弹，且纵向速度下限受保护
  b.x = g.paddleX + g.paddleW * 0.5;
  b.y = PADDLE_Y - PADDLE_H / 2 - b.r + 1;
  b.vx = -30;
  b.vy = 300;
  g.tick(0.01);
  const spd = Math.hypot(b.vx, b.vy);
  assert.ok(b.vx > 100, '右腹应向右弹');
  assert.ok(b.vy < 0 && Math.abs(b.vy) >= spd * 0.28, '极端边缘反弹仍有足够纵向速度');
});

test('开局友好度与后期速度上限：第 1 关原地按发球回落仍稳接在肚皮上不会 2 秒秒杀', () => {
  for (const seed of ['idle-a', 'idle-b', 'idle-c', 'idle-d']) {
    const g = new Brick('classic', rngFrom(seed));
    assert.ok(g.baseSpeed >= 290 && g.baseSpeed <= 320, '首关初速应温和好接');
    g.launch();
    let bouncedOnPaddle = false;
    for (let step = 0; step < 220; step++) {
      g.tick(0.016);
      for (const e of g.takeEvents()) {
        if (e.t === 'paddle') bouncedOnPaddle = true;
      }
    }
    assert.equal(g.lives, 3, '开局发球 3.5 秒内未移动也不应直接掉命');
    assert.equal(bouncedOnPaddle, true, '首球回落应自然弹在胖胖肚皮边缘破局');
  }

  const late = new Brick('classic', rngFrom('late'));
  late.stage = 20;
  assert.ok(late.baseSpeed <= 420, '多轮循环后球速仍封顶在触屏可控范围内');
});

test('四种砖块特性：纸箱一撞碎、罐头两撞碎、黄金抓板必掉道具、软垫立柱不挡过关', () => {
  const g = new Brick('classic', rngFrom('bricks'));
  g.bricks = [
    g.makeBrick(1, 1, 'box'),
    g.makeBrick(3, 1, 'tin'),
    g.makeBrick(5, 1, 'gold'),
    g.makeBrick(7, 1, 'pillar'),
  ];
  const ball = g.balls[0];
  ball.docked = false;

  // 1. 撞碎快递纸箱
  ball.x = g.bricks[0].x + 20;
  ball.y = g.bricks[0].y + 20 + ball.r - 1;
  ball.vx = 0;
  ball.vy = -300;
  g.tick(0.008);
  assert.equal(g.broken, 1);

  // 2. 鱼罐头第一下开裂不碎，第二下撞碎
  const tin = g.bricks.find((b) => b.type === 'tin');
  ball.x = tin.x + 20;
  ball.y = tin.y + 20 + ball.r - 1;
  ball.vx = 0;
  ball.vy = -300;
  g.tick(0.008);
  assert.equal(tin.hp, 1);
  assert.ok(g.takeEvents().some((e) => e.t === 'crack'));

  ball.x = tin.x + 20;
  ball.y = tin.y + 20 + ball.r - 1;
  ball.vx = 0;
  ball.vy = -300;
  g.tick(0.008);
  assert.equal(g.bricks.some((b) => b.type === 'tin'), false);
  assert.equal(g.broken, 2);

  // 3. 软垫立柱撞不碎
  const pillar = g.bricks.find((b) => b.type === 'pillar');
  ball.x = pillar.x + 20;
  ball.y = pillar.y + 20 + ball.r - 1;
  ball.vx = 0;
  ball.vy = -300;
  g.tick(0.008);
  assert.ok(g.bricks.includes(pillar));

  // 4. 黄金猫抓板必掉道具，且只剩软垫立柱时直接判定清空过关
  g.drops = [];
  const gold = g.bricks.find((b) => b.type === 'gold');
  // 另加一块黄金砖测必掉道具（最后一块碎掉会直接进下一关清空场地）
  const extraBox = g.makeBrick(0, 2, 'box');
  g.bricks.push(extraBox);
  ball.x = gold.x + 20;
  ball.y = gold.y + 20 + ball.r - 1;
  ball.vx = 0;
  ball.vy = -300;
  g.tick(0.008);
  assert.equal(g.drops.length, 1, '黄金猫抓板必须 100% 掉落道具');

  // 撞碎最后一块可拆砖（场上仍留有软垫立柱 pillar）-> 触发 stageClear
  ball.x = extraBox.x + 20;
  ball.y = extraBox.y + 20 + ball.r - 1;
  ball.vx = 0;
  ball.vy = -300;
  g.tick(0.008);
  const evs = g.takeEvents();
  assert.ok(evs.some((e) => e.t === 'stageClear'), '软垫立柱不应阻挡清关');
  assert.equal(g.stagesCleared, 1);
  assert.equal(g.stage, 2);
});

test('四种掉落道具与 1500 分回血规则', () => {
  const g = new Brick('classic', rngFrom('powerups'));
  g.bricks = [g.makeBrick(4, 1, 'box')];

  // wide: 吃胖拉长 14 秒
  assert.equal(g.paddleW, PADDLE_BASE_W);
  g.spawnDrop(g.paddleX, PADDLE_Y - 6, 'wide');
  g.tick(0.02);
  assert.equal(g.paddleW, PADDLE_WIDE_W);
  for (let i = 0; i < 142; i++) g.tick(0.1);
  assert.equal(g.paddleW, PADDLE_BASE_W);

  // multi: 三球毛线
  assert.equal(g.balls.length, 1);
  g.applyPowerup('multi');
  assert.equal(g.balls.length, 3);
  assert.ok(g.balls.every((b) => !b.docked));

  // catch: 猫爪抱球 + 4 秒自动弹出
  g.balls = g.balls.slice(0, 1);
  g.applyPowerup('catch');
  assert.equal(g.catchArmed, true);
  const b = g.balls[0];
  b.x = g.paddleX + 10;
  b.y = PADDLE_Y - PADDLE_H / 2 - b.r + 1;
  b.vx = 0;
  b.vy = 300;
  g.tick(0.01);
  assert.equal(b.docked, true, '猫爪抱球应在下次碰肚皮时接住毛线球');
  assert.equal(g.catchArmed, false);
  for (let i = 0; i < 42; i++) g.tick(0.1);
  assert.equal(b.docked, false, '接住超过 4 秒应自动弹出');

  // fish: +50 分且每满 1500 分恢复 1 颗心（上限 3）
  g.lives = 2;
  g.score = 1460;
  g.applyPowerup('fish');
  assert.equal(g.score, 1510);
  assert.equal(g.lives, 3);
  assert.ok(g.takeEvents().some((e) => e.t === 'heart'));
});

test('无尽纸箱墙与扫地机巡逻玩法', () => {
  // 无尽模式：每 12 次肚皮反弹下压一层，压到胡须线结束
  const e = new Brick('endless', rngFrom('endless'));
  e.launch();
  const topBefore = Math.max(...e.bricks.map((br) => br.y));
  e.paddleBounces = ENDLESS_BOUNCE_STEP - 1;
  const ball = e.balls[0];
  ball.x = e.paddleX;
  ball.y = PADDLE_Y - PADDLE_H / 2 - ball.r + 1;
  ball.vy = 320;
  e.tick(0.01);
  const topAfter = Math.max(...e.bricks.map((br) => br.y));
  assert.ok(topAfter > topBefore, '第 12 次接球后纸箱墙应整体下移一层');

  // 压到胡须判定结束
  e.bricks[0].y = WHISKER_Y - e.bricks[0].h + 2;
  e.checkWhiskerLimit();
  assert.equal(e.over, true);

  // 扫地机巡逻：撞到圆圆扫地机反弹并掉落小鱼干
  const r = new Brick('robo', rngFrom('robo'));
  assert.ok(r.robo);
  r.drops = [];
  const rb = r.balls[0];
  rb.docked = false;
  rb.x = r.robo.x;
  rb.y = r.robo.y + r.robo.r + rb.r - 1;
  rb.vx = 20;
  rb.vy = -340;
  r.tick(0.01);
  assert.ok(rb.vy > 0, '撞到扫地机下沿应向下弹回');
  assert.ok(r.drops.some((d) => d.type === 'fish'), '撞击扫地机应掉落小鱼干');
});

test('存档与读档严密校验，随机模拟不崩不卡', () => {
  for (const mode of Object.keys(MODES)) {
    const rng = rngFrom(`sim-${mode}`);
    const g = new Brick(mode, rng);
    g.launch();
    for (let step = 0; step < 600 && !g.over; step++) {
      if (g.balls[0]) g.moveTo(g.balls[0].x + (rng() - 0.5) * 30);
      if (g.hasDockedBall()) g.launch();
      g.tick(0.03);
      if (step % 75 === 0 && !g.over) {
        const snap = JSON.parse(JSON.stringify(g.save()));
        const restored = Brick.restore(snap, rngFrom('r'));
        assert.ok(restored);
        assert.deepEqual(JSON.parse(JSON.stringify(restored.save())), snap);
      }
    }
  }

  const ok = new Brick('robo', rngFrom(1)).save();
  for (const bad of [
    null,
    42,
    {},
    { ...ok, mode: 'unknown' },
    { ...ok, lives: 0 },
    { ...ok, lives: 9 },
    { ...ok, balls: [] },
    { ...ok, robo: null },
    { ...ok, drops: [{ x: 10, y: 10, vy: 100, r: 10, type: 'laser' }] },
  ]) {
    assert.equal(Brick.restore(bad), null);
  }
});
