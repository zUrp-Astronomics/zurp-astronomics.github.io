// The one model of a problem of the catalog (catalog/problems.mjs), the comparison with the
// snapshot published (compare.mjs), the strict mode and the report rendered from the one list
// (report.mjs), its annotations as many as GitHub shows for a step.
//
// On Acme-Tools' configuration and interpretation (the data set, support.mjs). Every case builds its
// own simulator in a temporary folder (makeSim): the snapshot published is the file
// repos/<the organisation README's repository>/<PUBLISHED_SNAPSHOT> of it, read through the backend
// like on GitHub.
//
// Run with `node --test zurp-o-matic/test/*.test.mjs` from the site's root (support.mjs).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import { githubBackend, simulatorBackend } from '../catalog/source.mjs';
import { SNAPSHOT_CONTRACT, SNAPSHOT_DIR, SNAPSHOT_FILE, readAndSnapshot } from '../catalog/loader.mjs';
import { loadBuiltCatalog } from '../catalog/built.mjs';
import { KINDS, ORGANISATION_KINDS, SEVERITIES, STRICT_KINDS, failsStrict, problem } from '../catalog/problems.mjs';
import { PUBLISHED_SNAPSHOT, readPublished } from '../catalog/compare.mjs';
import { ANNOTATIONS_PER_STEP, REPORT_FILE, catalogReport, memberKitReport, publishCatalogReport, withMemberKitReport } from '../catalog/report.mjs';
import { ACME_SHEET, ENGINE, SIMULATOR, acmeConfig, acmeRepo, buildSim, makeSim as simOf, place, rel } from './support.mjs';

/** Acme-Tools' configuration: its organisation, the repository of its README, its interpretation. */
const config = acmeConfig();
const { org } = config;
const README_REPO = config.orgReadmeRepo.split('/')[1];
const SHEET = ACME_SHEET;
const gizmo = (extra = {}) => acmeRepo(SHEET, extra);

/**
 * A temporary simulator: repos { name: { path: content } }, releases { name: [...] }, the files
 * attached to a release { 'name/tag': { file: content } }.
 */
function makeSim(repos, { releases = {}, assets = {} } = {}) {
  const dir = simOf(repos, { releases });
  const write = (path, content) => {
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, content);
  };
  for (const [at, files] of Object.entries(assets)) for (const [file, content] of Object.entries(files)) write(join(dir, 'releases', at, file), content);
  return dir;
}

/** The snapshot published in simulator `sim`: `content` written where a deployment pushes it (null: removed). */
function publish(sim, content) {
  const file = join(sim, 'repos', README_REPO, PUBLISHED_SNAPSHOT);
  if (content === null) return rmSync(file, { force: true });
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, content);
}

/** A build of simulator `sim` in a temporary root, the configuration `cfg`: its snapshot, as readAndSnapshot returns it. */
const build = (sim, cfg = config) => buildSim(sim, cfg);

// 1 -------------------------------------------------------------------------------------------------
test('1. one model: every gap of the read is one problem of the list, with its repository, release, file, field, severity and message — the engine\'s and the organisation\'s interpretation\'s', async () => {
  const sim = makeSim(
    {
      // A sheet whose status is not a text: skipped, the sheet and the field named.
      alpha: gizmo({ 'hardware/product.yml': SHEET.replace('status: draft', 'status: [beta]') }),
      // Unreadable YAML: skipped, the sheet named, no field.
      bravo: gizmo({ 'hardware/product.yml': 'name: [' }),
      // A release with an unreadable date, a firmware image the organisation refuses and its notes beside nothing published.
      charlie: gizmo(),
      // A manual: a .md not named <name>.<lang>.md, an image absent, an H1 (the organisation's norm: its interpretation reports it).
      delta: gizmo({
        'hardware/manual/Notes.md': '## Notes',
        'hardware/manual/intro.en.md': '# Title\n\n![gone](gone.png)\n',
      }),
    },
    {
      releases: { charlie: [rel('v1', '2026-09-01T00:00:00Z'), rel('v0', 'yesterday')] },
      assets: { 'charlie/v1': { 'gizmo-1.0.0.fw': 'not a firmware image', 'gizmo-1.0.0-notes.txt': 'notes' } },
    },
  );
  const { snapshot } = await build(sim);
  assert.equal(snapshot.contract, SNAPSHOT_CONTRACT);
  for (const old of ['skipped', 'ignoredReleases', 'installRejected', 'benchProblems', 'manualProblems']) assert.ok(!(old in snapshot), `no \`${old}\` any more`);
  assert.deepEqual(snapshot.products.map((p) => p.slug), ['charlie', 'delta']);
  assert.deepEqual(snapshot.problems.map(place), [
    ['product-skipped', 'unpublished', 'alpha', null, 'hardware/product.yml', 'status'],
    ['product-skipped', 'unpublished', 'bravo', null, 'hardware/product.yml', null],
    ['release-ignored', 'partial', 'charlie', 'v0', null, 'published_at'],
    // The organisation's interpretation (data/lib/reading.mjs), its problems in the same list, of the engine's kinds for an organisation.
    ['org-left-out', 'partial', 'charlie', 'v1', 'gizmo-1.0.0.fw', 'header'],
    ['org-left-out', 'partial', 'charlie', 'v1', 'gizmo-1.0.0-notes.txt', null],
    ['org-notice', 'notice', 'delta', null, 'hardware/manual/intro.en.md', null],
    ['manual-left-out', 'partial', 'delta', null, 'hardware/manual/Notes.md', null],
    ['manual-left-out', 'partial', 'delta', null, 'hardware/manual/intro.en.md', null],
  ]);
  const messages = snapshot.problems.map((p) => p.message);
  assert.match(messages[0], /^repository alpha \(hardware\/product\.yml\): field `status`: must be a non-empty text$/);
  assert.match(messages[1], /^repository bravo \(hardware\/product\.yml\): not valid YAML — /);
  assert.match(messages[2], /^repository charlie: release "v0": unreadable published_at "yesterday" — release ignored$/);
  assert.match(messages[3], /^repository charlie, release "v1" \(gizmo-1\.0\.0\.fw\): not a firmware image — not published$/);
  assert.match(messages[4], /^repository charlie, release "v1" \(gizmo-1\.0\.0-notes\.txt\): notes without a firmware published/);
  assert.match(messages[5], /^repository delta, hardware\/manual\/intro\.en\.md: a level-1 heading \(# Title\)/);
  assert.match(messages[6], /^repository delta, hardware\/manual\/Notes\.md: not a file of the manual/);
  assert.match(messages[7], /^repository delta, hardware\/manual\/intro\.en\.md: image "gone\.png" .* does not exist in the repository — not shown$/);
});

// 2 --------------------------------------------------------------------------------------------------
test('2. the severity is the kind\'s, from the one table: a product not published, published without a part, nothing left out', () => {
  assert.deepEqual([...SEVERITIES], ['unpublished', 'partial', 'notice']);
  assert.deepEqual(KINDS, {
    'product-skipped': 'unpublished',
    'sheet-field-left-out': 'partial',
    'poster-left-out': 'partial',
    'poster-undeclared': 'notice',
    'readme-image-left-out': 'partial',
    'sheet-field-missing': 'partial',
    'sheet-field-ignored': 'notice',
    'sheet-off-vocabulary': 'notice',
    'release-ignored': 'partial',
    'org-left-out': 'partial',
    'org-notice': 'notice',
    'manual-left-out': 'partial',
    'product-gone': 'unpublished',
    'release-receded': 'notice',
    'comparison-impossible': 'notice',
    'member-kit': 'notice',
    'nature-notice': 'notice',
    'nature-unmet': 'notice',
    'nature-unmet-blocking': 'notice',
  });
  // The table of the documentation of the model says the same, kind by kind.
  const doc = readFileSync(join(ENGINE, 'catalog', 'problems.mjs'), 'utf8');
  for (const [kind, severity] of Object.entries(KINDS)) assert.match(doc, new RegExp(`^//   ${kind} +${severity} `, 'm'), kind);
  assert.deepEqual(place(problem('org-left-out', { repo: 'x', message: 'm' })), ['org-left-out', 'partial', 'x', null, null, null], 'the emitter never chooses the severity');
  // An organisation's interpretation has two kinds, neither of which leaves a product out.
  assert.deepEqual([...ORGANISATION_KINDS], ['org-left-out', 'org-notice']);
  assert.deepEqual(ORGANISATION_KINDS.map((k) => KINDS[k]), ['partial', 'notice']);
  assert.throws(() => problem('skipped', { repo: 'x', message: 'm' }), /no kind of problem "skipped"/);
});

// 3 --------------------------------------------------------------------------------------------------
test('3. the comparison with the snapshot published: a product gone (skipped or removed) is named; a release older than the published one names the product and both versions', async () => {
  const sim = makeSim(
    { alpha: gizmo(), bravo: gizmo(), charlie: gizmo(), delta: gizmo(), echo: gizmo() },
    {
      releases: {
        alpha: [rel('v1.0.0', '2026-09-01T00:00:00Z'), rel('v1.1.0', '2026-10-01T00:00:00Z')],
        delta: [rel('v2.0.0', '2026-10-01T00:00:00Z')],
        echo: [rel('v3.0.0', '2026-10-01T00:00:00Z')],
      },
    },
  );
  // The deployment before: everything published, its snapshot pushed to the organisation README's repository.
  const before = await build(sim);
  assert.deepEqual(before.snapshot.comparison, { repo: config.orgReadmeRepo, file: PUBLISHED_SNAPSHOT, state: 'none', products: null });
  assert.deepEqual(before.snapshot.problems, []);
  publish(sim, readFileSync(join(before.root, SNAPSHOT_FILE)));

  // Since: alpha's v1.1.0 deleted, bravo's sheet broken, charlie's repository gone, delta's only
  // release deleted; echo unchanged.
  writeFileSync(join(sim, 'releases', 'alpha.json'), JSON.stringify([rel('v1.0.0', '2026-09-01T00:00:00Z')]));
  writeFileSync(join(sim, 'repos', 'bravo', 'hardware', 'product.yml'), SHEET.replace('section: tools', 'section: [optics]'));
  rmSync(join(sim, 'repos', 'charlie'), { recursive: true });
  writeFileSync(join(sim, 'releases', 'delta.json'), '[]');
  const { snapshot } = await build(sim);
  assert.deepEqual(snapshot.products.map((p) => p.slug), ['alpha', 'delta', 'echo']);
  assert.deepEqual(snapshot.comparison, { repo: config.orgReadmeRepo, file: PUBLISHED_SNAPSHOT, state: 'compared', products: 5 });
  const compared = snapshot.problems.filter((p) => p.kind !== 'product-skipped');
  assert.deepEqual(compared.map(place), [
    ['release-receded', 'notice', 'alpha', 'v1.0.0', null, null],
    ['product-gone', 'unpublished', 'bravo', null, null, null],
    ['product-gone', 'unpublished', 'charlie', null, null, null],
    ['release-receded', 'notice', 'delta', null, null, null],
  ]);
  const [alpha, bravo, charlie, delta] = compared.map((p) => p.message);
  assert.match(alpha, /^product alpha: its latest release is v1\.0\.0 \(published 2026-09-01T00:00:00\.000Z\), the last deployment published v1\.1\.0 \(published 2026-10-01T00:00:00\.000Z\)/);
  assert.match(bravo, /^product bravo: published by the last deployment .*, not in this catalog — skipped by this build/);
  assert.match(charlie, /^product charlie: published by the last deployment .*, not in this catalog — no member repository holds it any more/);
  assert.match(delta, /^product delta: its latest release is no release, the last deployment published v2\.0\.0/);
  assert.ok(snapshot.problems.some((p) => p.kind === 'product-skipped' && p.repo === 'bravo'), 'bravo is skipped, and said gone');

  // A later release is no problem, and an unchanged catalog compares clean.
  publish(sim, readFileSync(join((await build(sim)).root, SNAPSHOT_FILE)));
  writeFileSync(join(sim, 'releases', 'echo.json'), JSON.stringify([rel('v3.0.0', '2026-10-01T00:00:00Z'), rel('v3.1.0', '2026-11-01T00:00:00Z')]));
  const again = await build(sim);
  assert.deepEqual(again.snapshot.problems.map((p) => p.kind), ['product-skipped'], 'bravo still skipped; gone and receded only once, against the snapshot before');
  assert.equal(again.snapshot.comparison.state, 'compared');

  // The report says it, from the one list.
  const report = catalogReport(await loadBuiltCatalog({ root: before.root, config, snapshotFile: join((await build(sim)).root, SNAPSHOT_FILE) }));
  assert.ok(report.lines.includes(`comparison: with the snapshot published (${config.orgReadmeRepo}, ${PUBLISHED_SNAPSHOT}), 3 product(s) — 0 problem(s)`));
});

// 4 --------------------------------------------------------------------------------------------------
test('4. the snapshot published is read through the backend: the simulator\'s file, GitHub\'s contents endpoint of the organisation README\'s repository', async () => {
  const sim = makeSim({ alpha: gizmo() });
  const sb = simulatorBackend(sim, { org });
  assert.equal(await readPublished(sb, config), null, 'none published');
  publish(sim, '{"contract":0}');
  assert.equal((await readPublished(sb, config)).toString(), '{"contract":0}');

  const calls = [];
  const fetchImpl = async (url) => {
    calls.push(new URL(url).pathname);
    return new URL(url).pathname.endsWith(`/contents/${PUBLISHED_SNAPSHOT}`) ? new Response('{"contract":0}') : new Response('{"message":"Not Found"}', { status: 404 });
  };
  assert.equal((await readPublished(githubBackend({ org, fetchImpl }), config)).toString(), '{"contract":0}');
  assert.deepEqual(calls, [`/repos/${org}/${README_REPO}/contents/${PUBLISHED_SNAPSHOT}`], 'the name of the repository, without its owner');
  const none = async () => new Response('{"message":"Not Found"}', { status: 404 });
  assert.equal(await readPublished(githubBackend({ org, fetchImpl: none }), config), null, 'a 404: none published');
  const failing = async () => new Response('boom', { status: 502 });
  await assert.rejects(readPublished(githubBackend({ org, fetchImpl: failing }), config), /HTTP 502/, 'a failed read is the backend\'s: the build fails');
});

// 5 --------------------------------------------------------------------------------------------------
test('5. no snapshot published: nothing compared, one line of the report, no problem; one unreadable or of another contract: one problem saying why, the build goes on', async () => {
  const sim = makeSim({ alpha: gizmo() });
  const first = await build(sim);
  assert.deepEqual(first.snapshot.problems, [], 'a first publication is no problem');
  assert.equal(first.snapshot.comparison.state, 'none');
  const report = catalogReport(await loadBuiltCatalog({ root: first.root, config, snapshotFile: join(first.root, SNAPSHOT_FILE) }));
  const said = report.lines.filter((l) => l.startsWith('comparison: '));
  assert.deepEqual(said, [`comparison: no snapshot published (${config.orgReadmeRepo}, ${PUBLISHED_SNAPSHOT}) — a first publication, nothing compared`]);
  assert.deepEqual(report.warnings, []);
  assert.match(report.markdown, /\nComparison: no snapshot published \(.*\) — a first publication, nothing compared\.\n/);

  const valid = JSON.parse(readFileSync(join(first.root, SNAPSHOT_FILE), 'utf8'));
  for (const [content, why] of [
    ['{ "contract": ', /: not JSON \(/],
    ['[]', /: not a catalog snapshot — /],
    [JSON.stringify({ ...valid, contract: SNAPSHOT_CONTRACT - 1 }), new RegExp(`: a catalog snapshot of contract ${SNAPSHOT_CONTRACT - 1}, this engine compares contract ${SNAPSHOT_CONTRACT} only — `)],
    [JSON.stringify((({ contract, ...rest }) => rest)(valid)), /: a catalog snapshot without a contract version, this engine compares/],
    [JSON.stringify({ ...valid, products: [{ release: null }] }), /: product #1 has no slug — /],
    [JSON.stringify({ ...valid, products: [{ slug: 'alpha', release: { tag: 'v1' } }] }), /: product alpha: its release is not \{ tag, publishedAt \} — /],
  ]) {
    publish(sim, content);
    const { snapshot } = await build(sim);
    assert.equal(snapshot.comparison.state, 'impossible', content.slice(0, 30));
    assert.deepEqual(snapshot.problems.map(place), [['comparison-impossible', 'notice', README_REPO, null, PUBLISHED_SNAPSHOT, null]], content.slice(0, 30));
    assert.match(snapshot.problems[0].message, new RegExp(`^the snapshot published \\(${config.orgReadmeRepo.replace('.', '\\.')}, ${PUBLISHED_SNAPSHOT.replace('.', '\\.')}\\)`));
    assert.match(snapshot.problems[0].message, why, content.slice(0, 30));
    assert.match(snapshot.problems[0].message, /comparison impossible, nothing compared$/);
    assert.deepEqual(snapshot.products.map((p) => p.slug), ['alpha'], 'the build goes on');
  }
});

// 6 --------------------------------------------------------------------------------------------------
test('6. the strict mode: the same catalog in fault is published and reported when off (the default), fails the build on what the read leaves out when on, listing it and what is only reported — nothing written', async () => {
  const sim = makeSim({
    alpha: gizmo(),
    bravo: gizmo({ 'hardware/product.yml': SHEET.replace('status: draft', 'status: [beta]') }),
    charlie: gizmo({ 'hardware/manual/intro.en.md': '# Title\n' }),
  });
  assert.equal(config.strict, false, 'Acme-Tools is not strict: its configuration says nothing of it');
  const off = await build(sim);
  assert.deepEqual(off.snapshot.products.map((p) => p.slug), ['alpha', 'charlie'], 'off: what is found is published');
  assert.deepEqual(off.snapshot.problems.map((p) => p.kind), ['product-skipped', 'org-notice'], 'and reported');

  const root = mkdtempSync(join(tmpdir(), 'engine-root-'));
  const strict = { ...config, strict: true };
  await assert.rejects(readAndSnapshot({ root, env: SIMULATOR, config: strict, backend: simulatorBackend(sim, { org }) }), (e) => {
    const [skipped, notice] = off.snapshot.problems;
    assert.equal(
      e.message,
      `catalog: 1 problem(s), and ${strict.file} is strict (\`strict: true\`): the build fails, nothing is published —\n` +
        `  [unpublished] ${skipped.message}\n` +
        'and 1 problem(s) only reported, which never fail it —\n' +
        `  [notice] ${notice.message}`,
      'the problem that fails it, then the one only reported: every problem listed',
    );
    return true;
  });
  assert.ok(!existsSync(join(root, SNAPSHOT_FILE)), 'no snapshot: nothing to publish');
  assert.ok(!existsSync(join(root, SNAPSHOT_DIR)), 'nothing written');

  // Strict and without a problem: the build goes on.
  const clean = makeSim({ alpha: gizmo() });
  const { snapshot } = await build(clean, strict);
  assert.deepEqual(snapshot.products.map((p) => p.slug), ['alpha']);

  // Strict and an org-notice only (an H1 in a manual, the organisation's interpretation): nothing is
  // left out, the build goes on, the notice in the snapshot.
  const noticed = await build(makeSim({ charlie: gizmo({ 'hardware/manual/intro.en.md': '# Title\n' }) }), strict);
  assert.deepEqual(noticed.snapshot.products.map((p) => p.slug), ['charlie']);
  assert.deepEqual(noticed.snapshot.problems.map(place), [['org-notice', 'notice', 'charlie', null, 'hardware/manual/intro.en.md', null]]);
  assert.ok(existsSync(join(noticed.root, SNAPSHOT_FILE)), 'written');
});

// 7 --------------------------------------------------------------------------------------------------
test('7. the strict mode fails on each kind of problem of the read that leaves something out, alone: product-skipped, sheet-field-left-out, sheet-field-missing, poster-left-out, readme-image-left-out, release-ignored, org-left-out, manual-left-out — and on a section or a status out of the vocabulary, sheet-off-vocabulary (STRICT_KINDS) — the others are only reported', async () => {
  assert.deepEqual([...STRICT_KINDS].sort(), ['manual-left-out', 'org-left-out', 'poster-left-out', 'product-skipped', 'readme-image-left-out', 'release-ignored', 'sheet-field-left-out', 'sheet-field-missing', 'sheet-off-vocabulary']);
  assert.deepEqual(
    Object.keys(KINDS).filter((k) => !STRICT_KINDS.includes(k)).sort(),
    ['comparison-impossible', 'member-kit', 'nature-notice', 'nature-unmet', 'nature-unmet-blocking', 'org-notice', 'poster-undeclared', 'product-gone', 'release-receded', 'sheet-field-ignored'],
    'the comparison\'s, the notice of the organisation, the members against the README kit, a poster not declared, a field of a sheet ignored, the natures declared wrong and their requirements not met: reported only',
  );
  for (const k of Object.keys(KINDS)) assert.equal(failsStrict({ kind: k }), STRICT_KINDS.includes(k), k);

  const strict = { ...config, strict: true };
  for (const [kind, sim] of [
    ['product-skipped', makeSim({ alpha: gizmo(), bravo: gizmo({ 'hardware/product.yml': SHEET.replace('status: draft', 'status: [beta]') }) })],
    ['sheet-field-left-out', makeSim({ alpha: gizmo(), bravo: gizmo({ 'hardware/product.yml': `${SHEET}url: http://gizmo.example.org\n` }) })],
    ['sheet-field-missing', makeSim({ alpha: gizmo(), bravo: gizmo({ 'hardware/product.yml': SHEET.replace('tagline: A gizmo.\n', '') }) })],
    ['sheet-off-vocabulary', makeSim({ alpha: gizmo(), bravo: gizmo({ 'hardware/product.yml': SHEET.replace('status: draft', 'status: beta') }) })],
    ['poster-left-out', makeSim({ alpha: gizmo(), bravo: gizmo({ 'hardware/product.yml': SHEET.replace('poster: poster.png', 'poster: gone.png') }) })],
    ['readme-image-left-out', makeSim({ alpha: gizmo(), bravo: gizmo({ 'hardware/product.yml': `${SHEET}readmeImage: gone.png\n` }) })],
    ['release-ignored', makeSim({ alpha: gizmo() }, { releases: { alpha: [rel('v1', '2026-09-01T00:00:00Z'), rel('v0', 'yesterday')] } })],
    [
      'org-left-out',
      makeSim({ alpha: gizmo() }, { releases: { alpha: [rel('v1', '2026-09-01T00:00:00Z')] }, assets: { 'alpha/v1': { 'gizmo-1.0.0.fw': 'not a firmware image' } } }),
    ],
    ['manual-left-out', makeSim({ alpha: gizmo({ 'hardware/manual/Notes.md': '## Notes' }) })],
  ]) {
    const off = await build(sim);
    assert.deepEqual([...new Set(off.snapshot.problems.map((p) => p.kind))], [kind], `${kind} alone`);
    const root = mkdtempSync(join(tmpdir(), 'engine-root-'));
    await assert.rejects(
      readAndSnapshot({ root, env: SIMULATOR, config: strict, backend: simulatorBackend(sim, { org }) }),
      (e) => {
        assert.match(e.message, new RegExp(`^catalog: ${off.snapshot.problems.length} problem\\(s\\), and .*is strict \\(\`strict: true\\\`\\): the build fails, nothing is published —\\n`), kind);
        for (const p of off.snapshot.problems) assert.ok(e.message.includes(`\n  [${p.severity}] ${p.message}`), p.message);
        return true;
      },
      kind,
    );
    assert.ok(!existsSync(join(root, SNAPSHOT_DIR)), `${kind}: nothing written`);
  }
});

// 8 --------------------------------------------------------------------------------------------------
test('8. the strict mode never fails on the comparison: a product removed on purpose, a release deleted, a snapshot published of another contract are published and reported, and the next build, compared with that publication, no longer says them', async () => {
  const strict = { ...config, strict: true };
  const sim = makeSim({ alpha: gizmo(), bravo: gizmo() }, { releases: { alpha: [rel('v1', '2026-09-01T00:00:00Z'), rel('v2', '2026-10-01T00:00:00Z')] } });
  const first = await build(sim, strict);
  assert.deepEqual(first.snapshot.problems, []);
  publish(sim, readFileSync(join(first.root, SNAPSHOT_FILE)));

  // bravo removed on purpose, alpha's v2 deleted: the build goes on, both reported.
  rmSync(join(sim, 'repos', 'bravo'), { recursive: true, force: true });
  writeFileSync(join(sim, 'releases', 'alpha.json'), JSON.stringify([rel('v1', '2026-09-01T00:00:00Z')]));
  const gone = await build(sim, strict);
  assert.deepEqual(gone.snapshot.products.map((p) => p.slug), ['alpha'], 'published');
  assert.deepEqual(gone.snapshot.problems.map(place), [
    ['release-receded', 'notice', 'alpha', 'v1', null, null],
    ['product-gone', 'unpublished', 'bravo', null, null, null],
  ]);
  assert.equal(gone.snapshot.comparison.state, 'compared');
  assert.ok(existsSync(join(gone.root, SNAPSHOT_FILE)), 'the snapshot is written: the deployment publishes it');
  const report = catalogReport(await loadBuiltCatalog({ root: gone.root, config: strict, snapshotFile: join(gone.root, SNAPSHOT_FILE) }));
  assert.ok(report.warnings.includes(`product gone since the last deployment — ${gone.snapshot.problems[1].message}`), 'the report says it');
  assert.ok(report.warnings.includes(`release receded since the last deployment — ${gone.snapshot.problems[0].message}`));

  // The deployment published that snapshot: the next build, compared with it, says nothing more.
  publish(sim, readFileSync(join(gone.root, SNAPSHOT_FILE)));
  const after = await build(sim, strict);
  assert.deepEqual(after.snapshot.problems, [], 'unlocked: bravo and v2 are no longer said');
  assert.equal(after.snapshot.comparison.state, 'compared');

  // A snapshot published unreadable or of another contract (the contract goes up): the build goes on.
  const valid = JSON.parse(readFileSync(join(after.root, SNAPSHOT_FILE), 'utf8'));
  for (const content of ['{ "contract": ', JSON.stringify({ ...valid, contract: SNAPSHOT_CONTRACT - 1 })]) {
    publish(sim, content);
    const { snapshot, root } = await build(sim, strict);
    assert.equal(snapshot.comparison.state, 'impossible', content.slice(0, 30));
    assert.deepEqual(snapshot.problems.map((p) => p.kind), ['comparison-impossible']);
    assert.deepEqual(snapshot.products.map((p) => p.slug), ['alpha']);
    assert.ok(existsSync(join(root, SNAPSHOT_FILE)), 'written');
  }

  // A problem of the read still fails it, the comparison's listed as only reported.
  publish(sim, readFileSync(join(first.root, SNAPSHOT_FILE)));
  writeFileSync(join(sim, 'repos', 'alpha', 'hardware', 'product.yml'), SHEET.replace('status: draft', 'status: [beta]'));
  const root = mkdtempSync(join(tmpdir(), 'engine-root-'));
  await assert.rejects(readAndSnapshot({ root, env: SIMULATOR, config: strict, backend: simulatorBackend(sim, { org }) }), (e) => {
    assert.match(e.message, /^catalog: 1 problem\(s\), and .*\n  \[unpublished\] repository alpha .*\nand 2 problem\(s\) only reported, which never fail it —\n  \[unpublished\] product alpha: .*\n  \[unpublished\] product bravo: /s);
    return true;
  });
  assert.ok(!existsSync(join(root, SNAPSHOT_DIR)), 'nothing written');
});

// 9 --------------------------------------------------------------------------------------------------
test('9. the report is rendered from the one list, the comparison\'s problems included, and is the same text for the same catalog: no date, so a deployment that changes nothing commits nothing', async () => {
  const sim = makeSim(
    { alpha: gizmo(), bravo: gizmo({ 'hardware/product.yml': SHEET.replace('status: draft', 'status: [beta]') }) },
    { releases: { alpha: [rel('v1', '2026-09-01T00:00:00Z')] } },
  );
  publish(sim, JSON.stringify({ contract: SNAPSHOT_CONTRACT, products: [{ slug: 'alpha', release: { tag: 'v2', publishedAt: '2026-10-01T00:00:00.000Z' } }, { slug: 'zulu', release: null }] }));
  const one = await build(sim);
  const two = await build(sim);
  assert.equal(readFileSync(join(one.root, SNAPSHOT_FILE), 'utf8'), readFileSync(join(two.root, SNAPSHOT_FILE), 'utf8'), 'the same snapshot, byte for byte');

  const reportOf = async (root) => catalogReport(await loadBuiltCatalog({ root, config, snapshotFile: join(root, SNAPSHOT_FILE) }));
  const report = await reportOf(one.root);
  assert.equal(report.markdown, (await reportOf(two.root)).markdown, 'the same text');
  assert.doesNotMatch(report.markdown, /\b20\d\d-\d\d-\d\dT\d\d:\d\d(?!:00\.000Z\))/, 'no date but those of the releases it names');
  assert.deepEqual(report.warnings, [
    `product skipped — ${one.snapshot.problems[0].message}`,
    `product gone since the last deployment — ${one.snapshot.problems[2].message}`,
    `release receded since the last deployment — ${one.snapshot.problems[1].message}`,
  ]);
  assert.match(report.lines[1], /^problems: 2 unpublished \(a product not published\), 0 partial \(a product published without one of its parts\), 1 notice \(nothing left out\)$/);
  assert.match(report.markdown, /\nProblems: 2 unpublished \(a product not published\), 0 partial .*, 1 notice \(nothing left out\)\.\n/);
  assert.match(report.markdown, /### Products skipped \(not published\)\n\n- repository bravo \(hardware\/product\.yml\): field `status`/);
  assert.match(report.markdown, /### Products gone since the last deployment \(not published\)\n\n- product zulu: published by the last deployment/);
  assert.match(report.markdown, /### Releases receded since the last deployment\n\n- product alpha: its latest release is v1 .*, the last deployment published v2/);

  // The build writes the Markdown where a deployment takes it (REPORT_FILE), the same text.
  const file = join(one.root, REPORT_FILE);
  publishCatalogReport(report, { env: {}, log: () => {}, file });
  assert.equal(readFileSync(file, 'utf8'), report.markdown);
  assert.equal(REPORT_FILE, `${SNAPSHOT_DIR}/report.md`, 'beside the snapshot');
});

// 10 -------------------------------------------------------------------------------------------------
test('10. the annotations of a report are as many as GitHub shows for a step, 10: each warning up to it; past it, the first 9 and one counting the others, naming the report published that holds them all — or the log and the job summary when none is; the report holds every warning; the members\' notices at the end of the build\'s report, only when there is one', () => {
  assert.equal(ANNOTATIONS_PER_STEP, 10, 'the cap of GitHub, warnings of a step');
  const problems = (n) => Array.from({ length: n }, (_, i) => problem('org-notice', { repo: `r${i}`, message: `repository r${i}: notice ${i}` }));
  const comparison = { repo: config.orgReadmeRepo, file: PUBLISHED_SNAPSHOT, state: 'none', products: null };
  const URL = `https://github.com/${org}/${README_REPO}/blob/HEAD/zurp-o-matic/report.md`;
  const annotated = (report) => {
    const out = [];
    publishCatalogReport(report, { env: { GITHUB_ACTIONS: 'true' }, log: (l) => out.push(l) });
    return out.filter((l) => l.startsWith('::warning ')).map((l) => l.slice('::warning title=catalog::'.length));
  };

  // Past the cap: 10 annotations, the 9 first warnings, then the count of the others and the report published.
  for (const n of [11, 23]) {
    const report = catalogReport({ read: 'test', products: [], problems: problems(n), comparison });
    assert.equal(report.published, URL, 'the report the deployment publishes, in the organisation README\'s repository');
    assert.equal(report.warnings.length, n);
    assert.deepEqual(annotated(report), [
      ...report.warnings.slice(0, 9),
      `${n - 9} more warning(s) not annotated — GitHub shows 10 per step; all ${n}, each in full, are in the report the deployment publishes, ${URL}`,
    ]);
    // That report holds every one; the log too.
    for (let i = 0; i < n; i++) assert.ok(report.markdown.includes(`\n- repository r${i}: notice ${i}\n`), `notice ${i} in the report`);
    assert.equal(report.lines.filter((l) => l.startsWith('  notice of the organisation — ')).length, n, 'the log: every warning');
  }
  // Without a report published (no comparison: never a build's), the count names the log and the job summary.
  const bare = catalogReport({ read: 'test', products: [], problems: problems(12) });
  assert.equal(bare.published, null);
  assert.equal(annotated(bare).at(-1), '3 more warning(s) not annotated — GitHub shows 10 per step; all 12, each in full, are in the log of this step and the job summary');

  // Up to the cap: each warning its annotation, as is, nothing counted.
  for (const n of [0, 1, 10]) {
    const report = catalogReport({ read: 'test', products: [], problems: problems(n), comparison });
    assert.deepEqual(annotated(report), report.warnings, `${n} warning(s)`);
    assert.equal(report.warnings.length, n);
  }
  // Off GitHub Actions, no annotation at all.
  const lines = [];
  publishCatalogReport(catalogReport({ read: 'test', products: [], problems: problems(12), comparison }), { env: {}, log: (l) => lines.push(l) });
  assert.ok(!lines.some((l) => l.startsWith('::')));

  // The members' notices, after the kit: at the end of the build's report, only when there is one;
  // a section of them already there is replaced; none, the build's text as it was.
  const built = catalogReport({ read: 'test', products: [], problems: problems(2), comparison }).markdown;
  const members = (notices) => memberKitReport({ members: 2, workflow: null, problems: notices.map((m) => problem('member-kit', { repo: 'r', message: m })), published: URL });
  const twelve = members(Array.from({ length: 12 }, (_, i) => `repository r${i}: out of step`));
  assert.equal(twelve.published, URL);
  const withTwelve = withMemberKitReport(built, twelve);
  assert.equal(withTwelve, built + twelve.markdown);
  for (let i = 0; i < 12; i++) assert.ok(withTwelve.includes(`\n- repository r${i}: out of step\n`), `member notice ${i}`);
  assert.equal(withMemberKitReport(withTwelve, twelve), withTwelve, 'once, however many runs');
  const one = members(['repository r0: out of step']);
  assert.equal(withMemberKitReport(withTwelve, one), built + one.markdown, 'the last run\'s, in place of the one before');
  assert.equal(withMemberKitReport(withTwelve, members([])), built, 'no notice: the build\'s text, byte for byte');
  assert.equal(withMemberKitReport(built, members([])), built);
  assert.deepEqual(annotated(twelve).length, 10);
});
