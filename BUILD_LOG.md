# Build log — token-radar-01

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
