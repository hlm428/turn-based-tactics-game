// Tactical Enemy AI using BFS + exact scoring formula:
//   score = damage * 3 + kill * 12 + flank * 5 + exposed * 4 - moveCost
// Evaluates every reachable tile and valid attack/skill, or advances along BFS shortest path.

import { computeActionPreview } from './combat.js';
import {
  bfsDistanceFrom,
  getRangeTiles,
  getStoppableMoveTiles,
  manhattan,
  terrainAt,
  tileKey,
} from './grid.js';

function isExposed(state, unit) {
  const t = terrainAt(state.grid, unit.col, unit.row);
  const noCover = t.rangedDef === 0 && t.allDef === 0;
  return noCover || unit.hp <= unit.maxHp * 0.5;
}

/** Pick the highest-scoring move + attack/skill plan for one enemy unit. */
export function chooseEnemyAction(state, enemy) {
  const players = state.units.filter((u) => u.alive && u.team === 'player');
  if (players.length === 0) return { type: 'wait' };

  const reachable = getStoppableMoveTiles(state.grid, state.units, enemy, true);
  let best = null;
  let bestScore = -Infinity;

  const canSkill = enemy.cooldown === 0;

  for (const tile of reachable) {
    const moveCost = tile.cost;

    // 1. Evaluate basic attacks from `tile`
    for (const target of players) {
      const dist = manhattan(tile.col, tile.row, target.col, target.row);
      if (dist >= 1 && dist <= enemy.range) {
        const preview = computeActionPreview(state, enemy, target.col, target.row, false, {
          fromCol: tile.col,
          fromRow: tile.row,
          tilesMoved: moveCost,
        });
        if (!preview || preview.targets.length === 0) continue;
        const p = preview.targets[0];
        const score =
          p.damage * 3 +
          (p.lethal ? 12 : 0) +
          (p.flank ? 5 : 0) +
          (isExposed(state, target) ? 4 : 0) -
          moveCost;
        if (score > bestScore) {
          bestScore = score;
          best = {
            type: 'attack',
            moveTo: tile,
            useSkill: false,
            targetCol: target.col,
            targetRow: target.row,
            score,
          };
        }
      }
    }

    // 2. Evaluate active skill from `tile` if off cooldown
    if (canSkill) {
      const skill = enemy.active;
      if (skill.kind === 'aoe_adjacent') {
        const preview = computeActionPreview(state, enemy, tile.col, tile.row, true, {
          fromCol: tile.col,
          fromRow: tile.row,
          tilesMoved: moveCost,
        });
        if (preview && preview.targets.length > 0) {
          const totalDmg = preview.targets.reduce((s, t) => s + t.damage, 0);
          const kills = preview.targets.filter((t) => t.lethal).length;
          const exposed = preview.targets.some((t) => isExposed(state, t.target)) ? 1 : 0;
          const score = totalDmg * 3 + kills * 12 + exposed * 4 - moveCost;
          if (score > bestScore) {
            bestScore = score;
            best = {
              type: 'attack',
              moveTo: tile,
              useSkill: true,
              targetCol: tile.col,
              targetRow: tile.row,
              score,
            };
          }
        }
      } else {
        for (const target of players) {
          const dist = manhattan(tile.col, tile.row, target.col, target.row);
          if (dist >= 1 && dist <= skill.range) {
            const preview = computeActionPreview(state, enemy, target.col, target.row, true, {
              fromCol: tile.col,
              fromRow: tile.row,
              tilesMoved: moveCost,
            });
            if (!preview || preview.targets.length === 0) continue;
            const totalDmg = preview.targets.reduce((s, t) => s + t.damage, 0);
            const kills = preview.targets.filter((t) => t.lethal).length;
            const anyFlank = preview.targets.some((t) => t.flank) ? 1 : 0;
            const anyExposed = preview.targets.some((t) => isExposed(state, t.target)) ? 1 : 0;
            const score = totalDmg * 3 + kills * 12 + anyFlank * 5 + anyExposed * 4 - moveCost;
            if (score > bestScore) {
              bestScore = score;
              best = {
                type: 'attack',
                moveTo: tile,
                useSkill: true,
                targetCol: target.col,
                targetRow: target.row,
                score,
              };
            }
          }
        }
      }
    }
  }

  if (best) return best;

  // 3. No target in reach: advance via BFS toward nearest player unit, avoiding scorched tiles
  let closestDistMap = null;
  let bestTile = { col: enemy.col, row: enemy.row, cost: 0 };
  let minGoalDist = Infinity;

  for (const p of players) {
    const dMap = bfsDistanceFrom(state.grid, p.col, p.row);
    const curD = dMap.get(tileKey(enemy.col, enemy.row)) ?? 999;
    if (curD < minGoalDist) {
      minGoalDist = curD;
      closestDistMap = dMap;
    }
  }

  if (closestDistMap) {
    let bestAdvanceScore = Infinity;
    for (const tile of reachable) {
      const d = closestDistMap.get(tileKey(tile.col, tile.row)) ?? 999;
      const t = terrainAt(state.grid, tile.col, tile.row);
      const scorchedPenalty = t.endTurnDmg > 0 ? 3 : 0;
      const fortBonus = t.allDef > 0 ? -0.5 : 0;
      const val = d + scorchedPenalty + fortBonus;
      if (val < bestAdvanceScore) {
        bestAdvanceScore = val;
        bestTile = tile;
      }
    }
  }

  return { type: 'move', moveTo: bestTile };
}

/** Helper to check if any player is currently within immediate attack range of enemy. */
export function enemyThreatTiles(enemy) {
  return getRangeTiles(enemy.col, enemy.row, enemy.range, 1);
}
