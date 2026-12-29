// The sizes the three sites of the house agreed on, so that nothing jumps from one to the other: in
// the home page's big header, the plate, the subtitle, the line in chalk and where the poster starts;
// the plate and the height of the compact bar, and on phones its subtitle and its braid; the size and
// the place of the button of the languages in both, at every width from 320 to 1440 px. They are
// written here as agreed, in CSS px, from the top of the page, a plate measured on what is shown of
// it: its image less what its `clip-path` cuts.
// And what those sizes leave to this site: what the compact bar holds — the plate at the left, on one
// axis with the button, in the middle of what the two leave the subtitle over the line in chalk, the
// braid that closes it —, its grid against that braid, no line under the big header, the plate cut along its own
// edge in the photo, and the colours of the button, none of them red.
//
// Run after a build (`## Test` of CLAUDE.md builds first, on the simulator): it reads dist/. Nothing
// here lays a page out: the boxes are recomputed from the rules of the built pages
// (test/support.mjs). The subtitle is as wide as the advances of its font say (ADVANCES), the line in
// chalk as Chromium measured it (CHALK): from 720 px on each holds on one line, on phones each takes a
// second one where it is wider than its box.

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
/**
 * The French subtitle of the compact bar as Chromium draws it when it rounds each letter to the pixel, as
 * Linux does, its tracking left out: in a window of 723 px, where that leaves the least air, 366 px.
 */
const ROUNDED = { window: 723, wide: 366 };
/** The line in chalk, by language, and how wide it is, its tracking left out, in em, as Chromium draws it. */
const CHALK = Object.fromEntries(Object.entries({ en: 18.85, fr: 19.03 }).map(([lang, wide]) => [lang, { text: siteTexts(ROOT)[lang].site.home.chalkLine, wide }]));
/**
 * The line in chalk in the compact bar, as Chromium draws it, its angle and its tracking counted, in em of
 * its own size, the most in both languages: how far its strokes go over and under the middle of its line,
 * and how wide it is, its tracking left out, where each letter is rounded to the pixel, as Linux does.
 */
const CHALK_BAR = { over: 0.815, under: 0.84, rounded: 20.1 };
/** How far under the middle of its line the capitals of the subtitle end, in em. */
const CAPITALS = 0.335;
/**
 * The widest the French subtitle of the big header and the French line in chalk get on phones, in em,
 * their tracking left out, where Chromium rounds each letter to the pixel, as Linux does: over the sizes
 * they take there, from 12 to 17 px and from 15 to 18.
 */
const ROUNDED_PHONE = { motto: 24.92, chalk: 19.87 };
/** How far over the poster's top, its tilt not counted, its tape goes on phones, at most, in px (test/home.test.mjs, test 23). */
const TAPE_OVER = 28;

/** A page of dist/ as a browser with JavaScript shows it (the mechanism of languages marks the root), or without. */
function open(file, { js = true } = {}) {
  const doc = new JSDOM(readFileSync(join(DIST, file), 'utf8')).window.document;
  if (js) doc.documentElement.setAttribute('data-lang-shown', 'en');
  return { doc, css: styled(doc), narrow: styled(doc, { scrollBar: SCROLL_BAR }) };
}
const pages = skip ? [] : ['index.html', ...readdirSync(DIST, { withFileTypes: true }).filter((e) => e.isDirectory() && existsSync(join(DIST, e.name, 'index.html'))).map((e) => `${e.name}/index.html`)];

const near = (a, b, what, by = 0.01) => assert.ok(Math.abs(a - b) <= by, `${what}: ${a} px, expected ${b} px${by > 0.01 ? ` (± ${by})` : ''}`);

/**
 * The boxes of a header (`.site-head-full` or `.site-bar`) in a window `width` px wide, `room` px of
 * them for the page: the plate, the button and its keys, from the header's top left corner; its height.
 * The subtitle in each language, where it always holds on one line: in the bar, and in the big header
 * from 720 px on; under the plate, the texts of the big header in each language (`texts`), each on the
 * lines it takes; of the bar, its braid too and, from 720 px on, the line in chalk in each language.
 */
function boxes({ doc, css: whole, narrow }, root, width, { room = width } = {}) {
  assert.ok([width, width - SCROLL_BAR].includes(room));
  const css = room === width ? whole : narrow;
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
  /** The subtitle in one language on one line, centred between `start` and `end` less its margins, its middle at `axis`. */
  const mottoOf = (text, start, end, axis) => {
    // `auto`, on a box as wide as what holds it: nothing.
    const [from, to] = [start + (len(subtitle, 'margin-left') ?? 0), end - (len(subtitle, 'margin-right') ?? 0)];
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
  const title = head.querySelector('.site-head-title');
  const top = row ? axis - h / 2 : px(head, 'padding-top') + px(title, 'padding-top');
  const plateBox = { left, right: left + w, top, bottom: top + h, width: w, height: h };
  // What is shown of it: its image less its cut, whose percentages are of the image's own sides.
  const cut = css.value(plate, 'clip-path', width).match(/^inset\(([\d.]+)% ([\d.]+)% ([\d.]+)% ([\d.]+)% round /).slice(1).map((v, i) => (Number(v) / 100) * (i % 2 ? w : h));
  const shown = { left: left + cut[3], right: left + w - cut[1], top: top + cut[0], bottom: top + h - cut[2], width: w - cut[1] - cut[3] };
  const more = { shown };
  if (bar) {
    const el = head.querySelector('.site-bar-braid');
    const [l, r, b, high] = ['left', 'right', 'bottom', 'height'].map((p) => len(el, p));
    more.braid = { left: l, right: room - r, top: barH - b - high, bottom: barH - b, height: high };
  }
  if (row) {
    // The plate's column is as wide as the plate; the subtitle's takes the rest, up to the padding.
    assert.match(css.value(inner, 'grid-template-columns', width), /^auto 1fr$/);
    for (const p of ['column-gap', 'justify-content', 'justify-items']) assert.equal(css.value(inner, p, width), undefined, p);
    // The two texts are in one cell, each in the middle of its height with its margins.
    const at = (el) => axis + (px(el, 'margin-top') - px(el, 'margin-bottom')) / 2;
    more.mottos = mottosOf(start + w, start + content, at(subtitle));
    const chalk = inner.querySelector('.chalk-line');
    for (const el of [subtitle, chalk]) assert.equal(css.value(el, 'grid-area', width).replace(/\s/g, ''), '1/2', `${el.className}: beside the plate`);
    for (const el of chalk.querySelectorAll('*')) for (const p of ['font-size', 'letter-spacing', 'font', 'zoom']) assert.equal(css.declared(el, width).get(p), undefined, `the line in chalk in ${el.lang}: its own ${p}`);
    for (const p of ['margin-left', 'margin-right', 'padding-right']) assert.equal(px(chalk, p), 0, `the line in chalk: ${p}`);
    assert.equal(css.value(chalk, 'text-align', width), 'center');
    assert.equal(css.value(chalk, 'white-space', width), 'nowrap', `${root}, ${width} px: the line in chalk on one line`);
    const [size, tracking] = [px(chalk, 'font-size'), px(chalk, 'letter-spacing')];
    assert.equal(px(chalk, 'padding-left'), tracking, 'the last letter\'s spacing balanced on the left');
    more.chalks = Object.fromEntries(Object.entries(CHALK).map(([lang, { text, wide: em }]) => {
      const wide = (by) => by * size + (text.length + 1) * tracking;
      const [x, high] = [start + w + (content - w) / 2, css.line(chalk, width)];
      const y = at(chalk);
      return [lang, { left: x - wide(em) / 2, right: x + wide(em) / 2, top: y - high / 2, bottom: y + high / 2, size, tracking, rounded: wide(CHALK_BAR.rounded) }];
    }));
  } else if (bar) {
    more.mottos = mottosOf(start, start + content, plateBox.bottom + px(title, 'padding-bottom') + px(subtitle, 'margin-top') + css.line(subtitle, width) / 2);
  }
  let height = barH;
  if (!bar) {
    // One under the other: the plate, the subtitle, the line in chalk.
    const chalk = inner.querySelector('.chalk-line');
    const under = plateBox.bottom + px(title, 'padding-bottom') + px(subtitle, 'margin-top');
    for (const el of [subtitle, chalk]) assert.equal(css.value(el, 'width', width), undefined, `${el.className}: as wide as the content and its margins`);
    if (width >= 720) more.mottos = mottosOf(start, start + content, under + css.line(subtitle, width) / 2);
    /** A text of the big header, `em` wide without its tracking, `count` letters, from `y` down: its box, and on how many lines. */
    const textOf = (el, em, count, y) => {
      const [size, tracking, high] = [px(el, 'font-size'), px(el, 'letter-spacing'), css.line(el, width)];
      assert.equal(px(el, 'padding-left'), tracking, `${el.className}: the last letter's spacing balanced on the left`);
      assert.equal(px(el, 'padding-right'), 0);
      assert.equal(css.value(el, 'text-align', width), 'center');
      // `auto`, on a box as wide as what holds it: nothing.
      const [from, to] = [start + (len(el, 'margin-left') ?? 0), start + content - (len(el, 'margin-right') ?? 0)];
      const wide = em * size + (count + 1) * tracking;
      const lines = width >= 720 || wide <= to - from ? 1 : 2;
      return { from, to, size, tracking, wide, count, line: high, lines, top: y, first: y + high / 2, bottom: y + lines * high };
    };
    more.texts = Object.fromEntries(Object.keys(MOTTO).map((lang) => {
      const letters = [...MOTTO[lang].toLocaleUpperCase('fr')];
      const motto = textOf(subtitle, letters.reduce((sum, c) => sum + ADVANCES[c] / 1000, 0), letters.length, under);
      const gap = px(subtitle, 'padding-bottom') + Math.max(px(subtitle, 'margin-bottom'), px(chalk, 'margin-top'));
      const line = textOf(chalk, CHALK[lang].wide, CHALK[lang].text.length, motto.bottom + gap);
      return [lang, { motto, chalk: line, height: line.bottom + px(chalk, 'margin-bottom') + px(head, 'padding-bottom') }];
    }));
    more.chalk = more.texts.fr.chalk;
    height = more.texts.fr.height;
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

test('1. the big header from 720 px on: 450 px of the plate shown, whole, 50 px from the top; under it, on one line in each language, a classic scroll bar in the window or not, the subtitle, 22 px, 0.12em between its letters, in its font and its cream, its middle at 225 px; the middle of the line in chalk at 270; the poster\'s row starts at 365', { skip }, () => {
  const page = open('index.html');
  const [hero, body, head] = ['.hero', '.hero-body', '.hero > .site-head-full'].map((s) => page.doc.querySelector(s));
  assert.deepEqual([...hero.children], [head, body], 'the header, then the poster and its label');
  const subtitle = page.doc.querySelector('.site-head-full .site-head-subtitle');
  for (const width of DESKTOP) {
    const { plate, shown, chalk, height, mottos } = boxes(page, '.site-head-full', width);
    for (const room of [width, width - SCROLL_BAR]) {
      const { plate: over, mottos: each } = boxes(page, '.site-head-full', width, { room });
      for (const [lang, m] of Object.entries(each)) near((m.left + m.right) / 2, (over.left + over.right) / 2, `${width} px, ${room} for the page, ${lang}: the subtitle centred under the plate`);
    }
    assert.deepEqual(Object.keys(mottos).sort(), ['en', 'fr']);
    for (const m of Object.values(mottos)) {
      assert.equal(m.size, 22, `${width} px: the subtitle's size`);
      near(m.tracking, 0.12 * 22, `${width} px: between its letters`);
      assert.ok(m.top > plate.bottom, `${width} px: under the plate`);
      near(middle(m), 225, `${width} px: the middle of the subtitle`, 0.1);
    }
    for (const [p, v] of [['font-family', 'var(--z2-font-body)'], ['font-weight', '800'], ['font-stretch', '125%'], ['color', 'var(--z2-cream)']]) assert.equal(page.css.value(subtitle, p, width), v, `${width} px: ${p}`);
    near(shown.width, 450, `${width} px: the width shown of the plate`, 0.1);
    near(plate.height, plate.width / 3, `${width} px: the plate's proportions`);
    near((plate.left + plate.right) / 2, width / 2, `${width} px: the plate centred`);
    near(shown.top, 50, `${width} px: the plate from the top`, 0.1);
    near(middle(chalk), 270, `${width} px: the middle of the line in chalk`, 0.1);
    const above = [[hero, 'padding-top'], [head, 'margin-top'], [head, 'margin-bottom'], [body, 'margin-top']].map(([el, p]) => page.css.px(el, p, width));
    assert.deepEqual(above, [0, 0, 0, 0], `${width} px: nothing else over the poster`);
    near(height + page.css.px(body, 'padding-top', width), 365, `${width} px: the top of the poster's row`, 0.1);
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

test('5. the compact bar, on every page: 112 px high from 720 px on, where its braid starts 92 px from its top; 89 on phones, where its braid starts at 81, the middle of the subtitle, on one line in each language, is at 64, 10 px in both, without the line in chalk, the plate, 120 px wide, starts at 11.2, and the button is 10 px from its top and 20 px from the right edge, side by side; `--site-bar-h` is its height, the one source of it', { skip }, () => {
  for (const file of pages) {
    const page = open(file);
    for (const width of WIDTHS) {
      const where = `${file}, ${width} px`;
      const bar = boxes(page, '.site-bar', width);
      near(bar.height, width >= 720 ? 112 : 89, `${where}: the bar`, 0.05);
      near(bar.braid.top, width >= 720 ? 92 : 81, `${where}: the top of the braid`, 0.05);
      near(page.css.length(page.doc.documentElement, 'var(--site-bar-h)', width), bar.height, `${where}: --site-bar-h`);
      if (width >= 720) continue;
      assert.equal(page.css.value(page.doc.querySelector('.site-bar .chalk-line'), 'display', width), 'none', `${where}: no line in chalk`);
      for (const room of [width, width - SCROLL_BAR]) {
        const { mottos } = boxes(page, '.site-bar', width, { room });
        assert.deepEqual(Object.keys(mottos).sort(), ['en', 'fr']);
        for (const [lang, motto] of Object.entries(mottos)) {
          near(middle(motto), 64, `${where}, ${lang}: the middle of the subtitle`, 0.05);
          near(motto.size, 10, `${where}, ${lang}: its size`);
          assert.ok(motto.top > bar.plate.bottom && motto.bottom < bar.braid.top, `${where}, ${lang}: between the plate and the braid`);
        }
      }
      near(bar.plate.top, 11.2, `${where}: the plate from the top`);
      near(bar.plate.width, 120, `${where}: the plate's width`);
      assert.equal(bar.display, 'flex', `${where}: side by side`);
      near(bar.button.top, 10, `${where}: from the top`);
      near(width - bar.button.right, 20, `${where}: from the right edge`);
      if (width >= 360) near(bar.plate.left, (width - 120) / 2, `${where}: the plate centred`);
    }
  }
});

for (const file of ['index.html', ...pages.filter((f) => f !== 'index.html').slice(0, 1)]) test(`5a. the subtitle of the compact bar on phones, ${file === 'index.html' ? 'home page' : 'product page'}, at every width from 320 to 719 px, a classic scroll bar in the window or not: 10 px in both languages, centred in the page, 12 px at least from its edges, 0.14em between its letters wherever that leaves those 12 px, else what does, 0.05em at least`, { skip }, () => {
  const page = open(file);
  let tight = 0;
  for (let width = 320; width < 720; width++) {
    for (const room of [width, width - SCROLL_BAR]) {
      const { mottos } = boxes(page, '.site-bar', width, { room });
      const { fr } = mottos;
      // What the longest, the French, would take at 0.14em: one tracking for the two languages.
      const loose = fr.right - fr.left + (MOTTO.fr.length + 1) * (1.4 - fr.tracking);
      for (const [lang, motto] of Object.entries(mottos)) {
        const where = `${file}, a window of ${width} px, ${room} for the page, ${lang}`;
        near(motto.size, 10, `${where}: its size`);
        near((motto.left + motto.right) / 2, room / 2, `${where}: its middle`);
        assert.ok(motto.left >= 12 && room - motto.right >= 12, `${where}: from ${motto.left} to ${motto.right} px`);
        near(motto.tracking, fr.tracking, `${where}: one tracking`);
        // To the pixel: the page where 0.14em starts to hold.
        if (loose <= room - 25) near(motto.tracking, 1.4, `${where}: between its letters`);
        assert.ok(motto.tracking >= 0.5 && motto.tracking <= 1.401, `${where}: between its letters, ${motto.tracking} px`);
      }
      if (fr.tracking < 1.399) {
        tight++;
        assert.ok(fr.left <= 13, `${file}, a window of ${width} px, ${room} for the page: tightened with ${fr.left} px at its left`);
      }
    }
  }
  assert.ok(tight > 0, 'tightened on the smallest phones');
});

test('5b. on the home page, what an anchor or the focus brings to the screen lands under the bar, with 16 px of air at least on phones, 12 from 720 px on, the scroll rounded to the pixel (`scroll-padding-top`); the bar is over the page there, on a product page in it', { skip }, () => {
  const { doc, css } = open('index.html');
  assert.equal(css.value(doc.querySelector('.site-bar'), 'position', 390), 'fixed');
  for (let width = 320; width <= 1440; width++) {
    const air = css.px(doc.documentElement, 'scroll-padding-top', width) - barHeight({ doc, css }, width);
    assert.ok(air >= (width < 720 ? 16.5 : 12.5), `${width} px: ${air} px of air under the bar`);
  }
});

test('6. the big header on phones, at every width from 320 to 719 px, a classic scroll bar in the window or not: 300 px of the plate shown, 30 px from the top, from a 390 px window on; narrower with the page under it, around the same middle; the keys one above the other, EN over FR, 6 px at the right of the plate and centred on its height, 12 px at least from the edge of the page; the plate centred in the page where the button holds at its right, else plate and button one centred group', { skip }, () => {
  const page = open('index.html');
  const middles = new Set();
  for (let width = 320; width < 720; width++) {
    for (const room of [width, width - SCROLL_BAR]) {
      const where = `a window of ${width} px, ${room} for the page`;
      const { plate, shown, button, display } = boxes(page, '.site-head-full', width, { room });
      near(plate.height, plate.width / 3, `${where}: the plate's proportions`);
      near(shown.width, Math.min(300, room - 74), `${where}: the width shown of the plate`, 0.1);
      if (width >= 390) {
        near(shown.width, 300, `${where}: the width shown of the plate`, 1.01);
        near(shown.top, 30, `${where}: the plate from the top`, 1);
      }
      near(middle(shown), 78.8, `${where}: the middle of the plate`, 0.2);
      middles.add(middle(button));
      near(middle(button), middle(shown), `${where}: the button centred on the plate's height`, 0.2);
      assert.equal(display, 'grid', `${where}: one above the other`);
      assert.deepEqual([button.width, button.height], [44, 70], `${where}: the button`);
      near(button.left - shown.right, 6, `${where}: between the plate and the button`, 0.05);
      assert.ok(shown.left >= 11.9 && room - button.right >= 12, `${where}: from ${shown.left} to ${button.right} px`);
      if (room >= 425) near((shown.left + shown.right) / 2, room / 2, `${where}: the plate centred`, 0.1);
      else near(shown.left, room - button.right, `${where}: the group centred`, 0.1);
    }
  }
  assert.equal(middles.size, 1, 'the button never moves up nor down');
});

test('6b. the texts of the big header on phones, in both languages, at the same widths: the middle of the first line of the subtitle 150 px from the top, that of the line in chalk 185, the poster at 265, a second line of either moving what is under it by its height and nothing else; each on one line from a 390 px window on, letters rounded to the pixel or not, 12 px at least from the edges of the page; the subtitle from 13 px there to 17 from 500 on, 12 at least; the chalk from 16 to 18, 15 at least; 25 px of air at least under the chalk, 4 over it, its tilt counted', { skip }, () => {
  const page = open('index.html');
  const [hero, body, head, subtitle, chalk] = ['.hero', '.hero-body', '.hero > .site-head-full', '.site-head-full .site-head-subtitle', '.chalk-line'].map((s) => page.doc.querySelector(s));
  const two = { motto: 0, chalk: 0 };
  // Where a text takes two lines, it is cut after its comma, and nowhere else: its parts, each in one piece.
  const parts = [...subtitle.querySelectorAll('[lang="fr"] > .subtitle-part')];
  assert.deepEqual(parts.map((el) => el.textContent), MOTTO.fr.split(/(?<=,) /));
  assert.equal(parts.length, 2);
  assert.equal(parts[0].nextSibling.textContent, ' ');
  for (const el of parts) assert.equal(page.css.value(el, 'white-space', 390), 'nowrap', el.textContent);
  assert.equal(page.css.value(subtitle, 'white-space', 390), 'normal');
  for (let width = 320; width < 720; width++) {
    assert.deepEqual([[hero, 'padding-top'], [head, 'margin-top'], [head, 'margin-bottom'], [body, 'margin-top']].map(([el, p]) => page.css.px(el, p, width)), [0, 0, 0, 0], `${width} px: nothing else over the poster`);
    for (const el of [...subtitle.querySelectorAll('*'), ...chalk.querySelectorAll('*')]) for (const p of ['font-size', 'letter-spacing', 'font', 'zoom']) assert.equal(page.css.declared(el, width).get(p), undefined, `${width} px: one size for both languages`);
    for (const room of [width, width - SCROLL_BAR]) {
      const { texts } = boxes(page, '.site-head-full', width, { room });
      for (const [lang, { motto, chalk: line, height }] of Object.entries(texts)) {
        const where = `a window of ${width} px, ${room} for the page, ${lang}`;
        const [more, below] = [motto, line].map((t) => (t.lines - 1) * t.line);
        near(motto.first, 150, `${where}: the middle of the subtitle`, 0.6);
        near(line.first - more, 185, `${where}: the middle of the line in chalk`, 0.6);
        const poster = height + page.css.px(body, 'padding-top', width);
        near(poster - more - below, 265, `${where}: the top of the poster`, 0.1);
        for (const [name, t] of Object.entries({ motto, chalk: line })) {
          assert.ok(t.from >= 12 && room - t.to >= 12, `${where}: the ${name}, from ${t.from} to ${t.to} px`);
          if (t.lines > 1) two[name]++;
          if (width < 390) continue;
          assert.equal(t.lines, 1, `${where}: the ${name}, ${t.wide.toFixed(1)} px wide, on one line`);
          const rounded = ROUNDED_PHONE[name] * t.size + (t.count + 1) * t.tracking;
          assert.ok(rounded <= t.to - t.from, `${where}: the ${name}, its letters rounded to the pixel, ${rounded.toFixed(1)} px wide for ${t.to - t.from}`);
        }
        assert.ok(motto.size >= (width >= 390 ? 13 : 12) && motto.size <= 17.5 && (width < 500 || motto.size >= 16.5), `${where}: the subtitle, ${motto.size} px`);
        assert.ok(line.size >= (width >= 390 ? 16 : 15) && line.size <= 18, `${where}: the chalk, ${line.size} px`);
        assert.ok(motto.tracking >= 0.05 * motto.size - 0.001 && motto.tracking <= 0.12 * motto.size + 0.001, `${where}: between the letters of the subtitle, ${motto.tracking} px`);
        // The chalk turns on its middle: its ends go up and down by as much.
        const rise = (Math.min(line.wide, line.to - line.from) / 2) * Math.sin((1.5 * Math.PI) / 180);
        assert.ok(poster - TAPE_OVER - line.bottom - rise >= 25, `${where}: ${(poster - TAPE_OVER - line.bottom - rise).toFixed(1)} px between the chalk and the tape`);
        assert.ok(line.top - rise - motto.bottom >= 4, `${where}: ${(line.top - rise - motto.bottom).toFixed(1)} px between the subtitle and the chalk`);
      }
    }
  }
  assert.ok(two.motto > 0 && two.chalk > 0, 'both take two lines on the smallest phones');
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

test('8. the image of the plate is asked at the plate\'s width, to the pixel above, in the big header and in the bar (`sizes`)', { skip }, () => {
  const page = open('index.html');
  const PHONES = { '.site-head-full': 'min(101.2vw - 74px, 304px)', '.site-bar': '120px' };
  for (const [root, phones] of Object.entries(PHONES)) {
    const { plate } = boxes(page, root, 1280);
    const image = page.doc.querySelector(`${root} .site-head-plate`);
    assert.equal(image.getAttribute('sizes'), `(min-width: 720px) ${Math.ceil(plate.width)}px, ${phones}`, root);
    for (let width = 320; width < 720; width++) {
      const [asked, drawn] = [page.css.length(image, phones, width), boxes(page, root, width).plate.width];
      assert.ok(asked >= drawn && asked - drawn <= 2, `${root}, ${width} px: ${asked} px asked for ${drawn}`);
    }
  }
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

test('10. no line closes the big header, and the braid alone closes the bar, on any page: nothing in them but the plate, the subtitle, the line in chalk, the button and that braid, none of their boxes has a border, an outline, an inset shadow or a pseudo-element that would draw one; the bar keeps the shadow it casts', { skip }, () => {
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
      assert.deepEqual([...inner.children].map((el) => el.className), ['site-head-title', 'site-head-subtitle', 'chalk-line'], file);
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

test('13. the compact bar from 720 px on, on every page: the plate, 170 px of it shown, at the left edge of the content; the middles of the plate and of the button 46 px from the top, that of the subtitle 33, none of them on the braid; the subtitle on one line in the middle of what the plate and the button leave, with 16 px of air at each end, 10 with a classic scroll bar; one size for every language, 14 px at least at 720 px, 15 to 16 at 735, 22 from 1024 px on, never smaller in a wider window and without a jump', { skip }, () => {
  assert.deepEqual(Object.keys(MOTTO).sort(), ['en', 'fr']);
  for (const file of pages) {
    const page = open(file);
    const every = file === 'index.html' ? 1 : 47;
    const last = {};
    for (const width of [...new Set([...Array.from({ length: Math.floor(720 / every) + 1 }, (_, i) => 720 + i * every), 735, 1024, 1440, 1920])]) {
      for (const room of [width, width - SCROLL_BAR]) {
        const { plate, shown, button, braid, mottos } = boxes(page, '.site-bar', width, { room });
        const where = `${file}, a window of ${width} px, ${room} for the page`;
        near(shown.width, 170, `${where}: the width shown of the plate`, 0.1);
        near(plate.left, Math.max(0, (room - 1140) / 2) + 24, `${where}: the plate at the left edge of the content`);
        for (const [name, b] of Object.entries({ plate, button, ...mottos })) {
          near(middle(b), name in mottos ? 33 : 46, `${where}: the middle of the ${name}`, name in mottos ? 0.05 : 1);
          assert.ok(b.top > 0 && b.bottom < braid.top, `${where}: the ${name} ends ${b.bottom} px down, the braid starts at ${braid.top}`);
        }
        for (const [lang, motto] of Object.entries(mottos)) {
          const [before, after] = [motto.left - plate.right, button.left - motto.right];
          near(before, after, `${where}, ${lang}: the air on both sides of the subtitle`, 1);
          assert.ok(Math.min(before, after) >= (room === width ? 16 : 10), `${where}, ${lang}: ${before} and ${after} px of air`);
          assert.ok(motto.tracking >= 0.02 * motto.size && motto.tracking <= 0.12 * motto.size + 0.001, `${where}: between its letters, ${motto.tracking} px`);
        }
        if (width === ROUNDED.window && room !== width) {
          const { tracking } = mottos.fr;
          const air = (button.left - plate.right - ROUNDED.wide - (MOTTO.fr.length + 1) * tracking) / 2;
          assert.ok(air >= 10, `${where}, fr, letters rounded to the pixel: ${air.toFixed(2)} px of air`);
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

test('13b. the line in chalk of the compact bar from 720 px on, on every page, a classic scroll bar in the window or not: under the subtitle, its middle 59 px from the top, on one line in each language, on the axis of the subtitle; one size for both, 15 px at least at 720 px, 20 from 1000 on, never smaller in a wider window; its angle counted, 2 px at least under the letters of the subtitle, 3 over the braid, 10 from the plate and from the button, its letters rounded to the pixel or not', { skip }, () => {
  assert.deepEqual(Object.keys(CHALK).sort(), Object.keys(MOTTO).sort());
  for (const file of pages) {
    const page = open(file);
    const chalk = page.doc.querySelector('.site-bar .chalk-line');
    const every = file === 'index.html' ? 1 : 47;
    let last = 0;
    for (const width of [...new Set([...Array.from({ length: Math.floor(720 / every) + 1 }, (_, i) => 720 + i * every), 1440])]) {
      assert.equal(page.css.resolved(chalk, 'transform', width), 'rotate(-1.5deg)', `${file}, ${width} px`);
      assert.notEqual(page.css.value(chalk, 'display', width), 'none', `${file}, ${width} px: shown`);
      for (const room of [width, width - SCROLL_BAR]) {
        const { shown, button, braid, mottos, chalks } = boxes(page, '.site-bar', width, { room });
        for (const [lang, line] of Object.entries(chalks)) {
          const where = `${file}, a window of ${width} px, ${room} for the page, ${lang}`;
          const motto = mottos[lang];
          near(middle(line), 59, `${where}: its middle`, 0.05);
          near((line.left + line.right) / 2, (motto.left + motto.right) / 2, `${where}: on the axis of the subtitle`);
          assert.ok(line.size >= 15 && line.size <= 20, `${where}: ${line.size} px`);
          if (width >= 1000) near(line.size, 20, `${where}: its size`);
          assert.ok(line.size >= last, `${where}: from ${last} to ${line.size} px`);
          last = line.size;
          const wide = Math.max(line.right - line.left, line.rounded);
          const x = (line.left + line.right) / 2;
          for (const [name, air] of Object.entries({
            plate: x - wide / 2 - shown.right,
            button: button.left - x - wide / 2,
          })) assert.ok(air >= 10, `${where}: ${air.toFixed(1)} px from the ${name}`);
          const over = middle(line) - CHALK_BAR.over * line.size - (middle(motto) + CAPITALS * motto.size);
          assert.ok(over >= 2, `${where}: ${over.toFixed(1)} px under the subtitle`);
          const under = braid.top - middle(line) - CHALK_BAR.under * line.size;
          assert.ok(under >= 3, `${where}: ${under.toFixed(1)} px over the braid`);
        }
      }
    }
  }
});

test('14. the braid closes the compact bar of every page, across the window: 20 px from 720 px on, its red line of 3 px under 8 px of black; 8 px on phones, its red line of 2 px under 3 px of black, under all the bar holds; the ground of the footer and the red of its rules, shared and opaque; none in the big header', { skip }, () => {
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
        near(box.height, 8, `${where}: its height`);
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
      assert.deepEqual([over, thick, box.height - over - thick], width >= 720 ? [8, 3, 9] : [3, 2, 3], `${where}: black, red, black`);
      assert.match(splitTop(css.substitute(braid, ground, width), ',').pop(), /^#[0-9a-f]{6}$/i, `${where}: opaque`);
      for (const p of ['opacity', 'mix-blend-mode', 'display', 'visibility']) assert.equal(css.declared(braid, width).get(p), undefined, `${where}: ${p}`);
    }
  }
});
