'use strict';
/* =========================================================
   サウンド（WebAudioで合成。音声ファイルは使わない）
   ========================================================= */
const Sound = (() => {
  let ac = null, master, sfx, music, noiseBuf;
  let muted = false;
  try { muted = localStorage.getItem('opus-tools-gs_muted') === '1'; } catch (_) { /* 保存できない環境 */ }
  let bgmTimer = null, step = 0, nextTime = 0, bgmMode = 0;
  const last = {};
  const gaps = { hit: 0.045, shoot: 0.06, pick: 0.035, kill: 0.05, laser: 0.1, boom: 0.09, hurt: 0.1, throw: 0.15, splash: 0.12 };
  const mtof = m => 440 * Math.pow(2, (m - 69) / 12);

  function init() {
    if (!ac) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      ac = new AC();
      master = ac.createGain(); master.gain.value = muted ? 0 : 0.5; master.connect(ac.destination);
      sfx = ac.createGain(); sfx.gain.value = 0.7; sfx.connect(master);
      music = ac.createGain(); music.gain.value = 0.3; music.connect(master);
      noiseBuf = ac.createBuffer(1, ac.sampleRate * 0.5, ac.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    if (ac.state === 'suspended') ac.resume();
  }

  function toneAt(t, f, dur, type, vol, f2, dest) {
    const o = ac.createOscillator(), g = ac.createGain();
    o.type = type || 'square';
    o.frequency.setValueAtTime(f, t);
    if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(dest || sfx);
    o.start(t); o.stop(t + dur + 0.02);
  }
  function tone(f, dur, type, vol, f2, delay) { toneAt(ac.currentTime + (delay || 0), f, dur, type, vol, f2, sfx); }
  function noiseAt(t, dur, vol, freq, ftype, dest) {
    const s = ac.createBufferSource(); s.buffer = noiseBuf;
    const f = ac.createBiquadFilter(); f.type = ftype || 'lowpass'; f.frequency.value = freq || 1200;
    const g = ac.createGain();
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(dest || sfx);
    s.start(t); s.stop(t + dur + 0.02);
  }
  function noise(dur, vol, freq, ftype, delay) { noiseAt(ac.currentTime + (delay || 0), dur, vol, freq, ftype, sfx); }

  function play(n, arg) {
    if (!ac || muted) return;
    const now = ac.currentTime;
    const gp = gaps[n];
    if (gp) { if (last[n] && now - last[n] < gp) return; last[n] = now; }
    switch (n) {
      case 'shoot': tone(1500, 0.035, 'square', 0.03, 900); noise(0.02, 0.05, 5000, 'highpass'); break;
      case 'hit': noise(0.05, 0.07, 2600); break;
      case 'kill': tone(560, 0.08, 'square', 0.045, 160); break;
      case 'pick': {
        const r = arg || 1, b = [0, 990, 1180, 1320][r];
        tone(b, 0.05, 'square', 0.04);
        if (r >= 2) tone(b * 1.26, 0.07, 'square', 0.045, null, 0.05);
        if (r >= 3) { tone(b * 1.5, 0.08, 'square', 0.05, null, 0.1); tone(b * 2, 0.16, 'square', 0.05, null, 0.15); }
        break;
      }
      case 'laser': tone(2000, 0.2, 'sawtooth', 0.05, 180); break;
      case 'throw': tone(260, 0.12, 'triangle', 0.08, 620); break;
      case 'shout': noise(0.3, 0.22, 700); tone(150, 0.3, 'sawtooth', 0.1, 70); break;
      case 'boom': noise(0.25, 0.2, 900); tone(130, 0.2, 'sine', 0.18, 40); break;
      case 'ssr': [0, 4, 7, 12, 16].forEach((s, i) => tone(660 * Math.pow(2, s / 12), 0.16, 'square', 0.06, null, i * 0.06)); break;
      case 'splash': noise(0.22, 0.12, 1800); break;
      case 'hurt': tone(230, 0.18, 'square', 0.12, 90); noise(0.12, 0.12, 900); break;
      case 'heal': [0, 7, 12].forEach((s, i) => tone(523 * Math.pow(2, s / 12), 0.12, 'triangle', 0.1, null, i * 0.07)); break;
      case 'levelup': [0, 4, 7, 12, 16, 19].forEach((s, i) => tone(523 * Math.pow(2, s / 12), 0.14, 'square', 0.06, null, i * 0.055)); break;
      case 'select': tone(990, 0.07, 'square', 0.06, 1480); break;
      case 'cursor': tone(700, 0.03, 'square', 0.04); break;
      case 'warning':
        for (let i = 0; i < 3; i++) { tone(440, 0.22, 'sawtooth', 0.08, null, i * 0.45); tone(330, 0.22, 'sawtooth', 0.08, null, i * 0.45 + 0.22); }
        break;
      case 'bossdie': noise(0.8, 0.3, 600); tone(200, 0.8, 'sawtooth', 0.12, 30); [0, 4, 7, 12].forEach((s, i) => tone(392 * Math.pow(2, s / 12), 0.2, 'square', 0.06, null, 0.5 + i * 0.1)); break;
      case 'gameover': [0, -3, -7, -12].forEach((s, i) => tone(392 * Math.pow(2, s / 12), 0.35, 'triangle', 0.12, null, i * 0.28)); break;
      case 'clear': [0, 4, 7, 12, 7, 12, 16, 19, 24].forEach((s, i) => tone(523 * Math.pow(2, s / 12), 0.2, 'square', 0.06, null, i * 0.11)); break;
    }
  }

  /* ---------- BGM（チップチューン風ループ） ---------- */
  const PROGS = [
    { bpm: 132, chords: [[45, 48, 52], [41, 45, 48], [48, 52, 55], [43, 47, 50]] }, // Am F C G
    { bpm: 152, chords: [[38, 41, 45], [46, 50, 53], [36, 40, 43], [45, 49, 52]] }, // Dm Bb C A（ボス）
  ];
  const BASS_STEPS = [0, 3, 6, 8, 11, 14];
  function playStep(s, t) {
    const pr = PROGS[bgmMode];
    const ch = pr.chords[Math.floor(s / 16) % 4];
    const st = s % 16;
    if (BASS_STEPS.includes(st)) toneAt(t, mtof(ch[0] - (st === 3 || st === 11 ? 0 : 12)), 0.12, 'triangle', 0.32, null, music);
    if (st % 2 === 0) {
      const idx = [0, 1, 2, 1, 2, 0, 1, 2][(st / 2) | 0];
      toneAt(t, mtof(ch[idx] + 24), 0.09, 'square', 0.045, null, music);
    }
    if (st % 4 === 0) toneAt(t, 150, 0.12, 'sine', 0.35, 45, music);
    if (st % 2 === 1) noiseAt(t, 0.03, 0.05, 7000, 'highpass', music);
    if (st === 4 || st === 12) noiseAt(t, 0.1, 0.12, 2200, 'bandpass', music);
    // ボス曲は上にリードを重ねる
    if (bgmMode === 1 && (st === 0 || st === 6 || st === 10)) toneAt(t, mtof(ch[2] + 24), 0.18, 'sawtooth', 0.03, null, music);
  }
  function schedule() {
    if (!ac) return;
    const spb = 60 / PROGS[bgmMode].bpm / 4;
    while (nextTime < ac.currentTime + 0.12) {
      playStep(step, nextTime);
      nextTime += spb;
      step = (step + 1) % 64;
    }
  }
  function startBgm(mode) {
    if (!ac) return;
    bgmMode = mode || 0;
    if (bgmTimer) return;
    step = 0; nextTime = ac.currentTime + 0.05;
    bgmTimer = setInterval(schedule, 25);
  }
  function setBgmMode(mode) { bgmMode = mode; }
  function stopBgm() { if (bgmTimer) { clearInterval(bgmTimer); bgmTimer = null; } }
  function toggleMute() {
    muted = !muted;
    try { localStorage.setItem('opus-tools-gs_muted', muted ? '1' : '0'); } catch (_) { /* noop */ }
    if (master) master.gain.value = muted ? 0 : 0.5;
    return muted;
  }
  /* ---------- ボイチャの声（chatterbox で生成した音声ファイル） ---------- */
  const voices = [];
  function loadVoices(n) {
    for (let i = 0; i < n; i++) {
      const a = new Audio(`assets/voice/shout${i}.mp3`);
      a.preload = 'auto';
      a.volume = 0.85;
      voices.push(a);
    }
  }
  function voice(i) {
    if (muted) return;
    const a = voices[i];
    if (!a) return;
    try {
      a.currentTime = 0;
      const pr = a.play();
      if (pr) pr.catch(() => {});
    } catch (_) { /* 再生できない環境 */ }
  }

  return { init, play, startBgm, stopBgm, setBgmMode, toggleMute, isMuted: () => muted, loadVoices, voice };
})();
