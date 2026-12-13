// Unified mouse click/hover, touch tap, and keyboard navigation:
// Arrows/WASD cursor, Space/Enter confirm, Esc cancel, Tab cycle units, E end turn, M mute, T threat.

import { COLS, ROWS } from './grid.js';

export function bindInput(canvas, getTileAtPoint, handlers) {
  function pointFromEvent(ev) {
    const rect = canvas.getBoundingClientRect();
    const clientX = ev.changedTouches ? ev.changedTouches[0].clientX : ev.clientX;
    const clientY = ev.changedTouches ? ev.changedTouches[0].clientY : ev.clientY;
    return { x: clientX - rect.left, y: clientY - rect.top };
  }

  canvas.addEventListener('mousemove', (ev) => {
    const pt = pointFromEvent(ev);
    const tile = getTileAtPoint(pt.x, pt.y);
    handlers.onHover(tile);
  });

  canvas.addEventListener('mouseleave', () => {
    handlers.onHover(null);
  });

  canvas.addEventListener('pointerdown', (ev) => {
    if (ev.button !== 0 && ev.pointerType === 'mouse') return;
    const pt = pointFromEvent(ev);
    const tile = getTileAtPoint(pt.x, pt.y);
    if (tile) handlers.onTileClick(tile.col, tile.row);
  });

  window.addEventListener('keydown', (ev) => {
    if (ev.target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(ev.target.tagName)) return;
    const key = ev.key;
    if (key === 'ArrowLeft' || key === 'a' || key === 'A') {
      ev.preventDefault();
      handlers.onCursorMove(-1, 0, COLS, ROWS);
    } else if (key === 'ArrowRight' || key === 'd' || key === 'D') {
      ev.preventDefault();
      handlers.onCursorMove(1, 0, COLS, ROWS);
    } else if (key === 'ArrowUp' || key === 'w' || key === 'W') {
      ev.preventDefault();
      handlers.onCursorMove(0, -1, COLS, ROWS);
    } else if (key === 'ArrowDown' || key === 's' || key === 'S') {
      ev.preventDefault();
      handlers.onCursorMove(0, 1, COLS, ROWS);
    } else if (key === ' ' || key === 'Enter') {
      ev.preventDefault();
      handlers.onConfirm();
    } else if (key === 'Escape') {
      ev.preventDefault();
      handlers.onCancel();
    } else if (key === 'Tab') {
      ev.preventDefault();
      handlers.onCycleUnit(ev.shiftKey ? -1 : 1);
    } else if (key === 'e' || key === 'E') {
      ev.preventDefault();
      handlers.onEndTurn();
    } else if (key === 'm' || key === 'M') {
      ev.preventDefault();
      handlers.onToggleMute();
    } else if (key === 't' || key === 'T') {
      ev.preventDefault();
      handlers.onToggleThreat();
    } else if (key === '1') {
      handlers.onModeShortcut('move');
    } else if (key === '2') {
      handlers.onModeShortcut('attack');
    } else if (key === '3') {
      handlers.onModeShortcut('skill');
    }
  });
}
