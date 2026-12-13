// 10x8 tactical board, 7 terrain types with real gameplay effects, BFS movement,
// target range, AoE blast templates, flanking checks, and enemy threat overlay.

export const COLS = 10;
export const ROWS = 8;

export const TERRAINS = {
  grass: {
    id: 'grass',
    char: '.',
    name: 'Grass',
    passable: true,
    cost: 1,
    rangedDef: 0,
    allDef: 0,
    hitPenalty: 0,
    endTurnDmg: 0,
    note: 'Open meadow',
  },
  forest: {
    id: 'forest',
    char: 'F',
    name: 'Forest',
    passable: true,
    cost: 1,
    rangedDef: 0.25,
    allDef: 0,
    hitPenalty: 15,
    endTurnDmg: 0,
    note: '-25% ranged dmg, -15% ranged hit',
  },
  mountain: {
    id: 'mountain',
    char: 'M',
    name: 'Mountain',
    passable: false,
    cost: 99,
    rangedDef: 0,
    allDef: 0,
    hitPenalty: 0,
    endTurnDmg: 0,
    note: 'Impassable; adjacent +2 ranged dmg',
  },
  river: {
    id: 'river',
    char: 'R',
    name: 'River',
    passable: false,
    cost: 99,
    rangedDef: 0,
    allDef: 0,
    hitPenalty: 0,
    endTurnDmg: 0,
    note: 'Impassable swift current',
  },
  bridge: {
    id: 'bridge',
    char: 'B',
    name: 'Bridge',
    passable: true,
    cost: 1,
    rangedDef: 0,
    allDef: 0,
    hitPenalty: 0,
    endTurnDmg: 0,
    note: 'Choke crossing over river',
  },
  fortification: {
    id: 'fortification',
    char: 'T',
    name: 'Fortification',
    passable: true,
    cost: 1,
    rangedDef: 0,
    allDef: 0.3,
    hitPenalty: 10,
    endTurnDmg: 0,
    note: '-30% dmg taken, -10% hit',
  },
  scorched: {
    id: 'scorched',
    char: 'S',
    name: 'Scorched',
    passable: true,
    cost: 1,
    rangedDef: 0,
    allDef: 0,
    hitPenalty: 0,
    endTurnDmg: 2,
    note: '2 burn dmg at end of turn',
  },
};

const CHAR_TO_TERRAIN = Object.fromEntries(
  Object.values(TERRAINS).map((t) => [t.char, t.id])
);

export function parseGrid(rows) {
  return rows.map((line) =>
    [...line.trim()].map((ch) => CHAR_TO_TERRAIN[ch] ?? 'grass')
  );
}

export function tileKey(col, row) {
  return `${col},${row}`;
}

export function inBounds(col, row) {
  return col >= 0 && col < COLS && row >= 0 && row < ROWS;
}

export function manhattan(c1, r1, c2, r2) {
  return Math.abs(c1 - c2) + Math.abs(r1 - r2);
}

export function neighbors(col, row) {
  const dirs = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ];
  const out = [];
  for (const [dc, dr] of dirs) {
    const nc = col + dc;
    const nr = row + dr;
    if (inBounds(nc, nr)) out.push({ col: nc, row: nr });
  }
  return out;
}

export function terrainAt(grid, col, row) {
  if (!inBounds(col, row)) return TERRAINS.mountain;
  return TERRAINS[grid[row][col]] ?? TERRAINS.grass;
}

export function unitAt(units, col, row) {
  return units.find((u) => u.alive && u.col === col && u.row === row) ?? null;
}

export function isAdjacentToMountain(grid, col, row) {
  for (const n of neighbors(col, row)) {
    if (grid[n.row][n.col] === 'mountain') return true;
  }
  return false;
}

export function effectiveMove(unit) {
  return Math.max(1, unit.move - (unit.pinned ? 1 : 0));
}

/** BFS reachable tiles for `unit`. Allies can pass through allies but cannot stop on them. */
export function getMoveRange(grid, units, unit) {
  const maxMove = effectiveMove(unit);
  const visited = new Map();
  const startKey = tileKey(unit.col, unit.row);
  visited.set(startKey, { col: unit.col, row: unit.row, cost: 0, prev: null, stoppable: true });
  const queue = [{ col: unit.col, row: unit.row, cost: 0 }];

  while (queue.length > 0) {
    const cur = queue.shift();
    if (cur.cost >= maxMove) continue;
    for (const n of neighbors(cur.col, cur.row)) {
      const t = terrainAt(grid, n.col, n.row);
      if (!t.passable) continue;
      const occupant = unitAt(units, n.col, n.row);
      if (occupant && occupant.team !== unit.team) continue;
      const nextCost = cur.cost + t.cost;
      if (nextCost > maxMove) continue;
      const k = tileKey(n.col, n.row);
      const prevBest = visited.get(k);
      if (!prevBest || nextCost < prevBest.cost) {
        visited.set(k, {
          col: n.col,
          row: n.row,
          cost: nextCost,
          prev: tileKey(cur.col, cur.row),
          stoppable: !occupant || occupant.id === unit.id,
        });
        queue.push({ col: n.col, row: n.row, cost: nextCost });
      }
    }
  }
  return visited;
}

/** Tiles a unit can legally finish movement on (excluding start tile unless includeStart). */
export function getStoppableMoveTiles(grid, units, unit, includeStart = false) {
  const map = getMoveRange(grid, units, unit);
  const out = [];
  for (const node of map.values()) {
    if (!node.stoppable) continue;
    if (!includeStart && node.col === unit.col && node.row === unit.row) continue;
    out.push(node);
  }
  return out;
}

/** BFS distance grid ignoring unit occupancy (used by AI to march toward closest foe). */
export function bfsDistanceFrom(grid, startCol, startRow) {
  const dist = new Map();
  const q = [{ col: startCol, row: startRow, d: 0 }];
  dist.set(tileKey(startCol, startRow), 0);
  while (q.length > 0) {
    const cur = q.shift();
    for (const n of neighbors(cur.col, cur.row)) {
      const t = terrainAt(grid, n.col, n.row);
      if (!t.passable) continue;
      const k = tileKey(n.col, n.row);
      if (!dist.has(k)) {
        dist.set(k, cur.d + 1);
        q.push({ col: n.col, row: n.row, d: cur.d + 1 });
      }
    }
  }
  return dist;
}

/** All tiles within Manhattan range (excluding origin unless minRange === 0). */
export function getRangeTiles(col, row, range, minRange = 1) {
  const out = [];
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const d = manhattan(col, row, c, r);
      if (d >= minRange && d <= range) out.push({ col: c, row: r });
    }
  }
  return out;
}

/** Flame Burst 5-tile cross AoE centered at (col, row). */
export function getCrossAoETiles(col, row) {
  const out = [{ col, row }];
  for (const n of neighbors(col, row)) out.push(n);
  return out;
}

/** Find a valid open adjacent landing tile for Wolf Rider Pounce. */
export function findPounceLanding(grid, units, caster, targetCol, targetRow) {
  const opts = neighbors(targetCol, targetRow).filter((n) => {
    const t = terrainAt(grid, n.col, n.row);
    if (!t.passable) return false;
    const occ = unitAt(units, n.col, n.row);
    return !occ || occ.id === caster.id;
  });
  opts.sort(
    (a, b) =>
      manhattan(caster.col, caster.row, a.col, a.row) -
      manhattan(caster.col, caster.row, b.col, b.row)
  );
  return opts[0] ?? null;
}

/**
 * Flanking/backstab check (+3 dmg):
 * True when another living ally of attacker is adjacent to target,
 * OR attacker strikes from behind target's facing side.
 */
export function isFlanking(units, attacker, target, fromCol = attacker.col, fromRow = attacker.row) {
  const otherAdjacentAlly = units.some(
    (u) =>
      u.alive &&
      u.team === attacker.team &&
      u.id !== attacker.id &&
      manhattan(u.col, u.row, target.col, target.row) === 1
  );
  if (otherAdjacentAlly) return true;
  // Backstab: target faces east (+1) and attacker is west (fromCol < target.col), or vice versa
  if (target.facing === 1 && fromCol < target.col) return true;
  if (target.facing === -1 && fromCol > target.col) return true;
  return false;
}

/** Check if target has an adjacent living ally of class Shieldbearer (Formation -20% dmg). */
export function hasAdjacentFormation(units, target) {
  return units.some(
    (u) =>
      u.alive &&
      u.team === target.team &&
      u.id !== target.id &&
      u.classId === 'shieldbearer' &&
      manhattan(u.col, u.row, target.col, target.row) === 1
  );
}

/** Check if attacker has an adjacent living ally (for Shieldbearer +2 ATK). */
export function hasAdjacentAlly(units, unit, fromCol = unit.col, fromRow = unit.row) {
  return units.some(
    (u) =>
      u.alive &&
      u.team === unit.team &&
      u.id !== unit.id &&
      manhattan(u.col, u.row, fromCol, fromRow) === 1
  );
}

/** Union of all tiles enemies can attack next turn (for orange threat overlay). */
export function computeEnemyThreat(grid, units) {
  const threatened = new Set();
  for (const enemy of units) {
    if (!enemy.alive || enemy.team !== 'enemy' || enemy.stunned) continue;
    const moves = getStoppableMoveTiles(grid, units, enemy, true);
    for (const m of moves) {
      for (const tile of getRangeTiles(m.col, m.row, enemy.range, 1)) {
        threatened.add(tileKey(tile.col, tile.row));
      }
    }
  }
  return threatened;
}
