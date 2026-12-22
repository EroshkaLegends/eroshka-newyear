'use strict';
/* Звуки сайта (синтезируются прямо в браузере) и звуковая дорожка открытки */
const Sound = (() => {
  let ac = null, muted = false;
  try { muted = localStorage.getItem('eroshka-muted') === '1'; } catch (e) {}

  function context() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    if (!ac) ac = new AC();
    if (ac.state === 'suspended') ac.resume();
    return ac;
  }
  // одна нота с плавным затуханием
  function tone(c, out, when, freq, dur, type = 'sine', vol = 0.2, slideTo = 0) {
    const o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, when);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, when + dur);
    g.gain.setValueAtTime(0.0001, when);
    g.gain.exponentialRampToValueAtTime(vol, when + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, when + dur);
    o.connect(g); g.connect(out);
    o.start(when); o.stop(when + dur + 0.05);
  }
  function noise(c, out, when, dur, freq, vol, sweep = 0) {
    const buf = c.createBuffer(1, Math.ceil(c.sampleRate * dur), c.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.sin(Math.PI * i / d.length);
    const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = buf; f.type = 'bandpass'; f.Q.value = 1.2; f.frequency.setValueAtTime(freq, when);
    if (sweep) f.frequency.exponentialRampToValueAtTime(sweep, when + dur);
    g.gain.value = vol;
    s.connect(f); f.connect(g); g.connect(out); s.start(when);
  }
  const bell = (c, out, when, freq, vol = 0.12) => { tone(c, out, when, freq, 1.1, 'sine', vol); tone(c, out, when, freq * 2.76, 0.5, 'sine', vol * 0.35); };

  const SFX = {
    bells:  (c, o, t) => [1568, 2093, 1760, 2637].forEach((f, i) => bell(c, o, t + i * 0.09, f)),
    magic:  (c, o, t) => [1047, 1319, 1568, 2093, 2637, 3136].forEach((f, i) => bell(c, o, t + i * 0.07, f, 0.09)),
    pop:    (c, o, t) => tone(c, o, t, 700, 0.14, 'sine', 0.25, 220),
    boing:  (c, o, t) => { tone(c, o, t, 180, 0.22, 'triangle', 0.3, 520); tone(c, o, t + 0.2, 520, 0.3, 'triangle', 0.2, 240); },
    whoosh: (c, o, t) => noise(c, o, t, 0.6, 300, 0.7, 2600),
    bonk:   (c, o, t) => { tone(c, o, t, 210, 0.25, 'sine', 0.5, 70); noise(c, o, t, 0.12, 900, 0.5); },
    sneeze: (c, o, t) => { tone(c, o, t, 300, 0.5, 'sawtooth', 0.05, 620); noise(c, o, t + 0.75, 0.35, 2400, 1.1, 700); },
    snore:  (c, o, t) => [0, 1.1].forEach(d => tone(c, o, t + d, 90, 0.8, 'sawtooth', 0.06, 130)),
    tada:   (c, o, t) => [523, 659, 784, 1047].forEach((f, i) => tone(c, o, t + i * 0.09, f, i === 3 ? 0.6 : 0.16, 'triangle', 0.18)),
    dance:  (c, o, t) => [523, 659, 784, 659, 880, 784, 659, 784, 1047, 784].forEach((f, i) => { tone(c, o, t + i * 0.24, f, 0.2, 'triangle', 0.15); noise(c, o, t + i * 0.24, 0.05, 6000, 0.25); }),
    cool:   (c, o, t) => [196, 196, 294, 262].forEach((f, i) => tone(c, o, t + i * 0.22, f, 0.2, 'square', 0.08))
  };

  return {
    get muted() { return muted; },
    setMuted(value) { muted = value; try { localStorage.setItem('eroshka-muted', value ? '1' : '0'); } catch (e) {} },
    play(name) {
      if (muted) return;
      const c = context();
      if (c) SFX[name](c, c.destination, c.currentTime + 0.02);
    },
    // Дорожка открытки: кусок музыки + мягкое появление и затухание в конце
    async renderCard(duration, rate = 48000) {
      const Offline = window.OfflineAudioContext || window.webkitOfflineAudioContext;
      if (!Offline) return null;
      try {
        const c = new Offline(2, Math.round(duration * rate), rate);
        const data = await (await fetch(asset('assets/music.mp3'))).arrayBuffer();
        const src = c.createBufferSource(), g = c.createGain();
        src.buffer = await c.decodeAudioData(data);
        g.gain.setValueAtTime(0, 0);
        g.gain.linearRampToValueAtTime(0.95, 0.6);
        g.gain.setValueAtTime(0.95, duration - 3);
        g.gain.linearRampToValueAtTime(0, duration - 0.15);
        src.connect(g); g.connect(c.destination);
        src.start(0, CONFIG.musicStart);
        SFX.magic(c, c.destination, 6.1);   // колокольчики, когда появляется надпись
        return await c.startRendering();
      } catch (e) {
        console.warn('Не удалось подготовить музыку', e);
        return null;
      }
    }
  };
})();
