/* ==========================================================================
   entities.js — Enemy Types (Penguins & Monkeys), 3-Tier Foods & Wave Table
   ========================================================================== */
(function (global) {
  'use strict';

  const GS = (global.GS = global.GS || {});

  /* ------------------------------------------------------------------------
     3-Tier Food Drops (食べ物・ランク3段階)
     ------------------------------------------------------------------------ */
  GS.FOOD_RANKS = {
    1: {
      rank: 1,
      name: 'コンビニおにぎり',
      exp: 10,
      heal: 0,
      score: 15,
      spriteKey: 'food1',
      auraColor: 'rgba(114, 255, 122, 0.38)',
      ringColor: '#72ff7a',
      radius: 13,
    },
    2: {
      rank: 2,
      name: '特盛カップ麺',
      exp: 35,
      heal: 3,
      score: 50,
      spriteKey: 'food2',
      auraColor: 'rgba(255, 212, 71, 0.45)',
      ringColor: '#ffd447',
      radius: 15,
    },
    3: {
      rank: 3,
      name: '学食カツカレー特盛',
      exp: 120,
      heal: 22,
      score: 180,
      spriteKey: 'food3',
      auraColor: 'rgba(255, 79, 216, 0.55)',
      ringColor: '#ff4fd8',
      radius: 19,
    },
  };

  /* ------------------------------------------------------------------------
     Enemy Archetypes: Penguins & Monkeys with Distinct Behaviors
     ------------------------------------------------------------------------ */
  GS.ENEMY_TYPES = {
    penguin: {
      id: 'penguin',
      family: 'penguin',
      name: 'よちよちペンギン',
      spriteKey: 'penguin',
      hp: 26,
      speed: 74,
      damage: 10,
      radius: 18,
      score: 20,
      knockbackResist: 0.15,
      behavior: 'chase',
      dropTable: [
        { rank: 1, chance: 0.84 },
        { rank: 2, chance: 0.14 },
        { rank: 3, chance: 0.02 },
      ],
    },

    penguin_slider: {
      id: 'penguin_slider',
      family: 'penguin',
      name: '滑走ペンギン',
      spriteKey: 'penguinSlider',
      hp: 44,
      speed: 84,
      damage: 14,
      radius: 19,
      score: 40,
      knockbackResist: 0.25,
      behavior: 'slide_dash',
      dropTable: [
        { rank: 1, chance: 0.42 },
        { rank: 2, chance: 0.52 },
        { rank: 3, chance: 0.06 },
      ],
    },

    monkey: {
      id: 'monkey',
      family: 'monkey',
      name: 'かけっこサル',
      spriteKey: 'monkey',
      hp: 20,
      speed: 112,
      damage: 9,
      radius: 17,
      score: 25,
      knockbackResist: 0.0,
      behavior: 'zigzag',
      dropTable: [
        { rank: 1, chance: 0.80 },
        { rank: 2, chance: 0.17 },
        { rank: 3, chance: 0.03 },
      ],
    },

    monkey_throw: {
      id: 'monkey_throw',
      family: 'monkey',
      name: 'バナナ投げザル',
      spriteKey: 'monkeyThrow',
      hp: 36,
      speed: 96,
      damage: 11,
      radius: 18,
      score: 45,
      knockbackResist: 0.1,
      behavior: 'ranged_banana',
      dropTable: [
        { rank: 1, chance: 0.35 },
        { rank: 2, chance: 0.57 },
        { rank: 3, chance: 0.08 },
      ],
    },

    penguin_boss: {
      id: 'penguin_boss',
      family: 'penguin',
      name: '皇帝ペンギンΩ',
      spriteKey: 'penguinBoss',
      hp: 760,
      speed: 82,
      damage: 22,
      radius: 34,
      score: 600,
      knockbackResist: 0.85,
      behavior: 'boss_penguin',
      isBoss: true,
      dropTable: [{ rank: 3, chance: 1.0 }],
    },

    monkey_boss: {
      id: 'monkey_boss',
      family: 'monkey',
      name: '暴走ボスザル',
      spriteKey: 'monkeyBoss',
      hp: 540,
      speed: 108,
      damage: 20,
      radius: 32,
      score: 480,
      knockbackResist: 0.8,
      behavior: 'boss_monkey',
      isBoss: true,
      dropTable: [{ rank: 3, chance: 1.0 }],
    },
  };

  /* ------------------------------------------------------------------------
     3-Minute Survival Wave Schedule (180 seconds -> STAGE CLEAR!)
     ------------------------------------------------------------------------ */
  GS.CLEAR_TIME = 180; // 3:00

  GS.WAVES = [
    {
      index: 1,
      startTime: 0,
      title: 'WAVE 1 / 1限目の足音',
      spawnInterval: 1.05,
      maxEnemies: 28,
      hpMult: 1.0,
      weights: [
        { type: 'penguin', weight: 60 },
        { type: 'monkey', weight: 40 },
      ],
    },
    {
      index: 2,
      startTime: 30,
      title: 'WAVE 2 / 動物園の脱走',
      spawnInterval: 0.78,
      maxEnemies: 44,
      hpMult: 1.25,
      weights: [
        { type: 'penguin', weight: 40 },
        { type: 'monkey', weight: 32 },
        { type: 'penguin_slider', weight: 28 },
      ],
    },
    {
      index: 3,
      startTime: 65,
      title: 'WAVE 3 / 課題の締切直前',
      spawnInterval: 0.62,
      maxEnemies: 60,
      hpMult: 1.55,
      weights: [
        { type: 'penguin', weight: 28 },
        { type: 'monkey', weight: 26 },
        { type: 'penguin_slider', weight: 24 },
        { type: 'monkey_throw', weight: 22 },
      ],
    },
    {
      index: 4,
      startTime: 105,
      title: 'WAVE 4 / 深夜のテンション崩壊',
      spawnInterval: 0.48,
      maxEnemies: 78,
      hpMult: 1.95,
      weights: [
        { type: 'penguin', weight: 20 },
        { type: 'monkey', weight: 22 },
        { type: 'penguin_slider', weight: 30 },
        { type: 'monkey_throw', weight: 28 },
      ],
    },
    {
      index: 5,
      startTime: 145,
      title: 'FINAL WAVE / 単位死守ラストスパート',
      spawnInterval: 0.38,
      maxEnemies: 96,
      hpMult: 2.35,
      weights: [
        { type: 'penguin', weight: 18 },
        { type: 'monkey', weight: 22 },
        { type: 'penguin_slider', weight: 32 },
        { type: 'monkey_throw', weight: 28 },
      ],
    },
  ];

  // Scripted boss/elite events along the 3-minute timeline
  GS.BOSS_EVENTS = [
    {
      time: 65,
      enemyType: 'monkey_boss',
      label: '⚠ 警告！暴走ボスザルが出現！',
      hpMult: 0.8,
      name: '暴走ボスザル',
    },
    {
      time: 145,
      enemyType: 'penguin_boss',
      label: '⚠ FINAL BOSS！皇帝ペンギンΩ 降臨！',
      hpMult: 1.3,
      name: '皇帝ペンギンΩ',
    },
  ];

  GS.rollFoodRank = function rollFoodRank(dropTable) {
    const r = Math.random();
    let acc = 0;
    for (const entry of dropTable) {
      acc += entry.chance;
      if (r <= acc) return entry.rank;
    }
    return 1;
  };

  GS.pickWeightedEnemy = function pickWeightedEnemy(weights) {
    let total = 0;
    for (const w of weights) total += w.weight;
    let r = Math.random() * total;
    for (const w of weights) {
      r -= w.weight;
      if (r <= 0) return w.type;
    }
    return weights[0].type;
  };
})(window);
