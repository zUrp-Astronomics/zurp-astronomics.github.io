// The check of a member (member-check/): the one file the engine makes of it (bundle.mjs), run by
// node alone in a folder where nothing is installed; its verdict on a member repository, the
// build's own — the engine's reading, run as written —, then the natures with their severities, the
// poster read from its structure (image.mjs), its log, and the configuration it is given; and the
// requirements of the natures it says, the build's notices word for word, both ways.
//
// On Acme-Tools' configuration (the data set, support.mjs: its sheet hardware/product.yml, its
// manual in hardware/manual/, its status published `done`, the file of the root it reads
// NOTICE.txt), copied beside the bundle: a member repository is written for each case. The bundle is
// run as a member's CI runs it, `node <the check> --config … --root …`.
//
// Run with `node --test zurp-o-matic/test/*.test.mjs` from the site's root (support.mjs).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import sharp from 'sharp';
import yaml from 'js-yaml';

import { CONFIG_FILE, parseConfig } from '../config.mjs';
import { readRepoProducts } from '../catalog/read.mjs';
import { simulatorBackend } from '../catalog/source.mjs';
import { bundleCheck } from '../member-check/bundle.mjs';
import { extensionProblem, inspectImage } from '../member-check/image.mjs';
import { ACME, ACME_SHEET, DATA, PNG, acmeConfig, acmeRepo, buildSim, makeSim, md, put } from './support.mjs';

/** The folder of the bundle: nothing installed in it, nor above it. */
const BOX = mkdtempSync(join(tmpdir(), 'member-check-'));
const CHECK = join(BOX, 'check.mjs');
const BUNDLED = await bundleCheck(CHECK);

/** Acme-Tools' configuration, edited by `edit(raw)`, written in a folder of the box: its file. */
let configs = 0;
function orgConfig(edit = () => {}) {
  const raw = structuredClone(ACME);
  edit(raw);
  const dir = join(BOX, `org-${++configs}`);
  mkdirSync(dir);
  writeFileSync(join(dir, CONFIG_FILE), yaml.dump(raw));
  return join(dir, CONFIG_FILE);
}
const CONFIG = orgConfig();

/** A member repository in the box, named `name`: its files `{ path: content }`. Its folder. */
function member(name, files) {
  const root = join(BOX, 'repos', name);
  for (const [path, content] of Object.entries(files)) put(join(root, path), content);
  return root;
}

/** The check run on the repository `root` as a member's CI runs it: its exit code, its log lines, its errors. */
function run(root, { config = CONFIG, repo = null } = {}) {
  const args = [...(config === null ? [] : ['--config', config]), ...(repo === null ? [] : ['--repo', repo])];
  const r = spawnSync(process.execPath, [CHECK, ...args, '--root', root], { cwd: BOX, encoding: 'utf8' });
  return { code: r.status, lines: r.stdout.split('\n').filter(Boolean), stderr: r.stderr };
}
const errors = (r) => r.lines.filter((l) => l.startsWith('error: ')).map((l) => l.slice('error: '.length));
const warnings = (r) => r.lines.filter((l) => l.startsWith('warning: ')).map((l) => l.slice('warning: '.length));

/** Acme-Tools' sheet, `from` replaced by `to` (or `more` lines added). */
const edit = (from, to) => {
  assert.ok(ACME_SHEET.includes(from), from);
  return ACME_SHEET.replace(from, to);
};
const sheet = (more = '') => `${ACME_SHEET}${more}`;
/** A non-empty file of the manual. */
const page = md('## Step 1\n\nDo it.');

/** An image of `format`, small, made by sharp: the healthy cases. */
const image = (format) => {
  const s = sharp({ create: { width: 7, height: 5, channels: 3, background: '#2a6f97' } });
  if (format === 'png') return s.png().toBuffer();
  if (format === 'jpeg') return s.jpeg().toBuffer();
  if (format === 'webp') return s.webp().toBuffer();
  if (format === 'webp-lossless') return s.webp({ lossless: true }).toBuffer();
  return s.avif().toBuffer();
};
const HEALTHY = {
  'poster.png': await image('png'),
  'poster.jpg': await image('jpeg'),
  'poster.jpeg': await image('jpeg'),
  'poster.webp': await image('webp'),
  'lossless.webp': await image('webp-lossless'),
  'poster.avif': await image('avif'),
};
const LFS = 'version https://git-lfs.github.com/spec/v1\noid sha256:4d7a214614ab2935c943f9e0ff69d22eadbb8f32b1258daaa5e2ca24d17e2393\nsize 12345\n';

// 1 -------------------------------------------------------------------------------------------------
test('1. the check is one file the engine makes (bundle.mjs): it imports only Node\'s own modules, and node runs it in a folder without a package manifest or node_modules, here or above — config.mjs\'s command never runs in it', () => {
  assert.ok(BUNDLED.size > 0 && existsSync(CHECK), 'the bundle is written');
  assert.ok(BUNDLED.imports.length > 0 && BUNDLED.imports.every((i) => i.startsWith('node:')), `its imports: ${BUNDLED.imports.join(', ')}`);
  // Its static imports, at the start of a line of the bundle: Node's own only.
  const text = readFileSync(CHECK, 'utf8');
  const imported = [...text.matchAll(/^import\s(?:[^;'"]*?\bfrom\s*)?["']([^"']+)["']/gm)].map((m) => m[1]);
  assert.ok(imported.length > 0 && imported.every((i) => i.startsWith('node:')), `its imports: ${[...new Set(imported)].join(', ')}`);
  for (let dir = BOX; ; dir = dirname(dir)) {
    assert.ok(!existsSync(join(dir, 'package.json')) && !existsSync(join(dir, 'node_modules')), `${dir}: nothing installed`);
    if (dirname(dir) === dir) break;
  }
  assert.deepEqual(readdirSync(BOX).filter((f) => f.endsWith('.mjs')), ['check.mjs'], 'one file');

  const ok = run(member('widget', acmeRepo(sheet('kinds: [hardware]\n'), { 'hardware/manual/assembly.en.md': page })));
  assert.equal(ok.code, 0, ok.stderr + ok.lines.join('\n'));
  assert.deepEqual(ok.lines, [
    'repository widget: Acme-Tools publishes at status `done`, and this project is `draft`: the requirements of its natures are warnings (blocking at `done`)',
    '0 errors, 0 warnings: the check passes',
  ]);
  assert.equal(ok.stderr, '');
  assert.doesNotMatch(ok.lines.join('\n') + ok.stderr, /usage: node zurp-o-matic\/config\.mjs/, 'the command of config.mjs is not run');

  const red = run(member('broken', acmeRepo(edit('section: tools', 'section: optics'))));
  assert.equal(red.code, 1);
  assert.deepEqual(errors(red), ['repository broken (hardware/product.yml): field `section`: unknown section "optics" (expected one of: tools, lamps, future)']);
});

// 2 -------------------------------------------------------------------------------------------------
/** A message of the build or the check with what the decoder says of an image left out: sharp and image.mjs word it differently. */
const decoder = (m) => m.replace(/does not decode as an image \(.*\)/, 'does not decode as an image (…)');
/** A finding of the natures (evaluateNatures): the build only notes them, the check says them. */
const isNature = (m) => /\): (field `kinds`: (unknown nature|nature .* listed twice|no nature declared)|field `custom`: (`kinds` holds|the label)|nature \S+: requires)/.test(m);

test('2. the check reads a repository as the build: every product the build publishes passes, every product it skips is red, each of its problems word for word — the sheet, the slug, the poster; what the build publishes without a part of its manual is a warning of the same words', async () => {
  const repos = {
    alpha: acmeRepo(edit('name: Gizmo\n', '')),
    bravo: acmeRepo(edit('tagline: A gizmo.', 'tagline: 12')),
    charlie: acmeRepo(edit('description:\n  - First paragraph.', 'description: One paragraph.')),
    delta: acmeRepo(edit('section: tools', 'section: optics')),
    echo: acmeRepo(edit('status: draft', 'status: beta')),
    foxtrot: acmeRepo(edit('poster: poster.png', 'poster: gone.png')),
    golf: acmeRepo(edit('poster: poster.png', 'poster: poster.gif')),
    hotel: { ...acmeRepo(), 'hardware/poster.png': 'not an image' },
    india: acmeRepo('name: [\n'),
    juliet: acmeRepo(''),
    about: acmeRepo(),
    kilo: acmeRepo(`${ACME_SHEET}taglin: A typo.\n`),
    lima: acmeRepo(`${ACME_SHEET}slug: gizmo\nrelease: v1\n`),
    mike: acmeRepo(edit("accent: '#123456'", "accent: '#12345'")),
    november: acmeRepo(`${ACME_SHEET}basedOn: ''\n`),
    oscar: acmeRepo(edit('poster: poster.png', 'poster: ../poster.png')),
    papa: acmeRepo(edit('description:\n  - First paragraph.', 'description: []')),
    quebec: acmeRepo(sheet('kinds: hardware\n')),
    romeo: acmeRepo(sheet('kinds: [hardware]\n'), { 'hardware/manual/assembly.en.md': `${page}\n\n![Gone](../gone.png)\n![Broken](../broken.png)\n`, 'hardware/broken.png': 'not an image', 'hardware/manual/Notes.md': '# notes' }),
    sierra: acmeRepo(sheet('kinds: [hardwre]\n')),
    zulu: acmeRepo(`${ACME_SHEET}basedOn: '  The Gizmo of old.  '\n`),
  };
  const sim = makeSim(repos);
  const config = { ...acmeConfig(), files: { ...acmeConfig().files, interpretation: null } };
  const { products, problems } = await readRepoProducts(simulatorBackend(sim, { org: config.org }), { config });
  assert.deepEqual(products.map((p) => p.slug), ['romeo', 'sierra', 'zulu'], 'the build publishes three of them');
  const skippedOf = (repo) => problems.filter((p) => p.repo === repo && p.kind === 'product-skipped').map((p) => decoder(p.message));
  const leftOutOf = (repo) => problems.filter((p) => p.repo === repo && p.kind === 'manual-left-out').map((p) => decoder(p.message));
  for (const name of Object.keys(repos)) {
    const r = run(join(sim, 'repos', name));
    const published = products.some((p) => p.slug === name);
    const red = errors(r).filter((m) => !isNature(m)).map(decoder);
    assert.deepEqual(red, skippedOf(name), `${name}: the check's red is the build's skip`);
    assert.equal(red.length === 0, published, `${name}: published by the build, passed by the check (but its natures)`);
    assert.deepEqual(warnings(r).filter((m) => !isNature(m)).map(decoder), leftOutOf(name), `${name}: the build's manual-left-out, a warning`);
    assert.equal(r.code, errors(r).length ? 1 : 0, `${name}: exit code`);
  }
  assert.ok(skippedOf('hotel').length === 1 && leftOutOf('romeo').length === 3, 'the cases hold what they test');
  assert.ok(errors(run(join(sim, 'repos', 'sierra'))).some(isNature), 'sierra: the build publishes it, its natures are red upstream');
});

// 3 -------------------------------------------------------------------------------------------------
test('3. the natures, by evaluateNatures with its severities: a fault of declaration red at any status; a requirement not met red at the status published, a warning at another; no nature declared a warning — of the manual, a field, a file of the root', () => {
  const at = (name, place, message) => `repository ${name} (${place}): ${message}`;
  const SHEET = 'hardware/product.yml';
  const cases = {
    unknown: [sheet('kinds: [hardwre]\n'), 1, [at('unknown', SHEET, 'field `kinds`: unknown nature "hardwre" (expected one of: hardware, firmware, software, web, custom)')], [], {}],
    twice: [sheet('kinds: [web, web]\nurl: https://example.org\n'), 1, [at('twice', SHEET, 'field `kinds`: nature "web" listed twice')], [], {}],
    unlabelled: [sheet('kinds: [custom]\n'), 1, [at('unlabelled', SHEET, 'field `custom`: `kinds` holds custom, and the sheet has no label for it (`custom: <what it is>`)')], [], {}],
    label: [sheet('kinds: [web]\nurl: https://example.org\ncustom: a lens kit\n'), 1, [at('label', SHEET, 'field `custom`: the label "a lens kit" is written, and `kinds` does not hold custom')], [], {}],
    'fault-done': [edit('status: draft', 'status: done').concat('kinds: [hardwre]\n'), 1, [at('fault-done', SHEET, 'field `kinds`: unknown nature "hardwre" (expected one of: hardware, firmware, software, web, custom)')], [], {}],
    'unmet-draft': [sheet('kinds: [hardware]\n'), 0, [], [at('unmet-draft', 'hardware/manual/assembly.<lang>.md', 'nature hardware: requires a file of the manual named `assembly` (`assembly.<lang>.md`, readable and not empty)')], {}],
    'unmet-done': [edit('status: draft', 'status: done').concat('kinds: [hardware]\n'), 1, [at('unmet-done', 'hardware/manual/assembly.<lang>.md', 'nature hardware: requires a file of the manual named `assembly` (`assembly.<lang>.md`, readable and not empty)')], [], {}],
    'empty-page-done': [edit('status: draft', 'status: done').concat('kinds: [hardware]\n'), 1, [at('empty-page-done', 'hardware/manual/assembly.<lang>.md', 'nature hardware: requires a file of the manual named `assembly` (`assembly.<lang>.md`, readable and not empty)')], [], { 'hardware/manual/assembly.en.md': md('') }],
    'met-done': [edit('status: draft', 'status: done').concat('kinds: [hardware, software]\ndocs: https://example.org/docs\n'), 0, [], [], { 'hardware/manual/assembly.fr.md': page }],
    'any-of-done': [edit('status: draft', 'status: done').concat('kinds: [software]\n'), 1, [at('any-of-done', 'hardware/manual/docs.<lang>.md or hardware/product.yml', 'nature software: requires one of: a file of the manual named `docs` (`docs.<lang>.md`, readable and not empty); or the field `docs` in the sheet')], [], {}],
    'field-done': [edit('status: draft', 'status: done').concat('kinds: [web]\n'), 1, [at('field-done', SHEET, 'nature web: requires the field `url` in the sheet')], [], {}],
    undeclared: [sheet(), 0, [], [at('undeclared', SHEET, 'field `kinds`: no nature declared')], {}],
    'empty-done': [edit('status: draft', 'status: done').concat('kinds: []\n'), 0, [], [at('empty-done', SHEET, 'field `kinds`: no nature declared')], {}],
    custom: [edit('status: draft', 'status: done').concat('kinds: [custom]\ncustom: a lens kit\n'), 0, [], [], {}],
  };
  for (const [name, [text, code, red, said, extra]] of Object.entries(cases)) {
    const r = run(member(name, acmeRepo(text, extra)));
    assert.equal(r.code, code, `${name}: exit ${r.code}\n${r.lines.join('\n')}`);
    assert.deepEqual(errors(r), red, `${name}: red`);
    assert.deepEqual(warnings(r), said, `${name}: warnings`);
  }

  // A file of the root (`repoFile`) and a field of the organisation (`field`), of a nature the organisation adds.
  const kit = orgConfig((raw) => {
    raw.natures = { kit: { requires: [{ repoFile: 'NOTICE.txt' }, { field: 'basedOn' }] } };
  });
  const done = edit('status: draft', 'status: done').concat('kinds: [kit]\n');
  const lacking = run(member('kit-lacking', acmeRepo(done)), { config: kit });
  assert.equal(lacking.code, 1);
  assert.deepEqual(errors(lacking), [
    at('kit-lacking', 'NOTICE.txt', 'nature kit: requires the file `NOTICE.txt` at the root of the repository'),
    at('kit-lacking', SHEET, 'nature kit: requires the field `basedOn` in the sheet'),
  ]);
  const holding = run(member('kit-holding', acmeRepo(`${done}basedOn: The first kit.\n`, { 'NOTICE.txt': 'Notice.\n' })), { config: kit });
  assert.equal(holding.code, 0, holding.lines.join('\n'));
  assert.deepEqual([errors(holding), warnings(holding)], [[], []]);
});

// 4 -------------------------------------------------------------------------------------------------
test('4. the poster, read from its structure without sharp: a healthy PNG, JPEG, WebP (lossy and lossless) or AVIF passes; cut short, a Git LFS pointer, an extension that is not its format, a file that is no image are red — the images of the manual the same, a warning', () => {
  const formats = { 'poster.png': 'png', 'poster.jpg': 'jpeg', 'poster.jpeg': 'jpeg', 'poster.webp': 'webp', 'lossless.webp': 'webp', 'poster.avif': 'heif' };
  for (const [file, bytes] of Object.entries(HEALTHY)) {
    assert.deepEqual(inspectImage(bytes), { format: formats[file], width: 7, height: 5 }, `${file}: read`);
    assert.equal(extensionProblem(file, bytes), null, `${file}: its extension`);
    for (const cut of [bytes.length - 1, Math.floor(bytes.length / 2), 12]) {
      assert.throws(() => inspectImage(bytes.subarray(0, cut)), /cut short|no image data|no frame|holds no|lacks/, `${file} cut at ${cut} of ${bytes.length}`);
    }
  }
  assert.throws(() => inspectImage(Buffer.from(LFS)), /^Error: a Git LFS pointer, not the image/);
  assert.throws(() => inspectImage(Buffer.from('Not an image at all.\n')), /not a PNG, JPEG, WebP or AVIF image/);
  assert.throws(() => inspectImage(Buffer.from('GIF89a\x01\x00\x01\x00')), /not a PNG, JPEG, WebP or AVIF image/, 'an image of another format');
  assert.equal(extensionProblem('poster.jpg', HEALTHY['poster.png']), 'its bytes are PNG, its extension .jpg says JPEG');
  assert.equal(extensionProblem('poster.avif', HEALTHY['poster.webp']), 'its bytes are WebP, its extension .avif says AVIF');
  // A CRC broken inside an intact PNG: refused too.
  const png = Buffer.from(HEALTHY['poster.png']);
  png[png.indexOf('IDAT') + 6] ^= 0xff;
  assert.throws(() => inspectImage(png), /CRC/);
  // An AVIF cut short whose last box (mdat) is rewritten to the bytes left: its boxes hold, its item runs past the end.
  const avif = Buffer.from(HEALTHY['poster.avif']);
  const mdat = avif.indexOf('mdat') - 4;
  const short = avif.subarray(0, avif.length - 10);
  short.writeUInt32BE(short.length - mdat, mdat);
  assert.throws(() => inspectImage(short), /cut short: the data of item \d+ runs past the end of the file/);

  // Through the check: the poster red, naming the field and the file.
  const posterOf = (file, bytes) => acmeRepo(edit('poster: poster.png', `poster: ${file}`), { 'hardware/poster.png': undefined, [`hardware/${file}`]: bytes });
  const clean = (files) => Object.fromEntries(Object.entries(files).filter(([, v]) => v !== undefined));
  for (const [file, bytes] of Object.entries(HEALTHY)) {
    const r = run(member(`healthy-${file.replace('.', '-')}`, clean(posterOf(file, bytes))));
    assert.deepEqual([r.code, errors(r)], [0, []], `${file}: passes`);
  }
  const bad = {
    'cut-short': ['poster.png', HEALTHY['poster.png'].subarray(0, HEALTHY['poster.png'].length - 20), /field `poster`: hardware\/poster\.png does not decode as an image \(cut short/],
    lfs: ['poster.webp', LFS, /field `poster`: hardware\/poster\.webp does not decode as an image \(a Git LFS pointer, not the image/],
    extension: ['poster.jpg', HEALTHY['poster.png'], /field `poster`: hardware\/poster\.jpg its bytes are PNG, its extension \.jpg says JPEG$/],
    text: ['poster.avif', 'Not an image at all.\n', /field `poster`: hardware\/poster\.avif does not decode as an image \(not a PNG, JPEG, WebP or AVIF image/],
  };
  for (const [name, [file, bytes, message]] of Object.entries(bad)) {
    const r = run(member(`poster-${name}`, clean(posterOf(file, bytes))));
    assert.equal(r.code, 1, `${name}: red`);
    assert.equal(errors(r).length, 1, errors(r).join('\n'));
    assert.match(errors(r)[0], new RegExp(`^repository poster-${name} \\(hardware/product\\.yml\\): `));
    assert.match(errors(r)[0], message);
  }
  // The extension is the check's own: the build publishes a poster sharp decodes whatever its name.
  const named = run(member('poster-extension-skipped', clean({ ...posterOf('poster.jpg', HEALTHY['poster.png']), 'hardware/product.yml': edit('poster: poster.png', 'poster: poster.jpg').replace('name: Gizmo\n', '') })));
  assert.deepEqual(errors(named).map((m) => m.replace(/^.*?: /, '')), ['field `name`: missing', 'field `poster`: hardware/poster.jpg its bytes are PNG, its extension .jpg says JPEG'], 'a sheet refused: its poster checked all the same');

  // The images of the manual: a warning, the product published by the build without them.
  const manual = run(member('manual-images', acmeRepo(sheet(), {
    'hardware/manual/intro.en.md': `${page}\n\n![a](../cut.png) ![b](../pointer.jpg) ![c](../named.webp) ![d](../fine.avif)\n`,
    'hardware/cut.png': HEALTHY['poster.png'].subarray(0, 40),
    'hardware/pointer.jpg': LFS,
    'hardware/named.webp': HEALTHY['poster.png'],
    'hardware/fine.avif': HEALTHY['poster.avif'],
  })));
  assert.equal(manual.code, 0, manual.lines.join('\n'));
  assert.deepEqual(errors(manual), []);
  const said = warnings(manual);
  assert.equal(said.length, 4, said.join('\n'));
  assert.match(said[0], /^repository manual-images, hardware\/manual\/intro\.en\.md: image "\.\.\/cut\.png" \(hardware\/cut\.png\) does not decode as an image \(cut short/);
  assert.match(said[1], /image "\.\.\/pointer\.jpg" \(hardware\/pointer\.jpg\) does not decode as an image \(a Git LFS pointer/);
  assert.equal(said[2], 'repository manual-images, hardware/named.webp: its bytes are PNG, its extension .webp says WebP — published by the build all the same');
  assert.match(said[3], /field `kinds`: no nature declared/);
});

// 5 -------------------------------------------------------------------------------------------------
test('5. the log: its first line says the status published and the project\'s, so whether its requirements block — none published, none blocks; a sheet refused, its natures unread —; each line names the repository, the file or the field, the reason and its severity; a repository without the sheet is no member: one line, and it passes', () => {
  const released = run(member('log-done', acmeRepo(edit('status: draft', 'status: done').concat('kinds: [hardware]\n'))));
  assert.equal(released.lines[0], 'repository log-done: Acme-Tools publishes at status `done`, and this project is `done`: every requirement of its natures is blocking');
  assert.equal(released.lines.at(-1), '1 error, 0 warnings: the check fails');
  for (const line of released.lines.slice(1, -1)) assert.match(line, /^(error|warning): repository log-done \([^)]+\): \S/, line);

  const none = orgConfig((raw) => {
    delete raw.readmeKit;
  });
  const free = run(member('log-free', acmeRepo(edit('status: draft', 'status: done').concat('kinds: [hardware]\n'))), { config: none });
  assert.equal(free.code, 0);
  assert.deepEqual(free.lines, [
    'repository log-free: Acme-Tools publishes no status (no `readmeKit.releasedStatus`): no requirement of a nature is blocking',
    'warning: repository log-free (hardware/manual/assembly.<lang>.md): nature hardware: requires a file of the manual named `assembly` (`assembly.<lang>.md`, readable and not empty)',
    '0 errors, 1 warning: the check passes',
  ]);

  const refused = run(member('log-refused', acmeRepo(edit('section: tools', 'section: optics'))));
  assert.equal(refused.lines[0], 'repository log-refused: Acme-Tools publishes at status `done`; its sheet is refused (below), its natures are not evaluated');

  const named = run(member('folder-name', acmeRepo()), { repo: 'Gadget' });
  assert.match(named.lines[0], /^repository Gadget: /, 'the repository named by --repo, its folder aside');

  const stranger = run(member('stranger', { 'README.md': '# Not a member\n' }));
  assert.equal(stranger.code, 0);
  assert.deepEqual(stranger.lines, ['repository stranger: no hardware/product.yml — not a member of Acme-Tools, nothing checked']);
});

// 6 -------------------------------------------------------------------------------------------------
test('6. the configuration is given (--config), not found in the repository, and checked as the engine checks it: absent, not found, not YAML or malformed, the check fails saying so — exit 2, nothing checked', () => {
  const root = member('config-cases', acmeRepo());
  // A configuration in the repository is not read: the organisation's is given.
  writeFileSync(join(root, CONFIG_FILE), yaml.dump(ACME));
  const absent = run(root, { config: null });
  assert.equal(absent.code, 2);
  assert.deepEqual(absent.lines, []);
  assert.match(absent.stderr, /no configuration given — the organisation's configuration is not in a member repository: give it by --config/);

  const missing = run(root, { config: join(BOX, 'nowhere', CONFIG_FILE) });
  assert.equal(missing.code, 2);
  assert.match(missing.stderr, /no configuration at .*nowhere/);

  const notYaml = join(BOX, 'not-yaml.yml');
  writeFileSync(notYaml, 'org: [\n');
  const unreadable = run(root, { config: notYaml });
  assert.equal(unreadable.code, 2);
  assert.match(unreadable.stderr, /the configuration is refused — .*not valid YAML/);

  const malformed = run(root, { config: orgConfig((raw) => {
    raw.members.colour = 'blue';
    delete raw.vocabulary.statuses;
  }) });
  assert.equal(malformed.code, 2);
  assert.deepEqual(malformed.lines, []);
  assert.match(malformed.stderr, /the configuration is refused — .*`members\.colour`: unknown key/);
  assert.match(malformed.stderr, /`vocabulary\.statuses`: missing/);
});

// 7 -------------------------------------------------------------------------------------------------
test('7. the check and the build say the same requirements: each requirement not met the check says of a repository is a notice of the build on it, and each such notice of the build a finding of the check — the same text, byte for byte; blocking (`nature-unmet-blocking`) where the check is red — of every form, at the status published and at another', async () => {
  const natures = { kit: { requires: [{ repoFile: 'NOTICE.txt' }, { field: 'basedOn' }] } };
  const withKit = (raw) => (raw.natures = natures);
  const done = (more) => sheet(more).replace('status: draft', 'status: done');
  const repos = {};
  for (const [status, at] of [['done', done], ['draft', sheet]]) {
    // A file of the manual; a field; a file of the root (and a field of the organisation); one of several.
    repos[`manual-${status}`] = acmeRepo(at('kinds: [hardware]\n'));
    repos[`field-${status}`] = acmeRepo(at('kinds: [web]\n'));
    repos[`root-${status}`] = acmeRepo(at('kinds: [kit]\n'));
    repos[`any-${status}`] = acmeRepo(at('kinds: [software]\n'));
    // A fault of declaration beside a requirement; and every requirement met.
    repos[`typo-${status}`] = acmeRepo(at('kinds: [hardwre, firmware]\n'), { 'hardware/manual/setup.en.md': md('') });
    repos[`met-${status}`] = acmeRepo(at('kinds: [kit, software]\nbasedOn: The first kit.\n'), { 'NOTICE.txt': 'Notice.\n', 'hardware/manual/docs.fr.md': page });
  }
  repos.plain = acmeRepo(done(''));
  const sim = makeSim(repos);
  const raw = structuredClone(ACME);
  withKit(raw);
  // The build: the engine's read, its snapshot — the organisation's interpretation included.
  const { snapshot } = await buildSim(sim, parseConfig(raw, { root: DATA }));
  const config = orgConfig(withKit);
  const REQUIREMENT = /^repository \S+ \([^)]*\): nature [a-z][a-z0-9_-]*: requires /;
  const forms = new Set();
  let blocking = 0;
  let warned = 0;
  for (const name of Object.keys(repos)) {
    const r = run(join(sim, 'repos', name), { config });
    const said = [...errors(r).map((m) => ['nature-unmet-blocking', m]), ...warnings(r).map((m) => ['nature-unmet', m])].filter(([, m]) => REQUIREMENT.test(m));
    const noted = snapshot.problems.filter((p) => p.repo === name && p.kind.startsWith('nature-unmet')).map((p) => [p.kind, p.message]);
    const sorted = (list) => [...list].sort((a, b) => (a[1] < b[1] ? -1 : a[1] > b[1] ? 1 : 0));
    assert.deepEqual(sorted(noted), sorted(said), `${name}: the build's notices are the check's requirements`);
    for (const [, m] of said) assert.ok(snapshot.problems.some((p) => p.repo === name && p.message === m), `${name}: the check's ${m} is a notice of the build`);
    for (const [, m] of noted) assert.ok([...errors(r), ...warnings(r)].includes(m), `${name}: the build's ${m} is a finding of the check`);
    assert.equal(r.code, errors(r).length ? 1 : 0, `${name}: exit code`);
    for (const [kind, m] of said) {
      forms.add(`${/\(hardware\/manual\/[^)]* or /.test(m) ? 'anyOf' : /\(hardware\/manual\//.test(m) ? 'manual' : /\(NOTICE\.txt\)/.test(m) ? 'repoFile' : 'field'} ${kind}`);
      if (kind === 'nature-unmet-blocking') blocking++;
      else warned++;
    }
    if (name.startsWith('met-') || name === 'plain') assert.deepEqual(said, [], `${name}: nothing to say`);
  }
  assert.deepEqual(
    [...forms].sort(),
    ['anyOf', 'field', 'manual', 'repoFile'].flatMap((f) => [`${f} nature-unmet`, `${f} nature-unmet-blocking`]),
    'every form, at the status published and at another',
  );
  assert.equal(blocking, warned, 'the same requirements at both statuses');
  assert.equal(blocking, 6, 'the manual, the field, the file of the root and the field of the organisation, one of several, the setup beside a fault');
});
