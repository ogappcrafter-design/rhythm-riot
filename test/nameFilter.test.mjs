import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { transformSync } from 'esbuild';

// The filter is TypeScript with no imports: transpile it on the fly so this runs on any Node.
const __dirname = dirname(fileURLToPath(import.meta.url));
const src = readFileSync(join(__dirname, '..', 'src', 'online', 'nameFilter.ts'), 'utf8');
const out = join(mkdtempSync(join(tmpdir(), 'rr-names-')), 'nameFilter.mjs');
writeFileSync(out, transformSync(src, { loader: 'ts', format: 'esm' }).code);
const { isNameBlocked, displayName, nameSkeleton } = await import(pathToFileURL(out).href);

test('ordinary player names are allowed', () => {
  const ok = [
    'Kayla', 'Jax', 'DJ Riot', 'NeonQueen', 'xX_Beat_Xx', 'Cassie', 'Hancock', 'Scunthorpe',
    'Peacock', 'Titan', 'Stitch', 'Petite', 'Spicy', 'Grape Ape', 'Raccoon', 'Torpedo', 'Bob',
    'Connor', 'Skyscraper', 'Parsec', 'Marseille', 'Janus', 'Uranus', 'Bassist', 'Analog Kid',
    'Nigeria', 'Kirk', 'Mo', 'Ty', 'Dickens', 'Document', 'Cucumber', 'Accumulate', '808 Boom',
    'Lil Moon', 'Ash', 'Sexton', 'Essex',
  ];
  for (const name of ok) assert.equal(isNameBlocked(name), false, `"${name}" should be allowed`);
});

test('slurs and profanity are blocked, including look-alike spellings', () => {
  const bad = [
    'fuck', 'FUCK', 'fuuuuck', 'f.u.c.k', 'phuck you fuk', 'B!tch', 'b1tch', 'biiitch', 'sh1t',
    '$hit', 'a$$hole', 'ass', 'A S S', 'cunt', 'n1gga', 'nigger', 'f4ggot', 'fag', 'r3tard',
    'whore', 'slut', 'dick', 'pussy', 'porn star', 'rapist', 'pedo', 'hitler', 'kkk', 'tits',
    'kys', 'Sex', 'heil', 'jizz', 'dildo',
  ];
  for (const name of bad) assert.equal(isNameBlocked(name), true, `"${name}" should be blocked`);
});

test('accents and symbols are normalized before matching', () => {
  assert.equal(nameSkeleton('Fück!'), 'fucki');
  assert.equal(nameSkeleton('  D.J. 808 '), 'djbob');
  assert.equal(isNameBlocked('Fück'), true);
});

test('displayName hides blocked names and blanks behind a neutral label', () => {
  assert.equal(displayName('NeonQueen'), 'NeonQueen');
  assert.equal(displayName('  Jax '), 'Jax');
  assert.equal(displayName('b1tch'), 'Player');
  assert.equal(displayName(''), 'Player');
  assert.equal(displayName(undefined), 'Player');
  assert.equal(displayName(null), 'Player');
});
