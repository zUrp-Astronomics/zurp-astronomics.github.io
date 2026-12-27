// The home page's own look, on the dist/ the build wrote: the elements it is made of, the slogan's
// lines, the titles of the shelves on one line, the chalk sketches where the products leave room and
// nowhere else, and nothing of all that on a product page. The arithmetic of the sketches and of the
// slogan (src/lib/home.mjs) is tested on every case, the built page on the simulator's catalog.
//
// Run after a build (`## Test` of CLAUDE.md builds first). jsdom applies the stylesheets of dist/ but
// lays nothing out and reads no media query: what depends on the screen's width is read in the rules.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { JSDOM, VirtualConsole } from 'jsdom';

import { readConfig } from '../zurp-o-matic/config.mjs';
import { loadBuiltCatalog } from '../zurp-o-matic/catalog/built.mjs';
import { TILTED, cssRules } from '../scripts/lib/check-style.mjs';
import { catalogContent } from '../src/lib/content.mjs';
import { MOON_SECTION, ROCKET_SECTION, freeCells, sketchOf, sloganLines } from '../src/lib/home.mjs';
import { siteTexts } from '../src/lib/languages.mjs';

const ROOT = join(import.meta.dirname, '..');
const DIST = readConfig(ROOT).files.dist;
const skip = !existsSync(join(DIST, 'index.html')) && 'no dist/: run the build first';
const T = siteTexts(ROOT);

const read = (file) => readFileSync(join(DIST, file), 'utf8');
/** A page of dist/ with the stylesheets of dist/ it links put inline, and their text. */
function open(file) {
  const doc = new JSDOM(read(file), { virtualConsole: new VirtualConsole() }).window.document;
  let css = '';
  for (const link of doc.querySelectorAll('link[rel="stylesheet"][href^="/"]')) {
    const style = doc.createElement('style');
    style.textContent = read(link.getAttribute('href').slice(1));
    css += style.textContent;
    link.replaceWith(style);
  }
  return { doc, css, styleOf: (el) => doc.defaultView.getComputedStyle(el) };
}
const home = skip ? null : open('index.html');
const productPages = skip ? [] : readdirSync(DIST, { withFileTypes: true }).filter((e) => e.isDirectory() && existsSync(join(DIST, e.name, 'index.html'))).map((e) => `${e.name}/index.html`);

test('1. the slogan: a word per line, one of one or two letters with the word before it, the last word alone (on the red block); its text unchanged, in French and in English', { skip }, () => {
  assert.deepEqual(sloganLines(T.fr.site.header.subtitle), ['Parce', 'qu’acheter,', 'c’est', 'tricher.']);
  assert.deepEqual(sloganLines(T.en.site.header.subtitle), ['Because', 'buying is', 'cheating.']);
  assert.deepEqual(sloganLines('Go'), ['Go']);
  assert.deepEqual(sloganLines('Do it'), ['Do', 'it'], 'the last word is alone, however short');
  for (const lang of ['fr', 'en']) {
    const version = home.doc.querySelector(`.home-slogan [lang="${lang}"]`);
    assert.equal(version.textContent.replace(/\s+/g, ' ').trim(), T[lang].site.header.subtitle, `${lang}: the words of the slogan`);
    const hits = [...version.querySelectorAll('.slogan-hit')];
    assert.deepEqual(hits.map((h) => h.textContent), [sloganLines(T[lang].site.header.subtitle).at(-1)], `${lang}: the last word on the red block`);
  }
});

test('2. the free cells of a shelf\'s last row, and the sketches: the moon only where the last row has a free cell, the rocket\'s sheet in the free cells of a wide screen or on its own row; none on another shelf, none on an empty one', () => {
  //                      products:   1  2  3  4  5  6
  assert.deepEqual([1, 2, 3, 4, 5, 6].map((n) => freeCells(n, 3)), [2, 1, 0, 2, 1, 0]);
  assert.deepEqual([1, 2, 3, 4, 5, 6].map((n) => freeCells(n, 2)), [1, 0, 1, 0, 1, 0]);
  const moon = (n) => sketchOf(MOON_SECTION, n)?.columns ?? null;
  assert.deepEqual([1, 2, 3, 4, 5, 6].map(moon), [[2, 3], [3], [2], [3], [2, 3], null], 'full at both widths: no moon at all');
  assert.deepEqual([1, 2, 3, 4].map((n) => sketchOf(ROCKET_SECTION, n)), [2, 1, 0, 2].map((span) => ({ kind: 'rocket', span })));
  assert.equal(sketchOf(MOON_SECTION, 0), null);
  assert.equal(sketchOf(ROCKET_SECTION, 0), null);
  assert.equal(sketchOf('cameras', 1), null);
  const ids = catalogContent(ROOT).sections.map((s) => s.id);
  for (const id of [MOON_SECTION, ROCKET_SECTION]) assert.ok(ids.includes(id), `${id}: a section of content/catalog.yml`);
});

test('3. the sketches on the built page: each after the last product of its shelf, as sketchOf says of its products, hidden from screen readers; the rules draw the moon at the widths it is given alone, and give the sheet a row of its own but on a wide screen', { skip }, async () => {
  const { products } = await loadBuiltCatalog({ root: ROOT });
  const shelves = [...home.doc.querySelectorAll('.shelf')];
  assert.ok(shelves.length > 2);
  let drawn = 0;
  for (const shelf of shelves) {
    const id = shelf.getAttribute('aria-labelledby').replace(/^shelf-/, '');
    const cells = [...shelf.querySelector('.grid').children];
    const count = products.filter((p) => p.section === id).length;
    const sketch = sketchOf(id, count);
    assert.equal(cells.filter((c) => c.matches('a.tile')).length, count, `${id}: every product has its tile`);
    assert.ok(cells.slice(0, count).every((c) => c.matches('a.tile')), `${id}: the products first`);
    assert.deepEqual(cells.slice(count).map((c) => c.dataset.sketch), sketch ? [sketch.kind] : [], `${id}: then its sketch`);
    if (!sketch) continue;
    drawn++;
    const el = cells.at(-1);
    assert.equal(el.getAttribute('aria-hidden'), 'true');
    if (sketch.kind === 'moon') assert.deepEqual([...el.classList].filter((c) => c.startsWith('moon-at-')), sketch.columns.map((n) => `moon-at-${n}`));
    else assert.equal(el.classList.contains(`plan-span-${sketch.span}`), sketch.span > 0);
  }
  assert.equal(drawn, 2, 'the simulator draws both');
  // The rules, by media query: the columns of the grid and the cells of the sketches change together.
  const media = (selector) => [...home.css.matchAll(/@media\s*([^{]+)\{((?:[^{}]*\{[^{}]*\})*)\}/g)].filter(([, , body]) => cssRules(body).some((r) => r.selectors.some((s) => selector.test(s)))).map(([, q]) => q.replace(/\s/g, ''));
  assert.match(home.css, /\.moon\[[^\]]+\]\{[^}]*display:none/, 'the moon: not drawn, but');
  assert.equal(media(/\.moon-at-2\b/).length, 1);
  assert.equal(media(/\.moon-at-3\b/).length, 1);
  assert.match(media(/\.moon-at-2\b/)[0], /561px.*900px/, 'at two columns');
  assert.match(media(/\.moon-at-3\b/)[0], /901px/, 'at three columns');
  assert.match(media(/\.plan-span-2\b/)[0], /901px/, 'the sheet beside the products: at three columns only');
  assert.match(home.css, /\.home-plan\[[^\]]+\]\{[^}]*grid-column:1\s*\/\s*-1/, 'on its own row otherwise');
});

test('4. the title of every shelf holds on one line, in each language, whatever the width: it never wraps, and is not kept to the width of a column', { skip }, () => {
  const titles = [...home.doc.querySelectorAll('h3.shelf-title')];
  const said = titles.map((h) => h.textContent);
  for (const lang of ['fr', 'en']) assert.ok(said.some((t) => t.includes(T[lang].sections.future)), `« ${T[lang].sections.future} » is a title`);
  for (const h of titles) {
    for (const el of [h, ...h.querySelectorAll('span')]) assert.equal(home.styleOf(el).whiteSpace, 'nowrap', `« ${h.textContent} »`);
  }
  const rules = cssRules(home.css).filter((r) => r.selectors.some((s) => /\.shelf-title(\[[^\]]*\])?$/.test(s)));
  assert.ok(rules.length > 0);
  assert.deepEqual(rules.flatMap((r) => r.declarations).filter((d) => /^(max-)?(width|inline-size)$/.test(d.property)), [], 'no width of its own');
});

test('5. the home page is made of its elements: the blue wall, the rays, one h1, the slogan, the pinned poster without tape, the pitch on the wall, the plate, two red title blocks, tiles without a black label, the button to the organisation in a new tab', { skip }, () => {
  const { doc, css, styleOf } = home;
  const $ = (s) => doc.querySelector(s);
  assert.ok(doc.documentElement.classList.contains('home'));
  assert.match(css, /html\.z2\.home\{[^}]*--home-ground:#1f3346/i);
  assert.match(css, /html\.z2\.home body\{[^}]*var\(--home-ground\)/);
  assert.match(css, /\.hero\[[^\]]+\]:{1,2}before\{[^}]*repeating-conic-gradient\(/);
  assert.equal(doc.querySelectorAll('h1').length, 1);
  assert.equal(doc.querySelectorAll('.home-poster .home-pin').length, 2);
  assert.equal(doc.querySelectorAll('.tape, .cartel, .z2-band, .z2-plate').length, 0, 'nothing of the former page');
  assert.equal(doc.querySelectorAll('h2.home-slab').length, 2);
  assert.ok($('.manifesto .plate p'));
  const button = $('.words a');
  assert.equal(button.getAttribute('href'), T.fr.site.org.url);
  assert.equal(button.getAttribute('target'), '_blank');
  for (const label of doc.querySelectorAll('a.tile .label')) assert.match(styleOf(label).backgroundColor, /^(transparent|rgba\(0, 0, 0, 0\)|)$/, 'a tile\'s text on the wall');
  // The ring of the product's colour, for the pointer and for the keyboard, on the frame that crops the
  // poster's dark margins — never on what is cropped.
  assert.match(css, /\.tile\[[^\]]+\]:hover \.frame\[[^\]]+\],\.tile\[[^\]]+\]:focus-visible \.frame\[[^\]]+\]\{[^}]*box-shadow:[^}]*var\(--tile-accent\)/);
  for (const img of doc.querySelectorAll('img[data-catalog-tile]')) assert.ok(img.parentElement.matches('.frame'), 'every poster in its frame');
});

test('6. nothing of the home page on a product page: neither the root\'s class, nor an element allowed to tilt, nor its rules; the common footer and its stamp', { skip }, () => {
  assert.ok(productPages.length > 5);
  for (const file of productPages) {
    const { doc, css } = open(file);
    assert.equal(doc.documentElement.className, 'z2', file);
    assert.equal(doc.querySelectorAll([...TILTED.map((c) => `.${c}`), '[data-sketch]', '.home-foot'].join()).length, 0, file);
    assert.doesNotMatch(css, /--home-|\.home\b/, `${file}: no rule of the home page in its stylesheets`);
    assert.ok(doc.querySelector('footer.foot a.foot-stamp'), `${file}: its footer`);
  }
});
