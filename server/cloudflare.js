// Cloudflare 版：一个 Durable Object 就是整个大厅。
// 用可休眠的 WebSocket，两边都在想棋时不占运行时长；醒来后从表里把房间读回来
import { DurableObject } from 'cloudflare:workers';
import { Hall, TABLE, shelf } from './hall.js';

// 座位记在连接自己身上，休眠也不会丢
const seatOf = (ws) => ({
  id: ws,
  send: (s) => ws.send(s),
  close: () => ws.close(1000),
  get seat() {
    return ws.deserializeAttachment() ?? null;
  },
  set seat(v) {
    ws.serializeAttachment(v);
  },
});

export class GomokuHall extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    const sql = (q, ...p) => ctx.storage.sql.exec(q, ...p).toArray();
    sql(TABLE);
    this.seats = new WeakMap();
    this.hall = new Hall({
      rooms: shelf(sql),
      peers: (code) => ctx.getWebSockets().filter((ws) => ws.readyState === 1).map((ws) => this.of(ws)).filter((p) => p.seat?.code === code),
    });
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
  }

  of(ws) {
    if (!this.seats.has(ws)) this.seats.set(ws, seatOf(ws));
    return this.seats.get(ws);
  }

  fetch() {
    if (this.ctx.getWebSockets().length >= 2000) return new Response(null, { status: 503 });
    const [client, server] = Object.values(new WebSocketPair());
    this.ctx.acceptWebSocket(server);
    return new Response(null, { status: 101, webSocket: client });
  }

  webSocketMessage(ws, text) {
    this.hall.hear(this.of(ws), text);
  }

  webSocketClose(ws) {
    this.hall.leave(this.of(ws));
    // 回一个关闭，对方才算关完，能马上重连
    try {
      ws.close(1000);
    } catch (_) {}
  }

  webSocketError(ws) {
    this.hall.leave(this.of(ws));
  }
}

export default {
  fetch(request, env) {
    if (new URL(request.url).pathname !== '/api/gomoku') return new Response('胖胖五子棋的联机服务', { status: 404, headers: { 'content-type': 'text/plain; charset=utf-8' } });
    if (request.headers.get('upgrade') !== 'websocket') return new Response(null, { status: 426 });
    return env.HALL.get(env.HALL.idFromName('main')).fetch(request);
  },
};
