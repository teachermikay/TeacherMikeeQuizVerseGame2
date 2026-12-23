// QUIZVERSE — Stage 8: Photograph-Friendly Final Results & Clean Teardown
// Displays temporary session stats only. Zero permanent reports are saved.

window.renderFinalResultsScreen = async function () {
  if (!state.supabase || !state.currentSession) return;

  const { data: players } = await state.supabase
    .from('players')
    .select('id, student_id, avatar, score, correct_count, incorrect_count, best_streak, hearts, is_eliminated, total_response_ms, team_id')
    .eq('session_id', state.currentSession.id)
    .eq('is_removed', false)
    .order('score', { ascending: false });

  const { data: teams } = await state.supabase
    .from('teams')
    .select('id, name, color, score')
    .eq('session_id', state.currentSession.id);

  const list = players || [];
  const teamList = teams || [];

  // Calculate accuracy & average response time for each player
  const enriched = list.map(p => {
    const answered = (p.correct_count || 0) + (p.incorrect_count || 0);
    const accuracy = answered > 0 ? Math.round(((p.correct_count || 0) / answered) * 100) : 0;
    const avgSec = answered > 0 ? ((p.total_response_ms || 0) / answered / 1000).toFixed(1) : '0.0';
    return { ...p, answered, accuracy, avgSec: Number(avgSec) };
  });

  // Compute Achievements / Awards
  const champion = enriched[0] || null;
  const sharpshooter = [...enriched].sort((a, b) => b.accuracy - a.accuracy || b.correct_count - a.correct_count)[0] || null;
  const speedDemon = [...enriched].filter(p => p.answered > 0).sort((a, b) => a.avgSec - b.avgSec)[0] || null;
  const streakMaster = [...enriched].sort((a, b) => (b.best_streak || 0) - (a.best_streak || 0))[0] || null;

  // Compute Team Totals if teams exist
  const teamTotals = teamList.map(t => {
    const members = enriched.filter(p => p.team_id === t.id);
    const totalScore = members.reduce((sum, m) => sum + (m.score || 0), 0);
    return { ...t, totalScore, memberCount: members.length };
  }).sort((a, b) => b.totalScore - a.totalScore);

  const panel = document.getElementById('panel-results');
  if (!panel) return;

  panel.innerHTML = `
    <div style="text-align:center; margin-bottom:1rem;">
      <h2 class="hero-logo-big" style="font-size:clamp(1.7rem,4vw,2.6rem);">🏆 FINAL RESULTS</h2>
      <p class="section-desc" style="margin-bottom:0.25rem;">
        ${state.currentSession.class_label ? `Class: <strong>${state.currentSession.class_label}</strong> &nbsp;|&nbsp; ` : ''}
        Game Code: <strong style="color:var(--gold);">${state.currentSession.game_code}</strong> &nbsp;|&nbsp;
        Players: <strong>${enriched.length}</strong>
      </p>
      <p style="font-size:0.85rem; color:var(--cyan);">📸 Take a photo of this screen now—nothing is permanently saved.</p>
    </div>

    ${renderPodiumHtml(enriched.slice(0, 3))}

    <div class="qe-choices-grid" style="margin:1.25rem 0;">
      ${champion ? awardCard('👑 Grand Champion', `${getAvatarEmoji(champion.avatar)} ${champion.student_id}`, `${champion.score || 0} pts`) : ''}
      ${sharpshooter ? awardCard('🎯 Sharpshooter', `${getAvatarEmoji(sharpshooter.avatar)} ${sharpshooter.student_id}`, `${sharpshooter.accuracy}% Accuracy`) : ''}
      ${speedDemon ? awardCard('⚡ Speed Demon', `${getAvatarEmoji(speedDemon.avatar)} ${speedDemon.student_id}`, `${speedDemon.avgSec}s avg`) : ''}
      ${streakMaster && (streakMaster.best_streak || 0) > 0 ? awardCard('🔥 Streak Master', `${getAvatarEmoji(streakMaster.avatar)} ${streakMaster.student_id}`, `${streakMaster.best_streak} in a row`) : ''}
    </div>

    ${teamTotals.length > 0 ? `
      <h3 style="color:var(--gold); margin:1rem 0 0.5rem;">⚔️ Team Standings</h3>
      <div class="qe-choices-grid" style="margin-bottom:1.25rem;">
        ${teamTotals.map((t, i) => `
          <div class="player-chip" style="border-color:${t.color}; justify-content:space-between;">
            <strong style="color:${t.color};">#${i + 1} ${t.name} (${t.memberCount})</strong>
            <strong style="color:var(--gold);">${t.totalScore} pts</strong>
          </div>
        `).join('')}
      </div>
    ` : ''}

    <h3 style="color:var(--cyan); margin:1rem 0 0.5rem;">📋 Full Leaderboard</h3>
    <div style="overflow-x:auto;">
      <table style="width:100%; border-collapse:collapse; font-size:0.95rem;">
        <thead>
          <tr style="border-bottom:2px solid var(--card-border); color:var(--gold); text-align:left;">
            <th style="padding:0.55rem;">Rank</th>
            <th style="padding:0.55rem;">Player</th>
            <th style="padding:0.55rem; text-align:right;">Score</th>
            <th style="padding:0.55rem; text-align:right;">Accuracy</th>
            <th style="padding:0.55rem; text-align:right;">Avg Time</th>
            <th style="padding:0.55rem; text-align:right;">Best Streak</th>
          </tr>
        </thead>
        <tbody>
          ${enriched.map((p, idx) => `
            <tr style="border-bottom:1px solid rgba(255,255,255,0.08);">
              <td style="padding:0.55rem; font-weight:700; color:var(--cyan);">#${idx + 1}</td>
              <td style="padding:0.55rem;">${getAvatarEmoji(p.avatar)} <strong>${p.student_id}</strong></td>
              <td style="padding:0.55rem; text-align:right; color:var(--gold); font-weight:700;">${p.score || 0}</td>
              <td style="padding:0.55rem; text-align:right; color:var(--emerald);">${p.accuracy}% (${p.correct_count || 0}/${p.answered})</td>
              <td style="padding:0.55rem; text-align:right;">${p.avgSec}s</td>
              <td style="padding:0.55rem; text-align:right;">${p.best_streak || 0}</td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    </div>

    <div class="action-row" style="justify-content:center; margin-top:1.5rem;">
      <button type="button" class="btn btn-danger" onclick="endTempSession()">🛑 END GAME &amp; CLEAR DATA</button>
    </div>
  `;

  switchTab('results');
};

function renderPodiumHtml(top3) {
  if (top3.length === 0) return '';
  const order = [
    { p: top3[1], rank: 2, medal: '🥈', height: '84px', color: '#c0c8e0' },
    { p: top3[0], rank: 1, medal: '🥇', height: '116px', color: '#ffd94a' },
    { p: top3[2], rank: 3, medal: '🥉', height: '64px', color: '#ff9b54' }
  ];
  return `
    <div style="display:flex; justify-content:center; align-items:flex-end; gap:0.85rem; margin:1.25rem 0;">
      ${order.map(slot => slot.p ? `
        <div class="qv-podium-slot rank-${slot.rank}" style="text-align:center; min-width:96px; flex:1; max-width:170px;">
          ${slot.rank === 1 ? '<img src="ASSETS/crown-gold.svg" alt="Champion Crown" class="qv-crown-badge" />' : ''}
          <div style="font-size:2.4rem;">${getAvatarEmoji(slot.p.avatar)}</div>
          <div style="font-weight:700; color:${slot.color}; margin-bottom:0.2rem;">${slot.p.student_id}</div>
          <div style="font-size:0.85rem; margin-bottom:0.35rem;">${slot.p.score || 0} pts</div>
          <div style="height:${slot.height}; background:linear-gradient(180deg, ${slot.color}33, #181038); border:2px solid ${slot.color}; border-radius:12px 12px 0 0; display:flex; align-items:center; justify-content:center; font-size:1.8rem;">
            ${slot.medal}
          </div>
        </div>
      ` : '').join('')}
    </div>
  `;
}

function awardCard(title, winner, stat) {
  return `
    <div class="arena-card qv-award-card" style="padding:0.85rem; text-align:center; border-color:rgba(255,217,74,0.55);">
      <div style="font-size:0.85rem; color:var(--gold); font-weight:700;">${title}</div>
      <div style="font-size:1.2rem; font-weight:700; margin:0.25rem 0;">${winner}</div>
      <div style="font-size:0.85rem; color:var(--cyan);">${stat}</div>
    </div>
  `;
}

// Hook into Game Engine's final leaderboard button
document.addEventListener('DOMContentLoaded', () => {
  if (typeof teacherShowFinalLeaderboard === 'function') {
    teacherShowFinalLeaderboard = async function () {
      await state.supabase
        .from('game_sessions')
        .update({ status: 'results' })
        .eq('id', state.currentSession.id);
      await window.renderFinalResultsScreen();
    };
  }
});