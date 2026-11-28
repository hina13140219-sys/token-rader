// Token launch radar — entry point (v0 skeleton, P0).
//
// Reads the sealed DefiLlama snapshot, scores every pre-token protocol with the model in
// lib/model.ts, writes the ranked board and the dashboard's data file, copies dashboard/ and
// screenshots/ into the output directory, and finishes with dossier.json from the vendored
// make.fun library. The full pipeline lands in the next revision; this skeleton fixes the
// program's shape: arguments in, snapshot parsed, outputs out, nothing else.

import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseSnapshot } from './lib/model.ts';

/** --name <value> or --name=<value> out of argv, else the fallback. */
function readArg(name: string, fallback: string): string {
  const at = process.argv.indexOf(`--${name}`);
  if (at >= 0 && at + 1 < process.argv.length) return process.argv[at + 1]!;
  const eq = process.argv.find((a) => a.startsWith(`--${name}=`));
  return eq === undefined ? fallback : eq.slice(name.length + 3);
}

const inputArg = readArg('input', '/input');
const inputFile = inputArg.endsWith('.json') ? inputArg : join(inputArg, 'snapshot.json');
if (!existsSync(inputFile)) {
  process.stderr.write(`radar: no snapshot at ${inputFile} (pass --input <file|dir>)\n`);
  process.exit(2);
}

const snapshot = parseSnapshot(readFileSync(inputFile, 'utf8'));
process.stdout.write(
  `radar v0: ${snapshot.protocols.length} protocols, ${snapshot.watchlist.length} watchlist slugs, as of ${snapshot.as_of}\n`,
);
