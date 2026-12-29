// The behaviour of the manual's tabs in the browser (ticket #137): the script of the product page
// (src/pages/[slug]/index.astro) run on the pages `astro build` wrote in dist/, in a simulated DOM
// (jsdom). Without an anchor the first tab; an anchor opens the panel that holds it, a tab's own
// (`#setup`) or a content's (`#install`, in Setup), at load and when the anchor changes, « back » and
// « forward » included; a click selects its tab and writes its anchor in the address; the arrow, Home
// and End keys move the selection, wrapping, but with Alt, Ctrl or Cmd they are the browser's; only the selected tab is in the Tab order. Behaviour only: no tab's label
// (the vocabulary's, content/site.yml) is read.
//
// The manual in every language it is written in, at the end: the engine's mechanism of languages
// (src/lib/languages.mjs) shows each tab in the reader's language when the tab has it, else in a
// language it has — played the same way (test/languages.test.mjs plays the rest of the mechanism).
//
// The page without JavaScript, last, read from its CSS (test/support.mjs): every panel shown under its
// tab's title, no tab, the GitHub link; and, with JavaScript, nothing of it, from the first paint on.
//
// Run after a build (`## Test` of CLAUDE.md builds first, on the simulator): it reads dist/. Every
// page with a manual is played; Basilisk (a manual, its Setup with the Install block) and Cyclops
// (its Setup holding only the Install block) must be among them, and Kraken (its Assembly tab holding
// only the block of the fabrication files, `#fab`, ticket #156).
//
// The page's scripts written inline are run in the page's window as the browser does — the classic
// one first (the mechanism of languages, in the <head>), then the module ones, each in its own
// scope —; the external ones (ESP Web Tools) are not loaded. jsdom has neither
// `scrollIntoView` nor `matchMedia` nor `ResizeObserver`: all are given as no-ops, the scrolls
// recorded. An error thrown
// by a script, or by one of its listeners, fails the test.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { JSDOM, VirtualConsole } from 'jsdom';

import { readConfig } from '../zurp-o-matic/config.mjs';
import { loadBuiltCatalog } from '../zurp-o-matic/catalog/built.mjs';
import { artifactFile } from '../zurp-o-matic/catalog/loader.mjs';
import { withInterpretation } from '../src/lib/catalog-interpretation.mjs';
import { MANUAL_FAB_TAB, MANUAL_INSTALL_TAB } from '../src/lib/content.mjs';
import { manualTabs, manualWords } from '../src/lib/manual.mjs';
import { inSiteLangs, siteTexts } from '../src/lib/languages.mjs';
import { styled } from './support.mjs';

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

// The page of `slug` loaded at `hash`, its inline scripts run; `languages`, the browser's.
function openPage(slug, hash = '', { languages = ['en-US', 'en'] } = {}) {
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
  Object.defineProperty(window.navigator, 'languages', { configurable: true, get: () => Object.freeze([...languages]) });
  const scrolled = [];
  window.Element.prototype.scrollIntoView = function () {
    scrolled.push(this);
  };
  window.matchMedia = (media) => ({ matches: false, media, addEventListener() {}, removeEventListener() {} });
  window.ResizeObserver = class {
    observe() {}
  };
  const inline = [...window.document.querySelectorAll('script:not([src])')];
  for (const script of inline.filter((x) => x.type !== 'module')) window.eval(script.textContent);
  for (const script of inline.filter((x) => x.type === 'module')) window.eval(`(() => {\n'use strict';\n${script.textContent}\n})();`);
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

const press = (page, target, key, modifiers = {}) => {
  const event = new page.window.KeyboardEvent('keydown', { key, ...modifiers, bubbles: true, cancelable: true });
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

test('0b. dist/ holds a page whose Assembly tab holds the block of the fabrication files: Kraken\'s (ticket #156)', () => {
  assert.ok(SLUGS.includes('kraken'), 'dist/kraken/index.html has no manual');
  const page = openPage('kraken');
  const assembly = page.panels.findIndex((p) => p.contains(page.doc.getElementById('fab')));
  assert.ok(assembly > 0, 'kraken: #fab in a panel, not the first');
  assert.equal(page.panels[assembly].id, MANUAL_FAB_TAB);
});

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

    await t.test('3b. a content\'s anchor at load, #fab: Assembly selected, the block of the fabrication files shown and scrolled to (ticket #156)', (s) => {
      const page = openPage(slug, '#fab');
      const fab = page.doc.getElementById('fab');
      if (!fab) return s.skip(`${slug} has no fabrication files`);
      const assembly = page.panels.findIndex((p) => p.id === MANUAL_FAB_TAB);
      assert.ok(assembly >= 0 && page.panels[assembly].contains(fab), '#fab in the Assembly panel');
      assert.deepEqual(state(page), only(assembly));
      assert.ok(shown(fab), '#fab shown');
      assert.equal(page.scrolled.at(-1), fab, 'scrolled to #fab');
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

    await t.test('7. the keyboard with Alt, Ctrl or Cmd: the key is the browser\'s (Alt or Cmd + Left goes back a page), no tab changes', () => {
      const page = openPage(slug);
      page.tabs[1].click();
      page.tabs[1].focus();
      for (const modifier of ['altKey', 'ctrlKey', 'metaKey']) {
        for (const key of ['ArrowLeft', 'ArrowRight', 'Home', 'End']) {
          const event = press(page, page.tabs[1], key, { [modifier]: true });
          assert.equal(event.defaultPrevented, false, `${modifier} + ${key}: left to the browser`);
          assert.deepEqual(state(page), only(1), `${modifier} + ${key}`);
          assert.equal(page.doc.activeElement, page.tabs[1], `${modifier} + ${key}: the focus`);
        }
      }
      noErrors(page);
    });
  });
}

test('8. « back » after a link of the manual\'s text to another tab: the first tab again on a page opened without an anchor, the anchor\'s own tab otherwise; « forward » opens the link\'s; an anchor that names nothing in the manual changes no tab (Basilisk)', { skip: !SLUGS.includes('basilisk') && 'no dist/: run the build first' }, async () => {
  const go = async (page, move) => {
    const changed = hashChange(page);
    move();
    await changed;
  };
  const start = openPage('basilisk');
  const link = (page) => page.panels[0].querySelector('[data-manual-text] a[href^="#"]');
  const to = start.panels.findIndex((p) => `#${p.id}` === link(start)?.getAttribute('href'));
  assert.ok(to > 0, 'a link of the first tab to another one');
  for (const hash of ['', `#${start.panels[0].id}`, `#${start.panels.find((_, i) => i > 0 && i !== to).id}`]) {
    const page = openPage('basilisk', hash);
    const from = hash ? page.panels.findIndex((p) => `#${p.id}` === hash) : 0;
    await go(page, () => link(page).click());
    assert.deepEqual(state(page), only(to), `from ${hash || 'no anchor'}: the link`);
    await go(page, () => page.window.history.back());
    assert.equal(page.window.location.hash, hash, `from ${hash || 'no anchor'}, back: the address`);
    assert.deepEqual(state(page), only(from), `from ${hash || 'no anchor'}, back`);
    await go(page, () => page.window.history.forward());
    assert.deepEqual(state(page), only(to), `from ${hash || 'no anchor'}, forward`);
    await go(page, () => (page.window.location.hash = '#nothing-here'));
    assert.deepEqual(state(page), only(to), 'an anchor that names nothing');
    noErrors(page);
  }
});

// --- The manual in every language (the engine's mechanism of languages) -----------------------------------

const BUILT = existsSync(DIST) ? await loadBuiltCatalog({ root: ROOT }) : { products: [] };
// Each product as the pages read it: with the site's interpretation (src/data/catalog.ts does the same).
const PRODUCTS = Object.fromEntries(BUILT.products.map((p) => [p.slug, withInterpretation(p, (sha256) => readFileSync(artifactFile(ROOT, sha256)))]));
const noDist = !existsSync(join(DIST, 'basilisk', 'index.html')) && 'no dist/: run the build first';

const textOf = (el) => el.textContent.replace(/\s+/g, ' ').trim();
/** The words of a file of the manual, as its text on the page shows them. */
const wordsOf = (markdown) => textOf(new JSDOM(manualWords(markdown)).window.document.body);
/** The selectors the mechanism hides (its <style> elements). */
const hiding = (doc) =>
  [...doc.querySelectorAll('style')]
    .map((x) => x.textContent)
    .filter((t) => t.includes('data-lang-group'))
    .join('')
    .split('}')
    .filter((r) => /display:\s*none/.test(r))
    .map((r) => r.slice(0, r.indexOf('{')).trim());
/** Whether the mechanism shows `el` (none of its rules hides it or an ancestor). */
const shownByLang = (el) => {
  const rules = hiding(el.ownerDocument);
  for (let e = el; e; e = e.parentElement) if (rules.some((sel) => e.matches(sel))) return false;
  return true;
};
/** The texts of the manual a reader sees in each panel (the panels themselves aside): [tab, lang, words]. */
const seenTexts = (doc) => [...doc.querySelectorAll('[data-manual-text]')].filter(shownByLang).map((t) => [t.closest('[role="tabpanel"]').id, t.getAttribute('lang'), textOf(t)]);
/** What a reader of `lang` sees of each tab: its file in `lang`, else in English (the site's default), else its first. */
const expected = (p, lang) =>
  manualTabs(p).flatMap((t) => {
    const f = t.files.find((x) => x.lang === lang) ?? t.files.find((x) => x.lang === 'en') ?? t.files[0];
    return f ? [[t.id, f.lang, wordsOf(f.markdown)]] : [];
  });

test('L1. every file of a tab is in the page, each with its `lang`, in one group of the mechanism; a reader of French sees the .fr.md of a tab written in both (Basilisk\'s and Kraken\'s Overview), a reader of English — and a browser in another language, and a page without JavaScript — its .en.md; a tab in one language (Basilisk\'s Setup, French only; Usage, English only) in it for every reader; nothing requested', { skip: noDist }, () => {
  const p = PRODUCTS.basilisk;
  const overview = manualTabs(p).find((t) => t.id === 'overview');
  assert.deepEqual(overview.files.map((x) => [x.lang, x.file]), [['en', '9_Assets/manual/overview.en.md'], ['fr', '9_Assets/manual/overview.fr.md']], 'Basilisk\'s Overview is written in both');
  const [en, fr] = overview.files.map((x) => wordsOf(x.markdown));
  assert.match(fr, /La monture Sony E laisse 18 mm/);
  assert.match(en, /The glass bends to your will; the cold stays outside\./);
  for (const slug of ['basilisk', 'kraken', 'cyclops']) {
    const q = PRODUCTS[slug];
    for (const [languages, lang] of [[['fr-FR', 'fr'], 'fr'], [['en-US', 'en'], 'en'], [['de-DE'], 'en']]) {
      const page = openPage(slug, '', { languages });
      assert.equal(page.doc.documentElement.lang, lang);
      assert.deepEqual(seenTexts(page.doc), expected(q, lang), `${slug}, a reader of ${languages}: every tab in ${lang}, else in the language it has`);
      noErrors(page);
    }
    // Without JavaScript: the site's default, English, or the first language of a tab.
    const bare = new JSDOM(readFileSync(pageFile(slug), 'utf8')).window.document;
    assert.deepEqual(seenTexts(bare), expected(q, 'en'), `${slug}, without JavaScript: English, else the language a tab has`);
    for (const group of bare.querySelectorAll('.manual-texts[data-lang-group]')) {
      assert.deepEqual([...group.children].map((x) => x.getAttribute('lang')), group.getAttribute('data-lang-group').split(' '), `${slug}: one text per language of the group, in order`);
    }
  }
  assert.deepEqual(seenTexts(openPage('basilisk', '', { languages: ['fr'] }).doc).map(([id, lang]) => [id, lang]), [['overview', 'fr'], ['setup', 'fr'], ['usage', 'en']], 'Basilisk in French: Overview\'s French, Setup\'s French (its only), Usage\'s English (its only)');
  assert.deepEqual(seenTexts(openPage('basilisk').doc).map(([id, lang]) => [id, lang]), [['overview', 'en'], ['setup', 'fr'], ['usage', 'en']], 'Basilisk in English: Setup in French, its only language');
  // The button switches them, without a request.
  const page = openPage('basilisk', '', { languages: ['en'] });
  const { doc, window } = page;
  const requests = [];
  window.fetch = (...args) => requests.push(args);
  window.XMLHttpRequest = function () {
    requests.push('xhr');
  };
  doc.querySelector('.site-bar [data-lang-choice="fr"]').click();
  assert.deepEqual(seenTexts(doc), expected(p, 'fr'), 'FR: every tab in French, a tab in one language in it');
  assert.deepEqual(seenTexts(doc).find(([id]) => id === 'overview'), ['overview', 'fr', fr], 'Overview in French');
  doc.querySelector('.site-bar [data-lang-choice="en"]').click();
  assert.deepEqual(seenTexts(doc), expected(p, 'en'), 'EN again');
  assert.deepEqual(requests, [], 'no request');
  noErrors(page);
});

test('L2. #install and #fab are once on a page, each in its tab, whatever the language shown: their anchors open their tab in French as in English', { skip: noDist }, () => {
  for (const [slug, anchor, tab] of [['basilisk', 'install', MANUAL_INSTALL_TAB], ['cyclops', 'install', MANUAL_INSTALL_TAB], ['kraken', 'fab', MANUAL_FAB_TAB]]) {
    for (const languages of [['fr'], ['en']]) {
      const page = openPage(slug, `#${anchor}`, { languages });
      assert.equal(page.doc.querySelectorAll(`#${anchor}`).length, 1, `${slug}: one #${anchor}`);
      const i = page.panels.findIndex((x) => x.id === tab);
      assert.deepEqual(state(page), only(i), `${slug} in ${languages}: #${anchor} opens ${tab}`);
      assert.ok(shown(page.doc.getElementById(anchor)) && shownByLang(page.doc.getElementById(anchor)), `${slug}: #${anchor} shown`);
      noErrors(page);
    }
  }
});

// --- Without JavaScript --------------------------------------------------------------------------------

const PHONE_AND_DESKTOP = [390, 1280];
const TITLES = inSiteLangs(siteTexts(ROOT), (x) => x.tabs);
/** Whether the page's styles, at `width`, show `el`: no ancestor `display: none`, nor `hidden` without a style against it; nor `visibility: hidden`. */
const drawn = (css, el, width) => {
  for (let e = el; e; e = e.parentElement) {
    const display = css.value(e, 'display', width);
    if (display === 'none' || (display === undefined && e.hasAttribute('hidden'))) return false;
  }
  return css.value(el, 'visibility', width) !== 'hidden';
};
const pageOf = (slug) => new JSDOM(readFileSync(pageFile(slug), 'utf8')).window.document;

for (const slug of SLUGS) {
  test(`N1. ${slug}, without JavaScript: every panel shown at 390 and 1280 px, all it holds with it — its text, the Install block, the fabrication files —, under its tab's title, in English; each text in one language; no tab, no arrow; the product's name and the GitHub link`, () => {
    const doc = pageOf(slug);
    const css = styled(doc);
    const manual = doc.querySelector('[data-manual]');
    const panels = [...manual.querySelectorAll('[role="tabpanel"]')];
    assert.deepEqual(panels.map((p) => p.id), manualTabs(PRODUCTS[slug]).map((t) => t.id));
    for (const width of PHONE_AND_DESKTOP) {
      const where = `${width} px`;
      const sees = (el) => drawn(css, el, width);
      for (const panel of panels) {
        const title = panel.firstElementChild;
        assert.equal(title.tagName, 'H2', `${where}, ${panel.id}: its title first`);
        assert.ok(sees(title), `${where}, ${panel.id}: its title shown`);
        assert.equal(textOf([...title.querySelectorAll('[lang]')].find(sees) ?? title), TITLES.en[panel.id], `${where}, ${panel.id}: the tab's own title, in English`);
        // Everything the panel holds, but the other languages of a text and the bench's closed dialog.
        const lost = [...panel.querySelectorAll('*')].filter((el) => !el.closest('[data-lang-off], dialog') && !sees(el));
        assert.deepEqual(lost.map((el) => el.outerHTML.slice(0, 80)), [], `${where}, ${panel.id}: nothing hidden`);
        assert.ok(panel.querySelector('[data-manual-text], [data-install], [data-fab]'), `${panel.id}: a content`);
      }
      for (const id of ['install', 'fab']) if (doc.getElementById(id)) assert.ok(sees(doc.getElementById(id)), `${where}: #${id} shown`);
      for (const group of manual.querySelectorAll('[data-lang-group]')) {
        const langs = group.getAttribute('data-lang-group').split(' ');
        assert.deepEqual([...group.children].filter((v) => css.value(v, 'display', width) !== 'none').map((v) => v.lang), [langs.includes('en') ? 'en' : langs[0]], `${where}: one language of ${group.outerHTML.slice(0, 80)}`);
      }
      for (const dead of manual.querySelectorAll('[role="tablist"], [role="tab"], [data-manual-arrow]')) assert.ok(!sees(dead), `${where}: ${dead.outerHTML.slice(0, 60)}, which does nothing, not shown`);
      for (const kept of ['.manual-name', '[data-repo-link]']) assert.ok(sees(manual.querySelector(kept)), `${where}: ${kept} shown`);
    }
  });

  test(`N2. ${slug}, with JavaScript: from the first paint on — the script of the <head> run, the page's not yet — the first panel alone, no title of a panel, the tabs; the same once the page's script has run`, () => {
    // The head's script marks the root before anything of the body is painted: it stands in the <head>, inline.
    const before = pageOf(slug);
    const marks = [...before.querySelectorAll('head > script:not([src]):not([type])')].filter((s) => s.textContent.includes('data-lang-shown'));
    assert.equal(marks.length, 1, 'the script that marks the root, inline in the <head>, neither deferred nor a module');
    before.documentElement.setAttribute('data-lang-shown', 'en');
    for (const [when, doc] of [['the page\'s script not yet run', before], ['the page\'s script run', openPage(slug).doc]]) {
      const css = styled(doc);
      const panels = [...doc.querySelectorAll('[data-manual] [role="tabpanel"]')];
      for (const width of PHONE_AND_DESKTOP) {
        const where = `${when}, ${width} px`;
        assert.deepEqual(panels.filter((p) => drawn(css, p, width)), [panels[0]], `${where}: the first panel alone`);
        for (const title of doc.querySelectorAll('[data-manual-title]')) assert.ok(!drawn(css, title, width), `${where}: no title of a panel`);
        for (const tab of doc.querySelectorAll('[role="tab"]')) assert.ok(drawn(css, tab, width), `${where}: the tabs`);
      }
    }
  });
}
