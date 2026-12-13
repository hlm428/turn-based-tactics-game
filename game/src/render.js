// Bright illustrated military-fantasy 2D canvas renderer for IRONBOUND FRONTIER:
// 7 handcrafted terrains, 12 distinct layered unit silhouettes (no circles-only),
// translucent tactical overlays (alpha <= 0.45, 3px borders), targeting arcs, fallen banners,
// floating damage badges, and responsive board framing (desktop >=70% frame, phone filled).

import {
  COLS,
  computeEnemyThreat,
  getMoveRange,
  getRangeTiles,
  ROWS,
  unitAt,
} from './grid.js';

const INK = '#1a202c';

function rrect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

function poly(ctx, s, pts, fill, stroke = true) {
  ctx.beginPath();
  ctx.moveTo(pts[0][0] * s, pts[0][1] * s);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0] * s, pts[i][1] * s);
  ctx.closePath();
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (stroke) ctx.stroke();
}

function box(ctx, s, x, y, w, h, fill, stroke = true) {
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fillRect(x * s, y * s, w * s, h * s);
  }
  if (stroke) ctx.strokeRect(x * s, y * s, w * s, h * s);
}

function tileNoise(c, r, salt = 0) {
  let n = (c * 374761393 + r * 668265263 + salt * 1442695041) | 0;
  n = (n ^ (n >>> 13)) * 1274126177;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

/** Draw one of the 7 illustrated terrains at (x, y, tw, th). */
function drawTerrainTile(ctx, grid, c, r, x, y, tw, th, biome) {
  const type = grid[r][c];
  const chk = (c + r) % 2 === 0;
  const gA = biome === 'ashen' ? '#8ca85a' : biome === 'citadel' ? '#84ad58' : '#7ec158';
  const gB = biome === 'ashen' ? '#7d994e' : biome === 'citadel' ? '#769f4d' : '#70b34c';

  ctx.fillStyle = chk ? gA : gB;
  ctx.fillRect(x, y, tw, th);

  if (type === 'grass') {
    ctx.strokeStyle = chk ? '#94d16c' : '#63a341';
    ctx.lineWidth = 1.5;
    for (let i = 0; i < 3; i++) {
      const gx = x + (0.18 + tileNoise(c, r, i * 3) * 0.64) * tw;
      const gy = y + (0.28 + tileNoise(c, r, i * 3 + 1) * 0.56) * th;
      ctx.beginPath();
      ctx.moveTo(gx, gy);
      ctx.lineTo(gx - 2, gy - 5);
      ctx.moveTo(gx, gy);
      ctx.lineTo(gx + 3, gy - 4);
      ctx.stroke();
    }
    if (tileNoise(c, r, 19) > 0.72) {
      ctx.fillStyle = '#fff5b8';
      ctx.fillRect(x + tw * 0.72, y + th * 0.25, 3, 3);
    }
    return;
  }

  if (type === 'river') {
    ctx.fillStyle = '#d9c391';
    ctx.fillRect(x, y, tw, th);
    const px = tw * 0.07;
    const py = th * 0.05;
    const wet = (cc, rr) =>
      cc >= 0 && cc < COLS && rr >= 0 && rr < ROWS && (grid[rr][cc] === 'river' || grid[rr][cc] === 'bridge');
    const L = wet(c - 1, r), R = wet(c + 1, r), U = wet(c, r - 1), D = wet(c, r + 1);
    const rx = L ? x : x + px, ry = U ? y : y + py;
    const rw = tw - (L ? 0 : px) - (R ? 0 : px);
    const rh = th - (U ? 0 : py) - (D ? 0 : py);
    const grad = ctx.createLinearGradient(rx, ry, rx + rw, ry + rh);
    grad.addColorStop(0, '#3ea6e3');
    grad.addColorStop(0.5, '#2580c2');
    grad.addColorStop(1, '#1d6ca8');
    ctx.fillStyle = grad;
    ctx.fillRect(rx, ry, rw, rh);
    ctx.strokeStyle = 'rgba(218, 244, 255, 0.78)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 3; i++) {
      const wy = ry + rh * (0.24 + i * 0.26);
      const wx = rx + rw * (0.16 + ((c + r + i) % 3) * 0.14);
      ctx.beginPath();
      ctx.moveTo(wx, wy);
      ctx.quadraticCurveTo(wx + rw * 0.18, wy - 3, wx + rw * 0.36, wy);
      ctx.stroke();
    }
    return;
  }

  if (type === 'bridge') {
    ctx.fillStyle = '#2580c2';
    ctx.fillRect(x, y, tw, th);
    const my = th * 0.12;
    ctx.fillStyle = '#cfa770';
    ctx.fillRect(x, y + my, tw, th - my * 2);
    ctx.strokeStyle = '#8b6539';
    ctx.lineWidth = 1.5;
    for (let i = 1; i < 6; i++) {
      const px = x + (tw * i) / 6;
      ctx.beginPath();
      ctx.moveTo(px, y + my);
      ctx.lineTo(px, y + th - my);
      ctx.stroke();
    }
    ctx.fillStyle = '#ece6d6';
    ctx.strokeStyle = '#756c5d';
    ctx.lineWidth = 1.4;
    ctx.fillRect(x, y + my - 4, tw, 7);
    ctx.strokeRect(x, y + my - 4, tw, 7);
    ctx.fillRect(x, y + th - my - 3, tw, 7);
    ctx.strokeRect(x, y + th - my - 3, tw, 7);
    return;
  }

  if (type === 'forest') {
    ctx.fillStyle = chk ? '#529342' : '#4a883b';
    ctx.fillRect(x, y, tw, th);
    const trees = [
      [0.27, 0.38, 0.3],
      [0.72, 0.36, 0.28],
      [0.5, 0.64, 0.34],
    ];
    for (const [ox, oy, ts] of trees) {
      const tx = x + tw * ox;
      const ty = y + th * oy;
      const rad = Math.min(tw, th) * ts;
      ctx.fillStyle = 'rgba(18, 45, 22, 0.32)';
      ctx.beginPath();
      ctx.ellipse(tx + 2, ty + rad * 0.85, rad * 0.75, rad * 0.32, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#6d4c33';
      ctx.fillRect(tx - rad * 0.16, ty + rad * 0.2, rad * 0.32, rad * 0.68);
      ctx.fillStyle = '#1f5a2c';
      ctx.beginPath();
      ctx.moveTo(tx, ty - rad * 0.92);
      ctx.lineTo(tx - rad * 0.85, ty + rad * 0.42);
      ctx.lineTo(tx + rad * 0.85, ty + rad * 0.42);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#153b1d';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.fillStyle = '#388e46';
      ctx.beginPath();
      ctx.moveTo(tx, ty - rad * 0.92);
      ctx.lineTo(tx - rad * 0.55, ty - rad * 0.05);
      ctx.lineTo(tx + rad * 0.58, ty - rad * 0.05);
      ctx.closePath();
      ctx.fill();
    }
    return;
  }

  if (type === 'mountain') {
    ctx.fillStyle = '#688f4c';
    ctx.fillRect(x, y, tw, th);
    for (const [ox, oy, pw, ph] of [
      [0.34, 0.88, 0.66, 0.68],
      [0.66, 0.9, 0.64, 0.78],
    ]) {
      const px = x + tw * ox, py = y + th * oy, w = tw * pw, h = th * ph;
      ctx.fillStyle = '#667482';
      ctx.beginPath();
      ctx.moveTo(px, py - h);
      ctx.lineTo(px - w * 0.55, py);
      ctx.lineTo(px, py);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#9aa8b8';
      ctx.beginPath();
      ctx.moveTo(px, py - h);
      ctx.lineTo(px, py);
      ctx.lineTo(px + w * 0.55, py);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#f5f8fc';
      ctx.beginPath();
      ctx.moveTo(px, py - h);
      ctx.lineTo(px - w * 0.2, py - h * 0.62);
      ctx.lineTo(px - w * 0.05, py - h * 0.68);
      ctx.lineTo(px + w * 0.05, py - h * 0.58);
      ctx.lineTo(px + w * 0.22, py - h * 0.63);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#333e4a';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(px - w * 0.55, py);
      ctx.lineTo(px, py - h);
      ctx.lineTo(px + w * 0.55, py);
      ctx.stroke();
    }
    return;
  }

  if (type === 'fortification') {
    ctx.fillStyle = '#e0d9c5';
    ctx.fillRect(x, y, tw, th);
    ctx.strokeStyle = '#b4ab94';
    ctx.lineWidth = 1.2;
    ctx.strokeRect(x + 2, y + 2, tw - 4, th - 4);
    ctx.beginPath();
    ctx.moveTo(x + 3, y + th * 0.5);
    ctx.lineTo(x + tw - 3, y + th * 0.5);
    ctx.moveTo(x + tw * 0.5, y + 3);
    ctx.lineTo(x + tw * 0.5, y + th * 0.5);
    ctx.moveTo(x + tw * 0.28, y + th * 0.5);
    ctx.lineTo(x + tw * 0.28, y + th - 3);
    ctx.moveTo(x + tw * 0.72, y + th * 0.5);
    ctx.lineTo(x + tw * 0.72, y + th - 3);
    ctx.stroke();
    ctx.fillStyle = '#f6f1e4';
    ctx.strokeStyle = '#8b826d';
    const mw = tw / 6;
    for (let i = 0; i < 3; i++) {
      const mx = x + mw * 0.5 + i * mw * 2;
      ctx.fillRect(mx, y + 2, mw, th * 0.18);
      ctx.strokeRect(mx, y + 2, mw, th * 0.18);
    }
    return;
  }

  if (type === 'scorched') {
    ctx.fillStyle = chk ? '#52362a' : '#472e24';
    ctx.fillRect(x, y, tw, th);
    const glow = ctx.createRadialGradient(
      x + tw * 0.5, y + th * 0.55, 2,
      x + tw * 0.5, y + th * 0.55, Math.max(tw, th) * 0.52
    );
    glow.addColorStop(0, 'rgba(255, 138, 36, 0.58)');
    glow.addColorStop(0.6, 'rgba(230, 81, 0, 0.22)');
    glow.addColorStop(1, 'rgba(71, 46, 36, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(x, y, tw, th);
    ctx.strokeStyle = '#ff9824';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x + tw * 0.2, y + th * 0.35);
    ctx.lineTo(x + tw * 0.48, y + th * 0.54);
    ctx.lineTo(x + tw * 0.78, y + th * 0.32);
    ctx.moveTo(x + tw * 0.48, y + th * 0.54);
    ctx.lineTo(x + tw * 0.62, y + th * 0.8);
    ctx.stroke();
    ctx.fillStyle = '#ffd54f';
    ctx.fillRect(x + tw * 0.44, y + th * 0.49, 4, 4);
  }
}

/** Draw all 12 distinct layered unit silhouettes (NO circles-only!). */
function drawUnitSilhouette(ctx, unit, cx, cy, s) {
  const isP = unit.team === 'player';
  const pri = isP ? '#1f64d6' : '#c62828';
  const sec = isP ? '#f7f0dc' : '#4a525d';
  const trm = isP ? '#f2b824' : '#ff7b24';
  const stl = isP ? '#dce6f2' : '#9aa3ad';
  const wd = '#8d5b34';

  ctx.save();
  ctx.translate(cx, cy);
  if (unit.facing < 0) ctx.scale(-1, 1);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.strokeStyle = INK;
  ctx.lineWidth = Math.max(1.8, s * 0.065);

  switch (unit.classId) {
    case 'vanguard':
      poly(ctx, s, [[-0.28, 0.42], [-0.24, -0.14], [0.22, -0.14], [0.26, 0.42]], pri);
      poly(ctx, s, [[0.34, 0.14], [0.34, -0.64], [0.44, -0.78], [0.53, -0.64], [0.5, 0.14]], stl);
      box(ctx, s, 0.24, 0.08, 0.34, 0.1, trm);
      poly(ctx, s, [[-0.2, -0.18], [-0.22, -0.5], [0, -0.64], [0.22, -0.48], [0.2, -0.18]], stl);
      poly(ctx, s, [[-0.04, -0.6], [-0.36, -0.72], [-0.32, -0.4], [-0.12, -0.46]], trm);
      poly(ctx, s, [[-0.46, -0.16], [-0.04, -0.16], [-0.04, 0.2], [-0.25, 0.44], [-0.46, 0.2]], pri);
      box(ctx, s, -0.3, -0.1, 0.1, 0.4, trm, false);
      break;

    case 'longbow':
      poly(ctx, s, [[-0.34, 0.44], [-0.26, -0.24], [0.12, -0.2], [0.16, 0.44]], pri);
      box(ctx, s, -0.42, -0.34, 0.16, 0.42, wd);
      poly(ctx, s, [[-0.28, -0.22], [-0.34, -0.52], [0.04, -0.62], [0.16, -0.24]], sec);
      ctx.strokeStyle = wd;
      ctx.lineWidth = Math.max(3, s * 0.11);
      ctx.beginPath();
      ctx.moveTo(0.18 * s, -0.68 * s);
      ctx.quadraticCurveTo(0.56 * s, -0.05 * s, 0.18 * s, 0.5 * s);
      ctx.stroke();
      ctx.strokeStyle = '#fff8dc';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(0.18 * s, -0.64 * s);
      ctx.lineTo(0.02 * s, -0.08 * s);
      ctx.lineTo(0.18 * s, 0.46 * s);
      ctx.stroke();
      ctx.strokeStyle = trm;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(-0.02 * s, -0.08 * s);
      ctx.lineTo(0.56 * s, -0.08 * s);
      ctx.stroke();
      poly(ctx, s, [[0.64, -0.08], [0.48, -0.18], [0.48, 0.02]], stl, false);
      break;

    case 'wolf_rider':
      poly(ctx, s, [
        [-0.58, 0.04], [-0.42, 0.14], [-0.44, 0.46], [-0.28, 0.46], [-0.22, 0.26],
        [0.18, 0.26], [0.28, 0.46], [0.44, 0.46], [0.36, 0.08], [0.62, -0.08],
        [0.42, -0.24], [0.38, -0.4], [0.24, -0.18], [-0.34, -0.06],
      ], '#cfc9bc');
      poly(ctx, s, [[-0.24, 0.02], [-0.14, -0.44], [0.16, -0.4], [0.14, 0.04]], pri);
      poly(ctx, s, [[-0.14, -0.42], [-0.04, -0.68], [0.16, -0.44]], sec);
      ctx.strokeStyle = wd;
      ctx.lineWidth = Math.max(2.6, s * 0.085);
      ctx.beginPath();
      ctx.moveTo(-0.46 * s, -0.1 * s);
      ctx.lineTo(0.64 * s, -0.68 * s);
      ctx.stroke();
      ctx.strokeStyle = INK;
      ctx.lineWidth = Math.max(1.6, s * 0.06);
      poly(ctx, s, [[0.44, -0.58], [0.14, -0.7], [0.22, -0.46]], trm);
      break;

    case 'field_mage':
      poly(ctx, s, [[-0.36, 0.46], [-0.2, -0.24], [0.18, -0.24], [0.3, 0.46]], pri);
      poly(ctx, s, [[-0.1, -0.22], [0.1, -0.22], [0.14, 0.44], [-0.14, 0.44]], sec);
      poly(ctx, s, [[-0.38, -0.28], [0.28, -0.28], [0.08, -0.44], [-0.08, -0.8], [-0.2, -0.42]], pri);
      ctx.strokeStyle = wd;
      ctx.lineWidth = Math.max(2.6, s * 0.09);
      ctx.beginPath();
      ctx.moveTo(0.38 * s, 0.46 * s);
      ctx.lineTo(0.38 * s, -0.56 * s);
      ctx.stroke();
      ctx.strokeStyle = INK;
      ctx.lineWidth = Math.max(1.6, s * 0.06);
      poly(ctx, s, [[0.38, -0.88], [0.56, -0.56], [0.38, -0.4], [0.2, -0.56]], '#ff6d00');
      poly(ctx, s, [[0.38, -0.72], [0.46, -0.56], [0.38, -0.48], [0.3, -0.56]], '#fff59d', false);
      break;

    case 'shieldbearer':
      box(ctx, s, -0.36, -0.24, 0.56, 0.62, stl);
      box(ctx, s, -0.22, -0.62, 0.4, 0.38, stl);
      box(ctx, s, -0.08, -0.76, 0.14, 0.14, trm);
      poly(ctx, s, [[-0.08, -0.42], [0.5, -0.42], [0.5, 0.38], [0.21, 0.52], [-0.08, 0.38]], pri);
      box(ctx, s, 0.15, -0.32, 0.12, 0.7, trm, false);
      box(ctx, s, 0, -0.08, 0.42, 0.12, trm, false);
      break;

    case 'ballista':
      box(ctx, s, -0.52, 0.02, 0.96, 0.24, wd);
      poly(ctx, s, [[0.12, -0.58], [0.3, -0.58], [0.42, 0.04], [0.22, 0.04]], sec);
      ctx.strokeStyle = stl;
      ctx.lineWidth = Math.max(3.2, s * 0.12);
      ctx.beginPath();
      ctx.moveTo(-0.44 * s, -0.16 * s);
      ctx.lineTo(0.62 * s, -0.16 * s);
      ctx.stroke();
      ctx.strokeStyle = INK;
      ctx.lineWidth = Math.max(1.6, s * 0.06);
      poly(ctx, s, [[0.72, -0.16], [0.48, -0.32], [0.48, 0]], trm);
      for (const wx of [-0.28, 0.24]) {
        ctx.fillStyle = '#5d3b21';
        ctx.beginPath();
        ctx.arc(wx * s, 0.32 * s, 0.21 * s, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = trm;
        ctx.beginPath();
        ctx.arc(wx * s, 0.32 * s, 0.07 * s, 0, Math.PI * 2);
        ctx.fill();
      }
      break;

    case 'marauder':
      poly(ctx, s, [[-0.34, 0.44], [-0.3, -0.2], [0.26, -0.2], [0.32, 0.44]], pri);
      box(ctx, s, -0.22, -0.52, 0.42, 0.32, sec);
      poly(ctx, s, [[-0.22, -0.44], [-0.46, -0.72], [-0.12, -0.52]], '#f3ebd8');
      poly(ctx, s, [[0.2, -0.44], [0.44, -0.72], [0.1, -0.52]], '#f3ebd8');
      ctx.strokeStyle = wd;
      ctx.lineWidth = Math.max(2.6, s * 0.09);
      ctx.beginPath();
      ctx.moveTo(0.36 * s, 0.42 * s);
      ctx.lineTo(0.46 * s, -0.62 * s);
      ctx.stroke();
      ctx.strokeStyle = INK;
      ctx.lineWidth = Math.max(1.6, s * 0.06);
      poly(ctx, s, [[0.46, -0.56], [0.68, -0.7], [0.64, -0.26], [0.44, -0.38], [0.22, -0.28], [0.26, -0.66]], stl);
      break;

    case 'raider':
      poly(ctx, s, [[-0.48, 0.42], [-0.26, -0.28], [0.24, -0.18], [0.34, 0.42]], pri);
      poly(ctx, s, [[-0.18, -0.22], [0, -0.58], [0.24, -0.22]], sec);
      poly(ctx, s, [[-0.14, -0.22], [-0.58, -0.34], [-0.46, -0.12]], trm);
      poly(ctx, s, [[0.22, -0.04], [0.64, -0.28], [0.52, 0.06]], stl);
      break;

    case 'crossbowman':
      box(ctx, s, -0.3, -0.2, 0.46, 0.62, pri);
      poly(ctx, s, [[-0.4, -0.26], [0.28, -0.26], [0.16, -0.56], [-0.26, -0.56]], sec);
      box(ctx, s, -0.04, -0.12, 0.56, 0.16, wd);
      box(ctx, s, 0.38, -0.44, 0.14, 0.78, stl);
      poly(ctx, s, [[0.7, -0.04], [0.5, -0.14], [0.5, 0.06]], trm, false);
      break;

    case 'brute':
      poly(ctx, s, [[-0.52, 0.46], [-0.56, -0.34], [0.48, -0.34], [0.42, 0.46]], pri);
      poly(ctx, s, [[-0.62, -0.12], [-0.5, -0.52], [-0.22, -0.26]], sec);
      box(ctx, s, -0.22, -0.66, 0.44, 0.34, sec);
      ctx.strokeStyle = wd;
      ctx.lineWidth = Math.max(3.2, s * 0.11);
      ctx.beginPath();
      ctx.moveTo(0.26 * s, 0.44 * s);
      ctx.lineTo(0.54 * s, -0.56 * s);
      ctx.stroke();
      ctx.strokeStyle = INK;
      ctx.lineWidth = Math.max(1.6, s * 0.06);
      box(ctx, s, 0.32, -0.78, 0.42, 0.32, sec);
      break;

    case 'warlock':
      poly(ctx, s, [[-0.38, 0.46], [-0.22, -0.3], [0.2, -0.3], [0.34, 0.46]], '#7f1d1d');
      poly(ctx, s, [[-0.24, -0.26], [-0.34, -0.72], [0, -0.5], [0.32, -0.72], [0.22, -0.26]], sec);
      ctx.strokeStyle = '#2d3748';
      ctx.lineWidth = Math.max(2.6, s * 0.09);
      ctx.beginPath();
      ctx.moveTo(0.36 * s, 0.46 * s);
      ctx.lineTo(0.42 * s, -0.52 * s);
      ctx.stroke();
      ctx.strokeStyle = INK;
      ctx.lineWidth = Math.max(1.6, s * 0.06);
      poly(ctx, s, [[0.42, -0.84], [0.6, -0.54], [0.42, -0.38], [0.24, -0.54]], trm);
      break;

    case 'siege_engine':
      box(ctx, s, -0.58, -0.04, 1.14, 0.34, '#5c3b28');
      poly(ctx, s, [[0.3, -0.44], [0.6, -0.34], [0.6, 0.3], [0.3, 0.3]], sec);
      ctx.strokeStyle = '#3d281a';
      ctx.lineWidth = Math.max(3.6, s * 0.13);
      ctx.beginPath();
      ctx.moveTo(0.14 * s, 0.02 * s);
      ctx.lineTo(-0.34 * s, -0.62 * s);
      ctx.stroke();
      ctx.strokeStyle = INK;
      ctx.lineWidth = Math.max(1.6, s * 0.06);
      ctx.fillStyle = trm;
      ctx.beginPath();
      ctx.arc(-0.38 * s, -0.66 * s, 0.22 * s, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      for (const wx of [-0.34, 0.28]) {
        ctx.fillStyle = sec;
        ctx.beginPath();
        ctx.arc(wx * s, 0.34 * s, 0.22 * s, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = pri;
        ctx.beginPath();
        ctx.arc(wx * s, 0.34 * s, 0.08 * s, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
  }

  ctx.restore();
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  let boardRect = { x: 0, y: 0, w: 0, h: 0, tw: 60, th: 60 };

  function computeBoardLayout(width, height, state) {
    const isPortrait = height > width || width < 640;
    const padX = isPortrait ? 5 : 14;
    const padY = isPortrait ? 5 : 8;
    const hasSideDock =
      !isPortrait && (state.preview || state.shotName === 'laststand' || state.phase === 'enemy');
    const availW = Math.max(240, width - padX * 2 - (hasSideDock ? 276 : 0));
    const availH = Math.max(200, height - padY * 2);

    let tw = availW / COLS;
    let th = availH / ROWS;
    if (isPortrait) {
      th = Math.min(th, tw * 1.32);
    } else {
      if (tw > th * 1.52) tw = th * 1.52;
      else if (th > tw * 1.1) th = tw * 1.1;
    }

    const bw = Math.floor(tw * COLS);
    const bh = Math.floor(th * ROWS);
    const bx = hasSideDock ? padX + Math.floor((availW - bw) * 0.5) : Math.floor((width - bw) * 0.5);
    const by = Math.floor((height - bh) * 0.5);
    boardRect = { x: bx, y: by, w: bw, h: bh, tw: bw / COLS, th: bh / ROWS };
    return boardRect;
  }

  function getTileAtPoint(px, py) {
    const { x, y, w, h, tw, th } = boardRect;
    if (px < x || py < y || px >= x + w || py >= y + h) return null;
    const col = Math.floor((px - x) / tw);
    const row = Math.floor((py - y) / th);
    return col >= 0 && col < COLS && row >= 0 && row < ROWS ? { col, row } : null;
  }

  function drawOverlayTile(c, r, fill, border, style = 'solid') {
    const { x, y, tw, th } = boardRect;
    const tx = x + c * tw;
    const ty = y + r * th;
    ctx.save();
    ctx.fillStyle = fill;
    ctx.fillRect(tx + 1.5, ty + 1.5, tw - 3, th - 3);
    if (style === 'hatch') {
      ctx.beginPath();
      ctx.rect(tx + 2, ty + 2, tw - 4, th - 4);
      ctx.clip();
      ctx.strokeStyle = 'rgba(255, 167, 38, 0.36)';
      ctx.lineWidth = 2;
      for (let d = -th; d < tw + th; d += 12) {
        ctx.moveTo(tx + d, ty);
        ctx.lineTo(tx + d - th, ty + th);
      }
      ctx.stroke();
    } else if (style === 'diamond') {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.58)';
      const cx = tx + tw * 0.5, cy = ty + th * 0.5, dr = Math.min(tw, th) * 0.11;
      ctx.beginPath();
      ctx.moveTo(cx, cy - dr);
      ctx.lineTo(cx + dr, cy);
      ctx.lineTo(cx, cy + dr);
      ctx.lineTo(cx - dr, cy);
      ctx.closePath();
      ctx.fill();
    }
    ctx.strokeStyle = border;
    ctx.lineWidth = 3;
    ctx.strokeRect(tx + 2, ty + 2, tw - 4, th - 4);
    ctx.restore();
  }

  function drawFallenMarker(f) {
    const { x, y, tw, th } = boardRect;
    const cx = x + (f.col + 0.5) * tw;
    const cy = y + (f.row + 0.55) * th;
    const s = Math.min(tw, th) * 0.32;
    ctx.save();
    ctx.fillStyle = 'rgba(28, 34, 46, 0.42)';
    ctx.beginPath();
    ctx.ellipse(cx, cy + s * 0.65, s * 1.1, s * 0.38, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#6d4c33';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(cx - s * 0.6, cy + s * 0.55);
    ctx.lineTo(cx + s * 0.45, cy - s * 0.85);
    ctx.stroke();
    ctx.fillStyle = f.team === 'player' ? '#1f64d6' : '#c62828';
    ctx.beginPath();
    ctx.moveTo(cx + s * 0.35, cy - s * 0.72);
    ctx.lineTo(cx + s * 1.15, cy - s * 0.55);
    ctx.lineTo(cx + s * 0.82, cy - s * 0.26);
    ctx.lineTo(cx + s * 0.15, cy - s * 0.36);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.4;
    ctx.stroke();
    const compact = tw < 50;
    const label = compact ? `${f.code}✕` : `${f.code} FALLEN`;
    ctx.font = `900 ${Math.max(10, Math.round(th * 0.19))}px system-ui, sans-serif`;
    const lw = ctx.measureText(label).width + 8;
    const lh = Math.max(14, th * 0.24);
    ctx.fillStyle = 'rgba(22, 26, 36, 0.9)';
    rrect(ctx, cx - lw * 0.5, cy + s * 0.12, lw, lh, 4);
    ctx.fill();
    ctx.strokeStyle = '#ff6b6b';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = '#ffdede';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, cx, cy + s * 0.12 + lh * 0.52);
    ctx.restore();
  }

  function drawUnit(u, isSelected, isActiveEnemy) {
    const { x, y, tw, th } = boardRect;
    const cx = x + (u.renderX + 0.5) * tw;
    const cy = y + (u.renderY + 0.5) * th;
    const scale = Math.min(tw, th) * 0.49;
    const isP = u.team === 'player';

    ctx.save();
    if (isSelected || isActiveEnemy) {
      ctx.strokeStyle = isActiveEnemy ? '#ff5252' : '#ffe082';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.ellipse(cx, cy + scale * 0.54, scale * 0.88, scale * 0.35, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.fillStyle = isP ? '#1652b8' : '#b71c1c';
    ctx.beginPath();
    ctx.ellipse(cx, cy + scale * 0.53, scale * 0.72, scale * 0.27, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = isP ? '#ffd54f' : '#ffab91';
    ctx.lineWidth = 2.2;
    ctx.stroke();

    if (u.guardBuff) {
      ctx.strokeStyle = '#7dd3fc';
      ctx.lineWidth = 2.4;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.ellipse(cx, cy + scale * 0.08, scale * 0.8, scale * 0.7, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    if (u.acted && isP) ctx.globalAlpha = 0.74;
    drawUnitSilhouette(ctx, u, cx, cy - scale * 0.05, scale);
    if (u.flash > 0) {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
      ctx.beginPath();
      ctx.arc(cx, cy, scale * 0.62, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    const tx = x + u.renderX * tw;
    const ty = y + u.renderY * th;
    const compact = tw < 52;

    // Class initial badge (hidden only if tile is ultra-narrow, otherwise compact)
    const badgeH = compact ? 13 : Math.max(16, Math.min(22, th * 0.28));
    const badgeW = u.code.length > 1 ? badgeH * 1.4 : badgeH * 1.12;
    ctx.fillStyle = isP ? '#14449c' : '#9c1c1c';
    rrect(ctx, tx + 2, ty + 2, badgeW, badgeH, 4);
    ctx.fill();
    ctx.strokeStyle = isP ? '#ffe082' : '#ffab91';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = `900 ${Math.round(badgeH * 0.68)}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(u.code, tx + 2 + badgeW * 0.5, ty + 2 + badgeH * 0.54);

    // High-contrast HP bar
    const barW = tw - 8;
    const barH = Math.max(6, Math.min(11, th * 0.14));
    const bx = tx + 4;
    const by = ty + th - barH - 3;
    const ratio = Math.max(0, Math.min(1, u.hp / u.maxHp));
    ctx.fillStyle = '#18202b';
    rrect(ctx, bx - 1, by - 1, barW + 2, barH + 2, 3);
    ctx.fill();
    ctx.fillStyle = ratio > 0.5 ? '#2ecc71' : ratio > 0.28 ? '#f5b041' : '#ff4757';
    if (ratio > 0) {
      rrect(ctx, bx, by, Math.max(4, barW * ratio), barH, 2);
      ctx.fill();
    }

    // Numeric HP pill (compact single number on narrow phone tiles so badges NEVER collide!)
    const hpText = compact ? String(u.hp) : `${u.hp}/${u.maxHp}`;
    const crit = u.hp <= Math.ceil(u.maxHp * 0.35);
    ctx.font = `900 ${compact ? 10 : Math.max(11, Math.min(14, Math.round(th * 0.19)))}px system-ui, sans-serif`;
    const hw = ctx.measureText(hpText).width + (compact ? 6 : 8);
    const hh = compact ? 13 : Math.max(15, Math.min(19, th * 0.24));
    const hx = tx + tw - hw - 2;
    const hy = ty + 2;
    ctx.fillStyle = crit ? '#b71c1c' : 'rgba(20, 26, 36, 0.86)';
    rrect(ctx, hx, hy, hw, hh, 4);
    ctx.fill();
    if (crit) {
      ctx.strokeStyle = '#ffd54f';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
    ctx.fillStyle = crit ? '#fff9c4' : '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(hpText, hx + hw * 0.5, hy + hh * 0.54);

    if (u.stunned) {
      ctx.fillStyle = '#ffd54f';
      ctx.font = `900 ${Math.max(10, Math.round(th * 0.17))}px system-ui, sans-serif`;
      ctx.fillText('STUN', cx, ty + th * 0.34);
    }
    ctx.restore();
  }

  function drawTargetingArc(fromCol, fromRow, toCol, toRow, color = '#ffca28', highArc = false) {
    const { x, y, tw, th } = boardRect;
    const x1 = x + (fromCol + 0.5) * tw;
    const y1 = y + (fromRow + 0.42) * th;
    const x2 = x + (toCol + 0.5) * tw;
    const y2 = y + (toRow + 0.42) * th;
    const mx = (x1 + x2) * 0.5;
    const my = Math.min(y1, y2) - Math.min(tw, th) * (highArc ? 1.45 : 0.85);

    ctx.save();
    ctx.strokeStyle = 'rgba(20, 24, 34, 0.72)';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.quadraticCurveTo(mx, my, x2, y2);
    ctx.stroke();

    ctx.strokeStyle = color;
    ctx.lineWidth = 4;
    ctx.setLineDash([10, 6]);
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.quadraticCurveTo(mx, my, x2, y2);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.strokeStyle = color;
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.arc(x2, y2, Math.min(tw, th) * 0.3, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  function drawPreviewCallouts(preview) {
    if (!preview || preview.targets.length === 0) return;
    const { x, y, tw, th } = boardRect;
    for (const item of preview.targets) {
      const t = item.target;
      const cx = x + (t.col + 0.5) * tw;
      const topY = y + t.row * th;
      const label = item.lethal ? `${item.damage} KILL` : `${item.damage}`;
      ctx.save();
      ctx.font = `900 ${Math.max(14, Math.min(21, Math.round(th * 0.3)))}px system-ui, sans-serif`;
      const bw = ctx.measureText(label).width + 14;
      const bh = Math.max(22, Math.min(28, th * 0.37));
      const bx = Math.max(x + 2, Math.min(x + boardRect.w - bw - 2, cx - bw * 0.5));
      const by = Math.max(y + 2, topY - bh * 0.72);
      ctx.fillStyle = item.lethal ? '#d32f2f' : '#e65100';
      rrect(ctx, bx, by, bw, bh, 7);
      ctx.fill();
      ctx.strokeStyle = '#fff59d';
      ctx.lineWidth = 2.4;
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, bx + bw * 0.5, by + bh * 0.53);
      ctx.restore();
    }
  }

  function draw(state) {
    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    const cssW = Math.max(300, Math.round(rect.width));
    const cssH = Math.max(220, Math.round(rect.height));
    if (canvas.width !== Math.round(cssW * dpr) || canvas.height !== Math.round(cssH * dpr)) {
      canvas.width = Math.round(cssW * dpr);
      canvas.height = Math.round(cssH * dpr);
    }

    ctx.save();
    ctx.scale(dpr, dpr);

    const bg = ctx.createLinearGradient(0, 0, 0, cssH);
    if (state.biome === 'ashen') {
      bg.addColorStop(0, '#e5d4b6');
      bg.addColorStop(1, '#c8b18d');
    } else if (state.biome === 'citadel') {
      bg.addColorStop(0, '#dcd7cb');
      bg.addColorStop(1, '#bfb8a6');
    } else {
      bg.addColorStop(0, '#dce8c8');
      bg.addColorStop(1, '#c0d4a4');
    }
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, cssW, cssH);

    const { x, y, w, h, tw, th } = computeBoardLayout(cssW, cssH, state);

    ctx.fillStyle = 'rgba(42, 49, 38, 0.24)';
    rrect(ctx, x - 4, y - 2, w + 10, h + 10, 8);
    ctx.fill();
    ctx.fillStyle = '#f2ead7';
    rrect(ctx, x - 5, y - 5, w + 10, h + 10, 7);
    ctx.fill();
    ctx.strokeStyle = '#6d6552';
    ctx.lineWidth = 2.5;
    ctx.stroke();

    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        drawTerrainTile(ctx, state.grid, c, r, x + c * tw, y + r * th, tw, th, state.biome);
      }
    }

    ctx.strokeStyle = 'rgba(28, 42, 24, 0.22)';
    ctx.lineWidth = 1;
    for (let c = 1; c < COLS; c++) {
      ctx.beginPath();
      ctx.moveTo(x + c * tw, y);
      ctx.lineTo(x + c * tw, y + h);
      ctx.stroke();
    }
    for (let r = 1; r < ROWS; r++) {
      ctx.beginPath();
      ctx.moveTo(x, y + r * th);
      ctx.lineTo(x + w, y + r * th);
      ctx.stroke();
    }

    if (state.showThreat) {
      for (const k of computeEnemyThreat(state.grid, state.units)) {
        const [tc, tr] = k.split(',').map(Number);
        drawOverlayTile(tc, tr, 'rgba(245, 124, 0, 0.26)', 'rgba(255, 152, 0, 0.85)', 'hatch');
      }
    }

    const sel = state.units.find((u) => u.alive && u.id === state.selectedUnitId) ?? null;
    if (sel && sel.team === 'player' && state.phase === 'player' && !sel.acted) {
      if (state.actionMode === 'move' && !sel.moved) {
        const moveMap = getMoveRange(state.grid, state.units, sel);
        for (const node of moveMap.values()) {
          if (!node.stoppable || (node.col === sel.col && node.row === sel.row)) continue;
          drawOverlayTile(node.col, node.row, 'rgba(33, 150, 243, 0.34)', '#64b5f6', 'diamond');
        }
        const scanRange = state.shotName === 'cover' ? sel.range + 2 : sel.range;
        for (const tile of getRangeTiles(sel.col, sel.row, scanRange, 1)) {
          const foe = unitAt(state.units, tile.col, tile.row);
          if (foe && foe.team === 'enemy') {
            drawOverlayTile(tile.col, tile.row, 'rgba(229, 57, 53, 0.40)', '#ff5252');
          }
        }
      } else if (state.actionMode === 'attack') {
        for (const tile of getRangeTiles(sel.col, sel.row, sel.range, 1)) {
          const foe = unitAt(state.units, tile.col, tile.row);
          drawOverlayTile(
            tile.col, tile.row,
            foe && foe.team === 'enemy' ? 'rgba(229, 57, 53, 0.44)' : 'rgba(229, 57, 53, 0.22)',
            foe && foe.team === 'enemy' ? '#ff5252' : 'rgba(239, 83, 80, 0.72)'
          );
        }
      } else if (state.actionMode === 'skill' && sel.cooldown === 0) {
        const sk = sel.active;
        for (const tile of getRangeTiles(sel.col, sel.row, Math.max(1, sk.range), sk.range === 0 ? 0 : 1)) {
          drawOverlayTile(tile.col, tile.row, 'rgba(255, 193, 7, 0.20)', 'rgba(255, 213, 79, 0.65)');
        }
      }
    }

    if (state.preview) {
      for (const tile of state.preview.tiles) {
        drawOverlayTile(tile.col, tile.row, 'rgba(255, 179, 0, 0.42)', '#ffe082');
      }
    }

    for (const f of state.fallen) drawFallenMarker(f);

    const living = state.units.filter((u) => u.alive).sort((a, b) => a.renderY - b.renderY);
    for (const u of living) {
      drawUnit(u, u.id === state.selectedUnitId, u.id === state.activeEnemyId);
    }

    if (state.preview && state.preview.targets.length > 0) {
      const a = state.preview.attacker;
      drawTargetingArc(
        a.col, a.row, state.preview.centerCol, state.preview.centerRow,
        state.preview.skill ? '#ffd54f' : '#ff5252'
      );
      drawPreviewCallouts(state.preview);
    }

    for (const fx of state.effects) {
      const t = Math.min(1, fx.age / fx.duration);
      if (fx.kind === 'bolt') {
        drawTargetingArc(
          fx.fromCol, fx.fromRow, fx.toCol, fx.toRow,
          fx.team === 'enemy' ? '#ff5252' : '#ffd54f',
          true
        );
      } else if (fx.kind === 'burst') {
        for (const tile of fx.tiles) {
          ctx.save();
          ctx.globalAlpha = 1 - t;
          ctx.fillStyle = '#ff9800';
          ctx.beginPath();
          ctx.arc(x + (tile.col + 0.5) * tw, y + (tile.row + 0.5) * th, Math.min(tw, th) * (0.25 + t * 0.35), 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      } else if (fx.kind === 'text') {
        ctx.save();
        ctx.globalAlpha = 1 - t * 0.85;
        ctx.font = `900 ${Math.max(14, Math.round(th * 0.28))}px system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.lineWidth = 4;
        ctx.strokeStyle = INK;
        const tx = x + (fx.col + 0.5) * tw;
        const ty = y + (fx.row + 0.25) * th - t * 24;
        ctx.strokeText(fx.text, tx, ty);
        ctx.fillStyle = fx.color;
        ctx.fillText(fx.text, tx, ty);
        ctx.restore();
      }
    }

    const cur = state.hoverTile ?? state.cursor;
    if (cur && state.shotName !== 'cover' && state.shotName !== 'laststand') {
      ctx.save();
      ctx.strokeStyle = '#fff59d';
      ctx.lineWidth = 3;
      ctx.strokeRect(x + cur.col * tw + 2, y + cur.row * th + 2, tw - 4, th - 4);
      ctx.restore();
    }

    ctx.restore();
  }

  return { draw, getTileAtPoint, getBoardRect: () => boardRect };
}
