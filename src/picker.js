// Pick a single, previewed element in the top document. No page content leaves the browser.
function leanPick() {
  const host = document.createElement('div');
  host.id = 'lean-blocker-picker';
  host.style.cssText = 'all:initial;position:fixed;inset:0;z-index:2147483647;pointer-events:none';
  const shadow = host.attachShadow({mode:'open'});
  const style = document.createElement('style');
  style.textContent = `#box{position:fixed;background:#00bf8826;outline:3px solid #008861}
    aside{pointer-events:auto;position:fixed;top:16px;left:50%;transform:translateX(-50%);display:flex;align-items:center;gap:8px;
    width:max-content;max-width:90vw;padding:10px 14px;border-radius:12px;background:#153b34;color:white;font:14px/1.5 system-ui;box-shadow:0 4px 24px #0003}
    button{border:none;background:#ecfff7;color:#134639;border-radius:6px;padding:7px 12px;cursor:pointer;white-space:nowrap}
    button:disabled{opacity:.4}span{overflow-wrap:anywhere;max-width:45vw}`;
  const box = document.createElement('div'); box.id='box';
  const panel = document.createElement('aside');
  const label = document.createElement('span'); label.textContent='点击要隐藏的元素，Esc 退出';
  const save = document.createElement('button'); save.textContent='确认屏蔽'; save.disabled=true;
  const cancel = document.createElement('button'); cancel.textContent='取消';
  panel.append(label,save,cancel); shadow.append(style,box,panel); document.documentElement.append(host);
  const controller = new AbortController();
  const opts = {capture:true, signal:controller.signal};
  let selected, selector;
  function close() { controller.abort(); host.remove(); }
  function pathFor(el) {
    const parts=[];
    const simple = name => /^[a-zA-Z_][a-zA-Z0-9_-]{0,79}$/.test(name);
    for (let node=el; node && node!==document.body && node!==document.documentElement; node=node.parentElement) {
      const tag=node.localName;
      if (!simple(tag)) return '';
      if (simple(node.id) && document.querySelectorAll('#'+node.id).length===1) {
        parts.unshift('#'+node.id); return parts.join(' > ');
      }
      const classes=[...node.classList].filter(simple).slice(0,2).map(c=>'.'+c).join('');
      let part=tag+classes;
      if (classes && document.querySelectorAll([part,...parts].join(' > ')).length===1) return [part,...parts].join(' > ');
      const siblings=[...node.parentElement.children].filter(s=>s.localName===tag);
      if (siblings.length>1) part+=':nth-of-type('+(siblings.indexOf(node)+1)+')';
      parts.unshift(part);
    }
    return ['body',...parts].join(' > ');
  }
  function highlight(node) {
    const r=node.getBoundingClientRect();
    Object.assign(box.style,{left:r.left+'px',top:r.top+'px',width:r.width+'px',height:r.height+'px'});
  }
  function eligible(el) {return el instanceof Element && el!==host && el!==document.body && el!==document.documentElement && el.id!=='lean-blocker-ball'}
  window.addEventListener('pointermove',e=>{if(!selected && eligible(e.target))highlight(e.target)},opts);
  for (const type of ['pointerdown','pointerup','mousedown','mouseup','click','auxclick']) {
    window.addEventListener(type,e=>{
      if (e.target===host) return;
      e.preventDefault(); e.stopImmediatePropagation();
      if (type!=='click'||!eligible(e.target)||!e.isTrusted) return;
      selected=e.target; highlight(selected); selector=pathFor(selected);
      save.disabled=!selector || selector.length>512 || document.querySelectorAll(selector).length!==1 || !selected.matches(selector);
      label.textContent=save.disabled?'无法唯一定位，请重选':'仅在此域名隐藏 '+selector;
    },opts);
  }
  for (const type of ['scroll','resize']) window.addEventListener(type,()=>{if(selected)highlight(selected)},opts);
  window.addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();close()}},opts);
  cancel.onclick=close;
  save.onclick=async e=>{
    if (!e.isTrusted || !selected?.isConnected || !selected.matches(selector) || document.querySelectorAll(selector).length!==1) {
      label.textContent='页面已变化，请重新点选'; return;
    }
    save.disabled=true;
    try {
      const result=await chrome.runtime.sendMessage({type:'ELEMENT',host:location.hostname,selector});
      if (!result?.error) return close();
      label.textContent=result.error;
    } catch { label.textContent='保存失败，请刷新重试'; }
    save.disabled=false;
  };
  return close;
}
