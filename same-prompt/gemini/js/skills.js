/* ==========================================================================
   skills.js — Gamer College Student Skills (Active Weapons & Passives)
   ========================================================================== */
(function (global) {
  'use strict';

  const GS = (global.GS = global.GS || {});

  const MAX_LEVEL = 5;

  // 9 Distinct "Gamer College Student" Skills (6 Active + 3 Passive)
  GS.SKILLS = {
    // 1. Starter Active: Rapid Mouse Click Shot
    mouse_click: {
      id: 'mouse_click',
      name: 'マウスクリック連打',
      type: 'active',
      icon: '🖱️',
      maxLevel: MAX_LEVEL,
      desc: '一番近い敵へ光るマウスカーソルを連射するFPSエイム攻撃。',
      levelNotes: [
        'カーソル弾を1発発射',
        '発射数 +1 / 攻撃力アップ',
        '発射間隔短縮 / 貫通 +1',
        '発射数 +1 / クリティカル率アップ',
        'MAX: 4連射＆高貫通ハイパークリック！',
      ],
      stats: [
        { cooldown: 0.72, damage: 16, count: 1, pierce: 0, speed: 520, crit: 0.1 },
        { cooldown: 0.65, damage: 21, count: 2, pierce: 0, speed: 550, crit: 0.14 },
        { cooldown: 0.56, damage: 25, count: 2, pierce: 1, speed: 580, crit: 0.18 },
        { cooldown: 0.50, damage: 30, count: 3, pierce: 1, speed: 610, crit: 0.25 },
        { cooldown: 0.42, damage: 38, count: 4, pierce: 2, speed: 650, crit: 0.35 },
      ],
    },

    // 2. Active: RGB Mechanical Keyboard Slam
    keyboard_slam: {
      id: 'keyboard_slam',
      name: 'RGBキーボード強打',
      type: 'active',
      icon: '⌨️',
      maxLevel: MAX_LEVEL,
      desc: '台パン衝撃波とWASDキーキャップを周囲に放ち、敵を強くノックバック！',
      levelNotes: [
        '周囲へRGB衝撃波＋キーキャップ4方向',
        '衝撃波範囲拡大 / ダメージ大幅増',
        'ノックバック強化 / キーキャップ6方向',
        'クールダウン短縮 / 範囲さらに拡大',
        'MAX: 8方向RGBキー連爆＆極大台パン！',
      ],
      stats: [
        { cooldown: 2.3, damage: 24, radius: 105, knockback: 260, keyCount: 4 },
        { cooldown: 2.1, damage: 34, radius: 128, knockback: 310, keyCount: 4 },
        { cooldown: 1.9, damage: 44, radius: 148, knockback: 360, keyCount: 6 },
        { cooldown: 1.65, damage: 56, radius: 170, knockback: 410, keyCount: 6 },
        { cooldown: 1.4, damage: 72, radius: 200, knockback: 480, keyCount: 8 },
      ],
    },

    // 3. Active: Dual/Multi Gaming Monitor Orbit
    monitor_orbit: {
      id: 'monitor_orbit',
      name: 'マルチモニター軌道',
      type: 'active',
      icon: '🖥️',
      maxLevel: MAX_LEVEL,
      desc: 'ブルーライトを放つゲーミングモニターが自分の周囲を高速周回し、敵を切り刻む。',
      levelNotes: [
        'モニター2台が周囲を周回',
        'モニター +1台 / 回転速度アップ',
        'ダメージ増 / 軌道半径アップ',
        'モニター +1台 / 高速回転',
        'MAX: 5画面フルスペック最強要塞！',
      ],
      stats: [
        { count: 2, damage: 15, radius: 74, spinSpeed: 2.6 },
        { count: 3, damage: 20, radius: 82, spinSpeed: 3.1 },
        { count: 3, damage: 28, radius: 92, spinSpeed: 3.5 },
        { count: 4, damage: 34, radius: 100, spinSpeed: 4.0 },
        { count: 5, damage: 44, radius: 112, spinSpeed: 4.6 },
      ],
    },

    // 4. Active: Energy Drink Splash Zone
    energy_splash: {
      id: 'energy_splash',
      name: 'エナドリ投擲ゾーン',
      type: 'active',
      icon: '🧪',
      maxLevel: MAX_LEVEL,
      desc: 'エナジードリンクを投げつけ、強炭酸カフェイン沼で敵を減速＆継続ダメージ！',
      levelNotes: [
        'エナドリを1缶投擲（減速＋継続ダメージ）',
        'ゾーン拡大 / 継続ダメージ増',
        '投擲数 +1缶 / 持続時間延長',
        'クールダウン短縮 / 強力減速',
        'MAX: 3缶同時投擲＆極濃カフェイン沼！',
      ],
      stats: [
        { cooldown: 3.2, count: 1, damage: 9, radius: 66, duration: 3.2, slow: 0.42 },
        { cooldown: 3.0, count: 1, damage: 13, radius: 82, duration: 3.6, slow: 0.48 },
        { cooldown: 2.8, count: 2, damage: 17, radius: 88, duration: 4.0, slow: 0.52 },
        { cooldown: 2.4, count: 2, damage: 22, radius: 102, duration: 4.5, slow: 0.58 },
        { cooldown: 2.1, count: 3, damage: 28, radius: 115, duration: 5.0, slow: 0.62 },
      ],
    },

    // 5. Active: 5GHz Wi-Fi Lightning Strike
    wifi_lightning: {
      id: 'wifi_lightning',
      name: 'Wi-Fiルーター雷撃',
      type: 'active',
      icon: '⚡',
      maxLevel: MAX_LEVEL,
      desc: 'ランダムな敵へ高電圧5GHz雷撃を落とし、近くの敵に連鎖＆一時フリーズ（ラグ）！',
      levelNotes: [
        '雷撃2本＋近くの敵へ1連鎖',
        '雷撃 +1本 / ダメージ大幅アップ',
        '連鎖数 +1 / フリーズ時間延長',
        '雷撃 +1本 / クールダウン短縮',
        'MAX: 5本落雷＆3連鎖ギガビット雷撃！',
      ],
      stats: [
        { cooldown: 2.5, strikes: 2, chains: 1, damage: 30, stun: 0.25 },
        { cooldown: 2.3, strikes: 3, chains: 1, damage: 42, stun: 0.32 },
        { cooldown: 2.1, strikes: 3, chains: 2, damage: 54, stun: 0.42 },
        { cooldown: 1.8, strikes: 4, chains: 2, damage: 68, stun: 0.5 },
        { cooldown: 1.5, strikes: 5, chains: 3, damage: 88, stun: 0.6 },
      ],
    },

    // 6. Active: Pro Controller Boomerang
    controller_boom: {
      id: 'controller_boom',
      name: 'プロコン・ブーメラン',
      type: 'active',
      icon: '🎮',
      maxLevel: MAX_LEVEL,
      desc: '重いゲームコントローラーを投げ、敵を貫通しながら手元へ戻ってくる往復攻撃！',
      levelNotes: [
        'コントローラーを1個投擲（貫通往復）',
        'ダメージ増 / 飛距離とサイズ拡大',
        '投擲数 +1個（2方向）',
        'クールダウン短縮 / 威力大幅増',
        'MAX: 3個同時投擲の超重量プロコン嵐！',
      ],
      stats: [
        { cooldown: 2.1, count: 1, damage: 26, speed: 440, returnTime: 0.62, radius: 18 },
        { cooldown: 1.95, count: 1, damage: 36, speed: 480, returnTime: 0.72, radius: 22 },
        { cooldown: 1.8, count: 2, damage: 44, speed: 500, returnTime: 0.76, radius: 24 },
        { cooldown: 1.55, count: 2, damage: 58, speed: 540, returnTime: 0.82, radius: 26 },
        { cooldown: 1.35, count: 3, damage: 74, speed: 580, returnTime: 0.88, radius: 30 },
      ],
    },

    // 7. Passive: Caffeine Overdrive (Speed + Attack Rate)
    caffeine_boost: {
      id: 'caffeine_boost',
      name: 'エナドリ常飲',
      type: 'passive',
      icon: '🔋',
      maxLevel: MAX_LEVEL,
      desc: 'カフェインで反応速度が覚醒！移動速度と全スキルの回転率が上昇する。',
      levelNotes: [
        '移動速度 +10% / クールダウン -8%',
        '移動速度 +20% / クールダウン -16%',
        '移動速度 +30% / クールダウン -24%',
        '移動速度 +40% / クールダウン -32%',
        'MAX: 移動速度 +50% / クールダウン -40%',
      ],
      stats: [
        { speedMult: 1.1, cdMult: 0.92 },
        { speedMult: 1.2, cdMult: 0.84 },
        { speedMult: 1.3, cdMult: 0.76 },
        { speedMult: 1.4, cdMult: 0.68 },
        { speedMult: 1.5, cdMult: 0.60 },
      ],
    },

    // 8. Passive: Midnight Flow State (Pickup Magnet + EXP Multiplier)
    midnight_zone: {
      id: 'midnight_zone',
      name: '深夜の集中ゾーン',
      type: 'passive',
      icon: '🎧',
      maxLevel: MAX_LEVEL,
      desc: 'ヘッドホン爆音でゾーン突入！食べ物の吸引範囲と取得経験値が増える。',
      levelNotes: [
        '吸引範囲 +45% / 取得EXP +15%',
        '吸引範囲 +90% / 取得EXP +30%',
        '吸引範囲 +140% / 取得EXP +45%',
        '吸引範囲 +195% / 取得EXP +60%',
        'MAX: 吸引範囲 +260% / 取得EXP +80%',
      ],
      stats: [
        { pickupMult: 1.45, expMult: 1.15 },
        { pickupMult: 1.90, expMult: 1.30 },
        { pickupMult: 2.40, expMult: 1.45 },
        { pickupMult: 2.95, expMult: 1.60 },
        { pickupMult: 3.60, expMult: 1.80 },
      ],
    },

    // 9. Passive: Blue-Light Cut Glasses & Hoodie Guard (Max HP + Regen + Armor)
    bluelight_guard: {
      id: 'bluelight_guard',
      name: 'ブルーライトカット眼鏡',
      type: 'passive',
      icon: '👓',
      maxLevel: MAX_LEVEL,
      desc: '目の疲労とダメージを軽減！最大HP増加＋自動回復＋被ダメージ軽減を得る。',
      levelNotes: [
        '最大HP +25 / 回復 +1.0/秒 / 被ダメ -2',
        '最大HP +50 / 回復 +2.0/秒 / 被ダメ -4',
        '最大HP +80 / 回復 +3.2/秒 / 被ダメ -6',
        '最大HP +115 / 回復 +4.5/秒 / 被ダメ -8',
        'MAX: 最大HP +160 / 回復 +6.5/秒 / 被ダメ -11',
      ],
      stats: [
        { bonusHp: 25, regen: 1.0, armor: 2 },
        { bonusHp: 50, regen: 2.0, armor: 4 },
        { bonusHp: 80, regen: 3.2, armor: 6 },
        { bonusHp: 115, regen: 4.5, armor: 8 },
        { bonusHp: 160, regen: 6.5, armor: 11 },
      ],
    },
  };

  GS.SKILL_LIST = Object.values(GS.SKILLS);

  // Fallback choice when every skill is maxed out
  GS.BONUS_SKILL = {
    id: 'all_nighter_bonus',
    name: '徹夜ハイテンション',
    type: 'passive',
    icon: '🔥',
    isBonus: true,
    desc: '全スキルMAX到達ボーナス！HPを全回復し、全攻撃のダメージが永続で+15%アップ。',
    note: 'HP全回復 + 全ダメージ +15%',
  };

  GS.getSkillChoices = function getSkillChoices(ownedSkills, count) {
    const num = count || 3;
    const candidates = [];

    for (const sk of GS.SKILL_LIST) {
      const currentLv = ownedSkills[sk.id] || 0;
      if (currentLv < sk.maxLevel) {
        candidates.push({
          skill: sk,
          currentLv,
          nextLv: currentLv + 1,
          isNew: currentLv === 0,
        });
      }
    }

    if (candidates.length === 0) {
      return [{ skill: GS.BONUS_SKILL, currentLv: 0, nextLv: 1, isNew: false, isBonus: true }];
    }

    // Weighted shuffle: gently prefer offering at least one owned upgrade and one new skill
    const shuffled = candidates
      .map((c) => ({
        item: c,
        weight: Math.random() + (c.isNew ? 0.15 : 0.25),
      }))
      .sort((a, b) => b.weight - a.weight)
      .map((x) => x.item);

    return shuffled.slice(0, Math.min(num, shuffled.length));
  };
})(window);
