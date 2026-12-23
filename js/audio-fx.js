// QUIZVERSE — Upgraded Web Audio API Sound Effects, Fantasy Background Music & Confetti
// Zero external audio files required — synthesized cleanly in the browser.

const audioFx = {
  enabled: true,
  musicEnabled: false,
  sfxVolume: 0.75,
  musicVolume: 0.25,
  calmMode: false,
  ctx: null,
  musicTimer: null,
  musicStep: 0,
  lastPlayed: {}
};

const MUSIC_NOTES = [
  261.63, 329.63, 392.00, 523.25,
  293.66, 349.23, 440.00, 587.33,
  246.94, 293.66, 392.00, 493.88,
  261.63, 329.63, 392.00, 440.00
];

function getAudioCtx() {
  if (!audioFx.ctx) {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (AudioCtx) audioFx.ctx = new AudioCtx();
  }
  if (audioFx.ctx && audioFx.ctx.state === 'suspended') {
    audioFx.ctx.resume().catch(() => {});
  }
  return audioFx.ctx;
}

function canPlay(key, cooldownMs = 70) {
  const now = performance.now();
  if (audioFx.lastPlayed[key] && now - audioFx.lastPlayed[key] < cooldownMs) return false;
  audioFx.lastPlayed[key] = now;
  return true;
}

function playTone(freq, duration = 0.14, type = 'sine', baseVol = 0.12, delay = 0, isMusic = false) {
  const enabled = isMusic ? audioFx.musicEnabled : audioFx.enabled;
  if (!enabled) return;
  const ctx = getAudioCtx();
  if (!ctx) return;

  const volScale = isMusic ? audioFx.musicVolume : audioFx.sfxVolume;
  const finalVol = Math.max(0.001, baseVol * volScale);

  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, ctx.currentTime + delay);

  gain.gain.setValueAtTime(finalVol, ctx.currentTime + delay);
  gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + delay + duration);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(ctx.currentTime + delay);
  osc.stop(ctx.currentTime + delay + duration);
}

function startMusicLoop() {
  stopMusicLoop();
  if (!audioFx.musicEnabled) return;
  audioFx.musicTimer = setInterval(() => {
    if (!audioFx.musicEnabled || document.hidden) return;
    const freq = MUSIC_NOTES[audioFx.musicStep % MUSIC_NOTES.length];
    playTone(freq, 0.52, 'sine', 0.14, 0, true);
    if (audioFx.musicStep % 4 === 0) {
      playTone(freq / 2, 1.1, 'triangle', 0.11, 0, true);
    }
    audioFx.musicStep++;
  }, 460);
}

function stopMusicLoop() {
  if (audioFx.musicTimer) {
    clearInterval(audioFx.musicTimer);
    audioFx.musicTimer = null;
  }
}

window.QUIZVERSE_SFX = {
  click()     { if (canPlay('click', 60)) playTone(520, 0.065, 'triangle', 0.09); },
  hover()     { if (canPlay('hover', 90)) playTone(660, 0.035, 'sine', 0.03); },
  select()    { if (canPlay('select', 70)) playTone(587, 0.09, 'triangle', 0.11); },
  join()      { if (!canPlay('join', 120)) return; playTone(523, 0.12, 'sine', 0.11, 0); playTone(659, 0.16, 'sine', 0.11, 0.09); },
  qStart()    { if (!canPlay('qStart', 200)) return; playTone(440, 0.12, 'triangle', 0.12, 0); playTone(554, 0.12, 'triangle', 0.12, 0.1); playTone(659, 0.24, 'triangle', 0.12, 0.2); },
  lock()      { if (canPlay('lock', 120)) playTone(380, 0.1, 'square', 0.07); },
  correct()   { if (!canPlay('correct', 180)) return; [523, 659, 784].forEach((n, i) => playTone(n, 0.18, 'triangle', 0.12, i * 0.08)); },
  incorrect() { if (!canPlay('incorrect', 180)) return; playTone(310, 0.14, 'sine', 0.09, 0); playTone(260, 0.2, 'sine', 0.09, 0.1); },
  powerup()   { if (!canPlay('powerup', 180)) return; [587, 740, 880, 1174].forEach((n, i) => playTone(n, 0.16, 'triangle', 0.12, i * 0.06)); },
  levelUp()   { if (!canPlay('levelUp', 220)) return; [440, 554, 659, 880].forEach((n, i) => playTone(n, 0.2, 'sine', 0.13, i * 0.09)); },
  reveal()    { if (!canPlay('reveal', 180)) return; playTone(587, 0.15, 'sine', 0.12, 0); playTone(880, 0.3, 'sine', 0.14, 0.12); },
  victory()   {
    if (!canPlay('victory', 400)) return;
    const notes = [523, 659, 784, 1046, 784, 1046];
    notes.forEach((n, i) => playTone(n, i === notes.length - 1 ? 0.55 : 0.22, 'triangle', 0.13, i * 0.11));
  },
  toggle() {
    audioFx.enabled = !audioFx.enabled;
    const btn = document.getElementById('btn-toggle-sfx');
    if (btn) btn.textContent = audioFx.enabled ? '🔊 SFX: ON' : '🔇 SFX: OFF';
    if (audioFx.enabled) this.click();
  },
  toggleMusic() {
    audioFx.musicEnabled = !audioFx.musicEnabled;
    const btn = document.getElementById('btn-toggle-music');
    if (btn) btn.textContent = audioFx.musicEnabled ? '🎵 Music: ON' : '🎵 Music: OFF';
    if (audioFx.musicEnabled) {
      getAudioCtx();
      startMusicLoop();
    } else {
      stopMusicLoop();
    }
  },
  toggleCalmMode() {
    audioFx.calmMode = !audioFx.calmMode;
    document.body.classList.toggle('calm-mode', audioFx.calmMode);
    const btn = document.getElementById('btn-toggle-calm');
    if (btn) btn.textContent = audioFx.calmMode ? '🧘 Calm: ON' : '✨ FX: ON';
  },
  setSfxVolume(v) { audioFx.sfxVolume = Math.max(0, Math.min(1, Number(v))); },
  setMusicVolume(v) { audioFx.musicVolume = Math.max(0, Math.min(1, Number(v))); }
};

// Lightweight CSS/DOM Confetti Burst (automatically cleaned up)
window.launchConfetti = function (count = 55) {
  if (audioFx.calmMode) count = Math.min(12, count);
  const colors = ['#ffd94a', '#48e5ff', '#ff6bd6', '#38f2a2', '#a98bff', '#ffffff'];
  const wrap = document.createElement('div');
  wrap.className = 'confetti-wrap';
  wrap.setAttribute('aria-hidden', 'true');

  for (let i = 0; i < count; i++) {
    const piece = document.createElement('span');
    piece.className = 'confetti-piece';
    piece.style.left = (Math.random() * 100) + 'vw';
    piece.style.backgroundColor = colors[i % colors.length];
    piece.style.animationDuration = (2.1 + Math.random() * 2.1) + 's';
    piece.style.animationDelay = (Math.random() * 0.5) + 's';
    piece.style.transform = `rotate(${Math.random() * 360}deg)`;
    wrap.appendChild(piece);
  }

  document.body.appendChild(wrap);
  setTimeout(() => wrap.remove(), 5000);
};

// Register PWA Service Worker (works on https:// GitHub Pages and localhost)
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./js/service-worker.js').catch(() => {});
  });
}

document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    stopMusicLoop();
  } else if (audioFx.musicEnabled) {
    startMusicLoop();
  }
});

document.addEventListener('DOMContentLoaded', () => {
  const pills = document.querySelector('.status-pills');
  if (pills) {
    if (!document.getElementById('btn-toggle-sfx')) {
      const btn = document.createElement('button');
      btn.id = 'btn-toggle-sfx';
      btn.type = 'button';
      btn.className = 'pill';
      btn.style.cursor = 'pointer';
      btn.style.background = 'rgba(255,217,74,0.12)';
      btn.style.color = 'var(--gold)';
      btn.textContent = '🔊 SFX: ON';
      btn.addEventListener('click', () => window.QUIZVERSE_SFX.toggle());
      pills.appendChild(btn);
    }
    if (!document.getElementById('btn-toggle-music')) {
      const mBtn = document.createElement('button');
      mBtn.id = 'btn-toggle-music';
      mBtn.type = 'button';
      mBtn.className = 'pill';
      mBtn.style.cursor = 'pointer';
      mBtn.style.background = 'rgba(72,229,255,0.12)';
      mBtn.style.color = 'var(--cyan)';
      mBtn.textContent = '🎵 Music: OFF';
      mBtn.addEventListener('click', () => window.QUIZVERSE_SFX.toggleMusic());
      pills.appendChild(mBtn);
    }
    if (!document.getElementById('btn-toggle-calm')) {
      const cBtn = document.createElement('button');
      cBtn.id = 'btn-toggle-calm';
      cBtn.type = 'button';
      cBtn.className = 'pill';
      cBtn.style.cursor = 'pointer';
      cBtn.style.background = 'rgba(169,139,255,0.14)';
      cBtn.style.color = '#d9ccff';
      cBtn.textContent = '✨ FX: ON';
      cBtn.addEventListener('click', () => window.QUIZVERSE_SFX.toggleCalmMode());
      pills.appendChild(cBtn);
    }
  }

  // Unlock audio on first gesture & hook SFX onto buttons
  document.body.addEventListener('click', e => {
    const btn = e.target.closest('button');
    if (!btn) return;
    if (btn.id === 'btn-start-game' || btn.id === 'btn-t-next') {
      window.QUIZVERSE_SFX.qStart();
    } else if (btn.id === 'btn-t-reveal') {
      window.QUIZVERSE_SFX.reveal();
    } else if (btn.id === 'btn-t-lock') {
      window.QUIZVERSE_SFX.lock();
    } else if (btn.id === 'btn-student-join') {
      window.QUIZVERSE_SFX.join();
    } else if (btn.classList.contains('student-choice-btn')) {
      window.QUIZVERSE_SFX.select();
    } else if (btn.classList.contains('qv-pu-chip')) {
      window.QUIZVERSE_SFX.powerup();
    } else if (!['btn-toggle-sfx', 'btn-toggle-music', 'btn-toggle-calm'].includes(btn.id)) {
      window.QUIZVERSE_SFX.click();
    }
  });

  if (typeof window.renderFinalResultsScreen === 'function') {
    const origResults = window.renderFinalResultsScreen;
    window.renderFinalResultsScreen = async function () {
      await origResults();
      window.QUIZVERSE_SFX.victory();
      window.launchConfetti(65);
    };
  }
});
