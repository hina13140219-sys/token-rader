# Build log — token-radar-01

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
