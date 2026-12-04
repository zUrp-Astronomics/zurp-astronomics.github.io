// The fabrication files of a product's boards (ticket #156): what the product page offers to
// fabricate them, from the release the engine reads (src/lib/fab.mjs, through the site's
// interpretation, src/lib/catalog-interpretation.mjs), its kinds in zurp-o-matic.yml, the names it
// recognises (§ 5 of content/readme-kit/guide.md), its boards, the report, where the page places it
// (the Assembly tab, or the page) and the guard of dist/ (scripts/lib/check-fab.mjs).
//
// Run with `npm test` (needs `npm ci`); the tests on dist/ and on the build's report after a build
// (`## Test` of CLAUDE.md builds first, on the simulator).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { JSDOM } from 'jsdom';

import { readConfig } from '../zurp-o-matic/config.mjs';
import { artifactKind, artifactRelease } from '../zurp-o-matic/catalog/artifacts.mjs';
import { simulatorBackend } from '../zurp-o-matic/catalog/source.mjs';
import { artifactFile, readAndSnapshot } from '../zurp-o-matic/catalog/loader.mjs';
import { loadBuiltCatalog } from '../zurp-o-matic/catalog/built.mjs';
import { REPORT_FILE, catalogReport } from '../zurp-o-matic/catalog/report.mjs';
import { INSTALL_ARTIFACTS, installArtifactProblems } from '../zurp-o-matic/install/install.mjs';
import { FAB_ANCHOR, FAB_ARTIFACTS, FAB_FILES, FAB_ZIP_SUFFIX, fabArtifactProblems, fabFileOf, fabPage, readFab } from '../src/lib/fab.mjs';
import { interpret, readmeKitValues, withInterpretation } from '../src/lib/catalog-interpretation.mjs';
import { MANUAL_FAB_TAB, MANUAL_INSTALL_TAB, englishContent, fill, siteContent } from '../src/lib/content.mjs';
import { manualTabs } from '../src/lib/manual.mjs';
import { fabBlockProblems } from '../scripts/lib/check-fab.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const config = readConfig(ROOT);
const DIST = config.files.dist;
const noDist = !existsSync(join(DIST, 'index.html')) && 'no dist/: run the build first';

/** A file of a release as the engine delivers it (artifacts.mjs): its kind by the configuration, a link. */
const delivered = (name, tag = 'v1.0.0', repo = 'gizmo') => ({
  kind: artifactKind(name, config.artifacts.kinds),
  name,
  size: name.length,
  url: `https://github.com/${config.org}/${repo}/releases/download/${tag}/${encodeURIComponent(name)}`,
  sha256: null,
  published: true,
});
/** Whether the engine delivers `name` under a fabrication kind of zurp-o-matic.yml. */
const isFabKindOf = (name) => Object.hasOwn(FAB_ARTIFACTS.kinds, artifactKind(name, config.artifacts.kinds) ?? '');
/** A product whose release `tag` carries `names` (by name, as the engine delivers them). */
const product = (names, { name = 'Gizmo', tag = 'v1.0.0' } = {}) => ({
  origin: 'repository gizmo',
  name,
  slug: name.toLowerCase(),
  artifacts: { tag, publishedAt: '2026-11-01T00:00:00.000Z', files: [...names].sort().map((n) => delivered(n, tag, name.toLowerCase())) },
});

// 1 -------------------------------------------------------------------------------------------------
test('1. zurp-o-matic.yml declares the fabrication kinds as the site reads them: one per row of § 5 and the zip, each linked and each selecting the release; every name of § 5 is of one of them, none of an install kind', () => {
  assert.deepEqual(fabArtifactProblems(config.artifacts), [], 'the fabrication kinds');
  assert.deepEqual(installArtifactProblems(config.artifacts), [], 'and the install kinds, as the install tool reads them');
  for (const [id, kind] of Object.entries(FAB_ARTIFACTS.kinds)) {
    assert.deepEqual(config.artifacts.kinds[id], kind, id);
    assert.equal(kind.fetch, 'link', `${id}: linked where GitHub serves it, never downloaded`);
    assert.ok(config.artifacts.select.includes(id), `${id}: selects the release`);
  }
  assert.deepEqual(Object.keys(config.artifacts.kinds).sort(), [...Object.keys(INSTALL_ARTIFACTS.kinds), ...Object.keys(FAB_ARTIFACTS.kinds)].sort(), 'the kinds of the install and of the fabrication, and no other');
  for (const prefix of ['Basilisk-v1.0b', 'Kraken-Main-board-v1.0', 'Kraken-SHC-v1.0']) {
    for (const f of FAB_FILES) {
      const name = `${prefix}_${f.n}-${f.file}`;
      assert.ok(Object.hasOwn(FAB_ARTIFACTS.kinds, artifactKind(name, config.artifacts.kinds)), `${name}: a fabrication kind`);
      assert.equal(fabFileOf(name).file, f.id, name);
    }
    assert.equal(artifactKind(`${prefix}${FAB_ZIP_SUFFIX}`, config.artifacts.kinds), 'board-fab');
  }
  // Basilisk v1.0.0 as it is published: its firmware zip is no fabrication file, and is read by no kind.
  assert.equal(artifactKind('basilisk_v1.0.0_esp32c3_flash.zip', config.artifacts.kinds), null);
  // Declared otherwise: each difference said.
  const wrong = structuredClone(config.artifacts);
  wrong.kinds['board-gerber'].fetch = 'download';
  delete wrong.kinds['board-fab'];
  wrong.select = wrong.select.filter((k) => k !== 'board-pnp');
  assert.deepEqual(fabArtifactProblems(wrong), [
    '`artifacts.kinds.board-gerber.fetch`: "download", the site reads "link"',
    '`artifacts.select`: must hold `board-pnp` — a release carrying only fabrication files is read',
    '`artifacts.kinds.board-fab`: missing — the site reads it as { match: "*_fab.zip", fetch: link }',
  ]);
  // The guide's § 5 names the zip by the site's value.
  assert.equal(readmeKitValues.fabZip, FAB_ZIP_SUFFIX);
});

// 2 -------------------------------------------------------------------------------------------------
test('2. the names of § 5: the number of `_` may vary (`__3-Gerber.zip` is `_3-Gerber.zip`); a name that follows none of § 5 is not a fabrication file — not shown, reported, not published', () => {
  // More than one `_`: the same file, of the same board.
  for (const [many, one] of [
    ['Unicorn-v1.2__3-Gerber.zip', 'Unicorn-v1.2_3-Gerber.zip'],
    ['Unicorn-v1.2___0-README.txt', 'Unicorn-v1.2_0-README.txt'],
    ['Kraken-SHC-v1.0__fab.zip', 'Kraken-SHC-v1.0_fab.zip'],
  ]) {
    assert.ok(fabFileOf(one), one);
    assert.deepEqual(fabFileOf(many), fabFileOf(one), `${many} is ${one}`);
  }
  assert.deepEqual(fabFileOf('Unicorn-v1.2__3-Gerber.zip'), { prefix: 'Unicorn', version: '1.2', file: 'gerber' });
  assert.deepEqual(fabFileOf('Kraken-Main-board-v1.0_fab.zip'), { prefix: 'Kraken-Main-board', version: '1.0', file: null });
  // None of § 5: no version, another number or nature, another case, another extension, no `_`.
  for (const name of [
    'Unicorn_4-BoM.xlsx',
    'Unicorn-v1.2_6-Notes.txt',
    'Unicorn-v1.2_3-BoM.xlsx',
    'Unicorn-v1.2_3-gerber.zip',
    'Unicorn-v1.2_1-Schematics.docx',
    'Unicorn-v1.2_2-view_side.png',
    'Unicorn-v1.2-3-Gerber.zip',
    'Unicorn-vX_3-Gerber.zip',
    'Unicorn-v1.2_3-Gerber.zip.bak',
    'Unicorn-v1.2_Fab.zip',
    'basilisk_v1.0.0_esp32c3_flash.zip',
    '_3-Gerber.zip',
    null,
  ]) {
    assert.equal(fabFileOf(name), null, String(name));
  }
  // Delivered by the engine (a fabrication kind) under a name of none of § 5: not shown, an
  // `org-notice`, not published; the rest of the board shown.
  const p = product(['Gizmo-v1.0__3-Gerber.zip', 'Gizmo-v1.0_4-BoM.xlsx', 'Gizmo_4-BoM.xlsx', 'Gizmo-v1.0_1-Schematics.docx']);
  assert.deepEqual(p.artifacts.files.map((f) => f.kind), ['board-schematics', 'board-bom', 'board-gerber', 'board-bom'], 'all four delivered, each of a fabrication kind');
  const { fab, problems, published } = readFab(p);
  assert.deepEqual(fab.boards.map((b) => b.files.map((f) => [f.id, f.name])), [[['gerber', 'Gizmo-v1.0__3-Gerber.zip'], ['bom', 'Gizmo-v1.0_4-BoM.xlsx']]]);
  assert.deepEqual(published, ['Gizmo-v1.0__3-Gerber.zip', 'Gizmo-v1.0_4-BoM.xlsx']);
  assert.deepEqual(problems.map((q) => [q.kind, q.release, q.file]), [['org-notice', 'v1.0.0', 'Gizmo-v1.0_1-Schematics.docx'], ['org-notice', 'v1.0.0', 'Gizmo_4-BoM.xlsx']]);
  assert.match(problems[1].message, /^repository gizmo, release "v1\.0\.0" \(Gizmo_4-BoM\.xlsx\): not the name of a board file .* — not shown$/);
});

// 3 -------------------------------------------------------------------------------------------------
test('3. the boards: a product of several boards has one group per board — its files, never another\'s, and its own zip; one board alone is the product\'s (no name); a second zip of one board is reported', () => {
  const names = [
    'Kraken-SHC-v1.0__3-Gerber.zip',
    'Kraken-SHC-v1.0_fab.zip',
    'Kraken-SHC-v1.0_0-README.txt',
    'Kraken-Main-board-v1.0_5-PnP.xlsx',
    'Kraken-Main-board-v1.0_0-README.txt',
    'Kraken-Main-board-v1.0_fab.zip',
    'Kraken-Main-board-v1.0_1-Schematics.pdf',
    'Kraken-Main-board-v1.0__fab.zip',
  ];
  const { fab, problems, published } = readFab(product(names, { name: 'Kraken' }));
  assert.deepEqual(
    fab.boards.map((b) => [b.board, b.version, b.zip?.name ?? null, b.files.map((f) => f.id)]),
    [
      ['Main-board', '1.0', 'Kraken-Main-board-v1.0__fab.zip', ['readme', 'schematics-pdf', 'pnp']],
      ['SHC', '1.0', 'Kraken-SHC-v1.0_fab.zip', ['readme', 'gerber']],
    ],
    'by board, the files in the order of § 5',
  );
  for (const b of fab.boards) for (const f of [b.zip, ...b.files]) assert.ok(f.name.startsWith(`Kraken-${b.board}-v`), `${f.name}: of the board ${b.board}`);
  assert.deepEqual(problems.map((q) => q.file), ['Kraken-Main-board-v1.0_fab.zip'], 'the second zip of the main board');
  assert.equal(published.length, names.length - 1);
  // One board: the product's, no name; a prefix that is not the product's name names its board.
  assert.deepEqual(readFab(product(['Gizmo-v2_fab.zip', 'gizmo-v2_0-README.txt'])).fab.boards.map((b) => b.board), [null], 'the product\'s name, whatever its case');
  assert.deepEqual(readFab(product(['Other-v2_fab.zip', 'Gizmo-v2_fab.zip'])).fab.boards.map((b) => b.board), [null, 'Other'], 'the product\'s board first');
  // A board with its zip only, or its files only.
  assert.deepEqual(readFab(product(['Gizmo-v2_fab.zip'])).fab.boards.map((b) => [b.zip.name, b.files]), [['Gizmo-v2_fab.zip', []]]);
  assert.equal(readFab(product(['Gizmo-v2_4-BoM.xlsx'])).fab.boards[0].zip, null);
  // The page's view: the block's stable anchor, each board's marker, each link to its URL in the release.
  const view = fabPage({ fab });
  assert.deepEqual(view.block, { id: FAB_ANCHOR, 'data-fab': '' });
  assert.equal(FAB_ANCHOR, 'fab');
  assert.deepEqual(view.boards.map((b) => b.attributes), [{ 'data-fab-board': 'Main-board' }, { 'data-fab-board': 'SHC' }]);
  assert.deepEqual(view.boards[1].zip.attributes, { href: 'https://github.com/zUrp-Astronomics/kraken/releases/download/v1.0.0/Kraken-SHC-v1.0_fab.zip', 'data-fab-all': '' });
  assert.deepEqual(view.boards[1].files[1].attributes, { href: 'https://github.com/zUrp-Astronomics/kraken/releases/download/v1.0.0/Kraken-SHC-v1.0__3-Gerber.zip', 'data-fab-file': 'gerber' });
});

// 4 -------------------------------------------------------------------------------------------------
test('4. no fabrication file, no block: no release, a release without one, a release whose files of a fabrication kind follow no name of § 5 — `fab` null, and no Assembly tab made for it', () => {
  assert.deepEqual(readFab({ origin: 'repository gizmo', name: 'Gizmo', artifacts: null }), { fab: null, problems: [], published: [] });
  assert.equal(readFab(product(['gizmo_1.0.0_stm32f411.hex'])).fab, null, 'a firmware only');
  const off = readFab(product(['Gizmo_4-BoM.xlsx']));
  assert.equal(off.fab, null, 'nothing recognised');
  assert.deepEqual(off.published, []);
  assert.equal(off.problems.length, 1);
  assert.equal(fabPage({ fab: null }), null);
  // The tabs: the block of the fabrication files in Assembly, made when the manual has none, and only then.
  const m = (...ids) => ({ tabs: ids.map((id) => ({ id, files: [{ lang: 'en', file: `9_Assets/manual/${id}.en.md`, markdown: `## ${id}`, images: [] }] })), images: [] });
  const fab = readFab(product(['Gizmo-v1.0_fab.zip'])).fab;
  assert.equal(MANUAL_FAB_TAB, 'assembly');
  assert.deepEqual(manualTabs({ manual: m('overview', 'usage'), fab, install: null }).map((t) => [t.id, t.file !== null, t.fab, t.install]), [
    ['overview', true, false, false],
    ['assembly', false, true, false],
    ['usage', true, false, false],
  ], 'a manual without assembly: an Assembly tab with the block only');
  assert.deepEqual(manualTabs({ manual: m('assembly', 'usage'), fab, install: {} }).map((t) => [t.id, t.file !== null, t.fab, t.install]), [
    ['assembly', true, true, false],
    ['setup', false, false, true],
    ['usage', true, false, false],
  ], 'with an assembly file: the block after its text; the Install block in Setup');
  assert.deepEqual(manualTabs({ manual: m('overview'), fab: null, install: null }).map((t) => t.id), ['overview'], 'no fabrication file: no Assembly tab');
  assert.equal(manualTabs({ manual: null, fab, install: null }), null, 'no manual: no tabs, the block on the page');
  assert.notEqual(MANUAL_FAB_TAB, MANUAL_INSTALL_TAB);
});

// 5 -------------------------------------------------------------------------------------------------
test('5. one release read, the latest carrying a file of a selecting kind: a later release carrying only fabrication files is the one read — its install gone; the firmware and the fabrication files of one release, both published', async () => {
  const at = (tag, date, names) => ({ tag_name: tag, published_at: date, draft: false, prerelease: false, assets: names.map((name) => ({ name })) });
  const firmware = at('v1.0.0', '2026-10-01T00:00:00Z', ['gizmo_1.0.0_stm32f411.hex']);
  assert.equal(artifactRelease([firmware, at('v1.1.0', '2026-11-01T00:00:00Z', ['Gizmo-v1.1_fab.zip'])], config).tag, 'v1.1.0', 'the fabrication alone selects the later release');
  assert.equal(artifactRelease([firmware, at('v1.1.0', '2026-11-01T00:00:00Z', ['notes.pdf'])], config).tag, 'v1.0.0', 'a later release with nothing read leaves the earlier one');
  // Both in one release: the install and the fabrication files, the interpretation publishes them all.
  const both = product(['gizmo_1.0.0_stm32f411.hex', 'Gizmo-v1.0_3-Gerber.zip', 'Gizmo-v1.0_fab.zip']);
  const read = interpret(both, { bytes: () => Buffer.alloc(0) });
  assert.deepEqual(read.fields.install.downloads.map((d) => d.name), ['gizmo_1.0.0_stm32f411.hex']);
  assert.deepEqual(read.fields.fab.boards[0].files.map((f) => f.name), ['Gizmo-v1.0_3-Gerber.zip']);
  assert.deepEqual([...read.published].sort(), both.artifacts.files.map((f) => f.name).sort());
  assert.deepEqual(read.problems, []);
  // The fabrication alone: no install, nothing reported.
  const alone = interpret(product(['Gizmo-v1.0_fab.zip']), { bytes: () => Buffer.alloc(0) });
  assert.equal(alone.fields.install, null);
  assert.deepEqual(alone.problems, []);
});

// 6 -------------------------------------------------------------------------------------------------
test('6. the offline build: Unicorn (hardware only) and Kraken (two boards) offer their fabrication files, each linked to its GitHub URL, nothing downloaded; the report says them published, the file of none of § 5 not published; Basilisk, Cyclops and Maelstrom install as before, without a block of fabrication', async () => {
  const root = mkdtempSync(join(tmpdir(), 'zurp-fab-'));
  cpSync(join(ROOT, 'content'), join(root, 'content'), { recursive: true });
  cpSync(join(ROOT, 'catalog-simulator'), join(root, 'catalog-simulator'), { recursive: true });
  const sim = simulatorBackend(join(root, 'catalog-simulator'), { org: config.org });
  const downloads = [];
  const backend = { ...sim, downloadAsset: (r, release, asset) => (downloads.push(`${r}:${asset.name}`), sim.downloadAsset(r, release, asset)) };
  await readAndSnapshot({ root, env: { ZURP_CATALOG: 'simulator' }, config, backend });
  const built = await loadBuiltCatalog({ snapshotFile: join(root, '.zurp-catalog', 'remote.json'), root, config });
  const by = Object.fromEntries(built.products.map((p) => [p.slug, withInterpretation(p, (sha256) => readFileSync(artifactFile(root, sha256)))]));
  const url = (repo, tag, name) => `https://github.com/zUrp-Astronomics/${repo}/releases/download/${tag}/${name}`;

  assert.deepEqual(Object.values(by).filter((p) => p.fab).map((p) => p.slug).sort(), ['kraken', 'unicorn'], 'the products whose release carries fabrication files');
  // Unicorn: every file of § 5 and its zip, one board, the Gerber at two `_` among them; no install.
  const unicorn = by.unicorn.fab;
  assert.equal(unicorn.tag, 'v1.2.0');
  assert.equal(unicorn.boards.length, 1);
  const [board] = unicorn.boards;
  assert.equal(board.board, null);
  assert.deepEqual(board.zip, { name: 'Unicorn-v1.2_fab.zip', size: board.zip.size, url: url('unicorn', 'v1.2.0', 'Unicorn-v1.2_fab.zip') });
  assert.deepEqual([...new Set(board.files.map((f) => f.id))], FAB_FILES.map((f) => f.id), 'every file of § 5, in its order');
  // Ticket #160: and the variants of its natures (a suffix, a zipped STEP), each after its exact name.
  assert.deepEqual(board.files.filter((f) => f.suffix !== null || f.name.endsWith('.step.zip')).map((f) => [f.id, f.suffix, f.name]), [
    ['readme', 'fr', 'Unicorn-v1.2_0-README.fr.txt'],
    ['schematics-png', 'logic', 'Unicorn-v1.2_1-Schematics_logic.png'],
    ['schematics-png', 'power', 'Unicorn-v1.2_1-Schematics_power.png'],
    ['view-3d-png', 'bot', 'Unicorn-v1.2_2-view_3D-bot.png'],
    ['view-3d-png', 'top', 'Unicorn-v1.2_2-view_3D_top.png'],
    ['view-3d-step', null, 'Unicorn-v1.2_2-view_3D.step.zip'],
  ]);
  assert.ok(board.files.some((f) => f.name === 'Unicorn-v1.2__3-Gerber.zip'));
  for (const f of board.files) assert.equal(f.url, url('unicorn', 'v1.2.0', f.name), f.name);
  assert.equal(by.unicorn.install, null, 'hardware only: nothing to install');
  // Kraken: two boards, each its own files and zip.
  assert.deepEqual(by.kraken.fab.boards.map((b) => [b.board, b.zip.name, b.files.map((f) => f.name)]), [
    ['Main-board', 'Kraken-Main-board-v1.0_fab.zip', ['Kraken-Main-board-v1.0_0-README.txt', 'Kraken-Main-board-v1.0_1-Schematics.pdf', 'Kraken-Main-board-v1.0_3-Gerber.zip', 'Kraken-Main-board-v1.0_4-BoM.xlsx', 'Kraken-Main-board-v1.0_5-PnP.xlsx']],
    ['SHC', 'Kraken-SHC-v1.0_fab.zip', ['Kraken-SHC-v1.0_0-README.txt', 'Kraken-SHC-v1.0__3-Gerber.zip']],
  ]);
  assert.equal(by.kraken.install, null);
  // The installs as they were, no fabrication block beside them.
  assert.deepEqual(Object.values(by).filter((p) => p.install).map((p) => p.slug).sort(), ['basilisk', 'cyclops', 'maelstrom']);
  for (const slug of ['basilisk', 'cyclops', 'maelstrom']) assert.equal(by[slug].fab, null, `${slug}: no fabrication file`);
  // Linked, never downloaded: no file of a fabrication kind fetched, none beside the snapshot.
  assert.deepEqual(downloads.filter((d) => /^(unicorn|kraken):/.test(d)), [], 'nothing of Unicorn nor of Kraken downloaded');
  assert.ok(built.products.flatMap((p) => p.artifacts?.files ?? []).filter((f) => f.kind.startsWith('board-')).every((f) => f.sha256 === null), 'links only');
  // The one file of none of § 5: reported, not shown, not published.
  assert.deepEqual(built.problems.filter((p) => p.kind === 'org-notice' && p.repo === 'unicorn').map((p) => p.file), ['Unicorn_4-BoM.xlsx']);
  assert.deepEqual(built.problems.filter((p) => p.kind === 'org-notice' && p.repo === 'kraken'), []);
  // The report: the files shown « published », the one of none of § 5 « not published ».
  const line = (slug) => catalogReport(built).lines.find((l) => l.startsWith(`  ${slug} `));
  const shown = [board.zip.name, ...board.files.map((f) => f.name)];
  const [published, notPublished] = line('unicorn').split('artifacts v1.2.0: ')[1].split('; ');
  assert.deepEqual(published.replace(/^published /, '').split(', ').sort(), shown.sort());
  assert.equal(notPublished, 'not published Unicorn_4-BoM.xlsx');
  assert.doesNotMatch(line('kraken'), /not published/);
  rmSync(root, { recursive: true, force: true });
});

test('6b. the report of the build (.zurp-catalog/report.md, written by the build on the simulator): Unicorn\'s fabrication files « published », Unicorn_4-BoM.xlsx « not published »', { skip: !existsSync(join(ROOT, REPORT_FILE)) && 'no report: run the build first' }, () => {
  const report = readFileSync(join(ROOT, REPORT_FILE), 'utf8');
  const row = report.split('\n').find((l) => l.startsWith('| Unicorn |'));
  assert.ok(row, 'Unicorn\'s row');
  const cell = row.split(' | ').find((c) => c.startsWith('artifacts v1.2.0: '));
  const [published, notPublished] = cell.slice('artifacts v1.2.0: '.length).split('; ');
  const names = readdirSync(join(ROOT, 'catalog-simulator', 'releases', 'unicorn', 'v1.2.0')).filter((n) => n !== 'Unicorn_4-BoM.xlsx');
  assert.deepEqual(published.replace(/^published /, '').split(', ').sort(), names.sort());
  assert.equal(notPublished, 'not published Unicorn_4-BoM.xlsx');
});

// 7 -------------------------------------------------------------------------------------------------
const built = existsSync(join(DIST, 'index.html')) ? await loadBuiltCatalog({ root: ROOT }) : { products: [] };
const PRODUCTS = Object.fromEntries(built.products.map((p) => [p.slug, withInterpretation(p, (sha256) => readFileSync(artifactFile(ROOT, sha256)))]));
const page = (slug) => readFileSync(join(DIST, slug, 'index.html'), 'utf8');
const SITE = siteContent(ROOT);

test('7. in dist/: Unicorn\'s page offers its board\'s files and its zip on the page (no manual), each link to its URL on GitHub, and has no #install; Kraken\'s, two groups in its Assembly tab, made for it (its manual has no assembly file); the guard of dist/ finds each as the catalog says', { skip: noDist }, () => {
  for (const slug of Object.keys(PRODUCTS)) assert.deepEqual(fabBlockProblems(page(slug), PRODUCTS[slug]), [], slug);
  const unicorn = new JSDOM(page('unicorn')).window.document;
  const block = unicorn.getElementById('fab');
  assert.ok(block?.hasAttribute('data-fab'), '#fab');
  assert.equal(unicorn.querySelector('[data-manual]'), null, 'no manual: on the page');
  assert.equal(unicorn.querySelector('[data-install]'), null, 'no #install');
  assert.equal(unicorn.getElementById('install'), null);
  assert.equal(block.querySelector('h2').textContent.trim(), SITE.product.fab.title);
  const { fab } = PRODUCTS.unicorn;
  assert.deepEqual([...block.querySelectorAll('a[href]')].map((a) => a.getAttribute('href')), [fab.boards[0].zip.url, ...fab.boards[0].files.map((f) => f.url)]);
  for (const a of block.querySelectorAll('a[href]')) {
    assert.match(a.getAttribute('href'), /^https:\/\/github\.com\/zUrp-Astronomics\/unicorn\/releases\/download\/v1\.2\.0\//);
    assert.equal(a.getAttribute('target'), null, 'a download, in the same tab');
  }
  assert.equal(block.querySelector('[data-fab-all] .repo-url').textContent.trim(), fill(SITE.product.fab.all, { file: 'Unicorn-v1.2_fab.zip' }));
  assert.ok(!block.textContent.includes('Unicorn_4-BoM.xlsx'), 'the file of none of § 5 not shown');
  // About, then the block: where the #install block of a page without a manual is.
  const about = unicorn.querySelector('section.description');
  assert.ok(about && about.compareDocumentPosition(block) & 4, 'after « About »');

  const kraken = new JSDOM(page('kraken')).window.document;
  const panels = [...kraken.querySelectorAll('[role="tabpanel"]')];
  assert.deepEqual(panels.map((p) => p.id), ['overview', 'assembly'], 'Overview, and an Assembly tab made for the block');
  const assembly = kraken.getElementById(MANUAL_FAB_TAB);
  assert.ok(assembly.contains(kraken.getElementById('fab')), '#fab in Assembly');
  assert.equal(assembly.querySelector('[data-manual-text]'), null, 'and nothing else');
  const groups = [...kraken.querySelectorAll('[data-fab-board]')];
  assert.deepEqual(groups.map((g) => g.getAttribute('data-fab-board')), ['Main-board', 'SHC']);
  groups.forEach((g, i) => {
    assert.equal(g.querySelector('h3').textContent.trim(), fill(SITE.product.fab.board, { board: PRODUCTS.kraken.fab.boards[i].board }));
    assert.equal(g.querySelectorAll('[data-fab-all]').length, 1, 'one « download all » per board');
    for (const a of g.querySelectorAll('a[href]')) assert.ok(decodeURIComponent(a.getAttribute('href')).includes(`/Kraken-${PRODUCTS.kraken.fab.boards[i].board}-v1.0_`), `${a.getAttribute('href')}: of its board`);
  });
});

test('8. no fabrication file, no block (criterion 6): no element of it, no title alone, on every other page; the pages of Basilisk, Cyclops and Maelstrom keep their #install block', { skip: noDist }, () => {
  const others = Object.values(PRODUCTS).filter((p) => !p.fab);
  assert.ok(others.length >= 9);
  for (const p of others) {
    const doc = new JSDOM(page(p.slug)).window.document;
    assert.equal(doc.querySelectorAll('[data-fab], [data-fab-board], [data-fab-all], [data-fab-file], #fab').length, 0, p.slug);
    assert.ok(![...doc.querySelectorAll('h2, h3')].some((h) => h.textContent.trim() === SITE.product.fab.title), `${p.slug}: no title of the block`);
    assert.equal(doc.getElementById('assembly'), null, `${p.slug}: no Assembly tab (no simulator manual writes one)`);
  }
  for (const slug of ['basilisk', 'cyclops', 'maelstrom']) assert.equal(new JSDOM(page(slug)).window.document.querySelectorAll('#install[data-install]').length, 1, slug);
});

test('9. the guard of dist/ bites: a link removed or sent elsewhere, a link of one board in another\'s group, the block on a page without fabrication files, a page without its block', { skip: noDist }, () => {
  const kraken = page('kraken');
  const p = PRODUCTS.kraken;
  const shc = p.fab.boards[1].files[0].url;
  const main = p.fab.boards[0].files[0].url;
  assert.match(fabBlockProblems(kraken.replace(` href="${shc}"`, ' href="https://example.invalid/x"'), p).join('\n'), /the links of the board "SHC"/);
  assert.match(fabBlockProblems(kraken.replace(` href="${shc}"`, ` href="${main}"`), p).join('\n'), /the links of the board "SHC"/, 'a file of the main board in the SHC group');
  assert.match(fabBlockProblems(kraken.replace(/<a [^>]*data-fab-all[^>]*>/, '<a>'), p).join('\n'), /the links of the board "Main-board"/);
  assert.match(fabBlockProblems(kraken.replace(/ data-fab-board="SHC"/, ' data-fab-board="Other"'), p).join('\n'), /boards are \["Main-board","Other"\]/);
  assert.match(fabBlockProblems(kraken.replace(/ data-fab(="")?(?=[\s>])/, ''), p).join('\n'), /0 #fab block\(s\)/);
  assert.match(fabBlockProblems(page('kaiju').replace('<main', '<section id="fab" data-fab></section><main'), PRODUCTS.kaiju).join('\n'), /the catalog holds no fabrication file for kaiju/);
  assert.match(fabBlockProblems(kraken, { ...p, fab: null, slug: 'kraken' }).join('\n'), /element\(s\) of a #fab block/);
});

test('10. in English (the FR/EN button of Unicorn\'s page, whose sheet writes English): every text of the block carries its English, from content/en.yml; the button shows them, French gives them back', { skip: noDist }, () => {
  const EN = englishContent(ROOT);
  const p = PRODUCTS.unicorn;
  const dom = new JSDOM(page('unicorn'), { runScripts: 'outside-only', pretendToBeVisual: true, url: 'https://site.test/unicorn/' });
  dom.window.Element.prototype.scrollIntoView = function () {};
  dom.window.matchMedia = (media) => ({ matches: false, media, addEventListener() {}, removeEventListener() {} });
  const doc = dom.window.document;
  const block = doc.getElementById('fab');
  const en = (selector) => block.querySelector(selector).getAttribute('data-en');
  assert.equal(en('h2'), EN.product.fab.title);
  assert.equal(en('.fab-version'), fill(EN.product.fab.version, { tag: p.fab.tag }));
  assert.equal(en('.fab-version + p'), EN.product.fab.intro);
  assert.equal(en('[data-fab-all] [data-en]'), fill(EN.product.fab.all, { file: p.fab.boards[0].zip.name }));
  for (const f of p.fab.boards[0].files) {
    const english = f.suffix === null ? EN.product.fab.file : EN.product.fab.variant;
    assert.equal(block.querySelector(`a[href="${f.url}"] [data-en]`).getAttribute('data-en'), fill(english, { label: EN.product.fab.files[f.id], suffix: f.suffix, file: f.name }), f.name);
  }
  // Nothing of the block forgotten: every text in it carries its English (the arrows aside).
  const forgotten = [...block.querySelectorAll('*')].filter((el) => [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim() && !/^[↗⟶]$/.test(n.textContent.trim())) && !el.hasAttribute('data-en'));
  assert.deepEqual(forgotten.map((el) => el.outerHTML.slice(0, 80)), []);
  // The button: English shows them, French gives them back.
  const before = block.innerHTML;
  for (const script of doc.querySelectorAll('script[type="module"]:not([src])')) {
    try {
      dom.window.eval(`(() => {\n'use strict';\n${script.textContent}\n})();`);
    } catch {
      // The other scripts of the page (the tabs, the bench) are played by test/manual-tabs.test.mjs.
    }
  }
  const [fr, english] = doc.querySelectorAll('[data-lang-switch] button');
  english.click();
  assert.equal(block.querySelector('h2').textContent.trim(), EN.product.fab.title);
  assert.equal(block.querySelector('[data-fab-file="gerber"] [data-en]').textContent.trim(), fill(EN.product.fab.file, { label: EN.product.fab.files.gerber, file: 'Unicorn-v1.2__3-Gerber.zip' }));
  fr.click();
  assert.equal(block.innerHTML, before, 'French: the block as it was');
});

// 11 ------------------------------------------------------------------------------------------------
test('11. a suffix declines a nature (ticket #160): after `_`, `-` or `.`, before the extension, each variant shown in its nature, after its exact name, by its suffix; a zipped STEP is the 3D model; no nature made by a suffix, no other extension', () => {
  // The three separators, and the names of the members (Unicorn, Maelstrom, Basilisk).
  for (const [name, file, suffix] of [
    ['Unicorn-Main-board-v2.6.4_1-Schematics_logic.png', 'schematics-png', 'logic'],
    ['Unicorn-Main-board-v2.6.4_1-Schematics_power.png', 'schematics-png', 'power'],
    ['Unicorn-Main-board-v2.6.4_2-view_3D_top.png', 'view-3d-png', 'top'],
    ['Unicorn-Main-board-v2.6.4_2-view_3D_bot.png', 'view-3d-png', 'bot'],
    ['Maelstrom-Logic-board-v1.1_2-view_3D-bot.png', 'view-3d-png', 'bot'],
    ['Basilisk-v1.0_0-README.fr.txt', 'readme', 'fr'],
    ['Gizmo-v1.0_3-Gerber-panel.zip', 'gerber', 'panel'],
    ['Gizmo-v1.0__4-BoM.v2.xlsx', 'bom', 'v2'],
    ['Gizmo-v1.0_1-Schematics_logic.pdf', 'schematics-pdf', 'logic'],
    ['Gizmo-v1.0_2-view_top_rev-B.png', 'view-top', 'rev-B'],
  ]) {
    const read = fabFileOf(name);
    assert.deepEqual([read?.file, read?.suffix], [file, suffix], name);
    assert.ok(isFabKindOf(name), `${name}: of a fabrication kind, delivered by the engine`);
  }
  // A zipped STEP: the 3D model, no suffix; with a suffix, a variant of it.
  assert.deepEqual(fabFileOf('Basilisk-v1.0_2-view_3D.step.zip'), { prefix: 'Basilisk', version: '1.0', file: 'view-3d-step' });
  assert.deepEqual(fabFileOf('Gizmo-v1.0_2-view_3D_top.step.zip'), { prefix: 'Gizmo', version: '1.0', file: 'view-3d-step', suffix: 'top' });
  assert.equal(artifactKind('Basilisk-v1.0_2-view_3D.step.zip', config.artifacts.kinds), 'board-views');
  // The exact names keep their reading: no suffix.
  for (const f of FAB_FILES) assert.deepEqual(fabFileOf(`Gizmo-v1.0_${f.n}-${f.file}`), { prefix: 'Gizmo', version: '1.0', file: f.id }, f.file);
  // None of § 5, with a suffix or not: no nature (a typo, another number), another extension (only
  // the STEP may be zipped), a suffix with nothing or nothing but a separator, no separator.
  for (const name of [
    'Gizmo-v1.0_6-Foo.pdf',
    'Gizmo-v1.0_6-Foo_bar.pdf',
    'Gizmo-v1.0_1-Schematix_logic.png',
    'Gizmo-v1.0_1-schematics_logic.png',
    'Gizmo-v1.0_2-Schematics_logic.png',
    'Gizmo-v1.0_4-BoM_v2.pdf',
    'Gizmo-v1.0_1-Schematics_logic.docx',
    'Gizmo-v1.0_2-view_3D_top.png.zip',
    'Gizmo-v1.0_3-Gerber_v2.zip.bak',
    'Gizmo-v1.0_0-README_.txt',
    'Gizmo-v1.0_0-README__fr.txt',
    'Gizmo-v1.0_0-READMEfr.txt',
    'Gizmo-v1.0_0-README fr.txt',
    'Gizmo-v1.0_2-view_side.png',
    'Gizmo-v1.0_2-view.png',
  ]) {
    assert.equal(fabFileOf(name), null, name);
  }
  // Delivered under a fabrication kind (the kind set here: no pattern of zurp-o-matic.yml takes a
  // typo of a nature, the engine reads it not), a name of none of § 5 is reported, not shown, not
  // published; the variants beside it are shown, each after its exact name, by suffix.
  const link = (name, kind) => ({ kind, name, size: 1, url: `https://example.test/${name}`, sha256: null, published: true });
  const names = [
    ['Gizmo-v1.0_2-view_3D_top.png', 'board-views'],
    ['Gizmo-v1.0_1-Schematics_power.png', 'board-schematics'],
    ['Gizmo-v1.0_0-README.fr.txt', 'board-readme'],
    ['Gizmo-v1.0_2-view_3D.png', 'board-views'],
    ['Gizmo-v1.0_1-Schematics_logic.png', 'board-schematics'],
    ['Gizmo-v1.0_2-view_3D-bot.png', 'board-views'],
    ['Gizmo-v1.0_1-Schematics.png', 'board-schematics'],
    ['Gizmo-v1.0_0-README.txt', 'board-readme'],
    ['Gizmo-v1.0_2-view_3D.step.zip', 'board-views'],
    ['Gizmo-v1.0_6-Foo.pdf', 'board-readme'],
    ['Gizmo-v1.0_1-Schematix_logic.png', 'board-schematics'],
    ['Gizmo-v1.0_4-BoM_v2.pdf', 'board-bom'],
  ];
  const { fab, problems, published } = readFab({ origin: 'repository gizmo', name: 'Gizmo', artifacts: { tag: 'v1.0.0', files: names.map(([n, kind]) => link(n, kind)) } });
  assert.deepEqual(fab.boards[0].files.map((f) => [f.id, f.suffix, f.name]), [
    ['readme', null, 'Gizmo-v1.0_0-README.txt'],
    ['readme', 'fr', 'Gizmo-v1.0_0-README.fr.txt'],
    ['schematics-png', null, 'Gizmo-v1.0_1-Schematics.png'],
    ['schematics-png', 'logic', 'Gizmo-v1.0_1-Schematics_logic.png'],
    ['schematics-png', 'power', 'Gizmo-v1.0_1-Schematics_power.png'],
    ['view-3d-png', null, 'Gizmo-v1.0_2-view_3D.png'],
    ['view-3d-png', 'bot', 'Gizmo-v1.0_2-view_3D-bot.png'],
    ['view-3d-png', 'top', 'Gizmo-v1.0_2-view_3D_top.png'],
    ['view-3d-step', null, 'Gizmo-v1.0_2-view_3D.step.zip'],
  ]);
  assert.deepEqual(problems.map((q) => [q.kind, q.file]), [
    ['org-notice', 'Gizmo-v1.0_6-Foo.pdf'],
    ['org-notice', 'Gizmo-v1.0_1-Schematix_logic.png'],
    ['org-notice', 'Gizmo-v1.0_4-BoM_v2.pdf'],
  ]);
  assert.deepEqual([...published].sort(), fab.boards[0].files.map((f) => f.name).sort());
  // A name no pattern of zurp-o-matic.yml takes is not read at all, as before.
  assert.equal(artifactKind('Gizmo-v1.0_1-Schematix_logic.png', config.artifacts.kinds), null);
  assert.equal(artifactKind('Gizmo-v1.0_6-Foo.pdf', config.artifacts.kinds), null);
  // The page's view: a variant carries its suffix, its marker too; an exact name, neither.
  const view = fabPage({ fab });
  assert.deepEqual(view.boards[0].files[3].attributes, { href: 'https://example.test/Gizmo-v1.0_1-Schematics_logic.png', 'data-fab-file': 'schematics-png', 'data-fab-suffix': 'logic' });
  assert.deepEqual(view.boards[0].files[2].attributes, { href: 'https://example.test/Gizmo-v1.0_1-Schematics.png', 'data-fab-file': 'schematics-png' });
  assert.deepEqual(view.boards[0].files.map((f) => f.suffix), [null, 'fr', null, 'logic', 'power', null, 'bot', 'top', null]);
});

test('12. in dist/: Unicorn\'s variants on its page, each in its nature after its exact name, its suffix shown in both languages, the rest of its text in English; the guard of dist/ tells a variant from its exact name', { skip: noDist }, () => {
  const SITE_FAB = SITE.product.fab;
  const EN = englishContent(ROOT).product.fab;
  const p = PRODUCTS.unicorn;
  const doc = new JSDOM(page('unicorn')).window.document;
  const links = [...doc.querySelectorAll('#fab a[data-fab-file]')];
  const variants = links.filter((a) => a.hasAttribute('data-fab-suffix'));
  assert.deepEqual(variants.map((a) => [a.getAttribute('data-fab-file'), a.getAttribute('data-fab-suffix')]), [
    ['readme', 'fr'],
    ['schematics-png', 'logic'],
    ['schematics-png', 'power'],
    ['view-3d-png', 'bot'],
    ['view-3d-png', 'top'],
  ]);
  for (const a of variants) {
    const id = a.getAttribute('data-fab-file');
    const suffix = a.getAttribute('data-fab-suffix');
    const file = decodeURIComponent(a.getAttribute('href').split('/').pop());
    const span = a.querySelector('[data-en]');
    assert.equal(span.textContent.trim(), fill(SITE_FAB.variant, { label: SITE_FAB.files[id], suffix, file }), file);
    assert.equal(span.getAttribute('data-en'), fill(EN.variant, { label: EN.files[id], suffix, file }), file);
    assert.ok(span.textContent.includes(suffix) && span.getAttribute('data-en').includes(suffix), `${file}: its suffix, as written, in both languages`);
    assert.notEqual(fill(EN.variant, { label: EN.files[id], suffix, file }), fill(SITE_FAB.variant, { label: SITE_FAB.files[id], suffix, file }), 'the rest of the text in English');
    // In its nature: after its exact name, before the next nature.
    const exact = links.findIndex((l) => l.getAttribute('data-fab-file') === id && !l.hasAttribute('data-fab-suffix'));
    assert.ok(exact >= 0 && exact < links.indexOf(a), `${file}: after its exact name`);
  }
  const step = links.filter((a) => a.getAttribute('data-fab-file') === 'view-3d-step').map((a) => decodeURIComponent(a.getAttribute('href').split('/').pop()));
  assert.deepEqual(step, ['Unicorn-v1.2_2-view_3D.step', 'Unicorn-v1.2_2-view_3D.step.zip'], 'the zipped STEP: the 3D model');
  // The guard: a variant's marker removed, or given to its exact name, is found.
  const html = page('unicorn');
  assert.deepEqual(fabBlockProblems(html, p), []);
  assert.match(fabBlockProblems(html.replace(' data-fab-suffix="logic"', ''), p).join('\n'), /the links of the board "" of the #fab block/);
  const logic = p.fab.boards[0].files.find((f) => f.suffix === 'logic');
  const exact = p.fab.boards[0].files.find((f) => f.id === 'schematics-png' && f.suffix === null);
  assert.match(fabBlockProblems(html.replace(` href="${logic.url}"`, ` href="${exact.url}"`), p).join('\n'), /the links of the board ""/);
});
