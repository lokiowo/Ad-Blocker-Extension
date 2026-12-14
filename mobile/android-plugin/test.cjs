const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs');
const read=name=>fs.readFileSync(require('path').join(__dirname,'../../dist/Lean-Android-'+name),'utf8');
(async()=>{
 const browser=await chromium.launch({channel:'msedge'});
 try{
 const rules=read('ABP.txt');assert.equal(rules.split('\n').filter(x=>x.includes('^$third-party,')).length,52496);
 const js=fs.readFileSync(require('path').join(__dirname,'../../dist/Lean-Android.user.js'),'utf8');
 for(const manual of [false,true]){
 const p=await browser.newPage({isMobile:true,viewport:{width:390,height:850}});
 if(!manual)await p.addInitScript({content:js});
 await p.route('**/*',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><body><div class="video-page-card-small">normal</div><div id="chapterSmartAdSlot">ad</div>'}));
 for(const host of ['www.bilibili.com','comic.tibiu.net','example.org']){
 await p.goto('https://'+host);
 if(manual)await p.evaluate(url=>{location.href=url},read('bookmark.txt'));
 await p.waitForSelector('#lean-filter-style',{state:'attached',timeout:3000});
 await p.evaluate(()=>document.body.insertAdjacentHTML('beforeend','<div id="slide_ad">ad</div><div class="ad-banner">ad</div>'));
 assert.equal(await p.locator('#slide_ad').isVisible(),host!=='www.bilibili.com');
 assert.equal(await p.locator('#chapterSmartAdSlot').isVisible(),host!=='comic.tibiu.net');
 assert(await p.locator('.video-page-card-small').isVisible());assert(!await p.locator('.ad-banner').isVisible());
 if(host==='comic.tibiu.net')assert(await p.evaluate(()=>window.open('https://a.vitting.org/')===null));
 console.log(manual?'bookmark':'script',host,'OK');
 }
 await p.close();
 }
 }finally{await browser.close()}
})();
