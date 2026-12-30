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

/**
 * Where to connect, when nobody says.
 *
 * DB_URL still wins. But a fresh terminal has neither the address nor the
 * password, and asking for both is how a one-command job becomes a
 * three-command job that fails on whichever one you forget. None of this is
 * secret -- the project ref is in docs/admin/config.js and the region is on
 * the project's own settings page -- so the only thing that ever has to be
 * typed is the password.
 *
 * The SESSION pooler, port 5432, deliberately. The direct host
 * (db.<ref>.supabase.co) is IPv6-only now and will not resolve on most home
 * connections; the TRANSACTION pooler on 6543 does not handle long
 * multi-statement scripts, which is exactly what this runs.
 */
const PROJECT_REF = 'mmhpfiabbpzaizkjozjq';
const POOLER_HOST = 'aws-0-us-east-2.pooler.supabase.com';
const DEFAULT_URL =
  `postgresql://postgres.${PROJECT_REF}@${POOLER_HOST}:5432/postgres`;

const url = process.env.DB_URL || (process.env.DB_PASSWORD ? DEFAULT_URL : '');
const file = process.argv[2];

if (!url || !file) {
  console.error('  DB_PASSWORD=... node scripts/run-sql.mjs <file.sql>');
  console.error('  (or set DB_URL to connect somewhere else)');
  process.exit(1);
}

const sql = readFileSync(file, 'utf8');
console.log(`  ${file}: ${sql.split('\n').length} lines`);

// Supabase requires TLS, and its pooler presents a certificate this does not
// need to verify: the host is already trusted, and refusing to connect over
// a certificate detail would be the wrong trade here.
// The password can be supplied separately, and when it is, it wins.
//
// A generated password routinely contains @ # / ? or %, and every one of
// those means something inside a URL. Embedded in a connection string they
// have to be percent-encoded, which is a step nobody should have to know
// about and which fails silently: the string still parses, it just carries
// the wrong password, and the server answers "password authentication
// failed" as though you typed it wrong.
//
// Passed as its own value there is nothing to encode and nothing to get
// wrong, whatever is in it.
const cfg = { ssl: process.env.NO_SSL ? false : { rejectUnauthorized: false } };
if (process.env.DB_PASSWORD) {
  const u = new URL(url);
  cfg.host = u.hostname;
  cfg.port = Number(u.port || 5432);
  cfg.user = decodeURIComponent(u.username);
  cfg.database = u.pathname.replace(/^\//, '') || 'postgres';
  cfg.password = process.env.DB_PASSWORD;
} else {
  cfg.connectionString = url;
}

const client = new pg.Client(cfg);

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
