// Aurora Post — main loop and game state.
// Fly the night mail over a fjord: thread gold rings for combo and spare
// parcels, drop parcels onto lit docks with a predicted-landing marker,
// dodge icebergs and storm cells, ride thermals, scoop stardust for fuel,
// then land on the strip. Three routes of rising difficulty.

import { TUNING, ROUTES, gradeFor } from './config.js';
import { buildRoute, terrainHeight, valleyCenter } from './world.js';
import { renderScene, makeProjector } from './render.js';
import { drawHud, drawScreen } from './hud.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { clamp, lerp } from './random.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
const audio = createAudio();

const params = new URLSearchParams(location.search);
const shotMode = params.get('shot');
const seed = Number(params.get('seed') || 7) || 7;

const G = {
  phase: 'title',
  t: 0,
  elapsed: 0,
  seed,
  selectedRoute: 0,
  route: ROUTES[0],
  world: null,
  plane: null,
  cam: { x: 0, y: 140, z: -48 },
  score: 0,
  combo: 0,
  bestCombo: 0,
  ringsGot: 0,
  deliveries: 0,
  parcelsLeft: 0,
  parcels: [],
  particles: [],
  message: null,
  objective: '',
  objectiveShort: '',
  objectivePoint: null,
  nextRing: null,
  nextDock: null,
  landingArmed: false,
  stalling: false,
  inStorm: false,
  terrainWarning: false,
  windNow: 0,
  shake: 0,
  propAngle: 0,
  dropMarker: null,
  buttons: [],
  hover: null,
  usingTouch: false,
  muted: false,
  resultLine: '',
  grade: null,
  landingNote: '',
  helpReturn: 'title',
  dropCooldown: 0,
  hurtCooldown: 0,
  stallBeepAt: 0,
  thunderAt: 0,
  thermalInside: false,
  touchBrake: false,
  finished: false,
};

function freshPlane(route) {
  return {
    x: valleyCenter(0), y: 128, z: 0,
    vy: 0, lateralVel: 0, speed: TUNING.cruiseSpeed,
    throttle: 0.62, bank: 0, pitch: 0, accel: 0,
    fuel: route.fuel, hull: TUNING.hullCapacity,
  };
}

function setupRoute(index, keepScore = false) {
  G.route = ROUTES[index];
  G.selectedRoute = index;
  G.world = buildRoute(G.route, G.seed);
  G.plane = freshPlane(G.route);
  G.cam = { x: G.plane.x, y: G.plane.y + 10, z: G.plane.z - 48 };
  if (!keepScore) G.score = 0;
  G.combo = 0;
  G.bestCombo = 0;
  G.ringsGot = 0;
  G.deliveries = 0;
  G.parcelsLeft = G.route.deliveries + 1;
  G.parcels = [];
  G.particles = [];
  G.elapsed = 0;
  G.landingArmed = false;
  G.finished = false;
  G.landingNote = '';
  G.grade = null;
  G.touchBrake = false;
  updateObjective();
}

function startRoute(index) {
  setupRoute(index);
  G.phase = 'flying';
  say(G.route.name, G.route.brief.length > 74 ? 'Thread rings · drop on lit docks · land on the strip' : G.route.brief, 3.4);
  audio.unlock();
  audio.click();
  announce(`${G.route.name}. ${G.objective}`);
}

function say(text, sub, seconds = 2.4) {
  G.message = { text, sub, until: G.t + seconds };
}

function announce(text) {
  if (statusEl) statusEl.textContent = text;
}

function burst(x, y, z, color, count, speed = 16, size = 3.2, life = 0.9) {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    const up = Math.random() * 0.9;
    G.particles.push({
      x, y, z,
      vx: Math.cos(a) * speed * Math.random(),
      vy: up * speed,
      vz: Math.sin(a) * speed * Math.random(),
      life: life * (0.5 + Math.random() * 0.7),
      maxLife: life,
      size: size * (0.6 + Math.random() * 0.9),
      color,
      alpha: 0.95,
    });
  }
}

// ---- Objectives -------------------------------------------------------

function updateObjective() {
  const world = G.world;
  G.nextRing = world.rings.find((r) => !r.taken && !r.missed && r.z > G.plane.z - 12) || null;
  const remaining = world.docks.filter((d) => !d.delivered);
  G.nextDock = remaining.find((d) => d.z > G.plane.z - 60) || remaining[0] || null;
  G.landingArmed = remaining.length === 0;
  if (!G.landingArmed) {
    const left = remaining.length;
    G.objective = `Deliver ${left} parcel${left === 1 ? '' : 's'} — next: ${G.nextDock.name}`;
    G.objectiveShort = 'DOCK';
  } else {
    G.objective = 'All mail delivered — land on the lit strip';
    G.objectiveShort = 'RUNWAY';
  }
}

function objectiveWorldPoint() {
  if (G.landingArmed) {
    const r = G.world.runway;
    return { x: r.x, y: r.y + 6, z: r.z0 + 90 };
  }
  if (G.nextDock) return { x: G.nextDock.x, y: G.nextDock.y + 16, z: G.nextDock.z };
  return null;
}

// ---- Parcels ----------------------------------------------------------

function predictDrop() {
  const p = G.plane;
  let { x, y, z } = p;
  let vx = p.lateralVel;
  let vy = p.vy - 2;
  let vz = p.speed * 0.92;
  const dt = 0.09;
  for (let t = 0; t < 14; t += dt) {
    const chute = t > 0.35;
    vy -= TUNING.gravity * dt * (chute ? 0.45 : 1);
    if (chute) vy = Math.max(vy, -19);
    vz *= 1 - (chute ? 0.45 : 0.12) * dt;
    vx += (G.windNow * 0.65 - vx) * 0.5 * dt;
    x += vx * dt;
    y += vy * dt;
    z += vz * dt;
    const ground = terrainHeight(x, z);
    if (y <= ground + 1) {
      const onTarget = G.world.docks.some(
        (d) => !d.delivered && Math.hypot(d.x - x, d.z - z) <= TUNING.dockRadius,
      );
      return { x, y: ground, z, onTarget };
    }
  }
  return { x, y: terrainHeight(x, z), z, onTarget: false };
}

function dropParcel() {
  if (G.phase !== 'flying' || G.parcelsLeft <= 0 || G.dropCooldown > 0) return;
  const p = G.plane;
  G.parcels.push({
    x: p.x, y: p.y - 5, z: p.z + 4,
    vx: p.lateralVel, vy: p.vy - 2, vz: p.speed * 0.92, age: 0,
  });
  G.parcelsLeft -= 1;
  G.dropCooldown = 0.7;
  audio.drop();
}

function updateParcels(dt) {
  for (const parcel of G.parcels) {
    parcel.age += dt;
    const chute = parcel.age > 0.35;
    parcel.vy -= TUNING.gravity * dt * (chute ? 0.45 : 1);
    if (chute) parcel.vy = Math.max(parcel.vy, -19);
    parcel.vz *= 1 - (chute ? 0.45 : 0.12) * dt;
    parcel.vx += (G.windNow * 0.65 - parcel.vx) * 0.5 * dt;
    parcel.x += parcel.vx * dt;
    parcel.y += parcel.vy * dt;
    parcel.z += parcel.vz * dt;
    const ground = terrainHeight(parcel.x, parcel.z);
    if (parcel.y > ground + 1) continue;
    parcel.landed = true;
    const dock = G.world.docks.find(
      (d) => !d.delivered && Math.hypot(d.x - parcel.x, d.z - parcel.z) <= TUNING.dockRadius,
    );
    if (dock) {
      dock.delivered = true;
      G.deliveries += 1;
      const accuracy = 1 - Math.hypot(dock.x - parcel.x, dock.z - parcel.z) / TUNING.dockRadius;
      const points = Math.round(600 + accuracy * 400);
      G.score += points;
      say(`DELIVERED — ${dock.name}`, `+${points} · ${G.route.deliveries - G.deliveries} to go`, 2.6);
      audio.delivered();
      burst(parcel.x, ground + 6, parcel.z, 'rgba(125, 255, 176, A)', 34, 20, 3.4, 1.1);
      announce(`Parcel delivered to ${dock.name}.`);
      updateObjective();
      if (G.landingArmed) say('ALL MAIL DELIVERED', 'Bring her home — land on the lit strip, slow and gentle', 3.4);
    } else {
      const inWater = ground < 1.5;
      say(inWater ? 'SPLASH — parcel lost' : 'Parcel lost in the snow',
        G.parcelsLeft > 0 ? `${G.parcelsLeft} left aboard — thread a ring for a spare` : 'No parcels left aboard', 2.6);
      if (inWater) audio.splash();
      else audio.hit();
      burst(parcel.x, ground + 4, parcel.z, 'rgba(200, 225, 250, A)', 22, 13, 3, 0.8);
      checkOutOfParcels();
    }
  }
  G.parcels = G.parcels.filter((parcel) => !parcel.landed);
}

function checkOutOfParcels() {
  if (G.finished || G.deliveries >= G.route.deliveries) return;
  const ringsLeft = G.world.rings.some((r) => !r.taken && !r.missed && r.z > G.plane.z);
  if (G.parcelsLeft <= 0 && G.parcels.length === 0 && !ringsLeft) {
    lose('Out of parcels with mail still undelivered. Thread rings to load spares.');
  }
}

// ---- Flight -----------------------------------------------------------

function updateFlight(dt, input) {
  const p = G.plane;
  const stick = input.stick();
  G.elapsed += dt;
  G.dropCooldown = Math.max(0, G.dropCooldown - dt);
  G.hurtCooldown = Math.max(0, G.hurtCooldown - dt);
  G.shake = Math.max(0, G.shake - dt * 1.8);

  // Controls.
  p.bank = lerp(p.bank, stick.roll * TUNING.maxBank, 1 - Math.exp(-TUNING.rollResponse * dt));
  p.pitch = lerp(p.pitch, stick.pitch * 0.62, 1 - Math.exp(-TUNING.pitchResponse * dt));
  if (input.throttleDelta !== 0) {
    p.throttle = clamp(p.throttle + input.throttleDelta * 0.55 * dt, 0, 1);
  }
  const braking = input.braking || G.touchBrake;
  const engineOn = p.fuel > 0;
  const thrust = engineOn ? p.throttle * TUNING.throttleAccel : 0;
  p.accel = thrust - TUNING.dragK * p.speed * p.speed - p.pitch * 10.5
    - (braking ? TUNING.brakeDrag : 0);
  p.speed = clamp(p.speed + p.accel * dt, 13, TUNING.maxSpeed + 12);

  // Wind: a steady crosswind plus slow gusts.
  G.windNow = G.route.wind * Math.sin(G.t * 0.21 + p.z * 0.00045)
    + G.route.wind * 0.55 * Math.sin(G.t * 0.83 + 1.7);

  // Lift, stall and thermals.
  G.stalling = p.speed < TUNING.minSpeed;
  let lift = 0;
  let inThermal = false;
  for (const thermal of G.world.thermals) {
    if (Math.hypot(thermal.x - p.x, thermal.z - p.z) < thermal.r && p.y < 215) {
      lift = Math.max(lift, thermal.strength);
      inThermal = true;
    }
  }
  if (inThermal && !G.thermalInside) {
    say('THERMAL LIFT', 'Free altitude — ease the throttle back', 1.8);
    audio.thermal();
  }
  G.thermalInside = inThermal;
  const speedFactor = clamp(p.speed / TUNING.cruiseSpeed, 0.35, 1.25);
  let vyTarget = p.pitch * TUNING.climbRate * speedFactor + lift;
  if (G.stalling) {
    vyTarget = Math.min(vyTarget, -13);
    if (G.t > G.stallBeepAt) {
      audio.stall();
      G.stallBeepAt = G.t + 0.55;
    }
  }
  p.vy = lerp(p.vy, vyTarget, 1 - Math.exp(-2.1 * dt));

  p.lateralVel = Math.sin(p.bank) * TUNING.lateralFromBank * speedFactor + G.windNow;
  const prevZ = p.z;
  p.x += p.lateralVel * dt;
  p.y += p.vy * dt;
  p.z += p.speed * dt;
  p.y = Math.min(p.y, TUNING.ceilingY);
  // Soft corridor walls: the fjord shoulders push you back to the lane.
  const offset = p.x - valleyCenter(p.z);
  if (Math.abs(offset) > TUNING.corridorHalfWidth) {
    p.x = valleyCenter(p.z) + Math.sign(offset) * TUNING.corridorHalfWidth;
  }

  // Fuel.
  if (engineOn) {
    p.fuel = Math.max(0, p.fuel
      - (TUNING.fuelBurnIdle + p.throttle * TUNING.fuelBurnFull) * dt);
    if (p.fuel === 0) say('ENGINE OUT', 'Glide her home — or scoop stardust to relight', 3);
  }
  G.propAngle += dt * (engineOn ? 14 + p.throttle * 76 : 7);

  // Storm cells: turbulence and airframe damage.
  G.inStorm = false;
  for (const storm of G.world.storms) {
    storm.x += storm.drift * dt;
    const d = Math.hypot(storm.x - p.x, storm.y - p.y, storm.z - p.z);
    if (d < storm.r * 0.98) {
      G.inStorm = true;
      G.shake = Math.max(G.shake, 0.55);
      p.hull -= 8.5 * dt;
      p.x += Math.sin(G.t * 13) * 9 * dt;
      p.y += Math.cos(G.t * 17) * 7 * dt;
      if (G.t > G.thunderAt) {
        audio.thunder();
        G.thunderAt = G.t + 1.6;
      }
      if (p.hull <= 0) return lose('The storm tore the mail plane apart.');
    }
  }

  handleRings(prevZ);
  handlePickupsAndHazards(dt);
  updateParcels(dt);
  if (G.finished) return;
  handleGround();
  if (G.finished) return;

  // Exhaust and wingtip vapour.
  if (Math.random() < 0.75) {
    G.particles.push({
      x: p.x + (Math.random() - 0.5) * 3, y: p.y - 3, z: p.z - 6,
      vx: 0, vy: 1.5, vz: -6,
      life: 0.7, maxLife: 0.7, size: 2.4,
      color: 'rgba(210, 225, 240, A)', alpha: 0.35,
    });
  }
  if (Math.abs(p.bank) > 0.55) {
    for (const side of [-1, 1]) {
      G.particles.push({
        x: p.x + side * 26, y: p.y - 1, z: p.z - 2,
        vx: side * 2, vy: -1, vz: -9,
        life: 0.55, maxLife: 0.55, size: 2,
        color: 'rgba(190, 240, 255, A)', alpha: 0.5,
      });
    }
  }
  const ground = terrainHeight(p.x, p.z);
  G.terrainWarning = p.y - ground < 34 && p.vy < 2 && !G.landingArmed;
  updateObjective();
  G.dropMarker = G.parcelsLeft > 0 && !G.landingArmed ? predictDrop() : null;
  audio.setFlight(p.throttle, clamp(p.speed / TUNING.maxSpeed, 0, 1), true);
}

function handleRings(prevZ) {
  const p = G.plane;
  for (const ring of G.world.rings) {
    if (ring.taken || ring.missed) continue;
    if (prevZ < ring.z && p.z >= ring.z) {
      const d = Math.hypot(ring.x - p.x, ring.y - p.y);
      if (d <= ring.r) {
        ring.taken = true;
        G.ringsGot += 1;
        G.combo += 1;
        G.bestCombo = Math.max(G.bestCombo, G.combo);
        const points = 120 + G.combo * 60;
        G.score += points;
        G.parcelsLeft += 1;
        audio.ring(G.combo);
        burst(ring.x, ring.y, ring.z, 'rgba(255, 215, 110, A)', 30, 18, 3.2, 0.9);
        if (G.combo >= 2) {
          say(`RING THREADED ×${G.combo}`, `+${points} · spare parcel loaded`, 1.7);
        } else {
          say('RING THREADED', `+${points} · spare parcel loaded`, 1.7);
        }
      } else {
        ring.missed = true;
        if (G.combo >= 2) say('Ring missed — combo lost', 'Line up early; the next ring glows', 1.8);
        G.combo = 0;
        checkOutOfParcels();
      }
    }
  }
}

function handlePickupsAndHazards(dt) {
  const p = G.plane;
  for (const dust of G.world.stardust) {
    if (dust.taken) continue;
    if (Math.abs(dust.z - p.z) < 15 && Math.hypot(dust.x - p.x, dust.y - p.y) < 19) {
      dust.taken = true;
      const wasOut = p.fuel <= 0;
      p.fuel = Math.min(TUNING.fuelCapacity, p.fuel + TUNING.stardustFuel);
      G.score += 80;
      audio.stardust();
      burst(dust.x, dust.y, dust.z, 'rgba(150, 235, 255, A)', 26, 15, 3, 0.9);
      say(wasOut ? 'ENGINE RELIT' : 'STARDUST SCOOPED', `+${TUNING.stardustFuel} fuel`, 1.6);
    }
  }
  for (const berg of G.world.icebergs) {
    if (Math.abs(berg.z - p.z) < berg.w * 0.72
      && Math.abs(berg.x - p.x) < berg.w * 0.78
      && p.y < berg.h + 3 && G.hurtCooldown <= 0) {
      p.hull -= 34;
      p.y = berg.h + 30;
      p.vy = Math.max(p.vy, 9);
      p.speed *= 0.72;
      G.shake = 1;
      G.hurtCooldown = 1.6;
      G.combo = 0;
      audio.hit();
      burst(p.x, p.y - 6, p.z, 'rgba(200, 232, 252, A)', 40, 22, 3.6, 1);
      say('ICEBERG STRIKE', `Airframe ${Math.max(0, Math.ceil(p.hull))}% — climb over the bergs`, 2.4);
      if (p.hull <= 0) return lose('An iceberg claimed the mail plane.');
    }
  }
  void dt;
}

function handleGround() {
  const p = G.plane;
  const runway = G.world.runway;
  const ground = terrainHeight(p.x, p.z);
  const overRunway = p.z >= runway.z0 - 10 && p.z <= runway.z1
    && Math.abs(p.x - runway.x) <= runway.width / 2 + 5;

  if (G.landingArmed && p.z > runway.z1 + 90) {
    // Overshot the strip: go around for another approach.
    p.z = runway.z0 - 1500;
    p.x = valleyCenter(p.z);
    p.y = Math.max(p.y, 150);
    p.fuel = Math.max(0, p.fuel - 5);
    G.score = Math.max(0, G.score - 250);
    say('OVERSHOT — GOING AROUND', '−250 · line up earlier, brake to under 95 knots', 3);
    audio.click();
    return;
  }

  if (p.y > ground + 3.4) return;

  if (G.landingArmed && overRunway) {
    const speedKt = p.speed * 1.944;
    if (speedKt > 118) {
      p.y = ground + 26;
      p.vy = 10;
      p.hull -= 12;
      G.shake = 0.8;
      say('TOO FAST — BOUNCED OFF', 'Brake (B) and come round slower', 2.6);
      audio.hit();
      if (p.hull <= 0) lose('A fast, hard arrival broke the airframe.');
      return;
    }
    if (p.vy < -15) {
      p.hull -= 46;
      G.shake = 1;
      audio.hit();
      if (p.hull <= 0) return lose('She came down too hard on the strip.');
      p.y = ground + 20;
      p.vy = 7;
      say('HARD BOUNCE', 'Flare gently — sink under 900 fpm', 2.6);
      return;
    }
    touchdown(speedKt);
    return;
  }

  // Ground contact anywhere else hurts.
  if (G.hurtCooldown > 0) {
    p.y = ground + 16;
    return;
  }
  const inWater = ground < 1.5;
  if (inWater && (p.vy < -9 || p.speed > 44)) {
    return lose('She ditched in the fjord, mail and all.');
  }
  p.hull -= inWater ? 22 : 38;
  p.y = ground + 24;
  p.vy = 10;
  p.speed *= 0.78;
  G.shake = 1;
  G.hurtCooldown = 1.8;
  G.combo = 0;
  audio.hit();
  burst(p.x, ground + 5, p.z, inWater ? 'rgba(170, 220, 250, A)' : 'rgba(230, 240, 252, A)', 38, 20, 3.6, 1);
  say(inWater ? 'SKIMMED THE WATER' : 'TERRAIN STRIKE',
    `Airframe ${Math.max(0, Math.ceil(p.hull))}%`, 2.4);
  if (p.hull <= 0) lose(inWater ? 'The fjord claimed the mail plane.' : 'She struck the mountainside.');
}

function touchdown(speedKt) {
  const p = G.plane;
  const runway = G.world.runway;
  const alignment = 1 - Math.abs(p.x - runway.x) / (runway.width / 2 + 5);
  const gentleness = clamp(1 - Math.abs(p.vy) / 13, 0, 1);
  const speedScore = clamp(1 - Math.abs(speedKt - 72) / 55, 0, 1);
  const quality = alignment * 0.34 + gentleness * 0.42 + speedScore * 0.24;
  const bonus = Math.round(700 + quality * 1500);
  const fuelBonus = Math.round(Math.max(0, p.fuel) * 9);
  const hullBonus = Math.round(Math.max(0, p.hull) * 7);
  G.score += bonus + fuelBonus + hullBonus;
  G.landingNote = quality > 0.82 ? 'butter-smooth'
    : quality > 0.62 ? 'smooth'
    : quality > 0.42 ? 'firm but fair' : 'a thump, but down';
  G.grade = gradeFor(G.score, G.route.par);
  G.finished = true;
  p.y = runway.y + 3.4;
  p.vy = 0;
  p.bank = 0;
  p.pitch = 0;
  audio.touchdown(quality > 0.62 ? 3 : 1);
  if (G.route.id === 3) {
    G.phase = 'win';
    G.resultLine = `The crown run is done — ${G.landingNote} at Aurora Field.`;
    audio.fanfare();
  } else {
    G.phase = 'routeDone';
    G.resultLine = `${G.route.short} complete — ${G.landingNote} touchdown.`;
  }
  say('TOUCHDOWN', `+${bonus} landing · +${fuelBonus} fuel · +${hullBonus} airframe`, 3.2);
  announce(`Landed. Score ${G.score}. Grade ${G.grade.letter}.`);
  audio.setFlight(0, 0, false);
}

function lose(reason) {
  if (G.finished) return;
  G.finished = true;
  G.phase = 'loss';
  G.resultLine = reason;
  G.shake = 1;
  audio.crash();
  audio.setFlight(0, 0, false);
  burst(G.plane.x, G.plane.y, G.plane.z, 'rgba(255, 170, 90, A)', 46, 24, 4, 1.2);
  announce(`Flight over. ${reason}`);
}

// ---- Title autopilot ----------------------------------------------------

function updateTitle(dt) {
  const p = G.plane;
  p.z += 34 * dt;
  if (p.z > G.route.length - 700) {
    setupRoute(G.selectedRoute);
    return;
  }
  const targetX = valleyCenter(p.z + 320);
  p.bank = lerp(p.bank, clamp((targetX - p.x) * 0.012, -0.42, 0.42), 1 - Math.exp(-1.6 * dt));
  p.x = lerp(p.x, targetX, 1 - Math.exp(-0.8 * dt));
  p.y = 126 + Math.sin(G.t * 0.4) * 16;
  p.pitch = Math.cos(G.t * 0.4) * 0.14;
  p.vy = Math.cos(G.t * 0.4) * 6.4;
  p.speed = TUNING.cruiseSpeed;
  p.throttle = 0.6;
  G.propAngle += dt * 56;
  G.windNow = G.route.wind * 0.6 * Math.sin(G.t * 0.3);
  updateObjective();
  G.dropMarker = null;
}

function updateCamera(dt) {
  const p = G.plane;
  const k = shotMode ? 1 : 1 - Math.exp(-3.2 * dt);
  G.cam.x = lerp(G.cam.x, p.x, k);
  G.cam.y = lerp(G.cam.y, p.y + 10, shotMode ? 1 : 1 - Math.exp(-2.4 * dt));
  G.cam.z = p.z - 48;
}

function updateParticles(dt) {
  for (const particle of G.particles) {
    particle.life -= dt;
    particle.x += (particle.vx || 0) * dt;
    particle.y += (particle.vy || 0) * dt;
    particle.z += (particle.vz || 0) * dt;
  }
  G.particles = G.particles.filter((particle) => particle.life > 0);
}

// ---- Input actions ------------------------------------------------------

const input = createInput(canvas, (code, x, y) => {
  audio.unlock();
  G.usingTouch = input.usingTouch;
  if (code === 'KeyM') {
    G.muted = audio.toggleMute();
    return;
  }
  if (code === 'WheelUp' || code === 'WheelDown') {
    if (G.phase === 'flying') {
      G.plane.throttle = clamp(G.plane.throttle + (code === 'WheelUp' ? 0.09 : -0.09), 0, 1);
    }
    return;
  }
  if (code === 'PointerDown') return;
  if (code === 'Click') {
    const hit = G.buttons.find((b) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h);
    if (hit) return pressButton(hit.id);
    if (G.phase === 'flying') dropParcel();
    return;
  }
  switch (code) {
    case 'Space':
      if (G.phase === 'flying') dropParcel();
      else if (G.phase === 'title') startRoute(G.selectedRoute);
      break;
    case 'Enter':
      if (G.phase === 'title') startRoute(G.selectedRoute);
      else if (G.phase === 'win' || G.phase === 'loss') startRoute(G.selectedRoute);
      else if (G.phase === 'routeDone') startRoute(Math.min(2, G.selectedRoute + 1));
      else if (G.phase === 'paused') G.phase = 'flying';
      break;
    case 'KeyP':
      if (G.phase === 'flying') G.phase = 'paused';
      else if (G.phase === 'paused') G.phase = 'flying';
      break;
    case 'Escape':
      if (G.phase === 'flying') G.phase = 'paused';
      else if (G.phase === 'paused') G.phase = 'flying';
      else if (G.phase === 'help') G.phase = G.helpReturn;
      else if (G.phase === 'win' || G.phase === 'loss' || G.phase === 'routeDone') toTitle();
      break;
    case 'KeyH':
      if (G.phase === 'help') G.phase = G.helpReturn;
      else if (G.phase === 'title' || G.phase === 'flying' || G.phase === 'paused') {
        G.helpReturn = G.phase === 'paused' ? 'paused' : G.phase;
        G.phase = 'help';
      }
      break;
    case 'KeyR':
      if (['flying', 'paused', 'win', 'loss', 'routeDone'].includes(G.phase)) {
        startRoute(G.selectedRoute);
      }
      break;
    case 'Digit1':
    case 'Digit2':
    case 'Digit3':
      if (G.phase === 'title') {
        setupRoute(Number(code.slice(-1)) - 1);
        audio.click();
      }
      break;
    default:
      break;
  }
});

function toTitle() {
  setupRoute(G.selectedRoute);
  G.phase = 'title';
  audio.setFlight(0, 0, false);
}

function pressButton(id) {
  audio.unlock();
  audio.click();
  if (id.startsWith('route-')) {
    setupRoute(Number(id.slice(6)));
    G.phase = 'title';
  } else if (id === 'start') startRoute(G.selectedRoute);
  else if (id === 'help') {
    G.helpReturn = 'title';
    G.phase = 'help';
  } else if (id === 'close-help') G.phase = G.helpReturn;
  else if (id === 'resume') G.phase = 'flying';
  else if (id === 'restart') startRoute(G.selectedRoute);
  else if (id === 'next-route') startRoute(Math.min(2, G.selectedRoute + 1));
  else if (id === 'menu') toTitle();
  else if (id === 'touch-drop') dropParcel();
  else if (id === 'touch-throttle-up') G.plane.throttle = clamp(G.plane.throttle + 0.18, 0, 1);
  else if (id === 'touch-throttle-down') G.plane.throttle = clamp(G.plane.throttle - 0.18, 0, 1);
  else if (id === 'touch-brake') G.touchBrake = !G.touchBrake;
  else if (id === 'touch-pause' && G.phase === 'flying') G.phase = 'paused';
}

canvas.addEventListener('pointermove', (e) => {
  G.hover = { x: e.clientX, y: e.clientY };
});

// ---- Screenshot scenes --------------------------------------------------
// Deterministic posed scenes for ?shot=cover|play|win|loss&seed=N, so the
// entry screenshots are real renders of this same code in a browser.

function poseShot() {
  G.t = 12.4;
  if (shotMode === 'cover') {
    setupRoute(0);
    const ring = G.world.rings[1];
    const p = G.plane;
    p.z = ring.z - 245;
    p.x = ring.x - 54;
    p.y = ring.y + 12;
    p.bank = -0.16;
    p.pitch = 0.1;
    p.speed = 61;
    p.throttle = 0.68;
    p.fuel = 84;
    G.score = 2450;
    G.combo = 3;
    G.bestCombo = 3;
    G.ringsGot = 2;
    G.deliveries = 1;
    G.world.rings[0].taken = true;
    G.world.docks[0].delivered = true;
    G.parcelsLeft = 3;
    G.elapsed = 74;
    G.phase = 'title';
    updateObjective();
  } else if (shotMode === 'play') {
    setupRoute(1);
    // Pick the busiest stretch: a ring ahead with a dock and hazards near.
    let best = null;
    for (const ring of G.world.rings) {
      const z = ring.z - 330;
      const near = G.world.docks.filter((d) => d.z > z && d.z < z + 1100).length * 3
        + G.world.icebergs.filter((b) => b.z > z && b.z < z + 800).length
        + G.world.storms.filter((s) => s.z > z && s.z < z + 1100).length * 2;
      if (!best || near > best.near) best = { ring, z, near };
    }
    const p = G.plane;
    p.z = best.z;
    p.x = best.ring.x - 26;
    p.y = best.ring.y + 24;
    p.bank = 0.34;
    p.pitch = 0.06;
    p.speed = 66;
    p.throttle = 0.74;
    p.fuel = 63;
    p.hull = 86;
    p.vy = 4;
    p.lateralVel = 14;
    G.score = 5320;
    G.combo = 5;
    G.bestCombo = 5;
    G.ringsGot = 4;
    G.deliveries = 2;
    G.world.rings.forEach((r) => { if (r.z < p.z) r.taken = true; });
    G.world.docks.forEach((d, i) => { if (i < 2) d.delivered = true; });
    G.parcelsLeft = 3;
    G.elapsed = 168;
    G.phase = 'flying';
    G.parcels = [{
      x: p.x + 24, y: p.y - 34, z: p.z + 150,
      vx: 4, vy: -13, vz: 18, age: 1.4,
    }];
    G.windNow = 4.2;
    updateObjective();
    G.dropMarker = predictDrop();
    say('RING THREADED ×5', '+420 · spare parcel loaded', 99);
  } else if (shotMode === 'win') {
    setupRoute(2);
    const runway = G.world.runway;
    const p = G.plane;
    p.x = runway.x;
    p.y = runway.y + 3.4;
    p.z = runway.z0 + 210;
    p.speed = 21;
    p.throttle = 0.08;
    p.fuel = 31;
    p.hull = 88;
    G.world.rings.forEach((r, i) => { r.taken = i < 11; r.missed = i >= 11; });
    G.world.docks.forEach((d) => { d.delivered = true; });
    G.ringsGot = 11;
    G.deliveries = 5;
    G.parcelsLeft = 2;
    G.combo = 6;
    G.bestCombo = 8;
    G.score = 11480;
    G.elapsed = 342;
    G.grade = gradeFor(G.score, G.route.par);
    G.landingNote = 'butter-smooth';
    G.resultLine = 'The crown run is done — butter-smooth at Aurora Field.';
    G.phase = 'win';
    G.finished = true;
    updateObjective();
  } else if (shotMode === 'loss') {
    setupRoute(1);
    const berg = G.world.icebergs[3] || G.world.icebergs[0];
    const p = G.plane;
    p.x = berg.x + 26;
    p.y = berg.h + 16;
    p.z = berg.z - 130;
    p.bank = -0.58;
    p.pitch = -0.3;
    p.speed = 44;
    p.throttle = 0.4;
    p.fuel = 18;
    p.hull = 9;
    p.vy = -11;
    G.world.rings.forEach((r, i) => { if (i < 3) r.taken = true; });
    G.world.docks.forEach((d, i) => { if (i < 1) d.delivered = true; });
    G.ringsGot = 3;
    G.deliveries = 1;
    G.parcelsLeft = 2;
    G.combo = 0;
    G.bestCombo = 4;
    G.score = 1980;
    G.elapsed = 141;
    G.resultLine = 'An iceberg claimed the mail plane.';
    G.phase = 'loss';
    G.finished = true;
    updateObjective();
  }
  updateCamera(0);
}

// ---- Boot and loop --------------------------------------------------------

function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(window.innerWidth * dpr);
  canvas.height = Math.round(window.innerHeight * dpr);
  canvas.style.width = `${window.innerWidth}px`;
  canvas.style.height = `${window.innerHeight}px`;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
window.addEventListener('resize', resize);
resize();

setupRoute(0);
if (shotMode) poseShot();
window.__auroraPost = G;

let lastTime = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const W = window.innerWidth;
  const H = window.innerHeight;
  let dt = Math.min(0.033, (now - lastTime) / 1000);
  lastTime = now;
  if (shotMode) dt = 0;
  G.t += dt;
  G.usingTouch = input.usingTouch;

  if (G.phase === 'flying') updateFlight(dt, input);
  else if (G.phase === 'title') updateTitle(dt);
  else if (G.phase === 'win' || G.phase === 'routeDone') {
    // Roll out down the strip behind the result panel.
    const p = G.plane;
    if (p.speed > 0.5) {
      p.speed = Math.max(0, p.speed - 9 * dt);
      p.z += p.speed * dt;
      G.propAngle += dt * 20;
    }
  }
  updateParticles(dt);
  updateCamera(dt);

  const project = makeProjector(G, W, H);
  const target = objectiveWorldPoint();
  G.objectivePoint = target ? project(target.x, target.y, target.z) : null;

  G.buttons = [];
  renderScene(ctx, G, W, H);
  drawHud(ctx, G, W, H);
  drawScreen(ctx, G, W, H);
}
requestAnimationFrame(frame);
