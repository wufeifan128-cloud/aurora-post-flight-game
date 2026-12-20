// Synthesised sound: engine, wind, chimes and thuds from oscillators
// and filtered noise. No audio files, nothing loaded. The context is
// created on the first user gesture, as browsers require.

export function createAudio() {
  let ctx = null;
  let master = null;
  let engineOsc = null;
  let engineGain = null;
  let windGain = null;
  let muted = false;

  function ensure() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume();
      return true;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.85;
    master.connect(ctx.destination);

    // Engine: a low sawtooth plus a sub sine, pitch follows throttle.
    engineOsc = ctx.createOscillator();
    engineOsc.type = 'sawtooth';
    engineOsc.frequency.value = 62;
    const engineFilter = ctx.createBiquadFilter();
    engineFilter.type = 'lowpass';
    engineFilter.frequency.value = 420;
    engineGain = ctx.createGain();
    engineGain.gain.value = 0;
    engineOsc.connect(engineFilter).connect(engineGain).connect(master);
    engineOsc.start();

    // Wind: looping white noise through a bandpass, gain follows speed.
    const len = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const wind = ctx.createBufferSource();
    wind.buffer = buffer;
    wind.loop = true;
    const windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 700;
    windFilter.Q.value = 0.6;
    windGain = ctx.createGain();
    windGain.gain.value = 0;
    wind.connect(windFilter).connect(windGain).connect(master);
    wind.start();
    return true;
  }

  function tone(freq, dur, type, vol, delay = 0, slideTo = null) {
    if (!ctx || muted) return;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, t0);
    gain.gain.linearRampToValueAtTime(vol, t0 + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain).connect(master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  function noiseBurst(dur, vol, filterFreq) {
    if (!ctx || muted) return;
    const len = Math.floor(ctx.sampleRate * dur);
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = filterFreq;
    const gain = ctx.createGain();
    gain.gain.value = vol;
    src.connect(filter).connect(gain).connect(master);
    src.start();
  }

  return {
    unlock() {
      ensure();
    },
    get muted() {
      return muted;
    },
    toggleMute() {
      muted = !muted;
      if (master) master.gain.value = muted ? 0 : 0.85;
      return muted;
    },
    // Continuous flight sound, called every frame while flying.
    setFlight(throttle, speedNorm, running) {
      if (!ctx) return;
      const t = ctx.currentTime;
      const target = running ? 0.024 + throttle * 0.044 : 0;
      engineGain.gain.setTargetAtTime(target, t, 0.12);
      engineOsc.frequency.setTargetAtTime(54 + throttle * 58 + speedNorm * 16, t, 0.12);
      windGain.gain.setTargetAtTime(running ? 0.012 + speedNorm * 0.075 : 0, t, 0.18);
    },
    click() {
      tone(660, 0.07, 'triangle', 0.12);
    },
    ring(combo) {
      const base = 523 * Math.pow(1.0595, Math.min(combo, 12));
      tone(base, 0.34, 'sine', 0.22);
      tone(base * 1.5, 0.4, 'sine', 0.16, 0.05);
      tone(base * 2, 0.5, 'triangle', 0.1, 0.1);
    },
    drop() {
      tone(880, 0.5, 'sine', 0.1, 0, 240);
    },
    delivered() {
      tone(392, 0.22, 'triangle', 0.2);
      tone(523, 0.22, 'triangle', 0.2, 0.11);
      tone(784, 0.42, 'triangle', 0.22, 0.22);
      noiseBurst(0.16, 0.08, 900);
    },
    splash() {
      noiseBurst(0.4, 0.14, 1400);
      tone(180, 0.3, 'sine', 0.1, 0, 90);
    },
    stardust() {
      tone(1175, 0.28, 'sine', 0.14);
      tone(1568, 0.36, 'sine', 0.12, 0.07);
    },
    thermal() {
      tone(330, 0.7, 'sine', 0.07, 0, 520);
    },
    thunder() {
      noiseBurst(0.9, 0.22, 320);
    },
    hit() {
      noiseBurst(0.32, 0.3, 700);
      tone(90, 0.4, 'sawtooth', 0.18, 0, 48);
    },
    stall() {
      tone(980, 0.16, 'square', 0.05);
    },
    touchdown(quality) {
      noiseBurst(0.25, 0.12, 600);
      if (quality >= 3) {
        tone(523, 0.3, 'triangle', 0.18, 0.08);
        tone(659, 0.3, 'triangle', 0.18, 0.2);
        tone(784, 0.55, 'triangle', 0.2, 0.32);
      }
    },
    fanfare() {
      [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.55, 'triangle', 0.2, i * 0.14));
      tone(1319, 0.9, 'sine', 0.16, 0.6);
    },
    crash() {
      noiseBurst(1.1, 0.4, 480);
      tone(70, 1.0, 'sawtooth', 0.2, 0, 34);
    },
  };
}
