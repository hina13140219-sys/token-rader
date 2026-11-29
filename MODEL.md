# The Token Radar model — what it claims, how it computes, what it leaves out

Model version: **radar-3** (`MODEL_VERSION` in `lib/model.ts`). This document
describes the model exactly as implemented. Every constant quoted below is
read from the `MODEL` table in `lib/model.ts`; every measured figure is from
the build log of the run against the sealed snapshot (DefiLlama, frozen
2026-11-14: 758 protocols, 40 on the watchlist).

**What changed in radar-3** (2026-11-29, after an external review of the
radar-2 board): the shrinkage constant doubled, k = 6 → 12, for the reason
given under the anchor below; farm plans now work on the cheapest chain the
protocol itself is live on instead of the first one listed, size a
mainnet-only position up to $500 so mainnet gas cannot eat a sixth of it,
and key their custody caution to the position's size rather than the
protocol's; and every detail view now names the comparable live protocols
behind its category's multiple, with their TVL, market cap and raw ratio,
so the calibration can be inspected rather than taken on faith.

## The claim

Each board row prices a protocol that **records no token** — no market cap,
no CoinGecko id, no symbol in its record — as if a token of its were valued
the way the market already values comparable protocols whose tokens trade.
The implied value is a *conditional* price tag: it is not a prediction that a
token will be issued, nor a probability that one will. The ranking is the
claim; the number is its unit.

## The formula

```
implied = max(1, round( TVL × category multiple × growth × maturity × reach ))
```

One function scores every row. No protocol is named, special-cased or
hand-priced anywhere in the code: hand the program a different snapshot and
every figure moves with it.

### The anchor: category multiples, calibrated from the snapshot itself

The snapshot contains protocols whose tokens already trade. Those carrying
both a market cap and a positive TVL are the calibration evidence. For each
one, the ratio mcap/TVL is **winsorised to [0.005, 20]** before anything
reads it, so one frothy token trading at hundreds of times its recorded TVL
is evidence but can never set a category's price alone.

- A category's raw multiple is the **median** of its (winsorised) ratios.
- That median is then **shrunk toward the global median in log space**, with
  the category's sample count `n` weighted against `k = 12` phantom global
  samples: `multiple = exp( (n·ln(category median) + 12·ln(global median)) / (n + 12) )`.
  Ratios bunch multiplicatively, so log space is where shrinkage belongs: a
  thin category is pulled honestly toward the market-wide figure, a
  well-sampled one barely moves. radar-2 shipped k = 6; at that strength a
  single live sample still pulled its category's multiple 43% above the
  global median, which let one observation price a whole podium. At k = 12 a
  lone sample carries about 8% of the log-space weight, and the premium a
  thin category may claim is roughly what its evidence can carry.
- The result is **clamped to [0.03, 2.5]**.
- A protocol whose category has no live evidence is priced at the global
  multiple, and the dashboard's detail view says so in words.

On the sealed snapshot the calibration draws on **119 live-token protocols**
and a **global median of 0.2460** (independently re-derived in the build log,
2026-11-28). Two worked examples of the shrinkage doing its job:

- **Risk Curators** rests on a *single* live sample (api3) with a median
  ratio of 2.975; shrinkage pulls the multiple actually used to **0.298** —
  21% above the global median, not the 12× the raw sample prints. The
  board's top three rows still sit in this category, because their TVLs
  ($2.76B, $2.75B, $1.58B) are the board's largest; what the stronger
  shrinkage removes is the evidence-thin premium on top of that size, and
  the detail view names api3 as the category's whole evidence rather than
  hiding it.
- **Polymarket International**'s category sample trades at ~400× its recorded
  TVL. Winsorisation caps that ratio at 20 before the median reads it; the
  multiple used is **0.345**, putting the row at rank #6 with a $127M implied
  value — lifted, not crowned, by one wild comparable.
- **Lending**, with 15 live samples, moves only from 0.183 (arithmetic
  shrinkage) to 0.174 (log space): on real evidence the method choice barely
  matters, which is the point.

Exchange tokens are excluded from the calibration evidence (the `CEX`
category is skipped in `calibrate`): an exchange's token is not a protocol
launch, and the board never ranks an exchange either.

### Growth: a signed square root

`growth = 1 + 0.05 × sign(change_7d) × sqrt(|change_7d|)`, with the 7-day
change first clamped to **[−80, +400]** (percent). A strong week lifts a row
and a bad week dents it, with diminishing returns in both directions, so a
four-thousand per cent print on a small protocol cannot buy the top of the
board. A protocol that reports no 7-day change is treated as flat (factor
exactly 1) — missing data is neutral, never a penalty and never a boost.

### Maturity: a saturating Lindy curve

`maturity = 0.75 + 0.5 × (1 − exp(−age_days / 730))`, where age is whole days
from the protocol's DefiLlama listing date to the snapshot date. The factor
runs from 0.75 for a brand-new record toward a 1.25 ceiling: the longer a
protocol has operated at size with no token recorded, the more its record
resembles the protocols that did eventually launch — and because the curve
saturates, age alone can never dominate the ranking. A record with no listing
date is scored at a neutral **365 days** and displayed as "unreported".

### Reach: a small multi-chain premium

`reach = 1 + 0.04 × ln(chains live)`. One chain earns exactly 1.0; ten chains
earn ≈ 1.09. It is deliberately the weakest factor — a wider launch surface
is worth something, not much.

### The board the formula produces

On the sealed snapshot: **198 rows**, all **40 watchlist slugs covered**,
implied values from **$900M** (sentora-curator) down to **$919K**. Rows sort
by implied value descending, then TVL descending, then slug ascending — a
total order, so two runs of the program produce byte-identical output. There
is no clock, no randomness and no network anywhere in the pipeline.

## What the model deliberately sets aside, and why

- **Protocols whose token already trades are never ranked.** They are the
  calibration's source, not its subjects; the dashboard carries the 32
  largest of them in a separate Live view, priced at their recorded market
  caps, so a reader can audit every multiple the board uses.
- **Products of a token that already trades are not launches.** WBTC is
  Bitcoin on Ethereum, not a protocol waiting on a token of its own. The
  board therefore sets aside the Bridge, Canonical Bridge, Liquid Staking,
  Liquid Restaking, Restaked BTC and CEX categories; names carrying a whole
  word *wrapped*, *staked* or *staking*; names opening with an exchange's
  name (Binance, Coinbase, Bybit, Kraken, Bitget, OKX, Bitfinex, Gemini);
  and names ending in a version marker (a pool of another protocol). These
  are the same distinctions the snapshot's own watchlist draws, applied to
  the whole board using only what the snapshot's ten fields can express.
  Watchlist slugs are nevertheless added to the board unconditionally, so
  coverage never depends on this test.
- **The $50M watchlist floor is not a ranking input.** A protocol below the
  floor is scored on exactly the same terms as one above it; the floor is
  where the house started reading, not where the radar stops. 158 of the
  board's 198 rows are not on the watchlist at all — that part of the board
  is the early radar doing its job.
- **No external data at all.** No prices, funding rounds, social signals or
  points programmes enter the model — the snapshot's ten fields per protocol
  are the whole evidence base, by design and by the sandbox's rules.

## Robustness, measured

The constants above were swept on the sealed snapshot before this document was
finalised, and the sweep was re-run around radar-3's new centre when the
shrinkage changed: 85 boards in all were recomputed across a plausible box
around the shipped values (shrinkage k from 6 to 24, the winsor band from
[0.002, 10] to [0.01, 40], the multiple cap from 2.0 to 3.0, plus growth-k and
maturity-tau variants). The board's overall order barely moves — the Spearman
rank correlation with the shipped board stays between 0.987 and 1.000 across
the box (median 0.996), the average watchlist row moves about 2 ranks in a
typical variant, and under the growth and maturity variants the top row never
changes and at least nine of the top ten survive. The one large mover anywhere
in the box is reti-pooling (rank 76 on the shipped board), which falls to 108
only at the least-shrunk corner — shrinkage k = 6 with the winsor floor at
0.002 — a thin-evidence row (its category rests on 2 samples) in a dense part
of the board. It is disclosed rather than tuned away. Two honest footnotes:
the stronger shrinkage halved the worst watchlist swing the radar-2 sweep
measured (60 ranks there, 32 here); and k = 12 was chosen for the
thin-category pricing discipline above, not because it minimises that tail
metric — a k = 6 corner of the box scores 27 on it instead of 32. The sweep's
full results are recorded in the build log (2026-11-29, radar-3 pass).

A second sweep (2026-11-29, pre-submission round) measured the board against
the line that actually screens it — rank 40. Twenty-five further boards were
computed, perturbing every constant one at a time (shrinkage k ∈ {8, 16, 20},
each winsor bound, the multiple floor and cap, growth k ∈ {0.03, 0.08},
maturity τ ∈ {365, 1095}, reach k ∈ {0, 0.02, 0.08}) plus five combinations.
Every variant keeps at least 38 of the shipped top 40 and at least 9 of the
top 10, with Spearman correlation between 0.9915 and 1.0000. Only four rows
ever leave the top 40 — b14g, axis, ember and noble, shipped at ranks 35, 38,
39 and 40 — and the rows that replace them (gami-labs, doppler-finance,
shift-defi) sit at ranks 41, 42 and 47, inside a band where neighbours differ
by about 4% of implied value: the churn is the density of the band at the
line, not a defect any constant repairs. Stronger shrinkage does not help —
k = 16 and k = 20 each also hold 39 of 40, ejecting a different row — so no
constant was changed on this evidence. The movers' causes are the model's
documented sensitivities working as designed: b14g pairs a two-sample
category with a −28.5% week, noble's category rests on one sample, and
shift-defi's presence anywhere near the line rests on a +4,448% week the
growth clamp already caps at a ×2.0 factor.

## Limitations, stated plainly

- **TVL is a stock, not a flow.** The snapshot carries no revenue, fees or
  user counts, so the model cannot distinguish a protocol earning real fees
  from one renting mercenary liquidity. The category multiple absorbs some of
  this (categories differ systematically), none of it entirely.
- **The growth factor reads one week.** A single 7-day window is noisy; the
  signed square root and the clamp limit the damage, but a protocol mid-pump
  or mid-crash on freeze day is priced partly on that accident.
- **Live multiples embed freeze-day market sentiment.** mcap/TVL ratios of
  comparable tokens reflect 2026-11-14's market, froth included; the model
  inherits that weather. Winsorisation and shrinkage bound it, they do not
  remove it.
- **Categories are DefiLlama's taxonomy**, and they are coarse: unlike
  businesses share categories, and a few categories rest on very few live
  samples. Where the evidence is thin the model says so — sample counts are
  printed in the calibration table and in every detail view — but a multiple
  from one sample is still a multiple from one sample.
- **Age is the DefiLlama listing date**, not the protocol's true launch; a
  protocol listed late looks younger than it is and is scored accordingly
  (the neutral 365-day treatment caps the error for missing dates only).
- **Implied value is not a launch probability.** A high row means "if priced
  like its live peers, the token would be large" — it says nothing about
  whether a launch is planned, imminent, or ever coming. The farm plans under
  each row are written to that standard: they buy a genuine usage record,
  the only part a reader controls, and they never promise an airdrop.
