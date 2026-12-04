// The behaviour of the manual's tabs in the browser (ticket #137): the script of the product page
// (src/pages/[slug]/index.astro) run on the pages `astro build` wrote in dist/, in a simulated DOM
// (jsdom). Without an anchor the first tab; an anchor opens the panel that holds it, a tab's own
// (`#setup`) or a content's (`#install`, in Setup), at load and when the anchor changes; a click
// selects its tab and writes its anchor in the address; the arrow, Home and End keys move the
// selection, wrapping; only the selected tab is in the Tab order. Behaviour only: no tab's label
// (the vocabulary's, content/site.yml) is read.
//
// The FR/EN button of a product page (ticket #154, src/components/v2/LanguageSwitch.astro,
// src/lib/page-language.mjs), at the end: on the pages of dist/ — which page has it, what each element
// carries in English, the page in French by default — then its script, played the same way.
//
// Run after a build (`## Test` of CLAUDE.md builds first, on the simulator): it reads dist/. Every
// page with a manual is played; Basilisk (a manual, its Setup with the Install block) and Cyclops
// (its Setup holding only the Install block) must be among them, and Kraken (its Assembly tab holding
// only the block of the fabrication files, `#fab`, ticket #156).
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
import { loadBuiltCatalog } from '../zurp-o-matic/catalog/built.mjs';
import { artifactFile } from '../zurp-o-matic/catalog/loader.mjs';
import { withInterpretation } from '../src/lib/catalog-interpretation.mjs';
import { MANUAL_FAB_TAB, MANUAL_INSTALL_TAB, englishContent, fill, inlineMarkdown, readEnglishMarkdown, readMarkdown, siteContent } from '../src/lib/content.mjs';
import { MANUAL_LANGS_SHOWN, manualTabs, manualWords } from '../src/lib/manual.mjs';
import { hasEnglish } from '../src/lib/page-language.mjs';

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
  });
}

// --- The FR/EN button (ticket #154) -----------------------------------------------------------------

const BUILT = existsSync(DIST) ? await loadBuiltCatalog({ root: ROOT }) : { products: [] };
// Each product as the pages read it: with the site's interpretation (src/data/catalog.ts does the same).
const PRODUCTS = Object.fromEntries(BUILT.products.map((p) => [p.slug, withInterpretation(p, (sha256) => readFileSync(artifactFile(ROOT, sha256)))]));
const BILINGUAL = 'basilisk';
// The pages with the button: Basilisk's, and Unicorn's (ticket #156: its sheet writes English, its page
// shows the block of the fabrication files of its release — test/fab.test.mjs, test 10).
const BILINGUALS = [BILINGUAL, 'unicorn'];
const EN = englishContent(ROOT);
const SITE = siteContent(ROOT);
const noDist = !existsSync(join(DIST, BILINGUAL, 'index.html')) && 'no dist/: run the build first';

// Any page of dist/, its inline module scripts run (or not: `scripts: false`, the page without JavaScript).
function openAny(slug, { scripts = true, before = () => {} } = {}) {
  const errors = [];
  const virtualConsole = new VirtualConsole();
  virtualConsole.on('jsdomError', (e) => errors.push(e));
  const dom = new JSDOM(readFileSync(slug === '' ? join(DIST, 'index.html') : pageFile(slug), 'utf8'), {
    url: `${ORIGIN}/${slug}${slug ? '/' : ''}`,
    runScripts: 'outside-only',
    pretendToBeVisual: true,
    virtualConsole,
  });
  const { window } = dom;
  window.Element.prototype.scrollIntoView = function () {};
  window.matchMedia = (media) => ({ matches: false, media, addEventListener() {}, removeEventListener() {} });
  before(window.document);
  if (scripts) for (const script of window.document.querySelectorAll('script[type="module"]:not([src])')) window.eval(`(() => {\n'use strict';\n${script.textContent}\n})();`);
  return { window, doc: window.document, errors };
}

// Every element carrying something of the button: the group, an English text or attribute, a block of one language.
const carriers = (doc) =>
  [...doc.querySelectorAll('*')].filter((el) => el.getAttributeNames().some((n) => n === 'data-en' || n.startsWith('data-en-') || n === 'data-lang-only' || n === 'data-lang-switch'));
const textOf = (el) => el.textContent.replace(/\s+/g, ' ').trim();
// The footer's small line (ticket #166): its French, on every page, and its English, beside it on a page with the button.
const LEGALESE = { fr: textOf(JSDOM.fragment(inlineMarkdown(readMarkdown('footer/legalese.md', ROOT)))), en: textOf(JSDOM.fragment(inlineMarkdown(readEnglishMarkdown('footer/legalese.md', ROOT)))) };

test('L1. the FR/EN button is on the page of a product whose sheet writes an English field — the simulator\'s Basilisk, `taglineEn`, `descriptionEn` and `posterAltEn` without `categoryEn`, like its real sheet, and Unicorn — and on no other page: none of its attributes, no script of it', { skip: noDist }, () => {
  const basilisk = PRODUCTS[BILINGUAL];
  assert.ok(basilisk.taglineEn && basilisk.descriptionEn?.length && basilisk.posterAltEn, 'Basilisk writes taglineEn, descriptionEn and posterAltEn');
  assert.equal(basilisk.categoryEn, undefined, 'and no categoryEn');
  assert.deepEqual(BUILT.products.filter(hasEnglish).map((p) => p.slug).sort(), [...BILINGUALS].sort(), 'the only sheets of the simulator with an English field');
  for (const slug of ['', ...Object.keys(PRODUCTS)]) {
    const { doc } = openAny(slug, { scripts: false });
    const where = `dist/${slug || '.'}/index.html`;
    const switches = doc.querySelectorAll('[data-lang-switch]');
    const scripts = [...doc.querySelectorAll('script')].filter((s) => s.textContent.includes('data-lang-switch'));
    if (BILINGUALS.includes(slug)) {
      assert.equal(switches.length, 1, `${where}: the button`);
      assert.equal(scripts.length, 1, `${where}: its script`);
      assert.deepEqual([...doc.querySelectorAll('.legalese')].map((el) => [el.getAttribute('data-lang-only'), el.hidden, textOf(el)]), [['fr', false, LEGALESE.fr], ['en', true, LEGALESE.en]], `${where}: the footer's small line in French, its English beside it`);
    } else {
      assert.deepEqual(carriers(doc).map((el) => el.outerHTML.slice(0, 80)), [], `${where}: nothing of the button`);
      assert.deepEqual([...doc.querySelectorAll('.legalese')].map(textOf), [LEGALESE.fr], `${where}: the footer's small line, in French only`);
      assert.equal(scripts.length, 0, `${where}: no script of the button`);
    }
  }
  // No route of its own: the pages of dist/ are the home page, one per product, and Basilisk's bench.
  const pages = (dir, at = '') => readdirSync(join(dir, at), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? (e.name === '_astro' ? [] : pages(dir, join(at, e.name))) : e.name.endsWith('.html') ? [join(at, e.name)] : []));
  const expected = ['index.html', ...Object.keys(PRODUCTS).map((s) => join(s, 'index.html'))];
  assert.deepEqual(pages(DIST).filter((f) => !f.includes(`${join('bench', '')}`)).sort(), expected.sort(), 'no page but the home page and the product pages');
  assert.ok(pages(DIST).every((f) => !f.split(/[\\/]/).includes('en')), 'no /en/ route');
});

test('L2. in dist/, each element of Basilisk\'s page carries its English: the interface\'s from content/en.yml (header, badges, titles, the manual\'s tabs, the Install block, footer), `taglineEn` and `posterAltEn` from the sheet; `category`, without `categoryEn`, stays French, marked so; no « About » section (its Overview tab replaces it); the manual\'s texts in their file\'s language, the blocks of one language its Overview\'s two texts', { skip: noDist }, () => {
  const p = PRODUCTS[BILINGUAL];
  const { doc } = openAny(BILINGUAL, { scripts: false });
  const one = (selector) => {
    const all = doc.querySelectorAll(selector);
    assert.equal(all.length, 1, `one ${selector}`);
    return all[0];
  };
  const has = (selector, attribute, value) => assert.equal(one(selector).getAttribute(attribute), value, `${selector} ${attribute}`);
  // The header and the button.
  has('.site-bar .site-head-subtitle', 'data-en', EN.header.subtitle);
  has('.site-bar .site-head-home', 'data-en-aria-label', EN.header.homeLabel);
  has('.site-bar .site-head-plate', 'data-en-alt', EN.header.plateAlt);
  has('[data-lang-switch]', 'data-en-aria-label', EN.product.language.label);
  // The sheet: its English, or its French marked French (the fall-back of `category`).
  has('.mount .poster', 'data-en-alt', p.posterAltEn);
  has('.pitch', 'data-en', p.taglineEn);
  const category = one('.category');
  assert.equal(category.getAttribute('data-en'), null, 'category: no English');
  assert.equal(category.getAttribute('data-en-lang'), 'fr', 'category: French in English');
  assert.equal(textOf(category), p.category.toUpperCase(), 'category: its value');
  assert.equal(doc.querySelector('section.description'), null, 'no « About » section: the Overview tab replaces it');
  // The blocks of one language: Overview's two texts (ticket #163), its only tab written in both, and
  // the footer's small line (ticket #166), French then English.
  assert.deepEqual([...doc.querySelectorAll('[data-lang-only]')].map((el) => [el.closest('[role="tabpanel"]')?.id ?? el.className.split(' ')[0], el.getAttribute('data-lang-only'), el.hasAttribute('data-manual-text')]), [
    ['overview', 'fr', true],
    ['overview', 'en', true],
    ['legalese', 'fr', false],
    ['legalese', 'en', false],
  ], 'the blocks of one language: the texts of Overview, written in both, and the footer\'s small line');
  // The badges.
  has(`.badge-${p.status}`, 'data-en', EN.statuses[p.status]);
  has('.badge-based', 'data-en', fill(EN.product.basedOn, { basedOn: p.basedOn }));
  for (const [kind, stamp] of Object.entries(EN.licences)) {
    const badge = one(`[data-licence="${kind}"]`);
    const label = textOf(badge).split(' · ').pop();
    assert.equal(badge.getAttribute('data-en'), fill(stamp.stamp, { licence: label }), `the ${kind} stamp`);
  }
  // The manual: the tabs' titles and their row's name; its texts keep their file's language.
  has('[role="tablist"]', 'data-en-aria-label', fill(EN.product.manual.label, { product: p.name }));
  for (const tab of doc.querySelectorAll('[role="tab"]')) assert.equal(tab.getAttribute('data-en'), EN.product.manual.tabs[tab.getAttribute('aria-controls')], `the ${tab.id} tab`);
  has('[data-repo-link] [data-en]', 'data-en', EN.product.repoLink);
  const texts = manualTabs(p).flatMap((t) => t.texts.map((x) => [t.id, x.lang]));
  assert.deepEqual([...doc.querySelectorAll('[data-manual-text]')].map((text) => [text.closest('[role="tabpanel"]').id, text.getAttribute('lang')]), texts, 'the texts of the manual: their file\'s language');
  for (const text of doc.querySelectorAll('[data-manual-text]')) {
    assert.ok(!text.getAttributeNames().some((n) => n === 'data-en' || n.startsWith('data-en-')), 'a text of the manual: no English of its own');
  }
  // The Install block.
  const install = EN.product.install;
  has('#install h2', 'data-en', install.title);
  has('#install .install-version', 'data-en', fill(install.version, { tag: p.install.tag }));
  has('.install-esp p', 'data-en', install.esp.intro);
  has('.esp-install', 'data-en', install.esp.button);
  has('.install-bench p', 'data-en', install.bench.intro);
  has('[data-bench]', 'data-en', install.bench.button);
  has('[data-bench-tab] .repo-url', 'data-en', install.bench.tab);
  has('[data-bench-dialog]', 'data-en-aria-label', fill(install.bench.frame, { product: p.name }));
  has('[data-bench-dialog] form button', 'data-en', install.bench.close);
  has('[data-bench-frame]', 'data-en-title', fill(install.bench.frame, { product: p.name }));
  // The footer.
  has('.org-link [data-en]', 'data-en', EN.footer.orgLabel);
  has('.foot em', 'data-en', fill(EN.footer.productLine, { name: SITE.name, affiliation: EN.affiliation, product: p.name }));
  has('.lowtech-link', 'data-en-aria-label', EN.footer.backToTop);
  has('.lowtech-panel', 'data-en-alt', EN.footer.panelAlt);
  has('.lowtech-panel', 'data-en-title', EN.footer.panelTitle);
  assert.deepEqual([...doc.querySelectorAll('.legalese')].map((el) => [el.getAttribute('lang'), el.getAttribute('data-lang-only'), el.hidden, textOf(el)]), [
    [null, 'fr', false, LEGALESE.fr],
    ['en', 'en', true, LEGALESE.en],
  ], 'the footer\'s small line: its French shown, its English beside it, hidden');

  // Nothing forgotten: every text of the body, and every alt, title and aria-label, is carried in
  // English — or is a name (the product's, the organisation's, a version, a licence's full name), a
  // text of the manual (its file's language), the footer's small line (one paragraph per language,
  // checked above), the button's own labels, or the build stamp.
  const exempt = (el) => el.closest('[data-manual-text], .legalese, .lang-switch, .z2-stamp, script, style, h1, .badge-version, .z2-signature, .org-link a');
  const forgotten = [];
  for (const el of doc.body.querySelectorAll('*')) {
    if (exempt(el)) continue;
    const own = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim() && !/^[↗⟶]$/.test(n.textContent.trim()));
    if (own && !el.hasAttribute('data-en') && el.getAttribute('data-en-lang') !== 'fr') forgotten.push(`text of ${el.outerHTML.slice(0, 100)}`);
    for (const attribute of ['alt', 'aria-label', 'title']) {
      if (!el.hasAttribute(attribute) || (attribute === 'title' && el.matches('[data-licence]'))) continue;
      if (!el.hasAttribute(`data-en-${attribute}`) && el.getAttribute('data-en-lang') !== 'fr') forgotten.push(`${attribute} of ${el.outerHTML.slice(0, 100)}`);
    }
  }
  assert.deepEqual(forgotten, [], 'every text of the page has its English');
});

test('L3. the page in French by default — without JavaScript, and with it until the button is pressed: <html lang="fr">, the button hidden without its script, every text in French, the sheet as written; the manual in French, fr then en (MANUAL_LANGS_SHOWN) — the .fr.md of a tab written in both shown, its .en.md hidden —, its texts in their file\'s language', { skip: noDist }, () => {
  const p = PRODUCTS[BILINGUAL];
  assert.deepEqual([...MANUAL_LANGS_SHOWN], ['fr', 'en'], 'the manual\'s languages: French, then English (ticket #163)');
  for (const scripts of [false, true]) {
    const page = openAny(BILINGUAL, { scripts });
    const { doc } = page;
    const how = scripts ? 'with JavaScript, at load' : 'without JavaScript';
    assert.equal(doc.documentElement.lang, 'fr', how);
    assert.equal(doc.querySelector('[data-lang-switch]').hidden, !scripts, `${how}: the button ${scripts ? 'shown' : 'hidden'}`);
    assert.deepEqual([...doc.querySelectorAll('[data-lang] ')].map((b) => b.getAttribute('aria-pressed')), ['true', 'false'], `${how}: French pressed`);
    assert.equal(textOf(doc.querySelector('.pitch')), p.tagline, `${how}: the tagline`);
    assert.equal(doc.querySelector('.mount .poster').getAttribute('alt'), p.posterAlt, `${how}: the poster's alt`);
    assert.equal(textOf(doc.querySelector('.site-bar .site-head-subtitle')), SITE.header.subtitle, `${how}: the header`);
    assert.equal(textOf(doc.querySelector('#install h2')), SITE.product.install.title, `${how}: the Install block`);
    assert.deepEqual([...doc.querySelectorAll('.legalese')].filter((el) => !el.hidden).map(textOf), [LEGALESE.fr], `${how}: the footer's small line`);
    const titles = Object.fromEntries(SITE.product.manual.tabs.map((t) => [t.id, t.title]));
    for (const tab of doc.querySelectorAll('[role="tab"]')) assert.equal(textOf(tab), titles[tab.getAttribute('aria-controls')], `${how}: the ${tab.id} tab`);
    assert.deepEqual([...doc.querySelectorAll('[data-manual-text]')].filter((t) => !t.hidden).map((t) => [t.closest('[role="tabpanel"]').id, t.getAttribute('lang')]), manualTabs(p).filter((t) => t.file).map((t) => [t.id, t.lang]), `${how}: the manual, fr else en`);
    assert.deepEqual(manualTabs(p).filter((t) => t.file).map((t) => t.lang), ['fr', 'fr', 'en'], 'Basilisk: overview in fr (en and fr written), setup in fr (fr alone), usage in en (en alone)');
    assert.deepEqual(page.errors.map((e) => e.message), [], 'no script error');
  }
});

test('L4. the button in the browser: two native buttons (Tab reaches them, Enter and Space press them), the language shown pressed; English shows the page in English without reloading it nor changing its address — <html lang="en">, every text and attribute in English, the French fall-back marked fr, the manual\'s texts in their language —, French gives the page back exactly as it was', { skip: noDist }, () => {
  const p = PRODUCTS[BILINGUAL];
  // A block of one language, as the « About » section of a page with `descriptionEn` has: added to
  // Basilisk's page (which has none, its Overview tab replacing it) before its scripts run.
  const page = openAny(BILINGUAL, {
    before: (doc) => doc.querySelector('.lead').insertAdjacentHTML('afterend', '<section class="probe"><p data-lang-only="fr">Un.</p><p lang="en" data-lang-only="en" hidden>One.</p><p lang="en" data-lang-only="en" hidden>Two.</p></section>'),
  });
  const { doc, window } = page;
  const group = doc.querySelector('[data-lang-switch]');
  const [fr, en] = group.querySelectorAll('button');
  assert.equal(group.getAttribute('role'), 'group');
  for (const b of [fr, en]) {
    assert.equal(b.localName, 'button');
    assert.equal(b.type, 'button', 'a button of the page, submitting nothing');
    assert.ok(!b.disabled && b.tabIndex === 0, 'in the Tab order');
  }
  const atLoad = doc.documentElement.outerHTML;
  window.loadedOnce = true;
  const address = window.location.href;

  en.click();
  assert.equal(doc.documentElement.lang, 'en');
  assert.deepEqual([fr.getAttribute('aria-pressed'), en.getAttribute('aria-pressed')], ['false', 'true'], 'English pressed');
  assert.equal(window.loadedOnce, true, 'the same page: not reloaded');
  assert.equal(window.location.href, address, 'the same address');
  assert.equal(textOf(doc.querySelector('.pitch')), p.taglineEn);
  assert.equal(doc.querySelector('.mount .poster').getAttribute('alt'), p.posterAltEn);
  const category = doc.querySelector('.category');
  assert.equal(textOf(category), p.category.toUpperCase(), 'category, without its English: its French');
  assert.equal(category.getAttribute('lang'), 'fr', 'marked fr');
  assert.equal(textOf(doc.querySelector('.site-bar .site-head-subtitle')), EN.header.subtitle);
  assert.equal(doc.querySelector('.site-bar .site-head-home').getAttribute('aria-label'), EN.header.homeLabel);
  assert.equal(textOf(doc.querySelector(`.badge-${p.status}`)), EN.statuses[p.status]);
  for (const tab of doc.querySelectorAll('[role="tab"]')) assert.equal(textOf(tab), EN.product.manual.tabs[tab.getAttribute('aria-controls')]);
  assert.equal(doc.querySelector('[role="tablist"]').getAttribute('aria-label'), fill(EN.product.manual.label, { product: p.name }));
  assert.equal(textOf(doc.querySelector('#install h2')), EN.product.install.title);
  assert.equal(textOf(doc.querySelector('.esp-install')), EN.product.install.esp.button);
  assert.equal(doc.querySelector('[data-bench-frame]').getAttribute('title'), fill(EN.product.install.bench.frame, { product: p.name }));
  assert.equal(textOf(doc.querySelector('.foot em')), fill(EN.footer.productLine, { name: SITE.name, affiliation: EN.affiliation, product: p.name }));
  assert.equal(doc.querySelector('.lowtech-panel').getAttribute('alt'), EN.footer.panelAlt);
  assert.deepEqual([...doc.querySelectorAll('.legalese')].filter((el) => !el.hidden).map((el) => [el.getAttribute('lang'), textOf(el)]), [['en', LEGALESE.en]], 'the footer\'s small line in English');
  assert.equal(group.getAttribute('aria-label'), EN.product.language.label);
  assert.deepEqual([...doc.querySelectorAll('.probe p')].map((q) => [q.textContent, q.hidden]), [['Un.', true], ['One.', false], ['Two.', false]], 'each block of one language shown in its own');
  // Every element of the page in the language it shows: English everywhere but what stays French
  // (marked fr) and the manual's texts (their file's language).
  for (const el of doc.querySelectorAll('[data-en], [data-en-alt], [data-en-aria-label], [data-en-title]')) {
    const lang = el.closest('[lang]').getAttribute('lang');
    assert.equal(lang, 'en', `${el.outerHTML.slice(0, 80)}: in English`);
  }
  assert.deepEqual([...doc.querySelectorAll('[data-manual-text]')].filter((t) => !t.hidden).map((t) => t.getAttribute('lang')), ['en', 'fr', 'en'], 'the manual\'s texts shown: Overview\'s English, Setup\'s French (its only one), Usage\'s English');

  fr.click();
  assert.equal(doc.documentElement.outerHTML, atLoad, 'French: the page exactly as it was');
  en.click();
  en.click();
  assert.equal(doc.documentElement.lang, 'en', 'pressing the pressed one changes nothing');
  fr.click();
  assert.equal(doc.documentElement.outerHTML, atLoad, 'and back');
  assert.deepEqual(page.errors.map((e) => e.message), [], 'no script error');
});

// --- The manual in both languages (ticket #163) -----------------------------------------------------

/** The words of a file of the manual, as its text on the page shows them. */
const wordsOf = (markdown) => textOf(new JSDOM(manualWords(markdown)).window.document.body);
/** The texts of the manual a visitor sees in each panel (the panels themselves aside): [tab, lang, words]. */
const seen = (doc) => [...doc.querySelectorAll('[data-manual-text]')].filter((t) => !t.hidden).map((t) => [t.closest('[role="tabpanel"]').id, t.getAttribute('lang'), textOf(t)]);
/** What manualTabs says a page in `lang` shows of each tab: its text in `lang`, else its one text. */
const expected = (p, lang) => manualTabs(p).flatMap((t) => {
  const x = t.texts.find((y) => y.only === lang) ?? t.texts.find((y) => y.only === null);
  return x ? [[t.id, x.lang, wordsOf(x.markdown)]] : [];
});

test('L5. a tab written in .fr.md and .en.md on a page with the FR/EN button (Basilisk\'s Overview): both texts in the page, each with its `lang`; in French — without JavaScript, and at load — the French one shown, the English one hidden; English shows the English one and hides the French one, in every tab that has both; French shows them back as they were; nothing requested', { skip: noDist }, () => {
  const p = PRODUCTS[BILINGUAL];
  const overview = manualTabs(p).find((t) => t.id === 'overview');
  assert.deepEqual(overview.texts.map((x) => [x.lang, x.file]), [['fr', '9_Assets/manual/overview.fr.md'], ['en', '9_Assets/manual/overview.en.md']], 'Basilisk\'s Overview is written in both');
  const [fr, en] = overview.texts.map((x) => wordsOf(x.markdown));
  assert.match(fr, /La monture Sony E laisse 18 mm/);
  assert.match(en, /The glass bends to your will; the cold stays outside\./);
  for (const scripts of [false, true]) {
    const page = openAny(BILINGUAL, { scripts });
    const how = scripts ? 'with JavaScript, at load' : 'without JavaScript';
    const blocks = [...page.doc.querySelectorAll('#overview [data-manual-text]')];
    assert.deepEqual(blocks.map((b) => [b.getAttribute('lang'), b.getAttribute('data-lang-only'), b.hidden, textOf(b)]), [
      ['fr', 'fr', false, fr],
      ['en', 'en', true, en],
    ], `${how}: both texts in the page, the French one shown`);
    assert.deepEqual(seen(page.doc), expected(p, 'fr'), `${how}: every tab in French`);
    assert.deepEqual(page.errors.map((e) => e.message), [], 'no script error');
  }
  const page = openAny(BILINGUAL);
  const { doc, window } = page;
  const requests = [];
  window.fetch = (...args) => requests.push(args);
  window.XMLHttpRequest = function () {
    requests.push('xhr');
  };
  const [frButton, enButton] = doc.querySelectorAll('[data-lang-switch] button');
  const atLoad = doc.documentElement.outerHTML;
  enButton.click();
  assert.deepEqual(seen(doc), expected(p, 'en'), 'English: every tab in English, a tab written in one language in it');
  assert.deepEqual(seen(doc).find(([id]) => id === 'overview'), ['overview', 'en', en], 'Overview in English');
  assert.ok(doc.querySelector('#overview [data-manual-text][lang="fr"]').hidden, 'its French hidden');
  frButton.click();
  assert.deepEqual(seen(doc), expected(p, 'fr'), 'French again');
  assert.equal(doc.documentElement.outerHTML, atLoad, 'the page exactly as it was');
  assert.deepEqual(requests, [], 'no request');
  assert.deepEqual(page.errors.map((e) => e.message), [], 'no script error');
});

test('L6. a page without the FR/EN button shows a tab written in .fr.md and .en.md in French only (Kraken\'s Overview), and a tab written in one language in that one (Cyclops), each with its `lang`, no block of one language', { skip: noDist }, () => {
  for (const slug of ['kraken', 'cyclops']) {
    const p = PRODUCTS[slug];
    assert.ok(!hasEnglish(p), `${slug}: no button`);
    const { doc } = openAny(slug, { scripts: false });
    assert.equal(doc.querySelectorAll('[data-lang-only]').length, 0, `${slug}: no block of one language`);
    assert.deepEqual(seen(doc), expected(p, 'fr'), `${slug}: what manualTabs says`);
    assert.equal(doc.querySelectorAll('[data-manual-text]').length, seen(doc).length, `${slug}: no hidden text`);
  }
  const kraken = PRODUCTS.kraken.manual.tabs.find((t) => t.id === 'overview').files;
  assert.deepEqual(kraken.map((f) => f.lang), ['en', 'fr'], 'Kraken\'s Overview is written in both');
  const { doc } = openAny('kraken', { scripts: false });
  const text = textOf(doc.querySelector('#overview [data-manual-text]'));
  assert.equal(doc.querySelector('#overview [data-manual-text]').getAttribute('lang'), 'fr');
  assert.equal(text, wordsOf(kraken.find((f) => f.lang === 'fr').markdown), 'its French');
  assert.ok(!text.includes(wordsOf(kraken.find((f) => f.lang === 'en').markdown).slice(0, 40)), 'not its English');
  assert.deepEqual(seen(openAny('cyclops', { scripts: false }).doc).map(([id, lang]) => [id, lang]), [['overview', 'en'], ['usage', 'en']], 'Cyclops: English only, shown');
});
