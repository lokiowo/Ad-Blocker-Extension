const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const read = file => fs.readFileSync(file, 'utf8');
function worker(data = {}, network = true) {
  let listener;
  const faults = {};
  const noop = { addListener() {} };
  const chrome = {
    runtime: { id: 'test', onStartup: noop, onInstalled: noop,
      onMessage: { addListener(fn) { listener = fn; } } },
    storage: { local: {
      async get() { return structuredClone(data); },
      async set(next) { if (faults.write) throw Error(); Object.assign(data, next); }
    } },
    declarativeNetRequest: {
      async getDynamicRules() { return []; },
      async getEnabledRulesets() { return network ? ['ads'] : []; },
      async updateEnabledRulesets(options) {
        const value = !!options.enableRulesetIds;
        if (faults.network || (faults.rollback && value)) throw Error();
        network = value;
      }
    }
  };
  vm.runInNewContext(read('src/background.js'), { chrome, console: { error() {}, warn() {} } });
  const request = (type = 'GET_STATE', value) => new Promise(resolve => listener({ type, value }, { id: 'test' }, resolve));
  return { data, request, faults, network: () => network };
}
test('upgrade preserves disabled preference, position and legacy count', async () => {
  const w = worker({ enabled: false, hidden: 17, ballPos: { right: 72 } });
  assert.equal((await w.request()).settings.enabled, false);
  assert.equal(w.network(), false);
  assert.equal(w.data.hidden, 17);
  assert.equal(w.data.ballPos.right, 72);
  assert.equal(w.data.settings.schema, 1);
});
test('worker restart reconciles an inconsistent ruleset', async () => {
  const w = worker();
  await w.request('SET_GLOBAL', false);
  const restarted = worker(w.data, true);
  await restarted.request();
  assert.equal(restarted.network(), false);
});
test('concurrent toggles serialize and explicit SET is idempotent', async () => {
  const w = worker();
  await Promise.all(Array.from({length: 21}, () => w.request('TOGGLE_GLOBAL')));
  await w.request('SET_GLOBAL', false);
  assert.equal(w.data.settings.revision, 21);
  assert.equal(w.network(), false);
});
test('DNR failure does not commit and a retry succeeds', async () => {
  const w = worker(); await w.request(); w.faults.network = true;
  assert.match((await w.request('TOGGLE_GLOBAL')).error, /网络规则/);
  assert.equal(w.data.settings.enabled, true);
  w.faults.network = false;
  assert.equal((await w.request('TOGGLE_GLOBAL')).settings.enabled, false);
});
test('failed storage write rolls back DNR and exposes rollback failure', async () => {
  const w = worker(); await w.request(); w.faults.write = true;
  assert.match((await w.request('TOGGLE_GLOBAL')).error, /保存/);
  assert.equal(w.network(), true);
  w.faults.rollback = true;
  assert.match((await w.request('TOGGLE_GLOBAL')).error, /未同步/);
  w.faults.rollback = false;
  await w.request();
  assert.equal(w.network(), true);
});
test('page count and CSS selectors match, no test rule in release', () => {
  const selector = read('src/content.js').match(/const SELECTOR = '([^']+)'/)[1];
  assert.ok(read('src/hide.css').includes(`:is(${selector})`));
  const site = read('src/content.js').match(/const SITE_SELECTOR = '([^']+)'/)[1];
  assert.ok(read('src/hide.css').includes(`[data-lean-blocker-tibiu] :is(${site})`));
  const rules = JSON.parse(read('rules/ads.json'));
  assert.equal(new Set(rules.map(r => r.id)).size, rules.length);
  assert.ok(rules.every(r => r.id !== 9001 && !JSON.stringify(r).includes('127.0.0.1')));
});
const site = vm.runInNewContext(read('src/site.js') + '\nleanPausedHost');
test('pause matches exact host and subdomains but not suffix collisions', () => {
  const settings = {pausedHosts: ['example.org']};
  assert.equal(site(settings, 'blog.example.org'), 'example.org');
  assert.equal(site(settings, 'example.org'), 'example.org');
  assert.equal(site(settings, 'otherexample.org'), '');
  assert.equal(site(settings, 'example.org.test'), '');
});
test('generated rules are third-party only, bounded and reproducible from the report', () => {
  const rules = JSON.parse(read('rules/ads.json')).filter(rule => rule.id >= 1000);
  const hosts = rules.flatMap(rule => rule.condition.requestDomains);
  assert.equal(new Set(hosts).size, JSON.parse(read('sources/report.json')).domains);
  for (const {condition} of rules) {
    assert.equal(condition.domainType, 'thirdParty');
    assert.ok(!condition.resourceTypes.includes('main_frame'));
    assert.ok(condition.requestDomains.length <= 500);
  }
});
