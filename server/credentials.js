import path from 'node:path';
import { readFileSync, realpathSync, statSync } from 'node:fs';
import { parseEnv } from 'node:util';

const names = ['RIOT_API_KEY', 'RIOT_API_KEY_TFT', 'RIOT_API_KEY_DEV'];

export function credentialStore(root, env = process.env, now = Date.now) {
  function localSettings() {
    if (env.NODE_ENV === 'production') return {};
    try { return parseEnv(readFileSync(path.join(root, '.env'), 'utf8')); }
    catch { return {}; }
  }
  const initial = localSettings();
  const local = new Set(names.filter(name => initial[name] !== undefined &&
    (env[name] === undefined || env[name] === initial[name])));
  let snapshot;
  let expires = 0;
  function read() {
    if (now() < expires) return snapshot;
    const settings = localSettings();
    snapshot = names.map(name => {
      const file = env[name + '_FILE'];
      if (!file) return (local.has(name) ? settings[name] : env[name] ?? settings[name])?.trim();
      try {
        if (!path.isAbsolute(file)) return null;
        const resolved = realpathSync(file);
        const relative = path.relative(realpathSync(root), resolved);
        if (!(relative.startsWith('..' + path.sep) || path.isAbsolute(relative))) return null;
        const stat = statSync(resolved);
        if (!stat.isFile() || stat.size > 4096) return null;
        return readFileSync(resolved, 'utf8').trim() || null;
      } catch { return null; }
    });
    expires = now() + 2000;
    return snapshot;
  }
  function key(tft = false) {
    const [league, dedicated, development] = read();
    if (env.NODE_ENV === 'production') return tft ? dedicated : league;
    if (tft && env.RIOT_API_KEY_TFT_FILE) return dedicated;
    if (!tft && env.RIOT_API_KEY_FILE) return league;
    return tft ? dedicated || development || league : league || development;
  }
  return { key, values: read };
}
