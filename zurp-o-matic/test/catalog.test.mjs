// The read of the catalog: its source is named, never defaulted; a member is a repository holding
// the organisation's sheet; each fault of a sheet skips its product, the problem naming the
// repository, the sheet and the field; the licence GitHub detects and the files of the root the
// configuration declares are delivered as read; a failed request to GitHub fails the build.
//
// On Acme-Tools' configuration (the data set, support.mjs): a case its simulator does not hold is
// built in a temporary simulator (makeSim).
//
// Run with `node --test zurp-o-matic/test/*.test.mjs` from the site's root (support.mjs).

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { SOURCE_VAR, catalogSource, githubBackend, simulatorBackend } from '../catalog/source.mjs';
import { readRepoProducts } from '../catalog/read.mjs';
import { readAndSnapshot } from '../catalog/loader.mjs';
import { ACME_SHEET, PNG, acmeConfig, acmeRepo, acmeRoot, kindByRepo, makeSim } from './support.mjs';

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
test('2. an invalid repository sheet or an unreadable poster skips that product, the others are read', async () => {
  const sim = makeSim({
    alpha: acmeRepo(ACME_SHEET.replace('name: Gizmo\n', '')),
    bravo: { ...acmeRepo(), 'hardware/poster.png': 'not an image' },
    charlie: acmeRepo(),
  });
  const { products, problems } = await readSim(sim);
  const skipped = kindByRepo(problems, 'product-skipped');
  assert.deepEqual(products.map((p) => p.slug), ['charlie']);
  assert.deepEqual(skipped.map((s) => s.repo), ['alpha', 'bravo']);
  assert.match(skipped[0].problems.join('\n'), /repository alpha .*field `name`: missing/);
  assert.match(skipped[1].problems.join('\n'), /repository bravo .*field `poster`/);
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

test('6. GitHub: a failed request fails the build, except the 404 of a sheet, a poster or a file of the root', async () => {
  const repos = ['Alpha', 'Bravo', 'Charlie'];
  const files = { 'Bravo/hardware/product.yml': ACME_SHEET, 'Charlie/hardware/product.yml': ACME_SHEET, 'Charlie/hardware/poster.png': PNG };
  const read = (fail) => readRepoProducts(githubBackend({ org, fetchImpl: mockGitHub({ repos, files, fail }) }), { config });
  // Alpha: no sheet (404); Bravo: no poster (404), skipped; Charlie: no NOTICE.txt (404).
  const { products, problems } = await read();
  const skipped = kindByRepo(problems, 'product-skipped');
  assert.deepEqual(products.map((p) => [p.slug, p.repoFiles]), [['charlie', { 'NOTICE.txt': null }]]);
  assert.deepEqual(skipped.map((s) => s.repo), ['Bravo']);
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
test('7. every fault of a sheet skips its product, each problem naming the repository, the sheet and the field: missing, of the wrong type, out of the vocabulary, poster absent, refused or undecodable, unreadable YAML, reserved slug; a typo is an unknown field, a deduced field is refused as such', async () => {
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
  assert.deepEqual(products.map((p) => [p.slug, p.basedOn]), [['zulu', 'The Gizmo of old.']], 'only the valid sheet is read, its texts trimmed');
  const problems = Object.fromEntries(skipped.map((s) => [s.repo, s.problems]));
  const at = (repo, ...list) => list.map((p) => `repository ${repo} (hardware/product.yml): ${p}`);
  assert.deepEqual(problems.alpha, at('alpha', 'field `name`: missing'));
  assert.deepEqual(problems.bravo, at('bravo', 'field `tagline`: must be a non-empty text'));
  assert.deepEqual(problems.charlie, at('charlie', 'field `description`: must be a list'));
  assert.deepEqual(problems.delta, at('delta', 'field `section`: unknown section "optics" (expected one of: tools, lamps, future)'));
  assert.deepEqual(problems.echo, at('echo', 'field `status`: "beta" is not one of: draft, future, done'));
  assert.deepEqual(problems.foxtrot, at('foxtrot', 'field `poster`: hardware/gone.png does not exist in the repository'));
  assert.deepEqual(problems.golf, at('golf', 'field `poster`: "poster.gif" is not a PNG, JPEG, WebP or AVIF file'));
  assert.equal(problems.hotel.length, 1);
  assert.match(problems.hotel[0], /^repository hotel \(hardware\/product\.yml\): field `poster`: hardware\/poster\.png does not decode as an image/);
  assert.equal(problems.india.length, 1);
  assert.match(problems.india[0], /^repository india \(hardware\/product\.yml\): not valid YAML — /);
  assert.deepEqual(problems.juliet, at('juliet', 'the sheet is not a YAML mapping of fields'));
  assert.deepEqual(problems.about, at('about', 'repository name: slug "about" cannot be a page of the site (lower-case letters, digits, - and _ only; not about)'));
  assert.deepEqual(problems.kilo, at('kilo', 'field `taglin`: unknown field'), 'a typo: unknown, the product skipped');
  assert.deepEqual(
    problems.lima,
    at('lima', 'field `slug`: not allowed in the sheet (the slug is the repository name in lower case)', 'field `release`: not allowed in the sheet (the release comes from the GitHub releases)'),
    'a deduced field: refused, and said so — not an unknown field',
  );
  assert.deepEqual(problems.mike, at('mike', 'field `accent`: "#12345" is not a #rrggbb colour'));
  assert.deepEqual(problems.november, at('november', 'field `basedOn`: must be a non-empty text'));
  assert.deepEqual(problems.oscar, at('oscar', 'field `poster`: "../poster.png" must be a path inside hardware/ (no leading /, no ..)'));
  assert.deepEqual(problems.papa, at('papa', 'field `description`: must hold at least one item'));
  assert.deepEqual(Object.keys(problems).sort(), ['about', 'alpha', 'bravo', 'charlie', 'delta', 'echo', 'foxtrot', 'golf', 'hotel', 'india', 'juliet', 'kilo', 'lima', 'mike', 'november', 'oscar', 'papa']);
});
