/* ==========================================================================
   sprites.js — Procedural Crisp Pixel-Art Sprite Baker & Cache
   ========================================================================== */
(function (global) {
  'use strict';

  const GS = (global.GS = global.GS || {});

  function bakeCanvas(rows, palette, pixelSize, options) {
    const opts = options || {};
    const h = rows.length;
    const w = rows[0].length;
    const canvas = document.createElement('canvas');
    canvas.width = w * pixelSize;
    canvas.height = h * pixelSize;
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = false;

    for (let y = 0; y < h; y++) {
      const row = rows[y];
      for (let x = 0; x < w; x++) {
        const ch = row[x];
        if (ch === '.' || ch === ' ') continue;
        const color = opts.flash ? '#ffffff' : palette[ch];
        if (!color) continue;
        const drawX = opts.flipX ? (w - 1 - x) * pixelSize : x * pixelSize;
        ctx.fillStyle = color;
        ctx.fillRect(drawX, y * pixelSize, pixelSize, pixelSize);
      }
    }
    return canvas;
  }

  function createSpriteSet(frames, palette, pixelSize) {
    return frames.map((rows) => ({
      right: bakeCanvas(rows, palette, pixelSize, { flipX: false, flash: false }),
      left: bakeCanvas(rows, palette, pixelSize, { flipX: true, flash: false }),
      flashRight: bakeCanvas(rows, palette, pixelSize, { flipX: false, flash: true }),
      flashLeft: bakeCanvas(rows, palette, pixelSize, { flipX: true, flash: true }),
    }));
  }

  /* ------------------------------------------------------------------------
     1. Protagonist: Skinny Male University Student (Photo-inspired Pixel Art)
        20x28 pixel grid — straight dark hair with wispy bangs, friendly smile,
        bright yellow anime-print T-shirt with black collar & sleeve trim,
        diagonal black strap + dark brown shoulder bag with pale blue accent,
        cream/off-white wide pants, black & white sneakers
     ------------------------------------------------------------------------ */
  const HERO_PALETTE = {
    H: '#171922', // straight black hair
    h: '#2f3445', // hair highlight
    S: '#f3ccb0', // skin
    s: '#dca98a', // skin shade
    E: '#1b1619', // eyes
    m: '#c47b6c', // gentle smile shadow
    W: '#ffffff', // smile teeth / sneaker white
    K: '#232634', // black collar, sleeve trim, bag strap, sneaker upper (readable on dark bg)
    k: '#12141c', // deeper black outline
    Y: '#f6c21e', // yellow T-shirt
    y: '#ffdc57', // yellow highlight
    o: '#df9514', // yellow shade / orange print accent
    A: '#ffe97d', // anime print blonde hair
    F: '#f8d2c6', // anime print face
    C: '#3bc8eb', // anime print cyan eyes
    R: '#e8456e', // anime print red/pink mouth & accent
    B: '#5d4233', // dark brown shoulder bag
    b: '#7c5c49', // bag highlight
    L: '#d2ebf2', // light blue-white accent on bag
    P: '#ede7d9', // cream/off-white wide pants
    p: '#d1c7b2', // pants shadow
  };

  const HERO_FRAME_0 = [
    '......HHHHHHHH......',
    '.....HHhHHHHHHH.....',
    '.....HHHHHHHHHH.....',
    '.....HSHHSHHSHH.....',
    '....SHSSSSSSSSHS....',
    '.....SSESSSSESS.....',
    '.....SSSSSSSSSS.....',
    '......SSmWWmSS......',
    '.......SSSSSS.......',
    '........sSSs........',
    '....yYYKKKKKKYYy....',
    '...KYYYKYAAAYYYYK...',
    '..KKYYYKAAAAAYYYKK..',
    '.SS.YYYKAFAAFYY.SS..',
    '.S..YYKYFCAFCYo..S..',
    '....YYKYFFRFFYo.....',
    '...LLYKYYYYYYYo.....',
    '..LLBBKYYYYYYYo.....',
    '..BBbBPPPPPPPP......',
    '..BBBBPPPPpPPP......',
    '...BB.PPPp.PPP......',
    '......PPPp.pPP......',
    '......PPPP.PPP......',
    '......PPPp.PPP......',
    '......PPpP.pPP......',
    '......PPPP.PPP......',
    '.....KKWW...WWKK....',
    '.....WWWW...WWWW....',
  ];

  const HERO_FRAME_1 = [
    '....................',
    '......HHHHHHHH......',
    '.....HHhHHHHHHH.....',
    '.....HHHHHHHHHH.....',
    '.S...HSHHSHHSHH.....',
    '.SS.SHSSSSSSSSHS....',
    '..S..SSESSSSESS.....',
    '..S..SSSSSSSSSS.....',
    '...S..SSmWWmSS......',
    '...K...SSSSSS.......',
    '...KY...sSSs........',
    '...KKYYKKKKKKYYy....',
    '....KYYKYAAAYYYYK...',
    '....YYYKAAAAAYYYKK..',
    '....YYYKAFAAFYY.SS..',
    '....YYKYFCAFCYo..S..',
    '...LLYKFFFRFFYo.....',
    '..LLBBKYYYYYYYo.....',
    '..BBbBPPPPPPPP......',
    '..BBBBPPPPpPPP......',
    '...BBPPPPP.PPPP.....',
    '.....PPPp...pPP.....',
    '.....PPPP...PPP.....',
    '.....PPPp...PPP.....',
    '....PPpP.....pPP....',
    '....KKWW.....WWKK...',
    '....WWWW.....WWWW...',
    '....................',
  ];

  /* ------------------------------------------------------------------------
     2. Enemies: Penguins (ペンギン)
     ------------------------------------------------------------------------ */
  const PENGUIN_PALETTE = {
    D: '#192438', // dark plumage
    d: '#2c3f60', // lighter plumage
    W: '#f4f8ff', // white belly
    w: '#d5e2f5', // belly shade
    E: '#0c1018', // eyes
    O: '#ff922b', // beak / feet
    o: '#d96b14', // beak shade
    R: '#ff4f64', // angry cheek / accent
  };

  const PENGUIN_FRAME_0 = [
    '....DDDDDD....',
    '...DDdDDDDD...',
    '..DDDDDDDDDD..',
    '..DDWWDDWWDD..',
    '..DDWEDDWEDD..',
    '..DDWWOOWWDD..',
    '..DDDDOODDDD..',
    '.dDDWWWWWWDDd.',
    '.dDWWWWWWWWDd.',
    '.DDWWWWWWWWDD.',
    '..DWWWWWWWWd..',
    '..DDWWWWWWDD..',
    '...DDwwwwDD...',
    '....DDDDDD....',
    '...OO....OO...',
    '..OOO....OOO..',
  ];

  const PENGUIN_FRAME_1 = [
    '..............',
    '....DDDDDD....',
    '...DDdDDDDD...',
    '..DDDDDDDDDD..',
    '..DDWWDDWWDD..',
    '..DDWEDDWEDD..',
    '..DDWWOOWWDD..',
    '.dDDDDOODDDDd.',
    'dDDWWWWWWWWDDd',
    '.DDWWWWWWWWDD.',
    '..DWWWWWWWWd..',
    '..DDWWWWWWDD..',
    '...DDwwwwDD...',
    '....OO..OO....',
    '...OOO..OOO...',
    '..............',
  ];

  // Sliding Penguin (ice-blue scarfed penguin + belly slide pose)
  const SLIDER_PALETTE = {
    D: '#1b3d63',
    d: '#3574b5',
    W: '#eef9ff',
    w: '#c5e2f8',
    E: '#0a101a',
    O: '#ff9e2c',
    F: '#ff4f64', // red scarf
    f: '#ff8a98',
  };

  const SLIDER_FRAME_0 = [
    '....DDDDDD....',
    '...DDdDDDDD...',
    '..DDDDDDDDDD..',
    '..DDWWDDWWDD..',
    '..DDWEDDWEDD..',
    '..DDWWOOWWDD..',
    '..FFFFFFFFFf..',
    '.dDFWWWWWWFDd.',
    '.dDWWWWWWWWDd.',
    '.DDWWWWWWWWDD.',
    '..DWWWWWWWWd..',
    '..DDWWWWWWDD..',
    '...DDwwwwDD...',
    '....DDDDDD....',
    '...OO....OO...',
    '..OOO....OOO..',
  ];

  const SLIDER_FRAME_1 = [
    '................',
    '....DDDDDD......',
    '...DDdDDDDD.....',
    '..DDDDDDDDDD....',
    '..DDWWDDWWDD....',
    '..DDWEDDWEDD....',
    '..DDWWOOWWDD....',
    '.dFFFFFFFFFFd...',
    'dDDFWWWWWWFDDd..',
    '.DDWWWWWWWWDD...',
    '..DWWWWWWWWd....',
    '..DDWWWWWWDD....',
    '...DDwwwwDD.....',
    '....OO..OO......',
    '...OOO..OOO.....',
    '................',
  ];

  const SLIDER_SLIDE_FRAME = [
    '................',
    '................',
    '................',
    '.....DDDDDDDD...',
    '...DDdDDDDDDDD..',
    '..DDDDDDDDWWWD..',
    '.OODDDDDDDWEWDOO',
    '.OODDdDDDDWWWOo.',
    '..FFFFWWWWWWWDD.',
    '...fFFWWWWWWWW..',
    '....WWWWWWWWw...',
    '.....wwwwwww....',
    '................',
    '................',
    '................',
    '................',
  ];

  // Emperor Penguin Boss
  const EMPEROR_PALETTE = {
    D: '#141a2b',
    d: '#283657',
    W: '#f7fbff',
    w: '#cfe0f5',
    E: '#ff385c', // glowing boss eyes
    O: '#ff9b26',
    Y: '#ffd447', // golden crown & cheek
    y: '#e6a800',
    R: '#ff3b5c', // crown gem
  };

  const EMPEROR_FRAME_0 = [
    '....Y..Y..Y.....',
    '....YYYYYYY.....',
    '....YyRYRyY.....',
    '...DDDDDDDDD....',
    '..DDdDDDDDDdD...',
    '..DDYYDDDYYDD...',
    '..DDWWDDDWWDD...',
    '..DDWEDDDWEDD...',
    '..DDWWOOOWWDD...',
    '.dDDDDOOODDDDd..',
    '.dDDWWWWWWWDDd..',
    'dDDWWWWWWWWWDDd.',
    '.DDWWWWWWWWWDD..',
    '.DDWWWWWWWWWDD..',
    '..DDWWWWWWWDD...',
    '...DDwwwwwDD....',
    '....DDDDDDD.....',
    '...OOO...OOO....',
  ];

  const EMPEROR_FRAME_1 = [
    '................',
    '....Y..Y..Y.....',
    '....YYYYYYY.....',
    '....YyRYRyY.....',
    '...DDDDDDDDD....',
    '..DDdDDDDDDdD...',
    '..DDYYDDDYYDD...',
    '..DDWWDDDWWDD...',
    '..DDWEDDDWEDD...',
    'dDDDWWOOOWWDDDd.',
    'dDDDDOOODDDDDDd.',
    '.DDWWWWWWWWWDD..',
    '.DDWWWWWWWWWDD..',
    '..DDWWWWWWWDD...',
    '..DDWWWWWWWDD...',
    '...DDwwwwwDD....',
    '....OOO.OOO.....',
    '................',
  ];

  /* ------------------------------------------------------------------------
     3. Enemies: Monkeys (サル)
     ------------------------------------------------------------------------ */
  const MONKEY_PALETTE = {
    B: '#7a441e', // dark brown fur
    b: '#a66332', // mid brown fur
    T: '#f0c896', // tan face & belly
    t: '#d4a672', // tan shade
    E: '#14100d', // eyes
    M: '#3d2010', // mouth
  };

  const MONKEY_FRAME_0 = [
    '....BBBBBB......',
    '..TTBbBBbBTT....',
    '.TBBTTTTTTBBT...',
    '..BBTEBTETBB....',
    '..BBTTTTTTBB....',
    '...BBTMMTBB.....',
    '....BBBBBB....B.',
    '...bBBTTBBb....B',
    '..bBTTTTTTBb...B',
    '..BBTTTTTTBB..B.',
    '..T.BBTTBB.T.B..',
    '....BBBBBBBBB...',
    '...BBB..BBB.....',
    '...BB....BB.....',
    '..TTT....TTT....',
    '................',
  ];

  const MONKEY_FRAME_1 = [
    '................',
    '....BBBBBB......',
    '..TTBbBBbBTT....',
    '.TBBTTTTTTBBT...',
    '..BBTEBTETBB....',
    '..BBTTTTTTBB..B.',
    '...BBTMMTBB....B',
    '..T.BBBBBB.T...B',
    '..bBBTTTTBBb..B.',
    '...BTTTTTTB..B..',
    '....BBTTBBBBB...',
    '....BBBBBB......',
    '..BBB....BBB....',
    '..TTT....TTT....',
    '................',
    '................',
  ];

  // Banana-Toss Monkey (red bandana!)
  const THROW_MONKEY_PALETTE = Object.assign({}, MONKEY_PALETTE, {
    R: '#e63946',
    r: '#ff7582',
    Y: '#ffe14d',
  });

  const THROW_MONKEY_FRAME_0 = [
    '....RRRRRR......',
    '..TTRrRRrRTT....',
    '.TBBTTTTTTBBT...',
    '..BBTEBTETBB....',
    '..BBTTTTTTBB....',
    '...BBTMMTBB...Y.',
    '....BBBBBB...YY.',
    '...bBBTTBBb..Y..',
    '..bBTTTTTTBbB...',
    '..BBTTTTTTBB....',
    '..T.BBTTBB.T....',
    '....BBBBBB......',
    '...BBB..BBB.....',
    '...BB....BB.....',
    '..TTT....TTT....',
    '................',
  ];

  const THROW_MONKEY_FRAME_1 = [
    '................',
    '....RRRRRR......',
    '..TTRrRRrRTT....',
    '.TBBTTTTTTBBT...',
    '..BBTEBTETBB..Y.',
    '..BBTTTTTTBB.YY.',
    '...BBTMMTBB..Y..',
    '..T.BBBBBB.T....',
    '..bBBTTTTBBb....',
    '...BTTTTTTB.....',
    '....BBTTBB......',
    '....BBBBBB......',
    '..BBB....BBB....',
    '..TTT....TTT....',
    '................',
    '................',
  ];

  // Boss Monkey (Silverback King Ape)
  const BOSS_MONKEY_PALETTE = {
    B: '#2a2229',
    b: '#4d414c',
    G: '#8f8899', // silverback fur
    T: '#dfb38a',
    E: '#ff3b5c',
    M: '#26141a',
    Y: '#ffd447',
    W: '#ffffff',
  };

  const BOSS_MONKEY_FRAME_0 = [
    '.....Y..Y..Y....',
    '.....YYYYYYY....',
    '...TTBBBBBBBTT..',
    '..TBBbTTTTTbBBT.',
    '..BBTTEEBTTEEBB.',
    '..BBBTTTTTTTBBB.',
    '...BBTWMWMWTBB..',
    '..GGGGBBBBBGGGG.',
    '.GGbBBTTTTTBBbGG',
    '.GBBBBTTTTTBBBBG',
    '.BBBBBTTTTTBBBBB',
    '.BB.BBBBBBBBB.BB',
    '.TT.BBBBBBBBB.TT',
    '....BBBB.BBBB...',
    '...BBBB...BBBB..',
    '..TTTT.....TTTT.',
  ];

  const BOSS_MONKEY_FRAME_1 = [
    '................',
    '.....Y..Y..Y....',
    '.....YYYYYYY....',
    '...TTBBBBBBBTT..',
    '..TBBbTTTTTbBBT.',
    '..BBTTEEBTTEEBB.',
    '..BBBTTTTTTTBBB.',
    '.TTBBTWMWMWTBBTT',
    '.GGbBBBBBBBBBGG.',
    '.GBBBBTTTTTBBBBG',
    '..BBBBTTTTTBBBB.',
    '...BBBBBBBBBBB..',
    '...BBBB...BBBB..',
    '..BBBB.....BBBB.',
    '..TTTT.....TTTT.',
    '................',
  ];

  /* ------------------------------------------------------------------------
     4. Food Drops (3 Ranks)
     ------------------------------------------------------------------------ */
  // Rank 1: コンビニおにぎり (Onigiri)
  const FOOD1_PALETTE = {
    O: '#1a2030', // outline
    W: '#ffffff', // rice
    w: '#dce6f5', // rice shade
    N: '#182b20', // nori seaweed
    n: '#294736', // nori highlight
    R: '#ff5a63', // salmon/ume filling peek
  };
  const FOOD1_GRID = [
    '.....OO.....',
    '....OWWO....',
    '...OWRRWO...',
    '..OWWWWWWO..',
    '..OWWWWWwO..',
    '.OWWWNNWWwO.',
    '.OWWNnnNWwO.',
    '.OWWNNNNWwO.',
    'OWWWNNNNWWwO',
    'OwwwNNNNwwwO',
    '.OOOOOOOOOO.',
    '............',
  ];

  // Rank 2: 特盛カップ麺 (Cup Ramen)
  const FOOD2_PALETTE = {
    O: '#1a1e2e',
    W: '#f7f8fc',
    w: '#d5dced',
    R: '#e63946',
    r: '#ff6b78',
    Y: '#ffd447', // noodles
    y: '#e09f24',
    G: '#5ce67a', // negi/green onion
    C: '#8ef5ff', // steam
  };
  const FOOD2_GRID = [
    '...C...C....',
    '..C...C.....',
    '.OOOOOOOOOO.',
    'OYYYYGYyYYYO',
    '.OOOOOOOOOO.',
    '.OWRRRRRRwO.',
    '.OWRrrrrRwO.',
    '..OWWWWWwO..',
    '..ORRRRRRO..',
    '..OWWWWWwO..',
    '...OWWWWwO..',
    '...OOOOOO...',
  ];

  // Rank 3: 学食カツカレー特盛 (Deluxe Katsu Curry)
  const FOOD3_PALETTE = {
    O: '#1e1820',
    P: '#fff8e8', // plate
    p: '#d9ccb2', // plate shadow
    W: '#ffffff', // rice
    w: '#e2e6f0',
    C: '#804012', // curry roux
    c: '#a85a1e', // curry highlight
    K: '#f0a629', // tonkatsu crust
    k: '#ffd166', // crispy highlight
    R: '#ff3b52', // fukujinzuke
    G: '#62e873', // parsley/cabbage
  };
  const FOOD3_GRID = [
    '....OOOOOO....',
    '..OOWWWWWWOO..',
    '.OWWWWWWkkkKO.',
    'OPWWWWWWKkkKPO',
    'OPWWWCCCKKKKPO',
    'OPWWCcCCcCKKPO',
    'OPRRCCCCcCCCPO',
    'OPpCCCCCCCcpPO',
    '.OpPPPPPPPPpO.',
    '..OOOOOOOOOO..',
  ];

  /* ------------------------------------------------------------------------
     5. Projectiles & Skill Visuals
     ------------------------------------------------------------------------ */
  const CURSOR_PALETTE = {
    O: '#091426',
    W: '#ffffff',
    C: '#4de8ff',
  };
  const CURSOR_GRID = [
    'OO......',
    'OWO.....',
    'OWCO....',
    'OWCCO...',
    'OWCCCO..',
    'OWCCWOO.',
    'OWWO....',
    'O.OWO...',
    '...OO...',
  ];

  const MONITOR_PALETTE = {
    O: '#141928',
    C: '#4de8ff',
    M: '#ff4fd8',
    L: '#72ff7a',
    W: '#ffffff',
    G: '#35405e',
  };
  const MONITOR_GRID = [
    'OOOOOOOOOOOO',
    'OCCCCCCCCCCO',
    'OCWWWWWWWWCO',
    'OCWMMLLMMWCO',
    'OCWCCMMCCWCO',
    'OCWWWWWWWWCO',
    'OCCCCCCCCCCO',
    'OOOOOOOOOOOO',
    '....OGGO....',
    '..OOGGGGOO..',
  ];

  const ENERGY_PALETTE = {
    O: '#101820',
    G: '#5cff6d',
    g: '#1db954',
    D: '#1e2738',
    S: '#cfd8e8',
  };
  const ENERGY_GRID = [
    '..SSSS..',
    '.ODDDDO.',
    '.ODGGDO.',
    '.ODgGDO.',
    '.ODGGDO.',
    '.ODgGDO.',
    '.ODDDDO.',
    '..SSSS..',
  ];

  const CONTROLLER_PALETTE = {
    O: '#111626',
    D: '#2b344d',
    d: '#435073',
    C: '#4de8ff',
    M: '#ff4fd8',
    G: '#72ff7a',
    Y: '#ffd447',
  };
  const CONTROLLER_GRID = [
    '..OOOOOOOO..',
    '.ODDDDDDDDO.',
    'ODdCDDDDMdDO',
    'ODCCDDDDGYDO',
    'ODdCDDDDDdDO',
    'ODDDDOODDDDO',
    '.OO......OO.',
  ];

  const BANANA_PALETTE = {
    O: '#3a2608',
    Y: '#ffe44d',
    y: '#f0b41f',
    B: '#6b4214',
  };
  const BANANA_GRID = [
    '.....BB.',
    '....OYYO',
    '...OYYyO',
    '..OYYyO.',
    '.OYYyO..',
    'OYYyO...',
    'OBOO....',
  ];

  GS.Sprites = {};

  GS.initSprites = function initSprites() {
    GS.Sprites.hero = createSpriteSet([HERO_FRAME_0, HERO_FRAME_1], HERO_PALETTE, 2);
    GS.Sprites.penguin = createSpriteSet([PENGUIN_FRAME_0, PENGUIN_FRAME_1], PENGUIN_PALETTE, 3);
    GS.Sprites.penguinSlider = createSpriteSet([SLIDER_FRAME_0, SLIDER_FRAME_1], SLIDER_PALETTE, 3);
    GS.Sprites.penguinSliding = createSpriteSet([SLIDER_SLIDE_FRAME], SLIDER_PALETTE, 3);
    GS.Sprites.penguinBoss = createSpriteSet([EMPEROR_FRAME_0, EMPEROR_FRAME_1], EMPEROR_PALETTE, 4);

    GS.Sprites.monkey = createSpriteSet([MONKEY_FRAME_0, MONKEY_FRAME_1], MONKEY_PALETTE, 3);
    GS.Sprites.monkeyThrow = createSpriteSet([THROW_MONKEY_FRAME_0, THROW_MONKEY_FRAME_1], THROW_MONKEY_PALETTE, 3);
    GS.Sprites.monkeyBoss = createSpriteSet([BOSS_MONKEY_FRAME_0, BOSS_MONKEY_FRAME_1], BOSS_MONKEY_PALETTE, 4);

    GS.Sprites.food1 = bakeCanvas(FOOD1_GRID, FOOD1_PALETTE, 2);
    GS.Sprites.food2 = bakeCanvas(FOOD2_GRID, FOOD2_PALETTE, 2);
    GS.Sprites.food3 = bakeCanvas(FOOD3_GRID, FOOD3_PALETTE, 3);

    GS.Sprites.cursor = bakeCanvas(CURSOR_GRID, CURSOR_PALETTE, 2);
    GS.Sprites.monitor = bakeCanvas(MONITOR_GRID, MONITOR_PALETTE, 2);
    GS.Sprites.energy = bakeCanvas(ENERGY_GRID, ENERGY_PALETTE, 2);
    GS.Sprites.controller = bakeCanvas(CONTROLLER_GRID, CONTROLLER_PALETTE, 2);
    GS.Sprites.banana = bakeCanvas(BANANA_GRID, BANANA_PALETTE, 2);
  };

  GS.renderTitlePreviews = function renderTitlePreviews() {
    function drawPreview(canvasId, spriteImg) {
      const c = document.getElementById(canvasId);
      if (!c || !spriteImg) return;
      const ctx = c.getContext('2d');
      ctx.imageSmoothingEnabled = false;
      ctx.clearRect(0, 0, c.width, c.height);
      const scale = Math.min((c.width - 8) / spriteImg.width, (c.height - 8) / spriteImg.height);
      const dw = spriteImg.width * scale;
      const dh = spriteImg.height * scale;
      ctx.drawImage(spriteImg, (c.width - dw) / 2, (c.height - dh) / 2, dw, dh);
    }

    drawPreview('preview-hero', GS.Sprites.hero[0].right);
    drawPreview('preview-penguin', GS.Sprites.penguin[0].right);
    drawPreview('preview-monkey', GS.Sprites.monkey[0].left);
    drawPreview('preview-food1', GS.Sprites.food1);
    drawPreview('preview-food2', GS.Sprites.food2);
    drawPreview('preview-food3', GS.Sprites.food3);
  };
})(window);
