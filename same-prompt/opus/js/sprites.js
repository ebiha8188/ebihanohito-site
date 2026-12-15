'use strict';
/* =========================================================
   ドット絵スプライト（文字列で描いて、起動時にcanvasへ変換）
   ========================================================= */
const SPR = {};

(function () {
  function make(rows, pal) {
    const h = rows.length, w = rows[0].length;
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const x = c.getContext('2d');
    rows.forEach((r, j) => {
      if (r.length !== w) console.warn('[sprite] row width mismatch', j, r);
      for (let i = 0; i < r.length; i++) {
        const col = pal[r[i]];
        if (!col) continue;
        x.fillStyle = col;
        x.fillRect(i, j, 1, 1);
      }
    });
    return c;
  }
  function silhouette(src, color) {
    const c = document.createElement('canvas');
    c.width = src.width; c.height = src.height;
    const x = c.getContext('2d');
    x.drawImage(src, 0, 0);
    x.globalCompositeOperation = 'source-in';
    x.fillStyle = color;
    x.fillRect(0, 0, c.width, c.height);
    return c;
  }
  // 1pxの縁取りを自動で付ける
  function outline(src, color) {
    const c = document.createElement('canvas');
    c.width = src.width + 2; c.height = src.height + 2;
    const x = c.getContext('2d');
    const s = silhouette(src, color || '#0b0a14');
    for (const [dx, dy] of [[0, 1], [2, 1], [1, 0], [1, 2]]) x.drawImage(s, dx, dy);
    x.drawImage(src, 1, 1);
    return c;
  }
  function add(name, rows, pal) {
    const img = outline(make(rows, pal));
    SPR[name] = { img, flash: silhouette(img, '#ffffff'), w: img.width, h: img.height };
  }

  /* ---------- 主人公：痩せた大学生
     ぼさっとした黒髪・笑顔／黄色いイラストTシャツ＋黒の長袖インナー
     ベージュのワイドパンツ／黒スニーカー／斜めがけの茶色いバッグ ---------- */
  const playerPal = {
    h: '#17141c', H: '#3a3446', s: '#f3c6a0', S: '#d9a27a', e: '#1a1a1a', m: '#8a3b30', t: '#ffffff',
    y: '#f7c531', k: '#1b1b22',
    p: '#fbeeb0', P: '#f7c4a8', o: '#ff8a3d', b: '#4fb3c9',
    c: '#e9e1cc', C: '#c9bc9f', n: '#1b1b22', w: '#f2f2f2', g: '#5b4433', G: '#8a6b52',
  };
  const body = [
    '....hhhhhh....',
    '...hhhhhhhh...',
    '..hhhhhhhhhh..',
    '..hhhHhhhhhh..',
    '..hhshhhhshh..',
    '..hssshhsssh..',
    '..hsessssesh..',
    '...ssssssss...',
    '...ssmttmss...',
    '....ssssss....',
    '.....SSSS.....',
    '...yykkkkyy...',
    '..kyyyyyykyk..',
    '..kyppPPkyyk..',
    '..kypPPkPoyk..',
    '..kyPbkbPoyk..',
    '..sypkPPPoys..',
    '...ykPPPoyy...',
    '.ggkccccccc...',
    '.Gggccccccc...',
    '.gggcccCccc...',
    '..gccc..ccc...',
    '...ccc..ccc...',
    '...cCc..cCc...',
  ];
  add('player1', body.concat([
    '...ccc..ccc...',
    '..nnnn..nnnn..',
    '..wwww..wwww..',
  ]), playerPal);
  add('player2', body.concat([
    '..nnnn..ccc...',
    '..wwww..nnnn..',
    '........wwww..',
  ]), playerPal);
  add('player3', body.concat([
    '...ccc..nnnn..',
    '..nnnn..wwww..',
    '..wwww........',
  ]), playerPal);
  // タイトル用：片手で上を指差すポーズ
  const pose = body.concat([
    '...ccc..ccc...',
    '..nnnn..nnnn..',
    '..wwww..wwww..',
  ]);
  Object.assign(pose, {
    1: '.s.hhhhhhhh...',
    2: '.shhhhhhhhhh..',
    3: 'sshhhHhhhhhh..',
    4: 'sshhshhhhshh..',
    5: '.khssshhsssh..',
    6: '.khsessssesh..',
    7: '.k.ssssssss...',
    8: '.k.ssmttmss...',
    9: '.k..ssssss....',
    10: '.k...SSSS.....',
    11: '.kkyykkkkyy...',
  });
  add('player_pose', pose, playerPal);

  /* ---------- ペンギン ---------- */
  const penRows = [
    '....kkkkkk....',
    '...kkkkkkkk...',
    '..kkwwkkwwkk..',
    '..kkwpkkpwkk..',
    '..kkkkookkkk..',
    '.kkkkwoowkkkk.',
    '..kwwwwwwwwk..',
    '.kkwwwwwwwwkk.',
    'kkkwwwwwwwwkkk',
    'kk.kwwwwwwk.kk',
    '...kwwwwwwk...',
    '...kkwwwwkk...',
    '....kkkkkk....',
    '...ooo..ooo...',
  ];
  add('penguin', penRows, { k: '#262a40', w: '#f5f7ff', p: '#111111', o: '#ffab2e' });
  add('slider', penRows, { k: '#2d4d8a', w: '#e8f3ff', p: '#111111', o: '#ff7b2e' });
  const empRows = penRows.slice();
  empRows[5] = '.kyykwoowkyyk.';
  add('emperor', empRows, { k: '#1c2030', w: '#fffdf2', p: '#111111', o: '#ffb52e', y: '#ffd23f' });

  /* ---------- サル ---------- */
  const monRows = [
    '....BBBBBB....',
    '...BbbbbbbB...',
    '.ffBbbbbbbBff.',
    '.ffbffffffbff.',
    '..bfeffffefb..',
    '..bffffffffb..',
    '..bffmmmmffb..',
    '...bbffffbb...',
    '..bbbbbbbbbb..',
    '.bbbffffffbbb.',
    'bb.bffffffb.bb',
    'b..bbffffbb..b',
    '...bbbbbbbb...',
    '...bb....bb...',
    '..BBB....BBB..',
  ];
  add('monkey', monRows, { B: '#4a2d14', b: '#8b5a2b', f: '#f1c79b', e: '#1a1a1a', m: '#c4524a' });
  add('macaque', monRows, { B: '#55524f', b: '#9a948c', f: '#ff7d7d', e: '#1a1a1a', m: '#a83232' });
  add('bigmon', monRows, { B: '#5a1f12', b: '#a0452d', f: '#f6c99b', e: '#1a1a1a', m: '#7a1c1c' });
  add('kingmon', monRows, { B: '#2f1d10', b: '#6b4a2a', f: '#ffb38a', e: '#ff2020', m: '#5a0f0f' });

  add('crown', [
    'y...yy...y',
    'yy.yyyy.yy',
    'yyyyyyyyyy',
    'yyryyyyryy',
    'yyyyyyyyyy',
  ], { y: '#ffd23f', r: '#ff3b5c' });

  /* ---------- 食べ物（3ランク） ---------- */
  add('onigiri', [
    '....w....',
    '...www...',
    '..wwwww..',
    '.wwwwwww.',
    '.wwwwwww.',
    'wwnnnnnww',
    'wwnnnnnww',
    '.wnnnnnw.',
  ], { w: '#ffffff', n: '#1f3d2b' });
  add('ramen', [
    '.llllllll.',
    'rrrrrrrrrr',
    '.wwwwwwww.',
    '.wrrrrrrw.',
    '.wwyyyyww.',
    '..wwwwww..',
    '..wyyyyw..',
    '..wwwwww..',
    '..rrrrrr..',
  ], { l: '#f4f4f4', r: '#e53935', w: '#fffdf5', y: '#ffc23f' });
  add('gyudon', [
    '.....pp.....',
    '..bbbbbbbb..',
    '.bobbbobbob.',
    'bbbobbbbobbb',
    'wwwwwwwwwwww',
    'RRRRRRRRRRRR',
    '.RRyRRRRyRR.',
    '..RRRRRRRR..',
    '...RRRRRR...',
    '....dddd....',
  ], { p: '#ff6f91', b: '#a0522d', o: '#f5e6a8', w: '#ffffff', R: '#c62828', y: '#ffd54f', d: '#7e1a1a' });

  /* ---------- その他アイテム ---------- */
  add('can', [
    '.ssss.',
    'gggggg',
    'gGGGGg',
    'gGkkGg',
    'gGkkGg',
    'gGGGGg',
    'gggggg',
    'gggggg',
    '.ssss.',
  ], { s: '#cfd8dc', g: '#39ff7a', G: '#1f8f46', k: '#111111' });
  add('router', [
    '..c......c..',
    '..c......c..',
    '..c......c..',
    'kkkkkkkkkkkk',
    'kggkbbkkkkkk',
    'kkkkkkkkkkkk',
  ], { c: '#6a6a7a', k: '#2d2d3a', g: '#39ff7a', b: '#22e4ff' });
  add('banana', [
    '......d',
    '.....yy',
    '....yy.',
    'y..yyy.',
    'yyyyy..',
    '.yyy...',
  ], { y: '#ffe14d', d: '#6b4a1a' });

  // DOM用（タイトルやリザルトでドット絵を表示する）
  SPR.url = function (name) {
    if (!SPR[name]) return '';
    if (!SPR[name]._url) SPR[name]._url = SPR[name].img.toDataURL();
    return SPR[name]._url;
  };
})();
