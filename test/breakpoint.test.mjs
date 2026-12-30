// The site's one breakpoint: 720 px of window, the desktop's page from there on, the phones' under it
// (src/layouts/V2Layout.astro). Read in every style the build wrote, on every page: a width of window
// commands a layout nowhere else, and no width, a fraction of a pixel included (a zoomed window), gets
// both layouts or neither. What follows the room left — container queries and units, `auto-fill`,
// clamp() — is no breakpoint, and is not looked at. And the one height: under 480 px, a phone on its side,
// the manual's band of tabs does not stick (src/components/v2/ManualTabs.astro).
//
// Run after a build (`## Test` of CLAUDE.md builds first, on the simulator): it reads dist/.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

import { readConfig } from '../zurp-o-matic/config.mjs';
import { inlineStyles } from '../scripts/lib/check-style.mjs';

const DIST = readConfig(join(import.meta.dirname, '..')).files.dist;
const skip = !existsSync(join(DIST, 'index.html')) && 'no dist/: run the build first';

/** The preferences a media query may read: they are no size of the window. */
const PREFERENCE = /^\(prefers-[\w-]+(:[\w-]+)?\)$/;
/** « Under 720 » and « 720 and more », exactly, as they may be written. */
const UNDER = ['(width<720px)', 'not(min-width:720px)', 'notalland(min-width:720px)'];
const FROM = ['(width>=720px)', '(min-width:720px)'];

/** « Under 480 px high », exactly, the one height. */
const LOW = ['(height<480px)', 'not(min-height:480px)', 'notalland(min-height:480px)'];

/** The conditions of the media queries of `css`, without their spaces. */
const conditions = (css) => [...css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/@media\b([^{]+)\{/gi)].map(([, q]) => q.replace(/\s+/g, '').toLowerCase());
/** Those that are neither a preference, nor one side of the breakpoint, nor the low window. */
const strangers = (css) => conditions(css).filter((c) => !PREFERENCE.test(c) && !UNDER.includes(c) && !FROM.includes(c) && !LOW.includes(c));

test('1. what this file reads: a range that leaves a gap or an overlap, another width, another height, two conditions are found; the two sides of 720 px, « under 480 px high » and a preference are not', () => {
  for (const q of ['(max-width: 720px)', '(max-width: 719px)', '(max-width:719.98px)', '(width<=720px)', '(width > 720px)', '(min-width: 721px)', '(width<640px)', '(max-height:500px)', '(max-height:480px)', '(height<=480px)', '(height < 481px)', '(min-height:480px)', '(height>=480px)', '(width<480px)', '(height<720px)', '(width<720px) and (height<480px)', 'screen and (width<720px) and (min-width:400px)', '(orientation: portrait)']) {
    assert.equal(strangers(`a{color:red}@media ${q}{a{color:blue}}`).length, 1, q);
  }
  for (const q of ['(width < 720px)', '(width>=720px)', '(min-width: 720px)', '(height < 480px)', '(prefers-reduced-motion: reduce)']) assert.deepEqual(strangers(`@media ${q}{a{color:blue}}`), [], q);
});

test('2. in the styles of every page of dist/, stylesheets, <style> elements and style attributes, 720 px is the one width of window a rule depends on, with nothing between « under 720 » and « 720 and more », and « under 480 » the one height', { skip }, () => {
  const files = readdirSync(DIST, { recursive: true }).map(String);
  const pages = files.filter((f) => f.endsWith('.html'));
  assert.ok(pages.length > 5);
  const sheets = files.filter((f) => f.endsWith('.css'));
  for (const file of [...pages, ...sheets]) {
    const text = readFileSync(join(DIST, file), 'utf8');
    assert.deepEqual(strangers(file.endsWith('.html') ? inlineStyles(text) : text), [], file);
  }
  // Every page of the site has its phones' layout: its own styles, or those of the sheets it links.
  for (const file of pages.filter((f) => f.endsWith('index.html'))) {
    const html = readFileSync(join(DIST, file), 'utf8');
    const linked = [...html.matchAll(/<link\b[^>]*\brel="stylesheet"[^>]*>/gi)].map(([tag]) => tag.match(/\bhref="(\/[^/"][^"?#]*)/)?.[1]).filter(Boolean);
    const css = [inlineStyles(html), ...linked.map((href) => readFileSync(join(DIST, href), 'utf8'))].join('\n');
    assert.ok(conditions(css).some((c) => UNDER.includes(c)), `${file}: its phones' layout`);
  }
});

test('3. the images are asked at the widths of the same two layouts (`sizes`): no other width of window', { skip }, () => {
  for (const file of readdirSync(DIST, { recursive: true }).map(String).filter((f) => f.endsWith('.html'))) {
    const html = readFileSync(join(DIST, file), 'utf8');
    for (const [, sizes] of html.matchAll(/<(?:img|source)\b[^>]*\ssizes="([^"]*)"/gi)) {
      for (const [condition] of sizes.matchAll(/\((?:min-|max-)?width[^)]*\)/g)) assert.equal(condition, '(min-width: 720px)', `${file}: sizes="${sizes}"`);
    }
  }
});
