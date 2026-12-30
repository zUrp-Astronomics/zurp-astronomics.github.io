// The README kit (readme-kit.mjs) and its coherence with the site (kit-urls.mjs): every URL of the
// site a file of the kit cites is a file of the built site — read in the kit's output, never in a
// list; a URL added to a template is checked, a file gone from dist/ is caught. The guard of the
// kit: a name a template shows that its view does not have fails the kit. The engine's own
// templates (readme-kit/): the kit of an organisation that gives none, each replaced by the
// organisation's file of the same name; its guide, the contract of a member drawn from the
// configuration. The signal workflow of the kit, and its target (the site's repository: deduced,
// declared or unknown); the members against the kit after it (catalog/member-kit.mjs): notices,
// never a failure. The check of a member the kit publishes, with the configuration, and the line of
// CI that fetches and runs them — played on member repositories, the kit served on 127.0.0.1. The
// start of a project: the example of a sheet, drawn from the schema of the organisation, refused by
// the build and the check while it is not filled, published once it is, never read as it is; the
// skeleton of a README, the organisation's when it gives one; the guide that says how to start. The
// guide is sound Markdown whatever the configuration, a `|` of a value read as written. The
// organisation README of an organisation without templates: the texts of its configuration, the field
// of a sheet under each project, tables aligned, sound whatever the texts hold; and that of an
// organisation with its templates, byte for byte what it was.
//
// The kits are written in temporary site roots: Acme-Tools' (the data set) and Gizmo-Works'
// (support.mjs); their dist/ is written by the test. The signal workflow's names are the engine's
// (SIGNAL_WORKFLOW, SIGNAL_EVENT, SIGNAL_SECRET of catalog/member-kit.mjs), named here by them.
//
// Run with `node --test zurp-o-matic/test/*.test.mjs` from the site's root (support.mjs).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { exec, spawnSync } from 'node:child_process';
import { createServer } from 'node:http';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import yaml from 'js-yaml';
import MarkdownIt from 'markdown-it';

import { CONFIG_FILE, parseConfig, readConfig } from '../config.mjs';
import { SNAPSHOT_DIR, SNAPSHOT_FILE, readAndSnapshot } from '../catalog/loader.mjs';
import { loadBuiltCatalog } from '../catalog/built.mjs';
import { POSTER_EXT } from '../catalog/schema.mjs';
import { KIT_DIR, kitUrlProblems, main as urlsMain, readKit, siteUrlsIn } from '../kit-urls.mjs';
import { githubBackend, simulatorBackend } from '../catalog/source.mjs';
import { BASE_SHEET_FIELDS, DEDUCED } from '../catalog/fields.mjs';
import { readRepoProducts } from '../catalog/read.mjs';
import { KINDS, failsStrict, problem } from '../catalog/problems.mjs';
import { REPORT_FILE } from '../catalog/report.mjs';
import { bundleCheck } from '../member-check/bundle.mjs';
import { KIT_VAR } from '../member-check/check.mjs';
import { ESP_CHIP_FAMILIES, ESP_WEB_TOOLS_VERSION, INSTALL_ARTIFACTS } from '../install/install.mjs';
import {
  CHECK_CONFIG,
  CHECK_DIR,
  CHECK_NODE,
  CHECK_SCRIPT,
  CHECK_STEP,
  CHECK_WORKFLOW,
  KIT_CHECK,
  KIT_FOOTER,
  KIT_SIGNAL,
  LICENSE_PATHS,
  MEMBER_CI,
  MEMBER_FILES,
  MEMBER_FILES_NAME,
  SIGNAL_EVENT,
  SIGNAL_SECRET,
  SIGNAL_WORKFLOW,
  WORKFLOW_DIRS,
  blockState,
  checkLine,
  checkSource,
  holdsCheckLine,
  kitHeader,
  memberKitProblems,
  readMemberFiles,
  watchedPaths,
} from '../catalog/member-kit.mjs';
import { ACME_SHEET, ENGINE, GIZMO, OTHER, SIMULATOR, acmeConfig, acmeRepo, acmeRoot, built, bundledMain, call, kindByRepo, kitOf, makeSim, md, outcome, png, put } from './support.mjs';

/** The signal workflow's path in a member, its file in the kit, its event and its secret: the engine's names. */
const WORKFLOW = SIGNAL_WORKFLOW;
const FILE = basename(SIGNAL_WORKFLOW);
const EVENT = SIGNAL_EVENT;
const SECRET = SIGNAL_SECRET;
/** The check of a member and the configuration, in the kit; the step of CI, its name in readme-kit/. */
const SCRIPT = `${CHECK_DIR}/${CHECK_SCRIPT}`;
const PUBLISHED_CONFIG = `${CHECK_DIR}/${CHECK_CONFIG}`;
const STEP = basename(CHECK_STEP);
/** The workflow of the check, by its name in the kit's folder. */
const CHECK_FILE = basename(KIT_CHECK);
/** What the guide says of the check in the start of a project. */
const CHECK_START = `Copy [\`${CHECK_FILE}\`](${CHECK_FILE}), as is, to \`${CHECK_WORKFLOW}\`. If the project already has a CI, paste the step of [\`${STEP}\`](${STEP}) in it instead (§ 8).\n`;
/** The notice of a member none of whose workflows holds the line of the check. */
const noLine = (repo) =>
  `repository ${repo}: the line of the check of the organisation is not found in the .yml and .yaml files of .github/workflows/ and .gitea/workflows/ — copy ${KIT_CHECK} of the README kit to ${CHECK_WORKFLOW}, as is, or, in a project that has a CI, paste the step of ${CHECK_STEP} in it`;
/** The skeleton of a member's README, in the kit. */
const SKELETON = 'readme-kit/member-readme.md';

/** A command of the engine (its file's name) run as a process on the site root `root`, as a deployment runs it. */
const command = (name, root, env = process.env) => spawnSync(process.execPath, [join(ENGINE, name), '--root', root], { encoding: 'utf8', env });
/** The check of the kit's URLs (kit-urls.mjs) on the site root `root`, called. */
const urlsOf = (root) => call(urlsMain, ['--root', root]);

/** A temporary dist/: a file at each path. */
function makeDist(dir, paths) {
  for (const p of paths) {
    mkdirSync(dirname(join(dir, p)), { recursive: true });
    writeFileSync(join(dir, p), 'x');
  }
  return dir;
}

/**
 * A pattern of the `paths` of a workflow of GitHub Actions as a regular expression of a whole path,
 * as GitHub documents them (« Filter pattern cheat sheet » of the workflow syntax): `*` any
 * characters but `/`; `**` any characters, and followed by a `/`, any folders, none included; `?`
 * zero or one of the preceding character; `+` one or more of it; `[…]` one character listed or in a range; `\`
 * escapes the next character; anything else, itself.
 */
function pathsPattern(pattern) {
  let re = '';
  for (let i = 0; i < pattern.length; i++) {
    const c = pattern[i];
    if (c === '\\') re += pattern[++i].replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
    else if (pattern.startsWith('**/', i)) (re += '(?:.*/)?'), (i += 2);
    else if (pattern.startsWith('**', i)) (re += '.*'), (i += 1);
    else if (c === '*') re += '[^/]*';
    else if (c === '?' || c === '+') re += c;
    else if (c === '[') {
      const end = pattern.indexOf(']', i + 1);
      assert.ok(end > i + 1, `an unclosed [ in ${pattern}`);
      re += `[${pattern.slice(i + 1, end)}]`;
      i = end;
    } else re += c.replace(/[.^${}()|\]/]/g, '\\$&');
  }
  return new RegExp(`^${re}$`);
}

/**
 * Whether a push that changes the files `changed` (their paths in the repository) passes the
 * `paths` filter `patterns` of a workflow, as GitHub evaluates it: the push passes when at least one
 * file it changes is matched; the patterns are read in order, a `!` pattern matching after a match
 * leaves the file out, a later pattern matching takes it back. What this leaves out: GitHub's own
 * limits — a push of more than 1000 changed files, or one whose diff GitHub cannot compute, always
 * runs the workflow.
 */
function pushPasses(patterns, changed) {
  const compiled = patterns.map((p) => (p.startsWith('!') ? { out: true, re: pathsPattern(p.slice(1)) } : { out: false, re: pathsPattern(p) }));
  return changed.some((file) => compiled.reduce((matched, { out, re }) => (re.test(file) ? !out : matched), false));
}

/**
 * Files of a repository's root GitHub detects a licence in (the names its licence detection reads,
 * in the cases they are written in): the signal must pass for each.
 */
const LICENSE_NAMES = ['LICENSE', 'LICENSE.md', 'LICENSE.txt', 'LICENCE', 'COPYING', 'LICENSE-MIT', 'UNLICENSE', 'COPYING.txt', 'license', 'License.md', 'licence.txt', 'Unlicense', 'copying'];

/** A site root of Acme-Tools whose folder of templates, kit/, holds a copy of each of the engine's templates and `kitYml` (its kit.yml); its catalog read. */
async function acmeWithTemplates(kitYml = null) {
  const root = acmeRoot((c) => (c.files.readmeKitTemplates = 'kit'));
  mkdirSync(join(root, 'kit'));
  for (const f of readdirSync(join(ENGINE, 'readme-kit'))) writeFileSync(join(root, 'kit', f), readFileSync(join(ENGINE, 'readme-kit', f)));
  if (kitYml !== null) writeFileSync(join(root, 'kit', 'kit.yml'), kitYml);
  await readAndSnapshot({ root, env: SIMULATOR });
  return root;
}

// 1 -------------------------------------------------------------------------------------------------
test('1. the URLs of the site in a text: written as is (Markdown, HTML, a sentence), or encoded in another URL; a folder is its index.html; a placeholder makes an example; another host is not the site', () => {
  const site = 'https://example.org';
  const text = [
    '<a href="https://example.org/"><img src="https://example.org/brand/a.webp" alt="A"></a>',
    '[**🌐 example.org**](https://example.org)',
    '![status](https://img.shields.io/endpoint?url=https%3A%2F%2Fexample.org%2Fbrand%2Fstatus%2Fgizmo.json)',
    '- The plate, https://example.org/brand/plate.webp, the photo.',
    'Its anchors: `https://example.org/gizmo/#setup`.',
    '`https://example.org/brand/status/<produit>.json` and the [page](https://example.org/<slug>/).',
    'https://example.org.evil.test/x https://other.test/example.org/y https://example.organic/z http://example.org/w',
    '<https://example.org/caf%C3%A9.png?v=2>',
  ].join('\n');
  assert.deepEqual(siteUrlsIn(text, site), [
    { url: 'https://example.org/', path: 'index.html', example: false },
    { url: 'https://example.org/brand/a.webp', path: 'brand/a.webp', example: false },
    { url: 'https://example.org', path: 'index.html', example: false },
    { url: 'https://example.org/brand/status/gizmo.json', path: 'brand/status/gizmo.json', example: false },
    { url: 'https://example.org/brand/plate.webp', path: 'brand/plate.webp', example: false },
    { url: 'https://example.org/gizmo/#setup', path: 'gizmo/index.html', example: false },
    { url: 'https://example.org/brand/status/<produit>.json', path: null, example: true },
    { url: 'https://example.org/<slug>/', path: null, example: true },
    { url: 'https://example.org/caf%C3%A9.png?v=2', path: 'café.png', example: false },
  ]);

  const paths = ['index.html', 'brand/a.webp', 'brand/status/gizmo.json', 'brand/plate.webp', 'gizmo/index.html', 'café.png'];
  const kit = new Map([['kit.md', text]]);
  const dist = makeDist(mkdtempSync(join(tmpdir(), 'engine-dist-')), paths);
  assert.deepEqual(kitUrlProblems(kit, { site, distDir: dist }), { problems: [], checked: 7, examples: 2, files: 1 });
  // Each file gone is caught, naming the URL and the file of the kit that cites it.
  for (const path of paths) {
    rmSync(join(dist, path));
    const { problems } = kitUrlProblems(kit, { site, distDir: dist });
    const urls = siteUrlsIn(text, site).filter((u) => u.path === path).map((u) => u.url);
    assert.deepEqual(problems, urls.map((u) => `kit.md: ${u} is not a file of the built site (dist/${path})`), path);
    writeFileSync(join(dist, path), 'x');
  }
  // A folder where the URL names a file is not one; a path out of dist/ is no file of it.
  rmSync(join(dist, 'brand', 'a.webp'));
  mkdirSync(join(dist, 'brand', 'a.webp'));
  assert.deepEqual(kitUrlProblems(kit, { site, distDir: dist }).problems, ['kit.md: https://example.org/brand/a.webp is not a file of the built site (dist/brand/a.webp)']);
  assert.deepEqual(kitUrlProblems(new Map([['k.md', 'https://example.org/a/../../etc/passwd']]), { site, distDir: dist }).problems, [
    'k.md: https://example.org/a/../../etc/passwd is not a file of the built site (not a path of a file)',
  ]);
  rmSync(dist, { recursive: true, force: true });
});

// 2 -------------------------------------------------------------------------------------------------
test('2. the kit of a built catalog, through the command: every file it writes cites the site and is checked; a file gone from dist/, a URL added to a template — even encoded in another — fail, naming the URL and the file of the kit', async () => {
  const root = await acmeWithTemplates();
  const config = readConfig(root);

  // Without the kit, or without dist/: a failure that says what to run.
  let run = command('kit-urls.mjs', root);
  assert.equal(run.status, 1);
  assert.match(run.stderr, /no README kit at .* — generate the kit first \(node zurp-o-matic\/readme-kit\.mjs\)/);
  assert.doesNotMatch(run.stderr, /npm run/, 'the engine names no script of the site');
  assert.deepEqual(outcome(run), await urlsOf(root), 'the command and its call: the same');
  run = command('readme-kit.mjs', root);
  assert.equal(run.status, 0, run.stderr);
  assert.deepEqual(outcome(run), await kitOf(root), 'the command and its call: the same');
  run = await urlsOf(root);
  assert.equal(run.status, 1);
  assert.match(run.stderr, /no built site at .*\/public_html — run the build first/);

  // Every file the kit writes cites the site; dist/ gets a file at each path cited.
  const kit = readKit(join(root, KIT_DIR));
  assert.ok(kit.size >= 10 && kit.has('profile/README.md') && kit.has('readme-kit/README.md') && kit.has('readme-kit/footer.md') && kit.has('readme-kit/repos/anvil.md') && kit.has(`readme-kit/${FILE}`));
  assert.ok(kit.has(CHECK_STEP) && kit.has(SCRIPT) && kit.has(PUBLISHED_CONFIG), 'the step of CI, the check and the configuration');
  // Every file the kit writes cites the site, but the check: the engine's code, bundled, names no site.
  const cited = new Set();
  for (const [name, text] of kit) {
    const urls = siteUrlsIn(text, config.site).filter((u) => !u.example);
    if (name === SCRIPT) {
      assert.deepEqual(urls, [], `${name} cites no site`);
      continue;
    }
    assert.ok(urls.length > 0, `${name} cites the site`);
    for (const u of urls) cited.add(u.path);
  }
  assert.ok(cited.has('index.html'), 'the site\'s root: cited by the kit');
  assert.ok(![...cited].some((p) => p === null || p.includes('<')), 'no example is a path');
  const dist = makeDist(config.files.dist, cited);
  run = command('kit-urls.mjs', root);
  assert.equal(run.status, 0, run.stderr);
  assert.deepEqual(outcome(run), await urlsOf(root), 'the command and its call: the same');
  const { checked } = kitUrlProblems(kit, { site: config.site, distDir: dist });
  assert.ok(run.stdout.startsWith(`OK: ${checked} URL(s) of https://acme-tools.github.io cited by ${kit.size - 1} of the ${kit.size} file(s) of the README kit, every one a file of public_html`), run.stdout);

  // A file gone from dist/: every file of the kit citing it says so.
  rmSync(join(dist, 'index.html'));
  run = await urlsOf(root);
  assert.equal(run.status, 1);
  assert.match(run.stderr, new RegExp(`^FAIL: ${checked} problem\\(s\\)`));
  for (const name of kit.keys()) {
    if (name === SCRIPT) continue;
    assert.ok(run.stderr.includes(`  - ${name}: https://acme-tools.github.io`) && run.stderr.includes('is not a file of the built site (dist/index.html)\n'), `${name}\n${run.stderr}`);
  }
  writeFileSync(join(dist, 'index.html'), 'x');
  assert.equal((await urlsOf(root)).status, 0);

  // A URL of the site added to a template, with no file behind it: caught the day it is added.
  const footer = join(root, 'kit', 'product-footer.md');
  const original = readFileSync(footer, 'utf8');
  const END = '<!-- readme-kit:footer:end -->';
  assert.ok(original.includes(END));
  writeFileSync(footer, original.replace(END, `<p><img src="{{{siteUrl}}}/brand/added-by-this-test.svg"></p>\n${END}`));
  assert.equal((await kitOf(root)).status, 0);
  run = await urlsOf(root);
  assert.equal(run.status, 1);
  // The footer and the guide, which shows the footer block to paste.
  assert.equal(
    run.stderr,
    'FAIL: 2 problem(s) of the README kit against the built site\n' +
      '  - readme-kit/README.md: https://acme-tools.github.io/brand/added-by-this-test.svg is not a file of the built site (dist/brand/added-by-this-test.svg)\n' +
      '  - readme-kit/footer.md: https://acme-tools.github.io/brand/added-by-this-test.svg is not a file of the built site (dist/brand/added-by-this-test.svg)\n',
  );
  writeFileSync(footer, original);

  // The same, encoded in another URL (a shields.io endpoint), in every product's header.
  const header = join(root, 'kit', 'product-header.md');
  writeFileSync(header, readFileSync(header, 'utf8').replace('</div>', '![x](https://img.shields.io/endpoint?url={{#urlencode}}{{{siteUrl}}}/brand/added/{{{slug}}}.json{{/urlencode}})\n</div>'));
  assert.equal((await kitOf(root)).status, 0);
  run = await urlsOf(root);
  assert.equal(run.status, 1);
  const slugs = [...kit.keys()].filter((n) => n.startsWith('readme-kit/repos/')).map((n) => n.slice('readme-kit/repos/'.length, -'.md'.length));
  assert.deepEqual(slugs, ['anvil', 'compass', 'lantern']);
  assert.match(run.stderr, new RegExp(`^FAIL: ${slugs.length} problem\\(s\\)`));
  for (const slug of slugs) {
    assert.ok(run.stderr.includes(`  - readme-kit/repos/${slug}.md: https://acme-tools.github.io/brand/added/${slug}.json is not a file of the built site (dist/brand/added/${slug}.json)\n`), slug);
  }
  rmSync(root, { recursive: true, force: true });
});

// 3 -------------------------------------------------------------------------------------------------
test('3. a template naming a value its view does not have fails the kit, nothing written, naming the template file and every absent name — a variable or a section, in every form, a partial too; a value present but empty (null, \'\', false, an empty list) and the helpers are names of the view', async () => {
  const root = await acmeWithTemplates('header:\n  label: the product\n');
  const out = join(root, KIT_DIR);
  const templates = join(root, 'kit');
  /** `from` replaced by `to` in a file of the templates; returns what puts it back. */
  const edit = (file, from, to) => {
    const path = join(templates, file);
    const text = readFileSync(path, 'utf8');
    assert.ok(text.includes(from), `${file}: ${from}`);
    writeFileSync(path, text.replace(from, to));
    return () => writeFileSync(path, text);
  };

  // The templates as they are name only values of their views.
  let run = await kitOf(root);
  assert.equal(run.status, 0, run.stderr);
  assert.ok(readKit(out).has('readme-kit/repos/anvil.md'));

  // Names the engine's views do not hold, in every form: escaped, as is (both ways), a section, an
  // inverted one, a name in a section (not found there nor higher), a dotted name, a partial not
  // given; one also in a partial. `slug`, in the section, is found higher in the context: not
  // absent. Twice the same: named once.
  const backHeader = edit(
    'product-header.md',
    '</div>',
    '{{plateUrl}} {{{pageUrl}}} {{&posterUrl}} {{#statusBadgeUrl}}x{{/statusBadgeUrl}} {{^placeholders}}y{{/placeholders}} {{#header}}{{socialUrl}} {{slug}}{{/header}} {{header.avatarUrl}} {{plateUrl}} {{> placeholderSize}}\n</div>',
  );
  // `homepage`: no field of a product (`url` is one, of the engine's base: catalog/natures.mjs).
  const backTable = edit('projects-table.md', '</tr>', '<td>{{homepage}}</td>\n</tr>');
  run = await kitOf(root);
  assert.equal(run.status, 1, run.stdout);
  assert.ok(
    run.stderr.includes(
      'readme-kit: the templates name 9 value(s) their view does not have — Mustache would show them empty; nothing is written.\n' +
        '  - kit/projects-table.md: homepage\n' +
        '  - kit/product-header.md: plateUrl, pageUrl, posterUrl, statusBadgeUrl, placeholders, socialUrl, header.avatarUrl, {{> placeholderSize}}\n',
    ),
    run.stderr,
  );
  rmSync(out, { recursive: true, force: true });
  const ran = command('readme-kit.mjs', root);
  assert.deepEqual(outcome(ran), run, 'the command and its call: the same');
  assert.equal(existsSync(out), false, 'nothing is written');
  backHeader();
  backTable();

  // Present but empty is not absent: null, '', false, an empty list — named directly, dotted, or in a
  // section of the object that holds them; and the helpers of the view, `badge` and `urlencode`.
  const backValues = edit('kit.yml', '  label: the product\n', "  label: the product\n  nothing: null\n  emptyText: ''\n  shown: false\n  none: []\n");
  edit(
    'product-header.md',
    '</div>',
    '[{{header.nothing}}{{{header.emptyText}}}{{#header.shown}}x{{/header.shown}}{{#header.none}}y{{/header.none}}]' +
      '[{{#header}}{{&nothing}}{{emptyText}}{{^shown}}{{^none}}z{{/none}}{{/shown}}{{/header}}]' +
      '{{#badge}}label|message|blue{{/badge}} {{#urlencode}}{{{siteUrl}}}/{{/urlencode}}\n</div>',
  );
  run = await kitOf(root);
  assert.equal(run.status, 0, run.stderr);
  assert.ok(
    readFileSync(join(out, 'readme-kit', 'repos', 'anvil.md'), 'utf8').includes('[][z]![label: message](https://img.shields.io/badge/label-message-blue) https%3A%2F%2Facme-tools.github.io%2F\n</div>'),
  );
  backValues();
  rmSync(root, { recursive: true, force: true });
});

// 4 -------------------------------------------------------------------------------------------------
// Gizmo-Works (support.mjs): an organisation without a kit of its own — no `readmeKit`, no
// `files.readmeKit*`. Its members keep a card in Assets/, their manual in Assets/docs/.
const PNG = await png('#345678');

/** A site root of Gizmo Works, its configuration edited by `edit`, and its catalog read (the snapshot written). */
async function gizmoRoot(edit = () => {}) {
  const root = mkdtempSync(join(tmpdir(), 'engine-gizmo-'));
  const config = structuredClone(GIZMO);
  edit(config);
  writeFileSync(join(root, CONFIG_FILE), yaml.dump(config));
  const write = (path, content) => {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), content);
  };
  for (const [name, section, status] of [['Widget', 'tools', 'draft'], ['Sprocket', 'toys', 'done'], ['Anvil', 'tools', 'done']]) {
    write(`sim/repos/${name}/Assets/card.yml`, yaml.dump({ name, section, status, poster: 'pic.png', pages: 12, code: 'GW-0042' }));
    write(`sim/repos/${name}/Assets/pic.png`, PNG);
  }
  // Where Other-Org keeps its templates (its `files.readmeKitTemplates`): never read without a key that names it.
  write(`${OTHER.files.readmeKitTemplates}/product-header.md`, '---\nx: 1\n---\nGUESSED {{{slug}}}\n');
  write(`${OTHER.files.readmeKitTemplates}/guide.md`, '---\nx: 1\n---\nGUESSED\n');
  await readAndSnapshot({ root, env: SIMULATOR });
  return root;
}

test('4. an organisation without a kit of its own (no `readmeKit`, no `files.readmeKit*`): the kit is written from the engine\'s templates, in English — the organisation README by section in the catalog\'s order, the guide, a header per product, the footer —, every URL of the site it cites a file of any built site; no path of the site guessed', async () => {
  const root = await gizmoRoot();
  const config = readConfig(root);
  assert.equal(config.readmeKit, null);
  const run = await kitOf(root);
  assert.equal(run.status, 0, run.stderr);
  const kit = readKit(join(root, KIT_DIR));
  const { products } = await loadBuiltCatalog({ root, config });
  assert.deepEqual(products.map((p) => p.slug), ['anvil', 'widget', 'sprocket'], 'the catalog: by section, then by name');
  assert.deepEqual([...kit.keys()], ['profile/README.md', 'readme-kit/Assets/card.yml.example', 'readme-kit/README.md', SCRIPT, PUBLISHED_CONFIG, 'readme-kit/footer.md', CHECK_STEP, SKELETON, 'readme-kit/repos/anvil.md', 'readme-kit/repos/sprocket.md', 'readme-kit/repos/widget.md', KIT_CHECK]);

  // The organisation README: its name, then each section and its products, in the catalog's order.
  const org = kit.get('profile/README.md');
  assert.ok(org.startsWith('<!-- Generated by zurp-o-matic at each deployment of the site'), org);
  assert.ok(org.includes('# Gizmo-Works\n'));
  const at = (text) => {
    const i = org.indexOf(text);
    assert.ok(i > -1, text);
    return i;
  };
  const order = ['## tools\n', '>Anvil</a></b>', '>Widget</a></b>', '## toys\n', '>Sprocket</a></b>'].map(at);
  assert.deepEqual(order, [...order].sort((a, b) => a - b), 'by section, in the catalog\'s order');
  for (const p of products) assert.ok(org.includes(`<a href="${p.repo}"><img src="${p.repo}/raw/HEAD/Assets/pic.png" alt="${p.name}" width="100"></a>`), p.slug);

  // A header per product: the poster by its path in the repository, a release badge; no text of the sheet.
  for (const p of products) {
    const header = kit.get(`readme-kit/repos/${p.slug}.md`);
    assert.ok(header.startsWith('<!-- readme-kit:header:begin — paste this block once'), header);
    assert.ok(header.trimEnd().endsWith('<!-- readme-kit:header:end -->'));
    assert.ok(header.includes('<img src="Assets/pic.png" alt="Poster" width="420">'));
    assert.ok(header.includes(`[![Latest release](https://img.shields.io/github/v/release/Gizmo-Works/${p.name}?include_prereleases&sort=date)](${p.repo}/releases)`), header);
    assert.equal(p.repo, `https://github.com/Gizmo-Works/${p.name}`);
    // The repository's name is in its URLs only: no text of the sheet.
    const text = header.replace(/https:\/\/[^\s")]+/g, '');
    assert.ok(!text.includes(p.name) && !text.includes('GW-0042') && !text.includes('12'), `${p.slug}: no text of the sheet\n${text}`);
  }
  // The footer: the same for every product, the site and the organisation.
  assert.equal(
    kit.get('readme-kit/footer.md'),
    '<!-- readme-kit:footer:begin — paste this block once, at the end of the README, and never again. Do not edit it. -->\n' +
      '<p align="center"><a href="https://gizmo-works.example.org/">gizmo-works.example.org</a> · <a href="https://github.com/Gizmo-Works">Gizmo-Works on GitHub</a></p>\n' +
      '<!-- readme-kit:footer:end -->\n',
  );
  // The guide, in English.
  const guide = kit.get('readme-kit/README.md');
  assert.ok(guide.includes('# The guide of a member of Gizmo-Works\n') && guide.includes('## 2. The sheet\n'));
  // Nothing of the files where Other-Org keeps its templates: no key names them.
  for (const [name, text] of kit) assert.ok(!text.includes('GUESSED'), `${name}: a template the configuration does not name`);

  // The URLs of the site the engine's templates cite: its root only, a file of any built site.
  const cited = new Set([...kit.values()].flatMap((t) => siteUrlsIn(t, config.site).filter((u) => !u.example).map((u) => u.path)));
  assert.deepEqual([...cited], ['index.html']);
  makeDist(join(root, 'public_html'), ['index.html']);
  const check = await urlsOf(root);
  assert.equal(check.status, 0, check.stderr);
  rmSync(root, { recursive: true, force: true });
});

// 5 -------------------------------------------------------------------------------------------------
test('5. an organisation replaces one template, the product header, by a file of that name in its folder of templates: its header, the engine\'s other templates; its kit.yml reaches every template; a folder named and absent fails', async () => {
  const root = await gizmoRoot((c) => (c.files.readmeKitTemplates = 'kit'));
  // Nothing in the folder yet but kit.yml: the engine's templates, every one.
  mkdirSync(join(root, 'kit'));
  let run = await kitOf(root);
  assert.equal(run.status, 0, run.stderr);
  const engines = readKit(join(root, KIT_DIR));
  assert.ok(engines.get('readme-kit/repos/anvil.md').startsWith('<!-- readme-kit:header:begin'));

  writeFileSync(join(root, 'kit', 'kit.yml'), 'header:\n  label: Le produit\n');
  writeFileSync(join(root, 'kit', 'product-header.md'), '---\nTemplate: our header\n---\n\n<!-- our header -->\n[{{{header.label}}}]({{{repo}}}) {{{slug}}}\n');
  run = await kitOf(root);
  assert.equal(run.status, 0, run.stderr);
  const kit = readKit(join(root, KIT_DIR));
  assert.deepEqual([...kit.keys()], [...engines.keys()]);
  for (const name of ['Anvil', 'Sprocket', 'Widget']) {
    const slug = name.toLowerCase();
    assert.equal(kit.get(`readme-kit/repos/${slug}.md`), `<!-- our header -->\n[Le produit](https://github.com/Gizmo-Works/${name}) ${slug}\n`, slug);
  }
  for (const name of ['profile/README.md', 'readme-kit/README.md', 'readme-kit/footer.md']) assert.equal(kit.get(name), engines.get(name), `${name}: the engine's`);

  // A key of kit.yml the engine gives a view itself: refused, naming it.
  writeFileSync(join(root, 'kit', 'kit.yml'), 'slug: nope\n');
  run = await kitOf(root);
  assert.equal(run.status, 1);
  assert.match(run.stderr, /readme-kit: kit\/kit\.yml: `slug` is a value the engine gives the template product-header/);
  rmSync(join(root, 'kit'), { recursive: true });
  run = command('readme-kit.mjs', root);
  assert.equal(run.status, 1);
  assert.match(run.stderr, /readme-kit: missing folder kit \(named by zurp-o-matic\.yml, `files\.readmeKitTemplates`\)/);
  rmSync(root, { recursive: true, force: true });
});

// 6 -------------------------------------------------------------------------------------------------
test('6. the engine\'s guide is the contract of a member, from the configuration: where its sheet is, each field — the engine\'s and the organisation\'s — with its type, whether it is required, its meaning and pattern; the sections and statuses; how a section, a tab or a field not listed is asked for, and on what conditions; the poster\'s formats; the manual\'s tabs and files; the header and the footer to paste — a field added to `sheetFields` is in it', async () => {
  const root = await gizmoRoot();
  assert.equal((await kitOf(root)).status, 0);
  const guide = readFileSync(join(root, KIT_DIR, 'readme-kit', 'README.md'), 'utf8');
  const has = (text) => assert.ok(guide.includes(text), `${text}\n---\n${guide}`);
  // Where the sheet is (`members`).
  has('holds its sheet, `Assets/card.yml`. The site reads these elements in `Assets/`:\n\n| Element | Place | Required |\n');
  has('| Sheet (§ 2) | `Assets/card.yml` | Yes |\n');
  // Every field, the engine's base then the organisation's, in order.
  const fields = [
    '| `name` | Yes | No | text |',
    '| `section` | Yes | No | text: one of `tools`, `toys` |',
    '| `status` | Yes | No | text: one of `draft`, `done` |',
    '| `poster` | No | No | text: path of the poster in `Assets/` (§ 3) |',
    '| `readmeImage` | No | No | text: the image the header of its README shows in place of the poster, by its path in `Assets/`, a file of one of the formats of the poster |',
    // The natures of the base (catalog/natures.mjs), optional, the natures the configuration resolves named.
    '| `kinds` | No | No | list of text: the natures of the project, each one of `hardware`, `firmware`, `software`, `web`, `custom` — an empty list declares none |',
    '| `custom` | No | No | text: what the project is, the label of the nature `custom`: written when `kinds` holds `custom`, and only then |',
    '| `url` | No | No | text: an https:// URL, the page of the project |',
    '| `docs` | No | No | text: an https:// URL, the documentation of the project where it lives |',
    '| `pages` | Yes | Yes | number |',
    '| `tags` | No | Yes | list of text |',
    '| `code` | Yes | Yes | text: a part number GW-nnnn; matches the regular expression `^GW-[0-9]{4}$` |',
  ];
  has(`| Field | Required | By language | Value |\n|---|---|---|---|\n${fields.join('\n')}\n\n`);
  has('```yaml\nname: …\nsection: …\nstatus: …\nposter: …  # optional\nreadmeImage: …  # optional\nkinds: …  # optional\ncustom: …  # optional\nurl: …  # optional\ndocs: …  # optional\npages: …\ntags: …  # optional\ncode: …\n```');
  // The sections, in their order, and the statuses.
  has('| `section:` | `tools`, `toys` |\n| `status:` | `draft`, `done` |\n\nThe sections are in the order of the catalog.');
  // What is not listed yet: the four conditions a section, a tab or a field is admitted on, who judges,
  // and what the person responsible for the organisation decides; the sections and the tabs lead to it.
  has('| Typo | Correct the sheet |\n| Section or status the project wants | Ask for it, as below |\n\n### Asking for a section, a tab or a field\n');
  has('Ask Gizmo-Works, which keeps the site, for a section, a tab of the manual (§ 4) or a field of the sheet\nthat this guide does not list. The three are judged alike, on four conditions:\n\n| Condition | Meaning |\n|---|---|\n');
  for (const condition of [
    '| New | It does not exist already under another name. If it does, use that one |\n',
    '| General name | It can serve other products than the one that asks |\n',
    '| Titles | The titles the site shows it under exist in every language of the site |\n',
    '| Fixed place | Its place is fixed once and for all, the same everywhere |\n',
  ]) has(condition);
  for (const decided of [
    '| New section, tab or field | Gizmo-Works, on the four conditions |\n',
    '| New status | The person responsible for Gizmo-Works |\n',
    '| Section a product is placed in | Its sheet. The person responsible for Gizmo-Works has the last word |\n',
    '| Refusal the project contests | The person responsible for Gizmo-Works |\n',
  ]) has(decided);
  has('To have another tab, ask for it (§ 2).\n');
  // The poster's formats: those the engine accepts (catalog/schema.mjs).
  const formats = guide.match(/^\| Formats \| ([^\n]+) \|$/m)[1].split(', ').map((f) => f.replace(/^`\.|`$/g, ''));
  assert.deepEqual(formats, ['png', 'jpg', 'jpeg', 'webp', 'avif']);
  for (const f of formats) assert.ok(POSTER_EXT.test(`poster.${f}`), f);
  // A poster not declared, permitted, apart from one declared that cannot be shown, a fault (§ 3).
  has('| No `poster:` in the sheet | Product published without a poster. The header shows the image of `readmeImage:`, or none | Notice, with the field: permitted |\n');
  has('| File of `poster:` absent, out of `Assets/`, of another format, or not an image | Product published without a poster. The header shows the image of `readmeImage:`, or none | Fault, with the field |\n');
  // The image of the README header: its use, its fallback, and when the header is pasted again.
  has("| `readmeImage:` | Shown by the header of the product's README in place of the poster, and larger");
  has('The header shows the poster, or no image without a poster |');
  has('| `readmeImage:` added, changed or removed | Paste it again | Nothing to do |\n');
  has('| `poster:` added, changed or removed, in a sheet without `readmeImage:` | Paste it again | Nothing to do |\n');
  // The manual: the name of a file, every name delivered; the tabs the site shows, in order.
  has('holds Markdown files named `Assets/docs/<name>.<lang>.md`, one per\nname and per language.');
  has('in this order:\n\n| File | Tab |\n|---|---|\n| `Assets/docs/intro.<lang>.md` | `intro` |\n| `Assets/docs/howto.<lang>.md` | `howto` |\n\n');
  has('| File of `Assets/docs/` | Result |\n');
  has('| `<name>.<lang>.md`, any other name | Given to the site, which chooses what it does with it |\n');
  has('| Any other `.md` file | Left out. The report of the build says so |\n');
  assert.doesNotMatch(guide, /named otherwise is left out/, 'a file of another name is no longer said to be left out');
  // The header and the footer, how to paste them: each product's header file, the footer block as written.
  has('| Anvil | [`repos/anvil.md`](repos/anvil.md) |\n| Widget | [`repos/widget.md`](repos/widget.md) |\n| Sprocket | [`repos/sprocket.md`](repos/sprocket.md) |\n\n');
  has(`\`\`\`\`markdown\n${readFileSync(join(root, KIT_DIR, 'readme-kit', 'footer.md'), 'utf8').trim()}\n\`\`\`\`\n`);
  assert.doesNotMatch(guide, /Files attached to a release|Selects the release|Files of the root/, 'no artifacts nor root files declared: none said');

  // A field added to the configuration (optional: the products read stay valid) is in the guide.
  assert.ok(!guide.includes('`weight`'));
  const file = join(root, CONFIG_FILE);
  const config = yaml.load(readFileSync(file, 'utf8'));
  config.sheetFields.weight = { type: 'number', optional: true };
  config.sheetFields.layers = { type: 'list', items: { type: 'list', items: { type: 'list', items: { type: 'text' } } }, optional: true };
  config.artifacts = { kinds: { crate: { match: '*.crate', fetch: 'download' }, notes: { match: 'NOTES.txt', fetch: 'link' } }, select: ['crate'] };
  config.repoFiles = ['CHANGELOG.md'];
  // A nature the organisation adds (`natures`): named among those `kinds` may hold.
  config.natures = { ...config.natures, robot: { requires: [{ manual: 'assembly' }] } };
  writeFileSync(file, yaml.dump(config));
  await readAndSnapshot({ root, env: SIMULATOR });
  const run = await kitOf(root);
  assert.equal(run.status, 0, run.stderr);
  const after = readFileSync(join(root, KIT_DIR, 'readme-kit', 'README.md'), 'utf8');
  const withRobot = fields.map((f) => f.replace('`web`, `custom`', '`web`, `custom`, `robot`'));
  assert.notDeepEqual(withRobot, fields);
  // A list at any depth: every level of its items said, the fourth one too.
  assert.ok(after.includes(`${withRobot.join('\n')}\n| \`weight\` | No | Yes | number |\n| \`layers\` | No | Yes | list of list of list of text |\n\n`), after);
  assert.ok(after.includes('| File | Handling | Selects the release |\n|---|---|---|\n| `*.crate` | Read by the site | Yes |\n| `NOTES.txt` | Linked where GitHub serves it | No |\n'), after);
  assert.ok(after.includes('### Files of the root\n\n| File at the root of the repository | Handling |\n|---|---|\n| `CHANGELOG.md` | Read by the site, when it is there |\n'), after);
  assert.doesNotMatch(after, /To be installable/, 'the install tool not declared: its section not said');

  // The kinds of the install tool declared (install/install.mjs, INSTALL_ARTIFACTS): the guide says
  // what a member attaches to a release to be installable — the files, the manifest's rules, the
  // version of ESP Web Tools and its chip families, the bench.
  config.artifacts = { kinds: { ...config.artifacts.kinds, ...INSTALL_ARTIFACTS.kinds }, select: [...config.artifacts.select, ...INSTALL_ARTIFACTS.select] };
  writeFileSync(file, yaml.dump(config));
  await readAndSnapshot({ root, env: SIMULATOR });
  const installRun = await kitOf(root);
  assert.equal(installRun.status, 0, installRun.stderr);
  const installable = readFileSync(join(root, KIT_DIR, 'readme-kit', 'README.md'), 'utf8');
  const says = (text) => assert.ok(installable.includes(text), `${text}\n---\n${installable}`);
  says('### To be installable\n\nA product is installable from the site when the release read carries at least one of `manifest.json`,\n`*.hex` and `*.img.xz`.');
  for (const row of ['| ESP | `manifest.json`, and one merged image per chip, `*.bin`', '| STM32 | `*.hex` |', '| Raspberry Pi | `*.img.xz` |']) says(row);
  says(`format of [ESP Web Tools](https://github.com/esphome/esp-web-tools) ${ESP_WEB_TOOLS_VERSION}, the version the site loads`);
  says(`| \`chipFamily\` of a build | One of ${ESP_CHIP_FAMILIES.map((f) => `\`${f}\``).join(', ')} |\n`);
  says('| Web bench, optional | One `*_bench.html`');
  says('| `manifest.json` | Read by the site | Yes |\n');
  // Some of its kinds declared otherwise than the tool reads them: the kit fails, naming each.
  config.artifacts.kinds.bench = { match: '*.html', fetch: 'download' };
  config.artifacts.kinds.img = { match: '*.img.xz', fetch: 'download' };
  writeFileSync(file, yaml.dump(config));
  await readAndSnapshot({ root, env: SIMULATOR });
  const refused = await kitOf(root);
  assert.notEqual(refused.status, 0);
  assert.match(refused.stderr, /`artifacts\.kinds\.bench\.match`: "\*\.html", the install tool reads "\*_bench\.html"/);
  assert.match(refused.stderr, /`artifacts\.kinds\.img\.fetch`: "download", the install tool reads "link"/);
  rmSync(root, { recursive: true, force: true });
});

// 7 -------------------------------------------------------------------------------------------------
test('7. a field absent from a product is empty in the README kit: never the value of a key of the same name higher in the context — the site\'s tagline in the organisation README', async () => {
  // A site whose `tagline` is optional, and a Lantern without one: the org README's table shows
  // `{{tagline}}` for each product, inside a view that holds the site's `tagline`.
  const root = acmeRoot(
    (c) => {
      c.sheetFields.tagline.optional = true;
      Object.assign(c.files, { readmeKitTemplates: 'kit', readmeKitSiteTexts: 'texts/site.yml' });
    },
    (sim) => {
      const sheet = join(sim, 'repos', 'Lantern', 'hardware', 'product.yml');
      const text = readFileSync(sheet, 'utf8');
      assert.match(text, /\ntagline: [^\n]+\n/);
      writeFileSync(sheet, text.replace(/\ntagline: [^\n]+\n/, '\n'));
    },
  );
  const siteTagline = 'Tools that outlast their owners.';
  mkdirSync(join(root, 'texts'));
  writeFileSync(join(root, 'texts', 'site.yml'), yaml.dump({ name: 'Acme-Tools', tagline: siteTagline }));
  mkdirSync(join(root, 'kit'));
  writeFileSync(join(root, 'kit', 'org-readme.md'), '---\nTemplate: ours\n---\n\n# {{{org}}}\n\n*{{{tagline}}}*\n\n{{#sections}}\n{{> projects}}\n{{/sections}}\n');
  writeFileSync(join(root, 'kit', 'projects-table.md'), '---\nTemplate: ours\n---\n\n<table>\n{{#products}}\n<tr><td><b><a href="{{{repo}}}">{{name}}</a></b> — {{tagline}} <a href="{{{repo}}}">source</a></td></tr>\n{{/products}}\n</table>\n');
  const { products, problems } = await built(root);
  const skipped = kindByRepo(problems, 'product-skipped');
  assert.deepEqual(skipped, []);
  const lantern = products.find((p) => p.slug === 'lantern');
  assert.ok(lantern && !('tagline' in lantern), 'Lantern has no tagline');
  const run = await kitOf(root);
  assert.equal(run.status, 0, run.stderr);
  const org = readFileSync(join(root, KIT_DIR, 'profile', 'README.md'), 'utf8');
  assert.ok(org.includes(`*${siteTagline}*`), 'the site’s tagline is in the view, at the top of the org README');
  const row = (p) => org.split('<tr>').find((r) => r.includes(`>${p.name}</a></b>`));
  assert.ok(row(lantern).includes(`>Lantern</a></b> —  <a href="${lantern.repo}">`), 'Lantern’s tagline: empty');
  assert.ok(!row(lantern).includes(siteTagline), 'not the site’s');
  const html = (t) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  for (const p of products.filter((q) => q !== lantern)) assert.ok(row(p).includes(`</a></b> — ${html(p.tagline)} <a href=`), `${p.slug}: its own tagline`);
  rmSync(root, { recursive: true, force: true });
});

// 8 ------------------------------------------------------------------------------------------------
test(`8. the signal workflow: written from the engine's template when the site's repository is known — deduced from a site <org>.github.io, or declared (\`siteRepo\`) —, sending \`${EVENT}\` to it at a release and at a push to main touching a file the engine reads of a member — and only then —, the guide saying each path; not written, and said, when it is unknown; an organisation replaces it by a file of the same name`, async () => {
  // Deduced: the site is the organisation's GitHub Pages site.
  let root = await gizmoRoot((c) => (c.site = 'https://gizmo-works.github.io'));
  assert.equal(readConfig(root).siteRepo, 'Gizmo-Works/gizmo-works.github.io');
  let run = await kitOf(root);
  assert.equal(run.status, 0, run.stderr);
  let kit = readKit(join(root, KIT_DIR));
  assert.deepEqual([...kit.keys()], ['profile/README.md', 'readme-kit/Assets/card.yml.example', 'readme-kit/README.md', SCRIPT, PUBLISHED_CONFIG, 'readme-kit/footer.md', CHECK_STEP, SKELETON, 'readme-kit/repos/anvil.md', 'readme-kit/repos/sprocket.md', 'readme-kit/repos/widget.md', KIT_CHECK, `readme-kit/${FILE}`]);
  const workflow = kit.get(`readme-kit/${FILE}`);
  assert.ok(workflow.includes(`        run: gh api repos/Gizmo-Works/gizmo-works.github.io/dispatches -f event_type=${EVENT}\n`), workflow);
  assert.ok(workflow.includes(`          GH_TOKEN: \${{ secrets.${SECRET} }}\n`), 'GitHub\'s expression as written');
  assert.ok(workflow.startsWith(`# ${WORKFLOW} — copied as is from readme-kit/${FILE} of Gizmo-Works/.github`), workflow);
  const parsed = yaml.load(workflow);
  assert.deepEqual(parsed.on, {
    release: { types: ['published', 'unpublished', 'deleted'] },
    push: {
      branches: ['main'],
      paths: ['Assets/**', 'LICEN[CS]E*', '[Ll]icen[cs]e*', 'UNLICENSE*', '[Uu]nlicense*', 'COPYING*', '[Cc]opying*', 'README.md', WORKFLOW, MEMBER_CI],
    },
    workflow_dispatch: null,
  });
  assert.deepEqual(parsed.on.push.paths, watchedPaths(readConfig(root)), 'the paths the engine watches, as is');
  // A push to main that changes only one file, through the filter as GitHub evaluates it: every
  // file the engine reads of a member passes — its assets, its licence, its README, the workflow, its
  // CI —, a file it does not read does not; a push that changes one of each passes.
  const paths = parsed.on.push.paths;
  for (const file of ['Assets/card.yml', 'Assets/pic.png', 'Assets/docs/intro.en.md', 'Assets/docs/img/a.png', ...LICENSE_NAMES, 'README.md', WORKFLOW, MEMBER_CI]) {
    assert.equal(pushPasses(paths, [file]), true, `a push that changes only ${file} signals`);
  }
  for (const file of ['src/main.c', 'docs/x.md', 'docs/README.md', 'docs/LICENSE', 'Assets.md', 'AssetsOld/card.yml', 'NOTICE', 'CHANGELOG.md', '.github/workflows/ci.yml', '.gitea/workflows/other.yml']) {
    assert.equal(pushPasses(paths, [file]), false, `a push that changes only ${file} does not signal`);
  }
  assert.equal(pushPasses(paths, ['src/main.c', 'LICENSE']), true);
  assert.deepEqual(parsed.permissions, {});
  assert.equal(parsed.jobs.signal.steps.length, 1);
  // Every URL of the site it cites: the root (kit-urls.mjs checks it like the rest of the kit).
  assert.deepEqual(siteUrlsIn(workflow, 'https://gizmo-works.github.io').map((u) => u.path), ['index.html']);
  // The guide says to copy it, where, and what the build checks.
  let guide = kit.get('readme-kit/README.md');
  assert.ok(guide.includes(`| [\`${FILE}\`](${FILE}) | Signal workflow of every product repository (§ 7) |\n`), guide);
  assert.ok(guide.includes(`Copy [\`${FILE}\`](${FILE}) once, as is, to \`${WORKFLOW}\` in the product repository`), guide);
  assert.ok(guide.includes(`| Event sent | \`${EVENT}\` |\n| Sent to | [Gizmo-Works/gizmo-works.github.io](https://github.com/Gizmo-Works/gizmo-works.github.io) |\n| Organisation secret | \`${SECRET}\`,`), guide);
  assert.ok(guide.includes(`| \`${WORKFLOW}\` | Absent, or different from [\`${FILE}\`](${FILE}) |\n`), guide);
  // What a push must change to send it: the paths of the workflow, each one, in its order, in § 7.
  const s7 = guide.slice(guide.indexOf('## 7. '), guide.indexOf('\n## 8. '));
  assert.ok(s7.includes('| Sent at a push to `main` | When it changes a file of one of the paths below') && s7.includes('| In a path, as in the `paths` of a workflow of GitHub Actions | Matches |\n'), s7);
  assert.ok(s7.includes(`| Paths | ${paths.map((p) => `\`${p}\``).join(', ')} |\n`), s7);
  rmSync(root, { recursive: true, force: true });

  // Declared: a site served elsewhere, its repository in the configuration; with the files of the
  // root the organisation reads, which a push must touch to signal too.
  root = await gizmoRoot((c) => ((c.siteRepo = 'Gizmo-Works/www'), (c.repoFiles = ['CHANGELOG.md'])));
  assert.equal(readConfig(root).siteRepo, 'Gizmo-Works/www');
  run = await kitOf(root);
  assert.equal(run.status, 0, run.stderr);
  kit = readKit(join(root, KIT_DIR));
  assert.ok(kit.get(`readme-kit/${FILE}`).includes(`run: gh api repos/Gizmo-Works/www/dispatches -f event_type=${EVENT}\n`));
  const declared = yaml.load(kit.get(`readme-kit/${FILE}`)).on.push.paths;
  assert.deepEqual(declared, ['Assets/**', 'CHANGELOG.md', ...LICENSE_PATHS, 'README.md', WORKFLOW, MEMBER_CI]);
  assert.equal(pushPasses(declared, ['CHANGELOG.md']), true, 'a file of the root the organisation reads signals');
  assert.equal(pushPasses(declared, ['docs/CHANGELOG.md']), false, 'the same name in a folder does not');
  assert.ok(kit.get('readme-kit/README.md').includes(`| Paths | ${declared.map((p) => `\`${p}\``).join(', ')} |\n`), 'the guide says them');
  rmSync(root, { recursive: true, force: true });

  // Unknown: a site served elsewhere, nothing declared — no workflow, the kit says so, the guide too.
  root = await gizmoRoot();
  assert.equal(readConfig(root).siteRepo, null);
  run = await kitOf(root);
  assert.equal(run.status, 0, run.stderr);
  kit = readKit(join(root, KIT_DIR));
  assert.ok(!kit.has(`readme-kit/${FILE}`), 'no signal workflow');
  assert.match(run.stdout, /README kit: no signal workflow written — the site's repository is unknown: https:\/\/gizmo-works\.example\.org is not Gizmo-Works's GitHub Pages site \(<org>\.github\.io\), and zurp-o-matic\.yml declares no `siteRepo`\n/);
  guide = kit.get('readme-kit/README.md');
  assert.ok(guide.includes('The kit writes no signal workflow: the repository of the site, <https://gizmo-works.example.org/>, is not known to it.'), guide);
  assert.ok(!guide.includes(FILE), 'no workflow named');
  rmSync(root, { recursive: true, force: true });

  // A `siteRepo` that is no owner/name is refused, naming the key.
  for (const bad of ['www', 'Gizmo-Works/', '/www', 'a/b/c', 42]) {
    assert.throws(() => parseConfig({ ...structuredClone(GIZMO), siteRepo: bad }, { root: '/r' }), /`siteRepo`: .* is not a repository owner\/name/, String(bad));
  }

  // The organisation replaces it by a signal-workflow.md of its own: its delimiters, its text.
  root = await gizmoRoot((c) => ((c.site = 'https://gizmo-works.github.io'), (c.files.readmeKitTemplates = 'kit')));
  mkdirSync(join(root, 'kit'));
  writeFileSync(join(root, 'kit', 'signal-workflow.md'), '---\nTemplate: ours\n---\n\n{{=<% %>=}}\n# ours <%&siteUrl%>/ → <%&siteRepo%> ${{ github.sha }}\n');
  run = await kitOf(root);
  assert.equal(run.status, 0, run.stderr);
  assert.equal(readKit(join(root, KIT_DIR)).get(`readme-kit/${FILE}`), '# ours https://gizmo-works.github.io/ → Gizmo-Works/gizmo-works.github.io ${{ github.sha }}\n');
  rmSync(root, { recursive: true, force: true });
});

// 9 ------------------------------------------------------------------------------------------------
test('9. the members against the kit, after it: a signal workflow absent or different, a README absent, without a block or with a block edited — each a notice naming the repository and the file or the block; as is, nothing; in the log, the job summary and at the end of the build\'s report, which the deployment publishes — all of them, past the annotations GitHub shows for a step, the last annotation counting the others and naming that report; never a failure, strict included', async () => {
  const root = await gizmoRoot((c) => ((c.site = 'https://gizmo-works.github.io'), (c.strict = true)));
  const sim = join(root, 'sim', 'repos');
  const summary = join(root, 'summary.md');
  const ACTIONS = { ...process.env, GITHUB_ACTIONS: 'true', GITHUB_STEP_SUMMARY: summary };
  const LABEL = 'member out of step with the README kit (product published) — ';
  const said = (stdout) => stdout.split('\n').filter((l) => l.startsWith(`  ${LABEL}`)).map((l) => l.slice(l.indexOf(' — ') + 3));
  const annotations = (stdout) => stdout.split('\n').filter((l) => l.startsWith('::warning ')).map((l) => l.slice('::warning title=catalog::'.length));
  const reportFile = join(root, REPORT_FILE);
  const published = `https://github.com/${readConfig(root).orgReadmeRepo}/blob/HEAD/zurp-o-matic/report.md`;
  assert.equal(published, 'https://github.com/Gizmo-Works/.github/blob/HEAD/zurp-o-matic/report.md');
  const sectionOf = (notices) => `## Members against the README kit\n\n3 member(s) checked against the README kit — the header and the footer blocks of their README.md, their signal workflow against readme-kit/${FILE}, and their CI for the line of the check of ${CHECK_STEP}: ${notices.length} notice(s), nothing left out of the publication.\n\n### Members out of step with the README kit (the product is published)\n\n${notices.map((m) => `- ${m}`).join('\n')}\n\n`;

  // No member holds anything yet: every one said, four times; the kit written, exit 0 (strict).
  // No report of the build beside the snapshot: the notices are written in none, and it is said.
  let run = await kitOf(root, ACTIONS);
  assert.equal(run.status, 0, run.stderr);
  assert.ok(
    run.stdout.includes(
      `\n3 member(s) checked against the README kit — the header and the footer blocks of their README.md, their signal workflow against readme-kit/${FILE}, and their CI for the line of the check of ${CHECK_STEP}: 12 notice(s), nothing left out of the publication\n`,
    ),
    run.stdout,
  );
  const all = ['Anvil', 'Sprocket', 'Widget'].flatMap((r) => [
    `repository ${r}: no ${WORKFLOW} — the site is not signalled when the repository changes; copy readme-kit/${FILE} of the README kit there, as is`,
    noLine(r),
    `repository ${r}: no README.md — its header block (readme-kit/repos/${r.toLowerCase()}.md of the README kit) is not pasted`,
    `repository ${r}: no README.md — its footer block (readme-kit/footer.md of the README kit) is not pasted`,
  ]);
  assert.deepEqual(said(run.stdout), all, 'the log: every notice, in full');
  assert.ok(run.stdout.includes(`README kit: the notices of the members are written in no report — no ${SNAPSHOT_DIR}/report.md (written by the build, beside its snapshot)\n`), run.stdout);
  assert.ok(!existsSync(reportFile), 'no report made up');
  // 12 notices, 10 annotations: the first 9, then the count of the 3 others — the log and the job summary hold them.
  const capped = (where) => [...all.slice(0, 9).map((m) => `${LABEL}${m}`), `3 more warning(s) not annotated — GitHub shows 10 per step; all 12, each in full, are ${where}`];
  assert.deepEqual(annotations(run.stdout), capped('in the log of this step and the job summary'));

  // The build's report beside the snapshot: the notices at its end, all 12, member by member; the last
  // annotation names it, published. The kit run once more replaces them, never adds them twice.
  const BUILT = '## Catalog of this build\n\nThe report of the build, as it wrote it.\n\n';
  writeFileSync(reportFile, BUILT);
  for (let i = 0; i < 2; i++) {
    run = await kitOf(root, ACTIONS);
    assert.equal(run.status, 0, run.stderr);
    assert.equal(readFileSync(reportFile, 'utf8'), BUILT + sectionOf(all), 'the report: every notice, in full');
    assert.deepEqual(annotations(run.stdout), capped(`in the report the deployment publishes, ${published}`));
  }
  const ref = readKit(join(root, KIT_DIR));
  const workflow = ref.get(`readme-kit/${FILE}`);
  const footer = ref.get('readme-kit/footer.md');
  const header = (slug) => ref.get(`readme-kit/repos/${slug}.md`);
  const line = checkLine(checkSource('Gizmo-Works/.github'));
  assert.ok(ref.get(CHECK_STEP).includes(`  run: |\n    ${line}\n`), 'the step of the kit shows the line');

  // Anvil holds them as is; Sprocket edited its header and its workflow (a comment), and has no
  // footer; Widget has no header and edited its footer, and no workflow.
  const write = (repo, path, text) => {
    mkdirSync(dirname(join(sim, repo, path)), { recursive: true });
    writeFileSync(join(sim, repo, path), text);
  };
  write('Anvil', 'README.md', `${header('anvil')}\n# Anvil\n\nWritten by hand.\n\n${footer}`);
  write('Anvil', WORKFLOW, workflow);
  // Anvil's CI holds the line, in a block of its own steps; Sprocket's, the line edited; Widget has no CI.
  write('Anvil', MEMBER_CI, `name: CI\non: [push]\njobs:\n  test:\n    runs-on: shell\n    steps:\n      - uses: actions/checkout@v4\n      - name: Suite\n        run: |\n          npm test\n          ${line}\n`);
  write('Sprocket', MEMBER_CI, `jobs:\n  test:\n    steps:\n      - run: ${line.replace('60000', '6000')}\n`);
  assert.ok(header('sprocket').includes('width="420"'));
  write('Sprocket', 'README.md', `${header('sprocket').replace('width="420"', 'width="300"')}\n# Sprocket\n`);
  write('Sprocket', WORKFLOW, workflow.replace('# ', '#  '));
  assert.ok(footer.includes(' · '));
  write('Widget', 'README.md', `# Widget\n\n${footer.replace(' · ', ' - ')}`);
  const before = JSON.stringify([...readKit(sim)]);
  // The build reads them again (strict: nothing of the catalog fails it), the kit compares.
  const { snapshot, memberFiles } = await readAndSnapshot({ root, env: SIMULATOR });
  assert.deepEqual(snapshot.problems, [], 'the read: no problem, nothing of the kit in the snapshot');
  assert.ok(!readFileSync(join(root, SNAPSHOT_FILE), 'utf8').includes('Written by hand'), 'the READMEs are not in the snapshot');
  assert.deepEqual(memberFiles.members.map((m) => [m.repo, m.files['README.md'] !== null, m.files[WORKFLOW] !== null, m.check]), [['Anvil', true, true, MEMBER_CI], ['Sprocket', true, true, null], ['Widget', true, false, null]]);
  assert.deepEqual(JSON.parse(readFileSync(join(root, SNAPSHOT_DIR, MEMBER_FILES_NAME), 'utf8')), memberFiles, 'kept beside the snapshot');
  // The build writes its report again, beside the snapshot (a site's astro.config.mjs).
  assert.ok(!existsSync(reportFile), 'the build starts its folder anew');
  writeFileSync(reportFile, BUILT);
  rmSync(summary, { force: true });
  // As a step of the deployment runs it: a process, in the environment of GitHub Actions.
  run = command('readme-kit.mjs', root, ACTIONS);
  assert.equal(run.status, 0, run.stderr);
  const expected = [
    `repository Sprocket: ${WORKFLOW} differs from readme-kit/${FILE} of the README kit — copy it again, as is`,
    noLine('Sprocket'),
    'repository Sprocket, README.md: its header block differs from readme-kit/repos/sprocket.md of the README kit — paste it again, as is',
    'repository Sprocket, README.md: no footer block — paste readme-kit/footer.md of the README kit once, as is',
    `repository Widget: no ${WORKFLOW} — the site is not signalled when the repository changes; copy readme-kit/${FILE} of the README kit there, as is`,
    noLine('Widget'),
    'repository Widget, README.md: no header block — paste readme-kit/repos/widget.md of the README kit once, as is',
    'repository Widget, README.md: its footer block differs from readme-kit/footer.md of the README kit — paste it again, as is',
  ];
  // The log: the count, a line per notice, a `::warning::` annotation each (8, under the cap: no
  // count); Anvil, as is, says nothing.
  assert.match(run.stdout, /\n3 member\(s\) checked against the README kit — .*: 8 notice\(s\), nothing left out of the publication\n/);
  assert.deepEqual(said(run.stdout), expected);
  for (const m of expected) assert.ok(run.stdout.includes(`::warning title=catalog::member out of step with the README kit (product published) — ${m}\n`), m);
  assert.deepEqual(annotations(run.stdout), expected.map((m) => `${LABEL}${m}`));
  assert.ok(!run.stdout.includes('repository Anvil'), 'Anvil holds the kit as is');
  // The report: the 8 in place of the 12.
  assert.equal(readFileSync(reportFile, 'utf8'), BUILT + sectionOf(expected));
  // The job summary: the section, a line per notice.
  const md = readFileSync(summary, 'utf8');
  assert.ok(md.startsWith('## Members against the README kit\n\n3 member(s) checked against the README kit'), md);
  assert.ok(md.includes(`### Members out of step with the README kit (the product is published)\n\n${expected.map((m) => `- ${m}`).join('\n')}\n`), md);
  // The engine wrote nothing in the members.
  assert.equal(JSON.stringify([...readKit(sim)]), before, 'the member repositories unchanged');

  // Every member as the kit gives it: no notice — the build's report left as it wrote it, byte for
  // byte, no annotation.
  for (const [repo, slug] of [['Sprocket', 'sprocket'], ['Widget', 'widget']]) {
    write(repo, 'README.md', `${header(slug)}\n# ${repo}\n\n${footer}`);
    write(repo, WORKFLOW, workflow);
    write(repo, MEMBER_CI, `jobs:\n  test:\n    steps:\n      - run: ${line}\n`);
  }
  await readAndSnapshot({ root, env: SIMULATOR });
  writeFileSync(reportFile, BUILT);
  run = await kitOf(root, ACTIONS);
  assert.equal(run.status, 0, run.stderr);
  assert.match(run.stdout, /\n3 member\(s\) checked against the README kit — .*: 0 notice\(s\), nothing left out of the publication\n/);
  assert.deepEqual(annotations(run.stdout), []);
  assert.equal(readFileSync(reportFile, 'utf8'), BUILT, 'the build\'s report, as it wrote it');

  // A notice: nothing left out, never in the strict mode's kinds.
  assert.equal(KINDS['member-kit'], 'notice');
  assert.equal(failsStrict(problem('member-kit', { repo: 'x', message: 'm' })), false);
  rmSync(root, { recursive: true, force: true });
});

// 10 -----------------------------------------------------------------------------------------------
test('10. what the build reads of a member for the kit: its README.md, its signal workflow, then its workflows until one holds the line of the check — three GET of the contents endpoint when it is in the kit\'s workflow, four in .gitea/workflows/ci.yml, the folders listed only when it is in neither; a 404 absent, a folder too; a block is the same, edited (its first or last line held) or absent; the line of the check is in a workflow as written, anywhere, or not', async () => {
  const line = checkLine(checkSource('Gizmo-Works/.github'));
  /**
   * What the build reads of Anvil on GitHub, its files `files` (path: text): the paths it asks for, in
   * order, and the member as it keeps it. The contents endpoint answers a folder as a list, 404 when absent.
   */
  const reading = async (files) => {
    const asked = [];
    const fetchImpl = async (url, init = {}) => {
      assert.equal(init.method ?? 'GET', 'GET');
      const path = decodeURIComponent(new URL(url).pathname).replace('/repos/Gizmo-Works/Anvil/contents/', '');
      asked.push(path);
      if (Object.hasOwn(files, path)) return new Response(files[path]);
      const inside = [...new Set(Object.keys(files).filter((f) => f.startsWith(`${path}/`)).map((f) => f.slice(path.length + 1).split('/')[0]))];
      if (!inside.length) return new Response('{"message":"Not Found"}', { status: 404 });
      return Response.json(inside.map((name) => ({ name, type: Object.hasOwn(files, `${path}/${name}`) ? 'file' : 'dir' })));
    };
    const backend = githubBackend({ org: 'Gizmo-Works', fetchImpl });
    const { paths, members } = await readMemberFiles(backend, [{ slug: 'anvil', repo: 'https://github.com/Gizmo-Works/Anvil' }], line);
    assert.deepEqual(paths, ['README.md', WORKFLOW]);
    assert.equal(members.length, 1);
    assert.equal(backend.requests, asked.length);
    assert.equal(new Set(asked).size, asked.length, `no path asked for twice: ${asked}`);
    return { asked, member: members[0] };
  };
  const BASE = ['README.md', WORKFLOW];
  const USUAL = [...BASE, CHECK_WORKFLOW, MEMBER_CI];
  const [GITHUB, GITEA] = WORKFLOW_DIRS;
  const run = `steps:\n  - run: ${line}\n`;
  const others = { [`${GITHUB}/a.yml`]: 'name: a\n', [`${GITEA}/a.yml`]: 'name: a\n' };
  for (const [what, files, asked, check] of [
    ['nothing: each folder absent', {}, [...USUAL, GITHUB, GITEA], null],
    ['the kit\'s workflow', { ...others, [CHECK_WORKFLOW]: run }, [...BASE, CHECK_WORKFLOW], CHECK_WORKFLOW],
    ['.gitea/workflows/ci.yml', { ...others, [MEMBER_CI]: run }, USUAL, MEMBER_CI],
    ['the signal workflow, read already', { ...others, [WORKFLOW]: run }, BASE, WORKFLOW],
    ['a .yaml of GitHub: nothing read after it', { ...others, [`${GITHUB}/b.yaml`]: run, [`${GITHUB}/c.yml`]: 'x' }, [...USUAL, GITHUB, `${GITHUB}/a.yml`, `${GITHUB}/b.yaml`], `${GITHUB}/b.yaml`],
    ['a .yml of Gitea', { [WORKFLOW]: 'x', [MEMBER_CI]: 'x', [`${GITEA}/b.yml`]: run }, [...USUAL, GITHUB, GITEA, `${GITEA}/b.yml`], `${GITEA}/b.yml`],
    ['no workflow: another extension, a folder', { [`${GITHUB}/a.yml.txt`]: run, [`${GITHUB}/x.yml/a.yml`]: run, [`${GITEA}/README.md`]: run }, [...USUAL, GITHUB, GITEA], null],
  ]) {
    const read = await reading({ 'README.md': '# x\n', ...files });
    assert.deepEqual(read.asked, asked, `${what}: the requests`);
    assert.deepEqual(read.member, { slug: 'anvil', repo: 'Anvil', files: { 'README.md': '# x\n', [WORKFLOW]: files[WORKFLOW] ?? null }, check }, what);
  }
  const failing = async () => new Response('boom', { status: 502 });
  await assert.rejects(readMemberFiles(githubBackend({ org: 'Gizmo-Works', fetchImpl: failing }), [{ slug: 'anvil', repo: 'https://github.com/Gizmo-Works/Anvil' }], line), /HTTP 502/, 'a failed read fails the build, like every read');

  const block = '\n<!-- begin -->\n<p>a</p>\n<!-- end -->\n';
  assert.equal(blockState('# T\n<!-- begin -->\n<p>a</p>\n<!-- end -->\ntext', block), 'same');
  assert.equal(blockState('# T\n<!-- begin -->\n<p>b</p>\n<!-- end -->\n', block), 'edited');
  assert.equal(blockState('# T\n<p>a</p>\n<!-- end -->\n', block), 'edited');
  assert.equal(blockState('# T\n<!-- begin -->\n<p>a</p>\n', block), 'edited');
  assert.equal(blockState('# T\n<p>a</p>\n', block), 'absent');
  assert.equal(blockState('# T\r\n<!-- begin -->\r\n<p>a</p>\r\n<!-- end -->\r\n', block), 'edited', 'other line endings: not as is');

  // The line of the check: anywhere in the CI, as written — a `run:` of one line, a line of a block,
  // whatever the indentation and the line endings; edited, or another organisation's, it is not there.
  assert.equal(holdsCheckLine(`steps:\n  - run: ${line}\n`, line), true);
  assert.equal(holdsCheckLine(`steps:\r\n  - run: |\r\n        echo go\r\n        ${line}   \r\n`, line), true);
  assert.equal(holdsCheckLine(`steps:\n  - run: ${line.replace('Gizmo-Works', 'Other-Org')}\n`, line), false);
  assert.equal(holdsCheckLine(`steps:\n  - run: ${line.slice(0, -1)}\n`, line), false);
  assert.equal(holdsCheckLine('', line), false);
  // Compared after the kit: a notice of `member-kit` per member without it, none with it. It says
  // where the line was looked for and what to copy, never that the check does not run.
  const member = (check) => ({ slug: 'anvil', repo: 'Anvil', files: { 'README.md': null, [WORKFLOW]: null }, check });
  const kit = { header: () => null, footer: null, workflow: null, check: { file: KIT_CHECK, step: CHECK_STEP } };
  assert.deepEqual(memberKitProblems([member(MEMBER_CI), member(`${GITHUB}/b.yaml`)], kit), []);
  const [notice, ...more] = memberKitProblems([member(null)], kit);
  assert.deepEqual([notice.kind, notice.repo, notice.file, notice.message, more], ['member-kit', 'Anvil', null, noLine('Anvil'), []]);
  for (const said of ['.github/workflows/', '.gitea/workflows/', KIT_CHECK, CHECK_WORKFLOW]) assert.ok(notice.message.includes(said), said);
  assert.doesNotMatch(notice.message, /not run/);
  assert.deepEqual(memberKitProblems([member(null)], { ...kit, check: null }), [], 'no line to look for, nothing said');
});

// 11 -----------------------------------------------------------------------------------------------
test('11. the kit publishes the check of a member — the file member-check/bundle.mjs writes, byte for byte — and the configuration of the organisation, its file as is, which the check reads; the step of CI and the whole workflow show the line, the same for every member, fetching from raw.githubusercontent.com; the guide says it, and the 5 minutes of the cache; a template of the step or of the workflow that does not show the line fails the kit', async () => {
  // The configuration as an organisation writes it: its comments, which no reading keeps.
  const root = acmeRoot();
  writeFileSync(join(root, CONFIG_FILE), `# The configuration of Acme-Tools, as its site keeps it.\n${readFileSync(join(root, CONFIG_FILE), 'utf8')}`);
  await readAndSnapshot({ root, env: SIMULATOR });
  let run = await kitOf(root);
  assert.equal(run.status, 0, run.stderr);
  const out = join(root, KIT_DIR);
  const config = readConfig(root);

  // The check: what bundle.mjs writes, byte for byte — from the folder this suite runs in, the one
  // holding the engine (esbuild names each module by its path from there), as the kit runs it.
  const box = mkdtempSync(join(tmpdir(), 'engine-bundle-'));
  await bundleCheck(join(box, 'check.mjs'));
  const script = readFileSync(join(out, SCRIPT));
  assert.ok(script.length > 100_000 && script.equals(readFileSync(join(box, 'check.mjs'))), 'the check of #69, byte for byte');
  assert.ok(script.toString('utf8').startsWith('// The check of a member of an organisation, by zurp-o-matic: one file, run by node alone.\n'));
  // The configuration: the organisation's file as is — the form the check reads (`--config`).
  assert.ok(readFileSync(join(out, PUBLISHED_CONFIG)).equals(readFileSync(join(root, CONFIG_FILE))), 'the configuration as is');
  assert.equal(readConfig(join(out, CHECK_DIR), join(out, PUBLISHED_CONFIG)).org, 'Acme-Tools', 'read where it is published');
  rmSync(box, { recursive: true, force: true });

  // The step: the line in a `run: |` block, the same as checkLine of the organisation's address.
  const step = readFileSync(join(out, CHECK_STEP), 'utf8');
  const source = 'https://raw.githubusercontent.com/Acme-Tools/.github/HEAD/readme-kit/check/';
  assert.equal(checkSource(config.orgReadmeRepo), source);
  const line = checkLine(source);
  assert.equal(line.split('\n').length, 1, 'one line');
  assert.ok(line.startsWith('node --input-type=module -e \'') && line.includes(`"${source}"`), line);
  assert.ok(!/api\.github\.com/.test(line), 'never the API');
  for (const repo of ['Anvil', 'Compass', 'Lantern', 'anvil']) assert.ok(!line.includes(repo), `nothing of a member (${repo})`);
  const steps = yaml.load(step);
  assert.deepEqual(steps, [{ name: 'Check of Acme-Tools', run: `${line}\n` }], step);
  assert.equal(yaml.load(`run: ${line}`).run, line, 'a plain scalar of YAML, as is');
  assert.ok(step.startsWith('# The check of Acme-Tools — the step of readme-kit/member-check.yml of Acme-Tools/.github, pasted ONCE in\n# a workflow of .github/workflows/ or .gitea/workflows/, under the `steps:`'), step);
  assert.equal(step.replace(/^#.*\n/gm, ''), `- name: Check of Acme-Tools\n  run: |\n    ${line}\n`, 'its comment aside, the step the members pasted, byte for byte');
  assert.ok(step.includes('A change of the rules reaches it within 5 minutes'), step);
  // The workflow: whole, at a push and at a pull request, reading only, no secret; the same line.
  const workflow = readFileSync(join(out, KIT_CHECK), 'utf8');
  assert.equal(dirname(CHECK_WORKFLOW), '.github/workflows');
  assert.deepEqual(yaml.load(workflow), {
    name: 'Check of Acme-Tools',
    on: { push: null, pull_request: null },
    permissions: { contents: 'read' },
    jobs: {
      check: {
        'runs-on': 'ubuntu-latest',
        steps: [
          { name: 'Checkout', uses: 'actions/checkout@v5' },
          { name: 'Setup Node', uses: 'actions/setup-node@v5', with: { 'node-version': Number(CHECK_NODE), 'package-manager-cache': false } },
          { name: 'Check of Acme-Tools', run: `${line}\n` },
        ],
      },
    },
  });
  assert.doesNotMatch(workflow, /secrets|\$\{\{/, 'no secret');
  assert.ok(workflow.startsWith(`# ${CHECK_WORKFLOW} — copied as is from readme-kit/${CHECK_FILE} of Acme-Tools/.github.\n`), workflow);
  // The guide: the workflow to copy, the step to paste, where, what it does, and the 5 minutes.
  const guide = readFileSync(join(out, 'readme-kit', 'README.md'), 'utf8');
  for (const said of [
    `| [\`${CHECK_FILE}\`](${CHECK_FILE}) | Workflow that runs the check of a member in the CI of a product repository (§ 8) |\n`,
    `| [\`${STEP}\`](${STEP}) | Step of CI that runs the same check, for a repository that already has a CI (§ 8) |\n`,
    `| On GitHub, the usual case | Copy [\`${CHECK_FILE}\`](${CHECK_FILE}) once, as is, to \`${CHECK_WORKFLOW}\` |\n`,
    '## 8. The check in the CI of a member\n',
    `1. In a workflow of \`.github/workflows/\` or \`.gitea/workflows/\`, choose a job that has checked the repository out and has \`node\` ${CHECK_NODE} or later.\n2. Paste the step of [\`${STEP}\`](${STEP}) once, under the \`steps:\` of that job:\n`,
    `\`\`\`yaml\n${step.trim()}\n\`\`\`\n`,
    `from <${source}>, GitHub's raw files, never its API.\n`,
    '| Check not fetched: no network, GitHub unreachable | Passes | Warning `NO CHECK RAN` |\n',
    'A change of the rules reaches the CI of the members within 5 minutes',
    '| `.yml` and `.yaml` files of `.github/workflows/` and `.gitea/workflows/` | None holds the line of the check (§ 8) |\n',
  ]) assert.ok(guide.includes(said), `${said}\n---\n${guide}`);

  // The organisation replaces the step's template: its text, the engine's line; without the line, refused, nothing written.
  const own = acmeRoot((c) => (c.files.readmeKitTemplates = 'kit'));
  await readAndSnapshot({ root: own, env: SIMULATOR });
  mkdirSync(join(own, 'kit'));
  writeFileSync(join(own, 'kit', 'member-check.md'), '---\nTemplate: ours\n---\n\n{{=<% %>=}}\n# Le contrôle de <%&org%> (<%&siteUrl%>/)\n- run: <%&line%>\n');
  run = await kitOf(own);
  assert.equal(run.status, 0, run.stderr);
  assert.equal(readFileSync(join(own, KIT_DIR, CHECK_STEP), 'utf8'), `# Le contrôle de Acme-Tools (https://acme-tools.github.io/)\n- run: ${line}\n`);
  writeFileSync(join(own, 'kit', 'member-check.md'), '---\nTemplate: ours\n---\n\n{{=<% %>=}}\n# Le contrôle de <%&org%> (<%&siteUrl%>/)\n- run: <%line%>\n');
  rmSync(join(own, KIT_DIR), { recursive: true, force: true });
  run = await kitOf(own);
  assert.equal(run.status, 1);
  assert.match(run.stderr, /readme-kit: kit\/member-check\.md does not show the line of the check as is/);
  assert.ok(!existsSync(join(own, KIT_DIR)), 'nothing written');
  // The keys an organisation's templates of the step and of the guide may name already: each still
  // there, under its name, with its value (a name a view does not hold fails the kit).
  const KEYS = { file: STEP, ci: MEMBER_CI, source, script: CHECK_SCRIPT, config: CHECK_CONFIG, line };
  const shown = Object.entries(KEYS).map(([k, v]) => `# ${k}=${v}\n`).join('');
  writeFileSync(join(own, 'kit', 'member-check.md'), `---\nTemplate: ours\n---\n\n{{=<% %>=}}\n${Object.keys(KEYS).map((k) => `# ${k}=<%&${k}%>\n`).join('')}`);
  writeFileSync(join(own, 'kit', 'guide.md'), `---\nTemplate: ours\n---\n\n${Object.keys(KEYS).map((k) => `# ${k}={{{check.${k}}}}\n`).join('')}{{{check.step}}}\n`);
  run = await kitOf(own);
  assert.equal(run.status, 0, run.stderr);
  assert.equal(readFileSync(join(own, KIT_DIR, CHECK_STEP), 'utf8'), shown);
  assert.equal(readFileSync(join(own, KIT_DIR, 'readme-kit', 'README.md'), 'utf8'), `${shown}${shown}`);
  rmSync(join(own, KIT_DIR), { recursive: true, force: true });
  // The template of the workflow, the same.
  for (const name of ['member-check.md', 'guide.md']) rmSync(join(own, 'kit', name));
  const ours = (tag) => writeFileSync(join(own, 'kit', 'check-workflow.md'), `---\nTemplate: ours\n---\n\n{{=<% %>=}}\n# <%&workflow%> <%&file%> <%&nodeVersion%> (<%&siteUrl%>/)\n- run: ${tag}\n`);
  ours('<%&line%>');
  run = await kitOf(own);
  assert.equal(run.status, 0, run.stderr);
  assert.equal(readFileSync(join(own, KIT_DIR, KIT_CHECK), 'utf8'), `# ${CHECK_WORKFLOW} ${CHECK_FILE} ${CHECK_NODE} (https://acme-tools.github.io/)\n- run: ${line}\n`);
  ours('<%line%>');
  rmSync(join(own, KIT_DIR), { recursive: true, force: true });
  run = await kitOf(own);
  assert.equal(run.status, 1);
  assert.match(run.stderr, /readme-kit: kit\/check-workflow\.md does not show the line of the check as is/);
  assert.ok(!existsSync(join(own, KIT_DIR)), 'nothing written');
  rmSync(own, { recursive: true, force: true });
  rmSync(root, { recursive: true, force: true });
});

// 12 -----------------------------------------------------------------------------------------------
/**
 * Runs the line as a member's CI runs it: a shell command, in the member's repository `cwd` — never
 * in a site —, asynchronously (the kit is served by this process). Its exit code and its output.
 */
const shell = (command, { cwd, env }) =>
  new Promise((done) => {
    // node first on the PATH: the one running this suite, as a member's runner has its own.
    const PATH = `${dirname(process.execPath)}:${process.env.PATH ?? ''}`;
    exec(command, { cwd, env: { ...process.env, PATH, ...env }, shell: '/bin/sh' }, (error, stdout, stderr) => done({ code: error ? error.code : 0, stdout, stderr }));
  });

test('12. the line of CI, played as a member\'s CI plays it, the kit served on 127.0.0.1 in place of raw.githubusercontent.com: a sound repository that holds what the kit gives it passes, saying nothing; one out of step with the kit passes, the gap a warning; a repository in fault fails, the check\'s log in its output; the source unreachable, or the kit not there, warns that no check ran and passes', async () => {
  const root = acmeRoot();
  await readAndSnapshot({ root, env: SIMULATOR });
  assert.equal((await kitOf(root)).status, 0);
  const out = join(root, KIT_DIR);
  const line = checkLine(checkSource('Acme-Tools/.github'));
  assert.ok(readFileSync(join(out, CHECK_STEP), 'utf8').includes(line), 'the line of the kit');

  // Member repositories, out of any site: nothing installed around them.
  const box = mkdtempSync(join(tmpdir(), 'engine-members-'));
  const member = (name, files) => {
    for (const [path, content] of Object.entries(files)) put(join(box, name, path), content);
    return join(box, name);
  };
  const broken = member('broken', acmeRepo(ACME_SHEET.replace('section: tools', 'section: [optics]')));
  // What the kit gives the member: the header and the footer of its README, its signal workflow, the line in its CI.
  assert.ok(existsSync(join(out, KIT_SIGNAL)), 'the kit writes the signal workflow');
  const kitText = (file) => readFileSync(join(out, file), 'utf8');
  // A product of the kit: the member is run under its name (GITHUB_REPOSITORY), its header block in the kit.
  const slug = readdirSync(join(out, kitHeader('x'), '..')).sort()[0].replace(/\.md$/, '');
  const README = `# Widget\n\n${kitText(kitHeader(slug))}\nWhat it is.\n\n${kitText(KIT_FOOTER)}`;
  const holding = {
    'README.md': README,
    [WORKFLOW]: kitText(KIT_SIGNAL),
    [MEMBER_CI]: `name: CI\non: push\njobs:\n  test:\n    runs-on: ubuntu-latest\n    steps:\n      - uses: actions/checkout@v4\n      - run: |\n          ${line}\n`,
  };
  const sound = member('widget', acmeRepo(`${ACME_SHEET}kinds: [hardware]\n`, { 'hardware/manual/assembly.en.md': md('## Step 1\n\nDo it.'), ...holding }));
  const drifted = member('drifted', acmeRepo(`${ACME_SHEET}kinds: [hardware]\n`, { 'hardware/manual/assembly.en.md': md('## Step 1\n\nDo it.'), ...holding, 'README.md': README.replace(kitText(KIT_FOOTER).trim(), '') }));

  // raw.githubusercontent.com/<owner>/<repo>/HEAD/<path>: the kit's file at <path>, as the deployment publishes it.
  const served = [];
  const server = createServer((req, res) => {
    served.push(req.url);
    const prefix = '/Acme-Tools/.github/HEAD/';
    const path = req.url.startsWith(prefix) ? join(out, decodeURIComponent(req.url.slice(prefix.length))) : null;
    if (path === null || !path.startsWith(out) || !existsSync(path)) {
      res.writeHead(404).end('404: Not Found');
      return;
    }
    res.writeHead(200).end(readFileSync(path));
  });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  // Closed whatever happens above: a server left listening would keep the suite running.
  const close = () => new Promise((done) => (server.closeAllConnections(), server.close(() => done())));
  const local = `http://127.0.0.1:${server.address().port}/`;
  const RAW = 'https://raw.githubusercontent.com/';
  const localLine = line.replace(RAW, local);

  // The kit the check compares with, where this server publishes it: the line is not changed for it.
  const KIT = { [KIT_VAR]: `${local}Acme-Tools/.github/HEAD/` };

  let r;
  try {
    assert.ok(line.includes(RAW), 'the line fetches from raw.githubusercontent.com');
    r = await shell(localLine, { cwd: sound, env: { GITHUB_REPOSITORY: `Acme-Tools/${slug}`, ...KIT } });
    assert.equal(r.code, 0, r.stdout + r.stderr);
    assert.equal(
      r.stdout,
      `repository ${slug}: Acme-Tools publishes at status \`done\`, and this project is \`draft\`: what its natures get wrong or lack is said in warnings, none fails the check\n0 errors, 0 warnings: the check passes\n`,
    );
    assert.deepEqual(served.slice(0, 2), [SCRIPT, PUBLISHED_CONFIG].map((f) => `/Acme-Tools/.github/HEAD/${f}`), 'the check and the configuration');
    assert.deepEqual(served.slice(2).sort(), [kitHeader(slug), KIT_FOOTER, KIT_SIGNAL].map((f) => `/Acme-Tools/.github/HEAD/${f}`).sort(), 'then the blocks and the workflow of the kit, nothing else');

    // Out of step with the kit (its footer not pasted): the gap a warning, the build's notice; it passes.
    r = await shell(localLine, { cwd: drifted, env: { GITHUB_REPOSITORY: `Acme-Tools/${slug}`, ...KIT } });
    assert.equal(r.code, 0, r.stdout + r.stderr);
    const gaps = memberKitProblems([{ slug, repo: slug, files: { 'README.md': readFileSync(join(drifted, 'README.md'), 'utf8'), [WORKFLOW]: holding[WORKFLOW] }, check: MEMBER_CI }], {
      header: (slug) => ({ file: kitHeader(slug), text: kitText(kitHeader(slug)) }),
      footer: { file: KIT_FOOTER, text: kitText(KIT_FOOTER) },
      workflow: { file: KIT_SIGNAL, text: kitText(KIT_SIGNAL) },
      check: { file: KIT_CHECK, step: CHECK_STEP },
    }).map((p) => p.message);
    assert.equal(gaps.length, 1, gaps.join('\n'));
    assert.match(gaps[0], new RegExp(`^repository ${slug}, README\\.md: (no footer block|its footer block differs)`));
    assert.ok(r.stdout.includes(`\nwarning: ${gaps[0]}\n`), r.stdout);
    assert.match(r.stdout, /\n0 errors, 1 warning: the check passes\n$/);

    // In fault: red, its name from GITHUB_REPOSITORY, not from its folder (`broken`).
    r = await shell(localLine, { cwd: broken, env: { GITHUB_REPOSITORY: 'Acme-Tools/Lamp' } });
    assert.equal(r.code, 1, 'it exits as the check: red');
    assert.ok(r.stdout.includes('error: repository Lamp (hardware/product.yml): field `section`: must be a non-empty text\n'), r.stdout);
    assert.match(r.stdout, /\n\d+ errors?, \d+ warnings?: the check fails\n$/);

    // The kit not there (an HTTP error): no check ran, said; the step passes.
    const absent = line.replace(RAW, local).replace('/readme-kit/check/', '/readme-kit/none/');
    r = await shell(absent, { cwd: broken, env: { GITHUB_REPOSITORY: 'Acme-Tools/broken' } });
    assert.equal(r.code, 0, r.stdout + r.stderr);
    assert.match(r.stdout, /^::warning title=zurp-o-matic::NO CHECK RAN - the check of the organisation could not be fetched from http:\/\/127\.0\.0\.1:\d+\/Acme-Tools\/\.github\/HEAD\/readme-kit\/none\/ \(HTTP 404 for .*member-check\.mjs\) - this step passes without it\n$/);
  } finally {
    await close();
  }
  // The source unreachable: nothing listens any more. No check ran, said; the step passes, even on a repository in fault.
  r = await shell(localLine, { cwd: broken, env: { GITHUB_REPOSITORY: 'Acme-Tools/broken' } });
  assert.equal(r.code, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /^::warning title=zurp-o-matic::NO CHECK RAN - the check of the organisation could not be fetched from http:\/\/127\.0\.0\.1:\d+\/Acme-Tools\/\.github\/HEAD\/readme-kit\/check\/ \(ECONNREFUSED\) - this step passes without it\n$/);
  assert.ok(!r.stdout.includes('error:'), 'no check ran');
  rmSync(box, { recursive: true, force: true });
  rmSync(root, { recursive: true, force: true });
});

// 13 -----------------------------------------------------------------------------------------------
/** The example of a sheet in Acme-Tools' kit: its sheet, hardware/product.yml, `.example` added. */
const EXAMPLE = 'readme-kit/hardware/product.yml.example';

/** A site root of Acme-Tools, its configuration edited by `edit`, its catalog read and its kit written: the root and the kit. */
async function acmeKit(edit = () => {}) {
  const root = acmeRoot(edit);
  await readAndSnapshot({ root, env: SIMULATOR });
  const run = await kitOf(root);
  assert.equal(run.status, 0, run.stderr);
  return { root, kit: readKit(join(root, KIT_DIR)) };
}

test('13. the example of a sheet, drawn from the schema of the organisation: every field a sheet may hold — the engine\'s base, then `sheetFields`, in order —, each under a comment of its type, whether it is required, and its pattern or the values it may take; the required ones empty, the optional ones commented out, none the engine deduces; a field added to `sheetFields`, a nature added to `natures`, are in it with no change of code', async () => {
  let { root, kit } = await acmeKit();
  const example = kit.get(EXAMPLE);
  assert.ok(example, `${EXAMPLE} in the kit`);
  // Every field, in its order, each under its rule: a required one empty, an optional one commented out.
  const fields = [
    ['# name — required; text.', 'name:'],
    ['# section — required; text: one of `tools`, `lamps`, `future`.', 'section:'],
    ['# status — required; text: one of `draft`, `future`, `done`.', 'status:'],
    ['# poster — optional; text: the path of the poster in `hardware/`, a file of one of these formats: `.png`, `.jpg`, `.jpeg`, `.webp`, `.avif`.', '# poster:'],
    ['# readmeImage — optional; text: the image the header of its README shows in place of the poster, by its path in `hardware/`, a file of one of the formats of the poster.', '# readmeImage:'],
    ['# kinds — optional; list of text: the natures of the project, each one of `hardware`, `firmware`, `software`, `web`, `custom` — an empty list declares none.', '# kinds:'],
    ['# custom — optional; text: what the project is, the label of the nature `custom`: written when `kinds` holds `custom`, and only then.', '# custom:'],
    ['# url — optional; text: an https:// URL, the page of the project.', '# url:'],
    ['# docs — optional; text: an https:// URL, the documentation of the project where it lives.', '# docs:'],
    ['# tagline — required; text.', 'tagline:'],
    ['# description — required; list of text.', 'description:'],
    ['# basedOn — optional; text.', '# basedOn:'],
    ['# accent — required; text: a #rrggbb colour — it matches the regular expression `^#[0-9a-fA-F]{6}$`.', 'accent:'],
  ];
  const body = (list) => list.map((f) => `\n${f.join('\n')}\n`).join('');
  assert.ok(example.endsWith(body(fields)), example);
  // Its head: what it is, where it is copied, the site that reads the copy.
  assert.ok(example.startsWith('# The sheet of a project of Acme-Tools — readme-kit/hardware/product.yml.example of Acme-Tools/.github, regenerated at each\n# deployment of the site of Acme-Tools (https://acme-tools.github.io/) from its configuration.\n'), example);
  assert.ok(example.includes('# Copy it ONCE to hardware/product.yml in the repository of the project, then fill it'), example);
  // Each field of the schema once: the base's and the organisation's.
  for (const name of [...BASE_SHEET_FIELDS, ...Object.keys(readConfig(root).sheetFields)]) {
    assert.equal(example.split('\n').filter((l) => l.startsWith(`# ${name} — `)).length, 1, name);
  }
  // As YAML: the required fields, each empty; the optional ones absent; none the engine deduces.
  assert.deepEqual(yaml.load(example), { name: null, section: null, status: null, tagline: null, description: null, accent: null });
  for (const name of Object.keys(DEDUCED)) assert.doesNotMatch(example, new RegExp(`^(# )?${name}( —|:)`, 'm'), `${name}: deduced, never in a sheet`);
  // It cites the site: its root, a file of any built site.
  assert.deepEqual(siteUrlsIn(example, 'https://acme-tools.github.io').map((u) => u.path), ['index.html']);
  rmSync(root, { recursive: true, force: true });

  // Fields added to `sheetFields` (optional: the products read stay valid) — a number, an opaque
  // value, a list of lists —, a nature added to `natures`: in the example, with no change of code.
  ({ root, kit } = await acmeKit((c) => {
    c.sheetFields.weight = { type: 'number', optional: true };
    c.sheetFields.extra = { type: 'opaque', optional: true };
    c.sheetFields.sizes = { type: 'list', items: { type: 'list', items: { type: 'number' } }, optional: true };
    c.sheetFields.layers = { type: 'list', items: { type: 'list', items: { type: 'list', items: { type: 'text' } } }, optional: true };
    c.natures = { ...c.natures, robot: { requires: [{ manual: 'assembly' }] } };
  }));
  const after = kit.get(EXAMPLE);
  const withRobot = fields.map(([rule, line]) => [rule.replace('`web`, `custom`', '`web`, `custom`, `robot`'), line]);
  assert.notDeepEqual(withRobot, fields);
  const added = [
    ['# weight — optional; number.', '# weight:'],
    ['# extra — optional; opaque: any YAML value, of the form the documentation of Acme-Tools gives.', '# extra:'],
    ['# sizes — optional; list of list of number.', '# sizes:'],
    // A list at any depth: every level said, the fourth one too.
    ['# layers — optional; list of list of list of text.', '# layers:'],
  ];
  assert.ok(after.endsWith(body([...withRobot, ...added])), after);
  rmSync(root, { recursive: true, force: true });
});

// 14 -----------------------------------------------------------------------------------------------
test('14. the example of a sheet copied as is to the sheet is refused — the build skips the product, the check of a member fails, both naming each field it cannot do without, word for word the same —; those filled alone, it is published, each other required field said expected, a warning of the check; filled with valid values, nothing else changed, it is published and passes the check; an example in the assets of a repository is never read: alone, no member and no problem; beside a sheet, nothing more', async () => {
  const { root, kit } = await acmeKit();
  const example = kit.get(EXAMPLE);
  /** `text`, each line `from` (as a whole line) replaced by `to`. */
  const fill = (text, lines) =>
    lines.reduce((t, [from, to]) => {
      const line = new RegExp(`^${from}$`, 'm');
      assert.match(t, line, from);
      return t.replace(line, to);
    }, text);
  const base = fill(example, [
    ['name:', 'name: Gizmo'],
    ['section:', 'section: tools'],
    ['status:', 'status: draft'],
    ['# poster:', 'poster: poster.png'],
  ]);
  const filled = fill(base, [
    ['tagline:', 'tagline: A gizmo.'],
    ['description:', 'description:\n  - First paragraph.'],
    ['accent:', "accent: '#123456'"],
  ]);
  // Its optional fields too, uncommented and filled.
  const fuller = fill(filled, [
    ['# kinds:', 'kinds: [web]'],
    ['# url:', 'url: https://example.org/gizmo'],
    ['# basedOn:', 'basedOn: The gizmo of old.'],
  ]);
  const { 'hardware/product.yml': _, ...noSheet } = acmeRepo();
  const sim = makeSim({
    blank: acmeRepo(example),
    base: acmeRepo(base),
    filled: acmeRepo(filled),
    fuller: acmeRepo(fuller),
    starter: { ...noSheet, 'hardware/product.yml.example': example },
    beside: acmeRepo(filled, { 'hardware/product.yml.example': example }),
  });

  // The build: the copy left unfilled skipped, each required field named; the filled ones published; the example never read.
  const config = acmeConfig();
  const { products, problems } = await readRepoProducts(simulatorBackend(sim, { org: config.org }), { config });
  assert.deepEqual(products.map((p) => p.slug), ['base', 'beside', 'filled', 'fuller']);
  const REQUIRED = ['name', 'section', 'status'];
  const skipped = problems.filter((p) => p.repo === 'blank');
  assert.deepEqual(skipped.map((p) => [p.kind, p.file, p.field]), REQUIRED.map((f) => ['product-skipped', 'hardware/product.yml', f]));
  for (const p of skipped) assert.ok(p.message.startsWith(`repository blank (hardware/product.yml): field \`${p.field}\`: `), p.message);
  // Its base filled alone: published, each field of the organisation left empty said expected.
  const expected = problems.filter((p) => p.repo === 'base');
  assert.deepEqual(expected.map((p) => [p.kind, p.field]), ['tagline', 'description', 'accent'].map((f) => ['sheet-field-missing', f]));
  assert.deepEqual(problems.filter((p) => !['blank', 'base'].includes(p.repo)), [], 'filled, published without a problem; an example, never read');
  const fullerProduct = products.find((p) => p.slug === 'fuller');
  assert.deepEqual([fullerProduct.kinds, fullerProduct.url, fullerProduct.basedOn], [['web'], 'https://example.org/gizmo', 'The gizmo of old.']);

  // The check of a member the kit publishes, with the configuration it publishes: the same verdicts.
  const out = join(root, KIT_DIR);
  const main = await bundledMain(join(out, SCRIPT));
  const check = async (name) => {
    // The kit compared with: the one written here (--kit), never the one GitHub serves; its gaps left aside.
    const r = await call(main, ['--config', join(out, PUBLISHED_CONFIG), '--kit', out, '--root', join(sim, 'repos', name)]);
    const lines = r.stdout.split('\n').filter(Boolean);
    const kitGap = (l) => / of the README kit\b|: kit comparison not run for /.test(l);
    return { code: r.status, lines, said: lines.filter((l) => /^(error|warning): /.test(l) && !kitGap(l)), log: r.stdout + r.stderr };
  };
  let r = await check('blank');
  assert.equal(r.code, 1, r.log);
  assert.deepEqual(r.said, skipped.map((p) => `error: ${p.message}`), 'the reason of the build, word for word');
  r = await check('base');
  assert.equal(r.code, 0, r.log);
  assert.deepEqual(r.said, [...expected.map((p) => `warning: ${p.message}`), 'warning: repository base (hardware/product.yml): field `kinds`: no nature declared']);
  r = await check('filled');
  assert.equal(r.code, 0, r.log);
  assert.deepEqual(r.said, ['warning: repository filled (hardware/product.yml): field `kinds`: no nature declared']);
  r = await check('fuller');
  assert.equal(r.code, 0, r.log);
  assert.deepEqual(r.said, []);
  r = await check('beside');
  assert.equal(r.code, 0, r.log);
  assert.ok(!r.log.includes('.example'), r.log);
  r = await check('starter');
  assert.equal(r.code, 0, r.log);
  assert.deepEqual(r.lines, ['repository starter: no hardware/product.yml — not a member of Acme-Tools, nothing checked']);
  rmSync(sim, { recursive: true, force: true });
  rmSync(root, { recursive: true, force: true });
});

// 15 -----------------------------------------------------------------------------------------------
test('15. the skeleton of a member\'s README says where the header block of its product and the footer block go, in that order, holds no licence, cites the site; the organisation replaces it by a member-readme.md of its own, and the example of a sheet by a member-sheet.md — one that makes no YAML mapping fails the kit, nothing written —; the guide says how to start a project from the files of the kit', async () => {
  const { root, kit } = await acmeKit();
  const skeleton = kit.get(SKELETON);
  const header = skeleton.indexOf('Paste here, once, the header block of the project: readme-kit/repos/<slug>.md of Acme-Tools/.github');
  const footer = skeleton.indexOf('Paste here, once, at the very end of the README, the footer block: readme-kit/footer.md of Acme-Tools/.github');
  assert.ok(header > -1 && footer > header, skeleton);
  assert.doesNotMatch(skeleton, /licen[cs]e/i, 'no licence: each project chooses its own');
  assert.ok(skeleton.includes('https://github.com/Acme-Tools/.github/tree/HEAD/readme-kit'), skeleton);
  assert.deepEqual(siteUrlsIn(skeleton, 'https://acme-tools.github.io').map((u) => u.path), ['index.html']);

  // The guide: the two files listed, and how to start a project, before § 1.
  let guide = kit.get('readme-kit/README.md');
  for (const said of [
    '| [`hardware/product.yml.example`](hardware/product.yml.example) | Example of a sheet. A comment gives the rule of each field |\n',
    "| [`member-readme.md`](member-readme.md) | Skeleton of a product's README |\n",
    '## Starting a project\n',
    '1. Copy [`hardware/product.yml.example`](hardware/product.yml.example) to `hardware/product.yml` in the repository.\n2. Fill the sheet.',
    '| The `.example` file itself | Never read by the site |\n',
    '4. Copy [`member-readme.md`](member-readme.md) to `README.md`. It shows where the header and the footer go.\n',
    `7. Copy [\`${FILE}\`](${FILE}), as is, to \`${WORKFLOW}\` (§ 7).\n`,
    `8. ${CHECK_START}9. Once the site has published the project, paste its header`,
  ]) assert.ok(guide.includes(said), `${said}\n---\n${guide}`);
  assert.ok(guide.indexOf('## Starting a project\n') < guide.indexOf('## 1. A member repository\n'));
  // Without a signal workflow (the site's repository unknown): the check takes its place in the list.
  const gizmo = await gizmoRoot();
  assert.equal((await kitOf(gizmo)).status, 0);
  guide = readFileSync(join(gizmo, KIT_DIR, 'readme-kit', 'README.md'), 'utf8');
  assert.ok(guide.includes(`7. ${CHECK_START}8. Once the site has published the project, paste its header`), guide);
  assert.ok(guide.includes('1. Copy [`Assets/card.yml.example`](Assets/card.yml.example) to `Assets/card.yml` in the repository.\n'), guide);
  assert.doesNotMatch(guide, /Signal workflow of every/);
  assert.ok(!guide.includes(FILE), 'no signal workflow to copy');
  rmSync(gizmo, { recursive: true, force: true });

  // The organisation's skeleton: its own, the rest of the kit the engine's.
  const own = acmeRoot((c) => (c.files.readmeKitTemplates = 'kit'));
  await readAndSnapshot({ root: own, env: SIMULATOR });
  mkdirSync(join(own, 'kit'));
  writeFileSync(join(own, 'kit', 'member-readme.md'), '---\nTemplate: ours\n---\n\n<!-- Le squelette de {{{org}}} ({{{siteUrl}}}/) -->\n');
  let run = await kitOf(own);
  assert.equal(run.status, 0, run.stderr);
  const ours = readKit(join(own, KIT_DIR));
  assert.deepEqual([...ours.keys()], [...kit.keys()]);
  assert.equal(ours.get(SKELETON), '<!-- Le squelette de Acme-Tools (https://acme-tools.github.io/) -->\n');
  // (The configuration published is the file as is: this one names its folder of templates.)
  for (const [name, text] of kit) if (name !== SKELETON && name !== PUBLISHED_CONFIG) assert.equal(ours.get(name), text, `${name}: the engine's`);

  // The organisation's example of a sheet: its own, from the same fields.
  writeFileSync(join(own, 'kit', 'member-sheet.md'), '---\nTemplate: ours\n---\n\n# La fiche de {{{org}}} ({{{siteUrl}}}/)\n{{#fields}}\n{{{name}}}:\n{{/fields}}\n');
  run = await kitOf(own);
  assert.equal(run.status, 0, run.stderr);
  assert.equal(
    readFileSync(join(own, KIT_DIR, EXAMPLE), 'utf8'),
    '# La fiche de Acme-Tools (https://acme-tools.github.io/)\nname:\nsection:\nstatus:\nposter:\nreadmeImage:\nkinds:\ncustom:\nurl:\ndocs:\ntagline:\ndescription:\nbasedOn:\naccent:\n',
  );
  // One that makes no YAML mapping: refused, naming it, nothing written.
  writeFileSync(join(own, 'kit', 'member-sheet.md'), '---\nTemplate: ours\n---\n\n- {{{org}}} {{{siteUrl}}}/\n');
  rmSync(join(own, KIT_DIR), { recursive: true, force: true });
  run = await kitOf(own);
  assert.equal(run.status, 1);
  assert.match(run.stderr, /readme-kit: kit\/member-sheet\.md does not make a sheet in YAML \(not a mapping of fields\) — the example a member copies to hardware\/product\.yml/);
  assert.ok(!existsSync(join(own, KIT_DIR)), 'nothing written');
  rmSync(own, { recursive: true, force: true });
  rmSync(root, { recursive: true, force: true });
});

// 16 -----------------------------------------------------------------------------------------------
/** The guide of the kit written for `root`. */
const guideOf = (root) => readFileSync(join(root, KIT_DIR, 'readme-kit', 'README.md'), 'utf8');

test('16. every template is given the natures a sheet may declare, resolved — each its id and its requirements, every form a key — and the status published; the engine\'s guide says what each nature requires from them, and that the check says each finding as a warning: a nature added and a requirement replaced by the organisation are in it with no change of code; a key of kit.yml named `natures` is refused', async () => {
  // Acme-Tools' natures (its `natures`: the engine's require nothing), publishing at `done`: each requirement said from the view.
  let { root } = await acmeKit();
  let guide = guideOf(root);
  const has = (text) => assert.ok(guide.includes(text), `${text}\n---\n${guide}`);
  const natures = [
    '| `hardware` | A file of the manual, `hardware/manual/assembly.<lang>.md`, not empty (one language is enough) |',
    '| `firmware` | A file of the manual, `hardware/manual/setup.<lang>.md`, not empty (one language is enough) |',
    '| `software` | One of: a file of the manual, `hardware/manual/docs.<lang>.md`, not empty (one language is enough); or the field `docs` in the sheet |',
    '| `web` | The field `url` in the sheet |',
    '| `custom` | Its label only: `custom:` in the sheet, what the project is. Written when `kinds:` holds `custom`, and only then |',
  ];
  has(`Acme-Tools declares what each nature requires. A nature\nwith several rows requires all of them.\n\n| Nature | Requires |\n|---|---|\n${natures.join('\n')}\n\n`);
  has('| Nature out of this table, or listed twice | Warning, whatever the status | Notice |\n| `custom` without its label, or the label without `custom` | Warning, whatever the status | Notice |\n');
  has('| Requirement not met | Warning, whatever the status | Notice, listed apart at `done`, the status Acme-Tools publishes |\n');
  has('None of them fails the check. The build publishes the project whatever its natures, the strict mode\nincluded. Its report uses the words of the check.\n');
  assert.ok(!/the check fails|blocking|blocks/.test(guide.slice(guide.indexOf('### Natures'), guide.indexOf('## 3.'))), 'nothing of the natures said to fail or block the check');
  rmSync(root, { recursive: true, force: true });

  // A requirement of a nature replaced (an `anyOf` nested in another, and a field of the
  // organisation), two natures added — one requiring a file of the root, one nothing —: in the
  // guide, in the configuration's order, with no change of code.
  ({ root } = await acmeKit((c) => {
    c.natures = {
      ...c.natures,
      firmware: { requires: [{ anyOf: [{ repoFile: 'NOTICE.txt' }, { anyOf: [{ field: 'url' }, { manual: 'build' }] }] }, { field: 'tagline' }] },
      robot: { requires: [{ manual: 'assembly' }, { repoFile: 'NOTICE.txt' }] },
      toy: { requires: [] },
    };
  }));
  guide = guideOf(root);
  const resolved = [
    natures[0],
    '| `firmware` | One of: the file `NOTICE.txt` at the root of the repository; or one of: the field `url` in the sheet; or a file of the manual named `build` (`build.<lang>.md`, readable and not empty) |',
    '| `firmware` | The field `tagline` in the sheet |',
    ...natures.slice(2),
    '| `robot` | A file of the manual, `hardware/manual/assembly.<lang>.md`, not empty (one language is enough) |',
    '| `robot` | The file `NOTICE.txt` at the root of the repository |',
    '| `toy` | Nothing |',
  ];
  has(`Acme-Tools declares what each nature requires. A nature\nwith several rows requires all of them.\n\n| Nature | Requires |\n|---|---|\n${resolved.join('\n')}\n\n`);
  rmSync(root, { recursive: true, force: true });

  // An organisation that publishes no status (Gizmo-Works, no `readmeKit`): no status named. It
  // declares no `natures`: the engine's natures require nothing, and the guide promises nothing.
  root = await gizmoRoot();
  assert.equal((await kitOf(root)).status, 0);
  guide = guideOf(root);
  has('| Requirement not met | Warning, whatever the status | Notice |\n');
  has('The build publishes the project whatever its natures, the strict mode\nincluded.');
  assert.ok(!guide.includes('listed apart'), 'no status published: none said apart');
  has('Gizmo-Works declares what each nature requires.');
  has('| Nature | Requires |\n|---|---|\n| `hardware` | Nothing |\n| `firmware` | Nothing |\n| `software` | Nothing |\n| `web` | Nothing |\n| `custom` | Its label only');
  assert.ok(!/\| (A file|The field|The file|One of)/.test(guide.slice(guide.indexOf('### Natures'), guide.indexOf('## 3.'))), 'no requirement promised that the organisation does not declare');
  rmSync(root, { recursive: true, force: true });

  // The view itself, in every template of the organisation: each nature, its requirements and their
  // forms, the status. Each template keeps what the kit demands of it (the line of the check, a sheet in YAML).
  root = acmeRoot((c) => {
    c.files.readmeKitTemplates = 'kit';
    c.natures = { ...c.natures, robot: { requires: [{ manual: 'assembly' }, { anyOf: [{ repoFile: 'NOTICE.txt' }, { anyOf: [{ field: 'url' }, { field: 'docs' }] }] }] } };
  });
  await readAndSnapshot({ root, env: SIMULATOR });
  mkdirSync(join(root, 'kit'));
  const view =
    '{{#natures}}{{{id}}}{{#custom}} (label: {{{field}}}){{/custom}}:{{^requires}} none{{/requires}}{{#requires}} [' +
    '{{#manual}}manual={{{manual}}} file={{{manualFile}}}{{/manual}}{{#field}}field={{{field}}}{{/field}}{{#repoFile}}repoFile={{{repoFile}}}{{/repoFile}}' +
    '{{#anyOf}}anyOf({{#requires}}{{#repoFile}}repoFile={{{repoFile}}}{{/repoFile}}{{#anyOf}}{{{said}}}{{/anyOf}}{{^last}} | {{/last}}{{/requires}}){{/anyOf}}' +
    ']{{/requires}}{{^last}}; {{/last}}{{/natures}} — status {{{releasedStatus}}}';
  const shown =
    'hardware: [manual=assembly file=hardware/manual/assembly.<lang>.md]; firmware: [manual=setup file=hardware/manual/setup.<lang>.md]; ' +
    'software: [anyOf( | )]; web: [field=url]; custom (label: custom): none; ' +
    'robot: [manual=assembly file=hardware/manual/assembly.<lang>.md] [anyOf(repoFile=NOTICE.txt | one of: the field `url` in the sheet; or the field `docs` in the sheet)] — status done';
  const templates = {
    'org-readme': `{{#sections}}{{> projects}}{{/sections}}${view}\n`,
    'projects-table': `${view}\n`,
    'product-header': `${view}\n`,
    'product-footer': `${view}\n`,
    guide: `${view}\n`,
    'member-readme': `${view}\n`,
    'member-sheet': `# ${view}\nname:\n`,
    'member-check': `# ${view}\n{{{line}}}\n`,
    'check-workflow': `# ${view}\n{{{line}}}\n`,
    'signal-workflow': `# ${view}\n`,
  };
  for (const [name, text] of Object.entries(templates)) writeFileSync(join(root, 'kit', `${name}.md`), `---\nTemplate: ours\n---\n\n${text}`);
  let run = await kitOf(root);
  assert.equal(run.status, 0, run.stderr);
  const kit = readKit(join(root, KIT_DIR));
  // (`software`'s anyOf holds a manual and a field: inside an anyOf, this view shows only a file of the root and a nested anyOf.)
  // Every file a template writes shows it: all but the check and the configuration, published as they are.
  const written = [...kit.keys()].filter((name) => name !== SCRIPT && name !== PUBLISHED_CONFIG);
  for (const name of ['profile/README.md', 'readme-kit/README.md', 'readme-kit/footer.md', SKELETON, EXAMPLE, CHECK_STEP, KIT_CHECK, `readme-kit/${FILE}`]) assert.ok(written.includes(name), name);
  assert.ok(written.some((name) => name.startsWith('readme-kit/repos/')));
  for (const name of written) assert.ok(kit.get(name).includes(shown), `${name}\n---\n${kit.get(name)}`);
  assert.ok(kit.get('profile/README.md').split(shown).length - 1 >= 2, 'the partial (projects-table) too');

  // A key of kit.yml the engine gives every template: refused, naming it.
  writeFileSync(join(root, 'kit', 'kit.yml'), 'natures: ours\n');
  run = await kitOf(root);
  assert.equal(run.status, 1);
  assert.match(run.stderr, /readme-kit: kit\/kit\.yml: `natures` is a value the engine gives the template /);
  rmSync(root, { recursive: true, force: true });
});

// 17 -----------------------------------------------------------------------------------------------
test('17. what the signal watches covers every file the engine reads of a member: each file a build reads of a member repository, through the backend — its sheet, poster and manual, the files of its root the organisation reads, its README, the signal workflow and .gitea/workflows/ci.yml —, each folder it lists, but the other workflows it looks for the line of the check in, left out so that no member has its signal workflow to copy again —, and its licence, as GitHub detects it, signal at a push that changes only them; the filter is the one of GitHub Actions', async () => {
  // The filter itself, as GitHub documents it.
  assert.equal(pushPasses(['a/**'], ['a/b/c.md']), true);
  assert.equal(pushPasses(['a/*'], ['a/b/c.md']), false, '* never crosses a /');
  assert.equal(pushPasses(['*.md'], ['docs/x.md']), false, 'a pattern without / is the root');
  assert.equal(pushPasses(['**/README.md'], ['README.md']), true);
  assert.equal(pushPasses(['**/README.md'], ['a/b/README.md']), true);
  assert.equal(pushPasses(['[Ll]icense'], ['license']), true);
  assert.equal(pushPasses(['[Ll]icense'], ['LICENSE']), false);
  assert.equal(pushPasses(['a/**', '!a/x.md'], ['a/x.md']), false, 'left out by a later !');
  assert.equal(pushPasses(['a/**', '!a/x.md', 'a/x.md'], ['a/x.md']), true, 'taken back by a later pattern');
  assert.equal(pushPasses(['a/**', '!a/x.md'], ['a/x.md', 'a/y.md']), true, 'one file matched is enough');

  // A build of Acme-Tools (the data set: a manual with its images, a file of the root the
  // organisation reads, NOTICE.txt), every read of the backend noted: what it reads of each member.
  const root = acmeRoot((c) => (c.siteRepo = 'Acme-Tools/site'));
  const config = readConfig(root);
  const inner = simulatorBackend(config.files.simulator, { org: config.org });
  const READS = ['listRepos', 'readFile', 'listDir', 'listReleases', 'downloadAsset'];
  const files = new Set();
  const folders = new Set();
  const orgReadme = config.orgReadmeRepo.split('/').pop();
  const backend = new Proxy(inner, {
    get(target, name) {
      const value = target[name];
      if (typeof value !== 'function') return value;
      assert.ok(READS.includes(name), `the build reads a member through \`${String(name)}\`: what does the signal watch of it?`);
      return (repo, path, ...rest) => {
        if (name === 'readFile' && repo !== orgReadme) files.add(path);
        if (name === 'listDir' && repo !== orgReadme) folders.add(path);
        return value.call(target, repo, path, ...rest);
      };
    },
  });
  await readAndSnapshot({ root, env: SIMULATOR, config, backend });
  // The build read what this test means to confront: the files of the kit, the organisation's
  // files of the root, the sheet, the poster, the manual and its images.
  // (`members` of the configuration read: paths in a member repository, the sheet's and the
  // manual's under the assets.)
  for (const f of [...MEMBER_FILES, MEMBER_CI, ...config.repoFiles, config.members.sheet]) assert.ok(files.has(f), `the build reads ${f}: ${[...files]}`);
  assert.ok([...files].some((f) => f.startsWith(`${config.members.manual}/`) && f.endsWith('.png')), `an image of a manual: ${[...files]}`);
  assert.ok(folders.size > 0, 'a folder listed');

  const watched = watchedPaths(config);
  // Left out on purpose: the workflows read only to look for the line of the check, their folders
  // listed for it. Every member holds a copy of the signal workflow, compared whole: a path more
  // would make every member copy it again. Nothing else the build reads is left out.
  const forTheLine = (f) => WORKFLOW_DIRS.includes(dirname(f)) && f !== WORKFLOW && f !== MEMBER_CI;
  assert.deepEqual([...files].filter(forTheLine), [CHECK_WORKFLOW], 'the data set has no workflow: of those left out, only the kit\'s is asked for');
  assert.deepEqual([...folders].filter((d) => WORKFLOW_DIRS.includes(d)), [...WORKFLOW_DIRS]);
  assert.equal(pushPasses(watched, [CHECK_WORKFLOW]), false, 'the kit\'s workflow is not watched');
  for (const f of files) if (!forTheLine(f)) assert.equal(pushPasses(watched, [f]), true, `the build reads ${f}, a push that changes it signals — watched: ${watched}`);
  for (const d of folders) {
    if (WORKFLOW_DIRS.includes(d)) continue;
    for (const f of [`${d}/new.md`, `${d}/a/b.png`]) assert.equal(pushPasses(watched, [f]), true, `the build lists ${d}/, a push that changes ${f} signals — watched: ${watched}`);
  }
  // Each file a member keeps for the build, whatever the data set holds: the files of the kit, the
  // files of the root the organisation reads, anything in its assets; its licence, which GitHub
  // detects (no request of the engine reads it).
  for (const f of [...MEMBER_FILES, MEMBER_CI, ...config.repoFiles, `${config.members.assets}/x.yml`, `${config.members.assets}/a/b/c.md`, ...LICENSE_NAMES]) {
    assert.equal(pushPasses(watched, [f]), true, `${f}: a push that changes it signals — watched: ${watched}`);
  }
  // And the workflow the kit writes watches exactly those.
  const run = await kitOf(root);
  assert.equal(run.status, 0, run.stderr);
  assert.deepEqual(yaml.load(readKit(join(root, KIT_DIR)).get(`readme-kit/${FILE}`)).on.push.paths, watched);
  rmSync(root, { recursive: true, force: true });
});

// 18 -----------------------------------------------------------------------------------------------
test('18. a product published without a poster: its header block and its row of the organisation README show no image — no path to a file that is not there —, the others unchanged, byte for byte; a template of the organisation that cites a URL of the site drawn from the poster, held in {{#posterPath}}, cites none for it, and kit-urls passes on a dist/ without that file', async () => {
  const root = await gizmoRoot((c) => (c.files.readmeKitTemplates = 'kit'));
  mkdirSync(join(root, 'kit'));
  let run = await kitOf(root);
  assert.equal(run.status, 0, run.stderr);
  const before = readKit(join(root, KIT_DIR));
  // Anvil loses its poster: none declared.
  const card = join(root, 'sim', 'repos', 'Anvil', 'Assets', 'card.yml');
  writeFileSync(card, yaml.dump({ name: 'Anvil', section: 'tools', status: 'done', pages: 12, code: 'GW-0042' }));
  rmSync(join(root, 'sim', 'repos', 'Anvil', 'Assets', 'pic.png'));
  await readAndSnapshot({ root, env: SIMULATOR });
  const { products } = await loadBuiltCatalog({ root, config: readConfig(root) });
  assert.deepEqual(products.map((p) => [p.slug, p.posterPath]), [['anvil', null], ['widget', 'Assets/pic.png'], ['sprocket', 'Assets/pic.png']]);
  run = await kitOf(root);
  assert.equal(run.status, 0, run.stderr);
  const kit = readKit(join(root, KIT_DIR));
  const header = kit.get('readme-kit/repos/anvil.md');
  assert.ok(!header.includes('<img'), header);
  assert.ok(header.includes('[![Latest release](https://img.shields.io/github/v/release/Gizmo-Works/Anvil'), header);
  for (const slug of ['widget', 'sprocket']) assert.equal(kit.get(`readme-kit/repos/${slug}.md`), before.get(`readme-kit/repos/${slug}.md`), `${slug}: unchanged`);
  const org = kit.get('profile/README.md');
  assert.ok(!org.includes('Gizmo-Works/Anvil/raw/'), org);
  assert.ok(org.includes('<tr>\n<td colspan="2" width="640"><b><a href="https://github.com/Gizmo-Works/Anvil">Anvil</a></b>'), org);
  for (const name of ['Widget', 'Sprocket']) assert.ok(org.includes(`<a href="https://github.com/Gizmo-Works/${name}"><img src="https://github.com/Gizmo-Works/${name}/raw/HEAD/Assets/pic.png" alt="${name}" width="100"></a>`), name);

  // A template of the organisation citing a URL of the site drawn from the poster: held in
  // {{#posterPath}}, none for Anvil, kit-urls passes on a dist/ that serves it for the others only.
  const table = (held) =>
    `---\nTemplate: ours\n---\n\n{{#products}}\n${held ? '{{#posterPath}}' : ''}<img src="{{{siteUrl}}}/posters/{{{slug}}}.png">${held ? '{{/posterPath}}' : ''}\n{{/products}}\n`;
  const dist = join(root, 'public_html');
  makeDist(dist, ['index.html', 'posters/widget.png', 'posters/sprocket.png']);
  writeFileSync(join(root, 'kit', 'projects-table.md'), table(true));
  assert.equal((await kitOf(root)).status, 0);
  assert.ok(!readKit(join(root, KIT_DIR)).get('profile/README.md').includes('posters/anvil.png'));
  let check = await urlsOf(root);
  assert.equal(check.status, 0, check.stderr);
  // Not held: the URL of a file the site does not serve, caught.
  writeFileSync(join(root, 'kit', 'projects-table.md'), table(false));
  assert.equal((await kitOf(root)).status, 0);
  check = await urlsOf(root);
  assert.equal(check.status, 1, check.stdout);
  assert.match(check.stderr + check.stdout, /posters\/anvil\.png/);
  rmSync(root, { recursive: true, force: true });
});

// 19 -----------------------------------------------------------------------------------------------
test('19. every product is in the organisation README, the sections out of the vocabulary included: after the sections of the vocabulary, by name — not in the order the repositories are read —, each titled by its identifier; an identifier the site\'s file of texts does not title — a section, of the vocabulary or not, a tab of the manual — takes its identifier for title, with a notice, never an error', async () => {
  const root = acmeRoot(
    (c) => Object.assign(c.files, { readmeKitSections: 'texts/catalog.yml', readmeKitSiteTexts: 'texts/site.yml' }),
    (sim) => {
      const sheet = join(sim, 'repos', 'Compass', 'hardware', 'product.yml');
      const text = readFileSync(sheet, 'utf8');
      assert.ok(text.includes('section: future\nstatus: future\n'));
      writeFileSync(sheet, text.replace('section: future\nstatus: future\n', 'section: optics\nstatus: beta\n'));
      // A second section out of the vocabulary, in a repository read before Compass's — Beacon —
      // and named after Compass's section: by name, `optics` comes first.
      cpSync(join(sim, 'repos', 'Compass'), join(sim, 'repos', 'Beacon'), { recursive: true });
      writeFileSync(
        join(sim, 'repos', 'Beacon', 'hardware', 'product.yml'),
        text.replace('name: Compass\n', 'name: Beacon\n').replace('section: future\nstatus: future\n', 'section: relays\nstatus: beta\n'),
      );
    },
  );
  mkdirSync(join(root, 'texts'));
  // Titles for two sections of three, and for two tabs of four.
  writeFileSync(join(root, 'texts', 'catalog.yml'), yaml.dump({ sections: [{ id: 'tools', title: 'The tools' }, { id: 'lamps', title: 'The lamps' }] }));
  writeFileSync(
    join(root, 'texts', 'site.yml'),
    yaml.dump({ name: 'Acme-Tools', tagline: 'Tools.', product: { manual: { tabs: [{ id: 'intro', title: 'Introduction', holds: 'what it is' }, { id: 'build', title: 'Building', holds: 'how to build it' }] } } }),
  );
  const { products, sections, problems } = await built(root);
  assert.deepEqual(sections.map((s) => s.id), ['tools', 'lamps', 'future', 'optics', 'relays'], 'the vocabulary, then the sections out of it, by name');
  assert.deepEqual(products.map((p) => [p.slug, p.section, p.status]), [['anvil', 'tools', 'done'], ['lantern', 'lamps', 'draft'], ['compass', 'optics', 'beta'], ['beacon', 'relays', 'beta']]);
  assert.deepEqual(problems.filter((p) => p.kind === 'sheet-off-vocabulary').map((p) => [p.repo, p.field]), [['Beacon', 'section'], ['Beacon', 'status'], ['Compass', 'section'], ['Compass', 'status']], 'Beacon is read before Compass');
  const run = await kitOf(root);
  assert.equal(run.status, 0, run.stderr);
  assert.deepEqual(run.stdout.split('\n').filter((l) => l.startsWith('README kit: notice: ')), [
    'README kit: notice: section "future" has no title in texts/catalog.yml — titled by its identifier',
    'README kit: notice: section "optics" has no title in texts/catalog.yml — titled by its identifier',
    'README kit: notice: section "relays" has no title in texts/catalog.yml — titled by its identifier',
    'README kit: notice: tab "setup" has no title and holds in texts/site.yml — titled by its identifier',
    'README kit: notice: tab "howto" has no title and holds in texts/site.yml — titled by its identifier',
  ]);
  const org = readKit(join(root, KIT_DIR)).get('profile/README.md');
  const headings = org.split('\n').filter((l) => l.startsWith('## '));
  assert.deepEqual(headings, ['## The tools', '## The lamps', '## optics', '## relays'], 'every product, the sections out of the vocabulary after those of the vocabulary, by name, each titled by its identifier');
  const under = (heading) => org.slice(org.indexOf(heading)).split('\n## ')[0];
  assert.ok(under('## optics').includes('https://github.com/Acme-Tools/Compass'), 'Compass under its section');
  assert.ok(under('## relays').includes('https://github.com/Acme-Tools/Beacon'), 'Beacon under its section');
  assert.ok(!under('## optics').includes('https://github.com/Acme-Tools/Beacon'), 'Beacon not under Compass\'s section');
  // The guide: the rule of the sections is the vocabulary's, each titled or not; the tabs the same.
  const guide = readKit(join(root, KIT_DIR)).get('readme-kit/README.md');
  assert.ok(guide.includes('| `section:` | `tools` (The tools), `lamps` (The lamps), `future` |\n'), guide);
  assert.ok(guide.includes('| `hardware/manual/intro.<lang>.md` | Introduction: what it is |\n| `hardware/manual/build.<lang>.md` | Building: how to build it |\n| `hardware/manual/setup.<lang>.md` | `setup` |\n'), guide);
  for (const id of ['optics', 'relays']) assert.ok(!guide.includes(`\`${id}\``), `${id}: a section out of the vocabulary is no rule of the guide`);
  assert.ok(guide.includes('| Text out of the list | Published as written, never replaced.'), 'the guide says a section or a status out of the vocabulary is published as written');
  rmSync(root, { recursive: true, force: true });
});

// 20 -----------------------------------------------------------------------------------------------
test('20. a product whose sheet writes its section or its status in another case than the configuration is where the configuration puts it: with the released products of the organisation README, with its future section, under one heading per section; the example of a sheet shows each section on one line, whatever its writing', async () => {
  const root = acmeRoot(
    (c) => {
      c.vocabulary.sections = ['tools', "Bancs d'essai", 'future', 'two\nlines'];
      c.vocabulary.statuses = ['draft', 'released'];
      c.readmeKit = { releasedStatus: 'released', futureSection: 'future' };
      c.files.readmeKitTemplates = 'kit';
    },
    (sim) => {
      const own = readFileSync(join(sim, 'repos', 'Compass', 'hardware', 'product.yml'), 'utf8');
      const write = (repo, section, status) => {
        if (repo !== 'Compass') cpSync(join(sim, 'repos', 'Compass'), join(sim, 'repos', repo), { recursive: true });
        writeFileSync(join(sim, 'repos', repo, 'hardware', 'product.yml'), own.replace('name: Compass\n', `name: ${repo}\n`).replace('section: future\nstatus: future\n', `section: ${section}\nstatus: ${status}\n`));
      };
      rmSync(join(sim, 'repos', 'Anvil'), { recursive: true });
      rmSync(join(sim, 'repos', 'Lantern'), { recursive: true });
      write('Loud', 'TOOLS', 'RELEASED');
      write('Plain', 'tools', 'released');
      write('Proper', "bancs d'essai", 'Released');
      write('Later', 'Future', 'Draft');
      write('Compass', 'Tools', 'DRAFT');
    },
  );
  mkdirSync(join(root, 'kit'));
  const list = '{{#products}} {{{slug}}}{{/products}}';
  writeFileSync(join(root, 'kit', 'org-readme.md'), `---\nTemplate: ours\n---\n\n{{#sections}}all {{{title}}}:${list}\n{{/sections}}{{#wipSections}}wip {{{title}}}:${list}\n{{/wipSections}}{{#future}}future {{{title}}}:${list}\n{{/future}}{{#releasedSections}}released {{{title}}}:${list}\n{{/releasedSections}}`);
  const { problems } = await built(root);
  assert.deepEqual(problems.filter((p) => p.kind === 'sheet-off-vocabulary'), []);
  const run = await kitOf(root);
  assert.equal(run.status, 0, run.stderr);
  const kit = readKit(join(root, KIT_DIR));
  assert.deepEqual(kit.get('profile/README.md').split('\n').filter(Boolean), [
    'all tools: compass loud plain',
    "all Bancs d'essai: proper",
    'all future: later',
    'wip tools: compass',
    'future future: later',
    'released tools: loud plain',
    "released Bancs d'essai: proper",
  ]);
  assert.ok(kit.get(EXAMPLE).includes("\n# section — required; text: one of `tools`, `Bancs d'essai`, `future`, `two lines`.\nsection:\n"), kit.get(EXAMPLE));
  assert.ok(kit.get('readme-kit/README.md').includes('| One of these, in another case | Accepted. Published as written above |\n'), 'the guide says it');
  rmSync(root, { recursive: true, force: true });
});

// 21 -----------------------------------------------------------------------------------------------
test('21. the image of a README header: the header block shows it in place of the poster, by its path in the repository; left out, the poster, or no image without one; without the field, the block is the one the kit wrote before it, byte for byte; the table of the engine shows the poster, one of the organisation may show the image', async () => {
  const root = await gizmoRoot((c) => (c.files.readmeKitTemplates = 'kit'));
  mkdirSync(join(root, 'kit'));
  const card = (name, fields) => writeFileSync(join(root, 'sim', 'repos', name, 'Assets', 'card.yml'), yaml.dump({ name, section: 'tools', status: 'done', pages: 12, code: 'GW-0042', ...fields }));
  const kitNow = async () => {
    await readAndSnapshot({ root, env: SIMULATOR });
    const run = await kitOf(root);
    assert.equal(run.status, 0, run.stderr);
    return readKit(join(root, KIT_DIR));
  };
  /** The block as the kit writes it, `image` its line of image: without `readmeImage`, the text of the kit before that field. */
  const block = (name, image) =>
    '<!-- readme-kit:header:begin — paste this block once, at the top of the README, and never again: what it shows is kept up to date elsewhere. Do not edit it. -->\n' +
    `<div align="center">\n\n${image}\n` +
    `[![Latest release](https://img.shields.io/github/v/release/Gizmo-Works/${name}?include_prereleases&sort=date)](https://github.com/Gizmo-Works/${name}/releases)\n\n` +
    '</div>\n<!-- readme-kit:header:end -->\n';
  const POSTER = '<a href="https://gizmo-works.example.org/"><img src="Assets/pic.png" alt="Poster" width="420"></a>\n';
  const PREVIEW = '<a href="https://gizmo-works.example.org/"><img src="Assets/shots/ui.png" alt="Preview" width="800"></a>\n';
  const header = (kit, name) => kit.get(`readme-kit/repos/${name.toLowerCase()}.md`);

  // Without the field: a poster, none.
  card('Anvil', {});
  card('Widget', { poster: 'pic.png' });
  const before = await kitNow();
  assert.equal(header(before, 'Widget'), block('Widget', POSTER));
  assert.equal(header(before, 'Anvil'), block('Anvil', ''));

  // The image there, with a poster and without one.
  for (const name of ['Widget', 'Anvil']) {
    mkdirSync(join(root, 'sim', 'repos', name, 'Assets', 'shots'));
    writeFileSync(join(root, 'sim', 'repos', name, 'Assets', 'shots', 'ui.png'), PNG);
  }
  card('Widget', { poster: 'pic.png', readmeImage: 'shots/ui.png' });
  card('Anvil', { readmeImage: 'shots/ui.png' });
  const shown = await kitNow();
  for (const name of ['Widget', 'Anvil']) assert.equal(header(shown, name), block(name, PREVIEW), name);
  assert.equal(header(shown, 'Sprocket'), header(before, 'Sprocket'));
  assert.equal(shown.get('profile/README.md'), before.get('profile/README.md'), 'the table of the engine: the poster, or none, as before');

  // A table of the organisation: the image, `posterPath` still the poster beside it.
  const table = join(root, 'kit', 'projects-table.md');
  writeFileSync(table, '---\nTemplate: ours\n---\n\n{{#products}}\n{{slug}}: [{{readmeImagePath}}] [{{posterPath}}]\n{{/products}}\n');
  const org = (await kitNow()).get('profile/README.md');
  for (const line of ['widget: [Assets/shots/ui.png] [Assets/pic.png]\n', 'anvil: [Assets/shots/ui.png] []\n', 'sprocket: [] [Assets/pic.png]\n']) assert.ok(org.includes(line), org);
  rmSync(table);

  // Left out — absent, undecodable, ill-formed: the poster, or no image.
  writeFileSync(join(root, 'sim', 'repos', 'Widget', 'Assets', 'text.png'), 'not an image');
  for (const readmeImage of ['gone.png', 'text.png', '../pic.png', 'ui.gif']) {
    card('Widget', { poster: 'pic.png', readmeImage });
    card('Anvil', { readmeImage });
    const kit = await kitNow();
    assert.equal(header(kit, 'Widget'), block('Widget', POSTER), readmeImage);
    assert.equal(header(kit, 'Anvil'), block('Anvil', ''), readmeImage);
  }
  rmSync(root, { recursive: true, force: true });
});

// 22 -----------------------------------------------------------------------------------------------
/**
 * What is wrong in the Markdown of a guide, one line each: a line that starts with a `|` and is in no
 * table (a table cut by a blank line or a line break), a line of a table that is no whole row (its
 * cells, counted on its text, are not those of the header: a reader pads or cuts them in silence), an
 * empty cell, a table without a row, a numbered list whose numbers do not follow, a tag of a template.
 */
function guideProblems(guide) {
  const problems = [];
  const lines = guide.split('\n');
  const inTable = new Set();
  const inFence = new Set();
  const tokens = new MarkdownIt({ html: true }).parse(guide, {});
  for (const t of tokens) {
    if (t.type === 'fence') for (let i = t.map[0]; i < t.map[1]; i++) inFence.add(i);
    if (t.type !== 'table_open') continue;
    const [from, to] = t.map;
    const cells = (line) => line.replace(/\\\|/g, '').split('|').slice(1, -1);
    for (let i = from; i < to; i++) {
      inTable.add(i);
      const own = cells(lines[i]);
      if (!/^\|.*\|$/.test(lines[i]) || own.length !== cells(lines[from]).length) problems.push(`not a row of its table: ${lines[i]}`);
      if (own.some((c) => c.trim() === '')) problems.push(`an empty cell: ${lines[i]}`);
    }
    if (to - from < 3) problems.push(`a table without a row: ${lines[from]}`);
  }
  let number = 0;
  lines.forEach((line, i) => {
    if (inFence.has(i)) return;
    if (line.startsWith('|') && !inTable.has(i)) problems.push(`a row in no table: ${line}`);
    if (/\{\{|\}\}/.test(line)) problems.push(`a tag: ${line}`);
    const step = line.match(/^(\d+)\. /);
    if (step && Number(step[1]) !== number + 1) problems.push(`a number out of its order: ${line}`);
    number = step ? Number(step[1]) : 0;
  });
  return problems;
}

/** The cells of the tables of a guide, as its reader sees them: each row a list of texts, a code span between ` `. */
function guideRows(guide) {
  const rows = [];
  let inCell = false;
  for (const t of new MarkdownIt({ html: true }).parse(guide, {})) {
    if (t.type === 'tr_open') rows.push([]);
    if (/^t[hd]_(open|close)$/.test(t.type)) inCell = t.type.endsWith('open');
    if (inCell && t.type === 'inline') rows.at(-1).push(t.children.map((c) => (c.type === 'code_inline' ? `\`${c.content}\`` : c.content)).join(''));
  }
  return rows;
}

test('22. the guide is sound Markdown whatever the configuration — with and without a signal workflow, artifacts, the install tool, files of the root, a status published, titles, fields of the organisation —: no table without a row, no row cut; a value of the configuration that holds a `|` or a line break keeps its row whole, and a `|` is read as written; an organisation\'s guide.md is given the values as the configuration writes them, and `tableCell`', async () => {
  const install = (c) => (c.artifacts = { kinds: { ...c.artifacts?.kinds, ...INSTALL_ARTIFACTS.kinds }, select: [...(c.artifacts?.select ?? []), ...INSTALL_ARTIFACTS.select] });
  const bare = (c) => {
    for (const k of ['artifacts', 'repoFiles', 'readmeKit', 'natures']) delete c[k];
    c.sheetFields = {};
    c.site = 'https://tools.example.org';
  };
  const heads = ['Starting a project', ...['1. A member repository', '2. The sheet', "3. The poster and the image of the README header", '4. The manual', "5. Releases and the files of the repository's root", "6. The header and the footer of a product's README", '7. The signal workflow, and what the build checks', '8. The check in the CI of a member']];
  for (const [what, edit, there] of [
    ['everything but the install tool', () => {}, { signal: true, artifacts: true, install: false, root: true }],
    ['everything', install, { signal: true, artifacts: true, install: true, root: true }],
    ['nothing', bare, { signal: false, artifacts: false, install: false, root: false }],
    ['the install tool alone', (c) => (bare(c), install(c)), { signal: false, artifacts: true, install: true, root: false }],
    ['files of the root alone', (c) => (bare(c), (c.repoFiles = ['NOTICE.txt'])), { signal: false, artifacts: false, install: false, root: true }],
    ['the signal alone', (c) => (bare(c), (c.siteRepo = 'Acme-Tools/www')), { signal: true, artifacts: false, install: false, root: false }],
  ]) {
    const { root, kit } = await acmeKit(edit);
    const guide = kit.get('readme-kit/README.md');
    assert.deepEqual(guideProblems(guide), [], what);
    assert.deepEqual([...guide.matchAll(/^## (.*)$/gm)].map((m) => m[1]), heads, what);
    assert.deepEqual({ signal: guide.includes('| Event sent |'), artifacts: guide.includes('\n### Files attached to a release\n'), install: guide.includes('\n### To be installable\n'), root: guide.includes('\n### Files of the root\n') }, there, what);
    rmSync(root, { recursive: true, force: true });
  }

  // Texts of the configuration that would cut a table, everywhere one is free.
  const PATTERN = '^(a|b)$';
  const ESCAPED = '^a\\|b|c$'; // a `|` the expression itself escapes, and one it does not
  const edit = (c) => {
    c.vocabulary.sections = ['tools', 'lamps', 'future', 'this | that', 'two\nlines'];
    c.vocabulary.statuses = ['draft', 'future', 'done', 'on | off'];
    c.readmeKit.releasedStatus = 'on | off';
    c.sheetFields.side = { type: 'text', optional: true, pattern: PATTERN, means: 'left | right\nor\n\nboth' };
    c.sheetFields.odd = { type: 'text', optional: true, pattern: ESCAPED };
    c.artifacts.kinds.pair = { match: 'a|b-*.txt', fetch: 'link' };
    c.repoFiles = ['NOTICE.txt', 'A|B.txt'];
    c.natures = { ...c.natures, robot: { requires: [{ repoFile: 'A|B.txt' }, { anyOf: [{ manual: 'x|y' }, { field: 'docs' }] }] } };
    Object.assign(c.files, { readmeKitSections: 'texts/catalog.yml', readmeKitSiteTexts: 'texts/site.yml' });
  };
  const texts = (root) => {
    put(join(root, 'texts', 'catalog.yml'), yaml.dump({ sections: [{ id: 'tools', title: 'Tools | all\nof them' }] }));
    put(join(root, 'texts', 'site.yml'), yaml.dump({ name: 'Acme-Tools', tagline: 'Tools.', product: { manual: { tabs: [{ id: 'intro', title: 'What | why', holds: 'one\n\ntwo | three' }] } } }));
  };
  const root = acmeRoot(edit, (sim) => {
    const sheet = join(sim, 'repos', 'Anvil', 'hardware', 'product.yml');
    writeFileSync(sheet, readFileSync(sheet, 'utf8').replace(/^name: .*$/m, 'name: "Anvil | one"'));
  });
  texts(root);
  await readAndSnapshot({ root, env: SIMULATOR });
  let run = await kitOf(root);
  assert.equal(run.status, 0, run.stderr);
  const guide = guideOf(root);
  assert.deepEqual(guideProblems(guide), []);
  const rows = guideRows(guide);
  for (const row of [
    ['`side`', 'No', 'Yes', `text: left | right or both; matches the regular expression \`${PATTERN}\``],
    ['`odd`', 'No', 'Yes', `text; matches the regular expression \`${ESCAPED}\``],
    ['`section:`', '`tools` (Tools | all of them), `lamps`, `future`, `this | that`, `two lines`'],
    ['`status:`', '`draft`, `future`, `done`, `on | off`'],
    ['Requirement not met', 'Warning, whatever the status', 'Notice, listed apart at `on | off`, the status Acme-Tools publishes'],
    ['`robot`', 'The file `A|B.txt` at the root of the repository'],
    ['`robot`', 'One of: a file of the manual, `hardware/manual/x|y.<lang>.md`, not empty (one language is enough); or the field `docs` in the sheet'],
    ['`hardware/manual/intro.<lang>.md`', 'What | why: one two | three'],
    ['`a|b-*.txt`', 'Linked where GitHub serves it', 'No'],
    ['`A|B.txt`', 'Read by the site, when it is there'],
  ]) assert.ok(rows.some((r) => JSON.stringify(r) === JSON.stringify(row)), `${row.join(' / ')}\n---\n${rows.map((r) => r.join(' / ')).join('\n')}`);
  assert.ok(rows.some((r) => r[0] === 'Anvil | one'), 'the name of a product');
  assert.ok(rows.some((r) => r[0] === 'Paths' && r[1].includes('`A|B.txt`')), 'the paths of the signal');

  // A guide.md of the organisation: the values as written, the helper to put one in a table.
  put(join(root, 'kit', 'guide.md'), '---\nTemplate: ours\n---\n\n{{#sheetFields}}{{#pattern}}{{{name}}} {{{pattern}}} {{#tableCell}}{{{pattern}}}{{/tableCell}}\n{{/pattern}}{{/sheetFields}}');
  const config = yaml.load(readFileSync(join(root, CONFIG_FILE), 'utf8'));
  config.files.readmeKitTemplates = 'kit';
  writeFileSync(join(root, CONFIG_FILE), yaml.dump(config));
  run = await kitOf(root);
  assert.equal(run.status, 0, run.stderr);
  assert.ok(guideOf(root).includes(`side ${PATTERN} ^(a\\|b)$\nodd ${ESCAPED} ^a\\\\|b\\|c$\n`), guideOf(root));
  rmSync(root, { recursive: true, force: true });
});

// 23 to 27: the organisation README of an organisation without templates ------------------------------

/** What GitHub keeps of the HTML of a README, as far as the engine's templates and Markdown write any: its elements and their attributes (the allowlist of html-pipeline, its sanitization filter). */
const GITHUB_KEEPS = {
  elements: 'h1 h2 p div a b strong em sub code br img table tbody tr td'.split(' '),
  attributes: 'align alt colspan href src width'.split(' '),
};

/**
 * The elements of an organisation README as a reader of Markdown shows it, in order: each its tag, its
 * attributes, its text (references read), whether it shows something (`shows`: a text or an image)
 * and, for a `<br>`, whether a text follows it in its parent. Throws on an element not closed in its place.
 */
function elementsOf(markdown) {
  const read = (s) => s.replace(/&(?:#(\d+)|(\w+));/g, (all, code, name) => (code ? String.fromCharCode(code) : ({ amp: '&', lt: '<', gt: '>', quot: '"' }[name] ?? all)));
  const html = new MarkdownIt({ html: true }).render(markdown).replace(/<!--[\s\S]*?-->/g, '');
  const all = [];
  const open = [];
  const say = (text) => {
    if (!text.trim()) return;
    for (const e of open) {
      e.text += text;
      e.shows = true;
      if (e.br) e.br.shows = true;
      e.br = null;
    }
  };
  for (const [token, close, tag, attributes] of html.matchAll(/<(\/?)([a-z][a-z0-9]*)((?:\s+[a-z-]+="[^"]*")*)\s*\/?>|[^<]+|</g)) {
    if (tag === undefined) {
      assert.notEqual(token, '<', `a < that is no element: ${html}`);
      say(read(token));
    } else if (close) {
      assert.equal(open.pop()?.tag, tag, `</${tag}> closes nothing: ${html}`);
    } else {
      const e = { tag, attributes: Object.fromEntries([...attributes.matchAll(/([a-z-]+)="([^"]*)"/g)].map((m) => [m[1], read(m[2])])), text: '', shows: tag === 'img', br: null, within: open.map((o) => o.tag) };
      all.push(e);
      if (tag === 'img') for (const o of open) o.shows = true;
      if (tag === 'br' && open.length) open.at(-1).br = e;
      if (!['br', 'img', 'hr'].includes(tag)) open.push(e);
    }
  }
  assert.deepEqual(open.map((e) => e.tag), [], `not closed: ${html}`);
  return all;
}

/** The rows of the tables of an organisation README: by table, by row, each cell its `width`, its `colspan`, its text. */
function tablesOf(elements) {
  const tables = [];
  for (const e of elements) {
    if (e.tag === 'table') tables.push([]);
    else if (e.tag === 'tr') tables.at(-1).push([]);
    else if (e.tag === 'td') tables.at(-1).at(-1).push({ width: Number(e.attributes.width), colspan: Number(e.attributes.colspan ?? 1), text: e.text });
  }
  return tables;
}

/** What makes an organisation README of the engine's templates unsound, one line each: an element that shows nothing, an element or an attribute GitHub does not keep, tables not aligned. */
function orgReadmeProblems(markdown) {
  const elements = elementsOf(markdown);
  const found = [];
  for (const e of elements) {
    if (!e.shows) found.push(`<${e.tag}> shows nothing`);
    if (!GITHUB_KEEPS.elements.includes(e.tag)) found.push(`<${e.tag}> is not kept`);
    for (const a of Object.keys(e.attributes)) if (!GITHUB_KEEPS.attributes.includes(a)) found.push(`${a} of <${e.tag}> is not kept`);
  }
  const rows = tablesOf(elements).flat();
  const widths = new Set(rows.map((cells) => cells.reduce((sum, c) => sum + c.width, 0)));
  if (widths.size > 1) found.push(`rows of ${[...widths].join(', ')} wide`);
  const columns = new Set(rows.map((cells) => cells.reduce((sum, c) => sum + c.colspan, 0)));
  if (columns.size > 1) found.push(`rows of ${[...columns].join(', ')} columns`);
  const first = new Set(rows.filter((cells) => cells.length > 1).map((cells) => cells[0].width));
  if (first.size > 1) found.push(`first columns of ${[...first].join(', ')} wide`);
  return found;
}

const SITE_TEXTS = 'texts/site.yml';
const PITCH = 'texts/pitch.md';
/**
 * The kit of Acme-Tools with, in place of its members, those of `sheets` — by repository, the fields
 * of its sheet; `poster: null`, a sheet without one —, its configuration edited by `edit`, and `files`
 * written in the site: what the command said and the organisation README it wrote (null when none).
 */
async function orgReadmeOf({ sheets, edit = () => {}, files = {} }) {
  const root = acmeRoot(edit, (sim) => {
    rmSync(join(sim, 'repos'), { recursive: true });
    for (const [repo, fields] of Object.entries(sheets)) {
      const sheet = { section: 'tools', status: 'draft', poster: 'poster.png', accent: '#123456', description: ['x'], ...fields };
      if (sheet.poster === null) delete sheet.poster;
      put(join(sim, 'repos', repo, 'hardware', 'product.yml'), yaml.dump(sheet));
      put(join(sim, 'repos', repo, 'hardware', 'poster.png'), PNG);
    }
  });
  for (const [path, text] of Object.entries(files)) put(join(root, path), text);
  await readAndSnapshot({ root, env: SIMULATOR });
  const run = await kitOf(root);
  const file = join(root, KIT_DIR, 'profile', 'README.md');
  const org = existsSync(file) ? readFileSync(file, 'utf8') : null;
  rmSync(root, { recursive: true, force: true });
  return { run: { ...run, stdout: run.stdout.replaceAll(root, '<root>') }, org };
}
const ONE = { Widget: { name: 'Widget', tagline: 'It turns.' } };

test('23. without a template, the organisation README shows the texts of the site — its name for title, else the organisation, its tagline, its signature, each when the file gives it — and the pitch, under the header; nothing in the place of one absent or blank, a kit.yml included', async () => {
  const withTexts = (texts, pitch) => ({
    sheets: ONE,
    edit: (c) => Object.assign(c.files, { ...(texts && { readmeKitSiteTexts: SITE_TEXTS }), ...(pitch && { readmeKitPitch: PITCH }) }),
    files: { ...(texts && { [SITE_TEXTS]: yaml.dump(texts) }), ...(pitch && { [PITCH]: `---\nx: 1\n---\n\n${pitch}` }) },
  });
  const bare = await orgReadmeOf(withTexts(null, null));
  assert.equal(bare.run.status, 0, bare.run.stderr);
  /** What stands before the first section, and after the last table, as read. */
  const around = (org) => {
    assert.deepEqual(orgReadmeProblems(org), [], org);
    const elements = elementsOf(org);
    return {
      title: elements.filter((e) => e.tag === 'h1').map((e) => e.text),
      em: elements.filter((e) => e.tag === 'em').map((e) => e.text),
      last: elementsOf(org.slice(org.lastIndexOf('</table>') + '</table>'.length)).filter((e) => e.tag === 'p').map((e) => e.text),
    };
  };
  assert.deepEqual(around(bare.org), { title: ['Acme-Tools'], em: [], last: [] });

  const full = await orgReadmeOf(withTexts({ name: 'The Acme tools', tagline: 'Tools that outlast.', affiliation: 'the bench', signature: '{{name}}, of {{affiliation}}' }, 'We **make** tools.\n\n<p align="center">Since 1949.</p>\n'));
  assert.equal(full.run.status, 0, full.run.stderr);
  assert.deepEqual(around(full.org), { title: ['The Acme tools'], em: ['Tools that outlast.'], last: ['The Acme tools, of the bench'] });
  // The pitch as written, between the header and the first section.
  assert.ok(full.org.includes('\n</div>\n\nWe **make** tools.\n\n<p align="center">Since 1949.</p>\n\n## tools\n'), full.org);
  assert.ok(bare.org.includes('\n</div>\n\n## tools\n'), bare.org);

  // Each alone; blank or of no text, as absent.
  for (const [texts, expected] of [
    [{ name: 'Named' }, { title: ['Named'], em: [], last: [] }],
    [{ tagline: 'Said.' }, { title: ['Acme-Tools'], em: ['Said.'], last: [] }],
    [{ signature: 'Signed' }, { title: ['Acme-Tools'], em: [], last: ['Signed'] }],
    [{ name: ' ', tagline: '', signature: null }, { title: ['Acme-Tools'], em: [], last: [] }],
    [{ name: { a: 1 }, tagline: ['x'], signature: '{{affiliation}}' }, { title: ['Acme-Tools'], em: [], last: [] }],
  ]) {
    const { org, run } = await orgReadmeOf(withTexts(texts, '\n'));
    assert.equal(run.status, 0, run.stderr);
    assert.deepEqual(around(org), expected, JSON.stringify(texts));
  }

  // The short texts of a kit.yml are not the site's: none takes the place of an absent one, whatever its key.
  const kitYml = { name: 'KIT', tagline: 'KIT', signature: 'KIT', pitch: 'KIT', title: 'KIT', summary: 'KIT', org_readme: 'KIT' };
  const { org, run } = await orgReadmeOf({ sheets: ONE, edit: (c) => (c.files.readmeKitTemplates = 'kit'), files: { 'kit/kit.yml': yaml.dump(kitYml) } });
  assert.equal(run.status, 0, run.stderr);
  assert.equal(org, bare.org);
});

test('24. `projectSummary` names the field of a sheet shown under the name of each project, in every language it is written in; a product without it has no line for it, nor the site\'s text of that name; without the key, no text, and the kit says nothing', async () => {
  const sheets = {
    Both: { name: 'Both', motto: { en: 'It turns.', fr: 'Ça tourne.' } },
    Once: { name: 'Once', motto: 'It holds.' },
    None: { name: 'None' },
  };
  const declare = (c) => {
    c.sheetFields = { motto: { type: 'text', optional: true }, accent: c.sheetFields.accent, description: c.sheetFields.description };
    c.files.readmeKitSiteTexts = SITE_TEXTS;
  };
  const files = { [SITE_TEXTS]: yaml.dump({ motto: 'SITE' }) };
  const cells = (org) => Object.fromEntries(tablesOf(elementsOf(org)).flat().map((row) => [row.at(-1).text.match(/^[A-Z][a-z]{3}/)[0], row.at(-1).text]));
  const named = await orgReadmeOf({ sheets, edit: (c) => (declare(c), (c.projectSummary = 'motto')), files });
  assert.equal(named.run.status, 0, named.run.stderr);
  assert.deepEqual(orgReadmeProblems(named.org), []);
  assert.deepEqual(cells(named.org), { Both: 'BothIt turns. / Ça tourne.draft', Once: 'OnceIt holds.draft', None: 'Nonedraft' });
  assert.ok(named.org.includes('>None</a></b><br><sub>'), 'one line break, before the status: no blank line');

  const without = await orgReadmeOf({ sheets, edit: declare, files });
  assert.equal(without.run.status, 0, without.run.stderr);
  assert.deepEqual(cells(without.org), { Both: 'Bothdraft', Once: 'Oncedraft', None: 'Nonedraft' });
  assert.deepEqual(without.run, named.run, 'the kit says the same, with the key and without it');
  assert.ok(!/motto|projectSummary/.test(without.run.stdout + without.run.stderr), without.run.stdout);
});

test('25. the tables of the organisation README are aligned whatever they hold — rows of one width, the posters in a first column of one width —, a product without a poster has no empty cell, a section without any neither; only HTML GitHub keeps; the table the engine wrote before is caught', async () => {
  const { org, run } = await orgReadmeOf({
    sheets: {
      Long: { name: 'Long', tagline: 'A sentence that goes on. '.repeat(20).trim() },
      Bare: { name: 'Bare', tagline: 'Short.', poster: null },
      Lamp: { name: 'Lamp', section: 'lamps', tagline: 'x' },
      Late: { name: 'Late', section: 'future', tagline: 'x', poster: null },
    },
    edit: (c) => (c.projectSummary = 'tagline'),
  });
  assert.equal(run.status, 0, run.stderr);
  assert.deepEqual(orgReadmeProblems(org), []);
  const shape = tablesOf(elementsOf(org)).map((rows) => rows.map((cells) => cells.map((c) => [c.width, c.colspan])));
  const POSTER = [[112, 1], [528, 1]];
  const NONE = [[640, 2]];
  assert.deepEqual(shape, [[NONE, POSTER], [POSTER], [NONE]], 'tools (Bare, Long), lamps, future');

  // What the check of this test is worth: the row as it was, an empty cell and no width, is caught; so is a style.
  const before = org.replace('<td colspan="2" width="640">', '<td width="112"></td>\n<td>');
  assert.deepEqual(orgReadmeProblems(before).filter((p) => p.includes('<td>')), ['<td> shows nothing']);
  assert.ok(orgReadmeProblems(before).some((p) => p.startsWith('rows of ')));
  assert.deepEqual(orgReadmeProblems(org.replace('<table>', '<table style="width: 100%">')), ['style of <table> is not kept']);
});

test('26. a text of the configuration or of a sheet that holds a `|`, a `<`, a line break, a blank line or a mark of Markdown is shown as written, on one line, wherever the organisation README shows it: the table and the page stay whole', async () => {
  const hostile = (name) => `${name} | <b>x</b> <!-- "&" *y* _z_ [l](u) \`c\` \\ #\n\n</table>\n## not a title\n| a |\n|---|`;
  const shown = (name) => hostile(name).replace(/\n+/g, ' ');
  const sheets = {
    One: { name: hostile('One'), status: hostile('status'), tagline: { en: hostile('en'), fr: hostile('fr') } },
    Two: { name: 'Two', section: hostile('section'), tagline: 'x', poster: null },
  };
  const { org, run } = await orgReadmeOf({
    sheets,
    edit: (c) => {
      c.projectSummary = 'tagline';
      Object.assign(c.files, { readmeKitSiteTexts: SITE_TEXTS, readmeKitSections: 'texts/catalog.yml', readmeKitPitch: PITCH });
    },
    files: {
      [SITE_TEXTS]: yaml.dump({ name: hostile('name'), tagline: hostile('tagline'), signature: hostile('signature') }),
      'texts/catalog.yml': yaml.dump({ sections: [{ id: 'tools', title: hostile('title') }] }),
      // The pitch is Markdown: as written, its HTML and its `|` with it.
      [PITCH]: '---\nx: 1\n---\nA <b>bold</b> pitch | of ours.\n\nIn two.\n',
    },
  });
  assert.equal(run.status, 0, run.stderr);
  assert.deepEqual(orgReadmeProblems(org), [], org);
  const elements = elementsOf(org);
  const texts = (tag) => elements.filter((e) => e.tag === tag).map((e) => e.text);
  assert.deepEqual(texts('h1'), [shown('name')]);
  assert.deepEqual(texts('em'), [shown('tagline')]);
  assert.deepEqual(texts('h2'), [shown('title'), shown('section')]);
  assert.deepEqual(tablesOf(elements).map((rows) => rows.map((cells) => cells.at(-1).text)), [[`${shown('One')}${shown('en')} / ${shown('fr')}${shown('status')}`], ['Twoxdraft']]);
  assert.deepEqual(elements.filter((e) => e.tag === 'img').map((e) => e.attributes.alt), [shown('One')]);
  assert.equal(texts('p').at(-1), shown('signature'));
  assert.ok(org.includes('\n\nA <b>bold</b> pitch | of ours.\n\nIn two.\n\n## '), org);

  // A section whose title is blank is titled by its identifier: no title without content.
  const blank = await orgReadmeOf({ sheets: ONE, edit: (c) => (c.files.readmeKitSections = 'texts/catalog.yml'), files: { 'texts/catalog.yml': yaml.dump({ sections: [{ id: 'tools', title: ' ' }] }) } });
  assert.deepEqual(elementsOf(blank.org).filter((e) => e.tag === 'h2').map((e) => e.text), ['tools']);
});

test('27. an organisation with its own org-readme.md and projects-table.md gets the README they made before the engine\'s showed these texts, byte for byte, whatever its configuration and its kit.yml hold: no name of the view gone, none of its keys hidden by a value of the engine nor refused', async () => {
  // Every name of the view of the two templates, and every key of a kit.yml an engine's value could meet.
  const ORG =
    '# {{{org}}} {{{orgUrl}}} {{{siteUrl}}} {{{siteHost}}} {{{releasedStatus}}}\n{{{name}}} | {{{tagline}}} | {{{signature}}} | {{{pitch}}}\n[{{{org_readme}}}] {{{heading}}} {{{text}}}\n' +
    '{{#sections}}\n## {{{id}}} {{{title}}}\n{{> projects}}\n{{/sections}}\n{{#wipSections}}\nwip {{{title}}}\n{{/wipSections}}\n{{#future}}\nfuture {{{title}}}\n{{/future}}\n{{#releasedSections}}\nreleased {{{title}}}\n{{/releasedSections}}\n';
  const TABLE = '{{#products}}\n- {{{name}}} {{{slug}}} {{{status}}} {{{posterPath}}} {{{tagline}}} [{{{summary}}}] [{{{org_readme}}}]{{#release}} {{{tag}}}{{/release}}\n{{/products}}\n';
  const own = { 'kit/org-readme.md': `---\nx: 1\n---\n${ORG}`, 'kit/projects-table.md': `---\nx: 1\n---\n${TABLE}` };
  const sheets = { Widget: { name: 'Widget', tagline: { en: 'It turns.', fr: 'Ça tourne.' }, summary: 'Its own summary' }, Lamp: { name: 'Lamp <x>', section: 'future', status: 'done', tagline: 'x', poster: null } };
  const declare = (c) => {
    c.sheetFields.summary = { type: 'text', optional: true };
    c.files.readmeKitTemplates = 'kit';
  };
  const beside = { heading: 'KIT heading', text: 'KIT text', summary: 'KIT summary', org_readme: 'KIT value' };
  const expected = (line) =>
    `# Acme-Tools https://github.com/Acme-Tools https://acme-tools.github.io acme-tools.github.io done\n${line}\n[KIT value] KIT heading KIT text\n` +
    '## tools tools\n- Widget widget draft hardware/poster.png It turns. / Ça tourne. [Its own summary] [KIT value]\n' +
    '## future future\n- Lamp <x> lamp done  x [] [KIT value]\n' +
    'wip tools\nreleased future\n';

  // Its kit.yml gives name, tagline, signature and pitch; its configuration names no file for them.
  const kitTexts = { name: 'KIT name', tagline: 'KIT tagline', signature: 'KIT signature', pitch: 'KIT pitch' };
  let { org, run } = await orgReadmeOf({ sheets, edit: declare, files: { ...own, 'kit/kit.yml': yaml.dump({ ...kitTexts, ...beside }) } });
  assert.equal(run.status, 0, run.stderr);
  assert.equal(org, expected('KIT name | KIT tagline | KIT signature | KIT pitch'));

  // The site's texts and the pitch, as the files write them.
  ({ org, run } = await orgReadmeOf({
    sheets,
    edit: (c) => (declare(c), Object.assign(c.files, { readmeKitSiteTexts: SITE_TEXTS, readmeKitPitch: PITCH })),
    files: { ...own, 'kit/kit.yml': yaml.dump(beside), [SITE_TEXTS]: yaml.dump({ name: 'A <b>', tagline: '*t*', signature: 'by {{name}}' }), [PITCH]: '---\nx: 1\n---\nOur\n\npitch\n' },
  }));
  assert.equal(run.status, 0, run.stderr);
  assert.equal(org, expected('A <b> | *t* | by A <b> | Our\n\npitch'));

  // Without a kit.yml, a template may show the engine's own value; with one of its two templates only,
  // each template reads its own: the organisation's its kit.yml, the engine's the engine's.
  const asks = { 'kit/org-readme.md': '---\nx: 1\n---\n{{{org_readme.title}}}{{#sections}} {{{org_readme.heading}}}{{#products}} {{{org_readme.summary}}}{{/products}}{{/sections}}\n' };
  ({ org, run } = await orgReadmeOf({ sheets, edit: (c) => (declare(c), (c.projectSummary = 'summary')), files: asks }));
  assert.equal(run.status, 0, run.stderr);
  assert.equal(org, 'Acme-Tools tools Its own summary future \n');
  const mixed = (files) => orgReadmeOf({ sheets, edit: (c) => (declare(c), (c.projectSummary = 'summary')), files: { ...files, 'kit/kit.yml': yaml.dump(beside) } });
  ({ org, run } = await mixed({ 'kit/org-readme.md': '---\nx: 1\n---\n{{{org_readme}}}\n\n{{#sections}}\n{{> projects}}\n{{/sections}}\n' }));
  assert.equal(run.status, 0, run.stderr);
  assert.ok(org.startsWith('KIT value\n') && org.includes('>Widget</a></b><br>Its own summary<br>') && !org.slice(10).includes('KIT'), org);
  ({ org, run } = await mixed({ 'kit/projects-table.md': '---\nx: 1\n---\n{{#products}}{{{org_readme}}}{{/products}}\n' }));
  assert.equal(run.status, 0, run.stderr);
  assert.ok(org.includes('\n# Acme-Tools\n') && org.includes('\n## tools\n\nKIT value\n'), org);
});
