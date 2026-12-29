import assert from 'node:assert/strict';
import { chromium } from 'playwright';
const browser = await chromium.launch({ channel: 'chrome' });
const site = 'https://punpunmaau.com/';
const api = 'https://gomoku.punpunmaau.com';
const phone = { isMobile: true, hasTouch: true, viewport: {width:390,height:844} };
const open = async () => {
  const page = await browser.newPage(phone);
  page.setDefaultTimeout(12000);
  return page;
};
const btn = (p, name) => p.getByRole('button', {name}).first().tap();
const wait = (p,k,v) => p.waitForFunction(([k,v]) => document.querySelector('[data-k="'+k+'"]')?.textContent===v,[k,v]);
const tap = async (p,x,y) => {
  const r=await p.locator('#stage canvas').boundingBox();
  for(let i=0;i<2;i++) await p.touchscreen.tap(r.x+r.width*(28+31*x)/428,r.y+r.height*(102+31*y)/504);
};
try {
  const a=await open(), b=await open();
  for(const [id,mode] of [['rush',/小奶猫桌/],['soli',/翻一张/],['vigil',/平常的晚上/],['punsha',/一对一/]]) {
    await a.goto(site+'#works',{waitUntil:'domcontentloaded'});
    await a.locator('[data-filter="胖胖小游戏"]').tap();
    const card=a.locator('.piece').filter({has:a.locator('a.art[href="/minis/#'+id+'"]')});
    await card.scrollIntoViewIfNeeded();
    await card.locator('img').evaluate(el=>el.decode());
    await card.locator('.go a').first().tap();
    await a.waitForURL(site+'minis/#'+id);
    await btn(a,mode);
    await a.locator('#pauseBtn').tap();
    await a.locator('.sheet a[href="'+site+'"]').tap();
    await a.waitForURL(site,{waitUntil:'domcontentloaded'});
    console.log(id,'returned home');
  }
  for (const p of [a,b]) {
    await p.route(site+'minis/',async route=>{
      const response=await route.fetch();
      const html=await response.text();
      await route.fulfill({response,body:html.replace('name="gomoku-api" content=""','name="gomoku-api" content="'+api+'"')});
    });
    await p.addInitScript(()=>{window.WebSocket=class extends WebSocket {constructor(...args){super(...args);window.liveSocket=this;}}});
    await p.goto(site+'minis/#gomoku',{waitUntil:'domcontentloaded'});
    await btn(p,/和朋友联机/);
  }
  await btn(a,/开一个新房间/);
  const room=await a.locator('.room-code').innerText();
  assert.match(room,/^\d{6}$/);
  await b.locator('#roomCode').fill(room);
  await btn(b,/加入房间/);
  await wait(a,'turn','你');
  await wait(b,'turn','对方');
  console.log('Two players connected');
  for(let n=0;n<9;n++) {
    await tap(n%2 ? b : a,2+Math.floor(n/2),n%2?1:6);
    await Promise.all([a,b].map(p=>wait(p,'moves',(n+1)+' 手')));
    if(n===1) {
      await b.context().setOffline(true);
      await b.evaluate(()=>window.liveSocket.close());
      await a.waitForFunction(()=>document.querySelector('#live').textContent.includes('掉线'));
      await b.context().setOffline(false);
      await a.waitForFunction(()=>document.querySelector('#live').textContent.includes('回来了'));
      console.log('Disconnect and reconnect OK');
    }
  }
  await wait(a,'turn','你赢了');
  await wait(b,'turn','对方赢');
  console.log('Nine moves, both sides agree');
  await btn(a,/再来一局/);
  await btn(b,/再来一局/);
  await wait(b,'turn','你');
  await wait(a,'moves','0 手');
  await a.locator('#pauseBtn').tap();
  await btn(a,/离开房间/);
  await b.getByText(/房间散了/).waitFor();
  console.log('Rematch and leave OK');
} finally { await browser.close(); }
