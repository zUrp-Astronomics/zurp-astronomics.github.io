// The tests of the engine's frontier with this site: the site's configuration holds the
// organisation's current values and says what the site's content/ says; the engine's code writes
// none of them and names no route of the site; the engine's own names this site and its members rely
// on are what they are; and the site orders its catalog as the engine does.
//
// The engine's own properties — another organisation's configuration really read, its imports, the
// formats and languages it does not name, the snapshot, the order — are proved by its own suite, on a
// data set of its own (zurp-o-matic/test/, `node --test zurp-o-matic/test/*.test.mjs`). The code of
// the engine walked here is its modules: that suite and its data set are not (they name what the
// engine may not).
//
// Run with `npm test` (needs `npm ci`).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import yaml from 'js-yaml';

import { CONFIG_FILE, readConfig } from '../zurp-o-matic/config.mjs';
import { SOURCE_VAR, TOKEN_VAR } from '../zurp-o-matic/catalog/source.mjs';
import { SNAPSHOT_DIR, SNAPSHOT_FILE, readAndSnapshot, readSnapshot } from '../zurp-o-matic/catalog/loader.mjs';
import { REPORT_FILE } from '../zurp-o-matic/catalog/report.mjs';
import { SIGNAL_EVENT, SIGNAL_SECRET, SIGNAL_WORKFLOW } from '../zurp-o-matic/catalog/member-kit.mjs';
import { loadInterpretation } from '../zurp-o-matic/catalog/interpretation.mjs';
import { loadBuiltCatalog } from '../zurp-o-matic/catalog/built.mjs';
import { assembleCatalog } from '../zurp-o-matic/catalog/assemble.mjs';
import { DEFAULT_NATURES, manualNamesRequired } from '../zurp-o-matic/catalog/natures.mjs';
import { INSTALL_ARTIFACTS } from '../zurp-o-matic/install/install.mjs';
import { MANUAL_FAB_TAB, MANUAL_INSTALL_TAB, catalogContent, manualTabIds, siteContent } from '../src/lib/content.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const ENGINE = join(ROOT, 'zurp-o-matic');
/** The engine's own suite and its data set (zurp-o-matic/test/): not the engine's code. */
const ENGINE_SUITE = join(ENGINE, 'test');
const PNG = await sharp({ create: { width: 4, height: 4, channels: 3, background: '#123456' } }).png().toBuffer();

const walk = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)]));
const codeOf = (dir) => walk(dir).filter((f) => /\.(mjs|js|cjs|ts)$/.test(f));
/** The modules of the engine: its suite and its data set left out. */
const engineCode = () => codeOf(ENGINE).filter((f) => !f.startsWith(ENGINE_SUITE + sep));
/** The text of a module without its comments (block comments, and `//` comments at a line's start or after a blank). */
const withoutComments = (text) => text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/.*$/gm, '$1');

/** Another organisation: its name, its folders, its sheet, its vocabulary — none of the site's. */
const OTHER = {
  org: 'Other-Org',
  site: 'https://other-org.github.io/',
  // Its reserved slugs, none of the site's.
  reservedSlugs: ['shop'],
  orgReadmeRepo: '.github',
  members: { assets: 'Assets', sheet: 'card.yml', manual: 'docs' },
  vocabulary: { sections: ['tools'], statuses: ['draft', 'done'], manualTabs: ['intro', 'howto'] },
  readmeKit: { releasedStatus: 'done', futureSection: 'tools' },
  // Its own fields, none of the site's: a number, an optional list of texts, a text of a pattern.
  sheetFields: {
    pages: { type: 'number' },
    tags: { type: 'list', items: { type: 'text' }, optional: true },
    caseNumber: { type: 'text', pattern: '^ZE-[0-9]{4}$', means: 'a case number ZE-nnnn' },
  },
  files: {
    simulator: 'sim',
    readmeKitTemplates: 'texts/kit',
    readmeKitSiteTexts: 'texts/site.yml',
    readmeKitSections: 'texts/catalog.yml',
    readmeKitPitch: 'texts/pitch.md',
    dist: 'public_html',
  },
};
/** A sheet of the other organisation: the engine's fields and its own — none of the site's. */
const sheetOf = (fields = {}) =>
  yaml.dump(
    Object.fromEntries(
      Object.entries({ name: 'Widget', section: 'tools', status: 'draft', poster: 'pic.png', pages: 12, caseNumber: 'ZE-0042', ...fields }).filter(([, v]) => v !== undefined),
    ),
  );

// 3 -------------------------------------------------------------------------------------------------
test('3. the site’s configuration holds the organisation’s current values, and its vocabulary is the one of content/', () => {
  const config = readConfig(ROOT);
  assert.equal(config.file, join(ROOT, 'zurp-o-matic.yml'));
  assert.equal(config.strict, false, 'zUrp Astronomics is not strict');
  assert.equal(config.org, 'zUrp-Astronomics');
  assert.equal(config.site, 'https://zurp-astronomics.github.io');
  assert.equal(config.orgReadmeRepo, 'zUrp-Astronomics/.github');
  assert.deepEqual(config.members, { assets: '9_Assets', sheet: '9_Assets/zurp.yml', manual: '9_Assets/manual' });
  assert.deepEqual(config.vocabulary.statuses, ['wip', 'future', 'released']);
  assert.deepEqual(config.readmeKit, { releasedStatus: 'released', futureSection: 'future' });
  assert.equal(config.files.simulator, join(ROOT, 'catalog-simulator'));
  assert.equal(config.files.dist, join(ROOT, 'dist'));
  // No route of the site: the engine delivers, the site renders (ticket #13).
  assert.ok(!('routes' in config));
  assert.doesNotMatch(readFileSync(config.file, 'utf8'), /^routes:/m, 'no `routes` in zurp-o-matic.yml');
  assert.deepEqual(config.reservedSlugs, ['brand']);
  // What zUrp Astronomics reads of its members beside their sheet: the artifacts of a release, by
  // kind (the site interprets them: src/lib/install.mjs), and its hardware licence at their root.
  assert.deepEqual(config.artifacts, {
    kinds: {
      'esp-manifest': { match: 'manifest.json', fetch: 'download' },
      'esp-image': { match: '*.bin', fetch: 'download' },
      bench: { match: '*_bench.html', fetch: 'download' },
      hex: { match: '*.hex', fetch: 'link' },
      img: { match: '*.img.xz', fetch: 'link' },
      // Ticket #156: the fabrication files of the boards (src/lib/fab.mjs), linked, selecting the
      // release; ticket #160: each pattern takes the exact name and its variants (a suffix).
      'board-readme': { match: '*_0-README*', fetch: 'link' },
      'board-schematics': { match: '*_1-Schematics*', fetch: 'link' },
      'board-views': { match: '*_2-view_*', fetch: 'link' },
      'board-gerber': { match: '*_3-Gerber*', fetch: 'link' },
      'board-bom': { match: '*_4-BoM*', fetch: 'link' },
      'board-pnp': { match: '*_5-PnP*', fetch: 'link' },
      'board-fab': { match: '*_fab.zip', fetch: 'link' },
    },
    select: ['esp-manifest', 'hex', 'img', 'board-readme', 'board-schematics', 'board-views', 'board-gerber', 'board-bom', 'board-pnp', 'board-fab'],
  });
  assert.deepEqual(config.repoFiles, ['LICENSE-HARDWARE']);
  assert.equal(config.files.interpretation, join(ROOT, 'src', 'lib', 'catalog-interpretation.mjs'), 'the site\'s interpretation, the module src/data/catalog.ts calls too');
  assert.match(readFileSync(join(ROOT, 'src', 'data', 'catalog.ts'), 'utf8'), /from '\.\.\/lib\/catalog-interpretation\.mjs'/, 'the pages read the same interpretation');
  // The organisation's own fields of a sheet, its extension of the engine's base: those of the sheets
  // of zUrp Astronomics, with their rules as they were.
  assert.deepEqual(config.sheetFields, {
    tagline: { type: 'text', optional: false },
    slogan: { type: 'text', optional: false },
    category: { type: 'text', optional: false },
    description: { type: 'list', optional: false, items: { type: 'text', optional: false } },
    basedOn: { type: 'text', optional: true },
    posterAlt: { type: 'text', optional: false },
    accent: { type: 'text', optional: false, pattern: '^#[0-9a-fA-F]{6}$', means: 'a #rrggbb colour' },
    icon: { type: 'text', optional: true, means: 'the image the organisation README shows for the project, by its path in 9_Assets/: the same file as poster, by the norm; written once, never by language' },
  });
  // The same identifiers on both sides (they live in both during this lot): the sections and their
  // order, the statuses, the tabs and their order, the Install tab.
  const catalog = catalogContent(ROOT);
  assert.deepEqual(config.vocabulary.sections, catalog.sections.map((s) => s.id), 'the sections of content/catalog.yml');
  assert.deepEqual(config.vocabulary.statuses, Object.keys(catalog.statuses), 'the statuses of content/catalog.yml');
  assert.deepEqual(config.vocabulary.manualTabs, manualTabIds(ROOT), 'the tabs of content/site.yml');
  // The tab that holds the Install block is the site's rule (src/lib/manual.mjs), not the engine's.
  assert.ok(!('installTab' in config.vocabulary), 'no Install tab in the engine\'s configuration');
  assert.ok(config.vocabulary.manualTabs.includes(MANUAL_INSTALL_TAB), 'the site\'s Install tab is a tab of the vocabulary');
  assert.ok(config.vocabulary.manualTabs.includes(MANUAL_FAB_TAB), 'the site\'s tab of the fabrication files is a tab of the vocabulary');
  assert.equal(siteContent(ROOT).org.url.replace(/\/+$/, ''), `https://github.com/${config.org}`, 'the organisation of content/site.yml');
  // The site reads its URL there; the deployment, the repository of the organisation README.
  assert.doesNotMatch(readFileSync(join(ROOT, 'astro.config.mjs'), 'utf8'), /zurp-astronomics\.github\.io/i, 'no site URL in astro.config.mjs');
  assert.doesNotMatch(readFileSync(join(ROOT, 'src', 'layouts', 'V2Layout.astro'), 'utf8'), /zurp-astronomics\.github\.io/i, 'no site URL in the layout');
  const deploy = readFileSync(join(ROOT, '.github', 'workflows', 'deploy.yml'), 'utf8');
  assert.match(deploy, /\n {10}repository: \$\{\{ needs\.build\.outputs\.org-readme-repo \}\}\n/);
  assert.match(deploy, /\n {10}repo=\$\(node zurp-o-matic\/config\.mjs org-readme-repo\)\n/);
  const print = (what) => execFileSync(process.execPath, [join(ENGINE, 'config.mjs'), what], { encoding: 'utf8' });
  assert.equal(print('org-readme-repo'), 'zUrp-Astronomics/.github\n');
  assert.equal(print('site'), 'https://zurp-astronomics.github.io\n');
});

// 3b ------------------------------------------------------------------------------------------------
test('3b. the engine\'s own names this site, its deployment and its members rely on: the snapshot\'s folder, file and report, the variables of the build\'s source and token, the signal workflow\'s path, event and secret', () => {
  // The engine's suite names them by these constants; their values are what deploy.yml, CLAUDE.md,
  // .gitignore, the kit's guide (content/readme-kit/guide.md) and every member's workflow hold.
  assert.equal(SNAPSHOT_DIR, '.zurp-catalog');
  assert.equal(SNAPSHOT_FILE, '.zurp-catalog/remote.json');
  assert.equal(REPORT_FILE, '.zurp-catalog/report.md');
  assert.equal(SOURCE_VAR, 'ZURP_CATALOG');
  assert.equal(TOKEN_VAR, 'ZURP_GITHUB_TOKEN');
  assert.equal(SIGNAL_WORKFLOW, '.github/workflows/zurp-site.yml');
  assert.equal(SIGNAL_EVENT, 'zurp-catalog');
  assert.equal(SIGNAL_SECRET, 'ZURP_SITE_DISPATCH');
});

// 5 -------------------------------------------------------------------------------------------------
test('5. the code of the engine writes none of the organisation’s values (they are its configuration’s), and names no file of the site (the configuration names those)', () => {
  const config = readConfig(ROOT);
  const host = new URL(config.site).host;
  // Each value as a written string of the code (comments left out): the distinctive ones anywhere in
  // a string, the identifiers (and the name `.github`, which api.github.com holds) as a whole string.
  // `members.manual` alone (`manual`) is left out: it is also the name of the snapshot's own folder
  // of manual images (.zurp-catalog/manual/); `9_Assets/manual` is looked for.
  const inside = [
    config.org,
    host,
    config.site,
    config.orgReadmeRepo,
    config.members.assets,
    config.members.sheet.split('/').pop(),
    config.members.sheet,
    config.members.manual,
    relative(ROOT, config.files.simulator),
    // What it reads of its members beside their sheet: the patterns of its artifacts, the files of their root.
    ...Object.values(config.artifacts.kinds).map((k) => k.match),
    ...config.repoFiles,
  ];
  // The organisation's own fields of a sheet are its values too: the engine never names them, as a
  // string or as a property (`p.tagline`, `p['tagline']`).
  const own = Object.keys(config.sheetFields);
  assert.ok(own.includes('tagline') && own.includes('accent'), 'the fields of the site are read');
  // A kind of artifact that is also the name of an encoding of Node (`hex`: digest('hex')) is left out
  // as a whole string; its pattern (`*.hex`) is looked for.
  const kinds = Object.keys(config.artifacts.kinds).filter((k) => !Buffer.isEncoding(k));
  // The engine's own natures require nothing (zurp-o-matic/catalog/natures.mjs): they name no file
  // of a manual, and every tab of the site's vocabulary is looked for — what a nature requires is the
  // site's, in its zurp-o-matic.yml (`natures`).
  assert.deepEqual(manualNamesRequired(DEFAULT_NATURES), [], 'the engine\'s natures name no file of a manual');
  const whole = [config.orgReadmeRepo.split('/')[1], ...config.vocabulary.sections, ...config.vocabulary.statuses, ...config.vocabulary.manualTabs, ...kinds, ...own];
  assert.ok(inside.includes('manifest.json') && whole.includes('bench') && !whole.includes('hex'), 'the kinds of artifact of the site are read');
  // The site's own files and folders, which the engine never reads on its own (astro.config.mjs by a
  // regex was the last one).
  inside.push('astro.config', 'src/', 'scripts/', 'content/', 'package.json');
  // The kinds of artifact of the engine's install tool (zurp-o-matic/install/: the human's decision
  // of 2026-12-02, ticket #114) are the engine's, which the site declares as the tool reads them: the
  // tool's modules alone may name them, read from its export, never copied here; every other module
  // of the engine stays looked at for them.
  const installValues = [...Object.keys(INSTALL_ARTIFACTS.kinds), ...Object.values(INSTALL_ARTIFACTS.kinds).map((k) => k.match)];
  assert.ok(installValues.includes('manifest.json') && installValues.includes('bench'), 'the kinds of the install tool are read');
  const ofInstallTool = (file) => file.startsWith(join(ENGINE, 'install') + sep);
  const found = [];
  const code = engineCode();
  assert.ok(code.length >= 10 && !code.some((f) => f.startsWith(ENGINE_SUITE)), 'the modules of the engine, without its suite');
  for (const file of code) {
    const text = withoutComments(readFileSync(file, 'utf8'));
    const named = (v) => !(ofInstallTool(file) && installValues.includes(v));
    for (const [literal] of text.matchAll(/'[^'\n]*'|"[^"\n]*"|`[^`]*`/g)) {
      const inner = literal.slice(1, -1);
      for (const v of inside.filter(named)) if (inner.toLowerCase().includes(v.toLowerCase())) found.push(`${relative(ROOT, file)}: ${literal} (${v})`);
      for (const v of whole.filter(named)) if (inner === v) found.push(`${relative(ROOT, file)}: ${literal} (${v})`);
    }
    for (const name of own) {
      for (const [access] of text.matchAll(new RegExp(`[\\w$]*\\??\\.${name}\\b|\\[\\s*['"\`]${name}['"\`]\\s*\\]`, 'g'))) found.push(`${relative(ROOT, file)}: ${access}`);
    }
  }
  // The three found that are no value of the organisation, nor a file of the site the engine reads,
  // each named whole — anything else fails:
  //   - packages.mjs names package.json in the message that tells the human what to declare there, when
  //     an npm package is not installed: it never reads it;
  //   - the two accesses by the name of a field are not a product's: the README kit shows the tagline of
  //     the site (content/site.yml, read through `files.readmeKitSiteTexts`), a text of the site.
  const ADMITTED = [
    "zurp-o-matic/packages.mjs: 'The packages to declare in its package.json: zurp-o-matic/setup/README.md, § 2.' (package.json)",
    'zurp-o-matic/readme-kit.mjs: site?.tagline',
    'zurp-o-matic/readme-kit.mjs: site.tagline',
  ];
  assert.deepEqual(found, ADMITTED, 'a value of the organisation written in the engine');
});

test('5b. the code of the engine names no route of the site: no path of a page or a file the README kit cites, no route of the configuration, no reserved slug — they are the organisation\'s', () => {
  const config = readConfig(ROOT);
  // The paths of the site the kit's templates write after {{{siteUrl}}}, their fixed parts (between
  // the markers and the placeholders) that name something: `/brand/posters/`, `/software.svg`…
  const parts = new Set();
  const templates = readdirSync(config.files.readmeKitTemplates).filter((f) => f.endsWith('.md'));
  for (const f of templates) {
    for (const [, path] of readFileSync(join(config.files.readmeKitTemplates, f), 'utf8').matchAll(/\{\{\{siteUrl\}\}\}(\/[^\s"'`()[\]]*)/g)) {
      for (const part of path.split(/\{\{[^}]*\}\}\}?|<[A-Za-z][\w-]*>/)) if (part.includes('/') && /[a-z]/i.test(part)) parts.add(part);
    }
  }
  for (const p of ['/brand/posters/', '/brand/status/', '/brand/badges/', '/brand/avatar.png', '/brand/signature.png']) assert.ok(parts.has(p), `${p}: a path of the site, read from the templates`);
  assert.deepEqual(config.reservedSlugs, ['brand'], 'the slug zUrp Astronomics reserves');
  const found = [];
  for (const file of engineCode()) {
    const text = withoutComments(readFileSync(file, 'utf8'));
    const where = relative(ROOT, file);
    // A reserved slug: nowhere in the code, a string or not.
    for (const slug of config.reservedSlugs) if (new RegExp(`\\b${slug}\\b`, 'i').test(text)) found.push(`${where}: ${slug}`);
    for (const [literal] of text.matchAll(/'[^'\n]*'|"[^"\n]*"|`[^`]*`/g)) {
      for (const part of parts) if (literal.toLowerCase().includes(part.toLowerCase())) found.push(`${where}: ${literal} (${part})`);
    }
  }
  assert.deepEqual(found, [], 'a route of the site, or a reserved slug, written in the engine');
});

// 9b ------------------------------------------------------------------------------------------------
const slugsOf = (products) => products.map((p) => p.slug);

/** A root of the other organisation with two sections, five products, three releases; `reading`: its module of interpretation, or none. */
function orderedRoot(reading = null) {
  const root = mkdtempSync(join(tmpdir(), 'zurp-order-'));
  const files = reading === null ? OTHER.files : { ...OTHER.files, interpretation: 'lib/reading.mjs' };
  writeFileSync(join(root, CONFIG_FILE), yaml.dump({ ...OTHER, vocabulary: { ...OTHER.vocabulary, sections: ['tools', 'parts'] }, files }));
  if (reading !== null) {
    mkdirSync(join(root, 'lib'));
    writeFileSync(join(root, 'lib', 'reading.mjs'), reading);
  }
  for (const [name, section, at] of [['Alpha', 'tools', '2026-10-01T00:00:00Z'], ['Bravo', 'tools'], ['Charlie', 'tools', '2026-09-01T00:00:00Z'], ['Delta', 'parts'], ['Foxtrot', 'parts', '2026-08-01T00:00:00Z']]) {
    mkdirSync(join(root, 'sim', 'repos', name, 'Assets'), { recursive: true });
    writeFileSync(join(root, 'sim', 'repos', name, 'Assets', 'card.yml'), sheetOf({ name, section }));
    writeFileSync(join(root, 'sim', 'repos', name, 'Assets', 'pic.png'), PNG);
    if (at) {
      mkdirSync(join(root, 'sim', 'releases'), { recursive: true });
      writeFileSync(join(root, 'sim', 'releases', `${name}.json`), JSON.stringify([{ tag_name: 'v1.0.0', published_at: at, draft: false, prerelease: false }]));
    }
  }
  return root;
}
const ORDERING = `export function interpret() {
  return { problems: [] };
}
export const compareInSection = (a, b) => b.name.localeCompare(a.name, 'en');
`;

test('9b. one order everywhere: the organisation\'s `compareInSection` orders the catalog the scripts after the build read (built.mjs: the README kit, the checks) and the one the site assembles (src/data/catalog.ts), through the same function; without it, the default; one that is not a function fails the build, naming the module and the export', async () => {
  // Without an interpretation: the default, the sections of the configuration.
  const plain = orderedRoot();
  await readAndSnapshot({ root: plain, env: { ZURP_CATALOG: 'simulator' } });
  const byDefault = await loadBuiltCatalog({ root: plain });
  assert.deepEqual(byDefault.sections.map((s) => s.id), ['tools', 'parts']);
  assert.deepEqual(slugsOf(byDefault.products), ['alpha', 'charlie', 'bravo', 'foxtrot', 'delta'], 'the default');
  // With the organisation's order: the built catalog in its order, inside each section only.
  const root = orderedRoot(ORDERING);
  await readAndSnapshot({ root, env: { ZURP_CATALOG: 'simulator' } });
  const config = readConfig(root);
  const built = await loadBuiltCatalog({ root });
  assert.deepEqual(built.sections.map((s) => s.id), ['tools', 'parts'], 'the sections of the configuration');
  assert.deepEqual(slugsOf(built.products), ['charlie', 'bravo', 'alpha', 'foxtrot', 'delta'], 'the name backwards, inside each section');
  // The site's side, as src/data/catalog.ts does it: the products read back from the snapshot, the
  // order of the same loadInterpretation, assembled before the site's interpretation reads them.
  const interpretation = await loadInterpretation(config);
  assert.equal(typeof interpretation.compareInSection, 'function');
  const site = assembleCatalog({ products: readSnapshot(join(root, SNAPSHOT_FILE), config).products, sections: config.vocabulary.sections.map((id) => ({ id })), order: interpretation.compareInSection });
  assert.deepEqual(slugsOf(site), slugsOf(built.products), 'the same order on both sides');
  // Both sides pass that order to assembleCatalog; the site, before its interpretation reads the products.
  const code = (path) => withoutComments(readFileSync(join(ROOT, path), 'utf8'));
  const site_ = code('src/data/catalog.ts');
  assert.match(site_, /const interpretation = await loadInterpretation\(readConfig\(process\.cwd\(\)\)\);/, 'the site loads the interpretation the configuration names');
  assert.match(site_, /assembleCatalog\(\{ products, sections, order: interpretation\?\.compareInSection \}\)\.map\(\(product\) => withInterpretation\(/, 'the site assembles with that order, then interprets');
  assert.equal(site_.match(/assembleCatalog\(/g).length, 1, 'one assembly on the site');
  const scripts = code('zurp-o-matic/catalog/built.mjs');
  assert.match(scripts, /const interpretation = await loadInterpretation\(config\);/);
  assert.match(scripts, /assembleCatalog\(\{ products: snapshot\.products, sections, order: interpretation\?\.compareInSection \}\)/, 'the scripts assemble with that order');
  assert.equal(scripts.match(/assembleCatalog\(/g).length, 1, 'one assembly for the scripts');
  // An order that is not a function: the organisation's error, the build fails naming the module and the export.
  const wrong = orderedRoot(ORDERING.replace(/export const compareInSection = .*/, "export const compareInSection = 'name';"));
  await assert.rejects(readAndSnapshot({ root: wrong, env: { ZURP_CATALOG: 'simulator' } }), /zurp-o-matic: `files\.interpretation`: lib\/reading\.mjs exports a `compareInSection` that is not a function/);
  assert.ok(!existsSync(join(wrong, SNAPSHOT_FILE)), 'nothing written');
  for (const r of [plain, root, wrong]) rmSync(r, { recursive: true, force: true });
});
