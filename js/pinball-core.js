// 胖胖弹珠台核心物理与规则：纯数据与几何计算，不依赖 DOM 或 Canvas，可在 Node 中直接测试
import { clamp } from './util.js';

export const VIEW_W = 400;
export const VIEW_H = 600;

// 主球台区域 x ∈ [22, 344]，对称中心 CX = 183；右侧发球道 x ∈ [344, 378]，中心 361
export const WALL_L = 22;
export const LANE_WALL = 344;
export const WALL_R = 378;
export const CX = 183;
export const LANE_X = 361;

// 顶部大圆拱：圆心 (200, 196)，半径 178，左右正好与 x=22 和 x=378 在 y=196 处相切，最高点 y=18
export const ARCH_CX = 200;
export const ARCH_CY = 196;
export const ARCH_R = 178;

export const BALL_R = 9.5;
export const FLIP_LEN = 57.5;
export const FLIP_R = 7;
export const SAVER_X = CX;
export const SAVER_Y = 554;
export const SAVER_R = 9;

export const MULTIPLIERS = [1, 2, 3, 5];

const GRAVITY = 520;
const MAX_SPEED = 1060;
const FLIP_UP_SPEED = 19.5;
const FLIP_DOWN_SPEED = 11.0;
const LEFT_REST = 0.44; // ~25.2°
const LEFT_UP = -0.54; // ~-30.9°
const RIGHT_REST = Math.PI - LEFT_REST;
const RIGHT_UP = Math.PI - LEFT_UP;

export const MODES = {
  classic: { name: '三球街机', desc: '经典三颗弹珠，打亮 P-U-N 召唤双球狂欢。', balls: 3 },
  timed: { name: '两分钟狂欢', desc: '限时 120 秒无限弹珠，落洞立刻补发，尽管猛攻。', limit: 120 },
  oneball: { name: '一球入魂', desc: '只有一颗弹珠，开局送 15 秒鱼干救球栓。', balls: 1 },
};

// P-U-N 顶部鱼灯通道（贴近圆拱顶部落球轨迹，发球控力与左右外环冲顶皆可顺畅点亮）
export const PUN_LANES = [
  { id: 0, letter: 'P', x: 135, y: 76, r: 21 },
  { id: 1, letter: 'U', x: 183, y: 74, r: 21 },
  { id: 2, letter: 'N', x: 231, y: 76, r: 21 },
];

// 通道隔板胶囊线段
export const LANE_DIVIDERS = [
  { x1: 111, y1: 58, x2: 111, y2: 94, r: 4 },
  { x1: 159, y1: 54, x2: 159, y2: 94, r: 4 },
  { x1: 207, y1: 54, x2: 207, y2: 94, r: 4 },
  { x1: 255, y1: 58, x2: 255, y2: 94, r: 4 },
];

// 中心大肚皮胖胖 + 三只猫友圆弹柱
export const BUMPERS_DEF = [
  { id: 'pang', coat: 'punpun', x: 183, y: 244, r: 30, pts: 45, kick: 340, big: true },
  { id: 'blue', coat: 'blue', x: 105, y: 194, r: 19, pts: 25, kick: 295, big: false },
  { id: 'peach', coat: 'peach', x: 261, y: 194, r: 19, pts: 25, kick: 295, big: false },
  { id: 'mint', coat: 'mint', x: 183, y: 148, r: 19, pts: 25, kick: 295, big: false },
];

// 左右零食倍率靶（贴在左右边墙上）
export const SNACK_TARGETS = [
  { id: 'left', x1: 26, y1: 286, x2: 26, y2: 332, r: 5.5, nx: 1, ny: 0 },
  { id: 'right', x1: 340, y1: 286, x2: 340, y2: 332, r: 5.5, nx: -1, ny: 0 },
];

// 左上轨道旋转风车（穿过即飞速旋转加分并攒倍率）
export const SPINNER = { x: 63, y: 244, r: 18 };

// 左右斜向弹射三角（Slingshots）与底部导流斜轨（Inlanes）
export const SLINGS = [
  {
    id: 'left',
    pts: 12,
    verts: [[56, 382], [56, 438], [102, 472]],
    kicker: { x1: 56, y1: 382, x2: 102, y2: 472, nx: 0.8904, ny: -0.4551 },
  },
  {
    id: 'right',
    pts: 12,
    verts: [[310, 382], [310, 438], [264, 472]],
    kicker: { x1: 264, y1: 472, x2: 310, y2: 382, nx: -0.8904, ny: -0.4551 },
  },
];

// 静态碰撞墙线段（全部无缝衔接到猫爪挡板转轴 104 / 262）
const WALL_SEGMENTS = [
  // 左右主边墙直线段（y >= ARCH_CY 到导流斜轨起点）
  { x1: WALL_L, y1: ARCH_CY, x2: WALL_L, y2: 456, r: 2, bounce: 0.52 },
  { x1: WALL_R, y1: ARCH_CY, x2: WALL_R, y2: 572, r: 2, bounce: 0.45 },
  // 发球道内侧隔墙（y = 184..572）及顶端宽敞平滑导角
  { x1: LANE_WALL, y1: 184, x2: LANE_WALL, y2: 572, r: 3.5, bounce: 0.5 },
  { x1: 330, y1: 156, x2: LANE_WALL, y2: 184, r: 3.5, bounce: 0.5 },
  // 左右底部导流斜轨（Inlanes），把两侧落球稳稳送到左右猫爪根部
  { x1: WALL_L, y1: 456, x2: 104, y2: 515.5, r: 5, bounce: 0.32 },
  { x1: LANE_WALL, y1: 456, x2: 262, y2: 515.5, r: 5, bounce: 0.32 },
  // 左右三角弹射器被动背边与底边
  { x1: 56, y1: 382, x2: 56, y2: 438, r: 4, bounce: 0.48 },
  { x1: 56, y1: 438, x2: 102, y2: 472, r: 4, bounce: 0.42 },
  { x1: 310, y1: 382, x2: 310, y2: 438, r: 4, bounce: 0.48 },
  { x1: 310, y1: 438, x2: 264, y2: 472, r: 4, bounce: 0.42 },
];

// 单向门线段：球出开发球道后，封闭 (330,156) 到外圆拱顶壁 (354,108) 的通道口，绝不倒灌进发球道
export const ONE_WAY_GATE = { x1: 330, y1: 156, x2: 354, y2: 108, r: 3.5 };

function closestOnSegment(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len2 = dx * dx + dy * dy;
  const t = len2 > 1e-8 ? clamp(((px - x1) * dx + (py - y1) * dy) / len2, 0, 1) : 0;
  return { x: x1 + dx * t, y: y1 + dy * t, t };
}

export class Pinball {
  constructor(mode = 'classic', rng = Math.random) {
    this.mode = MODES[mode] ? mode : 'classic';
    this.rng = rng;
    this.score = 0;
    this.time = 0;
    this.timeLeft = MODES[this.mode].limit || 0;
    this.ballsLeft = MODES[this.mode].balls || 1;
    this.multIdx = 0;
    this.snackLit = [false, false];
    this.pun = [false, false, false];
    this.multiFlash = 0;
    this.multisTriggered = 0;
    this.bumperHits = 0;
    this.maxMult = 1;
    this.saverTime = this.mode === 'oneball' ? 15 : 0;
    this.graceTime = 0;
    this.started = false;
    this.over = false;
    this.won = false;

    this.plungerHeld = false;
    this.plungerCharge = 0;
    this.plungerSnap = 0;

    this.flippers = {
      left: { id: 'left', x: 105, y: 516, angle: LEFT_REST, rest: LEFT_REST, up: LEFT_UP, held: false, omega: 0 },
      right: { id: 'right', x: 261, y: 516, angle: RIGHT_REST, rest: RIGHT_REST, up: RIGHT_UP, held: false, omega: 0 },
    };

    this.bumpers = BUMPERS_DEF.map((b) => ({ ...b, hitT: 0 }));
    this.slings = SLINGS.map((s) => ({ ...s, hitT: 0, cd: 0 }));
    this.snacks = SNACK_TARGETS.map((t) => ({ ...t, hitT: 0, cd: 0 }));
    this.spinner = { ...SPINNER, angle: 0, vel: 0, turnAcc: 0, cd: 0 };

    this.balls = [];
    this.nextBallId = 1;
    this.events = [];
    this.spawnPlungerBall(false);
  }

  get multiplier() {
    return MULTIPLIERS[this.multIdx] || 1;
  }

  get saverActive() {
    return this.saverTime > 0;
  }

  emit(t, data = {}) {
    this.events.push({ t, ...data });
  }

  takeEvents() {
    const e = this.events;
    this.events = [];
    return e;
  }

  plungerTopY() {
    return 530 + this.plungerCharge * 36;
  }

  hasBallInPlunger() {
    return this.balls.some((b) => b.inLane);
  }

  spawnPlungerBall(golden = false) {
    const b = {
      id: this.nextBallId++,
      x: LANE_X,
      y: this.plungerTopY() - BALL_R - 0.5,
      vx: 0,
      vy: 0,
      inLane: true,
      golden,
      laneCd: [0, 0, 0],
      stuckT: 0,
      slingChain: 0,
      anchorX: LANE_X,
      anchorY: 520,
      boxT: 0,
    };
    this.balls.push(b);
    return b;
  }

  setFlipper(side, down) {
    const f = this.flippers[side];
    if (!f || this.over) return false;
    const next = Boolean(down);
    if (f.held === next) return false;
    f.held = next;
    if (next) this.emit('flip', { side });
    return true;
  }

  setPlunger(down) {
    if (this.over) return false;
    const next = Boolean(down);
    if (next) {
      if (!this.hasBallInPlunger()) return false;
      this.plungerHeld = true;
      return true;
    }
    if (!this.plungerHeld) return false;
    this.plungerHeld = false;
    if (this.hasBallInPlunger()) {
      // 轻点也能顺畅发球出轨；长按可精确控制落入 P / U / N 哪条道
      const power = this.plungerCharge < 0.2 ? 0.68 : clamp(this.plungerCharge, 0.38, 1);
      this.launchPlunger(power);
      return true;
    }
    this.plungerCharge = 0;
    return false;
  }

  launchPlunger(power = 0.78) {
    if (this.over) return false;
    const p = clamp(power, 0.25, 1);
    let fired = false;
    for (const b of this.balls) {
      if (b.inLane && b.y > 430) {
        const jitter = (this.rng() - 0.5) * 16;
        // 调校弹簧冲量：60%~100% 蓄力 100% 顺畅出轨，且按力度自然落入 N / U / P 顶部鱼灯道或左外环风车
        b.vy = -(760 + p * 185) + jitter;
        b.vx = (this.rng() - 0.5) * 5;
        fired = true;
      }
    }
    this.plungerCharge = 0;
    this.plungerHeld = false;
    if (fired) {
      this.started = true;
      this.plungerSnap = 0.22;
      this.emit('launch', { power: p });
    }
    return fired;
  }

  addScore(base) {
    const pts = Math.round(base * this.multiplier);
    this.score += pts;
    return pts;
  }

  advanceMultiplier(x, y) {
    if (this.multIdx < MULTIPLIERS.length - 1) {
      this.multIdx++;
      this.maxMult = Math.max(this.maxMult, this.multiplier);
      const pts = this.addScore(35);
      this.emit('multiplier', { mult: this.multiplier, pts, x, y });
    } else {
      const pts = this.addScore(75);
      this.emit('jackpot', { mult: this.multiplier, pts, x, y });
    }
  }

  triggerMultiball() {
    this.pun = [false, false, false];
    this.multiFlash = 1.8;
    this.multisTriggered++;
    // 随双球狂欢触发次数递减救球栓时长，杜绝无限续杯死循环
    const grantSaver = this.multisTriggered === 1 ? 7.5 : this.multisTriggered === 2 ? 4 : 2;
    this.saverTime = Math.max(this.saverTime, grantSaver);
    const pts = this.addScore(150);
    // 场上不足 3 颗球时从顶部拱道滚出一颗金毛线球！
    let spawned = null;
    if (this.balls.length < 3) {
      spawned = {
        id: this.nextBallId++,
        x: 245,
        y: 46,
        vx: -105 + (this.rng() - 0.5) * 30,
        vy: 65,
        inLane: false,
        golden: true,
        laneCd: [0.35, 0.35, 0.35],
        stuckT: 0,
        slingChain: 0,
        anchorX: 245,
        anchorY: 46,
        boxT: 0,
      };
      this.balls.push(spawned);
    }
    this.emit('multiball', { pts, saverTime: this.saverTime, count: this.multisTriggered });
    return spawned;
  }

  flipperTip(side) {
    const f = this.flippers[side];
    return {
      x1: f.x,
      y1: f.y,
      x2: f.x + Math.cos(f.angle) * FLIP_LEN,
      y2: f.y + Math.sin(f.angle) * FLIP_LEN,
    };
  }

  tick(dt) {
    if (this.over || dt <= 0) return;
    const clampedDt = Math.min(dt, 0.06);
    this.time += clampedDt;

    if (this.multiFlash > 0) this.multiFlash = Math.max(0, this.multiFlash - clampedDt);
    if (this.plungerSnap > 0) this.plungerSnap = Math.max(0, this.plungerSnap - clampedDt);
    for (const b of this.bumpers) if (b.hitT > 0) b.hitT = Math.max(0, b.hitT - clampedDt);
    for (const s of this.slings) {
      if (s.hitT > 0) s.hitT = Math.max(0, s.hitT - clampedDt);
      if (s.cd > 0) s.cd = Math.max(0, s.cd - clampedDt);
    }
    for (const t of this.snacks) {
      if (t.hitT > 0) t.hitT = Math.max(0, t.hitT - clampedDt);
      if (t.cd > 0) t.cd = Math.max(0, t.cd - clampedDt);
    }
    if (this.spinner.cd > 0) this.spinner.cd = Math.max(0, this.spinner.cd - clampedDt);

    // 风车转动惯性与打分
    if (Math.abs(this.spinner.vel) > 0.2) {
      const stepAng = this.spinner.vel * clampedDt;
      this.spinner.angle += stepAng;
      this.spinner.turnAcc += Math.abs(stepAng);
      this.spinner.vel *= Math.pow(0.24, clampedDt);
      while (this.spinner.turnAcc >= Math.PI) {
        this.spinner.turnAcc -= Math.PI;
        const pts = this.addScore(8);
        this.emit('spin', { pts, x: this.spinner.x, y: this.spinner.y });
      }
    } else {
      this.spinner.vel = 0;
    }

    if (this.plungerHeld && this.hasBallInPlunger()) {
      this.plungerCharge = Math.min(1, this.plungerCharge + clampedDt * 1.25);
    }

    const activeInPlay = this.balls.some((b) => !b.inLane);
    if (activeInPlay) {
      if (this.saverTime > 0) this.saverTime = Math.max(0, this.saverTime - clampedDt);
      if (this.graceTime > 0) this.graceTime = Math.max(0, this.graceTime - clampedDt);
    }

    if (this.mode === 'timed' && this.started) {
      this.timeLeft = Math.max(0, this.timeLeft - clampedDt);
      if (this.timeLeft <= 0) {
        this.over = true;
        this.won = true;
        this.emit('over', { won: true });
        return;
      }
    }

    // 物理子步进（每帧 5~18 子步，彻底杜绝高速弹珠穿模）
    const steps = clamp(Math.ceil(clampedDt / 0.0028), 5, 18);
    const subDt = clampedDt / steps;
    for (let s = 0; s < steps; s++) {
      this.stepFlippers(subDt);
      this.stepBalls(subDt);
    }

    this.checkDrains();
  }

  stepFlippers(dt) {
    for (const key of ['left', 'right']) {
      const f = this.flippers[key];
      const prev = f.angle;
      const target = f.held ? f.up : f.rest;
      const speed = f.held ? FLIP_UP_SPEED : FLIP_DOWN_SPEED;
      const diff = target - prev;
      const maxStep = speed * dt;
      f.angle = Math.abs(diff) <= maxStep ? target : prev + Math.sign(diff) * maxStep;
      f.omega = dt > 1e-7 ? (f.angle - prev) / dt : 0;
    }
  }

  stepBalls(dt) {
    const plungerY = this.plungerTopY();

    for (const b of this.balls) {
      for (let i = 0; i < 3; i++) if (b.laneCd[i] > 0) b.laneCd[i] = Math.max(0, b.laneCd[i] - dt);

      b.vy += GRAVITY * dt;
      const drag = Math.pow(0.992, dt * 60);
      b.vx *= drag;
      b.vy *= drag;

      const sp = Math.hypot(b.vx, b.vy);
      if (sp > MAX_SPEED) {
        const k = MAX_SPEED / sp;
        b.vx *= k;
        b.vy *= k;
      }

      b.x += b.vx * dt;
      b.y += b.vy * dt;

      // 发球道状态切换：越过单向门进入主球台后立刻关闭单向门
      if (b.inLane && b.x < 324 && b.y < 175) {
        b.inLane = false;
        this.started = true;
        if (this.mode === 'classic' && this.balls.filter((q) => !q.inLane).length === 1) {
          this.graceTime = Math.max(this.graceTime, 4.5);
        }
        this.emit('enterPlay', { id: b.id });
      }

      // 发球道底部弹簧托盘支撑（仅在靠近底部托盘处约束，顶部圆拱出口自由转向）
      if (b.inLane && b.x > LANE_WALL && b.y + BALL_R > plungerY) {
        b.y = plungerY - BALL_R;
        if (b.vy > 0) b.vy = b.vy > 90 ? -b.vy * 0.22 : 0;
        b.vx *= 0.8;
      }

      // 1. 顶部半圆大拱顶壁 (y < ARCH_CY)
      if (b.y < ARCH_CY) {
        const dx = b.x - ARCH_CX;
        const dy = b.y - ARCH_CY;
        const dist = Math.hypot(dx, dy);
        const maxDist = ARCH_R - 2 - BALL_R;
        if (dist > maxDist && dist > 1e-5) {
          const nx = -dx / dist;
          const ny = -dy / dist;
          b.x = ARCH_CX - nx * maxDist;
          b.y = ARCH_CY - ny * maxDist;
          const vn = b.vx * nx + b.vy * ny;
          if (vn < 0) {
            const k = b.inLane ? 1.12 : 1.32;
            b.vx -= k * vn * nx;
            b.vy -= k * vn * ny;
          }
        }
      }

      // 2. 静态墙线段与通道隔板
      for (const seg of WALL_SEGMENTS) this.collideSegment(b, seg.x1, seg.y1, seg.x2, seg.y2, seg.r, seg.bounce);
      for (const div of LANE_DIVIDERS) this.collideSegment(b, div.x1, div.y1, div.x2, div.y2, div.r, 0.48);

      // 3. 单向门：已进入主台面的球不允许滚回发球道
      if (!b.inLane) {
        this.collideSegment(b, ONE_WAY_GATE.x1, ONE_WAY_GATE.y1, ONE_WAY_GATE.x2, ONE_WAY_GATE.y2, ONE_WAY_GATE.r, 0.52);
      }

      // 4. 左右零食倍率靶（打亮左右一对饼干靶升一级倍率，单侧重复命中给零食奖励分）
      for (let ti = 0; ti < this.snacks.length; ti++) {
        const t = this.snacks[ti];
        if (this.collideSegment(b, t.x1, t.y1, t.x2, t.y2, t.r, 0.78, 190)) {
          b.slingChain = 0;
          if (t.cd <= 0) {
            t.cd = 0.55;
            t.hitT = 0.32;
            const wasLit = this.snackLit[ti];
            this.snackLit[ti] = true;
            const pts = this.addScore(wasLit ? 15 : 30);
            this.emit('snack', { id: t.id, pts, x: (t.x1 + t.x2) / 2, y: (t.y1 + t.y2) / 2 });
            if (this.snackLit[0] && this.snackLit[1]) {
              this.snackLit = [false, false];
              this.advanceMultiplier(b.x, b.y);
            }
          }
        }
      }

      // 5. 左右斜向三角弹射器主动面（保留切向滑行分量并限制连续对抽，彻底杜绝左右死循环刷分）
      for (const s of this.slings) {
        const k = s.kicker;
        const hit = this.collideSegment(b, k.x1, k.y1, k.x2, k.y2, 4.5, 0.45);
        if (hit && hit.nx * k.nx + hit.ny * k.ny > 0.45 && s.cd <= 0 && (b.slingChain || 0) < 3) {
          s.cd = 0.16;
          const tx = -k.ny;
          const ty = k.nx;
          const vt = b.vx * tx + b.vy * ty;
          const kick = (b.slingChain || 0) >= 2 ? 165 : 242;
          const jitter = (this.rng() - 0.5) * 38;
          b.vx = k.nx * kick + tx * vt * 0.78;
          b.vy = k.ny * (kick * 0.68) + ty * vt * 0.78 + jitter;
          b.slingChain = (b.slingChain || 0) + 1;
          if (s.hitT <= 0.08) {
            s.hitT = 0.22;
            const pts = this.addScore(s.pts);
            this.emit('sling', { id: s.id, pts, x: b.x, y: b.y });
          }
        }
      }

      // 6. 大肚皮胖胖与三只猫友圆弹柱（正中竖直碰撞带轻柔侧偏，让球往两侧猫爪喂球而非直灌中缝）
      for (const bmp of this.bumpers) {
        const dx = b.x - bmp.x;
        const dy = b.y - bmp.y;
        const dist = Math.hypot(dx, dy);
        const minDist = BALL_R + bmp.r;
        if (dist < minDist) {
          b.slingChain = 0;
          const nx = dist > 1e-5 ? dx / dist : 0;
          const ny = dist > 1e-5 ? dy / dist : -1;
          b.x = bmp.x + nx * (minDist + 0.4);
          b.y = bmp.y + ny * (minDist + 0.4);
          const vn = b.vx * nx + b.vy * ny;
          const vtX = b.vx - vn * nx;
          const vtY = b.vy - vn * ny;
          const outSpeed = Math.max(bmp.kick, -vn * 0.75);
          const sideBias = Math.abs(nx) < 0.14 ? (this.rng() < 0.5 ? -1 : 1) * (58 + this.rng() * 42) : 0;
          b.vx = vtX * 0.65 + nx * outSpeed + sideBias;
          b.vy = vtY * 0.65 + ny * outSpeed;
          if (bmp.hitT <= 0.14) {
            bmp.hitT = 0.26;
            this.bumperHits++;
            const pts = this.addScore(bmp.pts);
            this.emit('bumper', { id: bmp.id, coat: bmp.coat, big: bmp.big, pts, x: bmp.x, y: bmp.y });
          }
        }
      }

      // 7. 鱼干救球栓（开启时挡在两只猫爪正中间，把落球稳稳弹回爪上）
      if (this.saverTime > 0) {
        const dx = b.x - SAVER_X;
        const dy = b.y - SAVER_Y;
        const dist = Math.hypot(dx, dy);
        const minDist = BALL_R + SAVER_R;
        if (dist < minDist) {
          const nx = dist > 1e-5 ? dx / dist : (this.rng() < 0.5 ? -0.3 : 0.3);
          const ny = dist > 1e-5 ? dy / dist : -1;
          b.x = SAVER_X + nx * (minDist + 0.5);
          b.y = SAVER_Y + ny * (minDist + 0.5);
          b.vx = nx * 240 + (this.rng() - 0.5) * 40;
          b.vy = -Math.max(300, Math.abs(ny) * 330);
          this.emit('saverBounce', { x: SAVER_X, y: SAVER_Y });
        }
      }

      // 8. 左右猫爪挡板（带角速度冲量传递的旋转胶囊体）
      this.collideFlipper(b, this.flippers.left);
      this.collideFlipper(b, this.flippers.right);

      // 9. P-U-N 顶部鱼灯感应器
      if (!b.inLane) {
        // 9. P-U-N 顶部鱼灯感应器（双球狂欢进行中过道加奖励分，回落到单球后才可再次攒灯召唤，防止无限套娃）
        const multiRunning = this.balls.filter((q) => !q.inLane).length >= 2;
        for (const lane of PUN_LANES) {
          if (b.laneCd[lane.id] <= 0 && Math.hypot(b.x - lane.x, b.y - lane.y) < lane.r) {
            b.slingChain = 0;
            b.laneCd[lane.id] = 0.65;
            if (multiRunning) {
              const pts = this.addScore(20);
              this.emit('lane', { id: lane.id, letter: lane.letter, fresh: false, pts, x: lane.x, y: lane.y });
            } else {
              const wasLit = this.pun[lane.id];
              this.pun[lane.id] = true;
              const pts = this.addScore(wasLit ? 15 : 30);
              this.emit('lane', { id: lane.id, letter: lane.letter, fresh: !wasLit, pts, x: lane.x, y: lane.y });
              if (this.pun[0] && this.pun[1] && this.pun[2]) {
                this.triggerMultiball();
              }
            }
          }
        }

        // 10. 左轨道旋转风车感应器
        if (this.spinner.cd <= 0 && Math.hypot(b.x - this.spinner.x, b.y - this.spinner.y) < this.spinner.r) {
          const spNow = Math.hypot(b.vx, b.vy);
          if (spNow > 70) {
            b.slingChain = 0;
            this.spinner.cd = 0.25;
            this.spinner.vel += Math.sign(-b.vy || 1) * clamp(spNow * 0.055, 10, 38);
            const pts = this.addScore(15);
            this.emit('spinnerHit', { pts, x: this.spinner.x, y: this.spinner.y });
          }
        }

        // 11. 零死角防卡死保护：速度 < 15px/s 持续 > 1.15s 或在微小区域原地滞留时自动轻推台面
        if (Math.hypot(b.vx, b.vy) < 15) {
          b.stuckT += dt;
        } else {
          b.stuckT = 0;
        }
        if (Math.hypot(b.x - (b.anchorX ?? b.x), b.y - (b.anchorY ?? b.y)) < 18) {
          b.boxT = (b.boxT || 0) + dt;
        } else {
          b.anchorX = b.x;
          b.anchorY = b.y;
          b.boxT = 0;
        }
        const cradling = this.flippers.left.held || this.flippers.right.held;
        if (b.stuckT > 1.15 || b.boxT > (cradling ? 4.5 : 2.1)) {
          b.stuckT = 0;
          b.boxT = 0;
          b.vy = -215;
          b.vx = (b.x < CX ? 1 : -1) * (80 + this.rng() * 65);
          this.emit('nudge', { x: b.x, y: b.y });
        }
      }
    }

    // 多球互碰（双球狂欢时两颗弹珠清脆互撞）
    for (let i = 0; i < this.balls.length; i++) {
      for (let j = i + 1; j < this.balls.length; j++) {
        const a = this.balls[i];
        const b = this.balls[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dist = Math.hypot(dx, dy);
        const minDist = BALL_R * 2;
        if (dist < minDist && dist > 1e-5) {
          const nx = dx / dist;
          const ny = dy / dist;
          const push = (minDist - dist) * 0.5;
          a.x -= nx * push;
          a.y -= ny * push;
          b.x += nx * push;
          b.y += ny * push;
          const rvx = b.vx - a.vx;
          const rvy = b.vy - a.vy;
          const rvn = rvx * nx + rvy * ny;
          if (rvn < 0) {
            const imp = -0.92 * rvn;
            a.vx -= imp * nx;
            a.vy -= imp * ny;
            b.vx += imp * nx;
            b.vy += imp * ny;
          }
        }
      }
    }
  }

  collideSegment(b, x1, y1, x2, y2, r, bounce = 0.5, minKick = 0) {
    const q = closestOnSegment(b.x, b.y, x1, y1, x2, y2);
    const dx = b.x - q.x;
    const dy = b.y - q.y;
    const dist = Math.hypot(dx, dy);
    const minDist = BALL_R + r;
    if (dist >= minDist) return null;
    let nx;
    let ny;
    if (dist > 1e-5) {
      nx = dx / dist;
      ny = dy / dist;
    } else {
      const sx = x2 - x1;
      const sy = y2 - y1;
      const sl = Math.hypot(sx, sy) || 1;
      nx = -sy / sl;
      ny = sx / sl;
    }
    b.x = q.x + nx * minDist;
    b.y = q.y + ny * minDist;
    const vn = b.vx * nx + b.vy * ny;
    if (vn < 0) {
      b.vx -= (1 + bounce) * vn * nx;
      b.vy -= (1 + bounce) * vn * ny;
      if (minKick > 0) {
        const outVn = b.vx * nx + b.vy * ny;
        if (outVn < minKick) {
          b.vx += (minKick - outVn) * nx;
          b.vy += (minKick - outVn) * ny;
        }
      }
    }
    return { nx, ny, q };
  }

  collideFlipper(b, f) {
    const x2 = f.x + Math.cos(f.angle) * FLIP_LEN;
    const y2 = f.y + Math.sin(f.angle) * FLIP_LEN;
    const q = closestOnSegment(b.x, b.y, f.x, f.y, x2, y2);
    const dx = b.x - q.x;
    const dy = b.y - q.y;
    const dist = Math.hypot(dx, dy);
    const minDist = BALL_R + FLIP_R;
    if (dist >= minDist) return false;

    let nx;
    let ny;
    if (dist > 1e-5) {
      nx = dx / dist;
      ny = dy / dist;
    } else {
      // 球心恰好压在挡板轴线上时，朝上推开，绝不往下穿透
      const tx = Math.cos(f.angle);
      const ty = Math.sin(f.angle);
      nx = f.id === 'left' ? ty : -ty;
      ny = f.id === 'left' ? -tx : tx;
      if (ny > 0) {
        nx = -nx;
        ny = -ny;
      }
    }

    b.x = q.x + nx * (minDist + 0.25);
    b.y = q.y + ny * (minDist + 0.25);
    b.slingChain = 0;

    // 接触点处的猫爪线速度 v = ω × r = (-ω·ry, +ω·rx)
    const rx = q.x - f.x;
    const ry = q.y - f.y;
    const vfx = -f.omega * ry;
    const vfy = f.omega * rx;

    const rvx = b.vx - vfx;
    const rvy = b.vy - vfy;
    const relVn = rvx * nx + rvy * ny;

    if (relVn < 0) {
      const flippingUp = (f.id === 'left' && f.omega < -0.1) || (f.id === 'right' && f.omega > 0.1);
      const bounce = flippingUp ? 0.56 : 0.34;
      const imp = -(1 + bounce) * relVn;
      b.vx += imp * nx;
      b.vy += imp * ny;

      if (flippingUp) {
        // 挥爪击球瞬间按击球位置赋予清脆向上冲量，末端抽射角度更凌厉
        const leverage = 0.55 + 0.6 * q.t;
        const extra = 115 * leverage;
        b.vx += nx * extra * 0.65;
        b.vy -= extra;
        this.emit('flipHit', { side: f.id, x: q.x, y: q.y, power: clamp(imp / 500, 0.3, 1) });
      }
    }
    return true;
  }

  checkDrains() {
    const kept = [];
    let drainedCount = 0;
    for (const b of this.balls) {
      if (!b.inLane && b.y - BALL_R > VIEW_H + 8) {
        drainedCount++;
      } else {
        kept.push(b);
      }
    }
    if (!drainedCount) return;
    this.balls = kept;

    // 场上还有另一颗球在玩（双球狂欢掉了一颗）：继续战斗，不扣球数
    if (this.balls.length > 0) {
      this.emit('drainExtra');
      return;
    }

    // 限时两分钟狂欢：落洞立即自动补发新球并弹出！
    if (this.mode === 'timed') {
      this.spawnPlungerBall(false);
      this.launchPlunger(0.75 + this.rng() * 0.2);
      this.emit('relaunch');
      return;
    }

    // 救球栓或开球 8 秒保护期内意外漏球：胖胖伸爪捞回重发，不扣球数！
    if (this.graceTime > 0 || this.saverTime > 0) {
      this.graceTime = 0;
      this.spawnPlungerBall(false);
      this.launchPlunger(0.76);
      this.emit('ballSaved');
      return;
    }

    // 正式消耗一颗弹珠
    this.ballsLeft = Math.max(0, this.ballsLeft - 1);
    this.emit('drain', { ballsLeft: this.ballsLeft });
    if (this.ballsLeft <= 0) {
      this.over = true;
      this.won = false;
      this.emit('over', { won: false });
      return;
    }

    // 下一颗球上膛，倍率归回 ×1，P-U-N 保留已点亮进度让玩家更有盼头
    this.multIdx = 0;
    this.snackLit = [false, false];
    this.spawnPlungerBall(false);
  }

  save() {
    if (this.over) return null;
    return {
      mode: this.mode,
      score: this.score,
      time: this.time,
      timeLeft: this.timeLeft,
      ballsLeft: this.ballsLeft,
      multIdx: this.multIdx,
      maxMult: this.maxMult,
      pun: [...this.pun],
      multisTriggered: this.multisTriggered,
      bumperHits: this.bumperHits,
      saverTime: this.saverTime,
      graceTime: this.graceTime,
      started: this.started,
      balls: this.balls.map((b) => ({
        x: b.x,
        y: b.y,
        vx: b.vx,
        vy: b.vy,
        inLane: Boolean(b.inLane),
        golden: Boolean(b.golden),
      })),
    };
  }

  static restore(raw, rng = Math.random) {
    try {
      if (!raw || typeof raw !== 'object' || !MODES[raw.mode]) return null;
      for (const k of ['score', 'time', 'timeLeft', 'ballsLeft', 'multIdx', 'maxMult', 'multisTriggered', 'bumperHits', 'saverTime', 'graceTime']) {
        if (!Number.isFinite(raw[k]) || raw[k] < 0) return null;
      }
      if (!Number.isInteger(raw.multIdx) || raw.multIdx < 0 || raw.multIdx >= MULTIPLIERS.length) return null;
      if (!Array.isArray(raw.pun) || raw.pun.length !== 3) return null;
      if (!Array.isArray(raw.balls) || raw.balls.length < 1 || raw.balls.length > 4) return null;
      if (raw.mode !== 'timed' && raw.ballsLeft < 1) return null;
      if (raw.mode === 'timed' && raw.timeLeft <= 0) return null;

      const g = new Pinball(raw.mode, rng);
      g.score = Math.floor(raw.score);
      g.time = raw.time;
      g.timeLeft = raw.timeLeft;
      g.ballsLeft = Math.floor(raw.ballsLeft);
      g.multIdx = raw.multIdx;
      g.maxMult = Math.max(1, Math.floor(raw.maxMult));
      g.pun = raw.pun.map(Boolean);
      g.multisTriggered = Math.floor(raw.multisTriggered);
      g.bumperHits = Math.floor(raw.bumperHits);
      g.saverTime = raw.saverTime;
      g.graceTime = raw.graceTime;
      g.started = Boolean(raw.started);
      g.balls = raw.balls.map((b, idx) => {
        if (!b || ![b.x, b.y, b.vx, b.vy].every(Number.isFinite)) throw 0;
        if (b.x < 0 || b.x > VIEW_W || b.y < 0 || b.y > VIEW_H + 10) throw 0;
        return {
          id: idx + 1,
          x: b.x,
          y: b.y,
          vx: clamp(b.vx, -MAX_SPEED, MAX_SPEED),
          vy: clamp(b.vy, -MAX_SPEED, MAX_SPEED),
          inLane: Boolean(b.inLane),
          golden: Boolean(b.golden),
          laneCd: [0, 0, 0],
          stuckT: 0,
          slingChain: 0,
          anchorX: b.x,
          anchorY: b.y,
          boxT: 0,
        };
      });
      g.nextBallId = g.balls.length + 1;
      g.events = [];
      return g;
    } catch (_) {
      return null;
    }
  }
}
