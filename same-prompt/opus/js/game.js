'use strict';
/* =========================================================
   ゲーマー大学生サバイバー  本体
   ========================================================= */
const FONT = "'DotGothic16','Yu Gothic UI','Hiragino Kaku Gothic ProN','Meiryo',sans-serif";
const EMOJI_FONT = '"Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji",sans-serif';
const TAU = Math.PI * 2;
const rand = (a, b) => b === undefined ? Math.random() * a : a + Math.random() * (b - a);
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const easeOut = k => 1 - (1 - k) * (1 - k);
const pickArr = a => a[(Math.random() * a.length) | 0];
function weighted(list) {
  let s = 0; for (const o of list) s += o.w;
  let r = Math.random() * s;
  for (const o of list) { r -= o.w; if (r <= 0) return o; }
  return list[list.length - 1];
}
function hash2(x, y) {
  let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
const fmtTime = s => { s = Math.max(0, Math.floor(s)); return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0'); };
const $ = id => document.getElementById(id);

/* ---------- canvas ---------- */
const canvas = $('game');
const ctx = canvas.getContext('2d');
let W = 800, H = 600, DPR = 1, ZOOM = 1, VW = 800, VH = 600;
function resize() {
  DPR = Math.min(window.devicePixelRatio || 1, 2);
  W = window.innerWidth; H = window.innerHeight;
  canvas.width = Math.floor(W * DPR); canvas.height = Math.floor(H * DPR);
  canvas.style.width = W + 'px'; canvas.style.height = H + 'px';
  ZOOM = clamp(Math.min(W, H) / 640, 0.6, 1.6);
  VW = W / ZOOM; VH = H / ZOOM;
}
addEventListener('resize', resize);
resize();

/* =========================================================
   ゲーム状態
   ========================================================= */
const G = {
  state: 'title', modeLen: 600, t: 0, uid: 1, titleT: 0,
  player: null, enemies: [], projs: [], eprojs: [], pickups: [], puddles: [], fx: [], texts: [], parts: [],
  weapons: [], passives: {}, stats: null, cam: { x: 0, y: 0 }, shake: 0, spawnT: 0, events: [],
  banner: null, boss: null, pendingLv: 0, pendingGacha: 0, rerolls: 3, hurt: 0, endT: 0, flash: 0,
  bonusScore: 0, xpBonus: 1, auto: false, lastHitKind: 'pen',
};
const vt = () => G.t * 600 / G.modeLen;   // 10分換算の「進行時間」

function xpFor(l) {
  if (l < 20) return 5 + (l - 1) * 6;
  if (l < 40) return 125 + (l - 20) * 13;
  return 385 + (l - 40) * 16;
}
function newPlayer() {
  return {
    x: 0, y: 0, r: 12, hp: 100, maxHp: 100, baseSpeed: 150, speedMul: 1, regen: 0, armor: 0,
    dmgMul: 1, cdMul: 1, areaMul: 1, pickup: 80, xpMul: 1,
    inv: 0, face: 1, anim: 0, moving: false, dir: { x: 1, y: 0 },
    level: 1, xp: 0, xpNext: xpFor(1), shout: 0, shoutTxt: '',
  };
}

/* =========================================================
   入力
   ========================================================= */
const keys = {};
const stick = { active: false, id: null, ox: 0, oy: 0, x: 0, y: 0 };
addEventListener('keydown', e => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Enter', 'NumpadEnter'].includes(e.code)) e.preventDefault();
  if (e.repeat && !['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.code)) { keys[e.code] = true; return; }
  keys[e.code] = true;
  onKey(e.code);
});
addEventListener('keyup', e => {
  keys[e.code] = false;
  if (e.code === 'Space' || e.code === 'Enter') e.preventDefault();
});
addEventListener('blur', () => { for (const k in keys) keys[k] = false; stick.active = false; if (G.state === 'play') pauseGame(); });
document.addEventListener('visibilitychange', () => { if (document.hidden && G.state === 'play') pauseGame(); });

canvas.addEventListener('pointerdown', e => {
  if (G.state !== 'play') return;
  stick.active = true; stick.id = e.pointerId;
  stick.ox = stick.x = e.clientX; stick.oy = stick.y = e.clientY;
  try { canvas.setPointerCapture(e.pointerId); } catch (_) { /* noop */ }
});
canvas.addEventListener('pointermove', e => { if (stick.active && e.pointerId === stick.id) { stick.x = e.clientX; stick.y = e.clientY; } });
const endStick = e => { if (e.pointerId === stick.id) stick.active = false; };
canvas.addEventListener('pointerup', endStick);
canvas.addEventListener('pointercancel', endStick);

function moveInput() {
  if (G.auto) return autoMove();
  let x = 0, y = 0;
  if (keys.KeyA || keys.ArrowLeft) x -= 1;
  if (keys.KeyD || keys.ArrowRight) x += 1;
  if (keys.KeyW || keys.ArrowUp) y -= 1;
  if (keys.KeyS || keys.ArrowDown) y += 1;
  if (stick.active) {
    const dx = stick.x - stick.ox, dy = stick.y - stick.oy, d = Math.hypot(dx, dy);
    if (d > 8) { const k = Math.min(1, d / 50); x += dx / d * k; y += dy / d * k; }
  }
  const l = Math.hypot(x, y);
  if (l > 1) { x /= l; y /= l; }
  return { x, y };
}

function onKey(code) {
  const s = G.state;
  if (code === 'KeyM') { const m = Sound.toggleMute(); toast(m ? '🔇 ミュート' : '🔊 サウンドON'); return; }
  if (s === 'title') {
    if (code === 'Enter' || code === 'Space' || code === 'Digit1') startGame(600);
    else if (code === 'Digit2') startGame(300);
  } else if (s === 'play') {
    if (code === 'Escape' || code === 'KeyP') pauseGame();
  } else if (s === 'pause') {
    if (code === 'Escape' || code === 'KeyP' || code === 'Enter' || code === 'Space') resumeGame();
    else if (code === 'KeyQ') toTitle();
  } else if (s === 'levelup') {
    const n = lv.options.length;
    if (code.startsWith('Digit') || code.startsWith('Numpad')) {
      const i = parseInt(code.replace(/\D/g, ''), 10) - 1;
      if (i >= 0 && i < n) chooseOption(i);
    } else if (code === 'ArrowLeft' || code === 'ArrowUp' || code === 'KeyA' || code === 'KeyW') { lv.sel = (lv.sel + n - 1) % n; highlightCard(); Sound.play('cursor'); }
    else if (code === 'ArrowRight' || code === 'ArrowDown' || code === 'KeyD' || code === 'KeyS') { lv.sel = (lv.sel + 1) % n; highlightCard(); Sound.play('cursor'); }
    else if (code === 'Enter' || code === 'Space' || code === 'NumpadEnter') chooseOption(lv.sel);
    else if (code === 'KeyR') reroll();
    else if (code === 'KeyX') skipLevel();
  } else if (s === 'result') {
    if (code === 'Enter' || code === 'Space' || code === 'KeyR') retry();
    else if (code === 'Escape') toTitle();
  }
}

/* =========================================================
   空間グリッド（当たり判定の高速化）
   ========================================================= */
const CELL = 72;
const grid = new Map();
const gkey = (cx, cy) => (cx + 32768) * 65536 + (cy + 32768);
function buildGrid() {
  grid.clear();
  for (const e of G.enemies) {
    if (e.dead) continue;
    const k = gkey(Math.floor(e.x / CELL), Math.floor(e.y / CELL));
    let a = grid.get(k);
    if (!a) { a = []; grid.set(k, a); }
    a.push(e);
  }
}
function forNear(x, y, r, fn) {
  const x0 = Math.floor((x - r) / CELL), x1 = Math.floor((x + r) / CELL);
  const y0 = Math.floor((y - r) / CELL), y1 = Math.floor((y + r) / CELL);
  for (let cx = x0; cx <= x1; cx++) for (let cy = y0; cy <= y1; cy++) {
    const a = grid.get(gkey(cx, cy));
    if (!a) continue;
    for (let i = 0; i < a.length; i++) {
      const e = a[i];
      if (!e.dead && fn(e) === true) return;
    }
  }
}
function nearestList(x, y, maxD, n) {
  const md2 = maxD * maxD, out = [];
  for (const e of G.enemies) {
    if (e.dead) continue;
    const d2 = (e.x - x) ** 2 + (e.y - y) ** 2;
    if (d2 < md2) out.push([d2, e]);
  }
  out.sort((a, b) => a[0] - b[0]);
  return out.slice(0, n).map(o => o[1]);
}

/* =========================================================
   ゲーム開始・終了
   ========================================================= */
function startGame(len) {
  Sound.init();
  G.modeLen = len;
  G.t = 0; G.uid = 1;
  G.player = newPlayer();
  G.enemies = []; G.projs = []; G.eprojs = []; G.pickups = []; G.puddles = []; G.fx = []; G.texts = []; G.parts = [];
  G.weapons = []; G.passives = {};
  G.stats = { kills: 0, pen: 0, mon: 0, bosses: 0, food: [0, 0, 0, 0], dmg: 0 };
  G.events = buildEvents();
  G.rerolls = 3; G.pendingLv = 0; G.pendingGacha = 0; G.boss = null; G.spawnT = 1;
  G.banner = null; G.shake = 0; G.hurt = 0; G.flash = 0; G.bonusScore = 0;
  G.xpBonus = len < 600 ? 1.7 : 1;
  G.cam.x = 0; G.cam.y = 0;
  hideScreens();
  G.state = 'play';
  openLevelUp('start');
}
function retry() { startGame(G.modeLen); }
function toTitle() {
  Sound.stopBgm();
  hideScreens();
  G.state = 'title';
  updateBest();
  $('title').classList.remove('hidden');
}

function buildEvents() {
  return [
    { t: 55, f: () => banner('サルが乱入！', 'すばしっこいので囲まれないように') },
    { t: 120, f: () => { banner('ペンギン包囲網！', '四方から迫ってくる！'); ringSpawn('penguin', 28); } },
    { t: 150, f: () => banner('投げザル出現', 'バナナを投げてくるぞ') },
    { t: 210, f: () => banner('滑走ペンギン出現', '腹ばいで一直線に突っ込んでくる！') },
    { t: 240, f: () => { banner('サルの大移動！', '群れが画面を横切る'); stampede('monkey', 36); } },
    { t: 300, f: () => spawnBoss('emperor') },
    { t: 360, f: () => { banner('混成包囲網！', 'ペンギンとサルが手を組んだ'); ringSpawn('mix', 44); } },
    { t: 420, f: () => { banner('サルの大移動 再び！', ''); stampede('monkey', 50); } },
    { t: 480, f: () => spawnBoss('kingmonkey') },
    { t: 540, f: () => banner('夜明けまであと少し！', 'ラストスパート！', '#ffd34d') },
    { t: 600, f: () => gameClear() },
  ];
}

function die() {
  G.state = 'dying';
  G.endT = 2;
  Sound.stopBgm();
  Sound.play('gameover');
  const p = G.player;
  for (let i = 0; i < 30; i++) addPart(p.x, p.y - 20, rand(-200, 200), rand(-300, 50), pickArr(['#eeeef5', '#ff3d7f', '#22e4ff']), 0.9, 4, 600);
}
function gameClear() {
  G.state = 'clearing';
  G.endT = 3.2;
  G.flash = 1;
  Sound.stopBgm();
  Sound.play('clear');
  for (const e of G.enemies) if (!e.dead) killEnemy(e, true);
  G.boss = null;
  G.eprojs = [];
  banner('朝だ！！', 'ペンギンとサルは帰っていった…', '#ffd34d');
}

function scoreOf(clear) {
  return G.stats.kills * 10 + Math.floor(G.t) * 5 + G.player.level * 100 + G.stats.bosses * 1000 + (clear ? 5000 : 0) + G.bonusScore;
}
function loadBest() { try { return JSON.parse(localStorage.getItem('opus-gs_best') || 'null'); } catch (_) { return null; } }
function updateBest() {
  const b = loadBest();
  $('best').innerHTML = b ? `🏆 ベスト：スコア <b>${b.score}</b>／Lv ${b.level}／生存 ${fmtTime(b.time)}${b.clear ? '（クリア）' : ''}` : '';
}

function showResult(clear) {
  G.state = 'result';
  Sound.stopBgm();
  const p = G.player, st = G.stats;
  const score = scoreOf(clear);
  const best = loadBest();
  const isBest = !best || score > best.score;
  if (isBest) { try { localStorage.setItem('opus-gs_best', JSON.stringify({ score, level: p.level, time: G.t, clear })); } catch (_) { /* noop */ } }
  $('res-title').textContent = clear ? 'CLEAR!!' : 'GAME OVER';
  $('res-title').className = 'res-title ' + (clear ? 'clear' : 'over');
  const overMsg = G.lastHitKind === 'mon'
    ? pickArr(['サルにもみくちゃにされた…', 'サルにコントローラーを奪われた…', 'バナナの皮で転んで寝落ちした…'])
    : pickArr(['ペンギンに押しつぶされた…', 'ペンギンの群れに埋もれて寝落ちした…', 'ひんやりして眠くなった…']);
  $('res-msg').textContent = clear ? '1限に間に合った…！（レポートは白紙だけど）' : overMsg + '　単位を落とした…';
  const foodHtml = [1, 2, 3].map(r => `<span class="food"><img src="${SPR.url(FOOD[r].spr)}" alt="">${FOOD[r].name} ×${st.food[r]}</span>`).join('');
  $('res-stats').innerHTML = `
    <div><span>生存時間</span><b>${fmtTime(G.t)}</b></div>
    <div><span>レベル</span><b>${p.level}</b></div>
    <div><span>撃破数</span><b>${st.kills}</b><small>🐧${st.pen}／🐒${st.mon}</small></div>
    <div><span>ボス撃破</span><b>${st.bosses}</b></div>
    <div class="wide"><span>食べたもの</span><div class="foods">${foodHtml}</div></div>
    <div><span>与えたダメージ</span><b>${Math.round(st.dmg).toLocaleString()}</b></div>
    <div><span>スコア</span><b class="score">${score.toLocaleString()}</b><small>${isBest ? '🎉 ベスト更新！' : 'ベスト ' + best.score.toLocaleString()}</small></div>`;
  $('res-build').innerHTML = buildHTML();
  $('result').classList.remove('hidden');
}

/* =========================================================
   演出ヘルパー
   ========================================================= */
function banner(text, sub, color) { G.banner = { text, sub: sub || '', color: color || '#ffffff', t: 3.2, max: 3.2 }; }
function addText(x, y, txt, col, size) {
  if (G.texts.length > 110) G.texts.shift();
  G.texts.push({ x, y, txt: String(txt), col: col || '#fff', life: 0.7, max: 0.7, size: size || 13 });
}
function addPart(x, y, vx, vy, col, life, size, grav) {
  if (G.parts.length > 500) return;
  G.parts.push({ x, y, vx, vy, col, life, max: life, size: size || 3, g: grav || 0 });
}
let toastTimer = null;
function toast(msg) {
  const el = $('toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 1200);
}

/* =========================================================
   敵の生成
   ========================================================= */
function makeEnemy(type, x, y) {
  const T = ETYPES[type], v = vt();
  const short = G.modeLen < 600;
  const hpMul = T.boss ? (short ? 0.6 : 1) : 1 + v / 120 * (short ? 0.6 : 1);
  const e = {
    id: G.uid++, type, x, y, r: T.r, hp: T.hp * hpMul, maxHp: T.hp * hpMul,
    speed: T.speed * (1 + v / 1200) * (T.boss ? 1 : rand(0.9, 1.1)), dmg: T.dmg * (1 + v / 400),
    kx: 0, ky: 0, flash: 0, phase: rand(TAU), st: 'walk', stT: rand(1, 3), cds: {}, slowT: 0, slowAmt: 0,
    boss: !!T.boss, elite: !!T.elite, z: 0, dead: false, sdx: 0, sdy: 0,
  };
  if (type === 'thrower') e.stT = rand(1, 2.5);
  G.enemies.push(e);
  return e;
}
const diagR = () => Math.hypot(VW, VH) / 2;
function edgePoint(extra) {
  const p = G.player;
  let a;
  if (p.moving && Math.random() < 0.5) a = Math.atan2(p.dir.y, p.dir.x) + rand(-1.2, 1.2);
  else a = rand(TAU);
  const d = diagR() + (extra || 30);
  return { x: p.x + Math.cos(a) * d, y: p.y + Math.sin(a) * d };
}
function pickType(v) {
  if (v >= 100 && Math.random() < 0.012 + v / 600 * 0.02) return (v >= 180 && Math.random() < 0.5) ? 'bigmon' : 'bigpen';
  const L = [{ id: 'penguin', w: 10 }];
  if (v >= 50) L.push({ id: 'monkey', w: Math.min(10, 3 + (v - 50) / 20) });
  if (v >= 150) L.push({ id: 'thrower', w: Math.min(4, 1 + (v - 150) / 60) });
  if (v >= 210) L.push({ id: 'slider', w: Math.min(6, 2 + (v - 210) / 40) });
  return weighted(L).id;
}
function spawnUpdate(dt) {
  const v = vt();
  let maxAlive = Math.min(340, 22 + v * 0.6);
  let interval = Math.max(0.1, 0.7 - v * 0.001);
  const batch = 1 + Math.floor((v + 40) / 120);
  if (v >= 540) { maxAlive *= 1.2; interval *= 0.7; }
  if (G.boss) interval *= 1.6;
  if (G.modeLen < 600) maxAlive *= 0.8;
  G.spawnT -= dt;
  if (G.spawnT > 0) return;
  G.spawnT = interval;
  const n = G.enemies.length;
  if (n >= maxAlive) return;
  const cnt = n < maxAlive * 0.35 ? batch * 2 : batch;
  for (let i = 0; i < cnt; i++) {
    const pt = edgePoint();
    makeEnemy(pickType(v), pt.x, pt.y);
  }
}
function ringSpawn(kind, n) {
  const p = G.player, R = diagR() + 20;
  for (let i = 0; i < n; i++) {
    const a = i / n * TAU;
    const type = kind === 'mix' ? (i % 2 ? 'monkey' : 'penguin') : kind;
    makeEnemy(type, p.x + Math.cos(a) * R, p.y + Math.sin(a) * R);
  }
}
function stampede(type, n) {
  const p = G.player, a = rand(TAU);
  const dx = Math.cos(a), dy = Math.sin(a), px = -dy, py = dx;
  const startD = diagR() + 60, spread = Math.max(VW, VH) * 0.6;
  for (let i = 0; i < n; i++) {
    const off = rand(-spread, spread), back = rand(0, 350);
    const e = makeEnemy(type, p.x - dx * (startD + back) + px * off, p.y - dy * (startD + back) + py * off);
    const sp = rand(170, 215);
    e.stamp = true; e.svx = dx * sp; e.svy = dy * sp;
    e.life = (2 * startD + back + 400) / sp;
  }
}
function spawnBoss(type) {
  const pt = edgePoint(-120);
  const e = makeEnemy(type, pt.x, pt.y);
  e.stT = 2.5;
  G.boss = e;
  banner('WARNING!!', ETYPES[type].name + ' が現れた！', '#ff4d6d');
  Sound.play('warning');
  Sound.setBgmMode(1);
}
function summon(e, type, n) {
  for (let i = 0; i < n; i++) {
    const a = i / n * TAU;
    const m = makeEnemy(type, e.x + Math.cos(a) * (e.r + 40), e.y + Math.sin(a) * (e.r + 40));
    G.fx.push({ kind: 'poof', x: m.x, y: m.y, r: 16, life: 0.3, max: 0.3 });
  }
}
function throwBanana(e, a, spd) {
  G.eprojs.push({ x: e.x, y: e.y - 10, vx: Math.cos(a) * 190 * spd, vy: Math.sin(a) * 190 * spd, r: 8, dmg: e.boss ? 14 : e.dmg * 1.1, life: 4, rot: 0 });
  Sound.play('throw');
}

/* =========================================================
   ダメージ処理
   ========================================================= */
function damageEnemy(e, dmg, o) {
  if (e.dead) return;
  o = o || {};
  dmg = Math.max(1, Math.round(dmg * rand(0.9, 1.1)));
  e.hp -= dmg;
  e.flash = 0.08;
  G.stats.dmg += dmg;
  if (o.kx !== undefined) {
    const res = e.boss ? 0.06 : e.elite ? 0.35 : 1;
    e.kx += o.kx * res; e.ky += o.ky * res;
  }
  addText(e.x + rand(-6, 6), e.y - e.r - 8, dmg, o.col || '#ffffff', o.size);
  Sound.play('hit');
  if (e.hp <= 0) killEnemy(e);
}
function hurtPlayer(d, kind) {
  const p = G.player;
  if (p.inv > 0 || G.state !== 'play') return;
  d = d * (1 - p.armor);
  p.hp -= d;
  p.inv = 0.6;
  G.hurt = 1;
  G.shake = Math.max(G.shake, 6);
  if (kind) G.lastHitKind = kind;
  Sound.play('hurt');
  addText(p.x, p.y - 40, '-' + Math.round(d), '#ff5a5a', 16);
  if (p.hp <= 0) { p.hp = 0; die(); }
}
function killEnemy(e, noDrop) {
  if (e.dead) return;
  e.dead = true;
  const T = ETYPES[e.type];
  G.fx.push({ kind: 'poof', x: e.x, y: e.y, r: e.r, life: 0.3, max: 0.3 });
  const cols = T.kind === 'pen' ? ['#262a40', '#f5f7ff', '#ffab2e'] : ['#8b5a2b', '#f1c79b', '#4a2d14'];
  const np = e.boss ? 40 : noDrop ? 3 : 6;
  for (let i = 0; i < np; i++) addPart(e.x, e.y, rand(-140, 140), rand(-160, 60), pickArr(cols), rand(0.3, 0.6), e.boss ? 5 : 3, 400);
  if (noDrop) return;
  G.stats.kills++;
  if (T.kind === 'pen') G.stats.pen++; else G.stats.mon++;
  Sound.play('kill');
  if (e.boss) { bossDefeated(e); return; }
  const v = vt();
  if (e.elite) {
    spawnFood(e.x, e.y, Math.random() < 0.35 ? 3 : 2);
    spawnFood(e.x + 10, e.y, 2);
    if (Math.random() < 0.25) spawnItem('drink', e.x, e.y + 10);
    return;
  }
  if (Math.random() < 0.82) {
    const r = Math.random();
    const p3 = 0.006 + v / 600 * 0.025, p2 = 0.05 + v / 600 * 0.22;
    spawnFood(e.x, e.y, r < p3 ? 3 : r < p3 + p2 ? 2 : 1);
  }
  const r2 = Math.random();
  if (r2 < 0.008) spawnItem('drink', e.x, e.y);
  else if (r2 < 0.011) spawnItem('wifi', e.x, e.y);
}
function bossDefeated(e) {
  G.stats.bosses++;
  if (G.boss === e) G.boss = null;
  banner(ETYPES[e.type].name + ' 撃破！', 'ガチャカプセルを落とした！', '#ffd34d');
  G.shake = 16;
  G.flash = 0.6;
  Sound.play('bossdie');
  Sound.setBgmMode(0);
  G.fx.push({ kind: 'ring', x: e.x, y: e.y, r: 0, maxR: 240, life: 0.6, max: 0.6, col: '#ffd34d' });
  for (let i = 0; i < 5; i++) spawnFood(e.x + rand(-50, 50), e.y + rand(-50, 50), 3);
  spawnItem('capsule', e.x, e.y);
  spawnItem('drink', e.x + 30, e.y);
}

/* =========================================================
   アイテム
   ========================================================= */
function spawnFood(x, y, rank) {
  let val = FOOD[rank].xp;
  if (G.pickups.length > 300) {
    // 多すぎるときは一番遠い食べ物を消して、その経験値を新しい食べ物に上乗せ（処理落ち対策）
    const p = G.player;
    let far = null, fd = -1;
    for (const k of G.pickups) {
      if (k.kind !== 'food' || k.dead) continue;
      const d = (k.x - p.x) ** 2 + (k.y - p.y) ** 2;
      if (d > fd) { fd = d; far = k; }
    }
    if (far) {
      far.dead = true;
      val += far.value;
      if (val >= 25) rank = 3; else if (val >= 5) rank = Math.max(rank, 2);
    }
  }
  G.pickups.push({ kind: 'food', rank, value: val, x, y, vx: rand(-70, 70), vy: rand(-70, 70), mag: false, sp: 0, age: 0, bob: rand(TAU) });
}
function spawnItem(kind, x, y) {
  G.pickups.push({ kind, rank: 0, value: 0, x, y, vx: rand(-40, 40), vy: rand(-40, 40), mag: false, sp: 0, age: 0, bob: rand(TAU) });
}
function gainXp(v) {
  const p = G.player;
  p.xp += v * p.xpMul * G.xpBonus;
  while (p.xp >= p.xpNext) {
    p.xp -= p.xpNext;
    p.level++;
    p.xpNext = xpFor(p.level);
    G.pendingLv++;
  }
}
function heal(n) {
  const p = G.player;
  const before = p.hp;
  p.hp = Math.min(p.maxHp, p.hp + n);
  addText(p.x, p.y - 44, '+' + Math.round(p.hp - before), '#7dff8a', 16);
}
function collect(k) {
  k.dead = true;
  const p = G.player;
  switch (k.kind) {
    case 'food':
      G.stats.food[k.rank]++;
      gainXp(k.value);
      Sound.play('pick', k.rank);
      if (k.rank === 3) { addText(p.x, p.y - 50, FOOD[3].name + '！', '#ffd34d', 15); for (let i = 0; i < 8; i++) addPart(p.x, p.y - 10, rand(-120, 120), rand(-160, -20), '#ffd34d', 0.5, 3, 300); }
      break;
    case 'drink':
      heal(Math.max(30, p.maxHp * 0.3));
      addText(p.x, p.y - 60, 'エナドリ補給！', '#39ff7a', 14);
      Sound.play('heal');
      break;
    case 'wifi':
      for (const q of G.pickups) if (q.kind === 'food') q.mag = true;
      addText(p.x, p.y - 60, '光回線で全部吸い寄せ！', '#22e4ff', 14);
      Sound.play('levelup');
      break;
    case 'capsule':
      G.pendingGacha++;
      Sound.play('ssr');
      break;
  }
}

/* =========================================================
   更新処理
   ========================================================= */
function update(dt) {
  G.t += dt;
  const v = vt();
  for (const ev of G.events) {
    if (!ev.done && v >= ev.t) {
      ev.done = true;
      ev.f();
      if (G.state !== 'play') return;
    }
  }
  updatePlayer(dt);
  buildGrid();
  updateWeapons(dt);
  updateProjs(dt);
  updateEnemies(dt);
  separate();
  updateEProjs(dt);
  updatePuddles(dt);
  updatePickups(dt);
  updateFx(dt);
  updateTexts(dt);
  updateParts(dt);
  spawnUpdate(dt);
  cleanup();
  tickCommon(dt);
  if (G.state === 'play') {
    if (G.pendingLv > 0) openLevelUp('level');
    else if (G.pendingGacha > 0) openLevelUp('gacha');
  }
}
function tickCommon(dt) {
  if (G.banner) { G.banner.t -= dt; if (G.banner.t <= 0) G.banner = null; }
  G.shake = Math.max(0, G.shake - dt * 30);
  G.hurt = Math.max(0, G.hurt - dt * 2.5);
  G.flash = Math.max(0, G.flash - dt * 1.5);
}
function cleanup() {
  if (G.enemies.some(e => e.dead)) G.enemies = G.enemies.filter(e => !e.dead);
  G.projs = G.projs.filter(q => !q.dead);
  G.eprojs = G.eprojs.filter(q => !q.dead);
  G.pickups = G.pickups.filter(k => !k.dead);
  G.puddles = G.puddles.filter(q => q.life > 0);
  G.fx = G.fx.filter(f => f.life > 0);
}

function updatePlayer(dt) {
  const p = G.player;
  const mv = moveInput();
  const sp = p.baseSpeed * p.speedMul;
  p.x += mv.x * sp * dt;
  p.y += mv.y * sp * dt;
  p.moving = mv.x !== 0 || mv.y !== 0;
  if (p.moving) {
    const l = Math.hypot(mv.x, mv.y);
    p.dir.x = mv.x / l; p.dir.y = mv.y / l;
    if (Math.abs(mv.x) > 0.1) p.face = mv.x < 0 ? -1 : 1;
    p.anim += dt;
  }
  if (p.regen > 0) p.hp = Math.min(p.maxHp, p.hp + p.regen * dt);
  if (p.inv > 0) p.inv -= dt;
  if (p.shout > 0) p.shout -= dt;
  G.cam.x = p.x; G.cam.y = p.y;
}

/* ---------- 武器 ---------- */
function wstats(id, lvl) {
  const d = WEAPONS[id];
  const s = Object.assign({}, d.base);
  for (let i = 1; i < lvl; i++) {
    const u = d.up[i];
    for (const k in u) s[k] = (s[k] || 0) + u[k];
  }
  return s;
}
function updateWeapons(dt) {
  const p = G.player, A = p.areaMul;
  for (const w of G.weapons) {
    const s = w.st;
    switch (w.id) {
      case 'key':
        w.t -= dt;
        if (w.t <= 0) { w.t = s.cd * p.cdMul; w.burst = s.count; w.bt = 0; w.bi = 0; }
        if (w.burst > 0) {
          w.bt -= dt;
          if (w.bt <= 0) { w.bt = 0.07; w.burst--; fireKey(s, w.bi++); }
        }
        break;
      case 'aim':
        w.t -= dt;
        if (w.t <= 0) { w.t = s.cd * p.cdMul; fireAim(s); }
        break;
      case 'pad':
        w.t -= dt;
        if (w.t <= 0) { w.t = s.cd * p.cdMul; firePad(s); }
        break;
      case 'rgb': {
        w.R = s.radius * A;
        w.t -= dt;
        if (w.t <= 0) {
          w.t = 0.25;
          const R = w.R;
          forNear(p.x, p.y, R + 45, e => {
            const dx = e.x - p.x, dy = e.y - p.y;
            if (dx * dx + dy * dy < (R + e.r * 0.5) ** 2) {
              damageEnemy(e, s.dps * 0.25 * p.dmgMul, { col: '#c9a6ff', size: 11 });
              if (s.slow) { e.slowT = 0.35; e.slowAmt = Math.max(e.slowAmt, s.slow); }
            }
          });
        }
        break;
      }
      case 'mouse': {
        w.ang = (w.ang || 0) + s.rot * dt;
        const n = s.count, R = s.radius * A, hr = 13 * A;
        w.pos = w.pos || [];
        w.pos.length = n;
        for (let i = 0; i < n; i++) {
          const a = w.ang + i * TAU / n;
          const mx = p.x + Math.cos(a) * R, my = p.y + Math.sin(a) * R;
          w.pos[i] = { x: mx, y: my, a };
          forNear(mx, my, hr + 45, e => {
            const dx = e.x - mx, dy = e.y - my;
            if (dx * dx + dy * dy < (hr + e.r) ** 2 && G.t >= (e.cds.mouse || 0)) {
              e.cds.mouse = G.t + 0.45;
              const ox = e.x - p.x, oy = e.y - p.y, od = Math.hypot(ox, oy) || 1;
              damageEnemy(e, s.dmg * p.dmgMul, { kx: ox / od * 220, ky: oy / od * 220 });
            }
          });
        }
        break;
      }
      case 'voice':
        w.t -= dt;
        if (w.t <= 0) {
          w.t = s.cd * p.cdMul;
          for (let i = 0; i < s.waves; i++) {
            G.fx.push({ kind: 'wave', x: p.x, y: p.y, r: 0, maxR: s.radius * A, life: 0.45, max: 0.45, delay: i * 0.3, dmg: s.dmg * p.dmgMul, kb: s.kb, hit: new Set() });
          }
          p.shout = 0.9; p.shoutTxt = pickArr(SHOUTS);
          Sound.play('shout');
        }
        break;
      case 'gacha':
        w.t -= dt;
        if (w.t <= 0) {
          w.t = s.cd * p.cdMul;
          const vis = G.enemies.filter(e => !e.dead && Math.abs(e.x - p.x) < VW / 2 && Math.abs(e.y - p.y) < VH / 2);
          for (let i = 0; i < s.count; i++) {
            let x, y;
            if (vis.length) { const e = pickArr(vis); x = e.x; y = e.y; }
            else { x = p.x + rand(-200, 200); y = p.y + rand(-160, 160); }
            const r = Math.random();
            const rar = r < s.ssr ? 'SSR' : r < s.ssr + 0.12 ? 'SR' : r < s.ssr + 0.42 ? 'R' : 'N';
            G.fx.push({ kind: 'gacha', x, y, fall: 0.5 + i * 0.08, maxFall: 0.5 + i * 0.08, rar, dmg: s.dmg * p.dmgMul, radius: s.radius * A, life: 1, max: 0.45, exploded: false });
          }
        }
        break;
      case 'spill':
        w.t -= dt;
        if (w.t <= 0) {
          w.t = s.cd * p.cdMul;
          const near = nearestList(p.x, p.y, 280, 12);
          for (let i = 0; i < s.count; i++) {
            let x, y;
            if (near.length) { const e = pickArr(near); x = e.x + rand(-20, 20); y = e.y + rand(-20, 20); }
            else { const a = rand(TAU), d = rand(40, 150); x = p.x + Math.cos(a) * d; y = p.y + Math.sin(a) * d; }
            G.puddles.push({ x, y, r: s.radius * A, life: s.dur, max: s.dur, dps: s.dps * p.dmgMul, tick: 0, seed: rand(1000) });
          }
          Sound.play('splash');
        }
        break;
    }
  }
}
function fireKey(s, idx) {
  const p = G.player;
  const ts = nearestList(p.x, p.y, 560, 4);
  let a;
  if (ts.length) { const t = ts[idx % ts.length]; a = Math.atan2(t.y - p.y, t.x - p.x) + rand(-0.05, 0.05); }
  else a = Math.atan2(p.dir.y, p.dir.x) + rand(-0.15, 0.15);
  G.projs.push({
    kind: 'key', x: p.x, y: p.y - 8, vx: Math.cos(a) * s.speed, vy: Math.sin(a) * s.speed,
    r: 9 * p.areaMul, dmg: s.dmg * p.dmgMul, pierce: s.pierce, life: 1.4, hit: new Set(),
    ch: pickArr(KEYCHARS), rot: rand(-0.3, 0.3), spin: rand(-3, 3), kb: 90, hue: (Math.random() * 360) | 0,
  });
  Sound.play('shoot');
}
function fireAim(s) {
  const p = G.player;
  const cands = [];
  for (const e of G.enemies) {
    if (e.dead) continue;
    const d2 = (e.x - p.x) ** 2 + (e.y - p.y) ** 2;
    if (d2 < 650 * 650) cands.push(e);
  }
  cands.sort((a, b) => (b.boss ? 1e9 : 0) + b.hp - ((a.boss ? 1e9 : 0) + a.hp));
  const L = 1000, wdt = s.width * p.areaMul;
  for (let i = 0; i < s.count; i++) {
    let dx, dy;
    const t = cands[i];
    if (t) { dx = t.x - p.x; dy = t.y - p.y; }
    else if (i === 0) { dx = p.dir.x; dy = p.dir.y; }
    else break;
    const d = Math.hypot(dx, dy) || 1; dx /= d; dy /= d;
    const x1 = p.x, y1 = p.y - 10, x2 = x1 + dx * L, y2 = y1 + dy * L;
    for (const e of G.enemies) {
      if (e.dead) continue;
      const ex = e.x - x1, ey = e.y - y1;
      const proj = ex * dx + ey * dy;
      if (proj < 0 || proj > L) continue;
      const perp = Math.abs(ex * dy - ey * dx);
      if (perp < e.r + wdt) {
        const crit = Math.random() < s.crit;
        damageEnemy(e, s.dmg * p.dmgMul * (crit ? 2.5 : 1), crit ? { col: '#ffd23f', size: 18 } : { col: '#ff8fb8' });
      }
    }
    G.fx.push({ kind: 'laser', x1, y1, x2, y2, w: wdt, life: 0.3, max: 0.3, tx: t ? t.x : null, ty: t ? t.y : null });
  }
  Sound.play('laser');
}
function firePad(s) {
  const p = G.player;
  const ts = nearestList(p.x, p.y, 500, 1);
  const base = ts.length ? Math.atan2(ts[0].y - p.y, ts[0].x - p.x) : Math.atan2(p.dir.y, p.dir.x);
  const n = s.count;
  for (let i = 0; i < n; i++) {
    const a = base + (i - (n - 1) / 2) * (ts.length ? 0.5 : TAU / Math.max(n, 3));
    G.projs.push({
      kind: 'pad', x: p.x, y: p.y - 8, vx: Math.cos(a) * s.speed, vy: Math.sin(a) * s.speed,
      r: 13 * s.size * p.areaMul, dmg: s.dmg * p.dmgMul, life: 5, hit: new Set(), age: 0, ret: false, rs: 0, rot: 0, kb: 160,
    });
  }
  Sound.play('throw');
}
function updateProjs(dt) {
  const pl = G.player;
  for (const q of G.projs) {
    if (q.dead) continue;
    q.life -= dt;
    if (q.life <= 0) { q.dead = true; continue; }
    if (q.kind === 'pad') {
      q.age += dt;
      if (!q.ret) {
        const k = Math.max(0, 1 - q.age / 0.6);
        q.x += q.vx * k * dt; q.y += q.vy * k * dt;
        if (q.age >= 0.6) { q.ret = true; q.hit.clear(); q.rs = 0; }
      } else {
        q.rs = Math.min(q.rs + 1100 * dt, 700);
        const dx = pl.x - q.x, dy = pl.y - 8 - q.y, d = Math.hypot(dx, dy) || 1;
        q.x += dx / d * q.rs * dt; q.y += dy / d * q.rs * dt;
        if (d < 22) { q.dead = true; continue; }
      }
      q.rot += 16 * dt;
    } else {
      q.x += q.vx * dt; q.y += q.vy * dt;
      q.rot += q.spin * dt;
    }
    forNear(q.x, q.y, q.r + 45, e => {
      if (q.hit.has(e.id)) return;
      const dx = e.x - q.x, dy = e.y - q.y, rr = q.r + e.r;
      const d2 = dx * dx + dy * dy;
      if (d2 > rr * rr) return;
      q.hit.add(e.id);
      const d = Math.sqrt(d2) || 1;
      damageEnemy(e, q.dmg, { kx: dx / d * q.kb, ky: dy / d * q.kb });
      if (q.kind === 'key') {
        q.pierce--;
        if (q.pierce <= 0) { q.dead = true; return true; }
      }
    });
  }
}

/* ---------- 敵 ---------- */
function updateEnemies(dt) {
  const p = G.player, dr = diagR();
  for (const e of G.enemies) {
    if (e.dead) continue;
    if (e.flash > 0) e.flash -= dt;
    if (e.slowT > 0) { e.slowT -= dt; if (e.slowT <= 0) e.slowAmt = 0; }
    const sp = e.speed * (1 - e.slowAmt);
    let dx = p.x - e.x, dy = p.y - e.y;
    const d = Math.hypot(dx, dy) || 1;
    dx /= d; dy /= d;
    let vx = 0, vy = 0;
    if (e.stamp) {
      vx = e.svx; vy = e.svy;
      e.life -= dt;
      if (e.life <= 0) { e.dead = true; continue; }
    } else {
      switch (e.type) {
        case 'penguin': case 'bigpen':
          vx = dx * sp; vy = dy * sp;
          break;
        case 'monkey': case 'bigmon': {
          const w = Math.sin(G.t * 5 + e.phase) * 0.75;
          vx = (dx - dy * w) * sp; vy = (dy + dx * w) * sp;
          break;
        }
        case 'thrower': {
          let m = 0;
          if (d > 260) m = 1; else if (d < 170) m = -0.8;
          const sd = Math.sin(e.phase + G.t * 0.7) > 0 ? 0.6 : -0.6;
          vx = (dx * m - dy * sd) * sp; vy = (dy * m + dx * sd) * sp;
          e.stT -= dt;
          if (e.stT <= 0 && d < 460) { e.stT = rand(2.2, 3.4); throwBanana(e, Math.atan2(dy, dx), 1); }
          break;
        }
        case 'slider':
          e.stT -= dt;
          if (e.st === 'walk') {
            vx = dx * sp; vy = dy * sp;
            if (e.stT <= 0 && d < 300) { e.st = 'prep'; e.stT = 0.55; }
          } else if (e.st === 'prep') {
            e.sdx = dx; e.sdy = dy;
            if (e.stT <= 0) { e.st = 'slide'; e.stT = 0.9; }
          } else {
            vx = e.sdx * sp * 6.5; vy = e.sdy * sp * 6.5;
            if (Math.random() < 0.3) addPart(e.x, e.y + 8, rand(-30, 30), rand(-30, 0), '#e8f3ff', 0.4, 2, 0);
            if (e.stT <= 0) { e.st = 'walk'; e.stT = rand(2.5, 4); }
          }
          break;
        case 'emperor':
          e.stT -= dt;
          if (e.st === 'walk') {
            vx = dx * sp; vy = dy * sp;
            if (e.stT <= 0) {
              if (Math.random() < 0.65) { e.st = 'prep'; e.stT = 0.9; }
              else { e.stT = rand(3, 4.5); summon(e, 'penguin', 7); }
            }
          } else if (e.st === 'prep') {
            if (e.stT > 0.25) { e.sdx = dx; e.sdy = dy; }
            if (e.stT <= 0) { e.st = 'slide'; e.stT = 1.25; G.shake = Math.max(G.shake, 4); Sound.play('throw'); }
          } else if (e.st === 'slide') {
            vx = e.sdx * 430 * (1 - e.slowAmt); vy = e.sdy * 430 * (1 - e.slowAmt);
            if (Math.random() < 0.6) addPart(e.x + rand(-20, 20), e.y + 30, rand(-60, 60), rand(-60, 0), '#e8f3ff', 0.5, 3, 0);
            if (e.stT <= 0) { e.st = 'walk'; e.stT = rand(2.5, 4); }
          }
          break;
        case 'kingmonkey':
          e.stT -= dt;
          if (e.st === 'walk') {
            vx = dx * sp; vy = dy * sp;
            if (e.stT <= 0) {
              const r = Math.random();
              if (r < 0.45) { e.st = 'crouch'; e.stT = 0.45; }
              else if (r < 0.85) { e.st = 'throw'; e.stT = 1.0; e.vol = 3; e.volT = 0; }
              else { summon(e, 'monkey', 8); e.stT = rand(2, 3); }
            }
          } else if (e.st === 'crouch') {
            if (e.stT <= 0) {
              e.st = 'leap'; e.lt = 0; e.ld = 0.95; e.sx = e.x; e.sy = e.y; e.tx = p.x; e.ty = p.y;
              G.fx.push({ kind: 'target', x: e.tx, y: e.ty, r: 110, life: 0.95, max: 0.95 });
            }
          } else if (e.st === 'leap') {
            e.lt += dt;
            const k = Math.min(1, e.lt / e.ld);
            e.x = lerp(e.sx, e.tx, k); e.y = lerp(e.sy, e.ty, k);
            e.z = Math.sin(k * Math.PI) * 170;
            e.kx = e.ky = 0;
            if (k >= 1) {
              e.z = 0; e.st = 'walk'; e.stT = rand(1.6, 2.6);
              G.fx.push({ kind: 'ring', x: e.x, y: e.y, r: 0, maxR: 110, life: 0.4, max: 0.4, col: '#ffb347' });
              G.shake = Math.max(G.shake, 12);
              Sound.play('boom');
              if (Math.hypot(p.x - e.x, p.y - e.y) < 110 + p.r) hurtPlayer(26, 'mon');
            }
          } else if (e.st === 'throw') {
            e.volT -= dt;
            if (e.volT <= 0 && e.vol > 0) {
              e.vol--; e.volT = 0.32;
              const a = Math.atan2(dy, dx);
              for (let i = -2; i <= 2; i++) throwBanana(e, a + i * 0.22, 1.25);
            }
            if (e.stT <= 0) { e.st = 'walk'; e.stT = rand(1.5, 2.5); }
          }
          break;
      }
    }
    e.kx *= Math.exp(-7 * dt); e.ky *= Math.exp(-7 * dt);
    e.x += (vx + e.kx) * dt; e.y += (vy + e.ky) * dt;
    if (Math.abs(vx) > 1) e.face = vx < 0 ? -1 : 1;
    // 接触ダメージ
    const cx = p.x - e.x, cy = p.y - e.y, rr = p.r + e.r * 0.85;
    if (e.z < 10 && cx * cx + cy * cy < rr * rr) hurtPlayer(e.dmg, ETYPES[e.type].kind);
    // 遠すぎる敵は進行方向の先へワープ（ヴァンサバ式）
    if (!e.boss && !e.stamp && d > dr + 260) {
      const pt = edgePoint();
      e.x = pt.x; e.y = pt.y; e.st = 'walk'; e.stT = rand(1, 3);
    }
  }
}
function separate() {
  for (const e of G.enemies) {
    if (e.dead || e.z > 10) continue;
    forNear(e.x, e.y, e.r + 45, o => {
      if (o.id <= e.id || o.z > 10) return;
      let dx = o.x - e.x, dy = o.y - e.y;
      const min = (e.r + o.r) * 0.85, d2 = dx * dx + dy * dy;
      if (d2 >= min * min) return;
      if (d2 < 0.0001) { o.x += rand(-1, 1); o.y += rand(-1, 1); return; }
      const d = Math.sqrt(d2), push = (min - d) * 0.5;
      dx /= d; dy /= d;
      const me = e.r * e.r * (e.boss ? 20 : 1), mo = o.r * o.r * (o.boss ? 20 : 1);
      const te = mo / (me + mo), to = me / (me + mo);
      e.x -= dx * push * te * 2; e.y -= dy * push * te * 2;
      o.x += dx * push * to * 2; o.y += dy * push * to * 2;
    });
  }
}
function updateEProjs(dt) {
  const p = G.player;
  for (const q of G.eprojs) {
    q.life -= dt;
    if (q.life <= 0) { q.dead = true; continue; }
    q.x += q.vx * dt; q.y += q.vy * dt; q.rot += 10 * dt;
    if ((q.x - p.x) ** 2 + (q.y - p.y + 10) ** 2 < (q.r + p.r) ** 2) { hurtPlayer(q.dmg, 'mon'); q.dead = true; }
  }
}
function updatePuddles(dt) {
  for (const q of G.puddles) {
    q.life -= dt;
    q.tick -= dt;
    if (q.tick <= 0) {
      q.tick = 0.33;
      forNear(q.x, q.y, q.r + 45, e => {
        if (e.z > 10) return;
        if ((e.x - q.x) ** 2 + (e.y - q.y) ** 2 < (q.r + e.r * 0.5) ** 2) {
          damageEnemy(e, q.dps * 0.33, { col: '#7dff8a', size: 11 });
          e.slowT = 0.4; e.slowAmt = Math.max(e.slowAmt, 0.4);
        }
      });
    }
  }
}
function updatePickups(dt) {
  const p = G.player, pr = p.pickup;
  for (const k of G.pickups) {
    if (k.dead) continue;
    k.age += dt;
    const dx = p.x - k.x, dy = p.y - k.y, d = Math.hypot(dx, dy) || 1;
    if (!k.mag && d < pr && k.age > 0.25) k.mag = true;
    if (k.mag) {
      k.sp = Math.min(k.sp + 1500 * dt, 1100);
      const step = Math.min(d, k.sp * dt);
      k.x += dx / d * step; k.y += dy / d * step;
    } else {
      k.x += k.vx * dt; k.y += k.vy * dt;
      k.vx *= Math.exp(-5 * dt); k.vy *= Math.exp(-5 * dt);
    }
    if (Math.hypot(p.x - k.x, p.y - k.y) < p.r + 10) collect(k);
  }
}
function updateFx(dt) {
  const p = G.player;
  for (const f of G.fx) {
    if (f.delay > 0) { f.delay -= dt; continue; }
    if (f.kind === 'gacha' && !f.exploded) {
      f.fall -= dt;
      if (f.fall <= 0) { f.exploded = true; f.life = 0.45; explodeGacha(f); }
      continue;
    }
    f.life -= dt;
    const k = clamp(1 - f.life / f.max, 0, 1);
    if (f.kind === 'wave') {
      f.x = p.x; f.y = p.y;
      f.r = f.maxR * easeOut(k);
      forNear(f.x, f.y, f.r + 45, e => {
        if (f.hit.has(e.id)) return;
        const dx = e.x - f.x, dy = e.y - f.y, d = Math.hypot(dx, dy) || 1;
        if (d < f.r + e.r) { f.hit.add(e.id); damageEnemy(e, f.dmg, { kx: dx / d * f.kb, ky: dy / d * f.kb, col: '#ffb347' }); }
      });
    } else if (f.kind === 'ring' || f.kind === 'lvring') {
      f.r = f.maxR * easeOut(k);
      if (f.kind === 'lvring') { f.x = p.x; f.y = p.y; }
    }
  }
}
function explodeGacha(f) {
  const R = RAR[f.rar], rad = f.radius * R.rm;
  f.R = rad;
  forNear(f.x, f.y, rad + 45, e => {
    const dx = e.x - f.x, dy = e.y - f.y, d = Math.hypot(dx, dy) || 1;
    if (d < rad + e.r) damageEnemy(e, f.dmg * R.dm, { kx: dx / d * 120, ky: dy / d * 120, col: R.col, size: f.rar === 'SSR' ? 17 : 13 });
  });
  addText(f.x, f.y - 26, f.rar, R.col, f.rar === 'SSR' ? 24 : f.rar === 'SR' ? 18 : 14);
  for (let i = 0; i < (f.rar === 'SSR' ? 24 : 8); i++) addPart(f.x, f.y, rand(-200, 200), rand(-220, 40), R.col, 0.5, 3, 350);
  if (f.rar === 'SSR') { G.shake = Math.max(G.shake, 8); Sound.play('ssr'); } else Sound.play('boom');
}
function updateTexts(dt) {
  for (const t of G.texts) { t.life -= dt; t.y -= 38 * dt; }
  G.texts = G.texts.filter(t => t.life > 0);
}
function updateParts(dt) {
  for (const q of G.parts) {
    q.life -= dt;
    q.vy += q.g * dt;
    q.x += q.vx * dt; q.y += q.vy * dt;
    q.vx *= Math.exp(-2 * dt);
  }
  G.parts = G.parts.filter(q => q.life > 0);
}

/* ---------- テスト用の自動操作（?auto で有効） ---------- */
function autoMove() {
  const p = G.player;
  let ax = 0, ay = 0;
  for (const e of G.enemies) {
    const dx = p.x - e.x, dy = p.y - e.y, d2 = dx * dx + dy * dy;
    if (d2 < 230 * 230) { const d = Math.sqrt(d2) || 1, w = (e.boss ? 4 : 1) * 5000 / (d * d); ax += dx / d * w; ay += dy / d * w; }
  }
  for (const q of G.eprojs) {
    const dx = p.x - q.x, dy = p.y - q.y, d2 = dx * dx + dy * dy;
    if (d2 < 150 * 150) { const d = Math.sqrt(d2) || 1, w = 8000 / (d * d); ax += dx / d * w; ay += dy / d * w; }
  }
  let best = null, bd = 1e12;
  for (const k of G.pickups) { const d = (k.x - p.x) ** 2 + (k.y - p.y) ** 2; if (d < bd) { bd = d; best = k; } }
  if (best && bd < 400 * 400) { const d = Math.sqrt(bd) || 1; ax += (best.x - p.x) / d * 0.7; ay += (best.y - p.y) / d * 0.7; }
  ax += Math.cos(G.t * 0.25) * 0.35; ay += Math.sin(G.t * 0.25) * 0.35;
  const l = Math.hypot(ax, ay);
  return l > 0.01 ? { x: ax / l, y: ay / l } : { x: 0, y: 0 };
}

/* =========================================================
   レベルアップ画面
   ========================================================= */
const lv = { options: [], sel: 0, kind: 'level', lock: 0 };
function weaponOf(id) { return G.weapons.find(w => w.id === id); }
function buildOptions(n) {
  const pool = [];
  const nW = G.weapons.length, nP = Object.keys(G.passives).length;
  for (const id in WEAPONS) {
    const w = weaponOf(id);
    if (w) { if (w.lvl < WEAPONS[id].max) pool.push({ type: 'w', id, w: 4 }); }
    else if (nW < MAXW) pool.push({ type: 'w', id, w: nW < 3 ? 3 : 2 });
  }
  for (const id in PASSIVES) {
    const l = G.passives[id] || 0;
    if (l) { if (l < PASSIVES[id].max) pool.push({ type: 'p', id, w: 2.5 }); }
    else if (nP < MAXP) pool.push({ type: 'p', id, w: 1.6 });
  }
  const out = [];
  while (out.length < n && pool.length) {
    const o = weighted(pool);
    out.push(o);
    pool.splice(pool.indexOf(o), 1);
  }
  if (!out.length) out.push({ type: 'heal' }, { type: 'money' });
  return out;
}
function optionInfo(o) {
  if (o.type === 'w') {
    const d = WEAPONS[o.id], w = weaponOf(o.id), cur = w ? w.lvl : 0;
    return { icon: d.icon, name: d.name, kind: '武器', tag: cur ? `Lv${cur} → ${cur + 1}` : 'NEW!', isNew: !cur, desc: cur ? d.levels[cur] : d.levels[0], max: cur + 1 >= d.max };
  }
  if (o.type === 'p') {
    const d = PASSIVES[o.id], cur = G.passives[o.id] || 0;
    return { icon: d.icon, name: d.name, kind: 'パッシブ', tag: cur ? `Lv${cur} → ${cur + 1}` : 'NEW!', isNew: !cur, desc: d.desc, max: cur + 1 >= d.max };
  }
  if (o.type === 'heal') return { icon: '🍙', name: '差し入れのおにぎり', kind: '回復', tag: 'HP回復', desc: 'HPを50回復する。', isNew: false };
  return { icon: '💴', name: '仕送り', kind: 'ボーナス', tag: 'スコア', desc: 'スコア +500', isNew: false };
}
function openLevelUp(kind) {
  G.state = 'levelup';
  lv.kind = kind;
  lv.sel = 0;
  lv.lock = performance.now() + 380;
  stick.active = false;
  if (kind === 'level') {
    Sound.play('levelup');
    G.fx.push({ kind: 'lvring', x: G.player.x, y: G.player.y, r: 0, maxR: 120, life: 0.5, max: 0.5 });
  }
  lv.options = kind === 'start' ? ['key', 'pad', 'aim'].map(id => ({ type: 'w', id })) : buildOptions(3);
  const p = G.player;
  $('lv-title').textContent = kind === 'start' ? 'SELECT WEAPON' : kind === 'gacha' ? 'ガチャ確定演出!!' : 'LEVEL UP!';
  $('lv-sub').textContent = kind === 'start' ? '最初の武器を1つ選ぼう（攻撃は自動）'
    : kind === 'gacha' ? '好きなスキルを1つ獲得！'
      : `Lv ${p.level - G.pendingLv + 1} に到達！ スキルを1つ選ぼう`;
  $('lv-panel').classList.toggle('gacha', kind === 'gacha');
  $('lv-btns').classList.toggle('hidden', kind === 'start');
  updateRerollBtn();
  renderCards();
  $('lv-build').innerHTML = kind === 'start' ? '' : '<div class="build-title">現在のビルド</div>' + buildHTML();
  $('levelup').classList.remove('hidden');
}
function renderCards() {
  const box = $('cards');
  box.innerHTML = '';
  lv.options.forEach((o, i) => {
    const info = optionInfo(o);
    const b = document.createElement('button');
    b.className = 'card' + (i === lv.sel ? ' sel' : '');
    b.innerHTML = `<div class="card-head"><span class="num">${i + 1}</span><span class="kind">${info.kind}</span><span class="tag ${info.isNew ? 'new' : ''}">${info.tag}${info.max ? ' ★MAX' : ''}</span></div>
      <div class="icon">${info.icon}</div><div class="name">${info.name}</div><div class="desc">${info.desc}</div>`;
    b.addEventListener('mouseenter', () => { lv.sel = i; highlightCard(); });
    b.addEventListener('click', () => chooseOption(i));
    box.appendChild(b);
  });
}
function highlightCard() {
  [...$('cards').children].forEach((c, i) => c.classList.toggle('sel', i === lv.sel));
}
function updateRerollBtn() {
  const b = $('btn-reroll');
  b.textContent = `🎲 リセマラ（残り${G.rerolls}）[R]`;
  b.disabled = G.rerolls <= 0;
}
function applyOption(o) {
  const p = G.player;
  if (o.type === 'w') {
    let w = weaponOf(o.id);
    if (w) w.lvl++;
    else { w = { id: o.id, lvl: 1, t: 0.3, burst: 0, bt: 0, bi: 0 }; G.weapons.push(w); }
    w.st = wstats(o.id, w.lvl);
  } else if (o.type === 'p') {
    G.passives[o.id] = (G.passives[o.id] || 0) + 1;
    PASSIVES[o.id].apply(p);
  } else if (o.type === 'heal') heal(50);
  else G.bonusScore += 500;
}
function chooseOption(i, force) {
  if (G.state !== 'levelup') return;
  if (!force && performance.now() < lv.lock) return;
  const o = lv.options[i];
  if (!o) return;
  applyOption(o);
  Sound.play('select');
  closeLevelUp();
}
function skipLevel(force) {
  if (G.state !== 'levelup' || lv.kind === 'start') return;
  if (!force && performance.now() < lv.lock) return;
  heal(G.player.maxHp * 0.1);
  closeLevelUp();
}
function reroll() {
  if (G.state !== 'levelup' || lv.kind === 'start' || G.rerolls <= 0) return;
  if (performance.now() < lv.lock - 200) return;
  G.rerolls--;
  lv.options = buildOptions(3);
  lv.sel = 0;
  renderCards();
  updateRerollBtn();
  Sound.play('cursor');
}
function closeLevelUp() {
  const kind = lv.kind;
  if (kind === 'level') G.pendingLv = Math.max(0, G.pendingLv - 1);
  else if (kind === 'gacha') G.pendingGacha = Math.max(0, G.pendingGacha - 1);
  $('levelup').classList.add('hidden');
  G.state = 'play';
  if (kind === 'start') { Sound.startBgm(0); banner('レポート締切前夜…', 'キャンパスにペンギンが現れた！'); }
  if (G.pendingLv > 0) openLevelUp('level');
  else if (G.pendingGacha > 0) openLevelUp('gacha');
}
function buildHTML() {
  let h = '';
  for (const w of G.weapons) {
    const d = WEAPONS[w.id];
    h += `<span class="chip w">${d.icon} ${d.name} <b>Lv${w.lvl}${w.lvl >= d.max ? '★' : ''}</b></span>`;
  }
  for (const id in G.passives) {
    const d = PASSIVES[id];
    h += `<span class="chip p">${d.icon} ${d.name} <b>Lv${G.passives[id]}${G.passives[id] >= d.max ? '★' : ''}</b></span>`;
  }
  return `<div class="chips">${h || '<span class="chip">まだ何もない</span>'}</div>`;
}

/* ---------- ポーズ ---------- */
function pauseGame() {
  if (G.state !== 'play') return;
  G.state = 'pause';
  stick.active = false;
  Sound.stopBgm();
  $('pause-build').innerHTML = buildHTML();
  $('pause-info').textContent = `経過 ${fmtTime(G.t)}　Lv ${G.player.level}　撃破 ${G.stats.kills}`;
  $('pause').classList.remove('hidden');
}
function resumeGame() {
  if (G.state !== 'pause') return;
  $('pause').classList.add('hidden');
  G.state = 'play';
  Sound.init();
  Sound.startBgm(G.boss ? 1 : 0);
}
function hideScreens() {
  for (const id of ['title', 'levelup', 'pause', 'result']) $(id).classList.add('hidden');
}

/* =========================================================
   描画
   ========================================================= */
function rrect(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
function drawGround(cx, cy, prog) {
  const x0 = cx - VW / 2, y0 = cy - VH / 2;
  ctx.fillStyle = '#2f5b36';
  ctx.fillRect(x0 - 4, y0 - 4, VW + 8, VH + 8);
  const T = 48;
  const tx0 = Math.floor(x0 / T) - 1, tx1 = Math.floor((x0 + VW) / T) + 1;
  const ty0 = Math.floor(y0 / T) - 1, ty1 = Math.floor((y0 + VH) / T) + 1;
  for (let tx = tx0; tx <= tx1; tx++) {
    for (let ty = ty0; ty <= ty1; ty++) {
      const X = tx * T, Y = ty * T;
      const pathR = ((ty % 22) + 22) % 22 === 0, pathC = ((tx % 30) + 30) % 30 === 0;
      if (pathR || pathC) {
        ctx.fillStyle = '#7a6a52'; ctx.fillRect(X, Y, T, T);
        ctx.fillStyle = '#8b7a60';
        const hh = hash2(tx * 3, ty * 7);
        ctx.fillRect(X + 4 + (hh * 20 | 0), Y + 6, 14, 8);
        ctx.fillRect(X + 22, Y + 26 + (hh * 10 | 0), 16, 9);
        continue;
      }
      if (((tx + ty) & 1) === 0) { ctx.fillStyle = 'rgba(255,255,255,0.03)'; ctx.fillRect(X, Y, T, T); }
      const h = hash2(tx, ty);
      if (h < 0.13) drawDecor(h, X, Y, hash2(ty + 91, tx - 37));
    }
  }
  // 夜→朝のライティング
  const night = 0.38 * (1 - prog) + 0.03;
  ctx.fillStyle = `rgba(8,12,42,${night})`;
  ctx.fillRect(x0 - 4, y0 - 4, VW + 8, VH + 8);
  if (prog > 0.7) {
    ctx.fillStyle = `rgba(255,170,90,${(prog - 0.7) * 0.25})`;
    ctx.fillRect(x0 - 4, y0 - 4, VW + 8, VH + 8);
  }
}
function drawDecor(h, X, Y, h2) {
  const ox = X + 6 + Math.floor(h2 * 30), oy = Y + 6 + Math.floor((h2 * 7919) % 1 * 30);
  if (h < 0.06) {
    ctx.fillStyle = '#3f7a45';
    ctx.fillRect(ox, oy, 3, 9); ctx.fillRect(ox + 4, oy + 2, 3, 7); ctx.fillRect(ox - 4, oy + 3, 3, 6);
  } else if (h < 0.08) {
    ctx.fillStyle = '#3f7a45'; ctx.fillRect(ox + 1, oy + 3, 2, 7);
    ctx.fillStyle = ['#ffd1e8', '#fff59d', '#b3e5fc', '#ffffff'][(h2 * 4) | 0];
    ctx.fillRect(ox - 1, oy, 6, 4);
  } else if (h < 0.095) {
    ctx.fillStyle = '#6d7078'; ctx.fillRect(ox, oy + 2, 12, 7);
    ctx.fillStyle = '#8f939c'; ctx.fillRect(ox + 2, oy, 8, 4);
  } else if (h < 0.105) {
    // 落ちてるレジュメ
    ctx.fillStyle = '#e8e8e0'; ctx.fillRect(ox, oy, 12, 15);
    ctx.fillStyle = '#9a9a9a'; ctx.fillRect(ox + 2, oy + 3, 8, 1); ctx.fillRect(ox + 2, oy + 6, 8, 1); ctx.fillRect(ox + 2, oy + 9, 6, 1);
  } else if (h < 0.112) {
    // 空き缶
    ctx.fillStyle = '#c0c6cc'; ctx.fillRect(ox, oy, 6, 10);
    ctx.fillStyle = h2 < 0.5 ? '#39ff7a' : '#e53935'; ctx.fillRect(ox, oy + 2, 6, 6);
  } else {
    ctx.fillStyle = '#28502e';
    ctx.beginPath(); ctx.arc(ox + 8, oy + 8, 10, 0, TAU); ctx.arc(ox + 20, oy + 10, 9, 0, TAU); ctx.fill();
    ctx.fillStyle = '#356b3c';
    ctx.beginPath(); ctx.arc(ox + 7, oy + 6, 5, 0, TAU); ctx.arc(ox + 19, oy + 8, 4, 0, TAU); ctx.fill();
  }
}
function shadow(x, y, rx, ry) {
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, TAU); ctx.fill();
}
function drawPlayer() {
  const p = G.player;
  const dying = G.state === 'dying' || (G.state === 'result' && p.hp <= 0);
  const frames = ['player1', 'player2', 'player1', 'player3'];
  const spr = SPR[p.moving && !dying ? frames[Math.floor(p.anim * 8) % 4] : 'player1'];
  const sc = 2.2, w = spr.w * sc, h = spr.h * sc;
  const bob = dying ? 0 : p.moving ? -Math.abs(Math.sin(p.anim * 14)) * 2 : Math.sin(G.t * 3) * 0.8;
  shadow(p.x, p.y + h * 0.36, w * 0.4, 5);
  ctx.save();
  ctx.translate(p.x, p.y - h * 0.12 + bob);
  if (dying) { const k = clamp(1 - G.endT / 2, 0, 1) * 3; ctx.rotate(Math.min(1, k) * Math.PI / 2); ctx.globalAlpha = 0.9; }
  ctx.scale(p.face, 1);
  const blink = p.inv > 0 && Math.floor(G.t * 20) % 2 === 0;
  ctx.drawImage(blink ? spr.flash : spr.img, -w / 2, -h / 2, w, h);
  ctx.restore();
  ctx.globalAlpha = 1;
  // HPバー
  if (!dying) {
    const bw = 40, bx = p.x - bw / 2, by = p.y + h * 0.36 + 8;
    ctx.fillStyle = '#000a'; ctx.fillRect(bx - 1, by - 1, bw + 2, 6);
    ctx.fillStyle = '#5a1020'; ctx.fillRect(bx, by, bw, 4);
    const r = p.hp / p.maxHp;
    ctx.fillStyle = r > 0.5 ? '#4cff7a' : r > 0.25 ? '#ffd23f' : '#ff4d4d';
    ctx.fillRect(bx, by, bw * r, 4);
  }
  // ボイチャのセリフ
  if (p.shout > 0) {
    ctx.font = `bold 13px ${FONT}`;
    const tw = ctx.measureText(p.shoutTxt).width + 14;
    const bx = p.x - tw / 2, by = p.y - h * 0.62 - 26;
    ctx.globalAlpha = Math.min(1, p.shout * 4);
    ctx.fillStyle = '#fff'; rrect(bx, by, tw, 22, 6); ctx.fill();
    ctx.beginPath(); ctx.moveTo(p.x - 5, by + 22); ctx.lineTo(p.x + 5, by + 22); ctx.lineTo(p.x, by + 29); ctx.fill();
    ctx.fillStyle = '#d0103a'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(p.shoutTxt, p.x, by + 11);
    ctx.globalAlpha = 1;
  }
}
function drawEnemy(e) {
  const T = ETYPES[e.type], spr = SPR[T.spr], sc = T.sc;
  const w = spr.w * sc, h = spr.h * sc, z = e.z || 0;
  shadow(e.x, e.y + h * 0.4, w * 0.36 * (1 - z / 400), Math.max(3, h * 0.08) * (1 - z / 400));
  if (e.elite) {
    ctx.fillStyle = 'rgba(255,60,60,0.22)';
    ctx.beginPath(); ctx.arc(e.x, e.y, e.r + 10 + Math.sin(G.t * 6) * 3, 0, TAU); ctx.fill();
  }
  let rot = 0, yo = 0, jx = 0;
  if (T.kind === 'pen') {
    if (e.st === 'slide' && (e.type === 'slider' || e.type === 'emperor')) rot = Math.atan2(e.sdy, e.sdx) + Math.PI / 2;
    else rot = Math.sin(G.t * 9 + e.phase) * 0.14;
    if (e.st === 'prep') jx = rand(-2, 2);
  } else {
    yo = -Math.abs(Math.sin(G.t * 11 + e.phase)) * (e.boss ? 8 : 5);
    if (e.st === 'crouch') yo = 6;
  }
  // 予兆表示
  if (e.st === 'prep' && e.type === 'emperor') {
    ctx.strokeStyle = 'rgba(255,60,80,0.45)'; ctx.lineWidth = e.r * 1.6;
    ctx.beginPath(); ctx.moveTo(e.x, e.y); ctx.lineTo(e.x + e.sdx * 560, e.y + e.sdy * 560); ctx.stroke();
  }
  ctx.save();
  ctx.translate(e.x + jx, e.y - h * 0.08 + yo - z);
  ctx.rotate(rot);
  if (e.stamp || T.kind === 'mon') ctx.scale(e.face || 1, 1);
  ctx.drawImage(e.flash > 0 ? spr.flash : spr.img, -w / 2, -h / 2, w, h);
  if (e.boss) {
    const c = SPR.crown, cs = 3.4;
    ctx.drawImage(c.img, -c.w * cs / 2, -h / 2 - c.h * cs + 8, c.w * cs, c.h * cs);
  }
  ctx.restore();
  if ((e.type === 'slider' && e.st === 'prep') || (e.type === 'thrower' && e.stT < 0.35)) {
    ctx.font = `bold 18px ${FONT}`; ctx.textAlign = 'center'; ctx.fillStyle = '#ff4d4d';
    ctx.fillText('!', e.x, e.y - h * 0.6 - z);
  }
  if (e.elite && e.hp < e.maxHp) {
    const bw = 34, bx = e.x - bw / 2, by = e.y - h * 0.6 - 6;
    ctx.fillStyle = '#000a'; ctx.fillRect(bx, by, bw, 4);
    ctx.fillStyle = '#ff4d4d'; ctx.fillRect(bx, by, bw * Math.max(0, e.hp / e.maxHp), 4);
  }
}
function drawPickup(k) {
  const bob = Math.sin(G.t * 4 + k.bob) * 2;
  if (k.kind === 'food') {
    const f = FOOD[k.rank], s = SPR[f.spr], sc = k.rank === 3 ? 2.3 : 2;
    ctx.globalAlpha = 0.35 + 0.15 * Math.sin(G.t * 6 + k.bob);
    ctx.fillStyle = f.glow;
    ctx.beginPath(); ctx.ellipse(k.x, k.y + 7, s.w * sc * 0.5, s.h * sc * 0.25, 0, 0, TAU); ctx.fill();
    ctx.globalAlpha = 1;
    ctx.drawImage(s.img, k.x - s.w * sc / 2, k.y - s.h * sc / 2 + bob - 3, s.w * sc, s.h * sc);
    if (k.rank === 3 && Math.random() < 0.06) addPart(k.x + rand(-12, 12), k.y + rand(-12, 6), 0, -30, '#fff7c2', 0.5, 2, 0);
  } else if (k.kind === 'drink') {
    const s = SPR.can, sc = 2.4;
    ctx.fillStyle = 'rgba(57,255,122,0.3)'; ctx.beginPath(); ctx.arc(k.x, k.y, 16, 0, TAU); ctx.fill();
    ctx.drawImage(s.img, k.x - s.w * sc / 2, k.y - s.h * sc / 2 + bob, s.w * sc, s.h * sc);
  } else if (k.kind === 'wifi') {
    const s = SPR.router, sc = 2.4;
    ctx.fillStyle = 'rgba(34,228,255,0.25)'; ctx.beginPath(); ctx.arc(k.x, k.y, 20, 0, TAU); ctx.fill();
    ctx.drawImage(s.img, k.x - s.w * sc / 2, k.y - s.h * sc / 2 + bob, s.w * sc, s.h * sc);
    ctx.strokeStyle = '#22e4ff'; ctx.lineWidth = 2.5;
    for (let i = 1; i <= 3; i++) {
      ctx.globalAlpha = (Math.sin(G.t * 6 - i) + 1) / 2;
      ctx.beginPath(); ctx.arc(k.x, k.y - 6 + bob, 5 + i * 5, -Math.PI * 0.75, -Math.PI * 0.25); ctx.stroke();
    }
    ctx.globalAlpha = 1;
  } else if (k.kind === 'capsule') {
    const r = 14;
    ctx.fillStyle = `hsla(${(G.t * 200) % 360},100%,60%,0.4)`;
    ctx.beginPath(); ctx.arc(k.x, k.y, r + 8 + Math.sin(G.t * 8) * 3, 0, TAU); ctx.fill();
    drawCapsule(k.x, k.y + bob, r, '#ff3d7f');
  }
}
function drawCapsule(x, y, r, col) {
  ctx.fillStyle = col;
  ctx.beginPath(); ctx.arc(x, y, r, Math.PI, 0); ctx.fill();
  ctx.fillStyle = '#f5f5f5';
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI); ctx.fill();
  ctx.strokeStyle = '#111'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.moveTo(x - r, y); ctx.lineTo(x + r, y); ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.7)'; ctx.fillRect(x - r * 0.5, y - r * 0.6, r * 0.3, r * 0.3);
}
function drawProj(q) {
  if (q.kind === 'key') {
    const s = q.r * 2;
    ctx.save(); ctx.translate(q.x, q.y); ctx.rotate(q.rot);
    ctx.fillStyle = `hsl(${(q.hue + G.t * 300) % 360},100%,60%)`;
    rrect(-s / 2 - 2, -s / 2 - 2, s + 4, s + 6, 4); ctx.fill();
    ctx.fillStyle = '#3a3d52'; rrect(-s / 2, -s / 2 + 2, s, s, 3); ctx.fill();
    ctx.fillStyle = '#eef0f7'; rrect(-s / 2, -s / 2, s, s - 2, 3); ctx.fill();
    ctx.fillStyle = '#1b1b2a'; ctx.font = `bold ${Math.round(s * 0.62)}px ${FONT}`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(q.ch, 0, -1);
    ctx.restore();
  } else if (q.kind === 'pad') {
    const s = q.r / 13;
    ctx.save(); ctx.translate(q.x, q.y); ctx.rotate(q.rot); ctx.scale(s, s);
    ctx.fillStyle = '#0b0a14';
    rrect(-16, -9, 32, 16, 7); ctx.fill();
    ctx.beginPath(); ctx.arc(-10, 6, 8, 0, TAU); ctx.arc(10, 6, 8, 0, TAU); ctx.fill();
    ctx.fillStyle = '#2b3150';
    rrect(-14, -7, 28, 12, 6); ctx.fill();
    ctx.beginPath(); ctx.arc(-10, 6, 6, 0, TAU); ctx.arc(10, 6, 6, 0, TAU); ctx.fill();
    ctx.fillStyle = '#d6dae8'; ctx.fillRect(-13, -2, 7, 2); ctx.fillRect(-10.5, -4.5, 2, 7);
    const cols = ['#ff4d4d', '#ffd23f', '#4cff7a', '#4da6ff'];
    [[8, -4], [11, -1], [8, 2], [5, -1]].forEach(([bx, by], i) => { ctx.fillStyle = cols[i]; ctx.beginPath(); ctx.arc(bx, by, 1.6, 0, TAU); ctx.fill(); });
    ctx.restore();
  }
}
function drawEProj(q) {
  const s = SPR.banana, sc = 2.4;
  ctx.save(); ctx.translate(q.x, q.y); ctx.rotate(q.rot);
  ctx.drawImage(s.img, -s.w * sc / 2, -s.h * sc / 2, s.w * sc, s.h * sc);
  ctx.restore();
}
function drawMouseOrb(x, y, a, i) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(a + Math.PI / 2);
  const hue = (G.t * 240 + i * 60) % 360;
  ctx.fillStyle = `hsla(${hue},100%,60%,0.35)`;
  ctx.beginPath(); ctx.arc(0, 0, 15 * G.player.areaMul, 0, TAU); ctx.fill();
  const s = G.player.areaMul;
  ctx.scale(s, s);
  ctx.fillStyle = '#0b0a14'; ctx.beginPath(); ctx.ellipse(0, 0, 8, 11, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = '#262a3a'; ctx.beginPath(); ctx.ellipse(0, 0, 6.5, 9.5, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = `hsl(${hue},100%,60%)`; ctx.fillRect(-1, -8, 2, 5);
  ctx.fillRect(-6, 3, 12, 1.5);
  ctx.restore();
}
function drawAura(w) {
  const p = G.player, R = w.R;
  ctx.save();
  let g;
  if (ctx.createConicGradient) {
    g = ctx.createConicGradient(G.t * 2, p.x, p.y);
    for (let i = 0; i <= 6; i++) g.addColorStop(i / 6, `hsl(${i * 60},100%,60%)`);
  } else g = '#c080ff';
  ctx.globalAlpha = 0.14;
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(p.x, p.y, R, 0, TAU); ctx.fill();
  ctx.globalAlpha = 0.65;
  ctx.strokeStyle = g; ctx.lineWidth = 3;
  ctx.setLineDash([10, 8]); ctx.lineDashOffset = -G.t * 40;
  ctx.beginPath(); ctx.arc(p.x, p.y, R, 0, TAU); ctx.stroke();
  ctx.restore();
}
function drawPuddle(q) {
  const a = Math.min(1, q.life * 2, (q.max - q.life) * 6);
  ctx.save();
  ctx.globalAlpha = a;
  ctx.fillStyle = 'rgba(57,255,122,0.22)';
  ctx.beginPath(); ctx.ellipse(q.x, q.y, q.r, q.r * 0.7, 0, 0, TAU); ctx.fill();
  ctx.strokeStyle = 'rgba(120,255,160,0.8)'; ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = 'rgba(200,255,210,0.8)';
  for (let i = 0; i < 4; i++) {
    const t = (G.t * 1.5 + i * 0.25 + q.seed) % 1;
    const bx = q.x + Math.cos(q.seed + i * 1.7) * q.r * 0.5, by = q.y + Math.sin(q.seed + i * 2.3) * q.r * 0.35;
    ctx.beginPath(); ctx.arc(bx, by - t * 6, 1.5 + t * 2.5, 0, TAU); ctx.fill();
  }
  ctx.restore();
}
function drawFx(f) {
  if (f.delay > 0) return;
  const k = clamp(f.life / f.max, 0, 1);
  switch (f.kind) {
    case 'laser':
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = k;
      ctx.strokeStyle = 'rgba(255,60,130,0.6)'; ctx.lineWidth = f.w * 3.2; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(f.x1, f.y1); ctx.lineTo(f.x2, f.y2); ctx.stroke();
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = f.w * 0.9;
      ctx.beginPath(); ctx.moveTo(f.x1, f.y1); ctx.lineTo(f.x2, f.y2); ctx.stroke();
      ctx.restore();
      if (f.tx !== null) {
        ctx.strokeStyle = `rgba(255,80,120,${k})`; ctx.lineWidth = 2;
        const r = 16 + (1 - k) * 10;
        ctx.beginPath(); ctx.arc(f.tx, f.ty, r, 0, TAU);
        ctx.moveTo(f.tx - r - 6, f.ty); ctx.lineTo(f.tx - r + 6, f.ty);
        ctx.moveTo(f.tx + r - 6, f.ty); ctx.lineTo(f.tx + r + 6, f.ty);
        ctx.moveTo(f.tx, f.ty - r - 6); ctx.lineTo(f.tx, f.ty - r + 6);
        ctx.moveTo(f.tx, f.ty + r - 6); ctx.lineTo(f.tx, f.ty + r + 6);
        ctx.stroke();
      }
      break;
    case 'wave':
      ctx.strokeStyle = `rgba(255,180,80,${k})`; ctx.lineWidth = 8 * k + 2;
      ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, TAU); ctx.stroke();
      ctx.strokeStyle = `rgba(255,255,255,${k * 0.8})`; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(f.x, f.y, f.r * 0.85, 0, TAU); ctx.stroke();
      break;
    case 'gacha':
      if (!f.exploded) {
        const kk = clamp(f.fall / f.maxFall, 0, 1);
        ctx.fillStyle = `rgba(0,0,0,${0.35 * (1 - kk)})`;
        ctx.beginPath(); ctx.ellipse(f.x, f.y, f.radius * (1 - kk * 0.6), f.radius * 0.5 * (1 - kk * 0.6), 0, 0, TAU); ctx.fill();
        drawCapsule(f.x, f.y - kk * 420, 10, RAR[f.rar].col);
      } else {
        ctx.fillStyle = RAR[f.rar].col;
        ctx.globalAlpha = k * 0.5;
        ctx.beginPath(); ctx.arc(f.x, f.y, f.R * (1.1 - k * 0.3), 0, TAU); ctx.fill();
        ctx.globalAlpha = k;
        ctx.strokeStyle = '#fff'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(f.x, f.y, f.R * (1.15 - k * 0.3), 0, TAU); ctx.stroke();
        ctx.globalAlpha = 1;
      }
      break;
    case 'ring': case 'lvring':
      ctx.strokeStyle = f.kind === 'lvring' ? `rgba(255,220,80,${k})` : f.col;
      ctx.globalAlpha = k; ctx.lineWidth = 6;
      ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, TAU); ctx.stroke();
      ctx.globalAlpha = 1;
      break;
    case 'target': {
      const pulse = 0.5 + 0.5 * Math.sin(G.t * 20);
      ctx.fillStyle = `rgba(255,40,60,${0.12 + 0.12 * pulse})`;
      ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, TAU); ctx.fill();
      ctx.strokeStyle = 'rgba(255,60,80,0.9)'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(f.x, f.y, f.r * (0.3 + 0.7 * k), 0, TAU); ctx.stroke();
      break;
    }
    case 'poof':
      ctx.fillStyle = `rgba(255,255,255,${k * 0.6})`;
      ctx.beginPath(); ctx.arc(f.x, f.y, f.r * (1.6 - k * 0.8), 0, TAU); ctx.fill();
      break;
  }
}
function drawTexts() {
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  for (const t of G.texts) {
    ctx.globalAlpha = Math.min(1, t.life / t.max * 2);
    ctx.font = `bold ${t.size}px ${FONT}`;
    ctx.lineWidth = 3; ctx.strokeStyle = '#000';
    ctx.strokeText(t.txt, t.x, t.y);
    ctx.fillStyle = t.col;
    ctx.fillText(t.txt, t.x, t.y);
  }
  ctx.globalAlpha = 1;
}
function drawParts() {
  for (const q of G.parts) {
    ctx.globalAlpha = clamp(q.life / q.max, 0, 1);
    ctx.fillStyle = q.col;
    ctx.fillRect(q.x - q.size / 2, q.y - q.size / 2, q.size, q.size);
  }
  ctx.globalAlpha = 1;
}

function render() {
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = '#0a0b14';
  ctx.fillRect(0, 0, W, H);
  const title = G.state === 'title' || !G.player;
  const cx = title ? G.titleT * 30 : G.cam.x, cy = title ? G.titleT * 12 : G.cam.y;
  let shx = 0, shy = 0;
  if (G.shake > 0 && !title) { shx = rand(-1, 1) * G.shake; shy = rand(-1, 1) * G.shake; }
  ctx.setTransform(DPR * ZOOM, 0, 0, DPR * ZOOM, DPR * (W / 2 + shx) - cx * DPR * ZOOM, DPR * (H / 2 + shy) - cy * DPR * ZOOM);
  ctx.imageSmoothingEnabled = false;
  drawGround(cx, cy, title ? 0.2 : clamp(vt() / 600, 0, 1));
  if (title) { drawTitleScene(cx, cy); drawVignette(); return; }

  const p = G.player;
  for (const q of G.puddles) drawPuddle(q);
  for (const w of G.weapons) if (w.id === 'rgb' && w.R) drawAura(w);
  for (const k of G.pickups) drawPickup(k);
  for (const f of G.fx) if (f.kind === 'target' || (f.kind === 'gacha' && !f.exploded)) drawFx(f);
  // 奥から手前へ（y順）
  const list = G.enemies.filter(e => !e.dead && Math.abs(e.x - cx) < VW / 2 + 120 && Math.abs(e.y - cy) < VH / 2 + 160);
  list.push(p);
  list.sort((a, b) => a.y - b.y);
  for (const o of list) { if (o === p) drawPlayer(); else drawEnemy(o); }
  for (const w of G.weapons) if (w.id === 'mouse' && w.pos) w.pos.forEach((m, i) => drawMouseOrb(m.x, m.y, m.a, i));
  for (const q of G.projs) drawProj(q);
  for (const q of G.eprojs) drawEProj(q);
  for (const f of G.fx) if (f.kind !== 'target' && !(f.kind === 'gacha' && !f.exploded)) drawFx(f);
  drawParts();
  drawTexts();

  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  drawVignette();
  drawHUD();
}
function drawVignette() {
  const g = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.max(W, H) * 0.75);
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(1, 'rgba(0,0,10,0.4)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
}
function drawTitleScene(cx, cy) {
  const t = G.titleT;
  const sc = 3.2;
  const s = SPR[['player1', 'player2', 'player1', 'player3'][Math.floor(t * 8) % 4]];
  const px = cx, py = cy + 150;
  for (let i = 0; i < 8; i++) {
    const a = t * 0.6 + i * TAU / 8;
    const R = 120 + Math.sin(t * 2 + i) * 10;
    const sp = SPR[i % 2 ? 'monkey' : 'penguin'], ss = 2.6;
    const x = px + Math.cos(a) * R * 1.6, y = py + Math.sin(a) * R * 0.5;
    shadow(x, y + sp.h * ss * 0.4, sp.w * ss * 0.35, 4);
    ctx.save(); ctx.translate(x, y - (i % 2 ? Math.abs(Math.sin(t * 11 + i)) * 5 : 0)); ctx.rotate(i % 2 ? 0 : Math.sin(t * 9 + i) * 0.14);
    ctx.drawImage(sp.img, -sp.w * ss / 2, -sp.h * ss / 2, sp.w * ss, sp.h * ss); ctx.restore();
  }
  shadow(px, py + s.h * sc * 0.36, s.w * sc * 0.4, 6);
  ctx.drawImage(s.img, px - s.w * sc / 2, py - s.h * sc / 2 - Math.abs(Math.sin(t * 14)) * 2, s.w * sc, s.h * sc);
}

function drawHUD() {
  const p = G.player;
  ctx.textBaseline = 'middle';
  // 経験値バー
  ctx.fillStyle = '#0b0d1a'; ctx.fillRect(0, 0, W, 18);
  const g = ctx.createLinearGradient(0, 0, W, 0);
  g.addColorStop(0, '#22e4ff'); g.addColorStop(1, '#a06bff');
  ctx.fillStyle = g; ctx.fillRect(2, 2, (W - 4) * clamp(p.xp / p.xpNext, 0, 1), 14);
  ctx.strokeStyle = '#3cf2ff55'; ctx.lineWidth = 1; ctx.strokeRect(1.5, 1.5, W - 3, 15);
  ctx.font = `bold 14px ${FONT}`; ctx.textAlign = 'right'; ctx.fillStyle = '#fff';
  ctx.lineWidth = 3; ctx.strokeStyle = '#000';
  ctx.strokeText(`Lv ${p.level}`, W - 10, 10); ctx.fillText(`Lv ${p.level}`, W - 10, 10);

  // タイマー
  ctx.textAlign = 'center';
  ctx.font = `bold 30px ${FONT}`;
  ctx.lineWidth = 5; ctx.strokeStyle = '#000';
  ctx.strokeText(fmtTime(G.t), W / 2, 42); ctx.fillStyle = '#fff'; ctx.fillText(fmtTime(G.t), W / 2, 42);
  ctx.font = `13px ${FONT}`; ctx.lineWidth = 3;
  const rem = `夜明けまで ${fmtTime(G.modeLen - G.t)}`;
  ctx.strokeText(rem, W / 2, 66); ctx.fillStyle = '#ffd98a'; ctx.fillText(rem, W / 2, 66);

  // 撃破数
  ctx.textAlign = 'right'; ctx.font = `bold 16px ${FONT}`;
  const kt = `撃破 ${G.stats.kills}`;
  ctx.strokeText(kt, W - 12, 36); ctx.fillStyle = '#fff'; ctx.fillText(kt, W - 12, 36);
  ctx.font = `12px ${FONT}`;
  const ft = `🍙${G.stats.food[1]} 🍜${G.stats.food[2]} 🍚${G.stats.food[3]}`;
  ctx.strokeText(ft, W - 12, 56); ctx.fillStyle = '#ddd'; ctx.fillText(ft, W - 12, 56);

  // スキルアイコン
  const drawSlots = (items, y) => {
    items.forEach((it, i) => {
      const x = 10 + i * 34;
      ctx.fillStyle = it.max ? '#3a2f08cc' : '#0b0d1acc'; ctx.fillRect(x, y, 30, 30);
      ctx.strokeStyle = it.max ? '#ffd23f' : '#3cf2ff88'; ctx.lineWidth = 1.5; ctx.strokeRect(x + 0.5, y + 0.5, 29, 29);
      ctx.font = `18px ${EMOJI_FONT}`; ctx.textAlign = 'center'; ctx.fillStyle = '#fff';
      ctx.fillText(it.icon, x + 15, y + 15);
      ctx.font = `bold 10px ${FONT}`; ctx.textAlign = 'right';
      ctx.lineWidth = 3; ctx.strokeStyle = '#000';
      const lt = it.max ? '★' : String(it.lvl);
      ctx.strokeText(lt, x + 29, y + 25); ctx.fillStyle = it.max ? '#ffd23f' : '#fff'; ctx.fillText(lt, x + 29, y + 25);
    });
  };
  drawSlots(G.weapons.map(w => ({ icon: WEAPONS[w.id].icon, lvl: w.lvl, max: w.lvl >= WEAPONS[w.id].max })), 24);
  drawSlots(Object.keys(G.passives).map(id => ({ icon: PASSIVES[id].icon, lvl: G.passives[id], max: G.passives[id] >= PASSIVES[id].max })), 58);

  // ボスHP
  const b = G.boss;
  if (b && !b.dead) {
    const bw = Math.min(520, W - 40), bx = (W - bw) / 2, by = 84;
    ctx.fillStyle = '#000c'; ctx.fillRect(bx - 2, by - 2, bw + 4, 16);
    ctx.fillStyle = '#4a0d18'; ctx.fillRect(bx, by, bw, 12);
    ctx.fillStyle = '#ff3d5a'; ctx.fillRect(bx, by, bw * clamp(b.hp / b.maxHp, 0, 1), 12);
    ctx.font = `bold 13px ${FONT}`; ctx.textAlign = 'center'; ctx.lineWidth = 3; ctx.strokeStyle = '#000';
    const bn = '👑 ' + ETYPES[b.type].name;
    ctx.strokeText(bn, W / 2, by + 24); ctx.fillStyle = '#ffd0d8'; ctx.fillText(bn, W / 2, by + 24);
  }

  // バナー
  if (G.banner) {
    const bn = G.banner;
    const a = Math.min(1, (bn.max - bn.t) * 4, bn.t * 2);
    const slide = (1 - Math.min(1, (bn.max - bn.t) * 5)) * 40;
    ctx.globalAlpha = a;
    const y = H * 0.26;
    ctx.fillStyle = 'rgba(0,0,0,0.45)'; ctx.fillRect(0, y - 34, W, bn.sub ? 76 : 56);
    ctx.textAlign = 'center';
    ctx.font = `bold ${Math.min(40, W / 14)}px ${FONT}`;
    ctx.lineWidth = 6; ctx.strokeStyle = '#000';
    const tx = W / 2 + slide;
    let col = bn.color;
    if (bn.text === 'WARNING!!' && Math.floor(G.t * 6) % 2) col = '#ffffff';
    ctx.strokeText(bn.text, tx, y - 6); ctx.fillStyle = col; ctx.fillText(bn.text, tx, y - 6);
    if (bn.sub) {
      ctx.font = `16px ${FONT}`; ctx.lineWidth = 4;
      ctx.strokeText(bn.sub, tx, y + 26); ctx.fillStyle = '#eee'; ctx.fillText(bn.sub, tx, y + 26);
    }
    ctx.globalAlpha = 1;
  }

  // 被ダメ・瀕死・フラッシュ
  const hpR = p.hp / p.maxHp;
  const red = Math.max(G.hurt * 0.5, hpR < 0.3 && G.state === 'play' ? (0.18 + 0.12 * Math.sin(G.t * 6)) : 0);
  if (red > 0) {
    const rg = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.3, W / 2, H / 2, Math.max(W, H) * 0.7);
    rg.addColorStop(0, 'rgba(255,0,0,0)'); rg.addColorStop(1, `rgba(255,0,30,${red})`);
    ctx.fillStyle = rg; ctx.fillRect(0, 0, W, H);
  }
  if (G.flash > 0) { ctx.fillStyle = `rgba(255,255,240,${G.flash * 0.7})`; ctx.fillRect(0, 0, W, H); }

  // バーチャルスティック
  if (stick.active && G.state === 'play') {
    const dx = stick.x - stick.ox, dy = stick.y - stick.oy, d = Math.hypot(dx, dy), k = d > 50 ? 50 / d : 1;
    ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(stick.ox, stick.oy, 50, 0, TAU); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.beginPath(); ctx.arc(stick.ox + dx * k, stick.oy + dy * k, 20, 0, TAU); ctx.fill();
  }
  // 操作ヒント
  if (G.state === 'play') {
    ctx.font = `11px ${FONT}`; ctx.textAlign = 'left'; ctx.fillStyle = 'rgba(255,255,255,0.45)';
    ctx.fillText('P/Esc：ポーズ　M：ミュート', 10, H - 12);
  }
}

/* =========================================================
   メインループ
   ========================================================= */
let lastT = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  let dt = (now - lastT) / 1000;
  lastT = now;
  if (dt > 0.05) dt = 0.05;
  if (dt < 0) dt = 0;
  try {
    stepState(dt);
    render();
  } catch (err) {
    console.error(err);
  }
}
function stepState(dt) {
  switch (G.state) {
    case 'title': G.titleT += dt; break;
    case 'play': update(dt); break;
    case 'dying': case 'clearing': {
      const k = G.state === 'dying' ? 0.35 : 1;
      updateFx(dt * k); updateTexts(dt * k); updateParts(dt * k);
      if (G.state === 'clearing') { updatePlayer(dt); updatePickups(dt); }
      G.fx = G.fx.filter(f => f.life > 0);
      G.pickups = G.pickups.filter(q => !q.dead);
      G.enemies = G.enemies.filter(e => !e.dead);
      tickCommon(dt);
      G.endT -= dt;
      if (G.endT <= 0) showResult(G.state === 'clearing');
      break;
    }
  }
}

/* =========================================================
   UIボタン
   ========================================================= */
function bindBtn(id, fn) {
  const el = $(id);
  el.addEventListener('mousedown', e => e.preventDefault()); // フォーカスを奪わない
  el.addEventListener('click', e => { e.preventDefault(); fn(); });
}
document.querySelectorAll('[data-mode]').forEach(b => {
  b.addEventListener('mousedown', e => e.preventDefault());
  b.addEventListener('click', () => startGame(parseInt(b.dataset.mode, 10)));
});
bindBtn('btn-reroll', reroll);
bindBtn('btn-skip', () => skipLevel());
bindBtn('btn-resume', resumeGame);
bindBtn('btn-quit', toTitle);
bindBtn('btn-retry', retry);
bindBtn('btn-title', toTitle);
bindBtn('btn-mute', () => { Sound.init(); const m = Sound.toggleMute(); $('btn-mute').textContent = m ? '🔇 サウンドOFF' : '🔊 サウンドON'; });
$('btn-mute').textContent = Sound.isMuted() ? '🔇 サウンドOFF' : '🔊 サウンドON';

// タイトルにドット絵を並べる
$('title-sprites').innerHTML = ['penguin', 'player_pose', 'monkey'].map(n => `<img src="${SPR.url(n)}" class="${n === 'player_pose' ? 'hero' : ''}" alt="">`).join('')
  + '<div class="foods">' + [1, 2, 3].map(r => `<span><img src="${SPR.url(FOOD[r].spr)}" alt="">${FOOD[r].name}<small>EXP ${FOOD[r].xp}</small></span>`).join('') + '</div>';
updateBest();

/* ---------- テスト用フック ---------- */
if (/[?&]auto\b/.test(location.search)) G.auto = true;
window.__dbg = {
  G,
  sim(sec) {
    const n = Math.round(sec * 60);
    for (let i = 0; i < n; i++) {
      if (G.state === 'levelup') { chooseOption(0, true); continue; }
      if (G.state === 'play') update(1 / 60);
      else if (G.state === 'dying' || G.state === 'clearing') stepState(1 / 60);
      else break;
    }
    return { state: G.state, t: +G.t.toFixed(1), lvl: G.player.level, hp: Math.round(G.player.hp), enemies: G.enemies.length, kills: G.stats.kills, weapons: G.weapons.map(w => w.id + w.lvl).join(',') };
  },
  start: len => startGame(len || 600),
  choose: i => chooseOption(i, true),
};

requestAnimationFrame(frame);
