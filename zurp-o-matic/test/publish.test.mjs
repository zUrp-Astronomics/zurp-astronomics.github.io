// The publication gate (publish-gate.mjs): only a snapshot read on GitHub is published — a snapshot
// of the simulator, none, an unreadable one or one of another contract is refused, by the function
// and by the command a deployment runs.
//
// The snapshots are written in a temporary site root of Acme-Tools (the data set, support.mjs).
//
// Run with `node --test zurp-o-matic/test/*.test.mjs` from the site's root (support.mjs).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';

import { readConfig } from '../config.mjs';
import { SNAPSHOT_CONTRACT, SNAPSHOT_FILE, readAndSnapshot } from '../catalog/loader.mjs';
import { SOURCE_VAR, simulatorBackend } from '../catalog/source.mjs';
import { main as gateMain, publishableSnapshot } from '../publish-gate.mjs';
import { ENGINE, SIMULATOR, SITE_MODULES, acmeRoot, call, outcome } from './support.mjs';

const GATE = join(ENGINE, 'publish-gate.mjs');
/** The environment of a build that reads GitHub (here, the simulator's repositories behind it). */
const GITHUB = { [SOURCE_VAR]: 'github' };

/** The gate's command on the snapshot of `root` (or `--catalog file`), called in this process. */
const gate = (root, file) => call(gateMain, ['--root', root, ...(file ? ['--catalog', file] : [])]);
/** The same as a deployment runs it: a process. */
const gateRun = (root, file) => outcome(spawnSync(process.execPath, [GATE, '--root', root, ...(file ? ['--catalog', file] : [])], { encoding: 'utf8' }));

// 1 -------------------------------------------------------------------------------------------------
test('1. a snapshot read from the simulator is not published, saying why; one read from GitHub is', async () => {
  const root = acmeRoot();
  const config = readConfig(root);
  const file = join(root, SNAPSHOT_FILE);

  // The simulator, on GitHub Actions: built (catalogSource accepts it), refused at the gate.
  await readAndSnapshot({ root, env: { ...SIMULATOR, GITHUB_SERVER_URL: 'https://github.com' } });
  assert.throws(() => publishableSnapshot(file, config), new RegExp(`a catalog read from "simulator" .*not from GitHub — not published\\. Only a catalog read from the organisation's repositories on GitHub is published: .*imitation.*${SOURCE_VAR}=github`));
  const refused = gateRun(root);
  assert.equal(refused.status, 1, refused.stdout + refused.stderr);
  assert.deepEqual(await gate(root), refused, 'the command and its call: the same');
  assert.match(refused.stderr, /^publish gate: REFUSED — .*remote\.json: a catalog read from "simulator"/);

  // The source GitHub (the simulator's repositories behind the GitHub source: the snapshot says
  // `github`, which is what the gate reads — never the environment).
  await readAndSnapshot({ root, env: GITHUB, backend: simulatorBackend(config.files.simulator, { org: config.org }) });
  const snapshot = publishableSnapshot(file, config);
  assert.equal(snapshot.source, 'github');
  assert.ok(snapshot.products.length > 0);
  const passed = gateRun(root);
  assert.equal(passed.status, 0, passed.stdout + passed.stderr);
  assert.deepEqual(await gate(root), passed, 'the command and its call: the same');
  assert.match(passed.stdout, new RegExp(`^publish gate: OK — the catalog of ${config.org} .*\\(${snapshot.products.length} product\\(s\\)\\) may be published`));

  // The same snapshot, its source edited: what the snapshot says decides.
  const edited = join(root, 'edited.json');
  for (const source of ['simulator', 'gitea', undefined]) {
    writeFileSync(edited, JSON.stringify({ ...snapshot, source }));
    assert.throws(() => publishableSnapshot(edited, config), /not from GitHub — not published/, String(source));
    assert.equal((await gate(root, edited)).status, 1, String(source));
  }
  rmSync(root, { recursive: true, force: true });
});

// 2 -------------------------------------------------------------------------------------------------
test('2. no snapshot, an unreadable one, one of another contract or one without a product schema is refused', async () => {
  const root = acmeRoot();
  const config = readConfig(root);
  const file = join(root, SNAPSHOT_FILE);

  // None: no build yet (or a build that failed reading).
  assert.throws(() => publishableSnapshot(file, config), /no catalog snapshot at .*remote\.json .*not published/);
  const none = await gate(root);
  assert.equal(none.status, 1);
  assert.match(none.stderr, /publish gate: REFUSED — no catalog snapshot at/);

  await readAndSnapshot({ root, env: GITHUB, backend: simulatorBackend(config.files.simulator, { org: config.org }) });
  const snapshot = JSON.parse(readFileSync(file, 'utf8'));
  const other = join(root, 'other.json');
  for (const [text, error] of [
    ['{ "contract": 2, "source": "github"', /other\.json: not a catalog snapshot, unreadable JSON .* not published/],
    ['', /other\.json: not a catalog snapshot, unreadable JSON .* not published/],
    ['[]', /other\.json: not a catalog snapshot .* not published/],
    ['"github"', /other\.json: not a catalog snapshot .* not published/],
    [JSON.stringify({ ...snapshot, contract: SNAPSHOT_CONTRACT + 1 }), new RegExp(`a catalog snapshot of contract ${SNAPSHOT_CONTRACT + 1}, this engine reads contract ${SNAPSHOT_CONTRACT} only .* not published`)],
    [JSON.stringify((({ contract, ...rest }) => rest)(snapshot)), /a catalog snapshot without a contract version.* not published/],
    [JSON.stringify({ ...snapshot, products: [{ ...snapshot.products[0], slug: 42 }] }), /does not satisfy the schema of a product .* not published/],
  ]) {
    writeFileSync(other, text);
    assert.throws(() => publishableSnapshot(other, config), error, text.slice(0, 40));
    const run = await gate(root, other);
    assert.equal(run.status, 1, text.slice(0, 40));
    assert.match(run.stderr, /^publish gate: REFUSED — /);
  }
  rmSync(root, { recursive: true, force: true });
});

// 3 -------------------------------------------------------------------------------------------------
test('3. the gate without an argument reads the snapshot of the site holding the engine (SNAPSHOT_FILE under the folder holding the engine\'s): none or the simulator refused, exit 1; GitHub passed, exit 0', async () => {
  // A copy of the engine in a temporary site root, its dependencies those of the site holding the
  // engine: the gate's default root is the folder holding the engine, so this run reads the
  // temporary root and never the snapshot of the site holding the engine (which a build may have
  // left in any state).
  const root = acmeRoot();
  cpSync(ENGINE, join(root, basename(ENGINE)), { recursive: true });
  symlinkSync(SITE_MODULES, join(root, 'node_modules'));
  const config = readConfig(root);
  const bare = () => spawnSync(process.execPath, [join(root, basename(ENGINE), 'publish-gate.mjs')], { encoding: 'utf8', cwd: tmpdir() });

  const none = bare();
  assert.equal(none.status, 1, none.stdout + none.stderr);
  assert.match(none.stderr, new RegExp(`^publish gate: REFUSED — no catalog snapshot at ${join(root, SNAPSHOT_FILE).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`));

  await readAndSnapshot({ root, env: SIMULATOR });
  const simulator = bare();
  assert.equal(simulator.status, 1, simulator.stdout + simulator.stderr);
  assert.match(simulator.stderr, /^publish gate: REFUSED — .*remote\.json: a catalog read from "simulator"/);

  await readAndSnapshot({ root, env: GITHUB, backend: simulatorBackend(config.files.simulator, { org: config.org }) });
  const passed = bare();
  assert.equal(passed.status, 0, passed.stdout + passed.stderr);
  assert.match(passed.stdout, new RegExp(`^publish gate: OK — the catalog of ${config.org} read from `));
  rmSync(root, { recursive: true, force: true });
});
