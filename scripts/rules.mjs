import fs from 'node:fs';
import { createHash } from 'node:crypto';
const read = file => fs.readFileSync(file, 'utf8').replaceAll('\r\n','\n');
const inputs = {};
function lines(name) {
  const text = read(`sources/easylist_${name}.txt`);
  inputs[name] = createHash('sha256').update(text).digest('hex');
  return text.split('\n').filter(line => line && !line.startsWith('!'));
}
const local = JSON.parse(read('sources/local.json'));
const china = lines('china');
const cnServers = china.filter(line => /^\|\|[a-z0-9.-]+\^(?:\$third-party)?$/.test(line));
const servers = [...lines('adservers'), ...cnServers];
const exceptions = [...lines('allowlist'), ...china.filter(line => line.startsWith('@@'))];
// Omit an entire target family if a named exception could narrow its network rules.
const protectedNames = new Set();
const ignoreParents = new Set();
function suffixes(name) {
  const parts = name.split('.');
  return parts.slice(0,-1).map((_, i) => parts.slice(i).join('.'));
}
for (const entry of exceptions) {
  const name = entry.match(/^@@\|\|([a-z0-9.-]+)/i)?.[1].toLowerCase();
  if (!name) continue;
  protectedNames.add(name);
  for (const suffix of suffixes(name)) ignoreParents.add(suffix);
}
const candidates = new Set();
let unsupported = 0, omitted = 0;
for (const line of servers) {
  const match = line.match(/^\|\|((?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63})\^(?:\$third-party)?$/);
  if (!match) { unsupported++; continue; }
  const host = match[1];
  if (ignoreParents.has(host) || suffixes(host).some(key => protectedNames.has(key)) ||
      ['doubleclick.net','googlesyndication.com'].includes(host)) { omitted++; continue; }
  candidates.add(host);
}
const domains = [...candidates].filter(host => !suffixes(host).slice(1).some(parent => candidates.has(parent))).sort();
if (domains.length < 10000 || !exceptions.length) throw Error('Incomplete EasyList snapshot');
const rules = [...local];
for (let offset = 0; offset < domains.length; offset += 500) {
  rules.push({id: 1000 + offset / 500, priority: 1, action: {type:'block'}, condition: {
    requestDomains: domains.slice(offset, offset + 500), domainType: 'thirdParty',
    resourceTypes: ['script','sub_frame','image','xmlhttprequest','ping','media','stylesheet','font']
  }});
}
if (rules.length > 30000 || new Set(rules.map(r => r.id)).size !== rules.length) throw Error('Invalid ruleset');
const cnHosts = new Set(cnServers.map(line => line.slice(2).split('^')[0]));
const report = { inputs, chinaLines: china.length, chinaDomainCandidates: cnServers.length,
  chinaDomainsRetained: domains.filter(host => cnHosts.has(host)).length, sourceRules: servers.length, exceptionLines: exceptions.length, unsupported, omitted,
  redundant: servers.length - domains.length - unsupported - omitted, domains: domains.length,
  localRules: local.length, totalRules: rules.length };
fs.writeFileSync('rules/ads.json', '[\n' + rules.map(rule => JSON.stringify(rule)).join(',\n') + '\n]\n');
fs.writeFileSync('sources/report.json', JSON.stringify(report,null,2)+'\n');
console.log(report);
