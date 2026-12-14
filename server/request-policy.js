const paramsByRoute = {
  health:'', 'automation/status':'', champions:'', patch:'', assets:'',
  'champion-abilities':'name', summoner:'region name', player:'region gameName tagLine',
  matches:'region puuid count', 'matches/id':'region', mastery:'region puuid count',
  live:'region summonerId', 'league/entries':'region queue tier division page',
  status:'region', rotations:'region', 'clash/player':'region puuid',
  'item-build':'champion role enemy', 'counter-picks':'role enemy', recommendation:'role champion enemy',
  'tft/composition-rates':'', 'tft/boards':'', 'tft/profile':'region gameName tagLine'
};
const patterns = {
  role:/^(TOP|JUNGLE|MID|ADC|SUPPORT)$/i, puuid:/^[\w-]{1,128}$/, summonerId:/^[\w-]{1,128}$/,
  count:/^(?:[1-9]|[1-9]\d|100)$/, page:/^[1-9]\d{0,2}$/, division:/^(I|II|III|IV)$/,
  queue:/^RANKED_(SOLO_5x5|FLEX_SR)$/, tier:/^(IRON|BRONZE|SILVER|GOLD|PLATINUM|EMERALD|DIAMOND)$/,
  tagLine:/^[\p{L}\p{N}]{1,8}$/u
};
const label = /^[\p{L}\p{N}\p{M} .'’&-]{1,64}$/u;
export function validateQuery(url, regions) {
  let route = url.pathname.slice(5);
  if (route.startsWith('matches/')) {
    if (!/^matches\/[A-Z0-9]{2,6}_\d{1,20}$/.test(route)) return 400;
    route = 'matches/id';
  }
  if (!Object.hasOwn(paramsByRoute,route)) return 404;
  const allowed = paramsByRoute[route].split(' ');
  for (const [key,value] of url.searchParams) {
    if (!key || !value.trim() || value === '.' || value === '..') return 400;
    if (!allowed.includes(key) || url.searchParams.getAll(key).length !== 1) return 400;
    if (key === 'region' ? !Object.hasOwn(regions,value.toLowerCase()) && value !== 'sg2' : !(patterns[key] || label).test(value)) return 400;
  }
  return 0;
}

// Sliding windows, with bounded client count and periodic removal of inactive clients.
export function ipLimiter(limit, interval = 60000) {
  const clients = new Map();
  let cleanup = 0;
  return (key, now = Date.now()) => {
    if (now >= cleanup) {
      for (const [id, times] of clients) {
        if (times.at(-1) <= now - interval) clients.delete(id);
      }
      cleanup = now + interval;
    }
    const times = clients.get(key) || [];
    if (!times.length && clients.size >= 10000) return false;
    while (times.length && times[0] <= now - interval) times.shift();
    if (times.length >= limit) return false;
    times.push(now);
    clients.set(key, times);
    return true;
  };
}
