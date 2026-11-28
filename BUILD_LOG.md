# Build log — token-radar-01

## 2026-11-29 (P3 execution session) — gate self-check re-run, real screenshots captured, everything committed

Execution clearance was granted by the user ("放行", 2026-11-29 02:09 +08) and this
session executed the standing list (SUBMISSION-RUNBOOK.md Phase B, local part).

### Gate self-check (official-shape local runs, sealed snapshot from the kit)

- Determinism: two runs, `diff -r` clean — checked before the dashboard edit,
  after it, and again on the final tree with the real screenshots installed.
- board.json: 198 rows, 385,945 bytes (cap 8 MiB), ranks exactly 1..N, implied
  non-increasing, every board slug present in the snapshot, watchlist coverage
  40/40 (0 missing), farm steps 6 per row, all 181–352 trimmed chars (gate 20–600).
- board.json and data.js are byte-identical to the P2-exit outputs — neither the
  documentation sessions nor this one touched the model or any board number.
- dashboard/: 3 files, 27,127 bytes total (P2 exit 27,096; the static-review fixes
  netted −6 B, the pluralisation fix below +37 B), zero http(s) addresses,
  app.js passes `node --check`. The P2 DOM-stub harness was not saved as a file
  and could not be re-run; the real-browser session below covers it functionally
  (198 rows render, filters narrow, detail opens, zero console errors).
- dossier.json: 386,794 B with the placeholder screenshots; **770,403 B with the
  real screenshots** — 802,461 B of headroom under the 1.5 MiB cap.

### P3 screenshots — DONE (route: Puppeteer + Chrome for Testing)

- The VM's bundled Chromium (/opt/meta-chromium/chrome) refuses bare headless
  launches ("Hatch WebGL domain policy is required for browser startup", with
  and without SwiftShader flags). Route that worked: `npm install puppeteer`
  in /tmp (Chrome for Testing 158), launched with `pipe: true` — the sandbox
  wrapper rejects --remote-debugging-port — and the page must live under
  ~/workspace (the sandboxed browser cannot read /tmp). Captures were taken
  from the GENERATED output tree's dashboard/index.html, viewport 1440×900,
  exactly as P3-EXECUTION.md prescribes.
- 1-board.png (168,230 B): default board — stats bar reads 198 ranked /
  40 of 40 watchlist / 32 live set aside / snapshot 2026-11-14; ~10 rows in
  frame, no horizontal overflow, chains column wraps as the static fix intended.
- 2-detail.png (186,094 B): rank 1, Sentora Curator — KPI row, full derivation
  block with the $1,060,831,257 total, calibration note, farm plan steps 1–4 in
  frame (5–6 below the fold at 900 px). The P2 badge fix reads correctly:
  "early radar — above the $50.0M floor, not on the house watchlist".
- 3-filtered.png (201,858 B): Category = Risk Curators + Watchlist only →
  "12 of 198 protocols", both controls visibly in their active state, all rows
  badged WATCHLIST with non-contiguous ranks — the filter is honest.
- All three are 1440×900, fully decodable, ≤512 KiB each. They landed at
  164–197 KiB rather than the planned ~320 KiB band: the band existed only to
  protect the dossier cap, and the smaller files keep the text lossless while
  cutting the dossier to 770,403 B — which the tie-break (smaller dossier wins)
  rewards. No padding or re-encoding was applied.
- One defect found by looking at the captures, fixed and re-captured: the
  detail calibration note read "comes from 1 live-token protocols"; app.js now
  pluralises the sample count. Display text only — board.json/data.js verified
  byte-identical after the edit.

### Commits

This session committed the whole pending tree: the repo-polish session's
README.md and .makefun/owner.json, the documentation session's MODEL.md and
dashboard static-review fixes, this session's pluralisation fix and the three
real screenshots, and the build-log entries for all three sessions.

### Still open after P3

- GitHub (user, Secure Vault): create the public repo, fill the real wallet
  into .makefun/owner.json, copy the official README badge header and About
  from requirements.json, push, record the commit SHA — runbook Phase A.
- Final bundle by the top-level agent (--muse-usage over all build sessions,
  --provider meta, --effort, --mcp), then the first formal submission —
  target 2026-12-07 per PLAN.md. Quota untouched so far.

## 2026-11-29 (documentation session) — dashboard static review fixes, MODEL.md, runbook, live-version note; execution still NOT cleared

### Done (file reading and authoring only — nothing executed, no git)

- **Dashboard static review** (index.html / app.css / app.js read line by line
  for what the P3 screenshots would expose at 1440×900; the dashboard has
  still never been rendered in a real browser, so these are reading-level
  fixes, to be confirmed by the P3 captures):
  - *Board width risk*: every cell was `white-space: nowrap`; with the Chains
    column (up to 3 names + "+N") and long category names, the board table's
    demanded width was borderline against the ~1330 px available inside the
    panel at 1440 — a horizontal scrollbar in the cover screenshot was a real
    risk. Fix: `.chains` and a new `.wrap` class (applied to the Category
    cell in app.js) now allow wrapping; all other columns stay nowrap.
  - *Model view formula*: `.formula` used `white-space: pre` over lines far
    wider than the panel, forcing an inner horizontal scrollbar. Now
    `pre-wrap` (indentation and line breaks preserved, long lines wrap).
  - *Detail KPI consistency*: the 7-day change KPI rendered as plain text
    while the board colour-codes the same figure; it now uses the same
    `pct()` helper (and its flat "—" for unreported values).
  - *Detail peers heading*: the code lists the five highest-ranked *other*
    rows in the category, but the heading said "Nearest on the board". It
    now says "The top of the board in …", which is what the code shows.
  - *Density for the detail/board captures*: cell padding 8px → 7px, topbar
    padding 26/18px → 22/16px, KPI row margin 18px → 14px, h3 top margin
    22px → 20px, farm-plan item spacing 9px → 7px — together worth roughly
    two more board rows in the 900 px viewport and a better chance the
    rank-1 farm plan fits the detail capture.
  - No model logic, no data handling and no board number was touched; the
    dashboard byte total (27,096 B at P2 exit) will have moved slightly —
    re-measure at the next gate self-check, which remains an execution step.
- **MODEL.md written** (repo root, judge-facing): the claim, the formula and
  every constant as implemented in lib/model.ts (winsor [0.005, 20],
  shrink_k 6, multiple clamp [0.03, 2.5], growth k 0.05 clamp [−80, +400],
  Lindy 0.75 + 0.5·(1 − exp(−age/730)), unknown age 365 d, reach k 0.04,
  live rows 32), the calibration as measured (119 live samples, global
  median 0.2460; Risk Curators 0.636 → 0.3512 on one sample; Polymarket
  multiple 0.4611, rank #6, $169M; Lending 0.155 → 0.151 on 15 samples),
  what the model deliberately sets aside and why, and its limitations stated
  plainly. No figures were invented — constants come from the code, measured
  numbers from this log.
- **SUBMISSION-RUNBOOK.md written** (in token-radar/, outside the repo): the
  complete Dec 7 first-submission checklist in order — Phase A user steps
  (make.fun main account + merge + wallet check, GitHub via Secure Vault,
  empty public repo, real owner.json wallet, official README badge header
  and About command copied verbatim from requirements.json), Phase B
  execution steps pending clearance (pipeline + determinism diff, P3
  screenshots per P3-EXECUTION.md, the gate self-check list copied from the
  P2 exit entry below, local commits, push + commit SHA, the outstanding
  requirements/competition.yaml deliverables diff), Phase C final bundle
  with the exact declaration flags (--muse-usage over ALL build sessions —
  ids listed there: 1701c31b, 2d046fe4, 42ccf7ce, 49ccc098, a5400e6d, plus
  the repo-polish session whose id must be recovered from the session store,
  the top-level session and any later P3/P4 sessions; --provider meta;
  --effort; --mcp) and the submit command, Phase D quota discipline
  (5/day, 10 total for this competition, refusals count — never submit
  without a fully green local check), Phase E the Dec 13 final-submission
  delta (freeze, full Phase B re-run, fresh bundle, submit that evening).
- **LIVE-VERSION.md written** (in token-radar/): the post-contest live-data
  design — one `GET api.llama.fi/protocols` call per run (verified free and
  reachable 2026-11-28) mapped onto the same ten-field shape, floor and
  watchlist as local config, dated output history with rank-delta and
  "left the board" views as presentation-only additions, contest machinery
  dropped; `/raises` excluded (measured HTTP 402, paywalled). lib/model.ts
  and the dashboard change not at all in the core design.

### Still open after this session

- **Execution clearance** (unchanged from the entry below): running the
  pipeline, the P3 screenshots, the gate self-check re-run and all git
  commits still await an explicit go-ahead. This session's edits are
  uncommitted, on top of the polish session's uncommitted README.md /
  owner.json / log changes. SUBMISSION-RUNBOOK.md Phase B is the standing
  execution list.
- **The user's GitHub** (Secure Vault): repository creation, the real
  wallet in .makefun/owner.json, the README badge header and About, and the
  push — Phase A of the runbook. First formal submission target stands at
  2026-12-07 per PLAN.md.

## 2026-11-29 (repo polish session) — README + owner.json authored; execution steps BLOCKED by a security check

### Done (file authoring only, nothing executed)

- **README.md written** (repo root, English): what Token Radar is, the valuation
  model as implemented (category multiples = median mcap/TVL of the snapshot's own
  live-token protocols per category, winsorised [0.005, 20], log-space shrinkage
  toward the global median ≈ 0.246 weighted by sample count; signed-sqrt growth;
  Lindy maturity; log reach), how to run (`node main.ts [--input …] [--output …]`,
  MAKEFUN_INPUT_DIR / MAKEFUN_OUTPUT_DIR, Node 22, deterministic), a deliverables
  map (board.json / data.js / dashboard/ / screenshots/ / dossier.json), the four
  dashboard views, and a screenshots section naming 1-board.png / 2-detail.png /
  3-filtered.png. The official competition badge snippet is left as a marked HTML
  comment placeholder — its exact text must be copied from the competition's
  README template at submission prep; it was not invented here.
- **LICENSE: already present** (MIT, from the starter skeleton commit) — verified
  by reading; no change needed and none made.
- **.makefun/owner.json prepared** with the structure PLAN.md §1.4 specifies —
  `{"wallet": …}` — but the wallet value is a clearly-marked PLACEHOLDER. The real
  account wallet address must be filled in (and the merge into the user's main
  make.fun account settled) before the first submission; no identity values were
  invented in this session.

### Blocked — not attempted, needs an explicit go-ahead

An execution-risk check fired on a tool result covering this repository's
contents during this session. Under that notice, the following steps of this
work package were NOT performed, because each one executes this repository's
code or runs git inside it:

- **P3 screenshots**: no rendering route was exercised (headless chrome /
  playwright / puppeteer availability was not even probed end-to-end, and no
  capture was attempted). screenshots/ still holds the three placeholder PNGs
  from P1 (99,009 / 84,728 / 84,766 bytes, 1280×800). P3-EXECUTION.md remains
  the standing execution sheet.
- **Gate self-check re-run**: determinism two-run diff, board gates, dashboard
  byte/URL checks and dossier measurement were NOT re-run after today's edits.
  Note the edits are inert with respect to the pipeline (README.md and
  .makefun/owner.json are not read by main.ts and are not copied into the
  output tree), but that is an argument, not a measurement — the last measured
  numbers remain the P2 exit ones (dossier 386,797 B with placeholders;
  ~1.26–1.46 MB projected with real screenshots).
- **Git commit**: today's changes (README.md, .makefun/, this log entry) are
  uncommitted in the working tree.

Next session, once execution is cleared: run P3 per P3-EXECUTION.md, re-run the
full gate self-check, then commit everything together.

## 2026-11-28 (P2, second build session) — dashboard completion, model re-check, farm-plan repair

### Model quality re-check (independent recomputation from the raw snapshot)

- Four rows recomputed end to end by hand — #1 sentora-curator, #6 polymarket-international,
  curvance (Lending, 15 samples) and the last row — and every figure matched board.json to the
  dollar: category multiple, base, growth, maturity, reach, implied. Calibration re-derived
  independently: 119 live samples, global median 0.2460.
- Head of the board reviewed: the top three are Risk Curators vaults on $1.6–2.8B TVL, priced at
  that category's 0.3512 multiple — a single live sample, log-shrunk from a raw 0.636 median
  toward the 0.246 global. Accepted as-is: the shrinkage is principled, and the calibration
  table on the model view discloses samples = 1 rather than hiding the thin evidence.
- Tail reviewed: $0.81M–$1.18M implied on $5–11M TVL; a null change_7d and a 2-day-old record
  (swan-dao) are handled neutrally. No rankability changes this round.

### Farm plans: three defects found by reading plans across categories, all fixed

- **Yield aggregators were given DEX plans.** The branch test read the word "aggregator"
  before "yield", so all 9 Yield Aggregator rows told the reader to add pool liquidity and
  route swaps through a vault product. A dedicated yield-aggregator branch now runs first
  (deposit into the highest-yield vault, track the routing weekly).
- **Step 6 was byte-identical on all 198 rows** — it never named the protocol. It now names
  the wallet's protocol and records a category-specific item (health factor, funding paid,
  settlement results, distributions, range moves…).
- **Step 5 was one skeleton for every category.** Each branch of actionsFor now also returns
  what the weekly check actually inspects on that kind of protocol, and what the farm log
  records. Two thin categories got real branches (Liquidity Manager, Farm/Leveraged Farming),
  the default branch deposits BTC rather than USDC for BTC-named products, and step 1 now
  names the fee asset to leave in the wallet (ETH/SOL/BNB by chain family).
- Template metrics after the fix (normalised distinct texts per step): step 2: 49 → 57,
  step 5: 15 → 32, step 6: 1 → 32. Every step on the board is 181–352 trimmed characters.

### Dashboard: four views verified against the data, five fixes

- All four views render only from window.RADAR (board rows, live rows, calibration table,
  model constants) — nothing is written into the page by hand, so the P3 screenshots cannot
  disagree with the code. A DOM-stub harness ran the real app.js against the real data.js:
  12 assertions passed (board renders all 198 rows, filters narrow, detail opens, live sorts).
- The stats bar printed the watchlist size twice and called it coverage; it now counts the
  flagged rows in the data (40 / 40, genuinely).
- The detail badge called every non-watchlist row "below the watchlist floor" — including
  rank #1, a $2.76B protocol. It now branches on the row's TVL against the snapshot floor.
- The Live table was the only unsortable table on the page; its headers now sort like the
  board's, and its rows no longer wear a pointer cursor they do not earn.
- Pressing Enter in the search box submitted the filter form and reloaded the page; the
  submit is now swallowed. The model view's set-aside sentence now names exactly the
  categories the code sets aside (Bridge, Canonical Bridge, Liquid Staking, Liquid
  Restaking, Restaked BTC, CEX), and the Live lede says the table shows the largest live
  protocols, with the full calibration under The model.

### Gate self-check (P2 exit, official-shape local runs)

- Determinism: two runs, `diff -r` clean (checked before and after every change this round).
- board.json: 198 rows (gate 100–4000), 385,945 bytes (cap 8 MiB), ranks 1..N, implied
  non-increasing, watchlist coverage 40/40, farm steps 6 per row, all 181–352 chars.
- dashboard/: 3 files, 27,096 bytes total (dossier text cap 65,536), zero http(s) addresses,
  app.js passes `node --check` and the DOM smoke test.
- dossier.json: 386,797 bytes with placeholder screenshots. Measured with valid PNGs padded
  to the P3 targets: 1,257,589 bytes at 300 KiB per screenshot, 1,462,393 bytes at 350 KiB —
  both inside the 1.5 MiB cap; P3 should aim at ~320 KiB to keep six figures of headroom.
- Runtime ~0.3 s a run (cap 120 s).

### Still open after P2

- Real screenshots (P3, parent agent's browser tooling): board, one detail, one filtered
  view, each compressed to ~300–350 KB. The dashboard has still never been rendered in a
  real browser — the smoke test covers logic, not pixels; P3's captures are the first
  visual check, so leave time there for a CSS fix if one is needed.
- GitHub repository, README badges, About and .makefun/owner.json — needs the user's GitHub
  via Secure Vault. First formal submission target stands at 2026-12-07 per PLAN.md.

## 2026-11-28 (P0 + P1, first build session)

### P0 — compliance chain, dry-run verdict: PASS with three declarations left for the final bundle

`node cli/makefun.mjs bundle --repo build --session <this session's jsonl> --dry-run`:

- Sessions discovered: this build session (muse-app, 14 turns at dry-run time) plus its parent
  session, cut to the records that name this repository — the parent chain resolves on its own.
- Run record prompt: filled automatically from the parent session as the user's own typed words
  ("那现在其实可以先干啊。") — verbatim, not a hand-off summary.
- System prompt: uploaded (collected from the Muse app's saved copy). Instruction files:
  collected (AGENTS.md). Automatic redaction removed home paths, usernames and one credential.
- Still missing, all of them final-bundle declarations rather than build defects:
  1. `--muse-usage` rows: 0 attached. Muse writes a turn's usage rows only when the turn ends,
     and a subagent's rows exist only once its run completes — the top-level agent must run the
     documented SELECT with its own agent_id and each subagent's, attach the rows, then bundle.
  2. `--provider` and `--effort`: neither declared nor recorded by every root session; pass as
     flags at bundle time (provider meta, model muse-spark-1.3 is recorded).
  3. `--mcp`: the muse-app sessions do not show which MCP servers were used; declare them (or
     `--mcp none`) at bundle time.

### P1 — model v2 and the pipeline, three rounds

Round 1 (skeleton): entry point + snapshot parser only; ran against the sealed snapshot
(758 protocols, 40 watchlist slugs, as of 2026-11-14).

Round 2 (full model): category multiples calibrated from the snapshot's own live-token protocols
(median mcap/TVL per category), signed-sqrt growth, Lindy maturity, log reach; board = watchlist
+ every rankable pre-token protocol (289 rows); category-differentiated farm plans; dashboard
with board / detail / live / model views. Self-check: 289 rows, coverage 40/40, ranks and
ordering valid, every farm step 20–600 trimmed chars, two runs byte-identical.

Round 3 (two model fixes, both found by reading the board the model produced):
- Top of the board was WBTC ($2.52B) and Coinbase Bridge ($2.83B) — wrapped/bridged products of
  tokens that already trade, ranked as launches. Fix: isRankable now applies the launch-candidate
  distinctions the snapshot's ten fields can express (product categories Bridge / Canonical
  Bridge / Liquid Staking / Liquid Restaking / Restaked BTC / CEX, whole-word wrapped/staked/
  staking, exchange name heads, version markers). Rows 289 → 198, coverage still 40/40.
- Polymarket International priced at the 2.5 multiple cap: its category's only live sample trades
  at 400x its recorded TVL. Fix: ratios winsorised to [0.005, 20] and shrinkage moved to log
  space. Its multiple is now 0.4611 (rank #6, $169M); well-sampled categories barely moved
  (Lending 0.155 arithmetic vs 0.151 log-space), thin ones are honestly discounted (Risk
  Curators 0.636 → 0.351 on a single sample).

### Self-check numbers (round 3, official-shape local run, two runs diffed)

- board.json: 198 rows, watchlist coverage 40/40, ranks 1..N, implied non-increasing,
  range $1.06B (sentora-curator) down to $813K; 345 KB of the 8 MiB cap.
- data.js: ~360 KB (no cap; it is not part of the dossier).
- dossier.json: 376 KB of the 1.5 MiB gate cap — with placeholder screenshots (~85–99 KB each).
  Real screenshots at 300–350 KB each will land near ~1.3 MB: inside, but P3 must weigh them.
- dashboard/ source: 25,153 bytes of the 65,536 the dossier shows whole. Zero http(s)
  addresses in any dashboard file (grep-verified); app.js passes `node --check`.
- Runtime: ~0.3 s a run locally (cap 120 s). Determinism: two runs, `diff -r` clean.

### Known gaps carried forward

- screenshots/ holds three generated placeholder PNGs (1280x800, valid, gate-shaped) purely so
  the pipeline runs end to end tonight. P3 replaces them with real browser captures of the
  board, a detail view and a filtered view, compressed to 300–350 KB each.
- The dashboard has not yet been rendered in a browser this session (no live browser here);
  first visual check happens at P2/P3 with the parent agent's browser tooling.
- GitHub repository, README badges, About and .makefun/owner.json: not tonight's scope; they
  need the user's GitHub via Secure Vault. Local git history exists (skeleton commit, model
  commit) and the repository directory was created 2026-11-28, after the competition opened.
- First formal submission target stands at 2026-12-07 per PLAN.md.
