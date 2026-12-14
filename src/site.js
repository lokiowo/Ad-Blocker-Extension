// Shared by the isolated-world content scripts. Never match a similar suffix without a dot.
function leanPausedHost(settings, host = location.hostname) {
  return settings.pausedHosts?.find(name => host === name || host.endsWith('.' + name)) || '';
}
