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

/**
 * Remove `comment on ... ;` statements.
 *
 * They are documentation stored in the database and nothing reads them at
 * runtime. In a paste they are a liability: they are the only long prose
 * strings in the file, and between them they hold every remaining '--' and
 * ';' that is inside a string literal rather than outside one.
 *
 * That matters because the Supabase SQL editor pre-processes the script
 * before Postgres sees it, and it does not know that a '--' inside a string
 * is not a comment. Strip one and the string ends early; the words after it
 * become bare SQL, and Postgres answers about the first one it cannot place.
 * Which is how a sentence about the OSM import produced:
 * relation "the" does not exist.
 *
 * Skipping to the terminating ';' has to respect strings too -- two of these
 * statements contain a semicolon inside their text -- or this would stop in
 * the middle and leave worse wreckage than it cleared.
 */
function dropCommentOn(sql) {
  let out = '';
  let i = 0;
  const n = sql.length;
  while (i < n) {
    if (/^comment\s+on\b/i.test(sql.slice(i, i + 12))
        && (i === 0 || /[\s;]/.test(sql[i - 1]))) {
      let j = i;
      while (j < n) {
        if (sql[j] === "'") {
          j++;
          while (j < n) {
            if (sql[j] === "'" && sql[j + 1] === "'") { j += 2; continue; }
            if (sql[j] === "'") { j++; break; }
            j++;
          }
          continue;
        }
        if (sql[j] === ';') { j++; break; }
        j++;
      }
      i = j;
      continue;
    }
    out += sql[i++];
  }
  return out;
}

function stripComments(sql) {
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

    // Dollar quoting: $$ ... $$ or $tag$ ... $tag$.
    //
    // The body is recursed into rather than copied whole. It used to be
    // copied, on the reasoning that a function body is untouchable -- and
    // that left the comments inside function bodies in place, which is
    // where this bit me: a comment I added INSIDE a body, explaining this
    // very problem, contained a quoted '--' and a semicolon, and broke the
    // file it was meant to fix.
    //
    // Recursing is safe because the same string-aware logic applies at
    // every depth: a '--' inside a string stays, a '--' outside one goes.
    // The quotes that open and close the body are kept verbatim.
    const dollar = /^\$[A-Za-z_][A-Za-z0-9_]*\$|^\$\$/.exec(sql.slice(i));
    if (dollar) {
      const tag = dollar[0];
      const end = sql.indexOf(tag, i + tag.length);
      if (end === -1) { out += sql.slice(i); i = n; continue; }
      const body = sql.slice(i + tag.length, end);
      out += tag + stripComments(body) + tag;
      i = end + tag.length;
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

  return out;
}

export function strip(sql) {
  const out = stripComments(dropCommentOn(sql));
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
