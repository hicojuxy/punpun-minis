// 五子棋联机的一间房：记住自己的座位，把服务器发来的整盘棋对到眼前的棋盘上。不碰画面
import { Gomoku, PUNPUN, SESAME } from './gomoku-core.js';
import { Link } from './gomoku-link.js';

export class Room {
  // open 是第一句话：开房间，或者带着房间号加入
  constructor({ url, open, on, Socket, beat, patience = 4000 }) {
    this.patience = patience;
    this.on = on; // (发生了什么, 附带的数据)
    this.code = open.room || '';
    this.key = open.key || '';
    this.seat = -1;
    this.first = 0;
    this.round = 0;
    this.full = false;
    this.here = [false, false];
    this.again = [false, false];
    this.wins = [0, 0];
    this.up = false;
    this.ended = false;
    this.pending = null; // 已经摆在自己棋盘上、服务器还没点头的一手
    this.core = new Gomoku('net');
    this.link = new Link({
      url,
      Socket,
      beat,
      // 坐下以后再重连，就拿着钥匙回原来的座位
      hello: () => (this.seat >= 0 ? { t: 'join', room: this.code, key: this.key } : open),
      on: (m) => this.hear(m),
      state: (up) => {
        this.up = up;
        this.on('line');
      },
    });
  }

  get me() {
    return this.first === this.seat ? PUNPUN : SESAME;
  }

  get other() {
    return this.here[1 - this.seat];
  }

  get myTurn() {
    return this.up && this.full && !this.core.over && !this.pending && this.core.turn === this.me;
  }

  hear(m) {
    if (m.t === 'room') this.sync(m);
    else if (m.t === 'no' || m.t === 'gone' || m.t === 'moved') {
      this.quit();
      this.on(m.t, m.why);
    }
  }

  sync(m) {
    const was = { full: this.full, round: this.round, other: this.other, seated: this.seat >= 0, asked: this.again[1 - this.seat] };
    for (const k of ['code', 'seat', 'first', 'full', 'here', 'again', 'wins']) this[k] = m[k];
    if (m.key) this.key = m.key;
    const fresh = m.round !== this.round;
    if (fresh) {
      this.round = m.round;
      this.core = new Gomoku('net');
      this.pending = null;
    }
    this.follow(m);
    // 点再来一局时刚好掉线，连回来补说一次
    if (this.want === this.round && this.core.over && !this.again[this.seat]) this.askAgain();
    if (!was.seated) this.on('seated');
    if (this.full && (fresh || !was.full)) this.on('round');
    else {
      if (was.seated && was.other !== this.other && this.full) this.on('other');
      if (!was.asked && this.again[1 - this.seat]) this.on('asked');
      this.on('sync');
    }
  }

  // 自己的棋盘和服务器的对上：少了就补，多出来的一手没送到就再送一次，对不上就整盘重摆
  follow({ moves, refused }) {
    const mine = this.core.moves;
    const same = moves.slice(0, mine.length).every(([x, y], i) => mine[i][0] === x && mine[i][1] === y);
    if (this.pending && moves.length > this.pending.n) this.pending = null;
    if (same && moves.length >= mine.length) {
      const late = moves.slice(mine.length);
      for (const [x, y] of late) this.core.place(x, y);
      // 回到下了一半的棋，不把每一手的声音都补放一遍
      if (late.length > 2) this.core.events = [];
      return;
    }
    const p = this.pending;
    if (p && !refused && moves.length === p.n) {
      this.link.send(p);
      return;
    }
    this.pending = null;
    const g = new Gomoku('net');
    for (const [x, y] of moves) g.place(x, y);
    g.time = this.core.time;
    g.events = [];
    this.core = g;
  }

  // 先摆上再告诉服务器，手感不用等网络
  put(x, y) {
    if (!this.myTurn) return false;
    const n = this.core.moves.length;
    if (!this.core.place(x, y)) return false;
    this.pending = { t: 'put', round: this.round, n, x, y };
    this.link.send(this.pending);
    this.chase();
    return true;
  }

  // 几秒还没回音就再说一次，顺便探探线还通不通。重复的一手服务器不会算两次
  chase() {
    clearTimeout(this.timer);
    const p = this.pending;
    this.timer = setTimeout(() => {
      if (this.ended || !p || this.pending !== p) return;
      if (this.up) {
        this.link.send(p);
        this.link.probe(4000);
      }
      this.chase();
    }, this.patience);
  }

  askAgain() {
    this.want = this.round;
    this.link.send({ t: 'again', round: this.round });
  }

  // 离开并散掉房间
  bye() {
    this.link.send({ t: 'bye' });
    this.quit();
  }

  quit() {
    this.ended = true;
    this.up = false;
    clearTimeout(this.timer);
    this.link.close();
  }
}
