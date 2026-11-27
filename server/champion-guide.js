function plain(value) {
  return String(value || '').replace(/<br\s*\/?>/gi,' ').replace(/<[^>]*>/g,'').replace(/&nbsp;/g,' ').trim();
}

export function abilityDetails(spell, resourceName) {
  // Data Dragon indexes eN effects from 1. Other named ratios live in vars.
  const ratios = new Map((spell.vars || []).map(v => {
    const coeff = [v.coeff].flat();
    const stat = {spelldamage:'AP',attackdamage:'total AD',bonusattackdamage:'bonus AD'}[v.link] || v.link;
    return [v.key, coeff.every(Number.isFinite) && stat ? coeff.map(x => +(100*x).toFixed(2)).join('/')+'% '+stat : null];
  }));
  function resolve(value) {
    return plain(value).replace(/\{\{\s*spellmodifierdescriptionappend\s*\}\}/gi,'').replace(/\{\{\s*([^{}]+?)\s*\}\}/g, (_,key) => {
      const effect = /^e(\d+)$/.exec(key);
      return (effect ? spell.effectBurn?.[Number(effect[1])] : key === 'cost' ? spell.costBurn : key.toLowerCase() === 'abilityresourcename' ? resourceName : ratios.get(key)) ?? '(value unpublished)';
    });
  }
  return {description:resolve(spell.description), detail:resolve(spell.tooltip),
    scaling:[...new Set([...ratios.values()].filter(Boolean))].join(', '),
    cooldown:spell.cooldownBurn, cost:resolve(spell.resource) || spell.costBurn};
}

export function laneGuide(own, enemy, role) {
  const ranged = own.range >= 300;
  const ultimate = own.spells[3]?.name;
  const personal = own.allyTips[0];
  const sections = {
    'Strengths':personal || (ranged ? 'Use your attack range to contest last hits.' : 'Look for trades once you can stay in attack range.'),
    'Weaknesses':own.enemyTips[0] || 'Respect the recovery window after using your main trading spell.',
    'Lane plan':own.allyTips[1] || (role === 'JUNGLE' ? 'Plan your next clear around the first neutral objective and nearby lane priority.' : 'Build a slow push before recalling so the enemy must collect the wave.'),
    'Power spikes':ultimate ? 'Track access to '+ultimate+' and its cooldown before committing.' : 'Trade after spending a skill point or completing an item.'
  };
  if (enemy) {
    const longer = enemy.range > own.range;
    const burst = enemy.tags.includes('Assassin') || enemy.tags.includes('Mage');
    const frontline = enemy.tags.includes('Tank') || enemy.tags.includes('Fighter');
    sections['Trading against '+enemy.name] = enemy.enemyTips[0] || 'Bait '+enemy.spells[0].name+' before stepping into range.';
    sections['Wave and positioning'] = role === 'JUNGLE'
      ? 'Check adjacent lane priority before contesting '+enemy.name+' at river entrances.'
      : longer ? 'Let the wave come toward you. Approach '+enemy.name+' while their attack is committed to a last hit.' : 'Contest the edge of the wave. Save an escape when '+enemy.name+' can close the gap.';
    const magic = enemy.spells.filter(s => /magic damage/i.test(s.description+' '+s.detail)).length;
    const physical = enemy.spells.filter(s => /physical damage/i.test(s.description+' '+s.detail)).length;
    const defense = magic > physical ? 'magic resistance' : physical > magic ? 'armor' : 'health';
    sections['Rune and item adjustments'] = burst ? 'Against '+enemy.name+', consider Bone Plating for a short burst combo, or Second Wind for repeated poke. Buy early '+defense+' if you are being forced out of lane.' : frontline ? 'Consider sustained-trade runes and penetration once '+enemy.name+' starts stacking defenses.' : 'Consider sustain against repeated poke and movement speed to reach safer trading angles.';
    sections['What to avoid'] = enemy.enemyTips[1] || 'Avoid fighting while '+enemy.spells[3].name+' is ready and your escape is unavailable.';
    sections['Teamfights'] = 'Track '+enemy.spells[3].name+' before committing with '+(ultimate || own.name)+'. '+(own.allyTips.find(t=>/team ?fight/i.test(t)) || (ranged ? 'Start at the edge of your attack range.' : 'Approach with another threat rather than entering alone.'));
    sections['Power spikes'] += ' Reassess at levels 2, 3 and 6 as both champions gain tools; track '+enemy.spells[3].name+' separately.';
  }
  return sections;
}

// A matchup suggestion inferred from the opponent's published ability descriptions.
export function matchupBoots(enemy) {
  const text = enemy.spells.map(s => s.description + ' ' + s.detail).join(' ');
  const magic = enemy.spells.filter(s => /magic damage/i.test(s.description + ' ' + s.detail)).length;
  const physical = enemy.spells.filter(s => /physical damage/i.test(s.description + ' ' + s.detail)).length;
  const control = /stun|root|snare|charm|fear|taunt|silence/i.test(text);
  const attacks = enemy.tags.includes('Marksman') || /basic attack|attack speed/i.test(text);
  if (magic > physical) return {id:3111, reason:'Magic resistance against '+enemy.name+'’s magic damage.', enemy:enemy.name};
  if (physical > magic && attacks) return {id:3047, reason:'Armor and protection from attacks against '+enemy.name+'.', enemy:enemy.name};
  if (control) return {id:3111, reason:'Tenacity against '+enemy.name+'’s reducible crowd control.', enemy:enemy.name};
  if (/slow/i.test(text)) return {id:3009, reason:'Movement speed and slow resistance to reposition against '+enemy.name+'.', enemy:enemy.name};
  if (physical > magic) return {id:3047, reason:'Armor against '+enemy.name+'’s physical damage.', enemy:enemy.name};
  return null;
}
