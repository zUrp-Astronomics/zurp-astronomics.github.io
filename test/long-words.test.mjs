// A word longer than the page — a file name of 66 letters, without a space nor a hyphen — in every text of a
// project the page of a product and its tile show: at 320 px, it is cut and holds, where the page would
// hide what sticks out. The ordinary words are never cut for it, those of a table too wide for its frame
// included. The name of the product, short by nature, and the texts of the site are out of it.
//
// Run after a build (`## Test` of CLAUDE.md builds first, on the simulator): it reads dist/, the CSS the
// build wrote cascaded on the page's elements by test/support.mjs. Nothing is laid out here: whether a
// word is cut, and the box it holds in, are read from what the CSS says of each element and of those
// around it.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { JSDOM } from 'jsdom';

import { readConfig } from '../zurp-o-matic/config.mjs';
import { styled } from './support.mjs';

const DIST = readConfig(join(import.meta.dirname, '..')).files.dist;
const skip = !existsSync(join(DIST, 'index.html')) && 'no dist/: run the build first';
const WIDTHS = [320, 719, 720, 1440];
const WORD = 'gizmo'.repeat(13) + 'x';
const open = (file) => new JSDOM(readFileSync(join(DIST, file), 'utf8')).window.document;

/** A manual's text as src/lib/manual.mjs renders one, WORD in each of its elements. */
const MANUAL =
  `<h1>${WORD}</h1><h2>${WORD}</h2><h3>${WORD}</h3><h4>${WORD}</h4><p class="in-p">${WORD} <a href="#x">${WORD}</a> <strong>${WORD}</strong> <code>${WORD}</code> <a href="#x"><code>${WORD}</code></a></p>` +
  `<ul><li>${WORD}<ol><li><p>${WORD}</p></li></ol></li></ul><blockquote><p>${WORD}</p></blockquote>` +
  '<figure tabindex="0"><table><thead><tr><th>Signal</th></tr></thead><tbody><tr><td>ordinary words <code>GPIO</code></td></tr></tbody></table></figure><pre tabindex="0"><code>x</code></pre>';

const INTRINSIC = /^(fit-content|min-content|max-content)/;
const TABLES = /^(TABLE|THEAD|TBODY|TR|TH|TD)$/;
/** Whether the box of `el` may be as wide as its longest word, its container narrower: a flex item, a table, a box sized by what it holds. */
function sizedByWords(css, el, width) {
  const display = css.value(el, 'display', width) ?? '';
  const parent = el.parentElement;
  const row = /flex$/.test(css.value(parent, 'display', width) ?? '') && !/^column/.test(css.value(parent, 'flex-direction', width) ?? 'row');
  return /^inline-|table/.test(display) || TABLES.test(el.tagName) || INTRINSIC.test(css.value(el, 'width', width) ?? '') || ['left', 'right'].includes(css.value(el, 'float', width)) || (row && css.value(el, 'min-width', width) !== '0');
}

/** Why a word longer than the page, written in `el`, would stick out of it in a window of `width` px; null when it holds. */
function sticksOut(css, el, width) {
  const wrap = css.value(el, 'overflow-wrap', width);
  if (!['anywhere', 'break-word'].includes(wrap)) return `overflow-wrap: ${wrap}`;
  const space = css.value(el, 'white-space', width);
  if (![undefined, 'normal'].includes(space)) return `white-space: ${space}`;
  for (let up = el; up.tagName !== 'BODY'; up = up.parentElement) {
    // `break-word` cuts a word in the box it has, and does not make that box narrower than the word.
    if (wrap === 'break-word' && sizedByWords(css, up, width)) return `break-word in ${up.tagName}.${up.className}, as wide as its longest word`;
    const min = css.value(up, 'min-width', width);
    if (![undefined, '0', 'auto'].includes(min)) return `min-width: ${min}`;
    if (css.value(up, 'flex-shrink', width) === '0') return `${up.className} never shrinks`;
    // The columns of the grid it is in: `1fr` alone would be as wide as the word.
    const columns = css.value(up.parentElement, 'grid-template-columns', width);
    if (columns && wrap === 'break-word' && !/minmax\(/.test(columns)) return `grid-template-columns: ${columns}`;
  }
  return null;
}

test('1. every text of a project on the page of a product and on its tile: a word of 66 letters is cut and holds, at every width; the ordinary words are cut between them only', { skip }, () => {
  assert.equal(WORD.length, 66);
  const page = open('basilisk/index.html');
  page.querySelector('[data-manual-text]').innerHTML = MANUAL;
  // The description, which the first tab of Basilisk's manual replaces, is read on a page without a manual.
  const TEXTS = [
    [page, ['.pitch', '.category', '.badge', '.install-version', '.manual-text :is(h1, h2, h3, h4)', '.manual-text .in-p', '.manual-text a', '.manual-text strong', '.manual-text p code', '.manual-text li', '.manual-text li p', '.manual-text blockquote p']],
    [open('unicorn/index.html'), ['.description p', '.pitch', '.category', '.badge']],
    [open('kraken/index.html'), ['.fab-version', '.fab-board h3', '.fab-file']],
    [open('index.html'), ['.tile .tagline']],
  ];
  for (const [doc, selectors] of TEXTS) {
    const css = styled(doc);
    for (const selector of selectors) {
      const found = [...doc.querySelectorAll(selector)];
      assert.ok(found.length, `${selector}: on the page`);
      // Down to the versions of each language, which hold the words.
      for (const el of found.flatMap((x) => [x, ...x.querySelectorAll('[lang]')])) {
        for (const width of WIDTHS) {
          assert.equal(sticksOut(css, el, width), null, `${selector}, ${width} px`);
          for (const [property, usual] of [['word-break', 'normal'], ['hyphens', 'manual'], ['line-break', 'auto']]) assert.ok([undefined, usual].includes(css.value(el, property, width)), `${selector}, ${width} px: ${property}`);
        }
      }
    }
  }
});

test('2. a table of a manual too wide for the page scrolls sideways in its frame, the words of its cells whole: its columns are no narrower than their longest word; a block of code scrolls, its lines as written', { skip }, () => {
  const doc = open('basilisk/index.html');
  const text = doc.querySelector('[data-manual-text]');
  text.innerHTML = MANUAL;
  const css = styled(doc);
  for (const width of WIDTHS) {
    for (const cell of text.querySelectorAll('th, td, td code')) {
      assert.ok([undefined, 'normal', 'break-word'].includes(css.value(cell, 'overflow-wrap', width)), `${width} px: \`anywhere\` would let a column be narrower than a word`);
      assert.ok([undefined, 'normal'].includes(css.value(cell, 'word-break', width)), `${width} px: a word whole`);
    }
    const [table, figure, pre] = ['table', 'figure', 'pre'].map((s) => text.querySelector(s));
    assert.equal(css.value(table, 'table-layout', width), undefined, `${width} px: its columns follow their words`);
    for (const p of ['width', 'max-width']) assert.equal(css.value(table, p, width), undefined, `${width} px: the ${p} of the table`);
    for (const frame of [figure, pre]) assert.equal(css.value(frame, 'overflow-x', width), 'auto', `${width} px: ${frame.tagName} scrolls`);
    assert.equal(css.value(pre, 'white-space', width), undefined, `${width} px: the lines of the code as written`);
  }
});
