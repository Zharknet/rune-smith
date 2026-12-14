(() => {
const escapeHtml=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));

function barMarkup(rows) {
  if (!rows?.length) return '<div class="tft-empty">No data in available matches</div>';
  const max = Math.max(...rows.map(row => row.games), 1);
  return rows.map(row => `<div class="tft-bar"><div class="entry-head">
    ${row.image ? `<img src="${escapeHtml(row.image)}" width="32" height="32" tabindex="0" data-tooltip="${escapeHtml(row.name)}: ${escapeHtml(row.description || 'Trait description unavailable.')}" alt="${escapeHtml(row.name)}">` : ''}
    <b>${escapeHtml(row.name)}</b>${Number.isFinite(row.cost) ? `<em>${escapeHtml(row.cost)} gold</em>` : ''}
    <small>${escapeHtml(row.games)} games</small></div><span><i data-width="${row.games/max*100}"></i></span></div>`).join('');
}
function queueMarkup(data) {
  if (data.leagueUnavailable) return 'Rank unavailable';
  const labels = {RANKED_TFT:'Ranked TFT', RANKED_TFT_DOUBLE_UP:'Double Up', RANKED_TFT_TURBO:'Hyper Roll'};
  const queues = new Set(['RANKED_TFT','RANKED_TFT_DOUBLE_UP',...(data.league || []).map(entry => entry.queueType)]);
  return [...queues].map(type => {
    const entry = data.league?.find(row => row.queueType === type);
    const tier = entry?.tier;
    const icon = tier ? `<img width="66" height="66" src="https://opgg-static.akamaized.net/images/medals_new/${encodeURIComponent(tier.toLowerCase())}.png" alt="">` : '<svg class="unranked-emblem" aria-hidden="true" viewBox="0 0 100 100"><path fill="#334458" stroke="#8997aa" stroke-width="3" d="m15 29 19 8 16-13 16 13 19-8-10 27-25 24-25-24z"/><path fill="#152333" stroke="#718499" d="m50 34 15 11-3 13-12 12-12-12-3-13z"/><path stroke="#aebcc9" stroke-width="3" d="M44 52h12"/></svg>';
    const rank = tier ? `${tier} ${entry.rank || ''} · ${entry.leaguePoints ?? 0} LP` : entry?.ratedTier || 'Unranked';
    return `<figure>${icon}<figcaption><b>${escapeHtml(labels[type] || type)}</b><small>${escapeHtml(rank)}</small></figcaption></figure>`;
  }).join('');
}
function cup(place) {
  const tone = ['gold','silver','bronze'][place-1] || 'outline';
  return `<svg aria-hidden="true" class="placement-cup ${tone}" viewBox="0 0 24 24"><path d="M6 3h12v4c0 5-2.5 8-6 8S6 12 6 7z"/><path fill="none" d="M6 5H3v2q0 4 5 4m10-6h3v2q0 4-5 4m-4 4v5m-5 1h10"/></svg>`;
}
function unitStars(stars) {
  const level = Number(stars);
  if (!Number.isInteger(level) || level < 1 || level > 5) return '';
  return `<span class="hex-stars" role="img" aria-label="${level} stars">${'★'.repeat(level)}</span>`;
}
function hexBoard(units, recorded) {
  const cells = Array(28).fill(null);
  for (const unit of units) {
    let index = unit.cell;
    if (!recorded) {
      const order = unit.range >= 3 ? [24,21,27,22,26,23,25,17,14,20] : [3,2,4,1,5,0,6,10,9,11];
      index = order.find(i=>!cells[i]) ?? cells.findIndex(c=>!c);
    }
    if (index >= 0 && index < cells.length) cells[index] = unit;
  }
  return `<div class="hex-board">${[0,1,2,3].map(row=>`<div class="hex-row">${cells.slice(row*7,row*7+7).map(unit=>`<div class="hex-cell">${unit ? assetImage(unit,'hex-piece')+unitStars(unit.stars)+`<div class="hex-items">${(unit.items||[]).map(item=>assetImage(item,'equip-icon')).join('')}</div>` : ''}</div>`).join('')}</div>`).join('')}</div>`;
}
function tierMarkup(rows) {
  if (!rows.length) return 'Board guides unavailable.';
  const groups = new Map();
  for (const row of rows) {
    if (!groups.has(row.tier)) groups.set(row.tier, []);
    groups.get(row.tier).push(`<details class="tier-row"><summary><b>${escapeHtml(row.name)}</b><span class="comp-rates" data-guide="${escapeHtml(row.name)}"><span>Win rate <b>—</b></span><span>Pick rate <b>—</b></span></span></summary><div class="comp-detail">Recommended board${hexBoard(row.board,true)}</div></details>`);
  }
  return ['S','A','B','C','D'].filter(t=>groups.has(t)).map(t=>`<details class="comp-tier" data-tier="${t}"><summary><span class="tier-letter" aria-hidden="true">${t}</span><b>Tier ${t}</b><small>${groups.get(t).length} compositions</small></summary>${groups.get(t).join('')}</details>`).join('');
}
function assetImage(asset,className) {
  const name = escapeHtml(asset.name);
  const description = asset.description || 'Description unavailable for this patch.';
  return asset.image ? `<img loading="lazy" class="${className}" src="${escapeHtml(asset.image)}" alt="${name}" tabindex="0" data-tooltip="${name}: ${escapeHtml(description)}">` : `<small>${name}</small>`;
}
function usageTable(rows, unitTable) {
  if (!rows?.length) return '<div class="tft-empty">No data in available matches</div>';
  const body = rows.map(row => `<tr><td><div class="usage-name">${assetImage(row,'usage-icon')}<div>${escapeHtml(row.name)}${row.cost != null ? `<small>${escapeHtml(row.cost)} gold</small>` : ''}</div></div></td><td>${escapeHtml(row.games)}</td>${unitTable ? `<td>${row.average == null ? '—' : '#' + row.average.toFixed(2)}</td>` : ''}</tr>`).join('');
  return `<table class="usage-table"><thead><tr><th>${unitTable?'Champion':'Item'}</th><th>${unitTable?'Games':'Equipped'}</th>${unitTable?'<th>Avg. rank</th>':''}</tr></thead><tbody>${body}</tbody></table>`;
}
function matchMarkup(match) {
  const board = match.units.map(unit => `<div class="board-unit"><strong aria-label="${Number(unit.stars)} stars">${'★'.repeat(Math.min(5,Math.max(0,Number(unit.stars)||0)))}</strong>${assetImage(unit,'board-icon',unit.items.map(item=>item.name).join(', '))}<div class="equipped">${unit.items.map(item => assetImage(item,'equip-icon','Equipped by '+unit.name)).join('')}</div></div>`).join('');
  const players = match.players.map(player => `<li class="${player.self?'own-player':''}"><small>#${escapeHtml(player.placement)}</small> ${escapeHtml(player.name)}</li>`).join('');
  const duration = Math.floor(match.duration || 0);
  const queue = {1100:'Ranked',1090:'Normal',1160:'Double Up',1130:'Hyper Roll'}[match.queue] || 'TFT';
  return `<details class="match-board history-layout"><summary><header><b>${cup(match.placement)} #${escapeHtml(match.placement)}</b><span>${escapeHtml(queue)} · Level ${escapeHtml(match.level)}</span>${duration ? `<span>${Math.floor(duration/60)}:${String(duration%60).padStart(2,'0')}</span>` : ''}<time>${new Date(match.date).toLocaleDateString('en-US')}</time></header><div class="board-details"><div class="unit-line">${board}</div><ol aria-label="Players by placement">${players}</ol></div></summary><small>Suggested layout by attack range. Match history does not include hex positions.</small>${hexBoard(match.units,false)}</details>`;
}
function renderTft(data){const account=data.account||{},icon=data.summoner?.profileIcon;
  document.querySelector('#tftProfile').innerHTML=`<div class="tft-identity">${icon ? `<img class="tft-avatar" src="${escapeHtml(icon)}" alt="Profile icon">` : ''}<div><h3>${escapeHtml(account.gameName)}</h3><small>#${escapeHtml(account.tagLine)}</small><p>Level ${escapeHtml(data.summoner?.level ?? '—')}</p></div></div><div class="tft-stat-grid">${queueMarkup(data)}</div>`;
  document.querySelector('#tftUnits').innerHTML=usageTable(data.topUnits,true);
  document.querySelector('#tftItems').innerHTML=usageTable(data.topItems,false);
  const traits = document.querySelector('#tftTraits');
  traits.innerHTML = barMarkup(data.topTraits);
  for (const bar of traits.querySelectorAll('[data-width]')) bar.style.width = Number(bar.dataset.width) + '%';
  document.querySelector('#tftMatchCount').textContent=`${data.matches.length} MATCHES`;
  document.querySelector('#tftMatches').innerHTML=data.matches.map(matchMarkup).join('') || '<div class="tft-empty">No matches available</div>';
  }
const startTftQuery = profileCooldown(document.querySelector('#tftProfileForm button[type=submit]'), 'tft');
document.querySelector('#tftProfileForm').addEventListener('submit',async event=>{event.preventDefault();if (!document.querySelector('#tftGameName').value.trim() || !document.querySelector('#tftTagLine').value.trim() || !startTftQuery()) return;const status=document.querySelector('#tftStatus');status.classList.remove('tft-error');status.textContent='Loading TFT profile…';try{const params=new URLSearchParams({gameName:document.querySelector('#tftGameName').value,tagLine:document.querySelector('#tftTagLine').value,region:document.querySelector('#tftRegion').value});const response=await fetch(`/api/tft/profile?${params}`);const payload=await response.json();if(!response.ok)throw new Error(payload.message||'Could not load account');renderTft(payload.data);status.textContent='TFT profile updated.';}catch(error){const message=error.message||'Could not load account';status.textContent=`Could not load account: ${message}`;status.classList.add('tft-error');['#tftProfile','#tftUnits','#tftItems','#tftTraits','#tftMatches'].forEach(selector=>{const el=document.querySelector(selector);if(el)el.innerHTML=`<div class="tft-empty tft-error-box">${escapeHtml(message)}<br><small>Check the Riot ID and TFT API key.</small></div>`;});}});
async function loadGuides() {
  const list = document.querySelector('#tftTierlist');
  try {
    const {rows} = await (await fetch('/api/tft/boards')).json();
    list.innerHTML=tierMarkup(rows || []);
    if (!rows?.length) return;
    try {
      const {boards, counts} = await (await fetch('/api/tft/composition-rates')).json();
      if (!boards) throw Error();
      for (const el of list.querySelectorAll('[data-guide]')) {
        const row = counts[el.dataset.guide];
        if (!row) continue;
        const [win,pick] = el.querySelectorAll('b');
        win.textContent = row.plays ? (100*row.wins/row.plays).toFixed(1)+'%' : '—';
        pick.textContent = (100*row.plays/boards).toFixed(1)+'%';
      }
    } catch { list.querySelectorAll('.comp-rates').forEach(el => el.setAttribute('aria-label','Ranked statistics unavailable')); }
  } catch { list.textContent='Board guides unavailable.'; }
}
loadGuides();

})();
