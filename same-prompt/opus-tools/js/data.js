'use strict';
/* =========================================================
   ゲームデータ（スキル・敵・食べ物）
   バランス調整はだいたいこのファイルで完結します
   ========================================================= */
const MAXW = 6;   // 武器スロット数
const MAXP = 6;   // パッシブスロット数

/*
  武器：base が Lv1 の性能、up[i] が「Lv i → Lv i+1」で加算される値
  levels[i] は Lv i+1 になるときにカードに表示する説明
*/
const WEAPONS = {
  key: {
    img: 'keycap', name: '連打キーボード', icon: '⌨️', max: 6,
    base: { dmg: 9, cd: 0.9, count: 1, pierce: 1, speed: 440 },
    up: [null, { count: 1 }, { dmg: 5 }, { count: 1, cd: -0.15 }, { pierce: 1, dmg: 5 }, { count: 2 }],
    levels: ['最寄りの敵へキーキャップを連射する。', '弾数 +1', 'ダメージ +5', '弾数 +1・連射間隔 短縮', '貫通 +1・ダメージ +5', '【APM限界突破】弾数 +2'],
  },
  aim: {
    name: 'エイムbot', icon: '🎯', max: 6,
    base: { dmg: 30, cd: 1.8, count: 1, width: 6, crit: 0.2 },
    up: [null, { dmg: 15 }, { cd: -0.4 }, { count: 1 }, { dmg: 25, width: 3 }, { crit: 0.45, count: 1 }],
    levels: ['一番タフな敵を貫通レーザーで狙撃する。会心あり。', 'ダメージ +15', 'クールダウン 短縮', '同時発射 +1', 'ダメージ +25・レーザーが太くなる', '【ヘッドショット確定】会心率 大幅UP・発射 +1'],
  },
  pad: {
    img: 'controller', name: 'コントローラー投げ', icon: '🎮', max: 6,
    base: { dmg: 15, cd: 1.7, count: 1, size: 1, speed: 720 },
    up: [null, { dmg: 7 }, { count: 1 }, { size: 0.35 }, { count: 1, dmg: 5 }, { dmg: 14, size: 0.25 }],
    levels: ['キレてコントローラーを投げる。ブーメランのように戻ってくる。', 'ダメージ +7', '投げる数 +1', 'サイズ UP', '投げる数 +1・ダメージ +5', '【有線の呪縛】ダメージ +14・サイズ UP'],
  },
  rgb: {
    name: 'ゲーミングRGBオーラ', icon: '🌈', max: 6,
    base: { dps: 14, radius: 62, slow: 0 },
    up: [null, { radius: 16 }, { dps: 9 }, { radius: 16 }, { dps: 12 }, { radius: 20, slow: 0.35 }],
    levels: ['七色に光り、周囲の敵へ継続ダメージ。', '範囲 UP', 'ダメージ UP', '範囲 UP', 'ダメージ UP', '【1680万色】範囲 UP・敵を減速'],
  },
  mouse: {
    img: 'mouse', name: 'ゲーミングマウス衛星', icon: '🖱️', max: 6,
    base: { dmg: 11, count: 2, radius: 80, rot: 3.2 },
    up: [null, { count: 1 }, { dmg: 6 }, { radius: 20, rot: 0.8 }, { count: 1 }, { count: 1, dmg: 9 }],
    levels: ['光るマウスが周囲を回転し、敵を弾き飛ばす。', 'マウス +1', 'ダメージ +6', '回転半径・速度 UP', 'マウス +1', '【DPI最大】マウス +1・ダメージ +9'],
  },
  voice: {
    name: 'ボイチャ怒号', icon: '📢', max: 6,
    base: { dmg: 18, cd: 3.8, radius: 150, kb: 280, waves: 1 },
    up: [null, { dmg: 10 }, { cd: -0.6 }, { radius: 45 }, { dmg: 16 }, { waves: 1 }],
    levels: ['ボイチャで叫び、衝撃波で周囲の敵を吹き飛ばす。', 'ダメージ +10', 'クールダウン 短縮', '範囲 UP', 'ダメージ +16', '【台パン】衝撃波が2連発になる'],
  },
  gacha: {
    img: 'capsule', name: '課金ガチャ爆撃', icon: '💎', max: 6,
    base: { dmg: 20, cd: 2.8, count: 2, radius: 50, ssr: 0.03 },
    up: [null, { count: 1 }, { dmg: 10 }, { cd: -0.6 }, { count: 2 }, { ssr: 0.12 }],
    levels: ['敵の頭上にガチャ石が降って爆発。N/R/SR/SSRで威力が変わる。', '石 +1', 'ダメージ +10', 'クールダウン 短縮', '石 +2', '【天井到達】SSR確率 大幅UP'],
  },
  spill: {
    img: 'can', name: 'こぼれエナドリ', icon: '🥤', max: 6,
    base: { dps: 22, cd: 3.4, count: 1, radius: 46, dur: 3 },
    up: [null, { count: 1 }, { radius: 12 }, { dur: 1, dps: 8 }, { count: 1 }, { dps: 22, radius: 10 }],
    levels: ['エナドリをぶちまけ、上にいる敵へダメージ＋減速。', '数 +1', '範囲 UP', '持続 +1秒・ダメージ UP', '数 +1', '【カフェイン過剰】ダメージ 大幅UP'],
  },
};

const PASSIVES = {
  chair:   { name: 'ゲーミングチェア', icon: '💺', max: 5, desc: '最大HP +20・HP自然回復 +0.3/秒', apply: p => { p.maxHp += 20; p.hp += 20; p.regen += 0.3; } },
  energy:  { name: 'エナドリ常飲', icon: '⚡', max: 5, desc: '移動速度 +10%', apply: p => { p.speedMul += 0.1; } },
  fps:     { name: '240Hzモニター', icon: '🖥️', max: 5, desc: '攻撃のクールダウン -8%', apply: p => { p.cdMul *= 0.92; } },
  wifi:    { name: '光回線', icon: '📶', max: 5, desc: '食べ物を拾える範囲 +35%', apply: p => { p.pickup *= 1.35; } },
  tension: { name: '深夜テンション', icon: '🌙', max: 5, desc: '攻撃力 +12%', apply: p => { p.dmgMul += 0.12; } },
  stream:  { name: 'ゲーム実況配信', icon: '📹', max: 5, desc: '獲得経験値 +12%（同接が増える）', apply: p => { p.xpMul += 0.12; } },
  noise:   { name: 'ノイキャンヘッドホン', icon: '🎧', max: 5, desc: '受けるダメージ -8%', apply: p => { p.armor = Math.min(0.6, p.armor + 0.08); } },
  wide:    { name: 'ウルトラワイド', icon: '📺', max: 5, desc: '攻撃範囲 +10%', apply: p => { p.areaMul += 0.1; } },
};

/* 食べ物：ランク1〜3（上ほど経験値が多い） */
const FOOD = [null,
  { name: 'おにぎり', xp: 1, glow: '#7fd8ff', spr: 'onigiri', emoji: '🍙', dh: 24 },
  { name: 'カップ麺', xp: 5, glow: '#86ff7a', spr: 'ramen', emoji: '🍜', dh: 30 },
  { name: '特盛牛丼', xp: 25, glow: '#ffd34d', spr: 'gyudon', emoji: '🍚', dh: 36 },
];

/* 敵 */
const ETYPES = {
  penguin:    { name: 'ペンギン',     hp: 8,    speed: 40, dmg: 7,  r: 13, spr: 'penguin', dh: 46, kind: 'pen' },
  slider:     { name: '滑走ペンギン', hp: 12,   speed: 44, dmg: 10, r: 13, spr: 'slider',  dh: 46, kind: 'pen' },
  bigpen:     { name: 'デカペンギン', hp: 70,   speed: 32, dmg: 14, r: 24, spr: 'bigpen', dh: 84, kind: 'pen', elite: true },
  monkey:     { name: 'サル',         hp: 5,    speed: 82, dmg: 6,  r: 12, spr: 'monkey',  dh: 44, kind: 'mon' },
  thrower:    { name: '投げザル',     hp: 9,    speed: 62, dmg: 7,  r: 12, spr: 'thrower', dh: 46, kind: 'mon' },
  bigmon:     { name: 'デカザル',     hp: 60,   speed: 60, dmg: 12, r: 22, spr: 'bigmon',  dh: 78, kind: 'mon', elite: true },
  emperor:    { name: '皇帝ペンギン', hp: 2600, speed: 46, dmg: 20, r: 40, spr: 'emperor', dh: 150, kind: 'pen', boss: true },
  kingmonkey: { name: 'ボスザル',     hp: 6500, speed: 66, dmg: 22, r: 40, spr: 'kingmon', dh: 160, kind: 'mon', boss: true },
};

/* ガチャのレア度 */
const RAR = {
  N:   { dm: 1,   rm: 1,    col: '#c8c8c8' },
  R:   { dm: 1.6, rm: 1.15, col: '#5ab4ff' },
  SR:  { dm: 2.6, rm: 1.35, col: '#d77bff' },
  SSR: { dm: 5,   rm: 1.9,  col: '#ffd23f' },
};

const KEYCHARS = ['W', 'A', 'S', 'D', 'Q', 'E', 'R', 'F', 'Z', 'X', 'C', 'G', '1', '2', '3'];
const SHOUTS = ['今の当たってたろ!!', 'ラグい!!', 'は？？', '運営仕事しろ!!', 'ナーフしろ!!', 'うるせぇ!!', '味方なにしてんの!!', 'GG!!'];
