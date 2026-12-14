function renderRuneLibrary(runes) {
  const grid = document.querySelector('#runeTreeGrid');
  if (!grid || !runes?.length) return;
  grid.innerHTML = runes.map(tree => `<article class="rune-tree-card"><div class="rune-tree-head"><img src="${htmlText(tree.icon)}" alt="${htmlText(tree.name)}"><strong>${htmlText(tree.name)}</strong></div>${tree.slots.flat().map(rune => `<div class="rune-tree-rune"><img src="${htmlText(rune.icon)}" alt="${htmlText(rune.name)}"><span title="${htmlText(rune.name)}">${htmlText(rune.name)}</span></div>`).join('')}</article>`).join('');
}
async function loadGameAssets() {
  try {
    const response = await fetch('/api/assets', { headers: { accept: 'application/json' } });
    if (!response.ok) return;
    const payload = await response.json();
    window.runesmithAssets = payload.data;
    const assetsText = document.querySelector('#assetsText');
    if (assetsText) assetsText.textContent = `${payload.data.champions.length} champs · ${payload.data.items.length} items`;
    renderRuneLibrary(payload.data.runes);
    if (typeof window.refreshRecommendedRunes === 'function') window.refreshRecommendedRunes();
    if (typeof window.setChampionCatalog === 'function') window.setChampionCatalog(payload.data.champions.map(champion => ({ name: champion.name, key: champion.id, color: '#2b4354', emoji: '✦' })));
  } catch { /* keep the lightweight offline icons */ }
}
async function loadProfileFromQuery() {
  const params = new URLSearchParams(location.search);
  const gameName = params.get('gameName'), tagLine = params.get('tagLine');
  if (!gameName || !tagLine) return;
  try {
    const response = await fetch(`/api/player?region=${encodeURIComponent(params.get('region') || 'europe')}&gameName=${encodeURIComponent(gameName)}&tagLine=${encodeURIComponent(tagLine)}`);
    if (!response.ok) return;
    const { data } = await response.json();
    const avatar = document.querySelector('#profileAvatar');
    const name = document.querySelector('#profileName');
    if (avatar && data.summoner?.profileIcon) avatar.src = data.summoner.profileIcon;
    if (name) name.textContent = `${data.account.gameName}#${data.account.tagLine}`;
  } catch { /* profile remains the local workspace identity */ }
}
window.gameAssetsReady = loadGameAssets();
loadProfileFromQuery();

async function refreshPatch() {
  try {
    const response = await fetch('/api/patch', {cache:'no-store'});
    if (response.ok) document.querySelector('#patchVersion').textContent = 'PATCH ' + (await response.json()).patch;
  } catch { /* Retain the last confirmed patch while offline. */ }
}
refreshPatch();
setInterval(refreshPatch, 15 * 60 * 1000);
