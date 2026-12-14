#!/usr/bin/env node
/**
 * Strip comments and blank lines from a SQL file.
 *
 * APPLY_ALL.sql is mostly prose: 1,286 lines of which a few hundred are SQL.
 * That is right for a file kept in a repository and read by a person, and
 * wrong for a file pasted into the Supabase SQL editor, which does not parse
 * it the way Postgres does -- it splits the script on semicolons, and there
 * are semicolons inside comments and inside string literals. Splitting there
 * produces fragments that are half a sentence, and Postgres answers with
 * things like: relation "the" does not exist.
 *
 * Nothing is lost by stripping them. Every comment is still in the migration
 * file it came from, under supabase/, which is where anybody reading the
 * reasoning would look.
 *
 * It has to respect what it is reading: a '--' inside a string is not a
 * comment, and a dollar-quoted function body can contain anything at all.
 * Getting that wrong would cut the middle out of a function.
 */
import { readFileSync, writeFileSync } from 'node:fs';

export function strip(sql) {
  let out = '';
  let i = 0;
  const n = sql.length;
  while (i < n) {
    const two = sql.slice(i, i + 2);

    // A line comment, but only outside strings -- which is why this runs
    // inside the same loop that tracks them rather than as a regex pass.
    if (two === '--') {
      while (i < n && sql[i] !== '\n') i++;
      continue;
    }

    // Single-quoted string. '' inside it is an escaped quote, not an end.
    if (sql[i] === "'") {
      out += sql[i++];
      while (i < n) {
        if (sql[i] === "'" && sql[i + 1] === "'") { out += "''"; i += 2; continue; }
        if (sql[i] === "'") { out += sql[i++]; break; }
        out += sql[i++];
      }
      continue;
    }

    // Dollar quoting: $$ ... $$ or $tag$ ... $tag$. Everything between is
    // untouchable, including anything that looks like a comment.
    const dollar = /^\$[A-Za-z_][A-Za-z0-9_]*\$|^\$\$/.exec(sql.slice(i));
    if (dollar) {
      const tag = dollar[0];
      const end = sql.indexOf(tag, i + tag.length);
      const stop = end === -1 ? n : end + tag.length;
      out += sql.slice(i, stop);
      i = stop;
      continue;
    }

    // C-style block comment.
    if (two === '/*') {
      const end = sql.indexOf('*/', i + 2);
      i = end === -1 ? n : end + 2;
      continue;
    }

    out += sql[i++];
  }

  // Collapse the blank lines the comments left behind.
  return out.split('\n').map(l => l.replace(/[ \t]+$/, ''))
            .filter((l, k, a) => !(l === '' && a[k - 1] === ''))
            .join('\n').replace(/\n{3,}/g, '\n\n').trim() + '\n';
}

if (process.argv[1] && process.argv[1].endsWith('strip-sql-comments.mjs')) {
  const [, , inFile, outFile] = process.argv;
  const stripped = strip(readFileSync(inFile, 'utf8'));
  writeFileSync(outFile, stripped);
  console.log(`  ${outFile}: ${stripped.split('\n').length} lines`);
}
