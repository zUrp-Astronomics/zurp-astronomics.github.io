// The display face of the pages, Russo One: the section titles, the manuals' titles and the products'
// names (under the tiles of the home page, at the left of a manual's tabs) are set in it, every page
// asks Google Fonts for it as for the site's other faces (the home page, for its hand-written one too), and nothing of dist/ names Black Ops One any
// more. (The images the site draws keep that one: src/lib/social-card.ts, src/lib/signature-image.mjs.)
//
// Run after a build (`## Test` of CLAUDE.md builds first, on the simulator): it reads dist/. The face of
// an element is the one jsdom computes from the page's stylesheets, those of dist/_astro/ put inline:
// the cascade, the inheritance and the custom properties included.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { JSDOM, VirtualConsole } from 'jsdom';

import { readConfig } from '../zurp-o-matic/config.mjs';

const ROOT = join(import.meta.dirname, '..');
const DIST = readConfig(ROOT).files.dist;
const FACE = 'Russo One';

const files = existsSync(DIST) ? readdirSync(DIST, { recursive: true }).map(String).sort() : [];
const read = (file) => readFileSync(join(DIST, file), 'utf8');

/** The site's own pages (html.z2, src/layouts/V2Layout.astro): not a product's test bench, served as its release has it. */
const pages = files
  .filter((f) => f.endsWith('.html'))
  .map((file) => ({ file, doc: new JSDOM(read(file), { virtualConsole: new VirtualConsole() }).window.document }))
  .filter(({ doc }) => doc.documentElement.classList.contains('z2'));
const skip = !pages.length && 'no page in dist/: run the build first';

/** The families of a font-family value, unquoted. */
const families = (value) => value.split(',').map((f) => f.trim().replace(/^['"]|['"]$/g, ''));

/** The families of `el`, its page's stylesheets applied. */
function familiesOf(doc, el) {
  for (const link of doc.querySelectorAll('link[rel="stylesheet"][href^="/"]')) {
    const style = doc.createElement('style');
    style.textContent = read(link.getAttribute('href').slice(1));
    link.replaceWith(style);
  }
  return families(doc.defaultView.getComputedStyle(el).fontFamily);
}

/** What is set in the display face, each by where it is on the site. */
const DISPLAYED = {
  'a section title of a product page': 'h2.z2-band',
  'a section title of the home page': 'h2.home-slab',
  'a title of a manual': '[data-manual-text] :is(h1, h2, h3)',
  'a name under a tile': 'a.tile .name',
  'a name at the left of the tabs': '[data-manual-band] .manual-name',
};

test('1. the section titles, the manuals\' titles and the products\' names have Russo One for first face', { skip }, () => {
  for (const [what, selector] of Object.entries(DISPLAYED)) {
    let seen = 0;
    for (const { file, doc } of pages) {
      for (const el of doc.querySelectorAll(selector)) {
        // The element and what it holds (a language's version of the text): its text is theirs.
        for (const e of [el, ...el.querySelectorAll('span')]) assert.equal(familiesOf(doc, e)[0], FACE, `${file}: ${what}, « ${el.textContent.trim()} »`);
        seen++;
      }
    }
    assert.ok(seen > 0, `${what} (${selector}) is on a page of dist/`);
  }
});

test('2. nothing of dist/ names Black Ops One, in a style, a page or a script', { skip }, () => {
  const named = files.filter((f) => /\.(html|css|m?js|svg|json)$/.test(f) && /black(\s|\+|%20|-)*ops/i.test(read(f)));
  assert.deepEqual(named, [], 'the files that name it');
});

test('3. every page asks Google Fonts, in one stylesheet, for Russo One as for the site\'s other faces: those three alone on a product page; on the home page, its chalk hand too', { skip }, () => {
  assert.ok(pages.some(({ file }) => file === 'index.html') && pages.length > 1, 'the home page and the product pages');
  for (const { file, doc } of pages) {
    const sheets = [...doc.querySelectorAll('head link[rel="stylesheet"]')].map((l) => l.getAttribute('href')).filter((h) => h.startsWith('https://fonts.googleapis.com/'));
    assert.equal(sheets.length, 1, `${file}: one stylesheet of Google Fonts`);
    const asked = new URL(sheets[0]).searchParams.getAll('family').map((f) => f.split(':')[0]);
    const faces = ['Archivo', FACE, 'Special Elite'];
    if (file === 'index.html') faces.push('Covered By Your Grace');
    assert.deepEqual(asked.sort(), faces.sort(), `${file}: the faces asked for`);
  }
});
