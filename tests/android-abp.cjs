const {FiltersEngine,Request}=require('@ghostery/adblocker');const fs=require('fs'),assert=require('node:assert/strict');const e=FiltersEngine.parse(fs.readFileSync('dist/Lean-Android-ABP.txt','utf8'));const comic='https://comic.tibiu.net/',bili='https://www.bilibili.com/';
const hit=(url,sourceUrl,type='script')=>e.match(Request.fromRawDetails({url,sourceUrl,type})).match;
const domains=require('../rules/ads.json').filter(r=>r.condition.domainType==='thirdParty').flatMap(r=>r.condition.requestDomains);
let missed=domains.filter(d=>!hit(`https://sub.${d}/x.js`,bili));console.log('missed',missed.length,missed.slice(0,5));assert.equal(missed.length,0);
for(const [u,s,t,expected] of [[comic+'advert/chapter_smart.js?x=1',comic,'script',true],[comic+'chapter/123',comic,'script',false],['https://api.bilibili.com/x',bili,'xmlhttprequest',false],['https://i0.hdslb.com/a.jpg',bili,'image',false],['https://notdoubleclick.net/a',bili,'image',false],['https://sub.doubleclick.net/a',bili,'image',true],...['js.mbidadm.com','vitting.org','miserly-wrap.com'].map(d=>['https://'+d+'/a',comic,'sub_frame',true])]) {assert.equal(hit(u,s,t),expected,u)}console.log('9 controls passed');

