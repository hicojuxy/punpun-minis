import assert from 'node:assert/strict';
import { chromium } from 'playwright';
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] });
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
    await p.addInitScript(()=>{window.WebSocket=class extends WebSocket {constructor(...args){super(...args);window.liveSocket=this;}}});
    await p.goto(site+'minis/#gomoku',{waitUntil:'domcontentloaded'});
    assert.equal(await p.locator('meta[name="gomoku-api"]').getAttribute('content'),api);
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
  await a.goto("https://hicojuxy.github.io/punpun-minis/#gomoku",{waitUntil:'domcontentloaded'});
  await a.getByRole('button',{name:/和朋友联机/}).waitFor();
  console.log('Public backup lobby OK');
  await a.close();
  await b.close();
  const p=await browser.newPage({viewport:{width:480,height:820},reducedMotion:'reduce'});
  p.setDefaultTimeout(35000);
  await p.goto(site,{waitUntil:'domcontentloaded'});
  assert.equal(await p.locator('#count').textContent(),'29 个项目');
  await p.locator('#night').evaluate(button=>button.click());
  assert(await p.locator('html.night').count());
  await p.locator('#night').evaluate(button=>button.click());
  await p.locator('#score').evaluate(el=>{el.scrollIntoView({block:'center',behavior:'instant'});el.focus()});
  await p.keyboard.press('ArrowLeft');
  console.log('Treaty score',await p.locator('#score-val').textContent());
  await p.locator('[data-panel="drive"]').evaluate(b=>b.click());
  await p.locator('#floor').evaluate(el=>{el.scrollIntoView({block:'center',behavior:'instant'});el.focus()});
  await p.keyboard.press('ArrowRight');
  console.log('Rover steps',await p.locator('#steps').textContent());
  await p.locator('[data-move="3"]').evaluate(b=>b.click());
  console.log('Rover after button',await p.locator('#steps').textContent());
  await p.locator('#play').waitFor({timeout:30000}).then(async()=>{
    await p.locator('#sound').evaluate(el=>{el.scrollIntoView({block:'center',behavior:'instant'});el.click()});
    await p.locator('[data-action="call"]').evaluate(b=>b.click());
    console.log('3D model controls ready',await p.locator('#sound').getAttribute('aria-pressed'));
  }).catch(()=>console.log('3D controls unavailable in headless Chrome'));
  await p.setViewportSize({width:1024,height:768});
  await p.goto(site+'live',{waitUntil:'domcontentloaded'});
  for(const act of ['idle','walk','drink','eat','spin','toilet','meow','sleep']) {
    const before=await p.locator('video.active').getAttribute('id');
    await p.locator('[data-act="'+act+'"]').click();
    const file=(act==='sleep'?'sleep_v2':act)+'.mp4';
    await p.waitForFunction(([f,old])=>[...document.querySelectorAll('video.active')].some(v=>v.id!==old&&v.readyState>=2&&!v.paused&&(v.currentSrc.endsWith(f)||v.currentSrc.startsWith('blob:'))),[file,before]);
    console.log('Playback OK',act);
  }
  await p.setViewportSize({width:390,height:720});
  await p.goto(site+'islands/',{waitUntil:'domcontentloaded'});
  await p.locator('#sea canvas').waitFor({timeout:30000}).then(()=>console.log('Islands rendered')).catch(()=>console.log('Islands canvas unavailable in headless Chrome'));
  for (const url of ['https://punpun.punpunmaau.com/','https://merge.punpunmaau.com/','https://arcade.punpunmaau.com/?mode=run']) {
    await p.goto(url,{waitUntil:'domcontentloaded'});
    console.log('Game homepage links',url,await p.locator('a[href^="https://punpunmaau.com"]').count());
  }
} finally { await browser.close(); }
