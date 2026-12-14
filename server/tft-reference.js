import { download } from './outbound.js';
// CommunityDragon publishes the game strings under the Data Dragon patch number.
let currentPatch, pending;
export function tftDescriptions(version) {
  const patch = version.split('.').slice(0,2).join('.');
  if (currentPatch !== patch || !pending) {
    currentPatch = patch;
    pending = load(patch).catch(() => { pending = null; return new Map(); });
  }
  return pending;
}
function plain(source, values = {}) {
  return String(source || '').split(/<TFTTrackerLabel>|<row>/i)[0]
    .replace(/@([\w:]+)(?:\*(\d+))?@/g, (_, key, scale) =>
      typeof values?.[key] === 'number' ? String(Number((values[key]*(Number(scale)||1)).toFixed(2))) : '¤')
    .replace(/%i:[^%]+%/g,'').replace(/\\n|<br\s*\/?>/gi,' ').replace(/<[^>]+>/g,'')
    .replace(/&nbsp;/g,' ').replace(/\(\s*\)/g,'').replace(/\s+/g,' ')
    .replace(/ for ¤ seconds?/gi,' temporarily').replace(/ by ¤%?/gi,'')
    .replace(/¤%?/g,'').replace(/\s+([,.])/g,'$1').replace(/\s+/g,' ').trim();
}
async function load(patch) {
  const res = await download('https://raw.communitydragon.org/'+patch+'/cdragon/tft/en_us.json',{signal:AbortSignal.timeout(60000)});
  if (!res.ok) throw Error('TFT descriptions unavailable');
  const data = await res.json(), result = new Map();
  const items = new Map(data.items.map(i=>[i.apiName,i]));
  for (const i of data.items) {
    const base = i.desc ? i : items.get(i.apiName.replace(/^DA_/,'TFT_Item_'));
    if (base?.desc) result.set(i.apiName.toLowerCase(),{description:plain(base.desc,base.effects)});
  }
  for (const set of Object.values(data.sets)) {
    for (const u of set.champions || []) {
      if (u.ability?.desc) result.set(u.apiName.toLowerCase(),{
        description:[u.ability.name,plain(u.ability.desc)].filter(Boolean).join(' — '), range:u.stats?.range
      });
    }
    for (const t of set.traits || []) {
      const thresholds = (t.effects || []).map(e=>e.minUnits).filter(Boolean);
      if(t.desc) result.set(t.apiName.toLowerCase(),{description:plain(t.desc)+(thresholds.length?' Active at '+thresholds.join(' / ')+' units.':'')});
    }
  }
  return result;
}
export function guideRows(html, units, items) {
  const rows = new Map();
  for (const chunk of html.replace(/\\"/g,'"').split('"compSlug":').slice(1)) {
    const board = chunk.match(/"finalComp":(\[[\s\S]*?\])\s*,"id":/);
    const title = chunk.match(/"metaTitle":"([^"<>]+)"/), tier = chunk.match(/"tier":"([SABCD])"/);
    if (!board || !title || !tier || rows.has(title[1])) continue;
    try {
      const pieces = JSON.parse(board[1]).filter(p=>units.has(p.apiName.toLowerCase()) && Number.isInteger(p.boardIndex) && p.boardIndex>=0 && p.boardIndex<28);
      if (pieces.length) rows.set(title[1], {name:title[1],tier:tier[1],set:Number(chunk.match(/"set":(\d+)/)?.[1]),carry:chunk.match(/"mainChampion":\{"apiName":"([^"]+)"/)?.[1]?.toLowerCase(),board:pieces.map(p=>({
        ...units.get(p.apiName.toLowerCase()), id:p.apiName.toLowerCase(), cell:p.boardIndex, stars:p.stars,
        items:(p.items || []).map(id=>items.get(id.toLowerCase()) || {name:id.replace(/^DA_/,'')})
      }))});
    } catch { continue; }
  }
  return [...rows.values()];
}
