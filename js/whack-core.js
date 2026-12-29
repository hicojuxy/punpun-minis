// 纸箱拍胖胖的纯逻辑：九宫格纸箱、探头躲回、鱼干狂欢与贪睡胖胖。不碰 DOM/Canvas，可在 Node 直接测
import { clamp } from './util.js';

export const BOXES = 9;
export const FRIENDS = ['blue', 'sesame', 'cocoa', 'peach', 'mint'];
export const COAT_LIST = ['punpun', 'milk', ...FRIENDS];
export const FEVER_COMBO = 10;
export const FEVER_MAX = 10;
export const FEVER_TIME = 6;
export const HEART_EVERY = 400;
export const GOLD_HITS = 2;

export const MODES = {
  classic: { name: '一分钟逗猫', desc: '60 秒限时冲分，10 连拍开启鱼干狂欢，可别拍醒睡着的胖胖！', limit: 60 },
  lives: { name: '别吵醒胖胖', desc: '三颗心无尽挑战。吵醒胖胖或放跑偷鱼猫都会扣心，每 400 分回一颗。', lives: 3 },
  zen: { name: '呼噜摸摸头', desc: '60 秒放松撸猫，胖胖和朋友们都探头求摸摸，零惩罚随便拍。', limit: 60 },
};

const PHASES = ['up', 'peek', 'down', 'out'];
const KINDS = ['friend', 'gold', 'sleep'];

export class Whack {
  constructor(mode = 'classic', rng = Math.random) {
    if (!MODES[mode]) mode = 'classic';
    const m = MODES[mode];
    this.mode = mode;
    this.rng = rng;
    this.slots = Array(BOXES).fill(null);
    this.score = 0;
    this.lives = m.lives || 0;
    this.left = m.limit || 0;
    this.time = 0;
    this.wait = 0.25;
    this.combo = 0;
    this.maxCombo = 0;
    this.fever = 0;
    this.feverMeter = 0;
    this.nextHeart = HEART_EVERY;
    this.lastBox = -1;
    this.id = 0;
    this.over = false;
    this.won = false;
    this.stats = { booped: 0, gold: 0, woken: 0, peaceful: 0, missed: 0 };
    this.events = [];
  }

  emit(t, data = {}) {
    this.events.push({ t, ...data });
  }

  takeEvents() {
    const e = this.events;
    this.events = [];
    return e;
  }

  get hard() {
    const span = this.mode === 'lives' ? 85 : 50;
    return clamp(this.time / span, 0, 1);
  }

  pickKind() {
    if (this.mode === 'zen') return this.rng() < 0.15 ? 'gold' : 'friend';
    if (this.fever > 0) return this.rng() < 0.22 ? 'gold' : 'friend';
    const sleeping = this.slots.filter((s) => s && s.kind === 'sleep' && s.phase !== 'out').length;
    if (sleeping < 2 && this.rng() < 0.18 + this.hard * 0.1) return 'sleep';
    if (this.rng() < 0.13) return 'gold';
    return 'friend';
  }

  pickCoat(kind) {
    if (kind === 'sleep') return 'punpun';
    if (kind === 'gold') return this.rng() < 0.65 ? 'milk' : FRIENDS[Math.floor(this.rng() * FRIENDS.length)];
    const pool = this.mode === 'zen' ? ['punpun', ...FRIENDS] : FRIENDS;
    return pool[Math.floor(this.rng() * pool.length)];
  }

  spawnIn(box, kind = this.pickKind(), coat = this.pickCoat(kind)) {
    if (box < 0 || box >= BOXES || this.slots[box]) return null;
    const fast = this.fever > 0 ? 0.85 : 1 - this.hard * 0.34;
    const upDur = 0.16;
    const basePeek = kind === 'gold' ? 1.32 : kind === 'sleep' ? 1.38 : 1.14;
    const peekDur = Math.max(0.54, basePeek * fast + (this.rng() - 0.5) * 0.14);
    const downDur = 0.2;
    const hp = kind === 'gold' ? GOLD_HITS : 1;
    const v = {
      id: ++this.id,
      box,
      kind,
      coat,
      phase: 'up',
      t: 0,
      h: 0,
      upDur,
      peekDur,
      downDur,
      outDur: 0.24,
      hp,
      maxHp: hp,
      hits: 0,
      done: false,
      woken: false,
      mood: kind === 'sleep' ? 'sleep' : 'open',
    };
    this.slots[box] = v;
    this.lastBox = box;
    this.emit('pop', { box, kind, coat, id: v.id });
    return v;
  }

  wave() {
    const cap = this.fever > 0 ? 5 : 2 + (this.hard > 0.45 ? 1 : 0) + (this.hard > 0.8 ? 1 : 0);
    const active = this.slots.filter((s) => s && s.phase !== 'out').length;
    if (active >= cap) {
      this.wait = 0.22;
      return;
    }
    const free = [];
    for (let i = 0; i < BOXES; i++) if (!this.slots[i]) free.push(i);
    if (!free.length) {
      this.wait = 0.2;
      return;
    }
    const pool = free.length > 1 ? free.filter((i) => i !== this.lastBox) : free;
    const want = Math.min(pool.length, cap - active, this.rng() < 0.2 + this.hard * 0.32 + (this.fever > 0 ? 0.35 : 0) ? 2 : 1);
    for (let k = 0; k < want && pool.length; k++) {
      const idx = Math.floor(this.rng() * pool.length);
      const box = pool.splice(idx, 1)[0];
      this.spawnIn(box);
    }
    this.wait = 0.82 - this.hard * 0.32 + this.rng() * 0.24;
  }

  addScore(pts) {
    if (pts <= 0) return;
    this.score += pts;
    if (this.mode !== 'lives') return;
    while (this.score >= this.nextHeart) {
      this.nextHeart += HEART_EVERY;
      if (this.lives < MODES.lives.lives) {
        this.lives++;
        this.emit('heart', { lives: this.lives });
      }
    }
  }

  startFever() {
    this.fever = FEVER_TIME;
    this.feverMeter = 0;
    // 狂欢期间睡着的胖胖悄悄缩回箱子，不会坑到连拍玩家
    for (const v of this.slots) {
      if (v && v.kind === 'sleep' && !v.woken && v.phase !== 'out') {
        v.done = true;
        v.phase = 'out';
        v.t = 0;
        v.outDur = 0.16;
      }
    }
    this.emit('fever', { duration: FEVER_TIME });
  }

  chargeFever(amount) {
    if (this.fever <= 0) {
      this.feverMeter = Math.min(FEVER_MAX, this.feverMeter + amount);
      if (this.feverMeter >= FEVER_MAX || (this.combo >= FEVER_COMBO && this.combo % FEVER_COMBO === 0)) {
        this.startFever();
      }
    } else if (this.combo >= FEVER_COMBO && this.combo % FEVER_COMBO === 0) {
      this.startFever();
    }
  }

  hurt(box, reason) {
    if (this.mode !== 'lives' || this.over) return;
    this.lives = Math.max(0, this.lives - 1);
    this.emit('hurt', { box, reason, lives: this.lives });
    if (this.lives <= 0) this.finish(false);
  }

  boop(box) {
    if (this.over || box < 0 || box >= BOXES) return false;
    const v = this.slots[box];
    if (!v || v.phase === 'out' || v.done || v.h < 0.08) {
      this.emit('whiff', { box });
      return false;
    }

    if (v.kind === 'sleep') {
      v.woken = true;
      v.done = true;
      v.mood = 'angry';
      v.phase = 'out';
      v.t = 0;
      v.outDur = 0.44;
      this.combo = 0;
      this.feverMeter = Math.max(0, this.feverMeter - 3);
      this.stats.woken++;
      if (this.mode === 'classic') this.score = Math.max(0, this.score - 25);
      this.emit('wake', { box, score: this.score, lives: this.lives });
      if (this.mode === 'lives') this.hurt(box, 'wake');
      return true;
    }

    this.combo++;
    this.maxCombo = Math.max(this.maxCombo, this.combo);
    const mult = this.fever > 0 ? 2 : 1;

    if (v.kind === 'gold') {
      v.hits++;
      v.hp--;
      if (v.hp > 0) {
        const pts = 15 * mult;
        this.addScore(pts);
        v.mood = 'shock';
        v.phase = 'peek';
        v.h = 1;
        v.t = Math.min(v.t, Math.max(0, v.peekDur - 0.58));
        this.emit('boop', { box, kind: 'gold', coat: v.coat, pts, combo: this.combo, done: false, hp: v.hp, fever: this.fever > 0 });
        this.chargeFever(2);
        return true;
      }
      const pts = 35 * mult;
      this.addScore(pts);
      v.done = true;
      v.mood = 'happy';
      v.phase = 'out';
      v.t = 0;
      v.outDur = 0.28;
      this.stats.booped++;
      this.stats.gold++;
      this.emit('boop', { box, kind: 'gold', coat: v.coat, pts, combo: this.combo, done: true, hp: 0, fever: this.fever > 0 });
      this.chargeFever(4);
      return true;
    }

    const bonus = Math.min(16, (this.combo - 1) * 2);
    const pts = (10 + bonus) * mult;
    this.addScore(pts);
    v.done = true;
    v.mood = 'happy';
    v.phase = 'out';
    v.t = 0;
    v.outDur = 0.24;
    this.stats.booped++;
    this.emit('boop', { box, kind: 'friend', coat: v.coat, pts, combo: this.combo, done: true, fever: this.fever > 0 });
    this.chargeFever(1);
    return true;
  }

  finish(won = false) {
    if (this.over) return;
    this.over = true;
    this.won = won;
    this.emit(won ? 'win' : 'over');
  }

  tick(dt) {
    if (this.over || dt <= 0) return;
    this.time += dt;

    if (this.fever > 0) {
      this.fever = Math.max(0, this.fever - dt);
      if (this.fever === 0) this.emit('feverEnd');
    }

    if (MODES[this.mode].limit) {
      this.left -= dt;
      if (this.left <= 0) {
        this.left = 0;
        this.finish(true);
        return;
      }
    }

    for (let i = 0; i < BOXES; i++) {
      const v = this.slots[i];
      if (!v) continue;
      v.t += dt;
      if (v.phase === 'out') {
        const k = clamp(v.t / v.outDur, 0, 1);
        v.h = k < 0.35 ? 1 : clamp(1 - (k - 0.35) / 0.65, 0, 1);
        if (v.t >= v.outDur) this.slots[i] = null;
        continue;
      }
      if (v.phase === 'up') {
        if (v.t >= v.upDur) {
          v.t -= v.upDur;
          v.phase = 'peek';
          v.h = 1;
        } else {
          v.h = clamp(v.t / v.upDur, 0, 1);
        }
      }
      if (v.phase === 'peek') {
        v.h = 1;
        if (v.t >= v.peekDur) {
          v.t -= v.peekDur;
          v.phase = 'down';
        }
      }
      if (v.phase === 'down') {
        v.h = clamp(1 - v.t / v.downDur, 0, 1);
        if (v.t >= v.downDur) {
          this.slots[i] = null;
          if (v.kind === 'sleep' && !v.woken && !v.done) {
            this.stats.peaceful++;
            this.addScore(5);
            this.emit('peace', { box: i, pts: 5 });
          } else if (v.kind === 'friend' && !v.done) {
            this.stats.missed++;
            if (this.mode !== 'zen') {
              this.combo = 0;
              this.emit('escape', { box: i, coat: v.coat });
              if (this.mode === 'lives') {
                this.hurt(i, 'escape');
                if (this.over) return;
              }
            }
          }
        }
      }
    }

    this.wait -= dt * (this.fever > 0 ? 2 : 1);
    if (this.wait <= 0) this.wave();
  }

  save() {
    if (this.over) return null;
    return {
      mode: this.mode,
      score: this.score,
      lives: this.lives,
      left: this.left,
      time: this.time,
      wait: this.wait,
      combo: this.combo,
      maxCombo: this.maxCombo,
      fever: this.fever,
      feverMeter: this.feverMeter,
      nextHeart: this.nextHeart,
      lastBox: this.lastBox,
      id: this.id,
      stats: { ...this.stats },
      slots: this.slots.map((v) => (v ? { ...v } : null)),
    };
  }

  static restore(d) {
    try {
      if (!d || typeof d !== 'object' || !MODES[d.mode]) return null;
      if (!Array.isArray(d.slots) || d.slots.length !== BOXES) return null;
      const g = new Whack(d.mode);
      for (const k of ['score', 'lives', 'left', 'time', 'wait', 'combo', 'maxCombo', 'fever', 'feverMeter', 'nextHeart', 'lastBox', 'id']) {
        if (!Number.isFinite(d[k])) return null;
        g[k] = d[k];
      }
      if (g.score < 0 || g.combo < 0 || g.maxCombo < g.combo || g.fever < 0 || g.feverMeter < 0 || g.feverMeter > FEVER_MAX) return null;
      if (MODES[d.mode].lives && (g.lives <= 0 || g.lives > MODES[d.mode].lives)) return null;
      if (MODES[d.mode].limit && (g.left <= 0 || g.left > MODES[d.mode].limit + 1)) return null;
      if (!d.stats || typeof d.stats !== 'object') return null;
      for (const sk of ['booped', 'gold', 'woken', 'peaceful', 'missed']) {
        if (!Number.isFinite(d.stats[sk]) || d.stats[sk] < 0) return null;
        g.stats[sk] = d.stats[sk];
      }
      g.slots = d.slots.map((v, idx) => {
        if (v === null) return null;
        if (!v || typeof v !== 'object') throw 0;
        if (v.box !== idx || !KINDS.includes(v.kind) || !COAT_LIST.includes(v.coat) || !PHASES.includes(v.phase)) throw 0;
        for (const vk of ['id', 't', 'h', 'upDur', 'peekDur', 'downDur', 'outDur', 'hp', 'maxHp', 'hits']) {
          if (!Number.isFinite(v[vk])) throw 0;
        }
        if (v.upDur <= 0 || v.peekDur <= 0 || v.downDur <= 0 || v.outDur <= 0 || v.h < 0 || v.h > 1.05) throw 0;
        return {
          id: v.id,
          box: idx,
          kind: v.kind,
          coat: v.coat,
          phase: v.phase,
          t: v.t,
          h: clamp(v.h, 0, 1),
          upDur: v.upDur,
          peekDur: v.peekDur,
          downDur: v.downDur,
          outDur: v.outDur,
          hp: v.hp,
          maxHp: v.maxHp,
          hits: v.hits,
          done: !!v.done,
          woken: !!v.woken,
          mood: typeof v.mood === 'string' ? v.mood : 'open',
        };
      });
      g.events = [];
      return g;
    } catch (_) {
      return null;
    }
  }
}
