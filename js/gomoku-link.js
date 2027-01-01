// 五子棋联机的一条线：连上、断了自己重连、定时确认对面还在。只管收发，不懂棋
const WAITS = [400, 1000, 2000, 4000, 8000];

export class Link {
  // hello() 给出每次连上后要说的第一句；on(m) 收到服务器的话；state(true/false) 连上或断开
  constructor({ url, hello, on, state = () => {}, Socket = globalThis.WebSocket, beat = 15000 }) {
    Object.assign(this, { url, hello, on, state, Socket, beat });
    this.tries = 0;
    this.dead = false;
    this.wake = () => {
      if (globalThis.document?.hidden) return;
      // 手机切回来时马上探一下，不等下一次定时
      if (this.up) this.probe(3000);
      else this.redial(0);
    };
    // 断过网，旧的线多半已经坏了，直接换一条，连上就会拿到整盘棋
    this.online = () => {
      if (this.socket) this.drop(this.socket);
      this.redial(0);
    };
    globalThis.document?.addEventListener('visibilitychange', this.wake);
    globalThis.window?.addEventListener('online', this.online);
    this.dial();
  }

  dial() {
    if (this.dead) return;
    clearTimeout(this.again);
    let s;
    try {
      s = new this.Socket(this.url);
    } catch (_) {
      this.redial();
      return;
    }
    this.socket = s;
    // 有些网络会一直挂着不回话，等久了当作没连上
    this.timer = setTimeout(() => this.drop(s), 8000);
    s.onopen = () => {
      if (s !== this.socket) return;
      s.send(JSON.stringify(this.hello()));
    };
    s.onmessage = (e) => {
      if (s !== this.socket) return;
      clearTimeout(this.timer);
      this.timer = setTimeout(() => this.probe(), this.beat);
      if (e.data === 'pong') return;
      if (!this.up) {
        this.up = true;
        this.tries = 0;
        this.state(true);
      }
      this.on(JSON.parse(e.data));
    };
    s.onclose = () => this.drop(s);
    s.onerror = () => {};
  }

  probe(patience = 8000) {
    const s = this.socket;
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.drop(s), patience);
    this.raw('ping');
  }

  drop(s) {
    if (s !== this.socket || this.dead) return;
    this.socket = null;
    clearTimeout(this.timer);
    try {
      s.close();
    } catch (_) {}
    this.up = false;
    this.state(false);
    this.redial();
  }

  redial(wait = WAITS[Math.min(this.tries, WAITS.length - 1)]) {
    if (this.dead || this.socket) return;
    this.tries++;
    clearTimeout(this.again);
    this.again = setTimeout(() => this.dial(), wait);
  }

  raw(text) {
    if (this.socket?.readyState !== 1) return false;
    this.socket.send(text);
    return true;
  }

  send(m) {
    return this.raw(JSON.stringify(m));
  }

  close() {
    this.dead = true;
    clearTimeout(this.timer);
    clearTimeout(this.again);
    globalThis.document?.removeEventListener('visibilitychange', this.wake);
    globalThis.window?.removeEventListener('online', this.online);
    const s = this.socket;
    this.socket = null;
    try {
      s?.close();
    } catch (_) {}
  }
}

// 联机地址写在页面的 meta 里；没写就没有联机，写成 / 表示就连发页面的这台服务器
export function gomokuURL() {
  const base = globalThis.document?.querySelector('meta[name="gomoku-api"]')?.content;
  if (!base) return '';
  const u = new URL('/api/gomoku', new URL(base, location.href));
  if (!u.protocol.startsWith('http')) return '';
  u.protocol = u.protocol.replace('http', 'ws');
  return u.href;
}
