// The languages of what a member writes, as the engine reads them: the form of a language tag (the
// `<lang>` of a file of the manual `<name>.<lang>.md`, a key of a field written by language), and a
// field of the organisation written by language — a TABLE OF LANGUAGES, in the sheet:
//
//   tagline:
//     en: The text in one language.
//     fr: Le texte dans une autre.
//
// The engine knows no language and prefers none (the human's decision of 2026-11-30 for the manual,
// extended to the sheet on 2026-12-04): it reads every tag of that form, delivers a table as written
// — every language, in the order the sheet writes them — and a value written once as it is, WITHOUT
// a language: it never guesses the language of a value. Which language a page shows is the page's,
// with the engine's mechanism (../lang/page.mjs); the README kit writes them all (../readme-kit.mjs).
// A sheet in one language is no fault: nothing says a translation is missing.
//
// WHAT A TABLE OF LANGUAGES IS (catalog/schema.mjs reads the sheet by it):
//   - for a field `text`, `number` or `list`, every mapping is written as one: a mapping is never a
//     value of these types. Each key must be a language tag (LANG_TAG) and each value of the type
//     declared, with the same checks (`pattern`, `items`); otherwise the field is ill-formed, left out
//     of the product, said (`sheet-field-left-out`), the product published;
//   - for a field `opaque`, a mapping is one only when it holds at least one key and ALL its keys
//     are language tags (langEntries below); any other mapping is the opaque value itself, delivered
//     as written and never left out — an organisation's datum whose keys are its own words.
// In the catalog snapshot a table is kept as the sheet writes it: a mapping of language tags. A
// reader of a product tells it from a value written once with langEntries — for every type: a valid
// `text`, `number` or `list` is never a mapping, and an `opaque` is one by the same rule as above.
//
// No import: the check of a member, the pages of a site and the browser read this module.

/**
 * The form of a language tag: its language subtag in lower case (two or three letters), then
 * optionally its script (`-Hant`) and its region (`-BR`, `-419`), as they are conventionally
 * written. Any language of that form is read; case counts.
 */
export const LANG_TAG = /^[a-z]{2,3}(?:-[A-Z][a-z]{3})?(?:-(?:[A-Z]{2}|[0-9]{3}))?$/;

/** Whether `v` is a language tag (LANG_TAG). */
export const isLangTag = (v) => typeof v === 'string' && LANG_TAG.test(v);

/** Whether `v` is a mapping (not null, not a list). */
const isMapping = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

/**
 * The languages of a value written by language, in the order it writes them — `[[lang, value], …]`
 * —, or null for a value that is not a table of languages: a value written once, without a
 * language (a text, a number, a list, a mapping whose keys are not all language tags, an empty
 * one).
 * @param {unknown} value a field of a product, as the catalog carries it
 * @returns {Array<[string, unknown]> | null}
 */
export function langEntries(value) {
  if (!isMapping(value)) return null;
  const entries = Object.entries(value);
  return entries.length > 0 && entries.every(([lang]) => isLangTag(lang)) ? entries : null;
}
