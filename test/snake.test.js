import test from 'node:test';
import assert from 'node:assert/strict';
import { Snake, COLS, ROWS, MODES, BONUS_TIME, MINT_DURATION, wallsFor } from '../js/snake-core.js';
import { rngFrom } from '../js/util.js';

test('初始状态：15×17 地毯正中安全走廊出生，3 节身体，生成首条小鱼干', () => {
  const g = new Snake('classic', rngFrom('init'));
  assert.equal(COLS, 15);
  assert.equal(ROWS, 17);
  assert.equal(g.body.length, 3);
  assert.deepEqual(g.dir, { dx: 1, dy: 0 });
  assert.ok(g.food && g.food.x >= 0 && g.food.x < COLS && g.food.y >= 0 && g.food.y < ROWS);
  assert.ok(!g.body.some((p) => p.x === g.food.x && p.y === g.food.y));
});

test('吃小鱼干：加分、长身体、累计鱼干数并柔和提速', () => {
  const g = new Snake('classic', rngFrom('eat'));
  const t0 = g.stepTime;
  g.food = { x: 8, y: 8 };
  assert.ok(g.step());
  assert.equal(g.score, 10);
  assert.equal(g.fishEaten, 1);
  assert.equal(g.body.length, 4);
  assert.deepEqual(g.body[0], { x: 8, y: 8 });
  assert.ok(g.stepTime < t0 && g.stepTime >= 0.095);

  // 满速曲线检查：0.19s 起步，吃 100 条鱼干后依然保底 >= 0.105s，触屏滑动从容可控
  assert.ok(Math.abs(t0 - 0.19) < 0.005);
  g.fishEaten = 100;
  assert.ok(g.stepTime >= 0.105 && g.stepTime < 0.11);
});

test('两步转向队列：快速连按「上 -> 左」顺滑折返，不会 180 度误撞脖子', () => {
  const g = new Snake('classic', rngFrom('turn'));
  g.food = { x: 0, y: 0 };
  // 朝右走时直接按左（180度）应被忽略
  assert.equal(g.queueName('left'), false);
  // 同帧快速连按 上 -> 左：第一步朝上，第二步朝左
  assert.equal(g.queueName('up'), true);
  assert.equal(g.queueName('left'), true);
  // 队列满 2 步后多余输入忽略
  assert.equal(g.queueName('down'), false);

  g.step();
  assert.deepEqual(g.body[0], { x: 7, y: 7 });
  assert.equal(g.over, false);

  g.step();
  assert.deepEqual(g.body[0], { x: 6, y: 7 });
  assert.equal(g.over, false);
});

test('限时奖励：第 3 条鱼出猫薄荷球，每 5 条鱼必出黄金冻干，超时自动消失', () => {
  const g = new Snake('classic', rngFrom('bonus'));
  // 吃满 3 条触发猫薄荷球
  g.fishEaten = 2;
  g.food = { x: 8, y: 8 };
  g.step();
  assert.equal(g.fishEaten, 3);
  assert.ok(g.bonus && g.bonus.type === 'mint' && g.bonus.t === BONUS_TIME);

  // 限时充裕（>= 10 秒可横跨对角线），超时后自动消失
  assert.ok(BONUS_TIME >= 10);
  g.dir = { dx: 0, dy: -1 };
  g.bonus = { type: 'mint', x: 1, y: 1, t: 0.2, total: BONUS_TIME };
  g.tick(0.25);
  assert.equal(g.bonus, null);
  assert.ok(g.takeEvents().some((e) => e.t === 'expire' && e.type === 'mint'));

  // 第 5 条鱼必出黄金冻干（+35 分，身体 +1）
  const g2 = new Snake('classic', rngFrom('gold'));
  g2.fishEaten = 4;
  g2.food = { x: 8, y: 8 };
  g2.step();
  assert.equal(g2.fishEaten, 5);
  assert.ok(g2.bonus && g2.bonus.type === 'gold');

  const lenBefore = g2.body.length;
  const scoreBefore = g2.score;
  g2.bonus.x = 9;
  g2.bonus.y = 8;
  g2.food = { x: 0, y: 0 };
  g2.step();
  assert.equal(g2.bonus, null);
  assert.equal(g2.score - scoreBefore, 35);
  assert.equal(g2.body.length, lenBefore + 1);
});

test('猫薄荷微醺护盾：6 秒内可安全抵挡一次撞墙偏转或一次穿身，无护盾则结束', () => {
  // 1) 撞墙护盾弹开
  const g = new Snake('classic', rngFrom('shield-wall'));
  g.body = [{ x: 13, y: 8 }, { x: 12, y: 8 }, { x: 11, y: 8 }];
  g.dir = { dx: 1, dy: 0 };
  g.food = { x: 0, y: 0 };
  g.bonus = { type: 'mint', x: 14, y: 8, t: 8, total: 8 };
  g.step(); // 吃到 (14,8) 的猫薄荷球
  assert.equal(g.mintTime, MINT_DURATION);
  assert.equal(g.score, 20);

  g.step(); // 在 (14,8) 继续朝右撞墙 -> 护盾生效并自动转向侧方安全走廊
  assert.equal(g.over, false);
  assert.equal(g.mintTime, 0);
  assert.equal(g.dir.dx, 0);
  assert.equal(Math.abs(g.dir.dy), 1);
  assert.ok(g.takeEvents().some((e) => e.t === 'shield' && e.kind === 'wall'));

  // 2) 咬自己护盾穿身
  const s = new Snake('classic', rngFrom('shield-self'));
  s.body = [
    { x: 6, y: 6 },
    { x: 7, y: 6 },
    { x: 7, y: 7 },
    { x: 6, y: 7 },
    { x: 5, y: 7 },
    { x: 5, y: 6 },
  ];
  s.dir = { dx: 0, dy: 1 }; // 下一步走到 (6,7) 会撞到身体第 3 节
  s.food = { x: 0, y: 0 };
  s.mintTime = 4;
  assert.equal(s.step(), true);
  assert.equal(s.over, false);
  assert.equal(s.mintTime, 0);
  assert.deepEqual(s.body[0], { x: 6, y: 7 });

  // 没有护盾再撞自己则游戏结束
  const c = new Snake('classic', rngFrom('crash-self'));
  c.body = [
    { x: 6, y: 6 },
    { x: 7, y: 6 },
    { x: 7, y: 7 },
    { x: 6, y: 7 },
    { x: 5, y: 7 },
  ];
  c.dir = { dx: 0, dy: 1 };
  c.food = { x: 0, y: 0 };
  assert.equal(c.step(), false);
  assert.equal(c.over, true);
});

test('追尾巴转圈：不增长时走入即将腾空的尾格不算自撞', () => {
  const g = new Snake('classic', rngFrom('tail'));
  g.body = [
    { x: 5, y: 5 },
    { x: 6, y: 5 },
    { x: 6, y: 6 },
    { x: 5, y: 6 },
  ];
  g.dir = { dx: 0, dy: 1 }; // (5,6) 是当前尾巴，这一步尾巴会挪开
  g.food = { x: 0, y: 0 };
  assert.equal(g.step(), true);
  assert.equal(g.over, false);
  assert.deepEqual(g.body[0], { x: 5, y: 6 });
});

test('纸箱迷宫与午后散步模式：对称障碍加分、四边穿墙散步', () => {
  // 纸箱迷宫对称性与加分
  const box = new Snake('box', rngFrom('box'));
  const walls = wallsFor('box');
  assert.ok(walls.length > 0);
  for (const w of walls) {
    assert.ok(box.isWall(COLS - 1 - w.x, w.y), '左右应对称');
    assert.ok(box.isWall(w.x, ROWS - 1 - w.y), '上下应对称');
  }
  assert.ok(box.body.every((p) => !box.isWall(p.x, p.y)), '出生带不能压在纸箱上');
  box.food = { x: 8, y: 8 };
  box.step();
  assert.equal(box.score, 10 + MODES.box.bonus);

  // 撞上纸箱结束
  box.body = [{ x: 2, y: 1 }, { x: 1, y: 1 }, { x: 0, y: 1 }];
  box.dir = { dx: 0, dy: 1 }; // (2,2) 是纸箱
  assert.equal(box.step(), false);
  assert.equal(box.over, true);

  // 纸箱迷宫拓扑检查：全图任意非障碍格至少有 2 个相邻出口，绝无一格死胡同陷阱
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      if (box.isWall(x, y)) continue;
      let openNeighbors = 0;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx >= 0 && nx < COLS && ny >= 0 && ny < ROWS && !box.isWall(nx, ny)) openNeighbors++;
      }
      assert.ok(openNeighbors >= 2, `格子 (${x},${y}) 出口数应 >= 2，实为 ${openNeighbors}`);
    }
  }

  // 午后散步四边穿墙
  const zen = new Snake('zen', rngFrom('zen'));
  zen.food = { x: 2, y: 2 };
  zen.body = [{ x: COLS - 1, y: 8 }, { x: COLS - 2, y: 8 }, { x: COLS - 3, y: 8 }];
  zen.dir = { dx: 1, dy: 0 };
  assert.equal(zen.step(), true);
  assert.deepEqual(zen.body[0], { x: 0, y: 8 });
  assert.equal(zen.over, false);

  zen.body = [{ x: 4, y: 0 }, { x: 4, y: 1 }, { x: 4, y: 2 }];
  zen.dir = { dx: 0, dy: -1 };
  assert.equal(zen.step(), true);
  assert.deepEqual(zen.body[0], { x: 4, y: ROWS - 1 });
});

test('存档与读档：多模式随机步进状态一致，坏存档安全返回 null', () => {
  for (const mode of Object.keys(MODES)) {
    const rng = rngFrom(`fuzz-${mode}`);
    const g = new Snake(mode, rng);
    const dirs = ['up', 'down', 'left', 'right'];
    for (let i = 0; i < 400 && !g.over; i++) {
      if (rng() < 0.45) g.queueName(dirs[Math.floor(rng() * 4)]);
      if (rng() < 0.2) g.queueName(dirs[Math.floor(rng() * 4)]);
      g.tick(0.06);
      if (!g.over && i % 17 === 0) {
        const raw = JSON.parse(JSON.stringify(g.save()));
        const restored = Snake.restore(raw, rngFrom('r'));
        assert.ok(restored, `${mode} 正常存档应可恢复`);
        assert.deepEqual(restored.save(), raw);
      }
    }
  }

  const ok = new Snake('box', rngFrom('ok')).save();
  const badCases = [
    null,
    42,
    {},
    { ...ok, mode: 'unknown' },
    { ...ok, body: [[7, 8], [6, 8]] }, // 少于 3 节
    { ...ok, body: [[7, 8], [5, 8], [4, 8]] }, // 身体断开不相邻
    { ...ok, body: [[2, 2], [2, 1], [2, 0]] }, // 压在纸箱墙上
    { ...ok, body: [[99, 8], [98, 8], [97, 8]] }, // 越界
    { ...ok, dir: [1, 1] }, // 对角线非法方向
    { ...ok, turnQueue: [[0, 1], [1, 0], [0, -1]] }, // 队列超长
    { ...ok, food: [7, 8] }, // 鱼干压在蛇身上
    { ...ok, bonus: { type: 'fish', x: 1, y: 1, t: 3, total: 8 } }, // 非法奖励种类
    { ...ok, score: -10 },
    { ...ok, mintTime: 99 },
  ];
  for (const bad of badCases) {
    assert.equal(Snake.restore(bad), null);
  }
});
