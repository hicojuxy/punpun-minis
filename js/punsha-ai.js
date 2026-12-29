// 胖胖杀的电脑对手。只吃 view()：看不见别人的手牌、牌堆，也不知道没亮出来的身份，
// 身份是从大家都看得见的好意和敌意里猜的
import { CARDS, KINDS, MODES, isWarm } from './punsha-cards.js';
import { alive, answersFor, belongings, clawLimit, count, isHarmful, playable, playedAs, skillPlay, wears } from './punsha-core.js';
import { clamp } from './util.js';

const LEAN = { owner: 1, guard: 1, rebel: -1, loner: 0 };

// 每只猫是什么身份的可能性：把剩下的身份往没亮的猫身上排一遍，按表现加权
export function guessRoles(V) {
  const owner = V.seats.find((p) => p.role === 'owner').seat;
  const lean = V.seats.map(() => 0);
  const side = (s) => (s === owner ? 1 : V.seats[s].role ? LEAN[V.seats[s].role] : clamp(lean[s] / 2, -1, 1));
  for (const [by, to, w] of V.acts) lean[by] += w * side(to);
  const left = [...MODES[V.mode].roles];
  for (const p of V.seats) if (p.role) left.splice(left.indexOf(p.role), 1);
  const dark = V.seats.filter((p) => !p.role).map((p) => p.seat);
  const odds = V.seats.map((p) => ({ owner: 0, guard: 0, rebel: 0, loner: 0, ...(p.role ? { [p.role]: 1 } : {}) }));
  let sum = 0;
  const pick = [];
  const like = (s, r) => Math.exp(r === 'loner' ? -0.35 * Math.abs(lean[s]) : 0.9 * clamp(lean[s], -5, 5) * LEAN[r]);
  const walk = (i, w) => {
    if (i === dark.length) {
      sum += w;
      dark.forEach((s, j) => { odds[s][pick[j]] += w; });
      return;
    }
    for (const r of new Set(left)) {
      left.splice(left.indexOf(r), 1);
      pick[i] = r;
      walk(i + 1, w * like(dark[i], r));
      left.push(r);
    }
  };
  walk(0, 1);
  if (sum) for (const s of dark) for (const r in odds[s]) odds[s][r] /= sum;
  return { odds, lean, owner };
}

// 对每只猫的敌意：正的想打，负的想护着
export function feelings(V) {
  const { odds, owner } = guessRoles(V);
  const role = V.seats[V.me].role;
  const on = alive(V);
  const boss = V.seats[owner];
  let good = 1;
  let bad = 0;
  for (const p of on) {
    if (p.seat === V.me || p.seat === owner) continue;
    good += odds[p.seat].guard;
    bad += odds[p.seat].rebel;
  }
  return V.seats.map((p) => {
    if (p.out) return 0;
    if (p.seat === V.me) return -1.5;
    const o = odds[p.seat];
    if (role === 'owner' || role === 'guard') return p.seat === owner ? -1.4 : o.rebel + o.loner * (bad < 0.3 ? 1 : 0.35) - o.guard;
    if (role === 'rebel') return p.seat === owner ? 1.4 : o.guard * 0.9 + o.loner * 0.35 - o.rebel;
    // 独行猫：谁那边强就压谁，窝主留到最后
    if (p.seat === owner) return on.length === 2 ? 1.5 : boss.hp > 3 && good > bad + 0.8 ? 0.2 : -0.7;
    return bad >= good ? o.rebel + o.guard * 0.15 : o.guard + o.rebel * 0.3;
  });
}

const GEAR = { wand: 3.4, buzzer: 3, swatter: 3.1, duster: 2.9, laser: 3.3, box: 4.5, quilt: 3.8, cone: 3.6, tree: 3.7, roomba: 2.8 };

// 一张牌留在手里值多少
function worth(me, id) {
  const k = CARDS[id].k;
  const hurt = me.max - me.hp;
  if (k === 'can') return 6 + hurt;
  if (k === 'dodge') return 4.6;
  if (k === 'ignore') return 4.4;
  if (k === 'claw') return 3 - Math.min(1.5, me.hand.filter((x) => CARDS[x].k === 'claw').length * 0.4);
  if (k === 'mint') return 3.2 + (me.hp <= 2 ? 1.2 : 0);
  if (k === 'snack') return 5.4;
  if (KINDS[k].type === 'gear') return GEAR[k];
  return { nudge: 4, steal: 3.9, stare: 3.4, vacuum: 3.6, zoom: 3.6, dinner: 2.4, parcel: 3, trap: 4.1, bowl: 3.6, bath: 1.4 }[k];
}
const byWorth = (me) => (a, b) => worth(me, a) - worth(me, b);
const claws = (me) => me.hand.filter((id) => CARDS[id].k === 'claw' || (me.cat === 'leopard' && CARDS[id].k === 'dodge')).length;

// 推下桌、叼走时能弄到多好的东西
function prize(V, p, h) {
  if (h < 0) return p.delays.some((d) => CARDS[d].k !== 'bath') ? 2.2 - h : -5;
  if (h < 0.12) return -5;
  const g = Object.values(p.gear).map((id) => GEAR[CARDS[id].k]);
  return h * 1.4 + Math.max(count(p) ? 1.2 + (count(p) === 1 ? 0.5 : 0) : 0, ...g.map((v) => v * 0.45), 0);
}

function clawValue(V, me, p, h, id, extra) {
  if (h < 0.12) return -5;
  const pierce = wears(me, 'laser');
  if (wears(p, 'quilt') && !pierce && !isWarm(id)) return -5;
  if (p.cat === 'fold' && me.hand.length < 3) return -5;
  // 手牌越多越可能躲开
  let hit = 1 / (1 + count(p) * 0.33);
  if (wears(p, 'box') && !pierce) hit *= 0.5;
  if (p.cat === 'coal') hit *= 0.75;
  let n = 1 + extra + (me.cat === 'maine' && me.hp <= 2 ? 1 : 0) + (wears(me, 'duster') && !count(p) ? 1 : 0);
  if (wears(p, 'cone') && !pierce) n = 1;
  let v = 1.6 + h * 1.6 + hit * 1.6 * Math.min(n, p.hp) + (p.hp <= n ? 1.6 : 0) - p.hp * 0.12;
  if (p.cat === 'calico') v -= 0.5;
  if (p.cat === 'fold') v -= 0.8;
  return v;
}

function playTurn(V) {
  const me = V.seats[V.me];
  const h = feelings(V);
  const on = alive(V);
  const others = on.filter((p) => p.seat !== V.me);
  let best = { score: 0, a: { t: 'end' } };
  const offer = (score, a) => { if (score > best.score) best = { score, a }; };
  const bestOf = (seats, f) => seats.map((s) => [f(V.seats[s], h[s]), s]).sort((a, b) => b[0] - a[0])[0];
  // 一张影响所有别的猫的牌合不合算
  const crowd = (each) => others.reduce((sum, p) => sum + each(p, h[p.seat]), 0);
  const owner = V.seats.find((p) => p.role === 'owner');
  const roleAoE = (need) => crowd((p, x) => {
    const slip = need === 'dodge' ? (wears(p, 'box') ? 0.75 : 0.45) : 0.4;
    const pass = count(p) ? slip * Math.min(1, count(p) / 3) : 0;
    const out = p.hp <= 1 ? 1.8 : 1;
    return x * (1 - pass) * out * 1.3;
  }) - (h[owner.seat] < 0 && owner.hp <= 1 && !owner.out ? 4 : 0);
  const hit = me.hand.filter((id) => playedAs(me, id) === 'claw').map((id) => {
    const p = playable({ ...V, use: { ...V.use, claws: 0 } }, V.me, id);
    return p.why ? null : bestOf(p.targets, (q, x) => clawValue(V, me, q, x, id, V.use.mint));
  }).filter(Boolean).sort((a, b) => b[0] - a[0])[0];
  for (const id of me.hand) {
    const p = playable(V, V.me, id);
    if (p.why) continue;
    const go = (score, to) => offer(score, to === undefined ? { t: 'card', card: id } : { t: 'card', card: id, to });
    const k = p.as;
    if (k === 'claw') {
      const [v, s] = bestOf(p.targets, (q, x) => clawValue(V, me, q, x, id, V.use.mint));
      // 豹猫尽量留着闪身
      go(v - (CARDS[id].k === 'dodge' ? 1.2 : 0) + (me.hand.length > me.hp ? 0.4 : 0), s);
    } else if (k === 'can') {
      const spare = me.hand.filter((x) => CARDS[x].k === 'can').length;
      if (me.hp <= 2 || spare > 1 || me.hand.length > me.hp || me.cat === 'orange') go(6);
    } else if (k === 'mint') {
      if (hit && V.use.claws < clawLimit(me) && hit[0] > 3.4 && !wears(V.seats[hit[1]], 'cone') && (V.seats[hit[1]].hp >= 2 || count(V.seats[hit[1]]) === 0) && me.hp > 1) go(hit[0] + 0.3);
    } else if (KINDS[k].type === 'gear') {
      const old = me.gear[KINDS[k].slot];
      if (old === undefined) go(7 + GEAR[k] * 0.1);
      else {
        const val = (x) => GEAR[x] + (x === 'buzzer' && claws(me) >= 3 ? 2 : 0);
        if (val(k) > val(CARDS[old].k) + 0.2 || (CARDS[old].k === 'cone' && me.hp < me.max)) go(4.2);
      }
    } else if (k === 'snack') go(9);
    else if (k === 'nudge' || k === 'steal') {
      const [v, s] = bestOf(p.targets, (q, x) => prize(V, q, x));
      go(v + (k === 'steal' ? 1.6 : 1.3), s);
    } else if (k === 'stare') {
      const mine = claws(me);
      const [v, s] = bestOf(p.targets, (q, x) => (x < 0.2 ? -5 : x * 2 + mine * 0.8 - count(q) * 0.45 + (q.hp <= 1 ? 1.2 : 0)));
      if (me.hp > 1 || mine >= 2) go(v + 0.6, s);
    } else if (k === 'vacuum') go(roleAoE('claw') + 0.6);
    else if (k === 'zoom') go(roleAoE('dodge') + 0.6);
    else if (k === 'dinner') go(on.reduce((sum, q) => sum - (q.hp < q.max ? h[q.seat] * (q.hp <= 1 ? 1.6 : 1) : 0), 0) + 0.2);
    else if (k === 'parcel') go(2.4 - crowd((q, x) => x) * 0.15);
    else if (k === 'trap') {
      const [v, s] = bestOf(p.targets, (q, x) => (x < 0.2 ? -5 : x * 2.4 + count(q) * 0.25));
      go(v + 1, s);
    } else if (k === 'bowl') {
      const [v, s] = bestOf(p.targets, (q, x) => (x < 0.2 ? -5 : x * 2.2 + (count(q) < 3 ? 0.6 : 0)));
      go(v + 1, s);
    } else if (k === 'bath') {
      if (crowd((q, x) => Math.sign(x)) > 0 && me.hp > 2) go(1);
    }
  }
  const sk = skillPlay(V, V.me);
  if (sk && !sk.why) {
    const low = sk.cards && [...sk.cards].sort(byWorth(me))[0];
    const cost = sk.cards ? worth(me, low) : 0;
    const extra = me.hand.length > me.hp ? 1.5 : 0;
    if (me.cat === 'ragdoll') {
      const [v, s] = bestOf(sk.targets, (q, x) => (x > -0.25 ? -5 : -x * 2 + (q.hp <= 1 ? 2.5 : q.hp <= 2 ? 1.2 : 0)));
      if (v > 0) offer(v + 2.6 - cost * 0.45 + extra, { t: 'skill', card: low, to: s });
    } else if (me.cat === 'cow') {
      const risk = crowd((q, x) => x) / on.length;
      if (me.hp > 1) offer(1.2 + risk - (cost - 3.4) * 0.5 + extra * 0.6, { t: 'skill', card: low });
    } else if (me.cat === 'sphynx') {
      const [v, s] = bestOf(sk.targets, (q, x) => (x < 0.05 ? -5 : 5 + x + count(q) * 0.1));
      if (v > 0) offer(v, { t: 'skill', to: s });
    } else if (me.cat === 'shorthair') {
      const [v, s] = bestOf(sk.targets, (q, x) => prize(V, q, x));
      if (v > 0) offer(v + 1 - (cost - 3) * 0.6 + extra, { t: 'skill', card: low, to: s });
    }
  }
  return best.a;
}

// 该不该为这件事装没听见
function hush(V, q) {
  const me = V.seats[V.me];
  const h = feelings(V);
  const p = V.seats[q.to];
  const x = h[q.to];
  const spare = q.cards.length > 1 ? 0.5 : 0;
  // off 为真时，这张点子已经被挡下来了，再打一张是让它重新生效
  const bad = isHarmful(q.k);
  const wantStop = bad ? x < 0 : x > 0;
  if (wantStop === !!q.off || (q.last !== null && q.last === V.me)) return null;
  let v = Math.abs(x) * ({ trap: 2.6, bowl: 1.8, stare: 1.7, vacuum: 1.7, zoom: 1.7, steal: 1.5, nudge: 1.3, bath: 1, dinner: 0.8, snack: 1, parcel: 0.4 }[q.k] || 0);
  if (['vacuum', 'zoom', 'stare', 'bath'].includes(q.k) && p.hp <= 1) v += Math.abs(x) * 2;
  if (q.to === V.me && bad) {
    const need = q.k === 'zoom' ? 'dodge' : q.k === 'vacuum' || q.k === 'stare' ? 'claw' : null;
    if (need && answersFor(me, need).length) v -= 1.8;
    if (['nudge', 'steal'].includes(q.k) && belongings(me) <= 2) v -= 0.4;
  } else v -= 0.7;
  if (q.k === 'dinner' && p.hp > 1) v -= 1;
  return v + spare > 1.55 ? { card: q.cards[0] } : null;
}

export function decide(V, q = V.pending) {
  const me = V.seats[V.me];
  const cheap = (list) => [...list].sort(byWorth(me))[0];
  switch (q.kind) {
    case 'cat': return { cat: q.options[0] };
    case 'play': return playTurn(V);
    case 'discard': return { cards: [...me.hand].sort(byWorth(me)).slice(0, q.n) };
    case 'draft': return { card: [...q.cards].sort((a, b) => worth(me, b) - worth(me, a))[0] };
    case 'cost': {
      const x = feelings(V)[q.who];
      const low = cheap(q.cards);
      return x > 0.1 && worth(me, low) < 5.5 ? { card: low } : null;
    }
    case 'grab': {
      const x = feelings(V)[q.who];
      const junk = q.delays.find((id) => CARDS[id].k !== 'bath');
      if (x < 0 && junk !== undefined) return { id: junk };
      const g = q.gear.filter((id) => !(CARDS[id].k === 'cone' && V.seats[q.who].hp < V.seats[q.who].max)).sort((a, b) => GEAR[CARDS[b].k] - GEAR[CARDS[a].k])[0];
      if (g !== undefined && (!q.hand || GEAR[CARDS[g].k] > 3.5 || q.hand > 3)) return { id: g };
      if (q.hand) return { hand: true };
      return { id: q.gear[0] ?? q.delays[0] };
    }
    case 'respond': {
      if (!q.cards.length) return null;
      const x = feelings(V)[q.from];
      // 自己人的互瞪就让一让
      if (q.why === 'stare' && x < -0.5 && me.hp > 1 && V.seats[q.from].hp <= me.hp) return null;
      return { card: cheap(q.cards) };
    }
    case 'save': {
      if (q.who === V.me) return { card: [...q.cards].sort((a, b) => (CARDS[a].k === 'can') - (CARDS[b].k === 'can'))[0] };
      const x = feelings(V)[q.who];
      const p = V.seats[q.who];
      if (x < -0.6 || (p.role === 'owner' && x < 0)) return q.need <= q.cards.length + 1 ? { card: q.cards[0] } : null;
      return x < -0.25 && (q.cards.length > 1 || me.hp > 2) ? { card: q.cards[0] } : null;
    }
    case 'ignore': return hush(V, q);
    default: return null;
  }
}

