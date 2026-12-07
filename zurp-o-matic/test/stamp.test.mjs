// The build stamp (build-stamp.mjs): what the engine says of a build, which a site calls at its
// build — the engine's name and the address of its page, the day of the build in UTC, the commit
// built in full and its short form. The commit is `GITHUB_SHA` when it has the form of one, else
// git's HEAD of the site, else null — never a value made up (test 1); its short form (test 2); the
// day in UTC whatever the local time zone, read once per process (test 3); data only, from node:
// alone — a copy of the module with no package beside it runs (test 4).
//
// The environment, git and the clock are injected: nothing here reads the repository the suite runs
// in, nor the time it runs at.
//
// Run with `node --test zurp-o-matic/test/*.test.mjs` from the site's root; it needs no package.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { COMMIT, ENGINE_PAGE, ENGINE_SLUG, SHORT, buildDate, buildStamp, builtCommit, gitHead, shortRev } from '../build-stamp.mjs';

/** The engine's folder. The suite's support.mjs is not imported: like the module, this test needs no package. */
const ENGINE = resolve(dirname(fileURLToPath(import.meta.url)), '..');
/** A text of code without its comments (as support.mjs reads it). */
const withoutComments = (text) => text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/.*$/gm, '$1');

const SHA1 = '0123456789abcdef0123456789abcdef01234567';
const SHA256 = 'fedcba9876543210fedcba9876543210fedcba9876543210fedcba9876543210';
const OTHER = '89abcdef0123456789abcdef0123456789abcdef';

/** A reading of git that writes `output` (or throws it, an Error), each call kept in `calls`. */
function fakeGit(output) {
  const calls = [];
  const git = (root) => {
    calls.push(root);
    if (output instanceof Error) throw output;
    return output;
  };
  return { git, calls };
}

// 1 -------------------------------------------------------------------------------------------------
test('1. the commit built: GITHUB_SHA when it is a commit in full (40 or 64 hexadecimal characters, in lower case), git not read; else the HEAD git reads in the site\'s root; else null — git absent, failing or writing anything but a commit in full; a short value is never a commit', () => {
  // GITHUB_SHA valid: it wins, git is not read.
  for (const [sha, expected] of [[SHA1, SHA1], [SHA256, SHA256], [SHA1.toUpperCase(), SHA1], [` ${SHA1}\n`, SHA1]]) {
    const { git, calls } = fakeGit(`${OTHER}\n`);
    assert.equal(builtCommit({ env: { GITHUB_SHA: sha }, root: '/site', git }), expected, JSON.stringify(sha));
    assert.deepEqual(calls, [], `${JSON.stringify(sha)}: git not read`);
  }

  // GITHUB_SHA absent or not a commit in full: git is read, in the site's root, its output trimmed and in lower case.
  for (const env of [{}, { GITHUB_SHA: '' }, { GITHUB_SHA: SHA1.slice(0, SHORT) }, { GITHUB_SHA: 'main' }, { GITHUB_SHA: `${SHA1}0` }, { GITHUB_SHA: SHA1.slice(1) }, { GITHUB_SHA: SHA1.replace('a', 'g') }, { GITHUB_SHA: `${SHA1} ${OTHER}` }]) {
    const { git, calls } = fakeGit(`${OTHER.toUpperCase()}\n`);
    assert.equal(builtCommit({ env, root: '/site', git }), OTHER, JSON.stringify(env));
    assert.deepEqual(calls, ['/site'], `${JSON.stringify(env)}: git read once, in the site's root`);
  }
  assert.equal(builtCommit({ env: {}, root: '/site', git: () => SHA256 }), SHA256, 'a HEAD of 64 characters');

  // Nothing read: null, never a value made up.
  for (const [what, output] of [
    ['git absent or failing (no repository)', null],
    ['git throwing', new Error('spawn git ENOENT')],
    ['an empty output', ''],
    ['an error written', 'fatal: not a git repository'],
    ['a short commit', SHA1.slice(0, SHORT)],
    ['a short commit, of 12 characters', SHA1.slice(0, 12)],
    ['a name', 'HEAD'],
    ['not a text', 42],
  ]) assert.equal(builtCommit({ env: { GITHUB_SHA: SHA1.slice(0, SHORT) }, root: '/site', git: fakeGit(output).git }), null, what);

  // The reading of git the engine makes: `git rev-parse HEAD` in the root — on a repository made for
  // the occasion, its HEAD a branch that names a commit.
  const repo = mkdtempSync(join(tmpdir(), 'stamp-repo-'));
  mkdirSync(join(repo, '.git', 'refs', 'heads'), { recursive: true });
  mkdirSync(join(repo, '.git', 'objects'));
  writeFileSync(join(repo, '.git', 'HEAD'), 'ref: refs/heads/main\n');
  writeFileSync(join(repo, '.git', 'refs', 'heads', 'main'), `${SHA1}\n`);
  assert.equal(gitHead(repo).trim(), SHA1, 'git rev-parse HEAD, in the root given');
  assert.equal(builtCommit({ env: {}, root: repo }), SHA1, 'by default, the git of the engine');
  rmSync(repo, { recursive: true, force: true });

  assert.ok(COMMIT.test(SHA1) && COMMIT.test(SHA256) && !COMMIT.test(SHA1.toUpperCase()) && !COMMIT.test(SHA1.slice(0, SHORT)), 'COMMIT: in full, in lower case');
});

// 2 -------------------------------------------------------------------------------------------------
test('2. the short form of a commit: its first 7 characters; null without a commit', () => {
  assert.equal(SHORT, 7);
  assert.equal(shortRev(SHA1), '0123456');
  assert.equal(shortRev(SHA256), 'fedcba9');
  assert.equal(shortRev(null), null);
  assert.equal(shortRev(builtCommit({ env: {}, root: '/site', git: () => null })), null, 'no commit, no short form');
});

// 3 -------------------------------------------------------------------------------------------------
test('3. the day of the build is the UTC one, YYYY-MM-DD, whatever the local time zone, near midnight too; the stamp is read once per process — the clock read once, every later call (and another instance of the module) given the same frozen object —, with the engine\'s name and the address of its page (https, ending with /)', async () => {
  const zone = process.env.TZ;
  try {
    for (const [tz, instant, day] of [
      ['Pacific/Kiritimati', '2026-12-07T23:59:59.999Z', '2026-12-07'], // UTC+14: already the 8th there
      ['Pacific/Pago_Pago', '2026-12-08T00:00:00.000Z', '2026-12-08'], // UTC-11: still the 7th there
      ['UTC', '2026-12-31T23:59:59.999Z', '2026-12-31'],
      ['UTC', '2027-01-01T00:00:00.000Z', '2027-01-01'],
    ]) {
      process.env.TZ = tz;
      const now = new Date(instant);
      if (tz !== 'UTC') assert.notEqual(now.getDate(), now.getUTCDate(), `${tz}: the local day of ${instant} is another one`);
      assert.equal(buildDate(now), day, `${instant} in ${tz}`);
    }
    assert.match(buildDate(), /^\d{4}-\d{2}-\d{2}$/, 'by default, now');

    // Read once: at the first call, a minute before midnight UTC, in a zone already past it.
    process.env.TZ = 'Pacific/Kiritimati';
    let reads = 0;
    const first = buildStamp({ env: { GITHUB_SHA: SHA1 }, root: '/site', git: () => OTHER, now: () => (reads++, new Date('2026-12-07T23:59:00.000Z')) });
    assert.deepEqual({ ...first }, { engine: 'zurp-o-matic', page: ENGINE_PAGE, date: '2026-12-07', commit: SHA1, rev: '0123456' });
    assert.ok(Object.isFrozen(first), 'frozen: no page changes it for the others');
    // A call after midnight, with another environment: the same object, nothing read again.
    const later = buildStamp({ env: { GITHUB_SHA: OTHER }, root: '/other', git: () => SHA256, now: () => (reads++, new Date('2026-12-08T00:01:00.000Z')) });
    assert.equal(later, first);
    assert.equal(buildStamp(), first);
    assert.equal(reads, 1, 'the clock read once');
    // Another instance of the module in the same process (a site's configuration and its pages, bundled apart): the same stamp.
    const again = await import(`${pathToFileURL(join(ENGINE, 'build-stamp.mjs')).href}?another-instance`);
    assert.notEqual(again.buildStamp, buildStamp, 'another instance of the module');
    assert.equal(again.buildStamp({ now: () => new Date('2030-01-01T00:00:00Z') }), first);
  } finally {
    if (zone === undefined) delete process.env.TZ;
    else process.env.TZ = zone;
  }

  assert.equal(ENGINE_SLUG, 'zurp-o-matic');
  const page = new URL(ENGINE_PAGE);
  assert.equal(page.protocol, 'https:', ENGINE_PAGE);
  assert.ok(ENGINE_PAGE.endsWith('/'), `${ENGINE_PAGE} ends with /`);
  assert.equal(page.href, ENGINE_PAGE, 'written as a URL reads it');
});

// 4 -------------------------------------------------------------------------------------------------
test('4. data only, from node: alone: the module imports node: modules and nothing else, writes no HTML, no style, no text shown — a copy of it alone in a folder, no package beside it, runs', async () => {
  const file = join(ENGINE, 'build-stamp.mjs');
  const code = withoutComments(readFileSync(file, 'utf8'));
  const imports = [...code.matchAll(/(?:^|[\s;}])(?:import|export)\s+(?:[^'"`;]*?\s+from\s+)?['"]([^'"]+)['"]|\bimport\(\s*([^)]*)\)/g)].map((m) => m[1] ?? m[2]);
  assert.ok(imports.length >= 1, 'its imports are read');
  for (const spec of imports) assert.match(spec, /^node:/, `${spec}: not a module of node`);
  assert.doesNotMatch(code, /<\/?[a-z][\w-]*[\s>/]/i, 'no HTML');
  assert.doesNotMatch(code, /\b(?:style|class|css|stamped|filed)\b/i, 'no style, no text shown');

  const alone = mkdtempSync(join(tmpdir(), 'stamp-alone-'));
  copyFileSync(file, join(alone, 'build-stamp.mjs'));
  const copy = await import(pathToFileURL(join(alone, 'build-stamp.mjs')).href);
  assert.equal(copy.builtCommit({ env: { GITHUB_SHA: SHA1 }, root: alone, git: () => null }), SHA1, 'the copy reads the commit');
  assert.equal(copy.buildDate(new Date('2026-12-07T12:00:00Z')), '2026-12-07', 'the copy reads the day');
  assert.equal(copy.ENGINE_PAGE, ENGINE_PAGE);
  rmSync(alone, { recursive: true, force: true });

  // What the stamp holds: data — a text or null —, nothing else.
  for (const [key, v] of Object.entries(buildStamp({ env: {}, root: '/site', git: () => null }))) assert.ok(v === null || typeof v === 'string', `${key}: ${v}, a datum`);
});
