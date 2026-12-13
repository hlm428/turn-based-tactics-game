// Deterministic combat math: computePreview() and executeAction() share the exact same
// damage calculation so preview == actual on hit, with explicit modifier breakdowns,
// hit% + miss reasons, all 12 active skills, all 12 passives, and terrain modifiers.

import {
  findPounceLanding,
  getCrossAoETiles,
  hasAdjacentAlly,
  hasAdjacentFormation,
  isAdjacentToMountain,
  isFlanking,
  manhattan,
  neighbors,
  terrainAt,
  unitAt,
} from './grid.js';

/** Compute deterministic single-target preview between attacker and target. */
export function computeSinglePreview(state, attacker, target, opts = {}) {
  const {
    useSkill = false,
    fromCol = attacker.col,
    fromRow = attacker.row,
    tilesMoved = attacker.tilesMoved,
    aoeCount = 1,
  } = opts;
  const skill = useSkill ? attacker.active : null;
  const breakdown = [];

  // Base attack + active skill bonus
  let raw = attacker.atk;
  if (skill && skill.bonus > 0) {
    raw += skill.bonus;
    breakdown.push({ label: `${skill.name} Base`, value: `${raw}` });
  } else {
    breakdown.push({ label: skill ? skill.name : 'Base Attack', value: `${raw}` });
  }

  const dist = manhattan(fromCol, fromRow, target.col, target.row);
  const isRangedHit = attacker.ranged || (skill && skill.kind.startsWith('ranged'));
  const isAoE = skill && (skill.kind === 'aoe_cross' || skill.kind === 'aoe_adjacent');
  const ignoresCover =
    skill && (skill.kind === 'ranged_pierce' || skill.kind === 'aoe_cross');

  // Flank / back bonus (+3, except AoE spells)
  let flank = false;
  if (!isAoE) {
    flank = isFlanking(state.units, attacker, target, fromCol, fromRow);
    if (flank) {
      raw += 3;
      breakdown.push({ label: 'Flank / Back', value: '+3' });
      if (attacker.classId === 'raider') {
        raw += 2;
        breakdown.push({ label: 'Opportunist', value: '+2' });
      }
    }
  }

  // Mountain High Ground (+2 ranged dmg if adjacent to Mountain)
  const nearMountain = isAdjacentToMountain(state.grid, fromCol, fromRow);
  if (isRangedHit && nearMountain && !isAoE) {
    raw += 2;
    breakdown.push({ label: 'Mountain Ridge', value: '+2' });
  }

  // Attacker Passives
  if (attacker.classId === 'longbow' && isRangedHit && (nearMountain || dist >= 3)) {
    raw += 2;
    breakdown.push({ label: 'High Ground', value: '+2' });
  }
  if (attacker.classId === 'wolf_rider' && tilesMoved >= 3) {
    raw += 2;
    breakdown.push({ label: 'Momentum', value: '+2' });
  }
  if (attacker.classId === 'field_mage' && skill && skill.id === 'flame_burst' && aoeCount >= 2) {
    raw += 2;
    breakdown.push({ label: 'Arcane Echo', value: '+2' });
  }
  if (attacker.classId === 'shieldbearer' && hasAdjacentAlly(state.units, attacker, fromCol, fromRow)) {
    raw += 2;
    breakdown.push({ label: 'Formation ATK', value: '+2' });
  }
  if (attacker.classId === 'ballista' && tilesMoved === 0) {
    raw += 2;
    breakdown.push({ label: 'Heavy Payload', value: '+2' });
  }
  if (
    attacker.classId === 'marauder' &&
    (attacker.hp <= attacker.maxHp * 0.6 || attacker.bloodlustReady)
  ) {
    raw += 2;
    breakdown.push({ label: 'Bloodlust', value: '+2' });
  }
  if (attacker.classId === 'crossbowman' && tilesMoved === 0) {
    raw += 2;
    breakdown.push({ label: 'Steady Aim', value: '+2' });
  }
  if (skill && skill.id === 'ambush') {
    const isolated = !hasAdjacentAlly(state.units, target);
    if (!flank && !isolated) {
      // Ambush bonus only applies if target is flanked or isolated
      raw -= skill.bonus;
      breakdown[0] = { label: 'Ambush (No Edge)', value: `${attacker.atk}` };
    }
  }

  // Target Terrain Defense
  const targetTerrain = terrainAt(state.grid, target.col, target.row);
  if (targetTerrain.rangedDef > 0 && isRangedHit && !ignoresCover) {
    raw *= 1 - targetTerrain.rangedDef;
    breakdown.push({ label: 'Forest Cover', value: '-25%' });
  }
  if (targetTerrain.allDef > 0 && !ignoresCover) {
    raw *= 1 - targetTerrain.allDef;
    breakdown.push({ label: 'Fortification', value: '-30%' });
  }

  // Target Passives & Buffs
  if (hasAdjacentFormation(state.units, target) && !ignoresCover) {
    raw *= 0.8;
    breakdown.push({ label: 'Formation Def', value: '-20%' });
  }
  if (target.guardBuff) {
    raw *= 0.65;
    breakdown.push({ label: 'Guard Wall', value: '-35%' });
  }
  if (target.classId === 'siege_engine' && isRangedHit && !ignoresCover) {
    raw *= 0.75;
    breakdown.push({ label: 'Fortified Chassis', value: '-25%' });
  }
  if (target.classId === 'brute' && !ignoresCover) {
    raw -= 2;
    breakdown.push({ label: 'Thick Hide', value: '-2' });
  }

  const damage = Math.max(1, Math.round(raw));
  const lethal = damage >= target.hp;

  // Hit chance & miss explanation
  let hitChance = isRangedHit ? 95 : 100;
  let missReason = 'Glancing shot';
  if (isAoE || (skill && !isRangedHit)) {
    hitChance = 100;
  } else if (isRangedHit) {
    if (targetTerrain.id === 'forest' && !ignoresCover) {
      hitChance -= targetTerrain.hitPenalty;
      missReason = 'Forest cover';
    } else if (targetTerrain.id === 'fortification' && !ignoresCover) {
      hitChance -= targetTerrain.hitPenalty;
      missReason = 'Fort wall';
    }
    if (nearMountain) hitChance += 5;
    if (attacker.classId === 'crossbowman' && tilesMoved === 0) hitChance += 10;
    hitChance = Math.max(55, Math.min(100, hitChance));
  }

  // Vanguard Counterattack preview (melee only, if Vanguard survives and isn't stunned)
  const counterDamage =
    !isRangedHit &&
    !lethal &&
    target.classId === 'vanguard' &&
    !target.stunned &&
    !(skill && skill.id === 'shield_bash')
      ? 3
      : 0;

  return {
    attacker,
    target,
    skill,
    damage,
    lethal,
    flank,
    hitChance,
    missReason,
    breakdown,
    counterDamage,
    terrainName: targetTerrain.name,
  };
}

/** Build preview bundle for either single target, AoE cross, adjacent slam, chain, or self-aura. */
export function computeActionPreview(state, attacker, targetCol, targetRow, useSkill = false, opts = {}) {
  const skill = useSkill ? attacker.active : null;

  if (skill && skill.kind === 'self_aura') {
    const allies = state.units.filter(
      (u) => u.alive && u.team === attacker.team && manhattan(u.col, u.row, attacker.col, attacker.row) <= 1
    );
    return {
      mode: 'buff',
      attacker,
      skill,
      centerCol: attacker.col,
      centerRow: attacker.row,
      tiles: [{ col: attacker.col, row: attacker.row }, ...neighbors(attacker.col, attacker.row)],
      allies,
      targets: [],
    };
  }

  if (skill && skill.kind === 'aoe_cross') {
    const tiles = getCrossAoETiles(targetCol, targetRow);
    const enemies = tiles
      .map((t) => unitAt(state.units, t.col, t.row))
      .filter((u) => u && u.team !== attacker.team);
    const targets = enemies.map((e) =>
      computeSinglePreview(state, attacker, e, { ...opts, useSkill: true, aoeCount: enemies.length })
    );
    return { mode: 'aoe', attacker, skill, centerCol: targetCol, centerRow: targetRow, tiles, targets };
  }

  if (skill && skill.kind === 'aoe_adjacent') {
    const tiles = neighbors(opts.fromCol ?? attacker.col, opts.fromRow ?? attacker.row);
    const enemies = tiles
      .map((t) => unitAt(state.units, t.col, t.row))
      .filter((u) => u && u.team !== attacker.team);
    const targets = enemies.map((e) =>
      computeSinglePreview(state, attacker, e, { ...opts, useSkill: true, aoeCount: enemies.length })
    );
    return {
      mode: 'aoe',
      attacker,
      skill,
      centerCol: opts.fromCol ?? attacker.col,
      centerRow: opts.fromRow ?? attacker.row,
      tiles,
      targets,
    };
  }

  const primary = unitAt(state.units, targetCol, targetRow);
  if (!primary || primary.team === attacker.team) return null;

  if (skill && skill.kind === 'ranged_chain') {
    const secondary = neighbors(primary.col, primary.row)
      .map((n) => unitAt(state.units, n.col, n.row))
      .find((u) => u && u.team !== attacker.team && u.id !== primary.id);
    const list = secondary ? [primary, secondary] : [primary];
    const targets = list.map((e) =>
      computeSinglePreview(state, attacker, e, { ...opts, useSkill: true, aoeCount: list.length })
    );
    return {
      mode: 'aoe',
      attacker,
      skill,
      centerCol: primary.col,
      centerRow: primary.row,
      tiles: list.map((u) => ({ col: u.col, row: u.row })),
      targets,
    };
  }

  let effectiveFromCol = opts.fromCol ?? attacker.col;
  let effectiveFromRow = opts.fromRow ?? attacker.row;
  let landing = null;
  if (skill && skill.kind === 'leap_strike') {
    landing = findPounceLanding(state.grid, state.units, attacker, primary.col, primary.row);
    if (!landing) return null;
    effectiveFromCol = landing.col;
    effectiveFromRow = landing.row;
  }

  const single = computeSinglePreview(state, attacker, primary, {
    ...opts,
    useSkill,
    fromCol: effectiveFromCol,
    fromRow: effectiveFromRow,
  });
  return {
    mode: 'single',
    attacker,
    skill,
    centerCol: primary.col,
    centerRow: primary.row,
    landing,
    tiles: [{ col: primary.col, row: primary.row }],
    targets: [single],
  };
}

export function pushLog(state, text, tone = 'info') {
  state.log.unshift({ round: state.round, text, tone });
  if (state.log.length > 24) state.log.length = 24;
}

export function spawnFloatText(state, col, row, text, color = '#fff7d6') {
  state.effects.push({
    kind: 'text',
    col,
    row,
    text,
    color,
    age: 0,
    duration: 0.95,
  });
}

function killUnit(state, unit, killerName, skillLabel, dmg) {
  unit.hp = 0;
  unit.alive = false;
  state.fallen.push({
    col: unit.col,
    row: unit.row,
    name: unit.name,
    code: unit.code,
    team: unit.team,
    round: state.round,
  });
  const verb = skillLabel ? `${skillLabel} killed` : 'killed';
  pushLog(state, `${killerName} ${verb} ${unit.name} (${dmg} dmg)`, unit.team === 'player' ? 'danger' : 'kill');
}

/** Execute a validated action preview using deterministic damage + seeded hit roll. */
export function executeAction(state, preview, rng, sfx) {
  if (!preview) return false;
  const { attacker, skill } = preview;

  if (preview.mode === 'buff' && skill?.kind === 'self_aura') {
    for (const ally of preview.allies) {
      ally.guardBuff = true;
      spawnFloatText(state, ally.col, ally.row, 'GUARD', '#7dd3fc');
    }
    attacker.cooldown = skill.cd;
    attacker.acted = true;
    pushLog(state, `${attacker.name} raised Guard Wall (${preview.allies.length} allies)`, 'buff');
    sfx?.play('buff');
    return true;
  }

  if (preview.landing) {
    attacker.col = preview.landing.col;
    attacker.row = preview.landing.row;
    attacker.renderX = preview.landing.col;
    attacker.renderY = preview.landing.row;
  }

  if (preview.targets.length === 0) return false;

  // Update facing toward primary target
  const firstTarget = preview.targets[0].target;
  if (firstTarget.col > attacker.col) attacker.facing = 1;
  else if (firstTarget.col < attacker.col) attacker.facing = -1;

  // Spawn visual attack arc/burst
  state.effects.push({
    kind: preview.mode === 'aoe' ? 'burst' : attacker.ranged ? 'bolt' : 'slash',
    fromCol: attacker.col,
    fromRow: attacker.row,
    toCol: preview.centerCol,
    toRow: preview.centerRow,
    tiles: preview.tiles,
    team: attacker.team,
    age: 0,
    duration: 0.45,
  });

  let anyHit = false;
  for (const item of preview.targets) {
    const target = item.target;
    const roll = rng.next() * 100;
    if (roll >= item.hitChance) {
      spawnFloatText(state, target.col, target.row, 'MISS', '#ffe082');
      pushLog(
        state,
        `${attacker.name} missed ${target.name} (${item.missReason}, ${item.hitChance}%)`,
        'miss'
      );
      sfx?.play('miss');
      continue;
    }

    anyHit = true;
    target.hp = Math.max(0, target.hp - item.damage);
    target.flash = 0.32;
    spawnFloatText(state, target.col, target.row, `-${item.damage}`, item.lethal ? '#ff5252' : '#fff3cd');

    if (target.hp <= 0) {
      killUnit(state, target, attacker.name, skill ? skill.name : null, item.damage);
      if (attacker.classId === 'marauder') attacker.bloodlustReady = true;
    } else {
      const via = skill ? ` (${skill.name})` : '';
      pushLog(state, `${attacker.name} hit ${target.name}${via} for ${item.damage} dmg`, attacker.team === 'player' ? 'hit' : 'enemy');
      if (skill?.id === 'shield_bash') {
        target.stunned = true;
        spawnFloatText(state, target.col, target.row, 'STUN', '#ffd54f');
      }
      if (skill?.id === 'suppressing_shot') {
        target.pinned = true;
        spawnFloatText(state, target.col, target.row, 'PIN', '#ffab91');
      }
      if (item.counterDamage > 0 && attacker.alive) {
        attacker.hp = Math.max(0, attacker.hp - item.counterDamage);
        attacker.flash = 0.28;
        spawnFloatText(state, attacker.col, attacker.row, `-${item.counterDamage} CTR`, '#90caf9');
        if (attacker.hp <= 0) {
          killUnit(state, attacker, target.name, 'Counterattack', item.counterDamage);
        } else {
          pushLog(state, `${target.name} Counterattack hit ${attacker.name} (${item.counterDamage} dmg)`, 'hit');
        }
      }
    }
  }

  // Post-action passives/recoil
  if (anyHit && attacker.alive && attacker.classId === 'warlock') {
    const healed = Math.min(2, attacker.maxHp - attacker.hp);
    if (healed > 0) {
      attacker.hp += healed;
      spawnFloatText(state, attacker.col, attacker.row, `+${healed}`, '#a5d6a7');
    }
  }
  if (skill?.id === 'frenzy' && attacker.alive) {
    attacker.hp = Math.max(1, attacker.hp - 2);
    spawnFloatText(state, attacker.col, attacker.row, '-2 RECOIL', '#ffab91');
  }

  if (skill) attacker.cooldown = skill.cd;
  attacker.acted = true;
  sfx?.play(preview.mode === 'aoe' ? 'burst' : anyHit ? 'hit' : 'miss');
  return true;
}

/** Apply Scorched terrain 2 burn damage at end of a faction's turn. */
export function applyScorchedDamage(state, team) {
  for (const u of state.units) {
    if (!u.alive || u.team !== team) continue;
    const t = terrainAt(state.grid, u.col, u.row);
    if (t.endTurnDmg > 0) {
      u.hp = Math.max(0, u.hp - t.endTurnDmg);
      u.flash = 0.25;
      spawnFloatText(state, u.col, u.row, `-${t.endTurnDmg} BURN`, '#ff9800');
      if (u.hp <= 0) {
        killUnit(state, u, 'Scorched Earth', null, t.endTurnDmg);
      } else {
        pushLog(state, `${u.name} took ${t.endTurnDmg} Scorched burn dmg`, 'warn');
      }
    }
  }
}
