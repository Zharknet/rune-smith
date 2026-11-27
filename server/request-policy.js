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
  if (/^matches\/[A-Z0-9]+_\d+$/.test(route)) route = 'matches/id';
  if (!Object.hasOwn(paramsByRoute,route)) return 404;
  const allowed = paramsByRoute[route].split(' ');
  for (const [key,value] of url.searchParams) {
    if (!allowed.includes(key) || url.searchParams.getAll(key).length !== 1) return 400;
    if (key === 'region' ? !Object.hasOwn(regions,value.toLowerCase()) && value !== 'sg2' : !(patterns[key] || label).test(value)) return 400;
  }
  return 0;
}

// A bounded fixed window; do not trust forwarding headers sent by browsers.
export function ipLimiter(limit) {
  let expires = 0;
  const counts = new Map();
  return (ip, now = Date.now()) => {
    if (now >= expires) { counts.clear(); expires = now + 60000; }
    if (!counts.has(ip) && counts.size >= 10000) return false;
    const count = counts.get(ip) || 0;
    if (count >= limit) return false;
    counts.set(ip, count + 1);
    return true;
  };
}
