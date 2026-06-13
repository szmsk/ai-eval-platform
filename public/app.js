'use strict';

let isRunning = false;
let scoreChart = null;

// ── Examples ───────────────────────────────────────────────────────────────
const EXAMPLES = {
  tone: {
    name: 'Email Tone Classifier',
    prompt: 'Classify the tone of the following email as exactly one of: Formal, Casual, Aggressive, or Apologetic.\nRespond with ONLY the tone label — no explanation.\n\nEmail: {{input}}',
    cases: [
      { input: 'Dear Sir/Madam, I am writing to formally request a meeting at your earliest convenience.', expected: 'Formal' },
      { input: 'Hey! Just checking in, hope you\'re doing well 😊', expected: 'Casual' },
      { input: 'This is completely unacceptable. I demand an immediate response.', expected: 'Aggressive' },
      { input: 'I\'m so sorry for the delay, I completely dropped the ball on this one.', expected: 'Apologetic' },
      { input: 'Per our previous conversation, please find attached the requested documents.', expected: 'Formal' },
    ]
  },
  sql: {
    name: 'SQL Query Validator',
    prompt: 'You are a SQL expert. Analyse this SQL query and respond with JSON only:\n{"valid": true/false, "issues": ["list", "of", "issues"], "severity": "none/low/high"}\n\nQuery: {{input}}',
    cases: [
      { input: 'SELECT * FROM users WHERE id = 1', expected: '{"valid": true, "issues": [], "severity": "none"}' },
      { input: 'SELECT * FROM users WHERE name = \'' + "' OR '1'='1", expected: '{"valid": false, "issues": ["SQL injection risk"], "severity": "high"}' },
      { input: 'SELCT id FROM users', expected: '{"valid": false, "issues": ["Typo: SELCT should be SELECT"], "severity": "high"}' },
      { input: 'SELECT id, name FROM users ORDER BY created_at DESC LIMIT 10', expected: '{"valid": true, "issues": [], "severity": "none"}' },
    ]
  },
  summary: {
    name: 'Meeting Summarizer',
    prompt: 'Summarise the following meeting transcript into exactly 3 bullet points.\nEach bullet must start with "•" and be one sentence.\n\nTranscript: {{input}}',
    cases: [
      { input: 'Alice: We need to ship the v2 feature by Friday. Bob: I can have the backend done by Wednesday. Alice: Great, I\'ll handle testing Thursday. Bob: Let\'s sync tomorrow at 2pm.', expected: '• Alice and Bob plan to ship v2 by Friday\n• Bob will complete backend by Wednesday\n• Testing and sync meeting scheduled' },
      { input: 'Manager: Q3 revenue is up 15%. Team: Great news! Manager: We need to maintain this in Q4. Focus on enterprise clients. Sarah: I\'ll reach out to 5 new enterprise prospects this week.', expected: '• Q3 revenue increased 15%\n• Team will focus on enterprise clients in Q4\n• Sarah will contact 5 enterprise prospects' },
    ]
  },
  sentiment: {
    name: 'Product Review Sentiment',
    prompt: 'Analyse the sentiment of this product review.\nRespond with JSON: {"sentiment": "positive/negative/neutral", "confidence": 0.0-1.0, "key_aspect": "main topic"}\n\nReview: {{input}}',
    cases: [
      { input: 'Absolutely love this laptop! Battery life is incredible and it\'s super fast.', expected: '{"sentiment": "positive", "confidence": 0.95, "key_aspect": "performance"}' },
      { input: 'Broke after 2 weeks. Terrible quality, waste of money.', expected: '{"sentiment": "negative", "confidence": 0.98, "key_aspect": "durability"}' },
      { input: 'It does what it says. Nothing special but gets the job done.', expected: '{"sentiment": "neutral", "confidence": 0.75, "key_aspect": "functionality"}' },
      { input: 'The camera is great but battery life is disappointing.', expected: '{"sentiment": "neutral", "confidence": 0.6, "key_aspect": "mixed features"}' },
    ]
  }
};

function loadExample(key) {
  const ex = EXAMPLES[key];
  if (!ex) return;
  document.getElementById('benchName').value = ex.name;
  document.getElementById('promptInput').value = ex.prompt;
  document.getElementById('testCases').value = JSON.stringify(ex.cases, null, 2);
  updateTcCount();
}

// ── Init ───────────────────────────────────────────────────────────────────
window.addEventListener('DOMContentLoaded', () => {
  loadExample('tone');
  loadBenchmarks();
  loadStats();
  document.getElementById('testCases').addEventListener('input', updateTcCount);
});

function updateTcCount() {
  try {
    const cases = JSON.parse(document.getElementById('testCases').value);
    const n = Array.isArray(cases) ? cases.length : 0;
    document.getElementById('tcCount').textContent = `${n} test case${n !== 1 ? 's' : ''}`;
  } catch {
    document.getElementById('tcCount').textContent = 'Invalid JSON';
  }
}

function toggleKey() {
  const i = document.getElementById('apiKey');
  i.type = i.type === 'password' ? 'text' : 'password';
}

function switchTab(name, btn) {
  document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
  document.querySelectorAll('.tab-content').forEach(t => t.classList.remove('active'));
  btn.classList.add('active');
  document.getElementById(`tab-${name}`).classList.add('active');
  if (name === 'benchmarks') loadBenchmarks();
  if (name === 'stats')      loadStats();
}

// ── Pipeline indicator ─────────────────────────────────────────────────────
function resetPipe() {
  for (let i = 1; i <= 5; i++) {
    document.getElementById(`pipe-${i}`).className = 'pipe-item';
    document.getElementById(`ps-${i}`).textContent = '';
  }
}
function setPipe(n) {
  for (let i = 1; i <= 5; i++) {
    const el = document.getElementById(`pipe-${i}`);
    const st = document.getElementById(`ps-${i}`);
    if (i < n)  { el.className = 'pipe-item done';   st.textContent = '✓'; }
    if (i === n) { el.className = 'pipe-item active'; st.textContent = '⟳'; }
    if (i > n)  { el.className = 'pipe-item';         st.textContent = ''; }
  }
}
function setAllDone() {
  for (let i = 1; i <= 5; i++) {
    document.getElementById(`pipe-${i}`).className = 'pipe-item done';
    document.getElementById(`ps-${i}`).textContent = '✓';
  }
}

// ── Run evaluation ─────────────────────────────────────────────────────────
async function runEval() {
  if (isRunning) return;

  const apiKey = document.getElementById('apiKey').value.trim();
  const name   = document.getElementById('benchName').value.trim();
  const prompt = document.getElementById('promptInput').value.trim();
  let   cases;

  const errEl = document.getElementById('runError');
  errEl.style.display = 'none';

  if (!apiKey)  return showRunErr('Please enter your Anthropic API key.');
  if (!name)    return showRunErr('Please enter a benchmark name.');
  if (!prompt)  return showRunErr('Please enter a prompt template.');

  try {
    cases = JSON.parse(document.getElementById('testCases').value);
    if (!Array.isArray(cases) || !cases.length) throw new Error();
  } catch { return showRunErr('Test cases must be a valid JSON array.'); }

  isRunning = true;
  resetPipe(); setPipe(1);

  const btn = document.getElementById('runBtn');
  btn.disabled = true;
  btn.innerHTML = '<span class="spin"></span> Running…';

  // Show thinking
  document.getElementById('welcomeState').style.display = 'none';
  const ra = document.getElementById('resultsArea');
  ra.style.display = 'flex';
  ra.innerHTML = `<div class="thinking"><span class="tdots"><span></span><span></span><span></span></span>Agent running 5 tools — executing benchmark…</div>`;

  // Animate pipeline
  let step = 1;
  const timer = setInterval(() => {
    step = Math.min(step + 1, 5);
    setPipe(step);
  }, 12000);

  try {
    const model = document.getElementById('modelSelect').value;
    const resp  = await fetch('/api/evaluate', {
      method:  'POST',
      headers: { 'Content-Type': 'application/json' },
      body:    JSON.stringify({ apiKey, name, prompt, testCases: cases, model }),
    });
    const data = await resp.json();
    clearInterval(timer);

    if (!resp.ok) {
      showRunErr(data.error || 'Evaluation failed');
      ra.innerHTML = '';
    } else {
      setAllDone();
      renderResults(data, ra);
      loadBenchmarks();
      loadStats();
    }
  } catch (err) {
    clearInterval(timer);
    showRunErr(err.message);
    ra.innerHTML = '';
    resetPipe();
  }

  isRunning = false;
  btn.disabled = false;
  btn.innerHTML = '🧪 Run Evaluation';
}

function showRunErr(msg) {
  const el = document.getElementById('runError');
  el.textContent = '⚠ ' + msg;
  el.style.display = 'block';
}

// ── Render results ─────────────────────────────────────────────────────────
function renderResults(d, container) {
  const os  = d.overall_score || 0;
  const acc = d.avg_accuracy || 0;
  const cmp = d.avg_completeness || 0;
  const hal = d.avg_hallucination || 0;
  const clr = (n) => n >= 7.5 ? 'var(--green)' : n >= 5 ? 'var(--amber)' : 'var(--red)';

  // Determine verdict
  let verdict = 'FAIL';
  if (os >= 7.5) verdict = 'PASS';
  else if (os >= 5) verdict = 'NEEDS WORK';

  // Parse report
  let reportObj = {};
  try {
    reportObj = typeof d.report === 'string'
      ? JSON.parse(d.report)
      : (d.report || {});
  } catch { reportObj = {}; }

  let html = '';

  // Score banner
  html += `
    <div class="score-banner">
      <div class="overall-score">
        <div class="os-num" style="color:${clr(os)}">${os.toFixed(1)}</div>
        <div class="os-lbl">Overall Score</div>
      </div>
      <div class="score-dims">
        <div class="dim-item"><div class="dim-val" style="color:${clr(acc)}">${acc.toFixed(1)}</div><div class="dim-lbl">Accuracy</div></div>
        <div class="dim-item"><div class="dim-val" style="color:${clr(cmp)}">${cmp.toFixed(1)}</div><div class="dim-lbl">Completeness</div></div>
        <div class="dim-item"><div class="dim-val" style="color:${clr(hal)}">${hal.toFixed(1)}</div><div class="dim-lbl">No Hallucination</div></div>
      </div>
      <span class="verdict-badge verdict-${verdict.replace(' ','')}">
        ${verdict === 'PASS' ? '✓ PASS' : verdict === 'FAIL' ? '✗ FAIL' : '⟳ NEEDS WORK'}
      </span>
      <div style="margin-left:auto;font-size:10px;color:var(--text3);font-family:var(--mono)">
        v${d.version || 1} · ${d.test_count || (d.runs || []).length} tests · ${d.avg_latency_ms || 0}ms avg · ${d.elapsed_ms}ms total
      </div>
    </div>`;

  // Regression alert
  if (d.has_regression) {
    html += `
      <div class="reg-alert">
        <div class="reg-title">⚠ REGRESSION DETECTED</div>
        <div class="reg-detail">${esc(d.regression_detail)}</div>
      </div>`;
  } else {
    html += `<div class="no-reg">✓ No regressions detected${d.version > 1 ? ` — stable vs v${d.version - 1}` : ' (first run — baseline saved)'}</div>`;
  }

  // Test runs table
  const runs = d.runs || [];
  if (runs.length) {
    html += `
      <div class="runs-table-wrap">
        <table>
          <thead><tr>
            <th>#</th><th>Input</th><th>Expected</th><th>Actual</th>
            <th>Acc</th><th>Cmp</th><th>Hal</th><th>Latency</th><th>Status</th>
          </tr></thead>
          <tbody>
            ${runs.map((r, i) => `
              <tr>
                <td style="color:var(--text3)">${i+1}</td>
                <td title="${esc(r.test_input||'')}">${esc((r.test_input||'').slice(0,40))}${(r.test_input||'').length>40?'…':''}</td>
                <td title="${esc(r.expected||'')}">${esc((r.expected||'').slice(0,30))}${(r.expected||'').length>30?'…':''}</td>
                <td title="${esc(r.actual_output||'')}">${esc((r.actual_output||'').slice(0,30))}${(r.actual_output||'').length>30?'…':''}</td>
                <td style="color:${clr(r.accuracy||0)}">${(r.accuracy||0).toFixed(1)}</td>
                <td style="color:${clr(r.completeness||0)}">${(r.completeness||0).toFixed(1)}</td>
                <td style="color:${clr(r.hallucination_risk||0)}">${(r.hallucination_risk||0).toFixed(1)}</td>
                <td>${r.latency_ms||0}ms</td>
                <td><span class="pass-pill ${r.passed?'pass-yes':'pass-no'}">${r.passed?'PASS':'FAIL'}</span></td>
              </tr>`).join('')}
          </tbody>
        </table>
      </div>`;
  }

  // Report
  if (reportObj.summary || reportObj.strengths || reportObj.recommendations) {
    html += `<div class="report-card">`;
    if (reportObj.summary) {
      html += `<div class="report-sec"><div class="report-sec-title">Summary</div><div class="report-text">${esc(reportObj.summary)}</div></div>`;
    }
    if (reportObj.strengths?.length) {
      html += `<div class="report-sec"><div class="report-sec-title">Strengths</div>
        ${reportObj.strengths.map(s => `<div class="reco-item"><span class="reco-arrow">✓</span>${esc(s)}</div>`).join('')}
      </div>`;
    }
    if (reportObj.weaknesses?.length) {
      html += `<div class="report-sec"><div class="report-sec-title">Weaknesses</div>
        ${reportObj.weaknesses.map(w => `<div class="reco-item"><span class="reco-arrow" style="color:var(--amber)">⚠</span>${esc(w)}</div>`).join('')}
      </div>`;
    }
    if (reportObj.recommendations?.length) {
      html += `<div class="report-sec"><div class="report-sec-title">Recommendations</div>
        ${reportObj.recommendations.map(r => `<div class="reco-item"><span class="reco-arrow">→</span>${esc(r)}</div>`).join('')}
      </div>`;
    }
    html += `</div>`;
  } else if (d.report && typeof d.report === 'string') {
    html += `<div class="report-card"><div class="report-sec"><div class="report-sec-title">Evaluation Report</div><div class="report-text" style="white-space:pre-wrap">${esc(d.report.slice(0,2000))}</div></div></div>`;
  }

  container.innerHTML = html;
}

// ── Benchmarks list ────────────────────────────────────────────────────────
async function loadBenchmarks() {
  try {
    const resp = await fetch('/api/benchmarks');
    const data = await resp.json();
    renderBenchmarks(data);
  } catch { console.error('Failed to load benchmarks'); }
}

function renderBenchmarks(list) {
  const panel = document.getElementById('benchPanel');
  if (!list.length) {
    panel.innerHTML = `<div class="empty-state">No benchmarks yet. Run your first evaluation.</div>`;
    return;
  }
  const clr = (n) => n >= 7.5 ? 'var(--green)' : n >= 5 ? 'var(--amber)' : 'var(--red)';
  panel.innerHTML = list.map(b => `
    <div class="bench-row ${b.regression_flag ? 'has-reg' : ''}">
      <span class="bench-icon">${b.regression_flag ? '⚠️' : '🧪'}</span>
      <div class="bench-info">
        <div class="bench-name">${esc(b.name)}</div>
        <div class="bench-meta">v${b.version} · ${b.test_count} tests · ${b.avg_latency_ms}ms avg · ${new Date(b.created_at).toLocaleDateString()}</div>
      </div>
      <div class="bench-right">
        ${b.regression_flag ? `<span style="font-size:10px;font-family:var(--mono);color:var(--red)">REGRESSION</span>` : ''}
        <span class="bench-score" style="color:${clr(b.overall_score)}">${(b.overall_score||0).toFixed(1)}</span>
      </div>
    </div>`).join('');
}

// ── Stats ──────────────────────────────────────────────────────────────────
async function loadStats() {
  try {
    const [statsR, benchR] = await Promise.all([
      fetch('/api/stats').then(r => r.json()),
      fetch('/api/benchmarks').then(r => r.json()),
    ]);
    renderStats(statsR, benchR);
  } catch { console.error('Failed to load stats'); }
}

function renderStats(stats, benches) {
  const panel = document.getElementById('statsPanel');
  const clr   = (n) => n >= 7.5 ? 'var(--green)' : n >= 5 ? 'var(--amber)' : 'var(--red)';

  let html = `
    <div class="stats-grid">
      <div class="stat-box"><div class="stat-num">${stats.unique_benchmarks}</div><div class="stat-lbl">Benchmarks</div></div>
      <div class="stat-box"><div class="stat-num">${stats.total_runs}</div><div class="stat-lbl">Test Runs</div></div>
      <div class="stat-box"><div class="stat-num" style="color:${clr(stats.avg_score)}">${stats.avg_score}</div><div class="stat-lbl">Avg Score</div></div>
      <div class="stat-box"><div class="stat-num" style="color:var(--red)">${stats.regressions}</div><div class="stat-lbl">Regressions</div></div>
    </div>`;

  // Score chart if there are benchmarks
  if (benches.length) {
    html += `
      <div class="chart-card">
        <div class="chart-title">Benchmark Scores</div>
        <canvas id="scoreChart" height="200"></canvas>
      </div>`;
  }

  panel.innerHTML = html;

  if (benches.length) {
    setTimeout(() => {
      const ctx = document.getElementById('scoreChart');
      if (!ctx) return;
      if (scoreChart) scoreChart.destroy();
      const labels = benches.slice(0,10).map(b => b.name.slice(0,20));
      const scores = benches.slice(0,10).map(b => b.overall_score);
      const colors = scores.map(s => s >= 7.5 ? '#22c55e' : s >= 5 ? '#f59e0b' : '#ef4444');
      scoreChart = new Chart(ctx, {
        type: 'bar',
        data: {
          labels,
          datasets: [{
            label: 'Overall Score',
            data: scores,
            backgroundColor: colors.map(c => c + '33'),
            borderColor: colors,
            borderWidth: 1,
            borderRadius: 4,
          }]
        },
        options: {
          responsive: true,
          scales: {
            y: { min:0, max:10, grid:{color:'#27272a'}, ticks:{color:'#52525b',font:{family:'Geist Mono',size:10}} },
            x: { grid:{display:false}, ticks:{color:'#52525b',font:{family:'Geist Mono',size:10}} }
          },
          plugins: { legend:{display:false} }
        }
      });
    }, 100);
  }
}

function esc(s) {
  return String(s||'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/\n/g,'<br>');
}
