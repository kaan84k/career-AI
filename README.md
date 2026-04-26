# Career AI

An AI-powered job search co-pilot for the terminal. Paste in a job URL, get an instant fit-score and analysis against your resume, auto-scan company job boards for new openings, and generate ATS-optimized PDF resumes tailored to each role — all from the command line.

![Node.js](https://img.shields.io/badge/Node.js-18%2B-339933?logo=node.js&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white)
![Claude](https://img.shields.io/badge/Powered%20by-Claude%20Sonnet-D97706)
![License](https://img.shields.io/badge/license-MIT-blue)

---

## Features

- **Job analysis** — Paste any job URL (Greenhouse, Lever, Ashby, or any page). Claude scores your fit 0–100, surfaces your strengths and gaps, and identifies which ATS keywords you're missing.
- **Tailored resumes** — Generates a rewritten, ATS-optimized version of your resume for each role and exports it as a polished PDF.
- **Automated scanning** — Polls the public job board APIs of Greenhouse, Lever, and Ashby for every company on your watchlist and stores new openings automatically.
- **Terminal dashboard** — A keyboard-driven TUI to browse jobs, view analysis, update application statuses, and open listings in your browser.
- **Local SQLite database** — Everything is stored in a single `career.db` file. No cloud, no account, no subscription.

---

## Demo

```
$ career analyze https://jobs.lever.co/linear/abc-1234

✔ Fetched: Senior Software Engineer
✔ Analysis complete

──────────────────────────────────────────────────────────────
  Job Analysis Report
  Senior Software Engineer @ Linear
──────────────────────────────────────────────────────────────

  FIT SCORE:  87/100 ●●●●●●●●●○  [APPLY]

  STRENGTHS
  ✓ 5+ years of distributed systems experience aligns perfectly
  ✓ TypeScript expertise matches their entire frontend/backend stack
  ✓ Previous work on developer tooling is directly relevant
  ✓ Open source contributions demonstrate community engagement
  ✓ Team lead experience fits the senior scope of the role

  GAPS
  ⚠ No Rust experience (used in their sync engine)
  ⚠ Limited GraphQL depth (core to their API layer)

  KEYWORDS MATCHED
  TypeScript, Node.js, distributed systems, PostgreSQL, React

  KEYWORDS MISSING
  Rust, GraphQL, WebSockets, conflict-free replicated data types

──────────────────────────────────────────────────────────────
  ✓ Job saved with ID: 7
  Run  career tailor 7  to generate a tailored resume
──────────────────────────────────────────────────────────────
```

---

## Requirements

- **Node.js** 18 or later
- **npm** 9 or later
- An **Anthropic API key** — get one at [console.anthropic.com](https://console.anthropic.com)

> PDF generation downloads Chromium on first run via Puppeteer (~300 MB). This is a one-time setup cost.

---

## Installation

```bash
# 1. Clone the repo
git clone https://github.com/kaan84/career-ai.git
cd career-ai

# 2. Install dependencies
npm install

# 3. Configure your API key
cp .env.example .env
# Open .env and set ANTHROPIC_API_KEY=sk-ant-...

# 4. Build
npm run build

# 5. Install globally so `career` works anywhere
npm link
```

---

## Setup

### Resume

Edit [`resume.md`](resume.md) with your actual resume in Markdown format. This file is the source of truth — all analysis and tailoring is based on it.

### Target companies

Edit [`companies.json`](companies.json) with the companies you want to track. Each entry needs the company's slug on at least one supported job portal:

```json
[
  { "name": "Stripe",    "greenhouse": "stripe",  "lever": null,     "ashby": null },
  { "name": "Linear",    "greenhouse": null,       "lever": "linear", "ashby": null },
  { "name": "Retool",    "greenhouse": null,       "lever": null,     "ashby": "retool" }
]
```

To find a company's slug, look at their job board URL:
- **Greenhouse:** `boards.greenhouse.io/`**`stripe`** → slug is `stripe`
- **Lever:** `jobs.lever.co/`**`linear`** → slug is `linear`
- **Ashby:** `jobs.ashbyhq.com/`**`retool`** → slug is `retool`

Companies are auto-imported from `companies.json` on the first `career scan`. You can also manage them from the CLI:

```bash
career companies add "Vercel" --lever vercel
career companies list
career companies remove 4
```

---

## Usage

### Scan for new openings

```bash
career scan                    # scan all tracked companies
career scan --company Stripe   # scan one company
```

Run this on a schedule (e.g. Windows Task Scheduler or cron) to keep your database up to date automatically.

### Analyze a job

```bash
career analyze <url>
career analyze <url> --resume path/to/other-resume.md
career analyze <url> --re-analyze   # force re-run on an existing entry
```

Works with any URL — Greenhouse, Lever, Ashby, or a company's own careers page.

### Open the dashboard

```bash
career dashboard    # or: career dash
```

| Key | Action |
|---|---|
| `↑` `↓` | Navigate jobs |
| `Enter` | View job details & full analysis |
| `u` | Update application status |
| `o` | Open job URL in browser |
| `f` | Filter by status |
| `r` | Refresh list |
| `q` | Quit |

### Generate a tailored resume

```bash
career tailor <job-id>
career tailor <job-id> --no-pdf   # markdown only, skip PDF render
```

Output is saved to `output/tailored-<id>-<company>-<title>.pdf` (and `.md`).

### Manage jobs

```bash
career jobs list                        # all jobs, sorted by score
career jobs list --status applied       # filter by status
career jobs list --min-score 75         # filter by minimum score
career jobs list --json                 # machine-readable output

career jobs show 12                     # full details for job #12
career jobs update 12 applied           # update status
career jobs note 12 "Great team, met the CTO at a meetup"
career jobs stats                       # summary counts and averages
```

---

## Application statuses

| Status | Meaning |
|---|---|
| `new` | Discovered by scan, not yet reviewed |
| `analyzed` | Claude has scored it |
| `applied` | You've submitted an application |
| `interview` | Active interview process |
| `offer` | Received an offer |
| `rejected` | Rejected or ghosted |
| `skipped` | Decided not to pursue |

---

## Project structure

```
career-ai/
├── src/
│   ├── ai/
│   │   ├── analyzer.ts       # Claude fit scoring with prompt caching
│   │   └── tailor.ts         # Claude resume rewriting
│   ├── commands/
│   │   ├── analyze.ts
│   │   ├── scan.ts
│   │   ├── tailor.ts
│   │   ├── company.ts
│   │   ├── jobs.ts
│   │   └── dashboard.ts
│   ├── db/
│   │   └── index.ts          # SQLite via better-sqlite3
│   ├── pdf/
│   │   └── generator.ts      # Markdown → HTML → PDF via Puppeteer
│   ├── scrapers/
│   │   ├── greenhouse.ts     # boards-api.greenhouse.io
│   │   ├── lever.ts          # api.lever.co
│   │   ├── ashby.ts          # api.ashbyhq.com
│   │   └── generic.ts        # Fallback HTML scraper + portal detection
│   ├── ui/
│   │   └── Dashboard.tsx     # ink/React terminal UI
│   ├── types.ts
│   └── cli.ts                # Entry point
├── resume.md                 # Your resume — edit this
├── companies.json            # Your target companies — edit this
├── .env.example
└── tsconfig.json
```

---

## Automated daily scanning

**Windows Task Scheduler:**
```
Action: Start a program
Program: node
Arguments: e:\career-ai\dist\cli.js scan
Schedule: Daily at 8:00 AM (Mon–Fri)
```

**macOS / Linux cron:**
```bash
# crontab -e
0 8 * * 1-5 node /path/to/career-ai/dist/cli.js scan >> ~/career-scan.log 2>&1
```

---

## Development

```bash
npm run dev -- <command>    # run with tsx, no build step needed
npm run build               # compile to dist/
npm run clean               # remove dist/
```

---

## Privacy

All data stays on your machine:
- `career.db` — SQLite database with your jobs and analysis
- `output/` — generated resumes
- `.env` — your API key

None of these are committed to git (see [.gitignore](.gitignore)).

---

## License

MIT
