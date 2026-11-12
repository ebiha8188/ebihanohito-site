// えびは LIVE HOUSE — トップページの3D模型
// 受付（プロフィール）／バーカン（作品一覧・水槽からえびダイブへ）／DJブース（ロビーの左の壁ぞい、チケットなしで入れる）／ステージとフロア（おすすめの曲）
import * as THREE from '../vendor/three.module.min.js';

const FONT_DISPLAY = '"Dela Gothic One", "Hiragino Sans", "Yu Gothic", sans-serif';
const FONT_BODY = '"Zen Maru Gothic", "Hiragino Maru Gothic ProN", "Yu Gothic", sans-serif';
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
// 照明の演出（色の変化・ライトの首振り・ミラーボールの光・ネオンのまたたき）。false で全部止まる
const FX = { light: true };

// 軽量化：光の計算が安い Lambert に統一し、同じ見た目のマテリアルは1つを使い回す
const matCache = new Map();
function M(o = {}) {
  const { roughness, metalness, unique, ...opts } = o;
  void roughness; void metalness;
  const key = unique ? null : JSON.stringify(opts, (k, v) => (v && v.isTexture ? v.uuid : v));
  if (key && matCache.has(key)) return matCache.get(key);
  const m = new THREE.MeshLambertMaterial(opts);
  if (key) matCache.set(key, m);
  return m;
}

// 動かない部品を、マテリアルごとに1つのメッシュへまとめる（描画命令を減らす）
function bake(node) {
  for (const c of [...node.children]) if (!c.isMesh && c.children.length) bake(c);
  const groups = new Map();
  for (const c of node.children) {
    if (!c.isMesh || c.userData.keep || c.children.length || c.material.transparent) continue;
    if (!groups.has(c.material)) groups.set(c.material, []);
    groups.get(c.material).push(c);
  }
  for (const [material, list] of groups) {
    if (list.length < 2) continue;
    const parts = list.map(m => {
      m.updateMatrix();
      const g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
      g.applyMatrix4(m.matrix);
      return g;
    });
    const merged = new THREE.BufferGeometry();
    for (const n of ['position', 'normal', 'uv']) {
      if (!parts.every(g => g.attributes[n])) continue;
      const size = parts[0].attributes[n].itemSize;
      const arr = new Float32Array(parts.reduce((a, g) => a + g.attributes[n].array.length, 0));
      let off = 0;
      for (const g of parts) { arr.set(g.attributes[n].array, off); off += g.attributes[n].array.length; }
      merged.setAttribute(n, new THREE.BufferAttribute(arr, size));
    }
    node.add(new THREE.Mesh(merged, material));
    for (const m of list) { node.remove(m); m.geometry.dispose(); }
    parts.forEach(g => g.dispose());
  }
}

// ---------- 視点 ----------
// pos はカメラ位置、target は見る先。縦長画面では自動で引きの位置になる
const VIEWS = {
  overview:  { pos: [12.5, 14, 19],   target: [0, 0.4, -1] },
  reception: { pos: [3.4, 2.3, 12.2], target: [3.4, 1.55, 4.4] },
  bar:       { pos: [0.2, 2.9, 5.6],  target: [-6.0, 1.3, 0.2], narrow: { pos: [-0.8, 3.4, 4.8], target: [-6.2, 1.2, 0.7] } },
  stage:     { pos: [0, 3.7, 3.4],    target: [0, 1.7, -7.0], narrow: { pos: [0, 4.4, 2.4], target: [0, 1.6, -7.2] } },
  dj:        { pos: [-1.6, 2.9, 5.4], target: [-7.0, 1.4, 4.75], maxMul: 1.4 },
};
// narrow：縦長の画面用。ふつうは被写体から離れて画角を稼ぐが、バーカンとステージでは
// 離れると受付裏の仕切りがカメラの前に入るので、仕切りより内側の決め打ちの位置から見る
const AREA_OF_HASH = { '': 'reception', '#reception': 'reception', '#bar': 'bar', '#works': 'bar', '#stage': 'stage', '#floor': 'stage', '#dj': 'dj', '#overview': 'overview' };
const HASH_OF_AREA = { reception: '#reception', bar: '#bar', stage: '#stage', dj: '#dj', overview: '#overview' };

export async function start() {
  const canvas = document.getElementById('scene');
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  } catch (e) {
    throw new Error('webgl');
  }
  // 解像度は控えめに。重いと分かったら frame() の中でさらに下げる
  let dpr = Math.min(devicePixelRatio || 1, 2);
  renderer.setPixelRatio(dpr);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.1;
  // 影は動かない模型の分を1回だけ焼く（毎フレームは描かない）。ゲートが開いたときなどに world.shadowDirty で焼き直す
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false;

  // 看板の日本語がフォールバック書体にならないよう、使う字を先に読み込む
  try {
    await Promise.race([
      Promise.all([
        document.fonts.load(`80px ${FONT_DISPLAY}`, 'えびはLIVEHOUSEBARMENU受付RECEPTIONCOMINGSOONダイブ食堂作品一覧DJ今後なにかが始まりますおたのしみに水槽→STAGEFLOOR0123456789DRINKTICKETFREEGALLERYEBI'),
        document.fonts.load(`700 40px ${FONT_BODY}`, 'えびダイブ食堂作品一覧水槽をのぞくとゲームの世界へ本日のおすすめランキング料理ドリンクビールレモンサワー受付はこちら'),
      ]),
      new Promise(r => setTimeout(r, 2500)),
    ]);
  } catch (e) { /* 読めなくても描画は続ける */ }

  const scene = new THREE.Scene();
  scene.background = backdropTex();
  scene.fog = new THREE.Fog('#05090d', 34, 80);

  const camera = new THREE.PerspectiveCamera(50, 1, 0.2, 120);

  const world = new World(scene);
  const loader = new THREE.TextureLoader();
  world.build(loader);
  // ステージのスクリーンには、パネルの先頭の曲を映す（再生リストが読めて入れ替わったら映し直す）
  const showFirstSong = () => {
    const li = document.querySelector('.song[data-yt]');
    if (li) world.setSong({
      id: li.dataset.yt,
      title: li.querySelector('.song-title').textContent.trim(),
      artist: li.querySelector('.song-artist').textContent.trim(),
      url: li.querySelector('.song-thumb').href,
    });
  };
  showFirstSong();
  addEventListener('songs:update', showFirstSong);

  // ---------- 状態 ----------
  let area = null;
  const cam = {
    pos: new THREE.Vector3(...VIEWS.overview.pos),
    target: new THREE.Vector3(...VIEWS.overview.target),
  };
  let tween = null;          // カメラ移動中の補間
  const look = { yaw: 0, pitch: 0, yawTo: 0, pitchTo: 0 }; // ドラッグで見回す量
  const offset = { x: 0, y: 0, xTo: 0, yTo: 0 };         // パネルを避ける画面ずらし
  let diving = false;
  // 入場：受付でドリンクチケットを受け取るまで、バーカンとステージには入れない。
  // ページを開きなおすたびに受付から。ただし水槽からゲームへ行って戻ってきたときだけは入場済みのまま
  const RETURN_KEY = 'ebiha-return', TICKET_KEY = 'ebiha-tickets';
  let entered = false, tickets = 0;
  try {
    entered = sessionStorage.getItem(RETURN_KEY) === '1';
    if (entered) tickets = Math.max(0, parseInt(sessionStorage.getItem(TICKET_KEY), 10) || 0);
    sessionStorage.removeItem(RETURN_KEY); sessionStorage.removeItem(TICKET_KEY);
  } catch (e) { /* 保存できなくても動く */ }
  let pending = null; // 払う前に行こうとした場所。払ったらそこへ
  const LOCKED = new Set(['bar', 'stage', 'dive']);

  const ui = {
    root: document.body,
    panels: [...document.querySelectorAll('.panel[data-area]')],
    navBtns: [...document.querySelectorAll('[data-go]')],
    markers: document.getElementById('markers'),
    loading: document.getElementById('loading'),
    dive: document.getElementById('dive'),
    hint: document.getElementById('hint'),
    pay: document.getElementById('pay'),
    speech: document.getElementById('speech'),
    toast: document.getElementById('toast'),
  };
  ui.root.dataset.entry = entered ? 'open' : 'locked';
  if (entered) world.openGate(true);
  const chipCount = document.getElementById('chip-count');
  function setTickets(n) { tickets = n; chipCount.textContent = n; slot.update(); }
  const slot = drinkSlot({ getTickets: () => tickets, setTickets: n => setTickets(n), world, toast: t => toast(t) });
  setTickets(tickets);

  // ---------- 画面サイズ ----------
  let W = 1, H = 1, distMul = 1;
  function resize() {
    W = canvas.clientWidth; H = canvas.clientHeight;
    renderer.setSize(W, H, false);
    const aspect = W / H;
    // 横の見える幅をそろえる（縦長スマホでも被写体が切れない）
    const hfov = 62 * Math.PI / 180;
    let vfov = 2 * Math.atan(Math.tan(hfov / 2) / aspect) * 180 / Math.PI;
    const maxV = 74, minV = 42;
    distMul = 1;
    if (vfov > maxV) {
      distMul = Math.tan((vfov / 2) * Math.PI / 180) / Math.tan((maxV / 2) * Math.PI / 180);
      distMul = Math.min(distMul, 1.6);
      vfov = maxV;
    }
    camera.fov = Math.max(minV, vfov);
    camera.aspect = aspect;
    updateOffsetTarget();
    camera.updateProjectionMatrix();
    if (!tween && area) { const v = viewFor(area); cam.pos.copy(v.pos); cam.target.copy(v.target); }
  }

  function isMobileLayout() { return W < 760; }
  const free = { l: 0, t: 0, r: 1, b: 1 }; // 目印を置ける画面の範囲（上のメニューとパネルを除く）
  const bgmEl = document.getElementById('bgm');
  function updateOffsetTarget() {
    const panel = ui.panels.find(p => p.dataset.area === area && !p.hidden);
    const pr = panel ? { top: panel.offsetTop, left: panel.offsetLeft, width: panel.offsetWidth, height: panel.offsetHeight } : null;
    const top = document.querySelector('.topbar').getBoundingClientRect().bottom;
    free.l = 12; free.t = top + 8; free.r = W - 12; free.b = H - 12;
    // スマホではBGMプレイヤーがメニューの下に出るので、その下から
    if (isMobileLayout() && bgmEl && !bgmEl.hidden) free.t = Math.max(free.t, bgmEl.getBoundingClientRect().bottom + 8);
    if (pr && pr.width) { if (isMobileLayout()) free.b = Math.min(free.b, pr.top - 8); else free.r = Math.min(free.r, pr.left - 8); }
    if (!pr) { offset.xTo = 0; offset.yTo = 0; return; }
    if (isMobileLayout()) { offset.xTo = 0; offset.yTo = Math.min(pr.height, H * 0.6) / 2 - (free.t - top) / 2; }
    else if (area === 'overview') { offset.xTo = 0; offset.yTo = 0; }
    else { offset.xTo = (pr.width + 24) / 2; offset.yTo = 0; }
  }

  function viewFor(name) {
    let v = VIEWS[name];
    if (v.narrow && distMul > 1.05) return { pos: new THREE.Vector3(...v.narrow.pos), target: new THREE.Vector3(...v.narrow.target) };
    const target = new THREE.Vector3(...v.target);
    const pos = new THREE.Vector3(...v.pos);
    const dir = pos.clone().sub(target);
    const mul = name === 'overview' ? Math.min(distMul * 1.05, 1.9) : Math.min(distMul, v.maxMul || 9);
    pos.copy(target).add(dir.multiplyScalar(mul));
    return { pos, target };
  }

  // ---------- 移動 ----------
  function go(name, { instant = false, push = true } = {}) {
    if (!VIEWS[name] || diving) return;
    const prev = area;
    area = name;
    ui.root.dataset.area = name;
    ui.panels.forEach(p => {
      const on = p.dataset.area === name;
      p.hidden = !on;
      if (on) { p.classList.remove('collapsed'); p.scrollTop = 0; }
    });
    ui.navBtns.forEach(b => b.setAttribute('aria-current', b.dataset.go === name ? 'page' : 'false'));
    document.title = { reception: 'えびは', bar: '作品一覧（バーカン）｜えびは', stage: 'ステージとフロア｜えびは', dj: 'DJブース｜えびは', overview: '全体｜えびは' }[name];
    if (push) {
      const hash = name === 'reception' ? location.pathname + location.search : HASH_OF_AREA[name];
      if ((location.hash || '') !== (name === 'reception' ? '' : HASH_OF_AREA[name])) history.pushState({ area: name }, '', hash);
    }
    look.yawTo = 0; look.pitchTo = 0;
    updateOffsetTarget();
    const to = viewFor(name);
    if (instant || reduceMotion) { cam.pos.copy(to.pos); cam.target.copy(to.target); tween = null; offset.x = offset.xTo; offset.y = offset.yTo; return; }
    // 遠い移動は少し上を通って模型をまたぐ
    const far = prev && prev !== name;
    tween = {
      t: 0, dur: far ? 1.7 : 1.2,
      fromPos: cam.pos.clone(), fromTarget: cam.target.clone(),
      toPos: to.pos, toTarget: to.target,
      lift: far && prev !== 'overview' && name !== 'overview' ? 2.6 : 0,
    };
  }

  function dive() {
    if (diving) return;
    try { sessionStorage.setItem(RETURN_KEY, '1'); sessionStorage.setItem(TICKET_KEY, String(tickets)); } catch (e) { /* なくても遊べる */ }
    if (reduceMotion) { location.href = 'ebi-dive/'; return; }
    diving = true;
    ui.root.classList.add('diving');
    ui.panels.forEach(p => p.hidden = true);
    offset.xTo = 0; offset.yTo = 0;
    look.yawTo = 0; look.pitchTo = 0;
    const t = world.tankFront;
    const first = { pos: new THREE.Vector3(t.x + 2.1, t.y + 0.15, t.z), target: new THREE.Vector3(t.x - 1, t.y, t.z) };
    const inside = { pos: new THREE.Vector3(t.x - 0.35, t.y, t.z), target: new THREE.Vector3(t.x - 3, t.y - 0.1, t.z) };
    tween = { t: 0, dur: 1.0, fromPos: cam.pos.clone(), fromTarget: cam.target.clone(), toPos: first.pos, toTarget: first.target, lift: 0,
      then: () => {
        tween = { t: 0, dur: 1.1, fromPos: cam.pos.clone(), fromTarget: cam.target.clone(), toPos: inside.pos, toTarget: inside.target, lift: 0, ease: 'in' };
        setTimeout(() => ui.dive.classList.add('on'), 500);
        setTimeout(() => { location.href = 'ebi-dive/'; }, 1700);
      } };
  }

  // 戻るボタンで帰ってきたとき（bfcache）に水中のままにしない
  addEventListener('pageshow', e => {
    if (e.persisted && diving) {
      diving = false;
      ui.root.classList.remove('diving');
      ui.dive.classList.remove('on');
      go('bar', { instant: true, push: false });
    }
  });

  // 利用者の操作による移動はすべてここを通す
  function nav(name, opts) {
    if (!entered && LOCKED.has(name)) { pending = name; denyEntry(); return; }
    if (name === 'dive') dive(); else go(name, opts);
  }
  let toastTimer = 0;
  function toast(text) {
    ui.toast.textContent = text;
    ui.toast.classList.add('on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => ui.toast.classList.remove('on'), 2400);
  }
  function denyEntry() {
    if (area !== 'reception') go('reception');
    say('先にドリンクチケットをどうぞ〜！');
    toast('受付でドリンクチケットを受け取ると、中に入れます');
    ui.pay.classList.remove('pulse'); void ui.pay.offsetWidth; ui.pay.classList.add('pulse');
  }
  function say(text) { ui.speech.querySelector('span').textContent = text; }
  function pay() {
    if (entered) return;
    entered = true;
    setTickets(1);
    ui.pay.disabled = true;
    say('まいど！ドリンクチケットどうぞ');
    // コインは画面の少し手前・下から投げる
    const from = new THREE.Vector3(0, -0.35, -1.0).applyQuaternion(camera.quaternion).add(camera.position);
    world.pay(from, reduceMotion, () => {
      ui.root.dataset.entry = 'open';
      say('いってらっしゃい〜！');
      toast('ドリンクチケットを受け取りました。中へどうぞ！');
      if (pending) { const to = pending; pending = null; setTimeout(() => nav(to), reduceMotion ? 0 : 500); }
    });
  }
  ui.pay.addEventListener('click', pay);
  say(entered ? 'いってらっしゃい〜！' : 'いらっしゃいませ！1ドリンク制です');

  ui.navBtns.forEach(b => b.addEventListener('click', e => {
    e.preventDefault();
    nav(b.dataset.go);
  }));
  document.querySelectorAll('.panel .fold').forEach(b => b.addEventListener('click', () => {
    const p = b.closest('.panel');
    p.classList.toggle('collapsed');
    b.setAttribute('aria-expanded', String(!p.classList.contains('collapsed')));
    requestAnimationFrame(updateOffsetTarget);
  }));
  addEventListener('popstate', () => {
    const to = AREA_OF_HASH[location.hash] || 'reception';
    if (!entered && LOCKED.has(to)) { pending = to; go('reception'); return; }
    go(to, { push: false });
  });
  addEventListener('resize', resize);
  if ('ResizeObserver' in window) {
    // パネルは中身（曲やミックスの一覧）が後から入って高さが変わるので、1枚ずつ見張る
    const ro = new ResizeObserver(() => updateOffsetTarget());
    ro.observe(document.querySelector('.panels'));
    ui.panels.forEach(p => ro.observe(p));
    if (bgmEl) ro.observe(bgmEl);
  }
  addEventListener('bgm:change', () => requestAnimationFrame(updateOffsetTarget));

  // ---------- 目印（HTMLラベル） ----------
  const markerDefs = [
    { id: 'reception', label: '受付', sub: 'プロフィール', at: [3.4, 3.5, 4.6] },
    { id: 'bar', label: 'バーカン', sub: '作品一覧', at: [-6.6, 3.55, -1.0] },
    { id: 'dive', label: '水槽をのぞく', sub: 'えびダイブ食堂へ', at: [-6.15, 2.55, 2.45], fish: true },
    { id: 'stage', label: 'ステージ', sub: 'おすすめの曲', at: [0, 4.6, -7.0] },
    { id: 'dj', label: 'DJブース', sub: 'DJ mix', at: [-7.1, 3.15, 4.75] },
  ];
  const markers = markerDefs.map(d => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'marker' + (d.fish ? ' fish' : '');
    b.innerHTML = `<span class="m-arrow" aria-hidden="true"></span><span class="m-label">${d.label}</span><span class="m-sub">${d.sub}</span>`;
    b.setAttribute('aria-label', `${d.label}（${d.sub}）へ移動`);
    b.addEventListener('click', () => nav(d.id));
    ui.markers.appendChild(b);
    return { ...d, el: b, v: new THREE.Vector3(...d.at) };
  });
  const speechAt = new THREE.Vector3();
  const bubble = { on: false, x: 0, y: 0, w: 0, h: 0, key: '' };
  function placeSpeech() {
    const on = area === 'reception' && !diving && !tween;
    ui.speech.classList.toggle('off', !on);
    bubble.on = on;
    if (!on) return;
    world.speechAnchor(speechAt).project(camera);
    bubble.x = (speechAt.x * 0.5 + 0.5) * W; bubble.y = (-speechAt.y * 0.5 + 0.5) * H;
    const key = ui.speech.textContent + W;
    if (bubble.key !== key) { bubble.key = key; bubble.w = ui.speech.offsetWidth; bubble.h = ui.speech.offsetHeight; }
    ui.speech.style.transform = `translate(${bubble.x.toFixed(1)}px, ${bubble.y.toFixed(1)}px)`;
  }
  // 札もふきだしも「下端の中央」が基準点
  const overlaps = (ax, ay, aw, ah, bx, by, bw, bh, gap) => Math.abs(ax - bx) < (aw + bw) / 2 + gap && ay > by - bh - gap && ay - ah < by + gap;
  const placed = [];
  function placeMarkers() {
    placeSpeech();
    placed.length = 0;
    for (const m of markers) {
      const show = !diving && (m.id === 'dive' ? (area === 'bar' || area === 'overview') : m.id !== area);
      m.v.set(...m.at);
      m.v.project(camera);
      const locked = !entered && LOCKED.has(m.id);
      m.el.classList.toggle('locked', locked);
      if (!show) { m.el.classList.add('off'); continue; }
      // setViewOffset のずれは projection に入っているので、そのまま画面座標になる
      const behind = m.v.z > 1;
      let x = (m.v.x * 0.5 + 0.5) * W, y = (-m.v.y * 0.5 + 0.5) * H;
      if (behind) { x = W - x; y = H - y; }
      // 目印の大きさ分を内側に。見えている範囲にあればその場所、外なら端に矢印つきで出す
      const mx = 64, my = 28;
      const L = free.l + mx, Rr = free.r - mx, T = free.t + my * 2, B = free.b - 4;
      const inside = !behind && x >= L && x <= Rr && y >= T && y <= B;
      m.el.classList.toggle('edge', !inside);
      // 札の大きさは、形が変わったときだけ測りなおす
      const key = (inside ? 'i' : 'e') + (locked ? 'l' : '') + W;
      if (m.key !== key) { m.key = key; m.w = m.el.offsetWidth; m.h = m.el.offsetHeight; }
      if (inside) { placed.push({ m, x, y }); continue; }
      if (behind) { // カメラの後ろ（ふり返った先）は、下の端に下向き矢印で
        placed.push({ m, x: Math.min(Rr, Math.max(L, x)), y: B });
        m.el.style.setProperty('--a', Math.PI / 2 + 'rad');
        continue;
      }
      const Bc = B - my; // 端の目印は中心で位置を決め、表示は下端基準なので my を足す
      const cx = (L + Rr) / 2, cy = (T + Bc) / 2;
      let dx = x - cx, dy = y - cy;
      if (Math.abs(dx) < 1e-3 && Math.abs(dy) < 1e-3) dx = 1;
      const k = Math.min(dx ? (dx > 0 ? Rr - cx : L - cx) / dx : Infinity, dy ? (dy > 0 ? Bc - cy : T - cy) / dy : Infinity);
      placed.push({ m, x: cx + dx * k, y: cy + dy * k + my }); // 端の目印は中心基準なので、下向きの補正をもどす
      m.el.style.setProperty('--a', Math.atan2(dy, dx) + 'rad');
    }
    // 重なった札は、下にあるほうをそのままにして上へ逃がす
    placed.sort((p, q) => q.y - p.y);
    for (let i = 0; i < placed.length; i++) {
      const p = placed[i], gap = 5;
      for (let j = 0; j < i; j++) {
        const q = placed[j];
        if (!q.hide && overlaps(p.x, p.y, p.m.w, p.m.h, q.x, q.y, q.m.w, q.m.h, gap)) p.y = q.y - q.m.h - gap;
      }
      // 上のメニューまで押し出された札と、受付のふきだしに重なる札は出さない（行き先は上のメニューにもある）
      p.hide = p.y - p.m.h < free.t || (bubble.on && overlaps(p.x, p.y, p.m.w, p.m.h, bubble.x, bubble.y, bubble.w, bubble.h, 2));
      p.m.el.classList.toggle('off', p.hide);
      if (p.hide) continue;
      p.m.el.style.transform = `translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px)`;
    }
  }

  // ---------- ポインター：クリックで移動／ドラッグで見回す ----------
  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  let drag = null;
  let hovered = null;
  function pick(clientX, clientY) {
    const r = canvas.getBoundingClientRect();
    ndc.set(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
    raycaster.setFromCamera(ndc, camera);
    const hits = raycaster.intersectObjects(world.hotspots, true);
    const songHit = hits.some(h => h.object.userData.go === 'song');
    if (songHit && area === 'stage' && world.songUrl) return 'song';
    if (area === 'bar' && entered && hits.some(h => h.object.userData.go === 'slot')) return 'slot';
    for (const h of hits) {
      if (h.object.userData.go === 'song' || h.object.userData.go === 'slot') continue;
      let o = h.object;
      while (o && !o.userData.go) o = o.parent;
      if (o) return o.userData.go;
    }
    return null;
  }
  canvas.addEventListener('pointerdown', e => {
    if (diving) return;
    drag = { x: e.clientX, y: e.clientY, yaw: look.yawTo, pitch: look.pitchTo, moved: false, id: e.pointerId };
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove', e => {
    if (drag && drag.id === e.pointerId) {
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      if (Math.hypot(dx, dy) > 6) drag.moved = true;
      if (drag.moved) {
        const lim = area === 'overview' ? 0.9 : 0.55;
        look.yawTo = THREE.MathUtils.clamp(drag.yaw - dx * 0.005, -lim, lim);
        look.pitchTo = THREE.MathUtils.clamp(drag.pitch + dy * 0.003, -0.22, 0.3);
        ui.hint.classList.add('done');
      }
      return;
    }
    if (e.pointerType === 'mouse') {
      const g = diving ? null : pick(e.clientX, e.clientY);
      if (g !== hovered) {
        hovered = g;
        canvas.style.cursor = g ? 'pointer' : 'grab';
        world.setHover(g);
      }
    }
  });
  const endDrag = e => {
    if (!drag || drag.id !== e.pointerId) return;
    const wasClick = !drag.moved;
    drag = null;
    if (wasClick && e.type === 'pointerup') {
      const g = pick(e.clientX, e.clientY);
      if (g === 'song') window.open(world.songUrl, '_blank', 'noopener');
      else if (g === 'slot') slot.open();
      else if (g === 'reception' && area === 'reception' && !entered) pay();
      else if (g && g !== area) nav(g);
    }
  };
  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', endDrag);
  canvas.addEventListener('pointerleave', () => { if (hovered) { hovered = null; world.setHover(null); } });
  addEventListener('keydown', e => {
    if (e.target.closest && e.target.closest('input, textarea')) return;
    if (!document.getElementById('slot').hidden) return; // スロット中は場所移動のキーを使わない
    const keys = { '1': 'reception', '2': 'bar', '3': 'stage', '4': 'dj', '0': 'overview' };
    if (keys[e.key]) nav(keys[e.key]);
  });

  // ---------- ループ ----------
  let lastT = performance.now(), time = 0;
  const dbg = { freeze: false, noOffset: false, noRender: false, fixedDpr: false, fps: 0 };
  const perf = { n: 0, sum: -1500, prev: performance.now() }; // 最初の1.5秒（読み込み直後）は数えない
  const tmpPos = new THREE.Vector3(), tmpTarget = new THREE.Vector3(), tmpDir = new THREE.Vector3();
  const ease = {
    inOut: t => t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2,
    in: t => t * t * t,
  };
  function frame() {
    const now = performance.now();
    const dt = Math.min((now - lastT) / 1000, 0.05);
    lastT = now; time += dt;

    if (tween) {
      tween.start ??= now;
      tween.t = (now - tween.start) / 1000 / tween.dur;
      const k = (ease[tween.ease] || ease.inOut)(Math.min(tween.t, 1));
      cam.pos.lerpVectors(tween.fromPos, tween.toPos, k);
      cam.pos.y += Math.sin(Math.PI * k) * tween.lift;
      cam.target.lerpVectors(tween.fromTarget, tween.toTarget, k);
      if (tween.t >= 1) { const then = tween.then; tween = null; if (then) then(); }
    }
    const s = 1 - Math.pow(0.0015, dt);
    look.yaw += (look.yawTo - look.yaw) * s;
    look.pitch += (look.pitchTo - look.pitch) * s;
    offset.x += (offset.xTo - offset.x) * s;
    offset.y += (offset.yTo - offset.y) * s;

    // 見る先を中心に、ドラッグ量だけ回り込む
    tmpDir.copy(cam.pos).sub(cam.target);
    const r = tmpDir.length();
    const yaw0 = Math.atan2(tmpDir.x, tmpDir.z);
    const pitch0 = Math.asin(THREE.MathUtils.clamp(tmpDir.y / r, -1, 1));
    const yaw = yaw0 + look.yaw;
    const pitch = THREE.MathUtils.clamp(pitch0 + look.pitch, -0.1, 1.35);
    tmpPos.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)).multiplyScalar(r).add(cam.target);
    tmpTarget.copy(cam.target);
    camera.position.copy(tmpPos);
    camera.lookAt(tmpTarget);
    if (!dbg.noOffset && (Math.abs(offset.x) > 0.5 || Math.abs(offset.y) > 0.5)) camera.setViewOffset(W, H, offset.x, offset.y, W, H);
    else camera.clearViewOffset();

    // 2秒ごとに平均フレーム時間を見て、重ければ解像度を一段下げる
    perf.n++; perf.sum += Math.min(now - perf.prev, 100); perf.prev = now;
    if (perf.sum > 2000) {
      const avg = perf.sum / perf.n;
      dbg.fps = 1000 / avg;
      if (avg > 21 && !document.hidden && !dbg.fixedDpr) {
        // まず解像度を1.0まで下げ、それでも重ければ影をやめ、最後にさらに解像度を下げる
        if (dpr > 1) { dpr = Math.max(1, dpr - 0.5); renderer.setPixelRatio(dpr); resize(); }
        else if (world.shadowsOn) world.setShadows(false);
        else if (dpr > 0.75) { dpr = 0.75; renderer.setPixelRatio(dpr); resize(); }
      }
      perf.n = 0; perf.sum = 0;
    }
    if (!dbg.freeze) world.update(time, dt);
    if (world.shadowDirty) { world.shadowDirty = false; renderer.shadowMap.needsUpdate = true; }
    if (!dbg.noRender) renderer.render(scene, camera);
    // 最初の1枚が描けてから「OPEN」の幕を上げる（描く準備のあいだ、止まった画面を見せない）
    if (!shown) { shown = true; ui.root.classList.add('ready'); ui.loading.classList.add('gone'); }
    placeMarkers();
    requestAnimationFrame(frame);
  }

  resize();
  // 最初は模型全体を見せてから、受付（またはURLの場所）へ
  let first = AREA_OF_HASH[location.hash] || 'reception';
  if (!entered && LOCKED.has(first)) { pending = first; first = 'reception'; }
  area = 'overview';
  const ov = viewFor('overview'); cam.pos.copy(ov.pos); cam.target.copy(ov.target);
  let shown = false;
  requestAnimationFrame(frame);
  if (reduceMotion) go(first, { instant: true, push: false });
  else setTimeout(() => go(first, { push: false }), 650);
  setTimeout(() => ui.hint.classList.add('done'), 9000);
  if (new URLSearchParams(location.search).has('debug')) debugPanel({ renderer, scene, world, dbg, setDpr: v => { dpr = v; renderer.setPixelRatio(v); resize(); }, getDpr: () => dpr });
}

// ---------- おまかせドリンクスロット ----------
// チケット1枚で3つのリールが回る。そろったドリンクが「出てきて」カウンターに並ぶ。
// 期待値は1枚あたり約0.96枚（少しだけ店が得）。2つそろいで+2、3つそろいで配当。お金とは無関係の架空のチケット
const DRINKS = [
  { e: '🍺', name: 'ビール', color: '#f2b233', w: 4, pay: 5 },
  { e: '🍋', name: 'レモンサワー', color: '#f4e04d', w: 4, pay: 5 },
  { e: '🥃', name: 'ハイボール', color: '#c9822b', w: 3, pay: 8 },
  { e: '🍹', name: 'トロピカル', color: '#ff7a57', w: 2, pay: 12 },
  { e: '🦐', name: 'えびカクテル', color: '#ff8fb8', w: 1, pay: 30 },
  { e: '💧', name: 'お冷や', color: '#cfefff', w: 3, pay: 0 },
];
const DRINK_W = DRINKS.reduce((a, d) => a + d.w, 0);
function drawDrink() { let r = Math.random() * DRINK_W; for (const d of DRINKS) { r -= d.w; if (r < 0) return d; } return DRINKS[0]; }

function drinkSlot({ getTickets, setTickets, world, toast }) {
  const root = document.getElementById('slot');
  const strips = [...root.querySelectorAll('.strip')];
  const msg = document.getElementById('slot-msg');
  const count = document.getElementById('slot-count');
  const spinBtn = document.getElementById('slot-spin');
  const refill = document.getElementById('slot-refill');
  const servedList = document.getElementById('slot-served');
  const CELL = 96;
  let spinning = false, lastFocus = null;
  strips.forEach(st => { st.innerHTML = `<span>${DRINKS[Math.floor(Math.random() * 5)].e}</span>`; });

  function update() {
    const n = getTickets();
    count.textContent = n;
    spinBtn.disabled = spinning || n < 1;
    refill.hidden = spinning || n > 0;
  }
  function say(text, cls = '') { msg.textContent = text; msg.className = 'slot-msg ' + cls; }
  function open() {
    lastFocus = document.activeElement;
    root.hidden = false;
    update();
    if (getTickets() < 1) say('チケットがありません。お冷やで出直しましょう。');
    spinBtn.focus();
  }
  function close() { if (spinning) return; root.hidden = true; if (lastFocus) lastFocus.focus(); }
  function serve(d) {
    servedList.querySelector('.served-none')?.remove();
    const s = document.createElement('span'); s.textContent = d.e; s.title = d.name;
    servedList.appendChild(s);
    world.serveDrink(d.color);
  }
  function spin() {
    if (spinning || getTickets() < 1) return;
    spinning = true;
    setTickets(getTickets() - 1);
    say('シャカシャカ…');
    const result = [drawDrink(), drawDrink(), drawDrink()];
    const fast = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const done = strips.map((st, i) => new Promise(res => {
      const n = fast ? 1 : 14 + i * 6;
      const cells = [st.lastElementChild.textContent];
      for (let k = 0; k < n - 1; k++) cells.push(DRINKS[Math.floor(Math.random() * DRINKS.length)].e);
      cells.push(result[i].e);
      st.style.transition = 'none';
      st.style.transform = 'translateY(0)';
      st.innerHTML = cells.map(e => `<span>${e}</span>`).join('');
      void st.offsetHeight;
      st.style.transition = fast ? 'none' : `transform ${0.9 + i * 0.45}s cubic-bezier(.15,.7,.25,1.04)`;
      st.style.transform = `translateY(${-(cells.length - 1) * CELL}px)`;
      setTimeout(res, fast ? 0 : (0.9 + i * 0.45) * 1000 + 60);
    }));
    Promise.all(done).then(() => {
      // 次の回のために、見えている1コマだけ残す
      strips.forEach(st => { st.style.transition = 'none'; st.style.transform = 'translateY(0)'; st.innerHTML = `<span>${st.lastElementChild.textContent}</span>`; });
      settle(result);
      spinning = false;
      update();
      spinBtn.focus();
    });
  }
  function settle([a, b, c]) {
    if (a === b && b === c) {
      if (a.pay === 0) { setTickets(getTickets() + 1); say('お冷や3杯…タダでもう1回どうぞ', 'win'); serve(a); return; }
      setTickets(getTickets() + a.pay);
      serve(a); serve(a); serve(a);
      if (a.e === '🦐') { say(`大当たり！えびカクテル！ チケット+${a.pay}枚`, 'big'); toast('大当たり！えびカクテル！'); }
      else say(`${a.name}がそろった！ チケット+${a.pay}枚`, 'win');
      return;
    }
    const pair = a === b ? a : b === c ? b : a === c ? a : null;
    if (pair && pair.pay > 0) { setTickets(getTickets() + 2); serve(pair); say(`${pair.name}をどうぞ。おまけでチケット+2枚`, 'win'); return; }
    if (pair) { say('お冷やです。…ハズレ'); serve(pair); return; }
    say(['ハズレ…バーテンダーが首をかしげた', 'ハズレ…氷だけ出てきた', 'ハズレ…もう一杯いく？'][Math.floor(Math.random() * 3)]);
  }
  spinBtn.addEventListener('click', spin);
  refill.addEventListener('click', () => { setTickets(getTickets() + 1); say('お冷やをどうぞ。チケットを1枚もらいました'); serve(DRINKS[5]); });
  root.querySelector('.slot-close').addEventListener('click', close);
  root.addEventListener('click', e => { if (e.target === root) close(); });
  addEventListener('keydown', e => {
    if (root.hidden) return;
    if (e.key === 'Escape') close();
  });
  document.querySelectorAll('.slot-open').forEach(b => b.addEventListener('click', open));
  return { open, update };
}

// ---------- 切り分け用パネル（?debug のときだけ） ----------
function debugPanel({ renderer, scene, world, dbg, setDpr, getDpr }) {
  const d = world.dbg, L = d.lights;
  const vis = list => on => list.forEach(o => { if (o) o.visible = on; });
  // 全マテリアルを「光の計算なし」に差し替える
  const basicCache = new Map();
  const setBasic = on => scene.traverse(o => {
    if (!o.isMesh || Array.isArray(o.material) && !on && !o.userData.orig) return;
    if (on) {
      if (o.userData.orig) return;
      o.userData.orig = o.material;
      const conv = m => {
        if (m.isMeshBasicMaterial) return m;
        if (!basicCache.has(m)) basicCache.set(m, new THREE.MeshBasicMaterial({ color: m.color, map: m.map, transparent: m.transparent, opacity: m.opacity, side: m.side }));
        return basicCache.get(m);
      };
      o.material = Array.isArray(o.material) ? o.material.map(conv) : conv(o.material);
    } else if (o.userData.orig) { o.material = o.userData.orig; delete o.userData.orig; }
  });
  const items = [
    ['light', '照明の演出（色・首振り・ミラーボール・ネオン）', true, on => { FX.light = on; }],
    ['anim', 'えび・泡などの動き', true, on => { dbg.freeze = !on; }],
    ['render', '3Dの描画（オフ＝最後の1枚で静止）', true, on => { dbg.noRender = !on; }],
    ['dots', '床の光の粒', true, vis([d.dots])],
    ['beams', 'スポットライトの光の筋', true, vis(d.beams || [])],
    ['ball', 'ミラーボール', true, vis([d.ball])],
    ['crowd', 'フロアのえびたち', true, vis(d.crowd)],
    ['particles', '模型のまわりの粒', true, vis([d.particles])],
    ['floor', '床（ホール・ロビー）', true, vis(d.floors)],
    ['stageLight', 'ステージの点光源', true, vis([L.stage])],
    ['pointLights', '受付・バー・DJの点光源', true, vis([L.recep, L.bar, L.dj])],
    ['ambient', '環境光・太陽光', true, vis([L.hemi, L.key])],
    ['lit', '光の計算（オフ＝全部単色）', true, on => setBasic(!on)],
    ['tone', 'トーンマッピング', true, on => { renderer.toneMapping = on ? THREE.ACESFilmicToneMapping : THREE.NoToneMapping; scene.traverse(o => { if (o.material) [].concat(o.material).forEach(m => { m.needsUpdate = true; }); }); }],
    ['ui', 'パネル・目印・ぼかし', true, on => document.body.classList.toggle('dbg-noui', !on)],
    ['offset', 'パネル分の画面ずらし', true, on => { dbg.noOffset = !on; }],
    ['autoDpr', '解像度の自動調整（オフ＝1.0固定）', true, on => { dbg.fixedDpr = !on; if (!on) setDpr(1); }],
  ];
  const params = new URLSearchParams(location.search);
  const off = new Set((params.get('off') || '').split(',').filter(Boolean));
  const onSet = new Set((params.get('on') || '').split(',').filter(Boolean));
  const box = document.createElement('div');
  box.id = 'dbg';
  box.innerHTML = '<b>切り分け</b><div class="dbg-stat"></div>';
  const state = {};
  for (const [key, label, def, fn] of items) {
    const on = onSet.has(key) ? true : off.has(key) ? false : def;
    state[key] = on;
    const row = document.createElement('label');
    row.innerHTML = `<input type="checkbox" ${on ? 'checked' : ''}> ${label}`;
    const cb = row.querySelector('input');
    cb.addEventListener('change', () => { state[key] = cb.checked; fn(cb.checked); save(); });
    box.appendChild(row);
    if (on !== def) fn(on);
  }
  const reset = document.createElement('button');
  reset.textContent = 'すべて初期状態に';
  reset.onclick = () => { location.search = '?debug'; };
  box.appendChild(reset);
  document.body.appendChild(box);
  function save() {
    const q = new URLSearchParams('debug');
    const offs = items.filter(([k, , def]) => def && !state[k]).map(([k]) => k);
    const ons = items.filter(([k, , def]) => !def && state[k]).map(([k]) => k);
    let str = '?debug';
    if (offs.length) str += '&off=' + offs.join(',');
    if (ons.length) str += '&on=' + ons.join(',');
    void q;
    history.replaceState(history.state, '', str + location.hash);
  }
  const stat = box.querySelector('.dbg-stat');
  setInterval(() => {
    stat.textContent = `fps ${dbg.fps.toFixed(0)} ・ 解像度 ${getDpr()} ・ 描画命令 ${renderer.info.render.calls}`;
  }, 500);
}

// =====================================================================
// 模型づくり
// =====================================================================
class World {
  constructor(scene) {
    this.scene = scene;
    this.hotspots = [];
    this.anim = [];       // 毎フレーム呼ぶ関数
    this.hoverables = {}; // go名 → 光らせるマテリアル
    this.dbg = { crowd: [], floors: [] }; // デバッグ用の参照
    this.tankFront = new THREE.Vector3(-5.78, 1.5, 2.45);
  }

  mat(color, opts = {}) { return M({ color, ...opts }); }
  box(w, h, d, m, x, y, z, parent = this.scene) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
    mesh.position.set(x, y, z);
    parent.add(mesh);
    return mesh;
  }
  cyl(rt, rb, h, m, x, y, z, parent = this.scene, seg = 12) {
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), m);
    mesh.position.set(x, y, z);
    parent.add(mesh);
    return mesh;
  }

  build(loader) {
    this.lights();
    this.shell();
    this.reception(loader);
    this.bar(loader);
    this.aquarium();
    this.djBooth();
    this.stage();
    this.floorCrowd();
    this.seaParticles();
    this.finishContacts();
    bake(this.scene);
    this.setShadows(true);
  }

  // 光を受ける不透明な部品は、影を落とし影を受ける。光らせているだけの板・半透明は対象外
  setShadows(on) {
    this.shadowsOn = on;
    this.keyLight.castShadow = on;
    this.scene.traverse(o => {
      if (!o.isMesh) return;
      const mats = [].concat(o.material);
      const lit = mats.every(m => m.isMeshLambertMaterial && !m.transparent);
      o.castShadow = on && lit && !o.userData.noCast;
      o.receiveShadow = on && lit;
      mats.forEach(m => { m.needsUpdate = true; });
    });
    this.shadowDirty = true;
  }

  update(time, dt) { for (const f of this.anim) f(time, dt); }

  setHover(name) {
    for (const [k, list] of Object.entries(this.hoverables)) {
      for (const m of list) m.emissiveIntensity = (k === name ? m.userData.hoverOn : m.userData.hoverOff);
    }
  }
  addHover(name, material, off, on) {
    material.userData.hoverOff = off; material.userData.hoverOn = on;
    (this.hoverables[name] ||= []).push(material);
  }
  // クリック判定は見えない箱で（まとめた後のメッシュに左右されず、判定も軽い）
  hotspot(name, [w, h, d, x, y, z]) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial());
    m.visible = false; m.position.set(x, y, z);
    m.userData.go = name; m.userData.keep = true;
    this.scene.add(m); this.hotspots.push(m);
  }

  // ---------- 光 ----------
  lights() {
    const s = this.scene;
    const hemi = new THREE.HemisphereLight('#9fb4d8', '#20141c', 0.42);
    s.add(hemi);
    // 模型を上から照らす主光源。壁のない右手前から当てるので、影は左奥へのびる。これだけが影を落とす
    const key = new THREE.DirectionalLight('#e6e9ff', 1.7);
    key.position.set(13, 15, 5.5);
    key.target.position.set(0, 0, -1);
    s.add(key, key.target);
    key.shadow.mapSize.set(2048, 2048);
    const c = key.shadow.camera;
    c.left = -12; c.right = 12; c.top = 13; c.bottom = -13; c.near = 4; c.far = 44;
    key.shadow.bias = -0.0006; key.shadow.normalBias = 0.035; key.shadow.radius = 3;
    this.keyLight = key;
    // 奥左からの弱い返し（壁ぎわが黒くつぶれないように）
    const fill = new THREE.DirectionalLight('#5f6fb0', 0.35);
    fill.position.set(-6, 7, -4); s.add(fill);
    const recep = new THREE.PointLight('#ffd9a8', 12, 9, 1.6); recep.position.set(3.2, 3.2, 6.6); s.add(recep);
    const bar = new THREE.PointLight('#ffb36b', 18, 9.5, 1.6); bar.position.set(-5.4, 3.0, -0.8); s.add(bar);
    const dj = new THREE.PointLight('#d9c2ff', 7, 4.5, 1.6); dj.position.set(-5.9, 2.6, 4.75); s.add(dj);
    // ステージは1灯で色を回す
    const stage = new THREE.PointLight('#ff5fa8', 30, 14, 1.4); stage.position.set(0, 3.6, -5.4); s.add(stage);
    const pink = new THREE.Color('#ff5fa8'), blue = new THREE.Color('#5f8bff');
    this.anim.push(t => FX.light && (() => { stage.color.lerpColors(pink, blue, Math.sin(t * 0.9) * 0.5 + 0.5); })());
    stage.color.lerpColors(pink, blue, 0.5);
    this.dbg.lights = { hemi, key, fill, recep, bar, dj, stage };
  }

  // 床に落ちるぼんやりした影（点光源は影を落とさないので、家具やえびの足もとに置く）。
  // 置く場所だけ覚えておき、最後に1枚のメッシュにまとめる
  contact(x, z, w, d) { (this.contacts ||= []).push([x, z, w, d]); }
  finishContacts() {
    const pos = [], uv = [], y = 0.03;
    for (const [x, z, w, d] of this.contacts || []) {
      const x0 = x - w / 2, x1 = x + w / 2, z0 = z - d / 2, z1 = z + d / 2;
      pos.push(x0, y, z0, x0, y, z1, x1, y, z1, x0, y, z0, x1, y, z1, x1, y, z0);
      uv.push(0, 0, 0, 1, 1, 1, 0, 0, 1, 1, 1, 0);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    const m = new THREE.Mesh(geo, contactMat(0.55));
    m.renderOrder = 1; m.userData.keep = true;
    this.scene.add(m);
  }

  // ---------- 台座・床・壁 ----------
  shell() {
    const s = this.scene;
    // 模型の台座（木）
    const wood = this.mat('#5a3b28', { roughness: 0.7 });
    this.box(18.6, 0.7, 19.6, wood, 0, -0.65, -0.6);
    const trim = this.mat('#c99a5b', { roughness: 0.5, metalness: 0.2 });
    // 床のすぐ下に別の面があると、スマホなど奥行きの精度が低い端末で床がちらつく。
    // 台座は床の30cm下まで下げ、床は厚みのある板にする
    this.box(18.8, 0.08, 19.8, trim, 0, -0.36, -0.6);
    // 台座の名札
    const plate = textPlane(['えびは LIVE HOUSE'], { w: 1024, h: 160, bg: '#c99a5b', color: '#3a2414', font: `64px ${FONT_DISPLAY}`, pad: 0 }, 3.6, 0.56);
    plate.position.set(4.2, -0.65, 9.21);
    s.add(plate);

    // ホールの床（コンクリート）と、ロビーの市松
    // ホールは塗り床。むらと細かい傷を入れて、のっぺりさせない
    const hallTex = canvasTex(512, 512, (g, w, h) => {
      g.fillStyle = '#8a8a94'; g.fillRect(0, 0, w, h);
      const rnd = seeded(7);
      for (let i = 0; i < 90; i++) {
        const x = rnd() * w, y = rnd() * h, r = 30 + rnd() * 90;
        const gr = g.createRadialGradient(x, y, 0, x, y, r);
        gr.addColorStop(0, rnd() > 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.07)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2);
      }
      for (let i = 0; i < 2600; i++) { g.fillStyle = rnd() > 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.08)'; g.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 2, 1 + rnd() * 2); }
    });
    hallTex.wrapS = hallTex.wrapT = THREE.RepeatWrapping; hallTex.repeat.set(4, 3);
    const hall = this.box(16, 0.32, 12.2, this.mat('#6b6b7c', { map: hallTex }), 0, -0.14, -2.9);
    hall.userData.keep = true; this.dbg.floors.push(hall);
    // ロビーは市松のタイル。1枚ごとに少し色をずらし、目地を入れる
    const checker = canvasTex(1024, 1024, (g, w, h) => {
      const n = 8, t = w / n, rnd = seeded(3);
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
        const light = (i + j) % 2, v = Math.round((rnd() - 0.5) * 12);
        const c = light ? [222 + v, 212 + v, 194 + v] : [44 + v / 2, 40 + v / 2, 42 + v / 2];
        g.fillStyle = `rgb(${c.join(',')})`; g.fillRect(i * t, j * t, t, t);
        const gr = g.createLinearGradient(i * t, j * t, i * t + t, j * t + t);
        gr.addColorStop(0, 'rgba(255,255,255,0.06)'); gr.addColorStop(1, 'rgba(0,0,0,0.08)');
        g.fillStyle = gr; g.fillRect(i * t, j * t, t, t);
      }
      g.fillStyle = 'rgba(20,18,18,0.55)';
      for (let i = 0; i <= n; i++) { g.fillRect(i * t - 2, 0, 4, h); g.fillRect(0, i * t - 2, w, 4); }
    });
    checker.wrapS = checker.wrapT = THREE.RepeatWrapping; checker.repeat.set(4, 1.5); checker.anisotropy = 8;
    const lobby = new THREE.Mesh(new THREE.BoxGeometry(16, 0.32, 5.55), this.mat('#ffffff', { map: checker }));
    lobby.position.set(0, -0.14, 5.975);
    lobby.userData.keep = true; this.dbg.floors.push(lobby);
    s.add(lobby);

    // 壁：奥と左だけ高く、手前と右は低い縁（ドールハウスの切り口）
    // 壁は上へいくほど暗く、足もとに巾木
    const wallTex = canvasTex(64, 512, (g, w, h) => {
      const gr = g.createLinearGradient(0, 0, 0, h);
      gr.addColorStop(0, '#6f7488'); gr.addColorStop(0.55, '#a9aec2'); gr.addColorStop(1, '#c4c8d8');
      g.fillStyle = gr; g.fillRect(0, 0, w, h);
      g.fillStyle = '#3c3f4c'; g.fillRect(0, h - 22, w, 22);
    });
    const wallM = this.mat('#3a3c4c', { map: wallTex });
    this.box(16.2, 3.8, 0.25, wallM, 0, 1.9, -9.0);
    this.box(0.25, 3.8, 17.8, wallM, -8.0, 1.9, -0.25);
    const rim = this.mat('#262a3a');
    this.box(0.25, 0.67, 17.8, rim, 8.0, 0.015, -0.25);
    this.box(16.2, 0.67, 0.25, rim, 0, 0.015, 8.6);
    // 壁の切り口（白い断面）
    const cut = this.mat('#efe9dd');
    this.box(16.2, 0.04, 0.27, cut, 0, 3.8, -9.0);
    this.box(0.27, 0.04, 17.8, cut, -8.0, 3.8, -0.25);

    // ロビーとホールの仕切り（受付の背中側）
    const part = this.mat('#363d52', { map: wallTex });
    this.box(6.6, 3.2, 0.25, part, 4.7, 1.6, 3.2);
    this.box(6.6, 0.04, 0.27, cut, 4.7, 3.2, 3.2);
    this.box(6.6, 0.16, 0.3, this.mat('#c99a5b', { metalness: 0.3, roughness: 0.4 }), 3.5, 0.08, 3.36);

    // 奥の壁のポスター
    const posters = [['#ff7a57', 'えびダイブ\n食堂'], ['#c6ef6e', 'NEXT\nLIVE\n???'], ['#7ef0ff', 'SHRIMP\nNIGHT']];
    posters.forEach(([c, t], i) => {
      const p = textPlane(t.split('\n'), { w: 256, h: 360, bg: c, color: '#14121a', font: `54px ${FONT_DISPLAY}`, line: 70 }, 0.7, 0.98);
      p.rotation.y = Math.PI / 2; p.position.set(-7.86, 1.9, -8.3 + i * 0.85);
      this.scene.add(p);
    });
  }

  // ---------- 受付 ----------
  reception(loader) {
    const g = new THREE.Group();
    g.position.set(3.2, 0, 5.4);
    this.scene.add(g);
    // カウンター
    const front = this.mat('#8a3528', { map: plankTex(14), emissive: '#ff7a57', emissiveIntensity: 0, unique: true });
    this.box(3.6, 1.05, 0.7, front, 0, 0.525, 0, g);
    const top = this.mat('#d8c39c', { roughness: 0.35 });
    this.box(3.8, 0.08, 0.86, top, 0, 1.09, 0, g);
    // 足もとの蹴込みと、正面の「受付」札
    this.box(3.62, 0.14, 0.72, this.mat('#2a1411'), 0, 0.07, 0, g);
    this.box(3.62, 0.03, 0.72, this.mat('#c99a5b'), 0, 0.99, 0, g);
    const signTex = canvasTex(512, 220, (c, w, h) => {
      c.fillStyle = '#efe6d2'; c.fillRect(0, 0, w, h);
      c.strokeStyle = '#7a2f24'; c.lineWidth = 5; c.strokeRect(13, 13, w - 26, h - 26);
      c.fillStyle = '#7a2f24'; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.font = `92px ${FONT_DISPLAY}`; c.fillText('受付', w / 2, 94);
      c.font = `26px ${FONT_DISPLAY}`; c.fillText('R E C E P T I O N', w / 2, 172);
    });
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.47), M({ map: signTex, emissive: '#ffffff', emissiveMap: signTex, emissiveIntensity: 0.12 }));
    sign.position.set(0, 0.57, 0.353); g.add(sign);
    this.contact(3.2, 5.4, 4.4, 1.5);
    // カウンター正面の「受付」
    // 卓上：ベル、チケット立て、フライヤー
    const bell = this.mat('#e6c36a', { metalness: 0.9, roughness: 0.25 });
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.1, 12, 7, 0, Math.PI * 2, 0, Math.PI / 2), bell);
    b.position.set(-1.25, 1.13, 0.1); g.add(b);
    this.cyl(0.015, 0.015, 0.05, bell, -1.25, 1.25, 0.1, g, 8);
    for (let i = 0; i < 5; i++) {
      const f = this.box(0.26, 0.012, 0.36, this.mat(['#ff7a57', '#c6ef6e', '#7ef0ff', '#ffd36b', '#f5f1e8'][i]), 0.9 + i * 0.05, 1.14 + i * 0.012, 0.05, g);
      f.rotation.y = (i - 2) * 0.14;
    }
    const stand = this.box(0.5, 0.36, 0.04, this.mat('#1d1a20'), 0.1, 1.31, -0.15, g);
    stand.rotation.x = -0.25;
    // お金を置くトレイ
    this.cyl(0.15, 0.12, 0.025, this.mat('#2a2a30'), 0.62, 1.145, 0.2, g, 18);
    // 料金は「えびマーク」の架空の単位で（本物のお金っぽく見せない）
    const ticketTex = canvasTex(512, 360, (c, w, h) => {
      c.fillStyle = '#f5f1e8'; c.fillRect(0, 0, w, h);
      c.fillStyle = '#7a2f24'; c.textBaseline = 'middle';
      // 上下左右に余白をとって、2行とも中央にそろえる
      c.textAlign = 'center'; c.font = `68px ${FONT_DISPLAY}`; c.fillText('1 DRINK', w / 2, 122);
      c.font = `78px ${FONT_DISPLAY}`;
      const mw = 27 * 3, gap = 14, tw = c.measureText('700').width, x0 = (w - (mw + gap + tw)) / 2;
      c.save(); c.translate(x0, 214); c.scale(3, 3); drawShrimpMark(c, '#e2502c'); c.restore();
      c.textAlign = 'left'; c.fillText('700', x0 + mw + gap, 248);
    });
    const ticket = new THREE.Mesh(new THREE.PlaneGeometry(0.44, 0.31), M({ map: ticketTex, emissive: '#ffffff', emissiveMap: ticketTex, emissiveIntensity: 0.18 }));
    ticket.position.set(0.1, 1.32, -0.12); ticket.rotation.x = -0.25;
    g.add(ticket);

    // 受付のえび（えびは：緑のえび＋真珠のネックレス）
    const ebiha = makeShrimp({ body: '#5fbf6a', belly: '#bde8a6', pearls: true, glam: true });
    ebiha.position.set(-0.8, 0.35, -0.9);
    ebiha.scale.setScalar(1.05);
    g.add(ebiha);
    this.ebiha = ebiha;
    this.anim.push(t => {
      // 払ってもらったら、ぴょんと跳ねる
      let hop = 0;
      if (this.hopAt != null) { const k = (t - this.hopAt) / 0.7; if (k >= 0 && k <= 1) hop = Math.sin(Math.PI * k) * 0.4; }
      ebiha.position.y = 0.35 + Math.sin(t * 2) * 0.03 + hop;
      ebiha.rotation.y = Math.sin(t * 0.7) * 0.18;
      ebiha.userData.wave(t);
    });

    // 背中の仕切りに、ネオンの「えびは」
    const neon = neonPlane('えびは', '#ff8fb8', 2.6, 0.95, 150);
    neon.position.set(4.3, 2.45, 3.34);
    this.scene.add(neon);
    const sub = neonPlane('LIVE HOUSE', '#7ef0ff', 2.2, 0.4);
    sub.position.set(4.3, 1.75, 3.34);
    this.scene.add(sub);
    neon.material.opacity = 0.9;
    this.anim.push(t => FX.light && (() => { neon.material.opacity = 0.88 + Math.sin(t * 9) * 0.04 + (Math.sin(t * 0.9) > 0.97 ? -0.4 : 0); })());

    // 仕切りのポスター（えびダイブ食堂のサムネ）
    loader.load('og-image.png', tex => { // サイトのサムネイルと同じ絵
      tex.colorSpace = THREE.SRGBColorSpace;
      const p = new THREE.Mesh(new THREE.PlaneGeometry(2.0, 1.05), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }));
      p.position.set(6.75, 1.75, 3.34);
      this.scene.add(p);
      const frame = this.box(2.12, 1.17, 0.04, this.mat('#c99a5b', { metalness: 0.4, roughness: 0.4 }), 6.75, 1.75, 3.31);
      void frame;
    });
    // 観葉植物
    this.plant(-7.3, 8.0);
    this.gate();
    this.coin();
    this.plant(7.4, 4.2);
    // 床のマット
    const mat = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 1.6), this.mat('#6b1f2a', { polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
    mat.rotation.x = -Math.PI / 2; mat.position.set(3.2, 0.05, 6.8);
    this.scene.add(mat);

    this.hotspot('reception', [4.2, 3.0, 2.4, 3.2, 1.5, 5.0]);
  }

  // ロビーとホールの境目のベルトパーティション。払うとベルトが巻き取られる
  gate() {
    const metal = this.mat('#b8bec6');
    const beltM = this.mat('#c0392b', { emissive: '#c0392b', emissiveIntensity: 0.25 });
    const xs = [-7.7, -5.0, -2.3, 0.4, 1.25], z = 3.75, h = 0.92;
    this.belts = [];
    xs.forEach((x, i) => {
      this.contact(x, z, 0.55, 0.55);
      this.cyl(0.035, 0.035, h, metal, x, h / 2, z, this.scene, 10);
      this.cyl(0.17, 0.19, 0.04, metal, x, 0.02, z, this.scene, 16);
      this.cyl(0.06, 0.06, 0.1, metal, x, h, z, this.scene, 12);
      if (i === xs.length - 1) return;
      const len = xs[i + 1] - x;
      const belt = new THREE.Group();
      const geo = new THREE.BoxGeometry(len, 0.06, 0.012); geo.translate(len / 2, 0, 0);
      const m = new THREE.Mesh(geo, beltM); m.userData.keep = true;
      belt.add(m);
      belt.position.set(x, h - 0.03, z);
      belt.userData.keep = true;
      this.scene.add(belt);
      this.belts.push(belt);
    });
    this.gateAt = null;
    this.anim.push(t => {
      if (this.gateAt == null) return;
      if (this.gateAt === -1) this.gateAt = t;
      const k = Math.min(1, Math.max(0, (t - this.gateAt) / 0.6));
      const e = 1 - Math.pow(1 - k, 3);
      for (const b of this.belts) { b.scale.x = Math.max(0.001, 1 - e); b.visible = k < 1; }
      this.shadowDirty = true;
      if (k >= 1) this.gateAt = null;
    });
  }
  openGate(instant) {
    if (instant) { for (const b of this.belts) b.visible = false; this.gateAt = null; this.shadowDirty = true; return; }
    this.gateAt = -1;
  }

  coin() {
    const c = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.012, 20), this.mat('#f2c14e', { emissive: '#b8860b', emissiveIntensity: 0.35 }));
    c.visible = false; c.userData.keep = true;
    this.scene.add(c);
    this.coinMesh = c;
    this.coinFly = null;
    const to = new THREE.Vector3(3.2 + 0.62, 1.175, 5.4 + 0.2);
    this.anim.push(t => {
      const f = this.coinFly;
      if (!f) return;
      if (f.t0 == null) f.t0 = t;
      const k = Math.min(1, (t - f.t0) / 0.8);
      c.position.lerpVectors(f.from, to, k);
      c.position.y += Math.sin(Math.PI * k) * 0.6;
      c.rotation.set(Math.PI / 2 * (1 - k) + k * 0, k * 12, 0);
      if (k >= 1) {
        c.rotation.set(0, 0, 0);
        this.coinFly = null;
        this.hopAt = t + 0.05;
        setTimeout(() => this.openGate(false), 450);
        setTimeout(f.done, 1100);
      }
    });
  }
  // 払うアクション：コインがトレイへ → えびはが跳ねる → ベルトが外れる
  pay(from, instant, done) {
    const c = this.coinMesh;
    c.visible = true;
    if (instant) { c.position.set(3.82, 1.175, 5.6); this.openGate(true); done(); return; }
    this.coinFly = { from: from.clone(), done };
  }
  speechAnchor(v) { return this.ebiha.getWorldPosition(v).add(new THREE.Vector3(0.15, 2.05, 0)); }

  plant(x, z) {
    const pot = this.mat('#c86f4a');
    this.contact(x, z, 1.0, 1.0);
    this.cyl(0.26, 0.2, 0.5, pot, x, 0.25, z, this.scene, 20);
    const leaf = this.mat('#2f8a52', { roughness: 0.7 });
    for (let i = 0; i < 7; i++) {
      const l = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 6), leaf);
      const a = i / 7 * Math.PI * 2;
      l.scale.set(0.45, 1.4, 0.25);
      l.position.set(x + Math.cos(a) * 0.18, 0.85 + (i % 2) * 0.12, z + Math.sin(a) * 0.18);
      l.rotation.set(Math.sin(a) * 0.5, -a, Math.cos(a) * 0.5);
      this.scene.add(l);
    }
  }

  // ---------- バーカン ----------
  bar(loader) {
    const g = new THREE.Group();
    this.scene.add(g);
    // カウンター（壁と平行、客席側が +x）
    const body = this.mat('#6a3d28', { map: plankTex(10), emissive: '#ffb36b', emissiveIntensity: 0, unique: true });
    this.box(0.62, 1.08, 5.0, body, -5.6, 0.54, -1.1, g);
    this.box(0.64, 0.12, 5.02, this.mat('#1c100c'), -5.6, 0.06, -1.1, g);
    const brass = this.mat('#d2a55c', { emissive: '#6b4a1c', emissiveIntensity: 0.25 });
    const railBar = this.cyl(0.022, 0.022, 4.7, brass, -5.2, 0.24, -1.1, g, 10);
    railBar.rotation.x = Math.PI / 2;
    [-3.2, -1.1, 1.0].forEach(z => { const st = this.cyl(0.014, 0.014, 0.1, brass, -5.25, 0.24, z, g, 6); st.rotation.z = Math.PI / 2; });
    const top = this.mat('#b07a45', { roughness: 0.3, metalness: 0.1 });
    this.box(0.86, 0.08, 5.2, top, -5.62, 1.12, -1.1, g);
    // カウンター下のライン照明
    const strip = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.03, 4.9), new THREE.MeshBasicMaterial({ color: '#ffb36b' }));
    strip.position.set(-5.27, 0.98, -1.1); g.add(strip);
    // スツール
    const seat = this.mat('#c0392b', { roughness: 0.5 });
    const leg = this.mat('#9aa3ad', { metalness: 0.8, roughness: 0.3 });
    this.contact(-5.6, -1.1, 1.5, 5.8);
    [-2.9, -1.7, -0.5, 0.7].forEach(z => {
      this.contact(-4.75, z, 0.7, 0.7);
      this.cyl(0.04, 0.04, 0.8, leg, -4.75, 0.4, z, g, 8);
      this.cyl(0.2, 0.2, 0.03, leg, -4.75, 0.02, z, g, 16);
      this.cyl(0.22, 0.2, 0.1, seat, -4.75, 0.84, z, g, 18);
    });
    // 奥の棚とボトル
    const shelfM = this.mat('#3b2418', { roughness: 0.6 });
    this.box(0.4, 2.6, 4.6, this.mat('#141019'), -7.72, 1.3, -1.0, g);
    // びんは3つの形を使い回す。色はガラスらしく落ち着かせ、ラベルを巻く
    const bottleColors = ['#2f7a45', '#a8632a', '#d8c27a', '#4f86a8', '#7a2a44', '#e6e2d6', '#4a3220'];
    const bottleGeo = [[0.06, 0.34], [0.07, 0.3], [0.05, 0.4]].map(([r, h]) => new THREE.LatheGeometry(
      [[0, 0], [r, 0], [r, h * 0.56], [r * 0.82, h * 0.68], [r * 0.38, h * 0.8], [r * 0.34, h], [0, h]].map(q => new THREE.Vector2(...q)), 14));
    const labelM = this.mat('#efe7d4');
    [1.35, 1.95, 2.55].forEach((y, row) => {
      this.box(0.46, 0.05, 4.6, shelfM, -7.6, y - 0.03, -1.0, g);
      for (let i = 0; i < 11; i++) {
        const c = bottleColors[(i * 3 + row * 2) % bottleColors.length];
        const m = M({ color: c, emissive: c, emissiveIntensity: 0.14 });
        const k = (i + row) % 3, r = [0.06, 0.07, 0.05][k], h = [0.34, 0.3, 0.4][k];
        const z = -3.1 + i * 0.42;
        const bt = new THREE.Mesh(bottleGeo[k], m);
        bt.position.set(-7.6, y, z); g.add(bt);
        if ((i + row * 2) % 4) this.cyl(r + 0.003, r + 0.003, h * 0.24, labelM, -7.6, y + h * 0.3, z, g, 14);
      }
    });
    // バックバーの間接照明
    const glow = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 2.4), new THREE.MeshBasicMaterial({ map: glowTex('#ff9d4d'), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.55 }));
    glow.rotation.y = Math.PI / 2; glow.position.set(-7.5, 1.95, -1.0);
    this.scene.add(glow);
    // ネオン「BAR」
    const neon = neonPlane('BAR', '#ffb36b', 1.5, 0.6);
    neon.rotation.y = Math.PI / 2; neon.position.set(-7.86, 3.25, 0.65);
    this.scene.add(neon);
    // 黒板メニュー：作品一覧
    const board = textPlane(['MENU', '作品一覧', '', '・えびダイブ食堂', '　→ 水槽をのぞく', '', '・次の作品', '　準備中…'], {
      w: 512, h: 600, bg: '#1f2b24', color: '#f5f1e8', font: `700 38px ${FONT_BODY}`, line: 62, align: 'left', border: '#8a6a43',
      first: `56px ${FONT_DISPLAY}`, firstColor: '#ffd36b',
    }, 1.45, 1.7);
    board.rotation.y = Math.PI / 2; board.position.set(-7.86, 2.1, -4.15);
    this.scene.add(board);
    // カウンターの上：グラスとビール
    const glass = M({ color: '#dff6ff', roughness: 0.05, transparent: true, opacity: 0.35 });
    const beer = M({ color: '#f2b233', roughness: 0.3, emissive: '#c77a00', emissiveIntensity: 0.3 });
    [[-2.4, beer], [-1.1, glass], [0.2, beer]].forEach(([z, m]) => {
      this.cyl(0.07, 0.06, 0.2, m, -5.5, 1.26, z, g, 14);
      if (m === beer) this.cyl(0.072, 0.072, 0.04, this.mat('#fffaf0'), -5.5, 1.38, z, g, 14);
    });
    // バーテンダーのえび（蝶ネクタイ）
    const bart = makeShrimp({ body: '#ff7a57', belly: '#ffc2a8', bowtie: true });
    bart.position.set(-6.85, 0.3, -1.4);
    bart.rotation.y = Math.PI / 2;
    bart.scale.setScalar(0.95);
    this.scene.add(bart);
    this.anim.push(t => {
      bart.position.y = 0.3 + Math.abs(Math.sin(t * 2.4)) * 0.04;
      bart.rotation.y = Math.PI / 2 + Math.sin(t * 0.6) * 0.25;
      bart.userData.wave(t * 1.3);
    });
    this.hotspot('bar', [2.8, 3.4, 5.8, -6.4, 1.7, -0.9]);
    this.hotspot('slot', [0.9, 1.9, 1.0, -6.85, 1.3, -1.4]);
    // スロットで出てきたドリンクを、カウンターの客側に並べる（古いものから入れ替え）
    this.served = [];
    this.serveDrink = color => {
      const z0 = -3.45, step = 0.42, slots = 12;
      const i = this.served.length % slots;
      if (this.served[i]) { this.scene.remove(this.served[i]); }
      const glass = new THREE.Group();
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.055, 0.17, 12), M({ color, emissive: color, emissiveIntensity: 0.35, unique: true }));
      body.position.y = 0.085; glass.add(body);
      const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.03, 12), M({ color: '#e8f8ff', transparent: true, opacity: 0.6, unique: true }));
      rim.position.y = 0.18; glass.add(rim);
      glass.position.set(-5.32, 1.16, z0 + i * step);
      this.scene.add(glass);
      this.served[i] = glass;
      if (this.served.length > slots) this.served.length = slots;
      // ぽんと置かれる
      const t0 = performance.now();
      const pop = () => { const k = Math.min(1, (performance.now() - t0) / 350); glass.scale.setScalar(0.3 + 0.7 * (1 - Math.pow(1 - k, 3)) + Math.sin(Math.PI * k) * 0.15); if (k < 1) requestAnimationFrame(pop); };
      pop();
    };
    void loader;
  }

  // ---------- 水槽（カウンター横） ----------
  aquarium() {
    const g = new THREE.Group();
    const cx = -6.2, cz = 2.45, y0 = 0.9, w = 0.85, d = 1.4, h = 1.2; // w: x方向(奥行き), d: z方向(幅)
    g.position.set(cx, 0, cz);
    this.scene.add(g);
    // 台
    this.box(w + 0.15, y0, d + 0.15, this.mat('#1b1d26', { roughness: 0.5 }), 0, y0 / 2, 0, g);
    // 水
    const water = M({ unique: true, color: '#3cc0ea', emissive: '#1a8fc0', emissiveIntensity: 0.55, transparent: true, opacity: 0.36, roughness: 0.1, depthWrite: false });
    this.contact(cx, cz, 1.6, 2.1);
    this.addHover('dive', water, 0.55, 1.1);
    const wmesh = this.box(w - 0.04, h - 0.12, d - 0.04, water, 0, y0 + (h - 0.12) / 2, 0, g);
    wmesh.renderOrder = 2;
    // ガラスの角（縦の4本だけ細く光らせる）と、手前の面の映りこみ
    const glassEdge = new THREE.MeshBasicMaterial({ color: '#d8f4ff', transparent: true, opacity: 0.55 });
    [[-1, -1], [-1, 1], [1, -1], [1, 1]].forEach(([sx, sz]) => {
      const e = new THREE.Mesh(new THREE.BoxGeometry(0.012, h, 0.012), glassEdge);
      e.position.set(sx * w / 2, y0 + h / 2, sz * d / 2); g.add(e);
    });
    const streakGeo = new THREE.BufferGeometry();
    const xf = w / 2 + 0.004, yb = y0 + 0.12, yt = y0 + h - 0.1;
    const quad = (z0, wd) => [xf, yb, z0, xf, yb, z0 - wd, xf, yt, z0 - wd - 0.34, xf, yb, z0, xf, yt, z0 - wd - 0.34, xf, yt, z0 - 0.34];
    streakGeo.setAttribute('position', new THREE.Float32BufferAttribute([...quad(0.6, 0.13), ...quad(0.38, 0.04)], 3));
    g.add(new THREE.Mesh(streakGeo, new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.1, depthWrite: false, side: THREE.DoubleSide })));
    this.box(w + 0.04, 0.06, d + 0.04, this.mat('#111318'), 0, y0 + h + 0.03, 0, g);
    // 砂、石、水草（根もとからゆれる細い葉）
    this.box(w - 0.06, 0.08, d - 0.06, this.mat('#e0d0a6'), 0, y0 + 0.04, 0, g);
    const rnd = seeded(5);
    const stone = this.mat('#7d878c');
    [[0.12, 0.4, 0.1], [-0.05, -0.38, 0.075], [0.2, -0.15, 0.055]].forEach(([x, z, r]) => {
      const st = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 1), stone);
      st.scale.set(1.3, 0.7, 1); st.position.set(x, y0 + 0.08 + r * 0.4, z); st.rotation.y = rnd() * 3; g.add(st);
    });
    const blade = new THREE.PlaneGeometry(1, 1, 1, 8);
    { const bp = blade.attributes.position;
      for (let i = 0; i < bp.count; i++) {
        const v = bp.getY(i) + 0.5;
        bp.setXYZ(i, bp.getX(i) * (1 - v * 0.88) + Math.sin(v * 2.6) * 0.5, v, Math.sin(v * 3.4 + 1) * 0.35);
      }
      blade.computeVertexNormals(); }
    const WEEDS = 18;
    const weeds = new THREE.InstancedMesh(blade, M({ color: '#ffffff', emissive: '#1d6b35', emissiveIntensity: 0.35, side: THREE.DoubleSide }), WEEDS);
    weeds.userData.keep = true; weeds.userData.noCast = true; g.add(weeds);
    const weedSpec = [], wc = new THREE.Color();
    for (let i = 0; i < WEEDS; i++) {
      weedSpec.push({ x: -0.33 + rnd() * 0.22, z: -0.62 + rnd() * 1.24, len: 0.3 + rnd() * 0.55, ry: rnd() * 6.28, ph: rnd() * 6.28 });
      weeds.setColorAt(i, wc.set(i % 3 ? '#2a9d5f' : '#6fd69a'));
    }
    const wM = new THREE.Matrix4(), wQ = new THREE.Quaternion(), wE = new THREE.Euler(), wP = new THREE.Vector3(), wS = new THREE.Vector3();
    const swayWeeds = t => {
      weedSpec.forEach((sp, i) => {
        wQ.setFromEuler(wE.set(Math.sin(t * 1.4 + sp.ph) * 0.1, sp.ry, Math.cos(t * 1.1 + sp.ph) * 0.07, 'YXZ'));
        weeds.setMatrixAt(i, wM.compose(wP.set(sp.x, y0 + 0.07, sp.z), wQ, wS.set(0.075, sp.len, 0.075)));
      });
      weeds.instanceMatrix.needsUpdate = true;
    };
    swayWeeds(0);
    // 中のえび
    // 立ち姿のモデルを横に寝かせ、頭が進む向き（swim の +z）、背中が上・腹が下になるようにする。
    // 体の真ん中（モデルの高さ1.0あたり）を swim の原点に合わせて、どの向きでもはみ出さないように
    const shrimp = makeShrimp({ body: '#ff7a57', belly: '#ffc2a8' });
    shrimp.rotation.set(Math.PI / 2, 0, 0);
    shrimp.position.z = -1.0;
    const swim = new THREE.Group();
    swim.scale.setScalar(0.16);
    swim.add(shrimp);
    g.add(swim);
    // 泡
    const bubbleM = new THREE.MeshBasicMaterial({ color: '#e8fbff', transparent: true, opacity: 0.7 });
    const bubbles = [];
    for (let i = 0; i < 10; i++) {
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.018 + (i % 3) * 0.008, 8, 6), bubbleM);
      b.userData = { x: -0.2 + (i % 3) * 0.12, z: -0.5 + (i % 5) * 0.25, s: 0.25 + (i % 4) * 0.08, o: i / 10 };
      b.userData.keep = true; g.add(b); bubbles.push(b);
    }
    // 水槽のまわりの光
    const halo = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 2.2), new THREE.MeshBasicMaterial({ map: glowTex('#3fd4ff'), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.6 }));
    halo.rotation.y = Math.PI / 2; halo.position.set(-0.5, y0 + h / 2, 0);
    g.add(halo);
    // 札「えびダイブ食堂 →」
    const tag = textPlane(['えびダイブ食堂', 'のぞいてみてね'], { w: 512, h: 200, bg: '#f5f1e8', color: '#7a2f24', font: `700 52px ${FONT_BODY}`, line: 74, border: '#ff7a57' }, 0.7, 0.27);
    tag.rotation.y = Math.PI / 2; tag.position.set(w / 2 + 0.01, y0 - 0.25, 0);
    g.add(tag);

    this.anim.push((t) => {
      // 水槽の内側（x ±0.39, z ±0.68）から体の長さぶん内側の楕円をぐるぐる泳ぐ
      const a = t * 0.6, rx = 0.17, rz = 0.44;
      swim.position.set(Math.sin(a) * rx, y0 + 0.55 + Math.sin(t * 1.3) * 0.1, Math.cos(a) * rz);
      swim.rotation.set(Math.cos(t * 1.3) * 0.15, Math.atan2(Math.cos(a) * rx, -Math.sin(a) * rz), 0);
      shrimp.userData.wave(t * 3);
      for (const b of bubbles) {
        const u = (t * b.userData.s + b.userData.o) % 1;
        b.position.set(b.userData.x + Math.sin(t * 3 + b.userData.o * 9) * 0.02, y0 + 0.1 + u * (h - 0.25), b.userData.z);
      }
      swayWeeds(t);
      if (FX.light) halo.material.opacity = 0.5 + Math.sin(t * 2) * 0.1;
    });
    this.hotspot('dive', [1.1, 2.3, 1.6, -6.2, 1.15, 2.45]);
  }

  // ---------- DJブース（ロビーの左の壁ぞい、柵の手前。ロビー向き） ----------
  // グループの +z がロビー側（世界の +x）、-z が壁側
  djBooth() {
    const g = new THREE.Group();
    g.position.set(-6.7, 0, 4.75);
    g.rotation.y = Math.PI / 2;
    this.scene.add(g);
    // 卓
    const front = this.mat('#15131c', { roughness: 0.6 });
    this.box(1.3, 1.0, 0.62, front, 0, 0.5, 0, g);
    this.box(1.4, 0.05, 0.72, this.mat('#2a2733'), 0, 1.025, 0, g);
    // 正面の光るパネル（色がゆっくり変わる）
    // 正面はレベルメーター。ミックスを流している間だけ大きく動く
    this.box(1.16, 0.66, 0.02, this.mat('#0b0a10'), 0, 0.56, 0.312, g);
    const panelM = M({ unique: true, color: '#1a1420', emissive: '#ff5fa8', emissiveIntensity: 0.95 });
    this.addHover('dj', panelM, 0.95, 1.7);
    const BARS = 13, barM4 = new THREE.Matrix4();
    const barGeo = new THREE.BoxGeometry(0.062, 1, 0.016); barGeo.translate(0, 0.5, 0);
    const bars = new THREE.InstancedMesh(barGeo, panelM, BARS);
    bars.userData.keep = true; bars.userData.noCast = true; g.add(bars);
    const setBars = level => {
      for (let i = 0; i < BARS; i++) bars.setMatrixAt(i, barM4.makeScale(1, level(i), 1).setPosition(-0.51 + i * 0.085, 0.27, 0.328));
      bars.instanceMatrix.needsUpdate = true;
    };
    // 天板のふちの光
    const edge = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.012, 0.012), new THREE.MeshBasicMaterial({ color: '#d9b8ff' }));
    edge.position.set(0, 0.995, 0.362); g.add(edge);
    this.contact(-6.7, 4.75, 1.3, 2.0);
    // ターンテーブル2台とミキサー
    const plinth = this.mat('#9aa0a8', { metalness: 0.6, roughness: 0.4 });
    const vinyl = this.mat('#0c0c10', { roughness: 0.3 });
    const discs = [];
    [[-0.42, '#ff7a57'], [0.42, '#7ef0ff']].forEach(([x, c]) => {
      this.box(0.48, 0.05, 0.46, plinth, x, 1.075, 0, g);
      const d = new THREE.Group();
      d.position.set(x - 0.02, 1.11, 0.02);
      this.cyl(0.17, 0.17, 0.02, vinyl, 0, 0, 0, d, 24);
      this.cyl(0.06, 0.06, 0.022, this.mat(c, { emissive: c, emissiveIntensity: 0.3 }), 0, 0, 0, d, 14);
      this.box(0.02, 0.024, 0.05, this.mat('#f5f1e8'), 0, 0, 0.035, d); // 回っているのがわかる印
      g.add(d); discs.push(d);
      const arm = this.box(0.022, 0.02, 0.26, this.mat('#dfe3e8', { metalness: 0.8 }), x + 0.17, 1.12, -0.02, g);
      arm.rotation.y = 0.35;
    });
    this.box(0.28, 0.07, 0.42, this.mat('#22202a'), 0, 1.085, 0, g);
    const knobColors = ['#ff5fa8', '#7ef0ff', '#c6ef6e', '#ffd36b'];
    for (let i = 0; i < 8; i++) {
      const c = knobColors[i % 4];
      this.cyl(0.02, 0.02, 0.03, this.mat(c, { emissive: c, emissiveIntensity: 0.6 }), -0.065 + (i % 2) * 0.13, 1.13, -0.14 + Math.floor(i / 2) * 0.09, g, 8);
    }
    // 壁かけのスピーカー（床は柵とドアでいっぱいなので壁に）
    const cab = this.mat('#1b1a20', { roughness: 0.8 });
    const cone = this.mat('#3a3a44', { roughness: 0.5 });
    const cones = [];
    [-0.78, 0.78].forEach(x => {
      const sp = new THREE.Group();
      sp.position.set(x, 2.35, -0.98);
      sp.rotation.x = 0.25; sp.rotation.y = -x * 0.35; // 少し下とブースの前へ向ける
      this.box(0.4, 0.6, 0.34, cab, 0, 0, 0, sp);
      this.box(0.06, 0.06, 0.2, this.mat('#2b2b33'), 0, 0, -0.25, sp); // 壁の金具
      [[-0.13, 0.13], [0.16, 0.07]].forEach(([y, r]) => {
        const c = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.03, 18), cone);
        c.rotation.x = Math.PI / 2; c.position.set(0, y, 0.17);
        c.userData.keep = true; sp.add(c); cones.push(c);
      });
      g.add(sp);
    });
    // DJのえび（ヘッドホン）。卓と壁のあいだに立つ
    const dj = makeShrimp({ body: '#c9a2ff', belly: '#efe4ff' });
    dj.position.set(0, 0.4, -0.55);
    dj.scale.setScalar(0.8);
    const hp = this.mat('#18161e');
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.435, 0.035, 8, 24, Math.PI), hp);
    band.position.set(0, 1.3, 0); dj.add(band);
    [-1, 1].forEach(sd => {
      const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.09, 20), this.mat('#ff5fa8', { emissive: '#ff5fa8', emissiveIntensity: 0.4 }));
      cup.rotation.z = Math.PI / 2; cup.position.set(sd * 0.41, 1.29, 0); dj.add(cup);
    });
    g.add(dj);
    // 後ろの壁の光
    const halo = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 2.4), new THREE.MeshBasicMaterial({ map: glowTex('#b07cff'), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.5 }));
    halo.position.set(0, 1.6, -1.1); g.add(halo);

    const pink = new THREE.Color('#ff5fa8'), blue = new THREE.Color('#5f8bff'), green = new THREE.Color('#b07cff');
    // ミックスを流している間だけレコードが回り、DJえびがノる（index.html の BGM プレイヤーが bgm:change を出す）
    const isPlaying = () => document.body.classList.contains('bgm-on') && !document.body.classList.contains('bgm-paused');
    let playing = isPlaying(), groove = playing ? 1 : 0;
    addEventListener('bgm:change', () => { playing = isPlaying(); });
    this.anim.push((t, dt) => {
      dt = dt || 0.016;
      groove += ((playing ? 1 : 0) - groove) * Math.min(1, dt * 3);
      for (const d of discs) d.rotation.y -= dt * 3.5 * groove;
      const beat = Math.abs(Math.sin(t * Math.PI * 2)) * (0.15 + 0.85 * groove); // 1秒に2拍（BPM120）
      dj.position.y = 0.4 + beat * 0.05;
      dj.rotation.x = beat * 0.08;
      dj.rotation.y = Math.sin(t * 0.8) * 0.2;
      dj.userData.wave(t * 1.2);
      for (const c of cones) c.scale.setScalar(1 + beat * 0.06);
      // 止まっているときは低い山の形で待機、流れているときは拍に合わせて上下する
      setBars(i => {
        const wob = 0.5 + 0.5 * Math.sin(t * (3.1 + (i % 4) * 0.9) + i * 1.9);
        const idle = 0.06 + 0.1 * Math.sin((i + 0.5) / BARS * Math.PI);
        return idle + groove * 0.42 * (0.25 + 0.75 * wob) * (0.65 + 0.35 * beat);
      });
      if (!FX.light) return;
      const k = (t * 0.25) % 3;
      if (k < 1) panelM.emissive.lerpColors(pink, blue, k);
      else if (k < 2) panelM.emissive.lerpColors(blue, green, k - 1);
      else panelM.emissive.lerpColors(green, pink, k - 2);
      halo.material.opacity = 0.35 + beat * 0.2;
    });
    this.hotspot('dj', [1.7, 2.9, 1.7, -7.05, 1.45, 4.75]);
  }

  // ---------- ステージ ----------
  stage() {
    const g = new THREE.Group();
    this.scene.add(g);
    const sH = 0.7;
    const front = this.mat('#111116', { emissive: '#5f8bff', emissiveIntensity: 0, unique: true });
    const deck = this.mat('#3a2a20');
    const stageBox = new THREE.Mesh(new THREE.BoxGeometry(11, sH, 3.4), [front, front, deck, front, front, front]);
    stageBox.position.set(0, sH / 2, -7.2); g.add(stageBox);
    // 柵
    const rail = this.mat('#8d96a3', { metalness: 0.7, roughness: 0.35 });
    this.box(8, 0.06, 0.06, rail, 0, 1.05, -4.9, g);
    this.box(8, 0.06, 0.06, rail, 0, 0.55, -4.9, g);
    for (let x = -4; x <= 4; x += 1) this.cyl(0.03, 0.03, 1.05, rail, x, 0.525, -4.9, g, 8);

    // LEDスクリーン：おすすめの曲（サムネと曲名）。曲は index.html の .song から setSong で渡す
    const screenCanvas = document.createElement('canvas');
    screenCanvas.width = 1024; screenCanvas.height = 420;
    const sg = screenCanvas.getContext('2d');
    const screenTex = new THREE.CanvasTexture(screenCanvas);
    screenTex.colorSpace = THREE.SRGBColorSpace;
    const wrap = (text, maxW, maxLines) => {
      const out = []; let line = '', cut = false;
      // 英数字のかたまりは途中で折らない
      for (const ch of text.match(/[A-Za-z0-9@#&'’._-]+|./gu) || []) {
        if (!line && ch === ' ') continue;
        if ('」』）】、。！？…'.includes(ch) && line) { line += ch; continue; }
        if (sg.measureText(line + ch).width > maxW && line) {
          out.push(line); line = '';
          if (out.length === maxLines) { cut = true; break; }
        }
        line += ch;
      }
      if (!cut && line) out.push(line);
      if (cut) out[maxLines - 1] = out[maxLines - 1].slice(0, -1) + '…';
      return out;
    };
    const drawScreen = (song, img) => {
      const W = 1024, H = 420;
      const grd = sg.createLinearGradient(0, 0, W, H);
      grd.addColorStop(0, '#241033'); grd.addColorStop(1, '#0c1c33');
      sg.fillStyle = grd; sg.fillRect(0, 0, W, H);
      sg.textBaseline = 'middle'; sg.textAlign = 'left';
      // サムネ（hqdefault は上下に黒帯があるので 16:9 に切り抜く）
      const tx = 40, ty = 60, tw = 533, th = 300;
      sg.fillStyle = '#000'; sg.fillRect(tx, ty, tw, th);
      if (img) sg.drawImage(img, 0, img.height * 0.125, img.width, img.height * 0.75, tx, ty, tw, th);
      // 再生マーク
      sg.fillStyle = 'rgba(255,0,0,0.92)';
      sg.beginPath(); sg.roundRect(tx + tw / 2 - 52, ty + th / 2 - 36, 104, 72, 18); sg.fill();
      sg.fillStyle = '#fff';
      sg.beginPath(); sg.moveTo(tx + tw / 2 - 14, ty + th / 2 - 20); sg.lineTo(tx + tw / 2 + 22, ty + th / 2); sg.lineTo(tx + tw / 2 - 14, ty + th / 2 + 20); sg.fill();
      // 文字
      const x = 610, maxW = W - x - 30;
      sg.fillStyle = '#ff9ec2'; sg.font = `30px ${FONT_DISPLAY}`;
      sg.fillText('おすすめの曲', x, 84);
      sg.fillRect(x, 112, 56, 4);
      if (song) {
        sg.fillStyle = '#ffffff'; sg.font = `700 42px ${FONT_BODY}`;
        wrap(song.title, maxW, 3).forEach((l, k) => sg.fillText(l, x, 168 + k * 56));
        sg.fillStyle = 'rgba(255,255,255,0.66)'; sg.font = `700 30px ${FONT_BODY}`;
        sg.fillText(wrap(song.artist, maxW, 1)[0] || '', x, 354);
      }
      screenTex.needsUpdate = true;
    };
    let songToken = 0;
    this.setSong = async song => {
      const my = ++songToken; // 後から来た曲を優先（古い曲の読み込みが遅れて上書きしないように）
      this.songUrl = song.url;
      // 曲名の字をフォントで描けるよう、先に読み込む
      try { await Promise.all([document.fonts.load(`40px ${FONT_DISPLAY}`, 'おすすめの曲'), document.fonts.load(`700 46px ${FONT_BODY}`, song.title + song.artist)]); } catch (e) { /* 読めなくても描く */ }
      if (my !== songToken) return;
      drawScreen(song, null);
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => { if (my === songToken) drawScreen(song, img); };
      img.src = `https://i.ytimg.com/vi/${song.id}/hqdefault.jpg`;
    };
    drawScreen(null, null);
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 2.62), new THREE.MeshBasicMaterial({ map: screenTex, toneMapped: false }));
    screen.position.set(0, 2.45, -8.85);
    g.add(screen);
    // ステージにいるときにスクリーンを押すと YouTube へ
    this.hotspot('song', [6.4, 2.62, 0.3, 0, 2.45, -8.7]);
    this.box(6.6, 2.82, 0.08, this.mat('#08080b'), 0, 2.45, -8.92, g);
    // 文字は描き直さず（毎回の転送が重い）、色味だけゆっくり変える
    const tintA = new THREE.Color('#ffffff'), tintB = new THREE.Color('#b9c8ff');
    this.anim.push(t => FX.light && (() => { screen.material.color.lerpColors(tintA, tintB, Math.sin(t * 0.8) * 0.5 + 0.5); })());

    // スピーカー
    const spk = this.mat('#15151a', { roughness: 0.7 });
    const cone = this.mat('#2a2a30', { roughness: 0.4, metalness: 0.3 });
    this.contact(0, -7.0, 12.0, 4.6);
    [-6.3, 6.3].forEach(x => {
      this.contact(x, -6.4, 1.8, 1.6);
      this.box(1.1, 2.4, 0.9, spk, x, 1.2, -6.4, g);
      [0.6, 1.3, 1.95].forEach((y, i) => {
        const c = new THREE.Mesh(new THREE.CylinderGeometry(i === 2 ? 0.16 : 0.32, i === 2 ? 0.16 : 0.32, 0.04, 16), cone);
        c.rotation.x = Math.PI / 2; c.position.set(x, y, -5.94); g.add(c);
      });
    });
    // モニタースピーカー
    [-1.6, 1.6].forEach(x => {
      const m = this.box(0.7, 0.32, 0.45, spk, x, sH + 0.16, -5.85, g);
      m.rotation.x = -0.35;
    });

    // トラスと照明
    const truss = this.mat('#b8bec6', { metalness: 0.8, roughness: 0.3 });
    this.box(11, 0.12, 0.12, truss, 0, 3.75, -6.0, g);
    this.box(11, 0.12, 0.12, truss, 0, 3.75, -8.5, g);
    [-5.4, 5.4].forEach(x => {
      this.box(0.12, 3.75, 0.12, truss, x, 3.75 / 2, -6.0, g);
      this.box(0.12, 0.12, 2.5, truss, x, 3.75, -7.25, g);
    });
    const beamColors = ['#ff5fa8', '#5f8bff', '#ffd36b', '#7ef0ff', '#c6ef6e', '#ff5fa8'];
    const beams = [];
    beamColors.forEach((c, i) => {
      const x = -4.2 + i * 1.68;
      this.cyl(0.13, 0.17, 0.3, this.mat('#1a1a1f'), x, 3.52, -6.0, g, 16);
      this.cyl(0.15, 0.15, 0.02, new THREE.MeshBasicMaterial({ color: c }), x, 3.365, -6.0, g, 16);
      const coneGeo = new THREE.ConeGeometry(0.62, 2.9, 32, 1, true);
      coneGeo.translate(0, -1.45, 0);
      const beam = new THREE.Mesh(coneGeo, new THREE.MeshBasicMaterial({ color: c, map: beamTex(), transparent: true, opacity: 0.3, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
      beam.position.set(x, 3.4, -6.0); beam.userData.keep = true;
      g.add(beam); beams.push(beam);
      this.dbg.beams = beams;
    });
    const moveBeams = t => {
      beams.forEach((b, i) => {
        b.rotation.z = Math.sin(t * 0.8 + i * 1.1) * 0.45;
        b.rotation.x = 0.25 + Math.cos(t * 0.6 + i) * 0.2;
        b.material.opacity = 0.16 + (Math.sin(t * 2 + i) * 0.5 + 0.5) * 0.14;
      });
    };
    moveBeams(0);
    this.anim.push(t => FX.light && moveBeams(t));

    // ミラーボール
    this.cyl(0.01, 0.01, 0.5, this.mat('#888'), -3.0, 3.85, -2.6, this.scene, 4);
    const ball = new THREE.Mesh(new THREE.IcosahedronGeometry(0.32, 2), M({ color: '#e8eef5', metalness: 0.6, roughness: 0.15, flatShading: true, emissive: '#5a6b80', emissiveIntensity: 0.4 }));
    ball.position.set(-3.0, 3.45, -2.6); ball.userData.keep = true;
    this.scene.add(ball);
    // 床に映る光の粒
    // 床に落ちる光：ふちのぼけた淡い粒（色紙のように見えないよう、白に寄せて弱く光らせる）
    const dotPos = [], dotUv = [], dotCol = [], col = new THREE.Color(), whiteC = new THREE.Color('#ffffff');
    const rnd = seeded(11);
    for (let i = 0; i < 48; i++) {
      const a = rnd() * Math.PI * 2, r = 0.8 + rnd() * 3.8;
      const cx = Math.cos(a) * r, cz = Math.sin(a) * r * 0.7, rad = 0.1 + rnd() * 0.1;
      col.set(beamColors[i % beamColors.length]).lerp(whiteC, 0.5).multiplyScalar(0.35 + rnd() * 0.3);
      const x0 = cx - rad, x1 = cx + rad, z0 = cz - rad * 0.75, z1 = cz + rad * 0.75;
      dotPos.push(x0, 0.07, z0, x0, 0.07, z1, x1, 0.07, z1, x0, 0.07, z0, x1, 0.07, z1, x1, 0.07, z0);
      dotUv.push(0, 0, 0, 1, 1, 1, 0, 0, 1, 1, 1, 0);
      for (let v = 0; v < 6; v++) dotCol.push(col.r, col.g, col.b);
    }
    const dotGeo = new THREE.BufferGeometry();
    dotGeo.setAttribute('position', new THREE.Float32BufferAttribute(dotPos, 3));
    dotGeo.setAttribute('uv', new THREE.Float32BufferAttribute(dotUv, 2));
    dotGeo.setAttribute('color', new THREE.Float32BufferAttribute(dotCol, 3));
    const dots = new THREE.Mesh(dotGeo, new THREE.MeshBasicMaterial({ map: glowTex('#ffffff'), vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
    dots.position.set(0, 0, -2.2); dots.userData.keep = true;
    this.scene.add(dots);
    this.anim.push((t, dt) => { if (FX.light) { ball.rotation.y += dt * 0.6; dots.rotation.y += dt * 0.25; } });
    Object.assign(this.dbg, { dots, ball });

    this.hotspot('stage', [12, 4, 4, 0, 2, -7.1]);
  }

  // ---------- フロアのえびたち ----------
  floorCrowd() {
    const spots = [[-2.6, -3.4], [-1.1, -3.9], [0.6, -3.5], [2.2, -3.8], [3.4, -2.6], [-3.4, -1.8], [1.4, -1.4]];
    const colors = ['#ff7a57', '#ff9a6b', '#e85d4a', '#ffb07a', '#ff7a57', '#f08a5d', '#ff6f61'];
    spots.forEach(([x, z], i) => {
      const s = makeShrimp({ body: colors[i], belly: '#ffd2bd' });
      s.scale.setScalar(0.55 + (i % 3) * 0.05);
      s.position.set(x, 0, z);
      // 顔はローカルの +z。バーカン寄りのえびはカウンターを、ほかはステージの真ん中を向く
      const [tx, tz] = x <= -3 ? [-5.2, z] : [0, -7.2];
      s.rotation.y = Math.atan2(tx - x, tz - z);
      this.scene.add(s); this.dbg.crowd.push(s);
      this.contact(x - Math.sin(s.rotation.y) * 0.15, z - Math.cos(s.rotation.y) * 0.15, 0.95, 0.95);
      this.anim.push(t => {
        s.position.y = Math.abs(Math.sin(t * 2.6 + i * 0.9)) * 0.08;
        s.userData.wave(t * 1.5 + i);
      });
    });
    // フロアをクリックしてもステージへ
    this.hotspot('stage', [8.5, 1.8, 5.0, 0, 0.9, -2.4]);
  }

  // ---------- 模型のまわりの深海（泡・プランクトン） ----------
  seaParticles() {
    const n = 160;
    const pos = new Float32Array(n * 3);
    const seed = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, r = 13 + Math.random() * 20;
      pos[i * 3] = Math.cos(a) * r; pos[i * 3 + 1] = -6 + Math.random() * 24; pos[i * 3 + 2] = Math.sin(a) * r - 1;
      seed[i] = Math.random();
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const pts = new THREE.Points(geo, new THREE.PointsMaterial({ size: 0.16, map: glowTex('#c6ef6e'), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.7 }));
    this.scene.add(pts); this.dbg.particles = pts;
    void seed;
    this.anim.push((t, dt) => { pts.rotation.y += dt * 0.02; pts.position.y = Math.sin(t * 0.2) * 1.5; });
  }
}

// ---------- えび（立ち姿のマスコット） ----------
// 上が頭、胴は節のある1本のなめらかな筒で、下へいくほど細くうしろへ丸まる。顔はローカルの +z
function shade(hex, k) { return '#' + new THREE.Color(hex).multiplyScalar(k).getHexString(); }

// 胴：曲線にそった先細りの筒。節の境目を少しくびれさせて濃くし、腹側（前）は明るい色にする
function shrimpBody(bodyHex, bellyHex) {
  const curve = new THREE.CatmullRomCurve3([[0, 1.04, 0.0], [0, 0.78, -0.03], [0, 0.54, -0.12], [0, 0.36, -0.27], [0, 0.25, -0.45], [0, 0.2, -0.63]].map(q => new THREE.Vector3(...q)));
  const N = 50, R = 22, SEG = 5;
  const pos = [], col = [], idx = [];
  // 頂点の色は光の計算用の空間（リニア）で持つ
  const cb = new THREE.Color(bodyHex), cl = new THREE.Color(bellyHex), cd = cb.clone().multiplyScalar(0.62), c = new THREE.Color();
  const P = new THREE.Vector3(), T = new THREE.Vector3(), F = new THREE.Vector3(), X = new THREE.Vector3(1, 0, 0);
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    curve.getPointAt(t, P); curve.getTangentAt(t, T);
    F.crossVectors(T, X).normalize();
    const ridge = Math.sqrt(Math.abs(Math.sin(Math.PI * SEG * t))); // 0＝節の境目
    const cap = Math.sqrt(Math.min(1, (1 - t) * 12));                // 尾の先を丸く閉じる
    const r = (0.3 - 0.17 * t) * (0.9 + 0.1 * ridge) * cap;
    for (let j = 0; j < R; j++) {
      const ang = j / R * Math.PI * 2, cs = Math.cos(ang), sn = Math.sin(ang);
      pos.push(P.x + cs * r, P.y + F.y * sn * r * 0.9, P.z + F.z * sn * r * 0.9);
      c.copy(cb).lerp(cd, (1 - ridge) * 0.55).lerp(cl, THREE.MathUtils.smoothstep(sn, 0.3, 0.85));
      col.push(c.r, c.g, c.b);
    }
  }
  for (let i = 0; i < N; i++) for (let j = 0; j < R; j++) {
    const p0 = i * R + j, p1 = i * R + (j + 1) % R, q0 = p0 + R, q1 = p1 + R;
    idx.push(p0, p1, q0, p1, q1, q0);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

function makeShrimp({ body = '#ff7a57', belly = '#ffc2a8', pearls = false, bowtie = false, glam = false } = {}) {
  const g = new THREE.Group();
  const shell = M({ color: body });
  const dark = M({ color: shade(body, 0.66) });
  const black = M({ color: '#17131b' });
  const white = M({ color: '#ffffff', emissive: '#ffffff', emissiveIntensity: 0.5 });

  // 頭の殻：なめらかな卵形
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.36, 30, 22), shell);
  head.scale.set(1, 1.2, 1.05); head.position.set(0, 1.27, 0.02); g.add(head);
  // 額のツノ
  const horn = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.34, 14), dark);
  horn.position.set(0, 1.72, 0.17); horn.rotation.x = 0.62; g.add(horn);
  // 目：顔の前に大きめの黒目と光
  [-1, 1].forEach(sd => {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.088, 18, 14), black);
    eye.scale.set(1, 1.12, 0.75); eye.position.set(sd * 0.17, 1.4, 0.315); g.add(eye);
    const shine = new THREE.Mesh(new THREE.SphereGeometry(0.03, 10, 8), white);
    shine.position.set(sd * 0.17 + 0.03, 1.44, 0.378); g.add(shine);
  });
  // 触角：額から上へ出て、うしろへ長く流れる
  const antennae = [];
  [-1, 1].forEach(sd => {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(sd * 0.07, 1.6, 0.22), new THREE.Vector3(sd * 0.2, 1.98, 0.2),
      new THREE.Vector3(sd * 0.4, 2.12, -0.15), new THREE.Vector3(sd * 0.56, 1.92, -0.6),
      new THREE.Vector3(sd * 0.62, 1.62, -0.9),
    ]);
    const a = new THREE.Mesh(new THREE.TubeGeometry(curve, 24, 0.014, 6), dark);
    a.userData.keep = true; g.add(a); antennae.push(a);
  });
  // 胴
  const torso = new THREE.Mesh(shrimpBody(body, belly), M({ color: '#ffffff', vertexColors: true }));
  torso.userData.keep = true; g.add(torso);
  // 尾びれ
  const tail = new THREE.Group();
  [-0.9, -0.45, 0, 0.45, 0.9].forEach(a => {
    const f = new THREE.Mesh(new THREE.SphereGeometry(0.15, 14, 8), Math.abs(a) > 0.6 ? dark : shell);
    f.scale.set(0.5, 0.13, 1.2); f.position.set(Math.sin(a) * 0.1, 0, -0.15 * Math.cos(a)); f.rotation.y = a; tail.add(f);
  });
  tail.position.set(0, 0.19, -0.6); tail.rotation.x = 0.4; g.add(tail);
  // 腹の小さな脚
  for (let i = 0; i < 3; i++) [-1, 1].forEach(sd => {
    const l = new THREE.Mesh(new THREE.CapsuleGeometry(0.02, 0.17, 3, 8), dark);
    l.position.set(sd * 0.12, 0.8 - i * 0.2, 0.25 - i * 0.075); l.rotation.x = 0.75; l.rotation.z = sd * 0.25; g.add(l);
  });
  // 腕（手を振る）
  const arms = [];
  [-1, 1].forEach(sd => {
    const arm = new THREE.Group();
    const a = new THREE.Mesh(new THREE.CapsuleGeometry(0.034, 0.36, 3, 10), dark);
    a.position.y = -0.2; arm.add(a);
    const claw = new THREE.Mesh(new THREE.SphereGeometry(0.075, 14, 10), shell);
    claw.scale.set(1, 1.35, 0.75); claw.position.y = -0.44; arm.add(claw);
    arm.position.set(sd * 0.3, 1.0, 0.08);
    arm.rotation.z = sd * 0.5;
    g.add(arm); arms.push(arm);
  });
  if (pearls) {
    const pm = M({ color: '#fbf6ee', emissive: '#8a8378', emissiveIntensity: 0.25 });
    // 首まわりを一周。前（+z）ほど少し垂れる
    const n = 22;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const p = new THREE.Mesh(new THREE.SphereGeometry(0.046, 12, 9), pm);
      p.position.set(Math.cos(a) * 0.315, 0.99 - (Math.sin(a) * 0.5 + 0.5) * 0.07, Math.sin(a) * 0.3 + 0.01);
      g.add(p);
    }
  }
  if (glam) {
    // まつげ：目の上に3本ずつ、外へ開く
    [-1, 1].forEach(sd => {
      [-1, 0, 1].forEach(k => {
        const a = k * 0.6 + sd * 0.25;
        const l = new THREE.Mesh(new THREE.CapsuleGeometry(0.011, 0.085, 2, 6), black);
        l.position.set(sd * 0.17 + Math.sin(a) * 0.115, 1.4 + Math.cos(a) * 0.125, 0.32 - Math.abs(k) * 0.012);
        l.rotation.z = -a;
        g.add(l);
      });
    });
    // 口紅
    const lip = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 10), M({ color: '#e8304f', emissive: '#e8304f', emissiveIntensity: 0.2 }));
    lip.scale.set(0.085, 0.045, 0.04); lip.position.set(0, 1.12, 0.37); g.add(lip);
    const gloss = new THREE.Mesh(new THREE.SphereGeometry(1, 8, 6), M({ color: '#ffb3c2', emissive: '#ffb3c2', emissiveIntensity: 0.4 }));
    gloss.scale.set(0.028, 0.011, 0.01); gloss.position.set(0.022, 1.134, 0.405); g.add(gloss);
  }
  if (bowtie) {
    const bm = M({ color: '#17131b' });
    [-1, 1].forEach(sd => {
      const w = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.16, 4), bm);
      w.rotation.z = sd * Math.PI / 2; w.scale.z = 0.5; w.position.set(sd * 0.08, 1.0, 0.3); g.add(w);
    });
    const k = new THREE.Mesh(new THREE.SphereGeometry(0.038, 10, 8), bm); k.position.set(0, 1.0, 0.31); g.add(k);
  }
  g.userData.wave = t => {
    arms[1].rotation.z = 0.5 + Math.max(0, Math.sin(t * 1.4)) * 1.6 * (0.6 + 0.4 * Math.sin(t * 9));
    arms[0].rotation.z = -0.5 - Math.sin(t * 1.1) * 0.12;
    tail.rotation.x = 0.4 + Math.sin(t * 2.2) * 0.12;
    antennae.forEach((a, i) => { a.rotation.z = Math.sin(t * 1.8 + i) * 0.05; });
  };
  return g;
}

// ---------- テクスチャ道具 ----------
function canvasTex(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function textPlane(lines, o, pw, ph) {
  const tex = canvasTex(o.w, o.h, (g, w, h) => {
    if (o.bg) { g.fillStyle = o.bg; g.fillRect(0, 0, w, h); }
    if (o.border) { g.strokeStyle = o.border; g.lineWidth = 14; g.strokeRect(7, 7, w - 14, h - 14); }
    g.textBaseline = 'middle';
    const line = o.line || h;
    const total = line * lines.length;
    lines.forEach((s, i) => {
      g.font = i === 0 && o.first ? o.first : o.font;
      g.fillStyle = i === 0 && o.firstColor ? o.firstColor : o.color;
      const y = (h - total) / 2 + line * (i + 0.5);
      if (o.align === 'left') { g.textAlign = 'left'; g.fillText(s, i === 0 && o.first ? w / 2 - g.measureText(s).width / 2 : 40, y); }
      else { g.textAlign = 'center'; g.fillText(s, w / 2, y, w - 30); }
    });
  });
  const transparent = !o.bg || o.bg.startsWith('rgba');
  return new THREE.Mesh(new THREE.PlaneGeometry(pw, ph), M({ map: tex, transparent, roughness: 0.8, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: 0.18 }));
}

// ネオン管：文字のふちを管でなぞる（にじみ → 色の管 → 白い芯の順に重ねる）
function neonPlane(text, color, pw, ph, size) {
  const tex = canvasTex(1024, Math.round(1024 * ph / pw), (g, w, h) => {
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; g.lineCap = 'round';
    const fs = size ? size * (1024 / 512) : h * 0.6;
    g.font = `${fs}px ${FONT_DISPLAY}`;
    const lw = Math.max(5, fs * 0.05), mw = w - 70;
    g.strokeStyle = color; g.shadowColor = color;
    g.globalAlpha = 0.55; g.lineWidth = lw * 1.7; g.shadowBlur = fs * 0.4; g.strokeText(text, w / 2, h / 2, mw);
    g.globalAlpha = 1; g.lineWidth = lw; g.shadowBlur = fs * 0.14; g.strokeText(text, w / 2, h / 2, mw);
    g.shadowBlur = 0; g.strokeStyle = '#ffffff'; g.globalAlpha = 0.92; g.lineWidth = lw * 0.42; g.strokeText(text, w / 2, h / 2, mw);
  });
  tex.anisotropy = 8;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(pw, ph), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, toneMapped: false }));
  return m;
}

// えびマーク（架空の通貨単位）。27×22 の座標で描く。index.html の .ebi-mark と同じ形
function drawShrimpMark(c, color) {
  c.fillStyle = color;
  c.fill(new Path2D('M19 3.6C11 1.6 3 6 4.4 12.6c.8 3.6 3.4 5.2 5.8 5.4l.5-3.6c-2-.4-2.9-1.8-2.7-3.4.4-3.4 5-5 10.2-3.2z'));
  c.fill(new Path2D('M10.4 15.6 6.2 19.6l3.4.2 2.4-.6z'));
  c.beginPath(); c.arc(18.6, 6, 3.3, 0, Math.PI * 2); c.fill();
  c.lineCap = 'round';
  c.strokeStyle = color; c.lineWidth = 1.2; c.stroke(new Path2D('M20.5 3.6c1.6-1.8 3.4-2.6 5-2.4M21.2 5c2-.8 3.6-.6 4.6.2'));
  c.strokeStyle = '#ffd2bd'; c.lineWidth = 1; c.stroke(new Path2D('M6.6 8.6l3 1.6M5.2 12.4l3.4.2M6.4 15.6l2.8-1.4'));
  c.fillStyle = '#2a0d05'; c.beginPath(); c.arc(19.6, 5.2, 1.1, 0, Math.PI * 2); c.fill();
}

const glowCache = {};
function glowTex(color) {
  if (glowCache[color]) return glowCache[color];
  const t = canvasTex(128, 128, (g, w, h) => {
    const r = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    r.addColorStop(0, color); r.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = r; g.fillRect(0, 0, w, h);
  });
  return (glowCache[color] = t);
}

// 決まった並びの乱数（模様を毎回同じにする）
function seeded(a) {
  return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}

// 足もとの影：ふちがぼけた黒い角丸
let softBox = null;
const contactCache = {};
function contactMat(opacity) {
  softBox ||= canvasTex(128, 128, (g, w, h) => {
    for (let i = 0; i < 26; i++) {
      const k = i / 26, m = 3 + k * 46;
      g.fillStyle = 'rgba(0,0,0,0.08)';
      g.beginPath(); g.roundRect(m, m, w - m * 2, h - m * 2, 8 + (1 - k) * 34); g.fill();
    }
  });
  return (contactCache[opacity] ||= new THREE.MeshBasicMaterial({ map: softBox, transparent: true, opacity, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
}

// スポットライトの光の筋：根もとが明るく、先へいくほど消える
let beamFade = null;
function beamTex() {
  return (beamFade ||= canvasTex(8, 256, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.2, 'rgba(255,255,255,0.6)'); gr.addColorStop(0.6, 'rgba(255,255,255,0.2)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
  }));
}

// 模型のうしろ：真ん中がほんのり明るい暗がり
function backdropTex() {
  return canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = '#05090d'; g.fillRect(0, 0, w, h);
    const gr = g.createRadialGradient(w / 2, h * 0.46, 0, w / 2, h * 0.46, w * 0.62);
    gr.addColorStop(0, '#13222c'); gr.addColorStop(0.6, '#0a141b'); gr.addColorStop(1, '#05090d');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
  });
}

// 縦の板張り（カウンターの腰）。白っぽく描いて、色はマテリアル側でつける
function plankTex(n) {
  const t = canvasTex(64, 128, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, w, 0);
    gr.addColorStop(0, '#b9b9b9'); gr.addColorStop(0.12, '#ffffff'); gr.addColorStop(0.85, '#e4e4e4'); gr.addColorStop(1, '#8c8c8c');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(0,0,0,0.55)'; g.fillRect(0, 0, 3, h);
    const v = g.createLinearGradient(0, 0, 0, h);
    v.addColorStop(0, 'rgba(0,0,0,0.25)'); v.addColorStop(0.2, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,0.3)');
    g.fillStyle = v; g.fillRect(0, 0, w, h);
  });
  t.wrapS = THREE.RepeatWrapping; t.repeat.set(n, 1);
  return t;
}
