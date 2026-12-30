// seedfault (seedfault.mjs, its matter in seedfault/): the member repository the engine writes for an
// organisation, to prove its installation. Written before any build, with no network and no token,
// under the names the organisation gives its files, byte for byte but the README; its header, its
// footer and its signal workflow are the README kit's, the organisation's templates included, as the
// kit itself judges them after a build; the check of a member finds no error in it; a folder that
// holds something is refused, untouched.
//
// Run with `node --test zurp-o-matic/test/*.test.mjs` from the site's root (support.mjs).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import net from 'node:net';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative, sep } from 'node:path';
import yaml from 'js-yaml';

import { CONFIG_FILE, readConfig } from '../config.mjs';
import { SNAPSHOT_DIR, readAndSnapshot } from '../catalog/loader.mjs';
import { SOURCE_VAR, TOKEN_VAR, simulatorBackend } from '../catalog/source.mjs';
import { KIT_FOOTER, KIT_SIGNAL, README, SIGNAL_WORKFLOW, checkLine, checkSource, kitHeader, memberKitProblems, readMemberFiles } from '../catalog/member-kit.mjs';
import { KIT_DIR } from '../kit-urls.mjs';
import { main as seedfaultMain } from '../seedfault.mjs';
import { ACME, ENGINE, SIMULATOR, call, kitOf, outcome, put, walk } from './support.mjs';

const MATTER = join(ENGINE, 'seedfault');

/** A module that makes any connection fail: loaded before a command, it proves the command makes none. */
const NO_NETWORK = `data:text/javascript,${encodeURIComponent("import net from 'node:net'; net.Socket.prototype.connect = () => { throw new Error('a connection was tried'); };")}`;
// This process, where the command is called, is held to the same: no connection, and an environment
// without a source of the catalog nor a token. No test of this file needs either.
net.Socket.prototype.connect = () => {
  throw new Error('a connection was tried');
};
for (const name of [SOURCE_VAR, TOKEN_VAR, 'GITHUB_TOKEN', 'GH_TOKEN']) delete process.env[name];

/** The command, for the site `root`, writing `out` (none given: no `--out`), called. */
const write = (root, out) => call(seedfaultMain, ['--root', root, ...(out === undefined ? [] : ['--out', out])]);
/** The same, run as a process. */
const writeRun = (root, out) => outcome(spawnSync(process.execPath, ['--import', NO_NETWORK, join(ENGINE, 'seedfault.mjs'), '--root', root, ...(out === undefined ? [] : ['--out', out])], { encoding: 'utf8' }));

/** A site never built: Acme-Tools' configuration alone, edited by `edit` — no member, no snapshot. */
function newSite(edit = () => {}) {
  const root = mkdtempSync(join(tmpdir(), 'engine-seedfault-'));
  const raw = structuredClone(ACME);
  delete raw.files.interpretation;
  edit(raw);
  writeFileSync(join(root, CONFIG_FILE), yaml.dump(raw));
  return root;
}

/** The organisation's own templates of the two blocks and of the workflow, and a text of its kit.yml, in `root`. */
function ownTemplates(root) {
  put(join(root, 'kit', 'kit.yml'), 'motto: Built to last\n');
  put(join(root, 'kit', 'product-header.md'), '---\nx: 1\n---\n<!-- own header -->\n{{motto}}: {{{repoPath}}} {{posterPath}}\n<!-- /own header -->\n');
  put(join(root, 'kit', 'product-footer.md'), '---\nx: 1\n---\n<!-- own footer -->\n{{org}}, {{motto}}\n<!-- /own footer -->\n');
  put(join(root, 'kit', 'signal-workflow.md'), '---\nx: 1\n---\n{{=<% %>=}}\n# <%&motto%>\non: push\n# to <%&siteRepo%>\n');
}

/** Every file under `dir`, by its path relative to it with `/`, sorted. */
const listing = (dir) => walk(dir).map((f) => relative(dir, f).split(sep).join('/')).sort();

// 1 -------------------------------------------------------------------------------------------------
test('1. in a site never built, without network or token, the command writes the repository: the sheet, the poster and the manual under the names of `members`, every file but the README and the workflow byte for byte, the links of the README the organisation\'s', () => {
  for (const [members, sheet, poster, manual] of [
    [{ assets: 'hardware', sheet: 'product.yml', manual: 'manual' }, 'hardware/product.yml', 'hardware/seedfault.webp', 'hardware/manual/'],
    [{ assets: 'Assets', sheet: 'card.yml', manual: 'docs' }, 'Assets/card.yml', 'Assets/seedfault.webp', 'Assets/docs/'],
  ]) {
    const root = newSite((c) => (c.members = members));
    const out = join(root, 'out', 'seedfault');
    const run = writeRun(root, out);
    assert.equal(run.status, 0, run.stderr);
    assert.ok(!existsSync(join(root, SNAPSHOT_DIR)), 'nothing was built');

    /** Each file written → the file of the engine it is. */
    const origin = new Map(
      listing(MATTER)
        .filter((f) => f !== 'README.template.md')
        .map((f) => {
          if (f === 'assets/sheet.yml') return [sheet, f];
          if (f === 'assets/seedfault.webp') return [poster, f];
          if (f.startsWith('assets/manual/')) return [manual + f.slice('assets/manual/'.length), f];
          assert.ok(f.startsWith('root/'), `${f}: a file of the matter this test does not place`);
          return [f.slice('root/'.length), f];
        }),
    );
    assert.equal(origin.size, 14, 'the sheet, the poster, 8 texts and an image of the manual, 3 files of the root');
    assert.deepEqual(listing(out), [...origin.keys(), README, SIGNAL_WORKFLOW].sort());
    for (const [file, from] of origin) assert.ok(readFileSync(join(out, file)).equals(readFileSync(join(MATTER, from))), `${file}: the bytes of ${from}`);

    const readme = readFileSync(join(out, README), 'utf8');
    assert.ok(readme.includes(`<img src="${poster}"`), 'its header shows its poster');
    assert.ok(
      readme.includes('<p align="center"><a href="https://acme-tools.github.io/">Website</a> · <a href="https://github.com/Acme-Tools/seedfault/releases">Releases</a> · <a href="https://github.com/Acme-Tools">GitHub organisation</a></p>'),
      'its line of links',
    );
    // The rest of the README is its text, as it is.
    const [before, middle, after] = readFileSync(join(MATTER, 'README.template.md'), 'utf8').split(/\{\{\{header\}\}\}|\{\{\{footer\}\}\}/);
    assert.equal(before, '');
    for (const text of middle.split(/^.*\{\{\{siteUrl\}\}\}.*$/m)) assert.ok(text.length > 100 && readme.includes(text), 'the text around the line of links');
    assert.ok(readme.endsWith(after) && !readme.includes('{{'));
    rmSync(root, { recursive: true, force: true });
  }
});

// 2 -------------------------------------------------------------------------------------------------
test('2. written in the simulator and built, the kit finds no gap in its header, its footer or its signal workflow — the engine\'s templates or the organisation\'s own —; without a known site repository no workflow is written, and the command says it as the kit does', async () => {
  for (const [what, edit, own] of [
    ['the engine\'s templates', () => {}, false],
    ['the organisation\'s templates', (c) => (c.files.readmeKitTemplates = 'kit'), true],
    ['no site repository', (c) => (c.site = 'https://acme.example.org'), false],
  ]) {
    const root = newSite(edit);
    if (own) ownTemplates(root);
    const config = readConfig(root);
    const repo = join(config.files.simulator, 'repos', 'seedfault');
    const run = await write(root, repo);
    assert.equal(run.status, 0, `${what}: ${run.stderr}`);

    const { snapshot } = await readAndSnapshot({ root, env: SIMULATOR });
    assert.deepEqual(snapshot.products.map((p) => p.slug), ['seedfault'], what);
    const kit = await kitOf(root);
    assert.equal(kit.status, 0, `${what}: ${kit.stderr}`);
    const kitFile = (file) => ({ file, text: readFileSync(join(root, KIT_DIR, file), 'utf8') });

    const known = config.siteRepo !== null;
    assert.equal(existsSync(join(repo, SIGNAL_WORKFLOW)), known, `${what}: the workflow`);
    assert.equal(existsSync(join(root, KIT_DIR, KIT_SIGNAL)), known, `${what}: the kit's`);
    const said = (text) => text.split('\n').find((l) => l.includes('no signal workflow written'))?.replace(/^[^:]+: /, '');
    assert.equal(said(run.stdout), said(kit.stdout), what);
    assert.equal(said(run.stdout) === undefined, known, what);

    const { members } = await readMemberFiles(simulatorBackend(config.files.simulator, { org: config.org }), snapshot.products, checkLine(checkSource(config.orgReadmeRepo)));
    const reference = { header: (slug) => kitFile(kitHeader(slug)), footer: kitFile(KIT_FOOTER), workflow: known ? kitFile(KIT_SIGNAL) : null };
    assert.deepEqual(memberKitProblems(members, reference), [], what);
    if (own) for (const text of ['<!-- own header -->\nBuilt to last: Acme-Tools/seedfault hardware/seedfault.webp\n', '<!-- own footer -->\nAcme-Tools, Built to last\n']) assert.ok(members[0].files[README].includes(text), text);
    rmSync(root, { recursive: true, force: true });
  }
});

// 3 -------------------------------------------------------------------------------------------------
test('3. the check of a member, on the repository written, with the organisation\'s configuration: no error, warnings only', async () => {
  const root = newSite();
  const out = join(root, 'seedfault');
  assert.equal((await write(root, out)).status, 0);
  const run = outcome(spawnSync(process.execPath, [join(ENGINE, 'member-check', 'check.mjs'), '--config', join(root, CONFIG_FILE), '--root', out, '--kit', join(root, KIT_DIR)], { encoding: 'utf8' }));
  assert.equal(run.status, 0, run.stdout + run.stderr);
  assert.match(run.stdout, /^0 errors, [1-9]\d* warnings: the check passes$/m);
  rmSync(root, { recursive: true, force: true });
});

// 4 -------------------------------------------------------------------------------------------------
test('4. a destination that holds something, even hidden, or that is a file is refused with a message, untouched; an empty folder is written; a command without a destination, or a template naming a value it does not have, writes nothing', async () => {
  const root = newSite();
  const out = join(root, 'full');
  put(join(out, '.git', 'HEAD'), 'ref: refs/heads/main\n');
  let run = writeRun(root, out);
  assert.equal(run.status, 1);
  assert.match(run.stderr, /full is not an empty folder — nothing is written/);
  assert.deepEqual(await write(root, out), run, 'the command and its call: the same');
  assert.deepEqual(listing(out), ['.git/HEAD']);
  assert.equal(readFileSync(join(out, '.git', 'HEAD'), 'utf8'), 'ref: refs/heads/main\n');

  const file = join(root, 'a-file');
  writeFileSync(file, 'x');
  assert.equal((await write(root, file)).status, 1);
  assert.equal(readFileSync(file, 'utf8'), 'x');

  const empty = join(root, 'empty');
  mkdirSync(empty);
  assert.equal((await write(root, empty)).status, 0);
  assert.ok(existsSync(join(empty, README)));

  run = writeRun(root);
  assert.equal(run.status, 2);
  assert.match(run.stderr, /no folder to write given \(--out\)\nusage: /);

  const own = newSite((c) => (c.files.readmeKitTemplates = 'kit'));
  cpSync(join(ENGINE, 'readme-kit'), join(own, 'kit'), { recursive: true });
  writeFileSync(join(own, 'kit', 'product-footer.md'), '---\nx: 1\n---\n{{plateUrl}}\n');
  run = await write(own, join(own, 'out'));
  assert.equal(run.status, 1);
  assert.match(run.stderr, /kit\/product-footer\.md: plateUrl/);
  assert.deepEqual(readdirSync(own).sort(), ['kit', CONFIG_FILE].sort(), 'nothing is written');
  for (const dir of [root, own]) rmSync(dir, { recursive: true, force: true });
});
