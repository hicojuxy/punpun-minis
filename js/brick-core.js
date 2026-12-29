// 胖胖打砖块核心规则：纯逻辑、可注入随机源、不含 DOM 或画布
import { clamp } from './util.js';

export const VIEW_W = 420;
export const VIEW_H = 600;
export const WALL_L = 12;
export const WALL_R = VIEW_W - 12;
export const WALL_T = 12;

export const PADDLE_Y = 546;
export const PADDLE_H = 24;
export const PADDLE_BASE_W = 104;
export const PADDLE_WIDE_W = 152;
export const PADDLE_SPEED = 460;
export const WHISKER_Y = 504;

export const BALL_R = 8;
export const DROP_R = 13;
export const DROP_VY = 148;
export const WIDE_DURATION = 14;
export const CATCH_HOLD_SEC = 4;
export const ENDLESS_BOUNCE_STEP = 12;
export const HEART_SCORE_STEP = 1500;
export const MAX_LIVES = 3;

export const BRICK_COLS = 9;
export const BRICK_X0 = 22;
export const BRICK_Y0 = 56;
export const BRICK_W = 40;
export const BRICK_H = 20;
export const BRICK_STEP_X = 42;
export const BRICK_STEP_Y = 24;

export const POWERUPS = ['wide', 'multi', 'catch', 'fish'];

export const BRICK_META = {
  box: { hp: 1, pts: 10, breakable: true },
  tin: { hp: 2, pts: 25, breakable: true },
  gold: { hp: 1, pts: 30, breakable: true },
  pillar: { hp: 999, pts: 0, breakable: false },
};

export const MODES = {
  classic: { name: '货架拆家', desc: '六层猫爬架轮番拆，清空整关拿大奖。' },
  endless: { name: '无尽纸箱墙', desc: '每弹十二下压低一层纸箱，别压到胡须。' },
  robo: { name: '扫地机巡逻', desc: '圆圆扫地机在中间晃悠，撞它会掉小鱼干。' },
};

// 6 张手绘猫味关卡：B=快递纸箱, T=鱼罐头(2血), G=黄金抓板(必掉道具), P=软垫立柱(不碎且不挡过关)
export const STAGES = [
  // 1. 胖胖大脸
  [
    '.B.....B.',
    'BBG...GBB',
    'BBBBBBBBB',
    'BTBGBGBTB',
    'BBBBTBBBB',
    '.BBTTTBB.',
    '..BBBBB..',
  ],
  // 2. 双层罐头架
  [
    'TTTTTTTTT',
    'BGBGBGBGB',
    'BBBBBBBBB',
    '.........',
    'BGBBBBBGB',
    'BTTTTTTTB',
    'BBBBBBBBB',
  ],
  // 3. 美味大鱼干
  [
    '..BBBB...',
    '.BGBTTB.B',
    'BBGTTTTGB',
    '.BBBTTB.B',
    '..BBBB...',
    'P.......P',
  ],
  // 4. 阳光猫爪印
  [
    '.TT...TT.',
    'TT.TTT.TT',
    '...TGT...',
    '..BBGBB..',
    '.BBTTTBB.',
    'PBBBBBBBP',
    '..BBBBB..',
  ],
  // 5. 纸箱小城堡
  [
    'TB.BTB.BT',
    'TTTTTTTTT',
    'BGGGBGGGB',
    'BBBBBBBBB',
    '.P.BBB.P.',
    'BBBBTBBBB',
    '....P....',
  ],
  // 6. 皇家猫爬架
  [
    'GTTBGBTTG',
    'BBBBBBBBB',
    '.P.TTT.P.',
    'BBG...GBB',
    'TTTTTTTTT',
    '.P.BGB.P.',
    'BBBBBBBBB',
  ],
];

const CHAR_TYPE = { B: 'box', T: 'tin', G: 'gold', P: 'pillar' };
const MAX_BALLS = 6;
const SUB_DT = 0.0075;
const MIN_VY_RATIO = 0.29;

export class Brick {
  constructor(mode = 'classic', rng = Math.random) {
    this.mode = MODES[mode] ? mode : 'classic';
    this.rng = rng;
    this.events = [];
    this.score = 0;
    this.nextHeartScore = HEART_SCORE_STEP;
    this.lives = MAX_LIVES;
    this.stage = 1;
    this.stagesCleared = 0;
    this.broken = 0;
    this.combo = 0;
    this.paddleBounces = 0;
    this.wideTimer = 0;
    this.catchArmed = false;
    this.paddleX = VIEW_W / 2;
    this.moveDir = 0;
    this.time = 0;
    this.over = false;
    this.nextBrickId = 1;
    this.nextBallColor = 0;
    this.bricks = [];
    this.balls = [];
    this.drops = [];
    this.robo = this.mode === 'robo' ? this.makeRobo() : null;

    if (this.mode === 'endless') {
      this.initEndless();
    } else {
      this.loadStage(1);
    }
    this.spawnDockedBall();
  }

  makeRobo() {
    return { x: VIEW_W / 2, y: 266, r: 21, vx: 96, cd: 0, bonkT: 0 };
  }

  get paddleW() {
    return this.wideTimer > 0 ? PADDLE_WIDE_W : PADDLE_BASE_W;
  }

  get baseSpeed() {
    if (this.mode === 'endless') {
      const waves = Math.floor(this.paddleBounces / ENDLESS_BOUNCE_STEP);
      return Math.min(410, 304 + waves * 7);
    }
    const cycle = Math.floor((this.stage - 1) / STAGES.length);
    const step = (this.stage - 1) % STAGES.length;
    return Math.min(415, 300 + step * 10 + cycle * 28);
  }

  clampPaddle(x) {
    const half = this.paddleW / 2;
    return clamp(x, WALL_L + half, WALL_R - half);
  }

  setDir(dir) {
    this.moveDir = Math.sign(dir);
  }

  moveTo(x) {
    if (this.over || !Number.isFinite(x)) return;
    this.paddleX = this.clampPaddle(x);
    this.syncDockedBalls();
  }

  syncDockedBalls() {
    const topY = PADDLE_Y - PADDLE_H / 2 - BALL_R - 1;
    const maxOff = this.paddleW * 0.38;
    for (const b of this.balls) {
      if (!b.docked) continue;
      b.dockOffset = clamp(b.dockOffset || 0, -maxOff, maxOff);
      b.x = clamp(this.paddleX + b.dockOffset, WALL_L + BALL_R + 2, WALL_R - BALL_R - 2);
      b.y = topY;
    }
  }

  spawnDockedBall(offset = 0, autoRelease = 0) {
    const color = this.nextBallColor++ % 3;
    const ball = {
      x: this.paddleX,
      y: PADDLE_Y - PADDLE_H / 2 - BALL_R - 1,
      vx: 0,
      vy: 0,
      r: BALL_R,
      docked: true,
      dockOffset: offset,
      autoRelease,
      color,
      stallHits: 0,
    };
    this.balls.push(ball);
    this.syncDockedBalls();
    return ball;
  }

  hasDockedBall() {
    return this.balls.some((b) => b.docked);
  }

  launch() {
    if (this.over) return false;
    let launched = false;
    const speed = this.baseSpeed;
    for (const b of this.balls) {
      if (!b.docked) continue;
      const rel = clamp((b.dockOffset || 0) / (this.paddleW / 2), -0.85, 0.85);
      // 正中间发球带柔和微偏角：回落仍能稳稳落在胖胖圆肚皮边缘并自然斜弹破局，既不死板垂直也不秒掉球
      const angle = Math.abs(rel) < 0.06 ? (this.rng() < 0.5 ? -0.075 : 0.075) : rel * (Math.PI * 0.34);
      b.vx = Math.sin(angle) * speed;
      b.vy = -Math.cos(angle) * speed;
      b.docked = false;
      b.autoRelease = 0;
      b.stallHits = 0;
      launched = true;
    }
    if (launched) this.events.push({ t: 'launch' });
    return launched;
  }

  loadStage(stageNum) {
    this.bricks = [];
    const layout = STAGES[(stageNum - 1) % STAGES.length];
    for (let r = 0; r < layout.length; r++) {
      const row = layout[r];
      for (let c = 0; c < BRICK_COLS; c++) {
        const type = CHAR_TYPE[row[c]];
        if (!type) continue;
        this.bricks.push(this.makeBrick(c, r, type));
      }
    }
  }

  makeBrick(col, row, type) {
    const meta = BRICK_META[type];
    return {
      id: this.nextBrickId++,
      col,
      row,
      x: BRICK_X0 + col * BRICK_STEP_X,
      y: BRICK_Y0 + row * BRICK_STEP_Y,
      w: BRICK_W,
      h: BRICK_H,
      type,
      hp: meta.hp,
      maxHp: meta.hp,
      breakable: meta.breakable,
    };
  }

  initEndless() {
    this.bricks = [];
    for (let r = 0; r < 4; r++) {
      this.spawnEndlessRow(r);
    }
  }

  spawnEndlessRow(rowIdx = 0) {
    // 保证每层至少有 6~9 块砖，穿插鱼罐头和黄金猫抓板
    const wave = Math.floor(this.paddleBounces / ENDLESS_BOUNCE_STEP) + 1;
    let count = 0;
    for (let c = 0; c < BRICK_COLS; c++) {
      if (this.rng() < 0.14 && count >= 3) continue;
      const roll = this.rng();
      const type = roll < 0.11 ? 'gold' : roll < 0.24 + Math.min(0.2, wave * 0.02) ? 'tin' : 'box';
      this.bricks.push(this.makeBrick(c, rowIdx, type));
      count++;
    }
    if (count === 0) {
      this.bricks.push(this.makeBrick(4, rowIdx, 'box'));
    }
  }

  slideEndlessDown() {
    for (const b of this.bricks) {
      b.row += 1;
      b.y += BRICK_STEP_Y;
    }
    this.spawnEndlessRow(0);
    this.events.push({ t: 'slide' });
    this.checkWhiskerLimit();
  }

  checkWhiskerLimit() {
    if (this.mode !== 'endless' || this.over) return false;
    for (const b of this.bricks) {
      if (b.breakable && b.y + b.h >= WHISKER_Y) {
        this.over = true;
        this.drops = [];
        this.events.push({ t: 'over', reason: 'whiskers' });
        return true;
      }
    }
    return false;
  }

  breakableCount() {
    let n = 0;
    for (const b of this.bricks) if (b.breakable) n++;
    return n;
  }

  addScore(pts) {
    if (pts <= 0) return;
    this.score += pts;
    while (this.score >= this.nextHeartScore) {
      this.nextHeartScore += HEART_SCORE_STEP;
      if (this.lives < MAX_LIVES) {
        this.lives++;
        this.events.push({ t: 'heart', lives: this.lives });
      }
    }
  }

  pickPowerup(fromGold = false) {
    const r = this.rng();
    if (fromGold) {
      if (r < 0.34) return 'multi';
      if (r < 0.66) return 'wide';
      if (r < 0.88) return 'catch';
      return 'fish';
    }
    if (r < 0.26) return 'wide';
    if (r < 0.48) return 'multi';
    if (r < 0.68) return 'catch';
    return 'fish';
  }

  spawnDrop(x, y, type) {
    this.drops.push({ x, y, vy: DROP_VY, r: DROP_R, type });
  }

  applyPowerup(type, x = this.paddleX, y = PADDLE_Y) {
    this.events.push({ t: 'powerup', kind: type, x, y });
    if (type === 'wide') {
      this.wideTimer = WIDE_DURATION;
      this.paddleX = this.clampPaddle(this.paddleX);
      this.syncDockedBalls();
    } else if (type === 'catch') {
      this.catchArmed = true;
    } else if (type === 'fish') {
      this.addScore(50);
    } else if (type === 'multi') {
      if (this.hasDockedBall()) this.launch();
      const src = this.balls[0];
      if (!src) return;
      const spd = Math.hypot(src.vx, src.vy) || this.baseSpeed;
      const baseAng = Math.atan2(src.vy, src.vx);
      for (const delta of [-0.38, 0.38]) {
        if (this.balls.length >= MAX_BALLS) break;
        const a = baseAng + delta;
        const nb = {
          x: src.x,
          y: src.y,
          vx: Math.cos(a) * spd,
          vy: Math.sin(a) * spd,
          r: BALL_R,
          docked: false,
          dockOffset: 0,
          autoRelease: 0,
          color: this.nextBallColor++ % 3,
          stallHits: 0,
        };
        this.enforceMinVertical(nb, spd);
        this.balls.push(nb);
      }
    }
  }

  enforceMinVertical(ball, targetSpeed = Math.hypot(ball.vx, ball.vy) || this.baseSpeed) {
    const minVy = targetSpeed * MIN_VY_RATIO;
    let vx = ball.vx;
    let vy = ball.vy;
    if (Math.abs(vy) < minVy) {
      const signY = vy === 0 ? -1 : Math.sign(vy);
      const signX = vx === 0 ? (this.rng() < 0.5 ? -1 : 1) : Math.sign(vx);
      vy = signY * minVy;
      vx = signX * Math.sqrt(Math.max(1, targetSpeed * targetSpeed - vy * vy));
    } else {
      const cur = Math.hypot(vx, vy) || 1;
      const scale = targetSpeed / cur;
      vx *= scale;
      vy *= scale;
    }
    ball.vx = vx;
    ball.vy = vy;
  }

  tick(dt) {
    if (this.over || dt <= 0) return;
    const clamped = Math.min(dt, 0.1);
    this.time += clamped;

    if (this.wideTimer > 0) {
      this.wideTimer = Math.max(0, this.wideTimer - clamped);
      if (this.wideTimer === 0) {
        this.paddleX = this.clampPaddle(this.paddleX);
        this.syncDockedBalls();
      }
    }

    if (this.moveDir !== 0) {
      this.paddleX = this.clampPaddle(this.paddleX + this.moveDir * PADDLE_SPEED * clamped);
      this.syncDockedBalls();
    }

    // 被猫爪抱住的球超时 4 秒自动弹出
    let autoFire = false;
    for (const b of this.balls) {
      if (b.docked && b.autoRelease > 0) {
        b.autoRelease -= clamped;
        if (b.autoRelease <= 0) autoFire = true;
      }
    }
    if (autoFire) this.launch();

    if (this.robo) {
      this.robo.cd = Math.max(0, this.robo.cd - clamped);
      this.robo.bonkT = Math.max(0, this.robo.bonkT - clamped);
      this.robo.x += this.robo.vx * clamped;
      const minX = WALL_L + this.robo.r + 14;
      const maxX = WALL_R - this.robo.r - 14;
      if (this.robo.x <= minX) {
        this.robo.x = minX;
        this.robo.vx = Math.abs(this.robo.vx);
      } else if (this.robo.x >= maxX) {
        this.robo.x = maxX;
        this.robo.vx = -Math.abs(this.robo.vx);
      }
    }

    // 掉落道具移动与胖胖接取
    const padTop = PADDLE_Y - PADDLE_H / 2;
    const padBot = PADDLE_Y + PADDLE_H / 2;
    const halfW = this.paddleW / 2;
    const keptDrops = [];
    for (const d of this.drops) {
      d.y += d.vy * clamped;
      if (d.y + d.r >= padTop - 2 && d.y - d.r <= padBot + 8 && Math.abs(d.x - this.paddleX) <= halfW + d.r) {
        this.applyPowerup(d.type, d.x, d.y);
      } else if (d.y - d.r <= VIEW_H + 20) {
        keptDrops.push(d);
      }
    }
    this.drops = keptDrops;

    // 小步进推进毛线球物理，杜绝穿砖
    const steps = Math.max(1, Math.ceil(clamped / SUB_DT));
    const sub = clamped / steps;
    for (let s = 0; s < steps && !this.over; s++) {
      this.stepBalls(sub);
    }
  }

  stepBalls(dt) {
    const padTop = PADDLE_Y - PADDLE_H / 2;
    const padBot = PADDLE_Y + PADDLE_H / 2;
    const halfW = this.paddleW / 2;
    let stageClearedNow = false;
    let slideDue = false;

    for (let i = this.balls.length - 1; i >= 0; i--) {
      const b = this.balls[i];
      if (b.docked) continue;

      b.x += b.vx * dt;
      b.y += b.vy * dt;

      // 左右墙壁与天花板
      if (b.x - b.r < WALL_L) {
        b.x = WALL_L + b.r;
        b.vx = Math.abs(b.vx);
        b.stallHits = (b.stallHits || 0) + 0.5;
        if (b.stallHits >= 10) {
          const spd = Math.hypot(b.vx, b.vy) || this.baseSpeed;
          const a = Math.atan2(b.vy, b.vx) + (b.vy >= 0 ? 0.18 : -0.18);
          b.vx = Math.cos(a) * spd;
          b.vy = Math.sin(a) * spd;
          b.stallHits = 0;
          this.enforceMinVertical(b, spd);
        }
      } else if (b.x + b.r > WALL_R) {
        b.x = WALL_R - b.r;
        b.vx = -Math.abs(b.vx);
        b.stallHits = (b.stallHits || 0) + 0.5;
        if (b.stallHits >= 10) {
          const spd = Math.hypot(b.vx, b.vy) || this.baseSpeed;
          const a = Math.atan2(b.vy, b.vx) + (b.vy >= 0 ? -0.18 : 0.18);
          b.vx = Math.cos(a) * spd;
          b.vy = Math.sin(a) * spd;
          b.stallHits = 0;
          this.enforceMinVertical(b, spd);
        }
      }
      if (b.y - b.r < WALL_T) {
        b.y = WALL_T + b.r;
        b.vy = Math.abs(b.vy);
      }

      // 胖胖圆肚皮接球反弹（含边缘土狼宽容判定）
      if (
        b.vy > 0 &&
        b.y + b.r >= padTop &&
        b.y - b.r <= padBot + 4 &&
        b.x >= this.paddleX - halfW - b.r * 0.95 &&
        b.x <= this.paddleX + halfW + b.r * 0.95
      ) {
        this.combo = 0;
        b.stallHits = 0;
        this.paddleBounces++;
        const rel = clamp((b.x - this.paddleX) / halfW, -1, 1);

        if (this.catchArmed) {
          this.catchArmed = false;
          b.docked = true;
          b.dockOffset = clamp(b.x - this.paddleX, -halfW * 0.38, halfW * 0.38);
          b.autoRelease = CATCH_HOLD_SEC;
          b.vx = 0;
          b.vy = 0;
          this.syncDockedBalls();
          this.events.push({ t: 'catch', x: b.x, y: b.y });
        } else {
          const speed = this.baseSpeed;
          const maxAng = Math.PI * 0.37; // 最大 ~66.6°，保证充沛的纵向弹力
          const ang = rel * maxAng;
          b.vx = Math.sin(ang) * speed;
          b.vy = -Math.cos(ang) * speed;
          b.y = padTop - b.r - 0.5;
          this.enforceMinVertical(b, speed);
          this.events.push({ t: 'paddle', x: b.x, y: padTop, rel });
        }

        if (this.mode === 'endless' && this.paddleBounces % ENDLESS_BOUNCE_STEP === 0) {
          slideDue = true;
        }
      }

      // 扫地机碰撞
      if (this.robo && !b.docked) {
        const dx = b.x - this.robo.x;
        const dy = b.y - this.robo.y;
        const minD = b.r + this.robo.r;
        const d2 = dx * dx + dy * dy;
        if (d2 <= minD * minD) {
          const dist = Math.sqrt(d2) || 1;
          const nx = dx / dist;
          const ny = dy / dist;
          b.x = this.robo.x + nx * (minD + 0.6);
          b.y = this.robo.y + ny * (minD + 0.6);
          const spd = Math.hypot(b.vx, b.vy) || this.baseSpeed;
          const dot = b.vx * nx + b.vy * ny;
          if (dot < 0) {
            b.vx -= 2 * dot * nx;
            b.vy -= 2 * dot * ny;
          } else {
            b.vx = nx * spd;
            b.vy = ny * spd;
          }
          this.enforceMinVertical(b, spd);
          if (this.robo.cd <= 0) {
            this.robo.cd = 0.35;
            this.robo.bonkT = 0.25;
            this.addScore(15);
            this.spawnDrop(this.robo.x, this.robo.y + this.robo.r * 0.5, 'fish');
            this.events.push({ t: 'robo', x: this.robo.x, y: this.robo.y });
          }
        }
      }

      // 砖块碰撞（每小步最多撞一块砖，避免并排两块砖同时二次反转速度）
      if (!b.docked && this.hitBricks(b)) {
        if (this.breakableCount() === 0) {
          stageClearedNow = true;
          break;
        }
      }

      // 掉落底边
      if (!b.docked && b.y - b.r > VIEW_H + 10) {
        this.balls.splice(i, 1);
      }
    }

    if (stageClearedNow) {
      this.onStageClear();
      return;
    }

    if (slideDue && !this.over) {
      this.slideEndlessDown();
      if (this.over) return;
    }

    if (this.balls.length === 0 && !this.over) {
      this.lives--;
      this.combo = 0;
      this.wideTimer = 0;
      this.catchArmed = false;
      this.paddleX = this.clampPaddle(this.paddleX);
      if (this.lives <= 0) {
        this.over = true;
        this.drops = [];
        this.events.push({ t: 'over', reason: 'lives' });
      } else {
        this.events.push({ t: 'hurt', lives: this.lives });
        this.spawnDockedBall();
      }
    }
  }

  hitBricks(ball) {
    let bestIdx = -1;
    let bestDist2 = Infinity;
    let bestCx = 0;
    let bestCy = 0;

    for (let i = 0; i < this.bricks.length; i++) {
      const br = this.bricks[i];
      const cx = clamp(ball.x, br.x, br.x + br.w);
      const cy = clamp(ball.y, br.y, br.y + br.h);
      const dx = ball.x - cx;
      const dy = ball.y - cy;
      const d2 = dx * dx + dy * dy;
      if (d2 <= ball.r * ball.r && d2 < bestDist2) {
        bestDist2 = d2;
        bestIdx = i;
        bestCx = cx;
        bestCy = cy;
      }
    }

    if (bestIdx < 0) return false;

    const br = this.bricks[bestIdx];
    const dx = ball.x - bestCx;
    const dy = ball.y - bestCy;
    const spd = Math.hypot(ball.vx, ball.vy) || this.baseSpeed;

    if (dx === 0 && dy === 0) {
      const ox = Math.min(ball.x - br.x, br.x + br.w - ball.x);
      const oy = Math.min(ball.y - br.y, br.y + br.h - ball.y);
      if (ox < oy) {
        const right = ball.x > br.x + br.w / 2;
        ball.x = right ? br.x + br.w + ball.r + 0.2 : br.x - ball.r - 0.2;
        ball.vx = right ? Math.abs(ball.vx) : -Math.abs(ball.vx);
      } else {
        const down = ball.y > br.y + br.h / 2;
        ball.y = down ? br.y + br.h + ball.r + 0.2 : br.y - ball.r - 0.2;
        ball.vy = down ? Math.abs(ball.vy) : -Math.abs(ball.vy);
      }
    } else if (Math.abs(dx) > Math.abs(dy)) {
      ball.x = dx > 0 ? br.x + br.w + ball.r + 0.2 : br.x - ball.r - 0.2;
      ball.vx = dx > 0 ? Math.abs(ball.vx) : -Math.abs(ball.vx);
    } else {
      ball.y = dy > 0 ? br.y + br.h + ball.r + 0.2 : br.y - ball.r - 0.2;
      ball.vy = dy > 0 ? Math.abs(ball.vy) : -Math.abs(ball.vy);
    }

    if (!br.breakable) {
      ball.stallHits = (ball.stallHits || 0) + 1;
      if (ball.stallHits >= 10) {
        // 连续弹在立柱之间时偏转破局，防止死循环
        const a = Math.atan2(ball.vy, ball.vx) + (this.rng() < 0.5 ? 0.22 : -0.22);
        ball.vx = Math.cos(a) * spd;
        ball.vy = Math.sin(a) * spd;
        ball.stallHits = 0;
      }
      this.enforceMinVertical(ball, spd);
      this.events.push({ t: 'pillar', x: br.x + br.w / 2, y: br.y + br.h / 2 });
      return false;
    }

    ball.stallHits = 0;
    this.enforceMinVertical(ball, spd);
    this.combo++;
    br.hp--;

    if (br.hp <= 0) {
      this.bricks.splice(bestIdx, 1);
      this.broken++;
      const pts = BRICK_META[br.type].pts + Math.min(30, (this.combo - 1) * 5);
      this.addScore(pts);
      const midX = br.x + br.w / 2;
      const midY = br.y + br.h / 2;
      this.events.push({ t: 'break', type: br.type, x: midX, y: midY, w: br.w, h: br.h, pts, combo: this.combo });
      if (br.type === 'gold' || this.rng() < 0.24) {
        this.spawnDrop(midX, midY, this.pickPowerup(br.type === 'gold'));
      }
      return true;
    }

    this.addScore(5);
    this.events.push({ t: 'crack', type: br.type, x: br.x + br.w / 2, y: br.y + br.h / 2, pts: 5 });
    return false;
  }

  onStageClear() {
    this.stagesCleared++;
    const clearedStage = this.stage;
    const bonus = 100 * clearedStage;
    this.addScore(bonus);
    this.combo = 0;
    this.events.push({ t: 'stageClear', stage: clearedStage, stagesCleared: this.stagesCleared, bonus });

    this.stage++;
    if (this.mode === 'endless') {
      this.spawnEndlessRow(1);
      this.spawnEndlessRow(0);
    } else {
      this.drops = [];
      this.balls = [];
      this.loadStage(this.stage);
      this.spawnDockedBall();
    }
  }

  takeEvents() {
    const out = this.events;
    this.events = [];
    return out;
  }

  save() {
    if (this.over) return null;
    return {
      v: 1,
      mode: this.mode,
      score: this.score,
      nextHeartScore: this.nextHeartScore,
      lives: this.lives,
      stage: this.stage,
      stagesCleared: this.stagesCleared,
      broken: this.broken,
      combo: this.combo,
      paddleBounces: this.paddleBounces,
      wideTimer: this.wideTimer,
      catchArmed: this.catchArmed,
      paddleX: this.paddleX,
      time: this.time,
      nextBrickId: this.nextBrickId,
      nextBallColor: this.nextBallColor,
      bricks: this.bricks.map((b) => ({ ...b })),
      balls: this.balls.map((b) => ({ ...b })),
      drops: this.drops.map((d) => ({ ...d })),
      robo: this.robo ? { ...this.robo } : null,
    };
  }

  static restore(raw, rng = Math.random) {
    if (!raw || typeof raw !== 'object') return null;
    if (!MODES[raw.mode]) return null;
    const nums = [
      raw.score, raw.nextHeartScore, raw.lives, raw.stage,
      raw.stagesCleared, raw.broken, raw.combo, raw.paddleBounces,
      raw.wideTimer, raw.paddleX, raw.time, raw.nextBrickId, raw.nextBallColor,
    ];
    if (!nums.every((n) => typeof n === 'number' && Number.isFinite(n))) return null;
    if (raw.score < 0 || raw.lives < 1 || raw.lives > MAX_LIVES || raw.stage < 1) return null;
    if (raw.stagesCleared < 0 || raw.broken < 0 || raw.wideTimer < 0 || raw.time < 0) return null;
    if (typeof raw.catchArmed !== 'boolean') return null;
    if (!Array.isArray(raw.bricks) || !Array.isArray(raw.balls) || !Array.isArray(raw.drops)) return null;
    if (raw.balls.length < 1 || raw.balls.length > MAX_BALLS) return null;

    for (const br of raw.bricks) {
      if (!br || typeof br !== 'object' || !BRICK_META[br.type]) return null;
      if (![br.id, br.col, br.row, br.x, br.y, br.w, br.h, br.hp, br.maxHp].every((n) => typeof n === 'number' && Number.isFinite(n))) return null;
      if (typeof br.breakable !== 'boolean' || br.hp < 1 || br.w <= 0 || br.h <= 0) return null;
    }
    for (const b of raw.balls) {
      if (!b || typeof b !== 'object') return null;
      if (![b.x, b.y, b.vx, b.vy, b.r, b.dockOffset, b.autoRelease, b.color].every((n) => typeof n === 'number' && Number.isFinite(n))) return null;
      if (typeof b.docked !== 'boolean' || b.r <= 0) return null;
    }
    for (const d of raw.drops) {
      if (!d || typeof d !== 'object' || !POWERUPS.includes(d.type)) return null;
      if (![d.x, d.y, d.vy, d.r].every((n) => typeof n === 'number' && Number.isFinite(n))) return null;
    }
    if (raw.mode === 'robo') {
      const rb = raw.robo;
      if (!rb || typeof rb !== 'object') return null;
      if (![rb.x, rb.y, rb.r, rb.vx, rb.cd, rb.bonkT].every((n) => typeof n === 'number' && Number.isFinite(n))) return null;
    }

    const g = new Brick(raw.mode, rng);
    g.score = raw.score;
    g.nextHeartScore = raw.nextHeartScore;
    g.lives = raw.lives;
    g.stage = raw.stage;
    g.stagesCleared = raw.stagesCleared;
    g.broken = raw.broken;
    g.combo = raw.combo;
    g.paddleBounces = raw.paddleBounces;
    g.wideTimer = raw.wideTimer;
    g.catchArmed = raw.catchArmed;
    g.paddleX = g.clampPaddle(raw.paddleX);
    g.time = raw.time;
    g.nextBrickId = raw.nextBrickId;
    g.nextBallColor = raw.nextBallColor;
    g.bricks = raw.bricks.map((b) => ({ ...b }));
    g.balls = raw.balls.map((b) => ({ ...b, stallHits: Number(b.stallHits) || 0 }));
    g.drops = raw.drops.map((d) => ({ ...d }));
    g.robo = raw.mode === 'robo' ? { ...raw.robo } : null;
    g.syncDockedBalls();
    return g;
  }
}
