// QUIZVERSE — Complete Lobby, QR Sharing, Auto-Reconnect & Mid-Game Rejoin
// Preserves all original avatars & layout; adds seamless reconnect into active games.

const AVATARS = [
  { id: 'dragon',    emoji: '🐉' },
  { id: 'wizard',    emoji: '🧙' },
  { id: 'knight',    emoji: '🛡️' },
  { id: 'unicorn',   emoji: '🦄' },
  { id: 'phoenix',   emoji: '🔥' },
  { id: 'fairy',     emoji: '🧚' },
  { id: 'elf',       emoji: '🧝' },
  { id: 'robot',     emoji: '🤖' },
  // +20 cute characters
  { id: 'cat',       emoji: '🐱' },
  { id: 'dog',       emoji: '🐶' },
  { id: 'fox',       emoji: '🦊' },
  { id: 'panda',     emoji: '🐼' },
  { id: 'bunny',     emoji: '🐰' },
  { id: 'bear',      emoji: '🐻' },
  { id: 'koala',     emoji: '🐨' },
  { id: 'frog',      emoji: '🐸' },
  { id: 'lion',      emoji: '🦁' },
  { id: 'tiger',     emoji: '🐯' },
  { id: 'penguin',   emoji: '🐧' },
  { id: 'owl',       emoji: '🦉' },
  { id: 'butterfly', emoji: '🦋' },
  { id: 'octopus',   emoji: '🐙' },
  { id: 'dolphin',   emoji: '🐬' },
  { id: 'dino',      emoji: '🦖' },
  { id: 'alien',     emoji: '👾' },
  { id: 'ghost',     emoji: '👻' },
  { id: 'mushroom',  emoji: '🍄' },
  { id: 'star',      emoji: '⭐' }
];

const QV_ACTIVE_PLAYER_KEY = 'qv_active_player_profile';

const lobbyState = {
  selectedAvatar: 'dragon',
  myPlayer: null,
  playerChannel: null,
  players: [],
  activeSessionId: null,
  activeGameCode: null,
  pollTimer: null
};

function getAvatarEmoji(id) {
  return AVATARS.find(a => a.id === id)?.emoji || '🐉';
}

function generateRecoveryTokenHash() {
  if (window.crypto && typeof window.crypto.randomUUID === 'function') {
    return window.crypto.randomUUID();
  }
  return 'tok_' + Date.now() + '_' + Math.random().toString(36).slice(2, 12);
}

function saveStudentProfile(player, gameCode) {
  try {
    localStorage.setItem(QV_ACTIVE_PLAYER_KEY, JSON.stringify({
      player,
      gameCode: String(gameCode || '').toUpperCase(),
      savedAt: Date.now()
    }));
  } catch (_) {}
}

function clearSavedStudentProfile() {
  try {
    localStorage.removeItem(QV_ACTIVE_PLAYER_KEY);
  } catch (_) {}
}

function getSavedStudentProfile() {
  try {
    const raw = localStorage.getItem(QV_ACTIVE_PLAYER_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed?.player?.id || !parsed?.player?.session_id) return null;
    return parsed;
  } catch (_) {
    return null;
  }
}

function buildJoinUrl(code) {
  const base = window.location.href.split('?')[0].split('#')[0];
  return `${base}?join=${encodeURIComponent(code)}`;
}

function renderQrCode(containerEl, url, size = 170) {
  if (!containerEl) return;
  const qrSrc = `https://api.qrserver.com/v1/create-qr-code/?size=${size}x${size}&data=${encodeURIComponent(url)}`;
  containerEl.innerHTML = `
    <img src="${qrSrc}" alt="Join QR Code" width="${size}" height="${size}" style="border-radius:14px; border:3px solid #ffd94a; background:#fff; padding:6px;" />
  `;
}

async function syncGameCodeQr() {
  const codeEl = document.getElementById('active-code-display');
  const code = (codeEl?.textContent || state.currentSession?.game_code || '').trim().toUpperCase();
  if (!code || code === '------' || code.length !== 6) return;

  const url = buildJoinUrl(code);
  renderQrCode(document.getElementById('teacher-qr-box'), url, 170);
  renderQrCode(document.getElementById('enlarged-qr-box'), url, 240);

  if (lobbyState.activeGameCode !== code) {
    lobbyState.activeGameCode = code;
    await resolveAndSyncPlayersForCode(code);
  }
}

async function resolveAndSyncPlayersForCode(code) {
  if (!state?.supabase || !code) return;

  let sessionId = state.currentSession?.game_code?.toUpperCase() === code
    ? state.currentSession.id
    : null;

  if (!sessionId) {
    const { data: sessions } = await state.supabase
      .from('game_sessions')
      .select('*')
      .ilike('game_code', code)
      .limit(1);
    sessionId = sessions?.[0]?.id || null;
  }

  if (!sessionId) return;

  lobbyState.activeSessionId = sessionId;
  await loadLobbyPlayers(sessionId);
  subscribeToLobbyPlayers(sessionId);

  if (lobbyState.pollTimer) clearInterval(lobbyState.pollTimer);
  lobbyState.pollTimer = setInterval(() => {
    if (lobbyState.activeSessionId) {
      loadLobbyPlayers(lobbyState.activeSessionId);
    }
  }, 2000);
}

function renderAvatarPicker() {
  const grid = document.getElementById('student-avatar-grid');
  if (!grid) return;
  grid.innerHTML = AVATARS.map(a => `
    <button type="button" class="avatar-btn ${lobbyState.selectedAvatar === a.id ? 'selected' : ''}" data-avatar="${a.id}" aria-label="${a.id}">
      <span class="avatar-emoji-big">${a.emoji}</span>
    </button>
  `).join('');

  grid.querySelectorAll('.avatar-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      lobbyState.selectedAvatar = btn.dataset.avatar;
      renderAvatarPicker();
    });
  });
}

function renderTeacherLobbyPlayers(errorMessage = null) {
  const listEl = document.getElementById('teacher-player-list');
  const countEl = document.getElementById('lobby-player-count');
  if (countEl) countEl.textContent = lobbyState.players.length;
  if (!listEl) return;

  if (errorMessage) {
    listEl.innerHTML = `<p style="color:#ff5277; grid-column:1/-1; text-align:center;">❌ ${errorMessage}</p>`;
    return;
  }

  if (lobbyState.players.length === 0) {
    listEl.innerHTML = `<p style="color:var(--text-muted); grid-column:1/-1; text-align:center;">Waiting for students to join...</p>`;
    return;
  }

  listEl.innerHTML = lobbyState.players.map(p => `
    <div class="player-chip">
      <span class="player-chip-emoji">${getAvatarEmoji(p.avatar)}</span>
      <span class="player-chip-id">${p.student_id}</span>
    </div>
  `).join('');
}

async function loadLobbyPlayers(sessionId) {
  if (!state?.supabase || !sessionId) return;
  const { data, error } = await state.supabase
    .from('players')
    .select('*')
    .eq('session_id', sessionId);

  if (error) {
    console.error('Could not load lobby players:', error.message);
    renderTeacherLobbyPlayers(`Error loading players: ${error.message}`);
    return;
  }

  lobbyState.players = (data || []).filter(p => p.is_removed !== true);
  renderTeacherLobbyPlayers();
}

function subscribeToLobbyPlayers(sessionId) {
  if (!state?.supabase || !sessionId) return;
  if (lobbyState.playerChannel) {
    state.supabase.removeChannel(lobbyState.playerChannel);
  }
  lobbyState.playerChannel = state.supabase
    .channel(`lobby_players_${sessionId}`)
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'players', filter: `session_id=eq.${sessionId}` },
      () => loadLobbyPlayers(sessionId)
    )
    .subscribe();
}

function showStudentWaitingRoom(player, gameCode) {
  lobbyState.myPlayer = player;
  if (typeof state !== 'undefined') state.activeView = 'student';
  saveStudentProfile(player, gameCode);

  document.getElementById('teacher-view')?.classList.add('hidden');
  document.getElementById('student-view')?.classList.remove('hidden');
  document.getElementById('student-join-form')?.classList.add('hidden');

  const room = document.getElementById('student-waiting-room');
  if (room) room.classList.remove('hidden');

  const avEl = document.getElementById('waiting-avatar');
  const idEl = document.getElementById('waiting-student-id');
  const codeEl = document.getElementById('waiting-game-code');
  const editInput = document.getElementById('edit-student-id-input');

  if (avEl) avEl.textContent = getAvatarEmoji(player.avatar);
  if (idEl) idEl.textContent = player.student_id;
  if (codeEl) codeEl.textContent = gameCode;
  if (editInput) editInput.value = player.student_id;
}

async function enterActiveGameIfRunning(session, player) {
  if (!session || !player) return;
  if (typeof state !== 'undefined') state.activeView = 'student';

  if (typeof ensureSessionChannel === 'function') {
    ensureSessionChannel(session.id);
  }

  if (session.status === 'active') {
    // Jump straight out of the lobby and request the live question from the teacher
    if (typeof window.studentRequestLiveQuestion === 'function') {
      window.studentRequestLiveQuestion(session.id, player);
    }
  } else if (session.status === 'results') {
    if (typeof window.studentShowGameEndedScreen === 'function') {
      window.studentShowGameEndedScreen();
    }
  }
}

async function studentJoinSession() {
  const codeInput = document.getElementById('student-code-input');
  const idInput = document.getElementById('student-id-input');
  const msgEl = document.getElementById('student-join-msg');
  if (!state?.supabase) {
    if (msgEl) msgEl.textContent = '⚠️ Not connected to Supabase yet.';
    return;
  }

  const gameCode = (codeInput?.value || '').trim().toUpperCase();
  const studentId = (idInput?.value || '').trim().toUpperCase();
  if (gameCode.length !== 6) {
    if (msgEl) msgEl.textContent = '⚠️ Enter the 6-character Game Code.';
    return;
  }
  if (!studentId) {
    if (msgEl) msgEl.textContent = '⚠️ Enter your Student ID.';
    return;
  }

  const { data: sessions, error: sErr } = await state.supabase
    .from('game_sessions')
    .select('*')
    .ilike('game_code', gameCode)
    .limit(1);

  if (sErr) {
    if (msgEl) msgEl.textContent = `❌ Database error: ${sErr.message}`;
    return;
  }

  const session = sessions && sessions[0];
  if (!session) {
    if (msgEl) msgEl.textContent = `❌ Game code "${gameCode}" not found. Check the smartboard!`;
    return;
  }

  // Check if this Student ID already joined this session -> REJOIN seamlessly!
  const { data: existingList } = await state.supabase
    .from('players')
    .select('*')
    .eq('session_id', session.id)
    .ilike('student_id', studentId)
    .limit(1);

  let player = existingList && existingList[0];

  if (!player) {
    const recoveryTokenHash = generateRecoveryTokenHash();
    try {
      localStorage.setItem(`qv_token_${session.id}`, recoveryTokenHash);
    } catch (_) {}

    const { data: inserted, error: pErr } = await state.supabase
      .from('players')
      .insert({
        session_id: session.id,
        student_id: studentId,
        avatar: lobbyState.selectedAvatar,
        recovery_token_hash: recoveryTokenHash
      })
      .select()
      .single();

    if (pErr || !inserted) {
      if (msgEl) msgEl.textContent = `❌ Could not join: ${pErr?.message || 'Try another Student ID.'}`;
      return;
    }
    player = inserted;
  }

  showStudentWaitingRoom(player, session.game_code);
  lobbyState.activeSessionId = session.id;
  loadLobbyPlayers(session.id);

  // If the game is already playing, go straight into the live question!
  await enterActiveGameIfRunning(session, player);
}

async function tryAutoReconnectStudent() {
  if (!state?.supabase) return;
  const saved = getSavedStudentProfile();
  if (!saved) return;

  // Don't auto-hijack the teacher if they are on the main dashboard without ?join=
  const params = new URLSearchParams(window.location.search);
  const joinCode = params.get('join')?.toUpperCase();
  if (params.get('remote')) return;

  // If ?join=CODE matches a different game, let them join the new one
  if (joinCode && saved.gameCode && joinCode !== saved.gameCode) return;

  const { data: session } = await state.supabase
    .from('game_sessions')
    .select('*')
    .eq('id', saved.player.session_id)
    .maybeSingle();

  if (!session) {
    clearSavedStudentProfile();
    return;
  }

  // Only auto-enter if the game is currently active or waiting
  if (session.status !== 'active' && session.status !== 'waiting' && session.status !== 'lobby') {
    return;
  }

  const { data: freshPlayer } = await state.supabase
    .from('players')
    .select('*')
    .eq('id', saved.player.id)
    .maybeSingle();

  if (!freshPlayer) {
    clearSavedStudentProfile();
    return;
  }

  showStudentWaitingRoom(freshPlayer, session.game_code);
  lobbyState.activeSessionId = session.id;
  await enterActiveGameIfRunning(session, freshPlayer);
}

async function studentUpdateProfile() {
  const editInput = document.getElementById('edit-student-id-input');
  const msgEl = document.getElementById('student-edit-msg');
  if (!state?.supabase || !lobbyState.myPlayer) return;

  const newId = (editInput?.value || '').trim().toUpperCase();
  if (!newId) return;

  const { error } = await state.supabase
    .from('players')
    .update({ student_id: newId, avatar: lobbyState.selectedAvatar })
    .eq('id', lobbyState.myPlayer.id);

  if (error) {
    if (msgEl) msgEl.textContent = `❌ Update failed: ${error.message}`;
    return;
  }

  lobbyState.myPlayer.student_id = newId;
  lobbyState.myPlayer.avatar = lobbyState.selectedAvatar;
  saveStudentProfile(lobbyState.myPlayer, lobbyState.activeGameCode || document.getElementById('waiting-game-code')?.textContent);

  const idEl = document.getElementById('waiting-student-id');
  const avEl = document.getElementById('waiting-avatar');
  if (idEl) idEl.textContent = newId;
  if (avEl) avEl.textContent = getAvatarEmoji(lobbyState.selectedAvatar);
  if (msgEl) msgEl.textContent = '✅ Profile updated!';
}

async function studentLeaveLobby() {
  if (state?.supabase && lobbyState.myPlayer) {
    await state.supabase.from('players').delete().eq('id', lobbyState.myPlayer.id);
  }
  clearSavedStudentProfile();
  lobbyState.myPlayer = null;
  document.body.classList.remove('student-live-fullscreen');
  document.documentElement.classList.remove('student-live-fullscreen');
  document.getElementById('student-waiting-room')?.classList.add('hidden');
  document.getElementById('student-live-question')?.classList.add('hidden');
  document.getElementById('student-join-form')?.classList.remove('hidden');
}

const codeObserver = new MutationObserver(() => syncGameCodeQr());

document.addEventListener('DOMContentLoaded', () => {
  renderAvatarPicker();

  const codeEl = document.getElementById('active-code-display');
  if (codeEl) {
    codeObserver.observe(codeEl, { childList: true, characterData: true, subtree: true });
    syncGameCodeQr();
  }

  const params = new URLSearchParams(window.location.search);
  const joinCode = params.get('join');
  if (joinCode) {
    if (typeof state !== 'undefined') state.activeView = 'student';
    const codeInput = document.getElementById('student-code-input');
    if (codeInput) codeInput.value = joinCode.toUpperCase();
    document.getElementById('teacher-view')?.classList.add('hidden');
    document.getElementById('student-view')?.classList.remove('hidden');
  }

  document.getElementById('btn-student-join')?.addEventListener('click', studentJoinSession);
  document.getElementById('btn-student-update')?.addEventListener('click', studentUpdateProfile);
  document.getElementById('btn-student-leave')?.addEventListener('click', studentLeaveLobby);

  document.getElementById('btn-enlarge-qr')?.addEventListener('click', () => {
    syncGameCodeQr();
    document.getElementById('qr-modal')?.classList.remove('hidden');
  });

  document.getElementById('gs-btn-student-qr')?.addEventListener('click', () => {
    syncGameCodeQr();
  });

  document.getElementById('btn-close-qr')?.addEventListener('click', () => {
    document.getElementById('qr-modal')?.classList.add('hidden');
  });

  // Give Supabase a moment to initialize, then auto-reconnect returning students
  setTimeout(tryAutoReconnectStudent, 350);
});
