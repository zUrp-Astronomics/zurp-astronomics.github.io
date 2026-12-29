// The home page: what hangs on its wall and in which order, the wall — sooty blueprint blue, the same
// on every page — and the compact bar cut in it, the styles it shares with the product pages and does
// not copy, its two title bands — the common band in a worn red —, its text in the middle of the
// plate, the titles of its shelves on one line, its tiles without the dark margin of the poster files,
// the line chalked in the header of every page, its two notes chalked beside the poster, their arrows on what they
// point at, its two chalk sketches where the products leave room and nowhere else, what tilts, the stamp clear of the red band under it, and nothing of its own on a product page;
// the titles of its shelves naming them whatever a member writes for a section;
// and the footer, the same on every page. The arithmetic of the sketches
// (src/lib/home.mjs) is tested on every count of products, the built page on the simulator's catalog.
//
// Run after a build (`## Test` of CLAUDE.md builds first, on the simulator): it reads dist/. jsdom
// applies the stylesheets of dist/ but lays nothing out and reads no media query: what depends on a
// width is read in the rules, and the crop of a poster is computed from them on the poster files.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { JSDOM, VirtualConsole } from 'jsdom';
import sharp from 'sharp';

import { readConfig } from '../zurp-o-matic/config.mjs';
import { catalogSections } from '../zurp-o-matic/catalog/assemble.mjs';
import { loadBuiltCatalog } from '../zurp-o-matic/catalog/built.mjs';
import { TILTED_EVERYWHERE, TILTED_HOME, cssRules } from '../scripts/lib/check-style.mjs';
import { catalogContent } from '../src/lib/content.mjs';
import { MOON_SECTION, ROCKET_SECTION, freeCells, shelfId, sketchOf } from '../src/lib/home.mjs';
import { siteTexts } from '../src/lib/languages.mjs';
import { splitTop, styled } from './support.mjs';

const ROOT = join(import.meta.dirname, '..');
const DIST = readConfig(ROOT).files.dist;
const skip = !existsSync(join(DIST, 'index.html')) && 'no dist/: run the build first';
const T = siteTexts(ROOT);
/** The rule of the home page's two title bands. */
const BAND = '.z2-band.home-band';
/** The mean opacity (0 to 255) of the trails of soot as they were first drawn, before the human had them lightened. */
const SOOT_BEFORE = 60.2;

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
/** The strokes of an SVG path of `M`, `C`, `c` and `l` commands: of each, the points it goes through, control points left out. */
const strokes = (d) => {
  const out = [];
  for (const [, command, args] of d.matchAll(/([a-z])([^a-z]*)/gi)) {
    assert.match(command, /[MCcl]/, `${d}: a command this reader knows`);
    const n = args.match(/-?(?:\d+\.?\d*|\.\d+)/g).map(Number);
    if (command === 'M') out.push([n]);
    else for (let i = command === 'l' ? 0 : 4; i < n.length; i += command === 'l' ? 2 : 6) {
      const [x, y] = command === 'C' ? [0, 0] : out.at(-1).at(-1);
      out.at(-1).push([x + n[i], y + n[i + 1]]);
    }
  }
  return out;
};
/** The colours of a CSS value in their order, `#rrggbb(aa)` or `rgb()`: [r, g, b, opacity to the nearest 0.005]. */
const colours = (value) =>
  [...value.matchAll(/#([0-9a-f]{8}|[0-9a-f]{6})\b|rgba?\(([^)]*)\)/gi)].map(([, hex, rgb]) => {
    const [r, g, b, a = 1] = hex ? hex.match(/../g).map((x, i) => (i < 3 ? parseInt(x, 16) : parseInt(x, 16) / 255)) : rgb.split(/[\s,/]+/).filter(Boolean).map(Number);
    return [r, g, b, Math.round(a * 200) / 200];
  });

test('1. the page, from top to bottom — the reading order, which is the phone\'s: the big header (plate in the h1, subtitle, the line chalked under it, button of the languages), the poster and its four pieces of tape, the pinned label, the « => GitHub » stamp, the manifesto\'s worn plate, the catalog, the common footer', { skip }, () => {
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
  assert.deepEqual([...doc.querySelectorAll('.affiche .tape')].map((t) => t.classList[1]), ['tl', 'tr', 'bl', 'br'], 'a piece of tape at each corner');
  const stamp = doc.querySelector('a.stamp');
  assert.equal(stamp.getAttribute('href'), T.fr.site.org.url);
  assert.equal(stamp.getAttribute('target'), null, 'in the same tab');
  assert.equal(stamp.firstElementChild.textContent, '=>');
  for (const lang of ['fr', 'en']) assert.equal(doc.querySelector(`.site-head-full .site-head-subtitle [lang="${lang}"]`).textContent, T[lang].site.header.subtitle);
  const cells = [...doc.querySelectorAll('.shelf .grid > *')];
  assert.ok(cells.filter((c) => c.matches('a.tile')).length > 5 && cells.every((c) => c.matches('a.tile, [data-sketch]')), 'on the shelves, the products, the sketches and nothing else');
  assert.equal(doc.querySelectorAll('[class*="slogan"], .home-poster, .home-slab, .home-foot').length, 0, 'nothing else of the look of ticket #200');
});

test('2. its faces: the label typewritten; the common title band red on black, with its screen of dots (the sizes of its header: test/header.test.mjs)', { skip }, () => {
  const { doc, css, styleOf } = home;
  assert.match(styleOf(doc.querySelector('.cartel')).fontFamily, /^['"]?Special Elite/);
  const band = declared(css, 'html.z2 .z2-band');
  assert.equal(band.color, 'var(--z2-red)');
  assert.match(band.background, /^var\(--z2-halftone\).*var\(--z2-soot-deep\)/);
  assert.match(band['clip-path'], /^polygon\(/, 'torn');
});

test('3. the wall: sooty blueprint blue, #1b3e60, on the root and the whole page, with its faint soot, its grain, its darker edges and its clear grid, nothing pale over it; the compact bar a darker band of the same wall; the browser\'s bars the same blue', { skip }, async () => {
  const { doc, css } = home;
  assert.equal(doc.documentElement.className, 'z2 home');
  const root = declared(css, 'html.z2');
  assert.equal(root['--z2-wall-ground'], '#1b3e60');
  assert.equal(css.split(root['--z2-wall-ground']).length - 1, 1, 'written once in the styles');
  assert.equal(root['background-color'], 'var(--z2-wall-ground)');
  const wall = declared(css, 'html.z2 body').background;
  const soot = wall.match(/url\(["']?(\/_astro\/soot\.[^)"']+)/);
  assert.ok(soot && existsSync(join(DIST, soot[1])), 'the trails of soot, a file of dist/');
  // The trails themselves, in the image: 55 % of the opacity they had at first (mean SOOT_BEFORE).
  const { channels } = await sharp(join(DIST, soot[1])).stats();
  assert.equal(channels.length, 4, 'a transparent image');
  assert.ok(Math.abs(channels[3].mean / SOOT_BEFORE - 0.55) < 0.01, `the soot at ${(channels[3].mean / SOOT_BEFORE).toFixed(3)} of its first opacity`);
  assert.match(wall, /^linear-gradient\(90deg,[^;]*transparent 16%,\s*transparent 84%/, 'the edges darker');
  assert.equal([...wall.matchAll(/feTurbulence/g)].length, 1, 'one turbulence, the fine grain');
  assert.match(wall, /width='260' height='260'/, 'a small tile');
  assert.match(wall, /var\(--z2-wall-grid\)/);
  assert.deepEqual(colours(root['--z2-wall-line']), [[214, 228, 240, 0.085]]);
  assert.deepEqual(colours(root['--z2-wall-line-major']), [[214, 228, 240, 0.2]]);
  const grid = root['--z2-wall-grid'];
  assert.equal([...grid.matchAll(/var\(--z2-wall-line-major\) 1px,\s*transparent 1px\) 0 0\s*\/\s*120px 120px/g)].length, 2, 'a strong line every 120 px, both ways');
  assert.equal([...grid.matchAll(/var\(--z2-wall-line\) 1px,\s*transparent 1px\) 0 0\s*\/\s*24px 24px/g)].length, 2, 'a fine one every 24 px');
  assert.deepEqual(cssRules(css).flatMap((r) => r.selectors).filter((s) => /\.hero:{1,2}(before|after)/.test(s)), [], 'no concrete over the top of the wall');
  assert.match(wall, /var\(--z2-wall-ground\)$/, 'on the blue');
  const bar = declared(css, 'html.z2 .site-bar');
  assert.match(bar.background, /^var\(--z2-wall-grid\),\s*var\(--z2-wall-ground\)$/, 'opaque');
  assert.deepEqual(colours(bar['--site-bar-wash']), [[10, 10, 9, 0.32]], 'darker');
  assert.equal((declared(css, 'html.z2 .site-bar:before').background ?? declared(css, 'html.z2 .site-bar::before').background), 'var(--site-bar-wash)');
  assert.equal(doc.querySelector('meta[name="theme-color"]').content, root['--z2-wall-ground']);
});

test('3b. one wall on the whole site: every product page has the home page\'s, to the letter — the root, the page, the grain over it, the compact bar and its wash —, and the browser\'s bars its colour; nothing covers it but what hangs on it; a poster\'s frame stays the black of the posters\' corners', { skip }, () => {
  assert.ok(productPages.length > 5);
  const ours = wallRules(home.css);
  for (const part of ['html.z2', 'html.z2 body', 'html.z2 body:after', 'html.z2 .site-bar', 'html.z2 .site-bar:before']) assert.equal(ours.filter(([selector]) => selector === part).length, 1, `${part}: painted by one rule`);
  let frames = 0;
  for (const file of productPages) {
    const { doc, css, styleOf } = open(file);
    assert.deepEqual(wallRules(css), ours, `${file}: the home page's wall`);
    assert.equal(doc.querySelector('meta[name="theme-color"]').content, declared(css, 'html.z2')['--z2-wall-ground'], file);
    for (const el of [doc.documentElement, doc.body]) assert.equal(el.getAttribute('style'), null, `${file}: <${el.localName}>, no style of its own`);
    // What spans the page between the bar and the footer lets the wall show.
    for (const el of doc.querySelectorAll('.page, .page > *')) for (const property of ['background', 'background-color', 'background-image']) {
      assert.ok(['', 'none', 'transparent', 'rgba(0, 0, 0, 0)'].includes(styleOf(el).getPropertyValue(property)), `${file}: .${el.className}, ${property}`);
    }
    if (!doc.querySelector('.mount')) continue;
    frames++;
    assert.equal(declared(css, '.mount').background, 'var(--z2-soot)', `${file}: the frame`);
    assert.equal(declared(css, 'html.z2')['--z2-soot'], '#1b1a18', `${file}: black`);
  }
  assert.ok(frames > 5);
});

test('3c. the text on the wall, cream or chalk: 4.5:1 at least on its ground and on the compact bar\'s; on a strong line of its grid (a fine one lies under it), 1 px wide, the chalk too, and the cream 4.2:1, the one exception', { skip }, () => {
  const root = declared(home.css, 'html.z2');
  const [[ground], [cream], [chalk], [fine], [strong]] = ['--z2-wall-ground', '--z2-cream', '--z2-chalk', '--z2-wall-line', '--z2-wall-line-major'].map((name) => colours(root[name]));
  const [wash] = colours(declared(home.css, 'html.z2 .site-bar')['--site-bar-wash']);
  for (const [selector, property] of [['html.z2 .chalk-line', 'color'], ['html.z2.home .home-chalk', 'stroke'], ['html.z2.home .home-chalk text', 'fill']]) {
    assert.equal(declared(home.css, selector)[property], 'var(--z2-chalk)', `one chalk, the line's and the sketches': ${selector}`);
  }
  const over = (under, [r, g, b, a]) => [r, g, b].map((c, i) => c * a + under[i] * (1 - a));
  const luminance = (rgb) => rgb.slice(0, 3).map((c) => (c / 255 <= 0.04045 ? c / 255 / 12.92 : ((c / 255 + 0.055) / 1.055) ** 2.4)).reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i], 0);
  const line = over(over(ground, fine), strong);
  for (const [what, text, under, least] of [
    ['cream on the ground', cream, ground, 4.5],
    ['chalk on the ground', chalk, ground, 4.5],
    ['cream on the bar', cream, over(ground, wash), 4.5],
    ['chalk on the bar', chalk, over(ground, wash), 4.5],
    ['chalk on a strong line', chalk, line, 4.5],
    ['cream on a strong line', cream, line, 4.2],
  ]) {
    const contrast = (luminance(text) + 0.05) / (luminance(under) + 0.05);
    assert.ok(contrast >= least, `${what}: ${contrast.toFixed(2)}`);
  }
  assert.equal(declared(open(productPages.find((file) => read(file).includes('class="category"'))).css, '.category').color, 'var(--z2-cream)', 'the category');
});

test('4. the chalk of the sketches and of the notes beside the poster, and the colour and the tilt of the title bands, are all the page has of its own: the wall, the bar, the plate, the bands\' tear, face and padding, the signature rules, the button of the languages, the line in chalk of the header and the footer are the common styles', { skip }, () => {
  const own = cssRules(home.css).flatMap((r) => r.selectors).filter((s) => /\.home(?![-\w])/.test(s));
  const allowed = ['html.z2.home .home-chalk', 'html.z2.home .home-chalk text', 'html.z2.home .chalk-note .home-chalk', 'html.z2.home .chalk-note .home-chalk text'];
  assert.deepEqual([...new Set(own.map((s) => s.replace('::', ':')))].sort(), allowed.sort());
  // The same rules, to the letter, as a product page's.
  const common = /\.(z2-plate|z2-band|z2-signature|lang-switch|lang-option|chalk-line|foot)(?![\w])/;
  const rulesOf = (css) => cssRules(css).filter((r) => r.selectors.some((s) => common.test(s))).map((r) => JSON.stringify(r));
  const product = new Set(productPages.flatMap((file) => rulesOf(open(file).css)));
  assert.ok(rulesOf(home.css).length > 15);
  const ownRules = rulesOf(home.css).filter((r) => !product.has(r)).map((r) => JSON.parse(r));
  assert.deepEqual(ownRules.map((r) => r.selectors), [[BAND]]);
  assert.deepEqual(ownRules[0].declarations.map((d) => d.property).sort(), ['background', 'color', 'text-shadow', 'transform', 'transform-origin']);
});

test('5. the title of every shelf holds on one line, in each language, at every width: it never wraps, its line is a column wide at least and grows with a longer name, up to the shelf\'s width', { skip }, () => {
  const titles = [...home.doc.querySelectorAll('h3.shelf-title.z2-signature')];
  assert.equal(titles.length, home.doc.querySelectorAll('.shelf').length);
  const said = titles.map((h) => h.textContent);
  for (const lang of ['fr', 'en']) assert.ok(said.some((t) => t.includes(T[lang].sections.future)), `« ${T[lang].sections.future} » is a title`);
  for (const h of titles) for (const el of [h, ...h.querySelectorAll('span')]) assert.equal(home.styleOf(el).whiteSpace, 'nowrap', `« ${h.textContent} »`);
  const line = declared(home.css, '.shelf-title');
  assert.equal(line.width, 'fit-content');
  assert.equal(line['max-width'], '100%');
  assert.match(line['min-width'], /^calc\(\(100% - \(var\(--cols\) - 1\)\s*\*\s*var\(--col-gap\)\)\s*\/\s*var\(--cols\)\)$/);
});

test('6. on the blue wall, a tile shows no dark margin of its poster file and cuts nothing of its plate; the black label stands against the plate and covers no more than its last pixel; the ring leaves the wall\'s blue around the plate', { skip }, async () => {
  const { doc, css, styleOf } = home;
  for (const img of doc.querySelectorAll('img[data-catalog-tile]')) {
    assert.ok(img.parentElement.matches('.tile > .frame'), 'every poster in its frame');
    assert.ok(img.parentElement.nextElementSibling.matches('.label'), 'then its label');
  }
  const frame = declared(css, '.frame');
  assert.equal(frame.overflow, 'hidden');
  assert.equal(declared(css, '.frame+.label')['margin-top'], '-1px');
  assert.match(declared(css, '.label').background, /var\(--z2-soot-deep\)/);
  const ring = declared(css, '.tile:hover .frame')['box-shadow'];
  assert.match(ring, /var\(--z2-wall-ground\).*var\(--tile-accent\)/);
  assert.ok(declared(css, 'html.z2')['--z2-wall-ground'], 'the name it reads is defined');
  assert.doesNotMatch(ring, /--z2-soot/);

  // The window of the frame on a poster file, from the rules: fractions of the file.
  const image = declared(css, '.tile .poster');
  const size = parseFloat(image.width);
  assert.equal(image.width, image.height);
  assert.equal(image['max-width'], 'none');
  const [left, top, side] = [-parseFloat(image.left) / size, -parseFloat(image.top) / size, 100 / size];
  const radius = (parseFloat(frame['border-radius']) / 100) * side;
  /** The contour of a square of the file, `r` its corners' radius: points, as fractions. */
  const contour = (x, y, w, r) => Array.from({ length: 1200 }, (_, i) => {
    const a = (i / 1200) * 2 * Math.PI;
    const [cx, cy] = [Math.cos(a), Math.sin(a)];
    // From the centre along the angle, the last point still inside the rounded square.
    let [lo, hi] = [0, w];
    for (let k = 0; k < 24; k++) {
      const m = (lo + hi) / 2;
      const [dx, dy] = [Math.max(0, Math.abs(cx * m) - (w / 2 - r)), Math.max(0, Math.abs(cy * m) - (w / 2 - r))];
      if (Math.hypot(dx, dy) <= r) lo = m;
      else hi = m;
    }
    return [x + w / 2 + cx * lo, y + w / 2 + cy * lo];
  });
  const POSTERS = ['wraith/9_Assets/wraith.webp', 'cyclops/9_Assets/cyclops.webp', 'kraken/9_Assets/kraken.webp', 'kaiju/9_Assets/kaiju.webp', 'maelstrom/9_Assets/maelstrom.webp', 'basilisk/9_Assets/poster.png', 'unicorn/9_Assets/unicorn.png'];
  for (const file of POSTERS) {
    const { data, info } = await sharp(join(ROOT, 'catalog-simulator/repos', file)).greyscale().raw().toBuffer({ resolveWithObject: true });
    const at = (x, y) => data[(Math.min(info.height - 1, Math.max(0, Math.round(y * info.height))) * info.width + Math.min(info.width - 1, Math.max(0, Math.round(x * info.width)))) * info.channels];
    const dark = (points) => points.filter(([x, y]) => at(x, y) < 48).length / points.length;
    const inset = 0.002;
    assert.ok(dark(contour(inset, inset, 1 - 2 * inset, 0.05)) > 0.95, `${file}: a dark margin around the file`);
    const seen = dark(contour(left + inset, top + inset, side - 2 * inset, radius));
    assert.ok(seen < 0.1, `${file}: the edge of what a tile shows is the plate's cream (${Math.round(seen * 100)} % dark)`);
    // The plate's edges, through the middle half of each side: where most of the line is no longer dark.
    const edge = (point) => {
      for (let d = 0; d < 0.1; d += 0.0004) if (dark(Array.from({ length: 200 }, (_, i) => point(d, 0.25 + i / 400))) < 0.5) return d;
      return assert.fail(`${file}: no plate`);
    };
    const cut = {
      left: left - edge((d, t) => [d, t]),
      top: top - edge((d, t) => [t, d]),
      right: 1 - left - side - edge((d, t) => [1 - d, t]),
      bottom: 1 - top - side - edge((d, t) => [t, 1 - d]),
    };
    for (const [where, part] of Object.entries(cut)) assert.ok(part < 0.008, `${file}: ${(part * 100).toFixed(2)} % of the plate cut at the ${where}`);
  }
  for (const label of doc.querySelectorAll('.tile .label .name')) assert.match(styleOf(label).fontFamily, /^['"]?Russo One/);
});

test('7. what tilts is the line chalked in the header, the poster, its tape, its label, the words under its stamp, the two title bands and the rocket\'s sheet, and they do; on every page, the line in chalk alone; the common band stands straight', { skip }, () => {
  assert.deepEqual(TILTED_HOME, ['affiche', 'tape', 'cartel', 'note-words', 'home-band', 'home-plan']);
  assert.deepEqual(TILTED_EVERYWHERE, ['chalk-line']);
  assert.equal(declared(home.css, 'html.z2 .chalk-line').transform, 'rotate(-1.5deg)');
  assert.equal(declared(home.css, '.note-words').transform, 'rotate(-1.3deg)');
  assert.equal(declared(home.css, '.home-plan').transform, 'rotate(-2deg)');
  assert.match(declared(outOfMedia(home.css), '.affiche').transform, /^rotate\(-1\.5deg\)$/);
  assert.match(declared(outOfMedia(home.css), '.cartel').transform, /^rotate\(1\.2deg\)$/);
  for (const corner of ['tl', 'tr', 'bl', 'br']) assert.match(declared(outOfMedia(home.css), `.tape.${corner}`).transform, /rotate\(-?4\ddeg\)/);
  assert.equal(declared(home.css, BAND).transform, 'rotate(-1.3deg)');
  assert.equal(declared(home.css, 'html.z2 .z2-band').transform, undefined);
});

test('8. nothing of the home page alone on a product page: not the root\'s class, not its rules, not an element of its own, no sketch; nothing tilted there but the line in chalk of the compact bar, at the angle of the home page\'s', { skip }, () => {
  assert.ok(productPages.length > 5);
  for (const file of productPages) {
    const { doc, css, styleOf } = open(file);
    assert.equal(doc.documentElement.className, 'z2', file);
    assert.equal(doc.querySelectorAll([...TILTED_HOME.map((c) => `.${c}`), '[data-sketch]', '.home-chalk'].join()).length, 0, file);
    const tilted = [...doc.querySelectorAll('body *')].filter((el) => /rotate|skew|matrix/.test(styleOf(el).transform));
    assert.deepEqual(tilted, [doc.querySelector('.site-bar > .site-head-inner > .site-head-subtitle + p.chalk-line')], `${file}: what tilts, ${tilted.map((el) => el.className)}`);
    assert.equal(doc.querySelectorAll('.chalk-line').length, 1, `${file}: the class of the exception, on nothing else`);
    assert.equal(styleOf(tilted[0]).transform, 'rotate(-1.5deg)', file);
    assert.doesNotMatch(css, /--home-|\.home(?![-\w])|\.home-(band|chalk|plan)|\.moon|\.chalk-(?!line(?![-\w])|part(?![-\w]))|\.note-|#b92a1c/i, `${file}: no rule of the home page in its stylesheets`);
    const bands = [...doc.querySelectorAll('.z2-band')];
    assert.ok(bands.length > 0, file);
    for (const band of bands) assert.ok(['', 'none'].includes(styleOf(band).transform), `${file}: « ${band.textContent} » stands straight`);
  }
});

test('9. the two title bands of the page, and they alone: a plain worn red, no dots nor any pattern, cream letters with a slight dark shadow, no hard shadow behind the band', { skip }, () => {
  const { doc, css, styleOf } = home;
  const bands = [...doc.querySelectorAll('.home-band')];
  assert.deepEqual(bands.map((b) => b.id), ['manifesto-title', 'catalog-title']);
  assert.deepEqual([...doc.querySelectorAll('.z2-band')], bands);
  const own = declared(css, BAND);
  assert.match(own.background, /^linear-gradient\([^()]*\)$/, 'one gradient and nothing over it');
  assert.deepEqual(colours(own.background), [[0xb9, 0x2a, 0x1c, 1], [0xad, 0x24, 0x18, 1]]);
  assert.equal(own.color, 'var(--z2-cream)');
  assert.equal(declared(css, 'html.z2')['--z2-cream'], '#ecdfbf');
  assert.deepEqual(own['text-shadow'].match(/(?<![\w.#(])\d+px/g), ['2px', '1px'], 'no blur');
  assert.deepEqual(colours(own['text-shadow']), [[40, 8, 4, 0.45]]);
  // The rule wins over the common band's, on the page.
  for (const band of bands) assert.equal(styleOf(band).transform, 'rotate(-1.3deg)', band.id);
  for (const { selectors, declarations } of cssRules(css).filter((r) => r.selectors.some((s) => /\.(z2-band|home-band|section-title)(?![-\w])/.test(s)))) {
    assert.ok(!selectors.some((s) => /:(before|after)/.test(s)), `${selectors}: nothing drawn behind a band`);
    assert.ok(!declarations.some((d) => ['box-shadow', 'filter'].includes(d.property)), `${selectors}: no shadow of the band`);
  }
});

test('10. the text of the manifesto: a block of 720 px at most in the middle of the plate, at every width, its lines from the left; the plate as far from the poster at every width', { skip }, () => {
  const { doc, css, styleOf } = home;
  const text = declared(css, '.manifesto p');
  assert.equal(text['max-width'], '720px');
  assert.equal(text['font-size'], '1.07rem');
  assert.equal(declared(inMedia(css, /./), '.manifesto p').margin, undefined);
  const paragraphs = [...doc.querySelectorAll('.manifesto p')];
  assert.ok(paragraphs.length >= 2, 'in French and in English');
  for (const p of paragraphs) {
    assert.deepEqual([styleOf(p).marginLeft, styleOf(p).marginRight], ['auto', 'auto']);
    assert.ok(['', 'start', 'left'].includes(styleOf(p).textAlign));
  }
  assert.equal(declared(css, '.manifesto')['margin-top'], '5.5rem');
  assert.equal(declared(inMedia(css, /./), '.manifesto')['margin-top'], undefined);
  // The plate's own margins are the same on both sides: `<top> <sides> <bottom>`.
  for (const sheet of [outOfMedia(css), inMedia(css, PHONE)]) assert.equal(declared(sheet, '.manifesto').padding.split(' ').length, 3);
});

test('10b. the first sentence of the pinned label, in bold, on the two lines content/ writes (`home.taglineLines`), in each language: cut after « hardware », after « astro », a space kept between the lines for who reads the text alone; the rest of the label as it was; the same words as `tagline`, which stays in one piece everywhere else, the organisation\'s README first', { skip }, () => {
  const { doc, styleOf } = home;
  const tagline = doc.querySelector('.cartel .tagline');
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
  assert.equal(styleOf(tagline).fontWeight, '700');
  assert.notEqual(styleOf(doc.querySelector('.cartel .pitch')).fontWeight, '700', 'the pitch: not in bold');
  // The README the kit wrote from this build (`## Test` writes it before the tests).
  const readme = join(ROOT, '.zurp-catalog', 'readme-kit', 'profile', 'README.md');
  assert.ok(existsSync(readme), 'the README kit: node zurp-o-matic/readme-kit.mjs after the build');
  assert.ok(readFileSync(readme, 'utf8').split('\n').includes('*Astronomy hardware out of the workshop.*'), 'the organisation\'s README, in English: the sentence on one line, in its italics');
});

test('11. the title of the manifesto has the lines its text is written with (content/site.yml, content/en.yml), in each language: a line break written there is one on the page, at the same place, at every width, and nowhere else; read without its lines, its words stay apart; the band is as wide as its longest line', { skip }, () => {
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
  const band = declared(css, 'html.z2 .z2-band');
  assert.equal(band.width, 'fit-content');
  assert.equal(band['max-width'], '100%');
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
    if (sketch.kind === 'rocket') {
      assert.deepEqual([...el.classList].filter((c) => c.startsWith('plan-span-')), sketch.span ? [`plan-span-${sketch.span}`] : []);
      assert.equal(el.querySelectorAll('.sheet-pin').length, 2, 'two pins');
    }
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
  assert.match(declared(css, 'html.z2.home .home-chalk text')['font-family'], /var\(--z2-font-hand\)/);
});

test('14. one footer on the whole site: the home page\'s, to the letter, on every product page, under the same rules; its last line hand-written, pale, centred, straight, without a frame, « zurp-o-matic » alone underlined, thinly, in the colour of the text', { skip }, () => {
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
  const { css } = home;
  const line = declared(css, '.foot .foot-line');
  assert.match(declared(css, 'html.z2')['--z2-font-hand'], /^['"]?Covered By Your Grace/);
  assert.equal(line['font-family'], 'var(--z2-font-hand)');
  assert.equal(line['font-size'], '1.45rem');
  assert.deepEqual(colours(line.color), [[0xea, 0xf2, 0xff, 0.75]]);
  for (const property of ['transform', 'rotate']) assert.equal(line[property], undefined, 'straight');
  assert.equal(line.width, 'fit-content');
  assert.match(line.margin, /^\S+ auto 0$/, 'centred');
  for (const property of Object.keys(line)) assert.doesNotMatch(property, /^(border|outline|background|box-shadow)/, 'no frame');
  const link = declared(css, '.foot .foot-line a');
  assert.deepEqual(link, { 'text-decoration-color': 'currentColor', 'text-decoration-thickness': '1px' });
  assert.deepEqual(declared(css, '.foot .foot-line a:hover'), { color: 'var(--z2-chalk)' }, 'under the pointer, it only brightens');
  assert.deepEqual(colours(declared(css, 'html.z2')['--z2-chalk']), [[0xea, 0xf2, 0xff, 1]], 'the chalk\'s white, which the line writes at 75 %');
});

test('14b. the footer is 180 px high at 1440 px, within 1, on every page: its four lines, their sizes as they were, none touching the next nor the edges', { skip }, () => {
  for (const file of ['index.html', ...productPages]) {
    const { doc } = open(file);
    const css = styled(doc);
    const foot = doc.querySelector('footer.foot');
    const px = (el, p) => css.px(el, p, 1440);
    const [inner, ...rest] = foot.children;
    assert.equal(rest.length, 0);
    const lines = [...inner.children];
    assert.deepEqual(lines.map((el) => el.className.split(' ').filter((c) => c && c !== 'z2-signature')[0]), ['foot-sig', 'org-link', undefined, 'foot-line'], file);
    assert.deepEqual(lines.map((el) => css.value(el, 'font-size', 1440)), ['.92rem', '.92rem', '.92rem', '1.45rem'], `${file}: the sizes`);
    assert.equal(px(inner, 'padding-top') + px(inner, 'padding-bottom'), 0);
    // Between two lines, their margins collapse: the larger one.
    const gaps = lines.slice(1).map((el, i) => Math.max(px(lines[i], 'margin-bottom'), px(el, 'margin-top')));
    const [top, bottom] = ['top', 'bottom'].map((side) => px(foot, `padding-${side}`));
    for (const gap of [top, ...gaps, bottom]) assert.ok(gap >= 4, `${file}: ${[top, ...gaps, bottom]} px between the lines`);
    const height = px(foot, 'border-top-width') + top + lines.reduce((sum, el) => sum + css.line(el, 1440), 0) + gaps.reduce((a, b) => a + b, 0) + bottom;
    assert.ok(Math.abs(height - 180) <= 1, `${file}: ${height} px`);
  }
});

test('15. the rocket\'s sheet hangs the right way up, and its arrow points down under « UP » (« HAUT »), on purpose: the word, its two underlines, then the arrow, its head at its lower end; the two pins at the top of the sheet, its shadow down and to the right', { skip }, () => {
  const { doc, css, styleOf } = home;
  const sheet = doc.querySelector('.home-plan');
  assert.equal(styleOf(sheet).transform, 'rotate(-2deg)');
  // Nothing in the sheet is turned again: down in the drawing is down on the screen.
  for (const el of sheet.querySelectorAll('*')) {
    assert.ok(!el.hasAttribute('transform') && ['', 'none'].includes(styleOf(el).transform) && ['', 'none'].includes(styleOf(el).rotate ?? ''), `<${el.localName} class="${el.getAttribute('class')}"> is not turned`);
  }
  const words = [...sheet.querySelectorAll('text')].filter((x) => x.querySelector('[lang="en"]').textContent === T.en.site.home.sketches.rocket.up);
  assert.equal(words.length, 1);
  assert.equal(words[0].querySelector('[lang="fr"]').textContent, T.fr.site.home.sketches.rocket.up);
  const [x, baseline] = ['x', 'y'].map((name) => Number(words[0].getAttribute(name)));
  const drawn = (name) => strokes(sheet.querySelector(`path.${name}`).getAttribute('d'));
  const ys = (points) => points.map(([, y]) => y);

  const [shaft, head, ...others] = drawn('arrow');
  assert.equal(others.length, 0, 'a shaft and a head');
  const [top, bottom] = [Math.min(...ys(shaft)), Math.max(...ys(shaft))];
  assert.ok(bottom - top > 100, 'the shaft stands');
  assert.equal(head.length, 3, 'the head: a side, the tip, the other side');
  const [left, tip, right] = head;
  assert.ok(tip[1] > left[1] && tip[1] > right[1] && left[0] < tip[0] && tip[0] < right[0], 'the tip is the lowest point of the head, between its sides');
  assert.ok(Math.abs(tip[1] - bottom) < 10, 'at the lower end of the shaft');
  assert.ok(Math.abs(x - tip[0]) < 20, 'the word is over the arrow');

  const lines = drawn('underline');
  assert.equal(lines.length, 2, 'underlined twice');
  for (const y of lines.flatMap(ys)) assert.ok(baseline < y && y < top, 'the underlines are between the word and the arrow');

  for (const side of ['left', 'right']) {
    const pin = declared(css, `.pin-${side}`);
    assert.ok(parseFloat(pin.top) < 10 && parseFloat(pin[side]) < 10 && pin.bottom === undefined, `a pin at the top ${side}`);
  }
  assert.match(declared(css, '.home-plan:before').transform ?? declared(css, '.home-plan::before').transform, /^translate\(\d+px,\s*\d+px\)$/);
});

test('16. the line in chalk under the subtitle, in the big header and in the compact bar of every page: its words, in each language, written once in content/, once in each header, a text every reader gets; in the hand and the white of the sketches, 22 px, 0.05em between its letters, smaller on phones and in the bar (test/header.test.mjs, tests 6b and 13b), where phones have none; cut after its comma and nowhere else where it takes two lines; at -1.5 degrees, on purpose; still under the pointer; nothing of it beside the poster', { skip }, () => {
  const { doc, css, styleOf } = home;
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
  // In the compact bar of every page: the same words, the same hand, white and angle, from the same rule.
  for (const page of [home, ...productPages.map(open)]) {
    const inBar = page.doc.querySelector('.site-bar .site-head-subtitle + p.chalk-line');
    const where = page.doc.title;
    assert.deepEqual([...inBar.querySelectorAll('[lang]')].map((el) => [el.lang, el.textContent]).sort(), Object.entries(LINE).sort(), where);
    assert.equal(inBar.closest('[aria-hidden], [hidden], [role]'), null, where);
    assert.deepEqual(declared(outOfMedia(page.css), 'html.z2 .chalk-line'), declared(outOfMedia(css), 'html.z2 .chalk-line'), where);
    assert.deepEqual(Object.keys(declared(outOfMedia(page.css), 'html.z2 .site-bar .chalk-line')).sort(), ['font-size', 'grid-area', 'margin-top', 'white-space'], `${where}: its size and its place only`);
    assert.deepEqual(declared(inMedia(page.css, PHONE), 'html.z2 .site-bar .chalk-line'), { display: 'none' }, `${where}: none on phones`);
  }
  assert.deepEqual([...doc.querySelector('.display').children].map((el) => el.className), ['affiche', 'aside'], 'the poster and its label, nothing under them');

  const rules = cssRules(css).filter((r) => r.selectors.some((s) => /\.chalk-line(?![-\w])/.test(s)));
  assert.deepEqual(rules.map((r) => r.selectors.join()).sort(), ['html.z2 .chalk-line', ...['bar', 'bar', 'head-full', 'head-full'].map((part) => `html.z2 .site-${part} .chalk-line`)], 'one rule, and in each header one, and one for phones, in every state');
  assert.deepEqual(Object.keys(declared(inMedia(css, PHONE), 'html.z2 .site-head-full .chalk-line')).sort(), ['--tracking', 'font-size', 'margin-bottom', 'margin-inline'], 'on phones, its size and its place only');
  const rule = { ...declared(outOfMedia(css), 'html.z2 .chalk-line'), ...declared(outOfMedia(css), 'html.z2 .site-head-full .chalk-line') };
  assert.equal(rule['font-family'], 'var(--z2-font-hand)');
  assert.equal(rule.color, 'var(--z2-chalk)', 'the white of the sketches (test 3c)');
  assert.equal(rule['font-size'], '22px');
  assert.match(rule['--tracking'], /^0?\.05em$/);
  for (const property of ['letter-spacing', 'padding-left']) assert.equal(rule[property], 'var(--tracking)', 'the last letter\'s spacing balanced on the left');
  assert.equal(rule['text-align'], 'center');
  assert.equal(rule.margin, 'var(--head-chalk-gap) 0 0', 'in the flow, as wide as the content, where the big header puts it');
  for (const property of ['position', 'width', 'left', 'top']) assert.equal(rule[property], undefined, property);
  assert.equal(styleOf(line).transform, 'rotate(-1.5deg)');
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
  // As it was on a wide screen, before it held down to 720 px.
  for (const [width, poster] of [[1280, 773.92], [1440, 773.92]]) {
    const at = layout(css, doc, width, width);
    for (const [what, size] of Object.entries({ poster, aside: 262.08, between: 56, label: 222.08, gap: 32, column: 1028 / 3 })) assert.ok(Math.abs(at[what] - size) < 0.02, `${width} px: ${what}, ${at[what]} px for ${size}`);
  }
});

test('18. under 720 px, one column of 480 px at most, in the middle, the poster still at its angle; two products in a row from a 480 px window on, a classic scroll bar in it or not, one on a phone, never three, none wider than 480 px', { skip }, () => {
  const { doc, css: sheet } = home;
  const css = styled(doc);
  for (const bar of [0, SCROLL_BAR]) {
    for (let width = 320; width < 720; width++) {
      const now = layout(css, doc, width, width - bar);
      const where = `a window of ${width} px, ${width - bar} for the page`;
      assert.equal(now.side, 1, where);
      assert.equal(now.poster, Math.min(480, width - bar - 32), `${where}: the column`);
      if (width >= 480) assert.equal(now.columns, 2, where);
      if (width <= 440) assert.equal(now.columns, 1, where);
      assert.ok(now.columns <= 2 && now.column <= 480 && (now.columns === 1 || now.column >= 200), `${where}: ${now.columns} columns of ${now.column} px`);
    }
  }
  const phone = inMedia(sheet, PHONE);
  assert.equal(declared(phone, '.affiche').transform, undefined);
  assert.match(declared(phone, '.display')['margin-inline'] ?? '', /^auto$/);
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

test('19. the « => GitHub » stamp, hung under the label out of the flow, ends 24 px at least over the red band of the manifesto, tilt included, at every width from 720 px on, a classic scroll bar in the window or not; no room is kept under the poster for a line that is no longer there', { skip }, () => {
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
      const band = row + px(hero, 'padding-bottom') + px(manifesto, 'margin-top') + px(manifesto, 'padding-top') + pull - wide * Math.sin((1.3 * Math.PI) / 180);
      assert.ok(band - ends >= 24, `a window of ${width} px, ${width - bar} for the page: ${(band - ends).toFixed(1)} px between the stamp and the band`);
      if (width >= 1024) assert.equal(px(hero, 'padding-bottom'), 40, `${width} px: under the poster`);
    }
  }
});

/** Where the belly of the cat is in the poster's file, as fractions of its width and of its height: the tip of the arrow, just under it. */
const BELLY = [0.796, 0.757];
/** The ink of the words of a note at 20 px, 0.05em between the letters, in the font's outlines: over and under the line, and the longer, the French of the cat's, wide. */
const INK = { over: 15.4, under: 7.5, wide: 168 };

test('20. two notes chalked beside the poster, each with its arrow, hidden from screen readers, out of the flow, the pointer through them: their words in each language, 20 px, in the hand and the chalk of the sketches; none on phones', { skip }, () => {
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
  const text = declared(css, 'html.z2.home .chalk-note .home-chalk text');
  assert.equal(text['font-size'], '20px');
  assert.match(text['letter-spacing'], /^0?\.05em$/);
  for (const property of ['fill', 'stroke', 'font-family']) assert.equal(text[property], undefined, `${property}: the sketches'`);
  assert.equal(declared(css, 'html.z2.home .chalk-note .home-chalk').stroke, undefined);
  assert.equal(declared(outOfMedia(css), '.chalk-note').display, undefined);
  assert.equal(declared(inMedia(css, PHONE), '.chalk-note').display, 'none');
});

test('21. the notes beside the poster from 720 to 1440 px, a classic scroll bar in the window or not: the tip of one arrow is off the tape of the top right corner by 12 px at most, the tip of the other under the belly of the cat, the poster\'s tilt counted; the words of the cat\'s are 6 px at least under the stamp and 12 px at least from the edge of the window', { skip }, () => {
  const { doc } = home;
  const css = styled(doc);
  const [display, aside, affiche, tape, note, cat, stamp, hook] = ['.display', '.aside', '.affiche', '.tape.tr', '.note-tape', '.note-cat', '.stamp', '.stamp-hook'].map((s) => doc.querySelector(s));
  const turn = ([x, y], degrees) => {
    const a = (degrees * Math.PI) / 180;
    return [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)];
  };
  const angle = (el, width) => Number(css.value(el, 'transform', width).match(/rotate\((-?[\d.]+)deg\)/)[1]);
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
      const [u, v] = turn([tip[0] - centre[0], tip[1] - centre[1]], -angle(tape, width));
      const off = Math.hypot(Math.max(0, Math.abs(u) - w / 2), Math.max(0, Math.abs(v) - h / 2));
      assert.ok(off >= 3 && off <= 12, `${where}: the tip, ${off.toFixed(1)} px off the tape`);

      // The cat's: from the poster's centre, one gap and half the poster at the left of the paper's side.
      assert.deepEqual(['top', 'left'].map((p) => css.value(cat, p, width)), ['50%', '0']);
      const seen = [len(cat, 'margin-left', at.aside) + at.between + at.poster / 2, len(cat, 'margin-top', at.aside)];
      const [x, y] = turn(seen, -angle(affiche, width));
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
      const rise = (at.aside / 2 + 60 - start) * Math.sin((-angle(cat.querySelector('.note-words'), width) * Math.PI) / 180);
      assert.ok(line - rise - INK.over - under >= 6, `${where}: ${(line - rise - INK.over - under).toFixed(1)} px between the stamp and the words`);
      assert.ok(line + INK.under - under <= 33, `${where}: the words, ${(line + INK.under - under).toFixed(1)} px down to the band, no more`);
    }
  }
});

test('22. from 720 px on the poster starts at the top of its row, 365 px from the top of the page (test/header.test.mjs, test 1), in both languages, a classic scroll bar in the window or not: where the label is higher than the poster, it stands out of the row by as much on both sides; on phones, nothing of that', { skip }, () => {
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

test('23. on phones, from 320 to 719 px, a classic scroll bar in the window or not: the tape of the poster starts 20 to 28 px over the poster\'s top, its tilt not counted, so between 235 and 245 px from the top of the page where the poster is at 265 (test/header.test.mjs, test 6b)', { skip }, () => {
  const { doc } = home;
  const css = styled(doc);
  const affiche = doc.querySelector('.affiche');
  const turned = ([x, y], degrees) => {
    const a = (degrees * Math.PI) / 180;
    return [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)];
  };
  const angle = (el, width) => Number(css.value(el, 'transform', width).match(/rotate\((-?[\d.]+)deg\)/)[1]);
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
          const [u, v] = turned([(sx * w) / 2, (sy * h) / 2], angle(tape, width));
          top = Math.min(top, high / 2 + turned([centre[0] + u, centre[1] + v], angle(affiche, width))[1]);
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
