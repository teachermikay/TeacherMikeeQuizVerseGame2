// QUIZVERSE — Stage 4: Local Quiz Creator, Editor & Portable Import/Export
// 100% Local in browser memory. NOTHING is uploaded to Supabase.

window.QUIZVERSE_QUIZ = {
  title: 'Untitled Quiz',
  questions: []
};

const SYMBOLS = [
  { key: 'star', label: '★ Star', cls: 'sym-star' },
  { key: 'diamond', label: '◆ Diamond', cls: 'sym-diamond' },
  { key: 'lightning', label: '⚡ Lightning', cls: 'sym-lightning' },
  { key: 'moon', label: '☾ Moon', cls: 'sym-moon' }
];

function makeEmptyQuestion(type = 'four_choice') {
  return {
    id: 'q_' + Date.now() + '_' + Math.floor(Math.random() * 1000),
    type,
    prompt: '',
    timer: 20,
    explanation: '',
    image: null, // base64 Data URL stored locally inside the quiz package
    choices: type === 'true_false'
      ? [
          { text: 'True', image: null },
          { text: 'False', image: null }
        ]
      : [
          { text: '', image: null },
          { text: '', image: null },
          { text: '', image: null },
          { text: '', image: null }
        ],
    correctIndex: 0, // for single-choice & true/false
    acceptedAnswers: '' // for short_answer / numeric
  };
}

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

function renderQuizEditor() {
  const container = document.getElementById('quiz-editor-root');
  if (!container) return;

  const qList = window.QUIZVERSE_QUIZ.questions;

  container.innerHTML = `
    <div class="qe-toolbar">
      <div class="field" style="margin-bottom:0; flex:1; min-width:220px;">
        <label for="qe-title-input">Quiz Title (Local Only)</label>
        <input id="qe-title-input" type="text" value="${escapeHtml(window.QUIZVERSE_QUIZ.title)}" placeholder="e.g., Grade 5 Science - Solar System" />
      </div>
      <div class="action-row" style="margin-top:0;">
        <button type="button" class="btn btn-primary" id="qe-add-q">➕ Add Question</button>
        <button type="button" class="btn btn-gold" id="qe-export-json">💾 Export Quiz Package</button>
        <label class="btn btn-outline" style="cursor:pointer;">
          📂 Import Quiz Package
          <input type="file" id="qe-import-json" accept=".json" class="hidden" />
        </label>
      </div>
    </div>

    <div class="qe-quick-tools">
      <button type="button" class="btn btn-outline" id="qe-toggle-paste">📋 Quick Copy-Paste Import</button>
      <button type="button" class="btn btn-outline" id="qe-dl-template">📥 Download Excel Template (.csv)</button>
      <label class="btn btn-outline" style="cursor:pointer;">
        📊 Import Excel/CSV
        <input type="file" id="qe-import-csv" accept=".csv" class="hidden" />
      </label>
      <span class="pill" style="margin-left:auto;">${qList.length} Question${qList.length === 1 ? '' : 's'}</span>
    </div>

    <div id="qe-paste-box" class="arena-card hidden" style="margin-bottom:1rem;">
      <h3 style="color:var(--cyan); margin-bottom:0.4rem;">Quick Copy-Paste Format</h3>
      <p class="section-desc" style="margin-bottom:0.6rem;">
        Paste one question per line using <code>|</code> (vertical bar):<br/>
        <code>Question | Choice 1 | Choice 2 | Choice 3 | Choice 4 | Correct# (1-4) | Timer</code>
      </p>
      <textarea id="qe-paste-area" rows="5" style="width:100%; border-radius:12px; padding:0.75rem; background:#0b0820; color:#fff; border:2px solid var(--card-border); font-family:var(--font-main);" placeholder="What planet is known as the Red Planet? | Venus | Mars | Jupiter | Saturn | 2 | 20"></textarea>
      <div class="action-row">
        <button type="button" class="btn btn-primary" id="qe-parse-paste">✨ Add Pasted Questions</button>
        <button type="button" class="btn btn-outline" id="qe-close-paste">Cancel</button>
      </div>
    </div>

    <div id="qe-questions-list"></div>
    <p id="qe-status-msg" class="section-desc" style="margin-top:0.8rem; margin-bottom:0;"></p>
  `;

  document.getElementById('qe-title-input').addEventListener('input', e => {
    window.QUIZVERSE_QUIZ.title = e.target.value;
  });

  document.getElementById('qe-add-q').addEventListener('click', () => {
    window.QUIZVERSE_QUIZ.questions.push(makeEmptyQuestion('four_choice'));
    renderQuizEditor();
  });

  document.getElementById('qe-export-json').addEventListener('click', exportQuizPackage);
  document.getElementById('qe-import-json').addEventListener('change', importQuizPackage);
  document.getElementById('qe-dl-template').addEventListener('click', downloadCsvTemplate);
  document.getElementById('qe-import-csv').addEventListener('change', importCsvFile);

  document.getElementById('qe-toggle-paste').addEventListener('click', () => {
    document.getElementById('qe-paste-box').classList.toggle('hidden');
  });
  document.getElementById('qe-close-paste').addEventListener('click', () => {
    document.getElementById('qe-paste-box').classList.add('hidden');
  });
  document.getElementById('qe-parse-paste').addEventListener('click', parsePastedQuestions);

  const listEl = document.getElementById('qe-questions-list');
  if (qList.length === 0) {
    listEl.innerHTML = `
      <div class="code-box" style="border-style:solid; border-color:var(--card-border);">
        <p style="color:var(--text-muted);">No questions yet! Click <strong>➕ Add Question</strong>, use <strong>Quick Copy-Paste</strong>, or import a saved quiz package.</p>
      </div>
    `;
    return;
  }

  qList.forEach((q, idx) => {
    const card = document.createElement('div');
    card.className = 'arena-card qe-q-card';
    card.innerHTML = `
      <div class="qe-q-header">
        <strong style="color:var(--gold); font-size:1.15rem;">Question ${idx + 1}</strong>
        <div class="qe-q-actions">
          <button type="button" class="btn btn-outline qe-btn-sm" data-act="up" data-idx="${idx}" ${idx === 0 ? 'disabled' : ''}>⬆</button>
          <button type="button" class="btn btn-outline qe-btn-sm" data-act="down" data-idx="${idx}" ${idx === qList.length - 1 ? 'disabled' : ''}>⬇</button>
          <button type="button" class="btn btn-outline qe-btn-sm" data-act="dup" data-idx="${idx}">📋 Copy</button>
          <button type="button" class="btn btn-danger qe-btn-sm" data-act="del" data-idx="${idx}">🗑</button>
        </div>
      </div>

      <div class="grid-2" style="margin-top:0.75rem;">
        <div class="field">
          <label>Question Type</label>
          <select class="qe-type" data-idx="${idx}">
            <option value="four_choice" ${q.type === 'four_choice' ? 'selected' : ''}>Four-Choice (★ ◆ ⚡ ☾)</option>
            <option value="true_false" ${q.type === 'true_false' ? 'selected' : ''}>True / False</option>
            <option value="short_answer" ${q.type === 'short_answer' ? 'selected' : ''}>Short Answer</option>
            <option value="numeric" ${q.type === 'numeric' ? 'selected' : ''}>Numeric</option>
          </select>
        </div>
        <div class="field">
          <label>Timer (seconds)</label>
          <input type="number" class="qe-timer" data-idx="${idx}" min="5" max="180" value="${q.timer}" />
        </div>
      </div>

      <div class="field">
        <label>Question Text (You can also paste an image here with Ctrl+V)</label>
        <input type="text" class="qe-prompt" data-idx="${idx}" value="${escapeHtml(q.prompt)}" placeholder="Enter your question..." />
      </div>

      <div class="qe-img-row">
        <label class="btn btn-outline qe-btn-sm" style="cursor:pointer;">
          🖼 ${q.image ? 'Replace Question Image' : 'Add Question Image'}
          <input type="file" accept="image/*" class="hidden qe-q-img-input" data-idx="${idx}" />
        </label>
        ${q.image ? `<img src="${q.image}" class="qe-thumb" alt="Question preview" /><button type="button" class="btn btn-danger qe-btn-sm qe-rm-q-img" data-idx="${idx}">Remove</button>` : ''}
      </div>

      ${renderChoicesHtml(q, idx)}

      <div class="field" style="margin-top:0.75rem; margin-bottom:0;">
        <label>Explanation (Shown only when teacher clicks Show Explanation)</label>
        <input type="text" class="qe-exp" data-idx="${idx}" value="${escapeHtml(q.explanation)}" placeholder="Optional explanation..." />
      </div>
    `;
    listEl.appendChild(card);
  });

  bindQuestionEvents();
}

function renderChoicesHtml(q, qIdx) {
  if (q.type === 'short_answer' || q.type === 'numeric') {
    return `
      <div class="field" style="margin-top:0.75rem;">
        <label>Accepted Correct Answer(s) (separate multiple with commas)</label>
        <input type="text" class="qe-accepted" data-idx="${qIdx}" value="${escapeHtml(q.acceptedAnswers || '')}" placeholder="e.g., Mars, red planet" />
      </div>
    `;
  }

  return `
    <div class="qe-choices-grid">
      ${q.choices.map((c, cIdx) => {
        const sym = SYMBOLS[cIdx] || { label: cIdx + 1, cls: '' };
        const isCorrect = q.correctIndex === cIdx;
        return `
          <div class="qe-choice-item ${isCorrect ? 'is-correct' : ''}">
            <div class="qe-choice-top">
              <span class="symbol-badge ${sym.cls}" style="padding:0.2rem 0.6rem; font-size:0.82rem;">${sym.label}</span>
              <label class="qe-radio-label">
                <input type="radio" name="correct_${qIdx}" class="qe-correct-radio" data-qidx="${qIdx}" data-cidx="${cIdx}" ${isCorrect ? 'checked' : ''} />
                Correct
              </label>
            </div>
            <input type="text" class="qe-choice-text" data-qidx="${qIdx}" data-cidx="${cIdx}" value="${escapeHtml(c.text)}" placeholder="Answer choice ${cIdx + 1}" />
            <div class="qe-img-row" style="margin-top:0.35rem;">
              <label class="btn btn-outline qe-btn-sm" style="cursor:pointer;">
                🖼 ${c.image ? 'Replace' : 'Image'}
                <input type="file" accept="image/*" class="hidden qe-c-img-input" data-qidx="${qIdx}" data-cidx="${cIdx}" />
              </label>
              ${c.image ? `<img src="${c.image}" class="qe-thumb-sm" alt="Choice preview" /><button type="button" class="btn btn-danger qe-btn-sm qe-rm-c-img" data-qidx="${qIdx}" data-cidx="${cIdx}">✕</button>` : ''}
            </div>
          </div>
        `;
      }).join('')}
    </div>
  `;
}

function bindQuestionEvents() {
  const qs = window.QUIZVERSE_QUIZ.questions;

  document.querySelectorAll('[data-act]').forEach(btn => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.dataset.idx);
      const act = btn.dataset.act;
      if (act === 'del') qs.splice(idx, 1);
      if (act === 'dup') qs.splice(idx + 1, 0, JSON.parse(JSON.stringify(qs[idx])));
      if (act === 'up' && idx > 0) [qs[idx - 1], qs[idx]] = [qs[idx], qs[idx - 1]];
      if (act === 'down' && idx < qs.length - 1) [qs[idx + 1], qs[idx]] = [qs[idx], qs[idx + 1]];
      renderQuizEditor();
    });
  });

  document.querySelectorAll('.qe-type').forEach(el => {
    el.addEventListener('change', () => {
      const idx = Number(el.dataset.idx);
      const updated = makeEmptyQuestion(el.value);
      updated.prompt = qs[idx].prompt;
      updated.timer = qs[idx].timer;
      updated.explanation = qs[idx].explanation;
      updated.image = qs[idx].image;
      qs[idx] = updated;
      renderQuizEditor();
    });
  });

  document.querySelectorAll('.qe-timer').forEach(el => {
    el.addEventListener('input', () => { qs[Number(el.dataset.idx)].timer = Math.max(5, Number(el.value) || 20); });
  });

  document.querySelectorAll('.qe-prompt').forEach(el => {
    el.addEventListener('input', () => { qs[Number(el.dataset.idx)].prompt = el.value; });
    el.addEventListener('paste', async e => {
      const items = e.clipboardData?.items || [];
      for (const item of items) {
        if (item.type.startsWith('image/')) {
          e.preventDefault();
          const file = item.getAsFile();
          qs[Number(el.dataset.idx)].image = await readFileAsDataUrl(file);
          renderQuizEditor();
          break;
        }
      }
    });
  });

  document.querySelectorAll('.qe-exp').forEach(el => {
    el.addEventListener('input', () => { qs[Number(el.dataset.idx)].explanation = el.value; });
  });

  document.querySelectorAll('.qe-accepted').forEach(el => {
    el.addEventListener('input', () => { qs[Number(el.dataset.idx)].acceptedAnswers = el.value; });
  });

  document.querySelectorAll('.qe-q-img-input').forEach(el => {
    el.addEventListener('change', async () => {
      if (el.files?.[0]) {
        qs[Number(el.dataset.idx)].image = await readFileAsDataUrl(el.files[0]);
        renderQuizEditor();
      }
    });
  });

  document.querySelectorAll('.qe-rm-q-img').forEach(el => {
    el.addEventListener('click', () => {
      qs[Number(el.dataset.idx)].image = null;
      renderQuizEditor();
    });
  });

  document.querySelectorAll('.qe-correct-radio').forEach(el => {
    el.addEventListener('change', () => {
      qs[Number(el.dataset.qidx)].correctIndex = Number(el.dataset.cidx);
      renderQuizEditor();
    });
  });

  document.querySelectorAll('.qe-choice-text').forEach(el => {
    el.addEventListener('input', () => {
      qs[Number(el.dataset.qidx)].choices[Number(el.dataset.cidx)].text = el.value;
    });
  });

  document.querySelectorAll('.qe-c-img-input').forEach(el => {
    el.addEventListener('change', async () => {
      if (el.files?.[0]) {
        qs[Number(el.dataset.qidx)].choices[Number(el.dataset.cidx)].image = await readFileAsDataUrl(el.files[0]);
        renderQuizEditor();
      }
    });
  });

  document.querySelectorAll('.qe-rm-c-img').forEach(el => {
    el.addEventListener('click', () => {
      qs[Number(el.dataset.qidx)].choices[Number(el.dataset.cidx)].image = null;
      renderQuizEditor();
    });
  });
}

function setQuizStatus(msg) {
  const el = document.getElementById('qe-status-msg');
  if (el) el.textContent = msg;
}

function exportQuizPackage() {
  if (window.QUIZVERSE_QUIZ.questions.length === 0) {
    setQuizStatus('⚠️ Add at least one question before exporting.');
    return;
  }
  const safeName = (window.QUIZVERSE_QUIZ.title || 'quizverse-quiz')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  const blob = new Blob([JSON.stringify(window.QUIZVERSE_QUIZ, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `${safeName}.quizverse.json`;
  a.click();
  URL.revokeObjectURL(a.href);
  setQuizStatus('✅ Exported portable quiz package with all images included!');
}

async function importQuizPackage(e) {
  const file = e.target.files?.[0];
  if (!file) return;
  try {
    const text = await file.text();
    const parsed = JSON.parse(text);
    if (!Array.isArray(parsed.questions)) throw new Error('Invalid quiz format.');
    window.QUIZVERSE_QUIZ = parsed;
    renderQuizEditor();
    setQuizStatus(`✅ Imported "${parsed.title}" (${parsed.questions.length} questions).`);
  } catch (err) {
    setQuizStatus(`❌ Could not import file: ${err.message}`);
  }
  e.target.value = '';
}

function parsePastedQuestions() {
  const raw = document.getElementById('qe-paste-area').value.trim();
  if (!raw) return;
  const lines = raw.split('\n').map(l => l.trim()).filter(Boolean);
  let added = 0;
  lines.forEach(line => {
    const parts = line.split('|').map(p => p.trim());
    if (parts.length < 5) return;
    const q = makeEmptyQuestion('four_choice');
    q.prompt = parts[0];
    q.choices = [
      { text: parts[1] || '', image: null },
      { text: parts[2] || '', image: null },
      { text: parts[3] || '', image: null },
      { text: parts[4] || '', image: null }
    ];
    q.correctIndex = Math.min(3, Math.max(0, (Number(parts[5]) || 1) - 1));
    q.timer = Math.max(5, Number(parts[6]) || 20);
    window.QUIZVERSE_QUIZ.questions.push(q);
    added++;
  });
  renderQuizEditor();
  setQuizStatus(`✅ Added ${added} question(s) from pasted text!`);
}

function downloadCsvTemplate() {
  const csv = [
    'Question,Choice1,Choice2,Choice3,Choice4,CorrectNumber(1-4),TimerSec,Explanation',
    '"What planet is known as the Red Planet?","Venus","Mars","Jupiter","Saturn",2,20,"Mars looks red because of iron oxide dust."'
  ].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'quizverse-template.csv';
  a.click();
  URL.revokeObjectURL(a.href);
}

function parseCsvLine(line) {
  const result = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

async function importCsvFile(e) {
  const file = e.target.files?.[0];
  if (!file) return;
  const text = await file.text();
  const rows = text.split(/\r?\n/).map(r => r.trim()).filter(Boolean);
  let added = 0;
  rows.slice(1).forEach(row => {
    const cols = parseCsvLine(row);
    if (cols.length < 5) return;
    const q = makeEmptyQuestion('four_choice');
    q.prompt = cols[0];
    q.choices = [
      { text: cols[1] || '', image: null },
      { text: cols[2] || '', image: null },
      { text: cols[3] || '', image: null },
      { text: cols[4] || '', image: null }
    ];
    q.correctIndex = Math.min(3, Math.max(0, (Number(cols[5]) || 1) - 1));
    q.timer = Math.max(5, Number(cols[6]) || 20);
    q.explanation = cols[7] || '';
    window.QUIZVERSE_QUIZ.questions.push(q);
    added++;
  });
  renderQuizEditor();
  setQuizStatus(`✅ Imported ${added} question(s) from CSV!`);
  e.target.value = '';
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

document.addEventListener('DOMContentLoaded', renderQuizEditor);