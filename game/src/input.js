// Keyboard, mouse and touch input, normalised into one stick state.
// The game reads axes; discrete presses arrive through the callback.

export function createInput(canvas, onPress) {
  const keys = new Set();
  const state = {
    pitchAxis: 0,   // -1 dive .. +1 climb, from keys
    rollAxis: 0,    // -1 bank left .. +1 bank right, from keys
    throttleDelta: 0,
    braking: false,
    pointerSteer: null, // {x, y} in -1..1 while the mouse steers
    touchSteer: null,
    usingTouch: false,
    dropHeld: false,
  };

  const PREVENT = new Set([
    'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space',
  ]);

  function recompute() {
    const k = (code) => keys.has(code);
    state.rollAxis =
      (k('ArrowRight') || k('KeyD') ? 1 : 0) - (k('ArrowLeft') || k('KeyA') ? 1 : 0);
    state.pitchAxis =
      (k('ArrowUp') || k('KeyW') ? 1 : 0) - (k('ArrowDown') || k('KeyS') ? 1 : 0);
    state.throttleDelta =
      (k('KeyE') || k('ShiftLeft') || k('ShiftRight') ? 1 : 0) -
      (k('KeyQ') || k('ControlLeft') || k('ControlRight') ? 1 : 0);
    state.braking = k('KeyB');
    state.dropHeld = k('Space');
  }

  window.addEventListener('keydown', (e) => {
    if (PREVENT.has(e.code)) e.preventDefault();
    if (e.repeat) return;
    keys.add(e.code);
    recompute();
    onPress(e.code);
  });
  window.addEventListener('keyup', (e) => {
    keys.delete(e.code);
    recompute();
  });
  window.addEventListener('blur', () => {
    keys.clear();
    recompute();
  });

  // Mouse: holding the button steers toward the pointer; a quick click
  // (press and release near the same spot) drops a parcel, and the
  // wheel works the throttle. Buttons on menus use plain clicks,
  // reported through onPress('Click', x, y).
  let downAt = null;
  canvas.addEventListener('pointerdown', (e) => {
    canvas.setPointerCapture(e.pointerId);
    downAt = { x: e.clientX, y: e.clientY, t: performance.now(), type: e.pointerType };
    if (e.pointerType === 'touch') {
      state.usingTouch = true;
      state.touchSteer = steerFrom(e);
    } else {
      state.pointerSteer = steerFrom(e);
    }
    onPress('PointerDown', e.clientX, e.clientY);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!downAt) return;
    if (e.pointerType === 'touch') state.touchSteer = steerFrom(e);
    else state.pointerSteer = steerFrom(e);
  });
  function endPointer(e) {
    if (!downAt) return;
    const moved = Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y);
    const held = performance.now() - downAt.t;
    if (moved < 12 && held < 350) onPress('Click', e.clientX, e.clientY);
    downAt = null;
    state.pointerSteer = null;
    state.touchSteer = null;
  }
  canvas.addEventListener('pointerup', endPointer);
  canvas.addEventListener('pointercancel', endPointer);
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    onPress(e.deltaY < 0 ? 'WheelUp' : 'WheelDown');
  }, { passive: false });

  function steerFrom(e) {
    const rect = canvas.getBoundingClientRect();
    const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    const ny = ((e.clientY - rect.top) / rect.height) * 2 - 1;
    // Dead zone in the middle so the plane can fly straight.
    const dz = (v) => (Math.abs(v) < 0.07 ? 0 : v);
    return { x: dz(nx) * 1.25, y: dz(-ny) * 1.25 };
  }

  // Combined stick: keys win, then touch drag, then mouse hold.
  state.stick = function stick() {
    if (state.rollAxis !== 0 || state.pitchAxis !== 0) {
      return { roll: state.rollAxis, pitch: state.pitchAxis };
    }
    const p = state.touchSteer || state.pointerSteer;
    if (p) {
      const c = (v) => Math.max(-1, Math.min(1, v));
      return { roll: c(p.x), pitch: c(p.y) };
    }
    return { roll: 0, pitch: 0 };
  };

  return state;
}
