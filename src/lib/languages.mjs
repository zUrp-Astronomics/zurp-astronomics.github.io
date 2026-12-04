// The languages of zUrp Astronomics' pages: the site's default language, the engine's mechanism of
// languages given it (zurp-o-matic/lang/page.mjs), the site's own texts in each of its languages,
// and a product's fields as a page shows them.
//
// THE RULE (the engine's, the human's of 2026-12-04: « on a des sources avec des tags langue, un
// navigateur qui publie sa langue, on affiche ce qu'on a et qui match »). Every page holds each
// content in every language it is written in, and the reader sees one: the one they chose with the
// button of the languages (kept from page to page and from one visit to the next), else the first of
// their browser's the page has, else the site's default language, SITE_LANG. A content without that
// language shows one it has: nothing disappears for a missing translation, and nothing says one is
// missing. The mechanism is the engine's, and only the engine's: no code of the site reads the
// browser's language or writes its storage (test/languages.test.mjs).
//
// THE DEFAULT LANGUAGE (SITE_LANG) is English, « le standard mondial » (the human's decision of
// 2026-12-04): the language of a page without JavaScript, of <html lang> before the script runs, of
// what cannot change with the reader (a <meta>, a social card), and of a browser that reads none of
// the page's languages. A content without English shows, without JavaScript, the first language it
// writes (a tab of a manual in `.fr.md` alone shows its French).
//
// THE SITE'S OWN TEXTS are written in French (content/site.yml, catalog.yml, licences.yml, the `.md`
// prose files) and in English (content/en.yml, the `.en.md` beside each prose file): siteTexts
// gives them in each of SITE_TEXT_LANGS, and inSiteLangs makes one text of the page a table of
// languages from them — a text the same in both (a name, an arrow) stays written once.
//
// A PRODUCT'S FIELDS (sheetValue): a field of the organisation a member writes once, or by language
// (a table of languages, zurp-o-matic/catalog/languages.mjs). The English fields of ticket #154
// (`taglineEn`, `categoryEn`, `descriptionEn`, `posterAltEn`) are still read, for the transition: a
// sheet that writes `tagline` once and `taglineEn` is read as `tagline` in French and in English; a
// sheet that writes `tagline` by language and `taglineEn` keeps the English of its table, the
// `taglineEn` adding English only to a table without it.
//
// Plain JavaScript, so that the pages, the guard of dist/ (scripts/check-dist.mjs) and the tests
// read the same functions.

import { langEntries } from '../../zurp-o-matic/catalog/languages.mjs';
import { fixedValue, langAttributes, langHead, langVersions, pageLangs } from '../../zurp-o-matic/lang/page.mjs';
import { catalogContent, englishContent, inlineMarkdown, licenseContent, manualContent, markdownParagraphs, readEnglishMarkdown, readMarkdown, readYaml, siteContent, siteView, fill } from './content.mjs';

/** The site's default language: without JavaScript, and for a reader whose browser reads none of the page's. */
export const SITE_LANG = 'en';

/** The languages the site writes its own texts in, in the order of the button: French, then English. */
export const SITE_TEXT_LANGS = Object.freeze(['fr', 'en']);

/** A content written by language as the page places it (its group and versions), or null for a value written once. */
export const versionsOf = (value) => langVersions(value, SITE_LANG);

/** The value of an output that cannot change with the reader (a <meta>, a style, an image drawn at the build). */
export const fixedOf = (value) => fixedValue(value, SITE_LANG);

/** The attributes of an element whose values may be written by language (an image's `alt`, an `aria-label`). */
export const attributesOf = (values) => langAttributes(values, SITE_LANG);

/**
 * What the <head> of a page holds for its languages, after its <title>: the text of a <style> and
 * of an inline <script> (langHead), given the page's languages and its title in each.
 * @param {readonly string[]} langs
 * @param {Record<string, string>} [titles]
 */
export const headOf = (langs, titles = {}) => langHead({ langs, defaultLang: SITE_LANG, titles });

/** The value of `value` in `lang`: a value written once as it is; a table of languages, its `lang`, else its value without JavaScript. */
export function valueIn(value, lang) {
  const entries = langEntries(value);
  if (entries === null) return value;
  return Object.hasOwn(value, lang) ? value[lang] : fixedOf(value);
}

/**
 * `fn` applied to a value in each of its languages: a table of languages of the results, or the
 * result itself for a value written once.
 * @param {unknown} value
 * @param {(v: any, lang: string | null) => unknown} fn
 */
export function mapLangs(value, fn) {
  const entries = langEntries(value);
  if (entries === null) return fn(value, null);
  return Object.fromEntries(entries.map(([lang, v]) => [lang, fn(v, lang)]));
}

/**
 * A table of languages, written once when every language says the same (a name, an arrow, a text
 * the same in both): `{ fr: 'GitHub', en: 'GitHub' }` is `'GitHub'`.
 * @param {Record<string, unknown>} table
 */
export function oneIfSame(table) {
  const values = Object.values(table);
  const same = values.every((v) => JSON.stringify(v) === JSON.stringify(values[0]));
  return same ? values[0] : table;
}

/** The English fields of ticket #154, still read during the transition, by the field they are the English of. */
export const LEGACY_ENGLISH_FIELDS = Object.freeze({
  tagline: 'taglineEn',
  category: 'categoryEn',
  description: 'descriptionEn',
  posterAlt: 'posterAltEn',
});
/** The language of a field written once beside its English field of ticket #154: French, the page's language of #154. */
const LEGACY_LANG = 'fr';
/** The English of the English fields of ticket #154. */
const LEGACY_ENGLISH = 'en';

const present = (v) => v !== undefined && v !== null;

/**
 * The value of the field `field` of `product` as a page shows it: as the sheet writes it — once, or
 * by language —, with the English of its `<field>En` of ticket #154 when the sheet writes one
 * (LEGACY_ENGLISH_FIELDS: `tagline` written once and `taglineEn` are `{ fr, en }`; a table without
 * `en` takes it from `taglineEn`; a table with one keeps its own). Undefined when the sheet writes
 * neither.
 * @param {Record<string, any>} product
 * @param {string} field
 */
export function sheetValue(product, field) {
  const value = product?.[field];
  const legacy = Object.hasOwn(LEGACY_ENGLISH_FIELDS, field) ? product?.[LEGACY_ENGLISH_FIELDS[field]] : undefined;
  if (!present(legacy)) return present(value) ? value : undefined;
  if (!present(value)) return { [LEGACY_ENGLISH]: legacy };
  const entries = langEntries(value);
  if (entries === null) return { [LEGACY_LANG]: value, [LEGACY_ENGLISH]: legacy };
  return Object.hasOwn(value, LEGACY_ENGLISH) ? value : { ...value, [LEGACY_ENGLISH]: legacy };
}

/** The fields of a product a page shows, which a member may write by language: its sheet's that the site reads. */
export const SHOWN_FIELDS = Object.freeze(['tagline', 'category', 'description', 'basedOn', 'posterAlt']);

/**
 * The languages a page holds: the site's own (SITE_TEXT_LANGS, the texts of every page), then those
 * of `values` — the fields of a product it shows, the tabs of a manual — in the order they first
 * appear.
 * @param {Iterable<unknown>} values
 * @returns {string[]}
 */
export const pageLangsOf = (values = []) => pageLangs([Object.fromEntries(SITE_TEXT_LANGS.map((l) => [l, l])), ...values]);

/**
 * The languages of the page of `product`: the site's, those of its fields the page shows
 * (SHOWN_FIELDS, sheetValue), then those of the tabs of its manual (`tabs`, src/lib/manual.mjs
 * manualTabs: each with its files).
 * @param {Record<string, unknown>} product
 * @param {null | Array<{ files: Array<{ lang: string }> }>} [tabs]
 */
export function productLangs(product, tabs = null) {
  const manual = (tabs ?? []).map((t) => Object.fromEntries(t.files.map((f) => [f.lang, f.lang])));
  return pageLangsOf([...SHOWN_FIELDS.map((f) => sheetValue(product, f)), ...manual]);
}

/**
 * The name of each language on the button: content/site.yml `language.names`, else the tag itself
 * in capitals (a language no text of the site names).
 * @param {readonly string[]} langs
 * @param {{ names?: Record<string, string> }} texts content/site.yml `language`
 * @returns {Array<{ lang: string, name: string }>}
 */
export const langChoices = (langs, texts) => langs.map((lang) => ({ lang, name: texts?.names?.[lang] ?? lang.toUpperCase() }));

/** `base` with every key of `over` written over it, deep (mappings merged, anything else replaced). */
function overlay(base, over) {
  if (!over || typeof over !== 'object' || Array.isArray(over) || !base || typeof base !== 'object' || Array.isArray(base)) return over === undefined ? base : over;
  const out = { ...base };
  for (const [k, v] of Object.entries(over)) out[k] = overlay(base[k], v);
  return out;
}

/**
 * The site's own texts in each of SITE_TEXT_LANGS: for each language, `site` (content/site.yml, its
 * signature filled; in English, each key content/en.yml writes the English of), `sections` (the
 * title of each section, by id: content/catalog.yml, en.yml), `statuses` (the label of each status),
 * `licences` (content/licences.yml, the stamps in that language), `tabs` (the title of each tab of
 * the manual, by id) and `prose` (the pitch, inline HTML; the manifesto, its paragraphs; the
 * footer's small line, inline HTML — each `.md`, or its `.en.md`).
 * @param {string} [root]
 */
export function siteTexts(root) {
  const site = siteContent(root);
  const catalog = catalogContent(root);
  const licences = licenseContent(root);
  const manual = manualContent(root);
  const en = englishContent(root);
  const { sections: enSections, statuses: enStatuses, licences: enLicences, ...enSite } = en;
  const { tabs: enTabs, ...enManual } = enSite.product.manual;
  const english = overlay(site, { ...enSite, product: { ...enSite.product, manual: enManual } });
  const prose = (read) => ({
    pitch: inlineMarkdown(read('home/pitch.md', root)),
    manifesto: markdownParagraphs(read('home/manifesto.md', root)),
    legalese: inlineMarkdown(read('footer/legalese.md', root)),
  });
  return {
    fr: {
      site,
      sections: Object.fromEntries(catalog.sections.map((s) => [s.id, s.title])),
      statuses: Object.fromEntries(Object.entries(catalog.statuses).map(([id, s]) => [id, s.label])),
      licences,
      tabs: Object.fromEntries(manual.tabs.map((t) => [t.id, t.title])),
      prose: prose(readMarkdown),
    },
    en: {
      // The signature's template (site.yml, its markers unfilled), filled with the English affiliation.
      site: { ...english, signature: fill(readYaml('site.yml', root).signature, siteView(english)) },
      sections: Object.fromEntries(catalog.sections.map((s) => [s.id, enSections[s.id]])),
      statuses: Object.fromEntries(Object.keys(catalog.statuses).map((id) => [id, enStatuses[id]])),
      licences: { ...licences, software: { ...licences.software, ...enLicences.software }, hardware: { ...licences.hardware, ...enLicences.hardware } },
      tabs: Object.fromEntries(manual.tabs.map((t) => [t.id, enTabs[t.id]])),
      prose: prose(readEnglishMarkdown),
    },
  };
}

/**
 * One text of the page from the site's own texts, in each of SITE_TEXT_LANGS: `fn` given the texts
 * of a language (siteTexts) and that language. A table of languages (`{ fr, en }`), or the text
 * written once when both say the same (oneIfSame).
 * @template T
 * @param {ReturnType<typeof siteTexts>} texts
 * @param {(t: ReturnType<typeof siteTexts>['fr'], lang: string) => T} fn
 * @returns {T | Record<string, T>}
 */
export const inSiteLangs = (texts, fn) => oneIfSame(Object.fromEntries(SITE_TEXT_LANGS.map((lang) => [lang, fn(texts[lang], lang)])));
