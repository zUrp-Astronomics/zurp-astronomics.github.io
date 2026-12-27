// The sizes the three sites of the house agreed on, so that nothing jumps from one to the other: the
// plate and the height of the home page's big header, the height of the compact bar, the size and the
// place of the button of the languages in both, at every width from 320 to 1440 px. They are written
// here as agreed, in CSS px.
//
// Run after a build (`## Test` of CLAUDE.md builds first, on the simulator): it reads dist/. Nothing
// here lays a page out: the boxes are recomputed from the rules of the built pages
// (test/support.mjs). What the rules cannot say is how many lines the subtitle takes, which depends on
// its font: one in English over 640 px, two in French and on phones, as Chromium draws it.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { JSDOM } from 'jsdom';

import { readConfig } from '../zurp-o-matic/config.mjs';
import { barHeight, styled } from './support.mjs';

const DIST = readConfig(join(import.meta.dirname, '..')).files.dist;
const skip = !existsSync(join(DIST, 'index.html')) && 'no dist/: run the build first';

const DESKTOP = [641, 660, 677, 678, 694, 695, 720, 721, 768, 1024, 1140, 1180, 1181, 1280, 1440];
const PHONE = [320, 347, 348, 359, 360, 375, 389, 390, 430, 500, 640];
const WIDTHS = [...PHONE, ...DESKTOP];
/** The width a classic scroll bar takes from the page: the media queries and `vw` still count it. */
const SCROLL_BAR = 17;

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
 * the subtitle on `lines` lines.
 */
function boxes({ doc, css }, root, width, { room = width, lines = 1 } = {}) {
  const head = doc.querySelector(root);
  const [inner, home, plate, subtitle, rule, group] = ['.site-head-inner', '.site-head-home', '.site-head-plate', '.site-head-subtitle', '.site-head-rule', '.lang-switch'].map((s) => head.querySelector(s));
  const len = (el, p, of) => {
    const v = css.value(el, p, width);
    return v === undefined || v === 'auto' ? null : css.length(el, v, width, of);
  };
  const px = (el, p) => css.px(el, p, width);

  // The plate: in the container, as its margins say, centred between two `auto`.
  const outer = Math.min(room, len(inner, 'max-width'));
  const content = outer - px(inner, 'padding-left') - px(inner, 'padding-right');
  const start = (room - outer) / 2 + px(inner, 'padding-left');
  const w = len(home, 'width', content);
  const [ml, mr] = ['margin-left', 'margin-right'].map((p) => len(home, p, content));
  const left = start + (ml ?? (mr === null ? (content - w) / 2 : content - w - mr));
  const [rw, rh = 1] = css.value(plate, 'aspect-ratio', width).split('/').map(Number);
  const top = px(head, 'padding-top');
  const plateBox = { left, right: left + w, top, bottom: top + (w * rh) / rw, width: w, height: (w * rh) / rw };
  const height = root === '.site-bar' ? barHeight({ doc, css }, width) : plateBox.bottom + px(subtitle, 'margin-top') + lines * css.line(subtitle, width) + px(rule, 'margin-top') + px(rule, 'border-top-width');

  // The button: positioned on the header; its keys in a row (flex) or one under the other (grid), as written.
  assert.ok(['relative', 'sticky', 'fixed'].includes(css.value(head, 'position', width)) && css.value(group, 'position', width) === 'absolute', `${root}: the button is positioned on it`);
  const display = css.value(group, 'display', width);
  if (display === 'none') return { plate: plateBox, height, display };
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
  return { plate: plateBox, height, display, gap, keys, button: { left: x, right: x + size.width, top: y, bottom: y + size.height, ...size } };
}
/** Whether two boxes touch. */
const touch = (a, b) => a.left <= b.right && b.left <= a.right && a.top <= b.bottom && b.top <= a.bottom;
const middle = (b) => (b.top + b.bottom) / 2;

test('1. the big header over 640 px: a plate of 450 × 150 px, 275 px high in English (one line of subtitle), a line more in French', { skip }, () => {
  const page = open('index.html');
  for (const width of DESKTOP) {
    const { plate, height } = boxes(page, '.site-head-full', width);
    near(plate.width, 450, `${width} px: the plate's width`);
    near(plate.height, 150, `${width} px: the plate's height`);
    near(plate.left, (width - 450) / 2, `${width} px: the plate centred`);
    near(height, 275, `${width} px: the header, in English`, 3);
    const line = page.css.line(page.doc.querySelector('.site-head-full .site-head-subtitle'), width);
    near(boxes(page, '.site-head-full', width, { lines: 2 }).height, height + line, `${width} px: in French`);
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

test('3. the place of the button over 640 px: its right edge on that of a centred column of 1140 px, 20 px at least from the window\'s, the same in both headers; 24 px from the top of the big one, in the middle of the bar\'s height', { skip }, () => {
  const page = open('index.html');
  for (const width of DESKTOP) {
    const right = Math.max(20, (width - 1140) / 2);
    const [full, bar] = ['.site-head-full', '.site-bar'].map((root) => boxes(page, root, width));
    for (const [name, b] of Object.entries({ full, bar })) {
      assert.equal(b.display, 'flex', `${name}, ${width} px: side by side`);
      near(width - b.button.right, right, `${name}, ${width} px: from the right edge`);
    }
    near(full.button.top, 24, `${width} px: from the top of the big header`);
    near(middle(bar.button), bar.height / 2, `${width} px: the middle of the bar`);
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

test('5. the compact bar, on every page: 100 px high over 640 px, 72 on phones, where the button is 10 px from its top and 20 px from the right edge, side by side; `--site-bar-h` is its height, the one source of it', { skip }, () => {
  for (const file of pages) {
    const page = open(file);
    for (const width of WIDTHS) {
      const where = `${file}, ${width} px`;
      const bar = boxes(page, '.site-bar', width);
      near(bar.height, width > 640 ? 100 : 72, `${where}: the bar`, width > 640 ? 0.05 : 1);
      near(page.css.length(page.doc.documentElement, 'var(--site-bar-h)', width), bar.height, `${where}: --site-bar-h`);
      if (width > 640) continue;
      assert.equal(bar.display, 'flex', `${where}: side by side`);
      near(bar.button.top, 10, `${where}: from the top`);
      near(width - bar.button.right, 20, `${where}: from the right edge`);
      if (width >= 360) near(bar.plate.left, (width - 120) / 2, `${where}: the plate centred`);
    }
  }
});

test('6. the big header on phones: a plate of 300 × 100 px from 390 px on, narrower with the screen under it (270 px at 360); the keys one above the other, EN over FR, 6 px at the right of the plate and centred on its height; plate and button one centred group; 225 px high at 390 px', { skip }, () => {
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
    if (width >= 390) near(height, 225, `${width} px: the header`, 5);
  }
});

test('7. without JavaScript there is no button, and the plate alone is centred, in both headers, but in the bar under 360 px', { skip }, () => {
  const page = open('index.html', { js: false });
  for (const width of WIDTHS) {
    for (const root of ['.site-head-full', '.site-bar']) {
      const { plate, display } = boxes(page, root, width);
      assert.equal(display, 'none', `${root}, ${width} px`);
      if (root === '.site-head-full' || width >= 360) near(plate.left, width - plate.right, `${root}, ${width} px: the plate centred`);
    }
  }
});

test('8. the image of the big header\'s plate is asked at the plate\'s width (`sizes`)', { skip }, () => {
  const { doc } = open('index.html');
  assert.equal(doc.querySelector('.site-head-full .site-head-plate').getAttribute('sizes'), '(max-width: 640px) min(100vw - 90px, 300px), 450px');
});
