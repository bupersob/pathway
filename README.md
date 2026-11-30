# Pathway

An AI degree planner for UT Austin students. Built by Archit Garg for Project III in an AI and Communication class. Unofficial student project; not affiliated with or endorsed by UT Austin.

Pathway interviews a student (incoming freshman or current UT student), then builds a semester-by-semester degree plan, decides which AP credits are worth claiming, finds community college summer courses that transfer, and flags historically tough early courses using real UT grade data.

**Design principle: the AI talks, the rules decide.** Google Gemini runs the interview and answers questions about the plan. Every requirement, prerequisite, credit, and transfer decision comes from catalog data and deterministic code, and any plan change the AI proposes is re-checked by the rule engine before it is applied.

## Features

| Page | What it does |
| --- | --- |
| AI interview | Conversational intake (Gemini) with structured quick inputs; a "What Pathway knows" panel shows exactly what the AI extracted. Falls back to guided, rule-parsed questions with no API key. |
| Degree plan | Board of terms and summers. Drag or use the card menu to move courses. Verified prerequisites show as errors, UT's suggested order as warnings. "Ask about your plan" sends questions to Gemini; proposed moves are validated before they apply. Print or save as PDF. |
| AP credit | Claim / decide later / don't claim for each AP score, with the $10-per-hour fee math. |
| Summer courses | Texas Common Course Numbering matches for open requirements. |
| Course data | Grade distributions (Fall 2023 to Fall 2025) for 2,500 courses. |
| How it works | Method, sources, and limits. |

## Data

- Hand-checked plans for 5 majors from the 2026–2028 catalog Plans of Study: ECE (BSECE), Computer Science (BSCompSci), Mechanical Engineering (BSME), Biology – Human Biology (BSBio), Economics (BA).
- 179 degree programs listed; non-pilot programs are parsed live from `catalog.utexas.edu/undergraduate/programs/<slug>/` and labeled unverified.
- AP credit table: UT Student Testing Services. TCCN table: UT catalog appendix. Grade data: UT public grade distributions via [ut-grade-data](https://github.com/DereC4/ut-grade-data).

## Run locally

```bash
npm install
cp .env.example .env.local   # optional: add GEMINI_API_KEY
npm run dev
```

## Deploy on Vercel

1. Import this GitHub repo in Vercel (framework: Next.js, no build settings to change).
2. In Project Settings → Environment Variables, add `GEMINI_API_KEY` (free key from Google AI Studio). Optional: `GEMINI_MODEL` (defaults to `gemini-flash-latest`, falling back to `gemini-2.5-flash`).
3. Redeploy. The sidebar shows "AI advisor on (Gemini)" when the key is active.

## Project layout

- `lib/engine.ts` – plan builder, compaction, moves, and rule checks
- `lib/ap.ts`, `lib/summer.ts`, `lib/readiness.ts` – AP decisions, transfer options, readiness and tough-course flags
- `lib/data/` – pilot plans, verified prerequisites, generated AP/TCCN/program tables
- `lib/server/` – Gemini client and catalog parser (server only)
- `app/api/` – `interview`, `ask`, `program`, `status` routes
