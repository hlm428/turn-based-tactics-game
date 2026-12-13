// IRONBOUND FRONTIER — Main controller, animation loop, HUD sync, campaign flow,
// animated enemy AI turns, and deterministic ?shot=cover|burst|laststand|phone mode.

import { chooseEnemyAction } from './ai.js';
import { createAudio } from './audio.js';
import {
  CAMPAIGN_MAPS,
  createBattleState,
  loadCampaignProgress,
  recordMapVictory,
} from './campaign.js';
import { computeActionPreview, executeAction, pushLog } from './combat.js';
import { getMoveRange, getRangeTiles, manhattan, terrainAt, tileKey, unitAt } from './grid.js';
import { bindInput } from './input.js';
import { createRenderer } from './render.js';
import { stageShot } from './shots.js';
import {
  allPlayerUnitsDone,
  checkBattleOutcome,
  countTeam,
  endEnemyTurn,
  endPlayerTurn,
  getTurnOrder,
} from './turns.js';
import { createRng, PLAYER_CLASS_IDS, UNIT_CLASSES } from './units.js';

const params = new URLSearchParams(window.location.search);
const shotParam = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : 101;
const rng = createRng(seed);

const canvas = document.getElementById('board');
const topBar = document.getElementById('top-bar');
const mapBadge = document.getElementById('map-badge');
const clearedBadge = document.getElementById('cleared-badge');
const statRound = document.getElementById('stat-round');
const statAllies = document.getElementById('stat-allies');
const statEnemies = document.getElementById('stat-enemies');
const turnBanner = document.getElementById('turn-banner');
const turnStrip = document.getElementById('turn-strip');
const previewCard = document.getElementById('preview-card');
const logCard = document.getElementById('log-card');
const unitCard = document.getElementById('unit-card');
const btnMove = document.getElementById('btn-move');
const btnAttack = document.getElementById('btn-attack');
const btnSkill = document.getElementById('btn-skill');
const btnWait = document.getElementById('btn-wait');
const btnEnd = document.getElementById('btn-end');
const btnThreat = document.getElementById('btn-threat');
const btnCampaign = document.getElementById('btn-campaign');
const btnMute = document.getElementById('btn-mute');
const modalBackdrop = document.getElementById('modal-backdrop');
const modalBox = document.getElementById('modal-box');
const srStatus = document.getElementById('sr-status');

const sfx = createAudio();
const renderer = createRenderer(canvas);

let progress = loadCampaignProgress();
let state = shotParam ? stageShot(shotParam) : createBattleState(1, progress);
let modalMode = shotParam ? null : 'campaign'; // 'campaign' | 'victory' | 'defeat' | null
let selectedCampaignMap = 1;
let lastVictoryUnlocks = [];
let enemyQueue = [];
let enemyTimer = 0;

function announce(msg) {
  srStatus.textContent = msg;
}

function getSelectedUnit() {
  return state.units.find((u) => u.alive && u.id === state.selectedUnitId) ?? null;
}

function selectNextReadyAlly(step = 1) {
  const ready = state.units.filter((u) => u.alive && u.team === 'player' && !u.acted);
  if (ready.length === 0) {
    state.selectedUnitId = null;
    state.preview = null;
    return;
  }
  const idx = ready.findIndex((u) => u.id === state.selectedUnitId);
  const next = ready[(idx + step + ready.length) % ready.length];
  state.selectedUnitId = next.id;
  state.actionMode = next.moved ? 'attack' : 'move';
  state.cursor = { col: next.col, row: next.row };
  state.preview = null;
}

function startBattle(mapId) {
  state = createBattleState(mapId, progress);
  enemyQueue = [];
  enemyTimer = 0;
  modalMode = null;
  modalBackdrop.classList.add('hidden');
  sfx.play('click');
  announce(`Map ${state.mapId}: ${state.mapName}. Round 1.`);
  syncUI();
}

function finishBattle(outcome) {
  state.outcome = outcome;
  if (outcome === 'victory') {
    const res = recordMapVictory(progress, state.mapId, state);
    progress = res.progress;
    lastVictoryUnlocks = res.newlyUnlocked;
    state.clearedCount = progress.clearedMaps.length;
    sfx.play('victory');
    modalMode = 'victory';
    announce(`Victory on ${state.mapName}!`);
  } else {
    sfx.play('defeat');
    modalMode = 'defeat';
    announce(`Defeat on ${state.mapName}.`);
  }
  renderModal();
  syncUI();
}

function beginEnemyTurnFlow() {
  endPlayerTurn(state);
  state.selectedUnitId = null;
  state.preview = null;
  if (state.outcome) {
    finishBattle(state.outcome);
    return;
  }
  enemyQueue = state.units
    .filter((u) => u.alive && u.team === 'enemy' && !u.acted)
    .sort((a, b) => b.init - a.init);
  enemyTimer = 0.42;
  syncUI();
}

function stepEnemyAI(dt) {
  if (state.phase !== 'enemy' || state.outcome || shotParam) return;
  enemyTimer -= dt;
  if (enemyTimer > 0) return;

  while (enemyQueue.length > 0 && !enemyQueue[0].alive) enemyQueue.shift();

  if (enemyQueue.length === 0) {
    state.activeEnemyId = null;
    endEnemyTurn(state);
    if (state.outcome) {
      finishBattle(state.outcome);
      return;
    }
    selectNextReadyAlly(1);
    syncUI();
    return;
  }

  const enemy = enemyQueue.shift();
  state.activeEnemyId = enemy.id;
  const plan = chooseEnemyAction(state, enemy);

  if (plan.moveTo && (plan.moveTo.col !== enemy.col || plan.moveTo.row !== enemy.row)) {
    const movedDist = manhattan(enemy.col, enemy.row, plan.moveTo.col, plan.moveTo.row);
    if (plan.moveTo.col > enemy.col) enemy.facing = 1;
    else if (plan.moveTo.col < enemy.col) enemy.facing = -1;
    enemy.col = plan.moveTo.col;
    enemy.row = plan.moveTo.row;
    enemy.tilesMoved = movedDist;
    enemy.moved = true;
    sfx.play('move');
  }

  if (plan.type === 'attack') {
    const preview = computeActionPreview(state, enemy, plan.targetCol, plan.targetRow, plan.useSkill);
    if (preview) executeAction(state, preview, rng, sfx);
  } else {
    enemy.acted = true;
    pushLog(state, `${enemy.name} advances across ${terrainAt(state.grid, enemy.col, enemy.row).name}`, 'enemy');
  }

  const outcome = checkBattleOutcome(state);
  if (outcome) {
    state.activeEnemyId = null;
    finishBattle(outcome);
    return;
  }

  enemyTimer = 0.52;
  syncUI();
}

function updatePreviewForTile(col, row) {
  const sel = getSelectedUnit();
  if (!sel || sel.team !== 'player' || state.phase !== 'player' || sel.acted) {
    state.preview = null;
    return;
  }
  if (state.actionMode === 'skill' && sel.cooldown === 0) {
    const sk = sel.active;
    if (sk.kind === 'self_aura') {
      state.preview = computeActionPreview(state, sel, sel.col, sel.row, true);
      return;
    }
    const dist = manhattan(sel.col, sel.row, col, row);
    if (dist >= 1 && dist <= sk.range) {
      const p = computeActionPreview(state, sel, col, row, true);
      if (p && p.targets.length > 0) {
        state.preview = p;
        return;
      }
    }
    state.preview = null;
    return;
  }

  if (state.actionMode === 'attack' || state.actionMode === 'move') {
    const target = unitAt(state.units, col, row);
    if (target && target.team === 'enemy') {
      const dist = manhattan(sel.col, sel.row, col, row);
      if (dist >= 1 && dist <= sel.range) {
        state.preview = computeActionPreview(state, sel, col, row, false);
        return;
      }
    }
  }
  state.preview = null;
}

function confirmCurrentPreview() {
  if (!state.preview || state.phase !== 'player' || state.outcome) return false;
  const ok = executeAction(state, state.preview, rng, sfx);
  if (!ok) return false;
  state.preview = null;

  const outcome = checkBattleOutcome(state);
  if (outcome) {
    finishBattle(outcome);
    return true;
  }
  if (allPlayerUnitsDone(state)) {
    beginEnemyTurnFlow();
  } else {
    selectNextReadyAlly(1);
    syncUI();
  }
  return true;
}

function handleTileClick(col, row) {
  if (modalMode || state.phase !== 'player' || state.outcome || shotParam) return;
  state.cursor = { col, row };

  const clickedUnit = unitAt(state.units, col, row);
  const sel = getSelectedUnit();

  // Clicking a ready ally switches selection (unless casting self-aura on self)
  if (
    clickedUnit &&
    clickedUnit.team === 'player' &&
    !(sel && clickedUnit.id === sel.id && state.actionMode === 'skill' && sel.active.kind === 'self_aura')
  ) {
    state.selectedUnitId = clickedUnit.id;
    state.actionMode = clickedUnit.moved ? 'attack' : 'move';
    state.preview = null;
    sfx.play('click');
    syncUI();
    return;
  }

  if (!sel || sel.team !== 'player' || sel.acted) return;

  // If clicking same preview center twice, confirm immediately!
  if (
    state.preview &&
    state.preview.centerCol === col &&
    state.preview.centerRow === row &&
    (state.preview.targets.length > 0 || state.preview.mode === 'buff')
  ) {
    confirmCurrentPreview();
    return;
  }

  // Skill targeting
  if (state.actionMode === 'skill' && sel.cooldown === 0) {
    updatePreviewForTile(col, row);
    if (state.preview) {
      sfx.play('click');
      syncUI();
    }
    return;
  }

  // Attacking enemy in range
  if (clickedUnit && clickedUnit.team === 'enemy') {
    const dist = manhattan(sel.col, sel.row, col, row);
    if (dist >= 1 && dist <= sel.range) {
      state.actionMode = 'attack';
      updatePreviewForTile(col, row);
      sfx.play('click');
      syncUI();
      return;
    }
  }

  // Moving selected unit
  if (state.actionMode === 'move' && !sel.moved) {
    const moveMap = getMoveRange(state.grid, state.units, sel);
    const dest = moveMap.get(tileKey(col, row));
    if (dest && dest.stoppable && (dest.col !== sel.col || dest.row !== sel.row)) {
      if (dest.col > sel.col) sel.facing = 1;
      else if (dest.col < sel.col) sel.facing = -1;
      sel.col = dest.col;
      sel.row = dest.row;
      sel.moved = true;
      sel.tilesMoved = dest.cost;
      state.preview = null;
      sfx.play('move');
      pushLog(
        state,
        `${sel.name} moved to (${dest.col + 1},${dest.row + 1}) ${terrainAt(state.grid, dest.col, dest.row).name}`,
        'info'
      );
      // Automatically switch to attack mode if an enemy is in range
      const hasFoeInRange = getRangeTiles(sel.col, sel.row, sel.range, 1).some((t) => {
        const u = unitAt(state.units, t.col, t.row);
        return u && u.team === 'enemy';
      });
      state.actionMode = hasFoeInRange ? 'attack' : 'move';
      syncUI();
    }
  }
}

function setActionMode(mode) {
  if (modalMode || state.phase !== 'player' || state.outcome) return;
  const sel = getSelectedUnit();
  if (!sel || sel.acted) return;
  if (mode === 'skill' && sel.cooldown > 0) return;
  state.actionMode = mode;
  state.preview = null;
  if (mode === 'skill' && sel.active.kind === 'self_aura') {
    state.preview = computeActionPreview(state, sel, sel.col, sel.row, true);
  }
  sfx.play('click');
  syncUI();
}

function waitSelectedUnit() {
  if (modalMode || state.phase !== 'player' || state.outcome) return;
  const sel = getSelectedUnit();
  if (!sel || sel.acted) return;
  sel.acted = true;
  state.preview = null;
  sfx.play('click');
  pushLog(state, `${sel.name} holds position`, 'info');
  if (allPlayerUnitsDone(state)) beginEnemyTurnFlow();
  else {
    selectNextReadyAlly(1);
    syncUI();
  }
}

function renderTurnStrip() {
  const order = getTurnOrder(state);
  turnStrip.innerHTML = '';
  for (const u of order) {
    const btn = document.createElement('button');
    btn.type = 'button';
    const isCrit = u.hp <= Math.ceil(u.maxHp * 0.35);
    btn.className = `turn-chip ${u.team}${u.id === state.selectedUnitId || u.id === state.activeEnemyId ? ' selected' : ''}${u.acted && u.team === state.phase ? ' done' : ''}${isCrit ? ' critical' : ''}`;
    btn.innerHTML = `<span>${u.code}</span><span class="chip-hp">${u.hp}/${u.maxHp}</span>`;
    btn.title = `${u.name} (${u.hp}/${u.maxHp} HP)`;
    btn.addEventListener('click', () => {
      if (state.phase === 'player' && u.team === 'player' && !shotParam) {
        state.selectedUnitId = u.id;
        state.actionMode = u.moved ? 'attack' : 'move';
        state.preview = null;
        syncUI();
      }
    });
    turnStrip.appendChild(btn);
  }
}

function renderPreviewCard() {
  if (!state.preview) {
    previewCard.classList.add('hidden');
    return;
  }
  const p = state.preview;
  previewCard.classList.remove('hidden');

  if (p.mode === 'buff') {
    previewCard.innerHTML = `
      <div class="card-kicker">ACTIVE SKILL PREVIEW</div>
      <div class="card-title">${p.attacker.name} · ${p.skill.name}</div>
      <div class="dmg-hero" style="background:linear-gradient(135deg,#1d5fd1,#103b87)">
        <div class="dmg-big">-35% DMG</div>
        <div class="dmg-meta"><span class="kill-tag">${p.allies.length} ALLIES</span><span class="hit-tag">100% APPLY</span></div>
      </div>
      <div class="breakdown-list">
        <div class="breakdown-row"><span>Effect</span><strong>Guard Wall Aura</strong></div>
        <div class="breakdown-row"><span>Cooldown</span><strong>${p.skill.cd} Rounds</strong></div>
      </div>
      <button id="btn-confirm-preview" class="confirm-btn" type="button">ACTIVATE ${p.skill.name.toUpperCase()}</button>
    `;
  } else {
    const first = p.targets[0];
    const isMulti = p.targets.length > 1;
    const heroNum = isMulti ? p.targets.map((t) => t.damage).join(' / ') : `${first.damage} DMG`;
    const anyKill = p.targets.some((t) => t.lethal);
    const killCount = p.targets.filter((t) => t.lethal).length;
    const titleStr = isMulti
      ? `${p.skill ? p.skill.name : 'Attack'} · ${p.targets.length} Targets`
      : `${p.attacker.name} → ${first.target.name}`;

    const breakdownHtml = first.breakdown
      .map((b) => `<div class="breakdown-row"><span>${b.label}</span><strong>${b.value}</strong></div>`)
      .join('');

    const targetsHtml = p.targets
      .map((t) => {
        const afterHp = Math.max(0, t.target.hp - t.damage);
        return `<div class="target-row">
          <span>${t.target.name} (${t.target.hp}→${afterHp})</span>
          <span class="target-dmg">${t.damage}${t.lethal ? ' KILL' : ''}</span>
        </div>`;
      })
      .join('');

    previewCard.innerHTML = `
      <div class="card-kicker">${p.skill ? `${p.attacker.name} · ${p.skill.name}` : 'COMBAT PREVIEW'}</div>
      <div class="card-title">${titleStr}</div>
      <div class="dmg-hero">
        <div class="dmg-big">${heroNum}</div>
        <div class="dmg-meta">
          ${anyKill ? `<span class="kill-tag">${killCount > 1 ? `${killCount}× KILL` : 'KILL'}</span>` : ''}
          <span class="hit-tag">${first.hitChance}% HIT</span>
        </div>
      </div>
      <div class="breakdown-list">
        ${breakdownHtml}
        ${first.counterDamage > 0 ? `<div class="breakdown-row"><span>Enemy Counter</span><strong>-${first.counterDamage} HP</strong></div>` : ''}
      </div>
      <div class="target-list">${targetsHtml}</div>
      <button id="btn-confirm-preview" class="confirm-btn" type="button">CONFIRM ${p.skill ? p.skill.name.toUpperCase() : 'ATTACK'}</button>
    `;
  }

  const confirmBtn = document.getElementById('btn-confirm-preview');
  if (confirmBtn) confirmBtn.addEventListener('click', () => confirmCurrentPreview());
}

function renderLogCard() {
  const showLog = !state.preview && (state.phase === 'enemy' || state.shotName === 'laststand');
  if (!showLog) {
    logCard.classList.add('hidden');
    return;
  }
  logCard.classList.remove('hidden');

  const fallenVanguard = state.fallen.find((f) => f.team === 'player');
  const criticalAlly = state.units.find(
    (u) => u.alive && u.team === 'player' && u.hp <= Math.ceil(u.maxHp * 0.35)
  );

  const alertsHtml = `
    <div class="alert-strip">
      ${fallenVanguard ? `<div class="alert-pill alert-fallen">${fallenVanguard.name.toUpperCase()} FALLEN · ROUND ${fallenVanguard.round}</div>` : ''}
      ${criticalAlly ? `<div class="alert-pill alert-crit">${criticalAlly.name.toUpperCase()} CRITICAL · ${criticalAlly.hp}/${criticalAlly.maxHp} HP</div>` : ''}
    </div>
  `;

  const linesHtml = state.log
    .slice(0, 6)
    .map((entry) => `<div class="log-line ${entry.tone}">R${entry.round}: ${entry.text}</div>`)
    .join('');

  logCard.innerHTML = `
    <div class="card-kicker">BATTLE LOG · ROUND ${state.round}</div>
    <div class="card-title">${state.mapName} — ${state.phase === 'enemy' ? 'Enemy Assault' : 'Frontier'}</div>
    ${alertsHtml}
    <div class="log-entries">${linesHtml}</div>
  `;
}

function renderBottomBar() {
  const sel = getSelectedUnit();
  if (!sel) {
    const activeEnemy = state.units.find((u) => u.alive && u.id === state.activeEnemyId);
    if (activeEnemy) {
      unitCard.innerHTML = `
        <div class="unit-emblem enemy">${activeEnemy.code}</div>
        <div class="unit-info">
          <div class="unit-name-row">${activeEnemy.name} (Enemy Acting)</div>
          <div class="unit-stats-row">
            <span>HP ${activeEnemy.hp}/${activeEnemy.maxHp}</span>
            <span>MV ${activeEnemy.move}</span>
            <span>RNG ${activeEnemy.range}</span>
            <span class="unit-passive">${activeEnemy.passive.name}: ${activeEnemy.passive.desc}</span>
          </div>
        </div>
      `;
    } else {
      unitCard.innerHTML = `
        <div class="unit-emblem">★</div>
        <div class="unit-info">
          <div class="unit-name-row">${state.mapName}</div>
          <div class="unit-stats-row"><span>Click a blue unit or press Tab to command</span></div>
        </div>
      `;
    }
    btnMove.disabled = true;
    btnAttack.disabled = true;
    btnSkill.disabled = true;
    btnWait.disabled = true;
    btnSkill.textContent = 'SKILL';
    btnEnd.disabled = state.phase !== 'player';
    return;
  }

  const t = terrainAt(state.grid, sel.col, sel.row);
  unitCard.innerHTML = `
    <div class="unit-emblem">${sel.code}</div>
    <div class="unit-info">
      <div class="unit-name-row">${sel.name} <span>HP ${sel.hp}/${sel.maxHp}</span></div>
      <div class="unit-stats-row">
        <span>MV ${sel.move}</span>
        <span>RNG ${sel.range}</span>
        <span>ATK ${sel.atk}</span>
        <span>${t.name}</span>
        <span class="unit-passive">${sel.passive.name}</span>
      </div>
    </div>
  `;

  const locked = state.phase !== 'player' || sel.acted;
  btnMove.disabled = locked || sel.moved;
  btnAttack.disabled = locked;
  btnSkill.disabled = locked || sel.cooldown > 0;
  btnWait.disabled = locked;
  btnEnd.disabled = state.phase !== 'player';

  btnSkill.textContent =
    sel.cooldown > 0 ? `${sel.active.name.toUpperCase()} (${sel.cooldown})` : sel.active.name.toUpperCase();

  btnMove.classList.toggle('active', !locked && state.actionMode === 'move');
  btnAttack.classList.toggle('active', !locked && state.actionMode === 'attack');
  btnSkill.classList.toggle('active', !locked && state.actionMode === 'skill');
}

function renderModal() {
  if (!modalMode) {
    modalBackdrop.classList.add('hidden');
    return;
  }
  modalBackdrop.classList.remove('hidden');

  if (modalMode === 'campaign') {
    const mapsHtml = CAMPAIGN_MAPS.map((m) => {
      const cleared = progress.clearedMaps.includes(m.id);
      const isSel = selectedCampaignMap === m.id;
      return `<button type="button" class="map-card${isSel ? ' selected' : ''}${cleared ? ' cleared' : ''}" data-map="${m.id}">
        <div class="map-card-top"><span>STAGE ${m.id}/6</span><span class="star-tag">${cleared ? '★ CLEARED' : `${m.enemies.length} FOES`}</span></div>
        <div class="map-card-name">${m.name}</div>
        <div class="map-card-note">${m.unlockNote}</div>
      </button>`;
    }).join('');

    const rosterHtml = PLAYER_CLASS_IDS.map((cid) => {
      const c = UNIT_CLASSES[cid];
      const unlocked = progress.unlockedClasses.includes(cid);
      return `<div class="roster-pill${unlocked ? '' : ' locked'}">
        <div>${c.name}</div>
        <div>${unlocked ? `HP ${c.hp} · MV ${c.move}` : 'Locked'}</div>
      </div>`;
    }).join('');

    modalBox.innerHTML = `
      <div class="modal-header">
        <div>
          <h1 class="modal-title">IRONBOUND FRONTIER</h1>
          <p class="modal-sub">6-Stage Frontier Tactics · ${progress.clearedMaps.length}/6 Maps Cleared · Survivors Heal 50% Lost HP</p>
        </div>
      </div>
      <div class="map-grid">${mapsHtml}</div>
      <div class="roster-row">${rosterHtml}</div>
      <div class="modal-actions">
        <button id="btn-play-stage" class="primary-btn" type="button">DEPLOY & FIGHT STAGE ${selectedCampaignMap}</button>
      </div>
    `;

    modalBox.querySelectorAll('[data-map]').forEach((el) => {
      el.addEventListener('click', () => {
        selectedCampaignMap = Number(el.dataset.map);
        sfx.play('click');
        renderModal();
      });
    });
    document.getElementById('btn-play-stage').addEventListener('click', () => startBattle(selectedCampaignMap));
    return;
  }

  if (modalMode === 'victory') {
    const nextId = state.mapId < 6 ? state.mapId + 1 : 1;
    const unlockLine =
      lastVictoryUnlocks.length > 0
        ? `Unlocked new class: <strong>${lastVictoryUnlocks.join(', ')}</strong>!`
        : 'Surviving units healed 50% of lost HP for the next stage.';
    modalBox.innerHTML = `
      <div class="modal-header">
        <div>
          <h1 class="modal-title">★ VICTORY — ${state.mapName.toUpperCase()}</h1>
          <p class="modal-sub">Cleared in Round ${state.round} · ${progress.clearedMaps.length}/6 Maps Cleared</p>
        </div>
      </div>
      <p style="margin:0;font-weight:700;font-size:15px;">${unlockLine}</p>
      <div class="modal-actions">
        <button id="btn-to-maps" class="secondary-btn" type="button">CAMPAIGN MAP</button>
        <button id="btn-next-stage" class="primary-btn" type="button">${state.mapId < 6 ? `NEXT: STAGE ${nextId}` : 'REPLAY FRONTIER'}</button>
      </div>
    `;
    document.getElementById('btn-to-maps').addEventListener('click', () => {
      selectedCampaignMap = nextId;
      modalMode = 'campaign';
      renderModal();
    });
    document.getElementById('btn-next-stage').addEventListener('click', () => startBattle(nextId));
    return;
  }

  if (modalMode === 'defeat') {
    modalBox.innerHTML = `
      <div class="modal-header">
        <div>
          <h1 class="modal-title">DEFEAT — ${state.mapName.toUpperCase()}</h1>
          <p class="modal-sub">All frontier allies fell on Round ${state.round}.</p>
        </div>
      </div>
      <p style="margin:0;font-weight:700;font-size:15px;">Use Forests (-25% ranged dmg), Fortifications (-30% dmg), and Flanking (+3 dmg) to hold the line.</p>
      <div class="modal-actions">
        <button id="btn-to-maps" class="secondary-btn" type="button">CAMPAIGN MAP</button>
        <button id="btn-retry-stage" class="primary-btn" type="button">RETRY STAGE ${state.mapId}</button>
      </div>
    `;
    document.getElementById('btn-to-maps').addEventListener('click', () => {
      modalMode = 'campaign';
      renderModal();
    });
    document.getElementById('btn-retry-stage').addEventListener('click', () => startBattle(state.mapId));
  }
}

function syncUI() {
  const alliesAlive = countTeam(state, 'player');
  const enemiesAlive = countTeam(state, 'enemy');
  const isFinal = state.mapId === 6;

  mapBadge.textContent = isFinal
    ? `MAP 6 · ${state.mapName.toUpperCase()} · FINAL`
    : `MAP ${state.mapId} · ${state.mapName.toUpperCase()}`;

  if (state.shotName === 'phone' || (state.clearedCount > 0 && state.shotName !== 'cover')) {
    clearedBadge.textContent = `${state.clearedCount}/6 MAPS CLEARED`;
    clearedBadge.classList.remove('hidden');
  } else {
    clearedBadge.classList.add('hidden');
  }

  statRound.textContent = String(state.round);
  statAllies.textContent = `${alliesAlive}/${state.totalAllies}`;
  statEnemies.textContent = `${enemiesAlive}/${state.totalEnemies}`;

  topBar.classList.toggle('enemy-phase', state.phase === 'enemy');
  if (state.phase === 'enemy') {
    const actor = state.units.find((u) => u.id === state.activeEnemyId);
    turnBanner.textContent = actor
      ? `ENEMY TURN — ${actor.name.toUpperCase()} ACTING`
      : 'ENEMY TURN — ADVANCING';
    turnBanner.classList.remove('hidden');
  } else {
    turnBanner.classList.add('hidden');
  }

  btnThreat.classList.toggle('active', state.showThreat);
  btnMute.textContent = sfx.muted ? 'MUTE' : 'SFX';

  renderTurnStrip();
  renderPreviewCard();
  renderLogCard();
  renderBottomBar();
}

// Wire toolbar buttons
btnMove.addEventListener('click', () => setActionMode('move'));
btnAttack.addEventListener('click', () => setActionMode('attack'));
btnSkill.addEventListener('click', () => setActionMode('skill'));
btnWait.addEventListener('click', () => waitSelectedUnit());
btnEnd.addEventListener('click', () => {
  if (!modalMode && state.phase === 'player' && !state.outcome && !shotParam) beginEnemyTurnFlow();
});
btnThreat.addEventListener('click', () => {
  state.showThreat = !state.showThreat;
  sfx.play('click');
  syncUI();
});
btnCampaign.addEventListener('click', () => {
  if (shotParam) return;
  selectedCampaignMap = state.mapId;
  modalMode = 'campaign';
  renderModal();
});
btnMute.addEventListener('click', () => {
  sfx.toggleMute();
  syncUI();
});

// Wire mouse, touch, and keyboard input
bindInput(canvas, (x, y) => renderer.getTileAtPoint(x, y), {
  onHover(tile) {
    if (modalMode || shotParam || state.phase !== 'player') return;
    state.hoverTile = tile;
    if (tile && (state.actionMode === 'attack' || state.actionMode === 'skill')) {
      updatePreviewForTile(tile.col, tile.row);
      renderPreviewCard();
    }
  },
  onTileClick(col, row) {
    handleTileClick(col, row);
  },
  onCursorMove(dc, dr, cols, rows) {
    if (modalMode || shotParam) return;
    state.cursor.col = Math.max(0, Math.min(cols - 1, state.cursor.col + dc));
    state.cursor.row = Math.max(0, Math.min(rows - 1, state.cursor.row + dr));
    state.hoverTile = { ...state.cursor };
    if (state.actionMode === 'attack' || state.actionMode === 'skill') {
      updatePreviewForTile(state.cursor.col, state.cursor.row);
      renderPreviewCard();
    }
  },
  onConfirm() {
    if (modalMode === 'campaign') {
      startBattle(selectedCampaignMap);
      return;
    }
    if (modalMode === 'victory') {
      startBattle(state.mapId < 6 ? state.mapId + 1 : 1);
      return;
    }
    if (modalMode === 'defeat') {
      startBattle(state.mapId);
      return;
    }
    if (state.preview) {
      confirmCurrentPreview();
      return;
    }
    handleTileClick(state.cursor.col, state.cursor.row);
  },
  onCancel() {
    if (modalMode && state.units.length > 0 && modalMode === 'campaign') {
      modalMode = null;
      renderModal();
      return;
    }
    state.preview = null;
    const sel = getSelectedUnit();
    if (sel) state.actionMode = sel.moved ? 'attack' : 'move';
    syncUI();
  },
  onCycleUnit(dir) {
    if (modalMode || state.phase !== 'player' || shotParam) return;
    selectNextReadyAlly(dir);
    sfx.play('click');
    syncUI();
  },
  onEndTurn() {
    if (!modalMode && state.phase === 'player' && !state.outcome && !shotParam) beginEnemyTurnFlow();
  },
  onToggleMute() {
    sfx.toggleMute();
    syncUI();
  },
  onToggleThreat() {
    state.showThreat = !state.showThreat;
    syncUI();
  },
  onModeShortcut(mode) {
    setActionMode(mode);
  },
});

// Animation & shot readiness loop
function updateVisuals(dt) {
  for (const u of state.units) {
    u.renderX += (u.col - u.renderX) * Math.min(1, dt * 14);
    u.renderY += (u.row - u.renderY) * Math.min(1, dt * 14);
    if (u.flash > 0) u.flash = Math.max(0, u.flash - dt);
  }
  for (let i = state.effects.length - 1; i >= 0; i--) {
    state.effects[i].age += dt;
    if (state.effects[i].age >= state.effects[i].duration) state.effects.splice(i, 1);
  }
}

syncUI();
if (!shotParam) renderModal();

if (shotParam) {
  let frames = 0;
  function paintShot() {
    renderer.draw(state);
    frames += 1;
    if (frames < 2) {
      requestAnimationFrame(paintShot);
    } else {
      window.__shotReady = true;
    }
  }
  requestAnimationFrame(paintShot);
} else {
  let last = performance.now();
  function loop(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    stepEnemyAI(dt);
    updateVisuals(dt);
    renderer.draw(state);
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);
}

// Expose read-only debug/test hook for verification without touching gameplay
window.__gameState = () => state;
