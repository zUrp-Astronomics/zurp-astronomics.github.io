// The read of the catalog: its source is named, never defaulted; a member is a repository holding
// the organisation's sheet; a sheet with nothing to publish skips its product, the rest is published
// and said — a field unknown or deduced ignored, an optional field ill-formed left out, a section or
// a status out of the vocabulary under the organisation's fallback, a product without a poster
// published without one —, each problem naming the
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
test('4. the status is the sheet’s, the version is the tag of the latest release; an unknown status skips the product', async () => {
  const sheet = (status) => ACME_SHEET.replace('status: draft', `status: ${status}`);
  const rel = (tag, at, more = {}) => ({ tag_name: tag, published_at: at, draft: false, prerelease: false, ...more });
  const sim = makeSim(
    { alpha: acmeRepo(sheet('done')), bravo: acmeRepo(sheet('draft')), charlie: acmeRepo(sheet('future')), delta: acmeRepo(sheet('beta')) },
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
  assert.deepEqual(skipped.map((s) => s.repo), ['delta']);
  assert.match(skipped[0].problems.join('\n'), /field `status`: "beta" is not one of/);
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
test('7. a sheet with nothing to publish skips its product, each problem naming the repository, the sheet and the field: a required field missing or of the wrong type, out of the vocabulary without a fallback, unreadable YAML, reserved slug; a typo is an unknown field and a deduced field is said as such — ignored, the product published; a poster absent, refused or undecodable skips nothing (test 10)', async () => {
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
    zulu: acmeRepo(`${ACME_SHEET}basedOn: '  The Gizmo of old.  '\n`),
  });
  const { products, problems: all } = await readSim(sim);
  const skipped = kindByRepo(all, 'product-skipped');
  assert.deepEqual(
    products.map((p) => [p.slug, p.basedOn]),
    [['foxtrot', undefined], ['golf', undefined], ['hotel', undefined], ['kilo', undefined], ['lima', undefined], ['november', undefined], ['oscar', undefined], ['zulu', 'The Gizmo of old.']],
    'the valid sheet read, its texts trimmed; a field unknown, deduced or optional and ill-formed published without it; a poster absent, refused or undecodable published without it',
  );
  const problems = Object.fromEntries(skipped.map((s) => [s.repo, s.problems]));
  const at = (repo, ...list) => list.map((p) => `repository ${repo} (hardware/product.yml): ${p}`);
  assert.deepEqual(problems.alpha, at('alpha', 'field `name`: missing'));
  assert.deepEqual(problems.bravo, at('bravo', 'field `tagline`: must be a non-empty text'));
  assert.deepEqual(problems.charlie, at('charlie', 'field `description`: must be a list'));
  assert.deepEqual(problems.delta, at('delta', 'field `section`: unknown section "optics" (expected one of: tools, lamps, future)'));
  assert.deepEqual(problems.echo, at('echo', 'field `status`: "beta" is not one of: draft, future, done'));
  assert.equal(problems.india.length, 1);
  assert.match(problems.india[0], /^repository india \(hardware\/product\.yml\): not valid YAML — /);
  assert.deepEqual(problems.juliet, at('juliet', 'the sheet is not a YAML mapping of fields'));
  assert.deepEqual(problems.about, at('about', 'repository name: slug "about" cannot be a page of the site (lower-case letters, digits, - and _ only; not about)'));
  assert.deepEqual(problems.mike, at('mike', 'field `accent`: "#12345" is not a #rrggbb colour'), 'a required field out of its pattern');
  assert.deepEqual(problems.papa, at('papa', 'field `description`: must hold at least one item'));
  assert.deepEqual(Object.keys(problems).sort(), ['about', 'alpha', 'bravo', 'charlie', 'delta', 'echo', 'india', 'juliet', 'mike', 'papa']);

  // Published, and said: a typo, a deduced field (the engine's value kept), an optional field ill-formed.
  const said = (kind) => Object.fromEntries(kindByRepo(all, kind).map((s) => [s.repo, s.problems]));
  assert.deepEqual(said('sheet-field-ignored'), {
    kilo: at('kilo', 'field `taglin`: unknown field — ignored, the product is published without it'),
    lima: at(
      'lima',
      "field `slug`: not allowed in the sheet (the slug is the repository name in lower case) — ignored, the engine's value is published",
      "field `release`: not allowed in the sheet (the release comes from the GitHub releases) — ignored, the engine's value is published",
    ),
  });
  assert.deepEqual(said('sheet-field-left-out'), {
    golf: at('golf', 'field `poster`: "poster.gif" is not a PNG, JPEG, WebP or AVIF file — the field `poster` is left out, the product is published without it'),
    november: at('november', 'field `basedOn`: must be a non-empty text — the field `basedOn` is left out, the product is published without it'),
    oscar: at('oscar', 'field `poster`: "../poster.png" must be a path inside hardware/ (no leading /, no ..) — the field `poster` is left out, the product is published without it'),
  });
  const by = Object.fromEntries(products.map((p) => [p.slug, p]));
  assert.ok(!('taglin' in by.kilo) && !('basedOn' in by.november), 'never the field as written');
  assert.deepEqual([by.lima.slug, by.lima.release], ['lima', null], "a deduced field: the engine's value, never the sheet's");
  assert.deepEqual(all.filter((p) => p.kind.startsWith('sheet-')).map(place), [
    ['sheet-field-left-out', 'partial', 'golf', null, 'hardware/product.yml', 'poster'],
    ['sheet-field-ignored', 'notice', 'kilo', null, 'hardware/product.yml', 'taglin'],
    ['sheet-field-ignored', 'notice', 'lima', null, 'hardware/product.yml', 'slug'],
    ['sheet-field-ignored', 'notice', 'lima', null, 'hardware/product.yml', 'release'],
    ['sheet-field-left-out', 'partial', 'november', null, 'hardware/product.yml', 'basedOn'],
    ['sheet-field-left-out', 'partial', 'oscar', null, 'hardware/product.yml', 'poster'],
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
  assert.ok(!failsStrict({ kind: 'sheet-field-ignored' }) && !failsStrict({ kind: 'sheet-fallback' }), 'nothing of the schema left out: reported only');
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
test('9. a section or a status written as a text out of the vocabulary: published under the fallback the organisation declares, the notice saying the value written and the value taken — without a fallback, skipped; missing or not a text, skipped either way', async () => {
  const edit = (from, to) => {
    assert.ok(ACME_SHEET.includes(from), from);
    return ACME_SHEET.replace(from, to);
  };
  const sheets = {
    optics: acmeRepo(edit('section: tools', 'section: optics')),
    beta: acmeRepo(edit('status: draft', 'status: beta')),
    both: acmeRepo(edit('section: tools', 'section: optics').replace('status: draft', 'status: beta')),
    nosection: acmeRepo(edit('section: tools\n', '')),
    numbered: acmeRepo(edit('section: tools', 'section: 12')),
    listed: acmeRepo(edit('status: draft', 'status: [draft]')),
    blank: acmeRepo(edit('status: draft', "status: ''")),
  };
  const sim = makeSim(sheets);
  const read = async (fallback) => {
    const config = readConfig(acmeRoot((c) => Object.assign(c.vocabulary, fallback)));
    return readRepoProducts(simulatorBackend(sim, { org: config.org }), { config });
  };
  const at = (repo, text) => `repository ${repo} (hardware/product.yml): ${text}`;
  const SECTION = 'field `section`: unknown section "optics" (expected one of: tools, lamps, future)';
  const STATUS = 'field `status`: "beta" is not one of: draft, future, done';

  // Both declared.
  const declared = await read({ fallbackSection: 'lamps', fallbackStatus: 'future' });
  const by = Object.fromEntries(declared.products.map((p) => [p.slug, p]));
  assert.deepEqual(Object.keys(by).sort(), ['beta', 'both', 'optics']);
  assert.deepEqual([by.optics.section, by.optics.status], ['lamps', 'draft']);
  assert.deepEqual([by.beta.section, by.beta.status], ['tools', 'future']);
  assert.deepEqual([by.both.section, by.both.status], ['lamps', 'future']);
  assert.deepEqual(
    declared.problems.filter((p) => p.kind === 'sheet-fallback').map((p) => [...place(p), p.message]),
    [
      ['sheet-fallback', 'notice', 'beta', null, 'hardware/product.yml', 'status', at('beta', `${STATUS} — published at the fallback status \`future\``)],
      ['sheet-fallback', 'notice', 'both', null, 'hardware/product.yml', 'section', at('both', `${SECTION} — published in the fallback section \`lamps\``)],
      ['sheet-fallback', 'notice', 'both', null, 'hardware/product.yml', 'status', at('both', `${STATUS} — published at the fallback status \`future\``)],
      ['sheet-fallback', 'notice', 'optics', null, 'hardware/product.yml', 'section', at('optics', `${SECTION} — published in the fallback section \`lamps\``)],
    ],
  );
  assert.deepEqual(kindByRepo(declared.problems, 'product-skipped').map((s) => s.repo).sort(), ['blank', 'listed', 'nosection', 'numbered'], 'missing, or not a text: skipped all the same');
  const skippedOf = (r, repo) => kindByRepo(r.problems, 'product-skipped').find((s) => s.repo === repo)?.problems;
  assert.deepEqual(skippedOf(declared, 'nosection'), [at('nosection', 'field `section`: missing')]);
  assert.deepEqual(skippedOf(declared, 'numbered'), [at('numbered', 'field `section`: unknown section 12 (expected one of: tools, lamps, future)')]);

  // Neither declared: skipped, as before.
  const none = await read({});
  assert.deepEqual(none.products.map((p) => p.slug), []);
  assert.deepEqual(skippedOf(none, 'optics'), [at('optics', SECTION)]);
  assert.deepEqual(skippedOf(none, 'beta'), [at('beta', STATUS)]);
  assert.deepEqual(none.problems.filter((p) => p.kind === 'sheet-fallback'), []);

  // One of them: the other keeps the skip.
  const sectionOnly = await read({ fallbackSection: 'lamps' });
  assert.deepEqual(sectionOnly.products.map((p) => p.slug), ['optics']);
  assert.deepEqual(skippedOf(sectionOnly, 'beta'), [at('beta', STATUS)]);
  assert.deepEqual(skippedOf(sectionOnly, 'both'), [at('both', STATUS)], 'its section would be taken, its status is not: skipped');
});

// 10 ------------------------------------------------------------------------------------------------
test('10. a product without a poster is published without one, said by a notice naming the case — none declared, its file absent, bytes that do not decode, an extension not admitted —, never a path to a missing file nor bytes delivered; a path out of the assets folder is never read, the field left out; the snapshot and the collection carry the absence, the strict mode fails on it', async () => {
  const edit = (from, to) => {
    assert.ok(ACME_SHEET.includes(from), from);
    return ACME_SHEET.replace(from, to);
  };
  const reads = [];
  const sim = makeSim({
    absent: { 'hardware/product.yml': edit('poster: poster.png\n', '') },
    gone: acmeRepo(edit('poster: poster.png', 'poster: gone.png')),
    garbled: { ...acmeRepo(), 'hardware/poster.png': 'not an image' },
    gif: acmeRepo(edit('poster: poster.png', 'poster: poster.gif'), { 'hardware/poster.gif': PNG }),
    parent: acmeRepo(edit('poster: poster.png', 'poster: ../poster.png')),
    rooted: acmeRepo(edit('poster: poster.png', 'poster: /etc/poster.png')),
    sound: acmeRepo(),
  });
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
    ['poster-left-out', 'partial', 'absent', null, 'hardware/product.yml', 'poster', at('absent', 'field `poster`: none declared — the product is published without a poster')],
    ['sheet-field-left-out', 'partial', 'gif', null, 'hardware/product.yml', 'poster', at('gif', 'field `poster`: "poster.gif" is not a PNG, JPEG, WebP or AVIF file — the field `poster` is left out, the product is published without it')],
    ['poster-left-out', 'partial', 'gone', null, 'hardware/product.yml', 'poster', at('gone', 'field `poster`: hardware/gone.png does not exist in the repository — the product is published without a poster')],
    ['sheet-field-left-out', 'partial', 'parent', null, 'hardware/product.yml', 'poster', at('parent', 'field `poster`: "../poster.png" must be a path inside hardware/ (no leading /, no ..) — the field `poster` is left out, the product is published without it')],
    ['sheet-field-left-out', 'partial', 'rooted', null, 'hardware/product.yml', 'poster', at('rooted', 'field `poster`: "/etc/poster.png" must be a path inside hardware/ (no leading /, no ..) — the field `poster` is left out, the product is published without it')],
  ]);
  assert.equal(garbled[0], 'poster-left-out');
  assert.equal(said.length, 6, 'one notice per product without a poster, none for the sound one');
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

  // The strict mode fails on it, as on any part left out; the report says it.
  assert.ok(failsStrict({ kind: 'poster-left-out' }));
  await assert.rejects(buildSim(makeSim({ gone: acmeRepo(edit('poster: poster.png', 'poster: gone.png')) }), { ...config, strict: true }), /the build fails, nothing is published —\n {2}\[partial\] repository gone \(hardware\/product\.yml\): field `poster`: hardware\/gone\.png does not exist in the repository/);
  const report = catalogReport({ read: 'simulator', products: [], problems });
  assert.ok(report.warnings.includes(`no poster (product published without one) — ${at('gone', 'field `poster`: hardware/gone.png does not exist in the repository — the product is published without a poster')}`), report.warnings.join('\n'));
  assert.ok(report.markdown.includes('### Products without a poster (the product is published without one)\n'), report.markdown);
});
