// Uses Playwright's persistent Chromium extension fixture pattern. Only test a temporary copy.
const { chromium } = require('playwright');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const hits = [];
const server = http.createServer((req, res) => {
  hits.push(req.url);
  res.setHeader('Cache-Control', 'no-store');
  if (req.url.startsWith('/img/')) {
    res.setHeader('Content-Type', 'image/svg+xml');
    return res.end('<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"/>');
  }
  res.setHeader('Content-Type', 'text/html');
  res.end('<!doctype html><body><div class="ad-banner" data-ad-slot="x">ad</div><main>safe</main><div id="promo" style="margin-top:150px">test promo</div></body>');
});
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lean-e2e-'));
const ext = path.join(dir, 'extension');
const profile = path.join(dir, 'profile');
let context;
async function launch() {
  const executablePath = process.env.BROWSER_PATH;
  context = await chromium.launchPersistentContext(profile, {
    ...(executablePath ? {executablePath} : {channel:'chromium'}),
    ignoreDefaultArgs: ['--disable-extensions'],
    headless: true, viewport: {width: 960,height: 640},
    args: executablePath && /chrome\.exe$/i.test(executablePath) ? ['--enable-unsafe-extension-debugging'] : [`--disable-extensions-except=${ext}`, `--load-extension=${ext}`]
  });
  context.setDefaultTimeout(5000);
  if (executablePath && /[\\/]chrome\.exe$/i.test(executablePath) && !context.serviceWorkers().length) {
    const session = await context.browser().newBrowserCDPSession();
    const {id} = await session.send('Extensions.loadUnpacked', {path: ext});
    const bootstrap = await context.newPage();
    await bootstrap.goto(`chrome-extension://${id}/src/popup.html`);
    await bootstrap.waitForFunction(() => !document.querySelector('#switch').disabled);
    await bootstrap.close();
  }
  const worker = context.serviceWorkers()[0] || await context.waitForEvent('serviceworker');
  assert.match(worker.url(), /\/src\/worker.js$/);
  return worker;
}
async function run() {
  server.listen(0,'127.0.0.1'); await once(server,'listening');
  const url = `http://127.0.0.1:${server.address().port}`;
  for (const name of ['manifest.json','src','rules']) fs.cpSync(name,path.join(ext,name),{recursive:true});
  const rulesPath = path.join(ext,'rules/ads.json');
  const rules = JSON.parse(fs.readFileSync(rulesPath));
  rules.push({id:9001,priority:1,action:{type:'block'},condition:{urlFilter:`|${url}/img/ad`,resourceTypes:['image']}});
  fs.writeFileSync(rulesPath,JSON.stringify(rules));
  const worker = await launch();
  // Unpacked extensions can check real production rules without contacting the ad providers.
  const matches = await worker.evaluate(async () => {
    const site = 'https://comic.tibiu.net';
    async function match(url, initiator = site) {
      const { matchedRules } = await chrome.declarativeNetRequest.testMatchOutcome({ url, initiator, type: 'script' });
      return matchedRules.map(rule => rule.ruleId);
    }
    return Promise.all([
      match(`${site}/advert/chapter_smart.js?v=123`), match(`${site}/advert/chapter_smart.js`),
      match(`${site}/template/wap/TIBIU/js/reader/comic.js`),
      ...['js.mbidadm.com','vitting.org','miserly-wrap.com'].map(host => match(`https://${host}/script.js`)),
      match('https://vitting.org/script.js', 'https://example.org')
    ]);
  });
  assert.deepEqual(matches.slice(0,3), [[3],[3],[]]);
  assert.ok(matches.slice(3,6).every(ids => ids.length > 0));
  assert.ok(matches[6].some(id => id >= 1000));
  console.log('PASS chapter ad loader, all three providers, reader and scope');
  const general = await worker.evaluate(async () => {
    async function check(url, type='script', initiator='https://example.org') {
      const result = await chrome.declarativeNetRequest.testMatchOutcome({url, type, initiator});
      return result.matchedRules.length > 0;
    }
    return Promise.all([check('https://cdn.popads.net/x'),check('https://popads.net/', 'main_frame'),
      check('https://cdn.popads.net/x','script','https://popads.net'),check('https://safe-popads.net/x'),
      check('https://adnxs.com/test.js'),check('https://adform.net/banner.gif','image')]);
  });
  assert.deepEqual(general,[true,false,false,false,false,true]);
  const popup = await context.newPage();
  await popup.goto(new URL('../src/popup.html', worker.url()).href);
  await popup.waitForFunction(() => document.querySelector('#count').textContent.includes('暂无法统计'));
  const a = await context.newPage(), b = await context.newPage();
  await Promise.all([a.goto(url),b.goto(url)]);
  await a.bringToFront();
  const ball = a.locator('#lean-blocker-ball button');
  const state = async enabled => {
    for (const p of [a,b]) {
      await p.waitForFunction(value => document.querySelector('#lean-blocker-ball')?.shadowRoot.querySelector('button').getAttribute('aria-pressed') === String(value) && (getComputedStyle(document.querySelector('.ad-banner')).display === 'none') === value, enabled);
      assert.equal(await p.locator('#lean-blocker-ball').count(),1);
    }
    assert.equal(await worker.evaluate(async () => (await chrome.declarativeNetRequest.getEnabledRulesets()).includes('ads')),enabled);
  };
  async function count(n) {
    await popup.waitForFunction(() => !document.querySelector('#switch').disabled);
    await popup.evaluate(() => document.querySelector('#refresh').click());
    await popup.waitForFunction(n => document.querySelector('#count').textContent === `本页规则命中 ${n} 个元素` && !document.querySelector('#switch').disabled,n);
  }
  async function images(enabled) {
    const paths = [`/img/ad?${enabled}`, `/img/ok?${enabled}`];
    const loaded = await a.evaluate(paths => Promise.all(paths.map(src => new Promise(resolve => {
      const img = new Image();img.onload=()=>resolve(true);img.onerror=()=>resolve(false);img.src=src;
    }))), paths);
    assert.deepEqual(loaded,[!enabled,true]);
    assert.deepEqual(paths.map(p=>hits.includes(p)),[!enabled,true]);
  }
  await state(true); await count(1); await images(true);
  await count(1);
  assert.match(await popup.locator('#net').textContent(), /命中 [1-9]\d* 次/);
  const startPick = async () => {
    const ok = await popup.evaluate(async () => {
      const [tab] = await chrome.tabs.query({active:true,currentWindow:true});
      return chrome.tabs.sendMessage(tab.id,{type:'PICK',host:'127.0.0.1'},{frameId:0});
    });
    assert.equal(ok,true);
  };
  await startPick(); await a.keyboard.press('Escape');
  assert.equal(await a.locator('#lean-blocker-picker').count(),0);
  await startPick(); await a.locator('#promo').click();
  await a.getByText('确认屏蔽').click();
  await a.locator('#promo').waitFor({state:'hidden'});
  await b.locator('#promo').waitFor({state:'hidden'});
  await a.reload(); await count(2);
  await popup.evaluate(()=>document.querySelector('#items button').click());
  await a.locator('#promo').waitFor({state:'visible'}); await count(1);
  console.log('PASS network count, picker, Escape, sync, reload and undo');
  async function pause(value) {
    await popup.waitForFunction(() => !document.querySelector('#switch').disabled && !document.querySelector('#site').hidden);
    await popup.evaluate(() => document.querySelector('#pause').click());
    await popup.waitForFunction(expected => !document.querySelector('#switch').disabled &&
      document.querySelector('#pause').textContent.startsWith(expected), value ? '恢复' : '暂停');
  }
  await pause(true); await count(0);
  await a.reload(); await images(false);
  assert.ok(await b.locator('.ad-banner').isVisible());
  await pause(false); await a.reload(); await state(true); await count(1);
  hits.length = 0; await images(true);
  console.log('PASS site pause and resume, CSS and real HTTP requests');
  const bili = await context.newPage();
  await bili.route('https://www.bilibili.com/video/fixture', route => route.fulfill({contentType:'text/html',body:'<!doctype html><main>player</main><aside class="right-container"><header>弹幕列表</header><div class="video-page-card-small">广告创意分析 立即下载</div><footer>视频选集</footer></aside>'}));
  await bili.goto('https://www.bilibili.com/video/fixture'); await bili.bringToFront();
  await bili.evaluate(()=>document.querySelector('header').insertAdjacentHTML('afterend','<div id="slide_ad" class="slide-ad-exp">广告 立即下载</div><div class="video-page-card-small" id="sponsor"><a href="https://cm.bilibili.com/cm/">广告</a></div>'));
  await count(2);
  for(const name of ['#slide_ad','#sponsor'])assert.ok(!await bili.locator(name).isVisible());
  for(const name of ['main','header','footer','.video-page-card-small:not(#sponsor)'])assert.ok(await bili.locator(name).isVisible());
  await pause(true); await count(0); assert.ok(await bili.locator('#slide_ad').isVisible());
  await pause(false); await count(2); await bili.close(); await a.bringToFront();
  console.log('PASS Bilibili dynamic ad slot, promotion link, playlist, normal cards and pause');
  const fixture = await context.newPage();
  await fixture.route('https://comic.tibiu.net/fixture', route => route.fulfill({
    contentType: 'text/html', body: '<!doctype html><main id="maincomiccontainer">reader</main><div class="tibiu-smart-ad" data-tibiu-smart-ad="0">ad</div>'
  }));
  await fixture.goto('https://comic.tibiu.net/fixture');
  await fixture.bringToFront();
  await fixture.locator('.tibiu-smart-ad').waitFor({state:'hidden'});
  assert.ok(await fixture.locator('main').isVisible()); await count(1);
  await fixture.locator('#lean-blocker-ball button').click();
  await fixture.locator('.tibiu-smart-ad').waitFor({state:'visible'}); await count(0);
  await fixture.locator('#lean-blocker-ball button').click(); await state(true);
  await count(1); await pause(true); await count(0);
  const scopes = await worker.evaluate(async () => Promise.all(['comic.tibiu.net','cdn.comic.tibiu.net','othercomic.tibiu.net','tibiu.net'].map(async host => {
    const r = await chrome.declarativeNetRequest.testMatchOutcome({type:'main_frame', url:'https://' + host + '/'});
    return r.matchedRules.some(rule => rule.ruleId === 800000);
  })));
  assert.deepEqual(scopes,[true,true,false,false]);
  assert.ok(await fixture.locator('.tibiu-smart-ad').isVisible());
  await fixture.close(); await a.bringToFront(); await count(1);
  assert.equal(await a.locator('.ad-banner').isVisible(),false);
  await a.evaluate(() => {for(let n=0;n<100;n++)document.body.append(document.createElement('span'))});
  await count(1);
  await a.evaluate(() => document.querySelector('main').id='top-ad');
  assert.equal(await a.locator('main').isVisible(),false); await count(2);
  await a.evaluate(() => document.querySelector('main').remove()); await count(1);
  hits.length = 0;
  await ball.click(); await state(false); await count(0); await images(false);
  console.log('PASS popup, dynamic DOM, tab sync, real network on/off');
  await ball.click({button:'right'}); await state(false);
  await ball.press('Enter'); await state(true);
  const box = await ball.boundingBox();
  await a.mouse.move(box.x + 18,box.y + 18); await a.mouse.down();
  await a.mouse.move(80,90,{steps:6}); await a.mouse.up(); await state(true);
  await b.waitForFunction(() => document.querySelector('#lean-blocker-ball').getBoundingClientRect().left < 100);
  await a.setViewportSize({width:320,height:250});
  await a.waitForFunction(() => document.querySelector('#lean-blocker-ball').getBoundingClientRect().left >= 0);
  assert.ok((await ball.boundingBox()).y>=0);
  await popup.waitForFunction(() => !document.querySelector('#switch').disabled);
  await popup.evaluate(() => document.querySelector('#switch').click()); await state(false);
  await count(0);
  console.log('PASS keyboard, right click, drag, resize and popup toggle');
  await context.close();
  const restarted = await launch();
  const tab = await context.newPage(); await tab.goto(url);
  await tab.waitForFunction(() => document.querySelector('#lean-blocker-ball')?.shadowRoot.querySelector('button').getAttribute('aria-pressed') === 'false');
  assert.equal(await tab.locator('.ad-banner').isVisible(),true);
  assert.equal(await restarted.evaluate(async () => (await chrome.declarativeNetRequest.getEnabledRulesets()).includes('ads')),false);
  const saved = await restarted.evaluate(async () => (await chrome.storage.local.get('settings')).settings.pausedHosts);
  assert.deepEqual(saved, ['comic.tibiu.net']);
  const panel = await context.newPage(); await panel.goto(new URL('../src/popup.html', restarted.url()).href);
  await panel.locator('#summary').click(); await panel.locator('#list button').click();
  await panel.waitForFunction(async () => !(await chrome.declarativeNetRequest.getDynamicRules()).length);
  console.log('PASS site scope, restart, exception list and removal');
}
run().catch(err => {console.error(err);process.exitCode=1}).finally(async()=>{
  await context?.close(); server.close();
  fs.rmSync(dir,{recursive:true,force:true,maxRetries:5,retryDelay:250});
});




