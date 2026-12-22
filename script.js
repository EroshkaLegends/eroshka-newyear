'use strict';

/* ================= НАСТРОЙКИ ================= */
const CONFIG = {
  duration: 13,        // длина видео, секунды
  fps: 30,
  useParts: true,      // true — Ерошка из частей (assets/parts): машет и моргает.
                       // false — свои картинки assets/eroshka.png, eroshka_wave.png, eroshka_idle.png
  blink: true,         // моргание
  signature: 'С теплом, Ерошка 💚',
  musicStart: 2         // с какой секунды assets/music.mp3 начинается музыка открытки
};

const W = 1080, H = 1920;
const THEMES = {
  magic:  { bg: 'assets/backgrounds/magic.jpg',  text: ['#ffffff', '#bfe8ff'], stroke: '#123a7a', glow: '#7fd4ff', spark: '#e8f8ff', snow: 1 },
  forest: { bg: 'assets/backgrounds/forest.jpg', text: ['#fff8d8', '#ffd35c'], stroke: '#0f4a45', glow: '#54f0d6', spark: '#fff1b0', snow: 1 },
  gold:   { bg: 'assets/backgrounds/gold.jpg',   text: ['#fff3b8', '#ffb627'], stroke: '#6b2306', glow: '#ffc54d', spark: '#ffe27a', snow: 0.55 }
};

/* Части персонажа: [x, y, ширина, высота] на исходном холсте 1920×1920 */
const PARTS = {
  body: [711,910,458,676], armL_up: [556,1020,241,297], armL_paw: [440,1212,264,327],
  armR_up: [1044,1020,240,298], armR_paw: [1121,1215,227,334],
  legL_up: [745,1460,154,265], legL_foot: [735,1641,386,260], legR_up: [985,1451,154,265], legR_foot: [976,1631,389,252],
  mouth_smile: [969,887,244,49], mouth_open: [1017,922,154,79],
  head: [353,34,1252,1009], head_half: [353,34,1252,1009], head_closed: [353,34,1252,1009]
};

/* ================= ЭЛЕМЕНТЫ ================= */
const $ = id => document.getElementById(id);
const form = $('form'), nameInput = $('name'), errorBox = $('error');
const screenForm = $('screen-form'), screenResult = $('screen-result');
const canvas = $('card-canvas'), ctx = canvas.getContext('2d');
const preview = $('preview'), statusBox = $('status'), bar = document.querySelector('#progress i');
const btnDownload = $('download'), btnShare = $('share'), btnRetry = $('retry');

/* ================= ЗАГРУЗКА ================= */
// В однофайловой версии все картинки и шрифт лежат внутри HTML (window.ASSETS)
const asset = path => (window.ASSETS && window.ASSETS[path]) || path;
document.querySelectorAll('[data-asset]').forEach(el => { el.src = asset(el.dataset.asset); });
document.querySelectorAll('[data-icon]').forEach(el => el.style.setProperty('--icon', `url("${asset(el.dataset.icon)}")`));
document.querySelectorAll('[data-thumb]').forEach(el => el.style.setProperty('--img', `url("${asset(el.dataset.thumb)}")`));

function loadImage(src) {
  return new Promise(resolve => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = asset(src);
  });
}
const cache = {};
const image = src => cache[src] || (cache[src] = loadImage(src));

let character = null;
async function loadCharacter() {
  if (character) return character;
  if (CONFIG.useParts) {
    const names = Object.keys(PARTS);
    const imgs = await Promise.all(names.map(n => image(`assets/parts/${n}.png`)));
    if (imgs.every(Boolean)) {
      character = { type: 'parts', img: Object.fromEntries(names.map((n, i) => [n, imgs[i]])) };
      return character;
    }
  }
  const [main, wave, idle] = await Promise.all(['eroshka', 'eroshka_wave', 'eroshka_idle'].map(n => image(`assets/${n}.png`)));
  character = main ? { type: 'flat', main, wave: wave || main, idle: idle || main } : { type: 'none' };
  return character;
}

async function loadFont() {
  try {
    const face = new FontFace('Rostov', `url("${asset('assets/fonts/Rostov.ttf')}")`);
    document.fonts.add(await face.load());
  } catch (e) { console.warn('Шрифт не загрузился', e); }
}

/* ================= МАТЕМАТИКА ================= */
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const lerp = (a, b, t) => a + (b - a) * t;
const prog = (t, a, b) => clamp((t - a) / (b - a));
const smooth = x => x * x * (3 - 2 * x);
const backOut = x => { const c = 1.9, y = x - 1; return 1 + (c + 1) * y * y * y + c * y * y; };
const rand = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

/* ================= ПЕРСОНАЖ ================= */
function rotateAt(c, px, py, deg) {           // deg > 0 — по часовой стрелке
  c.translate(px, py); c.rotate(deg * Math.PI / 180); c.translate(-px, -py);
}
let pen = ctx;               // куда рисует персонаж: открытка или главная страница
function part(ch, name) {
  const [x, y, w, h] = PARTS[name];
  pen.drawImage(ch.img[name], x, y, w, h);
}
function drawRig(ch, pose) {
  const body = () => { pen.translate(0, pose.bodyDy); rotateAt(pen, 940, 1570, pose.bodyRot); };
  const group = (fn) => { pen.save(); fn(); pen.restore(); };

  group(() => { rotateAt(pen, 1062, 1475, pose.legR || 0); part(ch, 'legR_up'); part(ch, 'legR_foot'); });
  group(() => { rotateAt(pen, 822, 1480, pose.legL || 0); part(ch, 'legL_up'); part(ch, 'legL_foot'); });
  group(() => {                                  // дальняя рука
    body(); rotateAt(pen, 1066, 1052, -pose.armR); part(ch, 'armR_up');
    part(ch, 'armR_paw');
  });
  group(() => { body(); part(ch, 'body'); });
  group(() => {
    body(); rotateAt(pen, 945, 1005, pose.headRot);
    part(ch, pose.lid > 0.75 ? 'head_closed' : pose.lid > 0.25 ? 'head_half' : 'head');
    part(ch, pose.open ? 'mouth_open' : 'mouth_smile');
    if (pose.face) pose.face(pen);
  });
  group(() => {                                  // рука, которой Ерошка машет
    body(); rotateAt(pen, 765, 1052, pose.armL); part(ch, 'armL_up');
    rotateAt(pen, 632, 1242, -pose.elbowL); part(ch, 'armL_paw');
  });
}

function blinkAt(t) {
  if (!CONFIG.blink) return 0;
  for (const b of [5.3, 8.4, 11.6]) {
    const d = (t - b) / 0.22;
    if (d > 0 && d < 1) return Math.sin(d * Math.PI);
  }
  return 0;
}

// Взмах: плавно поднял лапу, помахал, опустил
const waveAmount = t => Math.max(
  smooth(prog(t, 3.9, 4.4)) * (1 - smooth(prog(t, 5.9, 6.5))),
  smooth(prog(t, 10.4, 10.9)) * (1 - smooth(prog(t, 12.1, 12.7)))
);

function drawCharacter(t, ch) {
  const enter = prog(t, 2.0, 3.2);
  if (enter <= 0) return;
  const landing = t > 3.05 ? Math.exp(-(t - 3.05) * 7) * Math.sin((t - 3.05) * 18) : 0;
  const breath = Math.sin(t * 2.4);
  const sway = Math.sin(t * 1.9) * smooth(prog(t, 3.4, 4.2));
  const x = W / 2 + 10;
  const y = 1735 + (1 - backOut(enter)) * 260;
  const scale = 0.62 * lerp(0.7, 1, backOut(enter));

  // тень
  ctx.save();
  ctx.globalAlpha = 0.3 * enter; ctx.fillStyle = '#0a1a4a';
  ctx.beginPath(); ctx.ellipse(x, 1730, 250, 34, 0, 0, Math.PI * 2); ctx.fill();
  ctx.restore();

  const wave = waveAmount(t);
  ctx.save();
  ctx.globalAlpha = smooth(prog(t, 2.0, 2.45));
  ctx.translate(x, y);
  ctx.rotate(sway * 0.018);
  ctx.scale(scale * (1 + landing * 0.07), scale * (1 - landing * 0.09 + breath * 0.006));

  if (ch.type === 'parts') {
    ctx.translate(-940, -1898);
    drawRig(ch, {
      bodyDy: breath * 4, bodyRot: sway * 0.8,
      headRot: sway * 2.2 + wave * -3 + Math.sin(t * 3.3) * smooth(prog(t, 6.2, 7)) * 0.8,
      armL: lerp(3 + breath * 2, 95, wave),
      elbowL: wave * (-20 + 28 * Math.sin((t - 4) * 11)),
      armR: 4 + breath * 2 + 30 * smooth(prog(t, 9, 9.5)) * (1 - smooth(prog(t, 10.2, 10.8))),
      lid: blinkAt(t),
      open: (t > 4.3 && t < 5.1) || (t > 6.2 && t < 7.4) || (t > 9.1 && t < 9.9)
    });
  } else if (ch.type === 'flat') {
    const img = wave > 0.5 ? ch.wave : (t > 6.5 ? ch.idle : ch.main);
    const h = 1500, w = h * img.width / img.height;
    ctx.rotate(Math.sin((t - 4) * 9) * 0.035 * wave);
    ctx.drawImage(img, -w / 2, -h, w, h);
  } else {
    ctx.fillStyle = 'rgba(190,225,255,.75)';
    ctx.beginPath(); ctx.ellipse(0, -700, 420, 660, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#123a7a'; ctx.textAlign = 'center'; ctx.font = '150px Rostov, sans-serif';
    ctx.fillText('Ерошка', 0, -660);
  }
  ctx.restore();
}

/* ================= ЧАСТИЦЫ ================= */
function dotSprite(color) {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, color); r.addColorStop(0.45, color); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  return c;
}
const snowSprite = dotSprite('#ffffff');
const rnd = rand(2027);
const SNOW = Array.from({ length: 110 }, () => ({ x: rnd() * W, y: rnd() * H, s: 7 + rnd() * rnd() * 22, v: 60 + rnd() * 110, p: rnd() * 6.3 }));
const SPARKS = Array.from({ length: 34 }, (_, i) => ({ x: i % 2 ? 40 + rnd() * 240 : W - 280 + rnd() * 240, y: 120 + rnd() * 1450, s: 14 + rnd() * 30, p: rnd() * 6.3, d: rnd() * 1.4 }));
const CONFETTI = Array.from({ length: 60 }, () => ({ x: rnd() * W, v: 230 + rnd() * 250, d: rnd() * 1.6, p: rnd() * 6.3, c: ['#ffd36b', '#ff6f69', '#45d6b5', '#7fd4ff', '#ffffff'][Math.floor(rnd() * 5)] }));

function drawSnow(t, amount) {
  const count = Math.round(SNOW.length * amount);
  ctx.save();
  ctx.globalAlpha = 0.9 * smooth(prog(t, 0.2, 1.4));
  for (let i = 0; i < count; i++) {
    const f = SNOW[i];
    const y = (f.y + t * f.v) % (H + 40) - 20;
    const x = f.x + Math.sin(t * 0.9 + f.p) * 34;
    ctx.drawImage(snowSprite, x - f.s / 2, y - f.s / 2, f.s, f.s);
  }
  ctx.restore();
}
function star(x, y, r) {
  ctx.beginPath();
  ctx.moveTo(x, y - r);
  ctx.quadraticCurveTo(x, y, x + r, y); ctx.quadraticCurveTo(x, y, x, y + r);
  ctx.quadraticCurveTo(x, y, x - r, y); ctx.quadraticCurveTo(x, y, x, y - r);
  ctx.fill();
}
function drawEffects(t, theme) {
  const on = smooth(prog(t, 8.8, 9.8));
  if (!on) return;
  ctx.save();
  ctx.fillStyle = theme.spark;
  for (const s of SPARKS) {
    const pulse = Math.max(0, Math.sin((t - s.d) * 3.2 + s.p));
    ctx.globalAlpha = on * pulse;
    star(s.x, s.y, s.s * (0.5 + pulse * 0.6));
  }
  ctx.globalAlpha = 1;
  for (const c of CONFETTI) {
    const q = t - 9 - c.d;
    if (q < 0) continue;
    const y = -30 + q * c.v;
    if (y > H) continue;
    ctx.save();
    ctx.translate(c.x + Math.sin(q * 3 + c.p) * 44, y);
    ctx.rotate(q * 3 + c.p);
    ctx.fillStyle = c.c;
    ctx.fillRect(-7, -13 * Math.abs(Math.cos(q * 4 + c.p)), 14, 26 * Math.abs(Math.cos(q * 4 + c.p)));
    ctx.restore();
  }
  ctx.restore();
}

/* ================= НАДПИСИ ================= */
// Текст заранее рисуется в отдельный холст — так свечение не тормозит анимацию
function textSprite(text, size, theme, maxWidth) {
  const c = document.createElement('canvas');
  let g = c.getContext('2d');
  const font = s => `${s}px Rostov, "Trebuchet MS", sans-serif`;
  g.font = font(size);
  const measured = g.measureText(text).width;
  if (measured > maxWidth) size = Math.floor(size * maxWidth / measured);
  g.font = font(size);
  c.width = Math.ceil(g.measureText(text).width) + 120;
  c.height = Math.ceil(size * 1.5) + 90;
  g = c.getContext('2d');
  g.font = font(size); g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
  const x = c.width / 2, y = c.height / 2;
  g.shadowColor = 'rgba(5,12,45,.75)'; g.shadowBlur = 24; g.shadowOffsetY = 10;
  g.strokeStyle = theme.stroke; g.lineWidth = size * 0.16; g.strokeText(text, x, y);
  g.shadowColor = 'transparent';
  const grad = g.createLinearGradient(0, y - size / 2, 0, y + size / 2);
  grad.addColorStop(0, theme.text[0]); grad.addColorStop(1, theme.text[1]);
  g.fillStyle = grad; g.fillText(text, x, y);

  const glow = document.createElement('canvas'); glow.width = c.width; glow.height = c.height;
  const gg = glow.getContext('2d');
  gg.font = g.font; gg.textAlign = 'center'; gg.textBaseline = 'middle'; gg.lineJoin = 'round';
  gg.shadowColor = theme.glow; gg.shadowBlur = 46; gg.strokeStyle = theme.glow; gg.lineWidth = size * 0.13;
  gg.strokeText(text, x, y); gg.strokeText(text, x, y);
  return { main: c, glow };
}
function drawSprite(s, x, y, scale, glow) {
  if (scale <= 0.01) return;
  ctx.save();
  ctx.translate(x, y); ctx.scale(scale, scale);
  ctx.globalAlpha = glow;
  ctx.drawImage(s.glow, -s.glow.width / 2, -s.glow.height / 2);
  ctx.globalAlpha = clamp(scale);
  ctx.drawImage(s.main, -s.main.width / 2, -s.main.height / 2);
  ctx.restore();
}

/* ================= КАДР ================= */
// Фон + затемнение сверху и снизу, чтобы текст читался
function makeBackground(bg) {
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');
  g.drawImage(bg, 0, 0, W, H);
  const top = g.createLinearGradient(0, 0, 0, 800);
  top.addColorStop(0, 'rgba(8,16,55,.7)'); top.addColorStop(1, 'rgba(8,16,55,0)');
  g.fillStyle = top; g.fillRect(0, 0, W, 800);
  const bottom = g.createLinearGradient(0, 1640, 0, H);
  bottom.addColorStop(0, 'rgba(8,16,55,0)'); bottom.addColorStop(1, 'rgba(8,16,55,.75)');
  g.fillStyle = bottom; g.fillRect(0, 1640, W, H - 1640);
  return c;
}

function makeScene(name, themeKey, bg, logo, ch) {
  const theme = THEMES[themeKey];
  return {
    theme, back: makeBackground(bg), logo, ch,
    line1: textSprite('С Новым годом,', 116, theme, 940),
    line2: textSprite(`${name}!`, 200, theme, 940),
    sign: textSprite(CONFIG.signature, 52, theme, 900)
  };
}

function drawFrame(t, sc) {
  // фон заранее собран в один слой — так запись идёт плавно даже на слабых телефонах
  const fade = smooth(prog(t, 0, 1.2));
  if (fade < 1) { ctx.fillStyle = '#0c1e4d'; ctx.fillRect(0, 0, W, H); }
  ctx.globalAlpha = fade;
  ctx.drawImage(sc.back, 0, 0);
  ctx.globalAlpha = 1;

  drawCharacter(t, sc.ch);
  drawSnow(t, sc.theme.snow);
  drawEffects(t, sc.theme);

  if (sc.logo) {
    const a = smooth(prog(t, 0.8, 1.8));
    const lw = 340, lh = lw * sc.logo.height / sc.logo.width;
    ctx.save(); ctx.globalAlpha = a; ctx.drawImage(sc.logo, (W - lw) / 2, 28, lw, lh); ctx.restore();
  }

  const shine = 0.45 + 0.35 * Math.sin(t * 3) + 0.2 * smooth(prog(t, 11.5, 12.5));
  drawSprite(sc.line1, W / 2, 340, backOut(prog(t, 6.0, 6.8)), clamp(shine));
  drawSprite(sc.line2, W / 2, 500, backOut(prog(t, 6.7, 7.6)) * (1 + 0.018 * Math.sin(t * 4) * prog(t, 9, 10)), clamp(shine));
  drawSprite(sc.sign, W / 2, 1830, smooth(prog(t, 7.8, 8.8)), 0.35);
}

/* ================= СБОРКА MP4 ================= */
// Основной способ: кадры кодируются по одному (WebCodecs) и складываются в MP4.
// Работает и при открытии файла двойным кликом, не зависит от скорости устройства.
const H264 = ['avc1.640028', 'avc1.4d0028', 'avc1.42e028', 'avc1.640032'];
async function findH264() {
  if (!window.VideoEncoder || !window.VideoFrame || !window.Mp4Mux) return null;
  for (const codec of H264) {
    const config = { codec, width: W, height: H, bitrate: 8_000_000, framerate: CONFIG.fps, avc: { format: 'avc' } };
    try { if ((await VideoEncoder.isConfigSupported(config)).supported) return config; }
    catch (e) { console.warn(codec, e); }
  }
  return null;
}
const pause = () => new Promise(resolve => {          // setTimeout тормозит в свёрнутой вкладке
  const channel = new MessageChannel();
  channel.port1.onmessage = () => { channel.port1.close(); resolve(); };
  channel.port2.postMessage(0);
});
// Музыка: сначала AAC (играет везде), если браузер не умеет — Opus
async function encodeAudio(buffer) {
  if (!buffer || !window.AudioEncoder || !window.AudioData) return null;
  const rate = buffer.sampleRate;
  for (const [codec, spf] of [['mp4a.40.2', 1024], ['opus', 960]]) {
    const config = { codec, sampleRate: rate, numberOfChannels: 2, bitrate: 160_000 };
    try {
      if (!(await AudioEncoder.isConfigSupported(config)).supported) continue;
      const frames = [];
      let asc = null, failure = null;
      const encoder = new AudioEncoder({
        output(chunk, meta) {
          const d = meta?.decoderConfig?.description;
          if (d) asc = new Uint8Array(ArrayBuffer.isView(d) ? d.buffer.slice(d.byteOffset, d.byteOffset + d.byteLength) : d.slice(0));
          const data = new Uint8Array(chunk.byteLength);
          chunk.copyTo(data);
          frames.push({ data, ts: chunk.timestamp });
        },
        error(e) { failure = e; }
      });
      encoder.configure(config);
      const left = buffer.getChannelData(0), right = buffer.getChannelData(1), block = 4800;
      for (let i = 0; i < buffer.length; i += block) {
        const n = Math.min(block, buffer.length - i);
        const planar = new Float32Array(n * 2);
        planar.set(left.subarray(i, i + n), 0);
        planar.set(right.subarray(i, i + n), n);
        const data = new AudioData({ format: 'f32-planar', sampleRate: rate, numberOfFrames: n, numberOfChannels: 2, timestamp: Math.round(i * 1e6 / rate), data: planar });
        encoder.encode(data);
        data.close();
      }
      await encoder.flush();
      encoder.close();
      if (failure) throw failure;
      const opus = codec === 'opus';
      if (!frames.length || (!opus && !asc)) continue;
      return { frames, sampleRate: rate, channels: 2, asc, opus, samplesPerFrame: spf };
    } catch (e) { console.warn(codec, e); }
  }
  return null;
}

async function encodeMp4(config, scene, myJob) {
  const video = [];
  let avcC = null, failure = null;
  const encoder = new VideoEncoder({
    output(chunk, meta) {
      if (meta?.decoderConfig?.description) {
        const d = meta.decoderConfig.description;
        avcC = new Uint8Array(ArrayBuffer.isView(d) ? d.buffer.slice(d.byteOffset, d.byteOffset + d.byteLength) : d.slice(0));
      }
      const data = new Uint8Array(chunk.byteLength);
      chunk.copyTo(data);
      video.push({ data, ts: chunk.timestamp, dur: chunk.duration || 1e6 / CONFIG.fps, key: chunk.type === 'key' });
    },
    error(e) { failure = e; }
  });
  try {
    encoder.configure(config);
    const total = Math.round(CONFIG.duration * CONFIG.fps);
    for (let i = 0; i < total; i++) {
      while (encoder.encodeQueueSize > 8 && !failure) await pause();
      if (myJob.cancelled) return null;
      if (failure) throw failure;
      drawFrame(i / CONFIG.fps, scene);
      const frame = new VideoFrame(canvas, { timestamp: Math.round(i * 1e6 / CONFIG.fps), duration: Math.round(1e6 / CONFIG.fps) });
      encoder.encode(frame, { keyFrame: i % (CONFIG.fps * 2) === 0 });
      frame.close();
      bar.style.width = `${(i + 1) / total * 100}%`;
      if (i % 3 === 0) await pause();
    }
    await encoder.flush();
    if (failure) throw failure;
    if (!avcC || !video.length) throw new Error('кодировщик не вернул данные');
    const audio = await encodeAudio(await Sound.renderCard(CONFIG.duration));
    if (!audio) return null;                    // без музыки не отдаём — пробуем запись
    return new Blob([Mp4Mux({ width: W, height: H, video, avcC, audio })], { type: 'video/mp4' });
  } finally {
    if (encoder.state !== 'closed') encoder.close();
  }
}

/* ================= ЗАПАСНОЙ СПОСОБ: ЗАПИСЬ ================= */
const FORMATS = [
  'video/mp4;codecs=avc1.640028', 'video/mp4;codecs=avc1.4d0028', 'video/mp4',
  'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'
];
function makeRecorder(music, myJob) {
  if (!window.MediaRecorder || !canvas.captureStream) return null;
  const stream = canvas.captureStream(CONFIG.fps);
  const AC = window.AudioContext || window.webkitAudioContext;
  if (music && AC) {
    const ac = new AC(), out = ac.createMediaStreamDestination(), src = ac.createBufferSource();
    src.buffer = music; src.connect(out);
    stream.addTrack(out.stream.getAudioTracks()[0]);
    myJob.startMusic = () => { ac.resume(); src.start(); };
  }
  for (const type of FORMATS) {
    if (!MediaRecorder.isTypeSupported(type)) continue;
    try { return new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 8_000_000 }); }
    catch (e) { console.warn(type, e); }
  }
  stream.getTracks().forEach(track => track.stop());
  return null;
}

let job = null;          // текущая анимация
let videoURL = null;
let current = null;      // { name, theme }

function setStatus(text, bad = false) { statusBox.textContent = text; statusBox.classList.toggle('bad', bad); }

function resetResult() {
  cancelJob();
  if (videoURL) { URL.revokeObjectURL(videoURL); videoURL = null; }
  preview.pause(); preview.removeAttribute('src'); preview.load();
  preview.hidden = true; canvas.hidden = false;
  btnDownload.hidden = btnShare.hidden = btnRetry.hidden = true;
  bar.style.width = '0'; $('progress').hidden = false;
  setStatus('');
}
function cancelJob() {
  if (!job) return;
  const j = job; job = null;
  j.cancelled = true;
  cancelAnimationFrame(j.raf);
  if (j.recorder && j.recorder.state !== 'inactive') j.recorder.stop();
  if (j.recorder) j.recorder.stream.getTracks().forEach(track => track.stop());
}
function fail(message) {
  cancelJob();
  $('result-title').textContent = 'Ой, не получилось';
  $('progress').hidden = true;
  btnRetry.hidden = false;
  setStatus(message, true);
}

async function create(name, themeKey) {
  current = { name, theme: themeKey };
  resetResult();
  screenForm.hidden = true; screenResult.hidden = false;
  $('result-title').textContent = 'Ерошка колдует над открыткой…';
  window.scrollTo({ top: 0 });
  const myJob = job = { cancelled: false };

  await loadFont();
  const [bg, logo, ch] = await Promise.all([image(THEMES[themeKey].bg), image('assets/logo.png'), loadCharacter()]);
  if (myJob.cancelled) return;
  if (!bg) return fail('Не удалось загрузить фон. Проверь папку assets/backgrounds.');
  const scene = makeScene(name, themeKey, bg, logo, ch);
  drawFrame(0, scene);

  const config = await findH264();
  if (myJob.cancelled) return;
  if (config) {
    setStatus('Собираю видео в MP4…');
    try {
      const blob = await encodeMp4(config, scene, myJob);
      if (myJob.cancelled) return;
      if (blob) { job = null; return showResult(blob, name); }
      bar.style.width = '0';
    } catch (e) {
      console.warn('WebCodecs не справился, переключаюсь на запись', e);
      if (myJob.cancelled) return;
      bar.style.width = '0';
    }
  }

  let recorder = null;
  try {
    ctx.getImageData(0, 0, 1, 1);          // проверка, что canvas разрешено записывать
    const music = await Sound.renderCard(CONFIG.duration);
    if (myJob.cancelled) return;
    recorder = makeRecorder(music, myJob);
  } catch (e) {
    if (e.name === 'SecurityError') return fail('Открой однофайловую версию «Eroshka.html»: из папки напрямую браузер запрещает запись.');
    console.error(e);
  }
  myJob.recorder = recorder;
  const chunks = [];
  if (recorder) {
    recorder.ondataavailable = e => { if (e.data.size) chunks.push(e.data); };
    recorder.onerror = e => { console.error(e); if (!myJob.cancelled) fail('Во время записи произошла ошибка. Попробуй ещё раз.'); };
    recorder.onstop = () => { if (!myJob.cancelled) finish(chunks, recorder.mimeType, name); };
    try { recorder.start(1000); myJob.startMusic?.(); }
    catch (e) { console.error(e); return fail('Браузер не смог начать запись. Попробуй Chrome, Яндекс Браузер или Safari свежей версии.'); }
    setStatus('Записываю видео — не сворачивай вкладку.');
  } else {
    setStatus('Этот браузер не умеет записывать видео. Открытку можно посмотреть, а для скачивания открой сайт в Chrome или Safari свежей версии.', true);
  }

  let start = null;
  const tick = now => {
    if (myJob.cancelled) return;
    if (start === null) start = now;
    const t = Math.min((now - start) / 1000, CONFIG.duration);
    drawFrame(t, scene);
    bar.style.width = `${t / CONFIG.duration * 100}%`;
    if (t < CONFIG.duration) { myJob.raf = requestAnimationFrame(tick); return; }
    if (recorder) recorder.stop();
    else { $('result-title').textContent = 'Открытка готова!'; btnRetry.hidden = false; }
  };
  myJob.raf = requestAnimationFrame(tick);
}

function fileSlug(name) { return name.replace(/[^A-Za-zА-Яа-яЁё0-9]+/g, '-').replace(/^-|-$/g, '') || 'drugu'; }

function finish(chunks, mimeType, name) {
  job.recorder.stream.getTracks().forEach(track => track.stop());
  job = null;
  const type = mimeType.split(';')[0] || 'video/webm';
  showResult(new Blob(chunks, { type }), name);
}

function showResult(blob, name) {
  const type = blob.type;
  const ext = type.includes('mp4') ? 'mp4' : 'webm';
  if (blob.size < 10000) return fail('Видео получилось пустым. Не переключай вкладку во время записи и попробуй ещё раз.');

  videoURL = URL.createObjectURL(blob);
  const fileName = `Pozdravlenie-ot-Eroshki-${fileSlug(name)}.${ext}`;
  preview.src = videoURL;
  preview.muted = Sound.muted;
  preview.hidden = false; canvas.hidden = true;
  window.stopPageMusic?.();
  preview.play().catch(() => { preview.muted = true; preview.play().catch(() => {}); });

  btnDownload.href = videoURL; btnDownload.download = fileName;
  btnDownload.textContent = `Скачать видео (${ext.toUpperCase()})`;
  btnDownload.hidden = false;

  const file = window.File ? new File([blob], fileName, { type }) : null;
  if (file && navigator.canShare && navigator.canShare({ files: [file] })) {
    btnShare.hidden = false;
    btnShare.onclick = () => navigator.share({ files: [file], title: 'Поздравление от Ерошки' }).catch(() => {});
  }
  $('progress').hidden = true;
  $('result-title').textContent = 'Открытка готова! 🎉';
  setStatus(ext === 'mp4' ? '' : 'Твой браузер записывает в формате WebM. Для MP4 открой сайт в свежем Chrome или Safari.');
}

// Если вкладку свернули, браузер останавливает анимацию и видео портится
document.addEventListener('visibilitychange', () => {
  if (document.hidden && job && job.recorder) fail('Запись прервалась: вкладку свернули. Нажми «Попробовать ещё раз».');
});

/* ================= ФОРМА ================= */
function checkName(raw) {
  const name = raw.replace(/\s+/g, ' ').trim();
  if (!name) return { error: 'Напиши, пожалуйста, кого поздравляем.' };
  if (name.length > 20) return { error: 'Слишком длинное имя — не больше 20 символов.' };
  if (!/^[A-Za-zА-Яа-яЁё][A-Za-zА-Яа-яЁё \-]*$/.test(name)) return { error: 'В имени могут быть только буквы, пробел и дефис.' };
  return { name: name.replace(/(^|[ \-])([a-zа-яё])/g, (m, sep, ch) => sep + ch.toUpperCase()) };
}
function showError(text) { errorBox.textContent = text; nameInput.setAttribute('aria-invalid', text ? 'true' : 'false'); }

form.addEventListener('submit', e => {
  e.preventDefault();
  const result = checkName(nameInput.value);
  if (result.error) { showError(result.error); nameInput.focus(); return; }
  showError('');
  create(result.name, new FormData(form).get('theme'));
});
nameInput.addEventListener('input', () => showError(''));

function backToForm(clear) {
  resetResult();
  screenResult.hidden = true; screenForm.hidden = false;
  if (clear) form.reset();
  showError('');
  window.scrollTo({ top: 0 });
  nameInput.focus(); nameInput.select();
}
$('rename').addEventListener('click', () => backToForm(false));
$('again').addEventListener('click', () => backToForm(true));
btnRetry.addEventListener('click', () => create(current.name, current.theme));

/* ================= СНЕГ НА СТРАНИЦЕ ================= */
(() => {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const c = $('page-snow'), g = c.getContext('2d');
  let flakes = [], last = 0;
  const resize = () => {
    c.width = innerWidth; c.height = innerHeight;
    const n = Math.min(70, Math.round(innerWidth / 18));
    flakes = Array.from({ length: n }, () => ({ x: Math.random() * c.width, y: Math.random() * c.height, r: 1 + Math.random() * 3, v: 18 + Math.random() * 35, p: Math.random() * 6 }));
  };
  const loop = now => {
    requestAnimationFrame(loop);
    const dt = (now - last) / 1000;
    if (dt < 1 / 30 || job) return;        // во время записи не отвлекаем устройство
    last = now;
    g.clearRect(0, 0, c.width, c.height);
    g.fillStyle = 'rgba(255,255,255,.75)';
    for (const f of flakes) {
      f.y = (f.y + f.v * Math.min(dt, 0.1)) % (c.height + 8);
      g.beginPath(); g.arc(f.x + Math.sin(now / 1400 + f.p) * 16, f.y, f.r, 0, 6.3); g.fill();
    }
  };
  addEventListener('resize', resize);
  resize(); requestAnimationFrame(loop);
})();

loadCharacter();
