// Scene rendering: aurora sky, a pseudo-3D fjord built from a projected
// height-field grid, and every placed object drawn far-to-near.
// The camera chases the plane; the world rolls a little against the bank
// so turns feel like turns without making the HUD swim.

import { terrainHeight, valleyCenter } from './world.js';
import { drawAircraft } from './aircraft.js';
import { clamp, lerp, makeRng, makeNoise1d } from './random.js';

const FOG = [26, 43, 71];
const starRng = makeRng(20261220);
const STARS = Array.from({ length: 240 }, () => ({
  x: starRng.next(), y: starRng.next() * 0.62,
  r: starRng.range(0.6, 1.9), tw: starRng.range(0, 6.28),
}));
const ridgeFar = makeNoise1d(991);
const ridgeNear = makeNoise1d(517);

export function makeProjector(G, W, H) {
  const focal = H * 1.02;
  const horizonY = H * 0.315 + G.plane.pitch * H * 0.055;
  return function project(x, y, z) {
    const dz = z - G.cam.z;
    if (dz < 3) return null;
    const scale = focal / dz;
    return {
      x: W / 2 + (x - G.cam.x) * scale,
      y: horizonY - (y - G.cam.y) * scale,
      scale,
      dz,
    };
  };
}

function fogged(rgb, dz, viewDistance) {
  const f = clamp(dz / viewDistance, 0, 1) ** 1.35;
  const r = Math.round(lerp(rgb[0], FOG[0], f));
  const g = Math.round(lerp(rgb[1], FOG[1], f));
  const b = Math.round(lerp(rgb[2], FOG[2], f));
  return `rgb(${r},${g},${b})`;
}

export function renderScene(ctx, G, W, H) {
  const project = makeProjector(G, W, H);
  drawSky(ctx, G, W, H);

  ctx.save();
  if (G.shake > 0) {
    ctx.translate(
      Math.sin(G.t * 71) * G.shake * 7,
      Math.cos(G.t * 83) * G.shake * 6,
    );
  }
  // Roll the world gently against the bank, around the plane.
  ctx.translate(W / 2, H * 0.62);
  ctx.rotate(-G.plane.bank * 0.3);
  ctx.translate(-W / 2, -H * 0.62);

  drawFarRidges(ctx, G, W, H);
  drawTerrain(ctx, G, W, H, project);
  drawObjects(ctx, G, W, H, project);
  drawDropMarker(ctx, G, project);
  drawParcels(ctx, G, project);
  drawParticles(ctx, G, project);
  ctx.restore();

  // The plane itself, banked fully, sitting low-centre in frame.
  const planeScreen = project(G.plane.x, G.plane.y, G.plane.z);
  const px = planeScreen ? planeScreen.x : W / 2;
  const py = planeScreen ? planeScreen.y : H * 0.62;
  const scale = clamp(H / 680, 0.8, 1.35);
  drawAircraft(ctx, px, py, scale, G.plane.bank, G.plane.pitch, G.t, {
    smoke: G.plane.hull < 38 && G.phase === 'flying',
    propAngle: G.propAngle,
  });
  G.planeScreen = { x: px, y: py };
  drawSnowfall(ctx, G, W, H);
}

function drawSky(ctx, G, W, H) {
  const grad = ctx.createLinearGradient(0, 0, 0, H * 0.72);
  grad.addColorStop(0, '#060d24');
  grad.addColorStop(0.42, '#0c1d3d');
  grad.addColorStop(0.75, '#173a5c');
  grad.addColorStop(1, '#1d4a63');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  // Stars, drifting very slowly against the camera.
  for (const star of STARS) {
    const sx = ((star.x * W - G.cam.x * 0.12) % W + W) % W;
    const sy = star.y * H;
    const a = 0.35 + 0.45 * (0.5 + 0.5 * Math.sin(G.t * 1.7 + star.tw));
    ctx.fillStyle = `rgba(226, 238, 255, ${a})`;
    ctx.beginPath();
    ctx.arc(sx, sy, star.r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Moon with a soft halo, upper right.
  const mx = W * 0.82 - G.cam.x * 0.05;
  const my = H * 0.13;
  const halo = ctx.createRadialGradient(mx, my, 8, mx, my, 120);
  halo.addColorStop(0, 'rgba(214, 232, 255, 0.5)');
  halo.addColorStop(1, 'rgba(214, 232, 255, 0)');
  ctx.fillStyle = halo;
  ctx.fillRect(mx - 130, my - 130, 260, 260);
  ctx.fillStyle = '#e9f1fc';
  ctx.beginPath();
  ctx.arc(mx, my, 27, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(160, 182, 208, 0.55)';
  for (const [ox, oy, r] of [[-8, -5, 6], [7, 8, 4.5], [10, -10, 3.5], [-13, 9, 3]]) {
    ctx.beginPath();
    ctx.arc(mx + ox, my + oy, r, 0, Math.PI * 2);
    ctx.fill();
  }

  drawAurora(ctx, G, W, H);
}

function drawAurora(ctx, G, W, H) {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const bands = [
    { base: 0.07, amp: 26, hue: '64, 255, 170', alpha: 0.13, speed: 0.16, depth: 72 },
    { base: 0.12, amp: 34, hue: '64, 220, 255', alpha: 0.09, speed: 0.11, depth: 92 },
    { base: 0.03, amp: 18, hue: '176, 110, 255', alpha: 0.07, speed: 0.08, depth: 58 },
  ];
  for (const band of bands) {
    const grad = ctx.createLinearGradient(0, H * band.base - 30, 0, H * band.base + band.depth);
    grad.addColorStop(0, `rgba(${band.hue}, 0)`);
    grad.addColorStop(0.25, `rgba(${band.hue}, ${band.alpha})`);
    grad.addColorStop(1, `rgba(${band.hue}, 0)`);
    ctx.fillStyle = grad;
    ctx.beginPath();
    const steps = 42;
    for (let i = 0; i <= steps; i++) {
      const x = (i / steps) * (W + 160) - 80;
      const wave =
        Math.sin(i * 0.42 + G.t * band.speed * 4 + G.cam.z * 0.0004) * band.amp +
        Math.sin(i * 0.13 - G.t * band.speed * 2.2) * band.amp * 0.7;
      const y = H * band.base + wave;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    for (let i = steps; i >= 0; i--) {
      const x = (i / steps) * (W + 160) - 80;
      const wave =
        Math.sin(i * 0.42 + G.t * band.speed * 4 + G.cam.z * 0.0004) * band.amp +
        Math.sin(i * 0.13 - G.t * band.speed * 2.2) * band.amp * 0.7;
      const rays = 26 * Math.sin(i * 2.6 + G.t * 0.7);
      ctx.lineTo(x, H * band.base + wave + band.depth + rays);
    }
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

function drawFarRidges(ctx, G, W, H) {
  const horizonY = H * 0.315 + G.plane.pitch * H * 0.055;
  const layers = [
    { noise: ridgeFar, amp: H * 0.16, base: horizonY + H * 0.035, color: '#22395e', par: 0.0016 },
    { noise: ridgeNear, amp: H * 0.11, base: horizonY + H * 0.075, color: '#1a2f4e', par: 0.0032 },
  ];
  for (const layer of layers) {
    ctx.fillStyle = layer.color;
    ctx.beginPath();
    ctx.moveTo(-80, H);
    for (let x = -80; x <= W + 80; x += 26) {
      const n = layer.noise(x * 0.004 + G.cam.z * layer.par + G.cam.x * 0.0012);
      const peak = Math.pow(n, 1.6) * layer.amp;
      // Keep a notch open where the fjord runs to the horizon.
      const notch = Math.exp(-Math.pow((x - W / 2) / (W * 0.17), 2));
      ctx.lineTo(x, layer.base - peak * (1 - notch * 0.82));
    }
    ctx.lineTo(W + 80, H);
    ctx.closePath();
    ctx.fill();
  }
}

function terrainColor(x, z, h, slope) {
  const d = Math.abs(x - valleyCenter(z));
  if (d < 72 && h < 1.5) {
    // Water: deep teal with a moon-glitter lane and slow wave bands.
    const glitter = Math.max(0, Math.sin(x * 0.9 + z * 0.35)) ** 8;
    const wave = 5 * Math.sin(z * 0.05 + x * 0.08);
    return [
      10 + glitter * 70 + wave,
      42 + glitter * 90 + wave,
      70 + glitter * 100,
    ];
  }
  const shade = clamp(1 + slope * 1.15, 0.42, 1.28);
  let rgb;
  if (h < 9) rgb = [118, 142, 172];                    // snowy beach
  else if (h < 58) {
    const pine = ridgeNear(x * 0.006 + z * 0.0042);
    rgb = pine > 0.42 ? [22, 52, 44] : [104, 132, 162]; // pine forest / snow
  } else if (h < 118) rgb = [62, 80, 104];             // rock and scree
  else rgb = [158, 182, 212];                          // high snowfield
  return [rgb[0] * shade, rgb[1] * shade, rgb[2] * shade];
}

function drawTerrain(ctx, G, W, H, project) {
  const view = 1500;
  // Rows crowd near the camera and stretch to the horizon.
  const rows = [];
  let dz = 18;
  while (dz < view) {
    rows.push(dz);
    dz *= 1.125;
  }
  rows.push(view);
  const colStep = 34;
  const x0 = Math.floor((G.cam.x - 612) / colStep) * colStep;
  const cols = [];
  for (let x = x0; x <= G.cam.x + 612; x += colStep) cols.push(x);

  // Pre-project the grid once; quads share corners.
  const grid = rows.map((rowDz) => {
    const z = G.cam.z + rowDz;
    return cols.map((x) => {
      const h = terrainHeight(x, z);
      return { p: project(x, h, z), h, x, z };
    });
  });

  for (let r = grid.length - 2; r >= 0; r--) {
    const far = grid[r + 1];
    const near = grid[r];
    for (let c = 0; c < cols.length - 1; c++) {
      const a = near[c];
      const b = near[c + 1];
      const d = far[c + 1];
      const e = far[c];
      if (!a.p || !b.p || !d.p || !e.p) continue;
      if (b.p.x < -90 || a.p.x > W + 90) continue;
      const cx = (a.x + b.x) / 2;
      const cz = (a.z + e.z) / 2;
      const ch = (a.h + b.h + d.h + e.h) / 4;
      const slope = (b.h - a.h) / colStep;
      ctx.fillStyle = fogged(terrainColor(cx, cz, ch, slope), rows[r], view);
      ctx.beginPath();
      ctx.moveTo(a.p.x, a.p.y + 1);
      ctx.lineTo(b.p.x, b.p.y + 1);
      ctx.lineTo(d.p.x, d.p.y);
      ctx.lineTo(e.p.x, e.p.y);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = ctx.fillStyle;
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  }
}

function drawObjects(ctx, G, W, H, project) {
  const world = G.world;
  const items = [];
  const push = (z, fn) => {
    const dz = z - G.cam.z;
    if (dz > 16 && dz < 1500) items.push({ dz, fn });
  };

  for (const tree of world.trees) push(tree.z, () => drawTree(ctx, tree, project, G));
  for (const village of world.villages) {
    for (const house of village.houses) push(house.z, () => drawHouse(ctx, house, project));
  }
  push(world.lighthouse.z, () => drawLighthouse(ctx, world.lighthouse, project, G));
  push(world.runway.z0 + 200, () => drawRunway(ctx, world.runway, project, G));
  for (const berg of world.icebergs) push(berg.z, () => drawIceberg(ctx, berg, project));
  for (const dock of world.docks) push(dock.z, () => drawDock(ctx, dock, project, G));
  for (const thermal of world.thermals) push(thermal.z, () => drawThermal(ctx, thermal, project, G));
  for (const dust of world.stardust) {
    if (!dust.taken) push(dust.z, () => drawStardust(ctx, dust, project, G));
  }
  for (const ring of world.rings) push(ring.z, () => drawRing(ctx, ring, project, G));
  for (const storm of world.storms) push(storm.z, () => drawStorm(ctx, storm, project, G));

  items.sort((a, b) => b.dz - a.dz);
  for (const item of items) item.fn();
}

function groundCircle(ctx, x, y, z, radius, project, stroke, fill) {
  const pts = [];
  for (let i = 0; i <= 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    const p = project(x + Math.cos(a) * radius, y, z + Math.sin(a) * radius);
    if (!p) return;
    pts.push(p);
  }
  ctx.beginPath();
  pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
  ctx.closePath();
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 2.5;
    ctx.stroke();
  }
}

function lightPillar(ctx, x, y, z, project, color, t) {
  const base = project(x, y, z);
  const top = project(x, y + 150, z);
  if (!base || !top) return;
  const w = Math.max(3, 9 * base.scale);
  const grad = ctx.createLinearGradient(0, top.y, 0, base.y);
  grad.addColorStop(0, 'rgba(255,255,255,0)');
  grad.addColorStop(1, color);
  ctx.fillStyle = grad;
  ctx.globalAlpha = 0.34 + 0.14 * Math.sin(t * 3.2);
  ctx.fillRect(base.x - w / 2, top.y, w, base.y - top.y);
  ctx.globalAlpha = 1;
}

function drawRing(ctx, ring, project, G) {
  const p = project(ring.x, ring.y, ring.z);
  if (!p) return;
  const r = ring.r * p.scale;
  if (r < 2) return;
  const isNext = G.nextRing === ring;
  if (ring.taken) {
    ctx.strokeStyle = 'rgba(110, 255, 170, 0.4)';
    ctx.lineWidth = Math.max(1.5, r * 0.07);
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
    ctx.stroke();
    return;
  }
  if (ring.missed) {
    ctx.strokeStyle = 'rgba(150, 160, 180, 0.35)';
    ctx.lineWidth = Math.max(1.5, r * 0.06);
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
    ctx.stroke();
    return;
  }
  // Halo, then the gold torus with a bright inner rim.
  const halo = ctx.createRadialGradient(p.x, p.y, r * 0.7, p.x, p.y, r * 1.55);
  halo.addColorStop(0, 'rgba(255, 196, 64, 0.28)');
  halo.addColorStop(1, 'rgba(255, 196, 64, 0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(p.x, p.y, r * 1.55, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255, 214, 110, 0.10)';
  ctx.beginPath();
  ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
  ctx.fill();
  const pulse = isNext ? 1 + 0.05 * Math.sin(G.t * 5) : 1;
  ctx.strokeStyle = '#c98f1d';
  ctx.lineWidth = Math.max(2, r * 0.16 * pulse);
  ctx.beginPath();
  ctx.arc(p.x, p.y, r * pulse, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = '#ffd76e';
  ctx.lineWidth = Math.max(1.2, r * 0.08 * pulse);
  ctx.beginPath();
  ctx.arc(p.x, p.y, r * pulse, 0, Math.PI * 2);
  ctx.stroke();
  // Sparkles travelling around the rim.
  for (let i = 0; i < 6; i++) {
    const a = G.t * 1.6 + (i / 6) * Math.PI * 2;
    const sx = p.x + Math.cos(a) * r;
    const sy = p.y + Math.sin(a) * r;
    ctx.fillStyle = 'rgba(255, 240, 190, 0.95)';
    ctx.beginPath();
    ctx.arc(sx, sy, Math.max(1.2, r * 0.045), 0, Math.PI * 2);
    ctx.fill();
  }
  if (isNext && p.dz > 60) {
    lightPillar(ctx, ring.x, ring.y - ring.r, ring.z, project, 'rgba(255, 205, 80, 0.8)', G.t);
  }
}

function drawDock(ctx, dock, project, G) {
  const isNext = G.nextDock === dock && !dock.delivered;
  const base = project(dock.x, dock.y, dock.z);
  if (!base) return;
  const s = base.scale;
  // Target circle on the shore, green once delivered.
  groundCircle(
    ctx, dock.x, dock.y + 0.6, dock.z, 30, project,
    dock.delivered ? 'rgba(110,255,170,0.85)' : 'rgba(255, 170, 60, 0.95)',
    dock.delivered ? 'rgba(110,255,170,0.13)' : 'rgba(255, 170, 60, 0.14)',
  );
  groundCircle(ctx, dock.x, dock.y + 0.6, dock.z, 12, project,
    dock.delivered ? 'rgba(110,255,170,0.7)' : 'rgba(255, 200, 100, 0.8)', null);
  if (isNext) lightPillar(ctx, dock.x, dock.y, dock.z, project, 'rgba(255, 170, 60, 0.85)', G.t);

  // Pier reaching into the water toward the channel.
  const pierEnd = project(dock.x - dock.side * 34, 1.2, dock.z);
  if (pierEnd) {
    ctx.strokeStyle = '#4c3a28';
    ctx.lineWidth = Math.max(2, 5 * s);
    ctx.beginPath();
    ctx.moveTo(base.x, base.y);
    ctx.lineTo(pierEnd.x, pierEnd.y);
    ctx.stroke();
  }
  // Post hut with a warm window and a parcel stack.
  const w = 15 * s;
  const h = 11 * s;
  if (w > 3) {
    ctx.fillStyle = '#7a4636';
    ctx.fillRect(base.x - w / 2, base.y - h, w, h);
    ctx.fillStyle = '#3d2c22';
    ctx.beginPath();
    ctx.moveTo(base.x - w * 0.62, base.y - h);
    ctx.lineTo(base.x, base.y - h * 1.55);
    ctx.lineTo(base.x + w * 0.62, base.y - h);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 214, 130, 0.95)';
    ctx.fillRect(base.x - w * 0.16, base.y - h * 0.72, w * 0.32, h * 0.4);
    ctx.fillStyle = '#c9a86a';
    ctx.fillRect(base.x + w * 0.55, base.y - h * 0.34, w * 0.4, h * 0.34);
    ctx.fillRect(base.x + w * 0.62, base.y - h * 0.62, w * 0.3, h * 0.28);
  }
  // Lamp posts flanking the drop circle.
  for (const off of [-24, 24]) {
    const lamp = project(dock.x + off, dock.y + 13, dock.z);
    const foot = project(dock.x + off, dock.y, dock.z);
    if (!lamp || !foot) continue;
    ctx.strokeStyle = '#2c3442';
    ctx.lineWidth = Math.max(1, 1.6 * s);
    ctx.beginPath();
    ctx.moveTo(foot.x, foot.y);
    ctx.lineTo(lamp.x, lamp.y);
    ctx.stroke();
    ctx.save();
    ctx.fillStyle = dock.delivered ? '#7dffb0' : '#ffc46b';
    ctx.shadowColor = ctx.fillStyle;
    ctx.shadowBlur = 16;
    ctx.beginPath();
    ctx.arc(lamp.x, lamp.y, Math.max(2, 3.2 * s), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  if (base.dz < 620 && w > 6) {
    ctx.fillStyle = 'rgba(255, 226, 170, 0.95)';
    ctx.font = `600 ${Math.max(11, 13 * s)}px Georgia, serif`;
    ctx.textAlign = 'center';
    ctx.fillText(dock.delivered ? `${dock.name} ✓` : dock.name, base.x, base.y - h * 1.9 - 8);
  }
}

function drawIceberg(ctx, berg, project) {
  const base = project(berg.x, 0, berg.z);
  if (!base) return;
  const s = base.scale;
  const w = berg.w * s;
  const h = berg.h * s;
  if (w < 3) return;
  const jag = (n) => Math.sin(berg.seed * 7 + n * 2.39) * 0.16;
  // Reflection smudge on the water.
  ctx.fillStyle = 'rgba(170, 210, 240, 0.16)';
  ctx.beginPath();
  ctx.ellipse(base.x, base.y + h * 0.1, w * 1.05, h * 0.16, 0, 0, Math.PI * 2);
  ctx.fill();
  const facets = [
    { pts: [[-1, 0], [-0.55, -0.62 + jag(1)], [-0.1, -1], [0.05, 0]], color: '#cfe6f7' },
    { pts: [[0.05, 0], [-0.1, -1], [0.42, -0.78 + jag(2)], [0.7, -0.3], [0.62, 0]], color: '#a9cde9' },
    { pts: [[-1, 0], [0.05, 0], [0.62, 0], [1, 0.04]], color: '#8fb8d9' },
    { pts: [[-0.55, -0.62 + jag(1)], [-0.28, -0.4], [-0.1, -1]], color: '#eef7ff' },
  ];
  for (const facet of facets) {
    ctx.fillStyle = facet.color;
    ctx.beginPath();
    facet.pts.forEach(([fx, fy], i) => {
      const x = base.x + fx * w;
      const y = base.y + fy * h;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.closePath();
    ctx.fill();
  }
}

function drawStorm(ctx, storm, project, G) {
  const p = project(storm.x, storm.y, storm.z);
  if (!p) return;
  const r = storm.r * p.scale;
  if (r < 4) return;
  // Rain veil under the cell.
  const rainGrad = ctx.createLinearGradient(0, p.y, 0, p.y + r * 2.6);
  rainGrad.addColorStop(0, 'rgba(120, 150, 190, 0.20)');
  rainGrad.addColorStop(1, 'rgba(120, 150, 190, 0)');
  ctx.fillStyle = rainGrad;
  ctx.fillRect(p.x - r * 0.85, p.y + r * 0.3, r * 1.7, r * 2.4);
  ctx.strokeStyle = 'rgba(170, 200, 235, 0.35)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let i = 0; i < 14; i++) {
    const rx = p.x - r * 0.8 + ((i * 37 + Math.floor(G.t * 90)) % 100) / 100 * r * 1.6;
    const ry = p.y + r * 0.5 + ((i * 53 + Math.floor(G.t * 260)) % 100) / 100 * r * 1.9;
    ctx.moveTo(rx, ry);
    ctx.lineTo(rx - r * 0.06, ry + r * 0.22);
  }
  ctx.stroke();
  // Bruised cloud mass.
  const blobs = [
    [0, 0, 1], [-0.62, 0.14, 0.72], [0.62, 0.12, 0.76],
    [-0.3, -0.3, 0.66], [0.34, -0.32, 0.7], [0, 0.3, 0.8],
  ];
  for (const [ox, oy, orr] of blobs) {
    const bx = p.x + ox * r;
    const by = p.y + oy * r * 0.62;
    const grad = ctx.createRadialGradient(bx, by - r * 0.2, r * 0.1, bx, by, r * orr);
    grad.addColorStop(0, 'rgba(74, 86, 110, 0.92)');
    grad.addColorStop(0.7, 'rgba(44, 54, 76, 0.9)');
    grad.addColorStop(1, 'rgba(34, 42, 62, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(bx, by, r * orr, 0, Math.PI * 2);
    ctx.fill();
  }
  // Lightning flicker on a per-cell rhythm.
  const phase = (G.t * 0.45 + storm.flash) % 1;
  if (phase < 0.06 || (phase > 0.1 && phase < 0.14)) {
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 244, 180, 0.95)';
    ctx.shadowColor = '#ffe98a';
    ctx.shadowBlur = 18;
    ctx.lineWidth = Math.max(1.6, r * 0.045);
    ctx.beginPath();
    let lx = p.x + r * 0.15;
    let ly = p.y + r * 0.35;
    ctx.moveTo(lx, ly);
    for (let i = 0; i < 4; i++) {
      lx += Math.sin(storm.seed + i * 2.1) * r * 0.22;
      ly += r * 0.42;
      ctx.lineTo(lx, ly);
    }
    ctx.stroke();
    ctx.restore();
  }
}

function drawThermal(ctx, thermal, project, G) {
  const base = project(thermal.x, terrainHeight(thermal.x, thermal.z), thermal.z);
  if (!base) return;
  const s = base.scale;
  groundCircle(ctx, thermal.x, terrainHeight(thermal.x, thermal.z) + 0.6, thermal.z,
    thermal.r, project, 'rgba(120, 255, 210, 0.4)', 'rgba(120, 255, 210, 0.06)');
  // Rising spiral rings.
  for (let i = 0; i < 5; i++) {
    const p = ((G.t * 0.22 + i / 5) % 1);
    const y = 14 + p * 150;
    const ringP = project(thermal.x, y, thermal.z);
    if (!ringP) continue;
    const rr = thermal.r * (0.45 + p * 0.5) * ringP.scale;
    ctx.strokeStyle = `rgba(140, 255, 220, ${0.32 * (1 - p)})`;
    ctx.lineWidth = Math.max(1.2, 2.4 * s);
    ctx.beginPath();
    ctx.ellipse(ringP.x, ringP.y, rr, rr * 0.3, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  // A few leaves of light spiralling up.
  for (let i = 0; i < 8; i++) {
    const p = ((G.t * 0.3 + i / 8) % 1);
    const a = G.t * 2.4 + i * 2.4;
    const px = thermal.x + Math.cos(a) * thermal.r * 0.55;
    const pz = thermal.z + Math.sin(a) * thermal.r * 0.55;
    const dot = project(px, 10 + p * 160, pz);
    if (!dot) continue;
    ctx.fillStyle = `rgba(190, 255, 235, ${0.85 * (1 - p)})`;
    ctx.beginPath();
    ctx.arc(dot.x, dot.y, Math.max(1.4, 2.6 * dot.scale), 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawStardust(ctx, dust, project, G) {
  const bob = Math.sin(G.t * 2.2 + dust.seed) * 3;
  const p = project(dust.x, dust.y + bob, dust.z);
  if (!p) return;
  const r = Math.max(2.2, 5.5 * p.scale);
  const glow = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r * 3.4);
  glow.addColorStop(0, 'rgba(170, 240, 255, 0.85)');
  glow.addColorStop(0.4, 'rgba(120, 210, 255, 0.3)');
  glow.addColorStop(1, 'rgba(120, 210, 255, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(p.x, p.y, r * 3.4, 0, Math.PI * 2);
  ctx.fill();
  // Four-point star.
  ctx.fillStyle = '#eafcff';
  ctx.beginPath();
  const spikes = 4;
  for (let i = 0; i < spikes * 2; i++) {
    const a = (i / (spikes * 2)) * Math.PI * 2 + G.t * 1.4 + dust.seed;
    const rr = i % 2 === 0 ? r * 1.7 : r * 0.5;
    const x = p.x + Math.cos(a) * rr;
    const y = p.y + Math.sin(a) * rr;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fill();
}

function drawHouse(ctx, house, project) {
  const base = project(house.x, house.y, house.z);
  if (!base) return;
  const s = base.scale;
  const w = house.w * s;
  const h = house.h * s;
  if (w < 2.5) return;
  ctx.fillStyle = house.hue;
  ctx.fillRect(base.x - w / 2, base.y - h, w, h);
  ctx.fillStyle = '#2e2a33';
  ctx.beginPath();
  ctx.moveTo(base.x - w * 0.6, base.y - h);
  ctx.lineTo(base.x, base.y - h * 1.6);
  ctx.lineTo(base.x + w * 0.6, base.y - h);
  ctx.closePath();
  ctx.fill();
  // Snow cap on the roof.
  ctx.strokeStyle = 'rgba(235, 243, 252, 0.9)';
  ctx.lineWidth = Math.max(1, 1.8 * s);
  ctx.beginPath();
  ctx.moveTo(base.x - w * 0.6, base.y - h);
  ctx.lineTo(base.x, base.y - h * 1.6);
  ctx.lineTo(base.x + w * 0.6, base.y - h);
  ctx.stroke();
  ctx.fillStyle = `rgba(255, 205, 110, ${house.lit})`;
  ctx.fillRect(base.x - w * 0.28, base.y - h * 0.68, w * 0.2, h * 0.3);
  ctx.fillRect(base.x + w * 0.1, base.y - h * 0.68, w * 0.2, h * 0.3);
}

function drawLighthouse(ctx, lh, project, G) {
  const base = project(lh.x, lh.y, lh.z);
  if (!base) return;
  const s = base.scale;
  const h = 44 * s;
  const w = 9 * s;
  if (w < 2) return;
  // Rotating beam first, so the tower stands in front of it.
  const lampY = base.y - h;
  const beamAngle = G.t * 0.55;
  for (const dir of [1, -1]) {
    const bx = base.x + Math.cos(beamAngle) * dir * 340 * s;
    const by = lampY + Math.sin(beamAngle) * dir * 60 * s;
    const grad = ctx.createLinearGradient(base.x, lampY, bx, by);
    grad.addColorStop(0, 'rgba(255, 240, 190, 0.4)');
    grad.addColorStop(1, 'rgba(255, 240, 190, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(base.x, lampY);
    ctx.lineTo(bx, by - 26 * s);
    ctx.lineTo(bx, by + 26 * s);
    ctx.closePath();
    ctx.fill();
  }
  // Red and white bands.
  for (let i = 0; i < 5; i++) {
    const y0 = base.y - (h * i) / 5;
    const y1 = base.y - (h * (i + 1)) / 5;
    const w0 = w * (1 - i * 0.09);
    const w1 = w * (1 - (i + 1) * 0.09);
    ctx.fillStyle = i % 2 === 0 ? '#c23b2e' : '#eef2f6';
    ctx.beginPath();
    ctx.moveTo(base.x - w0 / 2, y0);
    ctx.lineTo(base.x + w0 / 2, y0);
    ctx.lineTo(base.x + w1 / 2, y1);
    ctx.lineTo(base.x - w1 / 2, y1);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = '#26303e';
  ctx.fillRect(base.x - w * 0.42, lampY - 7 * s, w * 0.84, 7 * s);
  ctx.save();
  ctx.fillStyle = '#fff3c4';
  ctx.shadowColor = '#ffe98a';
  ctx.shadowBlur = 22;
  ctx.beginPath();
  ctx.arc(base.x, lampY - 3.5 * s, Math.max(2, 3.4 * s), 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawRunway(ctx, runway, project, G) {
  const { x, z0, z1, y, width } = runway;
  const segments = 16;
  for (let i = segments - 1; i >= 0; i--) {
    const za = z0 + ((z1 - z0) * i) / segments;
    const zb = z0 + ((z1 - z0) * (i + 1)) / segments;
    const corners = [
      project(x - width / 2, y + 0.4, za),
      project(x + width / 2, y + 0.4, za),
      project(x + width / 2, y + 0.4, zb),
      project(x - width / 2, y + 0.4, zb),
    ];
    if (corners.some((c) => !c)) continue;
    ctx.fillStyle = i % 2 === 0 ? '#333c4a' : '#39434f';
    ctx.beginPath();
    corners.forEach((c, j) => (j === 0 ? ctx.moveTo(c.x, c.y) : ctx.lineTo(c.x, c.y)));
    ctx.closePath();
    ctx.fill();
    // Centreline dash.
    if (i % 2 === 0) {
      const ca = project(x, y + 0.5, za + 8);
      const cb = project(x, y + 0.5, zb - 8);
      if (ca && cb) {
        ctx.strokeStyle = 'rgba(240, 246, 252, 0.9)';
        ctx.lineWidth = Math.max(1, 1.1 * ca.scale);
        ctx.beginPath();
        ctx.moveTo(ca.x, ca.y);
        ctx.lineTo(cb.x, cb.y);
        ctx.stroke();
      }
    }
  }
  // Threshold bars at the near end.
  for (let i = -3; i <= 3; i++) {
    if (i === 0) continue;
    const a = project(x + i * 3.6 - 1.1, y + 0.5, z0 + 6);
    const b = project(x + i * 3.6 + 1.1, y + 0.5, z0 + 6);
    const c = project(x + i * 3.6 + 1.1, y + 0.5, z0 + 30);
    const d = project(x + i * 3.6 - 1.1, y + 0.5, z0 + 30);
    if (!a || !b || !c || !d) continue;
    ctx.fillStyle = 'rgba(245, 249, 253, 0.95)';
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.lineTo(c.x, c.y);
    ctx.lineTo(d.x, d.y);
    ctx.closePath();
    ctx.fill();
  }
  // Edge lights and approach lights, sequenced like a real strip.
  for (let z = z0 - 160; z <= z1; z += 40) {
    for (const side of [-1, 1]) {
      const p = project(x + side * (width / 2 + 3), y + 1.6, z);
      if (!p) continue;
      const chase = z < z0 && Math.floor(G.t * 6 - (z0 - z) / 40) % 4 === 0;
      ctx.save();
      ctx.fillStyle = z < z0 ? '#ffffff' : '#ffd76e';
      ctx.shadowColor = ctx.fillStyle;
      ctx.shadowBlur = chase ? 14 : 7;
      ctx.beginPath();
      ctx.arc(p.x, p.y, clamp(1.5 * p.scale, 1.3, 4.2), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }
  // A windsock and a small terminal hut beside the strip.
  const sockBase = project(x + width / 2 + 26, y, z0 + 90);
  if (sockBase) {
    const s = sockBase.scale;
    ctx.strokeStyle = '#cfd9e6';
    ctx.lineWidth = Math.max(1, 1.6 * s);
    ctx.beginPath();
    ctx.moveTo(sockBase.x, sockBase.y);
    ctx.lineTo(sockBase.x, sockBase.y - 15 * s);
    ctx.stroke();
    const flutter = Math.sin(G.t * 6) * 2 * s;
    ctx.fillStyle = '#e8722a';
    ctx.beginPath();
    ctx.moveTo(sockBase.x, sockBase.y - 15 * s);
    ctx.lineTo(sockBase.x + 13 * s, sockBase.y - 13.4 * s + flutter);
    ctx.lineTo(sockBase.x, sockBase.y - 11.4 * s);
    ctx.closePath();
    ctx.fill();
  }
  if (G.landingArmed) {
    lightPillar(ctx, x, y, z0 + 40, project, 'rgba(120, 255, 190, 0.8)', G.t);
  }
}

function drawTree(ctx, tree, project, G) {
  const p = project(tree.x, tree.y, tree.z);
  if (!p || p.dz > 640) return;
  const h = 13 * tree.s * p.scale;
  const w = 5.2 * tree.s * p.scale;
  if (h < 2.5) return;
  ctx.fillStyle = '#17382e';
  ctx.beginPath();
  ctx.moveTo(p.x - w, p.y);
  ctx.lineTo(p.x, p.y - h);
  ctx.lineTo(p.x + w, p.y);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(226, 238, 250, 0.85)';
  ctx.beginPath();
  ctx.moveTo(p.x - w * 0.34, p.y - h * 0.66);
  ctx.lineTo(p.x, p.y - h);
  ctx.lineTo(p.x + w * 0.34, p.y - h * 0.66);
  ctx.closePath();
  ctx.fill();
}

function drawDropMarker(ctx, G, project) {
  if (!G.dropMarker || G.phase !== 'flying') return;
  const m = G.dropMarker;
  // Dotted fall line from the plane to the predicted touchdown.
  const from = project(G.plane.x, G.plane.y - 4, G.plane.z);
  const to = project(m.x, m.y + 1, m.z);
  if (from && to) {
    ctx.save();
    ctx.strokeStyle = m.onTarget ? 'rgba(125, 255, 176, 0.85)' : 'rgba(255, 210, 120, 0.6)';
    ctx.lineWidth = 2;
    ctx.setLineDash([3, 9]);
    ctx.lineDashOffset = -G.t * 46;
    ctx.beginPath();
    ctx.moveTo(from.x, from.y);
    ctx.quadraticCurveTo(
      (from.x + to.x) / 2,
      Math.min(from.y, to.y) - 26,
      to.x, to.y,
    );
    ctx.stroke();
    ctx.restore();
  }
  groundCircle(ctx, m.x, m.y + 0.8, m.z, 9, project,
    m.onTarget ? 'rgba(125,255,176,0.95)' : 'rgba(255,210,120,0.8)', null);
  const c = project(m.x, m.y + 1, m.z);
  if (c) {
    ctx.strokeStyle = m.onTarget ? '#7dffb0' : '#ffd278';
    ctx.lineWidth = 2.2;
    const r = Math.max(5, 7 * c.scale);
    ctx.beginPath();
    ctx.moveTo(c.x - r, c.y);
    ctx.lineTo(c.x + r, c.y);
    ctx.moveTo(c.x, c.y - r * 0.45);
    ctx.lineTo(c.x, c.y + r * 0.45);
    ctx.stroke();
  }
}

function drawParcels(ctx, G, project) {
  for (const parcel of G.parcels) {
    const p = project(parcel.x, parcel.y, parcel.z);
    if (!p) continue;
    const s = Math.max(0.12, p.scale * 0.32);
    // Little red-and-cream parachute.
    ctx.fillStyle = '#c23b2e';
    ctx.beginPath();
    ctx.arc(p.x, p.y - 13 * s, 11 * s, Math.PI, 0);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#f3e5c8';
    ctx.beginPath();
    ctx.arc(p.x, p.y - 13 * s, 6 * s, Math.PI, 0);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(240, 240, 240, 0.8)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(p.x - 10 * s, p.y - 13 * s);
    ctx.lineTo(p.x, p.y - 2 * s);
    ctx.moveTo(p.x + 10 * s, p.y - 13 * s);
    ctx.lineTo(p.x, p.y - 2 * s);
    ctx.stroke();
    // The parcel itself, string cross on top.
    ctx.fillStyle = '#c9a86a';
    ctx.fillRect(p.x - 5 * s, p.y - 2 * s, 10 * s, 8 * s);
    ctx.strokeStyle = '#8a6c3a';
    ctx.lineWidth = 1.2;
    ctx.strokeRect(p.x - 5 * s, p.y - 2 * s, 10 * s, 8 * s);
    ctx.beginPath();
    ctx.moveTo(p.x, p.y - 2 * s);
    ctx.lineTo(p.x, p.y + 6 * s);
    ctx.stroke();
  }
}

function drawParticles(ctx, G, project) {
  for (const particle of G.particles) {
    const p = project(particle.x, particle.y, particle.z);
    if (!p) continue;
    const a = clamp(particle.life / particle.maxLife, 0, 1);
    ctx.fillStyle = particle.color.replace('A', String(a * (particle.alpha ?? 1)));
    ctx.beginPath();
    ctx.arc(p.x, p.y, Math.max(0.8, particle.size * p.scale * (1.6 - a * 0.6)), 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawSnowfall(ctx, G, W, H) {
  ctx.fillStyle = 'rgba(240, 248, 255, 0.75)';
  const count = 90;
  for (let i = 0; i < count; i++) {
    const seed = i * 137.5;
    const speed = 26 + (i % 7) * 9 + G.plane.speed * 0.55;
    const x = ((seed * 7.3 - G.cam.x * 1.4 - G.t * (14 + (i % 5) * 6)) % (W + 60) + W + 60) % (W + 60) - 30;
    const y = ((seed * 3.1 + G.t * speed) % (H + 40) + H + 40) % (H + 40) - 20;
    const r = 0.9 + (i % 4) * 0.55;
    ctx.globalAlpha = 0.25 + (i % 5) * 0.13;
    ctx.beginPath();
    ctx.arc(x + Math.sin(G.t * 2 + i) * 7, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}
