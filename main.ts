// Token launch radar — the entry point.
//
//   node main.ts [--input <snapshot.json|directory>] [--output <directory>]
//
// Reads the sealed DefiLlama snapshot (in the grader: /input/snapshot.json; outside it, --input
// or MAKEFUN_INPUT_DIR), scores every rankable pre-token protocol with the model in lib/model.ts,
// writes the ranked board to board.json and the dashboard's dataset to data.js, copies this
// repository's dashboard/ and screenshots/ beside them, and writes dossier.json last, with the
// vendored make.fun library, because the scorer rebuilds the dossier from the same output and
// compares it byte for byte. Outside the grader, MAKEFUN_OUTPUT_DIR stands in for /output.
//
// The program is a pure function of the snapshot and the repository's own files: no clock, no
// randomness, no network, and every ordering it emits is a total order, so two runs of it write
// the same bytes.

import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { boardIssue, buildRadar, dataScript, parseSnapshot, SnapshotError } from './lib/model.ts';
import { buildDossier } from './vendor/makefun-board.ts';

const here = fileURLToPath(new URL('.', import.meta.url));

/** The gate's caps, mirrored so the program refuses early rather than at grading time. */
const TEXT_MAX_BYTES = 65_536;
const SCREENSHOT_CAPS = { max: 4, max_bytes: 524_288 };
const DASHBOARD_CAPS = { max_files: 400, max_bytes: 4_194_304 };
const PLAIN_NAME = /^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/;

const USAGE = 'usage: node main.ts [--input <snapshot.json|directory>] [--output <directory>]';

/**
 * Reject unknown flags, missing flag values and bare positional arguments
 * before doing any work: a typo'd flag used to be silently ignored (e.g.
 * `--inpt` fell back to the default /input, and a trailing `--output`
 * silently wrote to the default /output), and a bare path such as
 * `node main.ts snapshot.json` was silently ignored too, so a misspelled
 * invocation failed — or worse, succeeded — somewhere else entirely.
 * A repeated `--input`/`--output` used to be silently first-wins, so a
 * typo'd second flag (e.g. a bogus path) was ignored and the run
 * succeeded on the first value: that is rejected now, too.
 * A lone `-` is still skipped: it carries no meaning here.
 */
const seenOptions = new Set<string>();
for (let i = 2; i < process.argv.length; i++) {
  const arg = process.argv[i]!;
  if (arg === '--help' || arg === '-h') {
    process.stdout.write(`${USAGE}\n`);
    process.exit(0);
  }
  if (arg === '-') continue;
  if (!arg.startsWith('-')) {
    process.stderr.write(`radar: unexpected argument: ${arg}\n${USAGE}\n`);
    process.exit(2);
  }
  if (arg !== '--input' && arg !== '--output' && !arg.startsWith('--input=') && !arg.startsWith('--output=')) {
    process.stderr.write(`radar: unknown option: ${arg}\n${USAGE}\n`);
    process.exit(2);
  }
  const name = arg.startsWith('--input') ? 'input' : 'output';
  if (seenOptions.has(name)) {
    process.stderr.write(`radar: duplicate option: --${name}\n${USAGE}\n`);
    process.exit(2);
  }
  seenOptions.add(name);
  if (arg.includes('=')) {
    if (arg.slice(arg.indexOf('=') + 1) === '') {
      process.stderr.write(`radar: --${name} needs a value\n${USAGE}\n`);
      process.exit(2);
    }
  } else {
    const value = process.argv[i + 1];
    if (value === undefined || value.startsWith('-')) {
      process.stderr.write(`radar: --${name} needs a value\n${USAGE}\n`);
      process.exit(2);
    }
    i++;
  }
}

/** --name <value> or --name=<value> out of argv, else the fallback. */
function readArg(name: string, fallback: string): string {
  const at = process.argv.indexOf(`--${name}`);
  if (at >= 0 && at + 1 < process.argv.length) return process.argv[at + 1]!;
  const eq = process.argv.find((a) => a.startsWith(`--${name}=`));
  return eq === undefined ? fallback : eq.slice(name.length + 3);
}

const inputArg = readArg('input', process.env.MAKEFUN_INPUT_DIR ?? '/input');
const inputFile = inputArg.endsWith('.json') ? inputArg : join(inputArg, 'snapshot.json');
if (!existsSync(inputFile)) {
  process.stderr.write(`radar: no snapshot at ${inputFile}: pass --input <snapshot.json|directory> or mount the sealed input\n`);
  process.exit(2);
}
const out = readArg('output', process.env.MAKEFUN_OUTPUT_DIR ?? '/output');

let snapshotText;
try {
  snapshotText = readFileSync(inputFile, 'utf8');
} catch (e) {
  // A path that exists but is not a readable file (e.g. a directory named
  // snapshot.json) used to crash with a raw stack trace: the read sat
  // outside the try below, which only catches SnapshotError.
  process.stderr.write(`radar: cannot read snapshot at ${inputFile}: ${e instanceof Error ? e.message : String(e)}\n`);
  process.exit(2);
}
let snapshot;
let board;
let radar;
try {
  snapshot = parseSnapshot(snapshotText);
  ({ board, radar } = buildRadar(snapshot));
} catch (e) {
  if (e instanceof SnapshotError) {
    process.stderr.write(`radar: bad snapshot: ${e.message}\n`);
    process.exit(2);
  }
  throw e;
}
const issue = boardIssue(board, snapshot);
if (issue !== null) {
  process.stderr.write(`radar: the model wrote a board the gate refuses: ${issue}\n`);
  process.exit(1);
}

try {
  mkdirSync(out, { recursive: true });
} catch (e) {
  process.stderr.write(`radar: cannot create output directory ${out}: ${e instanceof Error ? e.message : String(e)}\n`);
  process.exit(1);
}
/**
 * The whole write phase runs under one handler: the mkdir above already
 * has its own, but a board.json that is a directory, a dashboard that is
 * a regular file, or a read-only tree used to crash with a raw uncaught
 * stack trace from writeFileSync / copyTree / the dossier write. The
 * screenshot-count gate keeps its own message; every other I/O failure
 * here is one clean line, exit 1.
 */
let pageFiles: string[] = [];
let shots: string[] = [];
try {
  writeFileSync(join(out, 'board.json'), `${JSON.stringify({ rows: board })}\n`);
  writeFileSync(join(out, 'data.js'), dataScript(radar));
  pageFiles = copyTree(join(here, 'dashboard'), join(out, 'dashboard'));
  shots = copyTree(join(here, 'screenshots'), join(out, 'screenshots'));
  if (shots.length < 3 || shots.length > SCREENSHOT_CAPS.max) {
    process.stderr.write(`radar: screenshots/ holds ${shots.length} files: hand in 3 or 4, the board, a detail view and the model view\n`);
    process.exit(1);
  }
  for (const name of shots) {
    if (!PLAIN_NAME.test(name)) {
      process.stderr.write(`radar: screenshots/${name}: a name is letters, digits and . _ -, 1 to 128 characters\n`);
      process.exit(1);
    }
  }

  // The dossier is written last, from the finished output, exactly as the scorer rebuilds it.
  writeFileSync(
    join(out, 'dossier.json'),
    buildDossier(out, { text_max_bytes: TEXT_MAX_BYTES, screenshots: SCREENSHOT_CAPS, dashboard: DASHBOARD_CAPS }),
  );
} catch (e) {
  process.stderr.write(`radar: cannot write output in ${out}: ${e instanceof Error ? e.message : String(e)}\n`);
  process.exit(1);
}

/**
 * Copy a directory tree's regular files into the output, in name order, skipping dot-names.
 * The dashboard is flat today; the walk is recursive so a nested asset never silently vanishes.
 */
function copyTree(from: string, to: string): string[] {
  if (!existsSync(from)) return [];
  mkdirSync(to, { recursive: true });
  const copied: string[] = [];
  const walk = (src: string, dst: string, prefix: string): void => {
    for (const name of readdirSync(src).sort()) {
      if (name.startsWith('.')) continue;
      const path = join(src, name);
      if (statSync(path).isDirectory()) {
        walk(path, join(dst, name), `${prefix}${name}/`);
      } else if (statSync(path).isFile()) {
        copyFileSync(path, join(dst, name));
        copied.push(`${prefix}${name}`);
      }
    }
  };
  walk(from, to, '');
  return copied;
}

process.stdout.write(
  `radar: ${snapshot.protocols.length} protocols, ${snapshot.watchlist.length} on the watchlist, ${board.length} rows ranked, ${radar.live_size} live set aside\n` +
    `radar: wrote board.json (${board.length} rows), data.js, dashboard/ (${pageFiles.length} files), screenshots/ (${shots.length} images) and dossier.json in ${out}\n`,
);
