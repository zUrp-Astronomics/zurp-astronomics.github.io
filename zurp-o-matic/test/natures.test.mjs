// The natures of a project (catalog/natures.mjs): the four fields of the base that declare them and
// what they require (`kinds`, `custom`, `url`, `docs`: catalog/fields.mjs, catalog/schema.mjs), the
// engine's natures, which require nothing, and the organisation's requirements (`natures` of
// zurp-o-matic.yml), the notice of a requirement of a file of the manual out of its tabs (test 8),
// the evaluation — a pure
// function of a product as the snapshot keeps it —, and the build, which publishes the natures as
// written and notes what their declaration gets wrong and what they require that a product lacks,
// in the report it publishes, the projects of the nature `custom` grouped by their label.
//
// On Acme-Tools' configuration (the data set, support.mjs: its manual in hardware/manual/, its status
// published `done`, the file of the root it reads NOTICE.txt, its natures requiring what the engine
// required until 2026-12-03): a case its simulator does not hold is
// built in a temporary simulator (makeSim).
//
// Run with `node --test zurp-o-matic/test/*.test.mjs` from the site's root (support.mjs).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

import { parseConfig } from '../config.mjs';
import { BASE_SHEET_FIELDS, engineField } from '../catalog/fields.mjs';
import { CUSTOM_NATURE, DEFAULT_NATURES, NATURE_REASONS, NATURE_SEVERITIES, REQUIREMENT_FORMS, evaluateNatures, manualNamesRequired, vocabularyNotices } from '../catalog/natures.mjs';
import { readAndSnapshot, readSnapshot, repoProductsLoader, SNAPSHOT_FILE } from '../catalog/loader.mjs';
import { KINDS, STRICT_KINDS, failsStrict } from '../catalog/problems.mjs';
import { ANNOTATIONS_PER_STEP, catalogReport, customGroups, publishCatalogReport } from '../catalog/report.mjs';
import { simulatorBackend } from '../catalog/source.mjs';
import { ACME, ACME_SHEET, DATA, SIMULATOR, acmeConfig, acmeRepo, acmeRoot, buildSim, makeSim, md } from './support.mjs';

/** Acme-Tools' configuration, its `natures` (and more) edited by `edit(raw)`. */
const acmeWith = (edit = () => {}) => {
  const raw = structuredClone(ACME);
  edit(raw);
  return parseConfig(raw, { root: DATA });
};
/** Acme-Tools' sheet, with `more` (YAML lines) after its fields. */
const sheet = (more = '') => `${ACME_SHEET}${more}`;
/** The problems of `kind` of a snapshot, as [repo, field, message]. */
const of = (snapshot, kind) => snapshot.problems.filter((p) => p.kind === kind).map((p) => [p.repo, p.field, p.message]);
/** A product as the snapshot keeps it, of what the evaluation reads: `more` over a product with nothing. */
const product = (more = {}) => ({ slug: 'p', status: 'draft', manual: null, repoFiles: { 'NOTICE.txt': null }, ...more });
/** A manual as the snapshot keeps it: per name, its files, each `[lang, markdown]`. */
const manual = (byName) => ({
  tabs: Object.entries(byName).map(([id, files]) => ({ id, files: files.map(([lang, markdown]) => ({ lang, file: `hardware/manual/${id}.${lang}.md`, markdown, images: [] })) })),
  images: [],
});
/**
 * Acme-Tools' natures, as its zurp-o-matic.yml declares them: the requirements the engine held until
 * 2026-12-03 (hardware `assembly`, firmware `setup`, software `docs` or the field `docs`, web the
 * field `url`) — the engine's own require nothing.
 */
const ACME_NATURES = acmeConfig().natures;
/** The evaluation, as [reason, severity, nature, field] per finding. */
const evaluated = (p, natures = ACME_NATURES, released = 'done') => evaluateNatures(p, natures, released).map((f) => [f.reason, f.severity, f.nature, f.field]);

// 1 -------------------------------------------------------------------------------------------------
test('1. the four fields of the base: `kinds` a list of texts (empty included), `custom` a text, `url` and `docs` https:// URLs — optional, read and in the snapshot; a wrong type, an empty text or a URL not https:// leaves the field out, the product published, naming the field; none may be an organisation\'s field', async () => {
  assert.deepEqual(BASE_SHEET_FIELDS.slice(-4), ['kinds', 'custom', 'url', 'docs']);
  for (const name of ['kinds', 'custom', 'url', 'docs']) assert.match(engineField(name), /a field of the engine's base/, name);

  const sim = makeSim({
    full: acmeRepo(sheet('kinds: [hardware, custom]\ncustom: lens kit\nurl: https://full.example.org/\ndocs: https://docs.example.org/full\n')),
    empty: acmeRepo(sheet('kinds: []\n')),
    none: acmeRepo(),
    trimmed: acmeRepo(sheet("kinds: [' web ']\nurl: ' https://trimmed.example.org '\n")),
    // Each fault of type: the field is left out, the product published, the field named.
    kindsText: acmeRepo(sheet('kinds: hardware\n')),
    kindsEmptyItem: acmeRepo(sheet("kinds: [hardware, '']\n")),
    kindsNumber: acmeRepo(sheet('kinds: [3]\n')),
    customEmpty: acmeRepo(sheet("kinds: [custom]\ncustom: ''\n")),
    customNull: acmeRepo(sheet('kinds: [custom]\ncustom:\n')),
    customList: acmeRepo(sheet('kinds: [custom]\ncustom: [a]\n')),
    urlHttp: acmeRepo(sheet('kinds: [web]\nurl: http://http.example.org/\n')),
    urlRelative: acmeRepo(sheet('url: /page\n')),
    docsFtp: acmeRepo(sheet('docs: ftp://docs.example.org/\n')),
    docsNumber: acmeRepo(sheet('docs: 12\n')),
  });
  const { snapshot, root } = await buildSim(sim);
  const by = Object.fromEntries(snapshot.products.map((p) => [p.slug, p]));
  const faulty = ['customEmpty', 'customList', 'customNull', 'docsFtp', 'docsNumber', 'kindsEmptyItem', 'kindsNumber', 'kindsText', 'urlHttp', 'urlRelative'];
  assert.deepEqual(Object.keys(by).sort(), ['empty', 'full', 'none', 'trimmed', ...faulty.map((r) => r.toLowerCase())].sort());
  assert.deepEqual(of(snapshot, 'product-skipped'), [], 'an optional field of the base ill-formed skips nothing');
  for (const [repo, field] of faulty.map((r) => [r, r.match(/^[a-z]+/)[0]])) assert.ok(!(field in by[repo.toLowerCase()]), `${repo}: no \`${field}\` published`);
  assert.deepEqual([by.full.kinds, by.full.custom, by.full.url, by.full.docs], [['hardware', 'custom'], 'lens kit', 'https://full.example.org/', 'https://docs.example.org/full']);
  assert.deepEqual(by.empty.kinds, [], 'an empty list is a list: the product is published');
  assert.deepEqual([by.trimmed.kinds, by.trimmed.url], [['web'], 'https://trimmed.example.org'], 'texts trimmed');
  // Not written, a field is absent from the product, never null.
  for (const k of ['kinds', 'custom', 'url', 'docs']) assert.ok(!(k in by.none), `none: no \`${k}\``);
  for (const k of ['custom', 'url', 'docs']) assert.ok(!(k in by.empty), `empty: no \`${k}\``);
  // The order of the base: the sheet's fields, then the organisation's.
  const keys = Object.keys(by.full);
  assert.deepEqual(keys.slice(keys.indexOf('status'), keys.indexOf('status') + 5), ['status', 'kinds', 'custom', 'url', 'docs']);

  // In the snapshot, read back by the scripts after the build: as read.
  const back = Object.fromEntries(readSnapshot(join(root, SNAPSHOT_FILE), acmeConfig()).products.map((p) => [p.slug, p]));
  assert.deepEqual(back.full, by.full);
  assert.deepEqual(back.empty.kinds, []);

  const leftOut = of(snapshot, 'sheet-field-left-out');
  const at = (repo, field, text, top = field) => [repo, top, `repository ${repo} (hardware/product.yml): field \`${field}\`: ${text} — the field \`${top}\` is left out, the product is published without it`];
  assert.deepEqual(
    leftOut.sort((a, b) => a[0].localeCompare(b[0])),
    [
      at('customEmpty', 'custom', 'must be a non-empty text (the label of the nature custom)'),
      at('customList', 'custom', 'must be a non-empty text (the label of the nature custom)'),
      at('customNull', 'custom', 'must be a non-empty text (the label of the nature custom)'),
      at('docsFtp', 'docs', '"ftp://docs.example.org/" is not an https:// URL'),
      at('docsNumber', 'docs', '12 is not an https:// URL'),
      at('kindsEmptyItem', 'kinds[1]', 'must be a non-empty text (a nature)', 'kinds'),
      at('kindsNumber', 'kinds[0]', 'must be a non-empty text (a nature)', 'kinds'),
      at('kindsText', 'kinds', 'must be a list of natures ([] for none)'),
      at('urlHttp', 'url', '"http://http.example.org/" is not an https:// URL'),
      at('urlRelative', 'url', '"/page" is not an https:// URL'),
    ].sort((a, b) => a[0].localeCompare(b[0])),
  );
  rmSync(root, { recursive: true, force: true });
});

// 2 -------------------------------------------------------------------------------------------------
test('2. the engine\'s natures — hardware, firmware, software, web, custom — require nothing: a sheet declaring any of them, under a configuration without `natures`, meets them all, through the build too; the faults of declaration are said as before. The organisation declares what they require (Acme-Tools: hardware a file of the manual `assembly`, firmware `setup`, software `docs` or the field `docs`, web the field `url`) — a file of the manual counts delivered and not empty without its front matter, in one language', async () => {
  assert.deepEqual(DEFAULT_NATURES, {
    hardware: { requires: [] },
    firmware: { requires: [] },
    software: { requires: [] },
    web: { requires: [] },
    custom: { requires: [] },
  });
  assert.deepEqual(manualNamesRequired(DEFAULT_NATURES), [], 'the engine names no file of a manual');
  assert.ok(Object.isFrozen(DEFAULT_NATURES.software.requires), 'the engine\'s natures are never changed by a caller');
  assert.deepEqual([...REQUIREMENT_FORMS], ['manual', 'field', 'repoFile', 'anyOf']);
  // No configuration of the organisation's natures: every nature declared, nothing held, nothing required.
  const bare = acmeWith((c) => delete c.natures);
  assert.deepEqual(bare.natures, DEFAULT_NATURES);
  for (const status of ['draft', 'done']) {
    assert.deepEqual(evaluated(product({ status, kinds: ['hardware', 'firmware', 'software', 'web'] }), bare.natures), [], `${status}: nothing required`);
    assert.deepEqual(evaluated(product({ status, kinds: ['custom', 'web'], custom: 'lens kit' }), bare.natures), [], `${status}: custom requires nothing but its label`);
    // The faults of declaration depend on no requirement: said as before.
    assert.deepEqual(evaluated(product({ status, kinds: ['robto', 'web', 'web'] }), bare.natures), [['declaration', 'error', 'robto', 'kinds'], ['declaration', 'error', 'web', 'kinds']], status);
    assert.deepEqual(evaluated(product({ status, kinds: ['custom'] }), bare.natures), [['declaration', 'error', 'custom', 'custom']], status);
    assert.deepEqual(evaluated(product({ status, kinds: ['hardware'], custom: 'lens kit' }), bare.natures), [['declaration', 'error', 'custom', 'custom']], status);
    assert.deepEqual(evaluated(product({ status }), bare.natures), [['undeclared', 'warning', null, 'kinds']], status);
  }
  {
    // Through the build, without `natures`: a sheet of every nature, nothing of the manual, no field — no notice of a requirement.
    const { snapshot, root } = await buildSim(
      makeSim({ every: acmeRepo(sheet('kinds: [hardware, firmware, software, web]\n').replace('status: draft', 'status: done')), typo: acmeRepo(sheet('kinds: [hardwre]\n')) }),
      bare,
    );
    assert.deepEqual(snapshot.problems.filter((p) => p.kind.startsWith('nature-unmet')), [], 'no requirement of the engine');
    assert.deepEqual(of(snapshot, 'nature-notice').map(([repo, field]) => [repo, field]), [['typo', 'kinds']], 'a fault of declaration, as before');
    rmSync(root, { recursive: true, force: true });
  }

  // Acme-Tools declares the requirements the engine held until 2026-12-03, of each form but a file
  // of the root (the natures the tests add, `kit` and `robot`, require one: tests 3, 4 and 6).
  assert.deepEqual(ACME_NATURES, {
    hardware: { requires: [{ manual: 'assembly' }] },
    firmware: { requires: [{ manual: 'setup' }] },
    software: { requires: [{ anyOf: [{ manual: 'docs' }, { field: 'docs' }] }] },
    web: { requires: [{ field: 'url' }] },
    custom: { requires: [] },
  });

  // Through the read: what the snapshot carries is what the requirements see.
  const all = 'kinds: [hardware, firmware, software, web]\n';
  const sim = makeSim({
    // Every requirement met: each manual in one language (French for setup), docs by its file.
    met: acmeRepo(sheet(`${all}url: https://met.example.org/\n`), {
      'hardware/manual/assembly.en.md': md('## Build it'),
      'hardware/manual/setup.fr.md': md('## Flasher'),
      'hardware/manual/docs.en.md': md('## Docs'),
    }),
    // software by its field `docs`, no file.
    linked: acmeRepo(sheet('kinds: [software]\ndocs: https://docs.example.org/linked\n')),
    // Nothing met: an assembly that is only a front matter, a setup not UTF-8 (not delivered), docs blank.
    hollow: acmeRepo(sheet(all), {
      'hardware/manual/assembly.en.md': md(''),
      'hardware/manual/setup.en.md': Buffer.from([0x23, 0x20, 0xff, 0xfe]),
      'hardware/manual/docs.en.md': '   \n\n',
    }),
    custom: acmeRepo(sheet('kinds: [custom]\ncustom: lens kit\n')),
    // firmware alone: a setup in one language meets it; without a setup it is not met, a file of
    // another name (the flash it once was) counting for nothing.
    flashed: acmeRepo(sheet('kinds: [firmware]\n'), { 'hardware/manual/setup.en.md': md('## Flash it') }),
    unset: acmeRepo(sheet('kinds: [firmware]\n'), { 'hardware/manual/flash.en.md': md('## Flash it') }),
  });
  const { snapshot, root } = await buildSim(sim);
  const by = Object.fromEntries(snapshot.products.map((p) => [p.slug, p]));
  assert.deepEqual(Object.keys(by).sort(), ['custom', 'flashed', 'hollow', 'linked', 'met', 'unset']);
  assert.deepEqual(evaluated(by.met), []);
  assert.deepEqual(evaluated(by.linked), []);
  assert.deepEqual(evaluated(by.custom), [], 'custom requires nothing');
  assert.deepEqual(evaluated(by.flashed), [], 'firmware met by its setup');
  assert.deepEqual(
    evaluateNatures(by.unset, ACME_NATURES, 'done').map((f) => [f.nature, f.requirement]),
    [['firmware', { manual: 'setup' }]],
    'firmware without a setup: not met, its flash file delivered and counting for nothing',
  );
  assert.ok(by.unset.manual.tabs.some((t) => t.id === 'flash'), 'the flash file is delivered');
  assert.deepEqual(
    evaluateNatures(by.hollow, ACME_NATURES, 'done').map((f) => [f.nature, f.requirement]),
    [
      ['hardware', { manual: 'assembly' }],
      ['firmware', { manual: 'setup' }],
      ['software', { anyOf: [{ manual: 'docs' }, { field: 'docs' }] }],
      ['web', { field: 'url' }],
    ],
  );
  assert.ok(!by.hollow.manual.tabs.some((t) => t.id === 'setup'), 'the unreadable setup is not delivered');
  // Neither a missing requirement nor a declaration that is right is a problem of the build.
  assert.deepEqual(of(snapshot, 'nature-notice'), []);
  rmSync(root, { recursive: true, force: true });
});

// 3 -------------------------------------------------------------------------------------------------
test('3. `natures` of the configuration: optional — the engine\'s then, requiring nothing —; a nature added, a definition replaced, of every form of requirement (a file of the manual, a field, a file of `repoFiles`, one of several); a fault refused naming its key — an unknown form, a file of the root not read, `custom` redefined…', async () => {
  assert.deepEqual(acmeWith((c) => delete c.natures).natures, DEFAULT_NATURES, 'no `natures`: the engine\'s');
  assert.deepEqual(acmeWith((c) => (c.natures = {})).natures, DEFAULT_NATURES);
  const robot = { requires: [{ manual: 'build' }, { repoFile: 'NOTICE.txt' }, { anyOf: [{ field: 'tagline' }, { field: 'docs' }, { manual: 'howto' }] }] };
  const natures = acmeWith((c) => (c.natures = { hardware: { requires: [{ manual: 'setup' }] }, robot })).natures;
  assert.deepEqual(Object.keys(natures), ['hardware', 'firmware', 'software', 'web', 'custom', 'robot'], 'the engine\'s, in their order, then the organisation\'s');
  assert.deepEqual(natures.hardware, { requires: [{ manual: 'setup' }] }, 'replaced');
  assert.deepEqual(natures.robot, robot, 'added');
  assert.deepEqual(DEFAULT_NATURES.hardware, { requires: [] }, 'the engine\'s definition is not changed');
  assert.deepEqual(acmeWith((c) => (c.natures = { kit: { requires: [] } })).natures.kit, { requires: [] }, 'a nature that requires nothing');

  const nat = (n) => (c) => (c.natures = n);
  for (const [edit, error] of [
    [nat([]), /`natures`: must be a mapping of natures to their definition/],
    [nat(null), /`natures`: must be a mapping/],
    [nat({ custom: { requires: [{ manual: 'intro' }] } }), /`natures\.custom`: the nature of a project not encoded yet, requiring nothing but its label \(`custom` of the sheet\) — the engine's, never redefined/],
    [nat({ custom: { requires: [] } }), /`natures\.custom`: .*never redefined/],
    [nat({ Robot: { requires: [] } }), /`natures\.Robot`: not an identifier/],
    [nat({ robot: [{ manual: 'build' }] }), /`natures\.robot`: must be a mapping \(requires\)/],
    [nat({ robot: {} }), /`natures\.robot\.requires`: missing/],
    [nat({ robot: { requires: { manual: 'build' } } }), /`natures\.robot\.requires`: must be a list of requirements \(manual, field, repoFile, anyOf\)/],
    [nat({ robot: { requires: [], label: 'x' } }), /`natures\.robot\.label`: unknown key \(expected one of: requires\)/],
    [nat({ robot: { requires: ['build'] } }), /`natures\.robot\.requires\[0\]`: must be a mapping of one requirement/],
    [nat({ robot: { requires: [{ file: 'build' }] } }), /`natures\.robot\.requires\[0\]\.file`: unknown form of requirement \(expected one of: manual, field, repoFile, anyOf\)/],
    [nat({ robot: { requires: [{}] } }), /`natures\.robot\.requires\[0\]`: must hold one requirement \(manual, field, repoFile, anyOf\), not 0/],
    [nat({ robot: { requires: [{ manual: 'build', field: 'url' }] } }), /`natures\.robot\.requires\[0\]`: must hold one requirement .*, not 2 \(manual, field\) — several of which one is enough: `anyOf`/],
    [nat({ robot: { requires: [{ manual: 'build.en' }] } }), /`natures\.robot\.requires\[0\]\.manual`: "build\.en" is not the name of a file of the manual/],
    [nat({ robot: { requires: [{ manual: '' }] } }), /`natures\.robot\.requires\[0\]\.manual`: "" is not the name/],
    [nat({ robot: { requires: [{ field: 'colour' }] } }), /`natures\.robot\.requires\[0\]\.field`: "colour" is not a field of the sheet \(one of: name, section, status, poster, readmeImage, kinds, custom, url, docs, tagline, description, basedOn, accent\)/],
    [nat({ robot: { requires: [{ repoFile: 'LICENSE' }] } }), /`natures\.robot\.requires\[0\]\.repoFile`: "LICENSE" is not a file of `repoFiles` — the engine reads no other file of a member's root \(`repoFiles`: NOTICE\.txt\)/],
    [nat({ robot: { requires: [{ anyOf: [{ manual: 'build' }] }] } }), /`natures\.robot\.requires\[0\]\.anyOf`: must be a list of two requirements or more/],
    [nat({ robot: { requires: [{ anyOf: [{ manual: 'build' }, { file: 'x' }] }] } }), /`natures\.robot\.requires\[0\]\.anyOf\[1\]\.file`: unknown form of requirement/],
  ]) {
    assert.throws(() => acmeWith(edit), error, edit.toString());
  }
  // Without `repoFiles`, no file of the root can be required.
  assert.throws(() => acmeWith((c) => ((c.repoFiles = []), (c.natures = { robot: { requires: [{ repoFile: 'NOTICE.txt' }] } }))), /`natures\.robot\.requires\[0\]\.repoFile`: "NOTICE\.txt" is not a file of `repoFiles` .*\(`repoFiles`, none\)/);
  // Every fault in one message, as the rest of the configuration.
  assert.throws(() => acmeWith(nat({ custom: { requires: [] }, robot: { requires: [{ repoFile: 'LICENSE' }] } })), /`natures\.custom`: .*; `natures\.robot\.requires\[0\]\.repoFile`: /);
  // Through the build: the read of the catalog fails before any product is read.
  await assert.rejects(readAndSnapshot({ root: acmeRoot(nat({ custom: { requires: [] } })), env: SIMULATOR }), /zurp-o-matic: .*zurp-o-matic\.yml: `natures\.custom`: /);
});

// 4 -------------------------------------------------------------------------------------------------
test('4. the evaluation, a pure function of a product as the snapshot keeps it, the natures resolved and the status published: the faults of declaration an error whatever the status, no nature a warning whatever the status, a requirement not met an error at the status published and a warning otherwise — always a warning without a status published; an organisation\'s nature and definition included', () => {
  assert.deepEqual([...NATURE_SEVERITIES], ['error', 'warning']);
  assert.deepEqual([...NATURE_REASONS], ['declaration', 'undeclared', 'requirement']);
  for (const status of ['draft', 'done']) {
    // A nature unknown, one listed twice, custom without its label, a label without custom: errors.
    assert.deepEqual(evaluated(product({ status, kinds: ['robto'] })), [['declaration', 'error', 'robto', 'kinds']], status);
    assert.deepEqual(evaluated(product({ status, kinds: ['custom', 'custom'], custom: 'lens kit' })), [['declaration', 'error', 'custom', 'kinds']], status);
    assert.deepEqual(evaluated(product({ status, kinds: ['custom'] })), [['declaration', 'error', 'custom', 'custom']], status);
    assert.deepEqual(evaluated(product({ status, kinds: ['web'], url: 'https://x.example.org', custom: 'lens kit' })), [['declaration', 'error', 'custom', 'custom']], status);
    // No nature: absent, or empty — a warning; a label without a nature at all, an error too.
    assert.deepEqual(evaluated(product({ status })), [['undeclared', 'warning', null, 'kinds']], status);
    assert.deepEqual(evaluated(product({ status, kinds: [] })), [['undeclared', 'warning', null, 'kinds']], status);
    assert.deepEqual(evaluated(product({ status, custom: 'lens kit' })), [['declaration', 'error', 'custom', 'custom'], ['undeclared', 'warning', null, 'kinds']], status);
  }
  // A requirement not met: its severity is the status's.
  const bare = { kinds: ['hardware', 'web'] };
  assert.deepEqual(evaluated(product({ ...bare, status: 'done' })), [['requirement', 'error', 'hardware', null], ['requirement', 'error', 'web', null]], 'published: errors');
  assert.deepEqual(evaluated(product({ ...bare, status: 'draft' })), [['requirement', 'warning', 'hardware', null], ['requirement', 'warning', 'web', null]], 'not published: warnings');
  assert.deepEqual(evaluated(product({ ...bare, status: 'done' }), ACME_NATURES, null), [['requirement', 'warning', 'hardware', null], ['requirement', 'warning', 'web', null]], 'no status published: never an error');
  // custom with other natures: their requirements hold, custom adds none.
  assert.deepEqual(evaluated(product({ status: 'done', kinds: ['custom', 'web'], custom: 'lens kit' })), [['requirement', 'error', 'web', null]]);
  // A fault of declaration does not hide the requirements of the natures that are right.
  assert.deepEqual(evaluated(product({ status: 'done', kinds: ['web', 'robto'] })), [['declaration', 'error', 'robto', 'kinds'], ['requirement', 'error', 'web', null]]);

  // Each finding: its product, its reason, its severity, its message.
  const [finding] = evaluateNatures(product({ slug: 'widget', status: 'done', kinds: ['hardware'] }), ACME_NATURES, 'done');
  assert.deepEqual(finding, {
    product: 'widget',
    reason: 'requirement',
    severity: 'error',
    nature: 'hardware',
    field: null,
    requirement: { manual: 'assembly' },
    message: 'nature hardware: requires a file of the manual named `assembly` (`assembly.<lang>.md`, readable and not empty)',
  });
  assert.equal(evaluateNatures(product({ kinds: ['robto'] }), ACME_NATURES, 'done')[0].message, 'field `kinds`: unknown nature "robto" (expected one of: hardware, firmware, software, web, custom)');
  assert.equal(evaluateNatures(product({ kinds: ['custom'] }), ACME_NATURES, 'done')[0].message, 'field `custom`: `kinds` holds custom, and the sheet has no label for it (`custom: <what it is>`)');
  assert.equal(evaluateNatures(product({ kinds: ['web'], url: 'https://x.example.org', custom: 'lens kit' }), ACME_NATURES, 'done')[0].message, 'field `custom`: the label "lens kit" is written, and `kinds` does not hold custom');

  // An organisation's natures: one added (every form of requirement), one replaced.
  const natures = acmeWith((c) => (c.natures = { hardware: { requires: [{ manual: 'setup' }] }, robot: { requires: [{ manual: 'build' }, { repoFile: 'NOTICE.txt' }, { anyOf: [{ field: 'basedOn' }, { manual: 'howto' }] }] } })).natures;
  const robot = product({ status: 'done', kinds: ['robot', 'hardware'] });
  assert.deepEqual(
    evaluateNatures(robot, natures, 'done').map((f) => [f.reason, f.severity, f.nature, f.requirement]),
    [
      ['requirement', 'error', 'robot', { manual: 'build' }],
      ['requirement', 'error', 'robot', { repoFile: 'NOTICE.txt' }],
      ['requirement', 'error', 'robot', { anyOf: [{ field: 'basedOn' }, { manual: 'howto' }] }],
      ['requirement', 'error', 'hardware', { manual: 'setup' }],
    ],
  );
  assert.deepEqual(evaluated(robot, ACME_NATURES), [['declaration', 'error', 'robot', 'kinds'], ['requirement', 'error', 'hardware', null]], 'unknown to the natures of the configuration alone');
  const met = product({
    status: 'done',
    kinds: ['robot', 'hardware'],
    manual: manual({ build: [['fr', '## Construire']], howto: [['en', 'x']], setup: [['en', '## Setup']] }),
    repoFiles: { 'NOTICE.txt': 'Notice.' },
  });
  assert.deepEqual(evaluated(met, natures), [], 'every requirement met, the replaced definition\'s');
  assert.deepEqual(evaluated({ ...met, manual: manual({ build: [['fr', 'x']], setup: [['en', 'x']] }), basedOn: 'Widget' }, natures), [], 'one of several: the field');
  assert.deepEqual(evaluated({ ...met, manual: manual({ assembly: [['en', 'x']], build: [['fr', 'x']], howto: [['en', 'x']] }) }, natures), [['requirement', 'error', 'hardware', null]], 'replaced: `assembly` no longer meets hardware');
  // The manual: a file blank once its front matter is removed is no file; another language is one.
  assert.deepEqual(evaluated(product({ status: 'done', kinds: ['hardware'], manual: manual({ assembly: [['en', ' \n\n']] }) })), [['requirement', 'error', 'hardware', null]]);
  assert.deepEqual(evaluated(product({ status: 'done', kinds: ['hardware'], manual: manual({ assembly: [['en', ''], ['de', 'Bauen.']] }) })), []);
  // software: the file `docs`, or the field.
  assert.deepEqual(evaluated(product({ status: 'done', kinds: ['software'], manual: manual({ docs: [['en', 'x']] }) })), []);
  assert.deepEqual(evaluated(product({ status: 'done', kinds: ['software'], docs: 'https://docs.example.org' })), []);

  // Pure: its arguments frozen, nothing changed, the same answer twice.
  const freeze = (v) => (v && typeof v === 'object' ? (Object.values(v).forEach(freeze), Object.freeze(v)) : v);
  const frozen = freeze(structuredClone(robot));
  const frozenNatures = freeze(structuredClone(natures));
  const once = evaluateNatures(frozen, frozenNatures, 'done');
  assert.deepEqual(evaluateNatures(frozen, frozenNatures, 'done'), once);
  assert.equal(once.length, 4);
});

// 5 -------------------------------------------------------------------------------------------------
test('5. the build publishes the natures as written: a fault of their declaration is a notice of the report (`nature-notice`), never a skip nor a failure, strict mode included; no nature is not reported', async () => {
  assert.equal(KINDS['nature-notice'], 'notice');
  assert.ok(!STRICT_KINDS.includes('nature-notice') && !failsStrict({ kind: 'nature-notice' }));
  const sim = makeSim({
    typo: acmeRepo(sheet('status: done\nkinds: [hardwre, web, web]\n').replace('status: draft\n', '')),
    unlabelled: acmeRepo(sheet('kinds: [custom]\n')),
    labelled: acmeRepo(sheet('kinds: [hardware]\ncustom: lens kit\n')),
    // No nature: published, nothing said by the build (the upstream check's warning alone).
    plain: acmeRepo(),
  });
  for (const strict of [false, true]) {
    const { snapshot, root } = await buildSim(sim, { ...acmeConfig(), strict });
    const by = Object.fromEntries(snapshot.products.map((p) => [p.slug, p]));
    assert.deepEqual(Object.keys(by).sort(), ['labelled', 'plain', 'typo', 'unlabelled'], `strict ${strict}: every product published`);
    assert.deepEqual(by.typo.kinds, ['hardwre', 'web', 'web'], 'the natures as written');
    assert.deepEqual(by.unlabelled.kinds, ['custom']);
    const where = (repo) => `repository ${repo} (hardware/product.yml)`;
    assert.deepEqual(of(snapshot, 'nature-notice'), [
      ['labelled', 'custom', `${where('labelled')}: field \`custom\`: the label "lens kit" is written, and \`kinds\` does not hold custom`],
      ['typo', 'kinds', `${where('typo')}: field \`kinds\`: unknown nature "hardwre" (expected one of: hardware, firmware, software, web, custom)`],
      ['typo', 'kinds', `${where('typo')}: field \`kinds\`: nature "web" listed twice`],
      ['unlabelled', 'custom', `${where('unlabelled')}: field \`custom\`: \`kinds\` holds custom, and the sheet has no label for it (\`custom: <what it is>\`)`],
    ]);
    assert.deepEqual(
      snapshot.problems.filter((p) => p.kind === 'nature-notice').map((p) => [p.severity, p.file, p.release]),
      Array(4).fill(['notice', 'hardware/product.yml', null]),
    );
    assert.deepEqual(snapshot.problems.filter((p) => p.repo === 'plain'), [], 'no nature: nothing in the report');
    // The report: one warning each, a section of its own.
    const report = catalogReport(snapshot);
    for (const [, , message] of of(snapshot, 'nature-notice')) assert.ok(report.warnings.includes(`natures declared wrong (product published) — ${message}`), message);
    assert.match(report.markdown, /\n### Natures declared wrong \(the product is published with them as written\)\n\n- repository labelled /);
    // The snapshot written is read back, its notices of the model.
    assert.deepEqual(readSnapshot(join(root, SNAPSHOT_FILE), acmeConfig()).problems, snapshot.problems);
    assert.ok(JSON.parse(readFileSync(join(root, SNAPSHOT_FILE), 'utf8')).problems.some((p) => p.kind === 'nature-notice'));
    rmSync(root, { recursive: true, force: true });
  }
  assert.equal(CUSTOM_NATURE, 'custom');
});

// 6 -------------------------------------------------------------------------------------------------
test('6. a requirement of a nature not met is a notice of the build, in the words of the upstream check: `nature-unmet-blocking` at the status published (a warning of the check, as the others), `nature-unmet` at another or without one — of every form, never a skip nor a failure, strict mode included; in the report published, each its warning and its section, annotated under the cap', async () => {
  for (const kind of ['nature-unmet', 'nature-unmet-blocking']) {
    assert.equal(KINDS[kind], 'notice', kind);
    assert.ok(!STRICT_KINDS.includes(kind) && !failsStrict({ kind }), kind);
  }
  const natures = { kit: { requires: [{ repoFile: 'NOTICE.txt' }, { field: 'basedOn' }] } };
  const done = (more) => sheet(more).replace('status: draft', 'status: done');
  const assembly = { 'hardware/manual/assembly.en.md': md('## Step 1') };
  const repos = {
    // At the status published: the manual, one of several, a file of the root, a field.
    lacking: acmeRepo(done('kinds: [hardware, firmware]\n')),
    soft: acmeRepo(done('kinds: [software]\n')),
    kit: acmeRepo(done('kinds: [kit]\n')),
    // At another status: a field, the manual.
    web: acmeRepo(sheet('kinds: [web]\n')),
    // Every requirement met, no nature: nothing said.
    met: acmeRepo(done('kinds: [kit, hardware]\nbasedOn: The first kit.\n'), { 'NOTICE.txt': 'Notice.\n', ...assembly }),
    plain: acmeRepo(done('')),
  };
  // Enough of them for the annotations to pass the cap.
  for (let i = 1; i <= 9; i++) repos[`draft-${i}`] = acmeRepo(sheet('kinds: [hardware]\n'));
  const sim = makeSim(repos);
  const at = (repo, place, message) => `repository ${repo} (${place}): ${message}`;
  const ASSEMBLY = 'nature hardware: requires a file of the manual named `assembly` (`assembly.<lang>.md`, readable and not empty)';
  const expected = [
    ...Array.from({ length: 9 }, (_, i) => ['nature-unmet', `draft-${i + 1}`, null, null, at(`draft-${i + 1}`, 'hardware/manual/assembly.<lang>.md', ASSEMBLY)]),
    ['nature-unmet-blocking', 'kit', 'NOTICE.txt', null, at('kit', 'NOTICE.txt', 'nature kit: requires the file `NOTICE.txt` at the root of the repository')],
    ['nature-unmet-blocking', 'kit', 'hardware/product.yml', 'basedOn', at('kit', 'hardware/product.yml', 'nature kit: requires the field `basedOn` in the sheet')],
    ['nature-unmet-blocking', 'lacking', null, null, at('lacking', 'hardware/manual/assembly.<lang>.md', ASSEMBLY)],
    ['nature-unmet-blocking', 'lacking', null, null, at('lacking', 'hardware/manual/setup.<lang>.md', 'nature firmware: requires a file of the manual named `setup` (`setup.<lang>.md`, readable and not empty)')],
    [
      'nature-unmet-blocking',
      'soft',
      null,
      null,
      at('soft', 'hardware/manual/docs.<lang>.md or hardware/product.yml', 'nature software: requires one of: a file of the manual named `docs` (`docs.<lang>.md`, readable and not empty); or the field `docs` in the sheet'),
    ],
    ['nature-unmet', 'web', 'hardware/product.yml', 'url', at('web', 'hardware/product.yml', 'nature web: requires the field `url` in the sheet')],
  ];
  const unmet = (snapshot) =>
    snapshot.problems.filter((p) => p.kind.startsWith('nature-unmet')).map((p) => [p.kind, p.repo, p.file, p.field, p.message]);

  for (const strict of [false, true]) {
    const config = acmeWith((c) => ((c.natures = { ...c.natures, ...natures }), (c.strict = strict)));
    const { snapshot, root } = await buildSim(sim, config);
    assert.deepEqual(snapshot.products.map((p) => p.slug).sort(), Object.keys(repos).sort(), `strict ${strict}: every product published`);
    assert.deepEqual(unmet(snapshot), expected, `strict ${strict}`);
    assert.ok(snapshot.problems.every((p) => p.kind.startsWith('nature-unmet') && p.severity === 'notice'), 'nothing else said, all notices');
    // The snapshot written is read back, its notices of the model.
    assert.deepEqual(readSnapshot(join(root, SNAPSHOT_FILE), config).problems, snapshot.problems);

    // The report: one warning each, after its label; a section each, in the Markdown a deployment publishes.
    const report = catalogReport(snapshot);
    const BLOCKING = 'requirement of a nature not met, at the status published (product published)';
    const WARNING = 'requirement of a nature not met (product published)';
    assert.deepEqual(report.warnings, [
      ...expected.filter(([k]) => k === 'nature-unmet-blocking').map((e) => `${BLOCKING} — ${e[4]}`),
      ...expected.filter(([k]) => k === 'nature-unmet').map((e) => `${WARNING} — ${e[4]}`),
    ]);
    const section = (title, kind) => `\n### ${title}\n\n${expected.filter(([k]) => k === kind).map((e) => `- ${e[4]}\n`).join('')}\n`;
    assert.ok(report.markdown.includes(section('Requirements of natures not met — the project is at the status published (the product is published)', 'nature-unmet-blocking')), report.markdown);
    assert.ok(report.markdown.includes(section('Requirements of natures not met — the project is not at the status published, or none is (the product is published)', 'nature-unmet')), report.markdown);
    assert.ok(!/blocking|fails/.test(report.markdown), 'no label says the check blocks or fails on a nature');

    // Published as a deployment publishes it: the file holds every one; the annotations, under the
    // cap, the first ones and the count of the others naming the report published.
    assert.ok(report.published, 'a build names the report its deployment publishes');
    const file = join(root, 'report.md');
    const log = [];
    publishCatalogReport(report, { env: { GITHUB_ACTIONS: 'true' }, log: (l) => log.push(l), file });
    assert.equal(readFileSync(file, 'utf8'), report.markdown);
    const annotations = log.filter((l) => l.startsWith('::warning '));
    assert.equal(annotations.length, ANNOTATIONS_PER_STEP);
    assert.ok(expected.length > ANNOTATIONS_PER_STEP, 'the case passes the cap');
    assert.ok(annotations.at(-1).endsWith(`all ${expected.length}, each in full, are in the report the deployment publishes, ${report.published}`), annotations.at(-1));
    for (const w of report.warnings) assert.ok(log.includes(`  ${w}`), `the log holds ${w}`);
    rmSync(root, { recursive: true, force: true });
  }

  // Without a status published, none is at it: each a `nature-unmet`.
  const free = acmeWith((c) => ((c.natures = { ...c.natures, ...natures }), delete c.readmeKit));
  const { snapshot, root } = await buildSim(sim, free);
  assert.deepEqual(unmet(snapshot), expected.map(([, ...rest]) => ['nature-unmet', ...rest]));
  rmSync(root, { recursive: true, force: true });
});

// 7 -------------------------------------------------------------------------------------------------
test('7. the report groups the projects of the nature `custom` by their label: each label once, in order, its products in the catalog\'s order, those without a label last — in the log and in the Markdown, after the products; no `custom`, nothing added', async () => {
  const sim = makeSim({
    alpha: acmeRepo(sheet('kinds: [custom]\ncustom: lens kit\n')),
    bravo: acmeRepo(sheet('kinds: [custom, web]\ncustom: a mount\nurl: https://bravo.example.org/\n')),
    charlie: acmeRepo(sheet("kinds: [custom]\ncustom: ' lens kit '\n").replace('name: Gizmo', 'name: Lens Two')),
    delta: acmeRepo(sheet('kinds: [custom]\n')),
    echo: acmeRepo(sheet('kinds: [hardware]\n'), { 'hardware/manual/assembly.en.md': md('## Step 1') }),
    foxtrot: acmeRepo(),
  });
  const { snapshot, root } = await buildSim(sim);
  assert.deepEqual(
    customGroups(snapshot.products).map((g) => [g.label, g.products.map((p) => p.slug)]),
    [
      ['a mount', ['bravo']],
      ['lens kit', ['alpha', 'charlie']],
      ['without a label (a notice below)', ['delta']],
    ],
  );
  const report = catalogReport(snapshot);
  assert.ok(
    report.markdown.includes(
      '\n### Projects of the nature `custom`, by label\n\n- a mount: Gizmo (`bravo`)\n- lens kit: Gizmo (`alpha`), Lens Two (`charlie`)\n- without a label (a notice below): Gizmo (`delta`)\n\n',
    ),
    report.markdown,
  );
  // After the table of the products, before the problems.
  assert.ok(report.markdown.indexOf('| Product | Slug |') < report.markdown.indexOf('### Projects of the nature `custom`'));
  assert.ok(report.markdown.indexOf('### Projects of the nature `custom`') < report.markdown.indexOf('### Natures declared wrong'));
  const products = report.lines.findIndex((l) => l.startsWith('  alpha '));
  assert.deepEqual(report.lines.slice(products + 6, products + 9), ['  custom, a mount: bravo', '  custom, lens kit: alpha, charlie', '  custom, without a label (a notice below): delta']);
  assert.match(report.lines[products + 9], /^  natures declared wrong \(product published\) — repository delta /);
  // The label without its `custom` (a notice) is no project of the nature.
  assert.deepEqual(customGroups([{ slug: 'x', name: 'X', kinds: ['web'], custom: 'lens kit' }]), []);
  rmSync(root, { recursive: true, force: true });

  const none = await buildSim(makeSim({ echo: acmeRepo(sheet('kinds: [hardware]\n'), { 'hardware/manual/assembly.en.md': md('## Step 1') }), foxtrot: acmeRepo() }));
  const plain = catalogReport(none.snapshot);
  assert.doesNotMatch(plain.markdown, /Projects of the nature/);
  assert.ok(!plain.lines.some((l) => l.startsWith('  custom, ')));
  rmSync(none.root, { recursive: true, force: true });
});

// 8 -------------------------------------------------------------------------------------------------
test('8. a requirement of a file of the manual that is none of `vocabulary.manualTabs` is a notice of the build, naming the nature, the file and the tabs — through `anyOf` too, each name once per nature; a field or a file of the root never; the configuration accepted, the build passing, strict mode included, nothing of it in the snapshot; in the log of the Astro build; without `manualTabs`, none', async () => {
  const tabs = ['intro', 'build', 'setup', 'howto'];
  assert.deepEqual(acmeConfig().vocabulary.manualTabs, tabs, 'Acme-Tools\' tabs');
  const said = (nature, manual, list = tabs) =>
    `\`natures.${nature}\`: requires a file of the manual named \`${manual}\`, which is none of \`vocabulary.manualTabs\` (${list.join(', ')}) — a member is asked for a page its site shows no tab of; the requirement is kept`;
  // Acme-Tools' own declaration: `assembly`, and `docs` in an `anyOf`, are none of its tabs; `setup` is one.
  assert.deepEqual(vocabularyNotices(ACME_NATURES, tabs), [
    { nature: 'hardware', manual: 'assembly', message: said('hardware', 'assembly') },
    { nature: 'software', manual: 'docs', message: said('software', 'docs') },
  ]);
  // An `anyOf` nested in another, a name twice in a nature (said once), two natures naming the same file (each said).
  const natures = {
    ...DEFAULT_NATURES,
    robot: { requires: [{ manual: 'build' }, { anyOf: [{ repoFile: 'NOTICE.txt' }, { anyOf: [{ manual: 'wiring' }, { field: 'url' }] }] }, { manual: 'wiring' }] },
    kit: { requires: [{ manual: 'wiring' }, { field: 'docs' }, { repoFile: 'NOTICE.txt' }] },
  };
  assert.deepEqual(vocabularyNotices(natures, tabs).map((n) => [n.nature, n.manual]), [['robot', 'wiring'], ['kit', 'wiring']]);
  // Every file named among the tabs, or no requirement of the manual: none.
  assert.deepEqual(vocabularyNotices(ACME_NATURES, [...tabs, 'assembly', 'docs']), []);
  assert.deepEqual(vocabularyNotices(DEFAULT_NATURES, tabs), [], 'the engine\'s natures name no file');
  // Without `manualTabs` there is nothing to compare with: none.
  for (const none of [[], undefined, null]) assert.deepEqual(vocabularyNotices(ACME_NATURES, none), [], `manualTabs ${JSON.stringify(none)}`);

  // Through the build: the configuration accepted (read by acmeConfig above), the product published,
  // the notices beside the snapshot — never in it: they are the configuration's, no member's.
  const sim = makeSim({ widget: acmeRepo(sheet('kinds: [hardware]\n').replace('status: draft', 'status: done'), { 'hardware/manual/assembly.en.md': md('## Step 1') }) });
  const build = async (config) => {
    const root = mkdtempSync(join(tmpdir(), 'engine-notices-'));
    const out = await readAndSnapshot({ root, env: SIMULATOR, config, backend: simulatorBackend(sim, { org: config.org }) });
    rmSync(root, { recursive: true, force: true });
    return out;
  };
  for (const strict of [false, true]) {
    const { snapshot, notices } = await build({ ...acmeConfig(), strict });
    assert.deepEqual(notices, [`zurp-o-matic.yml: ${said('hardware', 'assembly')}`, `zurp-o-matic.yml: ${said('software', 'docs')}`], `strict ${strict}`);
    assert.deepEqual(snapshot.products.map((p) => p.slug), ['widget'], `strict ${strict}: published`);
    assert.deepEqual(snapshot.problems, [], `strict ${strict}: its requirement met, nothing in the snapshot`);
  }
  // Without `manualTabs`, none; an organisation whose requirements name its tabs, none.
  const acme = acmeConfig();
  assert.deepEqual((await build({ ...acme, vocabulary: { ...acme.vocabulary, manualTabs: [] } })).notices, []);
  const coherent = acmeWith((c) => (c.natures = { ...c.natures, hardware: { requires: [{ manual: 'build' }] }, software: { requires: [{ anyOf: [{ manual: 'howto' }, { field: 'docs' }] }] } }));
  assert.deepEqual((await build(coherent)).notices, []);

  // In the log of the Astro build (the loader of the site's collection): each a warning.
  const root = acmeRoot();
  const warned = [];
  const before = { ...process.env };
  Object.assign(process.env, SIMULATOR);
  try {
    await repoProductsLoader().load({
      store: { clear() {}, set() {} },
      parseData: async ({ data }) => data,
      logger: { warn: (line) => warned.push(line), info() {} },
      config: { root: pathToFileURL(`${root}/`) },
    });
  } finally {
    for (const k of Object.keys(SIMULATOR)) if (k in before) process.env[k] = before[k];
    else delete process.env[k];
  }
  for (const n of vocabularyNotices(ACME_NATURES, tabs)) assert.ok(warned.includes(`zurp-o-matic.yml: ${n.message}`), `warned: ${n.message}\n${warned.join('\n')}`);
  rmSync(root, { recursive: true, force: true });
});

// 9 -------------------------------------------------------------------------------------------------
test('9. a nature that requires the field `readmeImage` is met by a product that has the image, not met by one without it, or whose image is left out', async () => {
  const config = acmeWith((c) => (c.natures = { app: { requires: [{ field: 'readmeImage' }] } }));
  const sim = makeSim({
    gone: acmeRepo(sheet('kinds: [app]\nreadmeImage: gone.png\n')),
    lacking: acmeRepo(sheet('kinds: [app]\n')),
    met: acmeRepo(sheet('kinds: [app]\nreadmeImage: poster.png\n')),
  });
  const { snapshot } = await buildSim(sim, config);
  const unmet = 'nature app: requires the field `readmeImage` in the sheet';
  assert.deepEqual(of(snapshot, 'nature-unmet'), ['gone', 'lacking'].map((repo) => [repo, 'readmeImage', `repository ${repo} (hardware/product.yml): ${unmet}`]));
});
