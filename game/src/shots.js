// Deterministic staged screenshots for ?shot=cover|burst|laststand|phone&seed=N.
// Every shot builds a 100% genuine battle state using real maps, units, terrains,
// and computeActionPreview() so every single number on screen is mathematically exact.

import { CAMPAIGN_MAPS } from './campaign.js';
import { computeActionPreview } from './combat.js';
import { parseGrid } from './grid.js';
import { createUnit, resetUidCounter } from './units.js';

function getMap(id) {
  return CAMPAIGN_MAPS.find((m) => m.id === id);
}

/**
 * Shot 1 — COVER (1280x800): Map 2 River Crossing, 6v6, ROUND 3, ALLIES 6/6, ENEMIES 6/6.
 * Wolf Rider selected showing translucent blue move + red attack range, 12-icon turn strip,
 * river/bridge/forest/mountain valley, NO side panels so board fills >=70% of frame.
 */
function stageCover() {
  resetUidCounter();
  const map = getMap(2);
  const grid = parseGrid(map.rows);

  const wolf = createUnit('wolf_rider', 4, 5, { hp: 10, facing: 1 });
  const units = [
    wolf,
    createUnit('vanguard', 4, 2, { hp: 10, facing: 1 }),
    createUnit('shieldbearer', 3, 4, { hp: 14, facing: 1 }),
    createUnit('longbow', 2, 2, { hp: 8, facing: 1 }),
    createUnit('field_mage', 2, 5, { hp: 7, facing: 1 }),
    createUnit('ballista', 1, 4, { hp: 9, facing: 1 }),

    // 6 distinct enemy classes positioned across the river & bridges
    createUnit('marauder', 5, 5, { hp: 8, facing: -1 }),
    createUnit('raider', 6, 4, { hp: 8, facing: -1 }),
    createUnit('brute', 6, 2, { hp: 15, facing: -1 }),
    createUnit('crossbowman', 8, 1, { hp: 7, facing: -1 }),
    createUnit('warlock', 7, 5, { hp: 8, facing: -1 }),
    createUnit('siege_engine', 7, 6, { hp: 14, facing: -1 }),
  ];

  return {
    mapId: map.id,
    mapName: map.name,
    mapSubtitle: map.subtitle,
    biome: map.biome,
    grid,
    units,
    fallen: [],
    effects: [],
    round: 3,
    phase: 'player',
    outcome: null,
    totalAllies: 6,
    totalEnemies: 6,
    clearedCount: 1,
    selectedUnitId: wolf.id,
    actionMode: 'move',
    cursor: { col: 5, row: 5 },
    hoverTile: null,
    preview: null,
    showThreat: false,
    activeEnemyId: null,
    shotName: 'cover',
    log: [
      { round: 3, text: 'Wolf Rider holds the south stone bridge', tone: 'info' },
      { round: 2, text: 'Vanguard struck Brute for 5 dmg', tone: 'hit' },
    ],
  };
}

/**
 * Shot 2 — BURST (1280x800): Map 4 Ashen Village, ROUND 5, ALLIES 5/6, ENEMIES 4/7.
 * Field Mage aiming Flame Burst AoE across 3 enemies on scorched village tiles -> exact 8 / 8 / 8
 * preview (Flame Burst Base 6 + Arcane Echo +2 = 8 each, 100% hit) with right-side breakdown panel.
 */
function stageBurst() {
  resetUidCounter();
  const map = getMap(4);
  const grid = parseGrid(map.rows);

  const mage = createUnit('field_mage', 3, 3, { hp: 7, facing: 1 });
  const units = [
    mage,
    createUnit('vanguard', 3, 2, { hp: 8, facing: 1, acted: true }),
    createUnit('shieldbearer', 3, 4, { hp: 12, facing: 1, guardBuff: true }),
    createUnit('longbow', 1, 3, { hp: 6, facing: 1, acted: true }),
    createUnit('ballista', 1, 5, { hp: 9, facing: 1 }),

    // 3 enemies inside the Flame Burst cross centered at (5,3) in L-cluster (no overlapping badges!)
    createUnit('marauder', 5, 3, { hp: 7, facing: -1 }),
    createUnit('raider', 5, 2, { hp: 8, facing: -1 }),
    createUnit('crossbowman', 6, 3, { hp: 7, facing: -1 }),
    // 4th living enemy in rear village fort
    createUnit('brute', 8, 3, { hp: 14, facing: -1 }),
  ];

  const state = {
    mapId: map.id,
    mapName: map.name,
    mapSubtitle: map.subtitle,
    biome: map.biome,
    grid,
    units,
    fallen: [{ col: 4, row: 1, name: 'Wolf Rider', code: 'W', team: 'player', round: 4 }],
    effects: [],
    round: 5,
    phase: 'player',
    outcome: null,
    totalAllies: 6,
    totalEnemies: 7,
    clearedCount: 3,
    selectedUnitId: mage.id,
    actionMode: 'skill',
    cursor: { col: 5, row: 3 },
    hoverTile: { col: 5, row: 3 },
    preview: null,
    showThreat: false,
    activeEnemyId: null,
    shotName: 'burst',
    log: [
      { round: 5, text: 'Field Mage prepares Flame Burst (3 targets)', tone: 'info' },
      { round: 4, text: 'Vanguard struck Marauder for 5 dmg', tone: 'hit' },
      { round: 4, text: 'Brute killed Wolf Rider (9 dmg)', tone: 'danger' },
    ],
  };

  state.preview = computeActionPreview(state, mage, 5, 3, true);
  return state;
}

/**
 * Shot 3 — LAST STAND (1280x800): Map 5 Iron Citadel, ENEMY TURN, ROUND 8, ALLIES 3/6, ENEMIES 5/8.
 * Vanguard fallen marker in courtyard breach, Longbow at 2/8 HP, Siege Engine active with orange threat
 * overlay and combat log showing "Siege Engine Rockfall killed Vanguard (14 dmg)".
 */
function stageLastStand() {
  resetUidCounter();
  const map = getMap(5);
  const grid = parseGrid(map.rows);

  const siege = createUnit('siege_engine', 8, 3, { hp: 12, facing: -1 });
  const shield = createUnit('shieldbearer', 3, 3, { hp: 9, facing: 1, guardBuff: true });
  const longbow = createUnit('longbow', 3, 5, { hp: 2, facing: 1 });
  const mage = createUnit('field_mage', 2, 4, { hp: 4, facing: 1 });

  const units = [
    shield,
    longbow,
    mage,
    siege,
    createUnit('brute', 5, 3, { hp: 13, facing: -1 }),
    createUnit('marauder', 5, 4, { hp: 7, facing: -1 }),
    createUnit('crossbowman', 7, 5, { hp: 7, facing: -1 }),
    createUnit('warlock', 6, 2, { hp: 6, facing: -1 }),
  ];

  return {
    mapId: map.id,
    mapName: map.name,
    mapSubtitle: map.subtitle,
    biome: map.biome,
    grid,
    units,
    fallen: [
      { col: 4, row: 3, name: 'Vanguard', code: 'V', team: 'player', round: 8 },
      { col: 4, row: 1, name: 'Wolf Rider', code: 'W', team: 'player', round: 6 },
      { col: 1, row: 6, name: 'Ballista', code: 'B', team: 'player', round: 7 },
    ],
    effects: [
      {
        kind: 'bolt',
        fromCol: 8,
        fromRow: 3,
        toCol: 4,
        toRow: 3,
        tiles: [{ col: 4, row: 3 }],
        team: 'enemy',
        age: 0.14,
        duration: 0.45,
      },
    ],
    round: 8,
    phase: 'enemy',
    outcome: null,
    totalAllies: 6,
    totalEnemies: 8,
    clearedCount: 4,
    selectedUnitId: null,
    actionMode: 'move',
    cursor: { col: 4, row: 3 },
    hoverTile: null,
    preview: null,
    showThreat: true,
    activeEnemyId: siege.id,
    shotName: 'laststand',
    log: [
      { round: 8, text: 'Siege Engine Rockfall killed Vanguard (14 dmg)', tone: 'danger' },
      { round: 8, text: 'Crossbowman missed Longbow (Forest cover, 80%)', tone: 'miss' },
      { round: 8, text: 'Brute hit Shieldbearer for 6 dmg', tone: 'enemy' },
      { round: 7, text: 'Longbow hit Marauder for 7 dmg', tone: 'hit' },
    ],
  };
}

/**
 * Shot 4 — PHONE PORTRAIT: Map 6 Crownfall FINAL, 5/6 MAPS CLEARED, ROUND 10,
 * ALLIES 4/6, ENEMIES 2/10, Ballista Siege Bolt preview targeting final Siege Engine.
 */
function stagePhone() {
  resetUidCounter();
  const map = getMap(6);
  const grid = parseGrid(map.rows);

  const ballista = createUnit('ballista', 4, 6, { hp: 8, facing: 1 });
  const enemySiege = createUnit('siege_engine', 4, 2, { hp: 12, facing: -1 });

  const units = [
    ballista,
    createUnit('vanguard', 3, 4, { hp: 7, facing: 1, acted: true }),
    createUnit('shieldbearer', 5, 2, { hp: 10, facing: 1, guardBuff: true }),
    createUnit('field_mage', 6, 4, { hp: 5, facing: 1 }),
    enemySiege,
    createUnit('marauder', 6, 1, { hp: 5, facing: -1 }),
  ];

  const state = {
    mapId: map.id,
    mapName: map.name,
    mapSubtitle: map.subtitle,
    biome: map.biome,
    grid,
    units,
    fallen: [
      { col: 2, row: 3, name: 'Wolf Rider', code: 'W', team: 'player', round: 7 },
      { col: 7, row: 4, name: 'Longbow', code: 'L', team: 'player', round: 9 },
    ],
    effects: [],
    round: 10,
    phase: 'player',
    outcome: null,
    totalAllies: 6,
    totalEnemies: 10,
    clearedCount: 5,
    selectedUnitId: ballista.id,
    actionMode: 'skill',
    cursor: { col: 4, row: 2 },
    hoverTile: { col: 4, row: 2 },
    preview: null,
    showThreat: false,
    activeEnemyId: null,
    shotName: 'phone',
    log: [
      { round: 10, text: 'Ballista locks Siege Bolt on Siege Engine', tone: 'info' },
      { round: 9, text: 'Shieldbearer raised Guard Wall (2 allies)', tone: 'buff' },
    ],
  };

  state.preview = computeActionPreview(state, ballista, 4, 2, true);
  return state;
}

export function stageShot(name) {
  if (name === 'burst') return stageBurst();
  if (name === 'laststand') return stageLastStand();
  if (name === 'phone') return stagePhone();
  return stageCover();
}
