// QUIZVERSE — Stage 7: Smart Team Maker, Power-Ups & Wireless Teacher Remote
// All data is temporary and wiped automatically when the game session ends.

const TEAM_DEFAULTS = [
  { name: 'Dragon Knights',  color: '#ff6b6b' },
  { name: 'Phoenix Guild',   color: '#48e5ff' },
  { name: 'Unicorn Magic',   color: '#ff6bd6' },
  { name: 'Thunder Wolves',  color: '#ffd94a' },
  { name: 'Emerald Owls',    color: '#38f2a2' },
  { name: 'Star Griffins',   color: '#a98bff' }
];

const POWERUP_CATALOG = [
  { type: 'double_points', name: 'Double Points', icon: '✖️2️⃣', cost: 50, desc: 'Doubles game points for the next correct answer.' },
  { type: 'bonus_coins',   name: 'Bonus Coins',   icon: '🪙',   cost: 30, desc: 'Instantly adds +40 extra Bonus Coins.' },
  { type: 'shield',        name: 'Shield',        icon: '🛡️',  cost: 40, desc: 'Protects against a defined point penalty.' },
  { type: 'lucky_star',    name: 'Lucky Star',    icon: '🌟',   cost: 60, desc: 'Gives a random bonus (+25 to +100 game points).' }
];

const teamState = {
  teams: [],
  locked: false,
  collabRoundActive: false
};

// --- SMART TEAM MAKER ---
async function generateBalancedTeams() {
  if (!state.supabase || !state.currentSession) {
    alert('Create a game session in Game Arena first!');
    return;
  }
  const teamCount = Math.max(2, Math.min(6, Number(document.getElementById('team-count-input')?.value) || 2));

  // Fetch active players
  const { data: players, error: pErr } = await state.supabase
    .from('players')
    .select('id, student_id, avatar')
    .eq('session_id', state.currentSession.id)
    .eq('is_removed', false);

  if (pErr || !players || players.length === 0) {
    alert('Wait for students to join the lobby first before creating teams.');
    return;
  }

  // Delete any old temporary teams for this session
  await state.supabase.from('teams').delete().eq('session_id', state.currentSession.id);

  // Create new teams
  const createdTeams = [];
  for (let i = 0; i < teamCount; i++) {
    const def = TEAM_DEFAULTS[i % TEAM_DEFAULTS.length];
    const { data: t } = await state.supabase
      .from('teams')
      .insert({
        session_id: state.currentSession.id,
        name: def.name,
        color: def.color,
        score: 0,
        bonus_coins: 0
      })
      .select('*')
      .single();
    if (t) createdTeams.push({ ...t, members: [] });
  }

  // Shuffle players and deal them round-robin (e.g. 23 into 4 -> 6,6,6,5)
  const shuffled = shuffleArray(players);
  for (let i = 0; i < shuffled.length; i++) {
    const team = createdTeams[i % createdTeams.length];
    team.members.push(shuffled[i]);
    await state.supabase
      .from('players')
      .update({ team_id: team.id })
      .eq('id', shuffled[i].id);
  }

  // Assign separate Collaborative-Round Captain & permanent Power-Up Captain
  for (const team of createdTeams) {
    if (team.members.length > 0) {
      const powerCap = team.members[Math.floor(Math.random() * team.members.length)].id;
      const collabCap = team.members[0].id;
      team.powerup_captain_id = powerCap;
      team.collab_captain_id = collabCap;
      await state.supabase
        .from('teams')
        .update({ powerup_captain_id: powerCap, collab_captain_id: collabCap })
        .eq('id', team.id);
    }
  }

  teamState.teams = createdTeams;
  renderTeamsPanel();
}

function renderTeamsPanel() {
  const box = document.getElementById('teams-board');
  if (!box) return;
  if (teamState.teams.length === 0) {
    box.innerHTML = `<p style="color:var(--text-muted);">No teams generated yet. Pick the number of teams and click <strong>⚖️ Auto-Balance Teams</strong>.</p>`;
    return;
  }

  box.innerHTML = `
    <div class="qe-choices-grid">
      ${teamState.teams.map(t => `
        <div class="arena-card" style="border-color:${t.color}; padding:0.9rem;">
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:0.5rem;">
            <strong style="color:${t.color}; font-size:1.1rem;">${t.name}</strong>
            <span class="pill" style="font-size:0.78rem;">${t.members.length} player${t.members.length === 1 ? '' : 's'}</span>
          </div>
          <div style="display:flex; flex-direction:column; gap:0.35rem;">
            ${t.members.map(m => {
              const isPower = m.id === t.powerup_captain_id;
              const isCollab = m.id === t.collab_captain_id;
              return `
                <div class="player-chip" style="padding:0.4rem 0.6rem;">
                  <span>${getAvatarEmoji(m.avatar)}</span>
                  <strong style="flex:1; color:var(--gold);">${m.student_id}</strong>
                  ${isPower ? '<span title="Team Power-Up Captain">⚡</span>' : ''}
                  ${isCollab ? '<span title="Collaborative-Round Captain">👑</span>' : ''}
                </div>
              `;
            }).join('')}
          </div>
        </div>
      `).join('')}
    </div>
  `;
}

// --- POWER-UPS CATALOG & TEMPORARY SHOP ---
function renderPowerUpCatalog() {
  const box = document.getElementById('powerup-catalog-box');
  if (!box) return;
  box.innerHTML = `
    <div class="qe-choices-grid">
      ${POWERUP_CATALOG.map(p => `
        <div class="arena-card" style="padding:0.85rem;">
          <div style="display:flex; justify-content:space-between; align-items:center;">
            <strong style="color:var(--gold);">${p.icon} ${p.name}</strong>
            <span class="pill" style="font-size:0.78rem; color:var(--cyan);">🪙 ${p.cost}</span>
          </div>
          <p style="font-size:0.88rem; color:var(--text-muted); margin-top:0.35rem;">${p.desc}</p>
        </div>
      `).join('')}
    </div>
  `;
}

// --- WIRELESS TEACHER REMOTE (SMARTPHONE / IPAD CONTROL) ---
function openTeacherRemoteModal() {
  if (!state.currentSession || !state.hostKey) {
    alert('Create a game session first so the remote can pair securely.');
    return;
  }
  const base = window.location.href.split('?')[0].split('#')[0];
  const remoteUrl = `${base}?remote=${encodeURIComponent(state.currentSession.game_code)}&key=${encodeURIComponent(state.hostKey)}`;
  const qrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=280x280&data=${encodeURIComponent(remoteUrl)}`;

  const box = document.getElementById('remote-qr-box');
  if (box) {
    box.innerHTML = `
      <img src="${qrUrl}" alt="Private Teacher Remote QR Code" width="260" height="260" style="border-radius:12px; background:#fff; padding:8px; border:3px solid var(--gold);" />
      <p style="font-size:0.82rem; color:var(--danger); margin-top:0.5rem;">🔒 Private! Only scan this with YOUR phone or iPad.</p>
      <p style="font-size:0.75rem; color:var(--text-muted); word-break:break-all; margin-top:0.25rem;">${remoteUrl}</p>
    `;
  }
  document.getElementById('remote-qr-modal')?.classList.remove('hidden');
}

async function initRemoteModeIfPresent() {
  const params = new URLSearchParams(window.location.search);
  const remoteCode = params.get('remote');
  const remoteKey = params.get('key');
  if (!remoteCode || !remoteKey || !state.supabase) return;

  // Hide normal teacher/student views and show clean mobile remote controller
  document.getElementById('teacher-view')?.classList.add('hidden');
  document.getElementById('student-view')?.classList.add('hidden');
  document.querySelector('.view-switch')?.classList.add('hidden');
  const remoteView = document.getElementById('teacher-remote-view');
  if (!remoteView) return;
  remoteView.classList.remove('hidden');

  const statusEl = document.getElementById('remote-status-msg');
  statusEl.textContent = `Pairing with session ${remoteCode}...`;

  const { data: session, error } = await state.supabase
    .from('game_sessions')
    .select('*')
    .eq('game_code', remoteCode.toUpperCase())
    .maybeSingle();

  if (error || !session) {
    statusEl.textContent = '❌ Session not found or already ended.';
    return;
  }

  const keyHash = await sha256(remoteKey);
  if (keyHash !== session.host_key_hash) {
    statusEl.textContent = '🔒 Invalid remote security key. Access denied.';
    return;
  }

  state.currentSession = session;
  state.hostKey = remoteKey;
  statusEl.textContent = `✅ Connected to Game ${session.game_code}! Tap below to control the smartboard.`;

  const channel = ensureSessionChannel(session.id);

  const sendRemoteCmd = async (cmd) => {
    await channel.send({ type: 'broadcast', event: 'remote_command', payload: { cmd } });
    statusEl.textContent = `📡 Sent command: ${cmd.toUpperCase()}`;
  };

  document.getElementById('rm-start')?.addEventListener('click', () => sendRemoteCmd('start'));
  document.getElementById('rm-lock')?.addEventListener('click', () => sendRemoteCmd('lock'));
  document.getElementById('rm-reveal')?.addEventListener('click', () => sendRemoteCmd('reveal'));
  document.getElementById('rm-exp')?.addEventListener('click', () => sendRemoteCmd('explanation'));
  document.getElementById('rm-next')?.addEventListener('click', () => sendRemoteCmd('next'));
  document.getElementById('rm-end')?.addEventListener('click', () => sendRemoteCmd('end'));
}

// Smartboard: listen for commands sent from the teacher's paired phone/iPad
function attachRemoteListener(sessionId) {
  if (!state.supabase) return;
  const channel = ensureSessionChannel(sessionId);
  channel.on('broadcast', { event: 'remote_command' }, ({ payload }) => {
    if (!payload?.cmd) return;
    if (payload.cmd === 'start')       document.getElementById('btn-start-game')?.click();
    if (payload.cmd === 'lock')        document.getElementById('btn-t-lock')?.click();
    if (payload.cmd === 'reveal')      document.getElementById('btn-t-reveal')?.click();
    if (payload.cmd === 'explanation') document.getElementById('btn-t-exp')?.click();
    if (payload.cmd === 'next')        document.getElementById('btn-t-next')?.click();
    if (payload.cmd === 'end')         document.getElementById('btn-end-session')?.click();
  });
}

document.addEventListener('DOMContentLoaded', () => {
  renderPowerUpCatalog();
  document.getElementById('btn-generate-teams')?.addEventListener('click', generateBalancedTeams);
  document.getElementById('btn-open-remote')?.addEventListener('click', openTeacherRemoteModal);
  document.getElementById('btn-close-remote')?.addEventListener('click', () => {
    document.getElementById('remote-qr-modal')?.classList.add('hidden');
  });

  // Wire up remote listener whenever a teacher creates a session
  const origSubscribe = window.subscribeTeacherLobby;
  window.subscribeTeacherLobby = function (session) {
    if (typeof origSubscribe === 'function') origSubscribe(session);
    attachRemoteListener(session.id);
  };

  // Check if this device was opened via the ?remote=CODE&key=KEY QR code
  initRemoteModeIfPresent();
});