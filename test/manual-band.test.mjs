// The band of the manual's tabs (tickets #180, #182, #184, #189): on a product page with a manual, the
// row of its tabs sticks under the site's bar while the manual is read, shows the product's name —
// whole, on the tabs' line — at the left of the tabs in every state, never wraps (it scrolls sideways,
// the selected tab brought into view, no scroll bar shown), holds on one line from a 1024 px window on,
// keeps its height, its tabs' geometry and their places stuck or not, wears, stuck, a slice of the
// plate across the plate's whole width (its enamel, its wear, the sides of its rim) and its whole
// height, its rule under the tabs included and drawn again over it, clips nothing a
// tab draws outside its box, and the manual's anchors land 1 rem under the bar and the band; a page
// without a manual has nothing stuck but the bar; where the row does not fit, an arrow stands at each
// end past which something is left to see, and never covers the tab chosen; and the bar, stuck, leaves no row of the page
// showing above it, even drawn 1 px low (ticket #186).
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
import { BORDER_WIDTHS, ROOT_FONT, SIDES, barHeight, isLength, matches, mediaHolds, specificity, splitTop, styled } from './support.mjs';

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
const noDist = !WITH.length && 'no dist/ with a manual page: run the build first';

/** The root's mark of a page whose scripts run (zurp-o-matic/lang/page.mjs): without it, the styles show every panel and no tab. */
const MARK = LANG_ATTRIBUTES.root;

/** How an assertion names a state of the band: its `data-stuck`, null without JavaScript. */
const STATE_LABEL = { true: '', false: ', not stuck', null: ', without JavaScript' };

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
//     https://fonts.googleapis.com/css2?family=Special+Elite names). Test 12 holds them against what
//     two browsers measured of #180's row.
//   - The arrow ↗ is in neither face: a fallback face draws it. The browsers measured it about
//     0.48 em (test 12); the sums below count it 1 em.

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
const ARROW_MEASURED = 0.48;
const ARROW_COUNTED = 1;
const FACES = { 'Russo One': RUSSO_ONE, 'Special Elite': SPECIAL_ELITE };

/** The products' names: the catalogue's on GitHub (brief of #182, the site at a8c937a), each 9 letters at most, and those of the pages of dist/. */
const CATALOGUE = ['Basilisk', 'Berserker', 'Cyclops', 'Kaiju', 'Kraken', 'Maelstrom', 'Unicorn', 'Wraith'];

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
  const rowWidth_ = sum(row, ['margin-left', 'margin-right', 'padding-left', 'padding-right']) + tabsWidth + gap(list) * (titles.length - 1) + gap(row) + sum(link, ['padding-left', 'padding-right']) + textWidth(css, link, width, linkText);
  const shown = [name, row].filter((el) => css.value(el, 'display', width) !== 'none').length;
  const bandGap = gap(band) * (shown - 1);
  return { name: nameWidth, gap: bandGap, row: rowWidth_, total: nameWidth + bandGap + rowWidth_ };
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

for (const slug of WITH) {
  test(`${slug}: the band in the built CSS`, async (t) => {
    const page = staticPage(slug);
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

    await t.test('2. the product\'s name: in the band, at the left of the tabs, out of the tab list, no heading; shown in every state of the band — stuck, not stuck, without JavaScript (#189)', () => {
      const name = band.querySelector('.manual-name');
      assert.ok(name, 'a name in the band');
      assert.equal(name.textContent.trim(), doc.querySelector('h1').textContent.trim(), 'the product\'s name, as the h1 says it');
      assert.ok(!/^H[1-6]$/.test(name.tagName), 'not a heading');
      assert.equal(name.closest('[role="tablist"]'), null, 'out of the tab list');
      assert.ok(name.compareDocumentPosition(list) & 4, 'before the tab list, at its left');
      assert.equal([...doc.querySelectorAll('h1')].filter((h) => !h.closest('[data-manual-text]')).length, 1, 'the page\'s one h1 (a manual\'s own titles aside)');
      for (const [w, width] of Object.entries(WIDTHS)) {
        // The name's display with the band's `data-stuck` as the script writes it (null: no script).
        const display = (stuck) => inState(doc, stuck, (c) => c.value(name, 'display', width));
        assert.notEqual(display('false'), 'none', `${w}: not stuck, the name is shown`);
        assert.notEqual(display('true'), 'none', `${w}: stuck, the name is shown`);
        assert.notEqual(display(null), 'none', `${w}: without JavaScript, the name is shown`);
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
      assert.ok(raise > 0, 'the selected tab is raised');
      const shadow = decl(selected, 'box-shadow').map((v) => v.match(/^(-?[\d.]+)px\s+(-?[\d.]+)px/)).filter(Boolean).map((m) => [Number(m[1]), Number(m[2])]);
      assert.ok(shadow.length, 'the selected tab casts a shadow');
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
        assert.ok(pad.right >= Math.max(...shadow.map(([x]) => x)), `${w}: padding-right holds the selected tab's shadow`);
        assert.ok(pad.bottom >= Math.max(tabRing, linkRing, ...shadow.map(([, y]) => y - raise)), `${w}: padding-bottom ${pad.bottom} px holds the rings and the shadow`);
        assert.ok([undefined, 'visible'].includes(css.value(band, 'overflow-x', width)) && [undefined, 'visible'].includes(css.value(band, 'overflow-y', width)), `${w}: the band clips nothing`);
      }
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

    await t.test('19. the arrows: one at each end of the row, for the pointer only — out of the tab list and of the Tab order, hidden from assistive technologies —, as a tab that is not selected, on the tabs\' line and as high, 32 px wide at least, straight; shown at the ends the band names, the row cut at their inner edge; none without it, nor without JavaScript', () => {
      const arrows = [...doc.querySelectorAll('[data-manual-arrow]')];
      assert.deepEqual(arrows.map((a) => a.dataset.manualArrow), ['left', 'right']);
      assert.ok([...list.children].every((x) => x.getAttribute('role') === 'tab'), 'the tab list holds tabs only');
      assert.ok(!band.hasAttribute('data-more'), 'as built, no end is named');
      const tab = tabs.find((x) => x.getAttribute('aria-selected') !== 'true');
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
            near(c.px(a, 'top', width), c.px(row, 'padding-top', width), `${w}: its top, the tabs'`);
            near(c.px(a, 'bottom', width), c.px(row, 'padding-bottom', width), `${w}: its bottom, the tabs'`);
            for (const p of ['background', 'color', 'border-radius', ...SIDES.flatMap((s) => [`border-${s}-width`, `border-${s}-style`, `border-${s}-color`])]) {
              assert.equal(c.resolved(a, p, width), c.resolved(tab, p, width), `${w}: its ${p}, a tab's`);
            }
            for (const p of ['transform', 'rotate', 'box-shadow']) assert.ok([undefined, 'none'].includes(c.value(a, p, width)), `${w}: straight and flat (${p})`);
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

    await t.test('6. the GitHub link stays on the row, at the right of the tabs, out of the tab list, in the Tab order', () => {
      assert.ok(band.contains(link), 'in the band');
      assert.equal(link.closest('[role="tablist"]'), null, 'out of the tab list');
      assert.ok(list.compareDocumentPosition(link) & 4, 'after the tab list, at its right');
      assert.notEqual(link.getAttribute('tabindex'), '-1', 'in the Tab order');
      for (const [w, width] of Object.entries(WIDTHS)) assert.equal(css.value(link, 'margin-left', width), 'auto', `${w}: pushed to the right end while the row fits`);
    });

    await t.test('11. the product\'s name, shown, is whole from a 375 to a 1440 px window, stuck or without JavaScript: it never shrinks, nothing clips or cuts it, and the longest name leaves the tabs half the band at least', () => {
      const name = band.querySelector('.manual-name');
      const names = [...CATALOGUE, name.textContent.trim()];
      for (const stuck of ['true', null]) {
        inState(doc, stuck, (css) => {
          for (const width of [375, 390, 640, 719, 720, 768, 1024, 1440]) {
            const w = `${width} px${stuck ? '' : ', without JavaScript'}`;
            assert.notEqual(css.value(name, 'display', width), 'none', `${w}: shown`);
            assert.equal(css.value(name, 'flex-shrink', width), '0', `${w}: the name never shrinks under its text`);
            assert.equal(css.value(name, 'white-space', width), 'nowrap', `${w}: on one line`);
            for (const p of ['overflow-x', 'overflow-y']) assert.ok([undefined, 'visible'].includes(css.value(name, p, width)), `${w}: ${p}: ${css.value(name, p, width)} — it would clip the name`);
            assert.ok([undefined, 'clip'].includes(css.value(name, 'text-overflow', width)), `${w}: text-overflow: ${css.value(name, 'text-overflow', width)} — it would cut the name`);
            assert.ok([undefined, 'none'].includes(css.value(name, 'max-width', width)), `${w}: max-width: ${css.value(name, 'max-width', width)} — it would cut the name`);
            const room = contentWidth(css, band, width);
            for (const n of names) {
              const taken = css.px(name, 'margin-left', width) + css.px(name, 'margin-right', width) + textWidth(css, name, width, n);
              assert.ok(taken <= room / 2, `${w}: ${n} takes ${taken.toFixed(1)} px of a band of ${room} px`);
            }
          }
        });
      }
    });

    await t.test('12. from a 1024 px window on (WebKit\'s classic scroll bar too), the band holds the name, every tab of the vocabulary and the GitHub link on one line, without scrolling: in French and in English, for every name', () => {
      const texts = bandTexts();
      const names = [...CATALOGUE, doc.querySelector('h1').textContent.trim()];
      assert.ok(texts.fr.titles.length >= 4, 'the four tabs of the vocabulary, though this page may have fewer');
      for (const stuck of ['true', 'false']) {
        inState(doc, stuck, (css) => {
          for (const [media, room] of [[1024, 1024], [1024, 1007], [1440, 1440], [1440, 1423]]) {
            const width = contentWidth(css, band, media, room);
            for (const [lang, { titles, link: linkText }] of Object.entries(texts)) {
              for (const n of names) {
                const need = rowWidth(css, doc, media, { name: n, titles, link: linkText });
                assert.ok(need.total <= width, `a ${room} px window${STATE_LABEL[stuck]}, ${lang}, ${n}: the row needs ${need.total.toFixed(1)} px (the name ${need.name.toFixed(1)}, the band's gap ${need.gap.toFixed(1)}, the rest ${need.row.toFixed(1)}), the band has ${width} px`);
              }
            }
          }
        });
      }
    });

    await t.test('13. no scroll bar in the band, in any engine, the row still scrolling; the band as high stuck as not, at both widths, and no higher without JavaScript, which has no tabs; the name, stuck, centred on the tabs\' line', () => {
      const hiders = css.rules.filter((r) => r.selectors.some((sel) => {
        const m = sel.match(/^(.*)::-webkit-scrollbar$/);
        return m && matches(row, m[1]);
      }));
      assert.ok(hiders.some((r) => r.declarations.some((d) => d.property === 'display' && d.value === 'none')), 'WebKit and Blink: the scroll box\'s ::-webkit-scrollbar is display: none');
      const name = band.querySelector('.manual-name');
      const tab = tabs.find((x) => x.getAttribute('aria-selected') !== 'true') ?? tabs[0];
      for (const [w, width] of Object.entries(WIDTHS)) {
        assert.equal(css.value(row, 'scrollbar-width', width), 'none', `${w}: Firefox and WebKit: no scroll bar (scrollbar-width)`);
        assert.ok(['auto', 'scroll'].includes(css.value(row, 'overflow-x', width)), `${w}: the row still scrolls`);
        const [stuckH, freeH, bareH] = ['true', 'false', null].map((stuck) => inState(doc, stuck, (c) => bandHeight({ doc, css: c }, width)));
        near(freeH, stuckH, `${w}: the band's height, not stuck`);
        assert.ok(bareH <= stuckH + 0.01, `${w}: the band's height without JavaScript, ${bareH} px, ${stuckH} with`);
        inState(doc, 'true', (c) => {
          assert.equal(c.value(band, 'align-items', width), 'flex-end', `${w}: the name and the scroll box stand on the band's rule`);
          assert.equal(c.value(row, 'align-items', width), 'flex-end', `${w}: the tabs stand on the scroll box's bottom`);
          const nameAxis = c.px(name, 'margin-bottom', width) + c.line(name, width) / 2;
          const tabAxis = c.px(row, 'padding-bottom', width) + c.px(tab, 'border-bottom-width', width) + c.px(tab, 'padding-bottom', width) + c.line(tab, width) / 2;
          near(nameAxis, tabAxis, `${w}: the axis of the name's line, above the band's rule`);
        });
      }
    });

    await t.test('15. the tabs, the GitHub link and the gaps have one geometry and one place, stuck and not stuck, from a 375 to a 1440 px window: the band\'s state changes none of it, it paints the ground and the shadow only', () => {
      const name = band.querySelector('.manual-name');
      const lengths = {
        tab: [...SIDES.map((s) => `padding-${s}`), ...SIDES.map((s) => `border-${s}-width`), 'font-size'],
        link: [...SIDES.map((s) => `padding-${s}`), ...SIDES.map((s) => `margin-${s}`).filter((p) => p !== 'margin-left'), ...SIDES.map((s) => `border-${s}-width`), 'font-size'],
        gap: ['column-gap', 'row-gap'],
      };
      const words = {
        tab: ['letter-spacing', 'line-height', 'font-family', 'border-radius', 'text-transform', 'white-space'],
        link: ['letter-spacing', 'line-height', 'font-family', 'margin-left', 'white-space'],
      };
      // What a state draws of the tabs, the link and the gaps at `width`: lengths in px, the rest as written.
      const geometry = (css, width) => {
        const of = (el, what) => [
          ...lengths[what].map((p) => [p, css.px(el, p, width)]),
          ...(words[what] ?? []).map((p) => [p, css.resolved(el, p, width)]),
        ];
        return {
          ...Object.fromEntries(tabs.map((tab) => [`tab ${tab.dataset.tab}`, of(tab, 'tab')])),
          link: of(link, 'link'),
          'scroll box gap': of(row, 'gap'),
          'tab list gap': of(list, 'gap'),
        };
      };
      // Where a state draws the scroll box, each tab and the link at `width`, in px from the band's left
      // edge, the row scrolled to its start: the band's border and padding, the name and its margins
      // where it is shown, the band's gap, then the scroll box (its margin, border and padding), the
      // tab list, the tabs one after the other (their margins, borders, padding and title, the list's
      // gap), and the link, pushed to the scroll box's right end (its margin-left: auto) while the row
      // fits, after the last tab otherwise.
      const titleOf = Object.fromEntries(manualContent(ROOT).tabs.map((x) => [x.id, x.title]));
      const linkText = bandTexts().fr.link;
      const places = (c, width) => {
        const sum = (el, props) => props.reduce((n, p) => n + c.px(el, p, width), 0);
        const gapOf = (el) => c.length(el, c.value(el, 'column-gap', width) ?? '0', width);
        const left = sum(band, ['border-left-width', 'padding-left']);
        let x = left;
        if (c.value(name, 'display', width) !== 'none') x += sum(name, ['margin-left', 'margin-right']) + textWidth(c, name, width, name.textContent.trim()) + gapOf(band);
        const out = { 'scroll box': x + c.px(row, 'margin-left', width) };
        x = out['scroll box'] + sum(row, ['border-left-width', 'padding-left']) + sum(list, ['margin-left', 'border-left-width', 'padding-left']);
        tabs.forEach((tab, i) => {
          x += (i ? gapOf(list) : 0) + c.px(tab, 'margin-left', width);
          assert.ok(titleOf[tab.dataset.tab], `tab ${tab.dataset.tab}: a tab of the vocabulary`);
          out[`tab ${tab.dataset.tab}`] = x;
          x += sum(tab, ['border-left-width', 'padding-left', 'padding-right', 'border-right-width', 'margin-right']) + textWidth(c, tab, width, titleOf[tab.dataset.tab]);
        });
        const afterTabs = x + sum(list, ['padding-right', 'border-right-width', 'margin-right']) + gapOf(row);
        const linkWidth = sum(link, ['border-left-width', 'padding-left', 'padding-right', 'border-right-width']) + textWidth(c, link, width, linkText);
        const rowEnd = left + contentWidth(c, band, width) - sum(row, ['margin-right', 'border-right-width', 'padding-right']) - c.px(link, 'margin-right', width);
        out.link = Math.max(afterTabs, rowEnd - linkWidth);
        return out;
      };
      const states = { 'not stuck': 'false', stuck: 'true' };
      for (const width of [375, 390, 640, 719, 720, 768, 1024, 1440]) {
        const seen = Object.entries(states).map(([what, stuck]) => [what, inState(doc, stuck, (c) => geometry(c, width))]);
        const [first, firstGeometry] = seen[0];
        for (const [what, g] of seen.slice(1)) {
          for (const [el, props] of Object.entries(firstGeometry)) {
            assert.deepEqual(g[el], props, `${width} px: the ${el}, ${what} as ${first}`);
          }
        }
        // And their places (#189): the left edge of the scroll box, of each tab and of the link, from
        // the band's left edge, the same in every state.
        const placed = Object.entries(states).map(([what, stuck]) => [what, inState(doc, stuck, (c) => places(c, width))]);
        for (const [what, p] of placed.slice(1)) assert.deepEqual(p, placed[0][1], `${width} px: the places, ${what} as ${placed[0][0]}`);
        // The name too stays: shown before the band sticks (#189), nothing moves when it shows.
        assert.notEqual(inState(doc, 'false', (c) => c.value(name, 'display', width)), 'none', `${width} px: not stuck, the name is shown`);
      }
      // Nothing conditioned on the band's state reaches the tabs, the link or the rows' gaps.
      const geometric = new Set([...lengths.tab, ...lengths.link, ...lengths.gap, ...words.tab, ...words.link, 'gap', 'padding', 'margin', 'border']);
      const byState = css.rules.filter((r) => r.selectors.some((s) => /data-stuck/.test(s) && [...tabs, link, row, list].some((el) => {
        const free = s.replace(/:not\(\[data-stuck[^\]]*\]\)|\[data-stuck[^\]]*\]/g, '');
        return matches(el, free);
      })));
      for (const r of byState) {
        const touched = r.declarations.filter((d) => geometric.has(d.property)).map((d) => d.property);
        assert.deepEqual(touched, [], `${r.selectors.join(', ')}: a rule of the band's state sets the geometry of the tabs, the link or the gaps`);
      }
      // And the band's state paints, nothing else (#189): a rule conditioned on it, whatever it
      // reaches — the band, its name, its ground (its pseudo-elements) —, sets a ground or a shadow.
      const paint = new Set(['background', 'background-color', 'background-image', 'box-shadow']);
      const anyState = css.rules.filter((r) => r.selectors.some((sel) => /data-stuck/.test(sel)));
      assert.ok(anyState.length, 'rules of the band\'s state are found');
      for (const r of anyState) {
        const other = r.declarations.map((d) => d.property).filter((p) => !paint.has(p));
        assert.deepEqual(other, [], `${r.selectors.join(', ')}: a rule of the band's state sets more than its ground and its shadow`);
      }
    });

    await t.test('17. the name shown in every state; stuck, the band\'s ground is a slice of the plate: from one outer edge of the plate to the other, the rim\'s sides, the enamel and its wear, opaque, its shadow; at its place, none: the plate shows (#189)', () => {
      const sheet = manual.parentElement;
      assert.ok(sheet.classList.contains('sheet') && sheet.classList.contains('z2-plate'), 'the manual lies right in the plate (.sheet.z2-plate)');
      const flat = (v) => (v ?? '').replace(/\s+/g, '');
      const ground = (c, width) => pseudoDeclared(c, band, 'before', width);
      const wear = (c, width) => pseudoDeclared(c, band, 'after', width);
      for (const width of [375, 390, 640, 719, 720, 768, 1024, 1440]) {
        const w = `${width} px`;
        // The plate, as it is: its padding-inline, its rim (the inset rings of its box-shadow: no
        // offset, no blur), its enamel and its wear.
        const pad = width < 720 ? 1.25 * ROOT_FONT : 2.25 * ROOT_FONT;
        for (const side of ['left', 'right']) {
          near(css.px(sheet, `padding-${side}`, width), pad, `${w}: the plate's padding-${side}`);
          near(css.px(sheet, `border-${side}-width`, width), 0, `${w}: the plate has no ${side} border: its padding box is its outer edge`);
        }
        const plateShadow = shadowsOf(css, sheet, css.value(sheet, 'box-shadow', width), width);
        const rings = plateShadow.filter((s) => s.inset && !s.x && !s.y && !s.blur && s.spread > 0);
        assert.deepEqual(rings.map((r) => r.spread), [6, 8], `${w}: the plate's rim, 6 px then 8 px inside its edge`);
        const plateWear = pseudoDeclared(css, sheet, 'before', width);

        for (const [what, stuck] of [['stuck', 'true'], ['without JavaScript', null]]) {
          inState(doc, stuck, (c) => {
            const where = `${w}, ${what}`;
            // Criterion 3 — the width: placed against the band, which lies on the plate's content box
            // (no margin, border or padding of its own sideways, nor the manual's), across the plate's
            // padding-inline exactly, as high as the band with its rule (#191).
            assert.equal(c.value(band, 'position', width), 'sticky', `${where}: the band, sticky, is its ground's containing block`);
            for (const el of [manual, band]) {
              for (const side of ['left', 'right']) {
                for (const p of [`margin-${side}`, `border-${side}-width`, `padding-${side}`]) near(c.px(el, p, width), 0, `${where}: ${el.className}'s ${p}`);
              }
              assert.ok([undefined, 'auto'].includes(c.value(el, 'width', width)), `${where}: ${el.className} as wide as the plate's content box`);
            }
            for (const [layer, d] of [['ground', ground(c, width)], ['wear', wear(c, width)]]) {
              const content = d.get('content');
              assert.ok(content !== undefined && !/^(none|normal)$/.test(content), `${where}: the band draws its ${layer} (a pseudo-element with a content)`);
              assert.equal(d.get('position'), 'absolute', `${where}: the ${layer} placed against the band, out of its flow`);
              for (const side of ['left', 'right']) {
                const v = d.get(side);
                assert.ok(v !== undefined, `${where}: the ${layer}'s ${side} is set`);
                near(c.length(band, v, width), -pad, `${where}: the ${layer}'s ${side} edge at the plate's outer edge, ${pad} px out of the band`);
                assert.ok([undefined, '0', '0px'].includes(d.get(`margin-${side}`)), `${where}: the ${layer} has no ${side} margin`);
              }
              assert.ok([undefined, 'auto'].includes(d.get('width')), `${where}: the ${layer}'s width is its left and right`);
              near(c.length(band, d.get('top') ?? 'auto', width), 0, `${where}: the ${layer}'s top at the band's`);
              near(c.length(band, d.get('bottom') ?? 'auto', width), -c.px(band, 'border-bottom-width', width), `${where}: the ${layer}'s bottom at the band's outer edge, its rule included (#191)`);
              assert.ok(Number(d.get('z-index')) < 0 && Number(c.value(band, 'z-index', width)) > 0, `${where}: the ${layer} under the band's name, tabs and link, in the band's stacking context`);
              assert.ok([undefined, '0', '0px'].includes(d.get('border-radius')), `${where}: the ${layer} has no rounded corner (a slice of the plate's middle)`);
              assert.ok(d.get('display') !== 'none' && d.get('visibility') !== 'hidden', `${where}: the ${layer} is shown`);
            }
            const g = ground(c, width);
            const shadows = shadowsOf(c, band, g.get('box-shadow') ?? 'none', width);
            // What the ground's shadow may reach sideways is clipped at the plate's edges.
            const clip = g.get('clip-path')?.match(/^inset\((.*)\)$/);
            assert.ok(clip, `${where}: the ground is clipped at its own edges (clip-path: inset())`);
            const [, clipRight, clipBottom, clipLeft] = (([t, r = t, b = t, l = r]) => [t, r, b, l])(splitTop(clip[1], ' '));
            near(c.length(band, clipRight, width), 0, `${where}: the clip's right at the ground's edge`);
            near(c.length(band, clipLeft, width), 0, `${where}: the clip's left at the ground's edge`);
            // Criterion 4 — the sides: the plate's rings, each drawn on the left and on the right
            // only (an inset shadow offset sideways, no blur, no spread: nothing at the top or the
            // bottom), the same colours, the same order; nothing else inset. The band's rule stays.
            const inset = shadows.filter((s) => s.inset);
            assert.equal(inset.length, 2 * rings.length, `${where}: the ground's inset shadows are the rim's sides, two per ring`);
            rings.forEach((ring, i) => {
              const pair = inset.slice(2 * i, 2 * i + 2);
              assert.deepEqual(pair.map((s) => s.x).sort((a, b) => a - b), [-ring.spread, ring.spread], `${where}: ring ${i + 1}, ${ring.spread} px on each side`);
              for (const s of pair) {
                assert.equal(s.y + s.blur + s.spread, 0, `${where}: ring ${i + 1} drawn on the sides only (y ${s.y}, blur ${s.blur}, spread ${s.spread})`);
                assert.equal(flat(s.color), flat(ring.color), `${where}: ring ${i + 1} in the plate's colour`);
              }
            });
            for (const side of ['left', 'right', 'top']) near(c.px(band, `border-${side}-width`, width), 0, `${where}: no ${side} border on the band`);
            assert.ok(c.px(band, 'border-bottom-width', width) > 0, `${where}: the band's rule (.z2-tabrow) stays under it`);
            assert.ok([undefined, 'none'].includes(c.value(band, 'box-shadow', width)), `${where}: the band casts no shadow of its own, narrower than the plate`);
            // Criterion 5 — the matter: the plate's enamel and its wear over it, as faint, in the
            // same blend; no flat colour.
            const enamel = c.substitute(band, g.get('background') ?? '', width);
            assert.ok(/url\(/.test(enamel) && /gradient\(/.test(enamel), `${where}: the ground is the stains over a gradient, not a flat colour (${enamel.slice(0, 60)})`);
            assert.equal(flat(enamel), flat(c.substitute(sheet, c.value(sheet, 'background', width), width)), `${where}: the ground is the plate's enamel`);
            assert.equal(g.get('background-size'), c.value(sheet, 'background-size', width), `${where}: the enamel's size, the plate's`);
            const o = wear(c, width);
            assert.equal(flat(c.substitute(band, o.get('background') ?? '', width)), flat(css.substitute(sheet, plateWear.get('background'), width)), `${where}: the wear is the plate's scratches and grain`);
            assert.equal(o.get('opacity'), plateWear.get('opacity'), `${where}: the wear as faint as on the plate`);
            assert.equal(o.get('mix-blend-mode'), plateWear.get('mix-blend-mode'), `${where}: the wear blended as on the plate`);
            // Criterion 6 — opaque: the enamel's last layer is a gradient of opaque colours, the
            // ground itself not faded; and, stuck, the band's shadow down onto the page.
            const colours = enamel.slice(enamel.lastIndexOf('gradient(')).match(/#[0-9a-f]{3,8}\b|rgba?\([^)]*\)|hsla?\([^)]*\)|\btransparent\b/gi) ?? [];
            assert.ok(colours.length >= 2 && colours.every(opaque), `${where}: the enamel's ground is opaque (${colours.join(' ')})`);
            assert.ok([undefined, '1'].includes(g.get('opacity')) && [undefined, '1'].includes(c.value(band, 'opacity', width)), `${where}: the ground is not faded`);
            const drop = shadows.filter((s) => !s.inset);
            if (stuck === 'true') {
              assert.deepEqual(drop.map((s) => [s.x, s.y, s.blur, s.spread]), [[0, 10, 10, -8]], `${where}: the band's shadow, 0 10px 10px -8px`);
              assert.ok(c.length(band, clipBottom, width) <= -(10 + 10 - 8), `${where}: the clip leaves the shadow its depth under the band`);
            } else assert.deepEqual(drop, [], `${where}: no shadow while the band is not known to be stuck`);
          });
        }

        // Criterion 7 — at its place: no ground, the plate shows.
        inState(doc, 'false', (c) => {
          const where = `${w}, not stuck`;
          for (const [layer, d] of [['ground', ground(c, width)], ['wear', wear(c, width)]]) {
            const bg = d.get('background');
            assert.ok(paintsNothing(bg && c.substitute(band, bg, width)), `${where}: the ${layer} paints nothing (${bg})`);
            assert.ok([undefined, 'none'].includes(d.get('box-shadow')), `${where}: the ${layer} casts nothing`);
          }
        });
        // In every state, the band itself has no ground: the plate's, or its slice, shows; and its
        // name is shown (criterion 1).
        const name = band.querySelector('.manual-name');
        for (const stuck of ['true', 'false', null]) {
          inState(doc, stuck, (c) => {
            assert.notEqual(c.value(name, 'display', width), 'none', `${w}${STATE_LABEL[stuck]}: the name is shown`);
            for (const p of ['background', 'background-color', 'background-image']) assert.ok(paintsNothing(c.resolved(band, p, width)), `${w}${STATE_LABEL[stuck]}: the band's own ${p} (${c.value(band, p, width)})`);
          });
        }
      }
    });

    await t.test('18. the band\'s rule stays under the tabs and its ground covers it too (#191): stuck, the ground goes down to the band\'s outer edge across the plate\'s margins, nothing of the page beside the rule; the rule, as it was, drawn again over the ground, across the band only', () => {
      const sheet = manual.parentElement;
      const name = band.querySelector('.manual-name');
      const flat = (v) => (v ?? '').replace(/\s+/g, '').toLowerCase();
      for (const width of [375, 390, 640, 719, 720, 768, 1024, 1440]) {
        for (const stuck of ['true', null, 'false']) {
          inState(doc, stuck, (c) => {
            const where = `${width} px${STATE_LABEL[stuck]}`;
            // The rule, as #189 left it: the row's border-bottom (.z2-tabrow), 4 px of solid soot.
            const rule = c.px(band, 'border-bottom-width', width);
            near(rule, 4, `${where}: the band's rule is 4 px high`);
            assert.equal(c.value(band, 'border-bottom-style', width), 'solid', `${where}: the band's rule is solid`);
            const soot = c.resolved(band, 'border-bottom-color', width);
            assert.equal(flat(soot), flat(c.substitute(band, 'var(--z2-soot-deep)', width)), `${where}: the band's rule is the soot (--z2-soot-deep)`);
            assert.ok(opaque(soot), `${where}: the rule's colour is opaque (${soot})`);
            // Its width is the band's: the band lies on the plate's content box, no padding or border
            // sideways, so that its rule stays out of the plate's margins.
            for (const side of ['left', 'right']) {
              for (const p of [`padding-${side}`, `border-${side}-width`, `margin-${side}`]) near(c.px(band, p, width), 0, `${where}: the band's ${p}`);
            }
            const pad = c.px(sheet, 'padding-left', width);
            assert.ok(pad > 0, `${where}: the plate has margins beside the band (${pad} px)`);

            // Criterion 1 — the ground, wherever it is drawn: from the band's top down to its outer
            // edge (the rule's rows included: an absolute box's bottom is its containing block's
            // padding box's, above the rule), across both margins of the plate, its clip cutting none
            // of it.
            const ground = pseudoDeclared(c, band, 'before', width);
            const wear = pseudoDeclared(c, band, 'after', width);
            if (stuck !== 'false') {
              for (const [layer, d] of [['ground', ground], ['wear', wear]]) {
                assert.ok(!paintsNothing(d.get('background') && c.substitute(band, d.get('background'), width)), `${where}: the ${layer} is painted`);
                assert.ok(c.length(band, d.get('top') ?? 'auto', width) <= 0.01, `${where}: the ${layer} reaches the band's top`);
                near(c.length(band, d.get('bottom') ?? 'auto', width), -rule, `${where}: the ${layer} reaches the band's outer edge, down the rule's ${rule} px below its padding box`);
                for (const side of ['left', 'right']) near(c.length(band, d.get(side) ?? 'auto', width), -pad, `${where}: the ${layer}'s ${side}, the plate's outer edge`);
                assert.ok(Number(d.get('z-index')) < 0, `${where}: the ${layer} under the band's content, in its stacking context`);
              }
              const clip = ground.get('clip-path')?.match(/^inset\((.*)\)$/);
              assert.ok(clip, `${where}: the ground's clip is an inset()`);
              const [clipTop, clipRight, clipBottom, clipLeft] = (([t, r = t, b = t, l = r]) => [t, r, b, l])(splitTop(clip[1], ' '));
              for (const [side, v] of [['top', clipTop], ['right', clipRight], ['bottom', clipBottom], ['left', clipLeft]]) {
                assert.ok(c.length(band, v, width) <= 0.01, `${where}: the clip's ${side} cuts nothing of the ground (${v})`);
              }
            }

            // Criterion 2 — the rule over the ground: the band's border is painted before the ground
            // (the stacking context's own border first, then its children of a negative z-index), so
            // the rule is drawn again above it — the name's ::after, a box of the rule's colour, placed
            // against the band right on its border, across the band only, painted after the ground.
            // In every state: at its place, it lies on the border, the same.
            const over = pseudoDeclared(c, name, 'after', width);
            const content = over.get('content');
            assert.ok(content !== undefined && !/^(none|normal)$/.test(content), `${where}: the rule is drawn again (the name's ::after has a content)`);
            assert.ok(over.get('display') !== 'none' && over.get('visibility') !== 'hidden', `${where}: the rule drawn again is shown`);
            assert.equal(over.get('position'), 'absolute', `${where}: the rule drawn again is out of the band's flow`);
            assert.ok([undefined, 'static'].includes(c.value(name, 'position', width)), `${where}: the name is not positioned: the band is the rule's containing block`);
            assert.equal(c.value(band, 'position', width), 'sticky', `${where}: the band, sticky, is positioned`);
            for (const side of ['left', 'right']) near(c.length(name, over.get(side) ?? 'auto', width), 0, `${where}: the rule's ${side} at the band's edge, not in the plate's margin`);
            assert.ok([undefined, 'auto'].includes(over.get('width')), `${where}: the rule's width is its left and right`);
            near(c.length(name, over.get('bottom') ?? 'auto', width), -rule, `${where}: the rule's bottom at the band's outer edge`);
            near(c.length(name, over.get('height') ?? 'auto', width), rule, `${where}: the rule drawn again as high as the rule`);
            for (const p of ['padding-top', 'padding-bottom', 'border-top-width', 'border-bottom-width', 'margin-top', 'margin-bottom']) {
              assert.ok([undefined, '0', '0px'].includes(over.get(p)), `${where}: the rule drawn again has no ${p}`);
            }
            const paint = c.substitute(name, over.get('background') ?? over.get('background-color') ?? '', width);
            assert.equal(flat(paint), flat(soot), `${where}: the rule drawn again in the rule's colour, flat`);
            assert.ok([undefined, '1'].includes(over.get('opacity')) && [undefined, 'normal'].includes(over.get('mix-blend-mode')), `${where}: the rule drawn again is neither faded nor blended`);
            const z = over.get('z-index');
            assert.ok(z === undefined || z === 'auto' || Number(z) >= 0, `${where}: the rule drawn again is painted after the ground (z-index ${z})`);
          });
        }
      }
    });
  });
}

test('14. the widths read here are the browsers\': the band\'s width from the CSS, and the faces\' advances on #180\'s row, as macbenth measured them on the site (2026-12-08)', { skip: noDist }, () => {
  // ready-room/macbenth-captures-180/macbenth-<engine>-mesures.jsonl: `bande` (its left and right),
  // and the scroll box's scrollWidth = its clientWidth (the band's width, + 16 px of its negative
  // margins) + `onglets_scrollMax`, the band not stuck. Chrome headless draws no scroll bar; WebKit
  // drew classic ones (the window 17 px narrower).
  const { doc, css } = staticPage(WITH[0]);
  const band = doc.querySelector('[data-manual-band]');
  const measured = {
    chrome: { 1440: [828, 0], 1024: [828, 0], 768: [648, 85], 390: [318, 327] },
    webkit: { 1440: [828, 0], 1024: [828, 0], 768: [631, 102], 390: [301, 344] },
  };
  for (const [engine, byWidth] of Object.entries(measured)) {
    for (const [width, [bandWidth]] of Object.entries(byWidth)) {
      near(contentWidth(css, band, Number(width), Number(width) - (engine === 'webkit' ? 17 : 0)), bandWidth, `${engine}, ${width} px: the band's width`);
    }
  }
  // #180's row on the site, Basilisk in French, four tabs; its CSS then: the tabs 1.05rem (0.95rem
  // under 720 px), letter-spacing 0.08em, a 2px border, padding-inline 1.2rem (0.9rem); the link, the
  // same size, letter-spacing 0.04em, padding-inline 0.1rem; the gaps 0.6rem; the scroll box's
  // padding-inline 8px.
  const run = (text, size, spacing) => [...text].reduce((sum, c) => sum + (c === ARROW ? ARROW_MEASURED : SPECIAL_ELITE(c)) * size + spacing * size, 0);
  const row180 = (size, pad) =>
    16 + ['La bête', 'Assemblage', 'Installation', 'Utilisation'].reduce((sum, title) => sum + run(title.toLocaleUpperCase('fr'), size, 0.08) + 2 * pad + 4, 0) + 4 * 9.6 + run(`GitHub ${ARROW}`, size, 0.04) + 3.2;
  for (const [engine, byWidth] of Object.entries(measured)) {
    for (const [width, size, pad] of [[768, 16.8, 19.2], [390, 15.2, 14.4]]) {
      const [bandWidth, scrollMax] = byWidth[width];
      const scrollWidth = bandWidth + 16 + scrollMax;
      assert.ok(Math.abs(row180(size, pad) - scrollWidth) <= 1, `${engine}, ${width} px: #180's row, ${row180(size, pad).toFixed(1)} px by the advances, ${scrollWidth} px measured`);
    }
  }
});

test('7. a product page without a manual: nothing stuck but the bar; the row of its GitHub link is no band', { skip: noDist }, () => {
  for (const slug of WITHOUT) {
    const { doc, css } = staticPage(slug);
    const row = doc.querySelector('[data-repo-link]').closest('.z2-tabrow');
    assert.ok(row, `${slug}: the link's row`);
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
      assert.equal(css.value(row, 'flex-wrap', width), 'wrap', `${slug}, ${w}: the row as it was`);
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

/** The layers of a box-shadow, its var() replaced: inset or not, its offsets, blur and spread in px, its colour. */
function shadowsOf(css, el, raw, width) {
  if (!raw || raw === 'none') return [];
  return splitTop(css.substitute(el, raw, width), ',').map((layer) => {
    const parts = splitTop(layer, ' ');
    const lengths = parts.filter((t) => t !== 'inset' && isLength(t)).map((t) => css.length(el, t, width));
    const [x = 0, y = 0, blur = 0, spread = 0] = lengths;
    return { inset: parts.includes('inset'), x, y, blur, spread, color: parts.filter((t) => t !== 'inset' && !isLength(t)).join(' ') };
  });
}

/** Whether a background (or one of its longhands) paints nothing: no image, no gradient, no colour but a transparent one — `none`, or `0 0` as the build writes `background: none`. */
function paintsNothing(value) {
  if (value === undefined) return true;
  const v = value.trim().toLowerCase();
  if (/url\(|gradient\(|image\(|element\(|var\(/.test(v)) return false;
  const KEYWORDS = new Set(['none', 'repeat', 'no-repeat', 'repeat-x', 'repeat-y', 'space', 'round', 'scroll', 'fixed', 'local', 'border-box', 'padding-box', 'content-box', 'top', 'bottom', 'left', 'right', 'center', 'auto', 'cover', 'contain', 'initial', '/']);
  const colours = splitTop(v, ',').flatMap((layer) => splitTop(layer, ' ')).filter((t) => !KEYWORDS.has(t) && !isLength(t) && !/^-?[\d.]+%$/.test(t));
  return colours.every((c) => c === 'transparent' || /^#(0{3}0|0{6}00)$/.test(c) || /^(rgba|hsla)\(.*[,\s/]\s*0(\.0*)?%?\s*\)$/.test(c));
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
  for (const slug of productPages) {
    const page = staticPage(slug);
    const { doc, css } = page;
    const bar = doc.querySelector('.site-bar');
    for (const [w, width] of Object.entries(WIDTHS)) {
      const where = `${slug}, ${w}`;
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

for (const slug of WITH) {
  test(`${slug}: the band in the browser`, async (t) => {
    await t.test('8. data-stuck: false at load, true once the band is drawn below the top of the shown panel, false again above', () => {
      const page = openPage(slug);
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

    await t.test('21. what takes the focus from the keyboard is brought whole beside the arrows, and stays there when the band sticks; pressing an arrow takes no focus', () => {
      const page = openPage(slug, '', fourTabs);
      const { window, tabs, band } = page;
      const row = layRow(page, slug);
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
      const page = openPage(slug);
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
}
