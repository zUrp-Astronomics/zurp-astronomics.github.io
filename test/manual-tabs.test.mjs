// The behaviour of the manual's tabs in the browser (ticket #137): the script of the product page
// (src/pages/[slug]/index.astro) run on the pages `astro build` wrote in dist/, in a simulated DOM
// (jsdom). Without an anchor the first tab; an anchor opens the panel that holds it, a tab's own
// (`#setup`) or a content's (`#install`, in Setup), at load and when the anchor changes; a click
// selects its tab and writes its anchor in the address; the arrow, Home and End keys move the
// selection, wrapping; only the selected tab is in the Tab order. Behaviour only: no tab's label
// (the vocabulary's, content/site.yml) is read.
//
// Run after a build (`## Test` of CLAUDE.md builds first, on the simulator): it reads dist/. Every
// page with a manual is played; Basilisk (a manual, its Setup with the Install block) and Cyclops
// (its Setup holding only the Install block) must be among them.
//
// The page's module scripts written inline are run in the page's window, each in its own scope, as
// the browser does; the external ones (ESP Web Tools) are not loaded. jsdom has neither
// `scrollIntoView` nor `matchMedia`: both are given as no-ops, the scrolls recorded. An error thrown
// by a script, or by one of its listeners, fails the test.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { JSDOM, VirtualConsole } from 'jsdom';

import { readConfig } from '../zurp-o-matic/config.mjs';
import { MANUAL_INSTALL_TAB } from '../src/lib/content.mjs';

const ROOT = join(import.meta.dirname, '..');
const DIST = readConfig(ROOT).files.dist;
const ORIGIN = 'https://site.test';

const pageFile = (slug) => join(DIST, slug, 'index.html');
const manualPages = () =>
  existsSync(DIST)
    ? readdirSync(DIST, { withFileTypes: true })
        .filter((d) => d.isDirectory() && existsSync(pageFile(d.name)))
        .filter((d) => new JSDOM(readFileSync(pageFile(d.name), 'utf8')).window.document.querySelector('[data-manual]'))
        .map((d) => d.name)
        .sort()
    : [];

// The page of `slug` loaded at `hash`, its inline scripts run.
function openPage(slug, hash = '') {
  const errors = [];
  const virtualConsole = new VirtualConsole();
  virtualConsole.on('jsdomError', (e) => errors.push(e));
  const dom = new JSDOM(readFileSync(pageFile(slug), 'utf8'), {
    url: `${ORIGIN}/${slug}/${hash}`,
    runScripts: 'outside-only',
    pretendToBeVisual: true,
    virtualConsole,
  });
  const { window } = dom;
  const scrolled = [];
  window.Element.prototype.scrollIntoView = function () {
    scrolled.push(this);
  };
  window.matchMedia = (media) => ({ matches: false, media, addEventListener() {}, removeEventListener() {} });
  const scripts = [...window.document.querySelectorAll('script[type="module"]:not([src])')];
  for (const script of scripts) window.eval(`(() => {\n'use strict';\n${script.textContent}\n})();`);
  const doc = window.document;
  const manual = doc.querySelector('[data-manual]');
  const tabs = [...manual.querySelectorAll('[role="tab"]')];
  const panels = tabs.map((t) => doc.getElementById(t.getAttribute('aria-controls')));
  return { dom, window, doc, manual, tabs, panels, scrolled, errors };
}

// What a visitor sees of the tabs: the selected ones, the shown panels, the tabs in the Tab order.
function state({ tabs, panels }) {
  return {
    selected: tabs.flatMap((t, i) => (t.getAttribute('aria-selected') === 'true' ? [i] : [])),
    shown: panels.flatMap((p, i) => (p.hidden ? [] : [i])),
    inTabOrder: tabs.flatMap((t, i) => (t.getAttribute('tabindex') === '0' ? [i] : [])),
  };
}
const only = (i) => ({ selected: [i], shown: [i], inTabOrder: [i] });

// Shown: neither it nor any of its ancestors is hidden.
const shown = (el) => el.closest('[hidden]') === null;

const press = (page, target, key) => {
  const event = new page.window.KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
  target.dispatchEvent(event);
  return event;
};

// The next `hashchange` of the page; never waited for more than two seconds.
const hashChange = (page) =>
  new Promise((done, fail) => {
    const late = setTimeout(() => fail(new Error('no hashchange within 2 s')), 2000);
    page.window.addEventListener('hashchange', () => done(clearTimeout(late)), { once: true });
  });

const noErrors = (page) => assert.deepEqual(page.errors.map((e) => e.message), [], 'no script error');

const SLUGS = manualPages();

test('0. dist/ holds the pages to play: Basilisk and Cyclops have a manual, the Install block in its Setup tab', () => {
  assert.ok(existsSync(DIST), `${DIST} is missing: build the site first (\`ZURP_CATALOG=simulator npm run build\`)`);
  for (const slug of ['basilisk', 'cyclops']) {
    assert.ok(SLUGS.includes(slug), `dist/${slug}/index.html has no manual`);
    const page = openPage(slug);
    const setup = page.panels.findIndex((p) => p.contains(page.doc.getElementById('install')));
    assert.ok(page.tabs.length > 1, `${slug}: more than one tab`);
    assert.ok(setup > 0, `${slug}: #install in a panel, not the first`);
    assert.equal(page.panels[setup].id, MANUAL_INSTALL_TAB);
  }
});

for (const slug of SLUGS) {
  test(`${slug}: the tabs in the browser`, async (t) => {
    const setupOf = (page) => page.panels.findIndex((p) => p.id === MANUAL_INSTALL_TAB);

    await t.test('1. without an anchor: the first tab selected, its panel the only one shown', () => {
      const page = openPage(slug);
      assert.deepEqual(state(page), only(0));
      noErrors(page);
    });

    await t.test('2. a tab’s anchor at load: that tab selected, its panel the only one shown — every tab', () => {
      const ids = openPage(slug).panels.map((p) => p.id);
      ids.forEach((id, i) => {
        const page = openPage(slug, `#${id}`);
        assert.deepEqual(state(page), only(i), `#${id}`);
        noErrors(page);
      });
    });

    await t.test('3. a content’s anchor at load, #install: Setup selected, the Install block shown and scrolled to', (s) => {
      const page = openPage(slug, '#install');
      const setup = setupOf(page);
      if (setup < 0) return s.skip(`${slug} has no ${MANUAL_INSTALL_TAB} tab`);
      const install = page.doc.getElementById('install');
      assert.deepEqual(state(page), only(setup));
      assert.ok(shown(install), '#install shown');
      assert.equal(page.scrolled.at(-1), install, 'scrolled to #install');
      noErrors(page);
    });

    await t.test('4. a click on another tab: it is selected, only its panel shown, its anchor in the address', () => {
      const page = openPage(slug);
      for (const i of [...page.tabs.keys()].reverse()) {
        page.tabs[i].click();
        assert.deepEqual(state(page), only(i), `click on tab ${i}`);
        assert.equal(page.window.location.hash, `#${page.panels[i].id}`, `click on tab ${i}: the address`);
      }
      noErrors(page);
    });

    await t.test('5. the anchor changes after load: #install, then a manual’s link to another tab', async (s) => {
      const page = openPage(slug);
      const setup = setupOf(page);
      if (setup < 0) return s.skip(`${slug} has no ${MANUAL_INSTALL_TAB} tab`);
      assert.deepEqual(state(page), only(0));
      let changed = hashChange(page);
      page.window.location.hash = '#install';
      await changed;
      assert.deepEqual(state(page), only(setup), '#install opens Setup');
      assert.ok(shown(page.doc.getElementById('install')), '#install shown');
      // A link of the manual's text to a tab other than the selected one, followed as a visitor does.
      const link = [...page.manual.querySelectorAll('[data-manual-text] a[href^="#"]')].find((a) => {
        const i = page.panels.findIndex((p) => `#${p.id}` === a.getAttribute('href'));
        return i >= 0 && i !== setup;
      });
      if (link) {
        const to = page.panels.findIndex((p) => `#${p.id}` === link.getAttribute('href'));
        changed = hashChange(page);
        link.click();
        await changed;
        assert.deepEqual(state(page), only(to), `the link ${link.getAttribute('href')}`);
      }
      noErrors(page);
    });

    await t.test('6. the keyboard: Right from the last goes back to the first, Left from the first to the last, Home and End; only the selected tab in the Tab order', () => {
      const page = openPage(slug);
      const last = page.tabs.length - 1;
      const key = (from, name, to) => {
        page.tabs[from].focus();
        const event = press(page, page.tabs[from], name);
        assert.deepEqual(state(page), only(to), `${name} from tab ${from}`);
        assert.equal(page.doc.activeElement, page.tabs[to], `${name} from tab ${from}: the focus`);
        assert.ok(event.defaultPrevented, `${name}: the page does not scroll`);
        assert.equal(page.window.location.hash, `#${page.panels[to].id}`, `${name} from tab ${from}: the address`);
      };
      key(0, 'ArrowRight', 1);
      key(1, 'ArrowLeft', 0);
      key(0, 'End', last);
      key(last, 'ArrowRight', 0);
      key(0, 'ArrowLeft', last);
      key(last, 'Home', 0);
      // Any other key leaves the tabs alone.
      page.tabs[0].focus();
      assert.equal(press(page, page.tabs[0], 'Enter').defaultPrevented, false);
      assert.deepEqual(state(page), only(0));
      noErrors(page);
    });
  });
}
