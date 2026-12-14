// The worker serializes all global changes. A new worker always reads storage and DNR.
const dnr = chrome.declarativeNetRequest;
const store = chrome.storage.local;
const RULESET = 'ads';
let queue = Promise.resolve();

async function networkEnabled() {
  return (await dnr.getEnabledRulesets()).includes(RULESET);
}

async function ensureNetwork(enabled) {
  if (await networkEnabled() === enabled) return;
  await dnr.updateEnabledRulesets(enabled
    ? { enableRulesetIds: [RULESET] }
    : { disableRulesetIds: [RULESET] });
  if (await networkEnabled() !== enabled) throw new Error('规则集状态未生效');
}

const PAUSE_RULE = 800000;
async function ensureExceptions(hosts) {
  const actual = (await dnr.getDynamicRules()).find(rule => rule.id === PAUSE_RULE);
  const same = actual && actual.action.type === 'allowAllRequests' && actual.priority === 100 &&
    actual.condition.resourceTypes?.join() === 'main_frame' &&
    actual.condition.requestDomains?.slice().sort().join() === hosts.join();
  if (same || (!actual && !hosts.length)) return;
  await dnr.updateDynamicRules({
    removeRuleIds: [PAUSE_RULE],
    addRules: hosts.length ? [{ id: PAUSE_RULE, priority: 100, action: { type: 'allowAllRequests' },
      condition: { requestDomains: hosts, resourceTypes: ['main_frame'] } }] : []
  });
}

function validHost(host) {
  return typeof host === 'string' && host.length <= 253 &&
    (host === 'localhost' || host.includes('.')) && host.split('.').every(label =>
      /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label));
}

async function handle(message) {
  if (message.type === 'ELEMENT') {
    const { host, selector, remove } = message;
    const key = 'elements:' + host;
    if (!validHost(host) || typeof selector !== 'string' || !selector || selector.length > 512 ||
        /[{},;@]/.test(selector)) return {error:'无法保存此元素'};
    const current = (await store.get(key))[key] || [];
    const next = remove ? current.filter(item => item !== selector) : [...new Set([...current, selector])];
    if (next.length > 100) return {error:'本站已达 100 条，请先移除旧规则'};
    if (next.length) await store.set({[key]:next});
    else await store.remove(key);
    return {selectors:next};
  }
  const { settings, enabled = true } = await store.get(['settings', 'enabled']);
  const current = settings ?? { schema: 1, revision: 0, enabled: enabled !== false, pausedHosts: [] };
  if (current.schema !== 1 || typeof current.enabled !== 'boolean' || !Number.isSafeInteger(current.revision)) {
    return { error: '设置版本不兼容，请检查扩展版本' };
  }
  const desired = message.type === 'TOGGLE_GLOBAL' ? !current.enabled
    : message.type === 'SET_GLOBAL' ? message.value : current.enabled;
  const saved = current.pausedHosts ?? [];
  const hosts = new Set(saved);
  if (message.type === 'SET_PAUSED') {
    if (!validHost(message.host) || typeof message.value !== 'boolean') {
      return { settings: current, error: '此地址暂不支持单独暂停' };
    }
    if (message.value) hosts.add(message.host);
    else hosts.delete(message.host);
  }
  const pausedHosts = [...hosts].sort();
  const next = desired === current.enabled && pausedHosts.join() === saved.join() ? current
    : { ...current, enabled: desired, pausedHosts, revision: current.revision + 1 };
  let error = '网络规则更新失败，请重试';
  try {
    await ensureExceptions(pausedHosts);
    await ensureNetwork(desired);
    if (!settings || next !== current) {
      error = '设置保存失败，请重试';
      // Keep the legacy flag in the same atomic write for rollback to 0.2.
      await store.set({ settings: next, enabled: desired });
    }
    return { settings: next };
  } catch (cause) {
    console.warn(error, cause);
    try {
      await ensureExceptions(saved);
      await ensureNetwork(current.enabled);
      return { settings: current, error };
    } catch (rollbackError) {
      console.error(rollbackError);
      return { error: '网络与设置未同步，请重试' };
    }
  }
}

function enqueue(message) {
  queue = queue.then(() => handle(message)).catch(cause => {
    console.error(cause);
    return { error: '无法读取设置，请重试' };
  });
  return queue;
}

chrome.runtime.onMessage.addListener((message, sender, reply) => {
  if (sender.id !== chrome.runtime.id || !['GET_STATE', 'SET_GLOBAL', 'TOGGLE_GLOBAL', 'SET_PAUSED', 'ELEMENT'].includes(message?.type)) return;
  if (message.type === 'ELEMENT') {
    if (message.remove ? sender.url !== chrome.runtime.getURL('src/popup.html') :
      !sender.tab || sender.frameId !== 0 || new URL(sender.url).hostname !== message.host) return;
  }
  if (message.type === 'SET_PAUSED' && sender.url !== chrome.runtime.getURL('src/popup.html')) return;
  if (message.type === 'SET_GLOBAL' && typeof message.value !== 'boolean') return;
  enqueue(message).then(reply);
  return true;
});
const reconcile = () => enqueue({ type: 'GET_STATE' });
chrome.runtime.onInstalled.addListener(reconcile);
chrome.runtime.onStartup.addListener(reconcile);
// Covers worker wake-ups that are not browser startup or installation events.
void reconcile();
