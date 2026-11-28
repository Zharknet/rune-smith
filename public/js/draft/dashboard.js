function dashboardText(value) {
  return String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'})[c]);
}
const $ = selector => document.querySelector(selector);
const apiJson = async path => { const response = await fetch(path, { headers: { accept: 'application/json' } }); if (!response.ok) throw new Error(`${response.status}`); return response.json(); };
function championName(id) { return window.runesmithAssets?.champions?.find(c => String(c.key) === String(id))?.name || `Champion ${dashboardText(id)}`; }
function setProfileStatus(text, tone = 'fresh') { const el = $('#profileStatus'); if (el) { el.textContent = text; el.className = tone; } }
function renderPlayer(data) {
  const icon = data.summoner?.profileIcon || 'https://ddragon.leagueoflegends.com/cdn/14.20.1/img/profileicon/29.png';
  const box = $('#competitiveRank');
  const queues = {RANKED_SOLO_5x5: 'Solo/Duo', RANKED_FLEX_SR: 'Ranked Flex'};
  box.replaceChildren();
  for (const [queue, label] of Object.entries(queues)) {
    const entry = data.leagues?.find(row => row.queueType === queue);
    if (!entry) continue;
    const badge = document.createElement('figure');
    const image = document.createElement('img');
    image.src = 'https://opgg-static.akamaized.net/images/medals_new/' + encodeURIComponent(entry.tier.toLowerCase()) + '.png';
    image.alt = '';
    image.width = image.height = 72;
    image.onerror = () => image.hidden = true;
    const line = document.createElement('figcaption');
    line.textContent = label + ' · ' + entry.tier + ' ' + entry.rank + ' · ' + entry.leaguePoints + ' LP';
    badge.append(image, line);
    box.append(badge);
  }
  if (!box.childElementCount) box.textContent = data.serviceErrors?.some(e => e.service === 'league')
    ? 'Rank unavailable.' : 'Unranked this season.';
  $('#playerSummary').className = 'player-summary';
  $('#playerSummary').innerHTML = `<img class="player-icon" src="${dashboardText(icon)}" alt="Profile icon"><div><strong>${dashboardText(data.account.gameName)}#${dashboardText(data.account.tagLine)}</strong><small>Level ${dashboardText(data.summoner.level)}</small></div>`;
}
function renderMastery(rows) {
  const list = (rows || []).slice(0, 5).map(row => { const asset = window.runesmithAssets?.champions?.find(c => String(c.key) === String(row.championId)); return `<div class="mastery-row">${asset ? `<img src="${asset.image}" alt="${asset.name}">` : '<span class="console-icon">✦</span>'}<b>${asset?.name || championName(row.championId)}</b><span>${Number(row.championPoints || 0).toLocaleString('en-US')} pts</span></div>`; }).join('');
  $('#masteryList').innerHTML = list || '<div class="empty-line">No mastery data available.</div>';
}
const legacyItemNames={6333:"Death's Dance",3153:'Blade of The Ruined King',3181:'Hullbreaker',6672:'Kraken Slayer',3026:'Guardian Angel',3047:'Plated Steelcaps',3340:'Stealth Ward',3078:'Trinity Force',3071:'Black Cleaver',1036:'Long Sword',2055:'Control Ward',3364:'Oracle Lens',3145:'Hextech Rocketbelt',3175:"Spellslinger's Shoes",4645:'Shadowflame',3100:'Lich Bane',6655:"Luden's Companion",6675:'Navori Flickerblade',1018:'Cloak of Agility',1086:"Doran's Bow",3871:"Zaz'Zak's Realmspike",3877:'Bloodsong',3142:"Youmuu's Ghostblade",3009:'Boots of Swiftness',3179:'Umbral Glaive',6699:'Voltaic Cyclosword',1029:'Cloth Armor',1056:"Doran's Ring",3087:'Statikk Shiv',3165:'Morellonomicon',6653:"Liandry's Torment",1058:'Needlessly Large Rod',3121:'Fimbulwinter',3302:'Terminus',3110:'Frozen Heart',1011:"Giant's Belt",1055:"Doran's Blade",3072:'Bloodthirster',6676:'The Collector',3123:"Executioner's Calling",3031:'Infinity Edge',3032:'Yun Tal Wildarrows',1063:"Doran's Shield",3870:'Dream Maker',3190:'Locket of the Iron Solari',3076:'Bramble Vest',1057:'Negatron Cloak',3040:"Seraph's Embrace",3041:"Mejai's Soulstealer",3042:'Muramana',3044:'Phage',3082:"Warden's Mail",3091:"Wit's End",3108:'Fiendish Codex',3137:'Cryptbloom',3161:'Spear of Shojin',3173:'Chainlaced Crushers',3748:'Titanic Hydra',4005:'Imperial Mandate',4630:'Blighting Jewel',4633:'Riftmaker',6616:'Staff of Flowing Water',6631:'Stridebreaker',6664:'Hollow Radiance',6670:'Noonquiver',2421:"Shattered Armguard",2512:'Fiendhunter Bolts',2524:'Bandlepipes',2525:'Protoplasm Harness',3109:"Knight's Vow",6694:"Serylda's Grudge",1004:'Faerie Charm',1120:"Doran's Helm"};
Object.assign(legacyItemNames,{3363:'Farsight Alteration',4401:'Force of Nature',3111:'Mercury’s Treads',6665:'Jak’Sho, The Protean',3211:'Spectre’s Cowl',2510:'Dusk and Dawn',2517:'Endless Hunger',3139:'Mercurial Scimitar',6610:'Sundered Sky',3065:'Spirit Visage',3504:'Ardent Censer',3508:'Essence Reaver',4646:'Stormsurge',6690:'Rectrix',6696:'Axiom Arc',6697:'Hubris',3094:'Rapid Firecannon',3814:'Edge of Night',3869:'Celestial Opposition',2504:'Kaenic Rookern',6673:'Immortal Shieldbow',3035:'Last Whisper',3146:'Hextech Gunblade',3152:'Hextech Rocketbelt',3046:'Phantom Dancer',3033:'Mortal Reminder',1043:'Recurve Bow',3118:'Malignance',3020:'Sorcerer’s Shoes',3114:'Forbidden Idol',3116:'Rylai’s Crystal Scepter',3036:'Lord Dominik’s Regards',3006:'Berserker’s Greaves',3168:'Immortal Path',3135:'Void Staff',2003:'Health Potion',2019:'Steel Sigil',2065:'Shurelya’s Battlesong',2523:'Hexoptics C44',3040:'Seraph’s Embrace',3085:'Runaan’s Hurricane',3095:'Stormrazor',3113:'Aether Wisp',3124:'Guinsoo’s Rageblade',3144:'Scout’s Slingshot',1037:'Pickaxe',1038:'B. F. Sword',1053:'Vampiric Scepter',6692:'Eclipse',1101:'Mosstomper Seedling',3802:'Lost Chapter',3133:'Caulfield’s Warhammer',3051:'Hearthbound Axe',2022:'Glowing Mote',3866:'Runic Compass',1001:'Boots',1026:'Blasting Wand',1028:'Ruby Crystal',1052:'Amplifying Tome',1082:'Dark Seal',1083:'Vampiric Scepter',2420:'Shattered Armguard',2422:'Slightly Magical Footwear',2502:'Unending Despair',2503:'Blackfire Torch',2530:'Diadem of Songs',3050:'Zeke’s Convergence',3053:'Sterak’s Gage',3057:'Sheen',3067:'Kindlegem',3068:'Sunfire Aegis',3074:'Ravenous Hydra',3075:'Thornmail',3084:'Heartsteel',3089:'Rabadon’s Deathcap',3107:'Redemption',3143:'Randuin’s Omen',3157:'Zhonya’s Hourglass',3158:'Ionian Boots of Lucidity',3171:'Crimson Lucidity',3172:'Gunmetal Greaves',3330:'Scarecrow Effigy',3742:'Dead Man’s Plate',3871:'Zaz’Zak’s Realmspike',3876:'Solstice Sleigh',4629:'Cosmic Drive',4632:'Verdant Barrier',6617:'Moonstone Renewer',6620:'Echoes of Helia',6662:'Iceborn Gauntlet',8020:'Abyssal Mask'});
function itemAsset(id) { const normalized=Number(id); if (!Number.isFinite(normalized) || normalized <= 0) return null; const catalog=window.runesmithAssets?.items?.find(item => String(item.id) === String(id)); if (catalog) return catalog; return { id: normalized, name: `Item ${normalized}`, image: `https://ddragon.leagueoflegends.com/cdn/${window.runesmithAssets?.version || '16.23.1'}/img/item/${normalized}.png` }; }
function runeAsset(id) { return (window.runesmithAssets?.runes || []).flatMap(tree => tree.slots.flat()).find(rune => String(rune.id) === String(id)); }
function itemStrip(player) { return Array.from({ length: 7 }, (_, index) => itemAsset(player?.[`item${index}`])).filter(Boolean).map(item => `<span class="match-item-wrap" tabindex="0" data-item-id="${item.id}" data-tooltip="${item.name.replace(/"/g, '&quot;')}" title="${item.name.replace(/"/g, '&quot;')}"><img src="${dashboardText(item.image)}" alt="${dashboardText(item.name)}" loading="lazy"></span>`).join(''); }
function runeStrip(player) { return (player?.perks?.styles || []).flatMap(style => style.selections || []).slice(0, 6).map(selection => { const rune = runeAsset(selection.perk); return rune ? `<img src="${dashboardText(rune.icon)}" alt="${dashboardText(rune.name)}" title="${dashboardText(rune.name)}">` : ''; }).join(''); }
function playerDisplayName(player) { return player?.riotIdGameName || player?.summonerName || player?.riotId || 'Player'; }
function playerCard(player) { const asset=window.runesmithAssets?.champions?.find(champion=>String(champion.key)===String(player.championId)); return `<div class="team-player"><img class="team-champion" src="${asset?.image || ''}" alt="${asset?.name || 'Champion'}" loading="lazy"><div class="team-player-name"><b>${dashboardText(playerDisplayName(player))}</b><small>${asset?.name || championName(player.championId)} · ${player.kills ?? 0}/${player.deaths ?? 0}/${player.assists ?? 0}</small></div><div class="team-items">${itemStrip(player) || '<span class="no-items">—</span>'}</div></div>`; }
function teamPanel(players, title, won) { return `<div class="team-panel"><div class="team-title"><strong>${title}</strong><span class="${won?'team-win':'team-loss'}">${won?'VICTORY':'DEFEAT'}</span></div>${players.map(playerCard).join('')}</div>`; }
function renderMatches(details, ids, puuid) {
  const cards = (details || []).map((match, index) => { const info=match.info||{}, participants=info.participants||[], player=participants.find(p=>p.puuid===puuid)||participants[0], playerAsset=window.runesmithAssets?.champions?.find(champion=>String(champion.key)===String(player?.championId)), teams=[participants.filter(p=>p.teamId===100),participants.filter(p=>p.teamId===200)], date=info.gameStartTimestamp?new Date(info.gameStartTimestamp).toLocaleDateString('en-US',{day:'2-digit',month:'short'}):'—', duration=info.gameDuration?`${Math.floor(info.gameDuration/60)}m ${info.gameDuration%60}s`:'—'; return `<details class="match-card" ${index===0?'open':''}><summary><i class="match-result ${player?.win?'win':''}"></i><span class="match-summary-champion"><img class="summary-champion" src="${playerAsset?.image || ''}" alt="${playerAsset?.name || 'Champion'}" loading="lazy"><span>${player?championName(player.championId):'Match'}</span></span><span>${info.queueId===420?'Ranked Solo':'League match'}</span><span>${date} · ${duration}</span><b>${player?.win?'VICTORY':'DEFEAT'}</b></summary><div class="match-detail"><div class="match-columns">${teamPanel(teams[0],'BLUE TEAM',teams[0][0]?.win)}${teamPanel(teams[1],'RED TEAM',teams[1][0]?.win)}</div><div class="player-loadout"><div><label>PLAYER BUILD · ${dashboardText(playerDisplayName(player))}</label><div class="match-items">${itemStrip(player)||'<small>No item data</small>'}</div></div><div><label>RUNES</label><div class="match-runes">${runeStrip(player)||'<small>No rune data</small>'}</div></div></div></div></details>`; }).join('');
  $('#matchesList').innerHTML = cards || (ids || []).slice(0, 10).map(id => `<div class="match-row"><i class="match-result"></i><b>${dashboardText(id)}</b><small>DETAIL PENDING</small></div>`).join('') || '<div class="empty-line">No recent matches.</div>';
  $('#matchesCount').textContent = `${(ids || []).length} MATCHES`;
}
const startProfileQuery = profileCooldown($('#loadProfileBtn'), 'draft');
async function syncAccount() {
  const gameName = $('#riotGameName').value.trim(), tagLine = $('#riotTagLine').value.trim(), region = $('#riotRegion').value;
  if (!gameName || !tagLine || !startProfileQuery()) return;
  $('#competitiveRank').textContent = 'Loading ranks…';
  setProfileStatus('● SYNCING', 'syncing');
  try {
    const { data: profile } = await apiJson(`/api/player?region=${encodeURIComponent(region)}&gameName=${encodeURIComponent(gameName)}&tagLine=${encodeURIComponent(tagLine)}`);
    renderPlayer(profile); renderMastery(profile.mastery);
    const matchIds = await apiJson(`/api/matches?region=${encodeURIComponent(region)}&puuid=${encodeURIComponent(profile.account.puuid)}&count=10`).then(x => x.data).catch(() => []);
    const details = await Promise.all(matchIds.map(id => apiJson(`/api/matches/${encodeURIComponent(id)}?region=${encodeURIComponent(region)}`).then(x => x.data).catch(() => null)));
    await window.gameAssetsReady;
    renderMatches(details.filter(Boolean), matchIds, profile.account.puuid);
    setProfileStatus('● SYNCED', 'fresh');
  } catch (error) {
    $('#competitiveRank').textContent = 'Rank unavailable.';
    setProfileStatus('● ERROR', 'error');
    $('#playerSummary').innerHTML = `<span class="console-icon">!</span><div><strong>Could not load profile</strong><small>Check the Riot ID, region and API key. (${dashboardText(error.message)})</small></div>`;
  }
}
$('#draftProfileForm').addEventListener('submit', event => {
  event.preventDefault();
  syncAccount();
});
