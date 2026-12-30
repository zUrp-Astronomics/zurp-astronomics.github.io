// The links and the headings of a manual (catalog/manual-links.mjs): what a link written in a file of
// a manual designates, and the anchor GitHub gives each heading of such a file. Data only: the site
// renders. On a product the engine read from a temporary simulator, with Acme-Tools' configuration
// (support.mjs): its manual is hardware/manual/.
//
// Run with `node --test zurp-o-matic/test/*.test.mjs` from the site's root (support.mjs).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import MarkdownIt from 'markdown-it';

import { manualHeadings, manualLink } from '../catalog/manual-links.mjs';
import { ENGINE, acmeRepo, buildSim, makeSim, withoutComments } from './support.mjs';

const DIR = 'hardware/manual';
const FROM = `${DIR}/setup.en.md`;

/** Freezes `value` whole: a write to the catalog read throws. */
const frozen = (value) => {
  if (value && typeof value === 'object') Object.values(Object.freeze(value)).forEach(frozen);
  return value;
};

/** Gizmo, as a site gets it from the snapshot. */
const product = await (async () => {
  const sim = makeSim({
    Gizmo: acmeRepo(undefined, {
      [FROM]: '---\nDate: 2026-12-30\n---\n\n## Wiring\n\n## Étape 2\n\n## Wiring\n',
      [`${DIR}/setup.pt-BR.md`]: '## Fiação\n',
      [`${DIR}/api.en.md`]: 'No heading.\n',
      [`${DIR}/broken.en.md`]: Buffer.from([0xff, 0xfe, 0x00]),
      [`${DIR}/sub/setup.en.md`]: '## Wiring\n',
      'README.md': '# Gizmo\n',
    }),
  });
  const { snapshot, root } = await buildSim(sim);
  rmSync(sim, { recursive: true, force: true });
  rmSync(root, { recursive: true, force: true });
  return frozen(snapshot.products[0]);
})();
const BLOB = `${product.repo}/blob/HEAD`;
const link = (href, from = FROM) => manualLink(product, from, href);
/** The answer for the file `name`.`lang` the engine delivered. */
const delivered = (name, lang, section = null, sectionFound = null, suffix = '') => ({
  kind: 'manual', name, lang, path: `${DIR}/${name}.${lang}.md`, section, sectionFound, url: `${BLOB}/${DIR}/${name}.${lang}.md${suffix}`,
});

// 1 -------------------------------------------------------------------------------------------------
test('1. a link to a file of the manual the engine delivered, however its path is written: its name, its language, its path, the section asked for and whether that file has it, its address on GitHub', () => {
  assert.match(product.repo, /^https:\/\/github\.com\/[^/]+\/Gizmo$/);
  for (const href of ['setup.pt-BR.md', './setup.pt-BR.md', '/hardware/manual/setup.pt-BR.md', '../manual/setup.pt-BR.md', 'setup%2Ept-BR.md']) {
    assert.deepEqual(link(href), delivered('setup', 'pt-BR'), href);
  }
  assert.deepEqual(link('setup.en.md#wiring', `${DIR}/api.en.md`), delivered('setup', 'en', 'wiring', true, '#wiring'), 'a section of another file');
  assert.deepEqual(link('/hardware/manual/setup.en.md#wiring-1'), delivered('setup', 'en', 'wiring-1', true, '#wiring-1'), 'the second title that says the same');
  assert.deepEqual(link('setup.pt-BR.md?plain=1#fiação'), delivered('setup', 'pt-BR', 'fiação', true, '?plain=1#fia%C3%A7%C3%A3o'), 'its query kept');
  assert.deepEqual(link('api.en.md#'), delivered('api', 'en'), 'an empty fragment names no section');
});

// 2 -------------------------------------------------------------------------------------------------
test('2. a link to a section of the same file: the same answer, for the file the link is written in', () => {
  assert.deepEqual(link('#wiring'), delivered('setup', 'en', 'wiring', true, '#wiring'));
  assert.deepEqual(link('#wiring'), link('setup.en.md#wiring'));
  assert.deepEqual(link('#wiring', `${DIR}/setup.pt-BR.md`), delivered('setup', 'pt-BR', 'wiring', false, '#wiring'), 'the file it is written in, not another language');
});

// 3 -------------------------------------------------------------------------------------------------
test('3. a section the file does not have: the file and the section are given, and that the file has none of that name; a section percent-encoded or not has the same answer, found or not', () => {
  assert.deepEqual(link('setup.en.md#absente'), delivered('setup', 'en', 'absente', false, '#absente'));
  for (const anchor of ['install', 'top', 'Wiring']) assert.deepEqual(link(`#${anchor}`), delivered('setup', 'en', anchor, false, `#${anchor}`));
  for (const [section, found, spellings] of [
    ['étape-2', true, ['étape-2', '%C3%A9tape-2', '%c3%a9tape-2']],
    ['étape-9', false, ['étape-9', '%C3%A9tape-9', '%c3%a9tape-9']],
  ]) {
    for (const s of spellings) assert.deepEqual(link(`#${s}`), delivered('setup', 'en', section, found, `#%C3%A9${section.slice(1)}`), s);
  }
});

// 4 -------------------------------------------------------------------------------------------------
test('4. a file of the manual the engine did not deliver — absent, or left out as unreadable: said so, with its path and its address on GitHub', () => {
  const absent = (name, lang, section, suffix) => ({ kind: 'manual-absent', name, lang, path: `${DIR}/${name}.${lang}.md`, section, url: `${BLOB}/${DIR}/${name}.${lang}.md${suffix}` });
  assert.deepEqual(link('setup.de.md'), absent('setup', 'de', null, ''));
  assert.deepEqual(link('./usage.en.md?plain=1#étape'), absent('usage', 'en', 'étape', '?plain=1#%C3%A9tape'));
  assert.deepEqual(link('broken.en.md'), absent('broken', 'en', null, ''));
});

// 5 -------------------------------------------------------------------------------------------------
test('5. any other file or folder of the repository: its path and its address on GitHub, the query and the fragment kept, nothing said of its existence; the root has one answer however it is written, a folder the same with a trailing slash or without', () => {
  for (const [href, path, address] of [
    ['../../README.md?plain=1#L3', 'README.md', `${BLOB}/README.md?plain=1#L3`],
    ['../../ABSENT.md', 'ABSENT.md', `${BLOB}/ABSENT.md`],
    ['sub/setup.en.md', `${DIR}/sub/setup.en.md`, `${BLOB}/${DIR}/sub/setup.en.md`],
    ['../setup.en.md', 'hardware/setup.en.md', `${BLOB}/hardware/setup.en.md`],
    ['setup.md#x', `${DIR}/setup.md`, `${BLOB}/${DIR}/setup.md#x`],
    ['setup.EN.md', `${DIR}/setup.EN.md`, `${BLOB}/${DIR}/setup.EN.md`],
    ['.', DIR, `${BLOB}/${DIR}`],
    ['../cad/', 'hardware/cad', `${BLOB}/hardware/cad`],
    ['/', '', product.repo],
    ['/?tab=readme#usage', '', `${product.repo}?tab=readme#usage`],
    ['../a%20b%3F/ç.step#é', 'hardware/a b?/ç.step', `${BLOB}/hardware/a%20b%3F/%C3%A7.step#%C3%A9`],
  ]) assert.deepEqual(link(href), { kind: 'repository', path, url: address }, href);

  for (const root of ['/', '/.', '/./', '../..', '../../', '../../.', '.././../', '%2E%2E/../']) {
    for (const suffix of ['', '?tab=readme', '#usage', '?tab=readme#usage']) {
      assert.deepEqual(link(`${root}${suffix}`), { kind: 'repository', path: '', url: `${product.repo}${suffix}` }, `${root}${suffix}`);
    }
  }
  for (const [folder, path] of [['..', 'hardware'], ['.', DIR], ['../cad', 'hardware/cad'], ['/docs', 'docs']]) {
    for (const href of [folder, `${folder}/`]) assert.deepEqual(link(href), { kind: 'repository', path, url: `${BLOB}/${path}` }, href);
  }
});

// 6 -------------------------------------------------------------------------------------------------
test('6. a link that climbs out of the repository is told from every other', () => {
  for (const href of ['../../../x', '/../x', '../../../x/setup.en.md#wiring', '..%2F..%2F..%2Fx']) assert.deepEqual(link(href), { kind: 'outside' }, href);
});

// 7 -------------------------------------------------------------------------------------------------
test('7. an absolute address is said so, unchanged', () => {
  for (const href of ['https://example.com/é?q=[a]#b', 'mailto:someone@example.com', '//example.com/setup.en.md', 'HTTPS://example.com']) {
    assert.deepEqual(link(href), { kind: 'absolute', url: href }, href);
  }
});

// 8 -------------------------------------------------------------------------------------------------
test('8. a link empty, reduced to `#` or `?…`, or whose encoding is malformed throws nothing: without a path, the file it is written in; a malformed escape, as it is written; a file the engine did not deliver as the origin of a link is a fault of the caller', () => {
  for (const [href, suffix] of [['', ''], ['#', ''], ['?', '?'], ['?plain=1', '?plain=1'], ['?plain=1#', '?plain=1']]) {
    assert.deepEqual(link(href), delivered('setup', 'en', null, null, suffix), JSON.stringify(href));
  }
  assert.deepEqual(link('?plain=1#wiring'), delivered('setup', 'en', 'wiring', true, '?plain=1#wiring'));
  assert.deepEqual(link('#100%'), delivered('setup', 'en', '100%', false, '#100%25'));
  assert.deepEqual(link('#%E0%A4'), delivered('setup', 'en', '%E0%A4', false, '#%25E0%25A4'));
  assert.deepEqual(link('%E0%A4%A.md?x=%'), { kind: 'repository', path: `${DIR}/%E0%A4%A.md`, url: `${BLOB}/${DIR}/%25E0%25A4%25A.md?x=%25` });
  // Half of a surrogate pair, which no address can hold: the replacement character in its place.
  for (const href of ['\ud800', '#\ud800', '?\ud800', 'setup.en.md#\ud800']) assert.match(link(href).url, /%EF%BF%BD$/, JSON.stringify(href));

  assert.throws(() => link('#wiring', `${DIR}/setup.de.md`), /hardware\/manual\/setup\.de\.md is no file of the manual of .*Gizmo/);
  assert.throws(() => manualLink({ ...product, manual: null }, FROM, '#wiring'), /is no file of the manual/);
});

// 9 -------------------------------------------------------------------------------------------------
/** Titles, as written, each with its anchor. A title without one is null. */
const TITLES = [
  ['## Calibration', 'calibration'],
  ['## Dans la boîte', 'dans-la-boîte'],
  ["### L'étalonnage : mise à zéro (1/2)", 'létalonnage--mise-à-zéro-12'],
  ['## `idf.py flash` & *co*', 'idfpy-flash--co'],
  ['## A **bold** [link](https://example.com) here', 'a-bold-link-here'],
  ['## The board ![seen from above](photo.png) wired', 'the-board--wired'],
  ['## snake_case\\_too', 'snake_case_too'],
  ['## Calibration', 'calibration-1'],
  ['# CALIBRATION', 'calibration-2'],
  ['Underlined twice\n===', 'underlined-twice'],
  ['Underlined *once*\n---', 'underlined-once'],
  ['> ## Quoted', 'quoted'],
  ['- ## Listed', 'listed'],
  ['1. Item\n\n   Underlined in it\n   ---', 'underlined-in-it'],
  ['## See [the guide][ref] and [ref]', 'see-the-guide-and-ref'],
  ['## See [no definition][none]', 'see-no-definitionnone'],
  ['## !!!', null],
  ['## Pins <a name="a_b_c" title="x *y* z"></a>', 'pins-'],
  ['## a <b title="*x*">b</b>', 'a-b'],
  ['## x &lt;b&gt; y', 'x-b-y'],
  ['<div>\n## In raw HTML\n</div>', 'in-raw-html'],
  ['###### Last', 'last'],
];
/** What looks like a heading and is none. */
const NOT_TITLES = ['```sh\n## in a fence\n```', '    ## in an indented block', '~~~\nin a fence\n---\n~~~', '#hashtag', '\\## escaped', '`## code`', 'a\n\n---'];
const TEXT = [...TITLES.map(([t], i) => `${t}\n\n${NOT_TITLES[i] ?? 'A paragraph.'}`), '[ref]: https://example.com "a title"'].join('\n\n');

test('9. the headings of a file, in the order of the text, each with its anchor on GitHub — accents, punctuation, code, a link, an emphasis, an image, titles repeated, underlined, in a quote or a list, a link by reference, raw HTML —, or none for punctuation alone; a `##` in a block of code is no heading', () => {
  assert.deepEqual(manualHeadings(TEXT).map((h) => h.anchor), TITLES.map(([, anchor]) => anchor));
  for (const text of ['', 'No heading.', ...NOT_TITLES]) assert.deepEqual(manualHeadings(text), [], text);
  // Titles of punctuation alone: GitHub numbers the empty anchor like any other, the first alone has none.
  assert.deepEqual(manualHeadings('## !!!\n\n## ???').map((h) => h.anchor), [null, '-1']);
});

// 10 ------------------------------------------------------------------------------------------------
test('10. the n-th heading of the list is the n-th heading of the page of a site that renders with markdown-it, `html: false`: as many, at the same levels, in the same order', () => {
  const page = new MarkdownIt({ html: false }).render(TEXT);
  const shown = [...page.matchAll(/<h([1-6])>/g)].map((m) => Number(m[1]));
  assert.equal(shown.length, TITLES.length);
  assert.deepEqual(manualHeadings(TEXT).map((h) => h.level), shown);
});

// 11 ------------------------------------------------------------------------------------------------
test('11. everything comes from the catalog already read: the module imports nothing that reads a file or the network, and answers at once, with data and no tag', () => {
  const code = withoutComments(readFileSync(join(ENGINE, 'catalog', 'manual-links.mjs'), 'utf8'));
  const imported = [...code.matchAll(/\bfrom\s+['"]([^'"]+)['"]/g)].map((m) => m[1]);
  assert.deepEqual(imported.sort(), ['./manual.mjs', 'github-slugger', 'markdown-it', 'node:path']);
  assert.doesNotMatch(code, /\bimport\s*\(|\brequire\s*\(|\bfetch\b|\bprocess\b|\basync\b/);
  // `product` is frozen (above): no answer wrote in the catalog.
  const answers = [link('#wiring'), link('setup.de.md'), link('/'), link('../../../x'), link('https://example.com'), ...manualHeadings(TEXT)];
  assert.deepEqual(JSON.parse(JSON.stringify(answers)), answers, 'plain data');
  assert.doesNotMatch(JSON.stringify(answers), /[<>]/);
});
