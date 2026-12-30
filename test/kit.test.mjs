// The tests of this site's README kit: its coherence with the site (zurp-o-matic/kit-urls.mjs) —
// every URL of the site a file of the kit cites is a file of the built site, read in the kit's
// output, never in a list; a URL added to one of the site's templates is checked, a file gone from
// dist/ is caught —, the guard of zurp-o-matic/readme-kit.mjs on the site's templates (a name a
// template shows that its view does not hold fails the kit), and the guide's § 9 (the sheet of a
// member: its norm, what the site does out of it, what alone leaves a product out, the natures),
// rendered from the configuration through the view of the engine, never from a copy —, and the
// organisation README in English: the site's English texts, whose copies in content/readme-kit/ are
// those of content/en.yml —, and the image a sheet names for its README (`readmeImage`), in the header
// block of this site's template.
// The engine's own properties of the kit — its templates, its guide, the signal workflow, the members
// against the kit, the URLs in a text, the guard on any organisation's templates — are proved by
// the engine's own suite (zurp-o-matic/test/, `node --test zurp-o-matic/test/*.test.mjs`); its
// templates neutral, no text of an organisation in them, by the repository of the engine, of which
// zurp-o-matic/ is a copy.
//
// Run with `npm test` (needs `npm ci`). The kit is generated in a temporary site root (a copy of
// zurp-o-matic.yml, content/ and the simulator); its dist/ is written by the test.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import yaml from 'js-yaml';

import { readConfig } from '../zurp-o-matic/config.mjs';
import { readAndSnapshot, readSnapshot, SNAPSHOT_FILE } from '../zurp-o-matic/catalog/loader.mjs';
import { KIT_DIR, kitUrlProblems, readKit, siteUrlsIn } from '../zurp-o-matic/kit-urls.mjs';
import { CHECK_CONFIG, checkSource } from '../zurp-o-matic/catalog/member-kit.mjs';
import { KINDS, STRICT_KINDS, problem } from '../zurp-o-matic/catalog/problems.mjs';
import { catalogReport, memberKitReport } from '../zurp-o-matic/catalog/report.mjs';
import { catalogContent, englishContent, readEnglishMarkdown, readMarkdown, siteContent } from '../src/lib/content.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const ENGINE = join(ROOT, 'zurp-o-matic');

/** A temporary dist/: a file at each path. */
function makeDist(dir, paths) {
  for (const p of paths) {
    mkdirSync(dirname(join(dir, p)), { recursive: true });
    writeFileSync(join(dir, p), 'x');
  }
  return dir;
}

// 2 -------------------------------------------------------------------------------------------------
test('2. the kit of the simulator, through the command: every file it writes cites the site and is checked; a file gone from dist/, a URL added to a template — even encoded in another — fail, naming the URL and the file of the kit', async () => {
  const root = mkdtempSync(join(tmpdir(), 'zurp-root-'));
  cpSync(join(ROOT, 'zurp-o-matic.yml'), join(root, 'zurp-o-matic.yml'));
  // The site's interpretation (`files.interpretation`), where the configuration names it: the real one.
  symlinkSync(join(ROOT, 'src'), join(root, 'src'));
  cpSync(join(ROOT, 'content'), join(root, 'content'), { recursive: true });
  cpSync(join(ROOT, 'catalog-simulator'), join(root, 'catalog-simulator'), { recursive: true });
  await readAndSnapshot({ root, env: { ZURP_CATALOG: 'simulator' } });
  const config = readConfig(root);
  const kitCmd = () => execFileSync(process.execPath, [join(ENGINE, 'readme-kit.mjs'), '--root', root], { stdio: 'pipe' });
  const check = () => spawnSync(process.execPath, [join(ENGINE, 'kit-urls.mjs'), '--root', root], { encoding: 'utf8' });

  // Without the kit, or without dist/: a failure that says what to run.
  let run = check();
  assert.equal(run.status, 1);
  assert.match(run.stderr, /no README kit at .* — generate the kit first \(node zurp-o-matic\/readme-kit\.mjs\)/);
  assert.doesNotMatch(run.stderr, /npm run/, 'the engine names no script of the site');
  kitCmd();
  run = check();
  assert.equal(run.status, 1);
  assert.match(run.stderr, /no built site at .*\/dist — run the build first/);

  // Every file the kit writes cites the site, but the check of a member (the engine's code,
  // bundled: it names no site); dist/ gets a file at each path cited.
  const kit = readKit(join(root, KIT_DIR));
  const SCRIPT = 'readme-kit/check/member-check.mjs';
  assert.ok(kit.size >= 14 && kit.has('profile/README.md') && kit.has('readme-kit/README.md') && kit.has('readme-kit/footer.md') && kit.has('readme-kit/repos/kraken.md'));
  assert.ok(kit.has(SCRIPT) && kit.has('readme-kit/check/zurp-o-matic.yml') && kit.has('readme-kit/zurp-check.yml') && kit.has('readme-kit/member-check.yml'), 'the check, the configuration, the workflow and the step of CI');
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
  // Among them: the site's root, a product page, the status JSON given to shields.io, the guide's avatar.
  for (const path of ['index.html', 'kraken/index.html', 'brand/posters/kraken.webp', 'brand/status/kraken.json', 'brand/badges/kraken/hardware.svg', 'brand/signature.png', 'brand/avatar.png', 'brand/social/kraken.jpg']) {
    assert.ok(cited.has(path), `${path}: cited by the kit`);
  }
  assert.ok(![...cited].some((p) => p === null || p.includes('<')), 'no example is a path');
  const examples = kitUrlProblems(new Map([['g', kit.get('readme-kit/README.md')]]), { site: config.site, distDir: root }).examples;
  assert.ok(examples >= 3, `the guide's examples (<produit>, <slug>) left out: ${examples}`);
  const dist = makeDist(config.files.dist, cited);
  run = check();
  assert.equal(run.status, 0, run.stderr);
  const { checked } = kitUrlProblems(kit, { site: config.site, distDir: dist });
  assert.ok(run.stdout.startsWith(`OK: ${checked} URL(s) of https://zurp-astronomics.github.io cited by ${kit.size - 1} of the ${kit.size} file(s) of the README kit, every one a file of dist`), run.stdout);

  // A file gone from dist/: every file of the kit citing it says so.
  rmSync(join(dist, 'brand', 'signature.png'));
  run = check();
  assert.equal(run.status, 1);
  assert.match(run.stderr, /^FAIL: 2 problem\(s\)/);
  for (const name of ['readme-kit/footer.md', 'readme-kit/README.md']) {
    assert.ok(run.stderr.includes(`  - ${name}: https://zurp-astronomics.github.io/brand/signature.png is not a file of the built site (dist/brand/signature.png)\n`), `${name}\n${run.stderr}`);
  }
  writeFileSync(join(dist, 'brand', 'signature.png'), 'x');
  assert.equal(check().status, 0);

  // A URL of the site added to a template, with no file behind it: caught the day it is added.
  const footer = join(root, 'content', 'readme-kit', 'product-footer.md');
  const original = readFileSync(footer, 'utf8');
  assert.ok(original.includes('<!-- {{{footer.end}}} -->'));
  writeFileSync(footer, original.replace('<!-- {{{footer.end}}} -->', '<p><img src="{{{siteUrl}}}/brand/added-by-this-test.svg"></p>\n<!-- {{{footer.end}}} -->'));
  kitCmd();
  run = check();
  assert.equal(run.status, 1);
  assert.equal(
    run.stderr,
    'FAIL: 1 problem(s) of the README kit against the built site\n  - readme-kit/footer.md: https://zurp-astronomics.github.io/brand/added-by-this-test.svg is not a file of the built site (dist/brand/added-by-this-test.svg)\n',
  );
  writeFileSync(footer, original);

  // The same, encoded in another URL (a shields.io endpoint), in every product's header.
  const header = join(root, 'content', 'readme-kit', 'product-header.md');
  writeFileSync(header, readFileSync(header, 'utf8').replace('</div>', '![x](https://img.shields.io/endpoint?url={{#urlencode}}{{{siteUrl}}}/brand/added/{{{slug}}}.json{{/urlencode}})\n</div>'));
  kitCmd();
  run = check();
  assert.equal(run.status, 1);
  const slugs = [...kit.keys()].filter((n) => n.startsWith('readme-kit/repos/')).map((n) => n.slice('readme-kit/repos/'.length, -'.md'.length));
  assert.match(run.stderr, new RegExp(`^FAIL: ${slugs.length} problem\\(s\\)`));
  for (const slug of slugs) {
    assert.ok(run.stderr.includes(`  - readme-kit/repos/${slug}.md: https://zurp-astronomics.github.io/brand/added/${slug}.json is not a file of the built site (dist/brand/added/${slug}.json)\n`), slug);
  }
  rmSync(root, { recursive: true, force: true });
});

// 3 -------------------------------------------------------------------------------------------------
test('3. a template naming a value its view does not have fails the kit, nothing written, naming the template file and every absent name — a variable or a section, in every form, a partial too; a value present but empty (null, \'\', false, an empty list) and the helpers are names of the view', async () => {
  const root = mkdtempSync(join(tmpdir(), 'zurp-root-'));
  cpSync(join(ROOT, 'zurp-o-matic.yml'), join(root, 'zurp-o-matic.yml'));
  symlinkSync(join(ROOT, 'src'), join(root, 'src'));
  cpSync(join(ROOT, 'content'), join(root, 'content'), { recursive: true });
  cpSync(join(ROOT, 'catalog-simulator'), join(root, 'catalog-simulator'), { recursive: true });
  await readAndSnapshot({ root, env: { ZURP_CATALOG: 'simulator' } });
  const out = join(root, KIT_DIR);
  const kitCmd = () => spawnSync(process.execPath, [join(ENGINE, 'readme-kit.mjs'), '--root', root], { encoding: 'utf8' });
  const templates = join(root, 'content', 'readme-kit');
  /** `from` replaced by `to` in a file of the templates; returns what puts it back. */
  const edit = (file, from, to) => {
    const path = join(templates, file);
    const text = readFileSync(path, 'utf8');
    assert.ok(text.includes(from), `${file}: ${from}`);
    writeFileSync(path, text.replace(from, to));
    return () => writeFileSync(path, text);
  };

  // zUrp Astronomics' templates name only values of their views.
  let run = kitCmd();
  assert.equal(run.status, 0, run.stderr);
  assert.ok(readKit(out).has('readme-kit/repos/kraken.md'));

  // Names the engine's views do not hold — the values of the product header before the routes went to
  // the templates —, in every form: escaped, as is (both ways), a section, an inverted one, a name in a
  // section (not found there nor higher), a dotted name, a partial not given; one also in a partial.
  // `slug`, in the section, is found higher in the context: not absent. Twice the same: named once.
  const backHeader = edit(
    'product-header.md',
    '</div>',
    '{{plateUrl}} {{{pageUrl}}} {{&posterUrl}} {{#statusBadgeUrl}}x{{/statusBadgeUrl}} {{^placeholders}}y{{/placeholders}} {{#header}}{{socialUrl}} {{slug}}{{/header}} {{header.avatarUrl}} {{plateUrl}} {{> placeholderSize}}\n</div>',
  );
  // `homepage`: no field of a product (`url` became one, of the engine's base: zurp-o-matic/catalog/natures.mjs).
  const backTable = edit('projects-table.md', '</tr>', '<td>{{homepage}}</td>\n</tr>');
  run = kitCmd();
  assert.equal(run.status, 1, run.stdout);
  assert.ok(
    run.stderr.includes(
      'readme-kit: the templates name 9 value(s) their view does not have — Mustache would show them empty; nothing is written.\n' +
        '  - content/readme-kit/projects-table.md: homepage\n' +
        '  - content/readme-kit/product-header.md: plateUrl, pageUrl, posterUrl, statusBadgeUrl, placeholders, socialUrl, header.avatarUrl, {{> placeholderSize}}\n',
    ),
    run.stderr,
  );
  rmSync(out, { recursive: true, force: true });
  run = kitCmd();
  assert.equal(run.status, 1);
  assert.equal(existsSync(out), false, 'nothing is written');
  backHeader();
  backTable();

  // Present but empty is not absent: null, '', false, an empty list — named directly, dotted, or in a
  // section of the object that holds them; and the helpers of the view, `badge` and `urlencode`.
  const backValues = edit('kit.yml', '  hardwareAlt: hardware licence\n', "  hardwareAlt: hardware licence\n  nothing: null\n  emptyText: ''\n  shown: false\n  none: []\n");
  edit(
    'product-header.md',
    '</div>',
    '[{{header.nothing}}{{{header.emptyText}}}{{#header.shown}}x{{/header.shown}}{{#header.none}}y{{/header.none}}]' +
      '[{{#header}}{{&nothing}}{{emptyText}}{{^shown}}{{^none}}z{{/none}}{{/shown}}{{/header}}]' +
      '{{#badge}}label|message|blue{{/badge}} {{#urlencode}}{{{siteUrl}}}/{{/urlencode}}\n</div>',
  );
  run = kitCmd();
  assert.equal(run.status, 0, run.stderr);
  assert.ok(
    readFileSync(join(out, 'readme-kit', 'repos', 'kraken.md'), 'utf8').includes('[][z]![label: message](https://img.shields.io/badge/label-message-blue) https%3A%2F%2Fzurp-astronomics.github.io%2F\n</div>'),
  );
  backValues();
  rmSync(root, { recursive: true, force: true });
});

/** A temporary site root: a copy of the configuration (edited by `config` when given), content/ and the simulator; the site's interpretation linked. */
function siteRoot(config = null) {
  const root = mkdtempSync(join(tmpdir(), 'zurp-root-'));
  const text = readFileSync(join(ROOT, 'zurp-o-matic.yml'), 'utf8');
  writeFileSync(join(root, 'zurp-o-matic.yml'), config === null ? text : yaml.dump(config(yaml.load(text))));
  symlinkSync(join(ROOT, 'src'), join(root, 'src'));
  cpSync(join(ROOT, 'content'), join(root, 'content'), { recursive: true });
  cpSync(join(ROOT, 'catalog-simulator'), join(root, 'catalog-simulator'), { recursive: true });
  return root;
}

/** The kit of a site root, built from its simulator: every file it writes, by its name. */
async function kitOf(root) {
  await readAndSnapshot({ root, env: { ZURP_CATALOG: 'simulator' } });
  const run = spawnSync(process.execPath, [join(ENGINE, 'readme-kit.mjs'), '--root', root], { encoding: 'utf8' });
  assert.equal(run.status, 0, run.stderr);
  return readKit(join(root, KIT_DIR));
}

/** The guide's § 9, to its end. */
const S9 = '## 9. La fiche d\'un produit : la norme, et ce qui arrive hors norme\n';
const section9 = (guide) => {
  assert.equal(guide.split(S9).length, 2, 'one § 9');
  return guide.slice(guide.indexOf(S9));
};

// 4 -------------------------------------------------------------------------------------------------
test('4. the guide\'s § 9 says the sections, the statuses, the fields of a sheet (expected or optional) and what each nature requires from the configuration: a section, a status, a field added and a requirement changed in zurp-o-matic.yml are in the guide, the template unchanged', async () => {
  const has = (text, part, what) => assert.ok(text.includes(part), `${what}: ${part}\n---\n${text}`);
  const template = readFileSync(join(ROOT, 'content', 'readme-kit', 'guide.md'), 'utf8');

  // The site's configuration: each of its values is said, where the guide says it.
  const config = readConfig(ROOT);
  const root = siteRoot();
  const s9 = section9((await kitOf(root)).get('readme-kit/README.md'));
  const ids = (list) => list.map((id) => `\`${id}\``).join(', ');
  for (const id of config.vocabulary.sections) has(s9, `\n- \`${id}\``, `the section ${id}, in the list of the sections`);
  has(s9, `- **\`section\`** — **obligatoire** ; \`text\`, l'un de ${ids(config.vocabulary.sections)}.\n`, 'the field section');
  has(s9, `\`status:\` est l'un de ${ids(config.vocabulary.statuses)}. Le statut s'écrit à la\nmain`, 'the statuses');
  has(s9, `- **\`status\`** — **obligatoire** ; \`text\`, l'un de ${ids(config.vocabulary.statuses)}.\n`, 'the field status');
  has(s9, `\`${config.readmeKit.releasedStatus}\` est le statut\npublié`, 'the status published');
  for (const [name, spec] of Object.entries(config.sheetFields)) {
    has(s9, `- **\`${name}\`** — ${spec.optional ? 'facultatif' : '**attendu**'} ; \`${spec.type}\``, `the field ${name}, expected or optional`);
  }
  has(s9, '- **`accent`** — **attendu** ; `text`, qui suit l\'expression régulière `^#[0-9a-fA-F]{6}$` (« a #rrggbb colour »).\n', 'a pattern and what it means');
  has(s9, '- **`description`** — **attendu** ; `list` de `text`.\n', 'a list');
  has(s9, '- **`basedOn`** — facultatif ; `text`.\n', 'an optional field');
  has(s9, '- **`name`** — **obligatoire** ; `text`.\n', 'a field of the base');
  // An optional field absent is said in three cases only: the poster, the label of `custom`, a field a declared nature requires.
  has(s9, "- **Facultatif** : absent, le produit est publié sans lui, et le rapport n'en dit rien, sauf dans\n  trois cas : l'affiche, `poster` (« Pas d'affiche déclarée », ci-dessous) ; le libellé `custom`,\n  quand `kinds:` porte la nature `custom` ; un champ qu'exige une nature que la fiche déclare (« Les\n  natures d'un projet », ci-dessous). Dans ces trois cas, c'est un avis, jamais un échec, même en\n  mode strict.\n", 'what an optional field absent gets');
  has(s9, '- `hardware` : un fichier du manuel, `9_Assets/manual/assembly.<lang>.md`, lisible et non vide (une langue suffit, § 7).\n', 'a nature requiring a file of the manual');
  has(s9, '- `web` : le champ `url` dans la fiche, bien formé.\n', 'a nature requiring a field');
  has(s9, '- `software` : l\'un de : un fichier du manuel, `9_Assets/manual/usage.<lang>.md`, lisible et non vide (une langue suffit, § 7) ; ou le champ `docs` dans la fiche, bien formé.\n', 'a nature requiring one of two');
  has(s9, '- `custom` : seulement son libellé, `custom:` dans la fiche', 'the nature custom');
  for (const id of Object.keys(config.natures)) has(s9, `\n- \`${id}\` : `, `the nature ${id}`);
  // The strict mode: the key of the configuration, published as it is in the kit.
  has(s9, `<${checkSource(config.orgReadmeRepo)}${CHECK_CONFIG}>`, 'where the configuration is published');

  // A section, a status, two fields added and requirements changed in the configuration: the guide
  // says them, its template unchanged. None of them is said before (no product of the simulator
  // writes them: Chimera's section and Golem's status are others).
  for (const value of ['telescopes', 'archived', 'massKg', 'ratios']) assert.ok(!s9.includes(value), `${value}: not in the guide before`);
  const edited = siteRoot((c) => {
    c.vocabulary.sections.push('telescopes');
    c.vocabulary.statuses.push('archived');
    c.sheetFields.massKg = { type: 'number' };
    c.sheetFields.ratios = { type: 'list', items: { type: 'number' }, optional: true };
    c.natures.hardware = { requires: [{ repoFile: 'LICENSE-HARDWARE' }] };
    c.natures.firmware = { requires: [{ manual: 'setup' }, { anyOf: [{ field: 'docs' }, { repoFile: 'LICENSE-HARDWARE' }] }] };
    return c;
  });
  const changed = section9((await kitOf(edited)).get('readme-kit/README.md'));
  assert.equal(readFileSync(join(edited, 'content', 'readme-kit', 'guide.md'), 'utf8'), template, 'the template is the site\'s, unchanged');
  const sections = [...config.vocabulary.sections, 'telescopes'];
  const statuses = [...config.vocabulary.statuses, 'archived'];
  has(changed, '\n- `telescopes`\n', 'the section added, in the list of the sections (no title in content/readme-kit/sections.yml)');
  has(changed, `- **\`section\`** — **obligatoire** ; \`text\`, l'un de ${ids(sections)}.\n`, 'the section added, in the field section');
  has(changed, `\`status:\` est l'un de ${ids(statuses)}. Le statut`, 'the status added');
  has(changed, `- **\`status\`** — **obligatoire** ; \`text\`, l'un de ${ids(statuses)}.\n`, 'the status added, in the field status');
  has(changed, '- **`massKg`** — **attendu** ; `number`.\n', 'the field added, expected');
  has(changed, '- **`ratios`** — facultatif ; `list` de `number`.\n', 'the field added, optional');
  has(changed, '- `hardware` : le fichier `LICENSE-HARDWARE` à la racine du dépôt.\n', 'the requirement changed');
  assert.ok(!changed.includes('`9_Assets/manual/assembly.<lang>.md`'), 'the requirement replaced is no longer said');
  has(changed, '- `firmware` : un fichier du manuel, `9_Assets/manual/setup.<lang>.md`, lisible et non vide (une langue suffit, § 7) ; et l\'un de : le champ `docs` dans la fiche, bien formé ; ou le fichier `LICENSE-HARDWARE` à la racine du dépôt.\n', 'two requirements, one of them one of two');
  for (const s of [s9, changed]) assert.doesNotMatch(s, /\{\{|\}\}/, 'no marker left');
  rmSync(root, { recursive: true, force: true });
  rmSync(edited, { recursive: true, force: true });
});

// 4b ------------------------------------------------------------------------------------------------
test('4b. the guide cites the titles of the report as the engine writes them, and says of a poster and of an image of a manual what the strict mode does with it', async () => {
  const root = siteRoot();
  const guide = (await kitOf(root)).get('readme-kit/README.md').replace(/\s+/g, ' ');
  rmSync(root, { recursive: true, force: true });

  // The titles, read in the reports of the engine: one problem of every kind, and the members' own.
  const problems = Object.keys(KINDS).map((kind) => problem(kind, { repo: 'Kraken', message: kind }));
  const titlesOf = (markdown) => markdown.split('\n').filter((l) => /^###? /.test(l)).map((l) => l.replace(/^#+ /, ''));
  const report = catalogReport({ read: 'simulator', products: [], problems }).markdown;
  const members = memberKitReport({ members: 1, workflow: 'w', check: 'c', problems: problems.filter((p) => p.kind === 'member-kit') }).markdown;
  const titles = [...titlesOf(report), ...titlesOf(members)];
  const titleOf = (kind) => titlesOf(report.slice(0, report.indexOf(`\n- ${kind}\n`))).at(-1);

  // Every title the guide cites is one of them, or its beginning: an English quote that starts as one does.
  const firstWords = new Set(['Products', ...titles.map((t) => t.split(' ')[0])]);
  const cited = [...guide.matchAll(/« ([^«»]+) »/g)].map((m) => m[1]).filter((q) => firstWords.has(q.split(' ')[0]));
  assert.ok(cited.length >= 10, `the titles cited are read: ${cited.join(' | ')}`);
  for (const q of cited) assert.ok(titles.some((t) => t === q || t.startsWith(`${q} `)), `« ${q} »: no title of the report\n${titles.join('\n')}`);
  // And every kind of gap of a sheet, its poster and its manual among them, is cited by its title.
  for (const kind of ['product-skipped', 'sheet-field-left-out', 'sheet-field-missing', 'sheet-field-ignored', 'sheet-off-vocabulary', 'poster-left-out', 'poster-undeclared', 'readme-image-left-out', 'manual-left-out', 'org-notice']) {
    assert.ok(cited.some((q) => titleOf(kind).startsWith(q)), `${kind}: « ${titleOf(kind)} » is not cited`);
  }

  // What the strict mode does, as the engine's table of the kinds says it.
  const strict = (kind) => STRICT_KINDS.includes(kind);
  assert.deepEqual(['poster-undeclared', 'sheet-field-ignored', 'org-notice'].filter(strict), []);
  assert.ok(['poster-left-out', 'manual-left-out'].every(strict));
  for (const said of [
    "**Pas d'affiche déclarée** — la fiche n'a pas de `poster:` — : c'est permis.",
    'un avis qui ne fait jamais échouer le build, même en mode strict.',
    "c'est une faute : elle fait échouer le mode strict.",
    'sauf un champ ignoré et une affiche non déclarée, fait échouer le build',
    '**En mode strict (§ 9), elle fait échouer le build du site**',
  ]) assert.ok(guide.includes(said), said);
});

// 5 -------------------------------------------------------------------------------------------------
test('5. § 9 changes the guide alone: §§ 1 to 8 keep their number and title, and every other file of the kit — the header of each product, the footer, the signal workflow, the workflow and the step of the check — is byte for byte the same without it', async () => {
  const TITLES = [
    "## 1. README de l'organisation",
    '## 2. En-tête et pied de page de README de chaque produit',
    "## 3. Carte d'aperçu (Social preview) de chaque dépôt",
    "## 4. Avatar de l'organisation",
    '## 5. Arborescence et nommage des dépôts produit',
    '## 6. Publier un logiciel',
    "## 7. Le manuel d'un produit",
    '## 8. Le workflow de signal, et ce que le build compare',
    S9.trim(),
  ];
  const root = siteRoot();
  const kit = await kitOf(root);
  const guide = kit.get('readme-kit/README.md');
  assert.deepEqual(guide.split('\n').filter((l) => /^## \d+\. /.test(l)), TITLES, 'the numbered sections, in order');

  // The template without its § 9: every other file of the kit is the same, byte for byte.
  const file = join(root, 'content', 'readme-kit', 'guide.md');
  const template = readFileSync(file, 'utf8');
  writeFileSync(file, template.slice(0, template.indexOf(`\n${S9}`) + 1));
  rmSync(join(root, KIT_DIR), { recursive: true, force: true });
  const without = await kitOf(root);
  assert.ok(!without.get('readme-kit/README.md').includes(S9), 'the guide without its § 9');
  assert.deepEqual([...without.keys()], [...kit.keys()], 'the same files');
  for (const slug of ['basilisk', 'berserker', 'cyclops', 'kaiju', 'kraken', 'maelstrom', 'unicorn', 'wraith']) assert.ok(kit.has(`readme-kit/repos/${slug}.md`), slug);
  for (const name of ['readme-kit/footer.md', 'readme-kit/zurp-site.yml', 'readme-kit/zurp-check.yml', 'readme-kit/member-check.yml']) assert.ok(kit.has(name), name);
  for (const [name, text] of kit) if (name !== 'readme-kit/README.md') assert.equal(without.get(name), text, name);
  rmSync(root, { recursive: true, force: true });
});

// 6 -------------------------------------------------------------------------------------------------
/**
 * The English texts of content/en.yml the README kit holds a copy of, and what of these copies is not
 * the text it copies: each named, the text of en.yml and the file to change with it.
 */
function copyGaps(root) {
  const read = (rel) => yaml.load(readFileSync(join(root, 'content', rel), 'utf8'));
  const en = read('en.yml');
  const { orgReadme } = read('readme-kit/kit.yml');
  const { sections } = read('readme-kit/sections.yml');
  const gaps = [];
  const compare = (key, text, file, copy) => {
    if (copy !== text) gaps.push(`content/en.yml \`${key}\` → content/readme-kit/${file}: ${JSON.stringify(copy)}, not ${JSON.stringify(text)}`);
  };
  for (const key of ['tagline', 'affiliation']) compare(key, en[key], `kit.yml \`orgReadme.${key}\``, orgReadme[key]);
  for (const id of new Set([...Object.keys(en.sections), ...sections.map((s) => s.id)])) {
    compare(`sections.${id}`, en.sections[id], `sections.yml \`${id}\``, sections.find((s) => s.id === id)?.title);
  }
  return gaps;
}

test('6. the organisation README is in English: the site\'s tagline, pitch, titles of the sections and signature as content/en.yml and home/pitch.en.md write them, none of their French; a field a sheet writes by language in English alone, or in the first language written without it, a field written once as it is; a copy that is no longer the text of content/en.yml is named', async () => {
  assert.deepEqual(copyGaps(ROOT), [], 'the copies of the README kit are the texts of content/en.yml: change both');

  const site = siteContent(ROOT);
  const en = englishContent(ROOT);
  const pitch = readEnglishMarkdown('home/pitch.md', ROOT).trim();
  const root = siteRoot();
  // The simulator's Wraith and Unicorn write their tagline by language, with an English one; here
  // Kraken's has no English, and Unicorn's upstream project is written by language too.
  const editSheet = (repo, from, to) => {
    const file = join(root, 'catalog-simulator', 'repos', repo, '9_Assets', 'zurp.yml');
    const text = readFileSync(file, 'utf8');
    assert.match(text, from);
    writeFileSync(file, text.replace(from, to));
    return yaml.load(readFileSync(file, 'utf8'));
  };
  const kraken = editSheet('kraken', /^tagline: .*$/m, 'tagline:\n  fr: Un boîtier d’alimentation.\n  de: Ein Netzteil.');
  const unicorn = editSheet('unicorn', /^basedOn: .*$/m, 'basedOn:\n  fr: le projet TeenAstro\n  en: the TeenAstro project');
  const sheetOf = (repo) => yaml.load(readFileSync(join(root, 'catalog-simulator', 'repos', repo, '9_Assets', 'zurp.yml'), 'utf8'));
  const org = (await kitOf(root)).get('profile/README.md');
  const lines = org.split('\n');
  const row = (name) => org.split('<tr>').find((r) => r.includes(`>${name}</a></b>`));

  // The site's texts, each where it is shown, in English.
  assert.ok(lines.includes(`*${en.tagline}*`), 'the tagline');
  assert.ok(lines.includes(`Welcome to DIY hell. ${pitch}`), 'the pitch');
  assert.ok(lines.includes(`*${site.name} — ${en.affiliation}.*`), 'the signature');
  for (const id of ['mounts', 'cameras', 'gadgets']) assert.ok(lines.includes(`#### ${en.sections[id]}`), `the title of ${id}`);
  assert.ok(lines.includes('### Coming soon') && en.sections.future === 'Coming soon', 'the title of the section to come, nothing after it');
  const french = [site.tagline, site.affiliation, readMarkdown('home/pitch.md', ROOT).trim(), ...catalogContent(ROOT).sections.map((s) => s.title)];
  for (const text of french) assert.ok(!org.includes(text), `no French: ${text}`);

  // The fields of the sheets.
  const { tagline } = sheetOf('wraith');
  assert.ok(row('Wraith').includes(`</b> — ${tagline.en.trim()} <a `) && !row('Wraith').includes(tagline.fr.trim()), 'by language: the English alone');
  assert.ok(row('Unicorn').includes(`</b> — ${unicorn.tagline.en} <a `) && row('Unicorn').includes('<sub>Based on the TeenAstro project</sub>'), 'every field shown, `basedOn` too');
  assert.ok(row('Kraken').includes(`</b> — ${kraken.tagline.fr} <a `), 'without English: the first language written, alone');
  assert.ok(row('Kaiju').includes(`</b> — ${sheetOf('kaiju').tagline} <a `), 'written once: as it is');

  // A text of content/en.yml changed without its copy: each one named.
  const file = join(root, 'content', 'en.yml');
  const changed = yaml.load(readFileSync(file, 'utf8'));
  changed.tagline = 'Another tagline.';
  changed.affiliation = 'another affiliation';
  for (const id of Object.keys(changed.sections)) changed.sections[id] += ' (changed)';
  changed.sections.telescopes = 'Telescopes';
  writeFileSync(file, yaml.dump(changed));
  assert.deepEqual(
    copyGaps(root).map((gap) => gap.split(': ')[0]),
    [
      'content/en.yml `tagline` → content/readme-kit/kit.yml `orgReadme.tagline`',
      'content/en.yml `affiliation` → content/readme-kit/kit.yml `orgReadme.affiliation`',
      ...Object.keys(changed.sections).map((id) => `content/en.yml \`sections.${id}\` → content/readme-kit/sections.yml \`${id}\``),
    ],
  );
  rmSync(root, { recursive: true, force: true });
});

// 7 -------------------------------------------------------------------------------------------------
test('7. the image a sheet names for its README (`readmeImage`): the header block shows it in place of the poster, 800 px wide, its alt text, a link to the product\'s page, the badges unchanged; absent, undecodable or ill-named, the block with the poster, said by the report, nothing failing; every other file of the kit, and what the site receives of each product, the same', async () => {
  const root = siteRoot();
  const snapshot = () => readSnapshot(join(root, SNAPSHOT_FILE), readConfig(root));
  const header = (slug) => `readme-kit/repos/${slug}.md`;
  const before = await kitOf(root);
  const read = snapshot();
  assert.ok(read.products.every((p) => p.readmeImagePath === null), 'no sheet of the simulator names one');

  const assets = (slug, ...path) => join(root, 'catalog-simulator', 'repos', slug, '9_Assets', ...path);
  const name = (slug, value) => writeFileSync(assets(slug, 'zurp.yml'), `${readFileSync(assets(slug, 'zurp.yml'), 'utf8').trimEnd()}\nreadmeImage: ${value}\n`);
  // There, an image: Kraken, which has a poster; Berserker, which has none.
  for (const slug of ['kraken', 'berserker']) {
    mkdirSync(assets(slug, 'photos'));
    cpSync(assets('hydra', 'hydra.png'), assets(slug, 'photos', 'built.png'));
    name(slug, 'photos/built.png');
  }
  // Left out: absent, not an image, out of 9_Assets/, of a format refused.
  name('maelstrom', 'gone.webp');
  writeFileSync(assets('wraith', 'text.png'), 'not an image');
  name('wraith', 'text.png');
  name('kaiju', '../kaiju.webp');
  name('unicorn', 'built.gif');
  const after = await kitOf(root);

  // The block with the image: the one of before, its line of the poster (none for Berserker) replaced.
  const IMAGE_LINE = /(<div align="center">\n\n)(<a [^\n]*<\/a>\n)?\n/;
  assert.match(before.get(header('kraken')), /<img src="9_Assets\/kraken\.webp" /);
  assert.ok(!before.get(header('berserker')).includes('<img'));
  for (const slug of ['kraken', 'berserker']) {
    const photo = `<a href="https://zurp-astronomics.github.io/${slug}/"><img src="9_Assets/photos/built.png" alt="zUrp Astronomics product photo" width="800"></a>\n`;
    assert.match(before.get(header(slug)), IMAGE_LINE, slug);
    assert.equal(after.get(header(slug)), before.get(header(slug)).replace(IMAGE_LINE, (_, open) => `${open}${photo}\n`), slug);
  }
  // Every other file — the blocks of the images left out and of the sheets without the field, the
  // organisation README, the guide — is the one of before, byte for byte.
  assert.deepEqual([...after.keys()], [...before.keys()], 'the same files');
  for (const [file, text] of before) if (![header('kraken'), header('berserker')].includes(file)) assert.equal(after.get(file), text, file);

  // The report says each image left out, by its kind; nothing of the two shown.
  const now = snapshot();
  const said = now.problems.filter((p) => p.field === 'readmeImage').map((p) => [p.repo.toLowerCase(), p.kind]);
  assert.deepEqual(said.sort(), [['kaiju', 'sheet-field-left-out'], ['maelstrom', 'readme-image-left-out'], ['unicorn', 'sheet-field-left-out'], ['wraith', 'readme-image-left-out']]);
  const { markdown } = catalogReport(now);
  const section = markdown.split('\n### ').find((s) => s.startsWith('Images of a README header left out'));
  assert.ok(section, markdown);
  for (const file of ['9_Assets/gone.webp', '9_Assets/text.png']) assert.ok(section.includes(file), `${file}\n${section}`);

  // The site receives the same products, their posters included: the path of the image is all that is added.
  const PATHS = { kraken: '9_Assets/photos/built.png', berserker: '9_Assets/photos/built.png' };
  assert.deepEqual(now.products, read.products.map((p) => ({ ...p, readmeImagePath: PATHS[p.slug] ?? null })));
  rmSync(root, { recursive: true, force: true });
});
