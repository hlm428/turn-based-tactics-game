// Turn order strip, round progression, unit action economy, and win/lose checks.

import { applyScorchedDamage, pushLog } from './combat.js';

/** Sort living units into the visual 12-icon turn order strip (current team first, then by initiative). */
export function getTurnOrder(state) {
  const living = state.units.filter((u) => u.alive);
  return living.sort((a, b) => {
    const aCurrent = a.team === state.phase ? 0 : 1;
    const bCurrent = b.team === state.phase ? 0 : 1;
    if (aCurrent !== bCurrent) return aCurrent - bCurrent;
    const aDone = a.acted ? 1 : 0;
    const bDone = b.acted ? 1 : 0;
    if (aDone !== bDone) return aDone - bDone;
    if (b.init !== a.init) return b.init - a.init;
    return a.id.localeCompare(b.id);
  });
}

export function countTeam(state, team) {
  return state.units.filter((u) => u.alive && u.team === team).length;
}

/** Check victory (all enemies dead) or defeat (all allies dead). */
export function checkBattleOutcome(state) {
  const enemiesLeft = countTeam(state, 'enemy');
  const alliesLeft = countTeam(state, 'player');
  if (enemiesLeft === 0) {
    state.outcome = 'victory';
    return 'victory';
  }
  if (alliesLeft === 0) {
    state.outcome = 'defeat';
    return 'defeat';
  }
  return null;
}

/** Reset a team's units at the start of their turn (tick cooldowns, clear buffs, handle stun). */
export function beginTeamTurn(state, team) {
  state.phase = team;
  for (const u of state.units) {
    if (!u.alive || u.team !== team) continue;
    u.moved = false;
    u.tilesMoved = 0;
    u.guardBuff = false;
    if (u.cooldown > 0) u.cooldown -= 1;
    if (u.stunned) {
      u.acted = true;
      u.moved = true;
      u.stunned = false;
      pushLog(state, `${u.name} recovers from Stun`, 'warn');
    } else {
      u.acted = false;
    }
  }
  // Clear pin on opposing team after their pinned turn finished
  for (const u of state.units) {
    if (u.alive && u.team !== team) u.pinned = false;
  }
}

export function endPlayerTurn(state) {
  applyScorchedDamage(state, 'player');
  if (checkBattleOutcome(state)) return;
  beginTeamTurn(state, 'enemy');
  pushLog(state, `--- Enemy Turn (Round ${state.round}) ---`, 'enemy');
}

export function endEnemyTurn(state) {
  applyScorchedDamage(state, 'enemy');
  if (checkBattleOutcome(state)) return;
  state.round += 1;
  beginTeamTurn(state, 'player');
  pushLog(state, `=== Round ${state.round} — Player Turn ===`, 'info');
}

export function allPlayerUnitsDone(state) {
  return state.units
    .filter((u) => u.alive && u.team === 'player')
    .every((u) => u.acted);
}
