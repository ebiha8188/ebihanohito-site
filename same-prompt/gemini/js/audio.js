/* ==========================================================================
   audio.js — Procedural Web Audio Chiptune SFX & Subtle BGM Engine
   ========================================================================== */
(function (global) {
  'use strict';

  const GS = (global.GS = global.GS || {});

  class SoundEngine {
    constructor() {
      this.ctx = null;
      this.muted = false;
      this.bgmTimer = null;
      this.bgmStep = 0;
      this.bgmActive = false;
      this.lastHitTime = 0;
      this.lastPickupTime = 0;
    }

    unlock() {
      if (!this.ctx) {
        const AudioCtx = global.AudioContext || global.webkitAudioContext;
        if (!AudioCtx) return;
        this.ctx = new AudioCtx();
      }
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
    }

    toggleMute() {
      this.muted = !this.muted;
      if (this.muted) {
        this.stopBgm();
      } else if (this.bgmActive) {
        this._scheduleBgmLoop();
      }
      return this.muted;
    }

    playTone(freq, duration, type, volume, slideToFreq) {
      if (this.muted || !this.ctx) return;
      try {
        const now = this.ctx.currentTime;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = type || 'square';
        osc.frequency.setValueAtTime(freq, now);
        if (slideToFreq) {
          osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideToFreq), now + duration);
        }
        gain.gain.setValueAtTime(volume || 0.08, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start(now);
        osc.stop(now + duration + 0.01);
      } catch (_) {
        // Ignore audio errors when context is unavailable
      }
    }

    sfxShoot() {
      this.playTone(760, 0.055, 'square', 0.045, 420);
    }

    sfxKeySlam() {
      this.playTone(170, 0.14, 'sawtooth', 0.09, 55);
      this.playTone(520, 0.09, 'square', 0.05, 240);
    }

    sfxZap() {
      this.playTone(1180, 0.08, 'sawtooth', 0.06, 260);
    }

    sfxSplash() {
      this.playTone(340, 0.13, 'triangle', 0.07, 130);
    }

    sfxHit() {
      const now = performance.now();
      if (now - this.lastHitTime < 45) return;
      this.lastHitTime = now;
      this.playTone(230 + Math.random() * 60, 0.045, 'triangle', 0.045, 110);
    }

    sfxKill() {
      this.playTone(320, 0.07, 'square', 0.055, 580);
    }

    sfxPickup(rank) {
      const now = performance.now();
      if (now - this.lastPickupTime < 35 && rank === 1) return;
      this.lastPickupTime = now;

      if (rank === 1) {
        this.playTone(587, 0.06, 'sine', 0.065, 880);
      } else if (rank === 2) {
        this.playTone(659, 0.07, 'triangle', 0.08, 988);
        setTimeout(() => this.playTone(988, 0.08, 'triangle', 0.07, 1318), 55);
      } else {
        // Rank 3 Deluxe feast fanfare
        [523, 659, 784, 1046].forEach((f, i) => {
          setTimeout(() => this.playTone(f, 0.11, 'square', 0.07), i * 55);
        });
      }
    }

    sfxHurt() {
      this.playTone(165, 0.18, 'sawtooth', 0.11, 68);
    }

    sfxLevelUp() {
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((n, idx) => {
        setTimeout(() => this.playTone(n, 0.14, 'square', 0.075), idx * 70);
      });
    }

    sfxBossWarning() {
      [220, 185, 220, 185].forEach((n, idx) => {
        setTimeout(() => this.playTone(n, 0.16, 'sawtooth', 0.085), idx * 170);
      });
    }

    sfxGameOver() {
      const notes = [392, 349.23, 311.13, 261.63];
      notes.forEach((n, idx) => {
        setTimeout(() => this.playTone(n, 0.24, 'sawtooth', 0.075), idx * 180);
      });
    }

    sfxClear() {
      const notes = [523.25, 659.25, 783.99, 1046.5, 987.77, 1046.5, 1318.5];
      notes.forEach((n, idx) => {
        setTimeout(() => this.playTone(n, 0.16, 'square', 0.075), idx * 105);
      });
    }

    startBgm() {
      this.bgmActive = true;
      if (this.muted) return;
      this._scheduleBgmLoop();
    }

    _scheduleBgmLoop() {
      if (this.bgmTimer) clearInterval(this.bgmTimer);
      // Upbeat late-night chiptune bass + arpeggio (140 BPM eighth notes ~214ms)
      const bassLine = [110, 110, 130.8, 146.8, 98, 98, 110, 130.8, 87.3, 87.3, 98, 110, 130.8, 146.8, 164.8, 146.8];
      const leadLine = [440, 0, 523.2, 659.2, 587.3, 0, 523.2, 440, 392, 0, 440, 523.2, 659.2, 587.3, 523.2, 0];

      this.bgmTimer = setInterval(() => {
        if (this.muted || !this.bgmActive || !this.ctx || this.ctx.state !== 'running') return;
        const i = this.bgmStep % bassLine.length;
        this.playTone(bassLine[i], 0.12, 'triangle', 0.032);
        if (leadLine[i] > 0) {
          this.playTone(leadLine[i], 0.09, 'square', 0.018);
        }
        this.bgmStep++;
      }, 215);
    }

    stopBgm() {
      if (this.bgmTimer) {
        clearInterval(this.bgmTimer);
        this.bgmTimer = null;
      }
    }

    pauseBgmFlag() {
      this.bgmActive = false;
      this.stopBgm();
    }
  }

  GS.audio = new SoundEngine();
})(window);
