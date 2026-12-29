// 五子棋的联机大厅：开房间、认座位、验每一手棋。
// 不碰网络细节，Node 和 Cloudflare 共用；每次都把整盘棋发回去，断线重连就不用对账。
// 只存房间号、棋谱和两把随机钥匙，不收名字，也不存网络地址。
import { Gomoku, PUNPUN } from '../js/gomoku-core.js';

const DAY = 86400000;
const KEY = /^[a-z0-9]{24}$/;

// 随机串要猜不出来，不能用 Math.random
const digits = () => String(crypto.getRandomValues(new Uint32Array(1))[0] % 1000000).padStart(6, '0');
const key = () => Array.from(crypto.getRandomValues(new Uint8Array(24)), (b) => (b % 36).toString(36)).join('');

// 把棋谱重新走一遍，规则和单机用的是同一份
export function replay(moves) {
  const g = new Gomoku('duo');
  for (const [x, y] of moves) g.place(x, y);
  return g;
}

export class Hall {
  // rooms：get(code)、put(room)、drop(code)、sweep(早于这个时间的)、count()
  // peers(code)：这个房间现在连着的人，每个都有 send、close 和能存东西的 seat
  constructor({ rooms, peers, now = Date.now, limit = 2000 }) {
    Object.assign(this, { rooms, peers, now, limit });
    this.quota = new WeakMap();
  }

  tell(who, m) {
    try {
      who.send(JSON.stringify(m));
    } catch (_) {
      // 正在断开，等它自己走完关闭流程
    }
  }

  no(who, why) {
    this.tell(who, { t: 'no', why });
  }

  view(room, seat, extra, away) {
    const here = [false, false];
    for (const p of this.peers(room.code)) if (p !== away) here[p.seat.n] = true;
    const { code, first, round, moves, again, wins } = room;
    return { t: 'room', code, seat, first, round, moves, again, wins, here, full: Boolean(room.keys[1]), ...extra };
  }

  tellAll(room, away) {
    for (const p of this.peers(room.code)) if (p !== away) this.tell(p, this.view(room, p.seat.n, {}, away));
  }

  save(room) {
    room.at = this.now();
    this.rooms.put(room);
  }

  // 每条连接每秒大约十句，偶尔可以多说几句
  tooFast(who) {
    const t = this.now();
    const q = this.quota.get(who.id) ?? { left: 30, at: t, misses: 0 };
    q.left = Math.min(30, q.left + ((t - q.at) / 1000) * 10) - 1;
    q.at = t;
    this.quota.set(who.id, q);
    return q.left < 0;
  }

  hear(who, raw) {
    if (this.tooFast(who)) return void who.close();
    if (raw === 'ping') return void who.send('pong');
    if (typeof raw !== 'string' || raw.length > 300) return;
    let m;
    try {
      m = JSON.parse(raw);
    } catch (_) {
      return;
    }
    if (!m || typeof m !== 'object') return;
    if (!who.seat) {
      if (m.t === 'new') this.create(who);
      if (m.t === 'join') this.join(who, m);
      return;
    }
    const room = this.rooms.get(who.seat.code);
    if (!room) return this.no(who, 'missing');
    if (m.t === 'put') this.put(who, room, m);
    if (m.t === 'again') this.again(who, room, m);
    if (m.t === 'bye') this.bye(who, room);
  }

  create(who) {
    this.rooms.sweep(this.now() - DAY);
    if (this.rooms.count() >= this.limit) return this.no(who, 'busy');
    let code = digits();
    while (this.rooms.get(code)) code = digits();
    const room = { code, keys: [key(), null], first: 0, round: 1, moves: [], again: [false, false], wins: [0, 0] };
    this.save(room);
    this.sit(who, room, 0);
  }

  join(who, { room: code, key: mine, soft }) {
    const room = typeof code === 'string' && /^\d{6}$/.test(code) ? this.rooms.get(code) : null;
    if (!room || room.at < this.now() - DAY) {
      // 一直乱猜房间号的，请出去
      const q = this.quota.get(who.id);
      if (++q.misses >= 8) who.close();
      return this.no(who, 'missing');
    }
    let n = typeof mine === 'string' && KEY.test(mine) ? room.keys.indexOf(mine) : -1;
    // 同一个浏览器又开了一页：原来那页还在、又有空位，就当成第二个人
    if (n >= 0 && soft && !room.keys[1] && this.peers(code).some((p) => p.seat.n === n)) n = -1;
    if (n < 0) {
      if (room.keys[1]) return this.no(who, 'full');
      n = 1;
      room.keys[1] = key();
      this.save(room);
    }
    this.sit(who, room, n);
  }

  // 同一个座位只留最新的连接，旧的那页收到通知后不再重连
  sit(who, room, n) {
    for (const p of this.peers(room.code)) {
      if (p.seat.n !== n) continue;
      this.tell(p, { t: 'moved' });
      p.seat = null;
      p.close();
    }
    who.seat = { code: room.code, n };
    this.tell(who, this.view(room, n, { key: room.keys[n] }));
    for (const p of this.peers(room.code)) if (p.seat.n !== n) this.tell(p, this.view(room, p.seat.n));
  }

  put(who, room, { round, n, x, y }) {
    const g = replay(room.moves);
    const mine = room.first === who.seat.n ? PUNPUN : 3 - PUNPUN;
    const ok = room.keys[1] && round === room.round && n === room.moves.length && !g.over && g.turn === mine && g.place(x, y);
    // 不合规矩的一手不算，把真正的棋盘发回去
    if (!ok) return this.tell(who, this.view(room, who.seat.n, { refused: true }));
    room.moves.push([x, y]);
    if (g.winner) room.wins[who.seat.n]++;
    this.save(room);
    this.tellAll(room);
  }

  // 两边都点了再来一局才重新摆棋，先后手对调
  again(who, room, { round }) {
    if (round !== room.round || !replay(room.moves).over) return;
    room.again[who.seat.n] = true;
    if (room.again[0] && room.again[1]) Object.assign(room, { round: room.round + 1, first: 1 - room.first, moves: [], again: [false, false] });
    this.save(room);
    this.tellAll(room);
  }

  // 主动离开，房间就散了
  bye(who, room) {
    this.rooms.drop(room.code);
    for (const p of this.peers(room.code)) {
      if (p !== who) this.tell(p, { t: 'gone' });
      p.seat = null;
      p.close();
    }
  }

  // 掉线：座位留着，告诉对面
  leave(who) {
    const { seat } = who;
    if (!seat) return;
    const room = this.rooms.get(seat.code);
    if (room) this.tellAll(room, who);
  }
}

export const TABLE = 'CREATE TABLE IF NOT EXISTS rooms (code TEXT PRIMARY KEY, data TEXT NOT NULL, at INTEGER NOT NULL)';

// 房间存在一张表里，服务重启或休眠醒来还能接着下
export const shelf = (sql) => ({
  get: (code) => {
    const r = sql('SELECT data FROM rooms WHERE code = ?', code)[0];
    return r ? JSON.parse(r.data) : null;
  },
  put: (room) => sql('INSERT INTO rooms VALUES (?, ?, ?) ON CONFLICT (code) DO UPDATE SET data = excluded.data, at = excluded.at', room.code, JSON.stringify(room), room.at),
  drop: (code) => sql('DELETE FROM rooms WHERE code = ?', code),
  sweep: (before) => sql('DELETE FROM rooms WHERE at < ?', before),
  count: () => sql('SELECT COUNT(*) AS n FROM rooms')[0].n,
});
