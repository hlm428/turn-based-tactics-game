// 6-stage military-fantasy frontier campaign:
// 1 Greenwatch, 2 River Crossing, 3 Broken Ridge, 4 Ashen Village, 5 Iron Citadel, 6 Crownfall.
// Unlocks Field Mage after Map 1 and Ballista after Map 2; tracks stars & 50% lost-HP survivor heal.

import { parseGrid } from './grid.js';
import { createUnit, resetUidCounter, UNIT_CLASSES } from './units.js';

const SAVE_KEY = 'ironbound_frontier_campaign_v1';

export const CAMPAIGN_MAPS = [
  {
    id: 1,
    name: 'Greenwatch',
    subtitle: 'Sunlit Border Valley',
    biome: 'meadow',
    unlockClass: 'field_mage',
    unlockNote: 'Unlocks Field Mage on victory',
    rows: [
      '..F..R..M.',
      '.....R....',
      '.F...B..T.',
      '.....R....',
      '..T..R.F..',
      '.....B....',
      '.F...R..F.',
      '....MR....',
    ],
    playerSpawns: [
      { col: 2, row: 2 },
      { col: 1, row: 3 },
      { col: 2, row: 4 },
      { col: 1, row: 5 },
      { col: 3, row: 5 },
      { col: 2, row: 6 },
    ],
    enemies: [
      { classId: 'marauder', col: 7, row: 2 },
      { classId: 'raider', col: 6, row: 3 },
      { classId: 'crossbowman', col: 8, row: 2 },
      { classId: 'marauder', col: 7, row: 5 },
      { classId: 'raider', col: 8, row: 6 },
    ],
  },
  {
    id: 2,
    name: 'River Crossing',
    subtitle: 'Twin Stone Bridges',
    biome: 'river',
    unlockClass: 'ballista',
    unlockNote: 'Unlocks Ballista on victory',
    rows: [
      '.MM..R..F.',
      '.F...R..T.',
      '.....B..F.',
      '..F.RR....',
      '.T..R...M.',
      '....B...F.',
      '.F..R..T..',
      '....R..MM.',
    ],
    playerSpawns: [
      { col: 2, row: 1 },
      { col: 3, row: 2 },
      { col: 1, row: 4 },
      { col: 2, row: 4 },
      { col: 3, row: 5 },
      { col: 2, row: 6 },
    ],
    enemies: [
      { classId: 'marauder', col: 6, row: 2 },
      { classId: 'crossbowman', col: 8, row: 1 },
      { classId: 'raider', col: 6, row: 4 },
      { classId: 'brute', col: 6, row: 5 },
      { classId: 'warlock', col: 7, row: 6 },
      { classId: 'marauder', col: 7, row: 3 },
    ],
  },
  {
    id: 3,
    name: 'Broken Ridge',
    subtitle: 'Alpine High Ground',
    biome: 'ridge',
    unlockClass: null,
    unlockNote: 'Full 6-class roster active',
    rows: [
      '..MM..MM..',
      '.F..T...F.',
      '...M..M...',
      '.T......T.',
      '....MM....',
      '.F......F.',
      '..T.SS.T..',
      '..MM..MM..',
    ],
    playerSpawns: [
      { col: 1, row: 2 },
      { col: 1, row: 3 },
      { col: 2, row: 4 },
      { col: 1, row: 5 },
      { col: 2, row: 6 },
      { col: 0, row: 4 },
    ],
    enemies: [
      { classId: 'crossbowman', col: 8, row: 1 },
      { classId: 'marauder', col: 7, row: 2 },
      { classId: 'brute', col: 8, row: 3 },
      { classId: 'raider', col: 7, row: 5 },
      { classId: 'warlock', col: 8, row: 6 },
      { classId: 'siege_engine', col: 9, row: 4 },
    ],
  },
  {
    id: 4,
    name: 'Ashen Village',
    subtitle: 'Scorched Timber Outpost',
    biome: 'ashen',
    unlockClass: null,
    unlockNote: 'Watch Scorched earth burn (-2 HP)',
    rows: [
      '.F.TT..F..',
      '...T.SS.T.',
      '..SS.S..F.',
      '.T..SSS.T.',
      '..F.SS..T.',
      '.T..S.F...',
      '...TT..SS.',
      '.F....M.F.',
    ],
    playerSpawns: [
      { col: 1, row: 1 },
      { col: 1, row: 3 },
      { col: 2, row: 3 },
      { col: 1, row: 5 },
      { col: 2, row: 5 },
      { col: 0, row: 4 },
    ],
    enemies: [
      { classId: 'marauder', col: 6, row: 2 },
      { classId: 'raider', col: 7, row: 2 },
      { classId: 'crossbowman', col: 8, row: 1 },
      { classId: 'brute', col: 7, row: 4 },
      { classId: 'warlock', col: 8, row: 4 },
      { classId: 'marauder', col: 6, row: 5 },
      { classId: 'siege_engine', col: 9, row: 3 },
    ],
  },
  {
    id: 5,
    name: 'Iron Citadel',
    subtitle: 'Breached Inner Keep',
    biome: 'citadel',
    unlockClass: null,
    unlockNote: 'Heavy enemy siege garrison',
    rows: [
      'TTT.TT.TTT',
      'T..S..S..T',
      'T.TT..TT.T',
      '..S....S..',
      'T.T.SS.T.T',
      'T..F..F..T',
      'T.TT..TT.T',
      'TTT....TTT',
    ],
    playerSpawns: [
      { col: 1, row: 2 },
      { col: 1, row: 3 },
      { col: 1, row: 4 },
      { col: 2, row: 5 },
      { col: 1, row: 6 },
      { col: 0, row: 3 },
    ],
    enemies: [
      { classId: 'marauder', col: 6, row: 1 },
      { classId: 'brute', col: 6, row: 3 },
      { classId: 'raider', col: 7, row: 2 },
      { classId: 'crossbowman', col: 8, row: 1 },
      { classId: 'warlock', col: 7, row: 5 },
      { classId: 'marauder', col: 6, row: 6 },
      { classId: 'crossbowman', col: 8, row: 6 },
      { classId: 'siege_engine', col: 8, row: 3 },
    ],
  },
  {
    id: 6,
    name: 'Crownfall',
    subtitle: 'FINAL CITADEL SUMMIT',
    biome: 'crownfall',
    unlockClass: null,
    unlockNote: 'Final frontier battle',
    rows: [
      'MM.TTTT.MM',
      'M..T..T..M',
      '..S.TT.S..',
      'RBR.SS.RBR',
      '....TT....',
      '.F..S...F.',
      '..T....T..',
      '.F..TT..F.',
    ],
    playerSpawns: [
      { col: 2, row: 6 },
      { col: 3, row: 6 },
      { col: 4, row: 6 },
      { col: 5, row: 6 },
      { col: 6, row: 6 },
      { col: 7, row: 6 },
    ],
    enemies: [
      { classId: 'siege_engine', col: 4, row: 0 },
      { classId: 'siege_engine', col: 5, row: 0 },
      { classId: 'brute', col: 3, row: 1 },
      { classId: 'brute', col: 6, row: 1 },
      { classId: 'warlock', col: 4, row: 2 },
      { classId: 'crossbowman', col: 5, row: 2 },
      { classId: 'marauder', col: 2, row: 2 },
      { classId: 'marauder', col: 7, row: 2 },
      { classId: 'raider', col: 1, row: 3 },
      { classId: 'raider', col: 8, row: 3 },
    ],
  },
];

export function defaultCampaignProgress() {
  return {
    clearedMaps: [], // array of map IDs cleared (1..6) -> 1 star per map
    unlockedClasses: ['vanguard', 'longbow', 'wolf_rider', 'shieldbearer'],
    survivorHp: {}, // slot index -> carried HP after 50% lost-HP heal
  };
}

export function loadCampaignProgress() {
  try {
    const raw = window.localStorage.getItem(SAVE_KEY);
    if (!raw) return defaultCampaignProgress();
    const parsed = JSON.parse(raw);
    return {
      clearedMaps: Array.isArray(parsed.clearedMaps) ? parsed.clearedMaps : [],
      unlockedClasses: Array.isArray(parsed.unlockedClasses)
        ? parsed.unlockedClasses
        : defaultCampaignProgress().unlockedClasses,
      survivorHp: parsed.survivorHp && typeof parsed.survivorHp === 'object' ? parsed.survivorHp : {},
    };
  } catch {
    return defaultCampaignProgress();
  }
}

export function saveCampaignProgress(progress) {
  try {
    window.localStorage.setItem(SAVE_KEY, JSON.stringify(progress));
  } catch {
    // Private browsing or blocked storage: progress persists for session.
  }
}

/** Build the 6-unit player squad from unlocked classes. */
export function buildDefaultSquad(unlockedClasses) {
  const hasMage = unlockedClasses.includes('field_mage');
  const hasBallista = unlockedClasses.includes('ballista');
  return [
    'vanguard',
    'shieldbearer',
    'wolf_rider',
    'longbow',
    hasMage ? 'field_mage' : 'vanguard',
    hasBallista ? 'ballista' : 'longbow',
  ];
}

/** Record victory on a map, unlock Mage/Ballista, and heal surviving allies by 50% of lost HP. */
export function recordMapVictory(progress, mapId, battleState) {
  const next = {
    clearedMaps: [...progress.clearedMaps],
    unlockedClasses: [...progress.unlockedClasses],
    survivorHp: {},
  };
  if (!next.clearedMaps.includes(mapId)) next.clearedMaps.push(mapId);
  const mapDef = CAMPAIGN_MAPS.find((m) => m.id === mapId);
  const newlyUnlocked = [];
  if (mapDef?.unlockClass && !next.unlockedClasses.includes(mapDef.unlockClass)) {
    next.unlockedClasses.push(mapDef.unlockClass);
    newlyUnlocked.push(UNIT_CLASSES[mapDef.unlockClass].name);
  }
  const players = battleState.units.filter((u) => u.team === 'player');
  players.forEach((u, idx) => {
    if (u.alive) {
      const lost = u.maxHp - u.hp;
      const healed = u.hp + Math.ceil(lost * 0.5);
      next.survivorHp[idx] = Math.min(u.maxHp, healed);
    }
  });
  saveCampaignProgress(next);
  return { progress: next, newlyUnlocked };
}

/** Instantiate a live playable battle state for any campaign stage (1..6). */
export function createBattleState(mapId, progress, customSquad = null) {
  resetUidCounter();
  const mapDef = CAMPAIGN_MAPS.find((m) => m.id === mapId) ?? CAMPAIGN_MAPS[0];
  const grid = parseGrid(mapDef.rows);
  const squad = customSquad ?? buildDefaultSquad(progress.unlockedClasses);
  const units = [];

  squad.forEach((classId, idx) => {
    const sp = mapDef.playerSpawns[idx];
    const baseMax = UNIT_CLASSES[classId].hp;
    const carried = progress.survivorHp?.[idx];
    const startHp = carried && carried > 0 ? Math.min(baseMax, carried) : baseMax;
    units.push(createUnit(classId, sp.col, sp.row, { hp: startHp }));
  });

  mapDef.enemies.forEach((e) => {
    units.push(createUnit(e.classId, e.col, e.row));
  });

  return {
    mapId: mapDef.id,
    mapName: mapDef.name,
    mapSubtitle: mapDef.subtitle,
    biome: mapDef.biome,
    grid,
    units,
    fallen: [],
    effects: [],
    round: 1,
    phase: 'player',
    outcome: null,
    totalAllies: squad.length,
    totalEnemies: mapDef.enemies.length,
    clearedCount: progress.clearedMaps.length,
    selectedUnitId: units[0]?.id ?? null,
    actionMode: 'move', // 'move' | 'attack' | 'skill'
    cursor: { col: units[0]?.col ?? 2, row: units[0]?.row ?? 3 },
    hoverTile: null,
    preview: null,
    showThreat: false,
    activeEnemyId: null,
    shotName: null,
    log: [
      {
        round: 1,
        text: `Map ${mapDef.id}: ${mapDef.name} — Defeat all ${mapDef.enemies.length} enemies!`,
        tone: 'info',
      },
    ],
  };
}
