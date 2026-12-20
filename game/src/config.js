// Aurora Post — tuning constants and the three night-mail routes.
// All distances are metres, speeds metres per second, angles radians
// unless a name says otherwise. The HUD converts for display.

export const TUNING = {
  minSpeed: 26,          // below this the wing stalls and the nose drops
  maxSpeed: 96,
  cruiseSpeed: 58,
  throttleAccel: 16,     // m/s^2 at full throttle before drag
  dragK: 0.0026,         // quadratic drag coefficient
  brakeDrag: 14,         // extra deceleration while the brake is held
  climbRate: 21,         // max vertical speed from pitch input, m/s
  pitchResponse: 2.6,    // how fast pitch chases the stick
  rollResponse: 3.4,     // how fast bank chases the stick
  maxBank: 0.95,         // radians of bank at full stick
  lateralFromBank: 46,   // sideways speed at full bank, m/s
  gravity: 22,           // parcel fall acceleration (a touch cinematic)
  fuelBurnIdle: 0.12,    // fuel units per second at idle
  fuelBurnFull: 0.58,    // extra burn at full throttle
  fuelCapacity: 100,
  hullCapacity: 100,
  ringRadius: 17,
  dockRadius: 30,
  stardustFuel: 14,
  corridorHalfWidth: 300,
  ceilingY: 330,
  viewDistance: 1500,
};

export const ROUTES = [
  {
    id: 1,
    name: 'Route 1 · Lantern Fjord',
    short: 'Lantern Fjord',
    brief: 'A gentle first run: thread the gold rings, drop parcels on the lit docks, then land at Aurora Field.',
    length: 5200,
    rings: 7,
    deliveries: 3,
    icebergs: 7,
    storms: 2,
    thermals: 3,
    stardust: 9,
    wind: 2.5,
    fuel: 100,
    heading: 42,
    par: 4200,
  },
  {
    id: 2,
    name: 'Route 2 · Iceberg Narrows',
    short: 'Iceberg Narrows',
    brief: 'The fjord narrows, bergs crowd the water and storm cells drift across the mail lane. Mind your fuel.',
    length: 6800,
    rings: 10,
    deliveries: 4,
    icebergs: 15,
    storms: 5,
    thermals: 4,
    stardust: 11,
    wind: 5.5,
    fuel: 92,
    heading: 128,
    par: 6400,
  },
  {
    id: 3,
    name: 'Route 3 · Aurora Crown',
    short: 'Aurora Crown',
    brief: 'The crown run under the brightest aurora: crosswind gusts, tight rings, and a short strip at the end.',
    length: 8400,
    rings: 13,
    deliveries: 5,
    icebergs: 22,
    storms: 8,
    thermals: 5,
    stardust: 13,
    wind: 9,
    fuel: 90,
    heading: 315,
    par: 8800,
  },
];

export const GRADES = [
  { min: 1.35, letter: 'S', label: 'Postmaster of the Aurora' },
  { min: 1.1, letter: 'A', label: 'Aurora Ace' },
  { min: 0.85, letter: 'B', label: 'Steady Mail Pilot' },
  { min: 0.6, letter: 'C', label: 'Night Courier' },
  { min: 0, letter: 'D', label: 'Lucky to be Down' },
];

export function gradeFor(score, par) {
  const ratio = par > 0 ? score / par : 0;
  for (const g of GRADES) if (ratio >= g.min) return g;
  return GRADES[GRADES.length - 1];
}
