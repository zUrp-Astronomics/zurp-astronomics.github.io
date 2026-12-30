// The engine reads an organisation's configuration, and nothing else of it: another organisation's
// name, folders, sheet, vocabulary, fields, artifacts, files of the root and interpretation are
// really read — a malformed configuration is refused, every problem named by its key —, and a sheet
// is read as written.
//
// Run with `node --test zurp-o-matic/test/*.test.mjs` from the site's root (support.mjs).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import yaml from 'js-yaml';

import { CONFIG_FILE, parseConfig, readConfig } from '../config.mjs';
import { githubBackend, simulatorBackend } from '../catalog/source.mjs';
import { readRepoProducts } from '../catalog/read.mjs';
import { SNAPSHOT_DIR, SNAPSHOT_FILE, readAndSnapshot, readSnapshot } from '../catalog/loader.mjs';
import { loadInterpretation } from '../catalog/interpretation.mjs';
import { loadBuiltCatalog } from '../catalog/built.mjs';
import { catalogReport } from '../catalog/report.mjs';
import { OTHER, PNG, SIMULATOR, kindByRepo, md, otherRoot, sheetOf } from './support.mjs';

/** The manual's kind of problem (catalog/problems.mjs). */
const MANUAL_KINDS = ['manual-left-out'];


test('1. another organisation’s configuration is read: its name, its assets folder, its sheet, its manual folder, its vocabulary and its reserved slugs — the organisation reported is its own', async () => {
  const root = otherRoot();
  // Shop: a slug this organisation reserves; About: one the engine does not (Acme-Tools does).
  for (const name of ['Shop', 'About']) {
    mkdirSync(join(root, 'sim', 'repos', name, 'Assets'), { recursive: true });
    writeFileSync(join(root, 'sim', 'repos', name, 'Assets', 'card.yml'), sheetOf({ name }));
    writeFileSync(join(root, 'sim', 'repos', name, 'Assets', 'pic.png'), PNG);
  }
  const config = readConfig(root);
  assert.equal(config.org, 'Other-Org');
  assert.equal(config.site, 'https://other-org.github.io', 'the trailing slash dropped');
  assert.equal(config.orgReadmeRepo, 'Other-Org/.github');
  assert.deepEqual(config.members, { assets: 'Assets', sheet: 'Assets/card.yml', manual: 'Assets/docs' });
  assert.equal(config.files.simulator, join(root, 'sim'));
  assert.equal(config.files.dist, join(root, 'public_html'));
  assert.deepEqual(config.reservedSlugs, ['shop']);
  assert.ok(!('routes' in config), 'no route of the site in the configuration');

  // The build's chain on the simulator, the configuration read from the root.
  const { snapshot } = await readAndSnapshot({ root, env: SIMULATOR });
  assert.equal(snapshot.org, 'Other-Org', 'the organisation of the snapshot');
  assert.deepEqual(snapshot.products.map((p) => p.slug), ['about', 'gadget', 'widget'], 'Widget read, by its sheet Assets/card.yml; Decoy (hardware/product.yml) is no member; about is no slug this organisation reserves; Gadget, of a status out of this vocabulary, published as written');
  const widget = snapshot.products.find((p) => p.slug === 'widget');
  assert.equal(widget.posterPath, 'Assets/pic.png', 'the poster as its repository holds it, the file its sheet names');
  assert.equal(widget.repo, 'https://github.com/Other-Org/Widget', 'its « Source » link in its organisation');
  assert.deepEqual([widget.section, widget.status], ['tools', 'draft']);
  assert.deepEqual(
    widget.manual.tabs.map((t) => [t.id, t.files.map((f) => [f.lang, f.file])]),
    [['howto', [['es', 'Assets/docs/howto.es.md']]], ['intro', [['en', 'Assets/docs/intro.en.md']]], ['overview', [['en', 'Assets/docs/overview.en.md']]]],
    'the manual of Assets/docs/, every name, in the order of their files — its how-to in Spanish delivered: the engine has no list of languages; its overview, outside this organisation\'s vocabulary, too',
  );
  const [howto, intro] = widget.manual.tabs.map((t) => t.files[0]);
  assert.equal(intro.markdown, '\n## Intro\n\nSee [how to](howto.en.md).\n\n![The widget](../pic.png)', 'its Markdown as written, without its front matter');
  assert.equal(howto.markdown, '\n# Cómo\n\n## Paso 1', 'its H1 as written');
  assert.deepEqual(intro.images, [{ src: '../pic.png', target: 'Assets/pic.png' }], 'its image resolved in its assets folder');
  assert.deepEqual(widget.manual.images.map((i) => [i.source, i.size]), [['Assets/pic.png', PNG.length]], 'delivered in its original bytes');
  assert.deepEqual(readFileSync(join(root, SNAPSHOT_DIR, 'manual', widget.manual.images[0].file)), PNG);
  const skipped = kindByRepo(snapshot.problems, 'product-skipped');
  assert.deepEqual(skipped.map((s) => s.repo), ['Shop']);
  assert.deepEqual(skipped[0].problems, ['repository Shop (Assets/card.yml): repository name: slug "shop" cannot be a page of the site (lower-case letters, digits, - and _ only; not shop)']);
  // Gadget: a status of another organisation's vocabulary, not of this one's — published as written, said in this organisation's words.
  assert.equal(snapshot.products.find((p) => p.slug === 'gadget').status, 'wip');
  assert.deepEqual(kindByRepo(snapshot.problems, 'sheet-off-vocabulary'), [{ repo: 'Gadget', problems: ['repository Gadget (Assets/card.yml): field `status`: "wip" is not a status of the vocabulary (expected one of: draft, done) — published as written'] }]);
  // Each problem of the model: the repository, the file and the field of this organisation, the severity.
  const place = (p) => [p.kind, p.severity, p.repo, p.release, p.file, p.field];
  assert.deepEqual(snapshot.problems.filter((p) => ['product-skipped', 'sheet-off-vocabulary'].includes(p.kind)).map(place), [
    ['sheet-off-vocabulary', 'notice', 'Gadget', null, 'Assets/card.yml', 'status'],
    ['product-skipped', 'unpublished', 'Shop', null, null, null],
  ], 'a field of the sheet: its file and its field; the slug: neither');
  // Without an interpretation, nothing of the manual is reported but what the engine could not read:
  // neither the H1 of the how-to (a norm of writing is an organisation's), nor its language, nor a
  // name outside the vocabulary (which names a site shows is its own).
  assert.deepEqual(kindByRepo(snapshot.problems, ...MANUAL_KINDS), []);
  assert.deepEqual(snapshot.problems.filter((p) => p.repo === 'Widget'), [], 'nothing of Widget reported');

  // The scripts after the build, and the report, on the same configuration.
  const built = await loadBuiltCatalog({ root });
  assert.equal(built.org, 'Other-Org');
  assert.deepEqual(built.sections, [{ id: 'tools' }]);
  const report = catalogReport(built);
  assert.match(report.lines.find((l) => l.startsWith('  widget ')), /https:\/\/github\.com\/Other-Org\/Widget  manual howto es, intro en, overview en  no release artifact$/);
  // No slug reserved: the message has no list.
  const free = parseConfig({ ...structuredClone(OTHER), reservedSlugs: [] }, { root });
  const shop = await readRepoProducts(simulatorBackend(free.files.simulator, { org: free.org }), { config: free });
  assert.ok(shop.products.some((p) => p.slug === 'shop'), 'shop is a slug like any other there');

  // GitHub: the requests go to the organisation, its folders, with its User-Agent.
  const calls = [];
  const fetchImpl = async (url, { headers }) => {
    const path = decodeURIComponent(new URL(url).pathname);
    calls.push([path, headers['User-Agent']]);
    if (path === '/orgs/Other-Org/repos') return Response.json([{ name: 'Widget', html_url: 'https://github.com/Other-Org/Widget', license: null }]);
    if (path === '/repos/Other-Org/Widget/releases') return Response.json([]);
    const files = { '/repos/Other-Org/Widget/contents/Assets/card.yml': sheetOf(), '/repos/Other-Org/Widget/contents/Assets/pic.png': PNG };
    return path in files ? new Response(files[path]) : new Response('{"message":"Not Found"}', { status: 404 });
  };
  const viaGitHub = await readRepoProducts(githubBackend({ org: config.org, fetchImpl }), { config });
  assert.deepEqual(viaGitHub.products.map((p) => p.repo), ['https://github.com/Other-Org/Widget']);
  assert.deepEqual([...new Set(calls.map(([, ua]) => ua))], ['other-org-site']);
  assert.deepEqual(calls.map(([p]) => p).filter((p) => p.includes('/contents/')), [
    '/repos/Other-Org/Widget/contents/Assets/card.yml',
    '/repos/Other-Org/Widget/contents/Assets/pic.png',
    '/repos/Other-Org/Widget/contents/Assets/docs',
  ], 'no file of its root: this organisation declares none (`repoFiles`), and Acme-Tools\' NOTICE.txt is none of the engine\'s');
  assert.deepEqual([widget.artifacts, widget.repoFiles], [null, {}], 'no kind of artifact, no file of the root: nothing read');
  rmSync(root, { recursive: true, force: true });
});

// 2 ----------------------------------------------------------------------------------------------
/**
 * The other organisation, with artifacts of its own (libraries: a crate, its sources, its docs) and
 * files of its members' root: none of Acme-Tools' formats.
 */
const WITH_ARTIFACTS = {
  ...OTHER,
  artifacts: {
    kinds: {
      crate: { match: '*.crate', fetch: 'download' },
      docs: { match: '*-docs.zip', fetch: 'download' },
      zip: { match: '*.zip', fetch: 'link' },
      sources: { match: '*.tar.gz', fetch: 'link' },
    },
    // Its docs alone do not make a release the one read.
    select: ['crate', 'sources'],
  },
  repoFiles: ['CHANGELOG.md', 'docs/NOTICE.txt'],
};

/** A root of the other organisation (`config`), Widget's releases written in its simulator: { tag, files, ...release }. */
function rootWithReleases(config, releases) {
  const root = otherRoot();
  writeFileSync(join(root, CONFIG_FILE), yaml.dump(config));
  // Widget alone: Gadget, published at a status out of the vocabulary (test 1), says nothing of a release.
  rmSync(join(root, 'sim', 'repos', 'Gadget'), { recursive: true, force: true });
  writeFileSync(join(root, 'sim', 'repos', 'Widget', 'CHANGELOG.md'), '# Changes\n\n- 2.0.0\n');
  mkdirSync(join(root, 'sim', 'releases'), { recursive: true });
  writeFileSync(join(root, 'sim', 'releases', 'Widget.json'), JSON.stringify(releases.map(({ files, ...r }) => r)));
  for (const r of releases) {
    for (const [name, content] of Object.entries(r.files ?? {})) {
      mkdirSync(join(root, 'sim', 'releases', 'Widget', r.tag_name), { recursive: true });
      writeFileSync(join(root, 'sim', 'releases', 'Widget', r.tag_name, name), content);
    }
  }
  return root;
}
const release = (tag, at, files, more = {}) => ({ tag_name: tag, published_at: at, draft: false, prerelease: false, ...more, files });
const RELEASES = [
  release('v1.0.0', '2026-09-01T00:00:00Z', { 'widget-1.0.0.crate': 'CRATE 1', 'notes.txt': 'n' }),
  // The one read: the latest published release carrying a file of a selecting kind, a prerelease.
  release('v2.0.0-rc1', '2026-09-15T00:00:00Z', {
    'widget-2.0.0.crate': 'CRATE 2',
    'widget-2.0.0-docs.zip': 'DOCS',
    'widget-2.0.0.zip': 'ZIP',
    'widget-2.0.0.tar.gz': 'SOURCES',
    'README.md': 'not of a kind',
  }, { prerelease: true }),
  // Later, its docs only: of no selecting kind, it takes nothing away.
  release('v3.0.0', '2026-10-01T00:00:00Z', { 'widget-3.0.0-docs.zip': 'DOCS 3' }),
  // A draft and an unreadable date: left out, however late.
  release('v4.0.0', '2026-10-05T00:00:00Z', { 'widget-4.0.0.crate': 'CRATE 4' }, { draft: true }),
  release('v5.0.0', 'soon', { 'widget-5.0.0.crate': 'CRATE 5' }),
];

test('2. another organisation declares its own artifacts and files: the latest published release carrying a file of a selecting kind is read, the files of its `download` kinds downloaded and delivered by their SHA-256, those of its `link` kinds linked; the files of its root delivered as text, or null — no format known to the engine', async () => {
  const root = rootWithReleases(WITH_ARTIFACTS, RELEASES);
  const config = readConfig(root);
  const be = simulatorBackend(config.files.simulator, { org: config.org });
  const downloads = [];
  const backend = { ...be, downloadAsset: async (r, rel, asset) => (downloads.push(`${r}:${rel.tag_name}/${asset.name}`), be.downloadAsset(r, rel, asset)) };
  const { snapshot } = await readAndSnapshot({ root, env: SIMULATOR, backend });
  const widget = snapshot.products.find((p) => p.slug === 'widget');
  assert.equal(widget.release.tag, 'v3.0.0', 'the version shown is the latest release, whatever it carries');
  const sha = (text) => createHash('sha256').update(text).digest('hex');
  const url = (tag, name) => `https://github.com/Other-Org/Widget/releases/download/${tag}/${name}`;
  assert.deepEqual(widget.artifacts, {
    tag: 'v2.0.0-rc1',
    publishedAt: '2026-09-15T00:00:00.000Z',
    files: [
      { kind: 'docs', name: 'widget-2.0.0-docs.zip', size: 4, url: url('v2.0.0-rc1', 'widget-2.0.0-docs.zip'), sha256: sha('DOCS'), published: true },
      { kind: 'crate', name: 'widget-2.0.0.crate', size: 7, url: url('v2.0.0-rc1', 'widget-2.0.0.crate'), sha256: sha('CRATE 2'), published: true },
      { kind: 'sources', name: 'widget-2.0.0.tar.gz', size: 7, url: url('v2.0.0-rc1', 'widget-2.0.0.tar.gz'), sha256: null, published: true },
      { kind: 'zip', name: 'widget-2.0.0.zip', size: 3, url: url('v2.0.0-rc1', 'widget-2.0.0.zip'), sha256: null, published: true },
    ],
  }, 'by name; the first kind whose pattern matches (docs before zip); README.md of no kind; every file published: no interpretation');
  assert.deepEqual(downloads.sort(), ['Widget:v2.0.0-rc1/widget-2.0.0-docs.zip', 'Widget:v2.0.0-rc1/widget-2.0.0.crate'], 'the `download` kinds of ONE release, nothing else');
  for (const [text, f] of [['DOCS', 0], ['CRATE 2', 1]]) {
    assert.equal(readFileSync(join(root, SNAPSHOT_DIR, 'artifacts', widget.artifacts.files[f].sha256), 'utf8'), text, 'beside the snapshot, as attached');
  }
  assert.ok(!JSON.stringify(snapshot).includes('CRATE 2'), 'never in the snapshot');
  assert.deepEqual(widget.repoFiles, { 'CHANGELOG.md': '# Changes\n\n- 2.0.0\n', 'docs/NOTICE.txt': null }, 'its text as written, null when absent');
  assert.deepEqual(snapshot.problems.filter((p) => p.kind === 'release-ignored').map((p) => p.release), ['v5.0.0'], 'the unreadable date reported, as before');
  assert.deepEqual(snapshot.problems.filter((p) => p.kind.startsWith('org-')), [], 'no interpretation: no problem of the organisation');
  // Read back against this organisation's schema: its kinds, its files.
  assert.deepEqual(readSnapshot(join(root, SNAPSHOT_FILE), config).products.find((p) => p.slug === 'widget').artifacts.files.map((f) => f.kind), ['docs', 'crate', 'sources', 'zip']);
  const edited = structuredClone(snapshot);
  edited.products.find((p) => p.slug === 'widget').artifacts.files[0].kind = 'firmware';
  writeFileSync(join(root, 'edited.json'), JSON.stringify(edited));
  assert.throws(() => readSnapshot(join(root, 'edited.json'), config), /product widget does not satisfy the schema of a product \(field `artifacts\.files\[0\]\.kind`: .*\) — rebuild/, 'a kind of another organisation');

  // No release carries a file of a selecting kind: nothing read, nothing downloaded.
  const none = rootWithReleases(WITH_ARTIFACTS, [RELEASES[2]]);
  downloads.length = 0;
  const empty = await readRepoProducts(simulatorBackend(join(none, 'sim'), { org: 'Other-Org' }), { config: readConfig(none) });
  assert.equal(empty.products.find((p) => p.slug === 'widget').artifacts, null, 'docs alone select no release');
  // A file of a `link` kind without its URL: the backend's failure.
  const noUrl = { ...be, listReleases: async (r) => (await be.listReleases(r)).map((rel) => ({ ...rel, assets: rel.assets.map(({ browser_download_url, ...a }) => a) })) };
  await assert.rejects(readRepoProducts(noUrl, { config }), /repository Widget, release "v2\.0\.0-rc1": the backend lists widget-2\.0\.0\.tar\.gz without a browser_download_url/);
  // A size that does not match: the backend's failure.
  const short = { ...be, downloadAsset: async () => Buffer.from('X') };
  await assert.rejects(readRepoProducts(short, { config }), /widget-2\.0\.0-docs\.zip downloaded as 1 bytes, the release lists 4/);
  for (const r of [root, none]) rmSync(r, { recursive: true, force: true });
});

// 3 ----------------------------------------------------------------------------------------------
/** A module of interpretation of the other organisation (`files.interpretation`): a crate is published when its bytes say CRATE. */
const READING = `export function interpret(product, { bytes }) {
  const problems = [];
  const published = [];
  for (const f of product.artifacts?.files ?? []) {
    if (f.kind !== 'crate') published.push(f.name);
    else if (bytes(f.sha256).toString('utf8').startsWith('CRATE')) published.push(f.name);
    else problems.push({ kind: 'org-left-out', release: product.artifacts.tag, file: f.name, field: null, message: product.origin + ': ' + f.name + ' is no crate, not published' });
  }
  if (product.repoFiles['docs/NOTICE.txt'] === null) problems.push({ kind: 'org-notice', file: 'docs/NOTICE.txt', message: product.origin + ': no docs/NOTICE.txt' });
  return { problems, published, keys: Object.keys(product) };
}
export const readmeKitValues = { registry: 'crates.io' };
`;

test('3. the organisation\'s interpretation (`files.interpretation`) is called during the read: its problems join the one list (of the two kinds the engine gives an organisation, the severity the engine\'s) — the report, the strict mode —, its `published` marks the artifacts; a module that does not hold to the interface fails the build, naming it', async () => {
  const withReading = (edit = (t) => t) => {
    const root = rootWithReleases({ ...WITH_ARTIFACTS, files: { ...OTHER.files, interpretation: 'lib/reading.mjs' } }, [
      release('v2.0.0', '2026-09-15T00:00:00Z', { 'widget-2.0.0.crate': 'NOT A CRATE', 'widget-2.0.0-docs.zip': 'DOCS', 'widget-2.0.0.tar.gz': 'SOURCES' }),
    ]);
    mkdirSync(join(root, 'lib'));
    writeFileSync(join(root, 'lib', 'reading.mjs'), edit(READING));
    return root;
  };
  const root = withReading();
  const { snapshot } = await readAndSnapshot({ root, env: SIMULATOR });
  const widget = snapshot.products.find((p) => p.slug === 'widget');
  assert.deepEqual(widget.artifacts.files.map((f) => [f.name, f.published]), [['widget-2.0.0-docs.zip', true], ['widget-2.0.0.crate', false], ['widget-2.0.0.tar.gz', true]], 'as the organisation says');
  const own = snapshot.problems.filter((p) => p.kind.startsWith('org-'));
  assert.deepEqual(own.map((p) => [p.kind, p.severity, p.repo, p.release, p.file, p.field]), [
    ['org-left-out', 'partial', 'Widget', 'v2.0.0', 'widget-2.0.0.crate', null],
    ['org-notice', 'notice', 'Widget', null, 'docs/NOTICE.txt', null],
  ], 'the repository the engine\'s, the place the organisation\'s, the severity the table\'s');
  assert.deepEqual(own.map((p) => p.message), ['repository Widget: widget-2.0.0.crate is no crate, not published', 'repository Widget: no docs/NOTICE.txt']);
  const report = catalogReport(await loadBuiltCatalog({ root }));
  assert.ok(report.warnings.includes('left out by the organisation (product published) — repository Widget: widget-2.0.0.crate is no crate, not published'));
  assert.ok(report.warnings.includes('notice of the organisation — repository Widget: no docs/NOTICE.txt'));
  // A severity the module writes beside a kind of its own is not its to choose: the table's stands
  // (interpretation.mjs) — an organisation cannot leave a product out.
  const graver = withReading((t) => t.replace("kind: 'org-left-out'", "kind: 'org-left-out', severity: 'unpublished'").replace("kind: 'org-notice'", "kind: 'org-notice', severity: 'unpublished'"));
  const forced = (await readAndSnapshot({ root: graver, env: SIMULATOR })).snapshot;
  assert.deepEqual(forced.problems.filter((p) => p.kind.startsWith('org-')).map((p) => [p.kind, p.severity, p.file]), [
    ['org-left-out', 'partial', 'widget-2.0.0.crate'],
    ['org-notice', 'notice', 'docs/NOTICE.txt'],
  ], 'the severity of the table, never the one the module writes');
  assert.deepEqual(forced.problems, snapshot.problems, 'the same list as without the severity it wrote');
  assert.deepEqual(forced.products.map((p) => p.slug), snapshot.products.map((p) => p.slug), 'the product published all the same');
  rmSync(graver, { recursive: true, force: true });
  assert.match(report.lines.find((l) => l.startsWith('  widget ')), /artifacts v2\.0\.0: published widget-2\.0\.0-docs\.zip, widget-2\.0\.0\.tar\.gz; not published widget-2\.0\.0\.crate; a part LEFT OUT \(problems below\)$/);
  // The README kit's guide gets the organisation's values; the engine reads them from the module.
  assert.deepEqual((await loadInterpretation(readConfig(root))).readmeKitValues, { registry: 'crates.io' });
  // Strict: what the organisation leaves out fails the build like the engine's problems, nothing
  // written; its notice leaves nothing out, it is only reported.
  const strict = withReading();
  writeFileSync(join(strict, CONFIG_FILE), yaml.dump({ ...WITH_ARTIFACTS, strict: true, files: { ...OTHER.files, interpretation: 'lib/reading.mjs' } }));
  await assert.rejects(
    readAndSnapshot({ root: strict, env: SIMULATOR }),
    (e) => {
      const [failing, reported] = e.message.split(/\nand \d+ problem\(s\) only reported, which never fail it —\n/);
      assert.ok(failing.includes('\n  [partial] repository Widget: widget-2.0.0.crate is no crate, not published'), 'org-left-out fails it');
      assert.ok(!failing.includes('docs/NOTICE.txt'), 'org-notice does not');
      assert.equal(reported, '  [notice] repository Widget: no docs/NOTICE.txt', 'it is only reported');
      return true;
    },
  );
  assert.ok(!existsSync(join(strict, SNAPSHOT_FILE)), 'nothing written');

  // A module that does not hold to the interface: the organisation's error, the build fails naming it.
  for (const [edit, error] of [
    [(t) => t.replace("kind: 'org-left-out'", "kind: 'product-skipped'"), /lib\/reading\.mjs: interpret\(\) of widget returns a problem #1 of kind "product-skipped", not one of org-left-out, org-notice/],
    [(t) => t.replace("kind: 'org-left-out'", "kind: 'unpublished'"), /returns a problem #1 of kind "unpublished", not one of org-left-out, org-notice/],
    [(t) => t.replace("message: product.origin + ': ' + f.name + ' is no crate, not published'", "message: ''"), /returns a problem #1 without its message/],
    [(t) => t.replace('file: f.name,', 'file: 3,'), /returns a problem #1 whose `release`, `file` or `field` is not a text or null/],
    [(t) => t.replace('return { problems, published', 'return { problems: null, published'), /interpret\(\) of widget returns no list of `problems`/],
    [(t) => t.replace('return { problems, published', "return { problems, published: ['gone.crate']"), /interpret\(\) of widget publishes "gone\.crate", not an artifact of the product/],
    [(t) => t.replace('export function interpret', 'export function reading'), /`files\.interpretation`: lib\/reading\.mjs exports no function `interpret`/],
    [(t) => t.replace("bytes(f.sha256)", "bytes('0'.repeat(64))"), /interpret\(\) of widget asks for the bytes of 0{64}, no artifact downloaded/],
  ]) {
    const r = withReading(edit);
    await assert.rejects(readAndSnapshot({ root: r, env: SIMULATOR }), error, edit.toString());
    rmSync(r, { recursive: true, force: true });
  }
  const missing = withReading();
  rmSync(join(missing, 'lib', 'reading.mjs'));
  await assert.rejects(readAndSnapshot({ root: missing, env: SIMULATOR }), /zurp-o-matic: `files\.interpretation`: lib\/reading\.mjs does not exist/);
  for (const r of [root, strict, missing]) rmSync(r, { recursive: true, force: true });
});

// 4 ----------------------------------------------------------------------------------------------
test('4. a malformed configuration is refused, every problem named by its key; a missing one too — never a default', () => {
  const parse = (edit) => {
    const raw = structuredClone(OTHER);
    edit(raw);
    return parseConfig(raw, { root: '/r' });
  };
  assert.equal(parse(() => {}).org, 'Other-Org');
  assert.deepEqual(parse((c) => (c.sheetFields = {})).sheetFields, {}, 'an organisation without fields of its own');
  // The strict mode is the one key with a default: off, the behaviour of before it (publish what is found, report).
  assert.equal(parse(() => {}).strict, false, 'no `strict`: not strict');
  assert.equal(parse((c) => (c.strict = true)).strict, true);
  assert.equal(parse((c) => (c.strict = false)).strict, false);
  // Its artifacts, the files of its root and its interpretation may be left out: none, nothing read, none.
  assert.deepEqual([parse(() => {}).artifacts, parse(() => {}).repoFiles, parse(() => {}).files.interpretation], [{ kinds: {}, select: [] }, [], null]);
  const declared = parse((c) => {
    c.artifacts = { kinds: { crate: { match: '*.crate', fetch: 'download' }, archive: { match: 'src-*.tar.gz', fetch: 'link' } }, select: ['crate'] };
    c.repoFiles = ['CHANGELOG.md', 'docs/NOTICE'];
    c.files.interpretation = 'lib/reading.mjs';
  });
  assert.deepEqual(declared.artifacts, { kinds: { crate: { match: '*.crate', fetch: 'download' }, archive: { match: 'src-*.tar.gz', fetch: 'link' } }, select: ['crate'] });
  assert.deepEqual(declared.repoFiles, ['CHANGELOG.md', 'docs/NOTICE']);
  assert.equal(declared.files.interpretation, join('/r', 'lib', 'reading.mjs'));
  // The README kit's keys may be left out: the engine's own templates (zurp-o-matic/readme-kit/),
  // no grouping of the organisation README of its own, no file of the site read for the kit.
  const KIT_FILES = ['readmeKitTemplates', 'readmeKitSiteTexts', 'readmeKitSections', 'readmeKitPitch'];
  const noKit = parse((c) => {
    delete c.readmeKit;
    for (const k of KIT_FILES) delete c.files[k];
  });
  assert.equal(noKit.readmeKit, null, 'no `readmeKit`: none');
  assert.deepEqual(KIT_FILES.map((k) => noKit.files[k]), [null, null, null, null], 'no `files.readmeKit*`: the engine\'s default, no path guessed');
  for (const k of KIT_FILES) assert.equal(parse((c) => delete c.files[k]).files[k], null, `\`files.${k}\` alone left out`);
  assert.deepEqual(parse((c) => delete c.readmeKit.futureSection).readmeKit, { releasedStatus: 'done', futureSection: null }, 'either key of `readmeKit` may be left out');
  assert.deepEqual(parse(() => {}).readmeKit, { releasedStatus: 'done', futureSection: 'tools' });
  // The field the organisation README shows under the name of each project: none when not written.
  assert.equal(parse(() => {}).projectSummary, null);
  assert.equal(parse((c) => (c.projectSummary = 'caseNumber')).projectSummary, 'caseNumber');
  // The vocabulary: its three lists, nothing else — no fallback (a sheet out of it is published as written, never rewritten).
  assert.deepEqual(parse(() => {}).vocabulary, { sections: ['tools'], statuses: ['draft', 'done'], manualTabs: ['intro', 'howto'] });
  // Its sections and its statuses are written freely: capitals, spaces, accents, an apostrophe — kept
  // as written. Two that differ by more than their case are two.
  const free = parse((c) => Object.assign(c.vocabulary, { sections: ['tools', 'Homologation', "Bancs d'essai", 'Étagère', 'Etagere'], statuses: ['En cours', 'done', '2.0'] }));
  assert.deepEqual([free.vocabulary.sections, free.vocabulary.statuses], [['tools', 'Homologation', "Bancs d'essai", 'Étagère', 'Etagere'], ['En cours', 'done', '2.0']]);
  const kinds = (k) => ({ crate: { match: '*.crate', fetch: 'download' }, ...k });
  for (const [edit, error] of [
    [(c) => (c.artifacts = []), /`artifacts`: must be a mapping of kinds, select/],
    [(c) => (c.artifacts = { kinds: kinds() }), /`artifacts\.select`: missing/],
    [(c) => (c.artifacts = { select: [] }), /`artifacts\.kinds`: missing/],
    [(c) => (c.artifacts = { kinds: kinds(), select: ['crate'], order: [] }), /`artifacts\.order`: unknown key \(expected one of: kinds, select\)/],
    [(c) => (c.artifacts = { kinds: ['crate'], select: [] }), /`artifacts\.kinds`: must be a mapping of kinds of artifact/],
    [(c) => (c.artifacts = { kinds: kinds({ Crate: { match: '*.c', fetch: 'link' } }), select: ['crate'] }), /`artifacts\.kinds\.Crate`: not an identifier/],
    [(c) => (c.artifacts = { kinds: kinds({ docs: '*.zip' }), select: ['crate'] }), /`artifacts\.kinds\.docs`: must be a mapping \(match, fetch\)/],
    [(c) => (c.artifacts = { kinds: kinds({ docs: { fetch: 'link' } }), select: ['crate'] }), /`artifacts\.kinds\.docs\.match`: missing/],
    [(c) => (c.artifacts = { kinds: kinds({ docs: { match: 'docs/*.zip', fetch: 'link' } }), select: ['crate'] }), /`artifacts\.kinds\.docs\.match`: "docs\/\*\.zip" is not the name of a file attached to a release/],
    [(c) => (c.artifacts = { kinds: kinds({ docs: { match: '', fetch: 'link' } }), select: ['crate'] }), /`artifacts\.kinds\.docs\.match`: "" is not the name of a file/],
    [(c) => (c.artifacts = { kinds: kinds({ docs: { match: '*.zip' } }), select: ['crate'] }), /`artifacts\.kinds\.docs\.fetch`: missing/],
    [(c) => (c.artifacts = { kinds: kinds({ docs: { match: '*.zip', fetch: 'copy' } }), select: ['crate'] }), /`artifacts\.kinds\.docs\.fetch`: "copy" is not one of download, link/],
    [(c) => (c.artifacts = { kinds: kinds({ docs: { match: '*.zip', fetch: 'link', size: 1 } }), select: ['crate'] }), /`artifacts\.kinds\.docs\.size`: unknown key \(expected one of: match, fetch\)/],
    [(c) => (c.artifacts = { kinds: kinds(), select: 'crate' }), /`artifacts\.select`: must be a list of kinds of `artifacts\.kinds`/],
    [(c) => (c.artifacts = { kinds: kinds(), select: ['wheel'] }), /`artifacts\.select\[0\]`: "wheel" is not a kind of `artifacts\.kinds`/],
    [(c) => (c.artifacts = { kinds: kinds(), select: ['crate', 'crate'] }), /`artifacts\.select\[1\]`: "crate" is listed twice/],
    [(c) => (c.artifacts = { kinds: kinds(), select: [] }), /`artifacts\.select`: must name at least one kind/],
    [(c) => (c.repoFiles = 'LICENSE'), /`repoFiles`: must be a list of paths of a member repository/],
    [(c) => (c.repoFiles = ['/LICENSE']), /`repoFiles\[0\]`: "\/LICENSE" is not a path relative to the root of a member repository/],
    [(c) => (c.repoFiles = ['docs/../LICENSE']), /`repoFiles\[0\]`: "docs\/\.\.\/LICENSE" is not a path relative/],
    [(c) => (c.repoFiles = ['LICENSE', 'LICENSE']), /`repoFiles\[1\]`: "LICENSE" is listed twice/],
    [(c) => (c.files.interpretation = '/abs/reading.mjs'), /`files\.interpretation`: must be a path relative/],
    [(c) => delete c.org, /`org`: missing/],
    [(c) => (c.org = 'Other Org'), /`org`: not the name of a GitHub organisation/],
    [(c) => (c.site = 'http://other-org.github.io'), /`site`: "http:\/\/other-org\.github\.io" is not an https:\/\/ URL/],
    [(c) => (c.orgReadmeRepo = 'Other-Org/.github'), /`orgReadmeRepo`: not the name of a repository/],
    [(c) => (c.members.assets = 'a/b'), /`members\.assets`: must be one name/],
    [(c) => (c.members.sheet = '..'), /`members\.sheet`: must be one name/],
    [(c) => (c.members.extra = 'x'), /`members\.extra`: unknown key/],
    [(c) => (c.colour = 'red'), /`colour`: unknown key/],
    [(c) => delete c.vocabulary.statuses, /`vocabulary\.statuses`: missing/],
    [(c) => (c.vocabulary.sections = []), /`vocabulary\.sections`: must be a non-empty list/],
    [(c) => (c.vocabulary.sections = ['tools', 12]), /`vocabulary\.sections\[1\]`: 12 is not a non-empty text/],
    [(c) => (c.vocabulary.sections = ['tools', null]), /`vocabulary\.sections\[1\]`: null is not a non-empty text/],
    [(c) => (c.vocabulary.sections = ['tools', '']), /`vocabulary\.sections\[1\]`: "" is not a non-empty text/],
    [(c) => (c.vocabulary.sections = ['tools', '  ']), /`vocabulary\.sections\[1\]`: " {2}" is not a non-empty text/],
    [(c) => (c.vocabulary.sections = ['tools', ' Lamps']), /`vocabulary\.sections\[1\]`: " Lamps" starts or ends with a space/],
    [(c) => (c.vocabulary.sections = ['tools', 'tools']), /`vocabulary\.sections\[1\]`: "tools" is listed twice(;|$)/],
    [(c) => (c.vocabulary.sections = ['tools', 'Tools']), /`vocabulary\.sections\[1\]`: "Tools" is listed twice, the first time as "tools" \(upper and lower case make no difference\)/],
    [(c) => c.vocabulary.statuses.push(['late']), /`vocabulary\.statuses\[2\]`: \["late"\] is not a non-empty text/],
    [(c) => c.vocabulary.statuses.push(' '), /`vocabulary\.statuses\[2\]`: " " is not a non-empty text/],
    [(c) => c.vocabulary.statuses.push('En cours '), /`vocabulary\.statuses\[2\]`: "En cours " starts or ends with a space/],
    [(c) => c.vocabulary.statuses.push('En Cours', 'EN COURS'), /`vocabulary\.statuses\[3\]`: "EN COURS" is listed twice, the first time as "En Cours"/],
    // The tabs of the manual are names of files and anchors: identifiers, the strict rule.
    [(c) => (c.vocabulary.manualTabs = ['intro', 'Howto']), /`vocabulary\.manualTabs\[1\]`: "Howto" is not an identifier \(lower case letters, digits, - and _, starting with a letter\)/],
    [(c) => (c.vocabulary.manualTabs = ['how to']), /`vocabulary\.manualTabs\[0\]`: "how to" is not an identifier/],
    [(c) => (c.vocabulary.manualTabs = ['intro', 'intro']), /`vocabulary\.manualTabs\[1\]`: "intro" is listed twice/],
    [(c) => (c.vocabulary.installTab = 'howto'), /`vocabulary\.installTab`: unknown key \(expected one of: sections, statuses, manualTabs\)/],
    // The fallback section and status are gone (2026-12-03): refused as any key unknown, the key named.
    [(c) => (c.vocabulary.fallbackSection = 'tools'), /`vocabulary\.fallbackSection`: unknown key \(expected one of: sections, statuses, manualTabs\)/],
    [(c) => (c.vocabulary.fallbackStatus = 'draft'), /`vocabulary\.fallbackStatus`: unknown key \(expected one of: sections, statuses, manualTabs\)/],
    [(c) => (c.vocabulary.fallbackStatus = null), /`vocabulary\.fallbackStatus`: unknown key/],
    [(c) => (c.vocabulary.manualLangs = ['en']), /`vocabulary\.manualLangs`: unknown key/],
    [(c) => (c.readmeKit.releasedStatus = 'released'), /`readmeKit\.releasedStatus`: "released" is not one of `vocabulary\.statuses`/],
    [(c) => (c.readmeKit.futureSection = 'future'), /`readmeKit\.futureSection`: "future" is not one of `vocabulary\.sections`/],
    [(c) => (c.files.simulator = '/abs'), /`files\.simulator`: must be a path relative/],
    [(c) => (c.readmeKit = 'done'), /`readmeKit` must be a mapping of releasedStatus, futureSection/],
    [(c) => (c.files.readmeKitPitch = '/abs/pitch.md'), /`files\.readmeKitPitch`: must be a path relative/],
    [(c) => delete c.sheetFields, /`sheetFields`: missing/],
    // `projectSummary`: a text of `sheetFields`, nothing else — not a field of the engine's base, nor a name every object has.
    [(c) => (c.projectSummary = 'motto'), /`projectSummary`: "motto" is not a field of `sheetFields` \(pages, tags, caseNumber\)$/],
    [(c) => (c.projectSummary = 'name'), /`projectSummary`: "name" is not a field of `sheetFields`/],
    [(c) => (c.projectSummary = 'toString'), /`projectSummary`: "toString" is not a field of `sheetFields`/],
    [(c) => (c.projectSummary = null), /`projectSummary`: null is not a field of `sheetFields`/],
    [(c) => (c.projectSummary = ['caseNumber']), /`projectSummary`: \["caseNumber"\] is not a field of `sheetFields`/],
    [(c) => Object.assign(c, { projectSummary: 'pages', sheetFields: {} }), /`projectSummary`: "pages" is not a field of `sheetFields` \(none declared\)$/],
    [(c) => (c.projectSummary = 'pages'), /`projectSummary`: "pages" is a field of type number in `sheetFields`, not a text$/],
    [(c) => (c.projectSummary = 'tags'), /`projectSummary`: "tags" is a field of type list in `sheetFields`, not a text$/],
    [(c) => ((c.sheetFields.raw = { type: 'opaque' }), (c.projectSummary = 'raw')), /`projectSummary`: "raw" is a field of type opaque in `sheetFields`, not a text$/],
    // A field whose declaration is refused is said by its declaration only.
    [(c) => ((c.sheetFields.caseNumber = { type: 'date' }), (c.projectSummary = 'caseNumber')), /yml: `sheetFields\.caseNumber\.type`: "date" is not one of [a-z, ]+$/],
    [(c) => (c.sheetFields = ['pages']), /`sheetFields`: must be a mapping of field names to their declaration/],
    [(c) => (c.sheetFields.Pages = { type: 'number' }), /`sheetFields\.Pages`: not a field name/],
    [(c) => (c.sheetFields.pages = 'number'), /`sheetFields\.pages`: must be a mapping \(type: text \| number \| list \| opaque\)/],
    [(c) => (c.sheetFields.pages = { type: 'date' }), /`sheetFields\.pages\.type`: "date" is not one of text, number, list, opaque/],
    [(c) => (c.sheetFields.pages.min = 1), /`sheetFields\.pages\.min`: unknown key for a number/],
    [(c) => (c.sheetFields.pages.optional = 'yes'), /`sheetFields\.pages\.optional`: must be true or false/],
    [(c) => delete c.sheetFields.tags.items, /`sheetFields\.tags\.items`: missing/],
    [(c) => (c.sheetFields.tags.items = { type: 'text', optional: true }), /`sheetFields\.tags\.items\.optional`: unknown key for a text/],
    [(c) => (c.sheetFields.caseNumber.pattern = '('), /`sheetFields\.caseNumber\.pattern`: "\(" is not a regular expression/],
    [(c) => (c.sheetFields.caseNumber.means = ''), /`sheetFields\.caseNumber\.means`: must be a non-empty text/],
    [(c) => (c.routes = { manualImage: '/{slug}/manual/{image}' }), /`routes`: unknown key/],
    [(c) => delete c.reservedSlugs, /`reservedSlugs`: missing/],
    [(c) => (c.reservedSlugs = 'shop'), /`reservedSlugs`: must be a list of slugs/],
    [(c) => (c.reservedSlugs = ['Shop']), /`reservedSlugs\[0\]`: "Shop" is not a slug/],
    [(c) => (c.reservedSlugs = ['shop', 'shop']), /`reservedSlugs\[1\]`: "shop" is listed twice/],
    [(c) => delete c.files.dist, /`files\.dist`: missing/],
    [(c) => (c.strict = 'yes'), /`strict`: must be true \(a problem of what the build read fails the build; the comparison with the last deployment is only reported\) or false/],
  ]) {
    assert.throws(() => parse(edit), error, edit.toString());
  }
  assert.throws(() => parse((c) => (delete c.org, (c.site = 'x'))), /`org`: missing; `site`: "x" is not an https:\/\/ URL/, 'every problem, in one message');
  assert.throws(() => parseConfig(null, { root: '/r' }), /zurp-o-matic: \/r\/zurp-o-matic\.yml: the file must be a mapping/);
  const empty = mkdtempSync(join(tmpdir(), 'engine-noconfig-'));
  assert.throws(() => readConfig(empty), /zurp-o-matic: no configuration at .*zurp-o-matic\.yml/);
  writeFileSync(join(empty, CONFIG_FILE), 'org: [');
  assert.throws(() => readConfig(empty), /zurp-o-matic: .*zurp-o-matic\.yml: not valid YAML/);
  rmSync(empty, { recursive: true, force: true });
});

// 5 ----------------------------------------------------------------------------------------------
test('5. an organisation’s own fields (its `sheetFields`): a number, a list and a text of a pattern reach the product with their type, read and in the snapshot; one of a wrong type, required or not, is left out, naming the field, a required one missing is said expected, the product published either way; a field of another organisation is unknown to it, ignored', async () => {
  const root = otherRoot();
  const write = (path, content) => {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), content);
  };
  const repo = (name, fields) => {
    write(`sim/repos/${name}/Assets/card.yml`, sheetOf({ name, ...fields }));
    write(`sim/repos/${name}/Assets/pic.png`, PNG);
  };
  repo('Tagged', { pages: 3.5, tags: [' red ', 'blue'] });
  repo('Pages', { pages: '12' });
  repo('Tags', { tags: 'red' });
  repo('Empty', { tags: [] });
  repo('Case', { caseNumber: 'ZE-42' });
  repo('Missing', { pages: undefined });
  // The fields of Acme-Tools' sheets are none of this organisation's: unknown here.
  repo('Foreign', { tagline: 'A widget.', accent: '#123456' });
  const config = readConfig(root);
  const { products, problems } = await readRepoProducts(simulatorBackend(config.files.simulator, { org: config.org }), { config });
  const skipped = kindByRepo(problems, 'product-skipped');
  const by = Object.fromEntries(products.map((p) => [p.slug, p]));
  assert.deepEqual(Object.keys(by).sort(), ['case', 'empty', 'foreign', 'gadget', 'missing', 'pages', 'tagged', 'tags', 'widget']);
  assert.ok(!('tags' in by.empty) && !('tags' in by.tags) && !('tagline' in by.foreign) && !('accent' in by.foreign), 'published without them');
  assert.ok(!('caseNumber' in by.case) && !('pages' in by.pages) && !('pages' in by.missing), 'a required field ill-formed or missing: published without it');
  assert.deepEqual([by.tagged.pages, by.tagged.tags, by.tagged.caseNumber], [3.5, ['red', 'blue'], 'ZE-0042'], 'the number as a number, the list as a list of trimmed texts');
  assert.deepEqual([by.widget.pages, 'tags' in by.widget], [12, false], 'an optional field left out is absent');
  assert.deepEqual(skipped, [], 'nothing of a field of the organisation skips a product');
  assert.deepEqual(
    Object.fromEntries(kindByRepo(problems, 'sheet-field-left-out', 'sheet-field-ignored', 'sheet-field-missing').map((s) => [s.repo, s.problems])),
    {
      Case: ['repository Case (Assets/card.yml): field `caseNumber`: "ZE-42" is not a case number ZE-nnnn — the field `caseNumber` is left out, the product is published without it'],
      Empty: ['repository Empty (Assets/card.yml): field `tags`: must hold at least one item — the field `tags` is left out, the product is published without it'],
      Foreign: [
        'repository Foreign (Assets/card.yml): field `tagline`: unknown field — ignored, the product is published without it',
        'repository Foreign (Assets/card.yml): field `accent`: unknown field — ignored, the product is published without it',
      ],
      Missing: ['repository Missing (Assets/card.yml): field `pages`: missing — expected by the organisation, the product is published without it'],
      Pages: ['repository Pages (Assets/card.yml): field `pages`: "12" is not a number — the field `pages` is left out, the product is published without it'],
      Tags: ['repository Tags (Assets/card.yml): field `tags`: must be a list — the field `tags` is left out, the product is published without it'],
    },
    'a field ill-formed is left out, a required one missing said expected, a field of another organisation ignored: each named by the repository, the sheet and the field',
  );

  // The snapshot keeps them with their type, and is read back against this organisation's schema.
  await readAndSnapshot({ root, env: SIMULATOR });
  const written = JSON.parse(readFileSync(join(root, SNAPSHOT_FILE), 'utf8'));
  const tagged = written.products.find((p) => p.slug === 'tagged');
  assert.deepEqual([tagged.pages, tagged.tags, tagged.caseNumber], [3.5, ['red', 'blue'], 'ZE-0042']);
  const built = await loadBuiltCatalog({ root });
  assert.deepEqual(built.products.find((p) => p.slug === 'tagged').tags, ['red', 'blue']);
  rmSync(root, { recursive: true, force: true });
});

// 6 ----------------------------------------------------------------------------------------------
test('6. an organisation’s field that redeclares one of the engine’s — of its base, or deduced — is the organisation’s error: the build fails, naming the field', async () => {
  for (const [field, error] of [
    ['name', /`sheetFields\.name`: a field of the engine's base \(name, section, status, poster, readmeImage, kinds, custom, url, docs\)/],
    // The natures of a project and what they require (catalog/natures.mjs): the engine's base too.
    ['kinds', /`sheetFields\.kinds`: a field of the engine's base/],
    ['custom', /`sheetFields\.custom`: a field of the engine's base/],
    ['url', /`sheetFields\.url`: a field of the engine's base/],
    ['docs', /`sheetFields\.docs`: a field of the engine's base/],
    ['poster', /`sheetFields\.poster`: a field of the engine's base/],
    ['readmeImage', /`sheetFields\.readmeImage`: a field of the engine's base/],
    ['readmeImagePath', /`sheetFields\.readmeImagePath`: a field the engine deduces \(the image of the README header is the file named by `readmeImage`\)/],
    ['status', /`sheetFields\.status`: a field of the engine's base/],
    ['slug', /`sheetFields\.slug`: a field the engine deduces \(the slug is the repository name in lower case\)/],
    ['release', /`sheetFields\.release`: a field the engine deduces/],
    ['manual', /`sheetFields\.manual`: a field the engine deduces/],
    ['version', /`sheetFields\.version`: a field the engine deduces/],
    ['artifacts', /`sheetFields\.artifacts`: a field the engine deduces \(the artifacts are read from the files attached to a release\)/],
    ['repoFiles', /`sheetFields\.repoFiles`: a field the engine deduces/],
  ]) {
    const raw = structuredClone(OTHER);
    raw.sheetFields[field] = { type: 'text' };
    assert.throws(() => parseConfig(raw, { root: '/r' }), error, field);
    // Through the chain of the build: its read of the catalog fails, before any product is read.
    const root = otherRoot();
    writeFileSync(join(root, CONFIG_FILE), yaml.dump(raw));
    await assert.rejects(readAndSnapshot({ root, env: SIMULATOR }), error, field);
    rmSync(root, { recursive: true, force: true });
  }
  // What an install or a hardware licence is belongs to an organisation (its site interprets them,
  // through the module its configuration names, `files.interpretation`): another may declare them as
  // its own fields.
  const raw = structuredClone(OTHER);
  raw.sheetFields.hardwareLicense = { type: 'text', optional: true };
  raw.sheetFields.install = { type: 'text', optional: true };
  assert.deepEqual(Object.keys(parseConfig(raw, { root: '/r' }).sheetFields).slice(-2), ['hardwareLicense', 'install'], 'no longer refused: no field of the engine');
  const root = otherRoot();
  writeFileSync(join(root, CONFIG_FILE), yaml.dump(raw));
  writeFileSync(join(root, 'sim', 'repos', 'Widget', 'Assets', 'card.yml'), sheetOf({ hardwareLicense: 'CERN-OHL-S-2.0', install: 'pip install widget' }));
  const { snapshot } = await readAndSnapshot({ root, env: SIMULATOR });
  const widget = snapshot.products.find((p) => p.slug === 'widget');
  assert.deepEqual([widget.hardwareLicense, widget.install], ['CERN-OHL-S-2.0', 'pip install widget'], 'the sheet\'s, read as the organisation declares them');
  rmSync(root, { recursive: true, force: true });
});

// 7 ----------------------------------------------------------------------------------------------
/**
 * The other organisation with two opaque fields — `spec`, required, and `extra`, optional —, and
 * `fields` (more of its own, declared after them) and, in its simulator, one repository per sheet
 * of `sheets` (its YAML as written), nothing else.
 */
function opaqueRoot(sheets, fields = {}) {
  const raw = structuredClone(OTHER);
  raw.sheetFields.spec = { type: 'opaque' };
  raw.sheetFields.extra = { type: 'opaque', optional: true };
  Object.assign(raw.sheetFields, fields);
  const root = otherRoot();
  writeFileSync(join(root, CONFIG_FILE), yaml.dump(raw));
  rmSync(join(root, 'sim', 'repos'), { recursive: true, force: true });
  for (const [name, sheet] of Object.entries(sheets)) {
    mkdirSync(join(root, 'sim', 'repos', name, 'Assets'), { recursive: true });
    writeFileSync(join(root, 'sim', 'repos', name, 'Assets', 'card.yml'), sheet);
    writeFileSync(join(root, 'sim', 'repos', name, 'Assets', 'pic.png'), PNG);
  }
  return root;
}
/** The sheet of the other organisation, as written, with `more` (YAML lines) after its fields. */
const opaqueSheet = (name, more) => `name: ${name}\nsection: tools\nstatus: draft\nposter: pic.png\npages: 12\ncaseNumber: ZE-0042\n${more}\n`;

test('7. an opaque field (`type: opaque`) is declared like the others; its value reaches the product as the sheet writes it — a mapping, a list of mappings, a text, a number, a boolean —, nothing of it checked; absent or null, it is left out — said by nothing when optional, said expected, naming it, when required', async () => {
  // The declaration: required or optional, no other key; never the items of a list.
  const raw = structuredClone(OTHER);
  raw.sheetFields.measurements = { type: 'opaque' };
  raw.sheetFields.fileStatus = { type: 'opaque', optional: true };
  assert.deepEqual(
    Object.fromEntries(Object.entries(parseConfig(raw, { root: '/r' }).sheetFields).slice(-2)),
    { measurements: { type: 'opaque', optional: false }, fileStatus: { type: 'opaque', optional: true } },
  );
  for (const [edit, error] of [
    [(c) => (c.sheetFields.fileStatus.shape = 'list'), /`sheetFields\.fileStatus\.shape`: unknown key for an opaque \(expected one of: type, optional\)/],
    [(c) => (c.sheetFields.measurements.items = { type: 'text' }), /`sheetFields\.measurements\.items`: unknown key for an opaque/],
    [(c) => (c.sheetFields.measurements = { type: 'list', items: { type: 'opaque' } }), /`sheetFields\.measurements\.items\.type`: an opaque value is passed on whole, never as the items of a list/],
  ]) {
    const c = structuredClone(raw);
    edit(c);
    assert.throws(() => parseConfig(c, { root: '/r' }), error, edit.toString());
  }

  // The values, as written: whatever their shape, the engine passes them on.
  const root = opaqueRoot({
    Nested: opaqueSheet('Nested', 'spec:\n  conditions: { voltage: 3.3, bench: [1, { ok: true, note: null }] }\n  results: []\nextra:\n  - { state: done, text: Flashed }\n  - { state: todo, text: "  Calibrate  " }'),
    Text: opaqueSheet('Text', 'spec: "  pip install widget  "'),
    Number: opaqueSheet('Number', 'spec: 42\nextra: 0'),
    Boolean: opaqueSheet('Boolean', 'spec: false'),
    // What a site would call wrong (a text where it reads a list, a number where it reads a command): the engine does not.
    Wrong: opaqueSheet('Wrong', 'spec: 42\nextra: done'),
    Absent: opaqueSheet('Absent', 'spec: { a: 1 }'),
    Unset: opaqueSheet('Unset', 'spec: { a: 1 }\nextra: null'),
    Missing: opaqueSheet('Missing', 'extra: { a: 1 }'),
    Empty: opaqueSheet('Empty', 'spec: ~'),
    // An unquoted .inf: its text, as written, never a number the snapshot (JSON) cannot carry (test 9).
    Infinite: opaqueSheet('Infinite', 'spec: { a: [1, .inf] }'),
  });
  const config = readConfig(root);
  const { products, problems } = await readRepoProducts(simulatorBackend(config.files.simulator, { org: config.org }), { config });
  const by = Object.fromEntries(products.map((p) => [p.slug, p]));
  assert.deepEqual(Object.keys(by).sort(), ['absent', 'boolean', 'empty', 'infinite', 'missing', 'nested', 'number', 'text', 'unset', 'wrong']);
  assert.deepEqual(
    [by.nested.spec, by.nested.extra],
    [
      { conditions: { voltage: 3.3, bench: [1, { ok: true, note: null }] }, results: [] },
      [{ state: 'done', text: 'Flashed' }, { state: 'todo', text: '  Calibrate  ' }],
    ],
    'a mapping and a list of mappings, as written, null inside them kept',
  );
  assert.deepEqual([by.text.spec, by.number.spec, by.number.extra, by.boolean.spec], ['  pip install widget  ', 42, 0, false], 'a text untrimmed, a number, zero, false');
  assert.deepEqual([by.wrong.spec, by.wrong.extra], [42, 'done']);
  assert.deepEqual(by.infinite.spec, { a: [1, '.inf'] }, 'an unquoted .inf: the text written, its product published');
  assert.ok(!('extra' in by.absent) && !('extra' in by.unset), 'an optional opaque field absent or null is left out of the product');
  assert.ok(!('spec' in by.empty) && !('spec' in by.missing), 'a required opaque field absent or null too');
  assert.deepEqual(kindByRepo(problems, 'product-skipped'), []);
  assert.deepEqual(
    Object.fromEntries(kindByRepo(problems, 'sheet-field-missing').map((s) => [s.repo, s.problems])),
    {
      Empty: ['repository Empty (Assets/card.yml): field `spec`: missing — expected by the organisation, the product is published without it'],
      Missing: ['repository Missing (Assets/card.yml): field `spec`: missing — expected by the organisation, the product is published without it'],
    },
    'a required opaque field absent or null is said expected, naming the field, its product published',
  );
  assert.deepEqual(
    problems.filter((p) => !['Empty', 'Missing'].includes(p.repo)),
    [],
    'no problem of the engine for the values it passes on, the « wrong » ones included',
  );
  assert.deepEqual(problems.find((p) => p.repo === 'Missing').field, 'spec');

  // The snapshot keeps them as read, and is read back against this organisation's schema.
  await readAndSnapshot({ root, env: SIMULATOR });
  const built = await loadBuiltCatalog({ root });
  for (const slug of Object.keys(by)) {
    const { posterBytes, artifactFiles, manualFiles, ...read } = by[slug];
    assert.deepEqual(built.products.find((p) => p.slug === slug), read, `${slug}: the same product read and in the snapshot`);
  }
  rmSync(root, { recursive: true, force: true });
});

test('8. a sheet is read as written, without YAML\'s timestamps: an unquoted date or timestamp in an opaque field is its text, the same in the catalog read and in the snapshot read back (remote.json, what the README kit and the checks read)', async () => {
  const root = opaqueRoot({
    Dated: opaqueSheet('Dated', 'spec:\n  conditions:\n    date: 2026-11-20\n    at: 2026-11-20T08:30:00Z\n    spaced: 2026-11-20 08:30:00.5 +02:00\n  values: [2026-11-29, 3.3]'),
  });
  const config = readConfig(root);
  const { products } = await readRepoProducts(simulatorBackend(config.files.simulator, { org: config.org }), { config });
  const expected = { conditions: { date: '2026-11-20', at: '2026-11-20T08:30:00Z', spaced: '2026-11-20 08:30:00.5 +02:00' }, values: ['2026-11-29', 3.3] };
  assert.deepEqual(products.map((p) => p.spec), [expected], 'read: the texts as written, no Date');
  const { snapshot } = await readAndSnapshot({ root, env: SIMULATOR });
  const built = await loadBuiltCatalog({ root });
  assert.deepEqual(built.products.map((p) => p.spec), [expected], 'the snapshot read back (remote.json): the same');
  assert.deepEqual(built.products.map((p) => p.spec), snapshot.products.map((p) => p.spec), 'the snapshot of the build and the one read back: the same');
  assert.equal(built.products[0].spec.conditions.date, '2026-11-20');
  rmSync(root, { recursive: true, force: true });
});

// 9 ----------------------------------------------------------------------------------------------
/** Each place in `value` of a number that is not finite (`a.b[2]: Infinity`), none when there is none. */
function nonFinite(value, path = '') {
  if (typeof value === 'number') return Number.isFinite(value) ? [] : [`${path}: ${value}`];
  if (value === null || typeof value !== 'object' || Buffer.isBuffer(value)) return [];
  return Object.entries(value).flatMap(([k, v]) => nonFinite(v, Array.isArray(value) ? `${path}[${k}]` : path ? `${path}.${k}` : k));
}

test('9. a sheet is read without YAML\'s numbers that are not finite: an unquoted .inf, -.inf or .nan, in any case, is its text — in an opaque field at any depth, passed on and its product published, the same in the snapshot read back; in a text field, that text; in a number field, a text where a number is due, the field left out naming it, required or optional —, and no number that is not finite reaches the catalog or its snapshot; the other numbers and the dates are read as before', async () => {
  const intact = 'spec:\n  numbers: [1e3, 0x1F, -0, 3.3, -0.0, 1.5e-3, 0o17, +12, .5]\n  date: 2026-11-20';
  const root = opaqueRoot(
    {
      Opaque: opaqueSheet(
        'Opaque',
        'spec:\n  value: .inf\n  low: -.inf\n  high: +.inf\n  reference: { value: .nan }\n  cases: [.Inf, .INF, .NaN, .NAN, -.INF, { deep: [[-.Inf, 1]] }]\n  quoted: ".inf"\nextra:\n  <<: { merged: .nan }\n  own: 2',
      ),
      Intact: opaqueSheet('Intact', intact),
      Labelled: opaqueSheet('Labelled', 'spec: 1\nlabel: .inf'),
      Pages: 'name: Pages\nsection: tools\nstatus: draft\nposter: pic.png\npages: .inf\ncaseNumber: ZE-0042\nspec: 1\n',
      Readings: opaqueSheet('Readings', 'spec: 1\nreadings: [1, .nan]'),
    },
    { label: { type: 'text', optional: true }, readings: { type: 'list', items: { type: 'number' }, optional: true } },
  );
  const config = readConfig(root);
  const { products, problems } = await readRepoProducts(simulatorBackend(config.files.simulator, { org: config.org }), { config });
  const by = Object.fromEntries(products.map((p) => [p.slug, p]));
  assert.deepEqual(Object.keys(by).sort(), ['intact', 'labelled', 'opaque', 'pages', 'readings']);
  assert.ok(!('readings' in by.readings), 'an optional list holding .nan: left out, never published');
  assert.ok(!('pages' in by.pages), 'a required number written .inf: left out, never published');

  // Opaque: each the text written at its place, its case kept; a quoted one the same text.
  assert.deepEqual(
    [by.opaque.spec, by.opaque.extra],
    [
      { value: '.inf', low: '-.inf', high: '+.inf', reference: { value: '.nan' }, cases: ['.Inf', '.INF', '.NaN', '.NAN', '-.INF', { deep: [['-.Inf', 1]] }], quoted: '.inf' },
      { merged: '.nan', own: 2 },
    ],
    'an opaque value: the texts as written, at any depth, a merge key\'s included',
  );
  // Text: the text written.
  assert.equal(by.labelled.label, '.inf', 'a text field written .inf: that text');
  // Number: a text, refused as any text, the field named.
  assert.deepEqual(
    Object.fromEntries(kindByRepo(problems, 'product-skipped', 'sheet-field-left-out').map((s) => [s.repo, s.problems])),
    {
      Pages: ['repository Pages (Assets/card.yml): field `pages`: ".inf" is not a number — the field `pages` is left out, the product is published without it'],
      Readings: ['repository Readings (Assets/card.yml): field `readings[1]`: ".nan" is not a number — the field `readings` is left out, the product is published without it'],
    },
    'a number field written .inf or .nan, required or optional: left out — each naming the field',
  );
  assert.deepEqual(problems.filter((p) => !['Pages', 'Readings'].includes(p.repo)), [], 'no problem for the texts an opaque or a text field passes on');
  assert.deepEqual(problems.map((p) => [p.kind, p.repo, p.field]), [['sheet-field-left-out', 'Pages', 'pages'], ['sheet-field-left-out', 'Readings', 'readings']]);

  // The rest as before: the numbers as YAML's core schema reads them (-0 an integer zero, -0.0 a
  // negative zero), the date its text (test 8).
  assert.deepStrictEqual(by.intact.spec, { numbers: [1000, 31, 0, 3.3, -0, 0.0015, 15, 12, 0.5], date: '2026-11-20' });
  assert.deepStrictEqual(by.intact.spec.numbers, yaml.load(intact, { schema: yaml.CORE_SCHEMA }).spec.numbers, 'the numbers: as the core schema of YAML reads them');

  // Nothing that is not finite in the catalog read, in the snapshot of the build, in the one read back.
  const { snapshot } = await readAndSnapshot({ root, env: SIMULATOR });
  const built = await loadBuiltCatalog({ root });
  assert.deepEqual(nonFinite(products), [], 'the catalog read');
  assert.deepEqual(nonFinite(snapshot.products), [], 'the snapshot of the build');
  assert.deepEqual(nonFinite(built.products), [], 'the snapshot read back (remote.json)');
  assert.deepEqual(built.products.map((p) => p.slug).sort(), ['intact', 'labelled', 'opaque', 'pages', 'readings'], 'every product read is in the snapshot');
  // The same values read and in the snapshot read back: JSON's (a negative zero is 0 there, as before).
  for (const product of products) {
    const { posterBytes, artifactFiles, manualFiles, ...read } = product;
    assert.deepEqual(built.products.find((p) => p.slug === product.slug), JSON.parse(JSON.stringify(read)), `${product.slug}: the same product read and in the snapshot`);
  }
  assert.deepEqual(built.products.find((p) => p.slug === 'opaque').spec, by.opaque.spec, 'the texts, the same in the snapshot');
  rmSync(root, { recursive: true, force: true });
});
