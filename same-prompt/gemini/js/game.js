/* ==========================================================================
   game.js — Main Engine, Combat, Wave Spawner, Renderer & UI Controller
   ========================================================================== */
(function (global) {
  'use strict';

  const GS = (global.GS = global.GS || {});

  const STORAGE_KEY = 'gemini-gamer_survivor_best_v1';

  function clamp(v, min, max) {
    return v < min ? min : v > max ? max : v;
  }

  function distSq(ax, ay, bx, by) {
    const dx = ax - bx;
    const dy = ay - by;
    return dx * dx + dy * dy;
  }

  function formatTime(sec) {
    const s = Math.max(0, Math.floor(sec));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return String(m).padStart(2, '0') + ':' + String(r).padStart(2, '0');
  }

  function expRequiredForLevel(level) {
    return Math.floor(25 + (level - 1) * 18 + Math.pow(level - 1, 1.42) * 6);
  }

  // Deterministic pseudo-random hash for infinite campus tile details
  function tileHash(tx, ty) {
    let n = (tx * 374761393 + ty * 668265263) ^ 0x5bf03635;
    n = (n ^ (n >> 13)) * 1274126177;
    return ((n ^ (n >> 16)) >>> 0) / 4294967295;
  }

  class Game {
    constructor() {
      this.canvas = document.getElementById('game-canvas');
      this.ctx = this.canvas.getContext('2d');

      this.width = window.innerWidth;
      this.height = window.innerHeight;
      this.dpr = Math.min(window.devicePixelRatio || 1, 2);

      // UI refs
      this.ui = {
        hud: document.getElementById('hud'),
        expFill: document.getElementById('exp-bar-fill'),
        hudLevel: document.getElementById('hud-level'),
        hudExpText: document.getElementById('hud-exp-text'),
        hudTimer: document.getElementById('hud-timer'),
        hudWave: document.getElementById('hud-wave'),
        hudKills: document.getElementById('hud-kills'),
        hudScore: document.getElementById('hud-score'),
        hpFill: document.getElementById('hp-bar-fill'),
        hudHpText: document.getElementById('hud-hp-text'),
        hudSkills: document.getElementById('hud-skills'),
        bossBarWrap: document.getElementById('boss-bar-wrap'),
        bossName: document.getElementById('boss-name'),
        bossHpFill: document.getElementById('boss-hp-fill'),
        waveBanner: document.getElementById('wave-banner'),

        screenTitle: document.getElementById('screen-title'),
        screenLevelup: document.getElementById('screen-levelup'),
        screenPause: document.getElementById('screen-pause'),
        screenResult: document.getElementById('screen-result'),

        titleBest: document.getElementById('title-best'),
        levelupTitle: document.getElementById('levelup-title'),
        levelupCards: document.getElementById('levelup-cards'),
        pauseStats: document.getElementById('pause-stats'),
        pauseSkills: document.getElementById('pause-skills'),

        resultBadge: document.getElementById('result-badge'),
        resultTitle: document.getElementById('result-title'),
        resultSubtitle: document.getElementById('result-subtitle'),
        resTime: document.getElementById('res-time'),
        resLevel: document.getElementById('res-level'),
        resScore: document.getElementById('res-score'),
        resKills: document.getElementById('res-kills'),
        resPenguins: document.getElementById('res-penguins'),
        resMonkeys: document.getElementById('res-monkeys'),
        resFood1: document.getElementById('res-food1'),
        resFood2: document.getElementById('res-food2'),
        resFood3: document.getElementById('res-food3'),
        resultSkills: document.getElementById('result-skills'),

        btnStart: document.getElementById('btn-start'),
        btnMute: document.getElementById('btn-mute'),
        btnPause: document.getElementById('btn-pause'),
        btnResume: document.getElementById('btn-resume'),
        btnPauseRetry: document.getElementById('btn-pause-retry'),
        btnPauseTitle: document.getElementById('btn-pause-title'),
        btnRetry: document.getElementById('btn-retry'),
        btnResultTitle: document.getElementById('btn-result-title'),
      };

      // State: 'title' | 'playing' | 'levelup' | 'paused' | 'gameover' | 'clear'
      this.state = 'title';
      this.keys = {};
      this.pointer = { active: false, x: 0, y: 0 };

      this.currentChoices = [];
      this.bannerTimer = 0;
      this.shakeTime = 0;
      this.shakeMag = 0;
      this.clearFlash = 0;

      this.bestRecord = this.loadBest();

      this.resetWorld();
      this.bindEvents();
      this.handleResize();
      this.updateTitleBestText();

      this.lastTimestamp = performance.now();
      requestAnimationFrame((t) => this.loop(t));
    }

    loadBest() {
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (raw) return JSON.parse(raw);
      } catch (_) {}
      return { bestTime: 0, highScore: 0 };
    }

    saveBest() {
      let changed = false;
      if (this.elapsed > this.bestRecord.bestTime) {
        this.bestRecord.bestTime = Math.floor(this.elapsed);
        changed = true;
      }
      if (this.stats.score > this.bestRecord.highScore) {
        this.bestRecord.highScore = this.stats.score;
        changed = true;
      }
      if (changed) {
        try {
          localStorage.setItem(STORAGE_KEY, JSON.stringify(this.bestRecord));
        } catch (_) {}
      }
    }

    updateTitleBestText() {
      this.ui.titleBest.textContent =
        `BEST TIME: ${formatTime(this.bestRecord.bestTime)} / HIGH SCORE: ${this.bestRecord.highScore.toLocaleString()}`;
    }

    resetWorld() {
      this.elapsed = 0;
      this.currentWaveIndex = 0;
      this.spawnTimer = 0.4;
      this.triggeredBossEvents = new Set();
      this.activeBoss = null;

      this.player = {
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        facing: 1,
        radius: 15,
        hp: 100,
        maxHp: 100,
        baseMaxHp: 100,
        baseSpeed: 190,
        basePickupRadius: 72,
        level: 1,
        exp: 0,
        expToNext: expRequiredForLevel(1),
        invulnTimer: 0,
        animTimer: 0,
        damageBonus: 1.0,
        skills: {
          mouse_click: 1,
        },
        cooldowns: {
          mouse_click: 0.25,
          keyboard_slam: 0.6,
          energy_splash: 0.9,
          wifi_lightning: 0.8,
          controller_boom: 0.7,
        },
        orbitAngle: 0,
        orbitHitCooldowns: new Map(),
      };

      this.enemies = [];
      this.foods = [];
      this.projectiles = [];
      this.enemyProjectiles = [];
      this.zones = [];
      this.shockwaves = [];
      this.lightnings = [];
      this.particles = [];
      this.floatingTexts = [];

      this.stats = {
        kills: 0,
        penguins: 0,
        monkeys: 0,
        score: 0,
        foods: { 1: 0, 2: 0, 3: 0 },
      };

      this.camera = { x: 0, y: 0 };
      this.bannerTimer = 0;
      this.shakeTime = 0;
      this.clearFlash = 0;
    }

    getDerivedStats() {
      const sk = this.player.skills;
      const cafLv = sk.caffeine_boost || 0;
      const midLv = sk.midnight_zone || 0;
      const guardLv = sk.bluelight_guard || 0;

      const caf = cafLv > 0 ? GS.SKILLS.caffeine_boost.stats[cafLv - 1] : { speedMult: 1, cdMult: 1 };
      const mid = midLv > 0 ? GS.SKILLS.midnight_zone.stats[midLv - 1] : { pickupMult: 1, expMult: 1 };
      const grd = guardLv > 0 ? GS.SKILLS.bluelight_guard.stats[guardLv - 1] : { bonusHp: 0, regen: 0, armor: 0 };

      return {
        moveSpeed: this.player.baseSpeed * caf.speedMult,
        cdMult: caf.cdMult,
        pickupRadius: this.player.basePickupRadius * mid.pickupMult,
        expMult: mid.expMult,
        maxHp: this.player.baseMaxHp + grd.bonusHp,
        regen: grd.regen,
        armor: grd.armor,
      };
    }

    bindEvents() {
      window.addEventListener('resize', () => this.handleResize());

      window.addEventListener('keydown', (e) => {
        const key = e.key.toLowerCase();
        this.keys[key] = true;

        if (key === 'm') {
          const muted = GS.audio.toggleMute();
          this.ui.btnMute.textContent = muted ? '🔇' : '🔊';
          return;
        }

        if (this.state === 'playing' && (key === 'escape' || key === 'p')) {
          e.preventDefault();
          this.pauseGame();
          return;
        }

        if (this.state === 'paused' && (key === 'escape' || key === 'p')) {
          e.preventDefault();
          this.resumeGame();
          return;
        }

        if (this.state === 'levelup') {
          if (key === '1' && this.currentChoices[0]) this.selectSkillChoice(0);
          else if (key === '2' && this.currentChoices[1]) this.selectSkillChoice(1);
          else if (key === '3' && this.currentChoices[2]) this.selectSkillChoice(2);
          return;
        }

        if (this.state === 'title' && (key === 'enter' || key === ' ')) {
          e.preventDefault();
          this.startGame();
        }
      });

      window.addEventListener('keyup', (e) => {
        this.keys[e.key.toLowerCase()] = false;
      });

      window.addEventListener('blur', () => {
        this.keys = {};
        this.pointer.active = false;
      });

      // Mouse/touch drag-to-move support on canvas
      this.canvas.addEventListener('pointerdown', (e) => {
        if (this.state !== 'playing') return;
        this.pointer.active = true;
        this.pointer.x = e.clientX;
        this.pointer.y = e.clientY;
      });
      window.addEventListener('pointermove', (e) => {
        if (!this.pointer.active) return;
        this.pointer.x = e.clientX;
        this.pointer.y = e.clientY;
      });
      window.addEventListener('pointerup', () => {
        this.pointer.active = false;
      });

      // UI Buttons
      this.ui.btnStart.addEventListener('click', () => this.startGame());
      this.ui.btnMute.addEventListener('click', () => {
        const muted = GS.audio.toggleMute();
        this.ui.btnMute.textContent = muted ? '🔇' : '🔊';
      });
      this.ui.btnPause.addEventListener('click', () => {
        if (this.state === 'playing') this.pauseGame();
        else if (this.state === 'paused') this.resumeGame();
      });
      this.ui.btnResume.addEventListener('click', () => this.resumeGame());
      this.ui.btnPauseRetry.addEventListener('click', () => this.startGame());
      this.ui.btnPauseTitle.addEventListener('click', () => this.goToTitle());
      this.ui.btnRetry.addEventListener('click', () => this.startGame());
      this.ui.btnResultTitle.addEventListener('click', () => this.goToTitle());
    }

    handleResize() {
      this.width = window.innerWidth;
      this.height = window.innerHeight;
      this.dpr = Math.min(window.devicePixelRatio || 1, 2);
      this.canvas.width = Math.floor(this.width * this.dpr);
      this.canvas.height = Math.floor(this.height * this.dpr);
      this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      this.ctx.imageSmoothingEnabled = false;
    }

    /* ----------------------------------------------------------------------
       Screen & State Transitions
       ---------------------------------------------------------------------- */
    hideAllOverlays() {
      this.ui.screenTitle.classList.add('hidden');
      this.ui.screenLevelup.classList.add('hidden');
      this.ui.screenPause.classList.add('hidden');
      this.ui.screenResult.classList.add('hidden');
    }

    startGame() {
      GS.audio.unlock();
      this.resetWorld();
      this.keys = {};
      this.pointer.active = false;
      this.hideAllOverlays();
      this.ui.hud.classList.remove('hidden');
      this.ui.bossBarWrap.classList.add('hidden');
      this.state = 'playing';

      this.showBanner('WAVE 1 / 1限目の足音 — 3分間生き延びろ！', 2.8);
      this.renderSkillHud();
      this.updateHud();

      // Spawn a few initial enemies right away so gameplay starts immediately
      for (let i = 0; i < 5; i++) {
        this.spawnEnemy(i % 2 === 0 ? 'penguin' : 'monkey', 1.0);
      }

      GS.audio.startBgm();
    }

    goToTitle() {
      GS.audio.pauseBgmFlag();
      this.state = 'title';
      this.hideAllOverlays();
      this.ui.hud.classList.add('hidden');
      this.ui.screenTitle.classList.remove('hidden');
      this.updateTitleBestText();
    }

    pauseGame() {
      if (this.state !== 'playing') return;
      this.state = 'paused';
      this.keys = {};
      this.pointer.active = false;
      this.renderPauseModal();
      this.ui.screenPause.classList.remove('hidden');
    }

    resumeGame() {
      if (this.state !== 'paused') return;
      this.ui.screenPause.classList.add('hidden');
      this.state = 'playing';
      this.lastTimestamp = performance.now();
    }

    renderPauseModal() {
      const derived = this.getDerivedStats();
      this.ui.pauseStats.innerHTML = `
        <div class="pause-stat-item">生存時間: <strong>${formatTime(this.elapsed)}</strong></div>
        <div class="pause-stat-item">レベル: <strong>LV. ${this.player.level}</strong></div>
        <div class="pause-stat-item">移動速度: <strong>${Math.round(derived.moveSpeed)}</strong></div>
        <div class="pause-stat-item">吸引範囲: <strong>${Math.round(derived.pickupRadius)}px</strong></div>
        <div class="pause-stat-item">EXP倍率: <strong>x${derived.expMult.toFixed(2)}</strong></div>
        <div class="pause-stat-item">HP自動回復: <strong>+${derived.regen.toFixed(1)}/秒</strong></div>
      `;
      this.ui.pauseSkills.innerHTML = this.buildSkillPillsHtml();
    }

    buildSkillPillsHtml() {
      return Object.entries(this.player.skills)
        .map(([id, lv]) => {
          const sk = GS.SKILLS[id];
          if (!sk) return '';
          return `<div class="skill-pill"><span>${sk.icon}</span><span>${sk.name}</span><strong>Lv.${lv}</strong></div>`;
        })
        .join('');
    }

    triggerLevelUp() {
      this.player.exp -= this.player.expToNext;
      this.player.level += 1;
      this.player.expToNext = expRequiredForLevel(this.player.level);

      // Small level-up HP heal for good pacing
      const derived = this.getDerivedStats();
      this.player.maxHp = derived.maxHp;
      this.player.hp = Math.min(this.player.maxHp, this.player.hp + 8);

      GS.audio.sfxLevelUp();
      this.spawnRingParticles(this.player.x, this.player.y, '#4de8ff', 22, 180);

      this.state = 'levelup';
      this.keys = {};
      this.pointer.active = false;

      this.currentChoices = GS.getSkillChoices(this.player.skills, 3);
      this.ui.levelupTitle.textContent = `LV. ${this.player.level} に到達！スキルを選択`;
      this.ui.levelupCards.innerHTML = '';

      this.currentChoices.forEach((choice, idx) => {
        const sk = choice.skill;
        const card = document.createElement('button');
        card.type = 'button';
        card.className = 'skill-card' + (sk.type === 'passive' ? ' passive-card' : '');

        const statusTag = choice.isBonus
          ? '<span class="tag tag-new">BONUS</span>'
          : choice.isNew
          ? '<span class="tag tag-new">NEW!</span>'
          : `<span class="tag tag-up">LV.${choice.currentLv} → LV.${choice.nextLv}</span>`;

        const typeTag =
          sk.type === 'active'
            ? '<span class="tag tag-active">自動スキル</span>'
            : '<span class="tag tag-passive">パッシブ</span>';

        const upgradeText = choice.isBonus ? sk.note : sk.levelNotes[choice.nextLv - 1];

        card.innerHTML = `
          <span class="skill-card-key">[${idx + 1}]</span>
          <div class="skill-card-head">
            <div class="skill-card-icon">${sk.icon}</div>
            <div>
              <div class="skill-card-tags">${statusTag}${typeTag}</div>
              <div class="skill-card-name">${sk.name}</div>
            </div>
          </div>
          <div class="skill-card-desc">${sk.desc}</div>
          <div class="skill-card-upgrade">▲ ${upgradeText}</div>
        `;

        card.addEventListener('click', () => this.selectSkillChoice(idx));
        this.ui.levelupCards.appendChild(card);
      });

      this.ui.screenLevelup.classList.remove('hidden');
      this.updateHud();
    }

    selectSkillChoice(index) {
      const choice = this.currentChoices[index];
      if (!choice) return;

      const sk = choice.skill;
      const prevMaxHp = this.getDerivedStats().maxHp;

      if (choice.isBonus) {
        this.player.damageBonus += 0.15;
        this.player.hp = this.player.maxHp;
      } else {
        this.player.skills[sk.id] = choice.nextLv;
        if (sk.type === 'active' && this.player.cooldowns[sk.id] === undefined) {
          this.player.cooldowns[sk.id] = 0.15; // Fire soon after unlocking!
        }
        const newMaxHp = this.getDerivedStats().maxHp;
        this.player.maxHp = newMaxHp;
        if (newMaxHp > prevMaxHp) {
          this.player.hp = Math.min(newMaxHp, this.player.hp + (newMaxHp - prevMaxHp));
        }
      }

      this.ui.screenLevelup.classList.add('hidden');
      this.renderSkillHud();
      this.addFloatingText(this.player.x, this.player.y - 34, `${sk.name} GET!`, '#72ff7a', 15);

      // Handle chained level-ups if massive EXP was collected
      if (this.player.exp >= this.player.expToNext) {
        this.triggerLevelUp();
      } else {
        this.state = 'playing';
        this.lastTimestamp = performance.now();
      }
      this.updateHud();
    }

    endGame(isClear) {
      this.state = isClear ? 'clear' : 'gameover';
      GS.audio.pauseBgmFlag();
      this.keys = {};
      this.pointer.active = false;

      if (isClear) {
        this.clearFlash = 0.8;
        this.stats.score += 2000;
        GS.audio.sfxClear();
        // Convert remaining enemies into celebration bursts
        for (const e of this.enemies) {
          this.spawnBurst(e.x, e.y, '#4de8ff', 6);
        }
        this.enemies = [];
      } else {
        GS.audio.sfxGameOver();
      }

      this.saveBest();

      this.ui.resultBadge.textContent = isClear ? 'STAGE CLEAR!' : 'GAME OVER';
      this.ui.resultBadge.className = 'result-badge ' + (isClear ? 'clear' : 'gameover');
      this.ui.resultTitle.textContent = isClear ? '単位死守＆朝まで生還！' : '単位を落とした…';
      this.ui.resultSubtitle.textContent = isClear
        ? 'ペンギンとサルの大群を退け、見事3分間生き抜いた！'
        : '深夜のキャンパスで力尽きてしまった。スキル編成を変えてリトライしよう！';

      this.ui.resTime.textContent = formatTime(this.elapsed);
      this.ui.resLevel.textContent = `LV. ${this.player.level}`;
      this.ui.resScore.textContent = this.stats.score.toLocaleString();
      this.ui.resKills.textContent = String(this.stats.kills);
      this.ui.resPenguins.textContent = String(this.stats.penguins);
      this.ui.resMonkeys.textContent = String(this.stats.monkeys);
      this.ui.resFood1.textContent = String(this.stats.foods[1]);
      this.ui.resFood2.textContent = String(this.stats.foods[2]);
      this.ui.resFood3.textContent = String(this.stats.foods[3]);
      this.ui.resultSkills.innerHTML = this.buildSkillPillsHtml();

      this.ui.screenResult.classList.remove('hidden');
      this.updateHud();
    }

    showBanner(text, duration) {
      this.ui.waveBanner.textContent = text;
      this.ui.waveBanner.classList.remove('hidden');
      this.bannerTimer = duration || 2.6;
    }

    triggerShake(mag, time) {
      this.shakeMag = Math.max(this.shakeMag, mag);
      this.shakeTime = Math.max(this.shakeTime, time);
    }

    /* ----------------------------------------------------------------------
       Main Loop
       ---------------------------------------------------------------------- */
    loop(timestamp) {
      const rawDt = (timestamp - this.lastTimestamp) / 1000;
      this.lastTimestamp = timestamp;
      const dt = clamp(rawDt, 0, 0.05);

      if (this.state === 'playing') {
        this.update(dt);
      } else if (this.state === 'clear' && this.clearFlash > 0) {
        this.clearFlash = Math.max(0, this.clearFlash - dt * 1.4);
        this.updateParticles(dt);
      }

      this.render();
      requestAnimationFrame((t) => this.loop(t));
    }

    update(dt) {
      this.elapsed += dt;

      // Check 3:00 Stage Clear!
      if (this.elapsed >= GS.CLEAR_TIME) {
        this.elapsed = GS.CLEAR_TIME;
        this.endGame(true);
        return;
      }

      if (this.bannerTimer > 0) {
        this.bannerTimer -= dt;
        if (this.bannerTimer <= 0) {
          this.ui.waveBanner.classList.add('hidden');
        }
      }

      if (this.shakeTime > 0) {
        this.shakeTime = Math.max(0, this.shakeTime - dt);
        if (this.shakeTime === 0) this.shakeMag = 0;
      }

      const derived = this.getDerivedStats();
      this.player.maxHp = derived.maxHp;

      // Passive HP regen
      if (derived.regen > 0 && this.player.hp < this.player.maxHp) {
        this.player.hp = Math.min(this.player.maxHp, this.player.hp + derived.regen * dt);
      }

      this.updatePlayerMovement(dt, derived.moveSpeed);
      this.updateWavesAndSpawning(dt);
      this.updateSkills(dt, derived);
      this.updateProjectiles(dt);
      this.updateEnemyProjectiles(dt, derived);
      if (this.state !== 'playing') return;
      this.updateZones(dt);
      this.updateEnemies(dt, derived);
      if (this.state !== 'playing') return;
      this.updateFoods(dt, derived);
      if (this.state !== 'playing') return;
      this.updateEffects(dt);

      // Camera smooth follow
      this.camera.x = this.player.x;
      this.camera.y = this.player.y;

      this.updateHud();
    }

    updatePlayerMovement(dt, moveSpeed) {
      let mx = 0;
      let my = 0;

      if (this.keys['w'] || this.keys['arrowup']) my -= 1;
      if (this.keys['s'] || this.keys['arrowdown']) my += 1;
      if (this.keys['a'] || this.keys['arrowleft']) mx -= 1;
      if (this.keys['d'] || this.keys['arrowright']) mx += 1;

      if (mx === 0 && my === 0 && this.pointer.active) {
        const dx = this.pointer.x - this.width / 2;
        const dy = this.pointer.y - this.height / 2;
        const d = Math.hypot(dx, dy);
        if (d > 14) {
          mx = dx / d;
          my = dy / d;
        }
      }

      const len = Math.hypot(mx, my);
      if (len > 0) {
        mx /= len;
        my /= len;
        this.player.vx = mx * moveSpeed;
        this.player.vy = my * moveSpeed;
        this.player.x += this.player.vx * dt;
        this.player.y += this.player.vy * dt;
        if (Math.abs(mx) > 0.05) {
          this.player.facing = mx > 0 ? 1 : -1;
        }
        this.player.animTimer += dt * 7.5;
      } else {
        this.player.vx = 0;
        this.player.vy = 0;
        this.player.animTimer += dt * 2.2;
      }

      if (this.player.invulnTimer > 0) {
        this.player.invulnTimer = Math.max(0, this.player.invulnTimer - dt);
      }
    }

    /* ----------------------------------------------------------------------
       Wave & Enemy Spawning
       ---------------------------------------------------------------------- */
    getCurrentWave() {
      let w = GS.WAVES[0];
      for (const wave of GS.WAVES) {
        if (this.elapsed >= wave.startTime) w = wave;
      }
      return w;
    }

    updateWavesAndSpawning(dt) {
      const wave = this.getCurrentWave();
      if (wave.index !== this.currentWaveIndex) {
        this.currentWaveIndex = wave.index;
        if (wave.index > 1) {
          this.showBanner(`${wave.title} 開始！`, 2.6);
        }
      }

      // Trigger scripted Boss events
      for (let i = 0; i < GS.BOSS_EVENTS.length; i++) {
        const ev = GS.BOSS_EVENTS[i];
        if (!this.triggeredBossEvents.has(i) && this.elapsed >= ev.time) {
          this.triggeredBossEvents.add(i);
          const boss = this.spawnEnemy(ev.enemyType, ev.hpMult);
          this.activeBoss = boss;
          this.showBanner(ev.label, 3.4);
          GS.audio.sfxBossWarning();
          this.triggerShake(7, 0.4);
        }
      }

      // Regular spawning
      this.spawnTimer -= dt;
      if (this.spawnTimer <= 0 && this.enemies.length < wave.maxEnemies) {
        const typeId = GS.pickWeightedEnemy(wave.weights);
        this.spawnEnemy(typeId, wave.hpMult);
        // Occasionally spawn a pair in later waves
        if (wave.index >= 3 && Math.random() < 0.35 && this.enemies.length < wave.maxEnemies) {
          this.spawnEnemy(GS.pickWeightedEnemy(wave.weights), wave.hpMult);
        }
        this.spawnTimer = wave.spawnInterval;
      }
    }

    spawnEnemy(typeId, hpMult, customPos) {
      const def = GS.ENEMY_TYPES[typeId];
      if (!def) return null;

      let x, y;
      if (customPos) {
        x = customPos.x;
        y = customPos.y;
      } else {
        const angle = Math.random() * Math.PI * 2;
        const spawnDist = Math.max(this.width, this.height) * 0.56 + 75;
        x = this.player.x + Math.cos(angle) * spawnDist;
        y = this.player.y + Math.sin(angle) * spawnDist;
      }

      const maxHp = Math.round(def.hp * (hpMult || 1));
      const enemy = {
        id: Math.random().toString(36).slice(2),
        typeId: def.id,
        family: def.family,
        name: def.name,
        spriteKey: def.spriteKey,
        behavior: def.behavior,
        isBoss: !!def.isBoss,
        x,
        y,
        vx: 0,
        vy: 0,
        kbx: 0,
        kby: 0,
        facing: 1,
        hp: maxHp,
        maxHp,
        speed: def.speed,
        damage: def.damage,
        radius: def.radius,
        score: def.score,
        knockbackResist: def.knockbackResist,
        dropTable: def.dropTable,
        animTimer: Math.random() * 10,
        flashTimer: 0,
        stunTimer: 0,
        slowTimer: 0,
        slowFactor: 1,
        // AI-specific state
        aiPhase: 'move', // 'move' | 'windup' | 'dash'
        aiTimer: 1.2 + Math.random() * 1.4,
        dashVx: 0,
        dashVy: 0,
        zigOffset: Math.random() * Math.PI * 2,
      };

      this.enemies.push(enemy);
      return enemy;
    }

    /* ----------------------------------------------------------------------
       Active Skills Execution
       ---------------------------------------------------------------------- */
    findNearestEnemies(limit, maxRange) {
      const maxSq = maxRange ? maxRange * maxRange : Infinity;
      const list = [];
      for (const e of this.enemies) {
        const d2 = distSq(this.player.x, this.player.y, e.x, e.y);
        if (d2 <= maxSq) {
          list.push({ e, d2 });
        }
      }
      list.sort((a, b) => a.d2 - b.d2);
      return list.slice(0, limit).map((item) => item.e);
    }

    updateSkills(dt, derived) {
      const sk = this.player.skills;
      const cd = this.player.cooldowns;
      const dmgMult = this.player.damageBonus;

      // 1. Rapid Mouse Click Shot
      if (sk.mouse_click) {
        cd.mouse_click -= dt;
        if (cd.mouse_click <= 0) {
          const st = GS.SKILLS.mouse_click.stats[sk.mouse_click - 1];
          const targets = this.findNearestEnemies(st.count, 580);
          if (targets.length > 0) {
            for (let i = 0; i < st.count; i++) {
              const target = targets[i % targets.length];
              const baseAngle = Math.atan2(target.y - this.player.y, target.x - this.player.x);
              const spread = st.count > 1 && targets.length < st.count ? (i - (st.count - 1) / 2) * 0.14 : 0;
              const angle = baseAngle + spread;
              const isCrit = Math.random() < st.crit;
              this.projectiles.push({
                kind: 'cursor',
                x: this.player.x,
                y: this.player.y - 6,
                vx: Math.cos(angle) * st.speed,
                vy: Math.sin(angle) * st.speed,
                angle,
                radius: 11,
                damage: Math.round(st.damage * dmgMult * (isCrit ? 1.75 : 1)),
                isCrit,
                pierceLeft: st.pierce,
                knockback: 90,
                life: 1.5,
                hitSet: new Set(),
              });
            }
            GS.audio.sfxShoot();
            cd.mouse_click = st.cooldown * derived.cdMult;
          } else {
            cd.mouse_click = 0.15;
          }
        }
      }

      // 2. RGB Mechanical Keyboard Slam
      if (sk.keyboard_slam) {
        cd.keyboard_slam -= dt;
        if (cd.keyboard_slam <= 0) {
          const st = GS.SKILLS.keyboard_slam.stats[sk.keyboard_slam - 1];
          this.shockwaves.push({
            x: this.player.x,
            y: this.player.y,
            radius: 16,
            maxRadius: st.radius,
            alpha: 1,
          });
          // Damage & knockback enemies in radius
          const rSq = st.radius * st.radius;
          for (const e of this.enemies) {
            const d2 = distSq(this.player.x, this.player.y, e.x, e.y);
            if (d2 <= rSq) {
              const angle = Math.atan2(e.y - this.player.y, e.x - this.player.x);
              this.damageEnemy(e, Math.round(st.damage * dmgMult), {
                kbx: Math.cos(angle) * st.knockback,
                kby: Math.sin(angle) * st.knockback,
              });
            }
          }
          // Launch flying RGB keycaps
          const keyLabels = ['W', 'A', 'S', 'D', 'F', 'R', '⏎', '␣'];
          const offsetAngle = Math.random() * Math.PI * 2;
          for (let i = 0; i < st.keyCount; i++) {
            const a = offsetAngle + (i * Math.PI * 2) / st.keyCount;
            this.projectiles.push({
              kind: 'keycap',
              label: keyLabels[i % keyLabels.length],
              color: ['#4de8ff', '#ff4fd8', '#72ff7a', '#ffd447'][i % 4],
              x: this.player.x,
              y: this.player.y,
              vx: Math.cos(a) * 340,
              vy: Math.sin(a) * 340,
              angle: a,
              radius: 12,
              damage: Math.round(st.damage * 0.55 * dmgMult),
              pierceLeft: 1,
              knockback: 180,
              life: 0.72,
              hitSet: new Set(),
            });
          }
          GS.audio.sfxKeySlam();
          this.triggerShake(4, 0.14);
          cd.keyboard_slam = st.cooldown * derived.cdMult;
        }
      }

      // 3. Multi Gaming Monitor Orbit (continuous)
      if (sk.monitor_orbit) {
        const st = GS.SKILLS.monitor_orbit.stats[sk.monitor_orbit - 1];
        this.player.orbitAngle += st.spinSpeed * dt;

        // Tick down per-enemy hit cooldowns
        for (const [eid, timer] of this.player.orbitHitCooldowns.entries()) {
          if (timer - dt <= 0) this.player.orbitHitCooldowns.delete(eid);
          else this.player.orbitHitCooldowns.set(eid, timer - dt);
        }

        for (let i = 0; i < st.count; i++) {
          const a = this.player.orbitAngle + (i * Math.PI * 2) / st.count;
          const mx = this.player.x + Math.cos(a) * st.radius;
          const my = this.player.y + Math.sin(a) * st.radius;
          for (const e of this.enemies) {
            if (this.player.orbitHitCooldowns.has(e.id)) continue;
            const hitR = 20 + e.radius;
            if (distSq(mx, my, e.x, e.y) <= hitR * hitR) {
              const pushAngle = Math.atan2(e.y - this.player.y, e.x - this.player.x);
              this.damageEnemy(e, Math.round(st.damage * dmgMult), {
                kbx: Math.cos(pushAngle) * 120,
                kby: Math.sin(pushAngle) * 120,
              });
              this.player.orbitHitCooldowns.set(e.id, 0.34);
              this.spawnBurst(mx, my, '#4de8ff', 4);
            }
          }
        }
      }

      // 4. Energy Drink Splash Zone
      if (sk.energy_splash) {
        cd.energy_splash -= dt;
        if (cd.energy_splash <= 0) {
          const st = GS.SKILLS.energy_splash.stats[sk.energy_splash - 1];
          const nearby = this.findNearestEnemies(10, 420);
          for (let i = 0; i < st.count; i++) {
            let tx, ty;
            if (nearby.length > 0) {
              const pick = nearby[Math.floor(Math.random() * nearby.length)];
              tx = pick.x + (Math.random() - 0.5) * 40;
              ty = pick.y + (Math.random() - 0.5) * 40;
            } else {
              const a = Math.random() * Math.PI * 2;
              tx = this.player.x + Math.cos(a) * 150;
              ty = this.player.y + Math.sin(a) * 150;
            }
            const travelTime = 0.42;
            this.projectiles.push({
              kind: 'energy_can',
              x: this.player.x,
              y: this.player.y - 8,
              startX: this.player.x,
              startY: this.player.y - 8,
              targetX: tx,
              targetY: ty,
              elapsed: 0,
              travelTime,
              zoneSpec: {
                radius: st.radius,
                damage: Math.round(st.damage * dmgMult),
                duration: st.duration,
                slow: st.slow,
              },
            });
          }
          cd.energy_splash = st.cooldown * derived.cdMult;
        }
      }

      // 5. 5GHz Wi-Fi Lightning Strike
      if (sk.wifi_lightning) {
        cd.wifi_lightning -= dt;
        if (cd.wifi_lightning <= 0) {
          const st = GS.SKILLS.wifi_lightning.stats[sk.wifi_lightning - 1];
          const pool = this.findNearestEnemies(18, 480);
          if (pool.length > 0) {
            GS.audio.sfxZap();
            for (let i = 0; i < st.strikes; i++) {
              const first = pool[Math.floor(Math.random() * pool.length)];
              if (!first || first.hp <= 0) continue;
              const chainPoints = [{ x: first.x, y: first.y - 260 }, { x: first.x, y: first.y }];
              this.damageEnemy(first, Math.round(st.damage * dmgMult), { stun: st.stun });
              this.spawnBurst(first.x, first.y, '#7ef0ff', 7);

              let prev = first;
              const visited = new Set([first.id]);
              for (let c = 0; c < st.chains; c++) {
                let nextTarget = null;
                let bestD2 = 175 * 175;
                for (const other of this.enemies) {
                  if (other.hp <= 0 || visited.has(other.id)) continue;
                  const d2 = distSq(prev.x, prev.y, other.x, other.y);
                  if (d2 < bestD2) {
                    bestD2 = d2;
                    nextTarget = other;
                  }
                }
                if (!nextTarget) break;
                visited.add(nextTarget.id);
                chainPoints.push({ x: nextTarget.x, y: nextTarget.y });
                this.damageEnemy(nextTarget, Math.round(st.damage * 0.78 * dmgMult), { stun: st.stun * 0.7 });
                this.spawnBurst(nextTarget.x, nextTarget.y, '#4de8ff', 5);
                prev = nextTarget;
              }

              this.lightnings.push({ points: chainPoints, timer: 0.24, maxTimer: 0.24 });
            }
            cd.wifi_lightning = st.cooldown * derived.cdMult;
          } else {
            cd.wifi_lightning = 0.25;
          }
        }
      }

      // 6. Pro Controller Boomerang
      if (sk.controller_boom) {
        cd.controller_boom -= dt;
        if (cd.controller_boom <= 0) {
          const st = GS.SKILLS.controller_boom.stats[sk.controller_boom - 1];
          const nearest = this.findNearestEnemies(1, 520)[0];
          const baseAngle = nearest
            ? Math.atan2(nearest.y - this.player.y, nearest.x - this.player.x)
            : this.player.facing > 0
            ? 0
            : Math.PI;

          for (let i = 0; i < st.count; i++) {
            const angle = baseAngle + (i * Math.PI * 2) / st.count;
            this.projectiles.push({
              kind: 'boomerang',
              x: this.player.x,
              y: this.player.y,
              vx: Math.cos(angle) * st.speed,
              vy: Math.sin(angle) * st.speed,
              speed: st.speed,
              spin: 0,
              radius: st.radius,
              damage: Math.round(st.damage * dmgMult),
              elapsed: 0,
              returnTime: st.returnTime,
              returning: false,
              hitSet: new Set(),
            });
          }
          GS.audio.sfxShoot();
          cd.controller_boom = st.cooldown * derived.cdMult;
        }
      }
    }

    updateProjectiles(dt) {
      for (let i = this.projectiles.length - 1; i >= 0; i--) {
        const p = this.projectiles[i];

        if (p.kind === 'energy_can') {
          p.elapsed += dt;
          const t = clamp(p.elapsed / p.travelTime, 0, 1);
          p.x = p.startX + (p.targetX - p.startX) * t;
          p.y = p.startY + (p.targetY - p.startY) * t - Math.sin(t * Math.PI) * 72;
          if (t >= 1) {
            this.zones.push({
              x: p.targetX,
              y: p.targetY,
              radius: p.zoneSpec.radius,
              damage: p.zoneSpec.damage,
              slow: p.zoneSpec.slow,
              life: p.zoneSpec.duration,
              maxLife: p.zoneSpec.duration,
              tickTimer: 0.05,
            });
            GS.audio.sfxSplash();
            this.spawnRingParticles(p.targetX, p.targetY, '#72ff7a', 12, 90);
            this.projectiles.splice(i, 1);
          }
          continue;
        }

        if (p.kind === 'boomerang') {
          p.elapsed += dt;
          p.spin += dt * 15;
          if (!p.returning) {
            const decel = Math.max(0.2, 1 - p.elapsed / p.returnTime);
            p.x += p.vx * decel * dt;
            p.y += p.vy * decel * dt;
            if (p.elapsed >= p.returnTime) {
              p.returning = true;
              p.hitSet.clear(); // Can hit enemies again on return trip!
            }
          } else {
            const dx = this.player.x - p.x;
            const dy = this.player.y - p.y;
            const d = Math.hypot(dx, dy);
            if (d < 26 || p.elapsed > p.returnTime * 3.2) {
              this.projectiles.splice(i, 1);
              continue;
            }
            const retSpeed = p.speed * 1.25;
            p.x += (dx / d) * retSpeed * dt;
            p.y += (dy / d) * retSpeed * dt;
          }

          for (const e of this.enemies) {
            if (e.hp <= 0 || p.hitSet.has(e.id)) continue;
            const hr = p.radius + e.radius;
            if (distSq(p.x, p.y, e.x, e.y) <= hr * hr) {
              p.hitSet.add(e.id);
              const ang = Math.atan2(e.y - p.y, e.x - p.x);
              this.damageEnemy(e, p.damage, { kbx: Math.cos(ang) * 140, kby: Math.sin(ang) * 140 });
            }
          }
          continue;
        }

        // Standard linear projectile (cursor, keycap)
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.life -= dt;
        if (p.life <= 0) {
          this.projectiles.splice(i, 1);
          continue;
        }

        let removed = false;
        for (const e of this.enemies) {
          if (e.hp <= 0 || p.hitSet.has(e.id)) continue;
          const hr = p.radius + e.radius;
          if (distSq(p.x, p.y, e.x, e.y) <= hr * hr) {
            p.hitSet.add(e.id);
            const ang = Math.atan2(p.vy, p.vx);
            this.damageEnemy(e, p.damage, {
              kbx: Math.cos(ang) * (p.knockback || 80),
              kby: Math.sin(ang) * (p.knockback || 80),
              isCrit: p.isCrit,
            });
            if (p.pierceLeft > 0) {
              p.pierceLeft -= 1;
            } else {
              this.projectiles.splice(i, 1);
              removed = true;
              break;
            }
          }
        }
        if (removed) continue;
      }
    }

    updateZones(dt) {
      for (let i = this.zones.length - 1; i >= 0; i--) {
        const z = this.zones[i];
        z.life -= dt;
        if (z.life <= 0) {
          this.zones.splice(i, 1);
          continue;
        }
        z.tickTimer -= dt;
        const doTick = z.tickTimer <= 0;
        if (doTick) z.tickTimer = 0.35;

        const rSq = z.radius * z.radius;
        for (const e of this.enemies) {
          if (e.hp <= 0) continue;
          if (distSq(z.x, z.y, e.x, e.y) <= rSq) {
            e.slowTimer = 0.25;
            e.slowFactor = Math.min(e.slowFactor, 1 - z.slow);
            if (doTick) {
              this.damageEnemy(e, z.damage, { silent: true });
            }
          }
        }
      }
    }

    updateEnemyProjectiles(dt, derived) {
      for (let i = this.enemyProjectiles.length - 1; i >= 0; i--) {
        const b = this.enemyProjectiles[i];
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        b.spin += dt * 11;
        b.life -= dt;
        if (b.life <= 0) {
          this.enemyProjectiles.splice(i, 1);
          continue;
        }
        const hr = b.radius + this.player.radius - 2;
        if (distSq(b.x, b.y, this.player.x, this.player.y) <= hr * hr) {
          this.damagePlayer(b.damage, derived.armor);
          this.spawnBurst(b.x, b.y, '#ffe44d', 6);
          this.enemyProjectiles.splice(i, 1);
        }
      }
    }

    /* ----------------------------------------------------------------------
       Enemies AI, Combat & Drops
       ---------------------------------------------------------------------- */
    damageEnemy(enemy, amount, opts) {
      if (!enemy || enemy.hp <= 0) return;
      const o = opts || {};
      enemy.hp -= amount;
      enemy.flashTimer = 0.09;

      if (o.stun && !enemy.isBoss) {
        enemy.stunTimer = Math.max(enemy.stunTimer, o.stun);
      } else if (o.stun && enemy.isBoss) {
        enemy.stunTimer = Math.max(enemy.stunTimer, o.stun * 0.2);
      }

      if (o.kbx || o.kby) {
        const mult = 1 - enemy.knockbackResist;
        enemy.kbx += (o.kbx || 0) * mult;
        enemy.kby += (o.kby || 0) * mult;
      }

      if (!o.silent) GS.audio.sfxHit();

      const txtColor = o.isCrit ? '#ffd447' : '#ffffff';
      const txtLabel = o.isCrit ? `${amount}!` : String(amount);
      this.addFloatingText(
        enemy.x + (Math.random() - 0.5) * 14,
        enemy.y - enemy.radius,
        txtLabel,
        txtColor,
        o.isCrit ? 15 : 12
      );

      if (enemy.hp <= 0) {
        this.onEnemyKilled(enemy);
      }
    }

    onEnemyKilled(enemy) {
      this.stats.kills += 1;
      this.stats.score += enemy.score;
      if (enemy.family === 'penguin') this.stats.penguins += 1;
      else if (enemy.family === 'monkey') this.stats.monkeys += 1;

      GS.audio.sfxKill();
      const burstColor = enemy.family === 'penguin' ? '#7ec8ff' : '#e09850';
      this.spawnBurst(enemy.x, enemy.y, burstColor, enemy.isBoss ? 26 : 9);

      if (enemy.isBoss) {
        this.triggerShake(8, 0.35);
        this.showBanner(`${enemy.name} を撃破！特盛カツカレー獲得チャンス！`, 3.0);
        // Boss drops guaranteed Rank 3 + bonus Rank 2 foods
        this.spawnFood(enemy.x, enemy.y, 3);
        this.spawnFood(enemy.x - 28, enemy.y + 12, 2);
        this.spawnFood(enemy.x + 28, enemy.y + 12, 2);
        if (this.activeBoss && this.activeBoss.id === enemy.id) {
          this.activeBoss = null;
        }
      } else {
        const rank = GS.rollFoodRank(enemy.dropTable);
        this.spawnFood(enemy.x, enemy.y, rank);
      }
    }

    damagePlayer(rawDamage, armor) {
      if (this.player.invulnTimer > 0 || this.state !== 'playing') return;
      const dmg = Math.max(2, Math.round(rawDamage - (armor || 0)));
      this.player.hp = Math.max(0, this.player.hp - dmg);
      this.player.invulnTimer = 0.55;
      GS.audio.sfxHurt();
      this.triggerShake(6, 0.22);
      this.addFloatingText(this.player.x, this.player.y - 26, `-${dmg}`, '#ff4f64', 16);

      if (this.player.hp <= 0) {
        this.endGame(false);
      }
    }

    updateEnemies(dt, derived) {
      const px = this.player.x;
      const py = this.player.y;

      for (let i = this.enemies.length - 1; i >= 0; i--) {
        const e = this.enemies[i];
        if (e.hp <= 0) {
          this.enemies.splice(i, 1);
          continue;
        }

        if (e.flashTimer > 0) e.flashTimer = Math.max(0, e.flashTimer - dt);

        if (e.slowTimer > 0) {
          e.slowTimer -= dt;
          if (e.slowTimer <= 0) e.slowFactor = 1;
        }

        // Apply knockback decay
        if (Math.abs(e.kbx) > 1 || Math.abs(e.kby) > 1) {
          e.x += e.kbx * dt;
          e.y += e.kby * dt;
          e.kbx *= Math.pow(0.015, dt);
          e.kby *= Math.pow(0.015, dt);
        }

        if (e.stunTimer > 0) {
          e.stunTimer -= dt;
          continue;
        }

        const dx = px - e.x;
        const dy = py - e.y;
        const dist = Math.hypot(dx, dy) || 1;
        const nx = dx / dist;
        const ny = dy / dist;

        // Relocate non-boss enemies if they fall way behind
        if (!e.isBoss && dist > 1050) {
          const a = Math.random() * Math.PI * 2;
          const r = Math.max(this.width, this.height) * 0.55 + 60;
          e.x = px + Math.cos(a) * r;
          e.y = py + Math.sin(a) * r;
          continue;
        }

        const effSpeed = e.speed * e.slowFactor;
        e.animTimer += dt * 6;

        // Distinct behaviors for Penguins & Monkeys
        if (e.behavior === 'chase') {
          e.vx = nx * effSpeed;
          e.vy = ny * effSpeed;
        } else if (e.behavior === 'zigzag') {
          // Agile weaving monkey!
          const perpX = -ny;
          const perpY = nx;
          const wave = Math.sin(this.elapsed * 5.2 + e.zigOffset) * 0.72;
          e.vx = (nx + perpX * wave) * effSpeed;
          e.vy = (ny + perpY * wave) * effSpeed;
        } else if (e.behavior === 'slide_dash') {
          // Sliding Penguin: telegraphed belly-slide dash
          if (e.aiPhase === 'move') {
            e.vx = nx * effSpeed;
            e.vy = ny * effSpeed;
            e.aiTimer -= dt;
            if (e.aiTimer <= 0 && dist < 290 && dist > 70) {
              e.aiPhase = 'windup';
              e.aiTimer = 0.45;
              e.dashVx = nx * effSpeed * 3.3;
              e.dashVy = ny * effSpeed * 3.3;
            }
          } else if (e.aiPhase === 'windup') {
            e.vx = 0;
            e.vy = 0;
            e.aiTimer -= dt;
            if (e.aiTimer <= 0) {
              e.aiPhase = 'dash';
              e.aiTimer = 0.52;
            }
          } else if (e.aiPhase === 'dash') {
            e.vx = e.dashVx;
            e.vy = e.dashVy;
            if (Math.random() < 0.55) {
              this.particles.push({
                x: e.x,
                y: e.y + 8,
                vx: (Math.random() - 0.5) * 30,
                vy: (Math.random() - 0.5) * 30,
                color: '#aef2ff',
                size: 3,
                life: 0.28,
                maxLife: 0.28,
              });
            }
            e.aiTimer -= dt;
            if (e.aiTimer <= 0) {
              e.aiPhase = 'move';
              e.aiTimer = 2.0 + Math.random() * 1.2;
            }
          }
        } else if (e.behavior === 'ranged_banana') {
          // Banana-Toss Monkey: keeps mid-range & tosses spinning bananas
          if (dist > 250) {
            e.vx = nx * effSpeed;
            e.vy = ny * effSpeed;
          } else if (dist < 145) {
            e.vx = -nx * effSpeed * 0.7;
            e.vy = -ny * effSpeed * 0.7;
          } else {
            // Strafe around player
            e.vx = -ny * effSpeed * 0.65;
            e.vy = nx * effSpeed * 0.65;
          }
          e.aiTimer -= dt;
          if (e.aiTimer <= 0 && dist < 440) {
            e.aiTimer = 2.2 + Math.random() * 0.8;
            this.enemyProjectiles.push({
              kind: 'banana',
              x: e.x,
              y: e.y - 6,
              vx: nx * 245,
              vy: ny * 245,
              spin: 0,
              radius: 10,
              damage: 11,
              life: 2.3,
            });
          }
        } else if (e.behavior === 'boss_monkey') {
          // Boss Ape: aggressive chase + 5-banana spread barrage
          e.vx = nx * effSpeed;
          e.vy = ny * effSpeed;
          e.aiTimer -= dt;
          if (e.aiTimer <= 0) {
            e.aiTimer = 2.8;
            const baseA = Math.atan2(dy, dx);
            for (let k = -2; k <= 2; k++) {
              const a = baseA + k * 0.22;
              this.enemyProjectiles.push({
                kind: 'banana',
                x: e.x,
                y: e.y,
                vx: Math.cos(a) * 240,
                vy: Math.sin(a) * 240,
                spin: 0,
                radius: 11,
                damage: 13,
                life: 2.6,
              });
            }
          }
        } else if (e.behavior === 'boss_penguin') {
          // Emperor Penguin: chases + periodically belly-slides & summons penguin helpers
          if (e.aiPhase === 'move') {
            e.vx = nx * effSpeed;
            e.vy = ny * effSpeed;
            e.aiTimer -= dt;
            if (e.aiTimer <= 0) {
              e.aiPhase = 'windup';
              e.aiTimer = 0.55;
              e.dashVx = nx * effSpeed * 2.8;
              e.dashVy = ny * effSpeed * 2.8;
            }
          } else if (e.aiPhase === 'windup') {
            e.vx = 0;
            e.vy = 0;
            e.aiTimer -= dt;
            if (e.aiTimer <= 0) {
              e.aiPhase = 'dash';
              e.aiTimer = 0.65;
              // Summon 2 mini penguins on dash start
              if (this.enemies.length < 95) {
                this.spawnEnemy('penguin', 1.4, { x: e.x - 42, y: e.y });
                this.spawnEnemy('penguin', 1.4, { x: e.x + 42, y: e.y });
              }
            }
          } else if (e.aiPhase === 'dash') {
            e.vx = e.dashVx;
            e.vy = e.dashVy;
            e.aiTimer -= dt;
            if (e.aiTimer <= 0) {
              e.aiPhase = 'move';
              e.aiTimer = 2.6;
            }
          }
        }

        e.x += e.vx * dt;
        e.y += e.vy * dt;
        if (Math.abs(e.vx) > 5) {
          e.facing = e.vx > 0 ? 1 : -1;
        }

        // Contact damage check with player
        const hitDist = e.radius + this.player.radius - 4;
        if (distSq(e.x, e.y, px, py) <= hitDist * hitDist) {
          this.damagePlayer(e.damage, derived.armor);
        }
      }

      // Soft separation between nearby enemies so swarms stay readable
      const count = this.enemies.length;
      for (let i = 0; i < count; i++) {
        const a = this.enemies[i];
        for (let j = i + 1; j < count; j++) {
          const b = this.enemies[j];
          const minSep = (a.radius + b.radius) * 0.72;
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const d2 = dx * dx + dy * dy;
          if (d2 > 0.01 && d2 < minSep * minSep) {
            const d = Math.sqrt(d2);
            const push = (minSep - d) * 0.35;
            const ox = (dx / d) * push;
            const oy = (dy / d) * push;
            if (!a.isBoss) { a.x -= ox; a.y -= oy; }
            if (!b.isBoss) { b.x += ox; b.y += oy; }
          }
        }
      }
    }

    /* ----------------------------------------------------------------------
       3-Tier Food Drops & EXP Collection
       ---------------------------------------------------------------------- */
    spawnFood(x, y, rank) {
      const def = GS.FOOD_RANKS[rank] || GS.FOOD_RANKS[1];
      // Prevent runaway floor clutter while preserving high-rank foods
      if (this.foods.length > 160 && rank === 1) {
        const oldestLow = this.foods.findIndex((f) => f.rank === 1);
        if (oldestLow >= 0) this.foods.splice(oldestLow, 1);
      }
      this.foods.push({
        x: x + (Math.random() - 0.5) * 14,
        y: y + (Math.random() - 0.5) * 14,
        rank: def.rank,
        exp: def.exp,
        heal: def.heal,
        score: def.score,
        spriteKey: def.spriteKey,
        auraColor: def.auraColor,
        ringColor: def.ringColor,
        radius: def.radius,
        bobOffset: Math.random() * Math.PI * 2,
        magnetized: false,
      });
    }

    updateFoods(dt, derived) {
      const px = this.player.x;
      const py = this.player.y;
      const magR2 = derived.pickupRadius * derived.pickupRadius;

      for (let i = this.foods.length - 1; i >= 0; i--) {
        const f = this.foods[i];
        const dx = px - f.x;
        const dy = py - f.y;
        const d2 = dx * dx + dy * dy;

        if (d2 <= magR2) {
          f.magnetized = true;
        }

        if (f.magnetized) {
          const d = Math.sqrt(d2) || 1;
          const pullSpeed = 480;
          f.x += (dx / d) * pullSpeed * dt;
          f.y += (dy / d) * pullSpeed * dt;
        }

        if (d2 <= 24 * 24) {
          this.collectFood(f, derived);
          this.foods.splice(i, 1);
          // Stop collecting further foods on this tick if levelup paused the loop
          if (this.state !== 'playing') return;
        }
      }
    }

    collectFood(food, derived) {
      const gainedExp = Math.round(food.exp * derived.expMult);
      this.player.exp += gainedExp;
      this.stats.score += food.score;
      this.stats.foods[food.rank] = (this.stats.foods[food.rank] || 0) + 1;

      GS.audio.sfxPickup(food.rank);

      if (food.heal > 0) {
        const before = this.player.hp;
        this.player.hp = Math.min(this.player.maxHp, this.player.hp + food.heal);
        const healed = Math.round(this.player.hp - before);
        if (healed > 0) {
          this.addFloatingText(this.player.x + 14, this.player.y - 30, `+${healed} HP`, '#72ff7a', 13);
        }
      }

      const expColor = food.rank === 3 ? '#ff69e0' : food.rank === 2 ? '#ffd447' : '#7ef0ff';
      const label = food.rank === 3 ? `★3 +${gainedExp} EXP!` : `+${gainedExp} EXP`;
      this.addFloatingText(food.x, food.y - 12, label, expColor, food.rank === 3 ? 16 : 11);
      this.spawnBurst(food.x, food.y, food.ringColor, food.rank * 4);

      if (this.player.exp >= this.player.expToNext) {
        this.triggerLevelUp();
      }
    }

    /* ----------------------------------------------------------------------
       Visual Effects & Particles
       ---------------------------------------------------------------------- */
    addFloatingText(x, y, text, color, size) {
      if (this.floatingTexts.length > 75) this.floatingTexts.shift();
      this.floatingTexts.push({
        x,
        y,
        vy: -42,
        text,
        color: color || '#fff',
        size: size || 13,
        life: 0.72,
        maxLife: 0.72,
      });
    }

    spawnBurst(x, y, color, count) {
      for (let i = 0; i < count; i++) {
        const a = Math.random() * Math.PI * 2;
        const spd = 40 + Math.random() * 130;
        this.particles.push({
          x,
          y,
          vx: Math.cos(a) * spd,
          vy: Math.sin(a) * spd,
          color,
          size: 2 + Math.random() * 3,
          life: 0.25 + Math.random() * 0.25,
          maxLife: 0.5,
        });
      }
    }

    spawnRingParticles(x, y, color, count, speed) {
      for (let i = 0; i < count; i++) {
        const a = (i * Math.PI * 2) / count;
        this.particles.push({
          x,
          y,
          vx: Math.cos(a) * speed,
          vy: Math.sin(a) * speed,
          color,
          size: 3.5,
          life: 0.35,
          maxLife: 0.35,
        });
      }
    }

    updateParticles(dt) {
      for (let i = this.particles.length - 1; i >= 0; i--) {
        const pt = this.particles[i];
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        pt.vx *= 0.94;
        pt.vy *= 0.94;
        pt.life -= dt;
        if (pt.life <= 0) this.particles.splice(i, 1);
      }
    }

    updateEffects(dt) {
      this.updateParticles(dt);

      for (let i = this.shockwaves.length - 1; i >= 0; i--) {
        const sw = this.shockwaves[i];
        sw.radius += (sw.maxRadius - sw.radius) * Math.min(1, dt * 14) + 120 * dt;
        sw.alpha -= dt * 3.1;
        if (sw.alpha <= 0 || sw.radius >= sw.maxRadius) {
          this.shockwaves.splice(i, 1);
        }
      }

      for (let i = this.lightnings.length - 1; i >= 0; i--) {
        this.lightnings[i].timer -= dt;
        if (this.lightnings[i].timer <= 0) this.lightnings.splice(i, 1);
      }

      for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
        const ft = this.floatingTexts[i];
        ft.y += ft.vy * dt;
        ft.vy *= 0.95;
        ft.life -= dt;
        if (ft.life <= 0) this.floatingTexts.splice(i, 1);
      }
    }

    /* ----------------------------------------------------------------------
       HUD Sync
       ---------------------------------------------------------------------- */
    renderSkillHud() {
      this.ui.hudSkills.innerHTML = '';
      for (const [id, lv] of Object.entries(this.player.skills)) {
        const sk = GS.SKILLS[id];
        if (!sk) continue;
        const slot = document.createElement('div');
        slot.className = 'skill-slot' + (sk.type === 'passive' ? ' passive' : '');
        slot.title = `${sk.name} (Lv.${lv})`;
        slot.innerHTML = `<span>${sk.icon}</span><span class="skill-slot-lvl">${lv === sk.maxLevel ? 'MAX' : 'Lv' + lv}</span>`;
        this.ui.hudSkills.appendChild(slot);
      }
    }

    updateHud() {
      const p = this.player;
      const expPct = clamp((p.exp / p.expToNext) * 100, 0, 100);
      this.ui.expFill.style.width = expPct.toFixed(1) + '%';
      this.ui.hudLevel.textContent = `LV. ${p.level}`;
      this.ui.hudExpText.textContent =
        p.exp >= p.expToNext
          ? `LEVEL UP!`
          : `${Math.floor(p.exp)} / ${p.expToNext} EXP`;

      this.ui.hudTimer.textContent = `${formatTime(this.elapsed)} / ${formatTime(GS.CLEAR_TIME)}`;
      this.ui.hudWave.textContent = this.getCurrentWave().title;
      this.ui.hudKills.textContent = String(this.stats.kills);
      this.ui.hudScore.textContent = this.stats.score.toLocaleString();

      const hpPct = clamp((p.hp / p.maxHp) * 100, 0, 100);
      this.ui.hpFill.style.width = hpPct.toFixed(1) + '%';
      this.ui.hpFill.classList.toggle('low', hpPct < 30);
      this.ui.hudHpText.textContent = `${Math.ceil(p.hp)} / ${Math.round(p.maxHp)}`;

      if (this.activeBoss && this.activeBoss.hp > 0) {
        this.ui.bossBarWrap.classList.remove('hidden');
        this.ui.bossName.textContent = `👑 ${this.activeBoss.name}`;
        const bPct = clamp((this.activeBoss.hp / this.activeBoss.maxHp) * 100, 0, 100);
        this.ui.bossHpFill.style.width = bPct.toFixed(1) + '%';
      } else {
        this.ui.bossBarWrap.classList.add('hidden');
      }
    }

    /* ----------------------------------------------------------------------
       Canvas Renderer
       ---------------------------------------------------------------------- */
    render() {
      const ctx = this.ctx;
      const w = this.width;
      const h = this.height;

      ctx.clearRect(0, 0, w, h);

      let shakeX = 0;
      let shakeY = 0;
      if (this.shakeTime > 0) {
        shakeX = (Math.random() - 0.5) * 2 * this.shakeMag;
        shakeY = (Math.random() - 0.5) * 2 * this.shakeMag;
      }

      const camX = this.camera.x - w / 2 + shakeX;
      const camY = this.camera.y - h / 2 + shakeY;

      this.drawCampusFloor(ctx, camX, camY, w, h);

      ctx.save();
      ctx.translate(-camX, -camY);

      // 1. Energy Drink Zones (ground layer)
      for (const z of this.zones) {
        const fade = clamp(z.life / Math.min(0.6, z.maxLife), 0, 1);
        const pulse = 1 + Math.sin(this.elapsed * 9) * 0.04;
        ctx.save();
        ctx.globalAlpha = 0.42 * fade;
        ctx.fillStyle = '#38f26c';
        ctx.beginPath();
        ctx.arc(z.x, z.y, z.radius * pulse, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 0.85 * fade;
        ctx.strokeStyle = '#9dff73';
        ctx.lineWidth = 2.5;
        ctx.stroke();
        ctx.restore();
      }

      // 2. Keyboard Shockwaves
      for (const sw of this.shockwaves) {
        ctx.save();
        ctx.globalAlpha = clamp(sw.alpha, 0, 1);
        ctx.strokeStyle = '#4de8ff';
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.arc(sw.x, sw.y, sw.radius, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = '#ff4fd8';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(sw.x, sw.y, Math.max(4, sw.radius - 7), 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // 3. 3-Tier Food Drops
      for (const f of this.foods) {
        const bob = Math.sin(this.elapsed * 4.5 + f.bobOffset) * 3;
        const img = GS.Sprites[f.spriteKey];
        if (!img) continue;

        // Rank aura glow
        ctx.save();
        ctx.fillStyle = f.auraColor;
        ctx.beginPath();
        ctx.arc(f.x, f.y + bob, f.radius + (f.rank === 3 ? 6 + Math.sin(this.elapsed * 8) * 3 : 2), 0, Math.PI * 2);
        ctx.fill();

        if (f.rank >= 2) {
          ctx.strokeStyle = f.ringColor;
          ctx.lineWidth = f.rank === 3 ? 2 : 1.2;
          ctx.beginPath();
          ctx.arc(f.x, f.y + bob, f.radius + 3, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.restore();

        ctx.drawImage(img, Math.round(f.x - img.width / 2), Math.round(f.y - img.height / 2 + bob));
      }

      // 4. Enemies (sorted slightly by Y for clean depth)
      const sortedEnemies = this.enemies.slice().sort((a, b) => a.y - b.y);
      for (const e of sortedEnemies) {
        this.drawEnemy(ctx, e);
      }

      // 5. Player
      this.drawPlayer(ctx);

      // 6. Orbiting Gaming Monitors
      if (this.player.skills.monitor_orbit) {
        const st = GS.SKILLS.monitor_orbit.stats[this.player.skills.monitor_orbit - 1];
        const mImg = GS.Sprites.monitor;
        for (let i = 0; i < st.count; i++) {
          const a = this.player.orbitAngle + (i * Math.PI * 2) / st.count;
          const mx = this.player.x + Math.cos(a) * st.radius;
          const my = this.player.y + Math.sin(a) * st.radius;
          ctx.save();
          ctx.fillStyle = 'rgba(77, 232, 255, 0.25)';
          ctx.beginPath();
          ctx.arc(mx, my, 17, 0, Math.PI * 2);
          ctx.fill();
          ctx.drawImage(mImg, Math.round(mx - mImg.width / 2), Math.round(my - mImg.height / 2));
          ctx.restore();
        }
      }

      // 7. Player Projectiles
      for (const p of this.projectiles) {
        this.drawPlayerProjectile(ctx, p);
      }

      // 8. Enemy Projectiles (Bananas)
      for (const b of this.enemyProjectiles) {
        ctx.save();
        ctx.translate(b.x, b.y);
        ctx.rotate(b.spin);
        ctx.fillStyle = 'rgba(255, 228, 77, 0.28)';
        ctx.beginPath();
        ctx.arc(0, 0, 12, 0, Math.PI * 2);
        ctx.fill();
        const img = GS.Sprites.banana;
        ctx.drawImage(img, -img.width / 2, -img.height / 2);
        ctx.restore();
      }

      // 9. Wi-Fi Lightning Bolts
      for (const bolt of this.lightnings) {
        const alpha = bolt.timer / bolt.maxTimer;
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.strokeStyle = '#4de8ff';
        ctx.lineWidth = 5;
        this.traceJaggedLine(ctx, bolt.points);
        ctx.stroke();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        this.traceJaggedLine(ctx, bolt.points);
        ctx.stroke();
        ctx.restore();
      }

      // 10. Particles
      for (const pt of this.particles) {
        ctx.save();
        ctx.globalAlpha = clamp(pt.life / pt.maxLife, 0, 1);
        ctx.fillStyle = pt.color;
        ctx.fillRect(pt.x - pt.size / 2, pt.y - pt.size / 2, pt.size, pt.size);
        ctx.restore();
      }

      // 11. Floating Damage / EXP Numbers
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (const ft of this.floatingTexts) {
        ctx.save();
        ctx.globalAlpha = clamp(ft.life / ft.maxLife, 0, 1);
        ctx.font = `800 ${ft.size}px Consolas, sans-serif`;
        ctx.fillStyle = '#090d1a';
        ctx.fillText(ft.text, ft.x + 1.5, ft.y + 1.5);
        ctx.fillStyle = ft.color;
        ctx.fillText(ft.text, ft.x, ft.y);
        ctx.restore();
      }

      ctx.restore();

      // Clear flash overlay
      if (this.clearFlash > 0) {
        ctx.save();
        ctx.fillStyle = `rgba(180, 245, 255, ${this.clearFlash * 0.7})`;
        ctx.fillRect(0, 0, w, h);
        ctx.restore();
      }
    }

    drawCampusFloor(ctx, camX, camY, w, h) {
      const tileSize = 64;
      const startTx = Math.floor(camX / tileSize) - 1;
      const endTx = Math.ceil((camX + w) / tileSize) + 1;
      const startTy = Math.floor(camY / tileSize) - 1;
      const endTy = Math.ceil((camY + h) / tileSize) + 1;

      ctx.fillStyle = '#13192b';
      ctx.fillRect(0, 0, w, h);

      for (let ty = startTy; ty <= endTy; ty++) {
        for (let tx = startTx; tx <= endTx; tx++) {
          const sx = Math.floor(tx * tileSize - camX);
          const sy = Math.floor(ty * tileSize - camY);

          const isChecker = ((tx + ty) & 1) === 0;
          ctx.fillStyle = isChecker ? '#151c30' : '#182038';
          ctx.fillRect(sx, sy, tileSize, tileSize);

          // Subtle courtyard tile border
          ctx.strokeStyle = 'rgba(77, 232, 255, 0.045)';
          ctx.lineWidth = 1;
          ctx.strokeRect(sx + 0.5, sy + 0.5, tileSize - 1, tileSize - 1);

          // Deterministic decorative campus accents
          const hVal = tileHash(tx, ty);
          if (hVal > 0.94) {
            // Subtle campus courtyard grass patch
            ctx.fillStyle = 'rgba(34, 88, 66, 0.35)';
            ctx.fillRect(sx + 8, sy + 8, tileSize - 16, tileSize - 16);
            ctx.fillStyle = 'rgba(84, 185, 118, 0.25)';
            ctx.fillRect(sx + 14, sy + 16, 6, 4);
            ctx.fillRect(sx + 38, sy + 36, 8, 4);
          } else if (hVal < 0.035) {
            // Faint neon vending machine / streetlight glow pool on pavement
            ctx.fillStyle = hVal < 0.018 ? 'rgba(77, 232, 255, 0.06)' : 'rgba(255, 79, 216, 0.05)';
            ctx.beginPath();
            ctx.arc(sx + tileSize / 2, sy + tileSize / 2, 24, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }
    }

    drawPlayer(ctx) {
      const p = this.player;
      const blinkHide = p.invulnTimer > 0 && Math.floor(p.invulnTimer * 18) % 2 === 0;

      // Ground shadow
      ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
      ctx.beginPath();
      ctx.ellipse(p.x, p.y + 24, 16, 7, 0, 0, Math.PI * 2);
      ctx.fill();

      // Subtle pickup magnet ring hint
      if (p.skills.midnight_zone) {
        const derived = this.getDerivedStats();
        ctx.save();
        ctx.strokeStyle = 'rgba(77, 232, 255, 0.09)';
        ctx.lineWidth = 1;
        ctx.setLineDash([6, 6]);
        ctx.beginPath();
        ctx.arc(p.x, p.y, derived.pickupRadius, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      if (!blinkHide) {
        const frameIdx = Math.floor(p.animTimer) % GS.Sprites.hero.length;
        const set = GS.Sprites.hero[frameIdx];
        const img = p.facing >= 0 ? set.right : set.left;
        ctx.drawImage(img, Math.round(p.x - img.width / 2), Math.round(p.y - img.height / 2));
      }

      // Compact mini HP bar right under player feet
      const bw = 34;
      const bx = Math.round(p.x - bw / 2);
      const by = Math.round(p.y + 32);
      ctx.fillStyle = 'rgba(10, 12, 22, 0.8)';
      ctx.fillRect(bx - 1, by - 1, bw + 2, 6);
      const ratio = clamp(p.hp / p.maxHp, 0, 1);
      ctx.fillStyle = ratio < 0.3 ? '#ff4f64' : '#58f27c';
      ctx.fillRect(bx, by, Math.round(bw * ratio), 4);
    }

    drawEnemy(ctx, e) {
      // Shadow
      ctx.fillStyle = 'rgba(0, 0, 0, 0.36)';
      ctx.beginPath();
      ctx.ellipse(e.x, e.y + e.radius * 0.9, e.radius * 0.85, e.radius * 0.36, 0, 0, Math.PI * 2);
      ctx.fill();

      // Telegraph line during Sliding Penguin / Boss Penguin windup
      if (e.aiPhase === 'windup') {
        ctx.save();
        ctx.strokeStyle = 'rgba(255, 79, 100, 0.85)';
        ctx.lineWidth = 3;
        ctx.setLineDash([6, 4]);
        ctx.beginPath();
        ctx.moveTo(e.x, e.y);
        ctx.lineTo(e.x + e.dashVx * 0.45, e.y + e.dashVy * 0.45);
        ctx.stroke();
        ctx.fillStyle = '#ff4f64';
        ctx.font = '900 16px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('!', e.x, e.y - e.radius - 10);
        ctx.restore();
      }

      let spriteSet;
      if (e.behavior === 'slide_dash' && e.aiPhase === 'dash') {
        spriteSet = GS.Sprites.penguinSliding;
      } else {
        spriteSet = GS.Sprites[e.spriteKey];
      }

      if (spriteSet) {
        const frame = spriteSet[Math.floor(e.animTimer) % spriteSet.length];
        const isFlash = e.flashTimer > 0;
        const img = isFlash
          ? e.facing >= 0
            ? frame.flashRight
            : frame.flashLeft
          : e.facing >= 0
          ? frame.right
          : frame.left;
        ctx.drawImage(img, Math.round(e.x - img.width / 2), Math.round(e.y - img.height / 2));
      }

      // Stun indicator (Wi-Fi Lag!)
      if (e.stunTimer > 0) {
        ctx.fillStyle = '#7ef0ff';
        ctx.font = '800 11px Consolas, monospace';
        ctx.textAlign = 'center';
        ctx.fillText('LAG!', e.x, e.y - e.radius - 6);
      }

      // Small HP bar for damaged elites / bosses
      if (!e.isBoss && e.hp < e.maxHp) {
        const bw = 26;
        const ratio = clamp(e.hp / e.maxHp, 0, 1);
        ctx.fillStyle = 'rgba(0,0,0,0.65)';
        ctx.fillRect(e.x - bw / 2, e.y - e.radius - 8, bw, 4);
        ctx.fillStyle = '#ff5a6e';
        ctx.fillRect(e.x - bw / 2, e.y - e.radius - 8, bw * ratio, 4);
      }
    }

    drawPlayerProjectile(ctx, p) {
      if (p.kind === 'cursor') {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.angle + Math.PI / 4);
        const img = GS.Sprites.cursor;
        ctx.drawImage(img, -img.width / 2, -img.height / 2);
        ctx.restore();
      } else if (p.kind === 'keycap') {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.fillStyle = '#182238';
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 2;
        ctx.fillRect(-10, -10, 20, 20);
        ctx.strokeRect(-10, -10, 20, 20);
        ctx.fillStyle = '#ffffff';
        ctx.font = '800 12px Consolas, monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(p.label, 0, 1);
        ctx.restore();
      } else if (p.kind === 'energy_can') {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.elapsed * 16);
        const img = GS.Sprites.energy;
        ctx.drawImage(img, -img.width / 2, -img.height / 2);
        ctx.restore();
      } else if (p.kind === 'boomerang') {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.spin);
        const img = GS.Sprites.controller;
        ctx.drawImage(img, -img.width / 2, -img.height / 2);
        ctx.restore();
      }
    }

    traceJaggedLine(ctx, points) {
      ctx.beginPath();
      ctx.moveTo(points[0].x, points[0].y);
      for (let i = 1; i < points.length; i++) {
        const a = points[i - 1];
        const b = points[i];
        const steps = 4;
        for (let s = 1; s < steps; s++) {
          const t = s / steps;
          const jx = a.x + (b.x - a.x) * t + (Math.random() - 0.5) * 16;
          const jy = a.y + (b.y - a.y) * t + (Math.random() - 0.5) * 16;
          ctx.lineTo(jx, jy);
        }
        ctx.lineTo(b.x, b.y);
      }
    }
  }

  // Boot sequence
  window.addEventListener('DOMContentLoaded', () => {
    GS.initSprites();
    GS.renderTitlePreviews();
    GS.game = new Game();
  });
})(window);
