(() => {
  'use strict';

  const canvas = document.getElementById('gameCanvas');
  const ctx = canvas.getContext('2d');
  const stage = document.getElementById('stage');
  const hud = document.getElementById('hud');
  const overlay = document.getElementById('screenOverlay');
  const homeScreen = document.getElementById('homeScreen');
  const levelScreen = document.getElementById('levelScreen');
  const pauseScreen = document.getElementById('pauseScreen');
  const resultScreen = document.getElementById('resultScreen');
  const buttons = {
    start: document.getElementById('startButton'),
    pause: document.getElementById('pauseButton'),
    resume: document.getElementById('resumeButton'),
    retry: document.getElementById('retryButton'),
    title: document.getElementById('titleButton'),
    sound: document.getElementById('soundButton')
  };
  const ui = {
    timer: document.getElementById('timerText'), wave: document.getElementById('waveText'),
    healthFill: document.getElementById('healthFill'), health: document.getElementById('healthText'),
    level: document.getElementById('levelText'), xp: document.getElementById('xpText'),
    xpFill: document.getElementById('xpFill'), skills: document.getElementById('skillRow'),
    dawnProgress: document.querySelector('.dawn-progress'), dawnFill: document.getElementById('dawnFill'), dawnPercent: document.getElementById('dawnPercent'),
    toast: document.getElementById('toast'), options: document.getElementById('upgradeOptions'),
    resultEyebrow: document.getElementById('resultEyebrow'), resultIcon: document.getElementById('resultIcon'),
    resultTitle: document.getElementById('resultTitle'), resultSubtitle: document.getElementById('resultSubtitle'),
    resultTime: document.getElementById('resultTime'), resultKills: document.getElementById('resultKills'),
    resultLevel: document.getElementById('resultLevel')
  };

  const TAU = Math.PI * 2;
  const RUN_LENGTH = 150;
  const foods = [
    { icon: '🍙', name: 'おにぎり', xp: 8, color: '#a8e8c8', weight: 0.64 },
    { icon: '🍕', name: 'ピザトースト', xp: 22, color: '#ffd27a', weight: 0.27 },
    { icon: '🍜', name: '深夜ラーメン', xp: 50, color: '#ee9bdf', weight: 0.09 }
  ];
  const skillBook = [
    { id: 'keys', name: 'キーキャップ連射', short: 'キー連射', icon: '⌨', description: ['近くの敵へキーを自動連射', '弾速と威力がアップ', '連射速度がアップ', 'さらに弾速・威力アップ', '超高速連射！'], max: 5 },
    { id: 'coffee', name: 'カフェイン波動', short: 'カフェイン', icon: '☕', description: ['周囲を波動で吹き飛ばす', '範囲と威力がアップ', '波動の間隔が短縮', 'さらに範囲と威力アップ', 'ほぼ途切れない波動！'], max: 5 },
    { id: 'notes', name: 'レジュメ旋風', short: 'レジュメ', icon: '▤', description: ['レジュメが周囲を旋回する', '旋回する紙が1枚増える', '旋回速度がアップ', 'さらに紙が1枚増える', '紙吹雪で敵を圧倒！'], max: 5 },
    { id: 'lan', name: 'LANケーブル鞭', short: 'LAN鞭', icon: '⌁', description: ['前方へケーブルを振る', '威力とリーチがアップ', '振る速度がアップ', 'さらに威力とリーチアップ', '超ロングリーチ！'], max: 5 },
    { id: 'snack', name: '集中力ブースト', short: '集中力', icon: '✦', description: ['最大HPと移動速度が少し上昇', 'さらに最大HPと移動速度上昇', '夜食を引き寄せる範囲が拡大', 'さらにHP・移動速度アップ', '集中力、限界突破！'], max: 5 }
  ];

  let width = 800;
  let height = 520;
  let pixelRatio = 1;
  let mode = 'title';
  let lastFrame = 0;
  let game = null;
  let toastTimer = 0;
  let soundOn = false;
  let audioContext = null;
  let musicBus = null;
  let musicTimer = null;
  let musicStep = 0;
  let nextMusicTime = 0;
  let touchVector = { x: 0, y: 0 };
  const keysDown = new Set();
  const props = [];

  function resize() {
    const rect = stage.getBoundingClientRect();
    width = Math.max(320, rect.width || 800);
    height = Math.max(320, rect.height || 520);
    pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * pixelRatio);
    canvas.height = Math.round(height * pixelRatio);
    canvas.style.width = width + 'px';
    canvas.style.height = height + 'px';
    ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    buildProps();
    if (game) {
      game.player.x = clamp(game.player.x, 30, width - 30);
      game.player.y = clamp(game.player.y, 45, height - 45);
    }
    draw();
  }

  function buildProps() {
    props.length = 0;
    const cols = Math.ceil(width / 190) + 2;
    const rows = Math.ceil(height / 160) + 2;
    for (let y = -1; y < rows; y++) {
      for (let x = -1; x < cols; x++) {
        const seed = (x * 71 + y * 137 + x * y * 13 + 911) >>> 0;
        if (seed % 5 === 0) props.push({ x: x * 190 + 38 + (seed % 47), y: y * 160 + 30 + ((seed >>> 4) % 48), type: seed % 2 });
      }
    }
  }

  function clamp(value, min, max) { return Math.max(min, Math.min(max, value)); }
  function random(min, max) { return min + Math.random() * (max - min); }
  function formatTime(seconds) {
    const n = Math.max(0, Math.floor(seconds));
    return String(Math.floor(n / 60)).padStart(2, '0') + ':' + String(n % 60).padStart(2, '0');
  }
  function distance(a, b) { return Math.hypot(a.x - b.x, a.y - b.y); }

  function setScreen(screen) {
    [homeScreen, levelScreen, pauseScreen, resultScreen].forEach(el => { el.hidden = el !== screen; });
    overlay.style.display = screen ? 'grid' : 'none';
    syncMusic();
  }

  function showToast(text) {
    ui.toast.textContent = text;
    ui.toast.classList.add('visible');
    toastTimer = 1.6;
  }

  function getAudioContext() {
    try {
      const Audio = window.AudioContext || window.webkitAudioContext;
      if (!Audio) return null;
      if (!audioContext) {
        audioContext = new Audio();
        musicBus = audioContext.createGain();
        musicBus.gain.value = 0;
        musicBus.connect(audioContext.destination);
      }
      if (audioContext.state === 'suspended') audioContext.resume();
      return audioContext;
    } catch (_) { return null; }
  }

  function syncMusic() {
    if (soundOn && !audioContext) getAudioContext();
    if (!audioContext || !musicBus) return;
    const audible = soundOn && (mode === 'title' || mode === 'playing' || mode === 'paused' || mode === 'level');
    const volume = !audible ? 0 : (mode === 'paused' || mode === 'level' ? 0.035 : 0.13);
    musicBus.gain.setTargetAtTime(volume, audioContext.currentTime, 0.45);
    if (audible && !musicTimer) startMusic();
    if ((!soundOn || mode === 'won' || mode === 'lost') && musicTimer) {
      window.clearInterval(musicTimer);
      musicTimer = null;
    }
  }

  function midiFrequency(note) { return 440 * Math.pow(2, (note - 69) / 12); }

  function scheduleMusicNote(context, note, when, duration, type, volume) {
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(midiFrequency(note), when);
    gain.gain.setValueAtTime(0.0001, when);
    gain.gain.linearRampToValueAtTime(volume, when + Math.min(0.08, duration * 0.24));
    gain.gain.setValueAtTime(volume * 0.7, when + duration * 0.55);
    gain.gain.exponentialRampToValueAtTime(0.0001, when + duration);
    oscillator.connect(gain);
    gain.connect(musicBus);
    oscillator.start(when);
    oscillator.stop(when + duration + 0.02);
  }

  function scheduleMusicStep(context, step, when) {
    const beat = 60 / 92;
    const stepDuration = beat / 2;
    const chordIndex = Math.floor(step / 4) % 4;
    const chords = [
      { bass: 45, notes: [57, 60, 64] },
      { bass: 41, notes: [53, 57, 60] },
      { bass: 48, notes: [55, 60, 64] },
      { bass: 43, notes: [55, 59, 62] }
    ];
    const chord = chords[chordIndex];
    if (step % 4 === 0) {
      scheduleMusicNote(context, chord.bass, when, beat * 1.65, 'triangle', 0.1);
      chord.notes.forEach(note => scheduleMusicNote(context, note + 12, when, beat * 1.9, 'sine', 0.014));
    }
    const melody = [null, 76, null, 72, 79, null, 76, 72, null, 81, 79, null, 76, 72, 69, null];
    const note = melody[step % melody.length];
    if (note) scheduleMusicNote(context, note, when, stepDuration * 0.82, 'sine', 0.033);
  }

  function startMusic() {
    const context = getAudioContext();
    if (!context || musicTimer) return;
    musicStep = 0;
    nextMusicTime = context.currentTime + 0.08;
    musicTimer = window.setInterval(() => {
      if (!soundOn || !audioContext || audioContext.state !== 'running') return;
      const beat = 60 / 92;
      while (nextMusicTime < audioContext.currentTime + 0.14) {
        scheduleMusicStep(audioContext, musicStep, nextMusicTime);
        nextMusicTime += beat / 2;
        musicStep = (musicStep + 1) % 16;
      }
    }, 50);
  }

  function beep(frequency, duration, type) {
    if (!soundOn) return;
    try {
      const context = getAudioContext();
      if (!context) return;
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.type = type || 'sine';
      oscillator.frequency.value = frequency;
      gain.gain.setValueAtTime(0.055, context.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, context.currentTime + duration);
      oscillator.connect(gain); gain.connect(context.destination);
      oscillator.start(); oscillator.stop(context.currentTime + duration);
    } catch (_) { /* Sound is optional; gameplay continues if the browser blocks audio. */ }
  }

  function resetGame() {
    game = {
      elapsed: 0, kills: 0, level: 1, xp: 0, nextXp: 32, health: 100, maxHealth: 100,
      spawnClock: 0.8, damageFlash: 0, invulnerable: 0, shake: 0, pulse: 0, whip: null,
      // A light starter volley means players can collect their first meal before choosing upgrades.
      enemies: [], drops: [], projectiles: [], skills: { keys: 1 }, player: { x: width / 2, y: height / 2, facing: 1, speed: 190, radius: 13 },
      attackTimers: { keys: 0.5, coffee: 1.1, lan: 1.8 }
    };
    mode = 'playing';
    hud.hidden = false;
    setScreen(null);
    ui.toast.classList.remove('visible');
    updateHud();
  }

  function startRun() {
    resetGame();
    beep(520, 0.09, 'triangle');
  }

  function finishRun(won) {
    if (!game || (mode !== 'playing' && mode !== 'level')) return;
    mode = won ? 'won' : 'lost';
    ui.resultEyebrow.innerHTML = '<span class="eyebrow-line"></span> ' + (won ? 'RUN COMPLETE' : 'RUN OVER') + ' <span class="eyebrow-line"></span>';
    ui.resultIcon.textContent = won ? '✦' : '☾';
    ui.resultTitle.textContent = won ? '朝が来た！' : '夜に飲まれた…';
    ui.resultSubtitle.textContent = won ? '課題も敵も、朝までに片付けた！' : '夜食を集めて、もう一度挑戦しよう。';
    ui.resultTime.textContent = formatTime(game.elapsed);
    ui.resultKills.textContent = String(game.kills);
    ui.resultLevel.textContent = String(game.level);
    hud.hidden = true;
    setScreen(resultScreen);
    beep(won ? 740 : 180, 0.32, won ? 'triangle' : 'sawtooth');
  }

  function pauseGame() {
    if (mode !== 'playing') return;
    mode = 'paused';
    setScreen(pauseScreen);
  }

  function resumeGame() {
    if (mode !== 'paused') return;
    mode = 'playing';
    setScreen(null);
    lastFrame = performance.now();
  }

  function returnToTitle() {
    mode = 'title';
    game = null;
    hud.hidden = true;
    setScreen(homeScreen);
  }

  function spawnEnemy() {
    if (!game) return;
    const side = Math.floor(Math.random() * 4);
    const margin = 24;
    const x = side === 0 ? -margin : side === 1 ? width + margin : random(0, width);
    const y = side === 2 ? -margin : side === 3 ? height + margin : random(0, height);
    const monkey = Math.random() < Math.min(0.58, 0.28 + game.elapsed / 420);
    const difficulty = 1 + Math.floor(game.elapsed / 35) * 0.32;
    game.enemies.push({
      x, y, type: monkey ? 'monkey' : 'penguin', radius: monkey ? 13 : 15,
      speed: (monkey ? 62 : 42) * (1 + game.elapsed / 330),
      hp: Math.ceil((monkey ? 2 : 2) * difficulty), maxHp: Math.ceil(2 * difficulty),
      damage: monkey ? 7 : 9, dash: random(1.3, 3.5), dashTime: 0, hitFlash: 0,
      paperCooldown: 0, xDirection: Math.random() < 0.5 ? -1 : 1, phase: random(0, TAU)
    });
  }

  function rollFood() {
    const value = Math.random();
    if (value < foods[2].weight) return foods[2];
    if (value < foods[2].weight + foods[1].weight) return foods[1];
    return foods[0];
  }

  function killEnemy(enemy) {
    const index = game.enemies.indexOf(enemy);
    if (index < 0) return;
    game.enemies.splice(index, 1);
    game.kills++;
    const food = rollFood();
    game.drops.push({ x: enemy.x, y: enemy.y, food, radius: 9, phase: random(0, TAU), age: 0 });
    if (game.kills % 10 === 0) showToast('撃退 ' + game.kills + '体！');
    beep(enemy.type === 'monkey' ? 230 : 280, 0.06, 'square');
  }

  function awardXp(amount) {
    game.xp += amount;
    showToast('+' + amount + ' XP');
    beep(650 + Math.min(amount, 50) * 5, 0.09, 'sine');
    if (game.xp >= game.nextXp) {
      game.xp -= game.nextXp;
      game.level++;
      game.nextXp = Math.round(32 + (game.level - 1) * 18);
      game.health = Math.min(game.maxHealth, game.health + 12);
      openUpgradeChoices();
    }
  }

  function getSkillLevel(id) { return game.skills[id] || 0; }

  function openUpgradeChoices() {
    if (mode !== 'playing') return;
    mode = 'level';
    const choices = skillBook.filter(skill => getSkillLevel(skill.id) < skill.max);
    // Once every skill is mastered, level-ups still provide a useful recovery option.
    const options = choices.length ? shuffle(choices).slice(0, Math.min(3, choices.length)) : [];
    ui.options.innerHTML = '';
    if (!options.length) {
      const button = createUpgradeCard({ id: 'heal', name: '夜食でひと息', short: '回復', icon: '♥', max: 1, description: ['HPを35回復する'] }, false);
      ui.options.appendChild(button);
    } else {
      options.forEach((skill, index) => ui.options.appendChild(createUpgradeCard(skill, getSkillLevel(skill.id) === 0, index)));
    }
    setScreen(levelScreen);
    beep(780, 0.16, 'triangle');
    updateHud();
  }

  function shuffle(array) {
    const copy = array.slice();
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }

  function createUpgradeCard(skill, isNew, index = 0) {
    const level = getSkillLevel(skill.id);
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'upgrade-card';
    const currentRank = skill.id === 'heal' ? '' : '<span class="upgrade-rank">' + (level + 1) + ' / ' + skill.max + '</span>';
    const badge = isNew ? '<span class="new-tag">NEW</span>' : '';
    const detail = skill.id === 'heal' ? skill.description[0] : skill.description[level];
    button.innerHTML = currentRank + '<span class="upgrade-key">' + (index + 1) + '</span><span class="upgrade-icon">' + skill.icon + '</span>' + badge + '<strong>' + skill.name + '</strong><p>' + detail + '</p>';
    button.addEventListener('click', () => {
      if (mode !== 'level') return;
      if (skill.id === 'heal') game.health = Math.min(game.maxHealth, game.health + 35);
      else {
        game.skills[skill.id] = getSkillLevel(skill.id) + 1;
        if (skill.id === 'snack') {
          game.maxHealth += 8;
          game.health = Math.min(game.maxHealth, game.health + 8);
          game.player.speed += 7;
        }
        showToast(skill.name + ' Lv.' + game.skills[skill.id]);
      }
      mode = 'playing';
      setScreen(null);
      updateHud();
      lastFrame = performance.now();
    });
    return button;
  }

  function updateHud() {
    if (!game) return;
    ui.timer.textContent = formatTime(game.elapsed);
    ui.wave.textContent = 'WAVE ' + String(Math.floor(game.elapsed / 30) + 1).padStart(2, '0');
    ui.health.textContent = Math.ceil(game.health) + ' / ' + game.maxHealth;
    ui.healthFill.style.width = clamp(game.health / game.maxHealth * 100, 0, 100) + '%';
    ui.level.textContent = String(game.level);
    ui.xp.textContent = String(game.xp);
    ui.xpFill.style.width = clamp(game.xp / game.nextXp * 100, 0, 100) + '%';
    const progress = clamp(game.elapsed / RUN_LENGTH * 100, 0, 100);
    ui.dawnFill.style.width = progress + '%';
    ui.dawnPercent.textContent = Math.floor(progress) + '%';
    ui.dawnProgress.setAttribute('aria-valuenow', String(Math.floor(progress)));
    ui.skills.innerHTML = '';
    skillBook.forEach(skill => {
      const rank = getSkillLevel(skill.id);
      if (!rank) return;
      const pill = document.createElement('span');
      pill.className = 'skill-pill';
      pill.innerHTML = skill.icon + ' ' + skill.short + '<b>' + rank + '</b>';
      ui.skills.appendChild(pill);
    });
  }

  function nearestEnemy(maxRange) {
    let closest = null;
    let best = maxRange * maxRange;
    for (const enemy of game.enemies) {
      const dx = enemy.x - game.player.x;
      const dy = enemy.y - game.player.y;
      const d2 = dx * dx + dy * dy;
      if (d2 < best) { best = d2; closest = enemy; }
    }
    return closest;
  }

  function dealDamage(enemy, damage) {
    if (!enemy || game.enemies.indexOf(enemy) < 0) return;
    enemy.hp -= damage;
    enemy.hitFlash = 0.11;
    if (enemy.hp <= 0) killEnemy(enemy);
  }

  function launchKeycap() {
    const target = nearestEnemy(520);
    if (!target) return;
    const dx = target.x - game.player.x;
    const dy = target.y - game.player.y;
    const length = Math.hypot(dx, dy) || 1;
    const level = getSkillLevel('keys');
    game.projectiles.push({ x: game.player.x, y: game.player.y, vx: dx / length * (390 + level * 22), vy: dy / length * (390 + level * 22), damage: 1.15 + level * 0.52, life: 1.65, angle: Math.atan2(dy, dx), spin: 0 });
    game.player.facing = dx >= 0 ? 1 : -1;
  }

  function coffeePulse() {
    const level = getSkillLevel('coffee');
    const radius = 92 + level * 22;
    game.pulse = 0.55;
    for (const enemy of game.enemies.slice()) {
      if (distance(game.player, enemy) <= radius + enemy.radius) dealDamage(enemy, 1.05 + level * 0.62);
    }
    game.pulseRadius = radius;
  }

  function swingLan() {
    const target = nearestEnemy(280 + getSkillLevel('lan') * 25);
    if (!target) return;
    const level = getSkillLevel('lan');
    const dx = target.x - game.player.x;
    const dy = target.y - game.player.y;
    const direction = Math.atan2(dy, dx);
    const range = 200 + level * 30;
    game.whip = { angle: direction, time: 0.32, range };
    for (const enemy of game.enemies.slice()) {
      const ex = enemy.x - game.player.x;
      const ey = enemy.y - game.player.y;
      const d = Math.hypot(ex, ey);
      const angle = Math.atan2(ey, ex);
      const diff = Math.atan2(Math.sin(angle - direction), Math.cos(angle - direction));
      if (d <= range && Math.abs(diff) < 0.52) dealDamage(enemy, 1.25 + level * 0.75);
    }
  }

  function update(dt) {
    if (mode !== 'playing' || !game) return;
    game.elapsed += dt;
    if (game.elapsed >= RUN_LENGTH) { game.elapsed = RUN_LENGTH; finishRun(true); updateHud(); return; }
    game.invulnerable = Math.max(0, game.invulnerable - dt);
    game.damageFlash = Math.max(0, game.damageFlash - dt);
    game.shake = Math.max(0, game.shake - dt * 18);
    game.pulse = Math.max(0, game.pulse - dt);
    if (game.whip) { game.whip.time -= dt; if (game.whip.time <= 0) game.whip = null; }
    if (toastTimer > 0) { toastTimer -= dt; if (toastTimer <= 0) ui.toast.classList.remove('visible'); }

    const player = game.player;
    let mx = 0; let my = 0;
    if (keysDown.has('ArrowLeft') || keysDown.has('a')) mx--;
    if (keysDown.has('ArrowRight') || keysDown.has('d')) mx++;
    if (keysDown.has('ArrowUp') || keysDown.has('w')) my--;
    if (keysDown.has('ArrowDown') || keysDown.has('s')) my++;
    mx += touchVector.x; my += touchVector.y;
    const moveLength = Math.hypot(mx, my);
    if (moveLength > 1) { mx /= moveLength; my /= moveLength; }
    player.x = clamp(player.x + mx * player.speed * dt, 19, width - 19);
    player.y = clamp(player.y + my * player.speed * dt, 42, height - 42);
    if (mx) player.facing = mx > 0 ? 1 : -1;

    const keyLevel = getSkillLevel('keys');
    if (keyLevel) {
      game.attackTimers.keys -= dt;
      if (game.attackTimers.keys <= 0) {
        launchKeycap();
        game.attackTimers.keys += Math.max(0.34, 1.25 - keyLevel * 0.13);
      }
    }
    const coffeeLevel = getSkillLevel('coffee');
    if (coffeeLevel) {
      game.attackTimers.coffee -= dt;
      if (game.attackTimers.coffee <= 0) {
        coffeePulse();
        game.attackTimers.coffee += Math.max(2.1, 6.1 - coffeeLevel * 0.68);
      }
    }
    const lanLevel = getSkillLevel('lan');
    if (lanLevel) {
      game.attackTimers.lan -= dt;
      if (game.attackTimers.lan <= 0) {
        swingLan();
        game.attackTimers.lan += Math.max(1, 3.6 - lanLevel * 0.42);
      }
    }

    game.spawnClock -= dt;
    const spawnInterval = Math.max(0.42, 1.15 - game.elapsed / 260);
    if (game.spawnClock <= 0 && game.enemies.length < 42) {
      spawnEnemy();
      if (game.elapsed > 40 && Math.random() < 0.24) spawnEnemy();
      game.spawnClock += spawnInterval;
    }

    for (const enemy of game.enemies.slice()) {
      enemy.hitFlash = Math.max(0, enemy.hitFlash - dt);
      enemy.paperCooldown = Math.max(0, enemy.paperCooldown - dt);
      enemy.dash -= dt;
      if (enemy.type === 'monkey' && enemy.dash <= 0) { enemy.dashTime = 0.48; enemy.dash = random(2.5, 4); }
      enemy.dashTime = Math.max(0, enemy.dashTime - dt);
      const dx = player.x - enemy.x;
      const dy = player.y - enemy.y;
      const length = Math.hypot(dx, dy) || 1;
      const pace = enemy.speed * (enemy.dashTime > 0 ? 1.8 : 1);
      enemy.x += dx / length * pace * dt;
      enemy.y += dy / length * pace * dt;
      if (length < player.radius + enemy.radius && game.invulnerable <= 0) {
        game.health -= enemy.damage;
        game.invulnerable = 0.72;
        game.damageFlash = 0.22;
        game.shake = 5;
        player.x = clamp(player.x - dx / length * 23, 19, width - 19);
        player.y = clamp(player.y - dy / length * 23, 42, height - 42);
        beep(125, 0.1, 'sawtooth');
        if (game.health <= 0) { game.health = 0; finishRun(false); break; }
      }
    }

    // The orbital paper skill damages enemies each time one circles through them.
    const notes = getSkillLevel('notes');
    if (notes) {
      const paperCount = Math.min(5, notes);
      for (const enemy of game.enemies.slice()) {
        if (enemy.paperCooldown > 0) continue;
        let hit = false;
        for (let i = 0; i < paperCount; i++) {
          const angle = game.elapsed * (1.65 + notes * 0.12) + i * TAU / paperCount;
          const px = player.x + Math.cos(angle) * 42;
          const py = player.y + Math.sin(angle) * 28;
          if (Math.hypot(px - enemy.x, py - enemy.y) < enemy.radius + 9) { hit = true; break; }
        }
        if (hit) { dealDamage(enemy, 0.9 + notes * 0.48); enemy.paperCooldown = 0.55; }
      }
    }

    for (const projectile of game.projectiles.slice()) {
      projectile.life -= dt;
      projectile.x += projectile.vx * dt;
      projectile.y += projectile.vy * dt;
      projectile.spin += dt * 8;
      let hit = null;
      for (const enemy of game.enemies) {
        if (Math.hypot(projectile.x - enemy.x, projectile.y - enemy.y) < enemy.radius + 7) { hit = enemy; break; }
      }
      if (hit) {
        dealDamage(hit, projectile.damage);
        projectile.life = 0;
      }
      if (projectile.life <= 0) game.projectiles.splice(game.projectiles.indexOf(projectile), 1);
    }

    for (const drop of game.drops.slice()) {
      drop.age += dt;
      drop.phase += dt * 2;
      const magnet = 52 + getSkillLevel('snack') * 32;
      const d = distance(player, drop);
      if (d < magnet && d > 2) {
        const speed = (130 + (magnet - d) * 3) * dt;
        drop.x += (player.x - drop.x) / d * speed;
        drop.y += (player.y - drop.y) / d * speed;
      }
      if (d < player.radius + 12) {
        const xp = drop.food.xp;
        game.drops.splice(game.drops.indexOf(drop), 1);
        awardXp(xp);
        if (mode === 'level') break;
      }
    }
    updateHud();
  }

  function roundedRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
  }

  function drawBackground() {
    ctx.fillStyle = '#253b38';
    ctx.fillRect(0, 0, width, height);
    const tile = 38;
    for (let y = 0; y < height + tile; y += tile) {
      for (let x = 0; x < width + tile; x += tile) {
        const odd = (Math.floor(x / tile) + Math.floor(y / tile)) % 2;
        ctx.fillStyle = odd ? '#29413c' : '#2b443e';
        ctx.fillRect(x, y, tile - 1, tile - 1);
      }
    }
    // Winding stone paths make the campus feel like a small, readable arena.
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#536055'; ctx.lineWidth = 78;
    ctx.beginPath(); ctx.moveTo(-60, height * 0.73); ctx.bezierCurveTo(width * .27, height * .63, width * .39, height * .32, width + 60, height * .37); ctx.stroke();
    ctx.strokeStyle = '#687064'; ctx.lineWidth = 66;
    ctx.beginPath(); ctx.moveTo(-60, height * 0.73); ctx.bezierCurveTo(width * .27, height * .63, width * .39, height * .32, width + 60, height * .37); ctx.stroke();
    ctx.strokeStyle = '#7b806f'; ctx.lineWidth = 2; ctx.setLineDash([8, 12]);
    ctx.beginPath(); ctx.moveTo(-60, height * .73); ctx.bezierCurveTo(width * .27, height * .63, width * .39, height * .32, width + 60, height * .37); ctx.stroke();
    ctx.setLineDash([]);
    for (const prop of props) {
      if (prop.type === 0) drawBush(prop.x, prop.y);
      else drawLamp(prop.x, prop.y);
    }
    // Distant lecture hall, with softly lit windows.
    ctx.fillStyle = '#1b302f'; ctx.fillRect(width * .64, 16, width * .29, 35);
    ctx.fillStyle = '#38534a'; ctx.fillRect(width * .63, 12, width * .31, 7);
    for (let i = 0; i < 5; i++) {
      ctx.fillStyle = i % 2 ? '#e4bd72' : '#88b7a0';
      ctx.globalAlpha = .45; ctx.fillRect(width * .66 + i * 36, 25, 13, 13);
    }
    ctx.globalAlpha = 1;
    const vignette = ctx.createRadialGradient(width / 2, height / 2, height * .15, width / 2, height / 2, Math.max(width, height) * .68);
    vignette.addColorStop(0, 'rgba(4,12,16,0)'); vignette.addColorStop(1, 'rgba(3,10,16,.47)');
    ctx.fillStyle = vignette; ctx.fillRect(0, 0, width, height);
  }

  function drawBush(x, y) {
    ctx.fillStyle = '#182f2b'; ctx.beginPath(); ctx.ellipse(x + 3, y + 8, 17, 7, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = '#416951'; ctx.beginPath(); ctx.arc(x - 5, y, 8, 0, TAU); ctx.arc(x + 3, y - 4, 9, 0, TAU); ctx.arc(x + 10, y + 1, 7, 0, TAU); ctx.fill();
    ctx.fillStyle = '#6a9672'; ctx.beginPath(); ctx.arc(x, y - 5, 3, 0, TAU); ctx.fill();
  }

  function drawLamp(x, y) {
    ctx.fillStyle = '#172928'; ctx.beginPath(); ctx.ellipse(x, y + 7, 7, 3, 0, 0, TAU); ctx.fill();
    ctx.strokeStyle = '#17292b'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(x, y + 5); ctx.lineTo(x, y - 16); ctx.lineTo(x + 6, y - 19); ctx.stroke();
    ctx.fillStyle = '#f2d68d'; ctx.shadowColor = '#ffdf99'; ctx.shadowBlur = 10; ctx.beginPath(); ctx.arc(x + 6, y - 19, 3.5, 0, TAU); ctx.fill(); ctx.shadowBlur = 0;
  }

  function drawPlayer(player, time) {
    const bob = Math.sin(time * 9) * 1.2;
    ctx.save(); ctx.translate(player.x, player.y + bob); ctx.scale(player.facing < 0 ? -1 : 1, 1);
    ctx.fillStyle = '#07141766'; ctx.beginPath(); ctx.ellipse(0, 12, 17, 6, 0, 0, TAU); ctx.fill();
    if (game && game.invulnerable > 0 && Math.floor(game.invulnerable * 18) % 2 === 0) ctx.globalAlpha = .45;
    // Cream trousers and dark sneakers give the student the relaxed streetwear look from the reference.
    ctx.fillStyle = '#f0e6d2';
    ctx.beginPath(); ctx.moveTo(-7, 2); ctx.lineTo(-1, 3); ctx.lineTo(-2, 13); ctx.lineTo(-8, 13); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(1, 3); ctx.lineTo(7, 2); ctx.lineTo(9, 13); ctx.lineTo(3, 13); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#262c32'; roundedRect(-9, 12, 8, 4, 2); ctx.fill(); roundedRect(2, 12, 9, 4, 2); ctx.fill();
    // Brown cross-body pouch sits behind the vivid yellow graphic tee.
    ctx.fillStyle = '#644738'; roundedRect(-14, -1, 9, 13, 3); ctx.fill();
    ctx.fillStyle = '#8b6650'; roundedRect(-13, 1, 7, 5, 2); ctx.fill();
    // Arms and yellow T-shirt with a tiny colorful anime-print motif.
    ctx.strokeStyle = '#e6b68e'; ctx.lineWidth = 4; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-6, -7); ctx.lineTo(-11, 0); ctx.moveTo(6, -7); ctx.lineTo(10, 0); ctx.stroke();
    ctx.fillStyle = '#171c22'; ctx.fillRect(-13, -2, 4, 3); ctx.fillRect(8, -2, 4, 3);
    ctx.fillStyle = '#f2c62e'; ctx.beginPath(); ctx.moveTo(-7, -9); ctx.lineTo(-5, -11); ctx.lineTo(5, -11); ctx.lineTo(8, -8); ctx.lineTo(7, 5); ctx.lineTo(-7, 5); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#fff0cc'; ctx.beginPath(); ctx.ellipse(0, -2, 5.1, 5.2, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = '#ee9d49'; ctx.beginPath(); ctx.arc(0, -5, 5, Math.PI, TAU); ctx.lineTo(4, -2); ctx.lineTo(-4, -2); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#55c8c2'; ctx.beginPath(); ctx.arc(-2, -1, 1.2, 0, TAU); ctx.arc(2, -1, 1.2, 0, TAU); ctx.fill();
    ctx.fillStyle = '#dc6675'; ctx.fillRect(-1.5, 1.2, 3, 1.1);
    // Black diagonal sling strap, visible over the shirt print.
    ctx.strokeStyle = '#20252b'; ctx.lineWidth = 2.7; ctx.beginPath(); ctx.moveTo(-5, -9); ctx.lineTo(9, 7); ctx.stroke();
    ctx.strokeStyle = '#d6bd86'; ctx.lineWidth = 0.6; ctx.beginPath(); ctx.moveTo(-5, -9); ctx.lineTo(9, 7); ctx.stroke();
    // Face, tousled dark hair, and the small fringe from the reference portrait.
    ctx.fillStyle = '#efc49c'; ctx.beginPath(); ctx.ellipse(0, -17, 8, 9, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = '#29272e'; ctx.beginPath(); ctx.arc(0, -20, 8.5, Math.PI, TAU); ctx.lineTo(8, -15); ctx.lineTo(5, -17); ctx.lineTo(2, -14); ctx.lineTo(-1, -18); ctx.lineTo(-4, -14); ctx.lineTo(-8, -16); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#332f36'; ctx.fillRect(-6, -17, 12, 1.5);
    ctx.fillStyle = '#342d2b'; ctx.fillRect(-3, -17, 1.3, 1.1); ctx.fillRect(3, -17, 1.3, 1.1);
    ctx.restore();
  }

  function drawEnemy(enemy, time) {
    const bob = Math.sin(time * (enemy.type === 'monkey' ? 11 : 7) + enemy.phase) * (enemy.type === 'monkey' ? 2 : 1);
    ctx.save(); ctx.translate(enemy.x, enemy.y + bob);
    ctx.fillStyle = '#07141770'; ctx.beginPath(); ctx.ellipse(0, enemy.radius * .7, enemy.radius * .9, 5, 0, 0, TAU); ctx.fill();
    if (enemy.hitFlash > 0) ctx.globalAlpha = .55;
    if (enemy.type === 'penguin') {
      ctx.fillStyle = '#172b3b'; ctx.beginPath(); ctx.ellipse(0, 0, 13, 16, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = '#eaf0e9'; ctx.beginPath(); ctx.ellipse(0, 3, 8, 10, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = '#ecb85b'; ctx.beginPath(); ctx.moveTo(-4, -10); ctx.lineTo(4, -10); ctx.lineTo(0, -6); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#f4af53'; ctx.beginPath(); ctx.moveTo(-3, -3); ctx.lineTo(4, -3); ctx.lineTo(0, 1); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#0c1720'; ctx.fillRect(-5, -7, 2, 2); ctx.fillRect(3, -7, 2, 2);
      ctx.fillStyle = '#df9a54'; ctx.fillRect(-8, 13, 6, 3); ctx.fillRect(3, 13, 6, 3);
    } else {
      ctx.fillStyle = '#9c6741'; ctx.beginPath(); ctx.ellipse(0, 2, 12, 13, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = '#be8352'; ctx.beginPath(); ctx.arc(-10, -8, 6, 0, TAU); ctx.arc(10, -8, 6, 0, TAU); ctx.fill();
      ctx.fillStyle = '#d5aa7e'; ctx.beginPath(); ctx.ellipse(0, 4, 7, 7, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = '#2e2522'; ctx.fillRect(-5, -6, 2, 2); ctx.fillRect(3, -6, 2, 2);
      ctx.fillStyle = '#f1d7b0'; ctx.beginPath(); ctx.arc(0, 7, 1.4, 0, TAU); ctx.fill();
      ctx.strokeStyle = '#774a37'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(9, 9); ctx.quadraticCurveTo(17, 13, 12, 19); ctx.stroke();
    }
    ctx.restore();
    if (enemy.hp < enemy.maxHp) {
      ctx.fillStyle = '#091517aa'; roundedRect(enemy.x - 12, enemy.y - 24, 24, 3, 2); ctx.fill();
      ctx.fillStyle = enemy.type === 'monkey' ? '#fac06f' : '#82dfc0'; roundedRect(enemy.x - 12, enemy.y - 24, 24 * Math.max(0, enemy.hp / enemy.maxHp), 3, 2); ctx.fill();
    }
  }

  function drawDrop(drop) {
    const bob = Math.sin(drop.phase) * 2;
    ctx.save(); ctx.translate(drop.x, drop.y + bob);
    ctx.fillStyle = drop.food.color + '36'; ctx.beginPath(); ctx.arc(0, 0, 14, 0, TAU); ctx.fill();
    ctx.fillStyle = '#102025'; ctx.beginPath(); ctx.arc(0, 0, 10, 0, TAU); ctx.fill();
    ctx.font = '15px "Apple Color Emoji", "Segoe UI Emoji", sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(drop.food.icon, 0, 0.5);
    ctx.restore();
  }

  function drawAttacks(time) {
    if (!game) return;
    const p = game.player;
    if (game.pulse > 0) {
      const progress = 1 - game.pulse / .55;
      ctx.strokeStyle = 'rgba(118, 235, 201, ' + (1 - progress) * .9 + ')';
      ctx.lineWidth = 4 - progress * 2;
      ctx.beginPath(); ctx.arc(p.x, p.y, (game.pulseRadius || 110) * progress, 0, TAU); ctx.stroke();
    }
    if (game.whip) {
      const alpha = Math.min(1, game.whip.time / .12);
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(game.whip.angle);
      ctx.strokeStyle = 'rgba(247, 210, 133, ' + alpha + ')'; ctx.lineWidth = 5; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(9, 0); ctx.quadraticCurveTo(game.whip.range * .48, -24, game.whip.range, 2); ctx.stroke();
      ctx.strokeStyle = 'rgba(234, 246, 220, ' + alpha * .75 + ')'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(10, 0); ctx.quadraticCurveTo(game.whip.range * .48, -24, game.whip.range, 2); ctx.stroke();
      ctx.restore();
    }
    const noteLevel = getSkillLevel('notes');
    if (noteLevel) {
      for (let i = 0; i < Math.min(5, noteLevel); i++) {
        const angle = time * (1.65 + noteLevel * .12) + i * TAU / Math.min(5, noteLevel);
        const x = p.x + Math.cos(angle) * 42;
        const y = p.y + Math.sin(angle) * 28;
        ctx.save(); ctx.translate(x, y); ctx.rotate(angle);
        ctx.fillStyle = '#fff4c8'; roundedRect(-6, -8, 12, 16, 2); ctx.fill();
        ctx.strokeStyle = '#e7b85f'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(-3, -3); ctx.lineTo(3, -3); ctx.moveTo(-3, 1); ctx.lineTo(3, 1); ctx.stroke();
        ctx.restore();
      }
    }
    for (const projectile of game.projectiles) {
      ctx.save(); ctx.translate(projectile.x, projectile.y); ctx.rotate(projectile.angle + projectile.spin);
      ctx.fillStyle = '#f1d98d'; roundedRect(-7, -5, 14, 10, 2); ctx.fill();
      ctx.fillStyle = '#554e47'; ctx.font = 'bold 7px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('W', 0, 0.5);
      ctx.restore();
    }
  }

  function draw() {
    if (!ctx) return;
    ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    ctx.clearRect(0, 0, width, height);
    ctx.save();
    if (game && game.shake > 0) ctx.translate(random(-game.shake, game.shake), random(-game.shake, game.shake));
    drawBackground();
    const time = game ? game.elapsed : performance.now() / 1000;
    if (game) {
      game.drops.forEach(drawDrop);
      game.enemies.forEach(enemy => drawEnemy(enemy, time));
      drawAttacks(time);
      drawPlayer(game.player, time);
      if (game.damageFlash > 0) { ctx.fillStyle = 'rgba(255, 80, 95, ' + game.damageFlash * .24 + ')'; ctx.fillRect(0, 0, width, height); }
    } else {
      drawPlayer({ x: width * .5, y: height * .55, facing: 1 }, time);
      drawEnemy({ x: width * .25, y: height * .42, type: 'penguin', radius: 15, phase: 0 }, time);
      drawEnemy({ x: width * .73, y: height * .55, type: 'monkey', radius: 13, phase: 1 }, time);
      ctx.fillStyle = 'rgba(5, 12, 18, .16)'; ctx.fillRect(0, 0, width, height);
    }
    ctx.restore();
  }

  function frame(timestamp) {
    const dt = Math.min(0.04, Math.max(0, (timestamp - (lastFrame || timestamp)) / 1000));
    lastFrame = timestamp;
    update(dt);
    draw();
    window.requestAnimationFrame(frame);
  }

  buttons.start.addEventListener('click', startRun);
  buttons.pause.addEventListener('click', pauseGame);
  buttons.resume.addEventListener('click', resumeGame);
  buttons.retry.addEventListener('click', startRun);
  buttons.title.addEventListener('click', returnToTitle);
  buttons.sound.addEventListener('click', () => {
    soundOn = !soundOn;
    buttons.sound.classList.toggle('is-on', soundOn);
    buttons.sound.querySelector('.sound-state').textContent = soundOn ? 'ON' : 'OFF';
    buttons.sound.setAttribute('aria-label', soundOn ? 'BGMと効果音をオフにする' : 'BGMと効果音をオンにする');
    buttons.sound.setAttribute('aria-pressed', String(soundOn));
    syncMusic();
    if (soundOn) beep(560, .08, 'sine');
  });

  window.addEventListener('keydown', event => {
    const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(key)) event.preventDefault();
    if ((key === 'p' || key === 'Escape') && mode === 'playing') { pauseGame(); return; }
    if ((key === 'p' || key === 'Escape') && mode === 'paused') { resumeGame(); return; }
    if (mode === 'level' && /^[1-3]$/.test(key)) {
      const option = ui.options.children[Number(key) - 1];
      if (option) option.click();
    }
    keysDown.add(key);
  });
  window.addEventListener('keyup', event => keysDown.delete(event.key.length === 1 ? event.key.toLowerCase() : event.key));
  window.addEventListener('blur', () => { keysDown.clear(); touchVector = { x: 0, y: 0 }; if (mode === 'playing') pauseGame(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden && mode === 'playing') pauseGame(); });
  window.addEventListener('resize', resize);

  const touchStick = document.getElementById('touchStick');
  const stickKnob = document.getElementById('stickKnob');
  let stickPointer = null;
  function moveStick(event) {
    if (event.pointerId !== stickPointer) return;
    const rect = touchStick.getBoundingClientRect();
    const dx = event.clientX - (rect.left + rect.width / 2);
    const dy = event.clientY - (rect.top + rect.height / 2);
    const radius = rect.width * .34;
    const length = Math.hypot(dx, dy);
    const scale = length > radius ? radius / length : 1;
    touchVector = { x: dx * scale / radius, y: dy * scale / radius };
    stickKnob.style.transform = 'translate(' + dx * scale + 'px, ' + dy * scale + 'px)';
  }
  touchStick.addEventListener('pointerdown', event => {
    stickPointer = event.pointerId;
    touchStick.setPointerCapture(event.pointerId);
    moveStick(event);
  });
  touchStick.addEventListener('pointermove', moveStick);
  function releaseStick(event) {
    if (event.pointerId !== stickPointer) return;
    stickPointer = null; touchVector = { x: 0, y: 0 }; stickKnob.style.transform = '';
  }
  touchStick.addEventListener('pointerup', releaseStick);
  touchStick.addEventListener('pointercancel', releaseStick);

  setScreen(homeScreen);
  resize();
  window.requestAnimationFrame(frame);
})();
