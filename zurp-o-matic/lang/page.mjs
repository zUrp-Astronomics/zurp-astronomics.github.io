// The language of a page: the engine's mechanism, which a site calls, as it calls the install tool
// (../install/). A content present in the page in several languages, each version marked with its
// language, shows in ONE: the reader's. The human's rule of 2026-12-04: « on a des sources avec des
// tags langue, un navigateur qui publie sa langue, on affiche ce qu'on a et qui match ».
//
// THE LANGUAGE SHOWN, in this order (the one rule):
//   1. the language the reader chose with the button, when the page has it — kept from page to
//      page and from one visit to the next (localStorage, LANG_STORAGE_KEY);
//   2. else the first language of `navigator.languages` the page has: a tag the page has as is, or
//      one of the same primary language subtag (`fr-FR` is `fr`) — no finer negotiation;
//   3. else the site's default language — the site's choice, given to langHead: the engine has none.
// A content without the language shown shows a language it has: the one it shows without JavaScript
// (the site's default when it has it, else the first it writes). No content disappears for a
// missing translation, and nothing says one is missing. A value written once, without a language,
// is the same in every language: the site renders it as it is, outside the mechanism.
//
// HOW A SITE USES IT (setup/README.md says it step by step; the site keeps the place, the look and
// the texts of the button — the engine gives no component of appearance):
//   - each content written by language — a field of a product written as a table of languages
//     (../catalog/languages.mjs), the files of one name of a manual, a text of its own written so —
//     goes through langVersions: a GROUP, an element with the attributes `group`, and in it, as its
//     direct children, one element per VERSION with its `attrs` (its `lang`; `data-lang-off` on
//     every version but the one shown without JavaScript);
//   - an attribute written by language (the `alt` of an image) goes through langAttributes: its
//     value without JavaScript, and the other languages the script applies;
//   - an output that cannot change with the reader — a <meta>, an image drawn at the build — takes
//     fixedValue: the site's default language, or a language the value has (rule 3 above);
//   - the head of every page holds what langHead gives, AFTER its <title>: a <style> (the versions
//     hidden without JavaScript) and an inline <script> (the language chosen and applied before the
//     first paint — nothing in another language is shown to be replaced —, the button wired), given
//     the languages of the page (pageLangs) and the site's default language;
//   - the button: the site's own elements, `[data-lang-choice="<lang>"]` (a click chooses that
//     language; each gets `aria-pressed`) and/or a `<select data-lang-select>` whose options
//     are the languages; one per language of the page (pageLangs). Changing the language makes no
//     request: every language is already in the page. It sets `<html lang>`, `document.title` (the
//     page's title in that language, when langHead is given one) and keeps the choice; without a
//     storage (a private window, a storage blocked), nothing breaks: the page falls back on the rule.
// WITHOUT JAVASCRIPT the page shows each content in the site's default language, or, for a content
// without it, in the first language it writes; the other versions stay hidden (the <style>).
//
// HOW IT IS SHOWN. The script marks the root (`data-lang-shown`, `lang`) and writes one <style> for the
// language shown: in a group that has it, every version but its own is hidden; in a group without
// it, the version hidden without JavaScript stays hidden. The rules are CSS, in the <head>, so they
// hold from the first paint, whatever is parsed after; they only hide (`display: none`), never set
// how a version shows: its own style stays the site's.
//
// The browser's part (LANG_BOOT) is a text, written as it runs: the site inlines it, and a
// function's text taken by the build could be changed by its bundler. It names no language.

import { LANG_TAG, langEntries } from '../catalog/languages.mjs';

/** The key of the reader's choice in localStorage. */
export const LANG_STORAGE_KEY = 'lang-choice';

/** The attributes of the mechanism: a group, a version hidden without JavaScript, the root marked, the button, an attribute by language. */
export const LANG_ATTRIBUTES = Object.freeze({
  group: 'data-lang-group',
  off: 'data-lang-off',
  root: 'data-lang-shown',
  choice: 'data-lang-choice',
  select: 'data-lang-select',
  values: 'data-lang-attrs',
});

/** The rule that hides, without JavaScript (the root not marked), every version but the one the build shows. */
export const LANG_STYLE = `html:not([${LANG_ATTRIBUTES.root}]) [${LANG_ATTRIBUTES.group}] > [${LANG_ATTRIBUTES.off}]{display:none!important}`;

/**
 * The browser's part, a function of (window, configuration) — `langs`, `defaultLang`, `titles`,
 * `key`, `attributes` (langHead) —, run inline in the <head>: the rule at the top, applied at
 * once. Returns `{ lang(), set(lang) }`. Plain ES5: it runs as the browser reads it.
 */
export const LANG_BOOT = `function (win, cfg) {
  var doc = win.document, root = doc.documentElement, A = cfg.attributes, langs = cfg.langs, current = null;
  var style = doc.createElement('style');
  (doc.head || root).appendChild(style);
  function primary(tag) { return String(tag).split('-')[0].toLowerCase(); }
  function match(tag) {
    if (typeof tag !== 'string' || !tag) return null;
    for (var i = 0; i < langs.length; i++) if (langs[i].toLowerCase() === tag.toLowerCase()) return langs[i];
    for (i = 0; i < langs.length; i++) if (primary(langs[i]) === primary(tag)) return langs[i];
    return null;
  }
  function stored() { try { return win.localStorage.getItem(cfg.key); } catch (e) { return null; } }
  function store(lang) { try { win.localStorage.setItem(cfg.key, lang); } catch (e) {} }
  function preferred() {
    var nav = win.navigator || {}, prefs = nav.languages && nav.languages.length ? nav.languages : nav.language ? [nav.language] : [];
    for (var i = 0; i < prefs.length; i++) { var m = match(prefs[i]); if (m) return m; }
    return null;
  }
  function chosen() { var s = stored(); return (s !== null && langs.indexOf(s) >= 0 ? s : null) || preferred() || cfg.defaultLang; }
  function title(lang) {
    if (!doc.querySelector('title')) return;
    var t = Object.prototype.hasOwnProperty.call(cfg.titles, lang) ? cfg.titles[lang] : Object.prototype.hasOwnProperty.call(cfg.titles, cfg.defaultLang) ? cfg.titles[cfg.defaultLang] : null;
    if (t !== null) doc.title = t;
  }
  function attributes(lang) {
    var els = doc.querySelectorAll('[' + A.values + ']');
    for (var i = 0; i < els.length; i++) {
      var values;
      try { values = JSON.parse(els[i].getAttribute(A.values)); } catch (e) { continue; }
      for (var name in values) {
        var v = values[name], keys = Object.keys(v), pick = v.hasOwnProperty(lang) ? lang : v.hasOwnProperty(cfg.defaultLang) ? cfg.defaultLang : keys[0];
        if (pick != null) els[i].setAttribute(name, v[pick]);
      }
    }
  }
  function controls(lang) {
    var bs = doc.querySelectorAll('[' + A.choice + ']');
    for (var i = 0; i < bs.length; i++) bs[i].setAttribute('aria-pressed', String(bs[i].getAttribute(A.choice) === lang));
    var ss = doc.querySelectorAll('select[' + A.select + ']');
    for (i = 0; i < ss.length; i++) ss[i].value = lang;
  }
  function apply(lang) {
    current = lang;
    var q = '"' + lang + '"';
    root.setAttribute(A.root, lang);
    root.setAttribute('lang', lang);
    style.textContent =
      'html[' + A.root + '] [' + A.group + '~=' + q + '] > :not([lang=' + q + ']){display:none!important}' +
      'html[' + A.root + '] [' + A.group + ']:not([' + A.group + '~=' + q + ']) > [' + A.off + ']{display:none!important}';
    title(lang);
    attributes(lang);
    controls(lang);
  }
  function set(lang) {
    if (langs.indexOf(lang) < 0) return false;
    store(lang);
    apply(lang);
    return true;
  }
  doc.addEventListener('click', function (e) {
    var t = e.target && e.target.closest ? e.target.closest('[' + A.choice + ']') : null;
    if (t) set(t.getAttribute(A.choice));
  });
  doc.addEventListener('change', function (e) {
    var t = e.target;
    if (t && t.matches && t.matches('select[' + A.select + ']')) set(t.value);
  });
  apply(chosen());
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', function () { apply(current); });
  return { lang: function () { return current; }, set: set };
}`;

/** Throws unless `tag` is a language tag (LANG_TAG), naming `what`. */
function assertTag(tag, what) {
  if (typeof tag !== 'string' || !LANG_TAG.test(tag)) throw new Error(`zurp-o-matic: ${what} ${JSON.stringify(tag)} is not a language tag (${LANG_TAG.source})`);
}

/**
 * The language a content written in `langs` shows without JavaScript: the site's default language
 * when it has it, else the first it writes.
 * @param {readonly string[]} langs
 * @param {string} defaultLang
 */
export const shownLang = (langs, defaultLang) => (langs.includes(defaultLang) ? defaultLang : langs[0]);

/**
 * A content written by language, as the page places it: null for a value written once (no
 * language: render it as it is), else its languages, the attributes of its group and its versions,
 * in the order it writes them, each with its value and its attributes (`lang`, and `data-lang-off`
 * when it is not the one shown without JavaScript).
 * @param {unknown} value a field of a product, or any table of languages (`{ <lang>: <value> }`)
 * @param {string} defaultLang the site's default language
 * @returns {null | { langs: string[], group: Record<string, string>, versions: Array<{ lang: string, value: any, shown: boolean, attrs: Record<string, string> }> }}
 */
export function langVersions(value, defaultLang) {
  assertTag(defaultLang, 'the default language');
  const entries = langEntries(value);
  if (entries === null) return null;
  const langs = entries.map(([lang]) => lang);
  const shown = shownLang(langs, defaultLang);
  return {
    langs,
    group: { [LANG_ATTRIBUTES.group]: langs.join(' ') },
    versions: entries.map(([lang, v]) => ({ lang, value: v, shown: lang === shown, attrs: lang === shown ? { lang } : { lang, [LANG_ATTRIBUTES.off]: '' } })),
  };
}

/**
 * The value of an output that cannot change with the reader (a <meta>, an image drawn at the
 * build): a value written once as it is; a table of languages, in the site's default language, or
 * the first it writes.
 * @param {unknown} value
 * @param {string} defaultLang
 */
export function fixedValue(value, defaultLang) {
  assertTag(defaultLang, 'the default language');
  const entries = langEntries(value);
  if (entries === null) return value;
  const shown = shownLang(entries.map(([lang]) => lang), defaultLang);
  return entries.find(([lang]) => lang === shown)[1];
}

/**
 * The attributes of an element some of whose values are written by language (an image's `alt`):
 * each attribute with its value without JavaScript (fixedValue), and, when one is written by
 * language, `data-lang-attrs` — its languages, which the script applies. A value null or
 * undefined is left out.
 * @param {Record<string, unknown>} values attribute → its value, written once or by language
 * @param {string} defaultLang
 * @returns {Record<string, string>}
 */
export function langAttributes(values, defaultLang) {
  const attrs = {};
  const byLang = {};
  for (const [name, value] of Object.entries(values)) {
    if (value === null || value === undefined) continue;
    attrs[name] = String(fixedValue(value, defaultLang));
    const entries = langEntries(value);
    if (entries !== null) byLang[name] = Object.fromEntries(entries.map(([lang, v]) => [lang, String(v)]));
  }
  if (Object.keys(byLang).length) attrs[LANG_ATTRIBUTES.values] = JSON.stringify(byLang);
  return attrs;
}

/**
 * The languages a page holds: those of every value written by language among `values` (any
 * value: one written once adds none), in the order they first appear.
 * @param {Iterable<unknown>} values
 * @returns {string[]}
 */
export function pageLangs(values) {
  const langs = [];
  for (const value of values) for (const [lang] of langEntries(value) ?? []) if (!langs.includes(lang)) langs.push(lang);
  return langs;
}

/** JSON safe inside an inline <script>: no `<` (no `</script>`), no line separator. */
const inlineJson = (v) => JSON.stringify(v).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');

/**
 * What the <head> of a page holds, after its <title>: `style`, the text of a <style> (LANG_STYLE),
 * and `script`, the text of an inline <script> — LANG_BOOT run with the page's languages, the site's
 * default language and the page's title in each language it has one (`titles`, optional).
 * @param {{ langs: readonly string[], defaultLang: string, titles?: Record<string, string> }} page
 * @returns {{ style: string, script: string }}
 */
export function langHead({ langs, defaultLang, titles = {} }) {
  assertTag(defaultLang, 'the default language');
  for (const lang of langs) assertTag(lang, 'a language of the page');
  for (const lang of Object.keys(titles)) assertTag(lang, 'the language of a title');
  const cfg = { langs: [...langs], defaultLang, titles, key: LANG_STORAGE_KEY, attributes: LANG_ATTRIBUTES };
  return { style: LANG_STYLE, script: `(${LANG_BOOT})(window, ${inlineJson(cfg)});` };
}
