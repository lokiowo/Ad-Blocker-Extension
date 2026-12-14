(() => {
  const SELECTOR = '[data-ad-slot], .ad-banner, #top-ad, ins.adsbygoogle, [data-ad-client^="ca-pub-"], [id^="div-gpt-ad-"], iframe[id^="google_ads_iframe_"], .ad-container[data-ad-unit], [data-advertisement-id]';
  const SITE_SELECTOR = '#chapterSmartAdSlot, .tibiu-smart-ad, [data-tibiu-smart-ad], [data-tibiu-ad-host]';
  const tibiu = location.hostname === 'comic.tibiu.net';
  const BILI_SELECTOR = '#slide_ad, .slide-ad-exp, .video-page-game-card-small, .adcard-content, .ad-report, .bili-dyn-ads, .video-page-card-small:has(a[href*="//cm.bilibili.com/"]), .bili-video-card:has(a[href*="//cm.bilibili.com/"])';
  const bili = /(^|\.)bilibili\.com$/.test(location.hostname);
  const pageSelector = [SELECTOR, tibiu && SITE_SELECTOR, bili && BILI_SELECTOR].filter(Boolean).join(', ');
  const MARK = 'data-lean-blocker-active';
  const key = 'elements:' + location.hostname;
  let settings, selectors = [], cancelPicker;
  const sheet = new CSSStyleSheet();
  function syncElements(list) {
    selectors = list ?? [];
    sheet.replaceSync(selectors.map(s => ':root[' + MARK + '="1"] ' + s + ' {display:none!important}').join('\n'));
    if (selectors.length && !document.adoptedStyleSheets.includes(sheet)) {
      document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
    }
  }
  function apply(next) {
    if (!next || next.revision < settings?.revision) return;
    settings = next;
    const root = document.documentElement;
    if (!root) return;
    const active = settings.enabled && !leanPausedHost(settings);
    if (!active) cancelPicker?.();
    if (bili) root.toggleAttribute('data-lean-blocker-bili', active);
    if (tibiu) root.toggleAttribute('data-lean-blocker-tibiu', active);
    if (active) root.setAttribute(MARK, '1');
    else root.removeAttribute(MARK);
  }

  // Only root replacement matters. CSS automatically follows subtree changes.
  new MutationObserver(() => apply(settings)).observe(document, { childList: true });
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && changes[key]) syncElements(changes[key].newValue);
    if (area === 'local' && changes.settings) apply(changes.settings.newValue);
  });
  async function load() {
    try {
      const { settings, enabled, [key]: list } = await chrome.storage.local.get(['settings', 'enabled',key]);
      syncElements(list);
      apply(settings ?? { enabled: enabled !== false, revision: -1 });
    } catch (error) { console.warn('Lean Blocker 无法读取页面设置', error); }
  }
  void load();
  window.addEventListener('pageshow', event => { if (event.persisted) void load(); });
  chrome.runtime.onMessage.addListener((request, sender, reply) => {
    if (sender.id !== chrome.runtime.id) return;
    if (request?.type === 'PICK') {
      if (request.host !== location.hostname || !settings?.enabled || leanPausedHost(settings)) return reply(false);
      cancelPicker?.();
      cancelPicker = leanPick();
      reply(true);
      return;
    }
    if (request?.type !== 'GET_PAGE_STATUS') return;
    if (request.settings) apply(request.settings);
    if (!settings || !document.documentElement) return reply({ ready: false });
    const pausedHost = leanPausedHost(settings);
    const host = ['http:', 'https:'].includes(location.protocol) ? location.hostname : '';
    reply({ ready: true, revision: settings.revision, enabled: settings.enabled, host, pausedHost, selectors, since: performance.timeOrigin,
      count: settings.enabled && !pausedHost ? document.querySelectorAll([pageSelector,...selectors].join(",")).length : 0 });
  });
})();
