// The languages of the site's pages: the engine's mechanism (zurp-o-matic/lang/page.mjs), given what
// the site gives it (src/lib/languages.mjs), on the pages `astro build` wrote in dist/ — the home page
// and every product page —, played in a simulated browser (jsdom, the project's only one: it runs
// the page's inline scripts, the mechanism's in the <head> first, then the page's module scripts; it
// loads no stylesheet and lays nothing out: the heights of the two headers, which test 2 needs, are
// simulated). What a reader sees is computed from the mechanism's own rules (its <style> elements: what
// they hide) and from `hidden`; a version of a text the mechanism hides is not seen.
//
// What is tested: the button of the languages on every page, in the compact bar and, on the home
// page, in the big header, each clickable where the reader is (criterion 2); the language chosen —
// the button's, kept from page to page and from one visit to the next, else the browser's, else
// English, the site's default — and a storage that throws breaks nothing (3); without JavaScript,
// English, and a content without English in the first language it writes (4); the home page in
// English shows no French text of the site, in French no English one (5); a field of a sheet written
// by language or once (6); <html lang> and the title follow
// the language shown (8); one mechanism: no code of the site, in src/ or in dist/, reads the
// browser's language or its storage (9); the guard of dist/ (scripts/lib/check-languages.mjs)
// bites; and the footer of every page, in French and in English: the site's name, the link to the
// organisation, the line in italics and, last, the line of the build stamp, nothing else (12) — the stamp
// without a commit when the build read none (13).
//
// Run after a build (`## Test` of CLAUDE.md builds first, on the simulator): it reads dist/.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { JSDOM, VirtualConsole } from 'jsdom';

import { readConfig } from '../zurp-o-matic/config.mjs';
import { loadBuiltCatalog } from '../zurp-o-matic/catalog/built.mjs';
import { artifactFile } from '../zurp-o-matic/catalog/loader.mjs';
import { LANG_BOOT, LANG_STORAGE_KEY, LANG_STYLE } from '../zurp-o-matic/lang/page.mjs';
import { builtCommit } from '../zurp-o-matic/build-stamp.mjs';
import { stampView } from '../src/lib/build-stamp.mjs';
import { withInterpretation } from '../src/lib/catalog-interpretation.mjs';
import { fill } from '../src/lib/content.mjs';
import { SITE_LANG, SITE_TEXT_LANGS, fixedOf, headOf, pageLangsOf, productLangs, sheetValue, siteTexts } from '../src/lib/languages.mjs';
import { LANGUAGE_READER, langAttributeProblems, langTextProblems, pageLanguageProblems, scriptLanguageProblems, textIn } from '../scripts/lib/check-languages.mjs';
import { cssRules } from '../scripts/lib/check-style.mjs';

const ROOT = join(import.meta.dirname, '..');
const DIST = readConfig(ROOT).files.dist;
const ORIGIN = 'https://site.test';
const noDist = !existsSync(join(DIST, 'index.html')) && 'no dist/: run the build first';

const BUILT = noDist ? { products: [] } : await loadBuiltCatalog({ root: ROOT });
const PRODUCTS = Object.fromEntries(BUILT.products.map((p) => [p.slug, withInterpretation(p, (sha256) => readFileSync(artifactFile(ROOT, sha256)))]));
const T = siteTexts(ROOT);
const HOME = '';

/** The file of a page: '' the home page, else a product's slug. */
const fileOf = (page) => join(DIST, page, 'index.html');

/**
 * A page of dist/ in a simulated browser: `languages`, the browser's (navigator.languages); `stored`,
 * a choice kept by an earlier visit; `throwing`, a storage that throws on every use (a private window,
 * a storage blocked); `js` false, the page without JavaScript; `html`, the page's text instead of its
 * file's. The inline scripts are run in the page's window as a browser does — the classic ones (the
 * mechanism, in the <head>) first, then the module ones —; an error thrown fails the test (`errors`).
 * `heights`: of the elements a selector finds, those a browser would give, in px; else 0, as jsdom does.
 */
function open(page, { languages = ['en-US', 'en'], stored = null, throwing = false, js = true, html = null, heights = {} } = {}) {
  const errors = [];
  const virtualConsole = new VirtualConsole();
  virtualConsole.on('jsdomError', (e) => errors.push(e));
  const dom = new JSDOM(html ?? readFileSync(fileOf(page), 'utf8'), { url: `${ORIGIN}/${page}${page ? '/' : ''}`, runScripts: 'outside-only', pretendToBeVisual: true, virtualConsole });
  const { window } = dom;
  Object.defineProperty(window.navigator, 'languages', { configurable: true, get: () => Object.freeze([...languages]) });
  Object.defineProperty(window.navigator, 'language', { configurable: true, get: () => languages[0] });
  if (stored !== null) window.localStorage.setItem(LANG_STORAGE_KEY, stored);
  if (throwing) {
    for (const name of ['getItem', 'setItem']) {
      window.Storage.prototype[name] = () => {
        throw new window.DOMException('The storage is blocked', 'SecurityError');
      };
    }
  }
  window.Element.prototype.scrollIntoView = function () {};
  window.matchMedia = (media) => ({ matches: false, media, addEventListener() {}, removeEventListener() {} });
  window.ResizeObserver = class {
    observe() {}
  };
  for (const [selector, height] of Object.entries(heights)) Object.defineProperty(window.document.querySelector(selector), 'offsetHeight', { value: height });
  const scripts = [...window.document.querySelectorAll('script:not([src])')];
  if (js) {
    for (const s of scripts.filter((x) => x.type !== 'module')) window.eval(s.textContent);
    for (const s of scripts.filter((x) => x.type === 'module')) window.eval(`(() => {\n'use strict';\n${s.textContent}\n})();`);
  }
  return { dom, window, doc: window.document, errors };
}

/** The selectors the mechanism's rules hide (`display: none`): its <style> elements, the static one and the one of the language shown. */
function hiding(doc) {
  const css = [...doc.querySelectorAll('style')].map((s) => s.textContent).filter((t) => t.includes('data-lang-')).join('');
  return css
    .split('}')
    .filter((r) => r.includes('{') && /display:\s*none/.test(r))
    .map((r) => {
      const head = r.slice(0, r.lastIndexOf('{'));
      return head.slice(head.lastIndexOf('{') + 1).trim();
    })
    .filter((sel) => !sel.startsWith('@') && sel.includes('data-lang-'));
}
/** Whether a reader sees `el`: neither it nor an ancestor `hidden` (unless `byLang`: the mechanism alone), nor hidden by the mechanism. */
function seen(el, rules = hiding(el.ownerDocument), { byLang = false } = {}) {
  for (let e = el; e; e = e.parentElement) {
    if (!byLang && e.hasAttribute('hidden')) return false;
    if (rules.some((sel) => { try { return e.matches(sel); } catch { return false; } })) return false;
  }
  return true;
}
const squash = (t) => t.replace(/\s+/g, ' ').trim();
/** The text a reader sees of `el`. */
function seenText(el) {
  const rules = hiding(el.ownerDocument);
  const walker = el.ownerDocument.createTreeWalker(el, 4);
  const out = [];
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const parent = n.parentElement;
    if (parent.closest('script, style') || !seen(parent, rules)) continue;
    out.push(n.textContent);
  }
  return squash(out.join(''));
}
/** The texts a reader is given by attributes: every alt, aria-label and title of the body. */
const seenAttributes = (doc) => [...doc.body.querySelectorAll('[alt], [aria-label], [title]')].flatMap((el) => ['alt', 'aria-label', 'title'].map((a) => el.getAttribute(a)).filter(Boolean)).map(squash);
/** Plain text of an HTML fragment (a rendered text of content/). */
const plain = (html) => squash(JSDOM.fragment(`<div>${html}</div>`).textContent);

/** The pages of dist/: the home page and each product's. */
const PAGES = [HOME, ...Object.keys(PRODUCTS)];

// --- Criterion 2: the button on every page -------------------------------------------------------------

test('1. the button of the languages is on every page of dist/ — the home page and each product page, whatever its sheet —, one choice per language of the page (`[data-lang-choice]`), EN then FR, on the screen as on the keyboard: in the compact bar, and on the home page in the big header too; a language a sheet adds comes after them', { skip: noDist }, () => {
  // The pages of dist/ are the home page and one per product; a bench (a member's page, served as it is) is not the site's,
  // nor is 404.html, without text nor language (public/404.html, test/not-found.test.mjs).
  const pages = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? (e.name === '_astro' ? [] : pages(join(dir, e.name))) : e.name.endsWith('.html') ? [relative(DIST, join(dir, e.name)).split(sep).join('/')] : []));
  const site = pages(DIST).filter((f) => !f.includes('/bench/') && f !== '404.html');
  assert.deepEqual(site.sort(), PAGES.map((p) => (p ? `${p}/index.html` : 'index.html')).sort(), 'no page but the home page, the product pages and 404.html, no /en/ route');
  for (const page of PAGES) {
    const { doc } = open(page, { js: false });
    const where = `dist/${page || '.'}`;
    const bar = doc.querySelector('.site-bar');
    const switches = [...doc.querySelectorAll('[data-lang-switch]')];
    assert.equal(switches.length, page === HOME ? 2 : 1, `${where}: its buttons of the languages`);
    assert.ok(bar.querySelector('[data-lang-switch]'), `${where}: in the compact bar`);
    if (page === HOME) assert.ok(doc.querySelector('.site-head-full [data-lang-switch]'), `${where}: in the big header`);
    for (const s of switches) {
      assert.deepEqual([...s.querySelectorAll('[data-lang-choice]')].map((b) => [b.localName, b.type, b.getAttribute('data-lang-choice')]), [['button', 'button', 'en'], ['button', 'button', 'fr']], `${where}: English then French, native buttons`);
      assert.deepEqual([...s.querySelectorAll('[data-lang-choice]')].map((b) => b.textContent), ['EN', 'FR'], `${where}: their names`);
      assert.equal(s.querySelector('[tabindex]'), null, `${where}: the keyboard goes through them in the order written`);
    }
  }
  // Nor does a style of the site put them in another order on the screen: a row, or on
  // phones, in the big header, a column (a grid of one), as written.
  const css = [...filesOf(DIST).filter((f) => f.endsWith('.css')).map((f) => readFileSync(f, 'utf8')), ...PAGES.flatMap((p) => [...open(p, { js: false }).doc.querySelectorAll('style')].map((s) => s.textContent))].join('\n');
  const rules = cssRules(css.replace(/\[data-astro-cid-[\w-]+\]/g, '')).filter((r) => r.selectors.some((s) => /\.lang-(switch|option)/.test(s))).flatMap((r) => r.declarations);
  assert.ok(rules.some((d) => d.property === 'display' && d.value === 'flex'), 'the rules of the button, read');
  assert.deepEqual(rules.filter((d) => /^(order|flex-direction|flex-flow|direction|float|grid(-.+)?)$/.test(d.property)), []);
  // A language the site does not write, brought by a sheet, whatever the order the sheet writes them in.
  assert.deepEqual(productLangs({ tagline: { de: 'x', fr: 'x', en: 'x' }, description: { es: 'x' } }), ['en', 'fr', 'de', 'es']);
  assert.deepEqual(pageLangsOf([{ de: 'x', fr: 'x' }]), ['en', 'fr', 'de']);
});

test('2. the home page, in the browser: at the top, a button of the big header is reachable — no ancestor `inert` nor `hidden` — and a click shows the page in its language; after a scroll beyond the fade, the compact bar is no longer inert and its button does the same', { skip: noDist }, async () => {
  // The fade ends at a scroll of the difference of these heights, simulated: 189 px.
  const page = open(HOME, { heights: { '.site-head-full': 301, '.site-bar': 112 } });
  const { doc, window } = page;
  assert.equal(window.scrollY, 0);
  const full = doc.querySelector('.site-head-full [data-lang-choice="fr"]');
  const bar = doc.querySelector('.site-bar');
  assert.equal(full.closest('[inert], [hidden]'), null, 'the big header\'s button: reachable at the top');
  assert.ok(bar.hasAttribute('inert'), 'the compact bar: inert at the top');
  assert.equal(doc.documentElement.lang, 'en');
  full.click();
  assert.equal(doc.documentElement.lang, 'fr', 'a click on FR in the big header: the page in French');
  assert.equal(doc.querySelector('.site-head-full [data-lang-choice="fr"]').getAttribute('aria-pressed'), 'true');
  // Scrolled beyond the end of the fade: the bar shown, live.
  Object.defineProperty(window, 'scrollY', { configurable: true, get: () => 400 });
  window.dispatchEvent(new window.Event('scroll'));
  await new Promise((done) => window.requestAnimationFrame(() => done()));
  assert.ok(!bar.hasAttribute('inert'), 'the compact bar: no longer inert after the scroll');
  const en = bar.querySelector('[data-lang-choice="en"]');
  assert.equal(en.closest('[inert], [hidden]'), null, 'the bar\'s button: reachable');
  en.click();
  assert.equal(doc.documentElement.lang, 'en', 'a click on EN in the compact bar: the page in English');
  assert.deepEqual([...doc.querySelectorAll('[data-lang-choice]')].map((b) => [b.getAttribute('data-lang-choice'), b.getAttribute('aria-pressed')]), [['en', 'true'], ['fr', 'false'], ['en', 'true'], ['fr', 'false']], 'every button says the language shown');
  assert.deepEqual(page.errors.map((e) => e.message), [], 'no script error');
});

// --- Criterion 3: the language chosen ---------------------------------------------------------------------

const RULE = [
  [['en-US', 'en'], 'en'],
  [['fr-FR', 'fr'], 'fr'],
  [['de-DE', 'fr'], 'fr'],
  [['de-DE'], 'en'],
];

test('3. the language shown is the engine\'s rule, the site\'s default English: ["en-US","en"] → EN, ["fr-FR","fr"] → FR, ["de-DE","fr"] → FR, ["de-DE"] → EN — on the home page and on a product page; a storage that throws breaks nothing, the rule applies', { skip: noDist }, () => {
  assert.equal(SITE_LANG, 'en', 'the site\'s default language: English (the human\'s decision of 2026-12-04)');
  for (const page of [HOME, 'basilisk']) {
    for (const throwing of [false, true]) {
      for (const [languages, lang] of RULE) {
        const p = open(page, { languages, throwing });
        const how = `${page || 'home'} ${JSON.stringify(languages)}${throwing ? ', a storage that throws' : ''}`;
        assert.equal(p.doc.documentElement.lang, lang, how);
        assert.equal(p.doc.documentElement.getAttribute('data-lang-shown'), lang, how);
        assert.equal(seenText(p.doc.querySelector('.site-bar .site-head-subtitle')), T[lang].site.header.subtitle, `${how}: the header in it`);
        assert.deepEqual(p.errors.map((e) => e.message), [], `${how}: no script error`);
      }
    }
  }
  // With a storage that throws, the button still shows the language chosen — only, not kept.
  const p = open('basilisk', { throwing: true });
  p.doc.querySelector('[data-lang-choice="fr"]').click();
  assert.equal(p.doc.documentElement.lang, 'fr', 'the button works without a storage');
  assert.deepEqual(p.errors.map((e) => e.message), []);
});

test('4. a choice made with the button wins over the browser\'s language, on the other pages and at the next visits: kept in the storage the mechanism reads', { skip: noDist }, () => {
  const first = open(HOME, { languages: ['en-US', 'en'] });
  assert.equal(first.doc.documentElement.lang, 'en');
  first.doc.querySelector('.site-head-full [data-lang-choice="fr"]').click();
  const kept = first.window.localStorage.getItem(LANG_STORAGE_KEY);
  assert.equal(kept, 'fr', 'the choice kept');
  for (const page of ['basilisk', 'kaiju', HOME]) {
    const next = open(page, { languages: ['en-US', 'en'], stored: kept });
    assert.equal(next.doc.documentElement.lang, 'fr', `${page || 'home'}: the choice, not the browser's English`);
    assert.equal(seenText(next.doc.querySelector('.site-bar .site-head-subtitle')), T.fr.site.header.subtitle);
  }
  // A choice of a language the page does not hold is not one: the rule applies.
  assert.equal(open('basilisk', { languages: ['fr'], stored: 'xx' }).doc.documentElement.lang, 'fr');
});

// --- Criterion 4: without JavaScript ----------------------------------------------------------------------

test('5. without JavaScript, every page is in English, the site\'s default — <html lang="en">, each group of versions showing its English, or, without one, the first language it writes (Basilisk\'s Setup tab, French only, in French) —, every attribute in English; the button of the languages, which can do nothing, is not shown', { skip: noDist }, () => {
  for (const page of PAGES) {
    const { doc } = open(page, { js: false });
    const where = `dist/${page || '.'}`;
    assert.equal(doc.documentElement.lang, 'en', where);
    assert.ok(!doc.documentElement.hasAttribute('data-lang-shown'), `${where}: the mechanism has not run`);
    assert.ok(hiding(doc).includes(LANG_STYLE.slice(0, LANG_STYLE.indexOf('{'))), `${where}: the mechanism's rule without JavaScript`);
    for (const group of doc.querySelectorAll('[data-lang-group]')) {
      const langs = group.getAttribute('data-lang-group').split(' ');
      const want = langs.includes('en') ? 'en' : langs[0];
      const rules = hiding(doc);
      const shown = [...group.children].filter((v) => seen(v, rules, { byLang: true })).map((v) => v.getAttribute('lang'));
      assert.deepEqual(shown, [want], `${where}: ${group.outerHTML.slice(0, 100)}`);
    }
    for (const el of doc.querySelectorAll('[data-lang-attrs]')) {
      for (const [name, values] of Object.entries(JSON.parse(el.getAttribute('data-lang-attrs')))) {
        assert.equal(squash(el.getAttribute(name)), squash(values.en ?? Object.values(values)[0]), `${where}: ${name} of ${el.outerHTML.slice(0, 80)}`);
      }
    }
  }
  const { doc } = open('basilisk', { js: false });
  const setup = doc.querySelector('#setup [data-manual-text]');
  assert.equal(setup.getAttribute('lang'), 'fr');
  assert.ok(seen(setup, hiding(doc), { byLang: true }), 'a tab in French only: shown in French');
  assert.match(setup.textContent, /Avant d'installer/, 'its French text');
  // The button, hidden without JavaScript: a rule of the site's styles (dist/_astro/, or the page's own), on the root the mechanism marks.
  const css = readdirSync(join(DIST, '_astro')).filter((f) => f.endsWith('.css')).map((f) => readFileSync(join(DIST, '_astro', f), 'utf8')).join('') + [...doc.querySelectorAll('style')].map((s) => s.textContent).join('');
  assert.match(css, /html:not\(\[data-lang-shown\]\) \.lang-switch(\[data-astro-cid-[\w-]+\])?\{display:none\}/, 'the button hidden without JavaScript');
});

// --- Criterion 5: the home page in English, and in French --------------------------------------------------

/** Every leaf text of a parsed YAML document. */
const leaves = (v) => (Array.isArray(v) ? v.flatMap(leaves) : v && typeof v === 'object' ? Object.values(v).flatMap(leaves) : typeof v === 'string' ? [v] : []);
/**
 * The texts of the site in `lang` a page may show that the other language does not say: the leaves of
 * the site's texts (siteTexts) — content/site.yml, catalog.yml, licences.yml and en.yml, the prose
 * of content/ — of one language that are not also texts of the other, of at least two words or a
 * single word of five letters or more (a name is the same in both, a short word may be either).
 */
function ownTexts(lang) {
  const other = lang === 'fr' ? 'en' : 'fr';
  const texts = (l) => {
    const { site, sections, statuses, licences, tabs, prose } = T[l];
    const { org, ...rest } = site;
    return [...leaves(rest), ...Object.values(sections), ...Object.values(statuses), licences.software.unrecognised, ...Object.values(tabs), plain(prose.pitch), ...prose.manifesto.map(plain)]
      .map(squash)
      .filter((t) => !t.includes('{{'));
  };
  const theirs = new Set(texts(other));
  return [...new Set(texts(lang))].filter((t) => !theirs.has(t) && (/\s/.test(t) || t.length >= 5));
}

/** The texts of the site in the other language than `lang` a reader of `lang` sees on a page: what a missing translation leaves. */
const foreign = (doc, lang) => {
  const text = seenText(doc.body);
  const attributes = seenAttributes(doc);
  return ownTexts(lang === 'fr' ? 'en' : 'fr').filter((t) => text.includes(t) || attributes.includes(t));
};

test('6. the home page in English shows no French text of the site, and the English of #166 — the tagline, the pitch, the manifesto and its title, the catalog\'s title, the titles of the sections, the texts of the interface, the alternative texts, the footer —; in French, no English text of the site, and its French; a translation removed from the page is caught', { skip: noDist }, () => {
  const expected = (lang) => {
    const { site, sections, prose } = T[lang];
    const shelves = new Set(BUILT.products.map((p) => p.section));
    return {
      text: [site.tagline, plain(prose.pitch), site.home.manifestoTitle, ...prose.manifesto.map(plain), site.home.catalogTitle, ...Object.entries(sections).filter(([id]) => shelves.has(id)).map(([, t]) => t), site.header.subtitle, site.footer.orgLabel, site.signature].map(squash),
      attributes: [site.home.posterAlt, site.header.homeLabel, site.language.label].map(squash),
    };
  };
  for (const [languages, lang] of [[['en-US', 'en'], 'en'], [['fr-FR', 'fr'], 'fr']]) {
    const page = open(HOME, { languages });
    assert.equal(page.doc.documentElement.lang, lang);
    assert.deepEqual(foreign(page.doc, lang), [], `the home page in ${lang}: no text of the other language`);
    const text = seenText(page.doc.body);
    const attributes = seenAttributes(page.doc);
    const want = expected(lang);
    assert.deepEqual(want.text.filter((t) => !text.includes(t)), [], `the home page in ${lang}: its texts`);
    assert.deepEqual(want.attributes.filter((t) => !attributes.includes(t)), [], `the home page in ${lang}: its alternative texts and names`);
    assert.deepEqual(page.errors.map((e) => e.message), []);
  }
  // The ones that are of the sheets: Wraith's tagline, written by language, in the reader's; Kaiju's, written once, in both.
  for (const [languages, lang] of [[['en'], 'en'], [['fr'], 'fr']]) {
    const tile = open(HOME, { languages }).doc.querySelector('a.tile[href="/wraith/"] .tagline');
    assert.equal(seenText(tile), squash(PRODUCTS.wraith.tagline[lang]), `Wraith's tile in ${lang}`);
  }
  // Removed, the English of a text of the page — the group back to its French alone — shows French in English: caught.
  const html = readFileSync(fileOf(HOME), 'utf8');
  const title = T.en.site.home.catalogTitle;
  const mutated = html.replace(new RegExp(`<span[^>]*\\bdata-lang-group="en fr"[^>]*><span lang="en">${title}</span><span lang="fr" data-lang-off>([^<]*)</span></span>`), '$1');
  assert.notEqual(mutated, html, 'the catalog\'s title, a group of the mechanism in the page');
  assert.deepEqual(foreign(open(HOME, { html: mutated }).doc, 'en'), [T.fr.site.home.catalogTitle], 'a translation removed: its French shown in English, named');
});

// --- Criterion 6: the fields of a sheet ---------------------------------------------------------------------

test('7. a field of a sheet on its page: written by language (Wraith: `tagline`, `description` — one paragraph in French, two in English — and `posterAlt`; Basilisk: `tagline`, `description`, `posterAlt`; Unicorn: `tagline`, `category`, `description`), each language its own; written once (Basilisk\'s `category`, Unicorn\'s `posterAlt`, Kaiju\'s fields), as written in both', { skip: noDist }, () => {
  const { wraith, basilisk, unicorn, kaiju } = PRODUCTS;
  assert.ok(wraith.tagline.fr && wraith.tagline.en && wraith.description.fr && wraith.description.en && wraith.posterAlt.fr, 'Wraith writes by language');
  assert.ok(basilisk.tagline.fr && basilisk.tagline.en && basilisk.description.fr && basilisk.description.en && basilisk.posterAlt.fr && basilisk.posterAlt.en && typeof basilisk.category === 'string', 'Basilisk writes by language, its category once');
  assert.ok(unicorn.tagline.fr && unicorn.tagline.en && unicorn.category.fr && unicorn.category.en && unicorn.description.fr && unicorn.description.en && typeof unicorn.posterAlt === 'string', 'Unicorn writes by language, its posterAlt once');
  for (const lang of ['fr', 'en']) {
    const doc = (page) => open(page, { languages: [lang] }).doc;
    const w = doc('wraith');
    assert.equal(seenText(w.querySelector('.lead .pitch')), squash(wraith.tagline[lang]), `Wraith ${lang}: tagline`);
    const paragraphs = [...w.querySelectorAll('section.description p')].filter((p) => seen(p)).map((p) => squash(p.textContent));
    assert.deepEqual(paragraphs, wraith.description[lang].map(squash), `Wraith ${lang}: its description, as many paragraphs as written`);
    assert.equal(squash(w.querySelector('.mount .poster').getAttribute('alt')), squash(wraith.posterAlt[lang]), `Wraith ${lang}: the poster's alt`);
    const b = doc('basilisk');
    assert.equal(seenText(b.querySelector('.lead .pitch')), squash(basilisk.tagline[lang]), `Basilisk ${lang}: tagline`);
    assert.equal(squash(b.querySelector('.mount .poster').getAttribute('alt')), squash(basilisk.posterAlt[lang]), `Basilisk ${lang}: the poster's alt`);
    assert.equal(seenText(b.querySelector('.category')), basilisk.category.toUpperCase(), `Basilisk ${lang}: its category, written once`);
    const u = doc('unicorn');
    assert.equal(seenText(u.querySelector('.lead .pitch')), squash(unicorn.tagline[lang]), `Unicorn ${lang}: tagline`);
    assert.equal(seenText(u.querySelector('.category')), unicorn.category[lang].toUpperCase(), `Unicorn ${lang}: category`);
    assert.deepEqual([...u.querySelectorAll('section.description p')].filter((p) => seen(p)).map((p) => squash(p.textContent)), unicorn.description[lang].map(squash), `Unicorn ${lang}: description`);
    assert.equal(squash(u.querySelector('.mount .poster').getAttribute('alt')), squash(unicorn.posterAlt), `Unicorn ${lang}: the poster's alt, written once`);
    const k = doc('kaiju');
    assert.equal(seenText(k.querySelector('.lead .pitch')), squash(kaiju.tagline), `Kaiju ${lang}: written once, as written`);
    assert.equal(k.querySelector('.lead .pitch [data-lang-group]'), null, 'and no group of versions');
  }
  // The meta description, which cannot change with the reader: the English, or the value written once.
  const meta = (page) => new JSDOM(readFileSync(fileOf(page), 'utf8')).window.document.querySelector('meta[name="description"]').getAttribute('content');
  assert.equal(squash(meta('wraith')), squash(wraith.tagline.en));
  assert.equal(squash(meta('basilisk')), squash(basilisk.tagline.en));
  assert.equal(squash(meta('kaiju')), squash(kaiju.tagline));
  assert.equal(fixedOf(sheetValue(basilisk, 'tagline')), basilisk.tagline.en);
});

// --- Criterion 8: <html lang> and the title -------------------------------------------------------------------

test('8. <html lang> and document.title follow the language shown — the title the page gives the mechanism in each of its languages —, without reloading the page nor changing its address, and without a request', { skip: noDist }, () => {
  for (const page of [HOME, 'basilisk']) {
    const p = open(page, { languages: ['de-DE'] });
    const { doc, window } = p;
    const requests = [];
    window.fetch = (...args) => requests.push(args);
    window.XMLHttpRequest = function () {
      requests.push('xhr');
    };
    const title = page === HOME ? { en: T.en.site.name, fr: T.fr.site.name } : { en: fill(T.en.site.product.title, { product: PRODUCTS[page].name }), fr: fill(T.fr.site.product.title, { product: PRODUCTS[page].name }) };
    const address = window.location.href;
    window.loaded = true;
    assert.equal(doc.documentElement.lang, 'en');
    assert.equal(doc.title, title.en);
    for (const lang of ['fr', 'en', 'fr']) {
      doc.querySelector(`.site-bar [data-lang-choice="${lang}"]`).click();
      assert.equal(doc.documentElement.lang, lang, `${page || 'home'}: <html lang> ${lang}`);
      assert.equal(doc.title, title[lang], `${page || 'home'}: the title in ${lang}`);
      assert.equal(seenText(doc.querySelector('.site-bar .site-head-subtitle')), T[lang].site.header.subtitle);
    }
    assert.equal(window.location.href, address, 'the same address');
    assert.equal(window.loaded, true, 'the same page');
    assert.deepEqual(requests, [], 'no request');
    // The head the page holds: the mechanism given the page's title in each of its languages.
    const script = [...doc.querySelectorAll('head script:not([src])')].find((s) => s.textContent.startsWith(`(${LANG_BOOT})`));
    assert.equal(script.textContent, headOf(SITE_TEXT_LANGS, title).script, `${page || 'home'}: the mechanism, as langHead gives it`);
    assert.deepEqual(p.errors.map((e) => e.message), []);
  }
});

// --- Criterion 9: one mechanism -----------------------------------------------------------------------------

/** Every file of a folder, its path relative to the repository. */
const filesOf = (dir) => readdirSync(dir, { withFileTypes: true, recursive: true }).filter((e) => e.isFile()).map((e) => join(e.parentPath ?? e.path, e.name));

test('9. one mechanism of languages, the engine\'s: no code of the site in src/ reads the browser\'s language or writes its storage; in dist/, the one inline script that does is the mechanism\'s, as langHead gives it — every other script of a page, and every file of dist/_astro/, reads neither; the mechanism of ticket #154 is gone', { skip: noDist }, () => {
  const src = filesOf(join(ROOT, 'src')).filter((f) => LANGUAGE_READER.test(readFileSync(f, 'utf8')));
  assert.deepEqual(src.map((f) => relative(ROOT, f)), [], 'src/: no reader of the browser\'s language or of its storage');
  assert.ok(!existsSync(join(ROOT, 'src', 'lib', 'page-language.mjs')), 'the mechanism of ticket #154 is gone');
  for (const page of PAGES) {
    const doc = new JSDOM(readFileSync(fileOf(page), 'utf8')).window.document;
    const readers = [...doc.querySelectorAll('script:not([src])')].filter((s) => LANGUAGE_READER.test(s.textContent));
    assert.equal(readers.length, 1, `dist/${page || '.'}: one inline script reads them`);
    assert.ok(readers[0].textContent.startsWith(`(${LANG_BOOT})(window, `) && readers[0].closest('head'), `dist/${page || '.'}: the mechanism's, in the <head>`);
    assert.equal(doc.querySelectorAll('[data-en], [data-lang-only]').length, 0, `dist/${page || '.'}: nothing of the FR/EN button of ticket #154`);
  }
  const astro = filesOf(join(DIST, '_astro')).filter((f) => /\.m?js$/.test(f));
  assert.ok(astro.length > 0, 'dist/_astro/ holds the pages\' scripts');
  assert.deepEqual(scriptLanguageProblems(astro.map((f) => ({ rel: relative(DIST, f), text: readFileSync(f, 'utf8') }))), []);
  // The guard bites: a script of the site reading the storage, in a page or in dist/_astro/.
  assert.match(scriptLanguageProblems([{ rel: '_astro/x.js', text: 'localStorage.setItem("lang", "fr")' }]).join(), /dist\/_astro\/x\.js reads the browser's language or its storage/);
  assert.match(scriptLanguageProblems([{ rel: '_astro/y.js', text: 'const l = navigator.language;' }]).join(), /dist\/_astro\/y\.js/);
});

// --- The guard of dist/ (scripts/lib/check-languages.mjs) ------------------------------------------------------

test('10. the guard of the languages of a page bites: <html lang> not the default, the mechanism missing or given other languages, a language held and not given, a button missing, out of the bar, proposing other languages or pressed otherwise, an attribute of ticket #154, another script reading the storage', () => {
  const langs = ['fr', 'en'];
  const titles = { fr: 'Gizmo', en: 'Gizmo' };
  const head = headOf(langs, titles);
  const button = (place = 'bar', choices = langs, pressed = SITE_LANG) =>
    `<div class="lang-switch lang-switch-${place}" role="group" aria-label="Page language" data-lang-switch>${choices.map((l) => `<button type="button" lang="${l}" data-lang-choice="${l}" aria-pressed="${l === pressed}">${l.toUpperCase()}</button>`).join('')}</div>`;
  const doc = ({ lang = 'en', script = head.script, style = head.style, bar = button(), body = '' } = {}) =>
    `<!doctype html><html lang="${lang}"><head><title>Gizmo</title><style>${style}</style><script>${script}</script></head><body><header class="site-head site-bar"><div class="z2-container"><p>x</p></div>${bar}</header><main>${body}<span data-lang-group="fr en"><span lang="fr" data-lang-off>Bonjour</span><span lang="en">Hello</span></span></main></body></html>`;
  const problems = (html, expected = {}) => pageLanguageProblems(html, { where: 'dist/x', langs, titles, switches: 1, ...expected }).join('\n');
  assert.equal(problems(doc()), '');
  assert.match(problems(doc({ lang: 'fr' })), /<html lang> is "fr", expected "en"/);
  assert.match(problems(doc({ script: '' })), /0 inline <script> of the mechanism of languages/);
  assert.match(problems(doc({ script: headOf(['en'], titles).script })), /found one given \{"langs":\["en"\]/);
  assert.match(problems(doc({ script: headOf(langs, { fr: 'Autre', en: 'Gizmo' }).script })), /0 inline <script> of the mechanism of languages/, 'the titles too');
  assert.match(problems(doc({ style: '' })), /0 <style> of the mechanism of languages/);
  assert.match(problems(doc({ body: '<span data-lang-group="de en"><span lang="de" data-lang-off>Hallo</span><span lang="en">Hello</span></span>' })), /holds de, which the mechanism is not given/);
  assert.match(problems(doc({ body: `<img alt="x" data-lang-attrs="${JSON.stringify({ alt: { es: 'x' } }).replace(/"/g, '&quot;')}">` })), /holds es/);
  assert.match(problems(doc({ bar: '' })), /0 button\(s\) of the languages \[data-lang-switch\], expected 1[\s\S]*no button of the languages in the compact bar/);
  assert.match(problems(doc({ bar: '', body: button() })), /no button of the languages in the compact bar/);
  assert.match(problems(doc({ bar: button('bar', ['en']) })), /proposes \["en"\], the page holds \["fr","en"\]/);
  assert.match(problems(doc({ bar: button('bar', langs, 'fr') })), /the fr choice's aria-pressed is "true", expected "false"/);
  assert.match(problems(doc({ bar: button().replace(' role="group"', '') })), /has role null, expected "group"/);
  assert.match(problems(doc({ bar: button().replace(/ type="button"/, '') })), /the fr choice is not a <button type="button">/);
  assert.match(problems(doc({ body: '<a data-lang-choice="fr">FR</a>' })), /1 choice\(s\) of a language \[data-lang-choice\] outside a button of the languages/);
  assert.match(problems(doc({ body: '<p data-en="Hello">Bonjour</p>' })), /1 element\(s\) carry an attribute of the FR\/EN button of ticket #154/);
  assert.match(problems(doc({ body: '<div data-lang-only="fr"></div>' })), /attribute of the FR\/EN button of ticket #154/);
  assert.match(problems(doc({ body: '<script type="module">localStorage.setItem("l", "fr")</script>' })), /an inline <script> other than the mechanism's reads the browser's language or its storage/);
  assert.match(problems(doc(), { switches: 2 }), /1 button\(s\) of the languages \[data-lang-switch\], expected 2/);
});

test('11. the guard of a text and of an attribute by language (langTextProblems, langAttributeProblems): one group, its languages in order, each version saying its language\'s text, all but the one shown without JavaScript `data-lang-off`; an attribute\'s value in English and its languages in `data-lang-attrs`', () => {
  const group = '<span data-lang-group="fr en"><span lang="fr" data-lang-off>Bonjour</span><span lang="en">Hello</span></span>';
  const value = { fr: 'Bonjour', en: 'Hello' };
  assert.deepEqual(langTextProblems(group, value), []);
  assert.deepEqual(langTextProblems('Hello', 'Hello'), [], 'a text written once, as it is');
  assert.match(langTextProblems('Hello', value).join(), /not one group of the mechanism of languages/);
  assert.match(langTextProblems(group.replace('Hello', 'Hi'), value).join(), /says "Hi" in en, expected "Hello"/);
  assert.match(langTextProblems(group.replace(' data-lang-off', ''), value).join(), /its fr version is shown without JavaScript, expected hidden \(it shows en\)/);
  assert.match(langTextProblems(group.replace('<span lang="en">', '<span lang="en" data-lang-off>'), value).join(), /its en version is hidden without JavaScript, expected shown/);
  assert.match(langTextProblems(group.replace('"fr en"', '"en fr"'), value).join(), /\[data-lang-group="fr en"\] \("en fr"\)/, 'in the order written');
  assert.equal(textIn(`${group} ↗`, 'fr'), 'Bonjour ↗');
  assert.equal(textIn(`${group} ↗`, 'en'), 'Hello ↗');
  const attrs = { alt: 'Hello', 'data-lang-attrs': JSON.stringify({ alt: value }) };
  assert.deepEqual(langAttributeProblems(attrs, { alt: value }), []);
  assert.deepEqual(langAttributeProblems({ alt: 'Hello' }, { alt: 'Hello' }), [], 'written once: no data-lang-attrs');
  assert.match(langAttributeProblems({ ...attrs, alt: 'Bonjour' }, { alt: value }).join(), /alt is "Bonjour", expected "Hello" \(without JavaScript\)/);
  assert.match(langAttributeProblems({ alt: 'Hello' }, { alt: value }).join(), /alt by language null, expected/);
});

// --- The footer ---------------------------------------------------------------------------------------------

/** The page of the engine, which the build stamp links to (zurp-o-matic/build-stamp.mjs, ENGINE_PAGE). */
const ENGINE_PAGE = 'https://zurp-embedded.github.io/zurp-o-matic/';
/** A day `YYYY-MM-DD` as a number of days. */
const dayOf = (date) => Date.parse(`${date}T00:00:00Z`) / 86_400_000;

test('12. the footer of every page holds the site\'s name, the link to https://github.com/zUrp-Astronomics, the site\'s signature in italics and, last, the line of the build stamp: « zurp-o-matic », a link to the engine\'s page in the same tab, « · », the day of the build and « · rev » / « · rév. » with the 7 first characters of the commit built, in French and in English; no phrase with it — neither « Stamped & filed » / « Tamponné & classé », « Scribbled & pinned » / « Griffonné & punaisé », nor the small line (« Built with Astro… keiretsu ») —, nor the Low-Tech & DIY panel and its link back to the top, and no page of dist/ the corner stamp (`z2-stamp`)', { skip: noDist }, () => {
  const ORG = 'https://github.com/zUrp-Astronomics';
  const pages = [HOME, ...BUILT.products.map((p) => p.slug)];
  assert.ok(pages.length > 1, 'the home page and the product pages');
  // The commit built, as the build read it: the same environment (GITHUB_SHA) and the same repository.
  const commit = builtCommit({ root: ROOT });
  const days = new Set();
  for (const page of pages) {
    const doc = new JSDOM(readFileSync(fileOf(page), 'utf8')).window.document;
    const footers = [...doc.querySelectorAll('footer')];
    assert.equal(footers.length, 1, `${page || 'home'}: one footer`);
    const [footer] = footers;
    assert.equal(footer.querySelector('.legalese, .lowtech-link, .lowtech-panel, a[href="#top"], img'), null, `${page || 'home'}: neither the small line nor the panel, nor its link back to the top`);
    assert.doesNotMatch(footer.innerHTML, /keiretsu|Built with|Construit avec|Low-Tech|Tamponn|class[ée]|Stamped|filed|Griffonn|punais|Scribbled|pinned/i, `${page || 'home'}: none of their texts`);
    // One stamp, on the footer's last line: nothing after it.
    const stamps = [...doc.querySelectorAll(`a[href="${ENGINE_PAGE}"]`)];
    assert.equal(stamps.length, 1, `${page || 'home'}: one build stamp, a link to the engine's page`);
    const [stamp] = stamps;
    assert.equal(stamp.textContent, 'zurp-o-matic', `${page || 'home'}: the engine's name alone is the link`);
    assert.equal(stamp.getAttribute('target'), null, `${page || 'home'}: in the same tab`);
    const line = stamp.parentElement;
    assert.ok(line.matches('p.foot-line') && !line.closest('[aria-hidden]'), `${page || 'home'}: a line screen readers read`);
    let last = footer;
    while (last.lastElementChild && last !== line) last = last.lastElementChild;
    assert.equal(last, line, `${page || 'home'}: the stamp's line is the footer's last element`);
    assert.equal(stamp.getAttribute('title'), commit, `${page || 'home'}: the commit in full, as its title`);
    const day = line.textContent.match(/\b(\d{4}-\d{2}-\d{2})\b/)?.[1];
    assert.ok(day, `${page || 'home'}: the day of the build`);
    days.add(day);
  }
  // One day for the whole build, the day of this run's build (UTC): today, or yesterday across midnight.
  assert.equal(days.size, 1, `one day on every page: ${[...days].join(', ')}`);
  const [day] = days;
  const today = dayOf(new Date().toISOString().slice(0, 10));
  assert.ok(dayOf(day) <= today && dayOf(day) >= today - 1, `the day of the build, ${day}`);
  for (const page of pages) {
    for (const lang of SITE_TEXT_LANGS) {
      const { site } = T[lang];
      const footer = open(page, { languages: [lang] }).doc.querySelector('footer');
      const where = `${page || 'home'} in ${lang}`;
      const stamp = footer.querySelector('.foot-line');
      assert.equal(seenText(stamp), `zurp-o-matic · ${day}${commit ? ` · ${lang === 'fr' ? 'rév.' : 'rev'} ${commit.slice(0, 7)}` : ''}`, `${where}: the stamp, in its language`);
      if (page !== HOME && page !== 'wraith') continue;
      assert.equal(seenText(footer.querySelector('.foot-sig')), squash(site.name), `${where}: the site's name`);
      const org = footer.querySelector(`a[href="${ORG}"]`);
      assert.ok(org, `${where}: the link to the organisation`);
      assert.equal(seenText(org.parentElement), squash(`${site.footer.orgLabel} ${site.org.handle}`), `${where}: the link and its label`);
      assert.deepEqual([...footer.querySelectorAll('em')].map(seenText), [squash(site.signature)], `${where}: the line in italics`);
      const lines = [...footer.querySelectorAll('p')].filter((p) => seenText(p));
      assert.equal(lines.length, 4, `${where}: those three lines and the stamp's, nothing more`);
      assert.equal(seenText(footer), squash(lines.map(seenText).join(' ')), `${where}: the four lines, nothing else`);
    }
  }
  // The corner stamp is gone: no page of dist/ holds it.
  const html = filesOf(DIST).filter((f) => f.endsWith('.html'));
  assert.ok(html.length >= pages.length);
  assert.deepEqual(html.filter((f) => readFileSync(f, 'utf8').includes('z2-stamp')), [], 'no corner stamp');
});

test('13. the build stamp without a commit (`rev: null`): the day alone after the engine\'s name — no commit, neither « rev » nor « rév. », no title —, in French and in English; with one, the day, « · rev » / « · rév. » and the short commit', () => {
  const base = { engine: 'zurp-o-matic', page: ENGINE_PAGE, date: '2026-12-07' };
  const none = stampView({ ...base, commit: null, rev: null }, T);
  assert.equal(none.href, ENGINE_PAGE);
  assert.equal(none.engine, 'zurp-o-matic');
  assert.equal(none.title, null, 'no commit in the title');
  assert.equal(none.date, '· 2026-12-07', 'the day alone, the same in both languages');
  const commit = '0123456789abcdef0123456789abcdef01234567';
  const some = stampView({ ...base, commit, rev: commit.slice(0, 7) }, T);
  assert.equal(some.title, commit);
  assert.deepEqual(some.date, { fr: '· 2026-12-07 · rév. 0123456', en: '· 2026-12-07 · rev 0123456' });
});
