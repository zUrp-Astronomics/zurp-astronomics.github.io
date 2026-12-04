// Fields written by language, end to end: a field of the organisation written as a table of
// languages in a sheet (catalog/languages.mjs, catalog/schema.mjs) — every type, well and ill-formed,
// an `opaque` one whose keys are its own words —, delivered as written in the snapshot (contract
// 13), read by the check of a member as by the build, written by the README kit in every language or
// in one (readme-kit.mjs, `{{#inLang}}`); and the language of a page (lang/page.mjs): the versions a
// page places, the value of an output that cannot change, the head it holds — the script played on a
// page made for the occasion (no browser here: its document is a fake, its <style> read by a matcher
// of the selectors it writes).
//
// The organisations are fictive: Other-Org (support.mjs) with two fields more, a text and an opaque
// one; Acme-Tools for the check of a member and the README kit.
//
// Run with `node --test zurp-o-matic/test/*.test.mjs` from the site's root (support.mjs).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { runInNewContext } from 'node:vm';
import yaml from 'js-yaml';

import { CONFIG_FILE, readConfig } from '../config.mjs';
import { readSheet } from '../catalog/schema.mjs';
import { LANG_TAG, isLangTag, langEntries } from '../catalog/languages.mjs';
import { MANUAL_LANG_TAG } from '../catalog/manual.mjs';
import { SNAPSHOT_CONTRACT, SNAPSHOT_FILE, readAndSnapshot, readSnapshot } from '../catalog/loader.mjs';
import { KIT_DIR } from '../kit-urls.mjs';
import { bundleCheck } from '../member-check/bundle.mjs';
import { KIT_VAR } from '../member-check/check.mjs';
import { LANG_ATTRIBUTES, LANG_BOOT, LANG_STORAGE_KEY, LANG_STYLE, fixedValue, langAttributes, langHead, langVersions, pageLangs } from '../lang/page.mjs';
import { ACME, ACME_SHEET, ENGINE, OTHER, PNG, SIMULATOR, acmeRepo, acmeRoot, buildSim, makeSim, sheetOf } from './support.mjs';

/** Other-Org's fields, and two more: a text and an opaque datum, both optional. */
const FIELDS = { ...OTHER.sheetFields, motto: { type: 'text', optional: true }, data: { type: 'opaque', optional: true } };

/** A site root of Other-Org with FIELDS: its members `{ name: sheet }`, each with its poster. */
function otherWith(sheets) {
  const root = mkdtempSync(join(tmpdir(), 'engine-langs-'));
  writeFileSync(join(root, CONFIG_FILE), yaml.dump({ ...OTHER, sheetFields: FIELDS }));
  for (const [name, sheet] of Object.entries(sheets)) {
    mkdirSync(join(root, 'sim', 'repos', name, 'Assets'), { recursive: true });
    writeFileSync(join(root, 'sim', 'repos', name, 'Assets', 'card.yml'), sheet);
    writeFileSync(join(root, 'sim', 'repos', name, 'Assets', 'pic.png'), PNG);
  }
  return root;
}
const CONFIG = readConfig(otherWith({}));
/** A sheet of Other-Org read by the engine (readSheet), its fields `more` added to a valid one. */
const read = (more) => readSheet(yaml.load(sheetOf(more)), CONFIG);

// 1 -------------------------------------------------------------------------------------------------
test('1. a field of the organisation is written as before or as a table of languages, of every type — text (its pattern), number, list, opaque —; the table is delivered as written, in its order, each value as its type reads it; a value written once is delivered as it is, without a language', () => {
  assert.equal(MANUAL_LANG_TAG, LANG_TAG, 'one form of a language tag: the manual\'s and the sheet\'s');
  const once = read({ motto: '  Hello  ', data: 'as is' });
  assert.deepEqual([once.leftOut, once.ignored, once.missing], [[], [], []]);
  assert.deepEqual([once.fields.pages, once.fields.caseNumber, once.fields.motto, once.fields.data], [12, 'ZE-0042', 'Hello', 'as is'], 'written once: as before');
  assert.equal(langEntries(once.fields.motto), null, 'no language: the engine never guesses one');

  const cases = [
    ['motto', { fr: '  Bonjour  ', en: 'Hello', 'pt-BR': 'Olá', 'zh-Hant': '你好', 'es-419': 'Hola' }, { fr: 'Bonjour', en: 'Hello', 'pt-BR': 'Olá', 'zh-Hant': '你好', 'es-419': 'Hola' }],
    ['caseNumber', { en: 'ZE-0001', fr: 'ZE-0002' }, { en: 'ZE-0001', fr: 'ZE-0002' }],
    ['pages', { de: 12, en: 14 }, { de: 12, en: 14 }],
    ['tags', { en: ['one', ' two '], fr: ['un'] }, { en: ['one', 'two'], fr: ['un'] }],
    ['data', { en: { conditions: 1 }, fr: [1, 2] }, { en: { conditions: 1 }, fr: [1, 2] }],
  ];
  for (const [field, written, delivered] of cases) {
    const r = read({ [field]: written });
    assert.deepEqual([r.problems, r.leftOut, r.ignored, r.missing], [[], [], [], []], `${field}: no notice`);
    assert.deepEqual(r.fields[field], delivered, `${field}: delivered as written`);
    assert.deepEqual(Object.keys(r.fields[field]), Object.keys(written), `${field}: in the order the sheet writes`);
    assert.deepEqual(langEntries(r.fields[field])?.map(([l]) => l), Object.keys(written), `${field}: read back as a table of languages`);
  }
  // A list written once and a number written once: as before.
  assert.deepEqual(read({ tags: ['a'] }).fields.tags, ['a']);
  assert.equal(langEntries(read({ tags: ['a'] }).fields.tags), null);
  assert.equal(langEntries(12), null);
  assert.deepEqual(['en', 'pt-BR', 'zh-Hant', 'es-419', 'EN', 'en-us', 'english', '', 'e'].map(isLangTag), [true, true, true, true, false, false, false, false, false]);
});

// 2 -------------------------------------------------------------------------------------------------
test('2. a table of languages ill-formed — a key that is no language tag, a value off its type or its pattern, an empty table — leaves the field out, said by the build (`sheet-field-left-out`), the product published; for an opaque field a mapping is a table only when every key is a language tag: one of ordinary keys is the value itself, delivered as written, never left out', async () => {
  const leftOut = (more) => {
    const r = read(more);
    assert.deepEqual(r.problems, []);
    return { texts: r.leftOut.map((n) => n.text), fields: r.fields };
  };
  for (const [more, field, text] of [
    [{ motto: { EN: 'Hello' } }, 'motto', 'field `motto.EN`: "EN" is not a language tag'],
    [{ motto: { en: 'Hello', note: 'x' } }, 'motto', 'field `motto.note`: "note" is not a language tag'],
    [{ motto: {} }, 'motto', 'field `motto`: is an empty table of languages'],
    [{ motto: { en: '  ' } }, 'motto', 'field `motto.en`: must be a non-empty text'],
    [{ caseNumber: { en: 'ZE-0001', fr: 'nope' } }, 'caseNumber', 'field `caseNumber.fr`: "nope" is not a case number ZE-nnnn'],
    [{ pages: { en: 'twelve' } }, 'pages', 'field `pages.en`: "twelve" is not a number'],
    [{ tags: { en: [] } }, 'tags', 'field `tags.en`: must hold at least one item'],
    [{ tags: { en: [1] } }, 'tags', 'field `tags.en[0]`: must be a non-empty text'],
  ]) {
    const { texts, fields } = leftOut(more);
    assert.equal(texts.length, 1, JSON.stringify(more));
    assert.ok(texts[0].startsWith(text), `${texts[0]} — expected ${text}`);
    assert.ok(texts[0].endsWith(`— the field \`${field}\` is left out, the product is published without it`), texts[0]);
    assert.ok(!(field in fields), `${field}: left out`);
  }
  // Opaque: ordinary keys (an organisation's own words), keys of both kinds, an empty mapping — the value, as written.
  for (const data of [{ conditions: { machine: 'x' }, results: [] }, { en: 1, note: 2 }, {}, { EN: 'x' }]) {
    const r = read({ data });
    assert.deepEqual([r.leftOut, r.fields.data], [[], data], JSON.stringify(data));
    assert.equal(langEntries(r.fields.data), null, `${JSON.stringify(data)}: not a table of languages`);
  }

  // Through the build: the product published without the field, the notice of its kind naming it.
  const root = otherWith({ Widget: sheetOf({ motto: { en: 'Hello', EN: 'Hello' } }) });
  const { snapshot } = await readAndSnapshot({ root, env: SIMULATOR });
  assert.deepEqual(snapshot.products.map((p) => [p.slug, 'motto' in p]), [['widget', false]]);
  assert.deepEqual(
    snapshot.problems.map((p) => [p.kind, p.repo, p.field]),
    [['sheet-field-left-out', 'Widget', 'motto']],
  );
  rmSync(root, { recursive: true, force: true });
});

// 3 -------------------------------------------------------------------------------------------------
test('3. the snapshot (contract 13) keeps a table of languages as the sheet writes it, and reads it back; a field written once stays as it is', async () => {
  const root = otherWith({
    Widget: sheetOf({ motto: { fr: 'Bonjour', en: 'Hello' }, tags: { en: ['one'], de: ['eins'] }, data: { en: { a: 1 } } }),
    Gadget: sheetOf({ name: 'Gadget', motto: 'Plain', data: { conditions: 1 } }),
  });
  const { snapshot } = await readAndSnapshot({ root, env: SIMULATOR });
  assert.equal(SNAPSHOT_CONTRACT, 13);
  assert.equal(snapshot.contract, 13);
  const written = JSON.parse(readFileSync(join(root, SNAPSHOT_FILE), 'utf8')).products.find((p) => p.slug === 'widget');
  assert.deepEqual([written.motto, Object.keys(written.motto)], [{ fr: 'Bonjour', en: 'Hello' }, ['fr', 'en']], 'in the file, as written');
  const back = readSnapshot(join(root, SNAPSHOT_FILE), readConfig(root)).products;
  const pick = (p) => [p.slug, p.motto, p.tags ?? null, p.data];
  assert.deepEqual(back.map(pick), [
    ['gadget', 'Plain', null, { conditions: 1 }],
    ['widget', { fr: 'Bonjour', en: 'Hello' }, { en: ['one'], de: ['eins'] }, { en: { a: 1 } }],
  ]);
  assert.deepEqual(Object.keys(back[1].motto), ['fr', 'en'], 'its order');
  assert.deepEqual(snapshot.problems, []);
  rmSync(root, { recursive: true, force: true });
});

// 4 -------------------------------------------------------------------------------------------------
test('4. the check of a member reads a sheet written by language with the build\'s code and says the same: a table well formed passes, nothing said of it; one ill-formed is the build\'s notice word for word, a warning', async () => {
  const box = mkdtempSync(join(tmpdir(), 'member-check-langs-'));
  const check = join(box, 'check.mjs');
  await bundleCheck(check);
  mkdirSync(join(box, 'org'));
  const config = join(box, 'org', CONFIG_FILE);
  writeFileSync(config, yaml.dump(ACME));
  const written = ACME_SHEET.replace('tagline: A gizmo.', 'tagline:\n  en: A gizmo.\n  fr: Un bidule.').replace('description:\n  - First paragraph.', 'description:\n  fr: [Premier paragraphe.]\n  en: [First paragraph.]');
  const wrong = ACME_SHEET.replace('tagline: A gizmo.', 'tagline:\n  en: A gizmo.\n  French: Un bidule.');
  assert.notEqual(written, ACME_SHEET);
  assert.notEqual(wrong, ACME_SHEET);
  const sim = makeSim({ bilingual: acmeRepo(written), wrong: acmeRepo(wrong) });
  const run = (name) => {
    const r = spawnSync(process.execPath, [check, '--config', config, '--kit', join(box, 'no-kit'), '--root', join(sim, 'repos', name)], { cwd: box, encoding: 'utf8', env: { ...process.env, [KIT_VAR]: '' } });
    return { code: r.status, lines: r.stdout.split('\n').filter(Boolean) };
  };
  const fieldLines = (r) => r.lines.filter((l) => /field `(tagline|description)/.test(l));
  const bilingual = run('bilingual');
  assert.deepEqual([bilingual.code, fieldLines(bilingual)], [0, []], bilingual.lines.join('\n'));
  // The build, on the same repositories.
  const { snapshot, root } = await buildSim(sim);
  assert.deepEqual(snapshot.products.find((p) => p.slug === 'bilingual').tagline, { en: 'A gizmo.', fr: 'Un bidule.' });
  const notice = snapshot.problems.filter((p) => p.repo === 'wrong' && p.field === 'tagline').map((p) => p.message);
  assert.equal(notice.length, 1);
  assert.match(notice[0], /field `tagline\.French`: "French" is not a language tag/);
  const wrongRun = run('wrong');
  assert.deepEqual([wrongRun.code, fieldLines(wrongRun)], [0, [`warning: ${notice[0]}`]], 'a warning, the build\'s words');
  rmSync(box, { recursive: true, force: true });
  rmSync(root, { recursive: true, force: true });
});

// 5 -------------------------------------------------------------------------------------------------
test('5. the README kit writes a field written by language in every language, in the sheet\'s order, a list item by item — never [object Object] —; {{#inLang}}<lang>|…{{/inLang}} writes it in one, or in its first language when it has not that one; a value written once is written as before, in every case; a tag that is no language tag fails the kit', async () => {
  const kit = (projects) => {
    const root = acmeRoot(
      (c) => (c.files.readmeKitTemplates = 'kit'),
      (sim) => {
        const sheet = join(sim, 'repos', 'Anvil', 'hardware', 'product.yml');
        const text = readFileSync(sheet, 'utf8');
        const next = text
          .replace('tagline: A bench anvil you bolt down.', 'tagline:\n  en: A bench anvil you bolt down.\n  fr: Une enclume d\'établi.')
          .replace('description:\n  - Forged, then ground flat.\n  - Its horn takes a bend; its face takes a blow.', "description:\n  fr: ['Forgée, puis rectifiée.']\n  en: ['Forged, then ground flat.', 'Its horn takes a bend.']");
        assert.notEqual(next, text);
        writeFileSync(sheet, next);
      },
    );
    mkdirSync(join(root, 'kit'));
    writeFileSync(join(root, 'kit', 'projects-table.md'), `---\nTemplate: ours\n---\n\n${projects}`);
    return root;
  };
  const projects = '{{#products}}\n* {{name}}: {{tagline}} | {{#description}}[{{.}}]{{/description}} | fr: {{#inLang}}fr|{{tagline}} {{#description}}[{{.}}]{{/description}}{{/inLang}} | de: {{#inLang}}de|{{tagline}}{{/inLang}}\n{{/products}}\n';
  const root = kit(projects);
  await readAndSnapshot({ root, env: SIMULATOR });
  const r = spawnSync(process.execPath, [join(ENGINE, 'readme-kit.mjs'), '--root', root], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  const org = readFileSync(join(root, KIT_DIR, 'profile', 'README.md'), 'utf8');
  assert.ok(!org.includes('[object Object]'), org);
  const line = (name) => org.split('\n').find((l) => l.startsWith(`* ${name}:`));
  assert.equal(
    line('Anvil'),
    "* Anvil: A bench anvil you bolt down. / Une enclume d'établi. | [Forgée, puis rectifiée.][Forged, then ground flat.][Its horn takes a bend.] | fr: Une enclume d'établi. [Forgée, puis rectifiée.] | de: A bench anvil you bolt down.",
    'every language, in the sheet\'s order; one language; the first language for one it has not',
  );
  assert.equal(line('Lantern'), '* Lantern: A lantern that runs on anything. | [One wick, one glass, one hook.] | fr: A lantern that runs on anything. [One wick, one glass, one hook.] | de: A lantern that runs on anything.', 'written once: the same in every language');
  rmSync(root, { recursive: true, force: true });

  const bad = kit('{{#products}}{{#inLang}}French|{{tagline}}{{/inLang}}{{/products}}\n');
  await readAndSnapshot({ root: bad, env: SIMULATOR });
  const failed = spawnSync(process.execPath, [join(ENGINE, 'readme-kit.mjs'), '--root', bad], { encoding: 'utf8' });
  assert.notEqual(failed.status, 0);
  assert.match(failed.stderr, /\{\{#inLang\}\}French\|.* does not start with a language tag/);
  rmSync(bad, { recursive: true, force: true });
});

// 6 -------------------------------------------------------------------------------------------------
test('6. what a page places: the versions of a content written by language, in its order, the default language shown without JavaScript, else the first written; a value written once, none (rendered as it is); the value of an output that cannot change; an attribute by language; the languages of a page', () => {
  assert.equal(langVersions('Hello', 'fr'), null);
  assert.equal(langVersions({ conditions: 1 }, 'fr'), null);
  const v = langVersions({ en: 'Hello', fr: 'Bonjour' }, 'fr');
  assert.deepEqual(v, {
    langs: ['en', 'fr'],
    group: { 'data-lang-group': 'en fr' },
    versions: [
      { lang: 'en', value: 'Hello', shown: false, attrs: { lang: 'en', 'data-lang-off': '' } },
      { lang: 'fr', value: 'Bonjour', shown: true, attrs: { lang: 'fr' } },
    ],
  });
  // A content without the default language: its first language, without JavaScript — never none.
  assert.deepEqual(langVersions({ de: 'Hallo', en: 'Hello' }, 'fr').versions.map((x) => [x.lang, x.shown]), [['de', true], ['en', false]]);
  assert.deepEqual(langVersions({ fr: ['a', 'b'] }, 'en').versions, [{ lang: 'fr', value: ['a', 'b'], shown: true, attrs: { lang: 'fr' } }]);
  assert.deepEqual([fixedValue('Hello', 'fr'), fixedValue({ en: 'Hello', fr: 'Bonjour' }, 'fr'), fixedValue({ de: 'Hallo', en: 'Hello' }, 'fr'), fixedValue(undefined, 'fr')], ['Hello', 'Bonjour', 'Hallo', undefined]);
  assert.deepEqual(langAttributes({ alt: { en: 'An anvil', fr: 'Une enclume' }, title: 'Plain', src: null }, 'en'), {
    alt: 'An anvil',
    title: 'Plain',
    'data-lang-attrs': '{"alt":{"en":"An anvil","fr":"Une enclume"}}',
  });
  assert.deepEqual(langAttributes({ alt: 'Plain' }, 'en'), { alt: 'Plain' });
  assert.deepEqual(pageLangs(['x', { fr: 'a', en: 'b' }, null, { en: 'c', 'pt-BR': 'd' }, ['list'], { conditions: 1 }]), ['fr', 'en', 'pt-BR']);
  assert.throws(() => langVersions({ en: 'x' }, 'French'), /the default language "French" is not a language tag/);
  assert.throws(() => langHead({ langs: ['en', 'EN'], defaultLang: 'en' }), /a language of the page "EN" is not a language tag/);
});

// 7 -------------------------------------------------------------------------------------------------

/** An element of the fake page: its tag, attributes, children and parent. */
function el(tag, attrs = {}, children = []) {
  const node = {
    tag,
    attributes: { ...attrs },
    children,
    parent: null,
    textContent: '',
    getAttribute: (n) => (Object.hasOwn(node.attributes, n) ? node.attributes[n] : null),
    setAttribute: (n, val) => (node.attributes[n] = String(val)),
    hasAttribute: (n) => Object.hasOwn(node.attributes, n),
    appendChild: (c) => (node.children.push(c), (c.parent = node), c),
    closest: (sel) => {
      const name = sel.slice(1, -1);
      for (let n = node; n; n = n.parent) if (n.hasAttribute?.(name)) return n;
      return null;
    },
    matches: (sel) => sel === `select[${LANG_ATTRIBUTES.select}]` && node.tag === 'select' && node.hasAttribute(LANG_ATTRIBUTES.select),
  };
  for (const c of children) c.parent = node;
  return node;
}
const all = (node) => [node, ...node.children.flatMap(all)];

/**
 * A page made for the occasion, as a built page holds the mechanism: in its <head>, LANG_STYLE and
 * the script of langHead; in its body, two groups (one in `en` and `fr`, one in `de` and `en`), a
 * value written once, an image whose `alt` is written by language, the button (two choices) and a
 * <select>. `navigator.languages`, the stored choice and whether the storage answers are given.
 */
function page({ languages = [], stored = null, storage = true, defaultLang = 'fr', titles = {}, readyState = 'loading' } = {}) {
  const langs = ['en', 'fr', 'de'];
  const groupA = el('p', langVersions({ en: 'Hello', fr: 'Bonjour' }, defaultLang).group, langVersions({ en: 'Hello', fr: 'Bonjour' }, defaultLang).versions.map((x) => el('span', x.attrs)));
  const vb = langVersions({ de: 'Hallo', en: 'Hello' }, defaultLang);
  const groupB = el('p', vb.group, vb.versions.map((x) => el('span', x.attrs)));
  const image = el('img', langAttributes({ alt: { en: 'An anvil', fr: 'Une enclume' } }, defaultLang));
  const buttons = ['en', 'fr'].map((l) => el('button', { [LANG_ATTRIBUTES.choice]: l }));
  const select = el('select', { [LANG_ATTRIBUTES.select]: '' });
  select.value = null;
  const head = el('head', {}, [el('title')]);
  const body = el('body', {}, [groupA, groupB, el('p', {}, []), image, ...buttons, select]);
  const html = el('html', { lang: defaultLang }, [head, body]);
  const listeners = {};
  const query = (sel) => {
    const name = sel.replace(/^select/, '').slice(1, -1);
    return all(html).filter((n) => n.hasAttribute(name) && (!sel.startsWith('select') || n.tag === 'select'));
  };
  const doc = {
    documentElement: html,
    head,
    readyState,
    title: 'Built',
    createElement: (tag) => el(tag),
    querySelector: (sel) => (sel === 'title' ? head.children.find((c) => c.tag === 'title') ?? null : null),
    querySelectorAll: query,
    addEventListener: (type, fn) => (listeners[type] ??= []).push(fn),
  };
  const store = new Map(stored === null ? [] : [[LANG_STORAGE_KEY, stored]]);
  const win = { document: doc, navigator: { languages } };
  if (storage) win.localStorage = { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, val) => store.set(k, val) };
  else
    Object.defineProperty(win, 'localStorage', {
      get() {
        throw new Error('SecurityError: the storage is blocked');
      },
    });
  const { style, script } = langHead({ langs, defaultLang, titles });
  head.appendChild(Object.assign(el('style'), { textContent: style }));
  const api = runInNewContext(script, { window: win });
  const fire = (type, target) => (listeners[type] ?? []).forEach((fn) => fn({ target }));
  return { api, html, doc, groupA, groupB, image, buttons, select, store, fire };
}

/**
 * Whether an element is hidden by the <style> elements of the head: each rule `A B > C{display:none…}`
 * of the mechanism, read by a matcher of the selectors it writes — the root, a group, a version.
 */
function hiddenByStyle(html, node) {
  const rules = all(html).filter((n) => n.tag === 'style').flatMap((s) => s.textContent.split('}').filter(Boolean)).map((r) => r.split('{')[0]);
  const simple = (n, s) => {
    let m;
    if (s === 'html') return n.tag === 'html';
    if ((m = s.match(/^:not\((.*)\)$/))) return !simple(n, m[1]);
    if ((m = s.match(/^\[([\w-]+)\]$/))) return n.hasAttribute(m[1]);
    if ((m = s.match(/^\[([\w-]+)~="([^"]+)"\]$/))) return (n.getAttribute(m[1]) ?? '').split(' ').includes(m[2]);
    if ((m = s.match(/^\[([\w-]+)="([^"]+)"\]$/))) return n.getAttribute(m[1]) === m[2];
    throw new Error(`no matcher for ${s}`);
  };
  const compound = (n, c) => c.match(/^[a-z]+|:not\((?:[^()]|\([^()]*\))*\)|\[[^\]]+\]/g).every((s) => simple(n, s));
  return rules.some((rule) => {
    const [ancestors, child] = rule.split(' > ');
    const [rootSel, groupSel] = ancestors.split(' ');
    return node.parent && compound(node, child) && compound(node.parent, groupSel) && compound(html, rootSel);
  });
}
const shown = (html, group) => group.children.filter((v) => !hiddenByStyle(html, v)).map((v) => v.getAttribute('lang'));

test('7. the page in the browser: the language shown is the reader\'s choice when the page has it, else the first of navigator.languages the page has (fr-FR is fr), else the site\'s default; each group shows exactly one version, a group without that language one it has; the button changes it without a request, sets <html lang>, the title and the attributes, and keeps the choice — a storage blocked breaks nothing; without JavaScript, the default language or a content\'s first', () => {
  // Without JavaScript: only LANG_STYLE, the root not marked.
  {
    const html = el('html', { lang: 'fr' });
    const v = langVersions({ en: 'Hello', fr: 'Bonjour' }, 'fr');
    const w = langVersions({ de: 'Hallo', en: 'Hello' }, 'fr');
    const a = el('p', v.group, v.versions.map((x) => el('span', x.attrs)));
    const b = el('p', w.group, w.versions.map((x) => el('span', x.attrs)));
    html.appendChild(el('head', {}, [Object.assign(el('style'), { textContent: LANG_STYLE })]));
    html.appendChild(el('body', {}, [a, b]));
    assert.deepEqual([shown(html, a), shown(html, b)], [['fr'], ['de']], 'the default language, or the first a content writes');
  }
  // 3. The site's default: no choice, no language of the reader the page has.
  let p = page({ languages: ['ja', 'it-IT'] });
  assert.deepEqual([p.api.lang(), p.html.getAttribute('lang'), p.html.getAttribute(LANG_ATTRIBUTES.root)], ['fr', 'fr', 'fr']);
  assert.deepEqual([shown(p.html, p.groupA), shown(p.html, p.groupB)], [['fr'], ['de']], 'a group without the language shown: the version it shows without JavaScript');
  // 2. The first language of the reader the page has: `fr-FR` is `fr`, `en-GB` is `en`.
  p = page({ languages: ['ja', 'en-GB', 'fr-FR'] });
  assert.equal(p.api.lang(), 'en');
  assert.deepEqual([shown(p.html, p.groupA), shown(p.html, p.groupB)], [['en'], ['en']]);
  p = page({ languages: ['fr-FR', 'en'], defaultLang: 'en' });
  assert.equal(p.api.lang(), 'fr');
  assert.deepEqual([shown(p.html, p.groupA), shown(p.html, p.groupB)], [['fr'], ['en']], 'a group without fr: its default-language version');
  // 1. The reader's choice, kept from an earlier page, when the page has it — before the browser's.
  p = page({ languages: ['en'], stored: 'de' });
  assert.deepEqual([p.api.lang(), shown(p.html, p.groupA), shown(p.html, p.groupB)], ['de', ['fr'], ['de']]);
  p = page({ languages: ['en'], stored: 'ja' });
  assert.equal(p.api.lang(), 'en', 'a choice the page has not: the rule goes on');

  // The button: a click, a <select>; <html lang>, the title, the attribute, the choice kept.
  p = page({ languages: ['ja'], titles: { en: 'In English', fr: 'En français' } });
  assert.deepEqual([p.doc.title, p.image.getAttribute('alt')], ['En français', 'Une enclume']);
  assert.deepEqual(p.buttons.map((b) => b.getAttribute('aria-pressed')), ['false', 'true']);
  p.fire('click', p.buttons[0]);
  assert.deepEqual([p.api.lang(), p.html.getAttribute('lang'), p.doc.title, p.image.getAttribute('alt'), p.store.get(LANG_STORAGE_KEY), p.select.value], ['en', 'en', 'In English', 'An anvil', 'en', 'en']);
  assert.deepEqual(p.buttons.map((b) => b.getAttribute('aria-pressed')), ['true', 'false']);
  assert.deepEqual([shown(p.html, p.groupA), shown(p.html, p.groupB)], [['en'], ['en']]);
  p.select.value = 'de';
  p.fire('change', p.select);
  assert.deepEqual([p.api.lang(), p.doc.title, p.image.getAttribute('alt'), shown(p.html, p.groupA), shown(p.html, p.groupB)], ['de', 'En français', 'Une enclume', ['fr'], ['de']], 'a title and an alt without that language: the default');
  assert.equal(p.api.set('ja'), false, 'a language the page has not: refused');
  // The next page reads the choice.
  const next = page({ languages: ['en'], stored: p.store.get(LANG_STORAGE_KEY) });
  assert.equal(next.api.lang(), 'de');

  // A storage blocked: nothing breaks, the rule holds, the button works on the page.
  p = page({ languages: ['en-US'], storage: false });
  assert.equal(p.api.lang(), 'en');
  p.fire('click', p.buttons[1]);
  assert.deepEqual([p.api.lang(), shown(p.html, p.groupA)], ['fr', ['fr']]);

  // The head: the style, then the script, with the page's languages; the script names no language of its own.
  const { style, script } = langHead({ langs: ['en'], defaultLang: 'en', titles: { en: '</script><b>' } });
  assert.equal(style, LANG_STYLE);
  assert.ok(script.startsWith(`(${LANG_BOOT})(window, `));
  assert.ok(!script.includes('</script>'), 'no end of the script in its data');
  assert.doesNotMatch(LANG_BOOT, /fetch|XMLHttpRequest|import\(/, 'no request to change the language');
});
