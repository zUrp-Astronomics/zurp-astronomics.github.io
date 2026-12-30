// The integrity check of the engine's folder (integrity.mjs): on a copy of the folder in a
// temporary root, its manifest written there first, the check passes the intact copy and refuses a
// byte changed, a file added, a file removed — naming the file, its change, and the repair. A site's
// repository holding the copy, cloned by git with `core.autocrlf=true`, gives back its bytes.
//
// The folder as delivered is never compared here, nor its manifest read: the copy's manifest is
// written by the regeneration command before any case, so these tests hold whatever the delivered
// manifest says. Comparing the delivered folder is a step of the CI and of the deployment, out of
// this suite.
//
// Run with `node --test zurp-o-matic/test/*.test.mjs` from the site's root (support.mjs).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, readFileSync, rmSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { spawnSync } from 'node:child_process';

import { MANIFEST, entriesOf, readManifest } from '../integrity.mjs';
import { ENGINE, put } from './support.mjs';

/** A command of the integrity check of the engine copied under `root`, run out of any site. */
const run = (root, ...args) => spawnSync(process.execPath, [join(root, basename(ENGINE), 'integrity.mjs'), ...args], { encoding: 'utf8', cwd: tmpdir() });

/**
 * A copy of the engine's folder in a temporary root, its manifest written by the regeneration
 * command — a manifest that matches nothing written there first, in place of the delivered one.
 */
function copy() {
  const root = mkdtempSync(join(tmpdir(), 'engine-integrity-'));
  const dir = join(root, basename(ENGINE));
  cpSync(ENGINE, dir, { recursive: true });
  writeFileSync(join(dir, MANIFEST), `${'0'.repeat(64)}  nothing.mjs\n`);
  const written = run(root, '--write');
  assert.equal(written.status, 0, written.stdout + written.stderr);
  return { root, dir };
}

/** The lines of a refusal that name the repair: the folder replaced whole, and the line endings. */
function assertRepair(out, name) {
  assert.match(out, new RegExp(`Repair: replace the folder ${name}/ whole by the folder of the version of the engine you installed`));
  assert.match(out, /^Line endings: .*\/\.gitattributes keeps git from rewriting them, whatever core\.autocrlf says\./m);
}

test('1. the manifest written names every file of the engine\'s folder but itself — its suite, its data set and a hidden file included —, each with the SHA-256 of its bytes', () => {
  const { root, dir } = copy();
  const manifest = readManifest(readFileSync(join(dir, MANIFEST), 'utf8'));
  const files = entriesOf(dir);
  assert.ok(files.length > 50 && files.every((f) => f.file), `${files.length} files of the engine`);
  assert.deepEqual([...manifest.keys()].sort(), files.map((f) => f.path).sort());
  assert.ok(!manifest.has(MANIFEST), 'the manifest does not name itself');
  for (const path of ['config.mjs', 'integrity.mjs', 'test/integrity.test.mjs', 'test/support.mjs']) assert.ok(manifest.has(path), path);
  assert.ok([...manifest.keys()].some((p) => p.split('/').some((part) => part.startsWith('.'))), 'a hidden file of the data set');
  rmSync(root, { recursive: true, force: true });
});

test('2. the check passes the intact copy, exit 0 — whatever the manifest it replaced', () => {
  const { root } = copy();
  const ok = run(root);
  assert.equal(ok.status, 0, ok.stdout + ok.stderr);
  assert.match(ok.stdout, new RegExp(`^engine integrity: OK — every file of ${basename(ENGINE)}/`));
  rmSync(root, { recursive: true, force: true });
});

test('3. the check refuses a byte changed, a file added, a file removed — exit 1, the file and its change named, the folder to replace whole and the line endings said', () => {
  const name = basename(ENGINE);
  for (const [what, change, line] of [
    ['a byte changed', (dir) => {
      const bytes = readFileSync(join(dir, 'config.mjs'));
      bytes[100] ^= 1;
      writeFileSync(join(dir, 'config.mjs'), bytes);
    }, `  modified: ${name}/config.mjs`],
    ['a file added', (dir) => put(join(dir, 'catalog', 'local-fix.mjs'), 'export const x = 1;\n'), `  added: ${name}/catalog/local-fix.mjs`],
    ['a file removed', (dir) => unlinkSync(join(dir, 'catalog', 'source.mjs')), `  missing: ${name}/catalog/source.mjs`],
  ]) {
    const { root, dir } = copy();
    change(dir);
    const refused = run(root);
    assert.equal(refused.status, 1, `${what}: ${refused.stdout}${refused.stderr}`);
    assert.match(refused.stderr, new RegExp(`^engine integrity: FAILED — 1 file\\(s\\) of ${name}/ differ from its manifest`), what);
    assert.ok(refused.stderr.split('\n').includes(line), `${what}: ${line}\n${refused.stderr}`);
    assertRepair(refused.stderr, name);
    rmSync(root, { recursive: true, force: true });
  }
});

test('4. the check refuses a folder without its manifest, or with a malformed one: exit 1, the repair said', () => {
  const name = basename(ENGINE);
  for (const [what, change, error] of [
    ['no manifest', (dir) => unlinkSync(join(dir, MANIFEST)), new RegExp(`no manifest: ${MANIFEST} is not in`)],
    ['a malformed line', (dir) => writeFileSync(join(dir, MANIFEST), 'not a line\n'), new RegExp(`${MANIFEST}:1: not a line`)],
  ]) {
    const { root, dir } = copy();
    change(dir);
    const refused = run(root);
    assert.equal(refused.status, 1, `${what}: ${refused.stdout}${refused.stderr}`);
    assert.match(refused.stderr, error, what);
    assertRepair(refused.stderr, name);
    rmSync(root, { recursive: true, force: true });
  }
});

test('5. a site\'s repository holding the folder, committed and cloned with core.autocrlf=true, gives it back byte for byte, and the check passes — whatever the site\'s own .gitattributes', () => {
  const name = basename(ENGINE);
  for (const [what, attributes] of [['a site without .gitattributes', null], ['a site that asks for CRLF', '* text=auto eol=crlf\n']]) {
    const { root, dir } = copy();
    const box = mkdtempSync(join(tmpdir(), 'engine-clone-'));
    // git as it is, without the settings of the machine: core.autocrlf is the test's.
    writeFileSync(join(box, 'gitconfig'), '[core]\n\tautocrlf = true\n\tsafecrlf = false\n[user]\n\tname = Site\n\temail = site@example.org\n');
    const env = { ...process.env, GIT_CONFIG_GLOBAL: join(box, 'gitconfig'), GIT_CONFIG_NOSYSTEM: '1' };
    for (const key of ['GIT_DIR', 'GIT_WORK_TREE', 'GIT_INDEX_FILE', 'GIT_ATTR_SOURCE']) delete env[key];
    const git = (...args) => {
      const done = spawnSync('git', args, { cwd: root, encoding: 'utf8', env });
      assert.equal(done.status, 0, `git ${args.join(' ')}: ${done.error ?? done.stderr}`);
    };
    writeFileSync(join(root, 'page.md'), 'a file of the site\n');
    if (attributes !== null) writeFileSync(join(root, '.gitattributes'), attributes);
    git('init', '--quiet');
    git('add', '--all', '--force');
    git('commit', '--quiet', '--no-verify', '--message', 'site');
    git('clone', '--quiet', root, join(box, 'clone'));

    const cloned = join(box, 'clone', name);
    assert.equal(readFileSync(join(box, 'clone', 'page.md'), 'utf8'), 'a file of the site\r\n', `${what}: git rewrites the line endings of the site`);
    assert.deepEqual(entriesOf(cloned), entriesOf(dir), what);
    for (const path of [MANIFEST, ...entriesOf(dir).map((f) => f.path)]) assert.ok(readFileSync(join(cloned, path)).equals(readFileSync(join(dir, path))), `${what}: ${path}, other bytes`);
    const ok = run(join(box, 'clone'));
    assert.equal(ok.status, 0, `${what}: ${ok.stdout}${ok.stderr}`);
    for (const folder of [root, box]) rmSync(folder, { recursive: true, force: true });
  }
});
