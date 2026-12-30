// The snapshot of the catalog and the order of its products: the snapshot carries its contract
// version and is checked against the organisation's schema when read back; inside a section, the
// products are in the engine's default order or in the organisation's own, the same for every
// reader of the snapshot.
//
// Run with `node --test zurp-o-matic/test/*.test.mjs` from the site's root (support.mjs).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import yaml from 'js-yaml';

import { CONFIG_FILE, readConfig } from '../config.mjs';
import { SOURCE_VAR } from '../catalog/source.mjs';
import { SNAPSHOT_CONTRACT, SNAPSHOT_FILE, readAndSnapshot, readSnapshot } from '../catalog/loader.mjs';
import { loadInterpretation } from '../catalog/interpretation.mjs';
import { loadBuiltCatalog } from '../catalog/built.mjs';
import { assembleCatalog } from '../catalog/assemble.mjs';
import { ENGINE, OTHER, PNG, SIMULATOR, acmeConfig, otherRoot, sheetOf, withoutComments } from './support.mjs';

// 1 -------------------------------------------------------------------------------------------------
test('1. the snapshot carries its contract version and is checked when read back: another version, none, or a product off the organisation’s schema is refused — rebuild', async () => {
  const root = otherRoot();
  await readAndSnapshot({ root, env: SIMULATOR });
  const file = join(root, SNAPSHOT_FILE);
  const snapshot = JSON.parse(readFileSync(file, 'utf8'));
  assert.equal(snapshot.contract, SNAPSHOT_CONTRACT);
  const config = readConfig(root);
  // Gadget's status is none of this organisation's vocabulary: published as written (since contract 12).
  assert.deepEqual(readSnapshot(file, config).products.map((p) => [p.slug, p.status]), [['gadget', 'wip'], ['widget', 'draft']], 'the snapshot it wrote is read');
  const edited = (edit) => {
    const s = structuredClone(snapshot);
    edit(s);
    const f = join(root, 'edited.json');
    writeFileSync(f, JSON.stringify(s));
    return f;
  };
  for (const [edit, error] of [
    [(s) => delete s.contract, /: a catalog snapshot without a contract version, this engine reads contract 15 only — rebuild/],
    // A snapshot of contract 14 (before `poster-undeclared`: a poster not declared was a `poster-left-out`) is no snapshot of this one.
    [(s) => (s.contract = SNAPSHOT_CONTRACT - 1), /: a catalog snapshot of contract 14, this engine reads contract 15 only — rebuild/],
    // A snapshot of contract 13 (before the image of a README header: no `readmeImagePath`, no `readme-image-left-out`) is no snapshot of this one.
    [(s) => ((s.contract = 13), s.products.forEach((p) => delete p.readmeImagePath)), /: a catalog snapshot of contract 13, this engine reads contract 15 only — rebuild/],
    // A snapshot of contract 12 (before a field of the organisation written by language, a table of languages) is no snapshot of this one.
    [(s) => (s.contract = 12), /: a catalog snapshot of contract 12, this engine reads contract 15 only — rebuild/],
    // A snapshot of contract 11 (before a section or a status out of the vocabulary published as written and a field of the organisation absent: `sheet-fallback`) is no snapshot of this one.
    [(s) => (s.contract = 11), /: a catalog snapshot of contract 11, this engine reads contract 15 only — rebuild/],
    // A snapshot of contract 10 (before a product without a poster: `posterPath` and `posterFile` always texts, no `poster-left-out`) is no snapshot of this one.
    [(s) => (s.contract = 10), /: a catalog snapshot of contract 10, this engine reads contract 15 only — rebuild/],
    // A snapshot of contract 9 (before the fields of a sheet ignored, left out or under the fallback, problems of their own kinds) is no snapshot of this one.
    [(s) => (s.contract = 9), /: a catalog snapshot of contract 9, this engine reads contract 15 only — rebuild/],
    // A snapshot of contract 8 (before the requirements of the natures not met, problems of their own kinds) is no snapshot of this one.
    [(s) => (s.contract = 8), /: a catalog snapshot of contract 8, this engine reads contract 15 only — rebuild/],
    [(s) => (s.contract = SNAPSHOT_CONTRACT + 1), /: a catalog snapshot of contract 16, this engine reads contract 15 only — rebuild/],
    [(s) => (s.contract = '15'), /: a catalog snapshot of contract "15", this engine reads contract 15 only — rebuild/],
    // A snapshot of contract 7 (before the natures of the base: `kinds`, `custom`, `url`, `docs`) is no snapshot of this one.
    [(s) => (s.contract = 7), /: a catalog snapshot of contract 7, this engine reads contract 15 only — rebuild/],
    // A snapshot of contract 6 (the manual's names closed on the vocabulary of the configuration, the
    // other files of the manual left out) is no snapshot of this one, even of the same shape.
    [(s) => (s.contract = 6), /: a catalog snapshot of contract 6, this engine reads contract 15 only — rebuild/],
    // A snapshot of contract 5 (one file per tab, chosen by the engine, `en` before `fr`) is no snapshot of this one.
    [(s) => ((s.contract = 5), (s.products[1].manual.tabs = s.products[1].manual.tabs.map(({ id, files: [f] }) => ({ id, ...f })))), /: a catalog snapshot of contract 5, this engine reads contract 15 only — rebuild/],
    // A snapshot of contract 2 (the manual rendered as HTML by the engine) is no snapshot of this one.
    [(s) => ((s.contract = 2), (s.products[1].manual.tabs[0] = { id: 'intro', lang: 'en', file: 'Assets/docs/intro.en.md', html: '<h2>Intro</h2>' })), /contract 2, this engine reads contract 15 only/],
    // Nor one of contract 3 (its five lists, before the one list of problems).
    [(s) => ((s.contract = 3), delete s.problems, delete s.comparison, Object.assign(s, { skipped: [], ignoredReleases: [], installRejected: [], benchProblems: [], manualProblems: [] })), /contract 3, this engine reads contract 15 only/],
    // Nor one of contract 4 (an install and a hardware licence of the engine's, before the artifacts and the files of the root).
    [(s) => ((s.contract = 4), delete s.products[1].artifacts, delete s.products[1].repoFiles, Object.assign(s.products[1], { install: null, hardwareLicense: null })), /contract 4, this engine reads contract 15 only/],
    // The artifacts and the files of the root, of the organisation's declaration.
    [(s) => delete s.products[1].artifacts, /: product widget does not satisfy the schema of a product \(field `artifacts`: .*\) — rebuild/],
    [(s) => (s.products[1].artifacts = { tag: 'v1', publishedAt: '2026-11-01T00:00:00.000Z', files: [] }), /: product widget does not satisfy the schema of a product \(field `artifacts`: .*\) — rebuild/],
    [(s) => (s.products[1].repoFiles = { 'LICENSE-HARDWARE': null }), /: product widget does not satisfy the schema of a product \(field `repoFiles\.LICENSE-HARDWARE`: unknown field\) — rebuild/],
    [(s) => (s.products[1].install = null), /: product widget does not satisfy the schema of a product \(field `install`: unknown field\) — rebuild/],
    // Its problems: of the model (problems.mjs), the severity their kind's.
    [(s) => delete s.problems, /: not a catalog snapshot \(products, problems, comparison\) — rebuild/],
    [(s) => delete s.comparison, /: not a catalog snapshot \(products, problems, comparison\) — rebuild/],
    [(s) => (s.problems[0].kind = 'skipped'), /: problem #1 is not a problem of the catalog \(unknown kind "skipped"\) — rebuild/],
    [(s) => (s.problems[0].severity = 'unpublished'), /: problem #1 is not a problem of the catalog \(severity "unpublished", the kind sheet-off-vocabulary is notice\) — rebuild/],
    [(s) => s.problems.push({ kind: 'sheet-field-left-out', severity: 'notice', repo: 'Widget', release: null, file: 'Assets/card.yml', field: 'tags', message: 'x' }), /: problem #\d+ is not a problem of the catalog \(severity "notice", the kind sheet-field-left-out is partial\) — rebuild/],
    [(s) => delete s.problems[0].field, /: problem #1 is not a problem of the catalog \(`release`, `file` and `field` must each be a text or null\) — rebuild/],
    [(s) => delete s.products[1].manual.tabs[0].files[0].markdown, /: product widget does not satisfy the schema of a product \(field `manual\.tabs\[0\]\.files\[0\]\.markdown`: .*\) — rebuild/],
    [(s) => (s.products[1].manual.tabs[0].files[0].lang = 'English'), /: product widget does not satisfy the schema of a product \(field `manual\.tabs\[0\]\.files\[0\]\.lang`: .*\) — rebuild/],
    [(s) => (s.products[1].manual.tabs[0].files = []), /: product widget does not satisfy the schema of a product \(field `manual\.tabs\[0\]\.files`: .*\) — rebuild/],
    [(s) => delete s.products[1].posterPath, /: product widget does not satisfy the schema of a product \(field `posterPath`: .*\) — rebuild/],
    // Without a poster, both its fields null (since contract 11), never absent nor another value.
    [(s) => delete s.products[1].posterFile, /: product widget does not satisfy the schema of a product \(field `posterFile`: .*\) — rebuild/],
    [(s) => (s.products[1].posterPath = 12), /: product widget does not satisfy the schema of a product \(field `posterPath`: .*\) — rebuild/],
    [(s) => (s.products[1].pages = '12'), /: product widget does not satisfy the schema of a product \(field `pages`: "12" is not a number\) — rebuild/],
    // A field of the organisation written by language (since contract 13): a table of languages, each value of its type.
    [(s) => (s.products[1].pages = { EN: 12 }), /: product widget does not satisfy the schema of a product \(field `pages\.EN`: "EN" is not a language tag .*\) — rebuild/],
    [(s) => (s.products[1].pages = { en: '12' }), /: product widget does not satisfy the schema of a product \(field `pages\.en`: "12" is not a number\) — rebuild/],
    [(s) => (s.products[1].slogan = 'x'), /: product widget does not satisfy the schema of a product \(field `slogan`: unknown field\) — rebuild/],
    [(s) => (s.products[1].status = 12), /: product widget does not satisfy the schema of a product \(field `status`: must be a non-empty text\) — rebuild/],
    [(s) => delete s.products[1].section, /: product widget does not satisfy the schema of a product \(field `section`: missing\) — rebuild/],
    [(s) => s.problems.push({ kind: 'sheet-fallback', severity: 'notice', repo: 'Widget', release: null, file: 'Assets/card.yml', field: 'status', message: 'x' }), /: problem #\d+ is not a problem of the catalog \(unknown kind "sheet-fallback"\) — rebuild/],
    [(s) => delete s.products[1].release, /: product widget does not satisfy the schema of a product \(field `release`: .*\) — rebuild/],
    // The natures of the base (catalog/natures.mjs): `kinds` a list of texts, `custom` a text, `url` and `docs` https:// URLs.
    [(s) => (s.products[1].kinds = 'hardware'), /: product widget does not satisfy the schema of a product \(field `kinds`: must be a list of natures \(\[\] for none\)\) — rebuild/],
    [(s) => (s.products[1].kinds = ['hardware', '']), /: product widget does not satisfy the schema of a product \(field `kinds\[1\]`: must be a non-empty text \(a nature\)\) — rebuild/],
    [(s) => (s.products[1].custom = 3), /: product widget does not satisfy the schema of a product \(field `custom`: must be a non-empty text \(the label of the nature custom\)\) — rebuild/],
    [(s) => (s.products[1].url = 'http://widget.example.org'), /: product widget does not satisfy the schema of a product \(field `url`: "http:\/\/widget\.example\.org" is not an https:\/\/ URL\) — rebuild/],
    [(s) => (s.products[1].docs = null), /: product widget does not satisfy the schema of a product \(field `docs`: null is not an https:\/\/ URL\) — rebuild/],
    // A name of the manual is any name of a file, never one with a `.` or a `/`.
    [(s) => (s.products[1].manual.tabs[0].id = 'intro.en'), /: product widget does not satisfy the schema of a product \(field `manual\.tabs\[0\]\.id`: .*\) — rebuild/],
    [(s) => (s.products[1].manual.tabs[0].id = ''), /: product widget does not satisfy the schema of a product \(field `manual\.tabs\[0\]\.id`: .*\) — rebuild/],
  ]) {
    assert.throws(() => readSnapshot(edited(edit), config), error, edit.toString());
    await assert.rejects(loadBuiltCatalog({ root, config, snapshotFile: edited(edit) }), error, `${edit}: the scripts after the build refuse it too`);
  }
  // No snapshot, or one to rebuild: the step to take, never a script of the site.
  const step = `(${SOURCE_VAR}=simulator|github)`;
  assert.throws(() => readSnapshot(join(root, 'none.json'), config), (e) => e.message.startsWith('no catalog snapshot at ') && e.message.endsWith(` — build the site first ${step}`) && !/npm/.test(e.message));
  assert.throws(() => readSnapshot(edited((s) => (s.contract = 5)), config), (e) => e.message.endsWith(` — rebuild the site ${step}`) && !/npm/.test(e.message));
  // A field of the organisation absent, a section or a status out of the vocabulary: a product the
  // build publishes (schema.mjs), read back as written.
  const loose = readSnapshot(edited((s) => (delete s.products[1].caseNumber, (s.products[1].status = 'shipped'), (s.products[1].section = 'Misc'))), config).products[1];
  assert.deepEqual([loose.slug, 'caseNumber' in loose, loose.status, loose.section], ['widget', false, 'shipped', 'Misc']);
  // The schema is the organisation's: another organisation's (Acme-Tools') refuses this organisation's product.
  assert.throws(() => readSnapshot(file, acmeConfig()), /: product gadget does not satisfy the schema of a product \(.*field `pages`: unknown field.*\) — rebuild/);
  rmSync(root, { recursive: true, force: true });
});

// 2 -------------------------------------------------------------------------------------------------
/** A product as the catalog assembles it: its name, its section, its release published at `at` (or none). */
const placed = (name, section, at = null) => ({ slug: name.toLowerCase(), name, section, release: at ? { tag: 'v1', publishedAt: at } : null });
/** Products of two sections, in no order: releases of three dates, names that differ in case. */
const UNORDERED = [
  placed('Echo', 'tools'),
  placed('Delta', 'parts'),
  placed('Charlie', 'tools', '2026-09-01T00:00:00.000Z'),
  placed('bravo', 'tools'),
  placed('Foxtrot', 'parts', '2026-08-01T00:00:00.000Z'),
  placed('Alpha', 'tools', '2026-10-01T00:00:00.000Z'),
  placed('Zulu', 'tools', '2026-01-01T00:00:00.000Z'),
];
const TWO_SECTIONS = [{ id: 'tools' }, { id: 'parts' }];
/** An organisation's order inside a section: the name, backwards. */
const BACKWARDS = (a, b) => b.name.localeCompare(a.name, 'en');
const slugsOf = (products) => products.map((p) => p.slug);

test('2. the order inside a section: the engine\'s default — the products with a release first, the latest on top, then those without, by name —, unless the organisation\'s interpretation declares its own (`compareInSection`); the sections keep the configuration\'s order', () => {
  // The default: release dates first (Zulu, the oldest, still before every product without a
  // release), then the names whatever their case (bravo before Echo); the sections in their order,
  // not the products'.
  const byDefault = ['alpha', 'charlie', 'zulu', 'bravo', 'echo', 'foxtrot', 'delta'];
  assert.deepEqual(slugsOf(assembleCatalog({ products: UNORDERED, sections: TWO_SECTIONS })), byDefault, 'the default');
  assert.deepEqual(slugsOf(assembleCatalog({ products: UNORDERED, sections: TWO_SECTIONS, order: null })), byDefault, 'no order of the organisation: the default');
  // The organisation's order replaces the default inside a section, and only there.
  assert.deepEqual(slugsOf(assembleCatalog({ products: UNORDERED, sections: TWO_SECTIONS, order: BACKWARDS })), ['zulu', 'echo', 'charlie', 'bravo', 'alpha', 'foxtrot', 'delta'], 'the name backwards, inside each section');
  assert.deepEqual(slugsOf(assembleCatalog({ products: UNORDERED, sections: [...TWO_SECTIONS].reverse(), order: BACKWARDS })), ['foxtrot', 'delta', 'zulu', 'echo', 'charlie', 'bravo', 'alpha'], 'the sections, in the order given: never the organisation\'s order');
  assert.throws(() => assembleCatalog({ products: UNORDERED, sections: TWO_SECTIONS, order: 'name' }), /catalog: the order inside a section is not a function/);
  assert.deepEqual(slugsOf(UNORDERED), ['echo', 'delta', 'charlie', 'bravo', 'foxtrot', 'alpha', 'zulu'], 'the products given are left as they were');
});

/** A root of the other organisation with two sections, five products, three releases; `reading`: its module of interpretation, or none. */
function orderedRoot(reading = null) {
  const root = mkdtempSync(join(tmpdir(), 'engine-order-'));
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

// 3 -------------------------------------------------------------------------------------------------
test('3. one order everywhere: the organisation\'s `compareInSection` orders the catalog the scripts after the build read (built.mjs: the README kit, the checks) and the one a site assembles from the snapshot, through the same function; without it, the default; one that is not a function fails the build, naming the module and the export', async () => {
  // Without an interpretation: the default, the sections of the configuration.
  const plain = orderedRoot();
  await readAndSnapshot({ root: plain, env: SIMULATOR });
  const byDefault = await loadBuiltCatalog({ root: plain });
  assert.deepEqual(byDefault.sections.map((s) => s.id), ['tools', 'parts']);
  assert.deepEqual(slugsOf(byDefault.products), ['alpha', 'charlie', 'bravo', 'foxtrot', 'delta'], 'the default');
  // With the organisation's order: the built catalog in its order, inside each section only.
  const root = orderedRoot(ORDERING);
  await readAndSnapshot({ root, env: SIMULATOR });
  const config = readConfig(root);
  const built = await loadBuiltCatalog({ root });
  assert.deepEqual(built.sections.map((s) => s.id), ['tools', 'parts'], 'the sections of the configuration');
  assert.deepEqual(slugsOf(built.products), ['charlie', 'bravo', 'alpha', 'foxtrot', 'delta'], 'the name backwards, inside each section');
  // A site's side: the products read back from the snapshot, the order of the same
  // loadInterpretation, assembled before the site's interpretation reads them.
  const interpretation = await loadInterpretation(config);
  assert.equal(typeof interpretation.compareInSection, 'function');
  const site = assembleCatalog({ products: readSnapshot(join(root, SNAPSHOT_FILE), config).products, sections: config.vocabulary.sections.map((id) => ({ id })), order: interpretation.compareInSection });
  assert.deepEqual(slugsOf(site), slugsOf(built.products), 'the same order on both sides');
  // The scripts pass that order to assembleCatalog.
  const scripts = withoutComments(readFileSync(join(ENGINE, 'catalog', 'built.mjs'), 'utf8'));
  assert.match(scripts, /const interpretation = await loadInterpretation\(config\);/);
  assert.match(scripts, /assembleCatalog\(\{ products: snapshot\.products, sections, order: interpretation\?\.compareInSection \}\)/, 'the scripts assemble with that order');
  assert.equal(scripts.match(/assembleCatalog\(/g).length, 1, 'one assembly for the scripts');
  // An order that is not a function: the organisation's error, the build fails naming the module and the export.
  const wrong = orderedRoot(ORDERING.replace(/export const compareInSection = .*/, "export const compareInSection = 'name';"));
  await assert.rejects(readAndSnapshot({ root: wrong, env: SIMULATOR }), /zurp-o-matic: `files\.interpretation`: lib\/reading\.mjs exports a `compareInSection` that is not a function/);
  assert.ok(!existsSync(join(wrong, SNAPSHOT_FILE)), 'nothing written');
  for (const r of [plain, root, wrong]) rmSync(r, { recursive: true, force: true });
});
