// QUIZVERSE — Complete Live Game Screen Engine
// Safe version: Join & Lobby screens scroll normally; full-screen applies ONLY to live questions.
// Includes: Fixed End Game broadcast + Backup Game-End Sync + Mid-Game Reconnect Sync.

const GAME_SYMBOLS = [
  { label: '★', cls: 'sym-star', bg: 'rgba(255, 217, 74, 0.16)', border: '#ffd94a' },
  { label: '◆', cls: 'sym-diamond', bg: 'rgba(72, 229, 255, 0.16)', border: '#48e5ff' },
  { label: '⚡', cls: 'sym-lightning', bg: 'rgba(255, 107, 214, 0.16)', border: '#ff6bd6' },
  { label: '☾', cls: 'sym-moon', bg: 'rgba(169, 139, 255, 0.16)', border: '#a98bff' }
];

const FALLBACK_POWERUPS = [
  { type: 'double_points', name: 'Double Points', icon: '✖️2️⃣', cost: 50, desc: 'Doubles game points for the next correct answer.' },
  { type: 'bonus_coins',   name: 'Bonus Coins',   icon: '🪙',   cost: 30, desc: 'Instantly adds +40 extra Bonus Coins.' },
  { type: 'shield',        name: 'Shield',        icon: '🛡️',  cost: 40, desc: 'Protects against a defined point penalty.' },
  { type: 'lucky_star',    name: 'Lucky Star',    icon: '🌟',   cost: 60, desc: 'Gives a random bonus (+25 to +100 game points).' }
];

const engineState = {
  timerInterval: null,
  sessionChannel: null,
  currentQuestion: null,
  lastQuestionPayload: null,
  hasAnsweredCurrent: false,
  lastSelectedAnswer: null,
  questionStartedAtMs: 0,
  questionDurationSec: 20,
  answersLocked: true,
  answerRevealed: false,
  shuffledOrder: [0, 1, 2, 3],
  leaderboard: [],
  prevScores: {},
  answeredIds: new Set(),
  roundHistory: [],
  studentCoins: 0,
  studentScore: 0,
  studentCorrect: 0,
  studentStreak: 0,
  activeDoublePoints: false,
  activeShield: false,
  syncRetryTimer: null,
  studentStatusPoll: null
};

// Safe CSS: ONLY styles the active live question — NEVER locks html/body or Join/Lobby screens!
(function injectStudentEnhancementStyles() {
  if (document.getElementById('qv-student-fx-styles')) return;
  const style = document.createElement('style');
  style.id = 'qv-student-fx-styles';
  style.textContent = `
    body.student-live-fullscreen #student-live-question {
      position: fixed;
      inset: 0;
      width: 100vw;
      height: 100dvh;
      max-width: 100vw;
      margin: 0;
      border-radius: 0;
      z-index: 9000;
      overflow-y: auto;
      -webkit-overflow-scrolling: touch;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      gap: 0.65rem;
      padding: max(0.85rem, env(safe-area-inset-top)) max(0.9rem, env(safe-area-inset-right)) max(0.95rem, env(safe-area-inset-bottom)) max(0.9rem, env(safe-area-inset-left));
      background: linear-gradient(160deg, #1b0f3f 0%, #2a1659 55%, #160c33 100%);
      border: none;
      box-sizing: border-box;
    }
    body.student-live-fullscreen .qe-choices-grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 0.7rem;
    }
    @media (max-width: 480px) {
      body.student-live-fullscreen .qe-choices-grid {
        grid-template-columns: 1fr;
      }
    }
    .qv-powerup-bar {
      display: flex;
      gap: 0.45rem;
      overflow-x: auto;
      padding: 0.45rem 0 0.1rem;
      border-top: 1px solid rgba(255,255,255,0.12);
      flex-shrink: 0;
    }
    .qv-pu-chip {
      flex: 0 0 auto;
      display: flex;
      align-items: center;
      gap: 0.3rem;
      padding: 0.38rem 0.65rem;
      border-radius: 999px;
      border: 1.5px solid rgba(255, 217, 74, 0.55);
      background: rgba(255, 217, 74, 0.12);
      color: #fff;
      font-size: 0.8rem;
      font-weight: 700;
      cursor: pointer;
    }
    .qv-pu-chip:disabled {
      opacity: 0.42;
      cursor: not-allowed;
      border-color: rgba(255,255,255,0.2);
      background: rgba(255,255,255,0.06);
    }
    .qv-student-popup-backdrop {
      position: fixed;
      inset: 0;
      z-index: 9950;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 1.25rem;
      background: rgba(12, 6, 30, 0.82);
      backdrop-filter: blur(6px);
    }
    .qv-student-popup-card {
      width: min(420px, 92vw);
      text-align: center;
      padding: 1.6rem 1.2rem;
      border-radius: 20px;
      background: linear-gradient(160deg, #2b185e, #1a0d3d);
      border: 2.5px solid var(--gold, #ffd94a);
      box-shadow: 0 0 36px rgba(255, 217, 74, 0.35);
    }
    .qv-powerup-toast {
      position: fixed;
      inset: 0;
      z-index: 9990;
      pointer-events: none;
      display: flex;
      align-items: center;
      justify-content: center;
    }
    .qv-powerup-toast-inner {
      padding: 1.4rem 2rem;
      border-radius: 22px;
      text-align: center;
      background: radial-gradient(circle, #3f1f87 0%, #1d0e42 100%);
      border: 3px solid #48e5ff;
      box-shadow: 0 0 45px rgba(72, 229, 255, 0.65), 0 0 18px rgba(255, 217, 74, 0.5);
    }
  `;
  document.head.appendChild(style);
})();

function getPowerupCatalog() {
  return (typeof POWERUP_CATALOG !== 'undefined' && Array.isArray(POWERUP_CATALOG))
    ? POWERUP_CATALOG
    : FALLBACK_POWERUPS;
}

function enterStudentFullscreenLock() {
  document.body.classList.add('student-live-fullscreen');
}

function exitStudentFullscreenLock() {
  document.body.classList.remove('student-live-fullscreen');
}

function showStudentPopup(icon, title, subtitle, accentColor = '#ffd94a', allowClose = false) {
  removeStudentPopup();
  const wrap = document.createElement('div');
  wrap.id = 'qv-student-popup';
  wrap.className = 'qv-student-popup-backdrop';
  wrap.innerHTML = `
    <div class="qv-student-popup-card" style="border-color:${accentColor}; box-shadow:0 0 36px ${accentColor}55;">
      <div style="font-size:3.2rem; margin-bottom:0.4rem;">${icon}</div>
      <h2 style="color:${accentColor}; font-size:1.55rem; margin:0 0 0.45rem;">${title}</h2>
      <p style="color:#e9e4ff; font-size:1rem; margin:0; line-height:1.45;">${subtitle}</p>
      ${allowClose ? `<button type="button" class="btn btn-gold" id="qv-popup-close" style="margin-top:1.1rem; width:100%;">OK</button>` : ''}
    </div>
  `;
  document.body.appendChild(wrap);
  if (allowClose) {
    document.getElementById('qv-popup-close')?.addEventListener('click', removeStudentPopup);
  }
}

function removeStudentPopup() {
  document.getElementById('qv-student-popup')?.remove();
}

function showPowerupEarnedAnimation(pu) {
  document.getElementById('qv-powerup-toast')?.remove();
  const toast = document.createElement('div');
  toast.id = 'qv-powerup-toast';
  toast.className = 'qv-powerup-toast';
  toast.innerHTML = `
    <div class="qv-powerup-toast-inner">
      <div style="font-size:3.8rem; line-height:1;">${pu.icon}</div>
      <div style="color:#ffd94a; font-size:0.9rem; font-weight:800; letter-spacing:0.12em; margin-top:0.35rem;">⚡ POWER-UP UNLOCKED!</div>
      <div style="color:#48e5ff; font-size:1.55rem; font-weight:900; margin-top:0.15rem;">${pu.name}</div>
    </div>
  `;
  document.body.appendChild(toast);
  window.QUIZVERSE_SFX?.reveal?.();
  window.launchConfetti?.(28);
  setTimeout(() => toast.remove(), 2200);
}

function killAllTimers() {
  if (engineState.timerInterval) {
    clearInterval(engineState.timerInterval);
    engineState.timerInterval = null;
  }
  if (engineState.syncRetryTimer) {
    clearInterval(engineState.syncRetryTimer);
    engineState.syncRetryTimer = null;
  }
  if (engineState.studentStatusPoll) {
    clearInterval(engineState.studentStatusPoll);
    engineState.studentStatusPoll = null;
  }
  if (window.QUIZVERSE_ACTIVE_TIMER) {
    clearInterval(window.QUIZVERSE_ACTIVE_TIMER);
    window.QUIZVERSE_ACTIVE_TIMER = null;
  }
  const maxId = setInterval(() => {}, 0);
  for (let i = 1; i <= maxId; i++) {
    clearInterval(i);
  }
}

function shuffleArray(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function calculateGamePoints(isCorrect, responseMs) {
  if (!isCorrect) return 0;
  const sec = responseMs / 1000;
  if (sec < 5) return 150;
  if (sec <= 10) return 130;
  if (sec <= 15) return 115;
  return 100;
}

function getLevelFromScore(score) {
  return Math.max(1, Math.floor((score || 0) / 150) + 1);
}

function startLocalTimer(startedAtIso, durationSec, onTick, onExpire) {
  if (engineState.timerInterval) {
    clearInterval(engineState.timerInterval);
    engineState.timerInterval = null;
  }
  const startMs = new Date(startedAtIso).getTime();
  engineState.questionStartedAtMs = startMs;
  engineState.questionDurationSec = durationSec;

  const update = () => {
    const elapsedSec = (Date.now() - startMs) / 1000;
    const remaining = Math.max(0, Math.ceil(durationSec - elapsedSec));
    if (typeof onTick === 'function') onTick(remaining);
    if (remaining <= 0) {
      if (engineState.timerInterval) {
        clearInterval(engineState.timerInterval);
        engineState.timerInterval = null;
      }
      if (typeof onExpire === 'function') onExpire();
    }
  };
  update();
  engineState.timerInterval = setInterval(update, 250);
  window.QUIZVERSE_ACTIVE_TIMER = engineState.timerInterval;
}

function closeAllArenaModals() {
  document.getElementById('qr-modal')?.classList.add('hidden');
  document.getElementById('remote-qr-modal')?.classList.add('hidden');
  document.getElementById('stats-modal')?.classList.add('hidden');
}

function openGameOverlay() {
  const el = document.getElementById('game-screen-overlay');
  if (el) {
    el.style.display = '';
    el.classList.remove('hidden');
  }
  document.body.style.overflow = 'hidden';
}

function closeGameOverlay() {
  killAllTimers();
  closeAllArenaModals();
  const el = document.getElementById('game-screen-overlay');
  if (el) {
    el.classList.add('hidden');
    el.classList.remove('is-fullscreen');
    el.style.display = 'none';
  }
  document.body.style.overflow = '';
}

function toggleArenaFullscreen() {
  const btn = document.getElementById('gs-btn-fullscreen');
  const overlay = document.getElementById('game-screen-overlay');
  if (!document.fullscreenElement) {
    document.documentElement.requestFullscreen?.()
      .then(() => {
        overlay?.classList.add('is-fullscreen');
        if (btn) btn.textContent = '🗗 Exit Full';
      })
      .catch(() => {});
  } else {
    document.exitFullscreen?.()
      .then(() => {
        overlay?.classList.remove('is-fullscreen');
        if (btn) btn.textContent = '⛶ Full Screen';
      })
      .catch(() => {});
  }
}

document.addEventListener('fullscreenchange', () => {
  const overlay = document.getElementById('game-screen-overlay');
  const btn = document.getElementById('gs-btn-fullscreen');
  if (document.fullscreenElement) {
    overlay?.classList.add('is-fullscreen');
    if (btn) btn.textContent = '🗗 Exit Full';
  } else {
    overlay?.classList.remove('is-fullscreen');
    if (btn) btn.textContent = '⛶ Full Screen';
  }
});

async function teacherStartGame() {
  const msgEl = document.getElementById('session-message');
  if (!state.supabase || !state.currentSession) {
    if (msgEl) msgEl.textContent = '⚠️ Create a game session first!';
    return;
  }
  if (!window.QUIZVERSE_QUIZ || window.QUIZVERSE_QUIZ.questions.length === 0) {
    if (msgEl) msgEl.textContent = '⚠️ Load or create at least 1 question in the Quiz Creator tab first!';
    return;
  }

  engineState.roundHistory = [];
  engineState.prevScores = {};
  ensureSessionChannel(state.currentSession.id);
  openGameOverlay();
  window.QUIZVERSE_SFX?.qStart?.();
  await teacherPresentQuestion(0);
}

function ensureSessionChannel(sessionId) {
  if (engineState.sessionChannel) return engineState.sessionChannel;
  engineState.sessionChannel = state.supabase
    .channel(`game_${sessionId}`)
    .on('broadcast', { event: 'question_start' }, ({ payload }) => {
      if (state.activeView === 'student' || lobbyState.myPlayer) {
        if (engineState.syncRetryTimer) {
          clearInterval(engineState.syncRetryTimer);
          engineState.syncRetryTimer = null;
        }
        studentReceiveQuestion(payload);
      }
    })
    .on('broadcast', { event: 'request_current_question' }, ({ payload }) => {
      if (state.activeView !== 'student' && engineState.lastQuestionPayload) {
        engineState.sessionChannel.send({
          type: 'broadcast',
          event: 'question_start',
          payload: {
            ...engineState.lastQuestionPayload,
            targetPlayerId: payload?.playerId || null
          }
        });
      }
    })
    .on('broadcast', { event: 'answers_locked' }, () => {
      studentLockAnswers();
    })
    .on('broadcast', { event: 'answer_revealed' }, ({ payload }) => {
      studentShowReveal(payload);
    })
    .on('broadcast', { event: 'game_ended' }, () => {
      studentShowGameEndedScreen();
    })
    .on('broadcast', { event: 'player_answered' }, ({ payload }) => {
      if (payload?.playerId) {
        engineState.answeredIds.add(payload.playerId);
        renderLiveSidebar();
        window.QUIZVERSE_SFX?.click?.();
      }
    })
    .subscribe();
  return engineState.sessionChannel;
}

function startStudentEndGamePoll(sessionId) {
  if (engineState.studentStatusPoll) clearInterval(engineState.studentStatusPoll);
  engineState.studentStatusPoll = setInterval(async () => {
    if (!state?.supabase || !sessionId || !lobbyState.myPlayer) return;
    const { data: s } = await state.supabase
      .from('game_sessions')
      .select('status')
      .eq('id', sessionId)
      .maybeSingle();
    if (s && s.status === 'results') {
      clearInterval(engineState.studentStatusPoll);
      engineState.studentStatusPoll = null;
      studentShowGameEndedScreen();
    }
  }, 2500);
}

window.studentRequestLiveQuestion = function (sessionId, player) {
  const ch = ensureSessionChannel(sessionId);
  startStudentEndGamePoll(sessionId);
  enterStudentFullscreenLock();
  document.getElementById('student-waiting-room')?.classList.add('hidden');
  document.getElementById('student-join-form')?.classList.add('hidden');
  const box = document.getElementById('student-live-question');
  if (box) {
    box.classList.remove('hidden');
    box.innerHTML = `
      <div style="margin:auto; text-align:center;">
        <div style="font-size:3rem; margin-bottom:0.5rem;">🔄</div>
        <h3 style="color:#ffd94a; margin:0 0 0.35rem;">Rejoining Live Game...</h3>
        <p style="color:#d6ceff; font-size:0.95rem;">Syncing current question from the smartboard...</p>
      </div>
    `;
  }

  const sendReq = () => {
    ch.send({
      type: 'broadcast',
      event: 'request_current_question',
      payload: { playerId: player?.id || null }
    });
  };
  sendReq();
  if (engineState.syncRetryTimer) clearInterval(engineState.syncRetryTimer);
  let tries = 0;
  engineState.syncRetryTimer = setInterval(() => {
    tries += 1;
    if (tries > 6) {
      clearInterval(engineState.syncRetryTimer);
      engineState.syncRetryTimer = null;
      return;
    }
    sendReq();
  }, 1500);
};

async function teacherPresentQuestion(qIndex) {
  const qs = window.QUIZVERSE_QUIZ.questions;
  if (qIndex >= qs.length) {
    await teacherShowFinalLeaderboard();
    return;
  }

  const q = qs[qIndex];
  const nowIso = new Date().toISOString();
  const durationSec = Number(q.timer) || 20;

  const indices = q.choices ? q.choices.map((_, i) => i) : [];
  engineState.shuffledOrder = q.type === 'four_choice' ? shuffleArray(indices) : indices;
  engineState.currentQuestion = q;
  engineState.answersLocked = false;
  engineState.answerRevealed = false;
  engineState.answeredIds = new Set();

  const { error } = await state.supabase
    .from('game_sessions')
    .update({
      status: 'active',
      current_question_index: qIndex,
      current_question_started_at: nowIso,
      current_question_duration_sec: durationSec,
      answers_locked: false,
      answer_revealed: false
    })
    .eq('id', state.currentSession.id);

  if (error) {
    alert(`Error starting question: ${error.message}`);
    return;
  }

  state.currentSession.current_question_index = qIndex;
  state.currentSession.status = 'active';

  const channel = ensureSessionChannel(state.currentSession.id);
  const safeChoices = (q.choices || []).map(c => ({ text: c.text, image: c.image || null }));
  const reorderedChoices = engineState.shuffledOrder.map(origIdx => safeChoices[origIdx]);

  const payload = {
    questionIndex: qIndex,
    totalQuestions: qs.length,
    type: q.type,
    prompt: q.prompt,
    image: q.image || null,
    choices: reorderedChoices,
    startedAtIso: nowIso,
    durationSec
  };
  engineState.lastQuestionPayload = payload;

  await channel.send({
    type: 'broadcast',
    event: 'question_start',
    payload
  });

  renderOverlayQuestion(q, qIndex, qs.length, nowIso, durationSec);
  await fetchAndRenderLeaderboard();
}

function renderOverlayQuestion(q, qIndex, total, startedAtIso, durationSec) {
  const headerQ = document.getElementById('gs-q-counter');
  const main = document.getElementById('gs-question-main');
  if (headerQ) headerQ.textContent = `Q ${qIndex + 1} / ${total}`;
  if (!main) return;

  const choicesHtml = q.type === 'short_answer' || q.type === 'numeric'
    ? `<div class="code-box" style="border-color:var(--cyan); font-size:1.3em;">✍️ Short Answer / Numeric Question</div>`
    : `<div class="gs-choices-grid">
        ${engineState.shuffledOrder.map((origIdx, displayIdx) => {
          const sym = GAME_SYMBOLS[displayIdx] || { label: displayIdx + 1, border: '#fff', bg: 'rgba(255,255,255,0.08)' };
          const c = q.choices[origIdx];
          return `
            <div class="live-choice-card battle-pop" id="t-choice-${displayIdx}" style="border-color:${sym.border}; background:${sym.bg};">
              <div class="choice-label" style="color:${sym.border};">${sym.label}</div>
              <div class="choice-text">${c.text || ''}</div>
              ${c.image ? `<img src="${c.image}" style="max-height:14vh; border-radius:10px; margin-top:0.5em; align-self:flex-start;" />` : ''}
            </div>
          `;
        }).join('')}
      </div>`;

  main.innerHTML = `
    <div class="arena-card battle-pop" style="margin-bottom:0.9em; text-align:center; padding:1.2em;">
      <div style="display:flex; justify-content:center; align-items:center; gap:0.75em; margin-bottom:0.65em;">
        <span id="teacher-timer-display" class="pill timer-pill" style="font-size:1.35em;">⏱ ${durationSec}s</span>
      </div>
      <h2 style="font-size:clamp(1.5rem, 3.2vw, 3rem); line-height:1.22; margin-bottom:0.5em;">${q.prompt}</h2>
      ${q.image ? `<img src="${q.image}" style="max-height:28vh; border-radius:14px; border:2px solid var(--card-border); margin-top:0.4em;" />` : ''}
    </div>

    ${choicesHtml}

    <div id="teacher-explanation-box" class="code-box hidden battle-pop" style="border-color:var(--emerald); margin-top:0.9em; font-size:1.05em;">
      <strong style="color:var(--emerald);">💡 Explanation:</strong> ${q.explanation || 'No explanation added.'}
    </div>

    <div class="action-row" style="justify-content:center; margin-top:1.1em; gap:0.6em;">
      <button type="button" class="btn btn-outline" id="btn-t-lock">🔒 Close Question</button>
      <button type="button" class="btn btn-gold" id="btn-t-reveal">✨ Reveal Answer</button>
      <button type="button" class="btn btn-outline" id="btn-t-exp">💡 Explanation</button>
      <button type="button" class="btn btn-primary" id="btn-t-next">
        ${qIndex + 1 < total ? '➡ Next Question' : '🏆 Final Results'}
      </button>
    </div>
  `;

  document.getElementById('btn-t-lock').addEventListener('click', teacherLockAnswers);
  document.getElementById('btn-t-reveal').addEventListener('click', teacherRevealAnswer);
  document.getElementById('btn-t-exp').addEventListener('click', () => {
    document.getElementById('teacher-explanation-box')?.classList.remove('hidden');
  });
  document.getElementById('btn-t-next').addEventListener('click', () => {
    window.QUIZVERSE_SFX?.qStart?.();
    teacherPresentQuestion(qIndex + 1);
  });

  startLocalTimer(
    startedAtIso,
    durationSec,
    sec => {
      const el = document.getElementById('teacher-timer-display');
      if (!el) return;
      el.textContent = `⏱ ${sec}s`;
      if (sec <= 5 && sec > 0) {
        el.classList.add('timer-urgent');
        window.QUIZVERSE_SFX?.lock?.();
      } else {
        el.classList.remove('timer-urgent');
      }
    },
    () => teacherLockAnswers()
  );
}

async function teacherLockAnswers() {
  if (!state.supabase || !state.currentSession || engineState.answersLocked) return;
  engineState.answersLocked = true;
  if (engineState.timerInterval) {
    clearInterval(engineState.timerInterval);
    engineState.timerInterval = null;
  }

  await state.supabase
    .from('game_sessions')
    .update({ answers_locked: true })
    .eq('id', state.currentSession.id);

  const channel = ensureSessionChannel(state.currentSession.id);
  await channel.send({ type: 'broadcast', event: 'answers_locked', payload: {} });

  const lockBtn = document.getElementById('btn-t-lock');
  if (lockBtn) lockBtn.textContent = '🔒 Answers Locked';
  window.QUIZVERSE_SFX?.lock?.();

  await fetchAndRenderLeaderboard();
}

async function teacherRevealAnswer() {
  if (!state.supabase || !state.currentSession || !engineState.currentQuestion) return;
  await teacherLockAnswers();

  const q = engineState.currentQuestion;
  const qIndex = state.currentSession.current_question_index;
  const correctDisplayIdx = engineState.shuffledOrder.indexOf(q.correctIndex);

  document.querySelectorAll('.live-choice-card').forEach((card, i) => {
    if (i === correctDisplayIdx) {
      card.classList.add('correct-burst');
    } else {
      card.style.opacity = '0.42';
    }
  });

  window.QUIZVERSE_SFX?.reveal?.();
  window.launchConfetti?.(35);

  const { data: answers } = await state.supabase
    .from('answers')
    .select('id, player_id, selected_answer, response_ms')
    .eq('session_id', state.currentSession.id)
    .eq('question_index', qIndex);

  const roundMap = {};
  for (const ans of answers || []) {
    let isCorrect = false;
    if (q.type === 'short_answer' || q.type === 'numeric') {
      const accepted = (q.acceptedAnswers || '')
        .split(',')
        .map(s => s.trim().toLowerCase())
        .filter(Boolean);
      isCorrect = accepted.includes(String(ans.selected_answer).trim().toLowerCase());
    } else {
      isCorrect = Number(ans.selected_answer) === correctDisplayIdx;
    }

    const pts = calculateGamePoints(isCorrect, ans.response_ms || 0);
    roundMap[ans.player_id] = pts;
    engineState.answeredIds.add(ans.player_id);

    await state.supabase
      .from('answers')
      .update({ is_correct: isCorrect, points_earned: pts })
      .eq('id', ans.id);

    const { data: pl } = await state.supabase
      .from('players')
      .select('score, correct_count, incorrect_count, current_streak, best_streak, hearts, is_eliminated, total_response_ms')
      .eq('id', ans.player_id)
      .single();

    if (pl) {
      const newStreak = isCorrect ? (pl.current_streak || 0) + 1 : 0;
      const newHearts = (state.currentSession.game_mode === 'survival' && !isCorrect)
        ? Math.max(0, (pl.hearts || 1) - 1)
        : pl.hearts;

      await state.supabase
        .from('players')
        .update({
          score: (pl.score || 0) + pts,
          correct_count: (pl.correct_count || 0) + (isCorrect ? 1 : 0),
          incorrect_count: (pl.incorrect_count || 0) + (isCorrect ? 0 : 1),
          current_streak: newStreak,
          best_streak: Math.max(pl.best_streak || 0, newStreak),
          hearts: newHearts,
          is_eliminated: state.currentSession.game_mode === 'survival' ? newHearts <= 0 : false,
          total_response_ms: (pl.total_response_ms || 0) + (ans.response_ms || 0)
        })
        .eq('id', ans.player_id);
    }
  }

  engineState.roundHistory[qIndex] = roundMap;

  await state.supabase
    .from('game_sessions')
    .update({ answer_revealed: true })
    .eq('id', state.currentSession.id);

  const channel = ensureSessionChannel(state.currentSession.id);
  await channel.send({
    type: 'broadcast',
    event: 'answer_revealed',
    payload: { correctDisplayIdx, explanation: q.explanation || '' }
  });

  await fetchAndRenderLeaderboard();
}

async function fetchAndRenderLeaderboard() {
  if (!state.supabase || !state.currentSession) return;
  const { data } = await state.supabase
    .from('players')
    .select('id, student_id, avatar, score, correct_count, incorrect_count, hearts, is_eliminated')
    .eq('session_id', state.currentSession.id)
    .order('score', { ascending: false });

  engineState.leaderboard = (data || []).filter(p => p.is_removed !== true);
  renderLiveSidebar();
}

function renderLiveSidebar() {
  const listEl = document.getElementById('gs-live-leaderboard');
  const countEl = document.getElementById('gs-answered-summary');
  if (!listEl) return;

  const total = engineState.leaderboard.length;
  const answeredCount = engineState.leaderboard.filter(p => engineState.answeredIds.has(p.id)).length;
  const remaining = Math.max(0, total - answeredCount);

  if (countEl) {
    countEl.innerHTML = `<span style="color:var(--emerald);">✅ ${answeredCount} Answered</span> &nbsp;|&nbsp; <span style="color:var(--gold);">⏳ ${remaining} Waiting</span>`;
  }

  if (total === 0) {
    listEl.innerHTML = `<p style="color:var(--text-muted); font-size:0.9em;">No players connected yet.</p>`;
    return;
  }

  const maxScore = Math.max(150, ...engineState.leaderboard.map(p => p.score || 0));

  listEl.innerHTML = engineState.leaderboard.map((p, idx) => {
    const done = engineState.answeredIds.has(p.id);
    const score = p.score || 0;
    const prev = engineState.prevScores[p.id] ?? score;
    const leveledUp = score > prev;
    const lvl = getLevelFromScore(score);
    const pct = Math.max(6, Math.round((score / maxScore) * 100));
    engineState.prevScores[p.id] = score;

    return `
      <div class="race-row ${done ? 'answered' : ''} ${leveledUp ? 'leveled-up' : ''}">
        <div class="race-row-top">
          <div style="display:flex; align-items:center; gap:0.35em; min-width:0;">
            <strong style="color:var(--cyan);">#${idx + 1}</strong>
            <span>${getAvatarEmoji(p.avatar)}</span>
            <strong style="color:var(--gold); overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${p.student_id}</strong>
            <span class="level-badge">LV.${lvl}</span>
          </div>
          <div style="display:flex; align-items:center; gap:0.3em; flex-shrink:0;">
            <span title="${done ? 'Answered' : 'Still thinking'}">${done ? '✅' : '⏳'}</span>
            <strong>${score}</strong>
          </div>
        </div>
        <div class="race-track">
          <div class="race-fill" style="width:${pct}%;"></div>
        </div>
      </div>
    `;
  }).join('');
}

function openStatsModal() {
  const box = document.getElementById('stats-table-box');
  if (!box) return;
  const rounds = engineState.roundHistory.length;
  const players = engineState.leaderboard;

  if (players.length === 0) {
    box.innerHTML = `<p style="color:var(--text-muted);">No player stats yet.</p>`;
  } else {
    box.innerHTML = `
      <div style="overflow-x:auto;">
        <table style="width:100%; border-collapse:collapse; font-size:0.9rem;">
          <thead>
            <tr style="border-bottom:2px solid var(--card-border); color:var(--gold); text-align:left;">
              <th style="padding:0.45rem;">Rank</th>
              <th style="padding:0.45rem;">Player</th>
              ${Array.from({ length: rounds }, (_, i) => `<th style="padding:0.45rem; text-align:center;">Q${i + 1}</th>`).join('')}
              <th style="padding:0.45rem; text-align:right;">Total</th>
            </tr>
          </thead>
          <tbody>
            ${players.map((p, idx) => `
              <tr style="border-bottom:1px solid rgba(255,255,255,0.08);">
                <td style="padding:0.45rem; color:var(--cyan); font-weight:700;">#${idx + 1}</td>
                <td style="padding:0.45rem;">${getAvatarEmoji(p.avatar)} <strong>${p.student_id}</strong></td>
                ${Array.from({ length: rounds }, (_, i) => {
                  const pts = engineState.roundHistory[i]?.[p.id];
                  return `<td style="padding:0.45rem; text-align:center; color:${pts > 0 ? 'var(--emerald)' : 'var(--text-muted)'};">${pts !== undefined ? '+' + pts : '—'}</td>`;
                }).join('')}
                <td style="padding:0.45rem; text-align:right; color:var(--gold); font-weight:700;">${p.score || 0}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    `;
  }
  document.getElementById('stats-modal')?.classList.remove('hidden');
}

async function teacherShowFinalLeaderboard() {
  killAllTimers();
  engineState.answersLocked = true;
  engineState.lastQuestionPayload = null;
  closeGameOverlay();

  if (document.fullscreenElement) {
    try { await document.exitFullscreen(); } catch (_) {}
  }

  document.getElementById('student-view')?.classList.add('hidden');
  document.getElementById('teacher-view')?.classList.remove('hidden');
  document.querySelectorAll('.tab-panel').forEach(p => p.classList.add('hidden'));
  document.querySelectorAll('.dash-tab').forEach(t => t.classList.remove('active'));

  const resultsPanel = document.getElementById('panel-results');
  const resultsTab = document.querySelector('.dash-tab[data-tab="results"]');
  if (resultsTab) resultsTab.classList.add('active');
  if (resultsPanel) resultsPanel.classList.remove('hidden');

  if (state.supabase && state.currentSession) {
    try {
      const ch = ensureSessionChannel(state.currentSession.id);
      await ch.send({ type: 'broadcast', event: 'game_ended', payload: {} });
      await state.supabase
        .from('game_sessions')
        .update({ status: 'results', answers_locked: true })
        .eq('id', state.currentSession.id);
    } catch (_) {}
  }

  let rendered = false;
  if (typeof window.renderFinalResultsScreen === 'function') {
    try {
      await window.renderFinalResultsScreen();
      rendered = true;
    } catch (e) {
      console.error('renderFinalResultsScreen error:', e);
    }
  }

  if (!rendered && resultsPanel) {
    resultsPanel.innerHTML = `
      <h2 class="section-title" style="text-align:center;">🏆 Final Classroom Results</h2>
      <div style="display:flex; flex-direction:column; gap:0.6rem; margin-top:1rem;">
        ${engineState.leaderboard.map((p, i) => `
          <div class="player-chip" style="justify-content:space-between;">
            <strong>#${i + 1} ${getAvatarEmoji(p.avatar)} ${p.student_id}</strong>
            <strong style="color:var(--gold);">${p.score || 0} pts</strong>
          </div>
        `).join('') || '<p style="text-align:center; color:var(--text-muted);">No player scores recorded.</p>'}
      </div>
    `;
  }

  resultsPanel?.scrollIntoView({ behavior: 'smooth', block: 'start' });
}
window.teacherShowFinalLeaderboard = teacherShowFinalLeaderboard;

// ==================== STUDENT FULL-SCREEN EXPERIENCE ====================

function renderStudentPowerupBar() {
  const container = document.getElementById('qv-student-pu-bar');
  if (!container) return;
  const catalog = getPowerupCatalog();
  container.innerHTML = `
    <span class="pill" style="flex:0 0 auto; border-color:#ffd94a; color:#ffd94a; font-size:0.78rem;">🪙 ${engineState.studentCoins}</span>
    ${catalog.map(p => {
      const canAfford = engineState.studentCoins >= p.cost;
      return `
        <button type="button" class="qv-pu-chip" data-pu-type="${p.type}" ${canAfford ? '' : 'disabled'} title="${p.desc}">
          <span>${p.icon}</span>
          <span>${p.name}</span>
          <span style="color:#48e5ff;">${p.cost}</span>
        </button>
      `;
    }).join('')}
  `;

  container.querySelectorAll('.qv-pu-chip').forEach(btn => {
    btn.addEventListener('click', () => {
      const type = btn.dataset.puType;
      const pu = catalog.find(x => x.type === type);
      if (!pu || engineState.studentCoins < pu.cost) return;
      engineState.studentCoins -= pu.cost;
      if (type === 'double_points') engineState.activeDoublePoints = true;
      if (type === 'bonus_coins') engineState.studentCoins += 40;
      if (type === 'shield') engineState.activeShield = true;
      if (type === 'lucky_star') {
        const bonus = Math.floor(Math.random() * 76) + 25;
        engineState.studentScore += bonus;
      }
      showPowerupEarnedAnimation(pu);
      renderStudentPowerupBar();
    });
  });
}

function studentReceiveQuestion(payload) {
  if (payload?.targetPlayerId && lobbyState.myPlayer?.id && payload.targetPlayerId !== lobbyState.myPlayer.id) {
    return;
  }

  engineState.hasAnsweredCurrent = false;
  engineState.lastSelectedAnswer = null;
  engineState.questionStartedAtMs = new Date(payload.startedAtIso).getTime();

  removeStudentPopup();
  enterStudentFullscreenLock();
  if (lobbyState.myPlayer?.session_id) startStudentEndGamePoll(lobbyState.myPlayer.session_id);
  document.getElementById('student-waiting-room')?.classList.add('hidden');
  document.getElementById('student-join-form')?.classList.add('hidden');

  const box = document.getElementById('student-live-question');
  if (!box) return;
  box.classList.remove('hidden');

  const controlsHtml = (payload.type === 'short_answer' || payload.type === 'numeric')
    ? `
      <div class="field" style="margin-top:0.6rem;">
        <input id="student-text-answer" type="text" placeholder="Type your answer..." style="font-size:1.15rem; padding:0.85rem;" />
      </div>
      <button type="button" class="btn btn-gold" id="btn-student-submit-text" style="width:100%; padding:0.95rem; font-size:1.05rem;">Submit Answer</button>
    `
    : `
      <div class="qe-choices-grid" style="flex:1; align-content:center;">
        ${payload.choices.map((c, idx) => {
          const sym = GAME_SYMBOLS[idx] || { label: idx + 1, border: '#fff', bg: 'rgba(255,255,255,0.08)' };
          return `
            <button type="button" class="btn student-choice-btn" data-cidx="${idx}" style="border-color:${sym.border}; background:${sym.bg}; color:var(--text-light); flex-direction:column; min-height:clamp(84px, 18vh, 150px); font-size:clamp(0.95rem, 2.5vw, 1.15rem); padding:0.75rem;">
              <strong style="color:${sym.border}; font-size:1.35rem;">${sym.label}</strong>
              <span>${c.text || ''}</span>
              ${c.image ? `<img src="${c.image}" style="max-height:70px; border-radius:8px; margin-top:0.35rem;" />` : ''}
            </button>
          `;
        }).join('')}
      </div>
    `;

  box.innerHTML = `
    <div style="flex-shrink:0;">
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:0.5rem;">
        <span class="pill">Q ${payload.questionIndex + 1} / ${payload.totalQuestions}</span>
        <span id="student-timer-display" class="pill" style="border-color:var(--cyan); color:var(--cyan); font-size:1rem;">⏱ ${payload.durationSec}s</span>
      </div>
      <h3 style="font-size:clamp(1.1rem, 4vw, 1.65rem); line-height:1.28; margin:0 0 0.45rem; text-align:center;">${payload.prompt}</h3>
      ${payload.image ? `<div style="text-align:center;"><img src="${payload.image}" style="max-height:20vh; max-width:100%; object-fit:contain; border-radius:12px; margin-bottom:0.35rem;" /></div>` : ''}
    </div>

    ${controlsHtml}

    <div style="flex-shrink:0;">
      <p id="student-answer-status" class="section-desc" style="margin:0 0 0.35rem; text-align:center;"></p>
      <div id="qv-student-pu-bar" class="qv-powerup-bar"></div>
    </div>
  `;

  renderStudentPowerupBar();

  box.querySelectorAll('.student-choice-btn').forEach(btn => {
    btn.addEventListener('click', () => studentSubmitAnswer(payload.questionIndex, btn.dataset.cidx));
  });
  document.getElementById('btn-student-submit-text')?.addEventListener('click', () => {
    const val = document.getElementById('student-text-answer').value.trim();
    if (val) studentSubmitAnswer(payload.questionIndex, val);
  });

  startLocalTimer(
    payload.startedAtIso,
    payload.durationSec,
    sec => {
      const el = document.getElementById('student-timer-display');
      if (el) el.textContent = `⏱ ${sec}s`;
    },
    () => studentLockAnswers()
  );
}

async function studentSubmitAnswer(questionIndex, selectedValue) {
  if (engineState.hasAnsweredCurrent || !lobbyState.myPlayer || !state.supabase) return;
  engineState.hasAnsweredCurrent = true;
  engineState.lastSelectedAnswer = String(selectedValue);
  const responseMs = Math.max(0, Date.now() - engineState.questionStartedAtMs);

  const statusEl = document.getElementById('student-answer-status');
  if (statusEl) statusEl.textContent = '🔒 Answer submitted! Waiting for reveal...';
  window.QUIZVERSE_SFX?.click?.();

  document.querySelectorAll('.student-choice-btn').forEach(btn => {
    btn.disabled = true;
    if (String(btn.dataset.cidx) === String(selectedValue)) {
      btn.style.boxShadow = '0 0 18px var(--gold-glow)';
      btn.style.borderColor = '#ffd94a';
    }
  });

  showStudentPopup(
    '🔒',
    'Answer Submitted!',
    'Locked in! Waiting for the teacher to reveal the correct answer...',
    '#48e5ff',
    false
  );

  await state.supabase.from('answers').insert({
    session_id: lobbyState.myPlayer.session_id,
    player_id: lobbyState.myPlayer.id,
    question_index: questionIndex,
    selected_answer: String(selectedValue),
    response_ms: responseMs
  });

  const ch = ensureSessionChannel(lobbyState.myPlayer.session_id);
  await ch.send({
    type: 'broadcast',
    event: 'player_answered',
    payload: { playerId: lobbyState.myPlayer.id }
  });
}

function studentLockAnswers() {
  document.querySelectorAll('.student-choice-btn').forEach(b => (b.disabled = true));
  const statusEl = document.getElementById('student-answer-status');
  if (statusEl && !engineState.hasAnsweredCurrent) {
    statusEl.textContent = '⏱ Time is up!';
    showStudentPopup('⏱', 'Time Is Up!', 'Waiting for the teacher to reveal the answer...', '#ffd94a', false);
  }
}

async function studentShowReveal(payload) {
  let isCorrect = null;
  if (engineState.hasAnsweredCurrent && payload && typeof payload.correctDisplayIdx === 'number') {
    isCorrect = Number(engineState.lastSelectedAnswer) === payload.correctDisplayIdx;
  }

  if (state.supabase && lobbyState.myPlayer) {
    const { data: me } = await state.supabase
      .from('players')
      .select('score, correct_count, current_streak')
      .eq('id', lobbyState.myPlayer.id)
      .maybeSingle();
    if (me) {
      engineState.studentScore = me.score || 0;
      engineState.studentCorrect = me.correct_count || 0;
      engineState.studentStreak = me.current_streak || 0;
    }
  }

  if (isCorrect === true) {
    engineState.studentCoins += 25;
    showStudentPopup(
      '✅',
      'Awesome! Correct!',
      `+25 🪙 Bonus Coins! Total Score: <strong>${engineState.studentScore}</strong><br>${payload.explanation || ''}`,
      '#38f2a2',
      true
    );
    if (engineState.studentStreak >= 2 && engineState.studentStreak % 2 === 0) {
      const cat = getPowerupCatalog();
      const reward = cat[Math.floor(Math.random() * cat.length)];
      setTimeout(() => showPowerupEarnedAnimation(reward), 600);
    }
  } else if (isCorrect === false) {
    showStudentPopup(
      '❌',
      'Not Quite!',
      `${payload.explanation || 'Keep going — you got the next one!'}<br>Total Score: <strong>${engineState.studentScore}</strong>`,
      '#ff6b8b',
      true
    );
  } else {
    showStudentPopup(
      '✨',
      'Answer Revealed!',
      payload.explanation || 'Check the smartboard for the correct answer.',
      '#ffd94a',
      true
    );
  }

  renderStudentPowerupBar();
}

async function studentShowGameEndedScreen() {
  killAllTimers();
  removeStudentPopup();
  if (typeof clearSavedStudentProfile === 'function') clearSavedStudentProfile();

  let myRank = '—';
  let myScore = engineState.studentScore;
  let myCorrect = engineState.studentCorrect;
  const myName = lobbyState.myPlayer?.student_id || 'PLAYER';
  const myAvatar = typeof getAvatarEmoji === 'function'
    ? getAvatarEmoji(lobbyState.myPlayer?.avatar)
    : '🐉';

  if (state.supabase && lobbyState.myPlayer) {
    const { data: all } = await state.supabase
      .from('players')
      .select('id, score, correct_count')
      .eq('session_id', lobbyState.myPlayer.session_id)
      .order('score', { ascending: false });
    if (all && all.length > 0) {
      const idx = all.findIndex(p => p.id === lobbyState.myPlayer.id);
      if (idx !== -1) {
        myRank = `#${idx + 1}`;
        myScore = all[idx].score || 0;
        myCorrect = all[idx].correct_count || 0;
      }
    }
  }

  const box = document.getElementById('student-live-question');
  if (!box) return;
  enterStudentFullscreenLock();
  box.classList.remove('hidden');

  box.innerHTML = `
    <div style="margin:auto; text-align:center; width:100%; max-width:420px;">
      <div style="font-size:4.5rem; margin-bottom:0.35rem;">${myAvatar}</div>
      <div style="color:#ffd94a; font-weight:800; letter-spacing:0.12em; font-size:0.9rem;">🏁 GAME ENDED</div>
      <h2 style="font-size:2rem; color:#fff; margin:0.2rem 0 0.75rem;">${myName}</h2>

      <div style="display:grid; grid-template-columns:1fr 1fr; gap:0.75rem; margin-bottom:1.25rem;">
        <div class="arena-card" style="padding:0.9rem; border-color:#ffd94a;">
          <div style="font-size:0.8rem; color:var(--text-muted);">FINAL RANK</div>
          <div style="font-size:1.8rem; font-weight:900; color:#ffd94a;">${myRank}</div>
        </div>
        <div class="arena-card" style="padding:0.9rem; border-color:#48e5ff;">
          <div style="font-size:0.8rem; color:var(--text-muted);">TOTAL SCORE</div>
          <div style="font-size:1.8rem; font-weight:900; color:#48e5ff;">${myScore}</div>
        </div>
        <div class="arena-card" style="padding:0.9rem; border-color:#38f2a2;">
          <div style="font-size:0.8rem; color:var(--text-muted);">CORRECT</div>
          <div style="font-size:1.6rem; font-weight:900; color:#38f2a2;">${myCorrect}</div>
        </div>
        <div class="arena-card" style="padding:0.9rem; border-color:#a98bff;">
          <div style="font-size:0.8rem; color:var(--text-muted);">LEVEL</div>
          <div style="font-size:1.6rem; font-weight:900; color:#a98bff;">LV.${getLevelFromScore(myScore)}</div>
        </div>
      </div>

      <button type="button" class="btn btn-gold" id="btn-student-exit-results" style="width:100%; padding:0.95rem; font-size:1.05rem;">
        ← Back to Join Screen
      </button>
    </div>
  `;

  document.getElementById('btn-student-exit-results')?.addEventListener('click', () => {
    exitStudentFullscreenLock();
    box.classList.add('hidden');
    document.getElementById('student-join-form')?.classList.remove('hidden');
  });
}
window.studentShowGameEndedScreen = studentShowGameEndedScreen;

const origShowStudentWaiting = showStudentWaitingRoom;
showStudentWaitingRoom = function (player, gameCode) {
  origShowStudentWaiting(player, gameCode);
  ensureSessionChannel(player.session_id);
  startStudentEndGamePoll(player.session_id);
};

document.addEventListener('DOMContentLoaded', () => {
  document.getElementById('btn-start-game')?.addEventListener('click', teacherStartGame);
  document.getElementById('gs-btn-fullscreen')?.addEventListener('click', toggleArenaFullscreen);
  document.getElementById('gs-btn-back-dash')?.addEventListener('click', closeGameOverlay);
  document.getElementById('btn-close-stats')?.addEventListener('click', () => {
    document.getElementById('stats-modal')?.classList.add('hidden');
  });

  document.getElementById('gs-btn-stats')?.addEventListener('click', () => {
    closeAllArenaModals();
    openStatsModal();
  });
  document.getElementById('gs-btn-student-qr')?.addEventListener('click', () => {
    closeAllArenaModals();
    document.getElementById('qr-modal')?.classList.remove('hidden');
  });
  document.getElementById('gs-btn-remote-qr')?.addEventListener('click', () => {
    closeAllArenaModals();
    if (typeof openTeacherRemoteModal === 'function') openTeacherRemoteModal();
  });
});
