// The fjord itself: an analytic terrain height field plus the placed
// scenery and objectives for one route. Everything is derived from the
// route seed, so the same seed always builds the same valley.

import { makeRng, makeNoise1d, clamp, smoothstep } from './random.js';

// The water channel meanders; the mail lane follows it.
export function valleyCenter(z) {
  return 62 * Math.sin(z * 0.00155) + 34 * Math.sin(z * 0.00062 + 2.1);
}

const ridgeNoise = makeNoise1d(712367);

// Height of the ground at (x, z). Water sits at 0 in the channel,
// snowfields climb the fjord walls, and the strip at the end of the
// route is flattened by buildRoute through runway flattening below.
let activeRunway = null;

export function terrainHeight(x, z) {
  const d = Math.abs(x - valleyCenter(z));
  let h;
  if (d < 72) {
    h = 0; // open water
  } else {
    const t = (d - 72) / 310;
    h = Math.pow(t, 1.55) * 225;
    // Ridge detail grows with height so the shoreline stays smooth.
    const ridge =
      ridgeNoise(z * 0.004 + x * 0.002) * 34 +
      ridgeNoise(x * 0.011 - z * 0.0015) * 19;
    h += ridge * smoothstep(90, 260, d);
    h += smoothstep(72, 112, d) * 6; // a low snowy beach
  }
  if (activeRunway) {
    const r = activeRunway;
    const dx = Math.abs(x - r.x);
    const dz = z < r.z0 ? r.z0 - z : z > r.z1 ? z - r.z1 : 0;
    const blend = 1 - smoothstep(26, 120, Math.max(dx, dz));
    if (blend > 0) h = h * (1 - blend) + r.y * blend;
  }
  return h;
}

export function isWater(x, z) {
  return Math.abs(x - valleyCenter(z)) < 72 && terrainHeight(x, z) < 1.5;
}

// Build every placed thing for a route: rings to thread, docks to drop
// on, hazards, lift, fuel, villages, the lighthouse and the strip.
export function buildRoute(route, seed) {
  const rng = makeRng(seed * 100003 + route.id * 7919);
  const L = route.length;
  const runway = {
    x: valleyCenter(L + 260),
    z0: L + 60,
    z1: L + 560,
    y: 7,
    width: 30,
  };
  activeRunway = runway;

  const laneX = (z, spread) => valleyCenter(z) + rng.range(-spread, spread);

  // Gold mail rings, spaced down the route, never buried in a wall.
  const rings = [];
  for (let i = 0; i < route.rings; i++) {
    const z = 650 + ((L - 1250) * (i + 0.5)) / route.rings + rng.range(-90, 90);
    const x = laneX(z, 105);
    const ground = terrainHeight(x, z);
    const y = clamp(rng.range(78, 196), ground + 46, 250);
    rings.push({ x, y, z, r: 17, taken: false, missed: false, id: i });
  }

  // Lit docks on the shoreline; each wants one parcel.
  const docks = [];
  for (let i = 0; i < route.deliveries; i++) {
    const z = 950 + ((L - 1750) * (i + 0.5)) / route.deliveries + rng.range(-120, 120);
    const side = i % 2 === 0 ? 1 : -1;
    const x = valleyCenter(z) + side * rng.range(82, 106);
    docks.push({
      x, z, y: terrainHeight(x, z), side,
      delivered: false, id: i,
      name: ['Kittiwake Dock', 'Ember Pier', 'Saltmarsh Landing', 'Foxglove Quay', 'Winter Post Dock'][i % 5],
    });
  }

  // Icebergs in the channel: tall enough to matter when you fly low.
  const icebergs = [];
  for (let i = 0; i < route.icebergs; i++) {
    const z = rng.range(500, L + 40);
    const x = valleyCenter(z) + rng.range(-46, 46);
    icebergs.push({
      x, z,
      h: rng.range(20, 58),
      w: rng.range(17, 34),
      seed: rng.range(0, 100),
      hit: false,
    });
  }

  // Storm cells drifting across the lane at flying height.
  const storms = [];
  for (let i = 0; i < route.storms; i++) {
    const z = 1100 + ((L - 1800) * (i + rng.range(0.15, 0.85))) / route.storms;
    storms.push({
      x: laneX(z, 120), y: rng.range(105, 205), z,
      r: rng.range(38, 56), drift: rng.range(-4.5, 4.5),
      seed: rng.range(0, 100), flash: rng.range(0, 4),
    });
  }

  // Thermals over sun-warmed rock (well, aurora-warmed): free lift.
  const thermals = [];
  for (let i = 0; i < route.thermals; i++) {
    const z = rng.range(800, L - 500);
    thermals.push({ x: laneX(z, 150), z, r: 34, strength: rng.range(13, 20) });
  }

  // Stardust motes: scoop them to top up the tank.
  const stardust = [];
  for (let i = 0; i < route.stardust; i++) {
    const z = rng.range(600, L - 350);
    const x = laneX(z, 130);
    stardust.push({
      x, z,
      y: clamp(rng.range(60, 210), terrainHeight(x, z) + 40, 260),
      taken: false, seed: rng.range(0, 100),
    });
  }

  // Shoreline villages with lit windows, plus one lighthouse.
  const villages = [];
  const villageCount = 5 + route.id;
  for (let i = 0; i < villageCount; i++) {
    const z = 420 + ((L - 500) * i) / villageCount + rng.range(-140, 140);
    const side = rng.chance(0.5) ? 1 : -1;
    const cx = valleyCenter(z) + side * rng.range(102, 142);
    const houses = [];
    const n = rng.int(5, 9);
    for (let j = 0; j < n; j++) {
      const hx = cx + rng.range(-34, 34);
      const hz = z + rng.range(-52, 52);
      houses.push({
        x: hx, z: hz, y: terrainHeight(hx, hz),
        w: rng.range(9, 15), h: rng.range(7, 12),
        hue: rng.pick(['#8a4b3a', '#7a5a3c', '#5d6b7a', '#93503f', '#6b4a5e']),
        lit: rng.range(0.55, 1),
      });
    }
    villages.push({ x: cx, z, houses });
  }
  const lhZ = L * 0.55;
  const lighthouse = {
    x: valleyCenter(lhZ) + 90, z: lhZ,
    y: terrainHeight(valleyCenter(lhZ) + 90, lhZ),
  };

  // Pine trees scattered on the lower slopes, drawn as dark cones.
  const trees = [];
  for (let i = 0; i < 260; i++) {
    const z = rng.range(0, L + 700);
    const side = rng.chance(0.5) ? 1 : -1;
    const x = valleyCenter(z) + side * rng.range(88, 235);
    const y = terrainHeight(x, z);
    if (y > 4 && y < 130) trees.push({ x, y, z, s: rng.range(0.8, 1.7) });
  }
  trees.sort((a, b) => a.z - b.z);

  return { route, rings, docks, icebergs, storms, thermals, stardust, villages, lighthouse, trees, runway };
}

export function clearRunway() {
  activeRunway = null;
}
