// 胖胖跳猫爬架核心规则：纯逻辑无 DOM/Canvas，支持注入随机源与确定性测试
import { clamp } from './util.js';

export const VIEW_W = 400;
export const VIEW_H = 600;
export const PX_PER_METER = 12;
export const RACE_GOAL = 1000;

export const GRAVITY = 1380;
export const JUMP_VY = -660;
// 弹簧软垫：跳起高度约为普通踏板的 1.85 倍（v = -sqrt(1.85) * 660 ≈ -898）
export const CUSHION_VY = -898;
// 猫薄荷喷气包：1.6 秒无敌冲刺，直飞约 +275 米（爽快推进且不会直接逃课刷穿千米冲顶）
export const ROCKET_TIME = 1.6;
export const ROCKET_VY = -2060;

export const MAX_JUMP_APEX = (JUMP_VY * JUMP_VY) / (2 * GRAVITY);
const MOVE_SPEED = 312;
const ACCEL_GROUND = 2650;
const ACCEL_TURN = 3850;
const DECEL_STOP = 3250;
const START_Y = 540;
const ANCHOR_Y = 245;
export const FOOT_R = 19;

export const MODES = {
  classic: { name: '直上云霄', desc: '踩着猫爬架一路往上蹦，看胖胖能爬到几百米高。' },
  race: { name: '千米冲顶', desc: '一口气冲上 1000 米的云端大猫窝，比谁用时最短。', goal: RACE_GOAL },
  crispy: { name: '脆皮纸箱塔', desc: '满塔都是踩一下就塌的快递盒和扫地机，千万别原地恋战！' },
};

const TYPES = new Set(['base', 'wood', 'move', 'fragile', 'goal']);
const ITEMS = new Set([null, 'cushion', 'rocket', 'fish']);

export class Jump {
  constructor(mode = 'classic', rng = Math.random) {
    this.mode = MODES[mode] ? mode : 'classic';
    this.rng = rng;
    this.startY = START_Y;
    this.x = VIEW_W / 2;
    this.y = START_Y;
    this.vx = 0;
    this.vy = JUMP_VY;
    this.facing = 1;
    this.dir = 0;
    this.targetX = null;
    this.camY = 0;
    this.minY = START_Y;
    this.meters = 0;
    this.fish = 0;
    this.score = 0;
    this.bounces = 0;
    this.cushions = 0;
    this.rockets = 0;
    this.rocketT = 0;
    this.time = 0;
    this.over = false;
    this.won = false;
    this.nextId = 1;
    this.rocketGap = 22;
    this.goalPlaced = false;
    this.events = [];
    this.platforms = [
      {
        id: this.nextId++,
        x: VIEW_W / 2,
        y: START_Y,
        w: 344,
        type: 'base',
        vx: 0,
        item: null,
        itemTaken: false,
        broken: false,
        boing: 0,
      },
    ];
    this.topY = START_Y;
    this.fillPlatforms();
  }

  emit(t, data = {}) {
    this.events.push({ t, ...data });
  }

  takeEvents() {
    const out = this.events;
    this.events = [];
    return out;
  }

  setDir(dir) {
    this.dir = dir < 0 ? -1 : dir > 0 ? 1 : 0;
    if (this.dir !== 0) this.targetX = null;
  }

  steerTo(x) {
    this.targetX = Number.isFinite(x) ? clamp(x, 0, VIEW_W) : null;
  }

  clearSteer() {
    this.targetX = null;
  }

  syncScore() {
    const climbed = Math.max(0, this.startY - this.minY);
    this.meters = Math.floor(climbed / PX_PER_METER);
    this.score = this.meters * 10 + this.fish * 50;
  }

  // 保证相邻两块真实踏板垂直间距 <= 最大跳跃高度 * 0.78，且脆皮/高速踏板绝不出现一脚踩空无法跨屏够到的死局陷阱
  fillPlatforms() {
    const limitY = this.camY - VIEW_H * 1.3;
    const safeCap = MAX_JUMP_APEX * 0.78;
    const fragileCap = MAX_JUMP_APEX * 0.72;
    const goalY = this.startY - RACE_GOAL * PX_PER_METER;
    while (this.topY > limitY) {
      const prev = this.platforms[this.platforms.length - 1];
      const prevFragile = prev && prev.type === 'fragile';
      const alt = Math.max(0, (this.startY - this.topY) / PX_PER_METER);
      const d = clamp(alt / 1800, 0, 1);
      const high = clamp((alt - 1080) / 950, 0, 1);
      const cap = prevFragile || this.mode === 'crispy' ? fragileCap : safeCap;
      const minGap = 47 + d * 24 + high * 14;
      const maxGap = Math.min(cap, 74 + d * 38 + high * 10);
      const gap = Math.min(cap, minGap + this.rng() * Math.max(4, maxGap - minGap));
      const nextY = this.topY - gap;

      if (this.mode === 'race' && !this.goalPlaced && nextY <= goalY) {
        this.goalPlaced = true;
        this.topY = goalY;
        this.platforms.push({
          id: this.nextId++,
          x: VIEW_W / 2,
          y: goalY,
          w: VIEW_W - 28,
          type: 'goal',
          vx: 0,
          item: null,
          itemTaken: false,
          broken: false,
          boing: 0,
        });
        continue;
      }

      let type = 'wood';
      const r = this.rng();
      if (this.mode === 'crispy') {
        if (alt > 18) {
          // 防止连续三台高速扫地机造成反相陷阱
          const prevMove = prev && prev.type === 'move';
          type = r < 0.76 ? 'fragile' : (!prevMove && r < 0.95) ? 'move' : (prevMove ? 'fragile' : 'wood');
        }
      } else if (alt > 16) {
        const moveP = 0.08 + d * 0.23 + high * 0.12;
        const fragP = 0.06 + d * 0.21 + high * 0.12;
        if (r < moveP) type = 'move';
        else if (r < moveP + fragP) type = 'fragile';
      }

      const w = Math.round((type === 'fragile' ? 76 : 74) - d * 8 - high * 8);
      const margin = 14 + w / 2;
      let x = margin + this.rng() * (VIEW_W - margin * 2);

      // 若脚下是只能踩一脚的脆皮盒，计算单次起跳可用空中时间并约束水平环形距离，杜绝跨不去的死局
      if (prevFragile) {
        const tUp = -JUMP_VY / GRAVITY;
        const tDown = Math.sqrt((2 * Math.max(4, MAX_JUMP_APEX - gap)) / GRAVITY);
        const maxReach = clamp((tUp + tDown - 0.18) * MOVE_SPEED, 96, VIEW_W * 0.46);
        const curDx = this.toroidalDx(x, prev.x);
        if (curDx > maxReach) {
          const dirSign = this.rng() < 0.5 ? -1 : 1;
          const span = (0.45 + this.rng() * 0.55) * maxReach;
          const rawX = (((prev.x + dirSign * span) % VIEW_W) + VIEW_W) % VIEW_W;
          x = clamp(rawX, margin, VIEW_W - margin);
        }
      }

      const baseSpd = prevFragile ? 58 + d * 34 : 64 + d * 60 + high * 18;
      const speed = baseSpd * (this.rng() < 0.5 ? -1 : 1);
      const vx = type === 'move' ? speed : 0;

      let item = null;
      this.rocketGap--;
      const ir = this.rng();
      const allowRaceRocket = this.mode !== 'race' || (this.rockets < 1 && alt > 120 && alt < 680);
      const rocketP = this.mode === 'race' ? 0.016 : 0.018;
      const cushionP = this.mode === 'race' ? 0.11 : 0.095;
      const fishP = 0.16;
      if (allowRaceRocket && this.rocketGap <= 0 && type !== 'fragile' && alt > 60 && ir < rocketP) {
        item = 'rocket';
        this.rocketGap = this.mode === 'race' ? 60 : 42;
      } else if ((type !== 'fragile' || this.mode === 'crispy') && ir < rocketP + cushionP) {
        item = 'cushion';
      } else if (ir < rocketP + cushionP + fishP) {
        item = 'fish';
      }

      this.platforms.push({
        id: this.nextId++,
        x,
        y: nextY,
        w,
        type,
        vx,
        item,
        itemTaken: false,
        broken: false,
        boing: 0,
      });
      this.topY = nextY;
    }
  }

  startRocket(plat) {
    if (plat) plat.itemTaken = true;
    this.rocketT = ROCKET_TIME;
    this.vy = ROCKET_VY;
    this.rockets++;
    this.emit('rocket', { x: plat ? plat.x : this.x, y: plat ? plat.y - 18 : this.y });
  }

  toroidalDx(ax, bx) {
    const raw = Math.abs(ax - bx);
    return Math.min(raw, VIEW_W - raw);
  }

  tick(dt) {
    if (this.over || !(dt > 0)) return;
    let rem = Math.min(dt, 0.25);
    const STEP = 1 / 120;
    while (rem > 1e-7 && !this.over) {
      const h = Math.min(rem, STEP);
      this.step(h);
      rem -= h;
    }
  }

  step(dt) {
    this.time += dt;

    for (const p of this.platforms) {
      if (p.boing > 0) p.boing = Math.max(0, p.boing - dt);
      if (!p.broken && p.vx) {
        p.x += p.vx * dt;
        const minX = 12 + p.w / 2;
        const maxX = VIEW_W - 12 - p.w / 2;
        if (p.x < minX) {
          p.x = minX;
          p.vx = Math.abs(p.vx);
        } else if (p.x > maxX) {
          p.x = maxX;
          p.vx = -Math.abs(p.vx);
        }
      }
    }

    if (this.targetX !== null) {
      const diff = this.targetX - this.x;
      this.vx = clamp(diff * 16, -MOVE_SPEED * 1.4, MOVE_SPEED * 1.4);
      if (Math.abs(this.vx) > 16) this.facing = Math.sign(this.vx);
    } else if (this.dir !== 0) {
      const goalVx = this.dir * MOVE_SPEED;
      const accel = this.vx * this.dir < 0 ? ACCEL_TURN : ACCEL_GROUND;
      if (this.vx < goalVx) this.vx = Math.min(goalVx, this.vx + accel * dt);
      else if (this.vx > goalVx) this.vx = Math.max(goalVx, this.vx - accel * dt);
      this.facing = this.dir;
    } else if (this.vx > 0) {
      this.vx = Math.max(0, this.vx - DECEL_STOP * dt);
    } else if (this.vx < 0) {
      this.vx = Math.min(0, this.vx + DECEL_STOP * dt);
    }

    this.x += this.vx * dt;
    if (this.x < 0 || this.x >= VIEW_W) {
      this.x = ((this.x % VIEW_W) + VIEW_W) % VIEW_W;
    }

    const prevY = this.y;
    if (this.rocketT > 0) {
      this.rocketT -= dt;
      this.vy = ROCKET_VY;
      this.y += this.vy * dt;
      if (this.rocketT <= 0) {
        this.rocketT = 0;
        this.vy = JUMP_VY * 0.85;
        this.emit('rocketEnd');
      }
    } else {
      this.vy = Math.min(980, this.vy + GRAVITY * dt);
      this.y += this.vy * dt;
    }

    // 空中道具拾取（小鱼干与喷气包）
    for (const p of this.platforms) {
      if (p.broken || !p.item || p.itemTaken) continue;
      const dx = this.toroidalDx(this.x, p.x);
      if (p.item === 'fish') {
        const dy = (this.y - 22) - (p.y - 26);
        const r = this.rocketT > 0 ? 52 : 34;
        if (dx * dx + dy * dy <= r * r) {
          p.itemTaken = true;
          this.fish++;
          this.syncScore();
          this.emit('fish', { x: p.x, y: p.y - 26 });
        }
      } else if (p.item === 'rocket') {
        const dy = (this.y - 20) - (p.y - 18);
        if (dx * dx + dy * dy <= 34 * 34) {
          this.startRocket(p);
        }
      }
    }

    // 下落时自动踩踏板起跳（宽容肉垫判定 FOOT_R=19，擦到踏板边缘也能稳稳踩住）
    if (this.vy > 0 && this.rocketT <= 0) {
      let hit = null;
      for (const p of this.platforms) {
        if (p.broken) continue;
        if (prevY <= p.y + 8 && this.y >= p.y && this.toroidalDx(this.x, p.x) <= p.w / 2 + FOOT_R) {
          if (!hit || p.y < hit.y) hit = p;
        }
      }
      if (hit) {
        this.y = hit.y;
        if (hit.item === 'rocket' && !hit.itemTaken) {
          this.startRocket(hit);
        } else if (hit.item === 'cushion') {
          this.vy = CUSHION_VY;
          hit.boing = 0.34;
          this.bounces++;
          this.cushions++;
          if (hit.type === 'fragile') {
            hit.broken = true;
            this.emit('fragile', { x: hit.x, y: hit.y, w: hit.w });
          }
          this.emit('spring', { x: this.x, y: hit.y });
        } else {
          this.vy = JUMP_VY;
          hit.boing = 0.22;
          this.bounces++;
          if (hit.type === 'fragile') {
            hit.broken = true;
            this.emit('fragile', { x: hit.x, y: hit.y, w: hit.w });
          } else {
            this.emit('bounce', { x: this.x, y: hit.y, type: hit.type });
          }
        }
      }
    }

    if (this.y < this.minY) {
      this.minY = this.y;
      this.syncScore();
    }

    if (this.y - this.camY < ANCHOR_Y) {
      this.camY = this.y - ANCHOR_Y;
      this.fillPlatforms();
    }
    this.platforms = this.platforms.filter((p) => !p.broken && p.y < this.camY + VIEW_H + 90);

    if (this.mode === 'race' && this.meters >= RACE_GOAL) {
      this.over = true;
      this.won = true;
      this.emit('win');
      return;
    }

    if (this.y - this.camY > VIEW_H + 46) {
      this.over = true;
      this.won = false;
      this.emit('over');
    }
  }

  save() {
    if (this.over) return null;
    return {
      mode: this.mode,
      x: this.x,
      y: this.y,
      vx: this.vx,
      vy: this.vy,
      facing: this.facing,
      camY: this.camY,
      minY: this.minY,
      meters: this.meters,
      fish: this.fish,
      score: this.score,
      bounces: this.bounces,
      cushions: this.cushions,
      rockets: this.rockets,
      rocketT: this.rocketT,
      time: this.time,
      nextId: this.nextId,
      rocketGap: this.rocketGap,
      goalPlaced: this.goalPlaced,
      topY: this.topY,
      platforms: this.platforms
        .filter((p) => !p.broken)
        .map((p) => ({
          id: p.id,
          x: p.x,
          y: p.y,
          w: p.w,
          type: p.type,
          vx: p.vx,
          item: p.item,
          itemTaken: !!p.itemTaken,
        })),
    };
  }

  static restore(raw, rng = Math.random) {
    try {
      if (!raw || typeof raw !== 'object' || !MODES[raw.mode]) return null;
      const nums = ['x', 'y', 'vx', 'vy', 'camY', 'minY', 'meters', 'fish', 'score', 'bounces', 'cushions', 'rockets', 'rocketT', 'time', 'nextId', 'rocketGap', 'topY'];
      for (const k of nums) {
        if (!Number.isFinite(raw[k])) return null;
      }
      if (raw.x < 0 || raw.x > VIEW_W || raw.meters < 0 || raw.fish < 0 || raw.score < 0 || raw.time < 0 || raw.rocketT < 0) return null;
      if (!Array.isArray(raw.platforms) || raw.platforms.length === 0) return null;

      const g = new Jump(raw.mode, rng);
      const platforms = raw.platforms.map((p) => {
        if (!p || !TYPES.has(p.type) || !ITEMS.has(p.item ?? null)) throw 0;
        if (!Number.isFinite(p.id) || !Number.isFinite(p.x) || !Number.isFinite(p.y) || !Number.isFinite(p.w) || !Number.isFinite(p.vx)) throw 0;
        if (p.w <= 10 || p.w > VIEW_W || p.x < 0 || p.x > VIEW_W) throw 0;
        return {
          id: p.id,
          x: p.x,
          y: p.y,
          w: p.w,
          type: p.type,
          vx: p.vx,
          item: p.item ?? null,
          itemTaken: !!p.itemTaken,
          broken: false,
          boing: 0,
        };
      });

      for (const k of nums) g[k] = raw[k];
      g.facing = raw.facing === -1 ? -1 : 1;
      g.goalPlaced = !!raw.goalPlaced;
      g.platforms = platforms;
      g.events = [];
      g.dir = 0;
      g.targetX = null;
      g.over = false;
      g.won = false;
      return g;
    } catch (_) {
      return null;
    }
  }
}
