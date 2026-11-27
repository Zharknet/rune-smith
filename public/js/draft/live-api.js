let draftRequest = 0;

function showDraftStatus(message) {
  setMessage();
  document.querySelector('#alternativesList').textContent = message;
  document.querySelector('#recBody').textContent = message;
  document.querySelector('#recHeading').textContent = selected.name;
  document.querySelector('#recSubheading').textContent = activeRole;
  document.querySelector('#winrateValue').textContent = '—';
  document.querySelector('#winrateDelta').textContent = '';
}

async function selectCounter(candidates, champion) {
  const row = candidates.find(entry => entry.champion === champion);
  if (!row || !selected || ownChampion) return;
  const profile = scrapedFallbackProfiles[champion] || genericProfile(champion);
  const role = activeRole, enemy = selected.name;
  const record = roleMatchups[role][enemy] = {
    ...profile, ...row, candidates, alternatives: candidates, items: [], build: null, runes: [], runeSelections:null
  };
  updateRecommendation();
  await loadRecordBuild(record,champion,role);
  if (!ownChampion && activeRole === role && selected?.name === enemy && currentRecommendation() === record) updateRecommendation();

}

async function requestLiveRecommendation() {
  const serial = ++draftRequest, role = activeRole, enemy = selected?.name;
  if (!enemy || ownChampion) return;
  const current = () => !ownChampion && serial === draftRequest && selected?.name === enemy && activeRole === role;
  try {
    const response = await fetch('/api/counter-picks?' + new URLSearchParams({role, enemy}));
    if (!response.ok) throw new Error();
    const payload = await response.json();
    const rows = (payload.rows || []).filter(row => champions.some(c => c.name === row.champion));
    if (!current()) return;
    if (rows.length) selectCounter(rows, rows[0].champion);
    else {
      const local = roleDefaults[role];
      const names = [local.champion,...local.alternatives.map(a=>a.champion)].filter(name=>cleanLabel(name)!==cleanLabel(enemy));
      if (names.length) selectCounter([...new Set(names)].map(champion=>({champion,win:'—',local:true})),names[0]);
      else showDraftStatus('No picks available for this matchup.');
    }
  } catch {
    if (current()) showDraftStatus('Matchup statistics are unavailable.');
  }
}

async function loadRecordBuild(record, champion, role) {
  try {
    const response = await fetch('/api/item-build?' + new URLSearchParams({champion, role, ...(selected?.name ? {enemy:selected.name} : {})}));
    if (!response.ok) throw new Error();
    record.build = await response.json();
    await window.gameAssetsReady;
    const page = record.build.loadout?.runePage;
    const trees = window.runesmithAssets?.runes || [];
    const primary = trees.find(t => t.id === page?.primary_page_id);
    const secondary = trees.find(t => t.id === page?.secondary_page_id);
    if (primary && secondary) {
      const names = (tree, ids) => ids.map(id => tree.slots.flat().find(r => r.id === id)?.name).filter(Boolean);
      const main = names(primary,page.primary_rune_ids), minor = names(secondary,page.secondary_rune_ids);
      if (main.length === 4 && minor.length === 2) {
        record.runeSelections = {primaryTree:primary.name,secondaryTree:secondary.name,primary:main,secondary:minor};
        record.runes = [main[0],secondary.name];
      }
    }
    record.items = (record.build['Core builds']?.[0]?.ids || []).map(id => itemAsset(id).name);
  } catch { record.build = {}; }
}
