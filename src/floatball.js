(() => {
  const id = 'lean-blocker-ball';
  if (!document.documentElement || document.getElementById(id)) return;
  const host = document.createElement('div');
  host.id = id;
  host.style.cssText = 'all:initial;position:fixed;display:block;z-index:2147483647;right:16px;bottom:120px';
  const shadow = host.attachShadow({ mode: 'open' });
  const style = document.createElement('style');
  style.textContent = `
    button {display:grid;place-items:center;box-sizing:border-box;width:36px;height:36px;
      border-radius:50%;background:#fff;border:1px solid #0f172a25;box-shadow:0 1px 5px #0f172a25;
      touch-action:none;cursor:pointer;opacity:.55;transition:opacity .14s}
    button::before {content:'';width:9px;height:9px;border-radius:50%;background:#929ba6}
    button[aria-pressed=true] {opacity:.92}
    button[aria-pressed=true]::before {background:#09bf72;box-shadow:0 0 0 3px #0fdc782e}
    button.paused::before {background:#64748b;box-shadow:0 0 0 3px #64748b30}
    button[aria-busy=true]::before, button.error::before {background:#e48d14;box-shadow:none}
    button:hover,button:focus-visible {opacity:1}
    button:focus-visible {outline:2px solid #1980c4;outline-offset:2px}
    @media(prefers-color-scheme:dark){button{background:#1f2226;border-color:#ffffff30}}`;
  const ball = document.createElement('button');
  ball.type = 'button';
  ball.className = 'ball';
  ball.setAttribute('aria-label', '全局广告拦截');
  shadow.append(style, ball);
  document.documentElement.append(host);

  let revision = -1, drag, suppressClick = false, pending = 0;
  let position = { right: 16, bottom: 120 };
  function paint(state) {
    if (!state || state.revision < revision) return;
    revision = state.revision;
    ball.classList.remove('error');
    ball.setAttribute('aria-pressed', String(state.enabled));
    const paused = state.enabled && !!leanPausedHost(state);
    ball.classList.toggle('paused', paused);
    ball.title = paused ? '本站已暂停，可在扩展弹窗恢复。点击将关闭全局拦截' : state.enabled ? '全局拦截中，点击停止' : '全局已停止，点击开启';
  }
  function warn(text) {
    ball.classList.add('error');
    ball.title = text;
  }
  function place(pos) {
    const { width, height } = host.getBoundingClientRect();
    const clamp = (n, max) => Math.max(0, Math.min(Math.max(4, n), Math.max(0, max - 4)));
    host.style.right = clamp(pos.right, innerWidth - width) + 'px';
    host.style.bottom = clamp(pos.bottom, innerHeight - height) + 'px';
  }
  function restore(pos) {
    if (Number.isFinite(pos?.right) && Number.isFinite(pos?.bottom)) position = pos;
    if (!drag) place(position);
  }
  window.addEventListener('resize', () => { if (!drag) place(position); });
  ball.addEventListener('pointerdown', e => {
    if (!e.isTrusted || !e.isPrimary || e.button !== 0 || drag) return;
    const rect = host.getBoundingClientRect();
    suppressClick = false;
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY,
      right: innerWidth - rect.right, bottom: innerHeight - rect.bottom };
    ball.setPointerCapture(e.pointerId);
  });
  ball.addEventListener('pointermove', e => {
    if (e.pointerId !== drag?.id) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (Math.max(Math.abs(dx), Math.abs(dy)) > 3) suppressClick = true;
    if (suppressClick) place({ right: drag.right - dx, bottom: drag.bottom - dy });
  });
  ball.addEventListener('pointerup', async e => {
    if (e.pointerId !== drag?.id) return;
    drag = null;
    if (!suppressClick) return;
    const rect = host.getBoundingClientRect();
    position = { right: Math.round(innerWidth - rect.right), bottom: Math.round(innerHeight - rect.bottom) };
    try { await chrome.storage.local.set({ ballPos: position }); }
    catch { warn('位置保存失败，请刷新页面'); }
  });
  function cancel(e) {
    if (e.pointerId !== drag?.id) return;
    drag = null;
    suppressClick = true;
    place(position);
  }
  ball.addEventListener('pointercancel', cancel);
  ball.addEventListener('lostpointercapture', cancel);
  ball.addEventListener('click', async e => {
    if (!e.isTrusted || (e.detail > 0 && suppressClick)) return;
    pending++;
    ball.setAttribute('aria-busy', 'true');
    try {
      const result = await chrome.runtime.sendMessage({ type: 'TOGGLE_GLOBAL' });
      paint(result.settings);
      if (result.error) warn(result.error);
    } catch { warn('连接已断开，请刷新页面'); }
    finally { ball.setAttribute('aria-busy', String(--pending > 0)); }
  });
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local') return;
    if (changes.settings) paint(changes.settings.newValue);
    if (changes.ballPos) restore(changes.ballPos.newValue);
  });
  async function init() {
    try {
      const { settings, ballPos, enabled } = await chrome.storage.local.get(['settings', 'ballPos', 'enabled']);
      restore(ballPos);
      paint(settings ?? { enabled: enabled !== false, revision: -1 });
    } catch { warn('读取设置失败，请刷新页面'); }
  }
  window.addEventListener('pageshow', e => { if (e.persisted) void init(); });
  void init();
})();
