'use strict';
/* Живой Ерошка на главной странице и прочие праздничные «фишечки» */
(() => {
  const canvasEl = $('hero-canvas'), g = canvasEl.getContext('2d');
  const bubble = $('bubble');
  const FX = 320, FY = 760, S = 0.34;

  const GAGS = [
    { id: 'wave',   dur: 2.4, sound: 'bells',  say: 'Привет! Я Ерошка. Нажми ещё!' },
    { id: 'salto',  dur: 1.7, sound: 'whoosh', say: 'Оп-ля! Деревянное сальто!' },
    { id: 'dance',  dur: 3.0, sound: 'dance',  say: 'Танец весёлой коряги! ♫' },
    { id: 'sneeze', dur: 2.6, sound: 'sneeze', say: 'А-а-апчхи! Кто насыпал мне снега в нос?' },
    { id: 'bonk',   dur: 2.8, sound: 'whoosh', say: 'Ой! Это был не подарок…' },
    { id: 'sleep',  dur: 4.2, sound: 'snore',  say: 'Хр-р… оливье… хр-р…' },
    { id: 'cool',   dur: 3.4, sound: 'cool',   say: 'Когда купил все подарки ещё в ноябре 😎' },
    { id: 'gift',   dur: 3.2, sound: 'tada',   say: 'Это тебе! Внутри — хорошее настроение.' },
    { id: 'spin',   dur: 1.8, sound: 'boing',  say: 'Кручусь, как ёлочная игрушка!' },
    { id: 'flake',  dur: 3.2, sound: 'bells',  say: 'Сейчас поймаю самую вкусную снежинку…' },
    { id: 'lights', dur: 3.6, sound: 'magic',  say: 'Кто повесил на меня гирлянду?' },
    { id: 'salute', dur: 3.6, sound: 'tada',   say: 'Репетируем салют! Ба-бах!' },
    { id: 'peek',   dur: 3.4, sound: 'boing',  say: 'Я спрятался. Меня не видно…' }
  ];
  let gag = null, started = 0, queue = [], clicked = false, lastAction = performance.now();
  let particles = [], talkUntil = 0, bubbleTimer = 0, fired = {};

  function say(text, ms = 3200) {
    bubble.textContent = text;
    bubble.classList.remove('show'); void bubble.offsetWidth; bubble.classList.add('show');
    talkUntil = performance.now() + 1200;
    clearTimeout(bubbleTimer);
    bubbleTimer = setTimeout(() => bubble.classList.remove('show'), ms);
  }
  let loud = false;
  const sfx = name => { if (loud) Sound.play(name); };
  function play(next, byUser) {
    loud = byUser;
    gag = next; started = performance.now(); fired = {};
    say(next.say, next.dur * 1000 + 700);
    if (byUser) Sound.play(next.sound);
  }
  function nextGag() {
    if (!queue.length) queue = GAGS.map((_, i) => i).sort(() => Math.random() - 0.5);
    if (!clicked) { clicked = true; return GAGS[0]; }
    let i = queue.pop();
    if (GAGS[i] === gag && queue.length) i = queue.pop();
    return GAGS[i];
  }
  $('hero-button').addEventListener('click', () => {
    lastAction = performance.now();
    play(nextGag(), true);
  });

  const once = key => !fired[key] && (fired[key] = true);
  function burst(x, y, n, colors, speed, gravity) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, v = speed * (0.3 + Math.random());
      particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, g: gravity, life: 1.2, r: 3 + Math.random() * 6, c: colors[i % colors.length] });
    }
  }
  function label(text, x, y, size, color = '#fff') {
    g.font = `${size}px Rostov, sans-serif`; g.textAlign = 'center';
    g.lineWidth = 6; g.strokeStyle = '#123a7a'; g.strokeText(text, x, y);
    g.fillStyle = color; g.fillText(text, x, y);
  }
  // пиксельные «крутые» очки, рисуются в координатах головы
  function shades(drop) {
    return c => {
      const u = 40, y = 560 - (1 - drop) * 620;
      c.fillStyle = '#111';
      c.fillRect(720, y, 640, u);
      [[840, 1, 9], [880, 2, 7], [920, 3, 5]].forEach(([x, row, w]) => c.fillRect(x, y + row * u, w * u, u));
      c.fillStyle = '#fff';
      [[920, 1], [960, 2], [1000, 1], [1040, 2]].forEach(([x, row]) => c.fillRect(x, y + row * u, u, u));
    };
  }

  function frame(now) {
    requestAnimationFrame(frame);
    if (screenForm.hidden || !character) return;
    const s = now / 1000;
    const t = gag ? (now - started) / 1000 : 0;
    if (gag && t > gag.dur) gag = null;
    if (gag) lastAction = now;
    else if (now - lastAction > 4500) {                 // сам показывает приколы, без звука
      lastAction = now;
      play(nextGag(), false);
    }

    const breath = Math.sin(s * 2.4), sway = Math.sin(s * 1.6);
    const pose = { bodyDy: breath * 5, bodyRot: sway, headRot: sway * 2.5, armL: 4 + breath * 3, elbowL: 0, armR: 4 + breath * 3, legL: 0, legR: 0, lid: 0, open: now < talkUntil && Math.sin(s * 22) > 0, face: null };
    const blink = (s % 4.3) / 0.22;
    if (blink < 1) pose.lid = Math.sin(blink * Math.PI);
    let y = 0, rot = 0, sx = 1, sy = 1 + breath * 0.006, over = null;
    const k = gag ? t / gag.dur : 0;
    const ease = Math.min(1, t / 0.3) * Math.min(1, Math.max(0, (gag ? gag.dur - t : 0)) / 0.3);

    switch (gag && gag.id) {
      case 'wave':
        pose.armL = 4 + 91 * ease; pose.elbowL = ease * (-20 + 28 * Math.sin(t * 11)); pose.headRot = -4 * ease;
        break;
      case 'salto': {
        if (t < 0.25) { sy = 1 - t * 0.6; sx = 1 + t * 0.4; break; }
        const u = Math.min(1, (t - 0.25) / 0.95);
        y = -110 * 4 * u * (1 - u); rot = -Math.PI * 2 * smooth(u);
        pose.armL = 95 * Math.sin(u * Math.PI); pose.legL = 35 * Math.sin(u * Math.PI); pose.legR = -35 * Math.sin(u * Math.PI);
        if (u >= 1) { const l = Math.exp(-(t - 1.2) * 9) * Math.cos((t - 1.2) * 24); sy = 1 - 0.16 * l; sx = 1 + 0.12 * l; if (once('land')) { sfx('bonk'); burst(FX, FY - 8, 24, ['#fff', '#cfe8ff'], 160, 200); } }
        break;
      }
      case 'dance': {
        const beat = Math.sin(t * Math.PI / 0.24);
        pose.armL = 55 + 45 * beat * ease; pose.armR = 45 - 40 * beat * ease; pose.elbowL = 25 * beat;
        pose.legL = 18 * Math.max(0, beat); pose.legR = -18 * Math.max(0, -beat);
        pose.headRot = 9 * beat * ease; pose.bodyRot = -5 * beat * ease; y = -18 * Math.abs(beat) * ease;
        over = () => [0, 1, 2].forEach(i => { const u = (t * 0.6 + i / 3) % 1; g.globalAlpha = Math.sin(u * Math.PI); label(i % 2 ? '♫' : '♪', 90 + i * 230, 420 - u * 260, 56, '#ffd36b'); g.globalAlpha = 1; });
        break;
      }
      case 'sneeze':
        if (t < 0.75) { pose.headRot = -13 * (t / 0.75); pose.open = true; pose.lid = 1; }
        else if (t < 1.3) { pose.headRot = 15; sy = 0.92; sx = 1.06; pose.lid = 1; pose.open = true; if (once('snow')) burst(FX + 60, 520, 70, ['#fff', '#cfe8ff', '#9fd8ff'], 330, 260); }
        break;
      case 'bonk': {
        const hit = 0.7, headY = 230;
        if (t < hit) { const u = t / hit; over = () => { g.fillStyle = '#fff'; g.beginPath(); g.arc(FX, -60 + (headY + 60) * u * u, 46, 0, 6.3); g.fill(); }; pose.headRot = -3; }
        else {
          if (once('hit')) { sfx('bonk'); burst(FX, headY, 45, ['#fff', '#e3f3ff'], 260, 500); say('Ой! Это был не подарок…'); }
          const q = t - hit, l = Math.exp(-q * 6) * Math.cos(q * 20); sy = 1 - 0.18 * l; sx = 1 + 0.12 * l;
          pose.headRot = 9 * Math.sin(t * 7) * ease; pose.lid = q < 0.6 ? 1 : 0;
          over = () => [0, 1, 2].forEach(i => { const a = t * 5 + i * 2.1; label('★', FX + Math.cos(a) * 110, 215 + Math.sin(a) * 30, 38, '#ffd36b'); });
        }
        break;
      }
      case 'sleep':
        if (t < 2.9) {
          pose.lid = 1; pose.headRot = 13 * smooth(Math.min(1, t)) + 2 * Math.sin(t * 2.8); pose.open = Math.sin(t * 2.8) > 0.6;
          over = () => [0, 1, 2].forEach(i => { const u = (t * 0.45 + i / 3) % 1; g.globalAlpha = Math.sin(u * Math.PI); label('Z', 430 + u * 110, 260 - u * 150, 30 + u * 40, '#cfe8ff'); g.globalAlpha = 1; });
        } else {
          if (once('wake')) { sfx('boing'); say('А?! Что?! Уже Новый год?', 2000); }
          const u = Math.min(1, (t - 2.9) / 0.5); y = -70 * 4 * u * (1 - u); pose.open = true; pose.armL = 95 * ease; pose.armR = 90 * ease;
        }
        break;
      case 'cool': {
        const drop = Math.min(1, t / 1);
        pose.face = shades(drop); pose.lid = 0;
        if (drop >= 1) { pose.headRot = -5; pose.armR = 70 * ease; if (once('ding')) sfx('magic'); }
        break;
      }
      case 'gift': {
        const u = Math.min(1, t / 0.7), open = t > 1.6;
        pose.armL = 55 * ease; pose.elbowL = 40 * ease; pose.open = open || pose.open;
        if (open && once('open')) { sfx('magic'); burst(500, 600, 90, ['#ffd36b', '#ff6f69', '#45d6b5', '#7fd4ff'], 360, 380); }
        over = () => {
          const bx = 500, by = -80 + 720 * backOut(u) + (open ? 0 : Math.sin(t * 30) * 3 * (t > 1 ? 1 : 0));
          g.fillStyle = '#d9413f'; g.fillRect(bx - 55, by, 110, 90);
          g.fillStyle = '#ffd36b'; g.fillRect(bx - 11, by, 22, 90);
          g.save(); g.translate(bx, by - (open ? Math.min(1, (t - 1.6) * 3) * 90 : 0)); g.rotate(open ? 0.35 : 0);
          g.fillStyle = '#f0625a'; g.fillRect(-64, -22, 128, 26); g.fillStyle = '#ffd36b'; g.fillRect(-11, -22, 22, 26);
          g.beginPath(); g.ellipse(-20, -34, 20, 12, 0.5, 0, 6.3); g.ellipse(20, -34, 20, 12, -0.5, 0, 6.3); g.fill(); g.restore();
        };
        break;
      }
      case 'flake': {
        const eat = 2.1, u = Math.min(1, t / eat);
        if (t < eat) {
          pose.headRot = -11 * ease + 4 * Math.sin(t * 4); pose.open = t > 0.8;
          over = () => { const x = FX + 70 + Math.sin(t * 5) * 70 * (1 - u), y2 = 40 + 400 * u; g.save(); g.translate(x, y2); g.rotate(t * 3); label('❄', 0, 18, 56, '#e8f8ff'); g.restore(); };
        } else {
          if (once('eat')) { sfx('pop'); burst(FX + 62, 440, 26, ['#fff', '#9fd8ff', '#ffd36b'], 170, 100); say('Ммм! Вкус декабря!', 1700); }
          y = -40 * Math.abs(Math.sin((t - eat) * 7)) * ease; pose.armL = 80 * ease; pose.armR = 70 * ease;
        }
        break;
      }
      case 'lights': {
        const n = Math.min(26, Math.floor(t * 18));
        pose.headRot = 6 * Math.sin(t * 3) * ease; pose.armL = 45 * ease; pose.armR = 45 * ease;
        if (t > 2.2 && once('like')) { sfx('bells'); say('…Хотя знаете, мне идёт!', 1700); }
        over = () => {
          let px = 0, py = 0;
          for (let i = 0; i < n; i++) {
            const u = i / 25, x = FX + 8 + Math.sin(u * Math.PI * 5) * (175 - u * 70), yy = 195 + u * 460 + y;
            if (i) { g.strokeStyle = '#2f7d55'; g.lineWidth = 4; g.beginPath(); g.moveTo(px, py); g.lineTo(x, yy); g.stroke(); }
            px = x; py = yy;
            const col = ['#ffd36b', '#ff6f69', '#6fe3d0', '#7fd4ff'][(i + Math.floor(t * 5)) % 4];
            g.save(); g.shadowColor = col; g.shadowBlur = 18; g.fillStyle = col; g.beginPath(); g.arc(x, yy, 10, 0, 6.3); g.fill(); g.restore();
          }
        };
        break;
      }
      case 'salute': {
        [[0.2, 110, 210], [0.9, 530, 160], [1.6, 160, 110], [2.2, 480, 260]].forEach(([at, x, yy], i) => {
          if (t > at && once('s' + i)) { sfx('pop'); burst(x, yy, 46, [['#ffd36b', '#fff'], ['#ff6f69', '#ffd36b'], ['#6fe3d0', '#fff'], ['#7fd4ff', '#ff9ad5']][i], 230, 140); }
        });
        pose.armL = (80 + 15 * Math.sin(t * 9)) * ease; pose.armR = (75 - 15 * Math.sin(t * 9)) * ease;
        pose.headRot = -7 * ease; pose.open = Math.sin(t * 8) > 0; y = -26 * Math.abs(Math.sin(t * 5)) * ease;
        break;
      }
      case 'peek': {
        // прячется за сугроб и внезапно выскакивает
        const hide = smooth(Math.min(1, t / 0.6)), jump = 2.2;
        if (t < jump) { y = 330 * hide; pose.headRot = 5 * Math.sin(t * 6); }
        else {
          if (once('boo')) { sfx('tada'); say('БУ! А вот и я!', 1500); }
          const u = Math.min(1, (t - jump) / 0.6); y = 330 * (1 - backOut(u)) - 60 * Math.sin(u * Math.PI); pose.open = true; pose.armL = 95 * ease; pose.armR = 90 * ease;
        }
        const snow = smooth(Math.min(1, t / 0.4)) * smooth(Math.min(1, Math.max(0, 3.4 - t) / 0.4));
        over = () => {
          const base = 830 - 240 * snow;
          const fill = g.createLinearGradient(0, base - 60, 0, 800);
          fill.addColorStop(0, '#ffffff'); fill.addColorStop(1, '#9fc4ee');
          g.fillStyle = fill;
          g.beginPath(); g.moveTo(40, 800); g.quadraticCurveTo(90, base - 30, 220, base + 20); g.quadraticCurveTo(320, base - 90, 430, base + 10); g.quadraticCurveTo(560, base - 40, 610, 800); g.fill();
        };
        break;
      }
      case 'spin':
        sx = Math.cos(k * Math.PI * 6); y = -50 * Math.sin(k * Math.PI); pose.armL = 95 * ease; pose.armR = 80 * ease;
        break;
    }

    g.clearRect(0, 0, canvasEl.width, canvasEl.height);
    if (character.type === 'parts') {
      g.save();
      g.translate(FX, FY - 320 + y); g.rotate(rot); g.translate(0, 320);
      g.scale(S * sx, S * sy); g.translate(-940, -1898);
      pen = g; drawRig(character, pose); pen = ctx;
      g.restore();
    } else if (character.type === 'flat') {
      const h = 640, w = h * character.main.width / character.main.height;
      g.save(); g.translate(FX, FY - h / 2 + y); g.rotate(rot + sway * 0.02); g.scale(sx, sy);
      g.drawImage(gag && gag.id === 'wave' ? character.wave : character.main, -w / 2, -h / 2, w, h); g.restore();
    }
    if (over) over();

    const dt = 1 / 60;
    particles = particles.filter(p => (p.life -= dt) > 0);
    for (const p of particles) {
      p.vy += p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt;
      g.globalAlpha = Math.min(1, p.life * 2); g.fillStyle = p.c;
      g.beginPath(); g.arc(p.x, p.y, p.r, 0, 6.3); g.fill();
    }
    g.globalAlpha = 1;
  }
  loadCharacter().then(() => { requestAnimationFrame(frame); setTimeout(() => say('Привет! Нажми на меня!'), 700); });

  /* ---------- кнопки звука и музыки ---------- */
  const soundBtn = $('sound-toggle'), musicBtn = $('music-toggle');
  const paintSound = () => { soundBtn.textContent = Sound.muted ? '🔇' : '🔊'; soundBtn.setAttribute('aria-pressed', String(!Sound.muted)); };
  soundBtn.addEventListener('click', () => { Sound.setMuted(!Sound.muted); paintSound(); if (Sound.muted) stopMusic(); else Sound.play('pop'); });
  paintSound();

  let music = null;
  function stopMusic() { if (music) music.pause(); musicBtn.classList.remove('on'); musicBtn.setAttribute('aria-pressed', 'false'); }
  window.stopPageMusic = stopMusic;
  musicBtn.addEventListener('click', () => {
    if (music && !music.paused) return stopMusic();
    if (!music) { music = new Audio(asset('assets/music.mp3')); music.loop = true; music.volume = 0.45; }
    music.play().then(() => { musicBtn.classList.add('on'); musicBtn.setAttribute('aria-pressed', 'true'); }).catch(e => console.warn(e));
  });

  document.addEventListener('click', e => {
    if (e.target.closest('.theme')) Sound.play('pop');
    else if (e.target.closest('#create')) Sound.play('magic');
    else if (e.target.closest('.btn:not(#wish-btn)')) Sound.play('pop');
  });

  /* ---------- пожелание от Ерошки ---------- */
  const WISHES = [
    'Пусть в новом году чудеса случаются даже по понедельникам!',
    'Желаю, чтобы носки всегда находили свою пару.',
    'Пусть салат не кончается раньше праздников!',
    'Желаю тёплых объятий — и чтобы без занозы. Это я про себя.',
    'Пусть все загаданные желания дойдут без задержек.',
    'Желаю друзей, которые приходят с пирогами.',
    'Пусть будильник в новом году будет добрее.',
    'Желаю столько радости, сколько веточек у меня на рогах, и ещё чуть-чуть!'
  ];
  let lastWish = -1;
  $('wish-btn').addEventListener('click', () => {
    let i; do { i = Math.floor(Math.random() * WISHES.length); } while (i === lastWish);
    lastWish = i;
    const box = $('wish');
    box.textContent = WISHES[i];
    box.classList.remove('show'); void box.offsetWidth; box.classList.add('show');
    Sound.play('bells');
  });

  /* ---------- до Нового года ---------- */
  function countdown() {
    const now = new Date();
    const left = new Date(now.getFullYear() + 1, 0, 1) - now;
    const holidays = now.getMonth() === 0 && now.getDate() <= 8;
    $('countdown').hidden = holidays;
    $('holiday').hidden = !holidays;
    const parts = [left / 864e5, left / 36e5 % 24, left / 6e4 % 60, left / 1e3 % 60].map(Math.floor);
    ['cd-d', 'cd-h', 'cd-m', 'cd-s'].forEach((id, i) => { $(id).textContent = String(parts[i]).padStart(2, '0'); });
  }
  countdown(); setInterval(countdown, 1000);
})();
