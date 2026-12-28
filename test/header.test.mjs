// The sizes the three sites of the house agreed on, so that nothing jumps from one to the other: the
// plate and the height of the home page's big header, the height of the compact bar, the size and the
// place of the button of the languages in both, at every width from 320 to 1440 px. They are written
// here as agreed, in CSS px. And what those sizes leave to this site: what the compact bar holds — the
// plate at the left, the subtitle in the middle of what the plate and the button leave, all three on one
// axis, the braid that closes it —, its grid against that braid, no line under the big header, the plate
// cut along its own edge in the photo, and the colours of the button, none of them red.
//
// Run after a build (`## Test` of CLAUDE.md builds first, on the simulator): it reads dist/. Nothing
// here lays a page out: the boxes are recomputed from the rules of the built pages
// (test/support.mjs). From 720 px on the subtitle holds on one line in both headers, as wide as the
// advances of its font say (ADVANCES). What the rules cannot say is that on phones the subtitle of the
// big header takes two lines, and the line in chalk under it two at most, as Chromium draws them.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { JSDOM } from 'jsdom';
import sharp from 'sharp';

import { readConfig } from '../zurp-o-matic/config.mjs';
import { siteTexts } from '../src/lib/languages.mjs';
import { barHeight, matches, mediaHolds, specificity, splitTop, styled } from './support.mjs';

const ROOT = join(import.meta.dirname, '..');
const DIST = readConfig(ROOT).files.dist;
const skip = !existsSync(join(DIST, 'index.html')) && 'no dist/: run the build first';

const DESKTOP = [720, 721, 737, 738, 739, 768, 1024, 1140, 1180, 1181, 1280, 1440];
const PHONE = [320, 347, 348, 359, 360, 375, 389, 390, 430, 500, 640, 700, 719];
const WIDTHS = [...PHONE, ...DESKTOP];
/** The width a classic scroll bar takes from the page: the media queries and `vw` still count it. */
const SCROLL_BAR = 17;

/** The subtitle, by language. */
const MOTTO = Object.fromEntries(Object.entries(siteTexts(ROOT)).map(([lang, t]) => [lang, t.site.header.subtitle]));
/**
 * The advances of the subtitle's characters in its font, Archivo 800 at 125 % of width, in thousandths
 * of an em: the hmtx table of the file https://fonts.googleapis.com/css2?family=Archivo:wdth,wght@125,800
 * names (v25). Kerning, which only tightens the line, is left out.
 */
const ADVANCES = {
  A: 933, B: 914, C: 942, E: 863, G: 1012, H: 989, I: 373, N: 988, P: 861, Q: 1013, R: 932, S: 867, T: 848, U: 968, Y: 918,
  ' ': 304, '’': 305, ',': 349, '.': 349,
};

/** A page of dist/ as a browser with JavaScript shows it (the mechanism of languages marks the root), or without. */
function open(file, { js = true } = {}) {
  const doc = new JSDOM(readFileSync(join(DIST, file), 'utf8')).window.document;
  if (js) doc.documentElement.setAttribute('data-lang-shown', 'en');
  return { doc, css: styled(doc) };
}
const pages = skip ? [] : ['index.html', ...readdirSync(DIST, { withFileTypes: true }).filter((e) => e.isDirectory() && existsSync(join(DIST, e.name, 'index.html'))).map((e) => `${e.name}/index.html`)];

const near = (a, b, what, by = 0.01) => assert.ok(Math.abs(a - b) <= by, `${what}: ${a} px, expected ${b} px${by > 0.01 ? ` (± ${by})` : ''}`);

/**
 * The boxes of a header (`.site-head-full` or `.site-bar`) in a window `width` px wide, `room` px of
 * them for the page: the plate, the button and its keys, from the header's top left corner; its height,
 * the line in chalk of the big header on `lines` lines. From 720 px on, the subtitle in each language;
 * of the bar, its braid too.
 */
function boxes({ doc, css }, root, width, { room = width, lines = 1 } = {}) {
  const head = doc.querySelector(root);
  const [inner, home, plate, subtitle, group] = ['.site-head-inner', '.site-head-home', '.site-head-plate', '.site-head-subtitle', '.lang-switch'].map((s) => head.querySelector(s));
  const len = (el, p, of) => {
    const v = css.value(el, p, width);
    return v === undefined || v === 'auto' ? null : css.length(el, v, width, of);
  };
  const px = (el, p) => css.px(el, p, width);

  // The plate: in the container, as its margins say, centred between two `auto`.
  const outer = Math.min(room, len(inner, 'max-width'));
  // A percentage of the container's padding is of the width of the header, the page's.
  const content = outer - px(inner, 'padding-left') - len(inner, 'padding-right', room);
  const start = (room - outer) / 2 + px(inner, 'padding-left');
  const w = len(home, 'width', content);
  const [ml, mr] = ['margin-left', 'margin-right'].map((p) => len(home, p, content));
  const left = start + (ml ?? (mr === null ? (content - w) / 2 : content - w - mr));
  const [rw, rh = 1] = css.value(plate, 'aspect-ratio', width).split('/').map(Number);
  const h = (w * rh) / rw;
  const bar = root === '.site-bar';
  /** The subtitle in one language on one line, centred between `from` and `to`, its middle at `axis`. */
  const mottoOf = (text, from, to, axis) => {
    for (const p of ['margin-left', 'margin-right']) assert.ok([null, 0].includes(len(subtitle, p)), `the subtitle's ${p}`);
    assert.equal(px(subtitle, 'padding-right'), 0);
    assert.equal(css.value(subtitle, 'text-align', width), 'center');
    assert.equal(css.value(subtitle, 'white-space', width), 'nowrap', `${root}, ${width} px: on one line`);
    // One size for every language: the subtitle's, that no version of it sets again.
    for (const el of subtitle.querySelectorAll('*')) for (const p of ['font-size', 'letter-spacing', 'font', 'zoom']) assert.equal(css.declared(el, width).get(p), undefined, `the subtitle in ${el.lang}: its own ${p}`);
    const size = px(subtitle, 'font-size');
    // Their em is the subtitle's own size.
    const [tracking, before] = ['letter-spacing', 'padding-left'].map((p) => css.length(subtitle, css.resolved(subtitle, p, width).replace(/([\d.]+)em\b/g, (_, n) => `${n * size}px`), width));
    assert.equal(before, tracking, 'the last letter\'s spacing balanced on the left');
    assert.equal(css.value(subtitle, 'text-transform', width), 'uppercase');
    const wide = before + [...text.toLocaleUpperCase('fr')].reduce((sum, c) => {
      assert.ok(c in ADVANCES, `« ${c} »: its advance is known`);
      return sum + (ADVANCES[c] / 1000) * size + tracking;
    }, 0);
    assert.ok(wide <= to - from, `${root}, ${width} px, ${room} for the page: « ${text} », ${wide.toFixed(1)} px wide, holds in the ${(to - from).toFixed(1)} px it has`);
    const x = (from + to - wide) / 2;
    const high = css.line(subtitle, width);
    return { left: x, right: x + wide, top: axis - high / 2, bottom: axis + high / 2, size, tracking };
  };
  const mottosOf = (...where) => Object.fromEntries(Object.entries(MOTTO).map(([lang, text]) => [lang, mottoOf(text, ...where)]));
  // Side by side, both are in the middle of what the paddings leave; else the plate is under the padding.
  const row = css.value(inner, 'display', width) === 'grid';
  assert.equal(row, bar && width >= 720, `${root}, ${width} px: side by side`);
  if (row) assert.equal(css.value(inner, 'align-items', width), 'center');
  const barH = bar ? barHeight({ doc, css }, width) : null;
  const axis = row ? (px(head, 'padding-top') + barH - px(head, 'padding-bottom')) / 2 : null;
  const top = row ? axis - h / 2 : px(head, 'padding-top');
  const plateBox = { left, right: left + w, top, bottom: top + h, width: w, height: h };
  const more = {};
  if (bar) {
    const el = head.querySelector('.site-bar-braid');
    const [l, r, b, high] = ['left', 'right', 'bottom', 'height'].map((p) => len(el, p));
    more.braid = { left: l, right: room - r, top: barH - b - high, bottom: barH - b, height: high };
  }
  if (row) {
    // The plate's column is as wide as the plate; the subtitle's takes the rest, up to the padding.
    assert.match(css.value(inner, 'grid-template-columns', width), /^auto 1fr$/);
    for (const p of ['column-gap', 'justify-content', 'justify-items']) assert.equal(css.value(inner, p, width), undefined, p);
    more.mottos = mottosOf(start + w, start + content, axis);
  }
  let height = barH;
  if (!bar) {
    // One under the other: the plate, the subtitle, the line in chalk.
    const chalk = inner.querySelector('.chalk-line');
    const under = plateBox.bottom + px(subtitle, 'margin-top');
    const line = css.line(subtitle, width);
    if (width >= 720) {
      assert.equal(css.value(subtitle, 'width', width), undefined, 'the subtitle as wide as the content');
      more.mottos = mottosOf(start, start + content, under + line / 2);
    }
    const gap = Math.max(px(subtitle, 'margin-bottom'), px(chalk, 'margin-top'));
    height = under + (width >= 720 ? 1 : 2) * line + gap + lines * css.line(chalk, width) + px(chalk, 'margin-bottom') + px(head, 'padding-bottom');
  }

  // The button: positioned on the header; its keys in a row (flex) or one under the other (grid), as written.
  assert.ok(['relative', 'sticky', 'fixed'].includes(css.value(head, 'position', width)) && css.value(group, 'position', width) === 'absolute', `${root}: the button is positioned on it`);
  const display = css.value(group, 'display', width);
  if (display === 'none') return { plate: plateBox, height, display, ...more };
  assert.ok(['flex', 'grid'].includes(display), display);
  const keys = [...group.children].map((el) => ({ lang: el.lang, width: len(el, 'width'), height: len(el, 'height') }));
  // A key without a size of its own is as wide as its text: nothing here could say where the button ends.
  for (const key of keys) assert.ok(key.width > 0 && key.height > 0, `${root}, ${width} px: the ${key.lang} key has a width and a height`);
  const [cols, rows] = display === 'flex' ? [keys.length, 1] : [1, keys.length];
  const gap = len(group, 'column-gap');
  assert.equal(len(group, 'row-gap'), gap);
  const size = { width: cols * keys[0].width + (cols - 1) * gap, height: rows * keys[0].height + (rows - 1) * gap };
  const r = len(group, 'right', room);
  const x = r === null ? len(group, 'left', room) : room - r - size.width;
  const transform = css.value(group, 'transform', width) ?? 'none';
  assert.match(transform, /^(none|translateY\(-50%\))$/);
  const y = len(group, 'top', height) - (transform === 'none' ? 0 : size.height / 2);
  return { plate: plateBox, height, display, ...more, gap, keys, button: { left: x, right: x + size.width, top: y, bottom: y + size.height, ...size } };
}
/** Whether two boxes touch. */
const touch = (a, b) => a.left <= b.right && b.left <= a.right && a.top <= b.bottom && b.top <= a.bottom;
const middle = (b) => (b.top + b.bottom) / 2;

test('1. the big header from 720 px on: a plate of 450 × 150 px, 48 px from the top; under it, on one line in each language, a classic scroll bar in the window or not, the subtitle, 22 px, 0.12em between its letters, in its font and its cream; then the line in chalk; 275 px high', { skip }, () => {
  const page = open('index.html');
  const subtitle = page.doc.querySelector('.site-head-full .site-head-subtitle');
  for (const width of DESKTOP) {
    const { plate, height, mottos } = boxes(page, '.site-head-full', width);
    for (const room of [width, width - SCROLL_BAR]) {
      const { plate: over, mottos: each } = boxes(page, '.site-head-full', width, { room });
      for (const [lang, m] of Object.entries(each)) near((m.left + m.right) / 2, (over.left + over.right) / 2, `${width} px, ${room} for the page, ${lang}: the subtitle centred under the plate`);
    }
    assert.deepEqual(Object.keys(mottos).sort(), ['en', 'fr']);
    for (const m of Object.values(mottos)) {
      assert.equal(m.size, 22, `${width} px: the subtitle's size`);
      near(m.tracking, 0.12 * 22, `${width} px: between its letters`);
      assert.ok(m.top > plate.bottom, `${width} px: under the plate`);
    }
    for (const [p, v] of [['font-family', 'var(--z2-font-body)'], ['font-weight', '800'], ['font-stretch', '125%'], ['color', 'var(--z2-cream)']]) assert.equal(page.css.value(subtitle, p, width), v, `${width} px: ${p}`);
    near(plate.width, 450, `${width} px: the plate's width`);
    near(plate.height, 150, `${width} px: the plate's height`);
    near(plate.left, (width - 450) / 2, `${width} px: the plate centred`);
    near(plate.top, 48, `${width} px: the plate from the top`);
    near(height, 275, `${width} px: the header`, 1);
  }
});

test('2. the button of the languages, on every page, in both headers, at every width: two keys of 44 × 32 px, 6 px apart, EN then FR, their text in the middle', { skip }, () => {
  assert.ok(pages.length > 5);
  for (const file of pages) {
    const page = open(file);
    for (const root of file === 'index.html' ? ['.site-head-full', '.site-bar'] : ['.site-bar']) {
      for (const width of WIDTHS) {
        const where = `${file}, ${root}, ${width} px`;
        const { keys, gap } = boxes(page, root, width);
        assert.deepEqual(keys, [{ lang: 'en', width: 44, height: 32 }, { lang: 'fr', width: 44, height: 32 }], where);
        assert.equal(gap, 6, where);
        for (const key of page.doc.querySelectorAll(`${root} .lang-option`)) {
          assert.equal(page.css.value(key, 'box-sizing', width), 'border-box', `${where}: its border in its size`);
          // A native button centres its text, unless a rule says otherwise.
          for (const p of ['text-align', 'display', 'align-items', 'justify-content']) assert.equal(page.css.declared(key, width).get(p), undefined, `${where}: ${p}`);
        }
      }
    }
  }
});

test('3. the place of the button from 720 px on: its right edge on that of a centred column of 1140 px, 20 px at least from the window\'s, the same in both headers; its top 30 px from the window\'s, in the big header and in the bar of every page', { skip }, () => {
  const page = open('index.html');
  for (const width of DESKTOP) {
    const right = Math.max(20, (width - 1140) / 2);
    const [full, bar] = ['.site-head-full', '.site-bar'].map((root) => boxes(page, root, width));
    for (const [name, b] of Object.entries({ full, bar })) {
      assert.equal(b.display, 'flex', `${name}, ${width} px: side by side`);
      near(width - b.button.right, right, `${name}, ${width} px: from the right edge`);
    }
    near(full.button.top, 30, `${width} px: from the top of the big header`);
  }
  // The big header starts the page, the bar is stuck or fixed at the window's top: a header's top is the window's.
  for (const file of pages) {
    const each = open(file);
    const bar = each.doc.querySelector('.site-bar');
    for (const width of DESKTOP) {
      assert.equal(each.css.px(bar, 'top', width), 0, `${file}, ${width} px: the bar at the window's top`);
      near(boxes(each, '.site-bar', width).button.top, 30, `${file}, ${width} px: from the top of the bar`);
    }
  }
  for (const [width, right] of [[1280, 70], [1440, 150]]) near(width - boxes(page, '.site-bar', width).button.right, right, `${width} px`);
});

test('4. the button never touches the plate, in either header, at any width from 320 to 1440 px, with a classic scroll bar or without; both stay in the window', { skip }, () => {
  const page = open('index.html');
  for (const root of ['.site-head-full', '.site-bar']) {
    // Every width where they come close, then those above.
    for (const width of [...Array.from({ length: 441 }, (_, i) => 320 + i), ...DESKTOP.filter((w) => w > 760)]) {
      for (const room of [width, width - SCROLL_BAR]) {
        const { plate, button } = boxes(page, root, width, { room });
        const where = `${root}, a window of ${width} px, ${room} for the page`;
        assert.ok(!touch(plate, button), `${where}: the plate ends at ${plate.right} px and starts ${plate.top} px down, the button starts at ${button.left} px and ends ${button.bottom} px down`);
        for (const [name, b] of Object.entries({ plate, button })) assert.ok(b.left >= 0 && b.right <= room, `${where}: the ${name}, from ${b.left} to ${b.right} px`);
      }
    }
  }
});

test('5. the compact bar, on every page: 100 px high from 720 px on, 71.5 on phones, where the button is 10 px from its top and 20 px from the right edge, side by side; `--site-bar-h` is its height, the one source of it', { skip }, () => {
  for (const file of pages) {
    const page = open(file);
    for (const width of WIDTHS) {
      const where = `${file}, ${width} px`;
      const bar = boxes(page, '.site-bar', width);
      near(bar.height, width >= 720 ? 100 : 71.5, `${where}: the bar`, width >= 720 ? 0.05 : 1);
      near(page.css.length(page.doc.documentElement, 'var(--site-bar-h)', width), bar.height, `${where}: --site-bar-h`);
      if (width >= 720) continue;
      assert.equal(bar.display, 'flex', `${where}: side by side`);
      near(bar.button.top, 10, `${where}: from the top`);
      near(width - bar.button.right, 20, `${where}: from the right edge`);
      if (width >= 360) near(bar.plate.left, (width - 120) / 2, `${where}: the plate centred`);
    }
  }
});

test('6. the big header on phones: a plate of 300 × 100 px from 390 px on, narrower with the screen under it (270 px at 360); the keys one above the other, EN over FR, 6 px at the right of the plate and centred on its height; plate and button one centred group; the subtitle at its size, 13.6 px; 265 px high at most, the line in chalk on two lines', { skip }, () => {
  const page = open('index.html');
  for (const width of PHONE) {
    const { plate, button, display, height } = boxes(page, '.site-head-full', width, { lines: 2 });
    near(plate.width, Math.min(300, width - 90), `${width} px: the plate's width`);
    near(plate.height, plate.width / 3, `${width} px: the plate's height`);
    assert.equal(display, 'grid', `${width} px: one above the other`);
    assert.deepEqual([button.width, button.height], [44, 70], `${width} px: the button`);
    near(button.left - plate.right, 6, `${width} px: between the plate and the button`);
    near(middle(button), middle(plate), `${width} px: centred on the plate's height`);
    near(plate.left, width - button.right, `${width} px: the group centred`);
    if (width === 360) near(plate.width, 270, '360 px: the plate');
    assert.ok(height <= 265, `${width} px: the header, ${height} px`);
    const subtitle = page.doc.querySelector('.site-head-full .site-head-subtitle');
    near(page.css.px(subtitle, 'font-size', width), 13.6, `${width} px: the subtitle's size`);
    assert.match(page.css.resolved(subtitle, 'letter-spacing', width), /^0?\.14em$/, `${width} px: between its letters`);
    assert.equal(page.css.value(subtitle, 'white-space', width), 'normal');
  }
});

test('7. without JavaScript there is no button, and the plate is centred, in the big header and, from 360 px on, in the bar of phones; from 720 px on the bar\'s plate stays at the left', { skip }, () => {
  const page = open('index.html', { js: false });
  for (const width of WIDTHS) {
    for (const root of ['.site-head-full', '.site-bar']) {
      const { plate, display } = boxes(page, root, width);
      assert.equal(display, 'none', `${root}, ${width} px`);
      if (root === '.site-bar' && width >= 720) near(plate.left, Math.max(0, (width - 1140) / 2) + 24, `${root}, ${width} px: the plate at the left`);
      else if (root === '.site-head-full' || width >= 360) near(plate.left, width - plate.right, `${root}, ${width} px: the plate centred`);
    }
  }
});

test('8. the image of the big header\'s plate is asked at the plate\'s width (`sizes`)', { skip }, () => {
  const { doc } = open('index.html');
  assert.equal(doc.querySelector('.site-head-full .site-head-plate').getAttribute('sizes'), '(min-width: 720px) 450px, min(100vw - 90px, 300px)');
});

/**
 * The horizontal lines the background of `el` draws at `width`, `el` being `height` px high: of each
 * layer that is one, where a line starts from the top of `el`, its thickness and its step, in px.
 */
function gridLines({ css }, el, width, height) {
  // The shorthand resets the position: `background-position` counts only where it wins over it.
  let background, position;
  const rules = css.rules.filter((r) => mediaHolds(r.media, width)).map((r) => ({ ...r, spec: Math.max(-1, ...r.selectors.filter((s) => matches(el, s)).map(specificity)) })).filter((r) => r.spec >= 0);
  for (const { property, value } of rules.sort((a, b) => a.spec - b.spec || a.order - b.order).flatMap((r) => r.declarations)) {
    if (property === 'background') [background, position] = [value, undefined];
    if (property === 'background-position') position = value;
  }
  const positions = position && splitTop(css.substitute(el, position, width), ',');
  return splitTop(css.substitute(el, background, width), ',').flatMap((layer, i) => {
    // `linear-gradient(<colour> 1px, transparent 1px) <x> <y> / <w> <h>`: no angle, a line at the top of its tile.
    const m = layer.match(/^linear-gradient\(\s*(?:#|rgba?\()[^,]*(?:,[^)]*\))?\s*(\d+)px,\s*(?:transparent|#0000) 1px\s*\)\s*(.*)$/);
    if (!m) return [];
    const [own, size] = splitTop(m[2], '/').map((p) => splitTop(p, ' '));
    const step = css.length(el, size[1] ?? size[0], width);
    const [, y] = positions ? splitTop(positions[i % positions.length], ' ') : own;
    return [{ start: css.length(el, y, width, height - step), thick: Number(m[1]), step }];
  });
}
/** Of each layer of `lines`, how far its last line that starts over `y` ends from it, in px. */
const overBraid = (lines, y) => lines.map(({ start, thick, step }) => y - (start + step * (Math.ceil((y - start) / step) - 1) + thick));

for (const file of ['index.html', ...pages.filter((f) => f !== 'index.html').slice(0, 1)]) test(`9. the compact bar, ${file === 'index.html' ? 'home page' : 'product page'}: no line of its grid is less than 4 px over its braid, at every width from 320 to 1440 px`, { skip }, () => {
  assert.deepEqual(overBraid([{ start: 0, thick: 1, step: 24 }, { start: 5, thick: 1, step: 24 }], 80), [7, 2], 'the reader sees the line at 77 px');
  const page = open(file);
  const bar = page.doc.querySelector('.site-bar');
  for (let width = 320; width <= 1440; width++) {
    const { height, braid } = boxes(page, '.site-bar', width);
    const lines = gridLines(page, bar, width, height);
    assert.deepEqual(lines.map((l) => [l.thick, l.step]), [[1, 120], [1, 24]], `${width} px: a strong line every 120 px, a fine one every 24 px`);
    const over = overBraid(lines, braid.top);
    assert.ok(Math.min(...over) >= 4, `${width} px: lines end ${over} px over the braid, ${braid.top} px down`);
  }
});

test('10. no line closes the big header, and the braid alone closes the bar, on any page: nothing in them but the plate, the subtitle, the line in chalk of the big header, the button and that braid, none of their boxes has a border, an outline, an inset shadow or a pseudo-element that would draw one; the bar keeps the shadow it casts', { skip }, () => {
  const built = readdirSync(DIST, { recursive: true }).filter((f) => /\.(html|css)$/.test(f));
  assert.ok(built.filter((f) => f.endsWith('.html')).length >= pages.length && built.some((f) => f.endsWith('.css')));
  for (const file of built) assert.ok(!readFileSync(join(DIST, file), 'utf8').includes('site-head-rule'), `${file}: the line under the subtitle`);
  for (const file of pages) {
    const { doc, css } = open(file);
    const heads = [...doc.querySelectorAll('.site-head')];
    assert.equal(heads.length, file === 'index.html' ? 2 : 1, file);
    // Nothing drawn by the styles alone, but the bar's wash and the strip over it (SiteHeader.astro).
    const drawn = css.rules.flatMap((r) => r.selectors).filter((sel) => /\.site-(head|bar)[^\s]*::?(before|after)$/.test(sel));
    assert.deepEqual(drawn.filter((sel) => !/\.site-bar(::?before|:not\(\[data-fade\]\)::?after)$/.test(sel)), [], `${file}: a pseudo-element of the header`);
    for (const head of heads) {
      const inner = head.querySelector('.site-head-inner');
      assert.deepEqual([...head.children].map((el) => el.classList[0]), ['z2-container', 'lang-switch', ...(head.matches('.site-bar') ? ['site-bar-braid'] : [])], file);
      assert.deepEqual([...inner.children].map((el) => el.className), ['site-head-title', 'site-head-subtitle', ...(head.matches('.site-bar') ? [] : ['chalk-line'])], file);
      for (const width of [390, 719, 720, 1440]) {
        const where = `${file}, ${head.className}, ${width} px`;
        for (const el of [...head.children, head, ...inner.children]) {
          if (el.matches('.lang-switch')) continue;
          for (const side of ['top', 'bottom']) assert.equal(css.px(el, `border-${side}-width`, width), 0, `${where}: ${el.className}, border-${side}`);
          assert.equal(css.value(el, 'outline', width), undefined, `${where}: ${el.className}, outline`);
          assert.doesNotMatch(css.value(el, 'box-shadow', width) ?? '', /inset/, `${where}: ${el.className}, box-shadow`);
        }
        if (!head.matches('.site-bar')) continue;
        // `<x> <y> <blur> <spread>` of each shadow: the soft one falls under the bar.
        const shadows = splitTop(css.value(head, 'box-shadow', width) ?? '', ',').map((s) => s.replace(/#[0-9a-f]+|rgba?\([^)]*\)/gi, '').trim().split(/\s+/).map(parseFloat));
        assert.ok(shadows.some(([, y, blur]) => y > 0 && blur > 0), `${where}: the shadow the bar casts`);
      }
    }
  }
});

test('11. the plate is cut along its edge, on every page: nothing of the photo\'s brown ground is left, in the corners either, and none of its enamel is lost; the shadow is the link\'s, and follows the cut', { skip }, async () => {
  const { data, info } = await sharp(join(ROOT, 'src/assets/header/zurp-astronomics-plate.webp')).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  assert.deepEqual([info.width, info.height], [2172, 724], 'the photo the points below were read on');
  // Points of the ground, 1 to 5 px of the file out of the plate's edge, clockwise from the top.
  const GROUND = [[300, 7], [1086, 7], [1900, 7], [2148, 22], [2165, 150], [2165, 362], [2165, 600], [2149, 698], [1900, 717], [1086, 716], [300, 714], [24, 698], [6, 600], [7, 362], [8, 150], [26, 23]];
  const cuts = new Set();
  for (const file of pages) {
    const { doc, css } = open(file);
    for (const plate of doc.querySelectorAll('.site-head-plate')) {
      const link = plate.closest('.site-head-home');
      for (const width of [390, 1440]) {
        const where = `${file}, ${width} px`;
        cuts.add(css.value(plate, 'clip-path', width));
        assert.equal(css.value(plate, 'box-shadow', width), undefined, `${where}: a shadow the cut would take away`);
        assert.match(css.value(link, 'filter', width) ?? '', /^(drop-shadow\(.+\)\s*){2}$/, `${where}: the plate's shadow`);
        for (const p of ['clip-path', 'overflow-x']) assert.equal(css.value(link, p, width), undefined, `${where}: the shadow whole`);
      }
    }
  }
  assert.equal(cuts.size, 1, 'one cut, at every size');
  const m = [...cuts][0]?.match(/^inset\(([\d.]+)% ([\d.]+)% ([\d.]+)% ([\d.]+)% round ([\d.]+)%\s*\/\s*([\d.]+)%\)$/);
  assert.ok(m, `an inset, in percent: ${[...cuts][0]}`);
  const [top, right, bottom, left, rx, ry] = m.slice(1).map((v, i) => (Number(v) / 100) * [724, 2172, 724, 2172, 2172, 724][i]);
  /** Whether the middle of the pixel at `x`, `y` of the file is shown. */
  const shown = (x, y) => {
    const [dx, dy] = [Math.min(x + 0.5 - left, 2172 - right - x - 0.5), Math.min(y + 0.5 - top, 724 - bottom - y - 0.5)];
    return dx >= 0 && dy >= 0 && Math.hypot(Math.max(0, rx - dx) / rx, Math.max(0, ry - dy) / ry) <= 1;
  };
  for (const [x, y] of GROUND) assert.ok(!shown(x, y), `the ground at ${x}, ${y} of the photo is shown`);
  let [enamel, lost] = [0, 0];
  for (let y = 0; y < 724; y++) {
    for (let x = 0; x < 2172; x++) {
      const [red, green, blue] = data.subarray((y * 2172 + x) * 3);
      if (red <= 150 || green <= 115 || red - blue <= 30) continue;
      enamel++;
      if (!shown(x, y)) lost++;
    }
  }
  assert.ok(enamel > 1e6, 'the enamel, cream');
  assert.equal(lost, 0, 'pixels of enamel cut away');
});

/** The colours written in `value`, its var() replaced: `[r, g, b]`, 0 to 255. */
const coloursIn = (value) => [
  ...[...value.matchAll(/#([0-9a-f]{3,8})\b/gi)].map(([, h]) => (h.length < 6 ? [...h].map((c) => c + c) : h.match(/../g)).slice(0, 3).map((c) => parseInt(c, 16))),
  ...[...value.matchAll(/rgba?\(([^)]*)\)/gi)].map(([, c]) => c.split(/[\s,/]+/).filter(Boolean).slice(0, 3).map(Number)),
];
const RED_NAMES = /\b(red|darkred|indianred|orangered|crimson|firebrick|maroon|tomato|brown)\b/i;
const isRed = (value) => RED_NAMES.test(value) || coloursIn(value).some(([r, g, b]) => r - Math.max(g, b) > 40);

test('12. no red on the button of the languages, on any page, in any state, at any width: the key of the language shown is a plain cream block, its border the colour of its ground, the other one black; the focus ring is cream, on both', { skip }, () => {
  for (const value of ['#dc2a1c', 'rgb(220, 42, 28)', '2px solid red']) assert.ok(isRed(value), `${value} is red`);
  for (const value of ['#ecdfbf', '#c9bb98', '#1d1a16', '#100f0e']) assert.ok(!isRed(value), `${value} is not`);
  // What a selector says of a state or of a pseudo-element, taken as always true.
  const STATE = /::?(hover|active|focus-visible|focus-within|focus|visited|enabled|before|after|first-line|first-letter)(?![-\w])/g;
  for (const file of pages) {
    for (const shown of ['en', 'fr']) {
      const { doc, css } = open(file);
      for (const key of doc.querySelectorAll('.lang-option')) key.setAttribute('aria-pressed', String(key.lang === shown));
      const groups = [...doc.querySelectorAll('.lang-switch')];
      assert.equal(groups.length, file === 'index.html' ? 2 : 1, file);
      for (const el of groups.flatMap((g) => [g, ...g.children])) {
        const where = `${file}, ${shown} shown, ${el.className} ${el.lang}`;
        // Every rule that can apply to it, whatever the width, the state and the pseudo-element.
        const rules = css.rules.filter((r) => r.selectors.some((s) => matches(el, s.replace(STATE, ':not(_)'))));
        for (const rule of rules) {
          for (const { property, value } of rule.declarations) {
            if (property.startsWith('--')) continue;
            const said = css.substitute(el, value, 1440);
            assert.ok(!isRed(said), `${where}: ${rule.selectors} { ${property}: ${said} }`);
          }
        }
        if (!el.matches('.lang-option')) continue;
        const ring = rules.filter((r) => r.selectors.some((s) => s.includes(':focus-visible'))).flatMap((r) => r.declarations.map((d) => [d.property, css.substitute(el, d.value, 1440)]));
        assert.deepEqual(ring, [['outline-width', '3px'], ['outline-style', 'dashed'], ['outline-color', '#ecdfbf'], ['outline-offset', '2px']], `${where}: the focus ring`);
        const pressed = el.lang === shown;
        for (const width of [390, 1440]) {
          const [ground, text] = ['background', 'color'].map((p) => css.resolved(el, p, width));
          assert.deepEqual([ground, text], pressed ? ['#ecdfbf', '#1d1a16'] : ['#100f0e', '#ecdfbf'], `${where}, ${width} px: its ground and its text`);
          for (const side of ['top', 'right', 'bottom', 'left']) assert.equal(css.resolved(el, `border-${side}-color`, width), pressed ? ground : '#c9bb98', `${where}, ${width} px: its ${side} border`);
        }
      }
    }
  }
});

test('13. the compact bar from 720 px on, on every page: the plate, 168 px wide, at the left edge of the content; the middles of the plate, of the subtitle and of the button 46 px from the top, none of them on the braid; the subtitle on one line in the middle of what the plate and the button leave, with 16 px of air at each end, 10 with a classic scroll bar; one size for every language, 14 px at least at 720 px, 15 to 16 at 735, 22 from 1024 px on, never smaller in a wider window and without a jump', { skip }, () => {
  assert.deepEqual(Object.keys(MOTTO).sort(), ['en', 'fr']);
  for (const file of pages) {
    const page = open(file);
    const every = file === 'index.html' ? 1 : 47;
    const last = {};
    for (const width of [...new Set([...Array.from({ length: Math.floor(720 / every) + 1 }, (_, i) => 720 + i * every), 735, 1024, 1440, 1920])]) {
      for (const room of [width, width - SCROLL_BAR]) {
        const { plate, button, braid, mottos } = boxes(page, '.site-bar', width, { room });
        const where = `${file}, a window of ${width} px, ${room} for the page`;
        near(plate.width, 168, `${where}: the plate's width`);
        near(plate.left, Math.max(0, (room - 1140) / 2) + 24, `${where}: the plate at the left edge of the content`);
        for (const [name, b] of Object.entries({ plate, button, ...mottos })) {
          near(middle(b), 46, `${where}: the middle of the ${name}`, 1);
          assert.ok(b.top > 0 && b.bottom < braid.top, `${where}: the ${name} ends ${b.bottom} px down, the braid starts at ${braid.top}`);
        }
        for (const [lang, motto] of Object.entries(mottos)) {
          const [before, after] = [motto.left - plate.right, button.left - motto.right];
          near(before, after, `${where}, ${lang}: the air on both sides of the subtitle`, 1);
          assert.ok(Math.min(before, after) >= (room === width ? 16 : 10), `${where}, ${lang}: ${before} and ${after} px of air`);
          assert.ok(motto.tracking >= 0.02 * motto.size && motto.tracking <= 0.12 * motto.size + 0.001, `${where}: between its letters, ${motto.tracking} px`);
        }
        const { size } = mottos.fr;
        if (width === 720) assert.ok(size >= 14, `${where}: ${size} px`);
        if (width === 735) assert.ok(size >= 15 && size <= 16, `${where}: ${size} px`);
        if (width >= 1024) near(size, 22, `${where}: its size`);
        if (width - 1 in last) assert.ok(size >= last[width - 1] && size - last[width - 1] <= 0.5, `${where}: from ${last[width - 1]} to ${size} px in one pixel of window`);
        if (room !== width) last[width] = size;
      }
    }
    for (const width of WIDTHS) assert.notEqual(page.css.value(page.doc.querySelector('.site-bar .site-head-subtitle'), 'display', width), 'none', `${file}, ${width} px: the subtitle shown`);
  }
});

test('14. the braid closes the compact bar of every page, across the window: 20 px from 720 px on, its red line of 3 px under 8 px of black; 8 px at most on phones, under all the bar holds; the ground of the footer and the red of its rules, shared and opaque; none in the big header', { skip }, () => {
  for (const file of pages) {
    const page = open(file);
    const { doc, css } = page;
    assert.equal(doc.querySelectorAll('.site-bar-braid').length, 1, file);
    const braid = doc.querySelector('.site-bar > .site-bar-braid');
    assert.equal(braid.getAttribute('aria-hidden'), 'true');
    const rules = css.rules.filter((r) => r.selectors.some((s) => /\.z2-signature::?(before|after)$/.test(s))).flatMap((r) => r.declarations);
    assert.equal(rules.find((d) => d.property === 'background').value, 'var(--z2-red)', 'the footer\'s rules');
    for (const width of WIDTHS) {
      const where = `${file}, ${width} px`;
      const { braid: box, height, plate, button } = boxes(page, '.site-bar', width);
      near(box.left, 0, `${where}: from the left edge`);
      near(box.right, width, `${where}: to the right one`);
      near(box.bottom, height, `${where}: on the bar's lower edge`);
      if (width >= 720) near(box.height, 20, `${where}: its height`);
      else {
        assert.ok(box.height > 0 && box.height <= 8, `${where}: ${box.height} px`);
        // Under the plate and the subtitle: in the bar's bottom padding.
        assert.ok(box.height <= css.px(doc.querySelector('.site-bar'), 'padding-bottom', width), `${where}: over nothing`);
        assert.ok(plate.bottom < box.top && button.bottom < box.top, where);
      }
      // Its ground, the footer's, the same shared value; its line over it, the shared red.
      const [line, ground, ...others] = splitTop(css.value(braid, 'background', width), ',');
      assert.deepEqual([ground, others], ['var(--z2-soot-dots)', []], where);
      assert.equal(css.value(doc.querySelector('footer.foot'), 'background', width), ground, `${where}: the footer's ground`);
      assert.match(line, /^linear-gradient\(var\(--z2-red\),\s*var\(--z2-red\)\)/, where);
      const [, over, thick] = css.substitute(braid, line, width).match(/\) 0 (\d+)px\s*\/\s*100% (\d+)px no-repeat$/).map(Number);
      if (width >= 720) assert.deepEqual([over, thick, box.height - over - thick], [8, 3, 9], `${where}: black, red, black`);
      else assert.ok(over > 0 && thick > 0 && over + thick < box.height, `${where}: black, red, black`);
      assert.match(splitTop(css.substitute(braid, ground, width), ',').pop(), /^#[0-9a-f]{6}$/i, `${where}: opaque`);
      for (const p of ['opacity', 'mix-blend-mode', 'display', 'visibility']) assert.equal(css.declared(braid, width).get(p), undefined, `${where}: ${p}`);
    }
  }
});
