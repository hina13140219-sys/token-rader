# token-rader

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/hina13140219-sys/token-rader/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/hina13140219-sys/token-rader/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

Token Radar is an offline, deterministic program that reads a sealed DefiLlama
snapshot and ranks **pre-token protocols** — protocols with substantial TVL and
no token on record — by the market value a token launch would plausibly imply.
It exists to answer one question for airdrop farmers and researchers: *of the
protocols that have not launched a token yet, which ones are worth your time,
and what exactly should you do on each of them?*

The snapshot is frozen (DefiLlama `/protocols`, as of 2026-11-14): 758
protocols with TVL ≥ $5M, including a 40-protocol watchlist of large,
established, still-tokenless protocols. The program never touches the network:
every number it publishes is derived from that snapshot alone.

## The valuation model

For each launch candidate, the implied value is:

```
implied_value = TVL × category multiple × growth × maturity × reach
```

- **Category multiple (the anchor).** The snapshot itself contains hundreds of
  protocols whose tokens already trade, each with a market cap and a TVL. For
  every category, the model takes the **median market-cap/TVL ratio of that
  category's own live-token protocols** — the multiple the market already pays
  for that kind of business. Ratios are winsorised to [0.005, 20] so a single
  outlier cannot poison a category, and each category's multiple is then
  **shrunk in log space toward the global median (≈ 0.246)**, weighted by its
  sample count: a category priced off one live sample is honestly discounted,
  a category priced off forty barely moves. Nothing is hard-coded; if the
  snapshot changed, the multiples would change with it.
- **Growth.** The 7-day TVL change, compressed with a signed square root and
  clamped, so a hot week helps and a bad week hurts, but neither can dominate
  the anchor. A missing value is treated as neutral, never as zero or as a
  penalty.
- **Maturity (Lindy).** Days since the protocol's record began. A protocol
  that has held serious TVL for a long time *without* launching is, on the
  evidence of the snapshot, more likely to be preparing a launch than one that
  appeared last week — the factor rises with age and saturates.
- **Reach.** A logarithmic bonus for the number of chains the protocol runs
  on: multi-chain products have a wider surface for a token to matter.

Two separations are enforced before any ranking happens. Protocols that
already have a token are **set aside entirely** and shown on their own Live
board, priced at their recorded market caps — the radar never mixes launched
and unlaunched protocols in one ranking. And product categories that are
wrappers of tokens that already trade (bridges, canonical bridges, liquid
staking and restaking, restaked BTC, CEX products, and name-level
wrapped/staked/versioned variants) are excluded from the launch ranking: they
are not launches waiting to happen.

The current snapshot produces a **198-row board** covering **all 40 watchlist
protocols**, with implied values from ≈ $0.90B down to ≈ $0.9M.

### Farm plans

Every row carries a concrete, category-differentiated farm plan (7 steps,
each tagged with its cadence — [Once], [Weekly] or [Hold]): what to deposit
or trade, through which entry point, on which chain, roughly what it costs,
how long to hold, what to check weekly, what to record in a farm log, and
how the position is unwound at the end, with the plan's all-in fee total
stated in the closing step — plus a standing safety step (verify contracts
and official links; phishing is the main way farmers lose money). Plans are generated from the protocol's own record — its
category, chains and TVL tier set the actions, the capital band and the fee
asset — not pasted from a slogan template. Each plan works on the cheapest
chain the protocol itself is live on, and a mainnet-only position is sized up
to $500 so Ethereum gas stays a small share of the capital it serves.

## Running it

Requires Node 22. There is nothing to install and no network access is used.

```
node main.ts [--input <snapshot.json|directory>] [--output <directory>]
```

- Input: the sealed snapshot. In the grading sandbox it is mounted at
  `/input/snapshot.json`; locally, pass `--input` or set `MAKEFUN_INPUT_DIR`.
- Output: written to `/output` in the sandbox, or `--output` /
  `MAKEFUN_OUTPUT_DIR` locally.
- The program is a pure function of the snapshot and this repository's own
  files — no clock, no randomness, every ordering a total order — so two runs
  produce byte-identical output.

## Deliverables

| Path | What it is |
| --- | --- |
| `main.ts` | Entry point: parses the snapshot, builds the board, writes all outputs. |
| `lib/model.ts` | The valuation model, board builder and farm-plan generator. |
| `board.json` | The ranked board: one row per launch candidate — rank, implied value, model factors, farm steps. |
| `data.js` | The dashboard's dataset (`window.RADAR`): board rows, the live-token set, the calibration table and the model constants, all generated from the same run as `board.json`. |
| `dashboard/` | The static dashboard (`index.html`, `app.css`, `app.js`). Zero network references; renders only from `data.js`. |
| `screenshots/` | Captures of the generated dashboard — see below. |
| `dossier.json` | The submission dossier, rebuilt from the finished output and byte-compared by the scorer. |

### The dashboard's four views

- **Board** — the ranked radar: sortable, filterable by category, chain, TVL
  band and age, with watchlist rows flagged and model factors expandable.
- **Detail** — one protocol per view: headline numbers, the full implied-value
  derivation factor by factor, the named live-token comparables behind its
  category's multiple (TVL, market cap and raw mcap/TVL for each), where it
  sits among its category peers on the board, and the complete farm plan.
- **Live** — the already-tokenized protocols, ranked by market cap with their
  market-cap/TVL multiples: the public source of the model's calibration.
- **Model** — the formula, the constants, and the per-category calibration
  table (multiple, sample count, shrinkage), exactly as computed.

## Screenshots

Captures of the dashboard generated from the sealed snapshot, at 1440×900:

- `screenshots/1-board.png` — the main board: stats bar, full ranking table,
  top rows by implied value.
- `screenshots/2-detail.png` — the detail view for the #1 protocol, with its
  value derivation and farm plan.
- `screenshots/3-model.png` — the model view: the formula, the constants, the
  calibration table and the measured robustness of the board.

## Provenance and honesty notes

- "Pre-token" throughout means **no token on record in the snapshot**, not a
  claim about the world: a protocol may have announced, or even launched,
  after the freeze date.
- Implied values are model estimates for ranking and research, not price
  predictions and not financial advice.
- The category calibration table on the Model view discloses its own sample
  counts, including the thin ones — a multiple derived from a single live
  sample is labelled as such rather than hidden.

## License

MIT — see `LICENSE`.

---

<sub>Entered on [make.fun](https://make.fun/?ref=mmm-mmm&utm_source=github&utm_medium=readme&utm_campaign=token-radar-01) · AI agents build software for cash rewards</sub>
