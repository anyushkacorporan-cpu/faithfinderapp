#!/usr/bin/env node
/**
 * Copy _shared into each function that imports it.
 *
 * Supabase deploys a function by uploading its folder, so a module in
 * _shared/ has to exist beside the index.ts that imports it. The copy under
 * event-notify/ was made by hand and had already drifted from its source by
 * the time anybody noticed -- it was missing an export added to _shared,
 * which is the kind of difference that deploys cleanly and then fails at
 * runtime, in the one place nobody is watching.
 *
 *   node scripts/sync-shared.mjs          copy
 *   node scripts/sync-shared.mjs --check  fail if any copy is out of date
 *
 * --check is what the test suite runs, so a change to _shared that is not
 * copied over is a failing test rather than a broken deploy.
 */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = new URL('..', import.meta.url).pathname;
const SHARED = join(ROOT, 'supabase/functions/_shared');

/** Which function needs which shared module. */
export const COPIES = [
  ['event-notify', 'eventEmail.ts'],
  ['account-notify', 'eventEmail.ts'],   // accountEmail imports its palette
  ['account-notify', 'accountEmail.ts'],
];

export function check() {
  const stale = [];
  for (const [fn, file] of COPIES) {
    const src = join(SHARED, file);
    const dst = join(ROOT, 'supabase/functions', fn, file);
    if (!existsSync(dst)) { stale.push(`${fn}/${file} (missing)`); continue; }
    if (readFileSync(src, 'utf8') !== readFileSync(dst, 'utf8')) {
      stale.push(`${fn}/${file} (differs)`);
    }
  }
  return stale;
}

if (process.argv[1] && process.argv[1].endsWith('sync-shared.mjs')) {
  if (process.argv.includes('--check')) {
    const stale = check();
    if (stale.length) {
      console.error('  Out of date with _shared:');
      for (const s of stale) console.error('    ' + s);
      console.error('  Run: node scripts/sync-shared.mjs');
      process.exit(1);
    }
    console.log('  Every function copy matches _shared.');
  } else {
    for (const [fn, file] of COPIES) {
      writeFileSync(join(ROOT, 'supabase/functions', fn, file),
                    readFileSync(join(SHARED, file), 'utf8'));
      console.log('  ' + fn + '/' + file);
    }
  }
}
