// The display face of the pages, Russo One: the section titles, the manuals' titles and the products'
// names (under the tiles of the home page, at the left of a manual's tabs) are set in it, and nothing of
// dist/ names Black Ops One any more. (The images the site draws keep that one: src/lib/social-card.ts,
// src/lib/signature-image.mjs.) And how the pages get their four faces, the hand-written one of the
// footer's last line and of the home page's sketches included: from the site itself
// (src/assets/fonts/fonts.css), never from Google, and no more than 185 kB of them for a page.
//
// Run after a build (`## Test` of CLAUDE.md builds first, on the simulator): it reads dist/. The face of
// an element is the one jsdom computes from the page's stylesheets, those of dist/_astro/ put inline:
// the cascade, the inheritance and the custom properties included.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { JSDOM, VirtualConsole } from 'jsdom';

import { readConfig } from '../zurp-o-matic/config.mjs';
import { splitTop } from './support.mjs';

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
  'a section title': 'h2.z2-band',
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

/** What each face covers: its axes, as its @font-face declares them. */
const SERVED = {
  Archivo: { 'font-weight': '400 900', 'font-stretch': '62% 125%' },
  'Covered By Your Grace': { 'font-weight': '400' },
  'Russo One': { 'font-weight': '400' },
  'Special Elite': { 'font-weight': '400' },
};
/** The letters of French beyond ASCII, both cases, and its punctuation. */
const FRENCH = 'àâæçéèêëîïôœùûüÿÀÂÆÇÉÈÊËÎÏÔŒÙÛÜŸ«»’…–—\u00a0€';
/** The most a page may load of fonts, in bytes. */
const MOST = 185_000;

/** The @font-face rules a page's stylesheets hold, inline or in dist/: their family, declarations, the file each names (from the root of dist/) and the ranges of characters it serves. */
function facesOf(doc) {
  const sheets = [
    ...[...doc.querySelectorAll('link[rel="stylesheet"]')].map((l) => l.getAttribute('href')).map((href) => {
      assert.match(href, /^\/(?!\/)/, `${href}: a stylesheet of the site`);
      return { href, css: read(href.slice(1)) };
    }),
    ...[...doc.querySelectorAll('style')].map((s) => ({ href: '/', css: s.textContent })),
  ];
  return sheets.flatMap(({ href, css }) =>
    [...css.matchAll(/@font-face\s*\{([^}]*)\}/g)].map(([, body]) => {
      const d = Object.fromEntries(splitTop(body, ';').map((decl) => [decl.slice(0, decl.indexOf(':')).trim(), decl.slice(decl.indexOf(':') + 1).trim()]));
      const urls = [...d.src.matchAll(/url\(\s*['"]?([^'")]+)['"]?\s*\)/g)].map(([, u]) => new URL(u, new URL(href, 'https://site.test/')));
      assert.equal(urls.length, 1, `one file: ${d.src}`);
      assert.equal(urls[0].origin, 'https://site.test', `${urls[0]}: served by the site`);
      const ranges = d['unicode-range'].split(',').map((r) => {
        const [from, to = from] = r.trim().replace(/^u\+/i, '').split('-');
        // `U+4??`, the short form a minifier may write: 400 to 4FF.
        return [parseInt(from.replaceAll('?', '0'), 16), parseInt(to.replaceAll('?', 'F'), 16)];
      });
      return { family: families(d['font-family'])[0], d, file: urls[0].pathname.slice(1), holds: (char) => ranges.some(([a, b]) => a <= char.codePointAt(0) && char.codePointAt(0) <= b) };
    }),
  );
}

test('3. every page gets the four faces from the site: files of dist/, the whole range of Archivo, the letters of French, the text shown meanwhile', { skip }, () => {
  for (const { file, doc } of pages) {
    const faces = facesOf(doc);
    assert.deepEqual([...new Set(faces.map((f) => f.family))].sort(), Object.keys(SERVED).sort(), `${file}: the faces declared`);
    for (const { family, d, file: font } of faces) {
      assert.ok(files.includes(font), `${file}: ${font} is in dist/`);
      assert.equal(readFileSync(join(DIST, font)).toString('latin1', 0, 4), 'wOF2', `${font}: a woff2 file`);
      assert.equal(d['font-display'], 'swap', `${font}: the fall-back face until it is there`);
      for (const [property, value] of Object.entries(SERVED[family])) assert.equal(d[property], value, `${font}: ${property}`);
    }
    for (const family of Object.keys(SERVED)) {
      const missing = [...FRENCH].filter((c) => !faces.some((f) => f.family === family && f.holds(c)));
      assert.deepEqual(missing, [], `${file}: the characters of French no file of ${family} serves`);
    }
  }
});

test('4. no page, stylesheet or script of the site names a server of Google Fonts', { skip }, () => {
  // A product's test bench and its firmware (<slug>/bench/, <slug>/firmware/) are its release's files, served as they are.
  const own = files.filter((f) => /\.(html|css|m?js|svg|json)$/.test(f) && !/^[^/]+\/(bench|firmware)\//.test(f));
  assert.deepEqual(own.filter((f) => /fonts\.(googleapis|gstatic)\.com/i.test(read(f))), [], 'the files that name one');
});

test(`5. a page loads at most ${MOST / 1000} kB of fonts`, { skip }, () => {
  for (const { file, doc } of pages) {
    // At most: every file that serves a character of the page, in either language, whatever the face it is set in.
    const body = doc.body.cloneNode(true);
    for (const el of body.querySelectorAll('script, style')) el.remove();
    const chars = [...new Set(body.textContent)];
    const loaded = new Set(facesOf(doc).filter((f) => chars.some(f.holds)).map((f) => f.file));
    const weight = [...loaded].reduce((sum, f) => sum + statSync(join(DIST, f)).size, 0);
    assert.ok(loaded.size >= Object.keys(SERVED).length, `${file}: a file for each face`);
    assert.ok(weight <= MOST, `${file}: ${weight} bytes, ${[...loaded].join(', ')}`);
  }
});
