'use strict';
/* =========================================================
   画像スプライトの読み込み（リアル版）
   キャラ・食べ物・地面: ComfyUI（DreamShaper 8）で生成 → 背景除去
   武器アイテム: Blender で 3D モデリングしてレンダリング
   ========================================================= */
const SPR = {};
const IMG_LIST = {
  hero: 'assets/img/hero.png',
  penguin: 'assets/img/penguin.png', slider: 'assets/img/slider.png', bigpen: 'assets/img/bigpen.png', emperor: 'assets/img/emperor.png',
  monkey: 'assets/img/monkey.png', thrower: 'assets/img/thrower.png', bigmon: 'assets/img/bigmon.png', kingmon: 'assets/img/kingmon.png',
  onigiri: 'assets/img/onigiri.png', ramen: 'assets/img/ramen.png', gyudon: 'assets/img/gyudon.png',
  keycap: 'assets/img/keycap.png', controller: 'assets/img/controller.png', mouse: 'assets/img/mouse.png',
  capsule: 'assets/img/capsule.png', can: 'assets/img/can.png', banana: 'assets/img/banana.png', router: 'assets/img/router.png',
  grass: 'assets/img/grass.jpg', paving: 'assets/img/paving.jpg',
};
SPR.url = name => IMG_LIST[name] || '';

function loadAssets(onProgress) {
  const names = Object.keys(IMG_LIST);
  let done = 0;
  return Promise.all(names.map(name => new Promise(resolve => {
    const img = new Image();
    img.onload = () => {
      // 被弾時に白く光らせる用のシルエット
      const c = document.createElement('canvas');
      c.width = img.naturalWidth; c.height = img.naturalHeight;
      const x = c.getContext('2d');
      x.drawImage(img, 0, 0);
      x.globalCompositeOperation = 'source-in';
      x.fillStyle = '#ffffff';
      x.fillRect(0, 0, c.width, c.height);
      SPR[name] = { img, flash: c, w: img.naturalWidth, h: img.naturalHeight };
      onProgress && onProgress(++done, names.length);
      resolve();
    };
    img.onerror = () => {
      // 画像がない場合も遊べるように、色付きの丸で代用
      console.warn('[asset] missing', IMG_LIST[name]);
      const c = document.createElement('canvas');
      c.width = c.height = 64;
      const x = c.getContext('2d');
      x.fillStyle = '#c0c'; x.beginPath(); x.arc(32, 32, 30, 0, Math.PI * 2); x.fill();
      SPR[name] = { img: c, flash: c, w: 64, h: 64 };
      onProgress && onProgress(++done, names.length);
      resolve();
    };
    img.src = IMG_LIST[name];
  })));
}
