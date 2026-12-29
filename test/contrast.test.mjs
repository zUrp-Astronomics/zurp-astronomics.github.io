// What reads on a product page, by its contrast (WCAG): every text laid on the product's colour, and
// the « released » label, 4.5:1 at least; every focus ring drawn on the plate, 3:1 at least with what
// it is drawn on. A colour that is too close is seen by the reader who needs it, not by whoever looks
// at the page: hence a floor here, and never a colour written down.
//
// Run after a build (`## Test` of CLAUDE.md builds first, on the simulator): it reads dist/, the CSS of
// each page cascaded on its elements by test/support.mjs, and measures with src/lib/color.ts.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { JSDOM } from 'jsdom';

import { readConfig } from '../zurp-o-matic/config.mjs';
import { accessibleFill, contrast, onAccent } from '../src/lib/color.ts';
import { styled } from './support.mjs';

const DIST = readConfig(join(import.meta.dirname, '..')).files.dist;
const WIDTHS = [375, 1024];
const TEXT = 4.5;
const RING = 3;

const pages = existsSync(DIST)
  ? readdirSync(DIST, { withFileTypes: true })
      .map((d) => [d.name, join(DIST, d.name, 'index.html')])
      .filter(([, file]) => existsSync(file))
      .map(([slug, file]) => [slug, readFileSync(file, 'utf8')])
      .filter(([, html]) => html.includes('data-repo-link'))
  : [];
const skip = !pages.length && 'no dist/: run the build first';

/** The opaque colours written in a value, `#rrggbb`. */
const colours = (value = '') => [...value.matchAll(/#([0-9a-f]{6}|[0-9a-f]{3})\b/gi)].map(([, h]) => `#${h.length === 3 ? [...h].map((c) => c + c).join('') : h}`);
/** The one opaque colour of a property of `el`. */
const colour = (css, el, property, width) => {
  const found = colours(css.resolved(el, property, width));
  assert.equal(found.length, 1, `${el.className}: ${property} is one opaque colour (${css.resolved(el, property, width)})`);
  return found[0];
};
/** The opaque colours of what lies under `el`: the ground of its nearest ancestor that has one. */
const under = (css, el, width) => {
  for (let up = el.parentElement; up; up = up.parentElement) {
    const found = ['background', 'background-color'].flatMap((p) => colours(css.declared(up, width).has(p) ? css.resolved(up, p, width) : ''));
    if (found.length) return found;
  }
  throw new Error(`nothing opaque under ${el.className || el.tagName}`);
};

test('1. a text on the product\'s colour — the selected tab, the buttons, the arrow of a download, the status label —: 4.5:1 at least in the colours of every product, the default one included (Hydra\'s); a colour that passes is left as it is', { skip }, () => {
  // Basilisk's page has them all; the products whose colour does not pass by itself have few of them on
  // the simulator. So its page, in the colours each page gives itself.
  const { document: doc } = new JSDOM(pages.find(([slug]) => slug === 'basilisk')[1]).window;
  const page = doc.querySelector('.page');
  doc.querySelector('.badges > .badge').className = 'badge badge-wip';
  const kinds = ['.manual-tab[aria-selected="true"]', '.esp-install', '.bench-open', '.bench-close', '.repo-icon', '.badge-wip'];
  let nudged = 0;
  for (const [slug, html] of pages) {
    page.setAttribute('style', new JSDOM(html).window.document.querySelector('.page').getAttribute('style'));
    const css = styled(doc);
    for (const kind of kinds) {
      const el = doc.querySelector(kind);
      assert.ok(el, `${kind}: on the page`);
      for (const width of WIDTHS) {
        const [ground, text, accent] = ['background', 'color', '--z2-accent'].map((p) => colour(css, el, p, width));
        const ratio = contrast(ground, text);
        assert.ok(ratio >= TEXT, `${slug}'s colour, ${kind}: ${text} on ${ground}, ${ratio.toFixed(2)}`);
        if (contrast(accent, onAccent(accent)) >= TEXT) assert.equal(ground, accent.toLowerCase(), `${slug}, ${kind}: the product's own colour`);
        else nudged++;
      }
    }
  }
  assert.ok(nudged, 'a product whose colour does not pass by itself');
  // The red of Kaiju as its own repository writes it, which the simulator does not have.
  const { fill, text } = accessibleFill('#ec2214');
  assert.ok(contrast(fill, text) >= TEXT);
});

test('2. the « released » label, which no product of the simulator wears: 4.5:1 at least', { skip }, () => {
  const { document: doc } = new JSDOM(pages[0][1]).window;
  const label = doc.querySelector('.badges > .badge');
  label.className = 'badge badge-released';
  const css = styled(doc);
  for (const width of WIDTHS) {
    const ratio = contrast(colour(css, label, 'background', width), colour(css, label, 'color', width));
    assert.ok(ratio >= TEXT, ratio.toFixed(2));
  }
});

test('3. the focus ring of everything the keyboard reaches on the plate, with a manual and without: 3:1 at least with what it is drawn on, the plate\'s cream or the black of the bench\'s bar and of a manual\'s title', { skip }, () => {
  const seen = new Set();
  for (const [slug, html] of pages) {
    const { document: doc } = new JSDOM(html).window;
    // No manual of the simulator has one: a link in a title.
    doc.querySelector('[data-manual-text]')?.insertAdjacentHTML('beforeend', '<h2><a class="in-title" href="#x">x</a></h2>');
    const reached = [...doc.querySelectorAll('.sheet :is(a[href], button, iframe, [tabindex]):not([tabindex="-1"]), .sheet [role="tab"]')];
    for (const el of reached) el.setAttribute('data-focused', '');
    const css = styled(doc);
    for (const rule of css.rules) rule.selectors = rule.selectors.map((s) => s.replaceAll(':focus-visible', '[data-focused]'));
    for (const el of reached) {
      const what = el.classList[0] ?? el.tagName.toLowerCase();
      for (const width of WIDTHS) {
        const ring = colour(css, el, 'outline-color', width);
        for (const ground of under(css, el, width)) {
          const ratio = contrast(ring, ground);
          assert.ok(ratio >= RING, `${slug}, ${what}: a ring ${ring} on ${ground}, ${ratio.toFixed(2)}`);
        }
      }
      seen.add(what);
    }
  }
  for (const what of ['repo-tab', 'fab-file', 'repo-link', 'manual-tab', 'manual-panel', 'esp-install', 'bench-open', 'bench-close', 'a', 'in-title']) assert.ok(seen.has(what), `${what}: on a page at least`);
});
