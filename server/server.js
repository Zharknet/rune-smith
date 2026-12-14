import { download, permitted } from './outbound.js';
import { randomUUID } from 'node:crypto';
import { isIP } from 'node:net';
import { abilityDetails, laneGuide, matchupBoots } from './champion-guide.js';
import { validateQuery, ipLimiter } from './request-policy.js';
import { serveStatic } from './static.js';
import {tftDescriptions,guideRows} from './tft-reference.js';
import http from 'node:http';
import { URL } from 'node:url';
import { credentialStore } from './credentials.js';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const credentials = credentialStore(root);
const port = Number(process.env.PORT || 8787);
const config = {
  riotRegion: process.env.RIOT_REGION || 'europe',
  ddragonVersion: process.env.DATA_DRAGON_VERSION || 'latest',
  cacheTtl: Number(process.env.DEFAULT_CACHE_TTL_MS || 900000),
  maxCacheEntries: Math.min(1000, Math.max(1, Number(process.env.CACHE_MAX_ENTRIES) || 500)),
  allowScrapers: process.env.ALLOW_EXTERNAL_SCRAPERS === 'true',
  autoRefresh: process.env.AUTO_REFRESH_ENABLED !== 'false',
  autoRefreshInterval: Math.max(60000, Number(process.env.AUTO_REFRESH_INTERVAL_MS || 1800000)),
  autoRoles: (process.env.AUTO_REFRESH_ROLES || 'TOP,MID,JUNGLE,ADC,SUPPORT').split(',').map(x => x.trim().toUpperCase()).filter(Boolean),
  autoEnemies: (process.env.AUTO_REFRESH_ENEMIES || 'Gnar,Aatrox,Camille,Darius').split(',').map(x => x.trim()).filter(Boolean)
};
const regions = {
  europe: { regional: 'europe', platform: 'euw1' },
  euw: { regional: 'europe', platform: 'euw1' },
  euw1: { regional: 'europe', platform: 'euw1' },
  na: { regional: 'americas', platform: 'na1' },
  na1: { regional: 'americas', platform: 'na1' },
  americas: { regional: 'americas', platform: 'na1' },
  kr: { regional: 'asia', platform: 'kr' },
  asia: { regional: 'asia', platform: 'kr' },
  jp1: { regional: 'asia', platform: 'jp1' },
  sea: { regional: 'sea', platform: 'sg2' },
  me: { regional: 'europe', platform: 'me1' },
  me1: { regional: 'europe', platform: 'me1' }
};
Object.assign(regions, {
  eun1: { regional: 'europe', platform: 'eun1' }, br1: { regional: 'americas', platform: 'br1' },
  oc1: { regional: 'americas', platform: 'oc1' }, la1: { regional: 'americas', platform: 'la1' },
  la2: { regional: 'americas', platform: 'la2' }, tr1: { regional: 'europe', platform: 'tr1' },
  ru: { regional: 'europe', platform: 'ru' }, tw2: { regional: 'sea', platform: 'tw2' },
  vn2: { regional: 'sea', platform: 'vn2' }
});

const riotOrigins = new Set(Object.values(regions).flatMap(({regional, platform}) =>
  [regional, platform].map(scope => 'https://' + scope + '.api.riotgames.com')));

// Bounded in-memory cache: no credentials or raw HTML are stored.
const cache = new Map();
const hostGates = new Map();
const robotsCache = new Map();
const riotSecond = ipLimiter(15, 1000);
const riotWindow = ipLimiter(Math.min(100, Math.max(1, Number(process.env.RIOT_REQUESTS_PER_120S) || 90)), 120000);
let pausedUntil = 0;
function logEvent(level, event, fields = {}) {
  console.log(JSON.stringify({level, event, ...fields}));
}
setInterval(() => {
  for (const [key, entry] of cache) if (entry.staleUntil <= Date.now()) cache.delete(key);
}, 60000).unref();
const automation = { enabled: config.autoRefresh, running: false, lastRun: null, nextRun: null, refreshed: 0, errors: [] };
const dynamicDdragonVersion = config.ddragonVersion === 'latest';
let resolvedDdragonVersion = dynamicDdragonVersion ? null : config.ddragonVersion;
let resolvedDdragonVersionAt = 0;

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
function cacheGet(key) {
  const value = cache.get(key);
  if (!value) return null;
  value.lastUsed = Date.now();
  return value;
}
function cacheSet(key, data, ttl = config.cacheTtl) {
  const personal = key.startsWith('riot:');
  ttl = Math.min(personal ? 900000 : 86400000, Math.max(1, Number(ttl) || 900000));
  if (cache.size >= config.maxCacheEntries) {
    const oldest = [...cache.entries()].sort((a, b) => a[1].lastUsed - b[1].lastUsed)[0];
    if (oldest) cache.delete(oldest[0]);
  }
  cache.set(key, { data, expires: Date.now() + ttl, staleUntil: Date.now() + ttl * (personal ? 1 : 3), lastUsed: Date.now() });
}
function retryAfter(response) {
  const header = Number(response.headers.get('retry-after') || 1);
  return Number.isFinite(header) ? Math.max(1000, header * 1000) : 1000;
}
async function gate(host, minIntervalMs = 1000) {
  const previous = hostGates.get(host) || 0;
  const wait = Math.max(0, previous + minIntervalMs - Date.now());
  if (wait > 30000) throw Error('Provider queue full');
  hostGates.set(host, Date.now() + wait);
  if (wait) await sleep(wait);
}
async function fetchJson(url, options = {}, { ttl = config.cacheTtl, key = url, retries = 2, background = false } = {}) {
  const cached = cacheGet(key);
  if (cached && cached.expires > Date.now()) return { data: cached.data, cached: true };
  if (!background && cached && cached.staleUntil > Date.now()) {
    refresh(url, options, { ttl, key, retries, background: true }).catch(() => {});
    return { data: cached.data, cached: true, stale: true };
  }
  if (inFlight.has(key)) return inFlight.get(key);
  if (inFlight.size >= 64) throw Error('Provider busy');
  const task = requestProvider(url, options, {ttl, key, retries}).finally(() => inFlight.delete(key));
  inFlight.set(key, task);
  return task;
}
const inFlight = new Map();

async function requestProvider(url, options, {ttl, key, retries}) {
  const target = new URL(url);
  const host = target.host;
  const { sensitiveValues = [], ...requestOptions } = options;
  const token = new Headers(requestOptions.headers).get('X-Riot-Token');
  if (target.protocol !== 'https:' || (token && !riotOrigins.has(target.origin))) throw Error('Invalid provider destination');
  let lastError;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      await gate(host, host.includes('api.riotgames.com') ? 1200 : 2000);
      if (token && (Date.now() < pausedUntil || !riotSecond('all') || !riotWindow('all'))) {
        throw Object.assign(Error('Quota unavailable'), {status:429});
      }
      const response = await download(url, { ...requestOptions, riot: Boolean(token), redirect: 'error', signal: AbortSignal.timeout(8000), headers: { accept: 'application/json', 'user-agent': 'Runesmith/0.1 (+respectful-public-data-client)', ...(options.headers || {}) } });
      if (response.status === 429) {
        if (token) pausedUntil = Math.max(pausedUntil, Date.now() + retryAfter(response));
        logEvent('warn', 'provider_limited');
        throw Object.assign(Error('Quota unavailable'), {status:429});
      }
      if (!response.ok) { const error = new Error(`${response.status} from ${host}`); error.status = response.status; error.host = host; throw error; }
      const raw = await response.text();
      const secrets = [...credentials.values(), token, ...sensitiveValues];
      if (secrets.some(secret => secret && raw.includes(secret))) throw Error('Invalid provider response');
      const data = JSON.parse(raw);
      if (!data || typeof data !== 'object') throw Error('Invalid response');
      if (target.hostname === 'ddragon.leagueoflegends.com') {
        if (target.pathname.endsWith('/versions.json') && !Array.isArray(data)) throw Error('Invalid versions');
        if (target.pathname.includes('/data/') && !Array.isArray(data) &&
            (!data.data || typeof data.data !== 'object')) throw Error('Invalid catalog');
      }
      const normalized = JSON.stringify(data);
      if (secrets.some(secret => secret && normalized.includes(secret))) throw Error('Invalid provider response');
      cacheSet(key, data, ttl);
      return { data, cached: false };
    } catch (error) { lastError = error; if (error.status >= 400 && error.status < 500) throw error; if (attempt < retries) await sleep(400 * (attempt + 1)); }
  }
  throw lastError || new Error(`Unable to fetch ${host}`);
}
async function refresh(url, options, meta) { await fetchJson(url, options, meta); }
function regionInfo(region = config.riotRegion) { const code = String(region).toLowerCase(); if (code === 'sg2') return regions.sea; if (!Object.hasOwn(regions, code)) throw new Error('Unknown Riot region'); return regions[code]; }
async function riotRequest(region, apiPath, { ttl = config.cacheTtl, key = apiPath, tft = apiPath.startsWith('/tft/') } = {}) {
  const token = credentials.key(tft);
  if (!token) throw new Error('Riot API key is not configured');
  const info = regionInfo(region);
  const scope = apiPath.startsWith('/lol/match/') || apiPath.startsWith('/tft/match/') || apiPath.startsWith('/riot/account/') ? info.regional : info.platform;
  const url = `https://${scope}.api.riotgames.com${apiPath}`;
  const result = await fetchJson(url, { headers: { 'X-Riot-Token': token } }, { ttl, key: `riot:${tft?'tft':'lol'}:${scope}:${key}` });
  return result.data;
}

const sourceStatus = () => ({ riot: Boolean(credentials.key()), tft: Boolean(credentials.key(true)), externalScrapers: config.allowScrapers, cacheEntries: cache.size });
function normalizedRecommendation({ role, enemy, sourceRows }) {
  const rows = sourceRows.filter(row => row && row.champion && row.winRate).sort((a, b) => b.winRate - a.winRate);
  const top = rows.filter(r => r.champion.toLowerCase() !== enemy.toLowerCase())[0] || { champion: (role === 'TOP' ? ['Camille','Ornn'] : ['Ahri','Syndra']).find(name => name.toLowerCase() !== enemy.toLowerCase()), winRate: 0.578, games: 0, items: [], runes: [], advice: 'Selecciona una respuesta estable y juega alrededor de la ventana de cooldown del rival.' };
  return { role, enemy, champion: top.champion, winRate: `${(top.winRate * 100).toFixed(1)}%`, delta: top.delta || '+0.0%', items: top.items || top.coreItems || [], coreItems: top.coreItems || top.items || [], startingItems: top.startingItems || [], postCoreItems: top.postCoreItems || [], situationalItems: top.situationalItems || [], boots: top.boots || [], runes: top.runes || [], runeSelections: top.runeSelections || top.rune_selections || null, runeStyles: top.runeStyles || [], summonerSpells: top.summonerSpells || [], advice: top.advice || '', games: top.games || 0, sources: [...new Set((sourceRows || []).map(row => row.source).filter(Boolean))], generatedAt: new Date().toISOString() };
}

async function riotChampions() {
  const version = await ddragonVersion();
  const url = `https://ddragon.leagueoflegends.com/cdn/${version}/data/en_US/champion.json`;
  const result = await fetchJson(url, { headers: { 'user-agent': 'Runesmith/0.1' } }, { key: `ddragon:${version}:champions`, ttl: 86400000 });
  return Object.values(result.data.data).map(c => ({ id: c.id, name: c.name, key: c.key, image: `https://ddragon.leagueoflegends.com/cdn/${version}/img/champion/${c.image.full}` }));
}
async function ddragonVersion() {
  if (!dynamicDdragonVersion) return resolvedDdragonVersion;
  if (resolvedDdragonVersion && Date.now() - resolvedDdragonVersionAt < 3600000) return resolvedDdragonVersion;
  const result = await fetchJson('https://ddragon.leagueoflegends.com/api/versions.json', {}, { key: 'ddragon:versions', ttl: 3600000 });
  resolvedDdragonVersion = result.data[0];
  resolvedDdragonVersionAt = Date.now();
  return resolvedDdragonVersion;
}
async function ddragonJson(file, ttl = 86400000) {
  const version = await ddragonVersion();
  const url = `https://ddragon.leagueoflegends.com/cdn/${version}/data/en_US/${file}`;
  const result = await fetchJson(url, {}, { key: `ddragon:${version}:${file}`, ttl });
  return result.data;
}
async function ddragonChampion(name) {
  const version = await ddragonVersion();
  const key = String(name || '').trim().replace(/[^a-zA-Z0-9 .'-]/g, '');
  if (!key) throw new Error('champion_required');
  const result = await fetchJson(`https://ddragon.leagueoflegends.com/cdn/${version}/data/en_US/champion/${encodeURIComponent(key)}.json`, {}, { key: `ddragon:${version}:champion:${key}`, ttl: 86400000 });
  const champion = Object.values(result.data.data || {})[0];
  return { name: champion.name, range:champion.stats.attackrange, tags:champion.tags || [],
    allyTips:champion.allytips || [], enemyTips:champion.enemytips || [],
    passive:{name:champion.passive.name, ...abilityDetails(champion.passive), image:`https://ddragon.leagueoflegends.com/cdn/${version}/img/passive/${champion.passive.image.full}`},
    spells: (champion.spells || []).map(spell => ({ id: spell.id, name: spell.name, ...abilityDetails(spell,champion.partype), image: `https://ddragon.leagueoflegends.com/cdn/${version}/img/spell/${spell.image.full}` })) };
}
async function gameAssets() {
  const version = await ddragonVersion();
  const [champions, items, runes, spells] = await Promise.all([
    riotChampions(),
    ddragonJson('item.json'),
    ddragonJson('runesReforged.json'),
    ddragonJson('summoner.json')
  ]);
  return {
    version,
    patch: String(version).replace(/^16\./, '26.').split('.').slice(0, 2).join('.'),
    champions,
    items: Object.entries(items.data).map(([id, item]) => ({ id, gold: item.gold, name: item.name, description: item.description, image: `https://ddragon.leagueoflegends.com/cdn/${version}/img/item/${item.image.full}` })),
    runes: runes.map(tree => ({ id: tree.id, name: tree.name, icon: `https://ddragon.leagueoflegends.com/cdn/img/${tree.icon}`, slots: tree.slots.map(slot => slot.runes.map(rune => ({ id: rune.id, name: rune.name, longDesc: rune.longDesc, icon: `https://ddragon.leagueoflegends.com/cdn/img/${rune.icon}` }))) })),
    summonerSpells: Object.values(spells.data).map(spell => ({ id: spell.key, name: spell.name, description: spell.description, image: `https://ddragon.leagueoflegends.com/cdn/${version}/img/spell/${spell.image.full}` }))
  };
}
async function riotSummoner(region, name) {
  const platform = regionInfo(region).platform;
  const data = await riotRequest(region, '/lol/summoner/v4/summoners/by-name/' + encodeURIComponent(name), {ttl:300000});
  return { id:data.id, accountId:data.accountId, puuid:data.puuid, name:data.name, level:data.summonerLevel, platform };

}
async function riotAccount(region, gameName, tagLine, tft = false) {
  return riotRequest(region, `/riot/account/v1/accounts/by-riot-id/${encodeURIComponent(gameName)}/${encodeURIComponent(tagLine)}`, { ttl: 900000, tft, key: `account:${gameName}:${tagLine}` });
}
async function summonerByPuuid(region, puuid) {
  return riotRequest(region, `/lol/summoner/v4/summoners/by-puuid/${encodeURIComponent(puuid)}`, { ttl: 900000, key: `summoner:${puuid}` });
}
async function playerProfile(region, gameName, tagLine) {
  const version = await ddragonVersion();
  const account = await riotAccount(region, gameName, tagLine);
  const summoner = await summonerByPuuid(region, account.puuid);
  const results = await Promise.allSettled([
    riotRequest(region, `/lol/league/v4/entries/by-puuid/${encodeURIComponent(account.puuid)}`, { ttl: 300000, key: `league:${account.puuid}` }),
    riotRequest(region, `/lol/champion-mastery/v4/champion-masteries/by-puuid/${encodeURIComponent(account.puuid)}/top`, { ttl: 900000, key: `mastery:${account.puuid}` }),
    riotRequest(region, `/lol/challenges/v1/player-data/${encodeURIComponent(account.puuid)}`, { ttl: 900000, key: `challenges:${account.puuid}` })
  ]);
  const value = result => result.status === 'fulfilled' ? result.value : [];
  return {
    account: { puuid: account.puuid, gameName: account.gameName, tagLine: account.tagLine },
    summoner: { id: summoner.id, level: summoner.summonerLevel, profileIconId: summoner.profileIconId, profileIcon: `https://ddragon.leagueoflegends.com/cdn/${version}/img/profileicon/${summoner.profileIconId}.png` },
    leagues: value(results[0]),
    mastery: value(results[1]),
    challenges: results[2].status === 'fulfilled' ? results[2].value : null,
    serviceErrors: results.map((result, index) => result.status === 'rejected' ? ({ service: ['league', 'mastery', 'challenges'][index], status: result.reason?.status || 500, message: 'Riot service unavailable' }) : null).filter(Boolean)
  };
}
async function matchIds(region, puuid, count = 20) {
  const safeCount = Math.min(Math.max(Number(count) || 20, 1), 100);
  return riotRequest(region, `/lol/match/v5/matches/by-puuid/${encodeURIComponent(puuid)}/ids?start=0&count=${safeCount}`, { ttl: 300000, key: `matches:${puuid}:${safeCount}` });
}
async function matchDetail(region, matchId) { return riotRequest(region, `/lol/match/v5/matches/${encodeURIComponent(matchId)}`, { ttl: 86400000, key: `match:${matchId}` }); }
async function activeGame(platform, summonerId) { return riotRequest(platform, `/lol/spectator/v5/active-games/by-summoner/${encodeURIComponent(summonerId)}`, { ttl: 15000, key: `spectator:${summonerId}` }); }
async function topMastery(region, puuid, count = 10) { const rows = await riotRequest(region, `/lol/champion-mastery/v4/champion-masteries/by-puuid/${encodeURIComponent(puuid)}/top?count=${Math.min(Math.max(Number(count) || 10, 1), 100)}`, { ttl: 900000, key: `mastery-top:${puuid}:${count}` }); return rows; }
async function leagueEntries(region, queue = 'RANKED_SOLO_5x5', tier = 'DIAMOND', division = 'I', page = 1) { return riotRequest(region, `/lol/league-exp/v4/entries/${queue}/${tier}/${division}?page=${Math.max(1, Number(page) || 1)}`, { ttl: 900000, key: `league-exp:${queue}:${tier}:${division}:${page}` }); }
async function platformStatus(region) { return riotRequest(region, '/lol/status/v4/platform-data', { ttl: 60000, key: 'status' }); }
async function championRotations(region) { return riotRequest(region, '/lol/platform/v3/champion-rotations', { ttl: 3600000, key: 'rotations' }); }
async function clashPlayer(region, puuid) { return riotRequest(region, `/lol/clash/v1/players/by-puuid/${encodeURIComponent(puuid)}`, { ttl: 900000, key: `clash-player:${puuid}` }); }

const tftTierlistFallback = [
  { name: 'Elderwood Summoners', tier: 'S', carry: 'Xayah', trait: 'Elderwood · Summoners' },
  { name: 'Caustic Adaptors', tier: 'S', carry: 'Yorick', trait: 'Caustic · Adaptors' },
  { name: 'Elderwood Invokers', tier: 'S', carry: 'Kobuko', trait: 'Elderwood · Invokers' },
  { name: 'Lunar Invokers', tier: 'S', carry: 'Diana', trait: 'Lunar · Invokers' },
  { name: 'Riftbeast Ravagers', tier: 'S', carry: 'Gnar', trait: 'Riftbeast · Ravagers' },
  { name: 'Sprykin Summoners', tier: 'S', carry: 'Veigar', trait: 'Sprykin · Summoners' },
  { name: 'Blossom Spellweavers', tier: 'A', carry: 'Karma', trait: 'Blossom · Spellweaver' }
];
async function tftTierlist() {
  const enabled = process.env.TFT_SCRAPER_ENABLED === 'true' && process.env.TFT_SCRAPER_ENDPOINT;
  if (!config.allowScrapers || !enabled) return { rows: tftTierlistFallback, source: 'fallback' };
  try {
    const endpoint = new URL(process.env.TFT_SCRAPER_ENDPOINT);
    if (!(await allowedByRobots(endpoint))) return { rows: tftTierlistFallback, source: 'fallback' };
    const result = await fetchJson(endpoint.toString(), {sensitiveValues:[endpoint.username,endpoint.password,...new URL(process.env.TFT_SCRAPER_ENDPOINT).searchParams.values()]}, { key: 'tft-tierlist', ttl: 1800000 });
    const rows = Array.isArray(result.data) ? result.data : result.data?.comps || result.data?.data || [];
    return { rows: rows.length ? rows : tftTierlistFallback, source: rows.length ? 'authorized-scraper' : 'fallback' };
  } catch { return { rows: tftTierlistFallback, source: 'fallback' }; }
}
async function tftCatalog(group, version) {
  const [catalog, descriptions] = await Promise.all([ddragonJson(group + '.json'),tftDescriptions(version)]);
  return new Map(Object.values(catalog.data).map(entry => [entry.id.toLowerCase(), {
    name: entry.name,
    image: `https://ddragon.leagueoflegends.com/cdn/${version}/img/${group}/${encodeURIComponent(entry.image.full)}`,
    ...descriptions.get(entry.id.toLowerCase()), cost: entry.cost
  }]));
}

async function boardGuides() {
  if (!config.allowScrapers) return [];
  const version = await ddragonVersion(), key = 'tft-boards:'+version;
  const cached = cacheGet(key);
  if (cached?.expires > Date.now()) return cached.data;
  const [html,units,items] = await Promise.all([
    download('https://tftacademy.com/tierlist/comps',{signal:AbortSignal.timeout(30000)})
      .then(response => response.ok ? response.text() : ''),
    tftCatalog('tft-champion',version), tftCatalog('tft-item',version)
  ]);
  const rows = guideRows(html,units,items);
  if(rows.length) cacheSet(key,rows,1800000);
  return rows;
}

// Independent ranked sample. Match IDs can recur across ladder seeds.
let pendingRates;
async function compositionRates() {
  const patch = (await ddragonVersion()).split('.').slice(0,2).join('.');
  const key = 'composition-rates:'+patch;
  const cached = cacheGet(key);
  if (cached?.expires > Date.now()) return cached.data;
  if (pendingRates) return pendingRates;
  pendingRates = sampleRankedComps().then(result => {
    if (result.boards) cacheSet(key,result,3*3600000);
    return result;
  }).finally(() => { pendingRates = null; });
  return pendingRates;
}

async function sampleRankedComps() {
  const guides = await boardGuides();
  const counts = Object.fromEntries(guides.map(g => [g.name,{plays:0,wins:0}]));
  const matches = new Set();
  const set = guides[0]?.set;
  const cutoff = Date.now() - 7*86400000;
  const regions = [];
  let boards = 0;
  if (guides.length) await Promise.all(['euw1','na1','kr'].map(async region => {
    let sampled = false;
    for (const tier of ['GOLD','EMERALD','DIAMOND']) {
      const ladder = await riotRequest(region,'/tft/league/v1/entries/'+tier+'/II?page=1',{ttl:3*3600000}).catch(()=>[]);
      const seeds = ladder.filter(e => e.puuid);
      if (!seeds.length) continue;
      const ids = new Set();
      const start = Math.floor(Date.now()/10800000) % seeds.length;
      for (let offset = 0; offset < Math.min(6,seeds.length) && ids.size < 8; offset++) {
        const seed = seeds[(start + offset) % seeds.length];
        const recent = await riotRequest(region,'/tft/match/v1/matches/by-puuid/'+encodeURIComponent(seed.puuid)+'/ids?count=8&startTime='+Math.floor(cutoff/1000),{ttl:3*3600000}).catch(()=>[]);
        for (const id of recent) if (ids.size < 8) ids.add(id);
      }
      for (const id of ids) {
        if (matches.has(id)) continue;
        const match = await riotRequest(region,'/tft/match/v1/matches/'+encodeURIComponent(id),{key:'tft-match:'+id,ttl:86400000}).catch(()=>null);
        const info = match?.info;
        if (matches.has(id) || info?.queue_id !== 1100 || info.tft_set_number !== set || !(info.game_datetime >= cutoff) || info.participants?.length !== 8) continue;
        matches.add(id);
        sampled = true;
        for (const player of info.participants) {
          boards++;
          const units = new Set(player.units.map(u => u.character_id.toLowerCase()));
          let best, bestScore = 0;
          for (const guide of guides) {
            if (!units.has(guide.carry)) continue;
            const overlap = guide.board.filter(piece => units.has(piece.id)).length;
            if (overlap < Math.ceil(guide.board.length*2/3)) continue;
            const score = overlap/(units.size + guide.board.length - overlap);
            if (score > bestScore) { best = guide; bestScore = score; }
            else if (score === bestScore) best = null;
          }
          if (best) {
            counts[best.name].plays++;
            if (player.placement === 1) counts[best.name].wins++;
          }
        }
      }
    }
    if (sampled) regions.push(region.toUpperCase());
  }));
  return {set,boards,regions:regions.sort(),counts};
}

async function tftProfile(region, gameName, tagLine) {
  const account = await riotAccount(region, gameName, tagLine, true);
  const summoner = await riotRequest(region, `/tft/summoner/v1/summoners/by-puuid/${encodeURIComponent(account.puuid)}`, { ttl: 900000, key: `tft-summoner:${account.puuid}` });
  const [ids, league, tierlist] = await Promise.all([
    riotRequest(region, `/tft/match/v1/matches/by-puuid/${encodeURIComponent(account.puuid)}/ids?start=0&count=20`, { ttl: 300000, key: `tft-matches:${account.puuid}` }).catch(() => []),
    riotRequest(region, `/tft/league/v1/by-puuid/${encodeURIComponent(account.puuid)}`, { ttl: 900000, key: `tft-league:${account.puuid}` }).catch(() => null),
    tftTierlist()
  ]);
  const details = (await Promise.allSettled((ids || []).slice(0, 10).map(id => riotRequest(region, `/tft/match/v1/matches/${encodeURIComponent(id)}`, { ttl: 86400000, key: `tft-match:${id}` })))).filter(result => result.status === 'fulfilled').map(result => result.value);
  const version = await ddragonVersion();
  const [champions, traitCatalog, itemCatalog] = await Promise.all(['tft-champion','tft-trait','tft-item'].map(
    group => tftCatalog(group, version).catch(() => new Map())
  ));

  const units = new Map(), traits = new Map(), items = new Map();
  function count(map, id, placement) {
    const row = map.get(id) || {count:0, finishes:0, total:0};
    row.count++;
    if (Number.isInteger(placement) && placement > 0) {
      row.finishes++;
      row.total += placement;
    }
    map.set(id, row);
  }
  function asset(catalog, id) {
    return catalog.get(String(id).toLowerCase()) || {name:String(id).replace(/^(TFT\d+_|DA_(?:\d+_)?)/i,'').replace(/([a-z])([A-Z])/g,'$1 $2')};
  }
  const matches = details.flatMap(({info, metadata}) => {
    const lobby = info?.participants || [];
    const player = lobby.find(row => row.puuid === account.puuid);
    if (!player) return [];
    const board = player.units || [];
    for (const id of new Set(board.map(unit => unit.character_id).filter(Boolean))) count(units,id,player.placement);
    for (const trait of player.traits || []) if (trait.tier_current > 0) {
      count(traits,trait.name);
      const row = traits.get(trait.name);
      row.peakUnits = Math.max(row.peakUnits || 0, trait.num_units || 0);
    }
    return [{
      id:metadata.match_id, date:info.game_datetime, duration:info.game_length, queue:info.queue_id,
      placement:player.placement, level:player.level,
      units:board.map(unit => ({
        ...asset(champions,unit.character_id), stars:unit.tier,
        items:(unit.itemNames || []).map(id => {
          count(items,id);
          const row = items.get(id);
          row.carriers ||= new Set();
          row.carriers.add(asset(champions,unit.character_id).name);
          return asset(itemCatalog,id);
        })
      })),
      players:lobby.map(row => ({
        name:row.riotIdGameName || row.summonerName || 'Unknown player',
        placement:row.placement, unitIds:(row.units || []).map(u => u.character_id?.toLowerCase()).filter(Boolean), self:row.puuid === account.puuid
      })).sort((a,b) => a.placement-b.placement)
    }];
  });
  const top = (map,catalog) => [...map.entries()].sort((a,b) => b[1].count-a[1].count).slice(0,8)
    .map(([id,row]) => ({...asset(catalog,id), games:row.count, peakUnits:row.peakUnits, carriers:row.carriers && [...row.carriers], average:row.finishes ? row.total/row.finishes : null}));
  return { account: { gameName: account.gameName, tagLine: account.tagLine, puuid: account.puuid }, summoner: { level: summoner.summonerLevel, profileIcon: summoner.profileIconId == null ? null : `https://ddragon.leagueoflegends.com/cdn/${version}/img/profileicon/${summoner.profileIconId}.png` }, leagueUnavailable: league === null, league: Array.isArray(league) ? league : [], matches, topUnits: top(units, champions), topTraits: top(traits, traitCatalog), topItems: top(items, itemCatalog), tierlist: tierlist.rows, tierlistSource: tierlist.source };
}

// External adapters are opt-in. Each adapter must be enabled only after its ToS/robots policy is reviewed.
async function externalRows(role, enemy) {
  if (!config.allowScrapers) return [];
  const sources = [
    { name: 'ugg', enabled: process.env.UGG_ENABLED === 'true', endpoint: process.env.UGG_ENDPOINT },
    { name: 'opgg', enabled: process.env.OPGG_ENABLED === 'true', endpoint: process.env.OPGG_ENDPOINT },
    { name: 'onetricks', enabled: process.env.ONETRICKS_ENABLED === 'true', endpoint: process.env.ONETRICKS_ENDPOINT }
  ];
  const rows = [];
  for (const source of sources) {
    if (!source.enabled || !source.endpoint) continue;
    const endpoint = new URL(source.endpoint); endpoint.searchParams.set('role', role); endpoint.searchParams.set('enemy', enemy);
    if (!(await allowedByRobots(endpoint))) continue;
    try {
      const result = await fetchJson(endpoint.toString(), {sensitiveValues:[endpoint.username,endpoint.password,...new URL(source.endpoint).searchParams.values()]}, { key: `${source.name}:${role}:${enemy}`, ttl: 1800000 });
      rows.push(...normalizeSourceRows(result.data, source.name));
    } catch (error) { logEvent('warn', 'source_unavailable', {source:source.name}); }
  }
  return rows;
}

async function refreshRecommendation(role, enemy) {
  const rows = await externalRows(role, enemy);
  const data = normalizedRecommendation({ role, enemy, sourceRows: rows });
  cacheSet(`recommendation:${role}:${enemy.toLowerCase()}`, data, Math.max(config.cacheTtl, 1800000));
  return data;
}

async function championLoadout(champion, lane) {
  const roster = await riotChampions();
  const id = roster.find(row => row.name.toLowerCase() === champion.toLowerCase())?.key;
  if (!id) return {};
  const {data: payload} = await fetchJson(
    `https://lol-api-champion.op.gg/api/global/champions/ranked/${id}/${lane}?tier=emerald_plus`,
    {}, {key:`loadout:${id}:${lane}`,ttl:1800000});
  const builds = (payload.data?.rune_pages || []).flatMap(page => page.builds || [])
    .filter(b => b.primary_rune_ids?.length === 4 && b.secondary_rune_ids?.length === 2)
    .sort((a,b) => b.play-a.play);
  const spells = new Map();
  for (const pair of payload.data?.summoner_spells || []) {
    for (const id of new Set(pair.ids)) {
      const row = spells.get(id) || {id, games:0, wins:0, pick:0};
      row.games += pair.play;
      row.wins += pair.win;
      row.pick += pair.pick_rate;
      spells.set(id,row);
    }
  }
  const itemGroups = {};
  for (const [stage, key] of Object.entries({'Starter items':'starter_items', 'Core builds':'core_items', Boots:'boots', general:'last_items'})) {
    itemGroups[stage] = (payload.data?.[key] || []).filter(r => r.ids?.length && r.play > 0)
      .map(r => ({ids:r.ids, games:r.play, rate:r.win/r.play})).sort((a,b) => b.games-a.games);
  }
  return {itemGroups, skillOrder:(payload.data?.skills || []).sort((a,b)=>b.play-a.play)[0]?.order, runePage:builds[0], spells:[...spells.values()].sort((a,b)=>b.games-a.games)};
}

async function observedBuild(champion, role) {
  const lane = {TOP:'top', MID:'mid', ADC:'adc', SUPPORT:'support', JUNGLE:'jungle'}[role];
  const slug = champion.toLowerCase().replace('nunu & willump','nunu').replace(/[^a-z0-9]/g, '');
  if (!config.allowScrapers || !slug || !lane) return {};
  const [items, loadout] = await Promise.all([
    itemStages(slug, lane).catch(() => ({})),
    championLoadout(champion, lane).catch(() => ({}))
  ]);
  const {itemGroups = {}, ...page} = loadout;
  const stages = {...items};
  for (const stage of ['Starter items','Core builds','Boots']) {
    if (!stages[stage]?.length) stages[stage] = itemGroups[stage] || [];
  }
  const core = new Set([...(stages['Core builds'][0]?.ids || []), ...(stages.Boots[0]?.ids || [])]);
  for (const stage of ['Fourth Item','Fifth Item','Sixth Item']) {
    const options = (stages[stage] || []).filter(r => r.ids.every(id => !core.has(id)));
    stages[stage] = options.length ? options.slice(0,3) : (itemGroups.general || [])
      .filter(r => r.ids.every(id => !core.has(id))).slice(0,3).map(r => ({...r, general:true}));
  }
  return {...stages, loadout:page};
}

async function itemStages(slug, lane) {
  const key = 'opgg-items:' + lane + ':' + slug;
  const cached = cacheGet(key);
  if (cached?.expires > Date.now()) return cached.data;
  const url = 'https://op.gg/lol/champions/' + slug + '/build/' + lane;
  const response = await download(url, {signal:AbortSignal.timeout(12000)});
  if (!response.ok || new URL(response.url).pathname !== new URL(url).pathname) return {};
  const stages = {};
  const labels = ['Starter items','Boots','Core builds','Fourth Item','Fifth Item','Sixth Item'];
  for (const [table] of (await response.text()).matchAll(/<table\b[^>]*>[\s\S]*?<\/table>/gi)) {
    const header = table.split('<tbody')[0].replace(/<[^>]+>/g,' ');
    const stage = labels.find(label => header.includes(label));
    if (!stage) continue;
    const options = [];
    for (const [row] of table.matchAll(/<tr\b[^>]*>[\s\S]*?<\/tr>/gi)) {
      const ids = [...row.matchAll(/<img\b[^>]*\ssrc="[^"]*?\/item\/(\d+)\.png[^"]*"/gi)].map(match => Number(match[1]));
      const stats = row.replace(/<[^>]*>/g,' ');
      const games = Number((stats.match(/([\d,]+)\s+games/i)?.[1] || '').replaceAll(',',''));
      const rates = [...stats.matchAll(/([\d.]+)%/g)];
      if (!ids.length || games < 1 || !rates.length) continue;
      const rate = Number(rates.at(-1)[1]) / 100;
      const z = 1.96;
      const score = (rate + z*z/(2*games) - z*Math.sqrt((rate*(1-rate)+z*z/(4*games))/games))/(1+z*z/games);
      options.push({ids, games, rate, score});
    }
    if (options.length) stages[stage] = options.sort((a,b) => b.score-a.score);
  }
  if (Object.keys(stages).length) cacheSet(key, stages, 1800000);
  return stages;
}

async function counterPicks(role, enemy) {
  const lane = {TOP:'top', JUNGLE:'jungle', MID:'mid', ADC:'adc', SUPPORT:'support'}[role];
  const slug = enemy.toLowerCase().replace('nunu & willump','nunu').replace(/[^a-z0-9]/g, '');
  if (!lane || !slug || !config.allowScrapers) return [];
  const key = `opgg-counters:${lane}:${slug}`;
  const cached = cacheGet(key);
  if (cached?.expires > Date.now()) return cached.data;
  const url = `https://op.gg/lol/champions/${slug}/counters/${lane}`;
  const response = await download(url, {signal: AbortSignal.timeout(10000), headers: {'user-agent':'Runesmith/0.1'}});
  if (!response.ok || new URL(response.url).pathname.replace(/\/$/,'') !== new URL(url).pathname) return [];
  const html = (await response.text()).replace(/\\"/g, '"');
  const picks = new Map();
  for (const m of html.matchAll(/\{"play":(\d+),"win":(\d+),"win_rate":[\d.]+,"champion":\{"image_url":"[^"]+","name":"([^"<>]+)","key":"[a-z0-9]+"\}/g)) {
    const games = Number(m[1]), wins = games - Number(m[2]);
    if (games < 100 || wins < 0 || wins > games || m[3].toLowerCase() === enemy.toLowerCase()) continue;
    const rate = wins / games;
    // Wilson lower bound reduces the influence of small samples.
    const z = 1.96, z2 = z*z;
    const score = (rate + z2/(2*games) - z*Math.sqrt((rate*(1-rate)+z2/(4*games))/games))/(1+z2/games);
    const champion = m[3].replace(/\\+u0026|&amp;/gi, '&').replace(/\\+u0027|&#39;|&#x27;/gi, "'");
    picks.set(champion, {champion, games, win:(rate*100).toFixed(2)+'%', score});
  }
  const rows = [...picks.values()].sort((a,b) => b.score-a.score).slice(0,11);
  if (rows.length) cacheSet(key, rows, 1800000);
  return rows;
}
async function runAutomation(reason = 'interval') {
  if (!automation.enabled || automation.running) return;
  automation.running = true;
  automation.errors = [];
  let refreshed = 0;
  try {
    await riotChampions();
    refreshed++;
    for (const role of config.autoRoles) {
      for (const enemy of config.autoEnemies) {
        try { await refreshRecommendation(role, enemy); refreshed++; }
        catch (error) { automation.errors.push(`recommendation unavailable`); }
      }
    }
  } catch (error) { automation.errors.push(`catalog unavailable`); }
  automation.refreshed = refreshed;
  automation.lastRun = new Date().toISOString();
  automation.nextRun = new Date(Date.now() + config.autoRefreshInterval).toISOString();
  automation.running = false;
  logEvent('info', 'automation', {reason, refreshed, errors:automation.errors.length});
}
function normalizeSourceRows(payload, source) {
  const list = Array.isArray(payload) ? payload : payload?.data || payload?.matches || [];
  return list.map(row => ({ source, champion: row.champion || row.name, winRate: Number(row.winRate ?? row.win_rate ?? 0), games: Number(row.games ?? row.sampleSize ?? 0), items: row.items || row.coreItems || row.core_items || [], coreItems: row.coreItems || row.core_items || row.items || [], startingItems: row.startingItems || row.starting_items || [], postCoreItems: row.postCoreItems || row.post_core_items || row.postCore || [], situationalItems: row.situationalItems || row.situational_items || row.situational || [], boots: row.boots || row.bootsOptions || [], runes: row.runes || [], runeSelections: row.runeSelections || row.rune_selections || null, runeStyles: row.runeStyles || row.rune_styles || [], summonerSpells: row.summonerSpells || row.summoner_spells || row.spells || [], advice: row.advice || row.lanePlan || '', delta: row.delta || row.edge }));
}
async function allowedByRobots(url) {
  if (!permitted(url)) return false;
  const origin = url.origin, cached = robotsCache.get(origin);
  if (cached && cached.expires > Date.now()) return cached.allowed;
  try {
    await gate(url.host, 5000);
    const response = await download(`${origin}/robots.txt`, { redirect:'error', signal:AbortSignal.timeout(8000), headers: { 'user-agent': 'Runesmith/0.1 (+respectful-public-data-client)' } });
    if (!response.ok) { robotsCache.set(origin, { allowed: false, expires: Date.now() + 3600000 }); return false; }
    const text = await response.text();
    const blocked = text.split(/\r?\n/).some(line => /^\s*disallow:\s*\/\s*$/i.test(line));
    robotsCache.set(origin, { allowed: !blocked, expires: Date.now() + 3600000 });
    return !blocked;
  } catch { return false; }
}

function json(res, status, body) {
  let payload = JSON.stringify(body);
  if (credentials.values().some(secret => secret && payload.includes(secret))) {
    status = 502;
    payload = '{"error":"invalid_provider_response"}';
  }
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' }); res.end(payload);
}
function sameOrigin(req) {
  const origin = req.headers.origin;
  if (!origin) return true;
  if (process.env.PUBLIC_ORIGIN) return origin === process.env.PUBLIC_ORIGIN;
  return [`http://localhost:${port}`, `http://127.0.0.1:${port}`].includes(origin);
}
const allowRequest = ipLimiter(Math.max(1, Number(process.env.API_REQUESTS_PER_MINUTE) || 120));
const globalLimit = ipLimiter(1200);
const expensiveLimit = ipLimiter(30);
const trustedProxy = process.env.TRUSTED_PROXY_IP;
function clientAddress(req) {
  const peer = req.socket.remoteAddress;
  if (trustedProxy && trustedProxy === peer) {
    const forwarded = req.headers['x-forwarded-for']?.split(',').at(-1).trim();
    if (isIP(forwarded)) return forwarded;
  }
  return peer;
}
async function handler(req, res) {
  res.setHeader('Permissions-Policy','camera=(), microphone=(), geolocation=(), payment=()');
  res.setHeader('Cross-Origin-Opener-Policy','same-origin');
  res.setHeader('Cross-Origin-Resource-Policy','same-origin');
  if (process.env.NODE_ENV === 'production' && process.env.PUBLIC_ORIGIN?.startsWith('https://')) {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000');
  }
  res.setHeader('Content-Security-Policy', "default-src 'self'; script-src 'self'; connect-src 'self'; style-src 'self' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data: https://ddragon.leagueoflegends.com https://raw.communitydragon.org https://opgg-static.akamaized.net; frame-ancestors 'none'; object-src 'none'; base-uri 'none'; form-action 'self'");
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  if (req.url.length > 2048) return json(res,414,{error:'url_too_long'});
  if (req.method !== 'GET' || req.headers['transfer-encoding'] || Number(req.headers['content-length']) > 0) return json(res,405,{error:'get_only'});
  if (req.headers['sec-fetch-site'] === 'cross-site' && req.url.startsWith('/api/')) return json(res,403,{error:'origin_not_allowed'});
  if (!sameOrigin(req)) return json(res, 403, { error: 'origin_not_allowed' });
  if (!req.url.startsWith('/') || req.url.startsWith('//')) return json(res,400,{error:'invalid_path'});
  let pathname;
  try { pathname = decodeURIComponent(req.url.split('?')[0]); } catch { return json(res,400,{error:'invalid_path'}); }
  if (pathname.includes('\\') || pathname.split('/').some(segment=>segment.startsWith('.') || segment==='package.json')) return json(res,404,{error:'not_found'});
  const url = new URL(req.url, `http://localhost:${port}`);
  if (req.method === 'GET' && url.pathname === '/') return serveStatic('index.html', res);
  if (req.method === 'GET' && !url.pathname.startsWith('/api/')) return serveStatic(url.pathname.slice(1), res);
  const ip = clientAddress(req);
  const expensive = /^\/api\/(player|matches|live|recommendation|tft\/profile|item-build|counter-picks|tft\/composition-rates)(\/|$)/.test(url.pathname);
  if (!globalLimit('all') || !allowRequest(ip) || (expensive && !expensiveLimit(ip))) {
    res.setHeader('Retry-After','60');
    return json(res,429,{error:'rate_limited'});
  }
  for (const field of ['gameName','tagLine','champion','enemy','name']) {
    const values = url.searchParams.getAll(field);
    if (values.length === 1) url.searchParams.set(field, values[0].trim());
  }
  const invalid = validateQuery(url, regions);
  if (invalid) return json(res,invalid,{error:invalid === 404 ? 'not_found' : 'invalid_parameters'});
  if (['/api/item-build','/api/counter-picks','/api/recommendation','/api/champion-abilities'].includes(url.pathname)) {
    const names = ['name','champion','enemy'].filter(k => url.searchParams.has(k));
    const required = {'/api/item-build':['champion','role'],'/api/counter-picks':['enemy','role'],'/api/champion-abilities':['name']};
    if (required[url.pathname]?.some(key=>!url.searchParams.get(key))) return json(res,400,{error:'missing_parameters'});
    if (names.length) {
      let roster;
      try { roster = await riotChampions(); } catch { return json(res,503,{error:'catalog_unavailable'}); }
      for (const key of names) {
        const term = url.searchParams.get(key).toLowerCase();
        const found = roster.find(c => [c.id,c.name].some(v => v.toLowerCase() === term));
        if (!found) return json(res,400,{error:'unknown_champion'});
        url.searchParams.set(key,key === 'name' ? found.id : found.name);
      }
    }
    if (url.searchParams.has('role')) url.searchParams.set('role',url.searchParams.get('role').toUpperCase());
  }
  if (req.method === 'GET' && url.pathname === '/api/health') return json(res, 200, { ok: true, ...sourceStatus() });
  if (req.method === 'GET' && url.pathname === '/api/automation/status') return json(res, 200, { enabled:automation.enabled, running:automation.running, lastRun:automation.lastRun, refreshed:automation.refreshed, errors:automation.errors.length });
  if (req.method === 'GET' && url.pathname === '/api/champions') {
    try { return json(res, 200, { data: await riotChampions(), source: 'data-dragon' }); } catch (error) { return json(res, 502, { error: 'riot_unavailable', message: 'Data provider unavailable' }); }
  }
  if (req.method === 'GET' && url.pathname === '/api/patch') {
    try {
      const {data} = await fetchJson('https://ddragon.leagueoflegends.com/realms/euw.json', {}, {ttl: 900000});
      const [major, minor] = data.v.split('.').map(Number);
      if (!Number.isInteger(major) || !Number.isInteger(minor)) throw new Error('Unknown version');
      return json(res, 200, {patch: (major >= 15 ? major + 10 : major) + '.' + minor});
    } catch { return json(res, 502, {message:'Current patch unavailable'}); }
  }
  if (req.method === 'GET' && url.pathname === '/api/assets') {
    try { return json(res, 200, { data: await gameAssets(), source: 'data-dragon' }); } catch (error) { return json(res, 502, { error: 'assets_unavailable', message: 'Data provider unavailable' }); }
  }
  if (req.method === 'GET' && url.pathname === '/api/champion-abilities') {
    try { return json(res, 200, { data: await ddragonChampion(url.searchParams.get('name')), source: 'data-dragon' }); } catch (error) { return json(res, 502, { error: 'champion_abilities_unavailable', message: 'Data provider unavailable' }); }
  }
  if (req.method === 'GET' && url.pathname === '/api/summoner') {
    const name = url.searchParams.get('name'), region = url.searchParams.get('region') || config.riotRegion;
    if (!name) return json(res, 400, { error: 'name_required' });
    try { return json(res, 200, { data: await riotSummoner(region, name), source: 'riot-api' }); } catch (error) { return json(res, 502, { error: 'riot_unavailable', message: 'Data provider unavailable' }); }
  }
  if (req.method === 'GET' && url.pathname === '/api/player') {
    const gameName = url.searchParams.get('gameName'), tagLine = url.searchParams.get('tagLine'), region = url.searchParams.get('region') || config.riotRegion;
    if (!gameName || !tagLine) return json(res, 400, { error: 'gameName_and_tagLine_required' });
    try { return json(res, 200, { data: await playerProfile(region, gameName, tagLine), source: 'riot-api' }); } catch (error) { return json(res, 502, { error: 'player_unavailable', message: 'Data provider unavailable' }); }
  }
  if (req.method === 'GET' && url.pathname === '/api/matches') {
    const puuid = url.searchParams.get('puuid'), region = url.searchParams.get('region') || config.riotRegion;
    if (!puuid) return json(res, 400, { error: 'puuid_required' });
    try { const ids = await matchIds(region, puuid, url.searchParams.get('count')); return json(res, 200, { data: ids, source: 'riot-api' }); } catch (error) { return json(res, 502, { error: 'matches_unavailable', message: 'Data provider unavailable' }); }
  }
  if (req.method === 'GET' && url.pathname.startsWith('/api/matches/')) {
    const matchId = decodeURIComponent(url.pathname.slice('/api/matches/'.length)), region = url.searchParams.get('region') || config.riotRegion;
    try { return json(res, 200, { data: await matchDetail(region, matchId), source: 'riot-api' }); } catch (error) { return json(res, 502, { error: 'match_unavailable', message: 'Data provider unavailable' }); }
  }
  if (req.method === 'GET' && url.pathname === '/api/mastery') {
    const puuid = url.searchParams.get('puuid'), region = url.searchParams.get('region') || config.riotRegion;
    if (!puuid) return json(res, 400, { error: 'puuid_required' });
    try { return json(res, 200, { data: await topMastery(region, puuid, url.searchParams.get('count')), source: 'riot-api' }); } catch (error) { return json(res, 502, { error: 'mastery_unavailable', message: 'Data provider unavailable' }); }
  }
  if (req.method === 'GET' && url.pathname === '/api/live') {
    const summonerId = url.searchParams.get('summonerId'), region = url.searchParams.get('region') || config.riotRegion;
    if (!summonerId) return json(res, 400, { error: 'summonerId_required' });
    try { return json(res, 200, { data: await activeGame(region, summonerId), source: 'riot-api' }); } catch (error) { return json(res, 502, { error: 'live_game_unavailable', message: 'Data provider unavailable' }); }
  }
  if (req.method === 'GET' && url.pathname === '/api/league/entries') {
    const region = url.searchParams.get('region') || config.riotRegion;
    try { return json(res, 200, { data: await leagueEntries(region, url.searchParams.get('queue') || 'RANKED_SOLO_5x5', url.searchParams.get('tier') || 'DIAMOND', url.searchParams.get('division') || 'I', url.searchParams.get('page')), source: 'riot-api' }); } catch (error) { return json(res, 502, { error: 'league_entries_unavailable', message: 'Data provider unavailable' }); }
  }
  if (req.method === 'GET' && url.pathname === '/api/status') {
    try { return json(res, 200, { data: await platformStatus(url.searchParams.get('region') || config.riotRegion), source: 'riot-api' }); } catch (error) { return json(res, 502, { error: 'status_unavailable', message: 'Data provider unavailable' }); }
  }
  if (req.method === 'GET' && url.pathname === '/api/rotations') {
    try { return json(res, 200, { data: await championRotations(url.searchParams.get('region') || config.riotRegion), source: 'riot-api' }); } catch (error) { return json(res, 502, { error: 'rotations_unavailable', message: 'Data provider unavailable' }); }
  }
  if (req.method === 'GET' && url.pathname === '/api/clash/player') {
    const puuid = url.searchParams.get('puuid');
    if (!puuid) return json(res, 400, { error: 'puuid_required' });
    try { return json(res, 200, { data: await clashPlayer(url.searchParams.get('region') || config.riotRegion, puuid), source: 'riot-api' }); } catch (error) { return json(res, 502, { error: 'clash_unavailable', message: 'Data provider unavailable' }); }
  }
  if (req.method === 'GET' && url.pathname === '/api/item-build') {
    try {
      const build = await observedBuild(url.searchParams.get('champion') || '', url.searchParams.get('role'));
      const enemy = url.searchParams.get('enemy');
      let bootsRecommendation = null;
      if (enemy) {
        const roster = await riotChampions();
        const opponent = await ddragonChampion(roster.find(c => c.name === enemy).id);
        const suggestion = matchupBoots(opponent);
        const catalog = await ddragonJson('item.json');
        if (suggestion && catalog.data[suggestion.id]) bootsRecommendation = suggestion;
      }
      return json(res, 200, {...build, bootsRecommendation});
    }
    catch { return json(res, 502, {message:'Item statistics unavailable'}); }
  }
  if (req.method === 'GET' && url.pathname === '/api/counter-picks') {
    try { return json(res, 200, {rows:await counterPicks(url.searchParams.get('role'), url.searchParams.get('enemy') || '')}); }
    catch { return json(res, 503, {error:'counter_source_unavailable'}); }
  }
  if (req.method === 'GET' && url.pathname === '/api/recommendation') {
    const role = (url.searchParams.get('role') || 'TOP').toUpperCase(), enemy = url.searchParams.get('enemy');
    const champion = url.searchParams.get('champion');
    if (champion) {
      if (champion === enemy) return json(res,400,{error:'choose_different_champions'});
      try {
        const roster = await riotChampions();
        const details = name => ddragonChampion(roster.find(c => c.name === name).id);
        const [own, opponent] = await Promise.all([details(champion), enemy ? details(enemy) : null]);
        return json(res,200,{data:{champion,role,enemy,guide:laneGuide(own,opponent,role)}});
      } catch { return json(res,503,{error:'guide_unavailable'}); }
    }
    if (!['TOP','JUNGLE','MID','ADC','SUPPORT'].includes(role) || !enemy) return json(res, 400, { error: 'role_and_enemy_required' });
    try {
      const key = `recommendation:${role}:${enemy.toLowerCase()}`;
      const cached = cacheGet(key);
      const data = cached && cached.expires > Date.now() ? cached.data : await refreshRecommendation(role, enemy);
      return json(res, 200, { data, meta: { ...sourceStatus(), cache: Boolean(cached), externalRows: data.sources?.length || 0 } });
    } catch (error) { return json(res, 502, { error: 'sources_unavailable', message: 'Data provider unavailable' }); }
  }
  if (req.method === 'GET' && url.pathname === '/api/tft/composition-rates') {
    try { return json(res,200,await compositionRates()); }
    catch { return json(res,502,{message:'Ranked statistics unavailable'}); }
  }
  if (req.method === 'GET' && url.pathname === '/api/tft/boards') {
    try {return json(res,200,{rows:await boardGuides()});}
    catch {return json(res,502,{message:'Board guides unavailable'});}
  }
  if (req.method === 'GET' && url.pathname === '/api/tft/profile') {
    const gameName = url.searchParams.get('gameName'), tagLine = url.searchParams.get('tagLine'), region = url.searchParams.get('region') || config.riotRegion;
    if (!gameName || !tagLine) return json(res, 400, { error: 'gameName_and_tagLine_required' });
    try { return json(res, 200, { data: await tftProfile(region, gameName, tagLine), source: 'riot-tft-api' }); }
    catch (error) { return json(res, 502, { error: 'tft_unavailable', message: 'Data provider unavailable' }); }
  }
  return json(res, 404, { error: 'not_found' });
}
let activeRequests = 0;
const server = http.createServer({maxHeaderSize:16384, headersTimeout:10000, requestTimeout:15000, keepAliveTimeout:5000, connectionsCheckingInterval:5000}, async (req, res) => {
  const requestId = randomUUID();
  res.setHeader('X-Request-ID', requestId);
  res.once('finish', () => {
    const status = res.statusCode;
    if (status === 429 || status >= 500 || status === 404) {
      logEvent(status >= 500 ? 'error' : 'warn', 'http_status', {status, requestId});
    }
  });
  if (activeRequests >= 64) {
    res.setHeader('Retry-After', '5');
    return json(res, 503, {error:'server_busy'});
  }
  activeRequests++;
  try { await handler(req, res); }
  catch { if (!res.headersSent) json(res, 500, {error:'internal_error', message:'Data provider unavailable'}); }
  finally { activeRequests--; }
});
server.maxHeadersCount = 100;
server.maxRequestsPerSocket = 100;
if (process.env.NODE_ENV === 'production' && process.env.REQUIRE_RIOT_KEYS === 'true' &&
    (!credentials.key() || !credentials.key(true))) {
  throw Error('Faltan las credenciales obligatorias de League o TFT.');
}
const bindHost = process.env.BIND_HOST || (process.env.RENDER === 'true' ? '0.0.0.0' : '127.0.0.1');
server.listen(port, bindHost, () => {
  if (!credentials.key() && !credentials.key(true)) console.log('Data Dragon mode: player services require server credentials.');
  console.log(`Runesmith API listening on http://localhost:${server.address().port}`);
  if (automation.enabled) {
    runAutomation('startup');
    const timer = setInterval(() => runAutomation('interval'), config.autoRefreshInterval);
    timer.unref();
  }
});
