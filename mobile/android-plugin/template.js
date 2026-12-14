// ==UserScript==
// @name         轻净网页过滤
// @namespace    local.lean.contentfilter
// @version      0.1.1
// @match        https://*/*
// @match        http://*/*
// @run-at       document-start
// @grant        none
// ==/UserScript==
(()=>{
 const host=location.hostname;
 const comic=host==='comic.tibiu.net';
 const bili=/(^|\.)bilibili\.com$/.test(host);
 const selectors=__SELECTORS__;
 const css=[...selectors.common,...(comic?selectors.comic:bili?[...selectors.bili,'[data-lean-promo]']:[])].map(s=>s+'{display:none!important}').join('');
 function install(){
   if(!document.documentElement)return false;
   if(!document.getElementById('lean-filter-style')){
     const style=document.createElement('style');style.id='lean-filter-style';style.textContent=css;
     (document.head||document.documentElement).appendChild(style);
   }
   return true;
 }
 if(!install()){
   const observer=new MutationObserver(()=>{if(install())observer.disconnect()});
   observer.observe(document,{childList:true});
 }
 if(bili && !CSS.supports('selector(:has(*))') && !window.__leanPromoWatch){
   window.__leanPromoWatch=true;
   const scan=()=>{
     for(const card of document.querySelectorAll('.video-page-card-small,.bili-video-card')){
       card.toggleAttribute('data-lean-promo',!!card.querySelector('a[href*="//cm.bilibili.com/"]'));
     }
   };
   let pending=false;
   new MutationObserver(()=>{
     if(!pending){pending=true;setTimeout(()=>{pending=false;scan()},20)}
   }).observe(document,{subtree:true,childList:true,attributes:true,attributeFilter:['href','class']});
   scan();
 }
 if(comic){
   const original=window.open;
   window.open=function(url,...args){
     try{if(/(^|\.)(js\.mbidadm\.com|vitting\.org|miserly-wrap\.com)$/i.test(new URL(url,location.href).hostname))return null;}catch{}
     return original.call(this,url,...args);
   };
 }
})();

