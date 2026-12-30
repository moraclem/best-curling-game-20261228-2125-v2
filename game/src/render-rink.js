// Top-down rendering of the Kalaweit Ice Hall: pebbled ice, painted
// house, granite stones with handles, boards with house ads, the
// by-end scoreboard in the sport's own style, called-shot card, brush
// trail and sweep meter. Everything is canvas shapes, no images.

import { SHEET, WEIGHT_BANDS, weightBandFor, speedForDistance } from './physics-240hz.js';
import { CALLS } from './shot-ledger.js';

export const VIEW = { w: 1280, h: 800, rinkX: 408, top: 92, bottom: 700, scale: 96 };

let pebblePattern = null;
function makePebble(ctx) {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#dceef5';
  g.fillRect(0, 0, 256, 256);
  let seed = 1234567;
  const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
  for (let i = 0; i < 2600; i++) {
    const x = rnd() * 256, y = rnd() * 256, r = 0.6 + rnd() * 1.7;
    g.fillStyle = rnd() > 0.5 ? 'rgba(255,255,255,0.55)' : 'rgba(150,190,210,0.35)';
    g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
  }
  pebblePattern = ctx.createPattern(c, 'repeat');
  return pebblePattern;
}

export function worldToScreen(state, x, y) {
  return {
    x: VIEW.rinkX + x * VIEW.scale,
    y: (VIEW.top + VIEW.bottom) / 2 - (y - state.cameraY) * VIEW.scale,
  };
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function drawScoreboard(ctx, state) {
  const { match } = state;
  ctx.fillStyle = '#10222e';
  ctx.fillRect(0, 0, VIEW.w, VIEW.top);
  ctx.fillStyle = '#ffd166';
  ctx.font = 'bold 21px Georgia, serif';
  ctx.textAlign = 'left';
  ctx.fillText('HAMMER & HOUSE', 18, 30);
  ctx.fillStyle = '#bcd6e2';
  ctx.font = '13px Verdana, sans-serif';
  ctx.fillText('8 ends · 16 stones · 5 skips · 6 called shots · 240 Hz ice', 18, 52);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 15px Verdana, sans-serif';
  const endLabel = match.extraEnd ? 'EXTRA END' : `END ${match.end} OF 8`;
  ctx.fillText(endLabel, 18, 76);

  // By-end grid, the way a real curling scoreboard reads.
  const gx = 492, gy = 12, cw = 42, rh = 26;
  ctx.font = 'bold 13px Verdana, sans-serif';
  ctx.textAlign = 'center';
  for (let e = 0; e < 9; e++) {
    ctx.fillStyle = '#7fa6ba';
    ctx.fillText(e < 8 ? String(e + 1) : 'X', gx + e * cw + cw / 2, gy + 14);
  }
  ctx.fillStyle = '#ffd166';
  ctx.fillText('TOTAL', gx + 9 * cw + 34, gy + 14);
  for (let t = 0; t < 2; t++) {
    const y = gy + 20 + t * rh;
    ctx.fillStyle = match.teams[t].color;
    ctx.beginPath(); ctx.arc(gx - 128, y + 13, 9, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 14px Verdana, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(match.teams[t].name.slice(0, 13), gx - 112, y + 18);
    ctx.textAlign = 'center';
    for (let e = 0; e < 9; e++) {
      const played = e < match.scores[t].length;
      const current = e === match.end - 1 && !match.finished;
      ctx.fillStyle = current ? '#1d4257' : '#16303f';
      roundRect(ctx, gx + e * cw + 2, y, cw - 4, rh - 3, 4); ctx.fill();
      ctx.fillStyle = played ? '#ffffff' : '#4d7186';
      ctx.font = 'bold 15px Verdana, sans-serif';
      ctx.fillText(played ? String(match.scores[t][e]) : '·', gx + e * cw + cw / 2, y + 17);
    }
    ctx.fillStyle = '#ffd166';
    ctx.font = 'bold 20px Verdana, sans-serif';
    ctx.fillText(String(match.totals[t]), gx + 9 * cw + 34, y + 19);
    if (match.hammer === t && !match.finished) {
      ctx.fillStyle = '#ffd166';
      ctx.font = 'bold 12px Verdana, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText('⚒ HAMMER', gx + 9 * cw + 62, y + 17);
      ctx.textAlign = 'center';
    }
  }
  ctx.textAlign = 'left';
}

function drawSheet(ctx, state) {
  const pattern = pebblePattern || makePebble(ctx);
  const left = worldToScreen(state, -SHEET.halfWidth - 0.55, 0).x;
  const right = worldToScreen(state, SHEET.halfWidth + 0.55, 0).x;
  ctx.fillStyle = '#0b1a23';
  ctx.fillRect(0, VIEW.top, VIEW.w, VIEW.h - VIEW.top);
  ctx.save();
  ctx.beginPath();
  ctx.rect(left, VIEW.top, right - left, VIEW.bottom - VIEW.top);
  ctx.clip();
  ctx.translate(0, (state.cameraY * VIEW.scale) % 256);
  ctx.fillStyle = pattern;
  ctx.fillRect(left, VIEW.top - 256, right - left, VIEW.bottom - VIEW.top + 512);
  ctx.restore();

  const line = (y, color, width, dash = []) => {
    const p = worldToScreen(state, 0, y);
    if (p.y < VIEW.top - 4 || p.y > VIEW.bottom + 4) return;
    ctx.strokeStyle = color; ctx.lineWidth = width; ctx.setLineDash(dash);
    ctx.beginPath(); ctx.moveTo(left + 26, p.y); ctx.lineTo(right - 26, p.y); ctx.stroke();
    ctx.setLineDash([]);
  };
  // Free guard zone shading between hog line and house.
  const fgzTop = worldToScreen(state, 0, -0.2).y;
  const fgzBot = worldToScreen(state, 0, SHEET.hogY).y;
  if (fgzBot > VIEW.top && fgzTop < VIEW.bottom) {
    ctx.fillStyle = 'rgba(255,209,102,0.13)';
    const a = worldToScreen(state, -SHEET.houseRadius, 0).x;
    const b = worldToScreen(state, SHEET.houseRadius, 0).x;
    ctx.fillRect(a, Math.max(VIEW.top, fgzTop), b - a, Math.min(VIEW.bottom, fgzBot) - Math.max(VIEW.top, fgzTop));
    ctx.fillStyle = 'rgba(120,84,0,0.75)';
    ctx.font = 'bold 11px Verdana, sans-serif';
    ctx.textAlign = 'center';
    const labelY = Math.min(VIEW.bottom - 8, fgzBot - 8);
    if (labelY > VIEW.top + 12) ctx.fillText('FREE GUARD ZONE — first 5 stones protected', VIEW.rinkX, labelY);
    ctx.textAlign = 'left';
  }
  line(SHEET.hogY, '#d62828', 5);
  line(1.83, '#274156', 3);
  line(SHEET.backY, '#274156', 2, [8, 6]);
  // Centre line.
  const cTop = worldToScreen(state, 0, 3).y, cBot = worldToScreen(state, 0, -26).y;
  ctx.strokeStyle = 'rgba(39,65,86,0.35)'; ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(VIEW.rinkX, Math.max(VIEW.top, cTop));
  ctx.lineTo(VIEW.rinkX, Math.min(VIEW.bottom, cBot));
  ctx.stroke();

  // House rings: blue 12ft, white 8ft, red 4ft, button.
  const tee = worldToScreen(state, 0, 0);
  const rings = [
    [SHEET.houseRadius, '#2a6fdb'], [1.22, '#f4f8fb'], [0.61, '#d62828'], [0.15, '#f4f8fb'],
  ];
  for (const [r, color] of rings) {
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.arc(tee.x, tee.y, r * VIEW.scale, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(16,34,46,0.25)'; ctx.lineWidth = 1.5; ctx.stroke();
  }
  ctx.fillStyle = '#10222e';
  ctx.beginPath(); ctx.arc(tee.x, tee.y, 3.5, 0, Math.PI * 2); ctx.fill();

  // Boards with house ads.
  for (const side of [-1, 1]) {
    const bx = side < 0 ? left : right - 26;
    ctx.fillStyle = '#f7f3e8';
    ctx.fillRect(bx, VIEW.top, 26, VIEW.bottom - VIEW.top);
    ctx.fillStyle = side < 0 ? '#b23a48' : '#1d6f77';
    ctx.fillRect(bx, VIEW.top, 26, 10);
    ctx.fillRect(bx, VIEW.bottom - 10, 26, 10);
    ctx.save();
    ctx.translate(bx + 17, (VIEW.top + VIEW.bottom) / 2);
    ctx.rotate(side < 0 ? -Math.PI / 2 : Math.PI / 2);
    ctx.fillStyle = '#274156';
    ctx.font = 'bold 15px Verdana, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(side < 0 ? 'KALAWEIT ICE HALL · EST. 1962' : 'GRANITE & SONS · STONES SINCE 1911', 0, 0);
    ctx.restore();
  }
  ctx.textAlign = 'left';
}

export function drawStone(ctx, state, s, ghost = false) {
  const p = worldToScreen(state, s.x, s.y);
  if (p.y < VIEW.top - 30 || p.y > VIEW.bottom + 30) return;
  const r = SHEET.stoneRadius * VIEW.scale * 1.12; // a touch oversize: handles read when shrunk
  ctx.save();
  if (ghost) ctx.globalAlpha = 0.45;
  ctx.fillStyle = 'rgba(16,34,46,0.28)';
  ctx.beginPath(); ctx.ellipse(p.x + 3, p.y + 5, r, r * 0.92, 0, 0, Math.PI * 2); ctx.fill();
  const grad = ctx.createRadialGradient(p.x - r * 0.4, p.y - r * 0.45, r * 0.15, p.x, p.y, r);
  grad.addColorStop(0, '#9fb4c0');
  grad.addColorStop(0.55, '#5d7482');
  grad.addColorStop(1, '#33454f');
  ctx.fillStyle = grad;
  ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 1.2; ctx.stroke();
  // Running band + handle in team colours.
  ctx.strokeStyle = state.match.teams[s.team].color;
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(p.x, p.y, r * 0.78, 0, Math.PI * 2); ctx.stroke();
  const hx = p.x + Math.cos(s.angle) * r * 0.34;
  const hy = p.y + Math.sin(s.angle) * r * 0.34;
  ctx.strokeStyle = state.match.teams[s.team].handle;
  ctx.lineWidth = 4.5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(p.x - Math.cos(s.angle) * r * 0.34, p.y - Math.sin(s.angle) * r * 0.34);
  ctx.lineTo(hx, hy);
  ctx.stroke();
  ctx.fillStyle = '#eef6fa';
  ctx.beginPath(); ctx.arc(p.x - r * 0.38, p.y - r * 0.42, r * 0.16, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

function drawBrushTrail(ctx, state) {
  const pts = state.brushTrail;
  if (!pts || pts.length < 2) return;
  ctx.save();
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  for (const [width, style] of [[40, 'rgba(255,255,255,0.5)'], [23, 'rgba(255,209,102,0.6)'], [8, 'rgba(255,255,255,0.9)']]) {
    ctx.strokeStyle = style; ctx.lineWidth = width;
    ctx.beginPath();
    pts.forEach((pt, i) => {
      const p = worldToScreen(state, pt.x, pt.y);
      if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y);
    });
    ctx.stroke();
  }
  // Broom head at the front of the trail, sweepers either side.
  const head = pts[pts.length - 1];
  const hp = worldToScreen(state, head.x, head.y);
  ctx.fillStyle = '#8a5a2b';
  roundRect(ctx, hp.x - 22, hp.y - 26, 44, 11, 4); ctx.fill();
  ctx.fillStyle = '#e8dcc3';
  for (let i = 0; i < 9; i++) ctx.fillRect(hp.x - 20 + i * 5, hp.y - 15, 3, 7);
  for (const side of [-1, 1]) drawSweeper(ctx, hp.x + side * 52, hp.y - 6, side, state.match.teams[state.sweepTeam ?? 0].color);
  ctx.restore();
}

function drawSweeper(ctx, x, y, side, color) {
  // Polished top-down curler token: shoulders, head, broom shaft.
  ctx.save();
  ctx.fillStyle = 'rgba(16,34,46,0.25)';
  ctx.beginPath(); ctx.ellipse(x + 2, y + 4, 15, 12, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = color;
  ctx.beginPath(); ctx.ellipse(x, y, 15, 12, side * 0.4, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#f2c9a0';
  ctx.beginPath(); ctx.arc(x - side * 3, y - 3, 6.5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#274156';
  ctx.beginPath(); ctx.arc(x - side * 3, y - 5, 6.5, Math.PI, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#8a5a2b'; ctx.lineWidth = 3.5; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(x, y + 4); ctx.lineTo(x - side * 30, y - 16); ctx.stroke();
  ctx.restore();
}

function drawAim(ctx, state) {
  if (!state.preview || state.preview.length < 2) return;
  ctx.save();
  ctx.fillStyle = 'rgba(122,82,0,0.9)';
  state.preview.forEach((pt, i) => {
    if (i % 2) return;
    const p = worldToScreen(state, pt.x, pt.y);
    if (p.y < VIEW.top || p.y > VIEW.bottom) return;
    ctx.beginPath(); ctx.arc(p.x, p.y, 4.4, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,209,102,0.95)';
    ctx.beginPath(); ctx.arc(p.x, p.y, 2.4, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(122,82,0,0.9)';
  });
  const end = state.preview[state.preview.length - 1];
  const ep = worldToScreen(state, end.x, end.y);
  ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(ep.x, ep.y, 15, 0, Math.PI * 2); ctx.stroke();
  ctx.restore();
}

function drawCallZone(ctx, state) {
  if (!state.callZone) return;
  const z = state.callZone;
  const p = worldToScreen(state, z.x, z.y);
  ctx.save();
  ctx.strokeStyle = 'rgba(255,183,3,0.95)';
  ctx.fillStyle = 'rgba(255,183,3,0.16)';
  ctx.lineWidth = 3; ctx.setLineDash([9, 6]);
  ctx.beginPath(); ctx.arc(p.x, p.y, z.r * VIEW.scale, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = '#7a5200';
  ctx.font = 'bold 13px Verdana, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('CALLED: ' + CALLS[state.call].label, p.x, p.y - z.r * VIEW.scale - 8);
  ctx.restore();
  ctx.textAlign = 'left';
}

function panel(ctx, x, y, w, h, title) {
  ctx.fillStyle = '#122b3a';
  roundRect(ctx, x, y, w, h, 10); ctx.fill();
  ctx.strokeStyle = '#24506b'; ctx.lineWidth = 1.5; ctx.stroke();
  if (title) {
    ctx.fillStyle = '#7fa6ba';
    ctx.font = 'bold 12px Verdana, sans-serif';
    ctx.fillText(title, x + 14, y + 22);
  }
}

function drawSidePanel(ctx, state) {
  const x = 700, w = 556;
  const { match, skip, ledger } = state;
  panel(ctx, x, VIEW.top + 12, w, 118, 'YOUR OPPONENT — SKIP LADDER ' + (state.skipIndex + 1) + ' OF 5');
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 24px Georgia, serif';
  ctx.fillText(skip.name, x + 14, VIEW.top + 58);
  const nameWidth = ctx.measureText(skip.name).width;
  ctx.fillStyle = '#ffd166';
  ctx.font = 'bold 14px Verdana, sans-serif';
  ctx.fillText(skip.title.toUpperCase(), x + 28 + nameWidth, VIEW.top + 58);
  ctx.fillStyle = '#bcd6e2';
  ctx.font = '14px Verdana, sans-serif';
  ctx.fillText(skip.blurb, x + 14, VIEW.top + 84);
  ctx.fillText(`Stone ${match.thrownThisEnd + 1} of 16 this end · ${state.turnLabel}`, x + 14, VIEW.top + 108);

  panel(ctx, x, VIEW.top + 142, w, 150, 'CALLED SHOT — PICK BEFORE YOU THROW (1-6)');
  const calls = Object.keys(CALLS);
  calls.forEach((key, i) => {
    const cx = x + 14 + (i % 3) * 178, cy = VIEW.top + 178 + Math.floor(i / 3) * 52;
    const active = state.call === key;
    ctx.fillStyle = active ? '#ffd166' : '#1d4257';
    roundRect(ctx, cx, cy, 166, 44, 8); ctx.fill();
    ctx.fillStyle = active ? '#10222e' : '#ffffff';
    ctx.font = 'bold 15px Verdana, sans-serif';
    ctx.fillText(`${i + 1} ${CALLS[key].label}`, cx + 10, cy + 19);
    ctx.font = '11px Verdana, sans-serif';
    ctx.fillStyle = active ? '#4a3a00' : '#9fc3d6';
    ctx.fillText(`${CALLS[key].blurb} · ×${CALLS[key].risk}`, cx + 10, cy + 36);
  });

  panel(ctx, x, VIEW.top + 304, w, 86, 'CONTRACT LEDGER');
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 26px Verdana, sans-serif';
  ctx.fillText(`${ledger.contract} pts`, x + 14, VIEW.top + 352);
  ctx.font = '14px Verdana, sans-serif';
  ctx.fillStyle = '#bcd6e2';
  ctx.fillText(`calls made ${ledger.made}/${ledger.called} · streak ${ledger.streak} (best ${ledger.bestStreak})`, x + 170, VIEW.top + 352);
  ctx.fillText(state.message || '', x + 14, VIEW.top + 378);

  panel(ctx, x, VIEW.top + 402, w, 196, 'SHOT LEDGER — LATEST STONES (L = full ledger, G = ghost replay)');
  ctx.font = '13px Verdana, sans-serif';
  const rows = ledger.rows.slice(-8);
  rows.forEach((row, i) => {
    const y = VIEW.top + 450 + i * 19;
    ctx.fillStyle = row.team === 0 ? '#ff8fa3' : '#ffe08a';
    ctx.fillText(`E${row.end} · #${row.stone}`, x + 14, y);
    ctx.fillStyle = '#e6f2f8';
    ctx.fillText(`${row.who} — ${row.call || row.kind || 'stone'}: ${row.result}`, x + 92, y);
    if (row.points) {
      ctx.fillStyle = '#ffd166';
      ctx.fillText(`+${row.points}`, x + w - 52, y);
    }
  });
  if (rows.length === 0) {
    ctx.fillStyle = '#9fc3d6';
    ctx.fillText('No stones thrown yet. The lead stone sets the end.', x + 14, VIEW.top + 432);
  }
}

function drawDeliveryBar(ctx, state) {
  const y = VIEW.bottom + 14;
  ctx.fillStyle = '#10222e';
  ctx.fillRect(0, VIEW.bottom, VIEW.w, VIEW.h - VIEW.bottom);
  ctx.fillStyle = '#7fa6ba';
  ctx.font = 'bold 12px Verdana, sans-serif';
  ctx.fillText('WEIGHT — A/D or ←/→ aim · W/S weight · Q/E turn · SPACE deliver · hold S or mouse to sweep', 18, y + 4);
  // Weight bands as a labelled track.
  const tx = 18, tw = 640, ty = y + 16, th = 26;
  const speedMax = 9.5;
  let prev = 0;
  for (const band of WEIGHT_BANDS) {
    const frac = Math.min(1, speedForDistance(band.toY - SHEET.hackY) / speedMax);
    ctx.fillStyle = band.color;
    ctx.globalAlpha = 0.85;
    ctx.fillRect(tx + prev * tw, ty, (frac - prev) * tw, th);
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#10222e';
    ctx.font = 'bold 12px Verdana, sans-serif';
    ctx.textAlign = 'center';
    if ((frac - prev) * tw > 52) ctx.fillText(band.name, tx + ((prev + frac) / 2) * tw, ty + 17);
    prev = frac;
  }
  ctx.textAlign = 'left';
  const marker = tx + Math.min(1, state.power / speedMax) * tw;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(marker, ty - 6); ctx.lineTo(marker - 7, ty - 16); ctx.lineTo(marker + 7, ty - 16);
  ctx.closePath(); ctx.fill();
  ctx.fillRect(marker - 1.5, ty, 3, th);
  const band = weightBandFor(state.power);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 16px Verdana, sans-serif';
  ctx.fillText(`${band.name} WEIGHT · turn ${state.spin > 0 ? 'IN ↷' : 'OUT ↶'}`, tx + tw + 24, ty + 18);
  // Sweep meter.
  const sx = tx + tw + 24, sy = ty + 30;
  ctx.fillStyle = '#7fa6ba';
  ctx.font = 'bold 11px Verdana, sans-serif';
  ctx.fillText('SWEEP', sx, sy + 4);
  ctx.fillStyle = '#1d4257';
  roundRect(ctx, sx + 58, sy - 8, 220, 14, 6); ctx.fill();
  ctx.fillStyle = state.sweeping ? '#ffd166' : '#7fd4c1';
  roundRect(ctx, sx + 58, sy - 8, 220 * Math.max(0, Math.min(1, state.sweepMeter)), 14, 6); ctx.fill();
  if (state.sweeping) {
    ctx.fillStyle = '#ffd166';
    ctx.font = 'bold 14px Verdana, sans-serif';
    ctx.fillText('SWEEPING — line bending!', sx + 292, sy + 4);
  }
}

export function drawPlay(ctx, state) {
  drawSheet(ctx, state);
  drawCallZone(ctx, state);
  if (state.ghostTrail && state.showGhost) {
    ctx.save();
    ctx.strokeStyle = 'rgba(199,125,255,0.8)';
    ctx.lineWidth = 3; ctx.setLineDash([7, 6]);
    ctx.beginPath();
    state.ghostTrail.forEach((pt, i) => {
      const p = worldToScreen(state, pt.x, pt.y);
      if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y);
    });
    ctx.stroke();
    ctx.restore();
  }
  drawAim(ctx, state);
  drawBrushTrail(ctx, state);
  for (const s of state.match.stones) if (s.alive) drawStone(ctx, state, s);
  if (state.delivered && state.delivered.alive) drawStone(ctx, state, state.delivered);
  drawScoreboard(ctx, state);
  drawSidePanel(ctx, state);
  drawDeliveryBar(ctx, state);
  if (state.banner) {
    ctx.save();
    ctx.fillStyle = 'rgba(16,34,46,0.88)';
    roundRect(ctx, 190, 330, 900, 110, 14); ctx.fill();
    ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 34px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText(state.banner.title, 640, 378);
    ctx.font = '16px Verdana, sans-serif';
    ctx.fillStyle = '#bcd6e2';
    ctx.fillText(state.banner.sub, 640, 408);
    ctx.restore();
    ctx.textAlign = 'left';
  }
}

export function drawLadder(ctx, state) {
  ctx.fillStyle = '#0b1a23';
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  ctx.fillStyle = '#ffd166';
  ctx.font = 'bold 44px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('HAMMER & HOUSE', 640, 84);
  ctx.fillStyle = '#bcd6e2';
  ctx.font = '17px Verdana, sans-serif';
  ctx.fillText('8 ends · 16 stones an end · 5 skips · 6 called shots · 240 Hz ice · free-guard zone', 640, 116);
  ctx.fillText('Pick your skip. Beat one to unlock the next. Hammer goes to the team that did not score.', 640, 142);
  state.skips.forEach((skip, i) => {
    const y = 172 + i * 104;
    const unlocked = i <= state.unlocked;
    const selected = i === state.skipIndex;
    ctx.fillStyle = selected ? '#1d4257' : '#122b3a';
    roundRect(ctx, 240, y, 800, 92, 12); ctx.fill();
    ctx.strokeStyle = selected ? '#ffd166' : '#24506b';
    ctx.lineWidth = selected ? 3 : 1.5; ctx.stroke();
    ctx.textAlign = 'left';
    ctx.fillStyle = unlocked ? '#ffffff' : '#5d7d8f';
    ctx.font = 'bold 26px Georgia, serif';
    ctx.fillText(`${i + 1}. ${skip.name}`, 268, y + 38);
    ctx.fillStyle = '#ffd166';
    ctx.font = 'bold 14px Verdana, sans-serif';
    ctx.fillText(skip.title.toUpperCase(), 268, y + 62);
    ctx.fillStyle = '#bcd6e2';
    ctx.font = '14px Verdana, sans-serif';
    ctx.fillText(unlocked ? skip.blurb : 'Locked — beat the skip above to face this one.', 268, y + 82);
    // Skill pips.
    for (let p = 0; p < 5; p++) {
      ctx.fillStyle = p < Math.round(skip.skill * 5) ? '#ffd166' : '#24506b';
      ctx.beginPath(); ctx.arc(952 + p * 18, y + 34, 6, 0, Math.PI * 2); ctx.fill();
    }
    if (state.beaten[i]) {
      ctx.fillStyle = '#7fd4c1';
      ctx.font = 'bold 14px Verdana, sans-serif';
      ctx.fillText('BEATEN ✓', 930, y + 66);
    }
  });
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 17px Verdana, sans-serif';
  ctx.fillText('↑/↓ choose skip · ENTER start match · M mute', 640, 716);
  ctx.textAlign = 'left';
}

export function drawLedgerScreen(ctx, state) {
  ctx.fillStyle = '#0b1a23';
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  ctx.fillStyle = '#ffd166';
  ctx.font = 'bold 36px Georgia, serif';
  ctx.fillText('REPLAY LEDGER', 60, 66);
  ctx.fillStyle = '#bcd6e2';
  ctx.font = '15px Verdana, sans-serif';
  ctx.fillText(`Every stone of the match · contract ${state.ledger.contract} pts · calls ${state.ledger.made}/${state.ledger.called} · best streak ${state.ledger.bestStreak}`, 60, 94);
  ctx.font = '14px Verdana, sans-serif';
  const rows = state.ledger.rows.slice(-30);
  rows.forEach((row, i) => {
    const col = i < 15 ? 0 : 1;
    const x = 60 + col * 610;
    const y = 140 + (i % 15) * 38;
    ctx.fillStyle = row.team === 0 ? '#ff8fa3' : '#ffe08a';
    ctx.fillText(`End ${row.end} · stone ${row.stone}`, x, y);
    ctx.fillStyle = '#e6f2f8';
    ctx.fillText(`${row.who}: ${row.call || row.kind || 'stone'} — ${row.result}${row.points ? ' (+' + row.points + ')' : ''}`, x, y + 18);
  });
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 15px Verdana, sans-serif';
  ctx.fillText('L or ESC back to the sheet · G toggles the ghost trail of the last shot', 60, 756);
}
