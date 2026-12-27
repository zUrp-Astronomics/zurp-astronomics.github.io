// The home page: what hangs on its wall and in which order, its own wall — sooty blueprint blue — and
// the compact bar cut in it, the styles it shares with the product pages and does not copy, its two
// title bands — the common band in a worn red —, its text in the middle of the plate, the titles
// of its shelves on one line, its tiles without the dark margin of the poster files, what tilts, and
// nothing of its own on a product page.
//
// Run after a build (`## Test` of CLAUDE.md builds first, on the simulator): it reads dist/. jsdom
// applies the stylesheets of dist/ but lays nothing out and reads no media query: what depends on a
// width is read in the rules, and the crop of a poster is computed from them on the poster files.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { JSDOM, VirtualConsole } from 'jsdom';
import sharp from 'sharp';

import { readConfig } from '../zurp-o-matic/config.mjs';
import { TILTED, cssRules } from '../scripts/lib/check-style.mjs';
import { siteTexts } from '../src/lib/languages.mjs';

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
const inMedia = (css, query) => [...css.matchAll(/@media\s*([^{]+)\{((?:[^{}]*\{[^{}]*\})*)\}/g)].filter(([, q]) => query.test(q.replace(/\s/g, ''))).map(([, , body]) => body).join('\n');
/** `css` without its media queries. */
const outOfMedia = (css) => css.replace(/@media[^{]+\{(?:[^{}]*\{[^{}]*\})*\}/g, '');
/** The declarations of the rules of `css` one of whose selectors is `selector`, the last one of each property. */
const declared = (css, selector) =>
  Object.fromEntries(cssRules(css).filter((r) => r.selectors.includes(selector)).flatMap((r) => r.declarations).map((d) => [d.property, d.value]));
/** The colours of a CSS value in their order, `#rrggbb(aa)` or `rgb()`: [r, g, b, opacity to the nearest 0.005]. */
const colours = (value) =>
  [...value.matchAll(/#([0-9a-f]{8}|[0-9a-f]{6})\b|rgba?\(([^)]*)\)/gi)].map(([, hex, rgb]) => {
    const [r, g, b, a = 1] = hex ? hex.match(/../g).map((x, i) => (i < 3 ? parseInt(x, 16) : parseInt(x, 16) / 255)) : rgb.split(/[\s,/]+/).filter(Boolean).map(Number);
    return [r, g, b, Math.round(a * 200) / 200];
  });

test('1. the page, from top to bottom — the reading order, which is the phone\'s: the big header (plate in the h1, subtitle, hairline, button of the languages), the poster and its four pieces of tape, the pinned label, the « => GitHub » stamp, the manifesto\'s worn plate, the catalog, the common footer', { skip }, () => {
  const { doc } = home;
  const inOrder = [
    '.site-head-full h1 img.site-head-plate', '.site-head-full p.site-head-subtitle', '.site-head-full hr.site-head-rule', '.site-head-full .lang-switch',
    '.affiche img.affiche-img', '.cartel .pin', '.cartel .tagline', '.cartel .pitch', 'a.stamp',
    'section.manifesto.z2-plate h2.z2-band', 'section.catalog h2.z2-band', 'footer.foot a.foot-stamp',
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
  const tiles = [...doc.querySelectorAll('.shelf .grid > *')];
  assert.ok(tiles.length > 5 && tiles.every((t) => t.matches('a.tile')), 'on the shelves, the products and nothing else');
});

test('2. its sizes and its faces: the plate 440 px at most, 300 px on a phone; the label typewritten; the common title band red on black, with its screen of dots', { skip }, () => {
  const { doc, css, styleOf } = home;
  const plate = 'html.z2 .site-head-full .site-head-home';
  assert.equal(declared(outOfMedia(css), plate).width, 'min(100%,440px)');
  assert.equal(declared(inMedia(css, /max-width:640px|width<=640px/), plate).width, 'min(82%,300px)');
  assert.match(styleOf(doc.querySelector('.cartel')).fontFamily, /^['"]?Special Elite/);
  const band = declared(css, 'html.z2 .z2-band');
  assert.equal(band.color, 'var(--z2-red)');
  assert.match(band.background, /^var\(--z2-halftone\).*var\(--z2-soot-deep\)/);
  assert.match(band['clip-path'], /^polygon\(/, 'torn');
});

test('3. its wall: sooty blueprint blue, #1c2f41, on the root and the whole page, with its faint soot, its grain, its darker edges and its clear grid, nothing pale over it; the compact bar a darker band of the same wall; the browser\'s bars the same blue', { skip }, async () => {
  const { doc, css } = home;
  assert.equal(doc.documentElement.className, 'z2 home');
  const root = declared(css, 'html.z2.home');
  assert.equal(root['--home-ground'], '#1c2f41');
  assert.equal(root['background-color'], 'var(--home-ground)');
  const wall = declared(css, 'html.z2.home body').background;
  const soot = wall.match(/url\(["']?(\/_astro\/soot\.[^)"']+)/);
  assert.ok(soot && existsSync(join(DIST, soot[1])), 'the trails of soot, a file of dist/');
  // The trails themselves, in the image: 55 % of the opacity they had at first (mean SOOT_BEFORE).
  const { channels } = await sharp(join(DIST, soot[1])).stats();
  assert.equal(channels.length, 4, 'a transparent image');
  assert.ok(Math.abs(channels[3].mean / SOOT_BEFORE - 0.55) < 0.01, `the soot at ${(channels[3].mean / SOOT_BEFORE).toFixed(3)} of its first opacity`);
  assert.match(wall, /^linear-gradient\(90deg,[^;]*transparent 16%,\s*transparent 84%/, 'the edges darker');
  assert.equal([...wall.matchAll(/feTurbulence/g)].length, 1, 'one turbulence, the fine grain');
  assert.match(wall, /width='260' height='260'/, 'a small tile');
  assert.match(wall, /var\(--home-grid\)/);
  assert.deepEqual(colours(root['--home-line']), [[214, 228, 240, 0.085]]);
  assert.deepEqual(colours(root['--home-line-major']), [[214, 228, 240, 0.2]]);
  const grid = root['--home-grid'];
  assert.equal([...grid.matchAll(/var\(--home-line-major\) 1px,\s*transparent 1px\) 0 0\s*\/\s*120px 120px/g)].length, 2, 'a strong line every 120 px, both ways');
  assert.equal([...grid.matchAll(/var\(--home-line\) 1px,\s*transparent 1px\) 0 0\s*\/\s*24px 24px/g)].length, 2, 'a fine one every 24 px');
  assert.deepEqual(cssRules(css).flatMap((r) => r.selectors).filter((s) => /\.hero:{1,2}(before|after)/.test(s)), [], 'no concrete over the top of the wall');
  assert.match(wall, /var\(--home-ground\)$/, 'on the blue');
  assert.match(declared(css, 'html.z2.home .site-bar').background, /^var\(--home-grid\),\s*var\(--home-ground\)$/);
  assert.match(declared(css, 'html.z2.home .site-bar:before').background ?? declared(css, 'html.z2.home .site-bar::before').background, /^(rgba\(10,\s*10,\s*9,\s*0?\.32\)|#0a0a0952)$/, 'darker');
  assert.equal(doc.querySelector('meta[name="theme-color"]').content, '#1c2f41');
});

test('4. the wall, and the colour and the tilt of the title bands, are all the page has of its own: the plate, the bands\' tear, face and padding, the signature rules, the button of the languages and the footer are the common styles', { skip }, () => {
  const own = cssRules(home.css).flatMap((r) => r.selectors).filter((s) => /\.home(?![-\w])/.test(s));
  const allowed = ['html.z2.home', 'html.z2.home body', 'html.z2.home .site-bar', 'html.z2.home .site-bar:before'];
  assert.deepEqual([...new Set(own.map((s) => s.replace('::', ':')))].sort(), allowed.sort());
  // The same rules, to the letter, as a product page's.
  const common = /\.(z2-plate|z2-band|z2-signature|lang-switch|lang-option|foot)(?![\w])/;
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
  assert.match(ring, /var\(--home-ground\).*var\(--tile-accent\)/);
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

test('7. what tilts is the poster, its tape, its label and the two title bands, and they do; the common band stands straight', { skip }, () => {
  assert.deepEqual(TILTED, ['affiche', 'tape', 'cartel', 'home-band']);
  assert.match(declared(outOfMedia(home.css), '.affiche').transform, /^rotate\(-1\.5deg\)$/);
  assert.match(declared(outOfMedia(home.css), '.cartel').transform, /^rotate\(1\.2deg\)$/);
  for (const corner of ['tl', 'tr', 'bl', 'br']) assert.match(declared(outOfMedia(home.css), `.tape.${corner}`).transform, /rotate\(-?4\ddeg\)/);
  assert.equal(declared(home.css, BAND).transform, 'rotate(-1.3deg)');
  assert.equal(declared(home.css, 'html.z2 .z2-band').transform, undefined);
});

test('8. nothing of the home page on a product page: not the root\'s class, not its wall, not its rules, not an element of its own', { skip }, () => {
  assert.ok(productPages.length > 5);
  for (const file of productPages) {
    const { doc, css, styleOf } = open(file);
    assert.equal(doc.documentElement.className, 'z2', file);
    assert.equal(doc.querySelector('meta[name="theme-color"]').content, '#1a1917', file);
    assert.equal(doc.querySelectorAll(TILTED.map((c) => `.${c}`).join()).length, 0, file);
    assert.doesNotMatch(css, /--home-|\.home(?![-\w])|\.home-band|#1c2f41|#b92a1c/i, `${file}: no rule of the home page in its stylesheets`);
    assert.match(declared(css, 'html.z2 body').background, /var\(--z2-soot\)$/, `${file}: the soot wall`);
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

test('10. the text of the manifesto: a block of 720 px at most in the middle of the plate, at every width, its lines from the left; the plate hangs lower where the stamp hangs over the band', { skip }, () => {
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
  // Where the stamp hangs right over the raised end of the band, the plate hangs lower.
  assert.equal(declared(outOfMedia(css), '.manifesto')['margin-top'], '5.5rem');
  assert.equal(declared(inMedia(css, /761px.*900px/), '.manifesto')['margin-top'], '7rem');
  // The plate's own margins are the same on both sides: `<top> <sides> <bottom>`.
  for (const sheet of [outOfMedia(css), inMedia(css, /max-width:640px|width<=640px/)]) assert.equal(declared(sheet, '.manifesto').padding.split(' ').length, 3);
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
