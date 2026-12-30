// The home page, in what opening it does not show: the reading order, the texts in both languages and
// where their lines are cut, what screen readers and the pointer get, the contrast of what is written on
// the wall, the layout at every width, a classic scroll bar in the window or not (columns, the label and
// the stamp beside the poster, the notes and their arrows), where the chalk sketches fit and never take a
// product's place, the titles of the shelves whatever a member writes for a section. And what the pages
// share: one wall, one footer, nothing of the home page alone on a product page. The colours, the
// shadows, the angles and the sizes are not tested: they are seen. Two values are, because widths were
// measured with them: the angle of the chalk in the bar (test/header.test.mjs, 13b) and the 20 px of the
// words of the notes, with the space between their letters (21). The arithmetic of the sketches
// (src/lib/home.mjs) is tested on every count of products, the built page on the simulator's catalog.
//
// Run after a build (`## Test` of CLAUDE.md builds first, on the simulator): it reads dist/. jsdom
// applies the stylesheets of dist/ but lays nothing out and reads no media query: what depends on a
// width is computed from the rules (test/support.mjs).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { JSDOM, VirtualConsole } from 'jsdom';

import { readConfig } from '../zurp-o-matic/config.mjs';
import { catalogSections } from '../zurp-o-matic/catalog/assemble.mjs';
import { loadBuiltCatalog } from '../zurp-o-matic/catalog/built.mjs';
import { TILTED_HOME, cssRules } from '../scripts/lib/check-style.mjs';
import { catalogContent } from '../src/lib/content.mjs';
import { MOON_SECTION, ROCKET_SECTION, freeCells, shelfId, sketchOf } from '../src/lib/home.mjs';
import { siteTexts } from '../src/lib/languages.mjs';
import { splitTop, styled } from './support.mjs';

const ROOT = join(import.meta.dirname, '..');
const DIST = readConfig(ROOT).files.dist;
const skip = !existsSync(join(DIST, 'index.html')) && 'no dist/: run the build first';
const T = siteTexts(ROOT);

const read = (file) => readFileSync(join(DIST, file), 'utf8');
/** A page of dist/ with the stylesheets of dist/ it links put inline; their text, scope attributes and quotes out. */
function open(file) {
  const doc = new JSDOM(read(file), { virtualConsole: new VirtualConsole() }).window.document;
  for (const link of doc.querySelectorAll('link[rel="stylesheet"][href^="/"]')) {
    const style = doc.createElement('style');
    style.textContent = read(link.getAttribute('href').slice(1));
    link.replaceWith(style);
  }
  const css = [...doc.querySelectorAll('style')].map((s) => s.textContent).join('\n').replace(/\[data-astro-cid-[\w-]+\]/g, '');
  return { doc, css, styleOf: (el) => doc.defaultView.getComputedStyle(el) };
}
const home = skip ? null : open('index.html');
const productPages = skip ? [] : readdirSync(DIST, { withFileTypes: true }).filter((e) => e.isDirectory() && existsSync(join(DIST, e.name, 'index.html'))).map((e) => `${e.name}/index.html`);

/** The bodies of the media queries of `css` whose condition matches `query`, joined. */
const inMedia = (css, query) => [...css.matchAll(/@media\s*([^{]+)\{((?:[^{}]|\{(?:[^{}]|\{[^{}]*\})*\})*)\}/g)].filter(([, q]) => query.test(q.replace(/\s/g, ''))).map(([, , body]) => body).join('\n');
/** `css` without its media queries. */
const outOfMedia = (css) => css.replace(/@media[^{]+\{(?:[^{}]|\{(?:[^{}]|\{[^{}]*\})*\})*\}/g, '');
/** The query of the phones' rules, the site's one breakpoint (test/breakpoint.test.mjs). */
const PHONE = /^\(width<720px\)$/;
/** The declarations of the rules of `css` one of whose selectors is `selector`, the last one of each property. */
const declared = (css, selector) =>
  Object.fromEntries(cssRules(css).filter((r) => r.selectors.includes(selector)).flatMap((r) => r.declarations).map((d) => [d.property, d.value]));
/** What paints the wall in `css`, media queries included: of each rule on the root, the body, the compact bar or one of their pseudo-elements, [its selector, its backgrounds and what they are made of]. */
const wallRules = (css) =>
  cssRules(css).flatMap((r) => r.selectors.map((s) => [s.replace('::', ':'), r.declarations.filter((d) => /^(background(-\w+)*|--z2-wall-.*|--z2-grain|--site-bar-wash|opacity|mix-blend-mode)$/.test(d.property)).map((d) => `${d.property}: ${d.value}`)]))
    .filter(([s, painted]) => painted.length > 0 && /(^|\s)(html[^\s]*|body[^\s]*|[^\s]*\.site-bar(?![-\w])[^\s]*)$/.test(s));
/** The colours of a CSS value in their order, `#rrggbb(aa)` or `rgb()`: [r, g, b, opacity to the nearest 0.005]. */
const colours = (value) =>
  [...value.matchAll(/#([0-9a-f]{8}|[0-9a-f]{6})\b|rgba?\(([^)]*)\)/gi)].map(([, hex, rgb]) => {
    const [r, g, b, a = 1] = hex ? hex.match(/../g).map((x, i) => (i < 3 ? parseInt(x, 16) : parseInt(x, 16) / 255)) : rgb.split(/[\s,/]+/).filter(Boolean).map(Number);
    return [r, g, b, Math.round(a * 200) / 200];
  });
/** The colour `[r, g, b, a]` laid on an opaque one. */
const over = (under, [r, g, b, a]) => [r, g, b].map((c, i) => c * a + under[i] * (1 - a));
/** The contrast of two opaque colours (WCAG). */
const contrast = (...pair) => {
  const luminance = (rgb) => rgb.slice(0, 3).map((c) => (c / 255 <= 0.04045 ? c / 255 / 12.92 : ((c / 255 + 0.055) / 1.055) ** 2.4)).reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i], 0);
  const [light, dark] = pair.map(luminance).sort((a, b) => b - a);
  return (light + 0.05) / (dark + 0.05);
};
/** The angle an element is turned by at `width`, in degrees, and a point turned by one around the origin. */
const angleOf = (css, el, width) => Number(css.value(el, 'transform', width).match(/rotate\((-?[\d.]+)deg\)/)[1]);
const turn = ([x, y], degrees) => {
  const a = (degrees * Math.PI) / 180;
  return [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)];
};

test('1. the page, from top to bottom — the reading order, which is the phone\'s: the big header (plate in the h1, subtitle, the line chalked under it, button of the languages), the poster, the pinned label, the « => GitHub » stamp, the manifesto\'s worn plate, the catalog, the common footer', { skip }, () => {
  const { doc } = home;
  const inOrder = [
    '.site-head-full h1 img.site-head-plate', '.site-head-full p.site-head-subtitle', '.site-head-full .site-head-subtitle + p.chalk-line', '.site-head-full .lang-switch',
    '.affiche img.affiche-img', '.affiche + .aside .cartel .pin', '.cartel .tagline', '.cartel .pitch', 'a.stamp',
    'section.manifesto.z2-plate h2.z2-band', 'section.catalog h2.z2-band', 'footer.foot .foot-line',
  ].map((selector) => {
    const found = doc.querySelectorAll(selector);
    assert.equal(found.length, 1, `${selector}: once`);
    return [selector, found[0]];
  });
  for (let i = 1; i < inOrder.length; i++) {
    const [[before, a], [after, b]] = [inOrder[i - 1], inOrder[i]];
    assert.ok(a.compareDocumentPosition(b) & 4, `${before}, then ${after}`);
  }
  assert.equal(doc.querySelectorAll('h1').length, 1);
  const stamp = doc.querySelector('a.stamp');
  assert.equal(stamp.getAttribute('href'), T.fr.site.org.url);
  assert.equal(stamp.getAttribute('target'), null, 'in the same tab');
  assert.equal(stamp.firstElementChild.textContent, '=>');
  for (const lang of ['fr', 'en']) assert.equal(doc.querySelector(`.site-head-full .site-head-subtitle [lang="${lang}"]`).textContent, T[lang].site.header.subtitle);
  const cells = [...doc.querySelectorAll('.shelf .grid > *')];
  assert.ok(cells.filter((c) => c.matches('a.tile')).length > 5 && cells.every((c) => c.matches('a.tile, [data-sketch]')), 'on the shelves, the products, the sketches and nothing else');
});

test('3. the browser\'s own bars have the blue of the wall, on every page: `theme-color`, and `--z2-wall-ground` of the styles, are written apart and change together', { skip }, () => {
  for (const file of ['index.html', ...productPages]) {
    const { doc, css } = open(file);
    assert.equal(doc.querySelector('meta[name="theme-color"]').content, declared(css, 'html.z2')['--z2-wall-ground'], file);
  }
});

test('3b. one wall on the whole site: what paints it — the root, the page, the grain over it, the compact bar and its wash — is the same on every product page as on the home page', { skip }, () => {
  assert.ok(productPages.length > 5);
  const ours = wallRules(home.css);
  assert.ok(ours.length > 0);
  for (const file of productPages) assert.deepEqual(wallRules(open(file).css), ours, file);
});

test('3c. every text written on the wall, on every page, on a phone and on a wide screen: 4.5:1 at least on its ground, the wall\'s or the compact bar\'s; on a strong line of its grid (a fine one lies under it), 1 px wide, the chalk too, and the cream 4.2:1, the one exception', { skip }, () => {
  const root = declared(home.css, 'html.z2');
  const [[ground], [cream], [chalk], [fine], [strong]] = ['--z2-wall-ground', '--z2-cream', '--z2-chalk', '--z2-wall-line', '--z2-wall-line-major'].map((name) => colours(root[name]));
  const [wash] = colours(declared(home.css, 'html.z2 .site-bar')['--site-bar-wash']);
  const line = over(over(ground, fine), strong);
  for (const [what, text, least] of [['chalk', chalk, 4.5], ['cream', cream, 4.2]]) {
    const ratio = contrast(text, line);
    assert.ok(ratio >= least, `${what} on a strong line: ${ratio.toFixed(2)}`);
  }
  const seen = new Set();
  for (const file of ['index.html', ...productPages]) {
    const { doc } = open(file);
    const css = styled(doc);
    /** What `el` is written on: the first of its ancestors, itself included, that has a ground. */
    const under = (el, width) => {
      let up = el;
      while (!up.matches('body') && !['background', 'background-color'].some((p) => css.declared(up, width).has(p))) up = up.parentElement;
      return up;
    };
    for (const el of doc.querySelectorAll('body *')) {
      if (el.closest('script, style, template') || ![...el.childNodes].some((n) => n.nodeType === 3 && n.data.trim())) continue;
      for (const width of [390, 1440]) {
        const on = under(el, width);
        if (!on.matches('body, .site-bar')) continue;
        // A drawing's letters are filled; what they are in says with what.
        let from = el;
        while (el.closest('svg') && !css.declared(from, width).has('fill')) from = from.parentElement;
        const [text] = colours(css.resolved(from, el.closest('svg') ? 'fill' : 'color', width));
        const wall = on.matches('.site-bar') ? over(ground, wash) : ground;
        const ratio = contrast(over(wall, text), wall);
        assert.ok(ratio >= 4.5, `${file}, ${width} px, « ${el.textContent.trim()} »: ${ratio.toFixed(2)}`);
        for (const what of ['.site-bar .site-head-subtitle', '.site-bar .chalk-line', '.site-head-full .site-head-subtitle', '.site-head-full .chalk-line', '.shelf-title', '.chalk-note', '.moon', '.category']) if (el.closest(what)) seen.add(what);
      }
    }
  }
  assert.equal(seen.size, 8, `read on the wall: ${[...seen].join(', ')}`);
});

test('5. the title of every shelf holds on one line, in each language, at every width: it never wraps, and is no wider than the shelf', { skip }, () => {
  const titles = [...home.doc.querySelectorAll('h3.shelf-title.z2-signature')];
  assert.equal(titles.length, home.doc.querySelectorAll('.shelf').length);
  const said = titles.map((h) => h.textContent);
  for (const lang of ['fr', 'en']) assert.ok(said.some((t) => t.includes(T[lang].sections.future)), `« ${T[lang].sections.future} » is a title`);
  for (const h of titles) for (const el of [h, ...h.querySelectorAll('span')]) assert.equal(home.styleOf(el).whiteSpace, 'nowrap', `« ${h.textContent} »`);
  const line = declared(home.css, '.shelf-title');
  assert.equal(line['max-width'], '100%');
});

test('8. nothing of the home page alone on a product page: not the root\'s class, not its rules, not an element of its own, no sketch; nothing tilted there but the line in chalk of the compact bar', { skip }, () => {
  assert.ok(productPages.length > 5);
  for (const file of productPages) {
    const { doc, css, styleOf } = open(file);
    assert.equal(doc.documentElement.className, 'z2', file);
    assert.equal(doc.querySelectorAll([...TILTED_HOME.map((c) => `.${c}`), '[data-sketch]', '.home-chalk'].join()).length, 0, file);
    const tilted = [...doc.querySelectorAll('body *')].filter((el) => /rotate|skew|matrix/.test(styleOf(el).transform));
    assert.deepEqual(tilted, [doc.querySelector('.site-bar > .site-head-inner > .site-head-subtitle + p.chalk-line')], `${file}: what tilts, ${tilted.map((el) => el.className)}`);
    assert.equal(doc.querySelectorAll('.chalk-line').length, 1, `${file}: the class of the exception, on nothing else`);
    assert.doesNotMatch(css, /--home-|\.home(?![-\w])|\.home-(band|chalk|plan)|\.moon|\.chalk-(?!line(?![-\w])|part(?![-\w]))|\.note-/i, `${file}: no rule of the home page in its stylesheets`);
  }
});

test('9. the letters of the two title bands, on every colour of their ground: 3:1 at least, what a large title needs', { skip }, () => {
  const css = styled(home.doc);
  const bands = [...home.doc.querySelectorAll('.z2-band')];
  assert.equal(bands.length, 2);
  for (const band of bands) {
    const [text] = colours(css.resolved(band, 'color', 1440));
    const grounds = colours(css.resolved(band, 'background', 1440)).filter(([, , , a]) => a === 1);
    assert.ok(grounds.length > 0, `${band.id}: an opaque ground`);
    for (const ground of grounds) assert.ok(contrast(text, ground) >= 3, `${band.id}: ${contrast(text, ground).toFixed(2)}`);
  }
});

test('10b. the first sentence of the pinned label, on the two lines content/ writes (`home.taglineLines`), in each language: cut after « hardware », after « astro », a space kept between the lines for who reads the text alone; the same words as `tagline`, which stays in one piece everywhere else, the organisation\'s README first', { skip }, () => {
  const tagline = home.doc.querySelector('.cartel .tagline');
  const LINES = { en: ['Astronomy hardware', 'out of the workshop.'], fr: ['Matériel astro', "sorti de l'atelier."] };
  for (const [lang, lines] of Object.entries(LINES)) {
    const { site } = T[lang];
    const shown = tagline.querySelector(`[lang="${lang}"]`).cloneNode(true);
    assert.equal(shown.textContent, lines.join(' '), `${lang}: one space between the lines, in the text`);
    assert.deepEqual([...shown.querySelectorAll('*')].map((el) => el.localName), ['br'], `${lang}: one line break, and no other element`);
    shown.querySelector('br').replaceWith('\n');
    assert.deepEqual(shown.textContent.split('\n').map((line) => line.trim()), lines, `${lang}: its lines`);
    // The two keys of content/ say the same, and `tagline` has neither line break nor markup.
    assert.equal(site.home.taglineLines.trim().split(/\s*\n\s*/).join(' '), site.tagline, `${lang}: \`home.taglineLines\` and \`tagline\`, the same words`);
    assert.doesNotMatch(site.tagline, /[\n<>]/, `${lang}: \`tagline\` in one piece`);
  }
  // The README the kit wrote from this build (`## Test` writes it before the tests).
  const readme = join(ROOT, '.zurp-catalog', 'readme-kit', 'profile', 'README.md');
  assert.ok(existsSync(readme), 'the README kit: node zurp-o-matic/readme-kit.mjs after the build');
  assert.ok(readFileSync(readme, 'utf8').split('\n').includes('*Astronomy hardware out of the workshop.*'), 'the organisation\'s README, in English: the sentence on one line, in its italics');
});

test('11. the title of the manifesto has the lines its text is written with (content/site.yml, content/en.yml), in each language: a line break written there is one on the page, at the same place, at every width, and nowhere else; read without its lines, its words stay apart', { skip }, () => {
  const { doc, css } = home;
  const title = doc.querySelector('#manifesto-title').cloneNode(true);
  const squash = (text) => text.replace(/\s+/g, ' ').trim();
  for (const lang of ['fr', 'en']) {
    const written = T[lang].site.home.manifestoTitle.trim().split('\n').map(squash);
    const shown = title.querySelector(`[lang="${lang}"]`);
    // What a reader of the text alone gets — a screen reader, a search engine —, before any line is made.
    assert.equal(squash(shown.textContent), written.join(' '), `${lang}: the words apart, no markup among them`);
    assert.ok([...shown.querySelectorAll('*')].every((el) => el.matches('br')), `${lang}: line breaks, and no other element`);
    for (const br of shown.querySelectorAll('br')) br.replaceWith('\u2028');
    assert.deepEqual(shown.textContent.split('\u2028').map(squash), written, `${lang}: its lines`);
  }
  assert.doesNotMatch(css, /(^|[\s,{}])br[\s,{:]/, 'no rule on a line break: it holds at every width');
});

test('12. where the sketches fit, for every count of products: the moon only where the last row of three columns has a free cell; the rocket\'s sheet in the free cells of three columns, on a row of its own when there is none; no sketch on another shelf, none on an empty one', () => {
  //                      products:   1  2  3  4  5  6
  assert.deepEqual([1, 2, 3, 4, 5, 6].map((n) => freeCells(n, 3)), [2, 1, 0, 2, 1, 0]);
  assert.deepEqual([1, 2, 3, 4, 5, 6].map((n) => sketchOf(MOON_SECTION, n)?.kind ?? null), ['moon', 'moon', null, 'moon', 'moon', null]);
  assert.deepEqual([1, 2, 3, 4].map((n) => sketchOf(ROCKET_SECTION, n)), [2, 1, 0, 2].map((span) => ({ kind: 'rocket', span })));
  for (const [section, count] of [[MOON_SECTION, 0], [ROCKET_SECTION, 0], ['cameras', 1]]) assert.equal(sketchOf(section, count), null, section);
  const ids = catalogContent(ROOT).sections.map((s) => s.id);
  for (const id of [MOON_SECTION, ROCKET_SECTION]) assert.ok(ids.includes(id), `${id}: a section of content/catalog.yml`);
});

test('13. the sketches on the page: each after the last product of its shelf, as sketchOf says of its products, with its words (content/) in French and in English, hidden from screen readers; from 720 px on, beside the products of three columns; under it, no moon, and the rocket\'s sheet on a row of its own', { skip }, async () => {
  const { doc, css } = home;
  const { products } = await loadBuiltCatalog({ root: ROOT });
  const sections = catalogSections(catalogContent(ROOT).sections, products).map((s) => s.id);
  const drawn = [];
  for (const shelf of doc.querySelectorAll('.shelf')) {
    const id = sections.find((s) => shelfId(s) === shelf.getAttribute('aria-labelledby'));
    assert.ok(id, `${shelf.getAttribute('aria-labelledby')}: the shelf of a section of the catalog`);
    const cells = [...shelf.querySelector('.grid').children];
    const count = products.filter((p) => p.section === id).length;
    const sketch = sketchOf(id, count);
    assert.ok(count > 0 && cells.slice(0, count).every((c) => c.matches('a.tile')), `${id}: every product first`);
    assert.deepEqual(cells.slice(count).map((c) => c.dataset.sketch), sketch ? [sketch.kind] : [], `${id}: then its sketch, if any`);
    if (!sketch) continue;
    drawn.push(sketch.kind);
    const el = cells.at(-1);
    assert.equal(el.getAttribute('aria-hidden'), 'true');
    if (sketch.kind === 'rocket') assert.deepEqual([...el.classList].filter((c) => c.startsWith('plan-span-')), sketch.span ? [`plan-span-${sketch.span}`] : []);
    for (const lang of ['fr', 'en']) assert.deepEqual([...el.querySelectorAll(`text [lang="${lang}"]`)].map((x) => x.textContent).sort(), Object.values(T[lang].site.home.sketches[sketch.kind]).sort(), `${sketch.kind}: its words in ${lang}`);
  }
  assert.deepEqual(drawn, ['moon', 'rocket'], 'the simulator draws both');
  // The rules, on both sides of the breakpoint: the columns and the sketches change together.
  const phone = inMedia(css, PHONE);
  const [wide, narrow] = [outOfMedia(css), `${outOfMedia(css)}\n${phone}`];
  assert.equal(declared(wide, '.shelves')['--cols'], '3');
  assert.equal(declared(wide, '.grid')['grid-template-columns'].replace(/\s/g, ''), 'repeat(var(--cols),minmax(0,1fr))');
  assert.notEqual(declared(wide, '.moon').display, 'none');
  assert.equal(declared(phone, '.moon').display, 'none');
  /** The `grid-column` the sheet gets from `sheet`, the last of the rules on its classes, of equal weight. */
  const column = (sheet, n) => cssRules(sheet).filter((r) => r.selectors.some((x) => ['.home-plan', `.plan-span-${n}`].includes(x))).flatMap((r) => r.declarations).filter((d) => d.property === 'grid-column').at(-1).value;
  assert.match(column(wide, 0), /^1\s*\/\s*-1$/, 'a full row: a row of its own');
  for (const n of [1, 2]) {
    assert.equal(column(wide, n), `span ${n}`, 'in the free cells');
    assert.match(column(narrow, n), /^1\s*\/\s*-1$/, 'on a phone, a row of its own');
  }
});

test('14. one footer on the whole site: the home page\'s, to the letter, on every product page, under the same rules', { skip }, () => {
  const footer = (file) => read(file).match(/<footer[\s\S]*?<\/footer>/g);
  const [ours, ...more] = footer('index.html');
  assert.equal(more.length, 0);
  const rules = (css) => cssRules(css).filter((r) => r.selectors.some((s) => /\.foot(?!\w)|\.z2-signature|--z2-font-hand/.test(s))).filter((r) => !r.selectors.some((s) => /shelf-title/.test(s))).map((r) => JSON.stringify(r)).sort();
  const looks = ({ doc, styleOf }) => [...doc.querySelectorAll('footer, footer *')].map((el) => styleOf(el).cssText);
  assert.ok(productPages.length > 5);
  const look = looks(home);
  for (const file of productPages) {
    const page = open(file);
    assert.deepEqual(footer(file), [ours], `${file}: the same footer`);
    assert.deepEqual(rules(page.css), rules(home.css), `${file}: the same rules`);
    assert.deepEqual(looks(page), look, `${file}: the same look`);
  }
});

test('16. the line in chalk under the subtitle, in the big header and in the compact bar of every page: its words, in each language, written once in content/, once in each header, a text every reader gets; in the big header, cut after its comma and nowhere else where it takes two lines (test/header.test.mjs, test 6b)', { skip }, () => {
  const { doc, styleOf } = home;
  const LINE = { en: 'Low-tech by conviction, over-engineered by principle.', fr: 'Low-tech par conviction, surdimensionné par principe.' };
  const line = doc.querySelector('.site-head-full .site-head-subtitle + .chalk-line');
  assert.equal(line.localName, 'p');
  assert.deepEqual([...line.querySelectorAll('[lang]')].map((el) => [el.lang, el.textContent]).sort(), Object.entries(LINE).sort());
  for (const [lang, words] of Object.entries(LINE)) {
    assert.equal(T[lang].site.home.chalkLine, words, `${lang}: written in content/`);
    assert.equal(doc.body.textContent.split(words).length - 1, 2, `${lang}: once in each header of the page`);
    // Its two parts, each in one piece, a space between them: the one place a line can end.
    const parts = [...line.querySelectorAll(`[lang="${lang}"] > .chalk-part`)];
    assert.deepEqual(parts.map((el) => el.textContent), words.split(/(?<=,) /), `${lang}: cut after the comma`);
    assert.equal(parts.length, 2);
    assert.equal(parts[0].nextSibling.textContent, ' ');
    for (const el of parts) assert.equal(styleOf(el).whiteSpace, 'nowrap', el.textContent);
  }
  assert.equal(line.closest('[aria-hidden], [hidden], [role]'), null, 'read by screen readers');
  // In the compact bar of every page: the same words.
  for (const page of [home, ...productPages.map(open)]) {
    const inBar = page.doc.querySelector('.site-bar .site-head-subtitle + p.chalk-line');
    const where = page.doc.title;
    assert.deepEqual([...inBar.querySelectorAll('[lang]')].map((el) => [el.lang, el.textContent]).sort(), Object.entries(LINE).sort(), where);
    assert.equal(inBar.closest('[aria-hidden], [hidden], [role]'), null, where);
  }
});

/**
 * As Chromium draws it: the longer line of the title of the label, « Astronomy hardware », in px.
 */
const LABEL_TITLE = 174;
/** The width a classic scroll bar takes from the page: the media queries and `vw` still count it. */
const SCROLL_BAR = 17;
/**
 * The sizes the rules give the home page in a window `width` px wide, `room` px of them for the page:
 * the poster and the label, the gap between them, the label's inside, and the columns of the catalog,
 * their number and their width.
 */
function layout(css, doc, width, room) {
  const [container, display, label, shelves, grid] = ['.hero-body', '.display', '.cartel', '.shelves', '.shelf .grid'].map((s) => doc.querySelector(s));
  const len = (el, p, of) => css.length(el, css.value(el, p, width), width, of);
  const content = Math.min(room, len(container, 'max-width')) - len(container, 'padding-left') - len(container, 'padding-right');
  const own = css.value(display, 'max-width', width);
  const wide = own === undefined ? content : Math.min(content, len(display, 'max-width'));
  const tracks = splitTop(css.value(display, 'grid-template-columns', width), ' ');
  assert.match(tracks[0], /^minmax\(0,\s*1fr\)$/);
  const between = tracks.length > 1 ? len(display, 'column-gap') : 0;
  const aside = tracks.length > 1 ? css.length(display, tracks[1], width, wide) : wide;
  const poster = tracks.length > 1 ? wide - between - aside : wide;
  // Of the grid: a number of columns, or as many as hold at the smallest width it says.
  const gap = css.length(grid, css.substitute(grid, css.value(grid, 'column-gap', width), width), width);
  const [, count, track] = css.value(grid, 'grid-template-columns', width).replace(/\s+/g, ' ').match(/^repeat\((auto-fill|var\(--cols\)), ?minmax\((.*), ?1fr\)\)$/);
  const columns = count === 'auto-fill' ? Math.max(1, Math.floor((content + gap) / (css.length(grid, track, width, content) + gap))) : Number(css.value(shelves, '--cols', width));
  return {
    side: tracks.length, poster, aside, between, columns, gap,
    label: aside - len(label, 'padding-left') - len(label, 'padding-right'),
    column: (content - (columns - 1) * gap) / columns,
  };
}

test('17. from 720 to 1440 px, the poster and the label side by side, three columns of products: each shrinks with the window, never by more than 4 px for one of window; the title of the label keeps the room of its two lines', { skip }, () => {
  const { doc } = home;
  const css = styled(doc);
  for (const bar of [0, SCROLL_BAR]) {
    let before = null;
    for (let width = 720; width <= 1440; width++) {
      const now = layout(css, doc, width, width - bar);
      const where = `a window of ${width} px, ${width - bar} for the page`;
      assert.deepEqual([now.side, now.columns], [2, 3], where);
      assert.ok(now.label >= LABEL_TITLE, `${where}: ${now.label.toFixed(1)} px inside the label`);
      for (const [what, size] of Object.entries(before ?? {})) assert.ok(Math.abs(now[what] - size) <= 4, `${where}: ${what} from ${size} to ${now[what]} px`);
      before = now;
    }
  }
});

test('18. under 720 px, one column; two products in a row from a 480 px window on, a classic scroll bar in it or not, one on a phone, never three, none narrower than 200 px where they are two', { skip }, () => {
  const { doc } = home;
  const css = styled(doc);
  for (const bar of [0, SCROLL_BAR]) {
    for (let width = 320; width < 720; width++) {
      const now = layout(css, doc, width, width - bar);
      const where = `a window of ${width} px, ${width - bar} for the page`;
      assert.equal(now.side, 1, where);
      if (width >= 480) assert.equal(now.columns, 2, where);
      if (width <= 440) assert.equal(now.columns, 1, where);
      assert.ok(now.columns <= 2 && (now.columns === 1 || now.column >= 200), `${where}: ${now.columns} columns of ${now.column} px`);
    }
  }
});

/**
 * The lines of the pitch of the label, in the longer language, the French, as Chromium draws them without
 * rounding the letters to the pixel, as most screens do (Linux rounds them, and draws one line less in
 * places): from each inside width of the label, in px, how many.
 */
const PITCH_LINES = [[0, 8], [190, 7], [217, 6]];
/** The height of the label in a window `width` px wide, `inside` px of it for its text. */
function labelHeight(css, doc, width, inside) {
  const [label, tagline, pitch] = ['.cartel', '.cartel .tagline', '.cartel .pitch'].map((s) => doc.querySelector(s));
  const px = (el, p) => css.px(el, p, width);
  const lines = PITCH_LINES.findLast(([from]) => inside >= from)[1];
  return px(label, 'padding-top') + 2 * css.line(tagline, width) + px(tagline, 'padding-bottom') + px(tagline, 'border-bottom-width') + px(tagline, 'margin-bottom') + lines * css.line(pitch, width) + px(label, 'padding-bottom');
}

test('19. the « => GitHub » stamp, hung under the label out of the flow, ends 24 px at least over the red band of the manifesto, tilt included, at every width from 720 px on, a classic scroll bar in the window or not: what the words of the cat\'s note need between the two (test 21)', { skip }, () => {
  const { doc } = home;
  const css = styled(doc);
  const [hero, display, hook, stamp, manifesto, title] = ['.hero', '.display', '.stamp-hook', '.stamp', '.manifesto', '.manifesto .section-title'].map((s) => doc.querySelector(s));
  assert.equal(css.value(hook, 'position', 1440), 'absolute');
  assert.equal(css.value(hook, 'top', 1440), '100%', 'from the bottom of the label');
  assert.equal(css.value(display, 'align-items', 1440), 'center', 'the label centred on the poster');
  for (const bar of [0, SCROLL_BAR]) {
    for (let width = 720; width <= 1440; width++) {
      const px = (el, p) => css.px(el, p, width);
      const at = layout(css, doc, width, width - bar);
      const card = labelHeight(css, doc, width, at.label);
      // As high as the poster (test 22).
      const row = (at.poster * 2) / 3;
      const own = ['padding-top', 'padding-bottom', 'border-top-width', 'border-bottom-width'].reduce((sum, p) => sum + px(stamp, p), 0) + css.line(stamp, width);
      const ends = (row + card) / 2 + px(hook, 'padding-top') + own;
      // The title's `em` is its own size; the band turns on its bottom left corner: its right end rises.
      const size = px(title, 'font-size');
      const pull = css.length(title, css.value(title, 'margin-top', width).replace(/([\d.]+)em\b/g, (_, n) => `${n * size}px`), width);
      const wide = Math.min(width - bar, 1140) - 48 - px(manifesto, 'padding-left') - px(manifesto, 'padding-right');
      const band = row + px(hero, 'padding-bottom') + px(manifesto, 'margin-top') + px(manifesto, 'padding-top') + pull - wide * Math.sin((-angleOf(css, title, width) * Math.PI) / 180);
      assert.ok(band - ends >= 24, `a window of ${width} px, ${width - bar} for the page: ${(band - ends).toFixed(1)} px between the stamp and the band`);
    }
  }
});

/** Where the belly of the cat is in the poster's file, as fractions of its width and of its height: the tip of the arrow, just under it. */
const BELLY = [0.796, 0.757];
/** The ink of the words of a note at 20 px, 0.05em between the letters, in the font's outlines: over and under the line, and the longer, the French of the cat's, wide. */
const INK = { over: 15.4, under: 7.5, wide: 168 };

test('20. two notes chalked beside the poster, each with its arrow, hidden from screen readers, out of the flow, the pointer through them: their words in each language; none on phones', { skip }, () => {
  const { doc, css, styleOf } = home;
  const NOTES = {
    tape: { in: '.affiche', en: 'load-bearing tape', fr: 'scotch porteur' },
    cat: { in: '.aside', en: 'fig. 1: engine (cat)', fr: 'fig. 1 : moteur (chat)' },
  };
  const notes = [...doc.querySelectorAll('.chalk-note')];
  assert.deepEqual(notes.map((el) => el.dataset.sketch), ['note-tape', 'note-cat']);
  for (const [kind, said] of Object.entries(NOTES)) {
    const note = doc.querySelector(`.note-${kind}`);
    assert.ok(note.parentElement.matches(said.in), `${kind}: in ${said.in}`);
    assert.equal(note.getAttribute('aria-hidden'), 'true');
    assert.equal(note.querySelectorAll('svg.home-chalk text').length, 1);
    assert.ok(note.querySelectorAll('path.arrow').length === 1, `${kind}: its arrow`);
    for (const lang of ['fr', 'en']) {
      assert.equal(T[lang].site.home.sketches.poster[kind], said[lang], `${kind}, ${lang}: written in content/`);
      assert.equal(note.querySelector(`text [lang="${lang}"]`).textContent, said[lang]);
    }
    const style = styleOf(note);
    assert.deepEqual([style.position, style.pointerEvents], ['absolute', 'none']);
  }
  assert.equal(declared(outOfMedia(css), '.chalk-note').display, undefined);
  assert.equal(declared(inMedia(css, PHONE), '.chalk-note').display, 'none');
});

test('21. the notes beside the poster from 720 to 1440 px, a classic scroll bar in the window or not: the tip of one arrow is off the tape of the top right corner by 12 px at most, the tip of the other under the belly of the cat, the poster\'s tilt counted; the words of the cat\'s are 6 px at least under the stamp and 12 px at least from the edge of the window', { skip }, () => {
  const { doc } = home;
  const css = styled(doc);
  const [display, aside, affiche, tape, note, cat, stamp, hook] = ['.display', '.aside', '.affiche', '.tape.tr', '.note-tape', '.note-cat', '.stamp', '.stamp-hook'].map((s) => doc.querySelector(s));
  // INK is that of these letters: in others it says nothing.
  const letters = cat.querySelector('text');
  assert.equal(css.px(letters, 'font-size', 1440), 20, 'the words of a note: measure their ink again (INK)');
  assert.equal(css.px(letters, 'letter-spacing', 1440), 1, 'the words of a note: measure their ink again (INK)');
  assert.equal(css.value(display, 'container-type', 1440), 'inline-size', 'what 100cqw is the width of');
  assert.equal(css.value(aside, 'position', 1440), 'relative');
  for (const bar of [0, SCROLL_BAR]) {
    for (let width = 720; width <= 1440; width++) {
      const where = `a window of ${width} px, ${width - bar} for the page`;
      const at = layout(css, doc, width, width - bar);
      const row = at.poster + at.between + at.aside;
      /** A length of `el`, its percentages of `of`, 100cqw being the row's width. */
      const len = (el, property, of) => css.length(el, css.substitute(el, css.value(el, property, width), width).replace(/([\d.]+)cqw/g, (_, n) => `${(n * row) / 100}px`), width, of);

      // The tape's: in the poster, before its tilt. In the tape's own axes, from its centre.
      const [w, h] = [len(tape, 'width', at.poster), len(tape, 'height', at.poster)];
      const [, dx, dy] = css.value(tape, 'transform', width).match(/translate\((-?[\d.]+)%,\s*(-?[\d.]+)%\)/).map(Number);
      const centre = [at.poster - w / 2 + (dx / 100) * w, h / 2 + (dy / 100) * h];
      assert.deepEqual(['top', 'left'].map((p) => css.value(note, p, width)), ['0', '100%']);
      const tip = [at.poster + len(note, 'margin-left', at.poster), len(note, 'margin-top', at.poster)];
      const [u, v] = turn([tip[0] - centre[0], tip[1] - centre[1]], -angleOf(css, tape, width));
      const off = Math.hypot(Math.max(0, Math.abs(u) - w / 2), Math.max(0, Math.abs(v) - h / 2));
      assert.ok(off >= 3 && off <= 12, `${where}: the tip, ${off.toFixed(1)} px off the tape`);

      // The cat's: from the poster's centre, one gap and half the poster at the left of the paper's side.
      assert.deepEqual(['top', 'left'].map((p) => css.value(cat, p, width)), ['50%', '0']);
      const seen = [len(cat, 'margin-left', at.aside) + at.between + at.poster / 2, len(cat, 'margin-top', at.aside)];
      const [x, y] = turn(seen, -angleOf(css, affiche, width));
      const belly = [0.5 + x / at.poster, 0.5 + y / ((at.poster * 2) / 3)];
      for (const i of [0, 1]) assert.ok(Math.abs(belly[i] - BELLY[i]) < 0.004, `${where}: the tip at ${belly.map((n) => n.toFixed(3))} of the poster`);

      // Its words, from the lower right corner of the note's box: a place in the paper's column, under it.
      const text = cat.querySelector('text');
      const start = at.aside - len(cat, 'right', at.aside) + Number(text.getAttribute('x'));
      const margin = (width - bar - Math.min(width - bar, 1140)) / 2 + 24;
      assert.ok(at.aside + margin - (start + INK.wide) >= 12, `${where}: the words end ${(at.aside + margin - start - INK.wide).toFixed(1)} px from the edge`);
      const line = -len(cat, 'bottom') + Number(text.getAttribute('y'));
      const under = len(hook, 'padding-top') + ['padding-top', 'padding-bottom', 'border-top-width', 'border-bottom-width'].reduce((sum, p) => sum + len(stamp, p), 0) + css.line(stamp, width);
      // Their right end rises: counted up to the stamp's right side, some 60 px right of its middle.
      const rise = (at.aside / 2 + 60 - start) * Math.sin((-angleOf(css, cat.querySelector('.note-words'), width) * Math.PI) / 180);
      assert.ok(line - rise - INK.over - under >= 6, `${where}: ${(line - rise - INK.over - under).toFixed(1)} px between the stamp and the words`);
      assert.ok(line + INK.under - under <= 33, `${where}: the words, ${(line + INK.under - under).toFixed(1)} px down to the band, no more`);
    }
  }
});

test('22. from 720 px on the poster starts at the top of its row, where the big header puts it (test/header.test.mjs, test 1), in both languages, a classic scroll bar in the window or not: where the label is higher than the poster, it stands out of the row by as much on both sides; on phones, nothing of that', { skip }, () => {
  const { doc } = home;
  const css = styled(doc);
  const [display, affiche, aside] = ['.display', '.affiche', '.aside'].map((s) => doc.querySelector(s));
  let higher = 0;
  for (const bar of [0, SCROLL_BAR]) {
    for (let width = 720; width <= 1440; width++) {
      const where = `a window of ${width} px, ${width - bar} for the page`;
      assert.equal(css.value(display, 'align-items', width), 'center', where);
      for (const [el, p] of [[display, 'margin-top'], [display, 'padding-top'], [affiche, 'margin-top'], [affiche, 'margin-bottom']]) assert.equal(css.px(el, p, width), 0, `${where}: ${p}`);
      const at = layout(css, doc, width, width - bar);
      const [poster, label] = [(at.poster * 2) / 3, labelHeight(css, doc, width, at.label)];
      if (label > poster) higher++;
      const out = ['margin-top', 'margin-bottom'].map((p) => css.px(aside, p, width));
      assert.equal(out[0], out[1], `${where}: the label centred on the poster`);
      const row = Math.max(poster, label + out[0] + out[1]);
      assert.ok(row - poster < 0.01, `${where}: the poster ${((row - poster) / 2).toFixed(1)} px under the top of its row, the label ${label.toFixed(1)} px high for ${poster.toFixed(1)}`);
    }
  }
  assert.ok(higher > 0, 'the label is higher than the poster somewhere');
  for (const width of [320, 390, 719]) for (const p of ['margin-top', 'margin-bottom']) assert.equal(css.px(aside, p, width), 0, `${width} px: ${p}`);
});

test('23. on phones, from 320 to 719 px, a classic scroll bar in the window or not: the tape of the poster starts 20 to 28 px over the poster\'s top, its tilt not counted: what the three sites agreed on starts with the tape here (test/header.test.mjs, test 6b, for the poster)', { skip }, () => {
  const { doc } = home;
  const css = styled(doc);
  const affiche = doc.querySelector('.affiche');
  for (const bar of [0, SCROLL_BAR]) {
    for (let width = 320; width < 720; width++) {
      const { poster } = layout(css, doc, width, width - bar);
      const high = (poster * 2) / 3;
      let top = Infinity;
      for (const [corner, x] of [['tl', 0], ['tr', 1]]) {
        const tape = doc.querySelector(`.tape.${corner}`);
        const [w, h] = ['width', 'height'].map((p) => css.length(tape, css.value(tape, p, width), width, poster));
        const [, dx, dy] = css.value(tape, 'transform', width).match(/translate\((-?[\d.]+)%,\s*(-?[\d.]+)%\)/).map(Number);
        // Its centre, from the poster's, then its corners, turned with it, then with the poster.
        const centre = [x * (poster - w) + w / 2 + (dx / 100) * w - poster / 2, h / 2 + (dy / 100) * h - high / 2];
        for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
          const [u, v] = turn([(sx * w) / 2, (sy * h) / 2], angleOf(css, tape, width));
          top = Math.min(top, high / 2 + turn([centre[0] + u, centre[1] + v], angleOf(css, affiche, width))[1]);
        }
      }
      assert.ok(top >= -28 && top <= -20, `a window of ${width} px, ${width - bar} for the page: the tape starts ${(-top).toFixed(1)} px over the poster`);
    }
  }
});

/** Sections as a member may write them: spaces, accents, punctuation, and values one step from each other. */
const FREE_SECTIONS = ['deep sky', 'ciel profond & co', 'deep-sky', 'deep_sky', 'Deep sky', 'deep  sky', 'deep_20_sky', 'été', 'ete', '"><b>', '星', '🔭', '#1.a:b/c'];

test('24. the `id` of a shelf\'s title, for any section: a word of plain characters, never the same for two sections; the site\'s own sections keep a readable one', () => {
  const sections = [...catalogContent(ROOT).sections.map((s) => s.id), ...FREE_SECTIONS];
  const ids = sections.map(shelfId);
  for (const [i, id] of ids.entries()) assert.match(id, /^shelf-[\w-]+$/, sections[i]);
  assert.equal(new Set(ids).size, sections.length, ids.join(' '));
  assert.equal(shelfId('mounts'), 'shelf-mounts');
});

test('24b. the home page built from a catalog whose members write such sections: one shelf each, in the engine\'s order, titled as written; its `aria-labelledby` names its own title, the one element with that `id`', () => {
  const root = mkdtempSync(join(tmpdir(), 'zurp-shelves-'));
  try {
    for (const path of ['src', 'content', 'public', 'zurp-o-matic', 'zurp-o-matic.yml', 'astro.config.mjs', 'package.json']) cpSync(join(ROOT, path), join(root, path), { recursive: true });
    symlinkSync(join(ROOT, 'node_modules'), join(root, 'node_modules'));
    const sections = ['mounts', ...FREE_SECTIONS];
    for (const [i, section] of sections.entries()) {
      const sheet = join(root, 'catalog-simulator', 'repos', `product-${i}`, '9_Assets');
      mkdirSync(sheet, { recursive: true });
      // JSON is YAML: the section is written with no escape to get wrong.
      writeFileSync(join(sheet, 'zurp.yml'), JSON.stringify({ name: `Product ${i}`, section, status: 'wip' }));
    }
    execFileSync(process.execPath, [join(ROOT, 'node_modules', 'astro', 'bin', 'astro.mjs'), 'build'], { cwd: root, env: { ...process.env, ZURP_CATALOG: 'simulator', ASTRO_TELEMETRY_DISABLED: '1' }, stdio: 'pipe' });
    const doc = new JSDOM(readFileSync(join(root, 'dist', 'index.html'), 'utf8'), { virtualConsole: new VirtualConsole() }).window.document;
    const ids = [...doc.querySelectorAll('[id]')].map((el) => el.id);
    const shelves = [...doc.querySelectorAll('.shelf')];
    const expected = catalogSections(catalogContent(ROOT).sections, sections.map((section) => ({ section }))).map((s) => s.id).filter((id) => sections.includes(id));
    assert.equal(shelves.length, sections.length);
    for (const [i, shelf] of shelves.entries()) {
      const section = expected[i];
      const title = shelf.querySelector('h3');
      assert.match(title.id, /^\S+$/, `${section}: a valid id`);
      assert.equal(shelf.getAttribute('aria-labelledby'), title.id, `${section}: named by its own title`);
      assert.equal(ids.filter((id) => id === title.id).length, 1, `${section}: ${title.id}, once in the page`);
      if (section !== 'mounts') assert.equal(title.querySelector('span').textContent, section, 'the name as the member writes it');
      assert.equal(shelf.querySelector('a.tile').getAttribute('href'), `/product-${sections.indexOf(section)}/`, `${section}: its product`);
    }
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
