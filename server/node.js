// 在自己电脑上跑整个合集，连同五子棋联机：npm start，同一个无线网里的手机也能打开
import http from 'node:http';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { Hall, TABLE, shelf } from './hall.js';
import { accept } from './ws.js';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
// 只发网页用得到的几样，别的文件一律当没有
const PAGES = /^\/(index\.html|styles\.css|punsha\.css|js\/[\w-]+\.js|assets\/[\w-]+\.(svg|jpg)|lite\/index\.html)$/;
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg' };

export async function serve({ file = ':memory:', port = 0, host = '127.0.0.1', ...options } = {}) {
  const db = new DatabaseSync(file);
  const sql = (q, ...p) => db.prepare(q).all(...p);
  sql(TABLE);
  const live = new Set();
  const hall = new Hall({ rooms: shelf(sql), peers: (code) => [...live].filter((p) => p.seat?.code === code), ...options });

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://localhost').pathname.replace(/\/$/, '/index.html');
    const data = PAGES.test(url) && (await fs.readFile(path.join(ROOT, url)).catch(() => null));
    if (!data) return void res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' }).end('没有这个页面');
    // 从这里打开的页面，联机就连这台电脑
    const body = url.endsWith('.html') ? String(data).replace(/(<meta name="gomoku-api" content=")[^"]*/, '$1/') : data;
    res.writeHead(200, { 'content-type': TYPES[path.extname(url)], 'cache-control': 'no-cache', 'x-content-type-options': 'nosniff' }).end(body);
  });
  server.on('upgrade', (req, socket) => {
    if (req.url !== '/api/gomoku') return void socket.destroy();
    let me;
    accept(req, socket, {
      open: (s) => {
        me = { ...s, id: s, seat: null };
        live.add(me);
      },
      message: (m) => hall.hear(me, m),
      close: () => {
        live.delete(me);
        hall.leave(me);
      },
    });
  });
  await new Promise((ok, no) => {
    server.once('error', no);
    server.listen(port, host, ok);
  });
  return {
    hall,
    live,
    url: `http://127.0.0.1:${server.address().port}`,
    close: () => {
      for (const p of [...live]) p.close();
      server.closeAllConnections();
      server.close();
      db.close();
    },
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const port = Number(process.env.PORT ?? 8790);
  await serve({ port, host: process.env.HOST ?? '0.0.0.0' });
  const near = Object.values(os.networkInterfaces()).flat().filter((a) => a.family === 'IPv4' && !a.internal).map((a) => `http://${a.address}:${port}`);
  console.log(`在这台电脑上打开  http://127.0.0.1:${port}\n同一个无线网里的手机打开  ${near.join('  或  ') || '（没找到局域网地址）'}`);
}
