# 🧪 AI Evaluation & Benchmarking Platform

The project that hiring managers remember. Instead of building *another* AI chatbot, this platform **evaluates** AI prompts — using the LLM-as-Judge methodology, regression detection, and prompt version control.

> "What makes a portfolio impressive is not tool use — that is table stakes. Include an evaluation suite. Document your methodology." — AgenticCareers, 2026

## Why This Project

Every other junior AI portfolio builds agents. This one **measures whether agents work correctly** — which is what production AI engineering actually looks like.

```
You have a prompt. It worked yesterday.
Did it still work after the model update?
Is v3 better than v2? By how much? In which dimensions?
This platform answers those questions automatically.
```

## What It Does

```
Input: Prompt template + test cases (input/expected output)
              ↓
Tool 1: run_benchmark
    → Execute prompt on each test case via Claude API
    → Record: output, latency_ms, tokens, cost
              ↓
Tool 2: evaluate_outputs  (LLM-as-Judge)
    → Score each output 0-10:
      accuracy (vs expected), completeness, hallucination_risk
              ↓
Tool 3: detect_regressions
    → Compare vs previous version of this benchmark
    → Flag if overall_score drops >10% or any dim drops >15%
              ↓
Tool 4: generate_report
    → Executive summary · Strengths · Weaknesses
    → Specific prompt improvement recommendations
    → Verdict: PASS / NEEDS WORK / FAIL
              ↓
Tool 5: save_benchmark
    → Persist to SQLite with version history
    → Track trends over time
              ↓
Dashboard: Score · Regression Alert · Test Runs Table · Chart
```

## LLM-as-Judge

Each output is scored by Claude on 3 dimensions:

| Dimension | What it measures | 10 = |
|---|---|---|
| **Accuracy** | Factual correctness vs expected output | Exact match or equivalent |
| **Completeness** | All required info present | Nothing missing |
| **Hallucination Risk** | Invented facts | Zero hallucination |

Overall score = 0.4×accuracy + 0.35×completeness + 0.25×hallucination

**Verdict thresholds:**
- ≥ 7.5 → **PASS** (production-ready)
- 5.0-7.5 → **NEEDS WORK** (iterate the prompt)
- < 5.0 → **FAIL** (significant issues)

## Regression Detection

```
v1 overall: 8.5 → v2 overall: 7.2 = -15% → REGRESSION FLAGGED
```

Regressions are flagged when:
- Overall score drops > 10%
- Any single dimension drops > 15%

Common causes: model update, prompt wording change, new edge cases.

## Tech Stack

| Layer | Technology |
|---|---|
| AI | Anthropic Claude — **5-tool calling** + LLM-as-Judge |
| Backend | Python · Flask |
| Database | SQLite — benchmarks, test runs, version history |
| Charts | Chart.js |
| Frontend | Vanilla HTML · CSS · JavaScript |

## Quick Start

```bash
git clone https://github.com/szmsk/ai-eval-platform.git
cd ai-eval-platform
pip install -r requirements.txt
python server.py
# → http://localhost:5000
```

## Built-in Examples

4 ready-to-run benchmark examples:
- **Email Tone Classifier** — formal/casual/aggressive/apologetic
- **SQL Query Validator** — valid/invalid with issues list
- **Meeting Summarizer** — 3-bullet structured output
- **Sentiment Analysis** — JSON with confidence score

## Project Structure

```
ai-eval-platform/
├── server.py           # Flask + Claude 5-tool agent + SQLite
├── requirements.txt
├── Dockerfile
├── public/
│   ├── index.html      # 3-tab UI: Run / Benchmarks / Stats
│   ├── style.css       # Dark evaluation dashboard
│   └── app.js          # Full frontend + Chart.js
└── README.md
```

## What This Shows Recruiters

| Skill | Evidence |
|---|---|
| Production thinking | Evaluation before deployment is production instinct |
| LLM-as-Judge | Emerging standard for AI quality assurance |
| Regression testing | Core software engineering applied to AI |
| Data persistence | Version history, trend tracking |
| Tool calling | 5-tool agentic loop with real execution |
| Metrics | Quantifiable quality measurement, not vibes |

## Author

**Szymon Kloskowski** — kloskowskiszymon@wp.pl
[github.com/szmsk](https://github.com/szmsk) · [linkedin.com/in/szymon-kloskowski](https://linkedin.com/in/szymon-kloskowski)

MIT License
