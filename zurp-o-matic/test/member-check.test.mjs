// The check of a member (member-check/): the one file the engine makes of it (bundle.mjs), run by
// node alone in a folder where nothing is installed; its verdict on a member repository, the
// build's own — the engine's reading, run as written: red only for what the build leaves out —, then
// the natures, warnings whatever their severity, the poster read from its structure (image.mjs), its
// log, and the configuration it is given; and the
// requirements of the natures it says, the build's notices word for word, both ways; the gaps with
// the README kit it says, the build's notices word for word, warnings only, against the kit read in a
// folder or at an address http(s) — and, when it cannot read it, said, the rest checked.
//
// On Acme-Tools' configuration (the data set, support.mjs: its sheet hardware/product.yml, its
// manual in hardware/manual/, its status published `done`, the file of the root it reads
// NOTICE.txt), copied beside the bundle: a member repository is written for each case. The bundle is
// run as a member's CI runs it, `node <the check> --config … --root …`, once for each exit code and
// where the environment or the network of the process is what is tested (`runAlone`), and its command
// called in this process for the other cases (`run`: bundledMain, support.mjs). `--kit` is a folder or
// an address served here: never the kit an organisation publishes on GitHub, so that the suite says
// the same with or without a network. By default, a folder that does not exist (NO_KIT): the check
// then says it compared nothing with the kit; `warnings` leaves its gaps with the kit aside
// (KIT_GAP), `kitSaid` takes them.
//
// Run with `node --test zurp-o-matic/test/*.test.mjs` from the site's root (support.mjs).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import sharp from 'sharp';
import yaml from 'js-yaml';

import { createServer } from 'node:http';

import { CONFIG_FILE, parseConfig } from '../config.mjs';
import { readRepoProducts } from '../catalog/read.mjs';
import { SHEET_KINDS } from '../catalog/problems.mjs';
import { simulatorBackend } from '../catalog/source.mjs';
import { CHECK_STEP, CHECK_WORKFLOW, KIT_CHECK, KIT_FOOTER, KIT_SIGNAL, MEMBER_CI, SIGNAL_WORKFLOW, checkLine, checkSource, kitHeader, memberKitProblems, readMemberFiles } from '../catalog/member-kit.mjs';
import { bundleCheck } from '../member-check/bundle.mjs';
import { KIT_VAR } from '../member-check/check.mjs';
import { vocabularyNotices } from '../catalog/natures.mjs';
import { extensionProblem, inspectImage } from '../member-check/image.mjs';
import { ACME, ACME_SHEET, DATA, PNG, acmeConfig, acmeRepo, buildSim, bundledMain, call, makeSim, md, put } from './support.mjs';

/** The folder of the bundle: nothing installed in it, nor above it. */
const BOX = mkdtempSync(join(tmpdir(), 'member-check-'));
const CHECK = join(BOX, 'check.mjs');
const BUNDLED = await bundleCheck(CHECK);
/** The command of the bundle, to call. */
const CHECK_MAIN = await bundledMain(CHECK);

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

/** A kit that is not there: a folder that does not exist. */
const NO_KIT = join(BOX, 'no-kit');

/** The arguments of a check but its --root, and its environment. `kit`: its --kit (null: none given); `env`: more of its environment. */
const given = ({ config = CONFIG, repo = null, kit = NO_KIT, env = {} } = {}) => ({
  args: [...(config === null ? [] : ['--config', config]), ...(repo === null ? [] : ['--repo', repo]), ...(kit === null ? [] : ['--kit', kit])],
  env: { ...process.env, [KIT_VAR]: '', ...env },
});
/** What a check gave: its exit code, its log lines, its errors. */
const result = ({ status, stdout, stderr }) => ({ code: status, lines: stdout.split('\n').filter(Boolean), stderr });
/** The check of the repository `root`: the bundle's command, called in this process. */
const run = async (root, options) => {
  const { args, env } = given(options);
  return result(await call(CHECK_MAIN, [...args, '--root', root], env));
};
/** The same as a member's CI runs it: a process of node on the bundle, in a folder where nothing is installed. */
const runAlone = (root, options) =>
  new Promise((done) => {
    const { args, env } = given(options);
    execFile(process.execPath, [CHECK, ...args, '--root', root], { cwd: BOX, encoding: 'utf8', env }, (error, stdout, stderr) => done(result({ status: error ? error.code : 0, stdout, stderr })));
  });
/** A gap with the kit: a notice of the build (`member-kit`, each naming the README kit), or the comparison not run. */
const KIT_GAP = /^repository [^ ,:]+(, README\.md)?: (.* of the README kit\b|kit comparison not run for )/;
const errors = (r) => r.lines.filter((l) => l.startsWith('error: ')).map((l) => l.slice('error: '.length));
const warnings = (r) => r.lines.filter((l) => l.startsWith('warning: ')).map((l) => l.slice('warning: '.length)).filter((m) => !KIT_GAP.test(m));
const kitSaid = (r) => r.lines.filter((l) => l.startsWith('warning: ')).map((l) => l.slice('warning: '.length)).filter((m) => KIT_GAP.test(m));
/** What the check says when the kit is not there (NO_KIT): the CI is compared all the same, the rest not. */
const noKit = (name, { workflow = true } = {}) => [
  `repository ${name}: the line of the check of the organisation is not found in the .yml and .yaml files of .github/workflows/ and .gitea/workflows/ — copy ${KIT_CHECK} of the README kit to ${CHECK_WORKFLOW}, as is, or, in a project that has a CI, paste the step of ${CHECK_STEP} in it`,
  `repository ${name}: kit comparison not run for ${kitHeader(name)} (absent), ${KIT_FOOTER} (absent)${workflow ? `, ${KIT_SIGNAL} (absent)` : ''} — not read from the README kit at ${NO_KIT}; the rest is checked`,
];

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
test('1. the check is one file the engine makes (bundle.mjs): it imports only Node\'s own modules, and node runs it in a folder without a package manifest or node_modules, here or above — config.mjs\'s command never runs in it', async () => {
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

  const widget = member('widget', acmeRepo(sheet('kinds: [hardware]\n'), { 'hardware/manual/assembly.en.md': page }));
  const ok = await runAlone(widget);
  assert.equal(ok.code, 0, ok.stderr + ok.lines.join('\n'));
  assert.deepEqual(ok.lines, [
    'repository widget: Acme-Tools publishes at status `done`, and this project is `draft`: what its natures get wrong or lack is said in warnings, none fails the check',
    ...noKit('widget').map((m) => `warning: ${m}`),
    '0 errors, 2 warnings: the check passes',
  ]);
  assert.equal(ok.stderr, '');
  assert.doesNotMatch(ok.lines.join('\n') + ok.stderr, /usage: node zurp-o-matic\/config\.mjs/, 'the command of config.mjs is not run');

  const broken = member('broken', acmeRepo(edit('section: tools', 'section: [optics]')));
  const red = await runAlone(broken);
  assert.equal(red.code, 1);
  assert.deepEqual(errors(red), ['repository broken (hardware/product.yml): field `section`: must be a non-empty text']);
  // The command called in this process, as the tests below call it: what node gives of it, the same.
  assert.deepEqual([await run(widget), await run(broken)], [ok, red]);
});

// 2 -------------------------------------------------------------------------------------------------
/** A message of the build or the check with what the decoder says of an image left out: sharp and image.mjs word it differently. */
const decoder = (m) => m.replace(/does not decode as an image \(.*\)/, 'does not decode as an image (…)');
/** A finding of the natures (evaluateNatures): the build only notes them, the check says them. */
const isNature = (m) => /\): (field `kinds`: (unknown nature|nature .* listed twice|no nature declared)|field `custom`: (`kinds` holds|the label)|nature \S+: requires)/.test(m);

test('2. the check reads a repository as the build: every product the build publishes passes, every product it skips is red, each of its problems word for word — the sheet, the slug; what the build publishes without a part of its manual, or without a field of its sheet or its poster, or with a section or a status out of the vocabulary, is a warning of the same words', async () => {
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
    tango: acmeRepo(edit('tagline: A gizmo.', 'taglne: A gizmo.')),
    zulu: acmeRepo(`${ACME_SHEET}basedOn: '  The Gizmo of old.  '\n`),
  };
  const sim = makeSim(repos);
  const config = { ...acmeConfig(), files: { ...acmeConfig().files, interpretation: null } };
  const { products, problems } = await readRepoProducts(simulatorBackend(sim, { org: config.org }), { config });
  assert.deepEqual(
    products.map((p) => p.slug),
    ['bravo', 'charlie', 'delta', 'echo', 'foxtrot', 'golf', 'hotel', 'kilo', 'lima', 'mike', 'november', 'oscar', 'papa', 'quebec', 'romeo', 'sierra', 'tango', 'zulu'],
    'the build publishes eighteen of them: a field unknown, deduced, ill-formed or missing, a section or a status out of the vocabulary, a poster absent, refused or undecodable, is no reason to skip',
  );
  const skippedOf = (repo) => problems.filter((p) => p.repo === repo && p.kind === 'product-skipped').map((p) => decoder(p.message));
  const leftOutOf = (repo) => problems.filter((p) => p.repo === repo && (p.kind === 'manual-left-out' || SHEET_KINDS.includes(p.kind))).map((p) => decoder(p.message));
  for (const name of Object.keys(repos)) {
    const r = await run(join(sim, 'repos', name));
    const published = products.some((p) => p.slug === name);
    const red = errors(r).filter((m) => !isNature(m)).map(decoder);
    assert.deepEqual(red, skippedOf(name), `${name}: the check's red is the build's skip`);
    assert.equal(red.length === 0, published, `${name}: published by the build, passed by the check (but its natures)`);
    assert.deepEqual(warnings(r).filter((m) => !isNature(m)).map(decoder), leftOutOf(name), `${name}: the build's manual-left-out and notices of the sheet, a warning`);
    assert.equal(r.code, errors(r).length ? 1 : 0, `${name}: exit code`);
  }
  assert.ok(leftOutOf('romeo').length === 3, 'the cases hold what they test');
  assert.deepEqual(
    ['bravo', 'charlie', 'delta', 'echo', 'kilo', 'lima', 'mike', 'november', 'papa', 'quebec', 'tango', 'foxtrot', 'golf', 'hotel', 'oscar'].map((name) => leftOutOf(name).length),
    [1, 1, 1, 1, 1, 2, 1, 1, 1, 1, 2, 1, 1, 1, 1],
    'the notices of the sheet, its poster included: each a warning upstream',
  );
  // A typo of a field the organisation expects: both notices, the field unknown and the field expected missing, warnings upstream.
  assert.deepEqual(problems.filter((p) => p.repo === 'tango').map((p) => [p.kind, p.field]), [['sheet-field-ignored', 'taglne'], ['sheet-field-missing', 'tagline']]);
  const tango = await run(join(sim, 'repos', 'tango'));
  assert.deepEqual(
    [tango.code, errors(tango), warnings(tango).filter((m) => !isNature(m)).filter((m) => /field `tagl/.test(m))],
    [
      0,
      [],
      [
        'repository tango (hardware/product.yml): field `taglne`: unknown field — ignored, the product is published without it',
        'repository tango (hardware/product.yml): field `tagline`: missing — expected by the organisation, the product is published without it',
      ],
    ],
  );
  assert.deepEqual(['foxtrot', 'hotel'].map((name) => problems.filter((p) => p.repo === name).map((p) => p.kind)), [['poster-left-out'], ['poster-left-out']], 'a poster absent or undecodable: its own kind');
  const sierra = await run(join(sim, 'repos', 'sierra'));
  assert.deepEqual([sierra.code, errors(sierra)], [0, []], 'sierra: the build publishes it, its natures are a warning upstream');
  assert.ok(warnings(sierra).some(isNature));

  // A section and a status out of the vocabulary: the build publishes the product with them as
  // written, the check says each notice as a warning, word for word — never red.
  const outside = makeSim({ outside: acmeRepo(edit('section: tools', 'section: optics').replace('status: draft', 'status: beta')) });
  const read = await readRepoProducts(simulatorBackend(outside, { org: config.org }), { config });
  assert.deepEqual(read.products.map((p) => [p.slug, p.section, p.status]), [['outside', 'optics', 'beta']]);
  const notices = read.problems.filter((p) => p.kind === 'sheet-off-vocabulary').map((p) => p.message);
  assert.deepEqual(notices, [
    'repository outside (hardware/product.yml): field `section`: "optics" is not a section of the vocabulary (expected one of: tools, lamps, future) — published as written',
    'repository outside (hardware/product.yml): field `status`: "beta" is not a status of the vocabulary (expected one of: draft, future, done) — published as written',
  ]);
  const checked = await run(join(outside, 'repos', 'outside'));
  assert.deepEqual([checked.code, errors(checked)], [0, []], checked.lines.join('\n'));
  assert.deepEqual(warnings(checked).filter((m) => !isNature(m)), notices, 'the notices of the build, word for word, warnings');

  // In another case than the vocabulary's, either way: of the vocabulary, nothing said of them, and
  // the project at the status the list writes.
  const cased = makeSim({ capitals: acmeRepo(edit('section: tools', 'section: Tools').replace('status: draft', 'status: DONE')), small: acmeRepo(edit('section: tools', 'section: homologation').replace('status: draft', 'status: en cours')) });
  const capitalised = orgConfig((c) => Object.assign(c.vocabulary, { sections: ['tools', 'Homologation'], statuses: ['done', 'En cours'] }) && (c.readmeKit = { releasedStatus: 'done' }));
  for (const [name, status] of [['capitals', 'done'], ['small', 'En cours']]) {
    const r = await run(join(cased, 'repos', name), { config: capitalised });
    assert.deepEqual([r.code, errors(r), warnings(r).filter((m) => !isNature(m))], [0, [], []], r.lines.join('\n'));
    assert.ok(r.lines[0].includes(`publishes at status \`done\`, and this project is \`${status}\``), r.lines[0]);
  }
});

// 3 -------------------------------------------------------------------------------------------------
test('3. the natures, by evaluateNatures: a fault of declaration, a requirement not met — at the status published or another —, no nature declared: each a warning, the check passes — of the manual, a field, a file of the root', async () => {
  const at = (name, place, message) => `repository ${name} (${place}): ${message}`;
  const SHEET = 'hardware/product.yml';
  const cases = {
    unknown: [sheet('kinds: [hardwre]\n'), [at('unknown', SHEET, 'field `kinds`: unknown nature "hardwre" (expected one of: hardware, firmware, software, web, custom)')], {}],
    twice: [sheet('kinds: [web, web]\nurl: https://example.org\n'), [at('twice', SHEET, 'field `kinds`: nature "web" listed twice')], {}],
    unlabelled: [sheet('kinds: [custom]\n'), [at('unlabelled', SHEET, 'field `custom`: `kinds` holds custom, and the sheet has no label for it (`custom: <what it is>`)')], {}],
    label: [sheet('kinds: [web]\nurl: https://example.org\ncustom: a lens kit\n'), [at('label', SHEET, 'field `custom`: the label "a lens kit" is written, and `kinds` does not hold custom')], {}],
    'fault-done': [edit('status: draft', 'status: done').concat('kinds: [hardwre]\n'), [at('fault-done', SHEET, 'field `kinds`: unknown nature "hardwre" (expected one of: hardware, firmware, software, web, custom)')], {}],
    'unmet-draft': [sheet('kinds: [hardware]\n'), [at('unmet-draft', 'hardware/manual/assembly.<lang>.md', 'nature hardware: requires a file of the manual named `assembly` (`assembly.<lang>.md`, readable and not empty)')], {}],
    'unmet-done': [edit('status: draft', 'status: done').concat('kinds: [hardware]\n'), [at('unmet-done', 'hardware/manual/assembly.<lang>.md', 'nature hardware: requires a file of the manual named `assembly` (`assembly.<lang>.md`, readable and not empty)')], {}],
    'empty-page-done': [edit('status: draft', 'status: done').concat('kinds: [hardware]\n'), [at('empty-page-done', 'hardware/manual/assembly.<lang>.md', 'nature hardware: requires a file of the manual named `assembly` (`assembly.<lang>.md`, readable and not empty)')], { 'hardware/manual/assembly.en.md': md('') }],
    'met-done': [edit('status: draft', 'status: done').concat('kinds: [hardware, software]\ndocs: https://example.org/docs\n'), [], { 'hardware/manual/assembly.fr.md': page }],
    'any-of-done': [edit('status: draft', 'status: done').concat('kinds: [software]\n'), [at('any-of-done', 'hardware/manual/docs.<lang>.md or hardware/product.yml', 'nature software: requires one of: a file of the manual named `docs` (`docs.<lang>.md`, readable and not empty); or the field `docs` in the sheet')], {}],
    'field-done': [edit('status: draft', 'status: done').concat('kinds: [web]\n'), [at('field-done', SHEET, 'nature web: requires the field `url` in the sheet')], {}],
    undeclared: [sheet(), [at('undeclared', SHEET, 'field `kinds`: no nature declared')], {}],
    'empty-done': [edit('status: draft', 'status: done').concat('kinds: []\n'), [at('empty-done', SHEET, 'field `kinds`: no nature declared')], {}],
    custom: [edit('status: draft', 'status: done').concat('kinds: [custom]\ncustom: a lens kit\n'), [], {}],
  };
  for (const [name, [text, said, extra]] of Object.entries(cases)) {
    const r = await run(member(name, acmeRepo(text, extra)));
    assert.equal(r.code, 0, `${name}: exit ${r.code}\n${r.lines.join('\n')}`);
    assert.deepEqual(errors(r), [], `${name}: never red`);
    assert.deepEqual(warnings(r), said, `${name}: warnings`);
  }
  // Its only fault of the natures, at the status published: the verdict says the check passes.
  const gravest = await run(member('only-natures', acmeRepo(edit('status: draft', 'status: done').concat('kinds: [hardware, hardwre]\n'))));
  assert.deepEqual([gravest.code, gravest.lines.at(-1)], [0, '0 errors, 4 warnings: the check passes'], gravest.lines.join('\n'));

  // A file of the root (`repoFile`) and a field of the organisation (`field`), of a nature the organisation adds.
  const kit = orgConfig((raw) => {
    raw.natures = { ...raw.natures, kit: { requires: [{ repoFile: 'NOTICE.txt' }, { field: 'basedOn' }] } };
  });
  const done = edit('status: draft', 'status: done').concat('kinds: [kit]\n');
  const lacking = await run(member('kit-lacking', acmeRepo(done)), { config: kit });
  assert.equal(lacking.code, 0);
  assert.deepEqual(errors(lacking), []);
  assert.deepEqual(warnings(lacking), [
    at('kit-lacking', 'NOTICE.txt', 'nature kit: requires the file `NOTICE.txt` at the root of the repository'),
    at('kit-lacking', SHEET, 'nature kit: requires the field `basedOn` in the sheet'),
  ]);
  const holding = await run(member('kit-holding', acmeRepo(`${done}basedOn: The first kit.\n`, { 'NOTICE.txt': 'Notice.\n' })), { config: kit });
  assert.equal(holding.code, 0, holding.lines.join('\n'));
  assert.deepEqual([errors(holding), warnings(holding)], [[], []]);

  // The requirements are the organisation's, published with its configuration: without its
  // `natures`, the engine's natures require nothing — every nature declared, nothing held, no
  // warning; a fault of declaration is said as before.
  const bare = orgConfig((raw) => delete raw.natures);
  const every = await run(member('every-bare', acmeRepo(edit('status: draft', 'status: done').concat('kinds: [hardware, firmware, software, web]\n'))), { config: bare });
  assert.deepEqual([every.code, errors(every), warnings(every)], [0, [], []], every.lines.join('\n'));
  const typo = await run(member('typo-bare', acmeRepo(sheet('kinds: [hardwre]\n'))), { config: bare });
  assert.deepEqual([typo.code, warnings(typo)], [0, [at('typo-bare', SHEET, 'field `kinds`: unknown nature "hardwre" (expected one of: hardware, firmware, software, web, custom)')]]);
  // Acme-Tools' requirements name files out of its tabs (`assembly`, `docs`: a notice of its build,
  // natures.mjs vocabularyNotices): the check is not the place of a fault of the organisation's
  // configuration — it passes, and says nothing of it.
  assert.equal(vocabularyNotices(acmeConfig().natures, acmeConfig().vocabulary.manualTabs).length, 2);
  for (const r of [lacking, holding, every]) assert.ok(!r.lines.some((l) => /manualTabs/.test(l)) && !/manualTabs/.test(r.stderr), r.lines.join('\n'));
});

// 4 -------------------------------------------------------------------------------------------------
test('4. the poster, read from its structure without sharp: a healthy PNG, JPEG, WebP (lossy and lossless) or AVIF passes; cut short, a Git LFS pointer, a file that is no image, a warning — the build publishes the product without it —; an extension that is not its format a warning — the build publishes it — the images of the manual, each a warning', async () => {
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

  // Through the check: the poster a warning, naming the field and the file — never red.
  const posterOf = (file, bytes) => acmeRepo(edit('poster: poster.png', `poster: ${file}`), { 'hardware/poster.png': undefined, [`hardware/${file}`]: bytes });
  const clean = (files) => Object.fromEntries(Object.entries(files).filter(([, v]) => v !== undefined));
  for (const [file, bytes] of Object.entries(HEALTHY)) {
    const r = await run(member(`healthy-${file.replace('.', '-')}`, clean(posterOf(file, bytes))));
    assert.deepEqual([r.code, errors(r)], [0, []], `${file}: passes`);
  }
  const bad = {
    'cut-short': ['poster.png', HEALTHY['poster.png'].subarray(0, HEALTHY['poster.png'].length - 20), /field `poster`: hardware\/poster\.png does not decode as an image \(cut short/],
    lfs: ['poster.webp', LFS, /field `poster`: hardware\/poster\.webp does not decode as an image \(a Git LFS pointer, not the image/],
    text: ['poster.avif', 'Not an image at all.\n', /field `poster`: hardware\/poster\.avif does not decode as an image \(not a PNG, JPEG, WebP or AVIF image/],
  };
  for (const [name, [file, bytes, message]] of Object.entries(bad)) {
    const r = await run(member(`poster-${name}`, clean(posterOf(file, bytes))));
    assert.deepEqual([r.code, errors(r)], [0, []], `${name}: never red\n${r.lines.join('\n')}`);
    const said = warnings(r).filter((m) => m.includes('field `poster`'));
    assert.equal(said.length, 1, said.join('\n'));
    assert.match(said[0], new RegExp(`^repository poster-${name} \\(hardware/product\\.yml\\): `));
    assert.match(said[0], message);
    assert.match(said[0], / — the product is published without a poster$/);
  }
  // No poster declared, or one absent: a warning, the check passes.
  for (const [name, files, message] of [
    ['poster-none', { 'hardware/product.yml': edit('poster: poster.png\n', '') }, 'field `poster`: none declared — the product is published without a poster'],
    ['poster-gone', acmeRepo(edit('poster: poster.png', 'poster: gone.png')), 'field `poster`: hardware/gone.png does not exist in the repository — the product is published without a poster'],
  ]) {
    const r = await run(member(name, files));
    assert.deepEqual([r.code, errors(r)], [0, []], `${name}: never red\n${r.lines.join('\n')}`);
    assert.ok(warnings(r).includes(`repository ${name} (hardware/product.yml): ${message}`), r.lines.join('\n'));
  }
  // The extension is the check's own: the build publishes a poster sharp decodes whatever its name — a warning.
  const extension = await run(member('poster-extension', clean(posterOf('poster.jpg', HEALTHY['poster.png']))));
  assert.deepEqual([extension.code, errors(extension)], [0, []], extension.lines.join('\n'));
  assert.ok(
    warnings(extension).includes('repository poster-extension (hardware/product.yml): field `poster`: hardware/poster.jpg its bytes are PNG, its extension .jpg says JPEG — published by the build all the same'),
    extension.lines.join('\n'),
  );
  const named = await run(member('poster-extension-skipped', clean({ ...posterOf('poster.jpg', HEALTHY['poster.png']), 'hardware/product.yml': edit('poster: poster.png', 'poster: poster.jpg').replace('name: Gizmo\n', '') })));
  assert.deepEqual(errors(named).map((m) => m.replace(/^.*?: /, '')), ['field `name`: missing'], 'a sheet refused: red for what the build skips it for');
  assert.ok(warnings(named).includes('repository poster-extension-skipped (hardware/product.yml): field `poster`: hardware/poster.jpg its bytes are PNG, its extension .jpg says JPEG'), 'its poster checked all the same, a warning');

  // The images of the manual: a warning, the product published by the build without them.
  const manual = await run(member('manual-images', acmeRepo(sheet(), {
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
test('5. the log: its first line says the status published and the project\'s — none published; a sheet refused, its natures unread —; each line names the repository, the file or the field, the reason and its severity; a repository without the sheet is no member: one line, and it passes', async () => {
  const released = await run(member('log-done', acmeRepo(edit('status: draft', 'status: done').concat('kinds: [hardware]\n'))));
  assert.equal(released.lines[0], 'repository log-done: Acme-Tools publishes at status `done`, and this project is `done`: what its natures get wrong or lack is said in warnings, none fails the check');
  assert.equal(released.lines.at(-1), '0 errors, 3 warnings: the check passes');
  for (const line of released.lines.slice(1, -1)) assert.match(line, /^(error|warning): repository log-done( \([^)]+\))?: \S/, line);

  const none = orgConfig((raw) => {
    delete raw.readmeKit;
  });
  const free = await run(member('log-free', acmeRepo(edit('status: draft', 'status: done').concat('kinds: [hardware]\n'))), { config: none });
  assert.equal(free.code, 0);
  assert.deepEqual(free.lines, [
    'repository log-free: Acme-Tools publishes no status (no `readmeKit.releasedStatus`): what its natures get wrong or lack is said in warnings, none fails the check',
    'warning: repository log-free (hardware/manual/assembly.<lang>.md): nature hardware: requires a file of the manual named `assembly` (`assembly.<lang>.md`, readable and not empty)',
    ...noKit('log-free').map((m) => `warning: ${m}`),
    '0 errors, 3 warnings: the check passes',
  ]);

  const refused = await run(member('log-refused', acmeRepo(edit('section: tools', 'section: [optics]'))));
  assert.equal(refused.lines[0], 'repository log-refused: Acme-Tools publishes at status `done`; its sheet is refused (below), its natures are not evaluated, nor is it compared with the README kit');
  assert.deepEqual(kitSaid(refused), [], 'a sheet refused: the build publishes nothing of it, nothing is compared with the kit');

  const named = await run(member('folder-name', acmeRepo()), { repo: 'Gadget' });
  assert.match(named.lines[0], /^repository Gadget: /, 'the repository named by --repo, its folder aside');

  const stranger = await run(member('stranger', { 'README.md': '# Not a member\n' }));
  assert.equal(stranger.code, 0);
  assert.deepEqual(stranger.lines, ['repository stranger: no hardware/product.yml — not a member of Acme-Tools, nothing checked']);
});

// 6 -------------------------------------------------------------------------------------------------
test('6. the configuration is given (--config), not found in the repository, and checked as the engine checks it: absent, not found, not YAML or malformed, the check fails saying so — exit 2, nothing checked', async () => {
  const root = member('config-cases', acmeRepo());
  // A configuration in the repository is not read: the organisation's is given.
  writeFileSync(join(root, CONFIG_FILE), yaml.dump(ACME));
  const absent = await runAlone(root, { config: null });
  assert.equal(absent.code, 2);
  assert.deepEqual(await run(root, { config: null }), absent, 'called: the same');
  assert.deepEqual(absent.lines, []);
  assert.match(absent.stderr, /no configuration given — the organisation's configuration is not in a member repository: give it by --config/);

  const missing = await run(root, { config: join(BOX, 'nowhere', CONFIG_FILE) });
  assert.equal(missing.code, 2);
  assert.match(missing.stderr, /no configuration at .*nowhere/);

  const notYaml = join(BOX, 'not-yaml.yml');
  writeFileSync(notYaml, 'org: [\n');
  const unreadable = await run(root, { config: notYaml });
  assert.equal(unreadable.code, 2);
  assert.match(unreadable.stderr, /the configuration is refused — .*not valid YAML/);

  const malformed = await run(root, { config: orgConfig((raw) => {
    raw.members.colour = 'blue';
    delete raw.vocabulary.statuses;
  }) });
  assert.equal(malformed.code, 2);
  assert.deepEqual(malformed.lines, []);
  assert.match(malformed.stderr, /the configuration is refused — .*`members\.colour`: unknown key/);
  assert.match(malformed.stderr, /`vocabulary\.statuses`: missing/);
});

// 7 -------------------------------------------------------------------------------------------------
test('7. the check and the build say the same requirements: each requirement not met the check says of a repository is a notice of the build on it, and each such notice of the build a finding of the check — the same text, byte for byte; `nature-unmet-blocking` at the status published, a warning of the check as the others — of every form, at the status published and at another', async () => {
  const natures = { kit: { requires: [{ repoFile: 'NOTICE.txt' }, { field: 'basedOn' }] } };
  const withKit = (raw) => (raw.natures = { ...raw.natures, ...natures });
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
    const r = await run(join(sim, 'repos', name), { config });
    // At the status published, the build's kind says so; the check says each as a warning.
    const kind = name.endsWith('-done') ? 'nature-unmet-blocking' : 'nature-unmet';
    assert.deepEqual(errors(r), [], `${name}: never red for its natures`);
    const said = warnings(r).filter((m) => REQUIREMENT.test(m)).map((m) => [kind, m]);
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

// 8 -------------------------------------------------------------------------------------------------
/** The blocks and the workflow of a kit of Acme-Tools, written for the occasion: compared as is, whatever they say. */
const KIT_HEADER = (slug) => `<!-- acme header -->\n[![${slug}](https://acme-tools.github.io/posters/${slug}.png)](https://acme-tools.github.io/)\n<!-- /acme header -->\n`;
const KIT_FOOTER_TEXT = '<!-- acme footer -->\n---\nA project of [Acme-Tools](https://github.com/Acme-Tools).\n<!-- /acme footer -->\n';
const KIT_WORKFLOW = 'name: Signal the site\non:\n  push:\n    branches: [main]\njobs:\n  signal:\n    runs-on: ubuntu-latest\n    steps:\n      - run: echo signal\n';
/** A gap not compared: the kit not read. */
const NOT_RUN = /: kit comparison not run for /;

test('8. the gaps with the README kit: the check says the build\'s notices on the same repositories, word for word and in the same order — the signal workflow different or absent, a block of the README absent or edited, the README absent, no workflow with the line of the check, or with it edited, or out of the folders of the workflows —, each a warning, never an error; a repository as the kit gives it, none; the kit read in a folder or at an address http(s) (--kit, or the environment); a file of the kit it cannot read, said, the rest compared; no signal workflow compared when the site\'s repository is unknown', async () => {
  const LINE = checkLine(checkSource(acmeConfig().orgReadmeRepo));
  const ci = (line) => `name: CI\non: push\njobs:\n  test:\n    runs-on: ubuntu-latest\n    steps:\n      - uses: actions/checkout@v4\n      - name: Check of Acme-Tools\n        run: |\n          ${line}\n`;
  const readme = (slug, { header = KIT_HEADER(slug), footer = KIT_FOOTER_TEXT } = {}) => `# ${slug}\n\n${header}\nWhat it is.\n\n${footer}`;
  /** A repository of Acme-Tools that holds what the kit gives it, `edit` changing its files (undefined: absent). */
  const holding = (slug, edit = {}) =>
    Object.fromEntries(
      Object.entries({ ...acmeRepo(), 'README.md': readme(slug), [SIGNAL_WORKFLOW]: KIT_WORKFLOW, [MEMBER_CI]: ci(LINE), ...edit }).filter(([, v]) => v !== undefined),
    );
  const repos = {
    aligned: holding('aligned'),
    'workflow-edited': holding('workflow-edited', { [SIGNAL_WORKFLOW]: `${KIT_WORKFLOW}# mine\n` }),
    'workflow-absent': holding('workflow-absent', { [SIGNAL_WORKFLOW]: undefined }),
    'header-absent': holding('header-absent', { 'README.md': readme('header-absent', { header: '' }) }),
    'header-edited': holding('header-edited', { 'README.md': readme('header-edited', { header: KIT_HEADER('header-edited').replace('/posters/', '/images/') }) }),
    'footer-absent': holding('footer-absent', { 'README.md': readme('footer-absent', { footer: '' }) }),
    'footer-edited': holding('footer-edited', { 'README.md': readme('footer-edited', { footer: KIT_FOOTER_TEXT.replace('A project', 'One project') }) }),
    'readme-absent': holding('readme-absent', { 'README.md': undefined }),
    'ci-absent': holding('ci-absent', { [MEMBER_CI]: undefined }),
    'ci-without': holding('ci-without', { [MEMBER_CI]: 'name: CI\non: push\njobs: {}\n' }),
    'line-edited': holding('line-edited', { [MEMBER_CI]: ci(LINE.replace('60000', '30000')) }),
    // The line in any other workflow, `.yml` or `.yaml`, of either folder: no gap.
    'line-in-kit-file': holding('line-in-kit-file', { [MEMBER_CI]: undefined, [CHECK_WORKFLOW]: ci(LINE) }),
    'line-in-github': holding('line-in-github', { [MEMBER_CI]: 'name: CI\n', '.github/workflows/build.yaml': 'name: Build\n', '.github/workflows/tests.yaml': ci(LINE) }),
    'line-in-gitea': holding('line-in-gitea', { [MEMBER_CI]: undefined, '.gitea/workflows/tests.yml': ci(LINE) }),
    // Where no CI reads a workflow: a folder of a folder, another extension.
    'line-out-of-place': holding('line-out-of-place', { [MEMBER_CI]: undefined, '.github/workflows/more/ci.yml': ci(LINE), '.gitea/workflows/ci.yml.txt': ci(LINE), '.github/ci.yml': ci(LINE) }),
    'all-gaps': holding('all-gaps', { [SIGNAL_WORKFLOW]: `${KIT_WORKFLOW}# mine\n`, 'README.md': undefined, [MEMBER_CI]: 'name: CI\n' }),
    // Not in the kit yet: no header block of its product (a project the site does not publish yet).
    newcomer: holding('newcomer'),
  };
  const sim = makeSim(repos);
  // The kit, as the deployment publishes it in the repository of the organisation README.
  const kit = join(BOX, 'kit-acme');
  for (const slug of Object.keys(repos)) if (slug !== 'newcomer') put(join(kit, kitHeader(slug)), KIT_HEADER(slug));
  put(join(kit, KIT_FOOTER), KIT_FOOTER_TEXT);
  put(join(kit, KIT_SIGNAL), KIT_WORKFLOW);
  const kitOf = (kitHeaders = true) => ({
    header: (slug) => (kitHeaders && slug !== 'newcomer' ? { file: kitHeader(slug), text: KIT_HEADER(slug) } : null),
    footer: { file: KIT_FOOTER, text: KIT_FOOTER_TEXT },
    workflow: { file: KIT_SIGNAL, text: KIT_WORKFLOW },
    check: { file: KIT_CHECK, step: CHECK_STEP },
  });

  // The build: the engine's read, the files it keeps of each member, compared with the kit.
  const config = { ...acmeConfig(), files: { ...acmeConfig().files, interpretation: null } };
  const backend = simulatorBackend(sim, { org: config.org });
  const { products } = await readRepoProducts(backend, { config });
  assert.deepEqual(products.map((p) => p.slug).sort(), Object.keys(repos).sort(), 'every repository a product');
  const { members } = await readMemberFiles(backend, products, LINE);
  const notices = memberKitProblems(members, kitOf());
  const noticesOf = (name) => notices.filter((p) => p.repo === name).map((p) => p.message);

  // The check, the kit in a folder: the same notices, warnings; it passes.
  const byFolder = {};
  for (const name of Object.keys(repos)) {
    const r = await run(join(sim, 'repos', name), { kit });
    byFolder[name] = r;
    assert.equal(r.code, 0, `${name}: never an error\n${r.lines.join('\n')}`);
    assert.deepEqual(errors(r), [], name);
    assert.deepEqual(kitSaid(r).filter((m) => !NOT_RUN.test(m)), noticesOf(name), `${name}: the build's notices, word for word, in order`);
    assert.deepEqual(kitSaid(r).filter((m) => NOT_RUN.test(m)), name === 'newcomer' ? [`repository newcomer: kit comparison not run for ${kitHeader('newcomer')} (absent) — not read from the README kit at ${kit}; the rest is checked`] : [], `${name}: not run`);
    assert.equal(r.lines.at(-1), `0 errors, ${r.lines.filter((l) => l.startsWith('warning: ')).length} warning${r.lines.filter((l) => l.startsWith('warning: ')).length === 1 ? '' : 's'}: the check passes`);
  }
  // The cases hold what they test: each gap a notice; as the kit gives it, none.
  const ALIGNED = ['aligned', 'line-in-kit-file', 'line-in-github', 'line-in-gitea'];
  for (const name of ALIGNED) assert.deepEqual(kitSaid(byFolder[name]), [], `${name}: no gap`);
  for (const name of ['ci-absent', 'ci-without', 'line-edited', 'line-out-of-place']) assert.deepEqual(kitSaid(byFolder[name]), noKit(name).slice(0, 1), `${name}: where the line was looked for, what to copy`);
  for (const name of Object.keys(repos)) if (!ALIGNED.includes(name) && name !== 'newcomer') assert.ok(noticesOf(name).length > 0, `${name}: a gap`);
  assert.equal(noticesOf('all-gaps').length, 4, 'all-gaps: the workflow, the CI, the README — its header and its footer');
  assert.deepEqual(
    [...new Set(notices.map((p) => p.message.replace(/^repository [^ ,:]+/, '').replace(/(repos\/)[^ )]+\.md/, '$1<slug>.md')))].length,
    9,
    'every notice of the build: the workflow absent or different, no workflow with the line, the README absent (two blocks), each block absent or edited',
  );

  // The kit at an address http(s), as GitHub's raw files serve it: the same; by the environment too.
  const served = [];
  const server = createServer((req, res) => {
    served.push(req.url);
    const path = join(kit, decodeURIComponent(req.url));
    if (!path.startsWith(kit + '/') || !existsSync(path)) {
      res.writeHead(404).end('404: Not Found');
      return;
    }
    res.writeHead(200).end(readFileSync(path));
  });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  const close = () => new Promise((done) => (server.closeAllConnections(), server.close(() => done())));
  const url = `http://127.0.0.1:${server.address().port}/`;
  const atUrl = (m) => m.replace(` at ${kit};`, ` at ${url};`).replace('(absent)', '(HTTP 404)');
  try {
    for (const name of Object.keys(repos)) {
      const r = await run(join(sim, 'repos', name), { kit: url });
      assert.equal(r.code, 0, `${name}: ${r.lines.join('\n')}${r.stderr}`);
      assert.deepEqual(r.lines, byFolder[name].lines.map(atUrl), `${name}: the kit at an address, the same`);
    }
    // As a member's CI runs it: a process, which reads the environment itself.
    const env = await runAlone(join(sim, 'repos', 'all-gaps'), { kit: null, env: { [KIT_VAR]: url } });
    assert.deepEqual(env.lines, byFolder['all-gaps'].lines, 'the kit named by the environment');
    for (const file of [KIT_FOOTER, KIT_SIGNAL, kitHeader('all-gaps')]) assert.ok(served.includes(`/${file}`), `${file} read`);
    const kitFiles = new Set([KIT_FOOTER, KIT_SIGNAL, ...Object.keys(repos).map(kitHeader)].map((f) => `/${f}`));
    assert.ok(served.every((u) => kitFiles.has(u)), `nothing but the blocks and the workflow read: ${served.join(', ')}`);
  } finally {
    await close();
  }
  // Nothing listens any more: no file of the kit read, said once; the CI compared all the same; it passes.
  const unreachable = await runAlone(join(sim, 'repos', 'ci-without'), { kit: url });
  assert.equal(unreachable.code, 0, unreachable.lines.join('\n'));
  assert.deepEqual(kitSaid(unreachable), [
    ...noticesOf('ci-without'),
    `repository ci-without: kit comparison not run for ${kitHeader('ci-without')} (ECONNREFUSED), ${KIT_FOOTER} (ECONNREFUSED), ${KIT_SIGNAL} (ECONNREFUSED) — not read from the README kit at ${url}; the rest is checked`,
  ]);
  const red = await run(member('kit-red', { ...holding('kit-red'), 'hardware/product.yml': edit('section: tools', 'section: [optics]') }), { kit: url });
  assert.equal(red.code, 1, 'the exit is the sheet\'s');
  assert.deepEqual(kitSaid(red), [], 'a sheet refused: nothing compared');

  // The site's repository unknown: the kit writes no workflow, the build compares none — nor the check, which says nothing of it.
  const elsewhere = orgConfig((raw) => (raw.site = 'https://tools.acme.example'));
  const quiet = await run(join(sim, 'repos', 'workflow-absent'), { config: elsewhere, kit });
  assert.equal(quiet.code, 0, quiet.lines.join('\n'));
  assert.deepEqual(kitSaid(quiet), [], 'no workflow compared, nothing said of it');
  const buildQuiet = memberKitProblems(members.filter((m) => m.repo === 'workflow-absent'), { ...kitOf(), workflow: null });
  assert.deepEqual(buildQuiet, [], 'the build: the same');
  assert.deepEqual(noKit('workflow-absent', { workflow: false }).slice(1), kitSaid(await run(join(sim, 'repos', 'workflow-absent'), { config: elsewhere })), 'no kit: the workflow not named among the files not read');
  rmSync(sim, { recursive: true, force: true });
});

// 9 -------------------------------------------------------------------------------------------------
test('9. the line of CI the kit gives every member is the one the members already hold, byte for byte: the build looks for it as written, the check finds the kit without it', () => {
  assert.equal(
    checkLine(checkSource('Acme-Tools/.github')),
    `node --input-type=module -e 'import{mkdtempSync as m,writeFileSync as w}from"node:fs";import{tmpdir as t}from"node:os";import{join as j}from"node:path";import{spawnSync as s}from"node:child_process";const u="https://raw.githubusercontent.com/Acme-Tools/.github/HEAD/readme-kit/check/",f=["member-check.mjs","zurp-o-matic.yml"],d=m(j(t(),"member-check-"));try{for(const n of f){const r=await fetch(u+n,{signal:AbortSignal.timeout(60000)});if(!r.ok)throw Error("HTTP "+r.status+" for "+u+n);w(j(d,n),Buffer.from(await r.arrayBuffer()))}}catch(e){console.log("::warning title=zurp-o-matic::NO CHECK RAN - the check of the organisation could not be fetched from "+u+" ("+(e.cause?.code??e.cause?.message??e.message)+") - this step passes without it");process.exit(0)}const g=process.env.GITHUB_REPOSITORY;process.exit(s(process.execPath,[j(d,f[0]),"--config",j(d,f[1]),...(g?["--repo",g.split("/").pop()]:[])],{stdio:"inherit"}).status??1)'`,
  );
});

// 10 ------------------------------------------------------------------------------------------------
test('10. the image of a README header, `readmeImage`: the check, alone with node, says what the build says of it, a warning, and an extension that is not its format; on a sheet refused that names the poster and this image, each message names its own field and file; nothing without the field', async () => {
  const withImage = (value, extra = {}) => acmeRepo(sheet(`readmeImage: ${value}\n`), extra);
  const repos = {
    'readme-gone': withImage('gone.png'),
    'readme-garbled': withImage('shot.png', { 'hardware/shot.png': 'not an image' }),
    'readme-gif': withImage('shot.gif'),
    'readme-parent': withImage('../shot.png'),
    'readme-sound': withImage('ui.webp', { 'hardware/ui.webp': HEALTHY['poster.webp'] }),
    'readme-plain': acmeRepo(),
  };
  const { problems } = await readRepoProducts(simulatorBackend(makeSim(repos), { org: acmeConfig().org }), { config: acmeConfig() });
  for (const [name, files] of Object.entries(repos)) {
    const r = await runAlone(member(name, files));
    assert.deepEqual([r.code, errors(r)], [0, []], `${name}: never red\n${r.lines.join('\n')}`);
    const said = warnings(r).filter((m) => m.includes('readmeImage'));
    assert.deepEqual(said.map(decoder), problems.filter((p) => p.repo === name).map((p) => decoder(p.message)), `${name}: the words of the build`);
    assert.equal(said.length, ['readme-sound', 'readme-plain'].includes(name) ? 0 : 1, said.join('\n'));
  }

  // The extension of each image, by its field: the sheet published, then refused.
  const both = (text) => ({ 'hardware/product.yml': text, 'hardware/poster.jpg': HEALTHY['poster.png'], 'hardware/ui.png': HEALTHY['poster.webp'] });
  const named = `${edit('poster: poster.png', 'poster: poster.jpg')}readmeImage: ui.png\n`;
  const lines = (name, end) => [
    `repository ${name} (hardware/product.yml): field \`poster\`: hardware/poster.jpg its bytes are PNG, its extension .jpg says JPEG${end}`,
    `repository ${name} (hardware/product.yml): field \`readmeImage\`: hardware/ui.png its bytes are WebP, its extension .png says PNG${end}`,
  ];
  const images = (r) => warnings(r).filter((m) => /field `(poster|readmeImage)`/.test(m));
  const published = await runAlone(member('readme-extension', both(named)));
  assert.equal(published.code, 0, published.lines.join('\n'));
  assert.deepEqual(images(published), lines('readme-extension', ' — published by the build all the same'));
  const refused = await runAlone(member('readme-refused', both(named.replace('name: Gizmo\n', ''))));
  assert.equal(refused.code, 1);
  assert.deepEqual(images(refused), lines('readme-refused', ''));
  // The poster absent, or sound: the image of the README header is never said to be the poster.
  const alone = both(named.replace('name: Gizmo\n', ''));
  delete alone['hardware/poster.jpg'];
  assert.deepEqual(images(await runAlone(member('readme-refused-alone', alone))), lines('readme-refused-alone', '').slice(1));
});
