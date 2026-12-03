// The token launch radar's model: one sealed snapshot in, one ranked board out.
//
// What the board claims. A protocol that records no token is ranked by the value a token would
// carry if the market priced the protocol the way it already prices comparable protocols whose
// tokens trade. Nothing here predicts that a token will be issued, or when: the implied value is
// a conditional price tag read off the snapshot's own figures, and the farm plan under each row
// is what a reader does with that claim.
//
// Where the price tag comes from (every input is a field of the snapshot itself):
//
//   calibration  The protocols whose token already trades and whose record carries both a
//                market cap and a TVL give, per category, the market's own mcap/TVL multiples.
//                Each ratio is winsorised to a sane band, a category's multiple is the median of
//                its ratios shrunk toward the global median by its sample size — in log space,
//                where ratios belong — and the result is clamped to a band. No name is ever
//                special-cased and no constant is a price: the multiples are recomputed from
//                whatever snapshot the program is handed.
//   base         = tvl_usd x category multiple
//   growth       = 1 + GROWTH_K x sign(change_7d) x sqrt(|change_7d clamped|): a signed square
//                root, so a hot week lifts a row and a bad week dents it, while a four-thousand
//                per cent print on a small protocol cannot buy the top of the board. A protocol
//                that reports no change is treated as flat.
//   maturity     = 0.75 + 0.5 x (1 - exp(-age_days / 730)): a Lindy curve. The longer a protocol
//                has run at size with no token recorded, the more its record resembles the
//                protocols that did launch; the factor saturates, so age alone never dominates.
//                An unreported listing date is scored at the neutral age of 365 days.
//   reach        = 1 + 0.04 x ln(chains): a small premium for protocols already live on many
//                chains, which historically launch to a wider holder base.
//   implied      = max(1, round(base x growth x maturity x reach)), whole dollars.
//
// The board carries every watchlist slug and every other rankable pre-token protocol in the
// snapshot: the watchlist is the floor, and the rest of the board is the early radar doing its
// job. Rankable means a plausible launch candidate in its own right (see isRankable): a wrapped,
// staked or bridged product of a token that already trades is a product, not a launch — WBTC is
// Bitcoin on Ethereum, not a protocol waiting on a token of its own — so the same distinctions
// the watchlist itself draws are applied to the early rows too, using the parts of that rule the
// snapshot's ten fields can express. Protocols whose token already trades are never ranked;
// they are carried apart as the live set, the calibration's public source.

/** One protocol record: exactly the ten fields the sealed snapshot carries. */
export interface SnapshotProtocol {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
}

/** The snapshot document as the house froze it from DefiLlama. */
export interface Snapshot {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: SnapshotProtocol[];
  watchlist: string[];
}

/** Raised when the snapshot is not the shape this program scores. */
export class SnapshotError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SnapshotError';
  }
}

// ------------------------------------------------------------------ parsing

/** Parse and lightly validate the snapshot's JSON text. */
export function parseSnapshot(text: string): Snapshot {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new SnapshotError('snapshot is not valid JSON');
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    throw new SnapshotError('snapshot is not a JSON object');
  }
  const o = raw as Record<string, unknown>;
  if (typeof o.as_of !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(o.as_of)) {
    throw new SnapshotError('snapshot has no as_of date');
  }
  if (typeof o.source !== 'string') throw new SnapshotError('snapshot has no source');
  if (typeof o.floor_usd !== 'number' || !Number.isSafeInteger(o.floor_usd) || o.floor_usd <= 0) {
    throw new SnapshotError('snapshot has no positive whole-dollar floor_usd');
  }
  if (!Array.isArray(o.protocols)) throw new SnapshotError('snapshot has no protocols array');
  if (!Array.isArray(o.watchlist) || o.watchlist.some((s) => typeof s !== 'string')) {
    throw new SnapshotError('snapshot has no watchlist of slugs');
  }
  const protocols: SnapshotProtocol[] = o.protocols.map((v, i) => {
    if (typeof v !== 'object' || v === null || Array.isArray(v)) {
      throw new SnapshotError(`protocol ${i} is not an object`);
    }
    const p = v as Record<string, unknown>;
    if (typeof p.slug !== 'string' || typeof p.name !== 'string') {
      throw new SnapshotError(`protocol ${i} lacks a slug or a name`);
    }
    if (typeof p.tvl_usd !== 'number' || !Number.isFinite(p.tvl_usd)) {
      throw new SnapshotError(`protocol ${i} lacks a finite tvl_usd`);
    }
    if (p.tvl_usd < 0) {
      // A negative TVL used to sail through: scoreProtocol floors implied at $1,
      // so the gate's implied > 0 check could not catch it, and the protocol landed
      // on the published board with a negative base_usd (probe 2026-12-04: tvl -5000
      // ranked 120th with base -1250). TVL is non-negative by construction.
      throw new SnapshotError(`protocol ${i} has a negative tvl_usd`);
    }
    const num = (x: unknown): number | null => (typeof x === 'number' && Number.isFinite(x) ? x : null);
    const str = (x: unknown): string | null => (typeof x === 'string' ? x : null);
    return {
      slug: p.slug,
      name: p.name,
      category: str(p.category),
      chains: Array.isArray(p.chains) ? p.chains.filter((c): c is string => typeof c === 'string') : [],
      tvl_usd: p.tvl_usd,
      change_7d: num(p.change_7d),
      mcap_usd: num(p.mcap_usd),
      listed_at: str(p.listed_at),
      gecko_id: str(p.gecko_id),
      symbol: str(p.symbol),
    };
  });
  return { as_of: o.as_of, source: o.source, floor_usd: o.floor_usd, protocols, watchlist: o.watchlist as string[] };
}

// ------------------------------------------------------------------ the model

/** The model's version label, stated on the dashboard's model view. */
export const MODEL_VERSION = 'radar-3';

/** The model's hand-set constants. Everything else is derived from the snapshot at run time. */
export const MODEL = {
  /**
   * Sample-size shrinkage: a category's median counts this many phantom global samples against
   * it. radar-3 doubled it from 6: at k = 6 a single live sample still pulled its category's
   * multiple 43% above the global median (Risk Curators: one sample at 2.97x became 0.351
   * against a 0.246 global), which let one observation price a whole podium. At k = 12 a lone
   * sample carries about 8% of the log-space weight and the same category prices at 0.298 —
   * the premium a thin category may claim is now roughly what its evidence can carry, while
   * well-sampled categories (n in the dozens) are barely moved.
   */
  shrink_k: 12,
  /** One live protocol's ratio is winsorised into this band before any median reads it. */
  ratio_winsor_low: 0.005,
  ratio_winsor_high: 20,
  /** A category multiple never leaves this band, however thin or wild its sample is. */
  multiple_floor: 0.03,
  multiple_cap: 2.5,
  /** Growth: implied scales by 1 + growth_k x sign(change) x sqrt(|change|), change clamped first. */
  growth_k: 0.05,
  growth_clamp_low: -80,
  growth_clamp_high: 400,
  /** Maturity: floor + range x (1 - exp(-age / tau_days)), a saturating Lindy curve. */
  maturity_floor: 0.75,
  maturity_range: 0.5,
  maturity_tau_days: 730,
  /** The age an unreported listing date is scored at. */
  unknown_age_days: 365,
  /** Reach: implied scales by 1 + reach_k x ln(chain count). */
  reach_k: 0.04,
  /** How many live-token protocols the dashboard's Live view carries, by market cap. */
  live_rows: 32,
} as const;

/** One category's calibration: the market's own mcap/TVL evidence inside the snapshot. */
export interface CategoryMultiple {
  category: string;
  samples: number;
  median_ratio: number;
  multiple: number;
}

/** One live-token protocol behind a category's multiple, carried so the dashboard can show it. */
export interface PeerSample {
  slug: string;
  name: string;
  tvl_usd: number;
  mcap_usd: number;
  /** The raw mcap/TVL ratio, before winsorisation: what the market actually printed. */
  ratio: number;
}

/** The whole calibration: a global multiple and one row per category that has evidence. */
export interface Calibration {
  global_multiple: number;
  global_samples: number;
  by_category: Map<string, CategoryMultiple>;
  table: CategoryMultiple[];
  /** The individual live samples behind each category, largest TVL first, capped for size. */
  samples: Map<string, PeerSample[]>;
}

/** The median of a non-empty list, on a sorted copy (the input order is never disturbed). */
function median(values: number[]): number {
  const s = [...values].sort((a, b) => a - b);
  const mid = s.length >> 1;
  return s.length % 2 === 1 ? s[mid]! : (s[mid - 1]! + s[mid]!) / 2;
}

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));

/**
 * Derive the category multiples from the snapshot's own live-token protocols: those whose record
 * carries a market cap and a positive TVL. Exchange tokens are left out of the evidence — an
 * exchange's token is not a protocol launch, and the board never ranks an exchange either.
 */
export function calibrate(protocols: SnapshotProtocol[]): Calibration {
  const ratios = new Map<string, number[]>();
  const peers = new Map<string, PeerSample[]>();
  const all: number[] = [];
  for (const p of protocols) {
    if (p.mcap_usd === null || p.mcap_usd <= 0 || p.tvl_usd <= 0) continue;
    if (p.category === 'CEX') continue;
    // Winsorised first: one frothy token trading at hundreds of times its recorded TVL is
    // evidence, but no category's price may be set by it alone.
    const r = clamp(p.mcap_usd / p.tvl_usd, MODEL.ratio_winsor_low, MODEL.ratio_winsor_high);
    all.push(r);
    const key = p.category ?? '';
    const list = ratios.get(key);
    if (list === undefined) ratios.set(key, [r]);
    else list.push(r);
    // The sample itself is kept, raw ratio and all, so a reader can inspect the very evidence
    // a category's multiple rests on instead of taking the median on faith.
    const sample: PeerSample = {
      slug: p.slug,
      name: p.name,
      tvl_usd: p.tvl_usd,
      mcap_usd: p.mcap_usd,
      ratio: roundTo(p.mcap_usd / p.tvl_usd, 3),
    };
    const plist = peers.get(key);
    if (plist === undefined) peers.set(key, [sample]);
    else plist.push(sample);
  }
  for (const list of peers.values()) {
    list.sort((a, b) => b.tvl_usd - a.tvl_usd || (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0));
    if (list.length > 12) list.length = 12;
  }
  if (all.length === 0) throw new SnapshotError('snapshot carries no live-token protocol with both a market cap and a TVL to calibrate from');
  const globalMedian = median(all);
  const byCategory = new Map<string, CategoryMultiple>();
  const table: CategoryMultiple[] = [];
  for (const [category, list] of ratios) {
    const med = median(list);
    // Shrinkage in log space: a multiple is a ratio, ratios bunch multiplicatively, and in log
    // space a single wild sample on a thin category pulls the price toward the global median
    // instead of dragging it to the cap. On a well-sampled category the two spaces agree.
    const shrunkLog = (list.length * Math.log(med) + MODEL.shrink_k * Math.log(globalMedian)) / (list.length + MODEL.shrink_k);
    const row: CategoryMultiple = {
      category,
      samples: list.length,
      median_ratio: roundTo(med, 4),
      multiple: roundTo(clamp(Math.exp(shrunkLog), MODEL.multiple_floor, MODEL.multiple_cap), 4),
    };
    byCategory.set(category, row);
    table.push(row);
  }
  table.sort((a, b) => b.samples - a.samples || (a.category < b.category ? -1 : a.category > b.category ? 1 : 0));
  return {
    global_multiple: roundTo(clamp(globalMedian, MODEL.multiple_floor, MODEL.multiple_cap), 4),
    global_samples: all.length,
    by_category: byCategory,
    table,
    samples: peers,
  };
}

/** The multiple one protocol is priced at: its category's, or the global one when it has none. */
function multipleFor(p: SnapshotProtocol, cal: Calibration): CategoryMultiple {
  const own = p.category === null ? undefined : cal.by_category.get(p.category);
  if (own !== undefined) return own;
  const uncategorised = p.category === null ? cal.by_category.get('') : undefined;
  if (uncategorised !== undefined) return uncategorised;
  return { category: p.category ?? '', samples: 0, median_ratio: cal.global_multiple, multiple: cal.global_multiple };
}

const DAY_MS = 86_400_000;

/** Whole days from the listing date to the snapshot's date; null when either is absent or bad. */
export function ageDays(asOf: string, listedAt: string | null): number | null {
  if (listedAt === null) return null;
  const a = Date.parse(`${asOf}T00:00:00Z`);
  const b = Date.parse(`${listedAt}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.max(0, Math.floor((a - b) / DAY_MS));
}

/** The model's working on one protocol: every factor, so the dashboard can show its derivation. */
export interface ScoreParts {
  age_days: number | null;
  multiple: number;
  multiple_samples: number;
  base_usd: number;
  growth_multiplier: number;
  maturity_multiplier: number;
  reach_multiplier: number;
  implied_value_usd: number;
}

/** Score one pre-token protocol under the calibration. Pure arithmetic: same input, same output. */
export function scoreProtocol(p: SnapshotProtocol, asOf: string, cal: Calibration): ScoreParts {
  const mult = multipleFor(p, cal);
  const base = p.tvl_usd * mult.multiple;
  const rawChange = p.change_7d ?? 0;
  const change = clamp(rawChange, MODEL.growth_clamp_low, MODEL.growth_clamp_high);
  const growthMult = 1 + MODEL.growth_k * Math.sign(change) * Math.sqrt(Math.abs(change));
  const age = ageDays(asOf, p.listed_at);
  const ageForModel = age ?? MODEL.unknown_age_days;
  const maturityMult = MODEL.maturity_floor + MODEL.maturity_range * (1 - Math.exp(-ageForModel / MODEL.maturity_tau_days));
  const reachMult = 1 + MODEL.reach_k * Math.log(Math.max(1, p.chains.length));
  const implied = Math.max(1, Math.round(base * growthMult * maturityMult * reachMult));
  return {
    age_days: age,
    multiple: mult.multiple,
    multiple_samples: mult.samples,
    base_usd: Math.round(base),
    growth_multiplier: roundTo(growthMult, 4),
    maturity_multiplier: roundTo(maturityMult, 4),
    reach_multiplier: roundTo(reachMult, 4),
    implied_value_usd: implied,
  };
}

const roundTo = (n: number, places: number): number => {
  const f = 10 ** places;
  return Math.round(n * f) / f;
};

// ------------------------------------------------------------------ the board

/** Whether a protocol records no token at all: no market cap, no CoinGecko id, no symbol. */
export function recordsNoToken(p: SnapshotProtocol): boolean {
  return p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
}

/** DefiLlama's version marker: a name ending in a release is a pool of another protocol. */
const VERSIONED = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;

/** A whole word in a name that marks a wrapped or staked product of another token. */
const WRAPPED_WORD = /\b(wrapped|staked|staking)\b/i;

/** The exchanges whose name at the head of a protocol's name marks the exchange's own product. */
const EXCHANGE_HEADS = ['Binance', 'Coinbase', 'Bybit', 'Kraken', 'Bitget', 'OKX', 'Bitfinex', 'Gemini'];

/**
 * Categories that are products of another asset rather than launches of their own: bridges and
 * canonical bridges move a token that exists, liquid staking and restaking wrap one. The
 * snapshot carries no parent-protocol field, so this is the part of the watchlist's own rule
 * that its ten fields can express.
 */
const PRODUCT_CATEGORIES = new Set(['Bridge', 'Canonical Bridge', 'Liquid Staking', 'Liquid Restaking', 'Restaked BTC', 'CEX']);

/**
 * Whether the board may rank a protocol: it records no token, and it is a plausible launch
 * candidate in its own right — not an exchange product, not a wrapped, staked or bridged
 * product of a token that already trades, and not a versioned pool of another protocol. Every
 * watchlist slug passes this test on the sealed snapshot; the board still adds watchlist slugs
 * unconditionally, so coverage never depends on it.
 */
export function isRankable(p: SnapshotProtocol): boolean {
  if (!recordsNoToken(p)) return false;
  if (p.category !== null && PRODUCT_CATEGORIES.has(p.category)) return false;
  if (VERSIONED.test(p.name)) return false;
  if (WRAPPED_WORD.test(p.name)) return false;
  const lower = p.name.toLowerCase();
  if (EXCHANGE_HEADS.some((e) => lower.startsWith(e.toLowerCase()))) return false;
  return true;
}

/** One row of board.json. */
export interface BoardRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  listed_at: string | null;
  age_days: number | null;
  on_watchlist: boolean;
  implied_value_usd: number;
  model: {
    category_multiple: number;
    multiple_samples: number;
    base_usd: number;
    growth_multiplier: number;
    maturity_multiplier: number;
    reach_multiplier: number;
  };
  farm_steps: string[];
}

/** Rank every rankable pre-token protocol, strongest claim first, ranks 1..n with no gaps. */
export function buildBoard(snapshot: Snapshot, cal: Calibration): BoardRow[] {
  const watch = new Set(snapshot.watchlist);
  const chosen = snapshot.protocols.filter((p) => watch.has(p.slug) || isRankable(p));
  const scored = chosen.map((p) => ({ p, parts: scoreProtocol(p, snapshot.as_of, cal) }));
  scored.sort(
    (a, b) =>
      b.parts.implied_value_usd - a.parts.implied_value_usd ||
      b.p.tvl_usd - a.p.tvl_usd ||
      (a.p.slug < b.p.slug ? -1 : a.p.slug > b.p.slug ? 1 : 0),
  );
  return scored.map((s, i) => ({
    rank: i + 1,
    slug: s.p.slug,
    name: s.p.name,
    category: s.p.category,
    chains: s.p.chains,
    tvl_usd: s.p.tvl_usd,
    change_7d: s.p.change_7d,
    listed_at: s.p.listed_at,
    age_days: s.parts.age_days,
    on_watchlist: watch.has(s.p.slug),
    implied_value_usd: s.parts.implied_value_usd,
    model: {
      category_multiple: s.parts.multiple,
      multiple_samples: s.parts.multiple_samples,
      base_usd: s.parts.base_usd,
      growth_multiplier: s.parts.growth_multiplier,
      maturity_multiplier: s.parts.maturity_multiplier,
      reach_multiplier: s.parts.reach_multiplier,
    },
    farm_steps: farmPlan(s.p, s.parts.age_days),
  }));
}

/** Why a board fails the gate's shape, or null when it passes: coverage, ranks, order, steps. */
export function boardIssue(board: BoardRow[], snapshot: Snapshot): string | null {
  if (board.length < 100 || board.length > 4000) return `the board holds ${board.length} rows, outside 100..4000`;
  const slugs = new Set(board.map((r) => r.slug));
  if (slugs.size !== board.length) return 'the board repeats a slug';
  const missing = snapshot.watchlist.filter((s) => !slugs.has(s));
  if (missing.length > 0) return `the board misses ${missing.length} watchlist slugs: ${missing.slice(0, 5).join(', ')}`;
  for (let i = 0; i < board.length; i++) {
    const r = board[i]!;
    if (r.rank !== i + 1) return `row ${i} carries rank ${r.rank}`;
    if (i > 0 && r.implied_value_usd > board[i - 1]!.implied_value_usd) return `row ${r.slug} outranks the row above it`;
    if (!Number.isSafeInteger(r.implied_value_usd) || r.implied_value_usd <= 0 || r.implied_value_usd > 1e14) {
      return `${r.slug} has implied value ${r.implied_value_usd}`;
    }
    if (r.farm_steps.length < 3 || r.farm_steps.length > 12) return `${r.slug} has ${r.farm_steps.length} farm steps`;
    for (const s of r.farm_steps) {
      const t = s.trim();
      if (t.length < 20 || t.length > 600) return `${r.slug} has a farm step of ${t.length} trimmed characters`;
    }
  }
  if (board.length >= 2 && board[0]!.implied_value_usd === board[board.length - 1]!.implied_value_usd) {
    return 'every row shares one implied value: a board that ranks nothing by value is not a ranking';
  }
  return null;
}

// ------------------------------------------------------------------ farm plans

/** One transaction's cost in dollars, by the chain's fee family: the plan's chain arithmetic. */
function gasCost(chain: string): number {
  const c = chain.toLowerCase();
  if (c === 'ethereum') return 12;
  if (c === 'solana') return 1;
  if (['base', 'arbitrum', 'optimism', 'polygon', 'zksync era', 'linea', 'scroll', 'mantle', 'blast', 'mode'].includes(c)) return 2;
  if (c === 'bnb chain' || c === 'bsc') return 1;
  return 4;
}

/**
 * The chain a plan works on: the cheapest chain the protocol itself is live on, earliest
 * listed on a tie. A plan that defaults to the first-listed chain sends the reader to
 * Ethereum mainnet gas even when the same protocol runs on Ink or Solana for cents — the
 * record's own chain list is the fix, not a preference of the author's.
 */
function planChain(p: SnapshotProtocol): string {
  if (p.chains.length === 0) return 'its main chain';
  let best = p.chains[0]!;
  for (const c of p.chains) if (gasCost(c) < gasCost(best)) best = c;
  return best;
}

/** A second chain to spread activity over: the first listed chain that is not the plan's. */
function secondChain(p: SnapshotProtocol, chosen: string): string | null {
  return p.chains.find((c) => c !== chosen) ?? null;
}

/** Gas money for one transaction on a chain, by the chain's fee family, and its native asset. */
function gasFor(chain: string): { one: string; weekly: string; native: string } {
  const c = chain.toLowerCase();
  if (c === 'ethereum') return { one: 'about $12 of mainnet gas', weekly: 'about $6 of gas a week', native: 'ETH' };
  if (c === 'solana') return { one: 'about $1 of network fees', weekly: 'under $1 of fees a week', native: 'SOL' };
  if (['base', 'arbitrum', 'optimism', 'polygon', 'zksync era', 'linea', 'scroll', 'mantle', 'blast', 'mode'].includes(c)) {
    return { one: 'about $2 of gas', weekly: 'about $1 of gas a week', native: 'ETH' };
  }
  if (c === 'bnb chain' || c === 'bsc') return { one: 'about $1 of gas', weekly: 'under $1 of gas a week', native: 'BNB' };
  return { one: 'about $4 of gas', weekly: 'about $2 of gas a week', native: "the chain's native token" };
}

/**
 * How much capital one farm position carries, scaled to the protocol's own TVL — and floored
 * when the plan's chain is Ethereum mainnet: two mainnet transactions at about $12 each would
 * eat a sixth of a $150 position before it earns anything, so a mainnet-only plan sizes up to
 * $500, where the same fees are a tolerable cost of the record it buys.
 */
function capitalFor(p: SnapshotProtocol, chain: string): number {
  let capital = 50;
  if (p.tvl_usd >= 5_000_000_000) capital = 250;
  else if (p.tvl_usd >= 1_000_000_000) capital = 150;
  else if (p.tvl_usd >= 100_000_000) capital = 100;
  else if (p.tvl_usd >= 10_000_000) capital = 75;
  if (chain.toLowerCase() === 'ethereum') capital = Math.max(capital, 500);
  return capital;
}

/** How long a position is held, from the protocol's age: younger records get a longer window. */
function holdDaysFor(age: number | null): number {
  if (age === null) return 45;
  if (age < 180) return 60;
  if (age < 365) return 45;
  return 30;
}

/**
 * The category's plan in four parts: the core action, its follow-up, what the weekly check
 * actually inspects on this kind of protocol, and what the farm log records beyond hashes.
 * Branch order matters: a yield aggregator is a vault product, not a swap venue, so it is
 * matched before the DEX branch reads the word "aggregator".
 */
function actionsFor(p: SnapshotProtocol, capital: number, chain: string, second: string | null): { core: string; follow: string; check: string; log: string } {
  const c = (p.category ?? '').toLowerCase();
  const n = p.name;
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral')) {
    return {
      core: `Supply $${capital} of USDC to ${n} on ${chain} as collateral and leave the position open`,
      follow: `Borrow about 40% of the supplied value in the same asset, then supply the borrowed amount back once, so the wallet shows both sides of the market`,
      check: `check the position's health factor and the market's utilisation, and top up collateral if the health factor drifts toward liquidation`,
      log: `the health factor at each weekly check`,
    };
  }
  if (c.includes('aggregator') && c.includes('yield')) {
    return {
      core: `Deposit $${capital} of USDC into ${n}'s highest-yield vault on ${chain} and keep the vault shares in the farming wallet`,
      follow: `Leave the routing to the aggregator, but note which underlying vaults hold the deposit each week, so a strategy change is a decision and not a surprise`,
      check: `check which vault the aggregator is routing to now and its APY against last week's figure`,
      log: `the routing changes and the APY at each check`,
    };
  }
  if (c.includes('dex') || c.includes('aggregator')) {
    return {
      core: `Add $${capital} of liquidity to ${n}'s highest-volume pool on ${chain}, split evenly across both assets of the pair`,
      follow: `Route two or three ordinary swaps a week through ${n} itself rather than an aggregator, so the volume is recorded on the protocol`,
      check: `check your share of the pool and the fees the position earned over the week`,
      log: `the fees earned and the pool share at each check`,
    };
  }
  if (c.includes('bridge')) {
    // A bridge plan names a destination: the plan's chain, unless the plan already sits on
    // Ethereum, in which case the second chain is the far side (or the text says so plainly).
    const far = chain.toLowerCase() === 'ethereum' ? second : chain;
    return {
      core:
        far === null
          ? `Bridge $${capital} of USDC from Ethereum to a chain ${n} serves, then bridge a smaller amount back a week later so both directions are recorded`
          : `Bridge $${capital} of USDC from Ethereum to ${far} through ${n}, then bridge a smaller amount back a week later so both directions are recorded`,
      follow: `Use the bridged funds in one app on ${far ?? chain} for a day before moving them, so the trip reads as use and not as a round trip`,
      check: `confirm every transfer you started has landed on the far chain, and chase any that has not`,
      log: `both directions of every bridge trip`,
    };
  }
  if (c.includes('staking') || c.includes('restak')) {
    return {
      core: `Stake $${capital} of the chain's staking asset through ${n} on ${chain} and keep the liquid receipt token in the same wallet`,
      follow: `Use the receipt token in one supported money market or pool, so the position earns in two places and the wallet's activity spans both`,
      check: `check the reward rate and the length of any unbonding queue before you add more`,
      log: `the rewards accrued and the reward rate at each check`,
    };
  }
  if (c.includes('curator') || c.includes('allocator')) {
    return {
      core: `Deposit $${capital} of USDC into a curated ${n} vault on ${chain} and keep the vault shares untouched`,
      follow: `Read the vault's allocation page once a week and note which markets the curator is funding, so a shift in strategy never surprises the position`,
      check: `check the vault's share price and stated APY against last week's, and skim the curator's latest allocation note`,
      log: `the share price and the allocation shifts you noticed`,
    };
  }
  if (c.includes('derivative') || c.includes('perpetual')) {
    return {
      core: `Deposit $${capital} of USDC as margin on ${n} and open one small hedged position, long and short the same asset in equal size`,
      follow: `Roll the hedge once a week and keep total volume modest and steady; the record that counts is consistent activity, not size`,
      check: `check the hedge is still balanced, and what funding the week cost or paid`,
      log: `the funding paid or received each week`,
    };
  }
  if (c.includes('rwa')) {
    return {
      core: `Subscribe $${capital} to ${n}'s yield asset on ${chain} through its own app and hold the asset in the farming wallet`,
      follow: `Hold through at least one full distribution or interest period, since a position closed before the first payout rarely qualifies for anything`,
      check: `check the distribution calendar and confirm the last payout actually landed in the wallet`,
      log: `each distribution received, with its date`,
    };
  }
  if (c.includes('basis')) {
    return {
      core: `Deposit $${capital} of USDC into ${n}'s basis strategy on ${chain} and keep the delta-neutral position open`,
      follow: `Check the position's funding and margin page weekly; a basis position that is never looked at is the one that gets liquidated quietly`,
      check: `check the funding rate the strategy is earning and the margin headroom above liquidation`,
      log: `the funding rate and margin headroom at each check`,
    };
  }
  if (c.includes('prediction')) {
    return {
      core: `Fund $${capital} on ${n} and take one position in its most liquid market, sized small enough to hold to settlement`,
      follow: `Settle every position you open and take one new market a week, so the account shows completed trades rather than abandoned tickets`,
      check: `check which of your markets resolve this week and what each outcome does to the position`,
      log: `each market's settlement result`,
    };
  }
  if (c === 'chain') {
    return {
      core: `Bridge $${capital} of USDC onto ${n} and hold a small balance of its native asset for fees, so the wallet is a resident of the chain and not a passer-by`,
      follow: `Use two or three of the chain's own apps each week — a swap, a lend, a name or a mint — and pay the fees from the same wallet`,
      check: `check the wallet's native balance still covers a week of fees, and top it up before it runs dry`,
      log: `the apps used each week`,
    };
  }
  if (c.includes('liquidity')) {
    return {
      core: `Deposit $${capital}, split across both assets of a major pair, into ${n}'s managed vault on ${chain} and keep the vault shares`,
      follow: `Let the manager rebalance the range; your job is to stay deposited through quiet weeks as well as busy ones, so the record shows a holder and not a tourist`,
      check: `check whether the manager moved the position's range this week and what fees the vault collected`,
      log: `the range moves and the fees collected`,
    };
  }
  if (c.includes('yield')) {
    return {
      core: `Deposit $${capital} of USDC into ${n}'s main vault on ${chain} and keep the shares in the farming wallet`,
      follow: `Compound or top up the position once a week by a small amount, so the deposit history shows a saver and not a single drive-by deposit`,
      check: `check the vault's APY against last week's figure and whether the strategy behind it changed`,
      log: `the APY at each check`,
    };
  }
  if (c.includes('insurance')) {
    return {
      core: `Buy $${capital} of cover from ${n} on ${chain} against a position you actually hold, and keep the policy to its term`,
      follow: `Renew the cover once before it lapses, so the wallet carries a continuous protection history rather than one expired policy`,
      check: `confirm the cover is still in force and note the date it expires`,
      log: `the cover amount and its expiry date`,
    };
  }
  if (c.includes('farm')) {
    return {
      core: `Deposit $${capital} of USDC into ${n} on ${chain} and stake the deposit's receipt token in its farm, so the position is working in the farm and not just parked`,
      follow: `Harvest or compound the farm rewards weekly; an unharvested reward balance is the first thing a snapshot of real users does not show`,
      check: `check the farm's reward rate against last week's and whether the reward token changed`,
      log: `the rewards harvested each week`,
    };
  }
  const asset = /btc|bitcoin/i.test(`${p.name} ${p.category ?? ''}`) ? 'BTC, or its wrapped form on the chain,' : 'USDC';
  return {
    core: `Deposit $${capital} of ${asset} into ${n} on ${chain} through its own app and keep the position open`,
    follow: `Repeat the protocol's main action once a week at a small size, so the wallet's history shows steady use of ${n} itself`,
    check: `check its points, rewards or governance page for anything the position has earned`,
    log: `the balance at each weekly check`,
  };
}

/**
 * How a plan of this category is closed: the unwind is part of the plan, not an afterthought —
 * a borrow is repaid before its collateral moves, a hedge is closed on both legs in one
 * session, a staking position counts its unbonding wait inside the plan's true length, and
 * cover simply runs to its term. Branch order mirrors actionsFor, for the same reason.
 */
function exitFor(p: SnapshotProtocol, chain: string): string {
  const c = (p.category ?? '').toLowerCase();
  const n = p.name;
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral')) {
    return `repay any open borrow in full first, then withdraw the supplied collateral back to the wallet — never withdraw collateral out from under a live borrow`;
  }
  if (c.includes('aggregator') && c.includes('yield')) {
    return `redeem the vault shares back to USDC in the wallet, noting which underlying vault the exit settles from`;
  }
  if (c.includes('dex') || c.includes('aggregator')) {
    return `remove the liquidity position, then swap both assets back to USDC through ${n} itself in the same visit`;
  }
  if (c.includes('bridge')) {
    return `bridge what remains back to Ethereum and confirm it has landed before you treat the plan as closed`;
  }
  if (c.includes('staking') || c.includes('restak')) {
    return `start the unbonding on the last day and claim when the queue clears; the unbonding wait is part of this plan's true length, so count it before you call the record finished`;
  }
  if (c.includes('curator') || c.includes('allocator')) {
    return `redeem the vault shares back to USDC in the wallet`;
  }
  if (c.includes('derivative') || c.includes('perpetual')) {
    return `close both legs of the hedge in the same session — never leave one leg standing — then withdraw the margin`;
  }
  if (c.includes('rwa')) {
    return `redeem the asset, or let it mature if redemption is closed, and confirm the final distribution landed before closing the log`;
  }
  if (c.includes('basis')) {
    return `close the basis position in one visit and withdraw the margin once the last funding payment has settled`;
  }
  if (c.includes('prediction')) {
    return `let every open market settle, claim each payout, then withdraw the balance`;
  }
  if (c === 'chain') {
    return `swap what remains back to a major asset and bridge it out, or leave a small native balance behind if you expect to return`;
  }
  if (c.includes('liquidity')) {
    return `withdraw from the managed vault back to both assets, then swap them back to USDC in the same visit`;
  }
  if (c.includes('yield')) {
    return `redeem the vault shares back to USDC in the wallet`;
  }
  if (c.includes('insurance')) {
    return `let the cover run to its term — cover is not refunded early — and note the expiry in the log as the plan's end`;
  }
  if (c.includes('farm')) {
    return `unstake the receipt token, harvest the last rewards, then withdraw the deposit`;
  }
  return `withdraw the position back to the wallet and swap any receipt token back to USDC`;
}

/**
 * One protocol's farm plan: seven steps, each a single string carrying the action, its cost
 * and its time, every figure drawn from the protocol's own record (category, chains, TVL,
 * age). Each step opens with its cadence — [Once], [Weekly] or [Hold] — so the plan reads as
 * a schedule and not a paragraph: set up once, open once, follow up and check weekly, hold,
 * and close once with the category's own unwind. The plan never promises an airdrop: it buys
 * a genuine usage record, which is the only thing a reader can actually control.
 */
export function farmPlan(p: SnapshotProtocol, age: number | null): string[] {
  const chain = planChain(p);
  const second = secondChain(p, chain);
  const gas = gasFor(chain);
  const capital = capitalFor(p, chain);
  const hold = holdDaysFor(age);
  const { core, follow, check, log } = actionsFor(p, capital, chain, second);
  const exit = exitFor(p, chain);
  // The plan's whole cash cost, from the same chain arithmetic the steps quote: funding,
  // opening and unwinding at one transaction each, the weekly follow-up at half a
  // transaction a week (the gasFor weekly figures are the one-transaction figures halved,
  // rounded), and the second-chain repeat where the plan makes one.
  const weeks = Math.ceil(hold / 7);
  const g = gasCost(chain);
  const totalFees = Math.round(3 * g + (g / 2) * weeks + (second === null ? 0 : gasCost(second)));
  // Step 1's caution scales with the position and the protocol, not with one template: a
  // mainnet-sized position earns treasury-grade custody advice, a mid-size protocol earns an
  // address check, a small one earns a test deposit first. (An earlier version keyed custody
  // to the protocol's TVL alone and so prescribed a multisig for a $150 position — the
  // caution now follows the money the reader actually puts in.)
  const setupNote =
    capital >= 500
      ? `The position is $${capital}, so treat the wallet as treasury-grade: fund it from a hardware wallet or a multisig if you have one, not from a hot key on a laptop.`
      : p.tvl_usd >= 50_000_000
        ? `Before funding, verify the app address and the deposit contract against ${p.name}'s own documentation — a protocol of this size is worth two minutes of paranoia.`
        : `${p.name} is small, so verify the deployment is the real one (contract address checked against its own docs) and send a $10 test deposit before the full amount.`;
  const steps: string[] = [
    `[Once] Set up a fresh wallet for ${p.name} alone and fund it from your main wallet, leaving about $5 of ${gas.native} in it for fees. ${setupNote} Enter only through ${p.name}'s own app on ${chain} and confirm the wallet connects before funds move. Cost: ${gas.one} to fund it. Time: 10 minutes, once; keep the seed phrase offline on paper.`,
    `[Once] ${core}. Cost: $${capital} of capital plus ${gas.one}. Time: 15 minutes to set up, then the position runs itself.`,
    `[Weekly] ${follow}. Cost: ${gas.weekly} while you keep it up. Time: 10 minutes a week for the full ${hold} days of the plan.`,
    second === null
      ? `[Hold] Hold the position open for at least ${hold} days without withdrawing, so the activity appears in more than one weekly snapshot. Cost: the $${capital} stays committed for ${hold} days. Time: ${hold} days, checked weekly.`
      : `[Hold] Hold the position for at least ${hold} days and repeat the core action once on ${second}, where ${p.name} is also live. Cost: the $${capital} stays committed, plus ${gasFor(second).one} on ${second}. Time: ${hold} days, checked weekly.`,
    `[Weekly] Open ${p.name}'s own site from a bookmark you typed yourself — never from a search ad or airdrop post — and ${check}. If ${p.name} runs a points or quest programme, its own site is the only place that links it: do the quests that repeat actions already in this plan, and never pay for extra activity to chase a tier. Cost: nothing to check, and never pay anyone to claim. Time: 5 minutes a week.`,
    `[Weekly] Keep a farm log for the ${p.name} wallet: the dates, the amounts, the transaction hashes and ${log} from every step above. Cost: nothing but the log itself. Time: 5 minutes a week, and the log is what lets you repeat, prove or unwind the position later.`,
    `[Once] Close the plan on day ${hold}: ${exit}. Cost: ${gas.one} to unwind. All-in, the plan's fees come to about $${totalFees} on ${chain}; the $${capital} is committed, not spent, and returns at this step if the position is whole. Time: 15 minutes, once. Keep the farm log after closing — it is the proof of the record the plan bought.`,
  ];
  return steps.map((s) => (s.trim().length < 20 ? `${s} Keep the position open and check the protocol's own page weekly.` : s));
}

// ------------------------------------------------------------------ the dashboard's data

/** A live-token protocol, carried apart: the market's own value, not a model's claim. */
export interface LiveRow {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  mcap_usd: number;
  change_7d: number | null;
  mcap_tvl: number;
}

/** One board row as the dashboard renders it: the board row plus its farm plan. */
export interface RadarRow extends BoardRow {
  farm_steps: string[];
}

/** Everything data.js hands the page: board, live set, calibration and the model's statement. */
export interface RadarData {
  as_of: string;
  source: string;
  floor_usd: number;
  model_version: string;
  constants: typeof MODEL;
  watchlist_size: number;
  board_size: number;
  live_size: number;
  calibration: {
    global_multiple: number;
    global_samples: number;
    table: CategoryMultiple[];
    samples: Record<string, PeerSample[]>;
  };
  rows: RadarRow[];
  live: LiveRow[];
}

/** The live set: tokenised protocols by market cap, each with the ratio the calibration reads. */
export function liveRows(snapshot: Snapshot): LiveRow[] {
  return snapshot.protocols
    .filter((p) => !recordsNoToken(p) && p.mcap_usd !== null && p.mcap_usd > 0)
    .sort((a, b) => b.mcap_usd! - a.mcap_usd! || b.tvl_usd - a.tvl_usd || (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0))
    .slice(0, MODEL.live_rows)
    .map((p) => ({
      slug: p.slug,
      name: p.name,
      category: p.category,
      chains: p.chains,
      tvl_usd: p.tvl_usd,
      mcap_usd: p.mcap_usd!,
      change_7d: p.change_7d,
      mcap_tvl: p.tvl_usd > 0 ? roundTo(p.mcap_usd! / p.tvl_usd, 3) : 0,
    }));
}

/** Build everything: the ranked board for board.json and the dataset for the dashboard. */
export function buildRadar(snapshot: Snapshot): { board: BoardRow[]; radar: RadarData } {
  const cal = calibrate(snapshot.protocols);
  const board = buildBoard(snapshot, cal);
  const live = liveRows(snapshot);
  const radar: RadarData = {
    as_of: snapshot.as_of,
    source: snapshot.source,
    floor_usd: snapshot.floor_usd,
    model_version: MODEL_VERSION,
    constants: MODEL,
    watchlist_size: snapshot.watchlist.length,
    board_size: board.length,
    live_size: live.length,
    calibration: {
      global_multiple: cal.global_multiple,
      global_samples: cal.global_samples,
      table: cal.table,
      samples: Object.fromEntries(cal.samples),
    },
    rows: board,
    live,
  };
  return { board, radar };
}

/** The dashboard's whole dataset as one script: no fetch, no network, the page reads it in place. */
export function dataScript(radar: RadarData): string {
  return `window.RADAR=${JSON.stringify(radar)};\n`;
}
