// The tests of the one model of a problem of the catalog (zurp-o-matic/catalog/problems.mjs) with
// this site's interpretation — its problems in the one list —, and of deploy.yml publishing the
// snapshot and the report in the repository of the organisation README. The model itself, the
// comparison with the snapshot published (compare.mjs), the strict mode and the report rendered from
// the one list (report.mjs) are proved by the engine's own suite (zurp-o-matic/test/, `node --test zurp-o-matic/test/*.test.mjs`).
//
// Run with `npm test` (needs `npm ci`). Every case builds its own simulator in a temporary folder
// (makeSim): the snapshot published is the file repos/.github/zurp-o-matic/snapshot.json of it,
// read through the backend like on GitHub. catalog-simulator/ is never touched.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import yaml from 'js-yaml';

import { readConfig } from '../zurp-o-matic/config.mjs';
import { simulatorBackend } from '../zurp-o-matic/catalog/source.mjs';
import { SNAPSHOT_CONTRACT, SNAPSHOT_FILE, readAndSnapshot } from '../zurp-o-matic/catalog/loader.mjs';
import { PUBLISHED_REPORT, PUBLISHED_SNAPSHOT } from '../zurp-o-matic/catalog/compare.mjs';
import { REPORT_FILE } from '../zurp-o-matic/catalog/report.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
/** The engine's configuration of the site (zurp-o-matic.yml): its organisation and the repository of its README. */
const config = readConfig(ROOT);
const { org } = config;

const SHEET = `name: Gizmo
tagline: A gizmo.
slogan: Gizmo all the things
category: Gadget
section: gadgets
status: wip
description:
  - First paragraph.
poster: poster.png
posterAlt: Gizmo poster.
accent: '#123456'
`;
const PNG = await sharp({ create: { width: 4, height: 4, channels: 3, background: '#123456' } }).png().toBuffer();
const gizmo = (extra = {}) => ({ '9_Assets/zurp.yml': SHEET, '9_Assets/poster.png': PNG, ...extra });
const rel = (tag, published_at) => ({ tag_name: tag, published_at, draft: false, prerelease: false });

/**
 * A temporary simulator: repos { name: { path: content } }, releases { name: [...] }, the files
 * attached to a release { 'name/tag': { file: content } }.
 */
function makeSim(repos, { releases = {}, assets = {} } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'zurp-sim-'));
  const write = (path, content) => {
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, content);
  };
  for (const [name, files] of Object.entries(repos)) {
    mkdirSync(join(dir, 'repos', name), { recursive: true });
    for (const [path, content] of Object.entries(files)) write(join(dir, 'repos', name, path), content);
  }
  for (const [name, list] of Object.entries(releases)) write(join(dir, 'releases', `${name}.json`), JSON.stringify(list));
  for (const [at, files] of Object.entries(assets)) for (const [file, content] of Object.entries(files)) write(join(dir, 'releases', at, file), content);
  return dir;
}

/** A build of simulator `sim` in a temporary root, the configuration `cfg`: its snapshot, as readAndSnapshot returns it. */
async function build(sim, cfg = config) {
  const root = mkdtempSync(join(tmpdir(), 'zurp-root-'));
  const { snapshot } = await readAndSnapshot({ root, env: { ZURP_CATALOG: 'simulator' }, config: cfg, backend: simulatorBackend(sim, { org }) });
  return { snapshot, root };
}

/** The place of a problem: [kind, severity, repo, release, file, field]. */
const place = (p) => [p.kind, p.severity, p.repo, p.release, p.file, p.field];

// 1 -------------------------------------------------------------------------------------------------
test('1. one model: every gap the catalog reported in five lists is one problem of the list, with its repository, release, file, field, severity and message', async () => {
  const sim = makeSim(
    {
      // A sheet whose status is not a text: skipped, the sheet and the field named.
      alpha: gizmo({ '9_Assets/zurp.yml': SHEET.replace('status: wip', 'status: [beta]') }),
      // Unreadable YAML: skipped, the sheet named, no field.
      bravo: gizmo({ '9_Assets/zurp.yml': 'name: [' }),
      // A release with an unreadable date, an ESP manifest invalid and a bench beside nothing installable.
      charlie: gizmo(),
      // A manual: a file outside the vocabulary of the site, an image absent, an H1 (the site's norms: its interpretation reports them).
      delta: gizmo({
        '9_Assets/manual/notes.en.md': '## Notes',
        '9_Assets/manual/overview.en.md': '# Title\n\n![gone](gone.png)\n',
      }),
    },
    {
      releases: { charlie: [rel('v1', '2026-09-01T00:00:00Z'), rel('v0', 'yesterday')] },
      assets: { 'charlie/v1': { 'manifest.json': JSON.stringify({ name: 'Gizmo', version: '1.0.0' }), 'gizmo_1.0.0_bench.html': '<!doctype html>' } },
    },
  );
  const { snapshot } = await build(sim);
  assert.equal(snapshot.contract, SNAPSHOT_CONTRACT);
  for (const old of ['skipped', 'ignoredReleases', 'installRejected', 'benchProblems', 'manualProblems']) assert.ok(!(old in snapshot), `no \`${old}\` any more`);
  assert.deepEqual(snapshot.products.map((p) => p.slug), ['charlie', 'delta']);
  assert.deepEqual(snapshot.problems.map(place), [
    ['product-skipped', 'unpublished', 'alpha', null, '9_Assets/zurp.yml', 'status'],
    ['product-skipped', 'unpublished', 'bravo', null, '9_Assets/zurp.yml', null],
    ['release-ignored', 'partial', 'charlie', 'v0', null, 'published_at'],
    // The site's interpretation (src/lib/catalog-interpretation.mjs), its problems in the same list, of the engine's kinds for an organisation.
    ['org-left-out', 'partial', 'charlie', 'v1', 'manifest.json', 'builds'],
    ['org-left-out', 'partial', 'charlie', 'v1', 'gizmo_1.0.0_bench.html', null],
    // A file the engine delivers under a name that is no tab of the site: the site's notice, before its H1.
    ['org-notice', 'notice', 'delta', null, '9_Assets/manual/notes.en.md', null],
    ['org-notice', 'notice', 'delta', null, '9_Assets/manual/overview.en.md', null],
    ['manual-left-out', 'partial', 'delta', null, '9_Assets/manual/overview.en.md', null],
  ]);
  const messages = snapshot.problems.map((p) => p.message);
  assert.match(messages[0], /^repository alpha \(9_Assets\/zurp\.yml\): field `status`: must be a non-empty text$/);
  assert.match(messages[1], /^repository bravo \(9_Assets\/zurp\.yml\): not valid YAML — /);
  assert.match(messages[2], /^repository charlie: release "v0": unreadable published_at "yesterday" — release ignored$/);
  assert.match(messages[3], /^repository charlie, release "v1" \(manifest\.json\): ESP manifest rejected, the ESP install not published — field `builds`: missing$/);
  assert.match(messages[4], /^repository charlie, release "v1" \(bench\): gizmo_1\.0\.0_bench\.html not published/);
  assert.match(messages[5], /^repository delta, 9_Assets\/manual\/notes\.en\.md: "notes" is no tab of the site/);
  assert.match(messages[6], /^repository delta, 9_Assets\/manual\/overview\.en\.md: a level-1 heading \(# Title\)/);
  assert.match(messages[7], /^repository delta, 9_Assets\/manual\/overview\.en\.md: image "gone\.png" .* does not exist in the repository — not shown$/);
});

// 8 -------------------------------------------------------------------------------------------------
test('8. deploy.yml pushes the snapshot and the report of the build with the kit, where the engine reads them back, and commits only a difference', () => {
  const workflow = yaml.load(readFileSync(join(ROOT, '.github', 'workflows', 'deploy.yml'), 'utf8'));
  const build = workflow.jobs.build.steps;
  const at = (match) => build.findIndex(match);
  const gateAt = at((s) => /^node zurp-o-matic\/publish-gate\.mjs\s*$/.test(s.run ?? ''));
  const uploadAt = at((s) => (s.uses ?? '').startsWith('actions/upload-artifact@') && s.with?.name === 'catalog');
  assert.ok(uploadAt > gateAt && gateAt > -1, 'sent after the publication gate');
  assert.deepEqual(build[uploadAt].with.path.trim().split('\n'), [SNAPSHOT_FILE, REPORT_FILE], 'the snapshot and the report of the build');
  assert.equal(build[uploadAt].with['if-no-files-found'], 'error');

  const job = workflow.jobs['org-readme'];
  const steps = job.steps;
  const download = steps.findIndex((s) => (s.uses ?? '').startsWith('actions/download-artifact@') && s.with?.name === 'catalog');
  const checkout = steps.findIndex((s) => (s.uses ?? '').startsWith('actions/checkout@'));
  assert.equal(steps[checkout].with.repository, '${{ needs.build.outputs.org-readme-repo }}', 'the repository of the organisation README, the only one written');
  const copy = steps.find((s) => /cp catalog\/remote\.json /.test(s.run ?? ''));
  assert.ok(download > -1 && copy, 'downloaded and copied');
  assert.ok(copy.run.includes(`cp catalog/remote.json org/${PUBLISHED_SNAPSHOT}\n`), `the snapshot at ${PUBLISHED_SNAPSHOT}, where compare.mjs reads it`);
  assert.ok(copy.run.includes(`cp catalog/report.md org/${PUBLISHED_REPORT}\n`), `the report at ${PUBLISHED_REPORT}`);
  const commit = steps.find((s) => s.name === 'Commit if changed');
  const dir = PUBLISHED_SNAPSHOT.split('/')[0];
  assert.match(commit.run, new RegExp(`^git add -A profile/README\\.md readme-kit ${dir}\\n`, 'm'), 'added with the kit');
  assert.match(commit.run, /if git diff --cached --quiet; then .*exit 0; fi/, 'a commit only when something changed');
  assert.equal(PUBLISHED_REPORT.split('/')[0], dir);
});
