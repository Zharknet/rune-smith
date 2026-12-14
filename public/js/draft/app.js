function htmlText(value) {
  return String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'})[c]);
}
document.addEventListener('error', event => {
  const img = event.target;
  if (!(img instanceof HTMLImageElement)) return;
  if (img.closest('.asset-frame')) {
    img.hidden = true;
    if (img.nextElementSibling) img.nextElementSibling.hidden = false;
  } else if (img.closest('.match-item-wrap')) img.replaceWith(document.createTextNode(img.alt));
  else if (img.closest('.role')) img.hidden = true;
}, true);
const champions = [
  {name:'Gnar', key:'gnar', color:'#b77950', emoji:'◒'}, {name:'Aatrox',key:'aatrox',color:'#9e3545',emoji:'✦'}, {name:'Camille',key:'camille',color:'#407e9b',emoji:'◈'}, {name:'Darius',key:'darius',color:'#963e48',emoji:'◉'}, {name:'Fiora',key:'fiora',color:'#6683ae',emoji:'✧'}, {name:'Jax',key:'jax',color:'#6b5b65',emoji:'⚔'}, {name:'Kennen',key:'kennen',color:'#b9633c',emoji:'ϟ'}, {name:'Malphite',key:'malphite',color:'#718a82',emoji:'◆'}, {name:'Mordekaiser',key:'mordekaiser',color:'#6c738e',emoji:'♜'}, {name:'Ornn',key:'ornn',color:'#85674f',emoji:'♨'}, {name:'Renekton',key:'renekton',color:'#a44342',emoji:'≋'}, {name:'Riven',key:'riven',color:'#6d8d9e',emoji:'⌁'}
];
const roles = [{id:'TOP',icon:'top'},{id:'JUNGLE',icon:'jungle'},{id:'MID',icon:'middle'},{id:'ADC',icon:'bottom'},{id:'SUPPORT',icon:'utility'}];
const matchup = {Gnar:{champion:'Camille',win:'57.8%',delta:'+4.9%',items:['Trinity Force','Ravenous Hydra','Sterak’s Gage'],runes:['Conqueror','Resolve'],advice:'Track Gnar’s rage. Freeze near your tower and trade after <b>Q · Boomerang Throw</b>, just before he transforms.'},Aatrox:{champion:'Fiora',win:'54.2%',delta:'+2.7%',items:['Ravenous Hydra','Stridebreaker','Death’s Dance'],runes:['Conqueror','Resolve'],advice:'Target side vitals. Save <b>W · Riposte</b> for the third Q and take short trades when Aatrox misses the sweet spot.'},Camille:{champion:'Jax',win:'53.6%',delta:'+1.9%',items:['Trinity Force','Sundered Sky','Sterak’s Gage'],runes:['Lethal Tempo','Resolve'],advice:'Play for two items. Save <b>E · Counter Strike</b> for the second Q and punish the leap with a short trade.'},Darius:{champion:'Gnar',win:'52.9%',delta:'+1.4%',items:['Black Cleaver','Stridebreaker','Sterak’s Gage'],runes:['Fleet Footwork','Resolve'],advice:'Deny Darius his fifth stack. Keep your distance with <b>W · Hyper</b> and reposition when his E is down.'}};
const fallback={champion:'Ornn',win:'51.8%',delta:'+0.8%',items:['Sunfire Aegis','Jak’Sho','Thornmail'],runes:['Grasp','Inspiration'],advice:'Keep the lane stable and save your mobility for the enemy engage.'};
const roleDefaults={TOP:{...fallback,alternatives:[{champion:'Malphite',win:'50.9%'},{champion:'Ornn',win:'50.5%'},{champion:'Shen',win:'50.1%'},{champion:'Poppy',win:'49.8%'}]},JUNGLE:{champion:'Jarvan IV',win:'52.4%',delta:'+1.6%',items:['Sundered Sky','Black Cleaver','Sterak’s Gage'],runes:['Conqueror','Inspiration'],advice:'Choose an early pressure route. Force Flash and return for another gank.',alternatives:[{champion:'Vi',win:'51.8%'},{champion:'Sejuani',win:'51.2%'},{champion:'Xin Zhao',win:'50.9%'},{champion:'Wukong',win:'50.4%'}]},MID:{champion:'Ahri',win:'53.1%',delta:'+1.8%',items:['Luden’s Companion','Shadowflame','Zhonya’s Hourglass'],runes:['Electrocute','Inspiration'],advice:'Push for lane priority and save Charm until the opponent loses Flash.',alternatives:[{champion:'Syndra',win:'52.6%'},{champion:'Orianna',win:'52.1%'},{champion:'Aurelion Sol',win:'51.7%'},{champion:'Viktor',win:'51.3%'}]},ADC:{champion:'Caitlyn',win:'52.8%',delta:'+1.5%',items:['Infinity Edge','Rapid Firecannon','Lord Dominik’s Regards'],runes:['Fleet Footwork','Inspiration'],advice:'Use your range to control the wave and take turret plates.',alternatives:[{champion:'Jinx',win:'52.2%'},{champion:'Ashe',win:'51.7%'},{champion:'Varus',win:'51.4%'},{champion:'Kai’Sa',win:'51.1%'}]},SUPPORT:{champion:'Nautilus',win:'53.4%',delta:'+2.1%',items:['Locket of the Iron Solari','Knight’s Vow','Zeke’s Convergence'],runes:['Aftershock','Inspiration'],advice:'Save your hook until the opponent has used their mobility.',alternatives:[{champion:'Leona',win:'52.9%'},{champion:'Blitzcrank',win:'52.3%'},{champion:'Rakan',win:'51.9%'},{champion:'Braum',win:'51.5%'}]}};
const roleMatchups=Object.fromEntries(Object.keys(roleDefaults).map(role=>[role,{}]));
Object.entries(matchup).forEach(([enemy,data])=>{roleMatchups.TOP[enemy]={...data,alternatives:[{champion:data.champion,win:data.win},{champion:'Ornn',win:'50.8%'},{champion:'Camille',win:'50.4%'},{champion:'Gnar',win:'49.9%'},{champion:'Malphite',win:'49.6%'}]};});
let activeRole='TOP', selected=null, ownChampion=null, pickingOwn=false;
const roleRow=document.querySelector('#roleRow'), selectButton=document.querySelector('#championSelectButton'), options=document.querySelector('#championOptions'), selectLabel=document.querySelector('#championSelectLabel'), input=document.querySelector('#championSearch');
window.setChampionCatalog=function(catalog){if(!Array.isArray(catalog)||!catalog.length)return;champions.splice(0,champions.length,...catalog);renderChampions(input?.value||'');};
function roleIcon(role){return `<img src="https://raw.communitydragon.org/latest/plugins/rcp-fe-lol-static-assets/global/default/svg/position-${role.icon}.svg" alt="${role.id}">`;}
function renderRoles(){roleRow.innerHTML=roles.map(r=>`<button class="role ${r.id===activeRole?'active':''}" data-role="${r.id}"><span>${roleIcon(r)}</span>${r.id}</button>`).join('');roleRow.querySelectorAll('.role').forEach(b=>b.onclick=()=>{activeRole=b.dataset.role;renderRoles();refreshDraft();});}
function icon(c,small='') {const image=window.runesmithAssets?.champions?.find(x=>cleanLabel(x.name)===cleanLabel(c.name))?.image;return image?`<img class="avatar-champ ${small}" src="${htmlText(image)}" alt="${htmlText(c.name)}" loading="lazy">`:`<span class="avatar-champ ${small}" >${c.emoji}</span>`}
function renderChampions(filter=''){let list=champions.filter(c=>c.name.toLowerCase().includes(filter.toLowerCase()));const target=pickingOwn?ownChampion:selected;const current=target?.name||'';const other=pickingOwn?selected:ownChampion;list=list.filter(c=>c.name!==other?.name);document.querySelector('#clearPick').hidden=!target;options.innerHTML=list.length?list.map(c=>`<button type="button" class="champion-option ${c.name===current?'selected':''}" data-name="${htmlText(c.name)}">${icon(c)}<span>${htmlText(c.name)}</span></button>`).join(''):'<div class="empty-line">No champions found</div>';options.querySelectorAll('.champion-option').forEach(option=>option.onclick=()=>{selectChampion(option.dataset.name);closeChampionPicker();});selectButton.querySelector('.select-spark').innerHTML = target ? icon(target) : '✦';if(current)selectLabel.textContent=current;else selectLabel.textContent=list.length?`Choose ${pickingOwn?"your":"an opposing"} champion… (${list.length})`:'No champions found';}
function openChampionPicker(){options.classList.add('open');selectButton.setAttribute('aria-expanded','true');}
function closeChampionPicker(){options.classList.remove('open');selectButton.setAttribute('aria-expanded','false');}
function selectChampion(name) {
  const choice = champions.find(c => c.name === name) || null;
  if (choice && choice.name === (pickingOwn ? selected : ownChampion)?.name) return;
  if (pickingOwn) ownChampion=choice; else selected=choice;
  renderChampions(input.value);
  refreshDraft();
}
function refreshDraft() {
  setMessage();
  document.querySelector('#selectedEnemy').textContent = [ownChampion && 'My champion · '+ownChampion.name, selected && 'Opponent · '+selected.name].filter(Boolean).join('  /  ');
  document.querySelector('.alternatives-panel').hidden = Boolean(ownChampion);
  document.querySelector('.winrate').hidden = Boolean(ownChampion);
  if (ownChampion) { showOwnGuide(); return; }
  if (selected) { updateRecommendation(); requestLiveRecommendation(); }
  else document.querySelector('#resetBtn').click();
}
function setMessage(){document.querySelector('#signalTitle').textContent=selected?`Alternatives for ${activeRole.toLowerCase()} against ${selected.name}`:'Select a matchup';document.querySelector('#signalText').textContent='';document.querySelector('#recRole').textContent=activeRole;}
function cleanLabel(value){return String(value||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[’'·]/g,'').replace(/[^a-z0-9]+/gi,'').toLowerCase()}
function assetFallback(label,symbol){return `<span class="asset-fallback" aria-label="${htmlText(label)}" hidden>${symbol}</span>`}
const localItemCatalog={"Sorcerer’s Shoes":['3020','Botas de hechicero'],"Doran’s Shield":['1054','Escudo de Doran'],"Doran’s Blade":['1055','Espada de Doran'],"Doran’s Ring":['1056','Anillo de Doran'],"Spellthief’s Edge":['3850','Filo del ladrón de hechizos'],'Profane Hydra':['6698','Hidra profana'],'Ravenous Hydra':['3074','Hidra voraz'],'Stridebreaker':['6631','Rompeavances'],'Death’s Dance':['6333','Danza de la muerte'],"Edge of Night":['3814','Filo de la noche'],"Serylda’s Grudge":['6694','Rencor de Serylda'],'Trinity Force':['3078','Fuerza de trinidad'],"Sterak’s Gage":['3053','Guantelete de Sterak'],'Black Cleaver':['3071','Cuchilla negra'],'Sunfire Aegis':['3068','Égida de fuego solar'],"Jak’Sho":['6665','Jak’Sho, el Proteico'],'Thornmail':['3075','Malla de espinas'],'Guardian Angel':['3026','Ángel guardián'],'Mortal Reminder':['3033','Recordatorio mortal'],'Maw of Malmortius':['3156','Maw de Malmortius'],"Randuin’s Omen":['3143','Presagio de Randuin'],'Spirit Visage':['3065','Rostro espiritual'],"Mikael’s Blessing":['3222','Bendición de Mikael'],"Knight’s Vow":['3109','Promesa del caballero'],"Zeke’s Convergence":['3050','Convergencia de Zeke'],'Redemption':['3107','Redención'],'Berserker’s Greaves':['3006','Grebas de berserker'],'Plated Steelcaps':['3047','Grebas blindadas'],"Mercury’s Treads":['3111','Pasos de Mercurio'],'Ionian Boots of Lucidity':['3158','Botas jonias de lucidez'],'Mobility Boots':['3117','Botas de movilidad'],'Lord Dominik’s Regards':['3036','Recuerdo de Lord Dominik'],'Bloodthirster':['3072','Sanguinaria'],'Luden’s Companion':['6655','Compañero de Luden'],'Shadowflame':['4645','Llama de las sombras'],"Zhonya’s Hourglass":['3157','Reloj de arena de Zhonya'],'Infinity Edge':['3031','Filo infinito'],'Rapid Firecannon':['3094','Cañón de fuego rápido'],'Sundered Sky':['6610','Cielo dividido'],'Hextech Rocketbelt':['3152','Cinturón cohete hextech']};
function itemData(name) {
  const wanted = cleanLabel(name);
  const items = window.runesmithAssets?.items || [];
  const local = Object.entries(localItemCatalog).find(([label]) => cleanLabel(label) === wanted);
  const id = local?.[1][0];
  const match = items.find(item => String(item.id) === id) ||
    items.find(item => cleanLabel(item.name) === wanted);
  if (match) return match;
  if (!local) return null;
  const version = window.runesmithAssets?.version || '16.23.1';
  return { id, name, description: 'Item details unavailable.',
    image: `https://ddragon.leagueoflegends.com/cdn/${version}/img/item/${id}.png` };
}
function itemIcon(name,index){const item=itemData(name);const symbol=['◈','⬡','✦'][index%3];const description=String(item?.description||`Current patch details for ${htmlText(name)}.`).replace(/<[^>]+>/g,' ').replace(/\s+/g,' ').trim().replace(/"/g,'&quot;');return item?`<span tabindex="0" data-item-id="${htmlText(item.id)}" class="asset-frame item-frame" data-tooltip="${htmlText(name)}: ${description}" title="${htmlText(name)}: ${description}"><img class="item-icon" src="${htmlText(item.image)}" alt="${htmlText(name)}">${assetFallback(name,symbol)}</span>`:`<span class="item-frame item-icon" data-tooltip="${htmlText(name)}: Details unavailable in the current catalog." title="${htmlText(name)}">${symbol}</span>`}
function runeIcon(name,index){const trees=window.runesmithAssets?.runes||[];const runes=trees.flatMap(tree=>[{...tree,isTree:true},...tree.slots.flat()]);const wanted=cleanLabel(name);const rune=runes.find(x=>cleanLabel(x.name)===wanted||cleanLabel(x.name).includes(wanted)||wanted.includes(cleanLabel(x.name)));return rune?.icon?`<span class="asset-frame rune-frame"><img class="rune-icon" src="${htmlText(rune.icon)}" alt="${htmlText(name)}">${assetFallback(name,index?'◇':'✹')}</span>`:rune?.isTree?`<span class="rune-icon" >${rune.name.slice(0,1)}</span>`:`<span class="rune-icon">${index?'◇':'✹'}</span>`}
function runeTreeFor(name){const wanted=cleanLabel(name);return (window.runesmithAssets?.runes||[]).find(tree=>{const labels=[tree.name,...tree.slots.flat().map(r=>r.name)].map(cleanLabel);return labels.some(label=>label===wanted||label.includes(wanted)||wanted.includes(label));});}
function runeChoices(tree,names,limit){const wanted=(names||[]).map(cleanLabel);return tree.slots.map(slot=>slot.find(r=>wanted.some(name=>cleanLabel(r.name)===name||cleanLabel(r.name).includes(name)||name.includes(cleanLabel(r.name))))||slot[0]).filter(Boolean).slice(0,limit);}
function descriptionText(value) {
  return String(value || '').replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, '').trim();
}
function runeDescription(rune) {
  const text = descriptionText(rune?.longDesc);
  // Data Dragon leaves these values unresolved in some patch releases.
  return text.replace(/ for @HealAmount@/g, '').replace(/@BaseHeal@ Health/g, 'health')
    .replace(/ \(initial swap cooldown is @f3@ seconds\)/g, '') || 'Description unavailable.';
}
function runeBuildMarkup(names){const primary=runeTreeFor(names?.[0])||runeTreeFor('Precision');const secondary=runeTreeFor(names?.[1])||runeTreeFor('Resolve');return [{tree:primary,label:'PRIMARY',limit:4},{tree:secondary,label:'SECONDARY',limit:2}].filter(x=>x.tree).map(({tree,label,limit})=>{const chosen=runeChoices(tree,names,limit).map(r=>cleanLabel(r.name));return `<div class="rune-build-tree"><div class="rune-build-head"><img src="${htmlText(tree.icon)}" alt="${htmlText(tree.name)}"><strong>${label} · ${htmlText(tree.name)}</strong></div><div class="rune-build-list">${tree.slots.map(slot=>`<div class="rune-slot">${slot.map(r=>{const description=runeDescription(r).replace(/"/g,'&quot;');return `<button type="button" class="rune-pick ${chosen.includes(cleanLabel(r.name))?'active':''}" data-tooltip="${htmlText(r.name)}: ${description}"><img src="${htmlText(r.icon)}" alt="${htmlText(r.name)}"><span>${htmlText(r.name)}</span></button>`;}).join('')}</div>`).join('')}</div></div>`;}).join('');}
function currentRecommendation(){return roleMatchups[activeRole]?.[selected?.name]||matchup[selected?.name]||roleDefaults[activeRole]||fallback;}
function renderAlternatives(data){const list=document.querySelector('#alternativesList');if(!list)return;const enemy=cleanLabel(selected?.name);const recommended=cleanLabel(data.champion);const explicit=(data.alternatives||[]).filter(x=>{const name=cleanLabel(x.champion);return name&&name!==enemy&&name!==recommended;});const alternatives=explicit.slice(0,10);list.innerHTML=alternatives.length?alternatives.map((alt,index)=>{const c=champions.find(x=>x.name===alt.champion)||{name:alt.champion,key:cleanLabel(alt.champion),color:'#35536a',emoji:'✦'};return `<button type="button" class="alternative-row" data-champion="${htmlText(c.name)}" data-win="${htmlText(alt.win||'')}"><span class="alternative-rank">${String(index+1).padStart(2,'0')}</span>${icon(c)}<div class="alternative-meta"><strong>${htmlText(c.name)} <span class="alternative-role">${activeRole}</span></strong><small>${htmlText(alt.win||'—')} WR</small></div><span class="alternative-arrow">→</span></button>`;}).join(''):'<div class="empty-state"><span>No alternatives available.</span></div>';}
function itemsForRuneStyle(style,base=[]){const key=cleanLabel(style);const variants={domination:['Profane Hydra','Edge of Night','Serylda’s Grudge'],inspiration:['Stridebreaker','Ravenous Hydra','Death’s Dance'],precision:['Ravenous Hydra','Stridebreaker','Death’s Dance'],resolve:['Stridebreaker','Sterak’s Gage','Death’s Dance'],sorcery:['Trinity Force','Black Cleaver','Sterak’s Gage']};return variants[key]||base;}
function assetSpell(query,fallback){const spells=window.runesmithAssets?.summonerSpells||[];return spells.find(s=>cleanLabel(s.name).includes(cleanLabel(query)))||{name:fallback,image:'https://ddragon.leagueoflegends.com/cdn/16.23.1/img/spell/SummonerFlash.png',description:'Recommended summoner spell.'};}
function spellMarkup(){const first=assetSpell('Flash','Flash'),second=assetSpell(activeRole==='ADC'?'Heal':activeRole==='SUPPORT'?'Ignite':'Ignite',activeRole==='ADC'?'Heal':'Ignite');return `<div class="spell-picks"><div class="spell-card"><img title="${first.description}" src="${first.image}" alt="${first.name}"><div><b>${first.name}</b></div></div><div class="spell-card"><img title="${second.description}" src="${second.image}" alt="${second.name}"><div><b>${second.name}</b></div></div></div>`;}
function iconForChampion(name){const asset=window.runesmithAssets?.champions?.find(c=>c.name===name);return asset?.image||`https://ddragon.leagueoflegends.com/cdn/16.23.1/img/champion/${encodeURIComponent(name)}.png`;}
function completeSkillOrder(champion, measured) {
  const sequence = Array.isArray(measured) ? measured : [];
  const basic = ['Q','W','E'];
  const sixRanks = ['Udyr','Jayce','Aphelios'].includes(champion);
  const keys = champion === 'Udyr' ? [...basic,'R'] : basic;
  const priority = [...keys].sort((a,b) => sequence.filter(k=>k===b).length - sequence.filter(k=>k===a).length);
  const counts = {Q:0,W:0,E:0,R:0};
  return Array.from({length:18}, (_,index) => {
    const level = index + 1;
    const canRaise = key => keys.includes(key) && counts[key] < Math.min(sixRanks ? 6 : 5, Math.ceil(level/2));
    const ultimateAvailable = !sixRanks && counts.R < [6,11,16].filter(n=>level>=n).length;
    const observed = sequence[index];
    const choice = (observed === 'R' && ultimateAvailable) || canRaise(observed) ? observed :
      ultimateAvailable ? 'R' : (level <= 3 && canRaise(basic[index]) ? basic[index] : priority.find(canRaise));
    counts[choice]++;
    return choice;
  });
}
function skillMarkup(champion,record=currentRecommendation()){const measured=record?.build?.loadout?.skillOrder;const order=completeSkillOrder(champion, measured);const counts={Q:0,W:0,E:0,R:0};order.forEach(skill=>counts[skill]++);const levels=Array.from({length:18},(_,index)=>`<span>${index+1}</span>`).join('');const rows=['Q','W','E','R'].map(skill=>`<div class="skill-row"><b class="skill-row-label">${skill}</b>${Array.from({length:18},(_,index)=>order[index]).map((chosen,index)=>`<span class="skill-cell ${chosen===skill?'active':''}" title="Level ${index+1}: ${skill}">${chosen===skill?index+1:''}</span>`).join('')}</div>`).join('');return `<div class="skill-path" data-skill-champion="${htmlText(champion)}"><div class="skill-summary"><strong>${htmlText(champion)} · SKILL PRIORITY</strong><small>${measured?.length >= 18?'Observed levels':measured?.length?'Observed start · suggested completion':'Suggested leveling sequence'}</small></div><div class="skill-content"><div class="skill-abilities">${['Q','W','E','R'].map(skill=>`<div class="skill-ability ${skill==='R'?'ultimate':''}"><img class="skill-icon" data-skill="${skill}" src="${htmlText(iconForChampion(champion))}" alt="${skill}"><div><b>${skill}</b><small class="skill-name">Loading ability…</small></div></div>`).join('')}</div><div class="skill-table"><div class="skill-table-header"><b></b>${levels}</div>${rows}<div class="skill-priority"><b>Prioridad</b><span>Q ${counts.Q}</span><span>W ${counts.W}</span><span>E ${counts.E}</span><span>R ${counts.R}</span></div></div></div></div>`;}
const abilityCache = new Map();
async function loadSkillIcons(champion) {
  const panel = document.querySelector('#recDetails .skill-path');
  if (!panel) return;
  if (!abilityCache.has(champion)) {
    abilityCache.set(champion,fetch('/api/champion-abilities?name='+encodeURIComponent(champion))
      .then(async response => {
        if (!response.ok) throw Error();
        return (await response.json()).data;
      }).catch(error => { abilityCache.delete(champion); throw error; }));
  }
  try {
    const data = await abilityCache.get(champion);
    if (!panel.isConnected) return;
    for (const [index,ability] of [...panel.querySelectorAll('.skill-ability')].entries()) {
      const spell = data.spells[index], key = 'QWER'[index];
      ability.querySelector('img').src = spell.image;
      ability.querySelector('.skill-name').textContent = spell.name;
      ability.tabIndex = 0;
      ability.dataset.tooltip = key+' — '+spell.name+' · '+[spell.description,spell.detail,
        spell.scaling && 'Scaling: '+spell.scaling, spell.cooldown && 'Cooldown: '+spell.cooldown+' s',
        spell.cost && 'Cost: '+spell.cost].filter(Boolean).join('\n');
    }
    if (data.passive) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'text-btn passive-tip';
      button.textContent = 'Passive · '+data.passive.name;
      button.dataset.tooltip = button.textContent+' · '+data.passive.description;
      panel.querySelector('.skill-summary').append(button);
    }
  } catch {
    panel.querySelectorAll('.skill-name').forEach(label => label.textContent='Ability unavailable');
  }
}
function runeStylesMarkup(data){const trees=(window.runesmithAssets?.runes||[]).filter(tree=>!data.runes?.map(cleanLabel).includes(cleanLabel(tree.name))).slice(0,3);return `<div class="rune-style-options"><div class="detail-heading"><span>OTHER RUNE STYLES</span><small>Alternativas recuperadas para distintos estilos de juego</small></div><div class="rune-style-row">${trees.map(tree=>{const rune=tree.slots?.[0]?.[0];return `<button type="button" class="rune-style-card" data-rune-style="${htmlText(tree.name)}"><img src="${htmlText(tree.icon)}" alt="${htmlText(tree.name)}"><div><b>${htmlText(tree.name)}</b><small>${htmlText(rune?.name||'Ruta alternativa')} · ${htmlText(runeDescription(rune))}</small></div></button>`;}).join('')}</div></div>`;}
function bindRecommendationChoices(data){document.querySelectorAll('#recDetails .rune-style-card').forEach(button=>button.onclick=()=>{const current=currentRecommendation();const primary=button.dataset.runeStyle;const currentSecondary=(current.runes||[]).find(name=>cleanLabel(name)!==cleanLabel(primary));const fallbackSecondary=(window.runesmithAssets?.runes||[]).find(tree=>cleanLabel(tree.name)!==cleanLabel(primary))?.name||'Resolve';const runes=[primary,currentSecondary||fallbackSecondary];const items=itemsForRuneStyle(primary,current.items);roleMatchups[activeRole][selected.name]={...current,runes,items};updateRecommendation();});document.querySelectorAll('#alternativesList .alternative-row').forEach(button=>button.onclick=()=>{const current=currentRecommendation();const alt=(current.alternatives||[]).find(item=>cleanLabel(item.champion)===cleanLabel(button.dataset.champion))||{champion:button.dataset.champion,win:button.dataset.win||current.win};roleMatchups[activeRole][selected.name]={...current,champion:alt.champion,win:alt.win||current.win,alternatives:current.alternatives};updateRecommendation();});}
function renderRecommendationDetails(data){const old=document.querySelector('#recDetails');if(old)old.remove();const html=`<div id="recDetails" class="recommendation-details"><div class="rune-layout"><div class="detail-block rune-detail"><div class="detail-heading"><span>RECOMMENDED RUNES</span><small>Most played page for ${htmlText(data.champion)}</small></div><div class="rune-build-grid">${data.runeSelections ? runeBuildMarkup(data.runeSelections) : (data.build ? 'Rune page unavailable.' : 'Loading rune page…')}</div></div><div class="detail-block spell-detail"><div class="detail-heading"><span>SUMMONER SPELLS</span><small>Published spell pairs · pick / win rate</small></div>${spellMarkup()}</div></div>${skillMarkup(data.champion)}${itemPlanMarkup(data)}</div>`;document.querySelector('#recBody').insertAdjacentHTML('beforeend',html);bindRecommendationChoices(data);loadSkillIcons(data.champion);}
function enhanceRecommendationRunes(){if(ownChampion||!currentRecommendation())return;renderRecommendationDetails(currentRecommendation());}
window.refreshRecommendedRunes=enhanceRecommendationRunes;
window.applyLiveRecommendation=function(live){if(!selected||!live?.champion)return;const base=currentRecommendation();roleMatchups[activeRole][selected.name]={...base,champion:live.champion,win:live.winRate||base.win,delta:live.delta||base.delta,items:live.items?.length?live.items:base.items,runes:live.runes?.length?live.runes:base.runes,advice:live.advice||base.advice,alternatives:base.alternatives};updateRecommendation();enhanceRecommendationRunes();};
function updateRecommendation(){if(ownChampion||!selected)return;const data=currentRecommendation();if(!data){showDraftStatus("Loading matchup…");return;}const pick=champions.find(c=>c.name===data.champion)||champions[0];setMessage();document.querySelector('#winrateValue').textContent=data.win;document.querySelector('#winrateDelta').textContent='Emerald+';document.querySelector('#recHeading').textContent=`Play ${data.champion} into ${selected.name}`;document.querySelector('#recSubheading').textContent=`${data.local?'Role profile · no measured':data.games} games against ${selected.name} in ${activeRole.toLowerCase()}`;document.querySelector('#recBody').innerHTML=`<div class="build-content"><div><div class="recommend-label">BEST PICK</div><div class="pick-card">${icon(pick,'large')}<div><h3>${htmlText(data.champion)}</h3><small>${activeRole} · ${htmlText(data.win)} WR</small></div></div></div><div><div class="recommend-label">CORE BUILD</div><div class="item-row">${data.items.map((x,i)=>itemIcon(x,i)).join('')}</div><small class="core-caption">${htmlText(data.items.join(' · '))}</small></div><div><div class="recommend-label">RUNES</div><div class="summary-runes">${data.runes.map((r,i)=>`<div class="rune-row">${runeIcon(r,i)}<span>${htmlText(r)}</span></div>`).join('')}</div></div></div>${data.advice ? `<div class="advice"><b>LANE PLAN · </b>${htmlText(data.advice)}</div>` : ''}`;renderAlternatives(data);renderRecommendationDetails(data);}
input.addEventListener('input',e=>{renderChampions(e.target.value);openChampionPicker();});selectButton.addEventListener('click',()=>options.classList.contains('open')?closeChampionPicker():openChampionPicker());document.addEventListener('click',e=>{if(!e.target.closest('#championPicker'))closeChampionPicker();});document.querySelector('#resetBtn').onclick=()=>{if(selected)delete roleMatchups[activeRole][selected.name];document.querySelector('#alternativesList').textContent='Choose an opponent to compare picks.';selected=null;ownChampion=null;setPickerTarget(false);document.querySelector('.alternatives-panel').hidden=false;document.querySelector('.winrate').hidden=false;input.value='';renderChampions();closeChampionPicker();document.querySelector('#selectedEnemy').innerHTML='';document.querySelector('#winrateValue').textContent='—';document.querySelector('#winrateDelta').textContent='No matchup selected';document.querySelector('#recHeading').textContent='Your recommendation';document.querySelector('#recSubheading').textContent='Select an opponent to see your best answer.';document.querySelector('#recBody').innerHTML='<div class="empty-state"><div class="empty-icon">⌁</div><strong>Choose a matchup to get started</strong><span>Your champion, runes, items and lane plan will appear here.</span></div>';setMessage();};
document.addEventListener('keydown',e=>{if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='k'){e.preventDefault();input.focus()}});renderRoles();renderChampions();
const alternativeProfiles={Ornn:{items:['Sunfire Aegis','Jak’Sho','Thornmail'],runes:['Grasp','Inspiration'],advice:'Use your resistances to absorb pressure and engage once the enemy spends their escape.'},Camille:{items:['Trinity Force','Ravenous Hydra','Sterak’s Gage'],runes:['Grasp','Inspiration'],advice:'Take short trades with Q and save E to escape. Pressure a side lane after Trinity Force.'},Gnar:{items:['Trinity Force','Black Cleaver','Sterak’s Gage'],runes:['Fleet Footwork','Resolve'],advice:'Use Mini Gnar’s range and watch your rage bar. Fight when you are close to transforming.'},Malphite:{items:['Sunfire Aegis','Jak’Sho','Thornmail'],runes:['Grasp','Inspiration'],advice:'Build armor and play around your ultimate. Look for an exposed target before engaging.'},Ahri:{items:['Malignance','Shadowflame','Zhonya’s Hourglass'],runes:['Electrocute','Inspiration'],advice:'Push the wave, look for Charm from fog of war and save stasis for the engage.'},Akali:{items:['Shadowflame','Zhonya’s Hourglass','Riftmaker'],runes:['Electrocute','Resolve'],advice:'Wait out enemy crowd control, enter with your mist and save the second E cast to escape.'}};
bindRecommendationChoices=function(data){document.querySelectorAll('#recDetails .rune-style-card').forEach(button=>button.onclick=()=>{const current=currentRecommendation();const primary=button.dataset.runeStyle;const currentSecondary=(current.runes||[]).find(name=>cleanLabel(name)!==cleanLabel(primary));const fallbackSecondary=(window.runesmithAssets?.runes||[]).find(tree=>cleanLabel(tree.name)!==cleanLabel(primary))?.name||'Resolve';roleMatchups[activeRole][selected.name]={...current,runes:[primary,currentSecondary||fallbackSecondary],items:itemsForRuneStyle(primary,current.items)};updateRecommendation();});document.querySelectorAll('#alternativesList .alternative-row').forEach(button=>button.onclick=()=>{const current=currentRecommendation();const alt=(current.alternatives||[]).find(item=>cleanLabel(item.champion)===cleanLabel(button.dataset.champion))||{champion:button.dataset.champion,win:button.dataset.win||current.win};const profile=alternativeProfiles[alt.champion]||{};roleMatchups[activeRole][selected.name]={...current,champion:alt.champion,win:alt.win||current.win,items:profile.items||current.items,runes:profile.runes||current.runes,advice:profile.advice||current.advice,alternatives:current.alternatives};updateRecommendation();});};

// Recommendation data stays structured so a scraper/API row can replace the
// fallback without losing the per-phase item, rune, spell, or boot choices.
const scrapedFallbackProfiles={
  Fiora:{items:['Ravenous Hydra','Stridebreaker','Death’s Dance'],coreItems:['Ravenous Hydra','Stridebreaker','Death’s Dance'],postCoreItems:['Guardian Angel'],situationalItems:['Mortal Reminder','Maw of Malmortius'],boots:['Plated Steelcaps','Mercury’s Treads','Ionian Boots of Lucidity'],runes:['Conqueror','Resolve'],runeStyles:['Domination','Precision','Resolve'],summonerSpells:['Flash','Teleport'],advice:'Target side vitals and save W for enemy crowd control.'},
  Ornn:{items:['Sunfire Aegis','Jak’Sho','Thornmail'],coreItems:['Sunfire Aegis','Jak’Sho','Thornmail'],postCoreItems:['Randuin’s Omen'],situationalItems:['Spirit Visage','Guardian Angel'],boots:['Plated Steelcaps','Mercury’s Treads','Ionian Boots of Lucidity'],runes:['Grasp','Inspiration'],runeStyles:['Domination','Precision','Resolve'],summonerSpells:['Flash','Teleport'],advice:'Keep the lane stable and engage after the enemy uses their mobility.'},
  Camille:{items:['Trinity Force','Ravenous Hydra','Sterak’s Gage'],coreItems:['Trinity Force','Ravenous Hydra','Sterak’s Gage'],postCoreItems:['Death’s Dance'],situationalItems:['Sundered Sky','Guardian Angel'],boots:['Plated Steelcaps','Ionian Boots of Lucidity','Mercury’s Treads'],runes:['Grasp','Inspiration'],runeStyles:['Precision','Resolve','Inspiration'],summonerSpells:['Flash','Teleport'],advice:'Trade briefly with Q and use E to escape or commit.'},
  Gnar:{items:['Trinity Force','Black Cleaver','Sterak’s Gage'],coreItems:['Trinity Force','Black Cleaver','Sterak’s Gage'],postCoreItems:['Death’s Dance'],situationalItems:['Randuin’s Omen','Guardian Angel'],boots:['Plated Steelcaps','Mercury’s Treads','Ionian Boots of Lucidity'],runes:['Fleet Footwork','Resolve'],runeStyles:['Precision','Resolve','Inspiration'],summonerSpells:['Flash','Teleport'],advice:'Track your rage and fight just before transforming.'},
  Malphite:{items:['Sunfire Aegis','Jak’Sho','Thornmail'],coreItems:['Sunfire Aegis','Jak’Sho','Thornmail'],postCoreItems:['Guardian Angel'],situationalItems:['Randuin’s Omen','Spirit Visage'],boots:['Plated Steelcaps','Mercury’s Treads','Ionian Boots of Lucidity'],runes:['Grasp','Inspiration'],runeStyles:['Precision','Resolve','Sorcery'],summonerSpells:['Flash','Teleport'],advice:'Build armor and save your ultimate for a clear engage.'},
  Syndra:{items:['Luden’s Companion','Shadowflame','Zhonya’s Hourglass'],coreItems:['Luden’s Companion','Shadowflame','Zhonya’s Hourglass'],postCoreItems:['Rabadon’s Deathcap'],situationalItems:['Void Staff','Banshee’s Veil'],boots:['Sorcerer’s Shoes','Mercury’s Treads','Ionian Boots of Lucidity'],runes:['Electrocute','Inspiration'],runeStyles:['Precision','Resolve','Sorcery'],summonerSpells:['Flash','Ignite'],advice:'Control the wave, punish opponents at the edge of their range and save your ultimate to finish the fight.'},
  Ahri:{items:['Luden’s Companion','Shadowflame','Zhonya’s Hourglass'],coreItems:['Luden’s Companion','Shadowflame','Zhonya’s Hourglass'],postCoreItems:['Rabadon’s Deathcap'],situationalItems:['Banshee’s Veil','Void Staff'],boots:['Sorcerer’s Shoes','Mercury’s Treads','Ionian Boots of Lucidity'],runes:['Electrocute','Inspiration'],runeStyles:['Precision','Resolve','Sorcery'],summonerSpells:['Flash','Ignite'],advice:'Push the wave, look for Charm from fog of war and keep a dash available to escape.'},
  Akali:{items:['Hextech Rocketbelt','Shadowflame','Zhonya’s Hourglass'],coreItems:['Hextech Rocketbelt','Shadowflame','Zhonya’s Hourglass'],postCoreItems:['Rabadon’s Deathcap'],situationalItems:['Banshee’s Veil','Void Staff'],boots:['Sorcerer’s Shoes','Mercury’s Treads','Ionian Boots of Lucidity'],runes:['Electrocute','Resolve'],runeStyles:['Precision','Inspiration','Resolve'],summonerSpells:['Flash','Ignite'],advice:'Wait out enemy crowd control and save the second E cast to escape.'}
};
const roleFallbackSpells={TOP:['Flash','Teleport'],JUNGLE:['Flash','Smite'],MID:['Flash','Ignite'],ADC:['Flash','Heal'],SUPPORT:['Flash','Ignite']};
function scrapedProfile(champion){const profile=scrapedFallbackProfiles[champion]||{};const spells=profile.summonerSpells||roleFallbackSpells[activeRole]||['Flash','Ignite'];const core=profile.coreItems||profile.items||[];return {...profile,champion,items:profile.items||core,coreItems:core,startingItems:profile.startingItems||[],postCoreItems:profile.postCoreItems||[],situationalItems:profile.situationalItems||[],boots:profile.boots||[],summonerSpells:spells};}
function genericProfile(champion){const role=activeRole;const byRole={TOP:{coreItems:['Stridebreaker','Sterak’s Gage','Death’s Dance'],postCoreItems:['Guardian Angel'],situationalItems:['Mortal Reminder','Spirit Visage'],boots:['Plated Steelcaps','Mercury’s Treads','Ionian Boots of Lucidity'],runes:['Conqueror','Resolve']},JUNGLE:{coreItems:['Black Cleaver','Sterak’s Gage','Death’s Dance'],postCoreItems:['Guardian Angel'],situationalItems:['Maw of Malmortius','Randuin’s Omen'],boots:['Mercury’s Treads','Plated Steelcaps','Ionian Boots of Lucidity'],runes:['Conqueror','Resolve']},MID:{coreItems:['Luden’s Companion','Shadowflame','Zhonya’s Hourglass'],postCoreItems:['Rabadon’s Deathcap'],situationalItems:['Void Staff','Banshee’s Veil'],boots:['Sorcerer’s Shoes','Mercury’s Treads','Ionian Boots of Lucidity'],runes:['Electrocute','Inspiration']},ADC:{coreItems:['Infinity Edge','Phantom Dancer','Lord Dominik’s Regards'],postCoreItems:['Bloodthirster'],situationalItems:['Guardian Angel','Mortal Reminder'],boots:['Berserker’s Greaves','Plated Steelcaps','Mercury’s Treads'],runes:['Lethal Tempo','Inspiration']},SUPPORT:{coreItems:['Locket of the Iron Solari','Redemption','Knight’s Vow'],postCoreItems:['Mikael’s Blessing'],situationalItems:['Thornmail','Zeke’s Convergence'],boots:['Ionian Boots of Lucidity','Mobility Boots','Mercury’s Treads'],runes:['Guardian','Inspiration']}}[role]||{};return {...byRole,champion,items:byRole.coreItems||[],summonerSpells:roleFallbackSpells[role]||['Flash','Ignite'],runeStyles:['Precision','Resolve','Inspiration'],advice:''};}
const originalCurrentRecommendation=currentRecommendation;
currentRecommendation = function() {
  return ownChampion ? ownRecord : roleMatchups[activeRole]?.[selected?.name];
};
spellMarkup = function() {
  const rows = currentRecommendation().build?.loadout?.spells || [];
  return rows.map(row => {
    const spell = window.runesmithAssets?.summonerSpells.find(s => Number(s.id) === row.id);
    if (!spell || !row.games) return '';
    return `<div class="spell-card" tabindex="0" data-tooltip="${htmlText(spell.name)}: ${descriptionText(spell.description).replace(/"/g,'&quot;')}"><img src="${htmlText(spell.image)}" alt=""><div><b>${htmlText(spell.name)}</b><small class="spell-rates"><span>${(100*row.pick).toFixed(2)}% pick</span> <span>${(100*row.wins/row.games).toFixed(2)}% WR</span></small></div></div>`;
  }).join('') || 'Spell statistics unavailable.';
};
function itemPlanMarkup(data) {
  const stages = ['Starter items','Boots','Core builds','Fourth Item','Fifth Item','Sixth Item'];
  const labels = ['Starting Items','Boots','Core Items','Fourth Item Options','Fifth Item Options','Sixth Item Options'];
  const cards = stages.map((stage,index) => {
    const suggestion = stage === 'Boots' && data.build?.bootsRecommendation;
    if (suggestion) {
      const reason = document.createElement('span');
      reason.textContent = suggestion.reason;
      return `<section class="path-stage"><h4>Boots vs ${htmlText(suggestion.enemy)}</h4><div class="path-purchase"><div class="path-icons">${itemIcon(itemAsset(suggestion.id).name,0)}</div><div><b>Suggested</b><small>${reason.innerHTML}</small></div></div></section>`;
    }
    const options = data.build?.[stage] || [];
    const rows = options.slice(0,stage === 'Starter items' || stage === 'Core builds' ? 1 : 3).map(option => {
      const icons = option.ids.map((id,i)=>itemIcon(itemAsset(id).name,i));
      return `<div class="path-purchase"><div class="path-icons">${icons.join(stage==='Core builds'?' → ':' ')}</div><div><b>${(option.rate*100).toFixed(2)}% WR</b><small>${htmlText(option.games.toLocaleString('en-US'))} matches</small>${option.general ? '<small>All item slots</small>' : ''}</div></div>`;
    });
    return `<section class="path-stage"><h4>${labels[index]}</h4>${rows.join('') || (data.build?'Insufficient data':'Loading…')}</section>`;
  });
  return `<div class="item-plan"><div class="detail-heading"><span>ITEM PATH</span><small>${htmlText(data.champion)} · ${activeRole} · all opponents</small></div><div class="path-strip">${cards.join('')}</div></div>`;
}
window.applyLiveRecommendation=function(live){if(!selected||!live?.champion)return;const base=currentRecommendation();const enriched={...base,...live,items:live.coreItems?.length?live.coreItems:(live.items?.length?live.items:base.items),runes:live.runes?.length?live.runes:base.runes,runeSelections:live.runeSelections||base.runeSelections};roleMatchups[activeRole][selected.name]=enriched;updateRecommendation();};
bindRecommendationChoices = function(data) {
  document.querySelectorAll('#alternativesList .alternative-row').forEach(button => {
    button.onclick = () => selectCounter(data.candidates, button.dataset.champion);
  });
};


function runeBuildConfig(input){
  if(input&&typeof input==='object'&&!Array.isArray(input)){
    const primary=runeTreeFor(input.primaryTree||input.primary?.[0])||runeTreeFor('Precision');
    const secondary=runeTreeFor(input.secondaryTree||input.secondary?.[0])||runeTreeFor('Resolve');
    const primaryNames=(input.primary||[]).map(cleanLabel);
    const secondaryNames=(input.secondary||[]).map(cleanLabel);
    const key=primary?.slots?.[0]?.find(r=>primaryNames.includes(cleanLabel(r.name)))||primary?.slots?.[0]?.[0];
    const primaryMinor=primary?.slots?.slice(1,4).map(slot=>slot.find(r=>primaryNames.includes(cleanLabel(r.name)))||slot[0]).filter(Boolean)||[];
    const secondaryMinor = secondary?.slots?.slice(1).map(slot => slot.find(r => secondaryNames.includes(cleanLabel(r.name)))).filter(Boolean).slice(0, 2) || [];
    return {primaryTree:primary.name,secondaryTree:secondary.name,primary:[key,...primaryMinor].filter(Boolean).map(r=>r.name),secondary:secondaryMinor.map(r=>r.name)};
  }
  const names=Array.isArray(input)?input:[];
  const primaryTree=names[0]||'Precision',secondaryTree=names[1]||'Resolve';
  const primary=runeTreeFor(primaryTree),secondary=runeTreeFor(secondaryTree);
  const primaryKey=primary?.slots?.[0]?.find(r=>cleanLabel(r.name)===cleanLabel(names[0]))||primary?.slots?.[0]?.[0];
  const primaryMinor=primary?.slots?.slice(1,4).map(slot=>slot[0]).filter(Boolean)||[];
  const secondaryMinor=secondary?.slots?.slice(1,3).map(slot=>slot[0]).filter(Boolean)||[];
  return {primaryTree:primary?.name||primaryTree,secondaryTree:secondary?.name||secondaryTree,primary:[primaryKey,...primaryMinor].filter(Boolean).map(r=>r.name),secondary:secondaryMinor.map(r=>r.name)};
}
runeBuildMarkup=function(input){const config=runeBuildConfig(input);const primary=runeTreeFor(config.primaryTree)||runeTreeFor('Precision');const secondary=runeTreeFor(config.secondaryTree)||runeTreeFor('Resolve');return [{tree:primary,label:'PRIMARY',chosen:config.primary||[],limit:4},{tree:secondary,label:'SECONDARY',chosen:config.secondary||[],limit:2}].filter(x=>x.tree).map(({tree,label,chosen,limit})=>{const selectedNames=chosen.map(cleanLabel);const visibleSlots=label==='SECONDARY'?tree.slots.slice(1):tree.slots;return `<div class="rune-build-tree"><div class="rune-build-head"><img src="${htmlText(tree.icon)}" alt="${htmlText(tree.name)}"><strong>${label} · ${htmlText(tree.name)}</strong></div><div class="rune-build-list">${visibleSlots.map(slot=>`<div class="rune-slot">${slot.map(r=>{const description=runeDescription(r).replace(/"/g,'&quot;');return `<button type="button" class="rune-pick ${selectedNames.includes(cleanLabel(r.name))?'active':''}" data-tooltip="${htmlText(r.name)}: ${description}"><img src="${htmlText(r.icon)}" alt="${htmlText(r.name)}"><span>${htmlText(r.name)}</span></button>`;}).join('')}</div>`).join('')}</div></div>`;}).join('');};

const picksRail = document.querySelector('#alternativesList');
const picksControls = document.querySelector('.pick-controls');
function syncPickControls() {
  const end = picksRail.scrollWidth - picksRail.clientWidth;
  picksControls.hidden = end < 2;
  picksControls.firstElementChild.disabled = picksRail.scrollLeft <= 1;
  picksControls.lastElementChild.disabled = picksRail.scrollLeft >= end - 1;
}
for (const button of picksControls.children) {
  button.onclick = () => picksRail.scrollBy({
    left:Number(button.dataset.step) * (picksRail.firstElementChild?.getBoundingClientRect().width + 8 || 200) * Math.max(1, Math.floor(picksRail.clientWidth / 250)),
    behavior:matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth'
  });
}
picksRail.addEventListener('scroll', syncPickControls, {passive:true});
new ResizeObserver(syncPickControls).observe(picksRail);
new MutationObserver(syncPickControls).observe(picksRail,{childList:true});
let ownRecord;
function setPickerTarget(own) {
  pickingOwn = own;
  document.querySelector('#pickOwn').setAttribute('aria-pressed',String(own));
  document.querySelector('#pickEnemy').setAttribute('aria-pressed',String(!own));
  input.value = '';
  renderChampions();
  closeChampionPicker();
}
document.querySelector('#pickOwn').onclick = () => { setPickerTarget(true); input.focus(); };
document.querySelector('#pickEnemy').onclick = () => { setPickerTarget(false); input.focus(); };
document.querySelector('#clearPick').onclick = () => selectChampion('');

async function showOwnGuide() {
  const champion = ownChampion.name, role = activeRole, enemy = selected?.name;
  const preset = scrapedFallbackProfiles[champion] || genericProfile(champion);
  const record = ownRecord = {...preset,champion};
  const body = document.querySelector('#recBody');
  document.querySelector('#recHeading').textContent = enemy ? champion+' vs '+enemy : champion;
  document.querySelector('#recSubheading').textContent = role+' · '+(enemy?'Matchup guide':'Champion guide');
  body.textContent='Loading champion guide…';
  const query = new URLSearchParams({champion,role});
  if (enemy) query.set('enemy',enemy);
  const [guide] = await Promise.all([
    fetch('/api/recommendation?'+query).then(async r=>r.ok?(await r.json()).data.guide:null).catch(()=>null),
    loadRecordBuild(record,champion,role)
  ]);
  if (ownRecord !== record || ownChampion?.name !== champion || activeRole !== role || selected?.name !== enemy) return;
  const notes = document.createElement('div');
  notes.className='guide-notes';
  function note(label,text) {
    if (!text) return;
    const section=document.createElement('section'), title=document.createElement('h3'), copy=document.createElement('p');
    title.textContent=label;
    copy.textContent=text;
    section.append(title,copy);
    notes.append(section);
  }
  for (const [label,text] of Object.entries(guide || {'Lane plan':preset.advice || 'Champion guide currently unavailable.'})) note(label,text);
  if (!record.runeSelections) note('Suggested runes',(preset.runes || []).join(' · '));
  if (!record.build?.loadout?.spells?.length) note('Suggested spells',(preset.summonerSpells || roleFallbackSpells[role]).join(' · '));
  const boots = record.build?.Boots?.[0]?.ids.map(id=>itemAsset(id).name) || preset.boots;
  note('Boots',boots?.join(' · '));
  body.replaceChildren(notes);
  const details=document.createElement('div');
  details.id='recDetails';
  details.className='recommendation-details';
  const hasItems=record.build?.['Core builds']?.length;
  if (!hasItems) {
    note('Suggested start',preset.startingItems?.join(' · ') || ({JUNGLE:'Jungle companion',SUPPORT:'World Atlas',ADC:'Doran’s Blade',TOP:'Doran’s Shield',MID:'Doran’s Ring'})[role]);
    note('Suggested core',(preset.coreItems || preset.items)?.join(' · '));
    note('Situational options',preset.situationalItems?.join(' · '));
  }
  const runes = record.runeSelections ? '<div class="detail-block rune-detail"><div class="detail-heading"><span>RECOMMENDED RUNES</span></div><div class="rune-build-grid">'+runeBuildMarkup(record.runeSelections)+'</div></div>' : '';
  const spells = record.build?.loadout?.spells?.length ? '<div class="detail-block spell-detail"><div class="detail-heading"><span>SUMMONER SPELLS</span></div>'+spellMarkup()+'</div>' : '';
  details.innerHTML = '<div class="rune-layout">'+runes+spells+'</div>'+skillMarkup(champion,record)+(hasItems ? itemPlanMarkup(record) : '');
  body.append(details);
  loadSkillIcons(champion);
}

let drag, suppressClick=false;
picksRail.addEventListener('dragstart',e=>e.preventDefault());
picksRail.addEventListener('pointerdown',e=>{
  if (!e.isPrimary || e.button!==0) return;
  suppressClick=false;
  drag={id:e.pointerId,x:e.clientX,y:e.clientY,left:picksRail.scrollLeft,active:false};
});
picksRail.addEventListener('pointermove',e=>{
  if (!drag || drag.id!==e.pointerId) return;
  const dx=e.clientX-drag.x;
  if (!drag.active) {
    if (Math.abs(dx)<6 || Math.abs(dx)<Math.abs(e.clientY-drag.y)) return;
    drag.active=true;
    picksRail.setPointerCapture(e.pointerId);
    picksRail.classList.add('dragging');
  }
  picksRail.scrollLeft=drag.left-dx;
});
function endDrag(e) {
  if (!drag || drag.id!==e.pointerId) return;
  suppressClick=drag.active;
  drag=null;
  picksRail.classList.remove('dragging');
}
window.addEventListener('pointerup',endDrag);
window.addEventListener('pointercancel',endDrag);
picksRail.addEventListener('lostpointercapture',e=>{ if (e.target===picksRail) endDrag(e); });
picksRail.addEventListener('click',e=>{
  if (suppressClick && e.detail) {e.preventDefault();e.stopImmediatePropagation();suppressClick=false;}
},true);
