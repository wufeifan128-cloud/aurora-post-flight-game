// Deterministic seeded random numbers, so a route layout and a
// screenshot scene are the same every time they are built from a seed.

export function makeRng(seed) {
  let state = (seed >>> 0) || 1;
  // xorshift32: tiny, fast, good enough for scenery placement.
  function next() {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    state >>>= 0;
    return state / 4294967296;
  }
  return {
    next,
    range(lo, hi) {
      return lo + next() * (hi - lo);
    },
    int(lo, hi) {
      return Math.floor(lo + next() * (hi - lo + 1));
    },
    pick(list) {
      return list[Math.floor(next() * list.length)];
    },
    chance(p) {
      return next() < p;
    },
  };
}

// A smooth 1-D value noise from a hash of the integer lattice, used for
// mountain ridges, pine-forest patches and aurora ribbons. Deterministic
// for a given seed, so scenery never reshuffles between frames.
export function makeNoise1d(seed) {
  const hash = (i) => {
    let h = (i * 374761393 + seed * 668265263) >>> 0;
    h = (h ^ (h >> 13)) >>> 0;
    h = Math.imul(h, 1274126177) >>> 0;
    return ((h ^ (h >> 16)) >>> 0) / 4294967296;
  };
  return function noise(x) {
    const i = Math.floor(x);
    const f = x - i;
    const u = f * f * (3 - 2 * f);
    return hash(i) * (1 - u) + hash(i + 1) * u;
  };
}

export const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smoothstep = (a, b, v) => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
