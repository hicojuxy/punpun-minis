import test from 'node:test';
import assert from 'node:assert/strict';
import {
  Jump,
  VIEW_W,
  VIEW_H,
  PX_PER_METER,
  RACE_GOAL,
  JUMP_VY,
  CUSHION_VY,
  ROCKET_TIME,
  MAX_JUMP_APEX,
} from '../js/jump-core.js';
import { rngFrom } from '../js/util.js';

test('踏板生成：三种玩法下相邻真实踏板垂直间距永远不超过最大跳跃高度 * 0.82', () => {
  const safeLimit = MAX_JUMP_APEX * 0.82;
  for (const mode of ['classic', 'race', 'crispy']) {
    for (let seed = 0; seed < 12; seed++) {
      const g = new Jump(mode, rngFrom(`${mode}-${seed}`));
      // 模拟一路往上滚到 1600 米高空，检查所有生成的踏板序列
      for (let step = 0; step < 30; step++) {
        g.camY -= 600;
        g.fillPlatforms();
      }
      const sorted = [...g.platforms].sort((a, b) => b.y - a.y);
      assert.ok(sorted.length > 100);
      for (let i = 1; i < sorted.length; i++) {
        const gap = sorted[i - 1].y - sorted[i].y;
        assert.ok(gap > 0, `${mode} 出现重叠或倒序踏板`);
        assert.ok(gap <= safeLimit + 1e-6, `${mode} 间距过大: ${gap} > ${safeLimit}`);
      }
      if (mode === 'crispy') {
        const fragileOrMove = sorted.filter((p) => p.type === 'fragile' || p.type === 'move').length;
        assert.ok(fragileOrMove > sorted.length * 0.82, '脆皮纸箱塔应绝大部分为快递盒或扫地机');
      }
    }
  }
});

test('下落自动弹跳与左右穿墙：x < 0 穿到右边，x > VIEW_W 穿到左边', () => {
  const g = new Jump('classic', rngFrom('wrap'));
  g.platforms = [
    { id: 1, x: 200, y: 500, w: 80, type: 'wood', vx: 0, item: null, itemTaken: false, broken: false, boing: 0 },
  ];
  g.x = 200;
  g.y = 492;
  g.vy = 220; // 正在下落
  g.tick(0.06);
  assert.ok(g.vy < 0, '踩中踏板后应自动向上弹起');
  assert.equal(g.bounces, 1);
  assert.ok(g.takeEvents().some((e) => e.t === 'bounce'));

  // 往左穿墙
  g.x = 4;
  g.setDir(-1);
  g.tick(0.08);
  assert.ok(g.x > VIEW_W - 40 && g.x < VIEW_W, `往左穿墙后 x=${g.x}`);

  // 往右穿墙
  g.vx = 0;
  g.x = VIEW_W - 3;
  g.setDir(1);
  g.tick(0.12);
  assert.ok(g.x >= 0 && g.x < 40, `往右穿墙后 x=${g.x}`);
});

test('长局压力测试：随机左右操控与道具穿插下状态始终合法，随时可存档读档', () => {
  for (let seed = 0; seed < 15; seed++) {
    const rng = rngFrom(`fuzz-${seed}`);
    const g = new Jump(seed % 3 === 0 ? 'crispy' : seed % 3 === 1 ? 'race' : 'classic', rng);
    for (let i = 0; i < 600 && !g.over; i++) {
      const r = rng();
      if (r < 0.3) g.setDir(-1);
      else if (r < 0.6) g.setDir(1);
      else if (r < 0.8) g.steerTo(rng() * VIEW_W);
      else g.setDir(0);
      g.tick(0.04);
      assert.ok(g.x >= 0 && g.x < VIEW_W);
      assert.ok(Number.isFinite(g.y) && Number.isFinite(g.score));
      if (i % 47 === 0 && !g.over) {
        const s = JSON.parse(JSON.stringify(g.save()));
        assert.deepEqual(Jump.restore(s).save(), s);
      }
    }
  }
});

test('脆皮快递盒：给一次完整弹跳后立刻塌掉，不能原地连踩第二次', () => {
  const g = new Jump('crispy', rngFrom('fragile'));
  g.platforms = [
    { id: 1, x: 200, y: 500, w: 80, type: 'fragile', vx: 0, item: null, itemTaken: false, broken: false, boing: 0 },
  ];
  g.topY = -5000;
  g.x = 200;
  g.y = 494;
  g.vy = 180;
  g.tick(0.05);
  const events = g.takeEvents();
  assert.ok(events.some((e) => e.t === 'fragile'));
  assert.ok(g.vy < -500, '脆皮盒第一脚应给出完整起跳速度');
  assert.equal(g.platforms.length, 0, '塌掉的快递盒应移除');

  // 落回来时不再有踏板，掉出底边结束
  for (let i = 0; i < 60 && !g.over; i++) g.tick(0.05);
  assert.equal(g.over, true);
  assert.equal(g.won, false);
});

test('弹簧软垫、猫薄荷喷气包与悬空小鱼干加分', () => {
  const g = new Jump('classic', rngFrom('items'));
  g.topY = -40000;
  g.platforms = [
    { id: 1, x: 200, y: 500, w: 80, type: 'wood', vx: 0, item: 'cushion', itemTaken: false, broken: false, boing: 0 },
    { id: 2, x: 200, y: 340, w: 80, type: 'wood', vx: 0, item: 'fish', itemTaken: false, broken: false, boing: 0 },
  ];
  g.x = 200;
  g.y = 494;
  g.vy = 200;
  g.tick(0.04);
  assert.ok(g.takeEvents().some((e) => e.t === 'spring'));
  // 弹簧起跳初速对应约 1.85 倍高度
  const ratio = (CUSHION_VY * CUSHION_VY) / (JUMP_VY * JUMP_VY);
  assert.ok(ratio > 1.83 && ratio < 1.87);

  // 继续上升经过小鱼干并飞到弹簧最高点（约 292px > 普通 158px）
  let highestY = g.y;
  for (let i = 0; i < 30; i++) {
    g.tick(0.02);
    highestY = Math.min(highestY, g.y);
  }
  assert.equal(g.fish, 1, '上升途中应吃到小鱼干');
  assert.ok(500 - highestY > MAX_JUMP_APEX * 1.75, '弹簧跳起高度显著高于普通踏板');
  assert.equal(g.score, g.meters * 10 + 50);

  // 触发猫薄荷喷气包：1.6 秒冲刺约 +275 米
  const beforeMeters = g.meters;
  g.platforms.push({ id: 3, x: g.x, y: g.y, w: 80, type: 'wood', vx: 0, item: 'rocket', itemTaken: false, broken: false, boing: 0 });
  g.tick(0.02);
  assert.ok(g.rocketT > 1.4);
  for (let t = 0; t < ROCKET_TIME + 0.1; t += 0.05) g.tick(0.05);
  assert.equal(g.rocketT, 0);
  const gained = g.meters - beforeMeters;
  assert.ok(gained >= 250 && gained <= 305, `喷气包爬升米数应约 275m，实际 ${gained}m`);
});

test('空中手感急停与高空脆皮塔可达性：松手滑行距离 < 18px，1800m+ 脆皮踏板无死局距离陷阱', () => {
  const g = new Jump('classic', rngFrom('snappy'));
  g.setDir(1);
  g.tick(0.2);
  const xRelease = g.x;
  g.setDir(0);
  g.tick(0.2);
  const slide = ((g.x - xRelease) + VIEW_W) % VIEW_W;
  assert.ok(slide < 18, `松开方向键后制动滑行应紧凑不打滑，实际滑行 ${slide.toFixed(1)}px`);

  const cr = new Jump('crispy', rngFrom('high-crispy'));
  for (let i = 0; i < 40; i++) {
    cr.camY -= 600;
    cr.fillPlatforms();
  }
  const sorted = [...cr.platforms].sort((a, b) => b.y - a.y);
  for (let i = 1; i < sorted.length; i++) {
    if (sorted[i - 1].type === 'fragile') {
      const dx = cr.toroidalDx(sorted[i].x, sorted[i - 1].x);
      assert.ok(dx <= VIEW_W * 0.48, `脆皮盒上方下一踏板水平环形距离必须在单跳可达范围内: dx=${dx}`);
    }
  }
});

test('千米冲顶：爬到 1000 米立即获胜', () => {
  const g = new Jump('race', rngFrom('race'));
  g.y = g.startY - (RACE_GOAL - 5) * PX_PER_METER;
  g.minY = g.y;
  g.camY = g.y - 245;
  g.vy = JUMP_VY;
  g.fillPlatforms();
  g.tick(0.15);
  assert.ok(g.meters >= RACE_GOAL);
  assert.equal(g.won, true);
  assert.equal(g.over, true);
  assert.ok(g.takeEvents().some((e) => e.t === 'win'));
});

test('存档与读档校验：正常进度原样恢复，损坏数据安全返回 null', () => {
  const g = new Jump('classic', rngFrom('save'));
  g.setDir(1);
  for (let i = 0; i < 25; i++) g.tick(0.04);
  const raw = JSON.parse(JSON.stringify(g.save()));
  assert.ok(raw);
  const restored = Jump.restore(raw, rngFrom('save'));
  assert.ok(restored);
  assert.deepEqual(restored.save(), raw);

  for (const bad of [
    null,
    42,
    {},
    { ...raw, mode: 'unknown' },
    { ...raw, x: -5 },
    { ...raw, meters: -1 },
    { ...raw, platforms: [] },
    { ...raw, platforms: [{ ...raw.platforms[0], type: 'lava' }] },
  ]) {
    assert.equal(Jump.restore(bad), null);
  }

  // 已结束的局不存档
  g.y = g.camY + VIEW_H + 100;
  g.vy = 400;
  g.tick(0.05);
  assert.equal(g.over, true);
  assert.equal(g.save(), null);
});
