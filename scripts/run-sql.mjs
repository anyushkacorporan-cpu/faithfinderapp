#!/usr/bin/env node
/**
 * Run a .sql file against the database directly, with no editor involved.
 *
 * The Supabase SQL editor pre-processes a script before Postgres sees it,
 * and after four attempts I could not get a 1,000-line file through it. This
 * hands the file to Postgres exactly as written -- the same thing psql does,
 * which is where every one of these migrations was tested.
 *
 *   npm install pg --no-save
 *   DB_URL='postgresql://...' node scripts/run-sql.mjs supabase/APPLY_ALL.sql
 *
 * The connection string comes from the Supabase dashboard:
 *   Project Settings -> Database -> Connection string -> URI
 * It contains your database password, so it goes in the terminal and nowhere
 * else -- not into a file, not into a chat, not committed.
 */
import { readFileSync } from 'node:fs';
import pg from 'pg';

const url = process.env.DB_URL;
const file = process.argv[2];

if (!url || !file) {
  console.error('  DB_URL=... node scripts/run-sql.mjs <file.sql>');
  process.exit(1);
}

const sql = readFileSync(file, 'utf8');
console.log(`  ${file}: ${sql.split('\n').length} lines`);

// Supabase requires TLS, and its pooler presents a certificate this does not
// need to verify: the host is already trusted, and refusing to connect over
// a certificate detail would be the wrong trade here.
const client = new pg.Client({ connectionString: url, ssl: process.env.NO_SSL ? false : { rejectUnauthorized: false } });

try {
  await client.connect();
  console.log('  connected');
  // One call, so Postgres parses the whole file the way it was written.
  const res = await client.query(sql);
  const last = Array.isArray(res) ? res[res.length - 1] : res;
  if (last?.rows?.length) {
    console.log('');
    for (const r of last.rows) {
      const [a, b] = Object.values(r);
      console.log(`  ${String(a).padEnd(52)} ${b}`);
    }
  }
  console.log('\n  done');
} catch (e) {
  console.error('\n  FAILED:', e.message);
  if (e.position) {
    const upto = sql.slice(0, Number(e.position));
    console.error(`  at line ${upto.split('\n').length}:`);
    console.error('  ' + sql.split('\n')[upto.split('\n').length - 1]);
  }
  process.exitCode = 1;
} finally {
  await client.end().catch(() => {});
}
