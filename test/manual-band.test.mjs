// The band of the manual's tabs, in what scrolling a product page does not show at once: it sticks right
// under the site's bar at every width, but in a window less than 480 px high, where the bar alone is stuck;
// the manual's anchors land under what is stuck, with JavaScript or without; it never wraps, scrolls sideways without a scroll bar, clips no focus ring, holds on one line
// from a 1024 px window on whatever the product's name, shows that name whole, and is the same size stuck
// or not; stuck, nothing of the page shows through or beside it. Where the row does not fit, an arrow
// stands at each end past which something is left to see, for the pointer alone, and never covers the tab
// chosen. A page without a manual has nothing stuck but the bar; and the bar, stuck, leaves no row of the
// page showing above it. The colours, the shadows and the look of a tab are not tested: they are seen.
//
// The styles and the script are the same on every page: they are read on one, PAGE. What depends on the
// product is read on each page with a manual: its name, its tabs, the anchors of its panels.
//
// Run after a build (`## Test` of CLAUDE.md builds first, on the simulator): it reads dist/. There is
// no layout engine here (jsdom computes none): the geometry is read from the CSS that the build wrote
// — every stylesheet of a page, inline or in dist/_astro/, cascaded on the page's elements by the
// small reader of test/support.mjs, at a desktop and a phone width — and the heights that matter are
// recomputed from the rules of what makes them: the bar's (its padding, its plate, its
// subtitle) and the band's (its scroll box's padding, a tab's borders, padding and line). The
// behaviour — the band's `data-stuck`, the selected tab brought into the row's view, its arrows, the
// panel brought under the band — is the page's script run in jsdom, the positions it reads given to
// it: for the row, those the CSS and the texts of the page make at each width (layRow, below).
// The widths are summed the same way: the boxes' from the CSS, the texts' from their faces' advances
// (below, « The widths of the band's texts »).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { JSDOM, VirtualConsole } from 'jsdom';

import { englishContent, manualContent, siteContent } from '../src/lib/content.mjs';
import { readConfig } from '../zurp-o-matic/config.mjs';
import { LANG_ATTRIBUTES } from '../zurp-o-matic/lang/page.mjs';
import { BORDER_WIDTHS, ROOT_FONT, SIDES, barHeight, matches, mediaHolds, specificity, splitTop, styled } from './support.mjs';

const ROOT = join(import.meta.dirname, '..');
const DIST = readConfig(ROOT).files.dist;
const ORIGIN = 'https://site.test';
const WIDTHS = { desktop: 1024, phone: 375 };

const pageFile = (slug) => join(DIST, slug, 'index.html');
const productPages = existsSync(DIST)
  ? readdirSync(DIST, { withFileTypes: true })
      .filter((d) => d.isDirectory() && existsSync(pageFile(d.name)) && readFileSync(pageFile(d.name), 'utf8').includes('data-repo-link'))
      .map((d) => d.name)
      .sort()
  : [];
const html = (slug) => readFileSync(pageFile(slug), 'utf8');
const WITH = productPages.filter((s) => /\sdata-manual[\s>]/.test(html(s)));
const WITHOUT = productPages.filter((s) => !WITH.includes(s));
/** The page the common styles and script are read on. */
const PAGE = WITH[0];
const noDist = !WITH.length && 'no dist/ with a manual page: run the build first';

/** The root's mark of a page whose scripts run (zurp-o-matic/lang/page.mjs): without it, the styles show every panel and no tab. */
const MARK = LANG_ATTRIBUTES.root;

/** What `fn` reads of the page's styles, the band's `data-stuck` set to `stuck` (null: no script ran, the root is not marked either). */
function inState(doc, stuck, fn) {
  const states = [[doc.querySelector('[data-manual-band]'), 'data-stuck', stuck], [doc.documentElement, MARK, stuck === null ? null : 'en']];
  const set = ([el, name, value]) => (value === null ? el.removeAttribute(name) : el.setAttribute(name, value));
  const were = states.map(([el, name]) => [el, name, el.getAttribute(name)]);
  states.forEach(set);
  try {
    return fn(styled(doc));
  } finally {
    were.forEach(set);
  }
}

/** The page of `slug` as built and its styles, with JavaScript: its root marked, as the script of the <head> does before the first paint. */
function staticPage(slug) {
  const doc = new JSDOM(html(slug)).window.document;
  doc.documentElement.setAttribute(MARK, 'en');
  return { doc, css: styled(doc) };
}

/** The page of `slug` loaded at `hash`, its inline scripts run (as test/manual-tabs.test.mjs does); `prepare`, given the document, before they do. */
function openPage(slug, hash = '', prepare = () => {}) {
  const errors = [];
  const virtualConsole = new VirtualConsole();
  virtualConsole.on('jsdomError', (e) => errors.push(e));
  const dom = new JSDOM(html(slug), { url: `${ORIGIN}/${slug}/${hash}`, runScripts: 'outside-only', pretendToBeVisual: true, virtualConsole });
  const { window } = dom;
  const scrolled = [];
  window.Element.prototype.scrollIntoView = function () {
    scrolled.push(this);
  };
  window.matchMedia = (media) => ({ matches: false, media, addEventListener() {}, removeEventListener() {} });
  // What the browser calls when an element observed changes size: called by the tests (`resized`).
  const observers = [];
  window.ResizeObserver = class {
    constructor(callback) {
      this.seen = [];
      observers.push({ callback, seen: this.seen });
    }
    observe(el) {
      this.seen.push(el);
    }
  };
  prepare(window.document);
  const inline = [...window.document.querySelectorAll('script:not([src])')];
  for (const script of inline.filter((x) => x.type !== 'module')) window.eval(script.textContent);
  for (const script of inline.filter((x) => x.type === 'module')) window.eval(`(() => {\n'use strict';\n${script.textContent}\n})();`);
  const doc = window.document;
  const manual = doc.querySelector('[data-manual]');
  const tabs = [...manual.querySelectorAll('[role="tab"]')];
  const panels = tabs.map((t) => doc.getElementById(t.getAttribute('aria-controls')));
  return { window, doc, manual, band: manual.querySelector('[data-manual-band]'), row: manual.querySelector('[data-manual-scroll]'), tabs, panels, scrolled, errors, observed: observers.flatMap((o) => o.seen), resized: () => observers.forEach((o) => o.callback([])) };
}

const at = (el, rect) => {
  const r = { top: 0, bottom: 0, left: 0, right: 0, ...rect };
  el.getBoundingClientRect = () => ({ ...r, x: r.left, y: r.top, width: r.right - r.left, height: r.bottom - r.top });
};
const near = (a, b, what) => assert.ok(Math.abs(a - b) < 0.01, `${what}: ${a} px, expected ${b} px`);
const noErrors = (page) => assert.deepEqual(page.errors.map((e) => e.message), [], 'no script error');

/** The outer height of a box whose content is one line. */
const boxHeight = (css, el, width) =>
  ['border-top-width', 'padding-top', 'padding-bottom', 'border-bottom-width'].reduce((sum, p) => sum + css.px(el, p, width), css.line(el, width));

/** The band's height at `width`, from the rules of its parts (ManualTabs.astro, V2Layout.astro, the page's link); the tabs and the name count only where they are shown. */
function bandHeight({ doc, css }, width) {
  const band = doc.querySelector('[data-manual-band]');
  const row = band.querySelector('[data-manual-scroll]');
  const name = band.querySelector('.manual-name');
  const tabs = [...row.querySelectorAll('[role="tab"]')];
  const link = row.querySelector('[data-repo-link]');
  const tabbed = css.value(row.querySelector('[role="tablist"]'), 'display', width) !== 'none';
  const items = Math.max(...(tabbed ? tabs.map((t) => boxHeight(css, t, width)) : []), boxHeight(css, link, width));
  const rowHeight = css.px(row, 'padding-top', width) + items + css.px(row, 'padding-bottom', width);
  const nameHeight = css.value(name, 'display', width) === 'none' ? 0 : css.px(name, 'margin-top', width) + css.line(name, width) + css.px(name, 'margin-bottom', width);
  return ['padding-top', 'padding-bottom', 'border-top-width', 'border-bottom-width'].reduce((sum, p) => sum + css.px(band, p, width), Math.max(rowHeight, nameHeight));
}

// --- The widths of the band's texts ------------------------------------------------------------------
// No layout engine either: a text is as wide as the sum of its glyphs' advances (each face's hmtx
// table) times its font-size, plus its letter-spacing after each character, as browsers draw it.
// Kerning, which only tightens these faces, is left out.
//   - Russo One, the name's face (--z2-font-display): the whole font, src/assets/fonts/RussoOne-Regular.ttf,
//     read here; the pages load it as woff2 files, whose advances are the same.
//   - Special Elite, the tabs' and the link's face (--z2-font-type), in the repository as the pages'
//     woff2 files alone, which are not read here: its advances in units of its em (2048), copied from the hmtx table of
//     https://fonts.gstatic.com/s/specialelite/v20/XLYgIZbkc4JPUL5CVArUVL0nhnc.ttf (the file
//     https://fonts.googleapis.com/css2?family=Special+Elite names). Two browsers measured the
//     row of the tabs within 1 px of what they say.
//   - The arrow ↗ is in neither face: a fallback face draws it. The browsers measured it about
//     0.48 em; the sums below count it 1 em.

/** The advance in em of a character in the TrueType font `file` (its Unicode cmap, format 4, and its hmtx); undefined if the face has no glyph for it. */
function advancesOf(file) {
  const b = readFileSync(file);
  const table = {};
  for (let i = 0; i < b.readUInt16BE(4); i++) table[b.toString('latin1', 12 + 16 * i, 16 + 16 * i)] = b.readUInt32BE(20 + 16 * i);
  const unitsPerEm = b.readUInt16BE(table.head + 18);
  const metrics = b.readUInt16BE(table.hhea + 34);
  let map = null;
  for (let i = 0; i < b.readUInt16BE(table.cmap + 2); i++) {
    const at = table.cmap + b.readUInt32BE(table.cmap + 8 + 8 * i);
    if (b.readUInt16BE(table.cmap + 4 + 8 * i) === 3 && b.readUInt16BE(table.cmap + 6 + 8 * i) === 1 && b.readUInt16BE(at) === 4) map = at;
  }
  assert.ok(map, `${file}: a Unicode cmap of format 4`);
  const segments = b.readUInt16BE(map + 6) / 2;
  const ends = map + 14;
  const starts = ends + 2 * segments + 2;
  const deltas = starts + 2 * segments;
  const ranges = deltas + 2 * segments;
  const glyph = (code) => {
    for (let s = 0; s < segments; s++) {
      if (code > b.readUInt16BE(ends + 2 * s)) continue;
      const start = b.readUInt16BE(starts + 2 * s);
      if (code < start) return 0;
      const delta = b.readUInt16BE(deltas + 2 * s);
      const range = b.readUInt16BE(ranges + 2 * s);
      if (!range) return (code + delta) & 0xffff;
      const g = b.readUInt16BE(ranges + 2 * s + range + 2 * (code - start));
      return g && (g + delta) & 0xffff;
    }
    return 0;
  };
  return (char) => {
    const g = glyph(char.codePointAt(0));
    return g ? b.readUInt16BE(table.hmtx + 4 * Math.min(g, metrics - 1)) / unitsPerEm : undefined;
  };
}

const RUSSO_ONE = advancesOf(join(ROOT, 'src', 'assets', 'fonts', 'RussoOne-Regular.ttf'));
const SPECIAL_ELITE_UNITS = {
  A: 1126, B: 1237, C: 1186, D: 1275, E: 1308, F: 1240, G: 1260, H: 1337, I: 1014, J: 1108, K: 1193, L: 1234, M: 1429,
  N: 1286, O: 1263, P: 1133, Q: 1233, R: 1304, S: 1206, T: 1217, U: 1273, V: 1252, W: 1318, X: 1192, Y: 1149, Z: 1213,
  À: 1126, Â: 1126, Ä: 1126, Ç: 1186, É: 1308, È: 1308, Ê: 1308, Ë: 1308, Î: 1014, Ï: 1014, Ô: 1263, Ö: 1263, Ù: 1273,
  Û: 1273, Ü: 1273, Ÿ: 1149, Œ: 2085, Æ: 1874, ' ': 600, '-': 1303, '’': 541, "'": 402,
  a: 1158, b: 1158, c: 1121, d: 1235, e: 1114, f: 969, g: 1194, h: 1263, i: 1164, j: 851, k: 1271, l: 1107, m: 1359,
  n: 1295, o: 1195, p: 1203, q: 1163, r: 1186, s: 1064, t: 1045, u: 1308, v: 1239, w: 1390, x: 1353, y: 1214, z: 1083,
};
const SPECIAL_ELITE = (char) => (char in SPECIAL_ELITE_UNITS ? SPECIAL_ELITE_UNITS[char] / 2048 : undefined);
const ARROW = '\u2197';
const ARROW_COUNTED = 1;
const FACES = { 'Russo One': RUSSO_ONE, 'Special Elite': SPECIAL_ELITE };

/** The products' names: some of the catalogue on GitHub, 9 letters at most, and that of every page of dist/ with a manual. */
const NAMES = [...new Set(['Basilisk', 'Berserker', 'Cyclops', 'Kaiju', 'Kraken', 'Maelstrom', 'Unicorn', 'Wraith', ...WITH.map((slug) => staticPage(slug).doc.querySelector('.manual-name').textContent.trim())])];

/** The width in px of `text` as `el` draws it at `width`: its face's advances, its font-size, its letter-spacing, its text-transform. */
function textWidth(css, el, width, text) {
  const family = css.resolved(el, 'font-family', width) ?? '';
  const face = splitTop(family, ',')[0].replace(/^['"]|['"]$/g, '');
  const advance = FACES[face];
  assert.ok(advance, `${el.className}: its first face, ${face}, is one whose advances are known`);
  const size = css.px(el, 'font-size', width);
  const ls = css.value(el, 'letter-spacing', width);
  const spacing = ls === undefined || ls === 'normal' ? 0 : /^-?[\d.]+em$/.test(ls) ? parseFloat(ls) * size : css.length(el, ls, width);
  const shown = css.value(el, 'text-transform', width) === 'uppercase' ? text.toLocaleUpperCase('fr') : text;
  return [...shown].reduce((sum, c) => {
    const a = c === ARROW ? ARROW_COUNTED : advance(c);
    assert.ok(a !== undefined, `« ${c} » of « ${text} »: not in ${face}`);
    return sum + a * size + spacing;
  }, 0);
}

/** The width of the content box of `el` in a window `room` px wide whose media queries see `media` px: block boxes from <html> down, each as wide as its parent's content box allows (its margins, its width, its max-width, its box-sizing). */
function contentWidth(css, el, media, room = media) {
  if (!el) return room;
  const parent = contentWidth(css, el.parentElement, media, room);
  const len = (p) => {
    const v = css.value(el, p, media);
    if (v === undefined || v === 'auto' || v === 'none') return null;
    return /%$/.test(v) ? (parent * parseFloat(v)) / 100 : css.length(el, v, media);
  };
  const display = css.value(el, 'display', media);
  assert.ok([undefined, 'block', 'flex'].includes(display), `${el.tagName}.${el.className}: a block box (display ${display})`);
  const sides = ['padding-left', 'padding-right', 'border-left-width', 'border-right-width'].reduce((sum, p) => sum + (len(p) ?? 0), 0);
  const borderBox = css.value(el, 'box-sizing', media) === 'border-box';
  let w = len('width') ?? parent - (len('margin-left') ?? 0) - (len('margin-right') ?? 0) - (borderBox ? 0 : sides);
  const max = len('max-width');
  if (max !== null) w = Math.min(w, max);
  return borderBox ? w - sides : w;
}

/** The width the band's row needs at `width`, with these tabs' titles, this link and this name: the name and its margins, the band's gap between the name and the scroll box, then the scroll box (its margins and padding, the tabs with their borders and padding, the gaps, the link and its padding). */
function rowWidth(css, doc, width, { name: text, titles, link: linkText }) {
  const band = doc.querySelector('[data-manual-band]');
  const name = band.querySelector('.manual-name');
  const row = band.querySelector('[data-manual-scroll]');
  const list = row.querySelector('[role="tablist"]');
  const tab = row.querySelector('[role="tab"]');
  const link = row.querySelector('[data-repo-link]');
  const sum = (el, props) => props.reduce((s, p) => s + css.px(el, p, width), 0);
  const gap = (el) => css.length(el, css.value(el, 'column-gap', width) ?? '0', width);
  const nameWidth = sum(name, ['margin-left', 'margin-right']) + textWidth(css, name, width, text);
  const tabsWidth = titles.reduce((s, title) => s + sum(tab, ['border-left-width', 'padding-left', 'padding-right', 'border-right-width']) + textWidth(css, tab, width, title), 0);
  // The link's margin-left is auto: it takes the room left, none when there is none.
  const boxWidth = sum(row, ['margin-left', 'margin-right', 'padding-left', 'padding-right']) + tabsWidth + gap(list) * (titles.length - 1) + gap(row) + sum(link, ['padding-left', 'padding-right']) + textWidth(css, link, width, linkText);
  return nameWidth + gap(band) + boxWidth;
}

/** The tabs' titles of the vocabulary — every tab a manual can have —, and the GitHub link, in French and in English (content/site.yml, content/en.yml). */
function bandTexts() {
  const site = siteContent(ROOT);
  const en = englishContent(ROOT);
  const tabs = manualContent(ROOT).tabs;
  const link = (repoLink) => `${repoLink} ${site.product.newTabArrow}`;
  return {
    fr: { titles: tabs.map((t) => t.title), link: link(site.product.repoLink) },
    en: { titles: tabs.map((t) => en.product.manual.tabs[t.id]), link: link(en.product.repoLink ?? site.product.repoLink) },
  };
}

// --- The CSS -----------------------------------------------------------------------------------------

test('0. dist/ holds product pages with a manual (Basilisk, Cyclops, Kraken) and without one', { skip: noDist }, () => {
  for (const slug of ['basilisk', 'cyclops', 'kraken']) assert.ok(WITH.includes(slug), `dist/${slug}: a manual`);
  assert.ok(WITHOUT.length > 0, 'a product page without a manual');
});

test('the band in the built CSS, the same on every page', { skip: noDist }, async (t) => {
  const page = staticPage(PAGE);
  const { doc, css } = page;
  const html_ = doc.documentElement;
  const bar = doc.querySelector('.site-bar');
  const manual = doc.querySelector('[data-manual]');
  const band = manual.querySelector('[data-manual-band]');
  const row = band?.querySelector('[data-manual-scroll]');
  const list = band?.querySelector('[role="tablist"]');
  const tabs = [...manual.querySelectorAll('[role="tab"]')];
  const link = doc.querySelector('[data-repo-link]');

  await t.test('1. the band sticks right under the bar, at both widths and on both sides of the breakpoint; its containing block is the manual; under the bar', () => {
    assert.ok(band, 'a band [data-manual-band]');
    assert.ok(band.classList.contains('z2-tabrow'), 'the band is the row of the tabs (.z2-tabrow)');
    assert.equal(band.parentElement, manual, 'its parent, the sticky\'s containing block, is the manual: it comes unstuck at the end of the shown panel');
    for (const [w, width] of Object.entries({ ...WIDTHS, '719 px': 719, '720 px': 720 })) {
      const barH = barHeight(page, width);
      near(css.length(html_, 'var(--site-bar-h)', width), barH, `${w}: --site-bar-h is the bar's height`);
      assert.equal(css.value(bar, 'position', width), 'sticky', `${w}: the bar is sticky`);
      near(css.px(bar, 'top', width), 0, `${w}: the bar's top`);
      assert.equal(css.value(band, 'position', width), 'sticky', `${w}: the band is sticky`);
      near(css.px(band, 'top', width), barH, `${w}: the band's top, the bar's height — neither under it nor apart from it`);
      const z = Number(css.value(band, 'z-index', width));
      assert.ok(z > 0 && z < Number(css.value(bar, 'z-index', width)), `${w}: the band (z-index ${z}) over the page, under the bar`);
      for (let e = manual; e && e.tagName !== 'BODY'; e = e.parentElement) {
        for (const p of ['overflow-x', 'overflow-y', 'contain']) {
          const v = css.value(e, p, width);
          assert.ok(v === undefined || v === 'visible' || (p === 'contain' && v === 'none'), `${w}: ${e.tagName}.${e.className} has ${p}: ${v} — the band would stick to it`);
        }
      }
    }
  });

  await t.test('22. in a window less than 480 px high, at every width, the band scrolls with the page, at its place in the flow, and only the bar sticks; at 480 px, it sticks as in a higher one', () => {
    const may = css.rules.filter((r) => r.declarations.some((d) => d.property === 'position' && /sticky|fixed/.test(d.value))).flatMap((r) => r.selectors).filter((s) => !s.includes('::'));
    const candidates = [...doc.querySelectorAll('body *')].filter((el) => may.some((s) => matches(el, s)));
    for (const width of [320, 568, 719, 720, 740, 844, 1024, 1440]) {
      for (const height of [320, 479, 480, 481]) {
        const where = `${width} × ${height} px`;
        const c = styled(doc, { height });
        const stuck = candidates.filter((el) => ['sticky', 'fixed'].includes(c.value(el, 'position', width)));
        assert.deepEqual(stuck, height < 480 ? [bar] : [bar, band], `${where}: what sticks`);
        if (height < 480) {
          // Still what its ground, its rule and its arrows are placed against, and moved by nothing.
          assert.equal(c.value(band, 'position', width), 'relative', where);
          for (const side of SIDES) assert.ok([undefined, 'auto', '0'].includes(c.value(band, side, width)), `${where}: ${side}: ${c.value(band, side, width)}`);
        } else assert.deepEqual(css.rules.filter((r) => mediaHolds(r.media, width, height)), css.rules.filter((r) => mediaHolds(r.media, width)), `${where}: the rules of a higher window`);
      }
    }
  });

  await t.test('3. one line: nothing wraps, the tab list and the link in a box that scrolls sideways, never centred', () => {
    assert.ok(row && row.contains(list) && row.contains(link), 'the tab list and the link in the scroll box');
    const room = row.parentElement;
    assert.equal(room.parentElement, band, 'the scroll box, with its arrows, in the room the name leaves');
    for (const [w, width] of Object.entries(WIDTHS)) {
      for (const el of [band, row, list]) {
        const wrap = css.value(el, 'flex-wrap', width);
        assert.ok(wrap === undefined || wrap === 'nowrap', `${w}: ${el.className} does not wrap (${wrap})`);
        const justify = css.value(el, 'justify-content', width);
        assert.ok(!/center|space-(around|evenly)/.test(justify ?? ''), `${w}: ${el.className} is not centred (${justify}): its start would be out of reach`);
      }
      assert.ok(['auto', 'scroll'].includes(css.value(row, 'overflow-x', width)), `${w}: the scroll box scrolls sideways`);
      assert.equal(css.value(room, 'flex-grow', width), '1', `${w}: the scroll box takes the room left`);
      assert.equal(css.value(room, 'flex-shrink', width), '1', `${w}: and no more`);
      near(css.length(room, css.value(room, 'min-width', width) ?? 'auto', width), 0, `${w}: it shrinks to the room left (min-width 0)`);
      assert.equal(css.value(list, 'flex-shrink', width), '0', `${w}: the tab list keeps its width`);
      assert.equal(css.value(link, 'flex-shrink', width), '0', `${w}: the link keeps its width`);
      for (const tab of tabs) assert.equal(css.value(tab, 'white-space', width), 'nowrap', `${w}: a tab on one line`);
    }
  });

  await t.test('4. nothing a tab or the link draws outside its box is clipped by the scroll box: the selected tab raised and shadowed, the focus rings', () => {
    const rulesWith = (re) => css.rules.filter((r) => r.selectors.some((s) => re.test(s)));
    const decl = (re, property) => rulesWith(re).flatMap((r) => r.declarations.filter((d) => d.property === property).map((d) => d.value));
    const selected = /\.manual-tab\b[^\s,]*\[aria-selected=["']?true/;
    const raise = Math.max(0, ...decl(selected, 'transform').map((v) => -parseFloat(v.match(/translateY\((-?[\d.]+)px\)/)?.[1] ?? '0')));
    const shadow = decl(selected, 'box-shadow').map((v) => v.match(/^(-?[\d.]+)px\s+(-?[\d.]+)px/)).filter(Boolean).map((m) => [Number(m[1]), Number(m[2])]);
    const ring = (re) => Math.max(...rulesWith(re).map((r) => {
      const get = (p) => r.declarations.find((d) => d.property === p)?.value;
      return get('outline-width') === undefined ? 0 : parseFloat(BORDER_WIDTHS[get('outline-width')] ?? get('outline-width')) + parseFloat(get('outline-offset') ?? '0');
    }));
    const tabRing = ring(/\.manual-tab\b[^\s,]*:focus-visible/);
    const linkRing = ring(/(^|\s)a:focus-visible$/);
    assert.ok(tabRing > 0 && linkRing > 0, 'the rings are found');
    for (const [w, width] of Object.entries(WIDTHS)) {
      const pad = Object.fromEntries(SIDES.map((s) => [s, css.px(row, `padding-${s}`, width)]));
      assert.ok(pad.top >= raise + tabRing, `${w}: padding-top ${pad.top} px holds the raised tab's ring (${raise} + ${tabRing} px)`);
      assert.ok(pad.top >= linkRing, `${w}: padding-top ${pad.top} px holds the link's ring (${linkRing} px)`);
      for (const s of ['left', 'right']) assert.ok(pad[s] >= Math.max(tabRing, linkRing), `${w}: padding-${s} ${pad[s]} px holds the rings`);
      assert.ok(pad.right >= Math.max(0, ...shadow.map(([x]) => x)), `${w}: padding-right holds the selected tab's shadow`);
      assert.ok(pad.bottom >= Math.max(tabRing, linkRing, ...shadow.map(([, y]) => y - raise)), `${w}: padding-bottom ${pad.bottom} px holds the rings and the shadow`);
      assert.ok([undefined, 'visible'].includes(css.value(band, 'overflow-x', width)) && [undefined, 'visible'].includes(css.value(band, 'overflow-y', width)), `${w}: the band clips nothing`);
    }
  });

  await t.test('19. the arrows: one at each end of the row, for the pointer only — out of the tab list and of the Tab order, hidden from assistive technologies —, 32 px wide at least; shown at the ends the band names, the row cut at their inner edge; none without it, nor without JavaScript', () => {
    const arrows = [...doc.querySelectorAll('[data-manual-arrow]')];
    assert.deepEqual(arrows.map((a) => a.dataset.manualArrow), ['left', 'right']);
    assert.ok([...list.children].every((x) => x.getAttribute('role') === 'tab'), 'the tab list holds tabs only');
    assert.ok(!band.hasAttribute('data-more'), 'as built, no end is named');
    for (const a of arrows) {
      assert.equal(a.parentElement, row.parentElement, 'beside the scroll box, out of the tab list');
      assert.equal(a.getAttribute('tabindex'), '-1', 'out of the Tab order');
      assert.equal(a.getAttribute('aria-hidden'), 'true', 'hidden from assistive technologies');
      assert.equal(a.textContent.trim(), '', 'a drawing, no text');
    }
    for (const width of [320, 375, 719, 720, 1024, 1440]) {
      for (const more of [null, 'left', 'right', 'left right']) {
        if (more) band.setAttribute('data-more', more);
        const c = styled(doc);
        const w = `${width} px, ${more ?? 'all fits'}`;
        const cut = {};
        for (const a of arrows) {
          const side = a.dataset.manualArrow;
          const on = (more ?? '').split(' ').includes(side);
          assert.equal(c.value(a, 'visibility', width), on ? 'visible' : 'hidden', `${w}: the ${side} arrow`);
          assert.notEqual(c.value(a, 'display', width), 'none', `${w}: laid out, for the script to read its place`);
          assert.equal(c.value(a, 'position', width), 'absolute', `${w}: over the row, which it does not move`);
          near(c.length(a, c.value(a, side, width) ?? 'auto', width), 0, `${w}: the ${side} arrow at its end of the row`);
          const wide = c.px(a, 'width', width);
          assert.ok(wide >= 32, `${w}: ${wide} px wide`);
          // What the arrow covers of the scroll box: the box's side out of the room, and the arrow.
          cut[side] = on ? wide - c.px(row, `margin-${side}`, width) : 0;
        }
        near(c.value(row.parentElement, 'position', width) === 'relative' ? 0 : 1, 0, `${w}: the room is what the arrows are placed against`);
        const clip = c.resolved(row, 'clip-path', width);
        if (!more) assert.ok([undefined, 'none'].includes(clip), `${w}: nothing is cut`);
        else {
          const [top, right, bottom, left] = splitTop(clip.match(/^inset\((.*)\)$/)[1], ' ').map((v) => c.length(row, v, width));
          near(top, 0, `${w}: not cut at the top`);
          near(bottom, 0, `${w}: not cut at the bottom`);
          near(left, cut.left, `${w}: the row cut at the inner edge of the left arrow`);
          near(right, cut.right, `${w}: the row cut at the inner edge of the right arrow`);
        }
        band.removeAttribute('data-more');
      }
      for (const a of arrows) assert.equal(inState(doc, null, (c) => c.value(a, 'visibility', width)), 'hidden', `${width} px, without JavaScript: no arrow`);
    }
  });

  await t.test('6. the GitHub link on the row, after the tabs, out of the tab list, in the Tab order', () => {
    assert.ok(band.contains(link), 'in the band');
    assert.equal(link.closest('[role="tablist"]'), null, 'out of the tab list');
    assert.ok(list.compareDocumentPosition(link) & 4, 'after the tab list, at its right');
    assert.notEqual(link.getAttribute('tabindex'), '-1', 'in the Tab order');
  });

  await t.test('11. every product\'s name is shown whole from a 375 to a 1440 px window, stuck or not, without JavaScript too: it never shrinks, nothing clips or cuts it, and the longest name leaves the tabs half the band at least', () => {
    const name = band.querySelector('.manual-name');
    for (const stuck of ['true', 'false', null]) {
      inState(doc, stuck, (css) => {
        for (const width of [375, 390, 640, 719, 720, 768, 1024, 1440]) {
          const w = `${width} px, stuck: ${stuck}`;
          assert.notEqual(css.value(name, 'display', width), 'none', `${w}: shown`);
          assert.equal(css.value(name, 'flex-shrink', width), '0', `${w}: the name never shrinks under its text`);
          assert.equal(css.value(name, 'white-space', width), 'nowrap', `${w}: on one line`);
          for (const p of ['overflow-x', 'overflow-y']) assert.ok([undefined, 'visible'].includes(css.value(name, p, width)), `${w}: ${p}: ${css.value(name, p, width)} — it would clip the name`);
          assert.ok([undefined, 'clip'].includes(css.value(name, 'text-overflow', width)), `${w}: text-overflow: ${css.value(name, 'text-overflow', width)} — it would cut the name`);
          assert.ok([undefined, 'none'].includes(css.value(name, 'max-width', width)), `${w}: max-width: ${css.value(name, 'max-width', width)} — it would cut the name`);
          const room = contentWidth(css, band, width);
          for (const n of NAMES) {
            const taken = css.px(name, 'margin-left', width) + css.px(name, 'margin-right', width) + textWidth(css, name, width, n);
            assert.ok(taken <= room / 2, `${w}: ${n} takes ${taken.toFixed(1)} px of a band of ${room} px`);
          }
        }
      });
    }
  });

  await t.test('12. from a 1024 px window on (WebKit\'s classic scroll bar too), the band holds the name, every tab of the vocabulary and the GitHub link on one line, without scrolling: in French and in English, for every name', () => {
    const texts = bandTexts();
    assert.ok(texts.fr.titles.length >= 4, 'the four tabs of the vocabulary, though this page may have fewer');
    for (const [media, room] of [[1024, 1024], [1024, 1007], [1440, 1440], [1440, 1423]]) {
      const width = contentWidth(css, band, media, room);
      for (const [lang, { titles, link: linkText }] of Object.entries(texts)) {
        for (const n of NAMES) {
          const need = rowWidth(css, doc, media, { name: n, titles, link: linkText });
          assert.ok(need <= width, `a ${room} px window, ${lang}, ${n}: the row needs ${need.toFixed(1)} px, the band has ${width} px`);
        }
      }
    }
  });

  await t.test('13. no scroll bar in the band, in any engine, the row still scrolling; the band as high stuck as not, at both widths, and no higher without JavaScript, which has no tabs', () => {
    const hiders = css.rules.filter((r) => r.selectors.some((sel) => {
      const m = sel.match(/^(.*)::-webkit-scrollbar$/);
      return m && matches(row, m[1]);
    }));
    assert.ok(hiders.some((r) => r.declarations.some((d) => d.property === 'display' && d.value === 'none')), 'WebKit and Blink: the scroll box\'s ::-webkit-scrollbar is display: none');
    for (const [w, width] of Object.entries(WIDTHS)) {
      assert.equal(css.value(row, 'scrollbar-width', width), 'none', `${w}: Firefox and WebKit: no scroll bar (scrollbar-width)`);
      assert.ok(['auto', 'scroll'].includes(css.value(row, 'overflow-x', width)), `${w}: the row still scrolls`);
      const [stuckH, freeH, bareH] = ['true', 'false', null].map((stuck) => inState(doc, stuck, (c) => bandHeight({ doc, css: c }, width)));
      near(freeH, stuckH, `${w}: the band's height, not stuck`);
      assert.ok(bareH <= stuckH + 0.01, `${w}: the band's height without JavaScript, ${bareH} px, ${stuckH} with`);
    }
  });

  await t.test('15. nothing moves when the band sticks: the rules of its state set a ground and a shadow, nothing else, whatever they reach', () => {
    const paint = new Set(['background', 'background-color', 'background-image', 'box-shadow']);
    const byState = css.rules.filter((r) => r.selectors.some((sel) => /data-stuck/.test(sel)));
    assert.ok(byState.length, 'rules of the band\'s state are found');
    for (const r of byState) assert.deepEqual(r.declarations.map((d) => d.property).filter((p) => !paint.has(p)), [], r.selectors.join(', '));
  });

  await t.test('17. nothing of the page shows through the stuck band nor beside it, without JavaScript either: its ground is opaque, from one outer edge of the plate to the other, from the band\'s top down to its outer edge, the rule under the tabs included, its clip cutting none of it', () => {
    const sheet = manual.parentElement;
    assert.ok(sheet.classList.contains('z2-plate'), 'the manual lies right in the plate');
    for (const width of [375, 719, 720, 1440]) {
      for (const stuck of ['true', null]) {
        inState(doc, stuck, (c) => {
          const where = `${width} px, stuck: ${stuck}`;
          // The band lies on the plate's content box: its ground crosses the plate's padding.
          for (const el of [manual, band]) for (const side of ['left', 'right']) {
            for (const p of [`margin-${side}`, `border-${side}-width`, `padding-${side}`]) near(c.px(el, p, width), 0, `${where}: ${el.className}'s ${p}`);
          }
          const ground = pseudoDeclared(c, band, 'before', width);
          assert.ok(!/^(none|normal|undefined)$/.test(String(ground.get('content'))) && ground.get('display') !== 'none' && ground.get('visibility') !== 'hidden', `${where}: the ground is drawn`);
          assert.equal(ground.get('position'), 'absolute', `${where}: placed against the band`);
          for (const side of ['left', 'right']) assert.ok(c.length(band, ground.get(side) ?? 'auto', width) <= 0.01 - c.px(sheet, `padding-${side}`, width), `${where}: its ${side}, the plate's outer edge`);
          assert.ok(c.length(band, ground.get('top') ?? 'auto', width) <= 0.01, `${where}: its top, the band's`);
          // An absolute box's bottom is its containing block's padding box's, above the rule.
          assert.ok(c.length(band, ground.get('bottom') ?? 'auto', width) <= 0.01 - c.px(band, 'border-bottom-width', width), `${where}: its bottom, the band's outer edge`);
          const clip = ground.get('clip-path');
          if (clip !== undefined && clip !== 'none') {
            for (const v of splitTop(clip.match(/^inset\((.*)\)$/)[1], ' ')) assert.ok(c.length(band, v, width) <= 0.01, `${where}: the clip cuts nothing of it (${clip})`);
          }
          // The last layer of its background, of opaque colours only.
          const last = splitTop(c.substitute(band, ground.get('background') ?? '', width), ',').pop();
          const colours = last.match(/#[0-9a-f]{3,8}\b|rgba?\([^)]*\)|hsla?\([^)]*\)|\btransparent\b/gi) ?? [];
          assert.ok(colours.length > 0 && colours.every(opaque), `${where}: opaque (${last})`);
          for (const opacity of [ground.get('opacity'), c.value(band, 'opacity', width)]) assert.ok([undefined, '1'].includes(opacity), `${where}: not faded`);
        });
      }
    }
  });
});

for (const slug of WITH) {
  test(`${slug}: its name and its anchors in the band`, async (t) => {
    const page = staticPage(slug);
    const { doc, css } = page;
    const html_ = doc.documentElement;
    const manual = doc.querySelector('[data-manual]');
    const band = manual.querySelector('[data-manual-band]');
    const list = band.querySelector('[role="tablist"]');

    await t.test('2. the product\'s name in the band, as the h1 says it: out of the tab list, before it, no heading', () => {
      const name = band.querySelector('.manual-name');
      assert.equal(name.textContent.trim(), doc.querySelector('h1').textContent.trim());
      assert.ok(!/^H[1-6]$/.test(name.tagName), 'not a heading');
      assert.equal(name.closest('[role="tablist"]'), null, 'out of the tab list');
      assert.ok(name.compareDocumentPosition(list) & 4, 'before the tab list, at its left');
      assert.equal([...doc.querySelectorAll('h1')].filter((h) => !h.closest('[data-manual-text]')).length, 1, 'the page\'s one h1 (a manual\'s own titles aside)');
    });

    await t.test('5. the anchors land 1 rem under the bar and the band, at both widths, with JavaScript and without: the panels, #install, #fab and everything in a panel', () => {
      const targets = [...manual.querySelectorAll('[role="tabpanel"], [role="tabpanel"] [id], [role="tabpanel"] h2, [role="tabpanel"] h3')];
      for (const id of ['install', 'fab']) if (doc.getElementById(id)) assert.ok(targets.includes(doc.getElementById(id)), `#${id} is a target of the manual`);
      for (const [w, width] of Object.entries(WIDTHS)) {
        const barH = barHeight(page, width);
        const bandH = bandHeight(page, width);
        near(css.length(manual, 'var(--manual-band-h)', width), bandH, `${w}: --manual-band-h is the band's height`);
        const padding = css.px(html_, 'scroll-padding-top', width);
        near(padding, barH, `${w}: on a product page the scroll padding is the bar's height (the band's tabs out of it: focusing one never scrolls)`);
        for (const target of targets) {
          const margin = css.px(target, 'scroll-margin-top', width);
          assert.ok(padding + margin >= barH + bandH + ROOT_FONT - 0.01, `${w}: ${target.id ? `#${target.id}` : target.tagName} lands ${padding + margin} px down, 1 rem under the bar and the band (${barH + bandH} px)`);
        }
        inState(doc, null, (c) => {
          const bare = bandHeight({ doc, css: c }, width);
          for (const target of targets) {
            const at = c.px(html_, 'scroll-padding-top', width) + c.px(target, 'scroll-margin-top', width);
            assert.ok(at >= barH + bare + ROOT_FONT - 0.01, `${w}, without JavaScript: ${target.id ? `#${target.id}` : target.tagName} lands ${at} px down, 1 rem under the bar and the band (${barH + bare} px)`);
          }
        });
      }
    });

    await t.test('23. in a window less than 480 px high, the anchors land 1 rem under the bar — a panel, whose padding is its air, right under it —, the place of the band not kept, with JavaScript and without; at 480 px, 1 rem under the band too', () => {
      const targets = [...manual.querySelectorAll('[role="tabpanel"], [role="tabpanel"] [id], [role="tabpanel"] h2, [role="tabpanel"] h3')];
      for (const width of [568, 844]) {
        const barH = barHeight(page, width);
        for (const [height, bandH] of [[479, 0], [480, bandHeight(page, width)]]) {
          for (const mark of ['en', null]) {
            if (mark) html_.setAttribute(MARK, mark);
            else html_.removeAttribute(MARK);
            const c = styled(doc, { height });
            for (const target of targets) {
              const panel = height < 480 && target.matches('[role="tabpanel"]');
              if (panel) assert.ok(c.px(target, 'padding-top', width) >= ROOT_FONT, `#${target.id}: its own air`);
              near(c.px(html_, 'scroll-padding-top', width) + c.px(target, 'scroll-margin-top', width), barH + bandH + (panel ? 0 : ROOT_FONT), `${width} × ${height} px, ${mark ? 'with' : 'without'} JavaScript: ${target.id ? `#${target.id}` : target.tagName}`);
            }
          }
          html_.setAttribute(MARK, 'en');
        }
        // A tab's own anchor, with JavaScript, brings the manual itself: under the bar, the band in it.
        near(styled(doc, { height: 479 }).px(manual, 'scroll-margin-top', width), 0, `${width} px: the manual, right under the bar`);
      }
    });
  });
}

test('7. a product page without a manual: no band, nothing stuck but the bar', { skip: noDist }, () => {
  for (const slug of WITHOUT) {
    const { doc, css } = staticPage(slug);
    assert.equal(doc.querySelector('[data-manual-band], .manual-name, [data-manual-scroll]'), null, `${slug}: no band`);
    // The elements a rule may stick or fix, then those it does.
    const may = css.rules.filter((r) => r.declarations.some((d) => d.property === 'position' && /sticky|fixed/.test(d.value))).flatMap((r) => r.selectors);
    const candidates = [...new Set(may.flatMap((s) => {
      if (s.includes('::')) return [];
      try {
        return [...doc.querySelectorAll(s)];
      } catch {
        return [];
      }
    }))];
    for (const [w, width] of Object.entries(WIDTHS)) {
      const stuck = candidates.filter((e) => ['sticky', 'fixed'].includes(css.value(e, 'position', width)));
      assert.deepEqual(stuck.map((e) => e.className), [doc.querySelector('.site-bar').className], `${slug}, ${w}: only the bar sticks`);
    }
  }
});

/** The declared values of the pseudo-element `pseudo` (`after`) of `el` at `width`: the rules whose selector ends with it — `::after`, or `:after` as the build writes it — cascaded as `styled` does. */
function pseudoDeclared(css, el, pseudo, width) {
  const won = new Map();
  const rank = new Map();
  const ending = new RegExp(`::?${pseudo}$`);
  for (const rule of css.rules) {
    if (!mediaHolds(rule.media, width)) continue;
    const specs = rule.selectors.filter((s) => ending.test(s) && matches(el, s.replace(ending, ''))).map(specificity);
    if (!specs.length) continue;
    const r0 = Math.max(...specs);
    for (const d of rule.declarations) {
      const r = [d.important ? 1 : 0, r0, rule.order];
      const was = rank.get(d.property);
      if (!was || r[0] > was[0] || (r[0] === was[0] && (r[1] > was[1] || (r[1] === was[1] && r[2] >= was[2])))) {
        rank.set(d.property, r);
        won.set(d.property, d.value);
      }
    }
  }
  return won;
}

/** Whether a CSS color is opaque: a hex without alpha (or alpha ff), rgb()/rgba() with no alpha or alpha 1, or a named color. */
function opaque(color) {
  const c = color.trim().toLowerCase();
  let m = c.match(/^#([0-9a-f]+)$/);
  if (m) return [3, 6].includes(m[1].length) || (m[1].length === 4 && m[1][3] === 'f') || (m[1].length === 8 && m[1].slice(6) === 'ff');
  m = c.match(/^rgba?\((.*)\)$/);
  if (m) {
    const parts = m[1].split(/[\s,/]+/).filter(Boolean);
    return parts.length === 3 || (parts.length === 4 && (Number(parts[3]) === 1 || parts[3] === '100%'));
  }
  return /^[a-z]+$/.test(c) && !['transparent', 'currentcolor', 'inherit', 'initial', 'unset'].includes(c);
}

test('16. the stuck bar leaves no row of the page above it: an opaque strip of its ground, over the whole width, from above its top edge down to it — Firefox draws it 1 px low at a fractional scroll (#186)', { skip: !productPages.length && 'no product page in dist/: run the build first' }, () => {
  const page = staticPage(productPages[0]);
  const { doc, css } = page;
  const bar = doc.querySelector('.site-bar');
  for (const [where, width] of Object.entries(WIDTHS)) {
    const strip = pseudoDeclared(css, bar, 'after', width);
    const content = strip.get('content');
    assert.ok(content !== undefined && !/^(none|normal)$/.test(content), `${where}: the bar draws a strip (::after with a content)`);
    assert.equal(css.value(bar, 'position', width), 'sticky', `${where}: the bar, sticky, is the strip's containing block`);
    assert.equal(strip.get('position'), 'absolute', `${where}: the strip is placed against the bar, out of its flow (the bar's height is not touched)`);
    assert.ok(strip.get('display') !== 'none' && (strip.get('opacity') ?? '1') === '1' && strip.get('visibility') !== 'hidden', `${where}: the strip is shown, opaque`);
    // Its horizontal extent: the bar's whole width.
    for (const side of ['left', 'right']) {
      const v = strip.get(side);
      assert.ok(v !== undefined && css.length(bar, v, width) <= 0, `${where}: the strip's ${side} at the bar's edge or past it (${v})`);
    }
    // Its vertical extent, from the bar's top edge (percentages of the bar's height, its padding box: it has no border).
    const H = barHeight(page, width);
    const y = (v) => (v === undefined || v === 'auto' ? undefined : /%$/.test(v.trim()) ? (parseFloat(v) / 100) * H : css.length(bar, v, width));
    const [top, bottom, height] = ['top', 'bottom', 'height'].map((p) => y(strip.get(p)));
    const from = top ?? (bottom !== undefined && height !== undefined ? H - bottom - height : undefined);
    const to = bottom !== undefined ? H - bottom : top !== undefined && height !== undefined ? top + height : undefined;
    assert.ok(from !== undefined && to !== undefined, `${where}: the strip's top and bottom are set`);
    assert.ok(from <= -1, `${where}: the strip reaches at least 1 px above the bar's top edge (its top at ${from} px)`);
    assert.ok(to > -0.01, `${where}: the strip meets the bar's top edge, no gap between them (its bottom at ${to} px)`);
    assert.ok(to < 0.01, `${where}: the strip lies wholly above the bar's box: nothing of the bar is painted over (its bottom at ${to} px)`);
    // Its paint: opaque, the bar's ground.
    const paint = strip.get('background') ?? strip.get('background-color');
    assert.ok(paint, `${where}: the strip is painted`);
    const ground = (raw) => splitTop(css.substitute(bar, raw, width), ',').pop().split(/\s+(?![^(]*\))/).pop();
    const color = ground(paint);
    assert.ok(opaque(color), `${where}: the strip's ground is an opaque color (${color})`);
    assert.equal(color, ground(css.value(bar, 'background', width)), `${where}: the strip's ground is the bar's`);
    // Under the same wash as the bar (its ::before): the strip is no paler than the bar it carries on.
    const plain = (raw) => css.substitute(bar, raw, width).replace(/\s+/g, '');
    const wash = plain(pseudoDeclared(css, bar, 'before', width).get('background'));
    assert.match(wash, /^(rgba\(|#)/, `${where}: the bar's wash is one colour (${wash})`);
    assert.ok(plain(paint).startsWith(`linear-gradient(${wash},${wash})`), `${where}: the strip wears the bar's wash (${paint})`);
  }
});

// --- The script --------------------------------------------------------------------------------------

/** What the browsers may round the sizes of the row by, in px: it goes on past more than that. */
const ROUNDING = 1;
/** What they may round a scroll position by: an element covered by no more is not cut. */
const HAIR = 0.5;

/** The page's tabs completed to the four of the vocabulary: no page of the simulator has them all. */
function fourTabs(doc) {
  const ids = manualContent(ROOT).tabs.map((t) => t.id);
  const list = doc.querySelector('[role="tablist"]');
  const panelOf = (id) => doc.querySelector(`[data-tab-panel="${id}"]`);
  ids.forEach((id, i) => {
    if (panelOf(id)) return;
    const like = panelOf(ids[i - 1]);
    const tab = doc.getElementById(`tab-${ids[i - 1]}`).cloneNode(true);
    const panel = doc.createElement('div');
    for (const [k, v] of Object.entries({ id: `tab-${id}`, 'aria-controls': id, 'aria-selected': 'false', tabindex: '-1', 'data-tab': id })) tab.setAttribute(k, v);
    for (const [k, v] of Object.entries({ id, role: 'tabpanel', 'aria-labelledby': `tab-${id}`, 'data-tab-panel': id, hidden: '' })) panel.setAttribute(k, v);
    doc.getElementById(`tab-${ids[i - 1]}`).after(tab);
    like.after(panel);
  });
  assert.deepEqual([...list.children].map((t) => t.dataset.tab), ids);
}

/**
 * Lays the band's row out for the script, as the page's CSS and texts make it: `to(width, lang)` sets
 * the window's width and the language, `see()` says what a reader sees of it. The row scrolls as a
 * browser's does: no further than its ends, one `scroll` event after a script has moved it, not during.
 */
function layRow(page, slug) {
  const { doc, window, row, tabs } = page;
  const still = staticPage(slug);
  const { css } = still;
  const texts = bandTexts();
  const titleAt = manualContent(ROOT).tabs.map((t) => t.id);
  const link = row.querySelector('[data-repo-link]');
  const items = [...tabs, link];
  const arrows = Object.fromEntries(['left', 'right'].map((s) => [s, doc.querySelector(`[data-manual-arrow="${s}"]`)]));
  let left = 0;
  let geometry;
  let moved = false;
  const end = () => Math.max(0, geometry.content - geometry.room);
  const move = (x) => {
    const was = left;
    left = Math.min(end(), Math.max(0, x));
    moved ||= left !== was;
  };
  const events = () => {
    while (moved) {
      moved = false;
      row.dispatchEvent(new window.Event('scroll'));
    }
  };
  const rect = (el, x) => {
    el.getBoundingClientRect = () => {
      const [a, b] = x();
      return { left: a, right: b, x: a, width: b - a, top: 0, bottom: 40, y: 0, height: 40 };
    };
  };
  Object.defineProperty(row, 'scrollLeft', { configurable: true, get: () => left, set: move });
  Object.defineProperty(row, 'clientWidth', { configurable: true, get: () => Math.round(geometry.room) });
  Object.defineProperty(row, 'scrollWidth', { configurable: true, get: () => Math.round(Math.max(geometry.content, geometry.room)) });
  rect(row, () => [geometry.start, geometry.start + geometry.room]);
  items.forEach((el, i) => rect(el, () => geometry.items[i].map((x) => geometry.start + x - left)));
  rect(arrows.left, () => [geometry.start + geometry.pad, geometry.start + geometry.pad + geometry.arrow]);
  rect(arrows.right, () => [geometry.start + geometry.room - geometry.pad - geometry.arrow, geometry.start + geometry.room - geometry.pad]);
  const to = (width, lang = 'fr') => {
    if (geometry) events();
    const { doc: d } = still;
    const band = d.querySelector('[data-manual-band]');
    const q = (s) => band.querySelector(s);
    const [name, box, list, tab, a] = ['.manual-name', '[data-manual-scroll]', '[role="tablist"]', '[role="tab"]', '[data-repo-link]'].map(q);
    const sum = (el, ...props) => props.reduce((s, p) => s + css.px(el, p, width), 0);
    const nameWidth = sum(name, 'margin-left', 'margin-right') + textWidth(css, name, width, name.textContent.trim());
    const pad = css.px(box, 'padding-left', width);
    const gap = css.length(list, css.value(list, 'column-gap', width), width);
    let x = pad;
    const placed = tabs.map((el) => {
      const from = x;
      const title = texts[lang].titles[titleAt.indexOf(el.dataset.tab)];
      const until = from + sum(tab, 'border-left-width', 'padding-left', 'padding-right', 'border-right-width') + textWidth(css, tab, width, title);
      x = until + gap;
      return [from, until];
    });
    const room = contentWidth(css, band, width) - nameWidth - sum(box, 'margin-left', 'margin-right');
    const linkWidth = sum(a, 'padding-left', 'padding-right') + textWidth(css, a, width, texts[lang].link);
    const linkAt = Math.max(x, room - pad - linkWidth);
    placed.push([linkAt, linkAt + linkWidth]);
    geometry = { start: nameWidth - pad, room, pad, gap, arrow: css.px(d.querySelector('[data-manual-arrow]'), 'width', width), items: placed, content: linkAt + linkWidth + pad };
    move(left);
    events();
    page.resized();
    events();
  };
  const see = () => {
    events();
    const more = (page.band.dataset.more ?? '').split(' ').filter(Boolean);
    const from = more.includes('left') ? arrows.left.getBoundingClientRect().right : geometry.start;
    const until = more.includes('right') ? arrows.right.getBoundingClientRect().left : geometry.start + geometry.room;
    const between = geometry.room - 2 * (geometry.pad + geometry.arrow);
    const shown = items.map((el) => {
      const r = el.getBoundingClientRect();
      const whole = r.left >= from - HAIR && r.right <= until + HAIR;
      // Wider than the room between two arrows: its start, and all the room after it but a gap.
      const start = r.width > between && r.left >= from && r.left < from + geometry.gap + ROUNDING;
      return { whole, ok: whole || start, before: r.left < from - HAIR, after: r.right > until + HAIR };
    });
    return { more, shown, left, end: row.scrollWidth - row.clientWidth };
  };
  const scroll = (x) => {
    events();
    move(x);
    events();
  };
  return { items, arrows, to, see, scroll };
}

test('the band in the browser, the same script on every page', { skip: noDist }, async (t) => {
  await t.test('8. data-stuck: false at load, true once the band is drawn below the top of the shown panel, false again above', () => {
    const page = openPage(PAGE);
    const shownPanel = page.panels.find((p) => !p.hidden);
    assert.equal(page.band.dataset.stuck, 'false', 'at load, at its place');
    at(page.band, { top: 98, bottom: 170 });
    at(shownPanel, { top: -400, bottom: 600 });
    page.window.dispatchEvent(new page.window.Event('scroll'));
    assert.equal(page.band.dataset.stuck, 'true', 'scrolled into the manual: stuck');
    at(page.band, { top: 300, bottom: 372 });
    at(shownPanel, { top: 372, bottom: 1400 });
    page.window.dispatchEvent(new page.window.Event('scroll'));
    assert.equal(page.band.dataset.stuck, 'false', 'back above: at its place');
    noErrors(page);
  });

  await t.test('21. what takes the focus from the keyboard is brought whole beside the arrows, and stays there when the band sticks; pressing an arrow takes no focus', () => {
    const page = openPage(PAGE, '', fourTabs);
    const { window, tabs, band } = page;
    const row = layRow(page, PAGE);
    const link = row.items.at(-1);
    const visible = (el) => {
      const native = el.matches.bind(el);
      el.matches = (sel) => (sel === ':focus-visible' ? page.doc.activeElement === el : native(sel));
    };
    row.items.forEach(visible);
    for (const width of [360, 390, 640, 760]) {
      row.to(width);
      tabs[0].click();
      link.focus();
      assert.ok(row.see().shown[4].whole, `${width} px: the link focused, whole`);
      at(band, { top: 98, bottom: 170 });
      at(page.panels[0], { top: -400, bottom: 600 });
      window.dispatchEvent(new window.Event('scroll'));
      assert.ok(row.see().shown[4].whole, `${width} px: the band stuck, the link still whole`);
      at(page.panels[0], { top: 372, bottom: 600 });
      window.dispatchEvent(new window.Event('scroll'));
      tabs[0].focus();
      for (const i of [1, 2, 3, 0]) {
        page.doc.activeElement.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true }));
        assert.equal(page.doc.activeElement, tabs[i]);
        assert.ok(row.see().shown[i].ok, `${width} px: tab ${i}, by the keyboard`);
      }
    }
    for (const arrow of Object.values(row.arrows)) {
      assert.equal(arrow.dispatchEvent(new window.MouseEvent('mousedown', { bubbles: true, cancelable: true })), false, 'the focus stays where it is');
    }
    noErrors(page);
  });

  await t.test('10. a tab chosen from the stuck band, past its panel\'s top: the panel brought back under the band; at its place, nothing scrolls', () => {
    const page = openPage(PAGE);
    const { band, tabs, panels } = page;
    at(band, { top: 98, bottom: 170 });
    panels.forEach((p) => at(p, { top: -900, bottom: 200 }));
    tabs[1].click();
    assert.deepEqual(page.scrolled, [panels[1]], 'stuck, deep in the manual: the chosen panel brought under the band');
    page.scrolled.length = 0;
    at(band, { top: 300, bottom: 372 });
    panels.forEach((p) => at(p, { top: 372, bottom: 1400 }));
    tabs[0].click();
    assert.deepEqual(page.scrolled, [], 'at its place: the page does not scroll');
    noErrors(page);
  });
});

/** The pages whose names leave the row the most room, and the least. */
const byName = WITH.map((slug) => [slug, staticPage(slug).doc.querySelector('.manual-name').textContent.trim().length]).sort((a, b) => a[1] - b[1]).map(([slug]) => slug);
for (const slug of new Set([byName[0], byName.at(-1)].filter(Boolean))) {
  test(`${slug}: the row beside its name in the browser`, async (t) => {
    await t.test('9. the selected tab is brought into the visible part of the row, beside the arrows, the row only; and kept there when the width or the language changes, until the reader scrolls the row', () => {
      const page = openPage(slug, '', fourTabs);
      const row = layRow(page, slug);
      row.to(1440);
      page.scrolled.length = 0;
      for (let width = 320; width <= 1440; width += 7) {
        for (const lang of ['fr', 'en']) {
          row.to(width, lang);
          for (const i of [3, 0, 2, 1]) {
            page.tabs[i].click();
            assert.ok(row.see().shown[i].ok, `${width} px, ${lang}: tab ${i} chosen, not covered by an arrow`);
          }
        }
      }
      for (const [i, tab] of page.tabs.entries()) {
        tab.click();
        for (const [width, lang] of [[1440, 'fr'], [340, 'fr'], [900, 'en'], [390, 'fr'], [390, 'en'], [700, 'fr'], [375, 'en']]) {
          row.to(width, lang);
          assert.ok(row.see().shown[i].ok, `tab ${i} kept in view at ${width} px, ${lang}`);
        }
      }
      // The reader's own scroll is left alone.
      page.tabs[0].click();
      row.to(700);
      row.scroll(1e4);
      const { left, end } = row.see();
      assert.ok(Math.abs(left - end) <= ROUNDING && end > ROUNDING, 'the reader scrolled to the end');
      row.to(690);
      assert.equal(row.see().left, left, 'a width changes: the row stays where the reader left it');
      assert.deepEqual(page.scrolled, [], 'the page did not scroll');
      noErrors(page);
    });

    await t.test('20. the arrows, from 320 to 1440 px, in French and in English, four tabs: none while the row fits, one at each end past which something is hidden or cut; a click brings the next one whole, or its start when it is wider than the room; every tab and the link is reached, both ways; the size of the row and of all it holds is watched', () => {
      const page = openPage(slug, '', fourTabs);
      const row = layRow(page, slug);
      const seenArrows = new Set();
      for (const el of [page.row, ...row.items]) assert.ok(page.observed.includes(el), `${el.className}: its size is watched`);
      for (const lang of ['fr', 'en']) {
        for (const width of [...Array.from({ length: 161 }, (_, i) => 320 + 7 * i), 364, 418, 719, 720]) {
          row.to(width, lang);
          page.tabs[0].click();
          row.scroll(0);
          const where = `${width} px, ${lang}`;
          // An arrow where the row goes on, and there only (ROUNDING).
          const consistent = (s) => assert.deepEqual(s.more, [s.left > ROUNDING && 'left', s.end - s.left > ROUNDING && 'right'].filter(Boolean), `${where}: the arrows, the row at ${s.left} of ${s.end} px`);
          let s = row.see();
          consistent(s);
          s.more.forEach((m) => seenArrows.add(m));
          if (!s.more.length) assert.ok(s.shown.every((x) => x.whole), `${where}: all fits`);
          for (const [side, past, order] of [['right', 'after', [0, 1, 2, 3, 4]], ['left', 'before', [4, 3, 2, 1, 0]]]) {
            const reached = new Set(order.filter((i) => s.shown[i].ok));
            for (let clicks = 0; s.more.includes(side); clicks++) {
              assert.ok(clicks < 8, `${where}: the ${side} arrow has no end`);
              const next = order.find((i) => s.shown[i][past] && !(s.shown[i].ok && !s.shown[i].whole));
              const was = s.left;
              row.arrows[side].click();
              s = row.see();
              consistent(s);
              assert.ok(side === 'right' ? s.left > was : s.left < was, `${where}: a click on the ${side} arrow moves the row`);
              if (next !== undefined) assert.ok(s.shown[next].ok, `${where}: the ${side} arrow brings item ${next}`);
              order.filter((i) => s.shown[i].ok).forEach((i) => reached.add(i));
            }
            assert.deepEqual([...reached].sort(), [0, 1, 2, 3, 4], `${where}: every tab and the link reached by the ${side} arrow`);
          }
        }
      }
      assert.ok(seenArrows.has('right'), 'widths where the row does not fit were read');
      noErrors(page);
    });
  });
}
