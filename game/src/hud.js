// Instruments and screens: airspeed and altitude tapes, a heading
// compass, an attitude ball, fuel and hull gauges, objective guidance,
// and the title / help / pause / result panels. Buttons drawn here are
// registered on G.buttons so the main loop can hit-test clicks.

import { ROUTES } from './config.js';
import { clamp } from './random.js';

const INK = '#eaf4ff';
const DIM = '#9db8d4';
const CYAN = '#6fe3ff';
const GOLD = '#ffd76e';
const GREEN = '#7dffb0';
const RED = '#ff7a6b';
const PANEL = 'rgba(8, 20, 38, 0.72)';
const PANEL_EDGE = 'rgba(120, 200, 240, 0.35)';

function panel(ctx, x, y, w, h, radius = 12) {
  ctx.fillStyle = PANEL;
  ctx.strokeStyle = PANEL_EDGE;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, radius);
  ctx.fill();
  ctx.stroke();
}

function label(ctx, text, x, y, size, color = DIM, align = 'left', weight = 600) {
  ctx.fillStyle = color;
  ctx.font = `${weight} ${size}px "Segoe UI", system-ui, sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x, y);
}

function button(ctx, G, id, x, y, w, h, text, opts = {}) {
  const hover = G.hover && G.hover.x >= x && G.hover.x <= x + w && G.hover.y >= y && G.hover.y <= y + h;
  ctx.fillStyle = opts.primary
    ? hover ? '#e8a83e' : '#d99a2b'
    : hover ? 'rgba(46, 84, 124, 0.92)' : 'rgba(18, 40, 66, 0.88)';
  ctx.strokeStyle = opts.primary ? '#ffe1a0' : PANEL_EDGE;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 10);
  ctx.fill();
  ctx.stroke();
  label(ctx, text, x + w / 2, y + h / 2 + 1, opts.size ?? 16,
    opts.primary ? '#2a1c05' : INK, 'center', 700);
  G.buttons.push({ id, x, y, w, h });
}

export function drawHud(ctx, G, W, H) {
  drawCompass(ctx, G, W);
  drawTape(ctx, G, W, H, 'speed');
  drawTape(ctx, G, W, H, 'altitude');
  drawMissionPanel(ctx, G, W);
  drawScorePanel(ctx, G, W);
  if (G.phase === 'flying' || G.phase === 'paused' || G.phase === 'help') {
    drawInstrumentCluster(ctx, G, W, H);
  }
  drawObjectiveMarker(ctx, G, W, H);
  drawWarnings(ctx, G, W, H);
  drawMessage(ctx, G, W, H);
  if (G.phase === 'flying' && !G.usingTouch) {
    label(ctx, 'WASD / arrows fly · E/Q throttle · B brake · SPACE drop parcel · P pause · H help · M mute',
      W / 2, H - 14, 12.5, 'rgba(190, 216, 240, 0.75)', 'center', 500);
  }
  if (G.phase === 'flying' && G.usingTouch) drawTouchControls(ctx, G, W, H);
  if (G.muted) label(ctx, 'SOUND OFF (M)', W - 18, H - 18, 12, GOLD, 'right', 700);
}

function headingDeg(G) {
  const drift = -G.plane.bank * 38 + G.plane.lateralVel * 0.35;
  return ((G.route.heading + drift) % 360 + 360) % 360;
}

function drawCompass(ctx, G, W) {
  const w = Math.min(430, W * 0.42);
  const x = W / 2 - w / 2;
  const y = 12;
  panel(ctx, x, y, w, 44, 10);
  const hdg = headingDeg(G);
  const pxPerDeg = w / 110;
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x + 4, y + 3, w - 8, 38, 8);
  ctx.clip();
  const names = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW' };
  for (let d = -70; d <= 70; d += 5) {
    const deg = ((Math.round(hdg / 5) * 5 + d) % 360 + 360) % 360;
    const tx = W / 2 + (deg - hdg + (deg - hdg > 180 ? -360 : deg - hdg < -180 ? 360 : 0)) * pxPerDeg;
    if (tx < x + 6 || tx > x + w - 6) continue;
    const major = deg % 45 === 0;
    ctx.strokeStyle = major ? CYAN : 'rgba(157, 184, 212, 0.6)';
    ctx.lineWidth = major ? 2 : 1;
    ctx.beginPath();
    ctx.moveTo(tx, y + 30);
    ctx.lineTo(tx, y + (major ? 18 : 24));
    ctx.stroke();
    if (major) label(ctx, names[deg], tx, y + 11, 13, deg === 0 ? GOLD : INK, 'center', 800);
    else if (deg % 30 === 0) label(ctx, String(deg / 10).padStart(2, '0'), tx, y + 11, 10, DIM, 'center', 600);
  }
  ctx.restore();
  // Centre lubber line and digital heading.
  ctx.fillStyle = GOLD;
  ctx.beginPath();
  ctx.moveTo(W / 2 - 7, y + 2);
  ctx.lineTo(W / 2 + 7, y + 2);
  ctx.lineTo(W / 2, y + 12);
  ctx.closePath();
  ctx.fill();
  label(ctx, `${String(Math.round(hdg)).padStart(3, '0')}°`, W / 2, y + 52, 15, GOLD, 'center', 800);
}

function drawTape(ctx, G, W, H, kind) {
  const isSpeed = kind === 'speed';
  const w = 86;
  const h = Math.min(330, H * 0.46);
  const x = isSpeed ? 14 : W - w - 14;
  const y = H * 0.5 - h / 2;
  panel(ctx, x, y, w, h, 12);
  const value = isSpeed ? G.plane.speed * 1.944 : G.plane.y * 3.281 + 380;
  const step = isSpeed ? 10 : 100;
  const span = isSpeed ? 90 : 900;
  const pxPerUnit = h / span;
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x + 3, y + 26, w - 6, h - 52, 8);
  ctx.clip();
  const first = Math.floor((value - span / 2) / step) * step;
  for (let v = first; v <= value + span / 2; v += step) {
    if (v < 0) continue;
    const ty = y + h / 2 - (v - value) * pxPerUnit;
    const major = v % (step * 2) === 0;
    ctx.strokeStyle = major ? 'rgba(234, 244, 255, 0.85)' : 'rgba(157, 184, 212, 0.45)';
    ctx.lineWidth = major ? 1.8 : 1;
    ctx.beginPath();
    if (isSpeed) {
      ctx.moveTo(x + w - (major ? 20 : 12), ty);
      ctx.lineTo(x + w - 6, ty);
    } else {
      ctx.moveTo(x + 6, ty);
      ctx.lineTo(x + (major ? 20 : 12), ty);
    }
    ctx.stroke();
    if (major) {
      label(ctx, String(v), isSpeed ? x + 23 : x + w - 21, ty, 12.5, INK, 'center', 600);
    }
  }
  // Danger band: stall speed on the left tape, ground on the right.
  if (isSpeed) {
    const stallY = y + h / 2 - (52 - value) * pxPerUnit;
    ctx.fillStyle = 'rgba(255, 90, 70, 0.35)';
    ctx.fillRect(x + w - 12, stallY, 6, y + h - stallY);
  }
  ctx.restore();
  label(ctx, isSpeed ? 'AIRSPEED' : 'ALTITUDE', x + w / 2, y + 15, 10.5, DIM, 'center', 700);
  label(ctx, isSpeed ? 'knots' : 'feet', x + w / 2, y + h - 13, 10.5, DIM, 'center', 600);
  // Digital readout box at the centre of the tape.
  const boxW = 66;
  const boxX = isSpeed ? x + w - boxW + 8 : x - 8;
  ctx.fillStyle = '#0a1c33';
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.roundRect(boxX, y + h / 2 - 17, boxW, 34, 7);
  ctx.fill();
  ctx.stroke();
  label(ctx, String(Math.round(value)), boxX + boxW / 2, y + h / 2 + 1, 21, GOLD, 'center', 800);
  // Trend arrow.
  const trend = isSpeed ? G.plane.accel : G.plane.vy;
  if (Math.abs(trend) > 0.6) {
    const up = trend > 0;
    const ax = isSpeed ? x + 16 : x + w - 16;
    const ay = y + h / 2 + (up ? -34 : 34);
    ctx.fillStyle = up ? GREEN : RED;
    ctx.beginPath();
    ctx.moveTo(ax, ay + (up ? -8 : 8));
    ctx.lineTo(ax - 6, ay + (up ? 6 : -6));
    ctx.lineTo(ax + 6, ay + (up ? 6 : -6));
    ctx.closePath();
    ctx.fill();
  }
}

function drawMissionPanel(ctx, G, W) {
  const w = 292;
  panel(ctx, 14, 12, w, 118, 12);
  label(ctx, 'AURORA POST', 28, 30, 13, GOLD, 'left', 800);
  label(ctx, G.route.name, 28, 51, 16.5, INK, 'left', 700);
  // Objective line, wrapped by hand into two short lines.
  const lines = wrapText(G.objective, 34);
  lines.slice(0, 2).forEach((line, i) => {
    label(ctx, line, 28, 72 + i * 17, 13, CYAN, 'left', 600);
  });
  // Progress pips: rings, deliveries, parcels in the hold.
  const pips = [
    [`◎ ${G.ringsGot}/${G.route.rings}`, GOLD],
    [`✉ ${G.deliveries}/${G.route.deliveries}`, GREEN],
    [`▣ ${G.parcelsLeft} aboard`, INK],
  ];
  pips.forEach(([text, color], i) => {
    label(ctx, text, 28 + i * 96, 116, 13.5, color, 'left', 700);
  });
}

function drawScorePanel(ctx, G, W) {
  const w = 196;
  const x = W - w - 14;
  panel(ctx, x, 12, w, 86, 12);
  label(ctx, 'SCORE', x + 16, 30, 11, DIM, 'left', 700);
  label(ctx, G.score.toLocaleString('en-US'), x + w - 16, 42, 27, INK, 'right', 800);
  if (G.combo > 1) {
    const pulse = 1 + 0.08 * Math.sin(G.t * 8);
    ctx.save();
    ctx.translate(x + 16, 74);
    ctx.scale(pulse, pulse);
    label(ctx, `COMBO ×${G.combo}`, 0, 0, 15, GOLD, 'left', 800);
    ctx.restore();
  } else {
    label(ctx, 'thread rings for combo', x + 16, 74, 11.5, DIM, 'left', 500);
  }
  const mins = Math.floor(G.elapsed / 60);
  const secs = Math.floor(G.elapsed % 60);
  label(ctx, `${mins}:${String(secs).padStart(2, '0')}`, x + w - 16, 74, 14, CYAN, 'right', 700);
}

function gauge(ctx, x, y, w, frac, color, text, warn) {
  ctx.fillStyle = 'rgba(255,255,255,0.12)';
  ctx.beginPath();
  ctx.roundRect(x, y, w, 11, 5);
  ctx.fill();
  ctx.fillStyle = warn ? RED : color;
  if (frac > 0.01) {
    ctx.beginPath();
    ctx.roundRect(x, y, Math.max(11, w * clamp(frac, 0, 1)), 11, 5);
    ctx.fill();
  }
  label(ctx, text, x, y - 10, 10.5, warn ? RED : DIM, 'left', 700);
}

function drawInstrumentCluster(ctx, G, W, H) {
  const w = 430;
  const h = 118;
  const x = W / 2 - w / 2;
  const y = H - h - 26;
  panel(ctx, x, y, w, h, 16);

  // Attitude ball: sky over ground, banked and pitched with the plane.
  const ax = x + 74;
  const ay = y + h / 2;
  const ar = 46;
  ctx.save();
  ctx.beginPath();
  ctx.arc(ax, ay, ar, 0, Math.PI * 2);
  ctx.clip();
  ctx.translate(ax, ay);
  ctx.rotate(-G.plane.bank);
  const pitchPx = G.plane.pitch * 34;
  ctx.fillStyle = '#2b6ea8';
  ctx.fillRect(-ar - 10, -ar - 30 + pitchPx, (ar + 10) * 2, ar + 30);
  ctx.fillStyle = '#7a5a38';
  ctx.fillRect(-ar - 10, pitchPx, (ar + 10) * 2, ar + 30);
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-ar, pitchPx);
  ctx.lineTo(ar, pitchPx);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.55)';
  ctx.lineWidth = 1.4;
  for (const off of [-22, -11, 11, 22]) {
    ctx.beginPath();
    ctx.moveTo(-14, pitchPx + off);
    ctx.lineTo(14, pitchPx + off);
    ctx.stroke();
  }
  ctx.restore();
  ctx.strokeStyle = PANEL_EDGE;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(ax, ay, ar, 0, Math.PI * 2);
  ctx.stroke();
  // Fixed aircraft symbol over the ball.
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 3.4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(ax - 30, ay);
  ctx.lineTo(ax - 10, ay);
  ctx.lineTo(ax - 10, ay + 7);
  ctx.moveTo(ax + 30, ay);
  ctx.lineTo(ax + 10, ay);
  ctx.lineTo(ax + 10, ay + 7);
  ctx.stroke();
  ctx.fillStyle = GOLD;
  ctx.beginPath();
  ctx.arc(ax, ay, 3.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineCap = 'butt';
  label(ctx, 'ATTITUDE', ax, y + h - 11, 9.5, DIM, 'center', 700);

  // Throttle, fuel and hull gauges.
  const gx = x + 148;
  const gw = 168;
  label(ctx, `THROTTLE ${Math.round(G.plane.throttle * 100)}%`, gx, y + 24, 10.5, DIM, 'left', 700);
  ctx.fillStyle = 'rgba(255,255,255,0.12)';
  ctx.beginPath();
  ctx.roundRect(gx, y + 33, gw, 13, 6);
  ctx.fill();
  const thrGrad = ctx.createLinearGradient(gx, 0, gx + gw, 0);
  thrGrad.addColorStop(0, '#3fa7d6');
  thrGrad.addColorStop(0.7, '#ffd76e');
  thrGrad.addColorStop(1, '#ff8a5c');
  ctx.fillStyle = thrGrad;
  if (G.plane.throttle > 0.02) {
    ctx.beginPath();
    ctx.roundRect(gx, y + 33, Math.max(13, gw * G.plane.throttle), 13, 6);
    ctx.fill();
  }
  gauge(ctx, gx, y + 68, gw, G.plane.fuel / 100, '#6fe3ff',
    `FUEL ${Math.ceil(G.plane.fuel)}`, G.plane.fuel < 22);
  gauge(ctx, gx, y + 97, gw, G.plane.hull / 100, '#7dffb0',
    `AIRFRAME ${Math.ceil(G.plane.hull)}`, G.plane.hull < 32);

  // Vertical speed and wind on the right of the cluster.
  const rx = x + 338;
  label(ctx, 'VERT SPEED', rx, y + 24, 10.5, DIM, 'left', 700);
  const fpm = Math.round(G.plane.vy * 196.85 / 10) * 10;
  label(ctx, `${fpm > 0 ? '+' : ''}${fpm} fpm`, rx, y + 44, 16,
    Math.abs(fpm) > 1400 ? RED : INK, 'left', 800);
  label(ctx, 'WIND', rx, y + 70, 10.5, DIM, 'left', 700);
  const windKt = Math.round(Math.abs(G.windNow) * 1.944);
  label(ctx, `${G.windNow >= 0 ? '→' : '←'} ${windKt} kt`, rx, y + 90, 16, CYAN, 'left', 800);
}

function drawObjectiveMarker(ctx, G, W, H) {
  if (G.phase !== 'flying' || !G.objectivePoint) return;
  const p = G.objectivePoint;
  const dist = Math.max(0, Math.round(p.dz));
  const onScreen = p.x > 70 && p.x < W - 70 && p.y > 90 && p.y < H - 150;
  const mx = clamp(p.x, 92, W - 92);
  const my = clamp(p.y, 118, H - 190);
  ctx.save();
  ctx.translate(mx, my);
  if (!onScreen) {
    const angle = Math.atan2(p.y - H / 2, p.x - W / 2);
    ctx.rotate(angle);
    ctx.fillStyle = GOLD;
    ctx.beginPath();
    ctx.moveTo(17, 0);
    ctx.lineTo(-8, -10);
    ctx.lineTo(-8, 10);
    ctx.closePath();
    ctx.fill();
    ctx.rotate(-angle);
  } else {
    ctx.strokeStyle = 'rgba(255, 215, 110, 0.9)';
    ctx.lineWidth = 2.2;
    const r = 17 + 3 * Math.sin(G.t * 5);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      ctx.lineTo(Math.cos(a) * (r + 9), Math.sin(a) * (r + 9));
      ctx.stroke();
    }
  }
  ctx.restore();
  label(ctx, `${G.objectiveShort} ${dist} m`, mx, my + 34, 13, GOLD, 'center', 800);
}

function drawWarnings(ctx, G, W, H) {
  if (G.phase !== 'flying') return;
  const warnings = [];
  if (G.stalling) warnings.push('STALL — nose down, add power');
  if (G.plane.fuel < 22 && G.plane.fuel > 0) warnings.push('LOW FUEL — scoop stardust');
  if (G.plane.fuel <= 0) warnings.push('ENGINE OUT — glide to the strip');
  if (G.terrainWarning) warnings.push('TERRAIN — climb');
  if (G.inStorm) warnings.push('STORM CELL — get clear');
  if (G.landingArmed && G.plane.speed * 1.944 > 96) warnings.push('TOO FAST TO LAND — brake (B)');
  warnings.slice(0, 2).forEach((text, i) => {
    if (Math.sin(G.t * 7) < -0.35) return;
    const w = ctx.measureText(text).width;
    panel(ctx, W / 2 - 190, 96 + i * 40, 380, 34, 9);
    label(ctx, `⚠ ${text}`, W / 2, 113 + i * 40, 15.5, RED, 'center', 800);
    void w;
  });
}

function drawMessage(ctx, G, W, H) {
  if (!G.message || G.t > G.message.until) return;
  const fade = clamp((G.message.until - G.t) / 0.5, 0, 1);
  ctx.save();
  ctx.globalAlpha = fade;
  ctx.font = '800 34px Georgia, serif';
  const w = Math.max(360, ctx.measureText(G.message.text).width + 70);
  panel(ctx, W / 2 - w / 2, H * 0.2, w, G.message.sub ? 84 : 62, 14);
  label(ctx, G.message.text, W / 2, H * 0.2 + 30, 30, GOLD, 'center', 800);
  if (G.message.sub) label(ctx, G.message.sub, W / 2, H * 0.2 + 60, 15, INK, 'center', 600);
  ctx.restore();
}

function drawTouchControls(ctx, G, W, H) {
  button(ctx, G, 'touch-drop', W - 168, H - 252, 140, 64, '✉ DROP', { primary: true, size: 19 });
  button(ctx, G, 'touch-throttle-up', 28, H - 252, 92, 56, 'THR +', { size: 16 });
  button(ctx, G, 'touch-throttle-down', 28, H - 188, 92, 56, 'THR −', { size: 16 });
  button(ctx, G, 'touch-brake', W - 148, H - 176, 120, 52, 'BRAKE', { size: 16 });
  button(ctx, G, 'touch-pause', W / 2 - 52, 70, 104, 42, '❚❚ PAUSE', { size: 14 });
  label(ctx, 'drag to steer', W / 2, H - 160, 13, 'rgba(190,216,240,0.8)', 'center', 600);
}

function wrapText(text, maxChars) {
  const words = text.split(' ');
  const lines = [];
  let line = '';
  for (const word of words) {
    if ((line + ' ' + word).trim().length > maxChars && line) {
      lines.push(line);
      line = word;
    } else {
      line = (line + ' ' + word).trim();
    }
  }
  if (line) lines.push(line);
  return lines;
}

// ---- Screens ----------------------------------------------------------

export function drawScreen(ctx, G, W, H) {
  if (G.phase === 'title') drawTitle(ctx, G, W, H);
  else if (G.phase === 'help') drawHelp(ctx, G, W, H);
  else if (G.phase === 'paused') drawPaused(ctx, G, W, H);
  else if (G.phase === 'win' || G.phase === 'routeDone') drawResult(ctx, G, W, H, true);
  else if (G.phase === 'loss') drawResult(ctx, G, W, H, false);
}

function drawTitle(ctx, G, W, H) {
  // Title banner across the aurora, scene and instruments still visible.
  ctx.save();
  ctx.textAlign = 'center';
  ctx.shadowColor = 'rgba(64, 255, 190, 0.55)';
  ctx.shadowBlur = 26;
  ctx.fillStyle = '#f4fbff';
  ctx.font = '800 64px Georgia, serif';
  ctx.fillText('AURORA POST', W / 2, H * 0.145);
  ctx.shadowBlur = 0;
  ctx.font = 'italic 600 19px Georgia, serif';
  ctx.fillStyle = '#bfe9d8';
  ctx.fillText('the night mail over Lantern Fjord', W / 2, H * 0.145 + 40);
  ctx.restore();
  label(ctx, 'Thread the gold rings · drop parcels on the lit docks · land on the strip',
    W / 2, H * 0.145 + 72, 15.5, INK, 'center', 600);

  // Route cards.
  const cardW = Math.min(300, (W - 160) / 3);
  const cardH = 96;
  const totalW = cardW * 3 + 28;
  const startX = W / 2 - totalW / 2;
  const y = H - cardH - 104;
  ROUTES.forEach((route, i) => {
    const x = startX + i * (cardW + 14);
    const selected = G.selectedRoute === i;
    ctx.fillStyle = selected ? 'rgba(20, 52, 84, 0.94)' : 'rgba(8, 20, 38, 0.8)';
    ctx.strokeStyle = selected ? GOLD : PANEL_EDGE;
    ctx.lineWidth = selected ? 2.6 : 1.2;
    ctx.beginPath();
    ctx.roundRect(x, y, cardW, cardH, 13);
    ctx.fill();
    ctx.stroke();
    label(ctx, route.name, x + 16, y + 24, 15.5, selected ? GOLD : INK, 'left', 800);
    wrapText(route.brief, 38).slice(0, 2).forEach((line, j) => {
      label(ctx, line, x + 16, y + 46 + j * 16, 12, DIM, 'left', 500);
    });
    label(ctx, `◎ ${route.rings} rings   ✉ ${route.deliveries} drops   par ${route.par.toLocaleString('en-US')}`,
      x + 16, y + cardH - 16, 12.5, CYAN, 'left', 700);
    G.buttons.push({ id: `route-${i}`, x, y, w: cardW, h: cardH });
  });

  button(ctx, G, 'start', W / 2 - 150, y + cardH + 12, 300, 50,
    `✈  FLY ${ROUTES[G.selectedRoute].short.toUpperCase()}`, { primary: true, size: 18 });
  button(ctx, G, 'help', W / 2 + 166, y + cardH + 12, 120, 50, 'HOW TO FLY', { size: 14 });
  label(ctx, 'Enter to take off · 1/2/3 choose route · H help · M mute',
    W / 2, y + cardH + 80, 13, 'rgba(190,216,240,0.85)', 'center', 600);
}

function drawHelp(ctx, G, W, H) {
  const w = Math.min(680, W - 80);
  const h = Math.min(560, H - 90);
  const x = W / 2 - w / 2;
  const y = H / 2 - h / 2;
  panel(ctx, x, y, w, h, 18);
  label(ctx, 'HOW TO FLY THE NIGHT MAIL', W / 2, y + 42, 24, GOLD, 'center', 800);
  const rows = [
    ['Steer', 'Arrow keys or WASD — or hold the mouse / drag on touch'],
    ['Throttle', 'E / Shift up, Q / Ctrl down, mouse wheel works too'],
    ['Brake', 'B — slow down for the landing'],
    ['Drop parcel', 'SPACE (or click) — the dotted line shows where it lands'],
    ['Pause / restart', 'P or Esc · R restarts the route'],
    ['Sound / help', 'M mutes · H opens this page'],
  ];
  rows.forEach(([key, text], i) => {
    const ry = y + 88 + i * 34;
    label(ctx, key, x + 36, ry, 15, CYAN, 'left', 800);
    label(ctx, text, x + 196, ry, 14.5, INK, 'left', 500);
  });
  const tips = [
    'Gold rings build your combo and load a spare parcel.',
    'Drop early: the parcel keeps your speed and drifts with the wind.',
    'Stardust tops up fuel. Thermals lift you for free. Storm cells and',
    'icebergs hurt — the airframe gauge is your life.',
    'When every dock has its mail, land on the lit strip: slow, low,',
    'lined up, gentle sink. A greased landing pays the best bonus.',
  ];
  tips.forEach((line, i) => {
    label(ctx, line, x + 36, y + 306 + i * 25, 14.5, DIM, 'left', 500);
  });
  button(ctx, G, 'close-help', W / 2 - 110, y + h - 68, 220, 48, 'BACK TO THE SKY', { primary: true });
}

function drawPaused(ctx, G, W, H) {
  ctx.fillStyle = 'rgba(4, 10, 22, 0.45)';
  ctx.fillRect(0, 0, W, H);
  const w = 420;
  const h = 330;
  const x = W / 2 - w / 2;
  const y = H / 2 - h / 2;
  panel(ctx, x, y, w, h, 18);
  label(ctx, 'PAUSED', W / 2, y + 48, 34, GOLD, 'center', 800);
  label(ctx, 'the aurora waits for no one — well, just this once', W / 2, y + 82, 13.5, DIM, 'center', 500);
  button(ctx, G, 'resume', x + 60, y + 112, w - 120, 52, 'RESUME FLIGHT', { primary: true });
  button(ctx, G, 'restart', x + 60, y + 178, w - 120, 52, 'RESTART ROUTE');
  button(ctx, G, 'menu', x + 60, y + 244, w - 120, 52, 'BACK TO TITLE');
}

function drawResult(ctx, G, W, H, won) {
  ctx.fillStyle = won ? 'rgba(4, 18, 14, 0.38)' : 'rgba(18, 6, 6, 0.42)';
  ctx.fillRect(0, 0, W, H);
  const w = 560;
  const h = 470;
  const x = W / 2 - w / 2;
  const y = H / 2 - h / 2 - 8;
  panel(ctx, x, y, w, h, 20);
  const title = won
    ? (G.phase === 'win' ? 'ALL MAIL DELIVERED' : 'ROUTE COMPLETE')
    : 'THE MAIL GOES DOWN';
  label(ctx, title, W / 2, y + 44, 30, won ? GREEN : RED, 'center', 800);
  label(ctx, G.resultLine, W / 2, y + 78, 15, INK, 'center', 600);

  if (won && G.grade) {
    // Big grade medallion.
    const gx = x + 96;
    const gy = y + 178;
    ctx.fillStyle = 'rgba(255, 215, 110, 0.14)';
    ctx.strokeStyle = GOLD;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(gx, gy, 58, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    label(ctx, G.grade.letter, gx, gy - 6, 58, GOLD, 'center', 800);
    label(ctx, 'GRADE', gx, gy + 34, 11, DIM, 'center', 700);
    label(ctx, G.grade.label, gx, gy + 82, 13.5, INK, 'center', 700);
  }

  const stats = [
    ['Score', G.score.toLocaleString('en-US')],
    ['Rings threaded', `${G.ringsGot} / ${G.route.rings}`],
    ['Parcels delivered', `${G.deliveries} / ${G.route.deliveries}`],
    ['Best combo', `×${Math.max(1, G.bestCombo)}`],
    ['Fuel remaining', `${Math.max(0, Math.ceil(G.plane.fuel))}`],
    ['Airframe', `${Math.max(0, Math.ceil(G.plane.hull))}%`],
  ];
  if (G.landingNote) stats.push(['Touchdown', G.landingNote]);
  const sx = won ? x + 210 : x + 90;
  stats.forEach(([key, value], i) => {
    const ry = y + 126 + i * 34;
    label(ctx, key, sx, ry, 15, DIM, 'left', 600);
    label(ctx, value, x + w - 48, ry, 16.5, INK, 'right', 800);
  });

  const by = y + h - 76;
  if (won && G.route.id < 3) {
    button(ctx, G, 'next-route', x + 36, by, 220, 54, `FLY ROUTE ${G.route.id + 1} →`, { primary: true });
    button(ctx, G, 'restart', x + 272, by, 150, 54, 'REFLY');
    button(ctx, G, 'menu', x + 438, by, 96, 54, 'TITLE');
  } else {
    button(ctx, G, 'restart', x + 70, by, 230, 54, won ? 'FLY IT AGAIN' : 'TRY AGAIN', { primary: true });
    button(ctx, G, 'menu', x + 322, by, 168, 54, 'TITLE');
  }
  label(ctx, 'Enter to fly again · Esc for title', W / 2, y + h + 22, 12.5,
    'rgba(190,216,240,0.8)', 'center', 600);
}
