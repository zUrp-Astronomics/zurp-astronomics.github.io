// The read of the catalog: its source is named, never defaulted; a member is a repository holding
// the organisation's sheet; a sheet with nothing to publish skips its product, the rest is published
// and said — a field unknown or deduced ignored, a field ill-formed left out, a field the
// organisation expects missing, a section or a status out of the vocabulary published as written, a
// product without a poster published without one —, each problem naming the
// repository, the sheet and the field; the licence GitHub detects and the files of the root the
// configuration declares are delivered as read; a failed request to GitHub fails the build.
//
// On Acme-Tools' configuration (the data set, support.mjs): a case its simulator does not hold is
// built in a temporary simulator (makeSim).
//
// Run with `node --test zurp-o-matic/test/*.test.mjs` from the site's root (support.mjs).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { z } from 'astro/zod';

import { SOURCE_VAR, catalogSource, githubBackend, simulatorBackend } from '../catalog/source.mjs';
import { readRepoProducts } from '../catalog/read.mjs';
import { SNAPSHOT_DIR, SNAPSHOT_FILE, readAndSnapshot, readSnapshot } from '../catalog/loader.mjs';
import { collectionSchema } from '../catalog/schema.mjs';
import { readConfig } from '../config.mjs';
import { assembleCatalog, catalogSections } from '../catalog/assemble.mjs';
import { loadBuiltCatalog } from '../catalog/built.mjs';
import { STRICT_KINDS, failsStrict } from '../catalog/problems.mjs';
import { catalogReport } from '../catalog/report.mjs';
import { ACME_SHEET, PNG, acmeConfig, acmeRepo, acmeRoot, buildSim, kindByRepo, makeSim, place } from './support.mjs';

/** Acme-Tools' configuration: its organisation, folders and vocabulary. */
const config = acmeConfig();
const { org } = config;
const readSim = (dir) => readRepoProducts(simulatorBackend(dir, { org }), { config });

// 1 -------------------------------------------------------------------------------------------------
// What may be published is the publication gate's (publish.test.mjs): the source is read anywhere.
test('1. the build fails without a named catalog source; `simulator` is built on GitHub Actions too', async () => {
  assert.throws(() => catalogSource({}), (e) => /no source named/.test(e.message) && /in the environment of the site's build/.test(e.message) && !/npm run/.test(e.message));
  await assert.rejects(readAndSnapshot({ root: acmeRoot(), env: {} }), /no source named/);
  assert.throws(() => catalogSource({ [SOURCE_VAR]: 'offline' }), /unknown source/);
  const onActions = { [SOURCE_VAR]: 'simulator', GITHUB_SERVER_URL: 'https://github.com' };
  assert.equal(catalogSource(onActions), 'simulator');
  const { snapshot } = await readAndSnapshot({ root: acmeRoot(), env: onActions });
  assert.equal(snapshot.source, 'simulator');
  assert.ok(snapshot.products.length > 0, 'the simulator read on GitHub Actions');
  assert.equal(catalogSource({ [SOURCE_VAR]: 'github', GITHUB_SERVER_URL: 'https://github.com' }), 'github');
});

// 2 -------------------------------------------------------------------------------------------------
test('2. an invalid repository sheet skips that product, the others are read; an unreadable poster skips nothing: the product is published without it', async () => {
  const sim = makeSim({
    alpha: acmeRepo(ACME_SHEET.replace('name: Gizmo\n', '')),
    bravo: { ...acmeRepo(), 'hardware/poster.png': 'not an image' },
    charlie: acmeRepo(),
  });
  const { products, problems } = await readSim(sim);
  const skipped = kindByRepo(problems, 'product-skipped');
  assert.deepEqual(products.map((p) => [p.slug, p.posterPath]), [['bravo', null], ['charlie', 'hardware/poster.png']]);
  assert.deepEqual(skipped.map((s) => s.repo), ['alpha']);
  assert.match(skipped[0].problems.join('\n'), /repository alpha .*field `name`: missing/);
  assert.deepEqual(kindByRepo(problems, 'poster-left-out').map((s) => s.repo), ['bravo']);
});

// 3 -------------------------------------------------------------------------------------------------
test('3. a repository without the organisation\'s sheet is not in the catalog, without an error', async () => {
  const sim = makeSim({ '.github': { 'profile/README.md': '# org\n' }, docs: { 'README.md': '# docs\n', 'hardware/notes.txt': 'x' }, charlie: acmeRepo() });
  const { products, problems } = await readSim(sim);
  const skipped = kindByRepo(problems, 'product-skipped');
  assert.deepEqual(products.map((p) => p.slug), ['charlie']);
  assert.deepEqual(skipped, []);
});

// 4 -------------------------------------------------------------------------------------------------
test('4. the status is the sheet’s, the version is the tag of the latest release; a status out of the vocabulary is published as written, said; a status that is not a text skips the product', async () => {
  const sheet = (status) => ACME_SHEET.replace('status: draft', `status: ${status}`);
  const rel = (tag, at, more = {}) => ({ tag_name: tag, published_at: at, draft: false, prerelease: false, ...more });
  const sim = makeSim(
    { alpha: acmeRepo(sheet('done')), bravo: acmeRepo(sheet('draft')), charlie: acmeRepo(sheet('future')), delta: acmeRepo(sheet('beta')), echo: acmeRepo(sheet('[beta]')) },
    {
      releases: {
        bravo: [rel('v1.0', '2026-09-01T00:00:00Z'), rel('v2.0-rc1', '2026-10-01T00:00:00Z', { prerelease: true }), rel('v3', '2026-10-05T00:00:00Z', { draft: true })],
        delta: [rel('v1.0', '2026-09-01T00:00:00Z')],
      },
    },
  );
  const { products, problems } = await readSim(sim);
  const skipped = kindByRepo(problems, 'product-skipped');
  const by = Object.fromEntries(products.map((p) => [p.slug, p]));
  assert.deepEqual([by.alpha.status, by.alpha.release], ['done', null], 'done by its sheet, without any release');
  assert.deepEqual([by.bravo.status, by.bravo.release?.tag], ['draft', 'v2.0-rc1'], 'a release does not change the status');
  assert.equal(by.charlie.status, 'future');
  assert.deepEqual([by.delta.status, by.delta.release?.tag], ['beta', 'v1.0'], 'a status out of the vocabulary: as written, its release read');
  assert.deepEqual(kindByRepo(problems, 'sheet-off-vocabulary').map((s) => s.repo), ['delta']);
  assert.deepEqual(skipped.map((s) => s.repo), ['echo']);
  assert.match(skipped[0].problems.join('\n'), /field `status`: must be a non-empty text/);
});

// 5 -------------------------------------------------------------------------------------------------
test('5. the licence GitHub detects, as the backend lists it — a recognised spdx_id, NOASSERTION, none —, and the files of the root the configuration declares, as written or null: the engine interprets neither', async () => {
  const sim = makeSim(
    {
      alpha: acmeRepo(ACME_SHEET, { 'NOTICE.txt': '\n  Acme notice\n\nThe text of the notice.\n' }),
      bravo: acmeRepo(),
      charlie: acmeRepo(),
    },
    {
      licenses: {
        alpha: { key: 'gpl-3.0', name: 'GNU General Public License v3.0', spdx_id: 'GPL-3.0', url: null, node_id: 'n' },
        bravo: { key: 'other', name: 'Other', spdx_id: 'NOASSERTION', url: null, node_id: 'o' },
        charlie: null,
      },
    },
  );
  const read = (await readSim(sim)).products;
  // The engine delivers the file the configuration declares (`repoFiles`) as written, or null; a site reads it.
  assert.deepEqual(read.map((p) => [p.slug, p.repoFiles]), [
    ['alpha', { 'NOTICE.txt': '\n  Acme notice\n\nThe text of the notice.\n' }],
    ['bravo', { 'NOTICE.txt': null }],
    ['charlie', { 'NOTICE.txt': null }],
  ]);
  assert.deepEqual(read.map((p) => [p.slug, p.license]), [
    ['alpha', { spdx_id: 'GPL-3.0', name: 'GNU General Public License v3.0' }],
    ['bravo', { spdx_id: 'NOASSERTION', name: 'Other' }],
    ['charlie', null],
  ], 'what GitHub detects, kept as { spdx_id, name }; none is no error');
  assert.deepEqual(read.map((p) => Object.keys(p).filter((k) => /licen[cs]e/i.test(k))), [['license'], ['license'], ['license']], 'no licence of the engine but GitHub\'s: a site makes its own');
});

// 6 -------------------------------------------------------------------------------------------------
/** A fetch answering like api.github.com for `repos` and `files` ({ 'Repo/path': bytes }); 404 elsewhere; `fail` answers `status` to URLs holding `match`. */
function mockGitHub({ repos, files, fail }) {
  return async (url) => {
    if (fail && url.includes(fail.match)) return new Response('boom', { status: fail.status });
    const path = new URL(url).pathname;
    if (path === `/orgs/${org}/repos`) {
      return Response.json(repos.map((name) => ({ name, html_url: `https://github.com/${org}/${name}`, license: null })));
    }
    const m = path.match(new RegExp(`^/repos/${org}/([^/]+)/(contents/(.+)|releases)$`));
    if (m?.[2] === 'releases') return Response.json([]);
    const key = m && `${decodeURIComponent(m[1])}/${decodeURIComponent(m[3])}`;
    return key in files ? new Response(files[key]) : new Response('{"message":"Not Found"}', { status: 404 });
  };
}

test('6. GitHub: a failed request fails the build, except the 404 of a sheet, a poster or a file of the root — a poster absent publishes its product without one', async () => {
  const repos = ['Alpha', 'Bravo', 'Charlie'];
  const files = { 'Bravo/hardware/product.yml': ACME_SHEET, 'Charlie/hardware/product.yml': ACME_SHEET, 'Charlie/hardware/poster.png': PNG };
  const read = (fail) => readRepoProducts(githubBackend({ org, fetchImpl: mockGitHub({ repos, files, fail }) }), { config });
  // Alpha: no sheet (404); Bravo: no poster (404), published without one; Charlie: no NOTICE.txt (404).
  const { products, problems } = await read();
  assert.deepEqual(products.map((p) => [p.slug, p.repoFiles, p.posterPath]), [['bravo', { 'NOTICE.txt': null }, null], ['charlie', { 'NOTICE.txt': null }, 'hardware/poster.png']]);
  assert.deepEqual(kindByRepo(problems, 'product-skipped'), []);
  assert.deepEqual(kindByRepo(problems, 'poster-left-out').map((s) => s.repo), ['Bravo']);
  for (const fail of [
    { match: '/orgs/', status: 502 },
    { match: 'Charlie/contents/hardware/product.yml', status: 500 },
    { match: 'Charlie/contents/hardware/poster.png', status: 403 },
    { match: 'Charlie/contents/NOTICE.txt', status: 500 },
    { match: 'Charlie/releases', status: 502 },
  ]) {
    await assert.rejects(read(fail), new RegExp(`HTTP ${fail.status}`), fail.match);
  }
  const offline = async () => {
    throw new TypeError('fetch failed');
  };
  await assert.rejects(readRepoProducts(githubBackend({ org, fetchImpl: offline }), { config }), /fetch failed/);
});

// 7 -------------------------------------------------------------------------------------------------
test('7. a sheet with nothing to publish skips its product, each problem naming the repository, the sheet and the field: `name`, `section` or `status` missing or not a text, unreadable YAML, reserved slug; a field of the organisation ill-formed — required or not — is left out, one it expects missing is said, the product published; a typo is an unknown field and a deduced field is said as such — ignored, the product published; a typo of an expected field says both; a poster absent, refused or undecodable skips nothing (test 10)', async () => {
  const edit = (from, to) => {
    assert.ok(ACME_SHEET.includes(from), from);
    return ACME_SHEET.replace(from, to);
  };
  const sim = makeSim({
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
    quebec: acmeRepo(edit('tagline: A gizmo.', 'taglne: A gizmo.')),
    romeo: acmeRepo(edit("accent: '#123456'\n", '').replace('tagline: A gizmo.\n', '').replace('description:\n  - First paragraph.\n', '')),
    zulu: acmeRepo(`${ACME_SHEET}basedOn: '  The Gizmo of old.  '\n`),
  });
  const { products, problems: all } = await readSim(sim);
  const skipped = kindByRepo(all, 'product-skipped');
  assert.deepEqual(
    products.map((p) => [p.slug, p.basedOn]),
    [['bravo', undefined], ['charlie', undefined], ['delta', undefined], ['echo', undefined], ['foxtrot', undefined], ['golf', undefined], ['hotel', undefined], ['kilo', undefined], ['lima', undefined], ['mike', undefined], ['november', undefined], ['oscar', undefined], ['papa', undefined], ['quebec', undefined], ['romeo', undefined], ['zulu', 'The Gizmo of old.']],
    'the valid sheet read, its texts trimmed; a field unknown, deduced, ill-formed or missing published without it; a section or a status out of the vocabulary published; a poster absent, refused or undecodable published without it',
  );
  const problems = Object.fromEntries(skipped.map((s) => [s.repo, s.problems]));
  const at = (repo, ...list) => list.map((p) => `repository ${repo} (hardware/product.yml): ${p}`);
  assert.deepEqual(problems.alpha, at('alpha', 'field `name`: missing'));
  assert.equal(problems.india.length, 1);
  assert.match(problems.india[0], /^repository india \(hardware\/product\.yml\): not valid YAML — /);
  assert.deepEqual(problems.juliet, at('juliet', 'the sheet is not a YAML mapping of fields'));
  assert.deepEqual(problems.about, at('about', 'repository name: slug "about" cannot be a page of the site (lower-case letters, digits, - and _ only; not about)'));
  assert.deepEqual(Object.keys(problems).sort(), ['about', 'alpha', 'india', 'juliet'], 'only what leaves nothing to publish');

  // Published, and said: a typo, a deduced field (the engine's value kept), a field ill-formed, a field expected and missing, a value out of the vocabulary.
  const said = (kind) => Object.fromEntries(kindByRepo(all, kind).map((s) => [s.repo, s.problems]));
  assert.deepEqual(said('sheet-field-ignored'), {
    kilo: at('kilo', 'field `taglin`: unknown field — ignored, the product is published without it'),
    lima: at(
      'lima',
      "field `slug`: not allowed in the sheet (the slug is the repository name in lower case) — ignored, the engine's value is published",
      "field `release`: not allowed in the sheet (the release comes from the GitHub releases) — ignored, the engine's value is published",
    ),
    quebec: at('quebec', 'field `taglne`: unknown field — ignored, the product is published without it'),
  });
  const leftOut = (field, why) => `field \`${field}\`: ${why} — the field \`${field}\` is left out, the product is published without it`;
  assert.deepEqual(said('sheet-field-left-out'), {
    bravo: at('bravo', leftOut('tagline', 'must be a non-empty text')),
    charlie: at('charlie', leftOut('description', 'must be a list')),
    golf: at('golf', leftOut('poster', '"poster.gif" is not a PNG, JPEG, WebP or AVIF file')),
    mike: at('mike', leftOut('accent', '"#12345" is not a #rrggbb colour')),
    november: at('november', leftOut('basedOn', 'must be a non-empty text')),
    oscar: at('oscar', leftOut('poster', '"../poster.png" must be a path inside hardware/ (no leading /, no ..)')),
    papa: at('papa', leftOut('description', 'must hold at least one item')),
  });
  const expected = (field) => `field \`${field}\`: missing — expected by the organisation, the product is published without it`;
  assert.deepEqual(said('sheet-field-missing'), {
    quebec: at('quebec', expected('tagline')),
    romeo: at('romeo', expected('tagline'), expected('description'), expected('accent')),
  }, 'a field the organisation expects, not written: said, the product published; an optional one not written (basedOn) is said by nothing');
  assert.deepEqual(said('sheet-off-vocabulary'), {
    delta: at('delta', 'field `section`: "optics" is not a section of the vocabulary (expected one of: tools, lamps, future) — published as written'),
    echo: at('echo', 'field `status`: "beta" is not a status of the vocabulary (expected one of: draft, future, done) — published as written'),
  });
  const by = Object.fromEntries(products.map((p) => [p.slug, p]));
  assert.ok(!('taglin' in by.kilo) && !('basedOn' in by.november), 'never the field as written');
  assert.ok(!('tagline' in by.bravo) && !('description' in by.charlie) && !('accent' in by.mike) && !('description' in by.papa), 'a field of the organisation ill-formed: never published as written');
  assert.deepEqual(Object.keys(by.romeo).filter((k) => ['tagline', 'description', 'accent'].includes(k)), [], 'a field missing is absent from the product');
  assert.deepEqual([by.delta.section, by.echo.status], ['optics', 'beta'], 'a value out of the vocabulary: published as written, never rewritten');
  assert.deepEqual([by.lima.slug, by.lima.release], ['lima', null], "a deduced field: the engine's value, never the sheet's");
  assert.deepEqual(all.filter((p) => p.kind.startsWith('sheet-')).map(place), [
    ['sheet-field-left-out', 'partial', 'bravo', null, 'hardware/product.yml', 'tagline'],
    ['sheet-field-left-out', 'partial', 'charlie', null, 'hardware/product.yml', 'description'],
    ['sheet-off-vocabulary', 'notice', 'delta', null, 'hardware/product.yml', 'section'],
    ['sheet-off-vocabulary', 'notice', 'echo', null, 'hardware/product.yml', 'status'],
    ['sheet-field-left-out', 'partial', 'golf', null, 'hardware/product.yml', 'poster'],
    ['sheet-field-ignored', 'notice', 'kilo', null, 'hardware/product.yml', 'taglin'],
    ['sheet-field-ignored', 'notice', 'lima', null, 'hardware/product.yml', 'slug'],
    ['sheet-field-ignored', 'notice', 'lima', null, 'hardware/product.yml', 'release'],
    ['sheet-field-left-out', 'partial', 'mike', null, 'hardware/product.yml', 'accent'],
    ['sheet-field-left-out', 'partial', 'november', null, 'hardware/product.yml', 'basedOn'],
    ['sheet-field-left-out', 'partial', 'oscar', null, 'hardware/product.yml', 'poster'],
    ['sheet-field-left-out', 'partial', 'papa', null, 'hardware/product.yml', 'description'],
    ['sheet-field-ignored', 'notice', 'quebec', null, 'hardware/product.yml', 'taglne'],
    ['sheet-field-missing', 'partial', 'quebec', null, 'hardware/product.yml', 'tagline'],
    ['sheet-field-missing', 'partial', 'romeo', null, 'hardware/product.yml', 'tagline'],
    ['sheet-field-missing', 'partial', 'romeo', null, 'hardware/product.yml', 'description'],
    ['sheet-field-missing', 'partial', 'romeo', null, 'hardware/product.yml', 'accent'],
  ], 'each naming the repository, the sheet and the field');
  assert.deepEqual(kindByRepo(all, 'poster-left-out').map((s) => s.repo), ['foxtrot', 'hotel'], 'a poster absent or undecodable: published without it (test 10)');
  // A product skipped is said by its skip alone: a typo beside a missing name is no notice of a product published.
  const both = await readSim(makeSim({ alpha: acmeRepo(`${edit('name: Gizmo\n', '')}taglin: A typo.\n`) }));
  assert.deepEqual(both.products, []);
  assert.deepEqual(both.problems.map((p) => [p.kind, p.field]), [['product-skipped', 'name']]);
});

// 8 -------------------------------------------------------------------------------------------------
test('8. an optional field ill-formed — of the wrong type, an empty text, out of its pattern, a number that is none, an empty list, an URL or docs not https:// — is left out of the product, which is published, said by a notice; the strict mode fails on it', async () => {
  // Acme-Tools with optional fields of each type.
  const root = acmeRoot((c) => {
    c.sheetFields.serial = { type: 'text', pattern: '^SN-[0-9]+$', means: 'a serial number SN-n', optional: true };
    c.sheetFields.weight = { type: 'number', optional: true };
    c.sheetFields.tags = { type: 'list', items: { type: 'text' }, optional: true };
  });
  const config = readConfig(root);
  const cases = {
    'basedon-type': ['basedOn: [a, b]', 'basedOn', 'field `basedOn`: must be a non-empty text'],
    'basedon-empty': ["basedOn: '   '", 'basedOn', 'field `basedOn`: must be a non-empty text'],
    'serial-pattern': ['serial: SN-x', 'serial', 'field `serial`: "SN-x" is not a serial number SN-n'],
    'weight-text': ["weight: '12'", 'weight', 'field `weight`: "12" is not a number'],
    'tags-empty': ['tags: []', 'tags', 'field `tags`: must hold at least one item'],
    'tags-item': ["tags: [red, '']", 'tags', 'field `tags[1]`: must be a non-empty text'],
    'url-http': ['url: http://gizmo.example.org', 'url', 'field `url`: "http://gizmo.example.org" is not an https:// URL'],
    'docs-text': ['docs: the wiki', 'docs', 'field `docs`: "the wiki" is not an https:// URL'],
    'kinds-text': ['kinds: hardware', 'kinds', 'field `kinds`: must be a list of natures ([] for none)'],
    'custom-empty': ["custom: ''", 'custom', 'field `custom`: must be a non-empty text (the label of the nature custom)'],
  };
  const sim = makeSim(Object.fromEntries(Object.entries(cases).map(([repo, [line]]) => [repo, acmeRepo(`${ACME_SHEET}${line}\n`)])));
  const { products, problems } = await readRepoProducts(simulatorBackend(sim, { org: config.org }), { config });
  assert.deepEqual(products.map((p) => p.slug).sort(), Object.keys(cases).sort(), 'every product published');
  assert.deepEqual(kindByRepo(problems, 'product-skipped'), []);
  for (const [repo, [, field, why]] of Object.entries(cases)) {
    const product = products.find((p) => p.slug === repo);
    assert.ok(!(field in product), `${repo}: the product never carries the value ill-formed`);
    assert.deepEqual(
      problems.filter((p) => p.repo === repo && p.kind.startsWith('sheet-')).map((p) => [...place(p), p.message]),
      [['sheet-field-left-out', 'partial', repo, null, 'hardware/product.yml', field, `repository ${repo} (hardware/product.yml): ${why} — the field \`${field}\` is left out, the product is published without it`]],
      repo,
    );
  }
  // Well-formed, each is published as written.
  const fine = await readRepoProducts(simulatorBackend(makeSim({ fine: acmeRepo(`${ACME_SHEET}serial: SN-12\nweight: 3.5\ntags: [red]\nurl: https://gizmo.example.org\n`) }), { org: config.org }), { config });
  assert.deepEqual(fine.problems.filter((p) => p.kind.startsWith('sheet-')), []);
  assert.deepEqual([fine.products[0].serial, fine.products[0].weight, fine.products[0].tags, fine.products[0].url], ['SN-12', 3.5, ['red'], 'https://gizmo.example.org']);

  // Left out of the publication: what the strict mode fails on, as any part left out.
  assert.ok(STRICT_KINDS.includes('sheet-field-left-out') && failsStrict({ kind: 'sheet-field-left-out' }));
  assert.ok(!failsStrict({ kind: 'sheet-field-ignored' }), 'nothing of the schema left out: reported only');
  const strict = { ...config, strict: true };
  await assert.rejects(buildSim(makeSim({ november: acmeRepo(`${ACME_SHEET}basedOn: ''\n`) }), strict), /the build fails, nothing is published —\n {2}\[partial\] repository november \(hardware\/product\.yml\): field `basedOn`: must be a non-empty text/);
  const { snapshot } = await buildSim(makeSim({ kilo: acmeRepo(`${ACME_SHEET}taglin: A typo.\n`) }), strict);
  assert.deepEqual(snapshot.products.map((p) => p.slug), ['kilo'], 'a field ignored: strict or not, published');

  // The report: each kind its warning and its section, saying what the build did.
  const report = catalogReport({ read: 'simulator', products: [], problems });
  assert.ok(report.warnings.includes(`field of the sheet left out, ill-formed (product published without it) — repository weight-text (hardware/product.yml): field \`weight\`: "12" is not a number — the field \`weight\` is left out, the product is published without it`), report.warnings.join('\n'));
  assert.ok(report.markdown.includes('### Fields of a sheet left out, ill-formed (the product is published without them)\n'), report.markdown);
});

// 9 -------------------------------------------------------------------------------------------------
test('9. a section or a status written as a text out of the vocabulary: published as written, never rewritten, the notice naming the repository, the field, the value and the values expected; missing or not a text, skipped; the strict mode fails on it; the catalog orders a section out of the vocabulary after the others, by name', async () => {
  const edit = (from, to) => {
    assert.ok(ACME_SHEET.includes(from), from);
    return ACME_SHEET.replace(from, to);
  };
  const sheets = {
    optics: acmeRepo(edit('section: tools', 'section: optics')),
    beta: acmeRepo(edit('status: draft', 'status: beta')),
    both: acmeRepo(edit('section: tools', 'section: Optics').replace('status: draft', 'status: beta')),
    nosection: acmeRepo(edit('section: tools\n', '')),
    numbered: acmeRepo(edit('section: tools', 'section: 12')),
    listed: acmeRepo(edit('status: draft', 'status: [draft]')),
    blank: acmeRepo(edit('status: draft', "status: ''")),
    anchors: acmeRepo(edit('section: tools', 'section: anchors')),
    lamp: acmeRepo(edit('section: tools', 'section: lamps')),
  };
  const sim = makeSim(sheets);
  const read = await readSim(sim);
  const at = (repo, text) => `repository ${repo} (hardware/product.yml): ${text}`;
  const SECTION = (v) => `field \`section\`: ${JSON.stringify(v)} is not a section of the vocabulary (expected one of: tools, lamps, future) — published as written`;
  const STATUS = 'field `status`: "beta" is not a status of the vocabulary (expected one of: draft, future, done) — published as written';

  const by = Object.fromEntries(read.products.map((p) => [p.slug, p]));
  assert.deepEqual(Object.keys(by).sort(), ['anchors', 'beta', 'both', 'lamp', 'optics']);
  assert.deepEqual([by.optics.section, by.optics.status], ['optics', 'draft']);
  assert.deepEqual([by.beta.section, by.beta.status], ['tools', 'beta']);
  assert.deepEqual([by.both.section, by.both.status], ['Optics', 'beta']);
  assert.deepEqual(
    read.problems.filter((p) => p.kind === 'sheet-off-vocabulary').map((p) => [...place(p), p.message]),
    [
      ['sheet-off-vocabulary', 'notice', 'anchors', null, 'hardware/product.yml', 'section', at('anchors', SECTION('anchors'))],
      ['sheet-off-vocabulary', 'notice', 'beta', null, 'hardware/product.yml', 'status', at('beta', STATUS)],
      ['sheet-off-vocabulary', 'notice', 'both', null, 'hardware/product.yml', 'section', at('both', SECTION('Optics'))],
      ['sheet-off-vocabulary', 'notice', 'both', null, 'hardware/product.yml', 'status', at('both', STATUS)],
      ['sheet-off-vocabulary', 'notice', 'optics', null, 'hardware/product.yml', 'section', at('optics', SECTION('optics'))],
    ],
  );
  assert.deepEqual(kindByRepo(read.problems, 'product-skipped').map((s) => s.repo).sort(), ['blank', 'listed', 'nosection', 'numbered'], 'missing, or not a text: skipped');
  const skippedOf = (r, repo) => kindByRepo(r.problems, 'product-skipped').find((s) => s.repo === repo)?.problems;
  assert.deepEqual(skippedOf(read, 'nosection'), [at('nosection', 'field `section`: missing')]);
  assert.deepEqual(skippedOf(read, 'numbered'), [at('numbered', 'field `section`: must be a non-empty text')]);
  assert.deepEqual(skippedOf(read, 'listed'), [at('listed', 'field `status`: must be a non-empty text')]);
  assert.deepEqual(skippedOf(read, 'blank'), [at('blank', 'field `status`: must be a non-empty text')]);

  // The fallbacks are gone: a configuration that writes one is refused, naming the key (config.test.mjs 4).
  assert.throws(() => readConfig(acmeRoot((c) => (c.vocabulary.fallbackSection = 'lamps'))), /`vocabulary\.fallbackSection`: unknown key \(expected one of: sections, statuses, manualTabs\)/);
  assert.throws(() => readConfig(acmeRoot((c) => (c.vocabulary.fallbackStatus = 'future'))), /`vocabulary\.fallbackStatus`: unknown key \(expected one of: sections, statuses, manualTabs\)/);

  // The strict mode fails on it: the organisation's choice to turn the oversight into a failure.
  assert.ok(STRICT_KINDS.includes('sheet-off-vocabulary') && failsStrict({ kind: 'sheet-off-vocabulary' }));
  await assert.rejects(buildSim(makeSim({ optics: sheets.optics }), { ...config, strict: true }), /the build fails, nothing is published —\n {2}\[notice\] repository optics \(hardware\/product\.yml\): field `section`: "optics" is not a section/);

  // Built, the snapshot and the scripts after it carry the value as written; the sections of the
  // vocabulary keep their order, those out of it come after, by name (case aside first).
  const { snapshot, root } = await buildSim(sim);
  assert.deepEqual(snapshot.products.map((p) => [p.slug, p.section, p.status]).sort(), [['anchors', 'anchors', 'draft'], ['beta', 'tools', 'beta'], ['both', 'Optics', 'beta'], ['lamp', 'lamps', 'draft'], ['optics', 'optics', 'draft']]);
  const built = await loadBuiltCatalog({ root, config });
  assert.deepEqual(built.sections.map((s) => s.id), ['tools', 'lamps', 'future', 'anchors', 'Optics', 'optics']);
  assert.deepEqual(built.products.map((p) => p.slug), ['beta', 'lamp', 'anchors', 'both', 'optics']);
  assert.deepEqual(catalogSections([{ id: 'b', title: 'B' }, { id: 'a', title: 'A' }], [{ section: 'z' }, { section: 'a' }, { section: 'c' }, { section: 'z' }]), [{ id: 'b', title: 'B' }, { id: 'a', title: 'A' }, { id: 'c' }, { id: 'z' }], 'the given ones as given, in their order; each other once, by name');
  assert.deepEqual(assembleCatalog({ products: [{ slug: 'x', name: 'X', section: 'nowhere' }], sections: [{ id: 'tools' }] }).map((p) => p.slug), ['x'], 'no error for a section out of the given ones');
});

// 10 ------------------------------------------------------------------------------------------------
test('10. a product without a poster is published without one, said by a problem naming the case — none declared, a notice; its file absent, bytes that do not decode, an extension not admitted, a fault —, never a path to a missing file nor bytes delivered; a path out of the assets folder is never read, the field left out; the snapshot and the collection carry the absence; the strict mode fails on each fault, never on a poster not declared, and the report lists the two apart', async () => {
  const edit = (from, to) => {
    assert.ok(ACME_SHEET.includes(from), from);
    return ACME_SHEET.replace(from, to);
  };
  const reads = [];
  const members = {
    absent: { 'hardware/product.yml': edit('poster: poster.png\n', '') },
    gone: acmeRepo(edit('poster: poster.png', 'poster: gone.png')),
    garbled: { ...acmeRepo(), 'hardware/poster.png': 'not an image' },
    gif: acmeRepo(edit('poster: poster.png', 'poster: poster.gif'), { 'hardware/poster.gif': PNG }),
    parent: acmeRepo(edit('poster: poster.png', 'poster: ../poster.png')),
    rooted: acmeRepo(edit('poster: poster.png', 'poster: /etc/poster.png')),
    sound: acmeRepo(),
  };
  const sim = makeSim(members);
  const backend = simulatorBackend(sim, { org });
  const readFile = backend.readFile.bind(backend);
  backend.readFile = async (repo, path) => (reads.push(`${repo}/${path}`), readFile(repo, path));
  const { products, problems } = await readRepoProducts(backend, { config });
  const by = Object.fromEntries(products.map((p) => [p.slug, p]));
  assert.deepEqual(Object.keys(by).sort(), ['absent', 'garbled', 'gif', 'gone', 'parent', 'rooted', 'sound'], 'every product published');
  assert.deepEqual(kindByRepo(problems, 'product-skipped'), []);
  for (const slug of ['absent', 'garbled', 'gif', 'gone', 'parent', 'rooted']) {
    assert.deepEqual([by[slug].posterPath, by[slug].posterFile, by[slug].posterBytes], [null, null, null], `${slug}: an explicit absence, no path, no bytes`);
    assert.ok(!('poster' in by[slug]), `${slug}: the sheet's value never published`);
  }
  assert.deepEqual([by.sound.posterPath, by.sound.posterFile, Buffer.isBuffer(by.sound.posterBytes)], ['hardware/poster.png', 'sound.png', true], 'a poster read and decoded: its path and its file');

  // Each case said once, naming the repository, the sheet and the field.
  const at = (repo, text) => `repository ${repo} (hardware/product.yml): ${text}`;
  const said = problems.filter((p) => p.field === 'poster').map((p) => [...place(p), p.message]);
  const garbled = said.find((s) => s[2] === 'garbled');
  assert.match(garbled[6], /^repository garbled \(hardware\/product\.yml\): field `poster`: hardware\/poster\.png does not decode as an image \(.*\) — the product is published without a poster$/);
  assert.deepEqual(said.filter((s) => s[2] !== 'garbled'), [
    ['poster-undeclared', 'notice', 'absent', null, 'hardware/product.yml', 'poster', at('absent', 'field `poster`: none declared — the product is published without a poster')],
    ['sheet-field-left-out', 'partial', 'gif', null, 'hardware/product.yml', 'poster', at('gif', 'field `poster`: "poster.gif" is not a PNG, JPEG, WebP or AVIF file — the field `poster` is left out, the product is published without it')],
    ['poster-left-out', 'partial', 'gone', null, 'hardware/product.yml', 'poster', at('gone', 'field `poster`: hardware/gone.png does not exist in the repository — the product is published without a poster')],
    ['sheet-field-left-out', 'partial', 'parent', null, 'hardware/product.yml', 'poster', at('parent', 'field `poster`: "../poster.png" must be a path inside hardware/ (no leading /, no ..) — the field `poster` is left out, the product is published without it')],
    ['sheet-field-left-out', 'partial', 'rooted', null, 'hardware/product.yml', 'poster', at('rooted', 'field `poster`: "/etc/poster.png" must be a path inside hardware/ (no leading /, no ..) — the field `poster` is left out, the product is published without it')],
  ]);
  assert.equal(garbled[0], 'poster-left-out');
  assert.equal(said.length, 6, 'one problem per product without a poster, none for the sound one');
  // What protects stays: a path out of the assets folder, or of an extension not admitted, is never read.
  assert.deepEqual(reads.filter((r) => /^(parent|rooted)\/.*poster/.test(r) || r === 'gif/hardware/poster.gif'), [], 'never read');
  assert.ok(!reads.some((r) => r.includes('..') || r.includes('/etc/')), reads.join('\n'));
  assert.ok(reads.includes('sound/hardware/poster.png') && reads.includes('gone/hardware/gone.png'), 'a poster named well is read');

  // The snapshot: the absence, no file of a poster beside it; read back, and given to the collection as null.
  const { snapshot, root } = await buildSim(sim);
  const kept = Object.fromEntries(snapshot.products.map((p) => [p.slug, p]));
  assert.deepEqual([kept.absent.posterPath, kept.absent.posterFile], [null, null]);
  assert.deepEqual(readdirSync(join(root, SNAPSHOT_DIR, 'posters')), ['sound.png'], 'only the poster read and decoded is written');
  const back = readSnapshot(join(root, SNAPSHOT_FILE), config);
  assert.deepEqual(back.products.map((p) => [p.slug, p.posterPath]).sort(), [['absent', null], ['garbled', null], ['gif', null], ['gone', null], ['parent', null], ['rooted', null], ['sound', 'hardware/poster.png']]);
  const collection = collectionSchema(config, z.string());
  const { posterFile: _, ...entry } = kept.absent;
  assert.equal(collection.parse({ ...entry, poster: null }).poster, null, 'the collection takes a product without a poster');
  assert.throws(() => collection.parse({ ...entry }), 'its poster held null, never left out');

  // The strict mode fails on each fault alone, a poster declared that cannot be shown or ill-formed —
  // and never on a poster not declared: the product is published, the notice in the snapshot.
  const strict = { ...config, strict: true };
  for (const [repo, reason] of [
    ['gone', 'hardware/gone.png does not exist in the repository'],
    ['garbled', 'hardware/poster.png does not decode as an image'],
    ['gif', '"poster.gif" is not a PNG, JPEG, WebP or AVIF file'],
    ['parent', '"../poster.png" must be a path inside hardware/'],
  ]) {
    await assert.rejects(
      buildSim(makeSim({ [repo]: members[repo] }), strict),
      (e) => e.message.includes(`the build fails, nothing is published —\n  [partial] ${at(repo, `field \`poster\`: ${reason}`)}`),
      repo,
    );
  }
  const undeclared = await buildSim(makeSim({ absent: members.absent, sound: members.sound }), strict);
  assert.deepEqual(undeclared.snapshot.products.map((p) => [p.slug, p.posterPath, p.posterFile]), [['absent', null, null], ['sound', 'hardware/poster.png', 'sound.png']], 'published, the strict mode on');
  assert.deepEqual(undeclared.snapshot.problems.map((p) => [p.kind, p.severity, p.repo]), [['poster-undeclared', 'notice', 'absent']]);
  assert.deepEqual(readSnapshot(join(undeclared.root, SNAPSHOT_FILE), strict).problems, undeclared.snapshot.problems, 'the notice is read back');

  // The report lists the two apart, and counts a poster not declared among the notices, never among
  // the products published without one of their parts.
  const report = catalogReport({ read: 'simulator', products: [], problems });
  const none = at('absent', 'field `poster`: none declared — the product is published without a poster');
  const gone = at('gone', 'field `poster`: hardware/gone.png does not exist in the repository — the product is published without a poster');
  assert.ok(report.warnings.includes(`poster declared, left out (product published without one) — ${gone}`), report.warnings.join('\n'));
  assert.ok(report.warnings.includes(`no poster declared, optional (product published without one) — ${none}`), report.warnings.join('\n'));
  const listed = (title) => report.markdown.split(`### ${title}\n\n`)[1]?.split('\n\n')[0].split('\n');
  assert.deepEqual(listed('Products that declare no poster, optional (the product is published without one)'), [`- ${none}`]);
  assert.deepEqual(listed('Posters declared and left out, absent or undecodable (the product is published without one)'), [`- ${garbled[6]}`, `- ${gone}`]);
  const counted = catalogReport({ read: 'simulator', products: [], problems: undeclared.snapshot.problems });
  assert.ok(counted.lines.includes('problems: 0 unpublished (a product not published), 0 partial (a product published without one of its parts), 1 notice (nothing left out)'), counted.lines.join('\n'));
});

// 11 ------------------------------------------------------------------------------------------------
test('11. a section or a status that differs from the vocabulary by its case alone is of the vocabulary, whichever of the two has the capitals: no notice, the strict mode passes, the product carries the vocabulary\'s writing — one shelf per section —, its natures judged at the status published; an accent or a space makes another word, published as written, said', async () => {
  const repo = (section, status) => acmeRepo(ACME_SHEET.replace('section: tools', `section: ${JSON.stringify(section)}`).replace('status: draft', `status: ${JSON.stringify(status)}`));
  const offOf = (problems) => problems.filter((p) => p.kind === 'sheet-off-vocabulary').map((p) => [p.repo, p.field]);
  const withVocabulary = (sections, statuses, releasedStatus) => readConfig(acmeRoot((c) => (Object.assign(c.vocabulary, { sections, statuses }), (c.readmeKit = { releasedStatus }))));

  // The vocabulary in lower case, the sheets with capitals; then the vocabulary with capitals, the sheets without.
  for (const [own, sheets, expected] of [
    [withVocabulary(['tools', 'homologation'], ['draft', 'released'], 'released'), { alpha: repo('Homologation', 'Released'), bravo: repo('HOMOLOGATION', 'RELEASED'), charlie: repo('homologation', 'released') }, ['homologation', 'released']],
    [withVocabulary(['tools', "Bancs d'Essai"], ['draft', 'En Cours'], 'En Cours'), { alpha: repo("bancs d'essai", 'en cours'), bravo: repo("BANCS D'ESSAI", 'EN COURS'), charlie: repo("Bancs d'Essai", 'En Cours') }, ["Bancs d'Essai", 'En Cours']],
    [withVocabulary(['tools', 'Étagère'], ['draft', 'Prêt'], 'Prêt'), { alpha: repo('étagère', 'prêt'), bravo: repo('ÉTAGÈRE', 'PRÊT') }, ['Étagère', 'Prêt']],
  ]) {
    const { snapshot, root } = await buildSim(makeSim(sheets), { ...own, strict: true });
    assert.deepEqual(offOf(snapshot.problems), [], 'no notice');
    assert.deepEqual(snapshot.products.map((p) => [p.slug, p.section, p.status]), Object.keys(sheets).map((slug) => [slug, ...expected]), 'the writing of the vocabulary');
    const catalog = await loadBuiltCatalog({ root, config: own });
    assert.deepEqual(catalog.sections.map((s) => s.id), own.vocabulary.sections, 'no second shelf');
    assert.equal(catalog.products.length, Object.keys(sheets).length);
  }

  // The status published, in another case: a requirement not met is the gravest finding, as in the case of the list.
  const strictest = withVocabulary(['tools'], ['draft', 'released'], 'released');
  const web = (status) => ({ ...repo('tools', status), 'hardware/product.yml': `${repo('tools', status)['hardware/product.yml']}kinds: [web]\n` });
  const { problems } = await readRepoProducts(simulatorBackend(makeSim({ alpha: web('released'), bravo: web('Released'), charlie: web('Draft') }), { org }), { config: strictest });
  assert.deepEqual(problems.map((p) => [p.repo, p.kind]), [['alpha', 'nature-unmet-blocking'], ['bravo', 'nature-unmet-blocking'], ['charlie', 'nature-unmet']]);

  // The case, and nothing else: an accent, a space more or a hyphen is another word.
  const own = withVocabulary(['tools', "Bancs d'essai", 'Étagère'], ['draft', 'En cours'], 'draft');
  const others = makeSim({ alpha: repo('Etagere', 'En  cours'), bravo: repo("Bancs-d'essai", 'encours') });
  const read = await readRepoProducts(simulatorBackend(others, { org }), { config: own });
  assert.deepEqual(read.products.map((p) => [p.section, p.status]), [['Etagere', 'En  cours'], ["Bancs-d'essai", 'encours']], 'as written');
  assert.deepEqual(offOf(read.problems), [['alpha', 'section'], ['alpha', 'status'], ['bravo', 'section'], ['bravo', 'status']]);
});

// 12 ------------------------------------------------------------------------------------------------
test('12. the image of a README header, `readmeImage`: read and decoded, its path in the repository beside the poster\'s, no file given to the site; ill-formed, absent or undecodable, the product published without it, one problem naming the field and the file, the strict mode failing on it; not written, nothing said', async () => {
  const withImage = (value, extra = {}) => acmeRepo(`${ACME_SHEET}readmeImage: ${value}\n`, extra);
  const reads = [];
  const sim = makeSim({
    garbled: withImage('shot.png', { 'hardware/shot.png': 'not an image' }),
    gif: withImage('shot.gif', { 'hardware/shot.gif': PNG }),
    gone: withImage('gone.png'),
    parent: withImage('../shot.png', { 'shot.png': PNG }),
    plain: acmeRepo(),
    posterless: { 'hardware/product.yml': `${ACME_SHEET.replace('poster: poster.png\n', '')}readmeImage: gone.png\n` },
    sound: withImage('shots/ui.png', { 'hardware/shots/ui.png': PNG }),
    text: withImage('[shot.png]'),
  });
  const backend = simulatorBackend(sim, { org });
  const readFile = backend.readFile.bind(backend);
  backend.readFile = async (repo, path) => (reads.push(`${repo}/${path}`), readFile(repo, path));
  const { products, problems } = await readRepoProducts(backend, { config });
  assert.deepEqual(products.map((p) => [p.slug, p.posterPath, p.readmeImagePath]), [
    ['garbled', 'hardware/poster.png', null],
    ['gif', 'hardware/poster.png', null],
    ['gone', 'hardware/poster.png', null],
    ['parent', 'hardware/poster.png', null],
    ['plain', 'hardware/poster.png', null],
    ['posterless', null, null],
    ['sound', 'hardware/poster.png', 'hardware/shots/ui.png'],
    ['text', 'hardware/poster.png', null],
  ], 'every product published, its poster its poster');
  for (const p of products) assert.ok(!('readmeImage' in p), `${p.slug}: the sheet's value never published`);
  assert.ok(!reads.some((r) => r.includes('..') || r === 'parent/shot.png' || r.endsWith('.gif')), 'ill-formed: never read');

  // Each fault once, naming the field and the file; nothing of a sheet without the field, nor of a sound one.
  const at = (repo, text) => `repository ${repo} (hardware/product.yml): field \`readmeImage\`: ${text}`;
  const leftOut = 'the field `readmeImage` is left out, the product is published without it';
  const said = problems.filter((p) => p.message.includes('readmeImage') || p.field === 'readmeImage').map((p) => [p.kind, p.severity, p.repo, p.file, p.field, p.message.replace(/as an image \(.*\)/, 'as an image (…)')]);
  const image = (repo, text) => ['readme-image-left-out', 'partial', repo, 'hardware/product.yml', 'readmeImage', at(repo, text)];
  const field = (repo, text) => ['sheet-field-left-out', 'partial', repo, 'hardware/product.yml', 'readmeImage', at(repo, `${text} — ${leftOut}`)];
  assert.deepEqual(said, [
    image('garbled', 'hardware/shot.png does not decode as an image (…) — the product is published without it, the header of its README shows the poster'),
    field('gif', '"shot.gif" is not a PNG, JPEG, WebP or AVIF file'),
    image('gone', 'hardware/gone.png does not exist in the repository — the product is published without it, the header of its README shows the poster'),
    field('parent', '"../shot.png" must be a path inside hardware/ (no leading /, no ..)'),
    image('posterless', 'hardware/gone.png does not exist in the repository — the product is published without it, the header of its README shows no image'),
    field('text', 'must name a file of hardware/'),
  ]);
  assert.deepEqual(problems.filter((p) => p.repo === 'plain' || p.repo === 'sound'), []);

  // The snapshot read back, the collection: its path, no local file of it.
  const { root } = await buildSim(sim);
  const back = readSnapshot(join(root, SNAPSHOT_FILE), config);
  const sound = back.products.find((p) => p.slug === 'sound');
  assert.equal(sound.readmeImagePath, 'hardware/shots/ui.png');
  assert.ok(!readdirSync(join(root, SNAPSHOT_DIR), { recursive: true }).some((f) => f.endsWith('ui.png')));
  const { posterFile: _, ...entry } = sound;
  assert.equal(collectionSchema(config, z.string()).parse({ ...entry, poster: 'p' }).readmeImagePath, 'hardware/shots/ui.png');

  // The strict mode fails on each fault, as on a poster's; the report says it under a label of its own.
  for (const [name, files] of Object.entries({
    garbled: withImage('shot.png', { 'hardware/shot.png': 'not an image' }),
    gif: withImage('shot.gif', { 'hardware/shot.gif': PNG }),
    gone: withImage('gone.png'),
    parent: withImage('../shot.png'),
  })) {
    await assert.rejects(buildSim(makeSim({ [name]: files }), { ...config, strict: true }), new RegExp(`the build fails, nothing is published —\\n {2}\\[partial\\] repository ${name} \\(hardware/product\\.yml\\): field \`readmeImage\`: `), name);
  }
  await buildSim(makeSim({ sound: withImage('ui.png', { 'hardware/ui.png': PNG }), plain: acmeRepo() }), { ...config, strict: true });
  const report = catalogReport({ read: 'simulator', products: [], problems });
  assert.ok(report.warnings.includes(`image of the README header left out (product published without it) — ${said[2][5]}`), report.warnings.join('\n'));
  assert.ok(report.markdown.includes('### Images of a README header left out (the product is published without them)\n'), report.markdown);
});
