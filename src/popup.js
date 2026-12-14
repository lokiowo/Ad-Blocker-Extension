const $ = id => document.getElementById(id);
const toggle = $('switch');
$('version').textContent = 'v' + chrome.runtime.getManifest().version;
let busy = false, dirty = false, retry;
function setPaused(host, value) {
  return update({ type: 'SET_PAUSED', host, value });
}
function renderList(hosts) {
  $('exceptions').hidden = !hosts.length;
  $('summary').textContent = '已暂停的域名（' + hosts.length + '）';
  $('list').replaceChildren();
  for (const host of hosts) {
    const row = document.createElement('div');
    const remove = document.createElement('button');
    remove.textContent = '恢复';
    remove.onclick = () => setPaused(host, false);
    row.append(host, remove);
    $('list').append(row);
  }
}
async function network(tabId, since) {
  try {
    const result = await chrome.declarativeNetRequest.getMatchedRules({tabId, minTimeStamp:Math.floor(since)});
    const count = result.rulesMatchedInfo.filter(hit => hit.rule.rulesetId === 'ads').length;
    $('net').textContent = '网络阻断命中 ' + count + ' 次';
  } catch { $('net').textContent = '网络统计暂不可用'; }
}
function renderSite(page, enabled, tabId) {
  if (!page.host || (page.host !== 'localhost' && !page.host.includes('.'))) return;
  const host = page.pausedHost || page.host;
  $('site').hidden = false;
  $('pick').disabled = !enabled || !!page.pausedHost;
  $('pick').onclick = async () => {
    try {
      const ok = await chrome.tabs.sendMessage(tabId, {type:'PICK',host:page.host}, {frameId:0});
      if (ok) return window.close();
    } catch {}
    $('error').textContent = '请刷新网页后重试';
  };
  const items = page.selectors || [];
  $('manual').hidden = !items.length;
  $('total').textContent = '手动屏蔽（' + items.length + '）';
  $('items').replaceChildren();
  for (const selector of items) {
    const row = document.createElement('div'), undo = document.createElement('button');
    undo.textContent='撤销';
    undo.onclick=async () => {
      try {
        const result = await chrome.runtime.sendMessage({type:'ELEMENT',host:page.host,selector,remove:true});
        if (result.error) throw Error();
        await update();
      } catch { $('error').textContent = '撤销失败，请重试'; }
    };
    row.append(selector,undo); $('items').append(row);
  }
  $('host').textContent = host;
  $('pause').textContent = page.pausedHost ? '恢复此域名及子域' : '暂停此域名及子域';
  $('pause').disabled = !enabled && !page.pausedHost;
  $('pause').onclick = () => setPaused(host, !page.pausedHost);
  $('siteNote').textContent = (page.pausedHost ? '本站已暂停。' : '') + '更改后请刷新页面，网络规则才会完全生效。';
}
async function activeTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return tab.id;
}
async function update(request = { type: 'GET_STATE' }) {
  if (busy) { dirty = true; return; }
  busy = toggle.disabled = true;
  $('site').hidden = $('exceptions').hidden = true;
  $('retry').hidden = true;
  $('status').textContent = '正在同步…';
  $('net').textContent = '';
  $('count').textContent = '正在读取本页…';
  $('error').textContent = '';
  let result;
  try { result = await chrome.runtime.sendMessage(request); }
  catch { result = { error: '后台连接失败，请重试' }; }
  const { settings, error } = result ?? { error: '未收到后台响应' };
  if (error) {
    $('error').textContent = error;
    $('retry').hidden = false;
    retry = request;
  }
  if (settings) {
    renderList(settings.pausedHosts ?? []);
    toggle.checked = settings.enabled;
    $('status').textContent = settings.enabled ? '全局拦截已开启' : '全局拦截已关闭';
    try {
      const tabId = await activeTab();
      const page = await chrome.tabs.sendMessage(tabId, { type: 'GET_PAGE_STATUS', settings }, { frameId: 0 });
      if (!page?.ready || page.revision !== settings.revision) throw new Error();
      renderSite(page, settings.enabled, tabId);
      await network(tabId, page.since);
      $('count').textContent = `本页规则命中 ${page.count} 个元素`;
    } catch { $('count').textContent = '此页暂无法统计'; }
  } else {
    $('status').textContent = '全局状态未确认';
    $('count').textContent = '此页暂无法统计';
  }
  toggle.disabled = !settings;
  busy = false;
  if (dirty && !error) { dirty = false; void update(); }
}
toggle.onchange = () => update({ type: 'SET_GLOBAL', value: toggle.checked });
$('refresh').onclick = () => update();
$('retry').onclick = () => update(retry);
$('reload').onclick = async () => {
  try { await chrome.tabs.reload(await activeTab()); window.close(); }
  catch { $('error').textContent = '无法刷新此页，请手动刷新'; }
};
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && changes.settings) void update();
});
void update();
