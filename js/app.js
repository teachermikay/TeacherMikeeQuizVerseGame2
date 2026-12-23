// QUIZVERSE — App Controller (Stages 3–5)
const state = {
  supabase: null,
  activeView: 'teacher',
  activeTab: 'arena',
  currentSession: null,
  hostKey: null
};

function generateGameCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}

function generateSecretToken() {
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
}

async function sha256(text) {
  const data = new TextEncoder().encode(text);
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(hashBuffer))
    .map(b => b.toString(16).padStart(2, '0'))
    .join('');
}

function setConnectionStatus(statusText, type) {
  const pill = document.getElementById('conn-status');
  pill.textContent = statusText;
  pill.className = `pill ${type || ''}`;
}

function switchView(view) {
  state.activeView = view;
  document.getElementById('teacher-view').classList.toggle('hidden', view !== 'teacher');
  document.getElementById('student-view').classList.toggle('hidden', view !== 'student');
  document.getElementById('btn-view-teacher').classList.toggle('btn-gold', view === 'teacher');
  document.getElementById('btn-view-teacher').classList.toggle('btn-outline', view !== 'teacher');
  document.getElementById('btn-view-student').classList.toggle('btn-gold', view === 'student');
  document.getElementById('btn-view-student').classList.toggle('btn-outline', view !== 'student');
}

function switchTab(tabName) {
  state.activeTab = tabName;
  document.querySelectorAll('.dash-tab').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.tab === tabName);
  });
  document.querySelectorAll('.tab-panel').forEach(panel => {
    panel.classList.toggle('hidden', panel.id !== `panel-${tabName}`);
  });
}

async function createTempSession() {
  const msgEl = document.getElementById('session-message');
  if (!state.supabase) {
    msgEl.textContent = '⚠️ Paste your Supabase Publishable Key into js/supabase-config.js first.';
    return;
  }

  const classLabel = document.getElementById('class-label-input').value.trim();
  const gameMode = document.getElementById('game-mode-select').value;
  const gameCode = generateGameCode();
  const hostKey = generateSecretToken();
  const hostKeyHash = await sha256(hostKey);

  msgEl.textContent = 'Opening magical arena...';

  const { data, error } = await state.supabase
    .from('game_sessions')
    .insert({
      game_code: gameCode,
      host_key_hash: hostKeyHash,
      class_label: classLabel,
      game_mode: gameMode,
      status: 'lobby',
      late_join_enabled: true
    })
    .select('id, game_code, class_label, game_mode, status, late_join_enabled')
    .single();

  if (error) {
    console.error(error);
    msgEl.textContent = `❌ Could not create session: ${error.message}`;
    return;
  }

  state.currentSession = data;
  state.hostKey = hostKey;

  document.getElementById('active-code-display').textContent = data.game_code;
  document.getElementById('active-session-box').classList.remove('hidden');
  document.getElementById('btn-create-session').classList.add('hidden');
  msgEl.textContent = `✅ Temporary session ready! Students can scan the QR code or enter ${data.game_code}.`;

  if (typeof window.subscribeTeacherLobby === 'function') {
    window.subscribeTeacherLobby(data);
  }
}

async function endTempSession() {
  if (!state.supabase || !state.currentSession) return;
  const msgEl = document.getElementById('session-message');
  msgEl.textContent = 'Closing arena and clearing temporary session...';

  const { error } = await state.supabase
    .from('game_sessions')
    .delete()
    .eq('id', state.currentSession.id);

  if (error) {
    console.error(error);
    msgEl.textContent = `⚠️ Error clearing session: ${error.message}`;
    return;
  }

  state.currentSession = null;
  state.hostKey = null;
  document.getElementById('active-session-box').classList.add('hidden');
  document.getElementById('btn-create-session').classList.remove('hidden');
  msgEl.textContent = '🧹 Game ended! All temporary session data has been cleared.';

  if (typeof window.clearTeacherLobby === 'function') {
    window.clearTeacherLobby();
  }
}

document.addEventListener('DOMContentLoaded', () => {
  state.supabase = window.initSupabaseClient();
  if (state.supabase) {
    setConnectionStatus('● Supabase Ready', 'connected');
  } else {
    setConnectionStatus('● Add Key in config', 'error');
  }

  document.getElementById('btn-view-teacher').addEventListener('click', () => switchView('teacher'));
  document.getElementById('btn-view-student').addEventListener('click', () => switchView('student'));
  document.querySelectorAll('.dash-tab').forEach(btn => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
  });
  document.getElementById('btn-create-session').addEventListener('click', createTempSession);
  document.getElementById('btn-end-session').addEventListener('click', endTempSession);
});