// What every page of dist/ must hold for its languages after the build: the engine's mechanism of
// languages (zurp-o-matic/lang/page.mjs), given what the site gives it (src/lib/languages.mjs), and
// nothing of the mechanism it replaced (ticket #154: `data-en`, `data-lang-only`).
//
// Pure checks, called by scripts/check-dist.mjs on the home page and on every product page, and by
// scripts/lib/check-manual.mjs for the manual's titles; tested by test/languages.test.mjs.
//
// THE PAGE (src/layouts/V2Layout.astro, src/components/v2/SiteHeader.astro, LanguageSwitch.astro):
//   - <html lang> is the site's default language (SITE_LANG: English), the language without JavaScript;
//   - its <head> holds, after its <title>, a <style> whose text is the engine's LANG_STYLE and an
//     inline <script> whose text is EXACTLY what langHead gives for the page's languages, the site's
//     default language and the page's title in each — and no other script of the page (inline, or
//     a file of dist/_astro/ it loads) reads the browser's language or its storage (one mechanism);
//   - every language of the page — of each group of versions (`data-lang-group`) and of each
//     attribute written by language (`data-lang-attrs`) — is one the script is given;
//   - the button of the languages: in the compact bar of every page (and in the big header of the home
//     page), a group (role="group", `data-lang-switch`, named) of native buttons, one per language of
//     the page in its order, each `data-lang-choice="<lang>"`, type="button", the site's default
//     language pressed (aria-pressed) as the page is without JavaScript;
//   - no element carries an attribute of the mechanism of ticket #154 (`data-en`, `data-en-<attribute>`,
//     `data-lang-only`).
// A TEXT the page holds by language (langTextProblems): the group of the mechanism, its languages
// in order, one version per language (`lang`), all but the one shown without JavaScript
// `data-lang-off`, each saying the text of its language; a text written once, as it is. AN ATTRIBUTE
// (langAttributeProblems): its value without JavaScript, and its languages in `data-lang-attrs`.
// Found by attributes, never by a class (but the compact bar's and the big header's).

import { LANG_ATTRIBUTES, LANG_BOOT, LANG_STYLE, shownLang } from '../../zurp-o-matic/lang/page.mjs';
import { langEntries } from '../../zurp-o-matic/catalog/languages.mjs';
import { SITE_LANG, fixedOf, headOf, valueIn } from '../../src/lib/languages.mjs';
import { attributesOf, textOf } from './check-install.mjs';

/** What reads the browser's language or writes its storage: the engine's mechanism alone may. */
export const LANGUAGE_READER = /navigator\s*\.\s*languages?\b|\b(?:localStorage|sessionStorage)\b/;

/** The attributes of the mechanism of ticket #154, replaced by the engine's. */
const OLD_ATTRIBUTE = (name) => name === 'data-en' || name.startsWith('data-en-') || name === 'data-lang-only';

/** Every opening tag of `html`: its name, attributes and offsets. */
const tagsOf = (html) =>
  [...html.matchAll(/<([a-z][a-z0-9-]*)\b([^>]*)>/gi)].map((m) => ({ tag: m[1].toLowerCase(), attrs: attributesOf(m[2]), at: m.index, end: m.index + m[0].length }));

/** The offset of the end tag that closes the element `tag` opened at `from` (nested ones of the same name counted). */
function closeOf(html, tag, from) {
  const re = new RegExp(`<(/?)${tag}\\b[^>]*>`, 'gi');
  re.lastIndex = from;
  let depth = 0;
  for (let m = re.exec(html); m; m = re.exec(html)) {
    depth += m[1] ? -1 : 1;
    if (depth === 0) return m.index;
  }
  return html.length;
}

/**
 * The text of an HTML fragment as a reader of `lang` sees it: every version of another language
 * (an element of a group of the mechanism, `lang="<other>"`) left out.
 * @param {string} html
 * @param {string} lang
 */
export function textIn(html, lang) {
  let out = html;
  for (;;) {
    const rest = [...out.matchAll(/<(span|div|p)\b([^>]*\blang="([^"]*)"[^>]*)>/gi)].find((x) => x[3] !== lang);
    if (!rest) break;
    const close = out.indexOf(`</${rest[1]}>`, rest.index);
    if (close < 0) break;
    out = out.slice(0, rest.index) + out.slice(close + rest[1].length + 3);
  }
  return textOf(out);
}

/**
 * The problems of a text the page holds, `html` the inner HTML of its element, against `value`, the
 * text written once or by language (a table of languages: one group, one version per language).
 * @param {string} html
 * @param {unknown} value
 * @returns {string[]}
 */
export function langTextProblems(html, value) {
  const entries = langEntries(value);
  if (entries === null) {
    const text = textOf(html);
    return text === textOf(String(value)) ? [] : [`says ${JSON.stringify(text)}, expected ${JSON.stringify(textOf(String(value)))}`];
  }
  const problems = [];
  const langs = entries.map(([lang]) => lang);
  const tags = tagsOf(html);
  const groups = tags.filter((t) => LANG_ATTRIBUTES.group in t.attrs);
  if (groups.length !== 1 || groups[0].attrs[LANG_ATTRIBUTES.group] !== langs.join(' ')) {
    problems.push(`not one group of the mechanism of languages [${LANG_ATTRIBUTES.group}=${JSON.stringify(langs.join(' '))}] (${groups.map((g) => JSON.stringify(g.attrs[LANG_ATTRIBUTES.group])).join(', ') || 'none'})`);
    return problems;
  }
  const shown = shownLang(langs, SITE_LANG);
  const versions = tags.filter((t) => t.at > groups[0].at && 'lang' in t.attrs);
  for (const lang of langs) {
    const v = versions.find((t) => t.attrs.lang === lang);
    if (!v) {
      problems.push(`no version in ${lang}`);
      continue;
    }
    if ((LANG_ATTRIBUTES.off in v.attrs) !== (lang !== shown)) problems.push(`its ${lang} version is ${lang === shown ? 'hidden' : 'shown'} without JavaScript, expected ${lang === shown ? 'shown' : `hidden (it shows ${shown})`}`);
    const text = textIn(html, lang);
    const want = textOf(String(valueIn(value, lang)));
    if (text !== want) problems.push(`says ${JSON.stringify(text)} in ${lang}, expected ${JSON.stringify(want)}`);
  }
  return problems;
}

/**
 * The problems of attributes an element shows by language, `attrs` its attributes (attributesOf),
 * `values` each attribute's value, written once or by language.
 * @param {Record<string, string>} attrs
 * @param {Record<string, unknown>} values
 * @returns {string[]}
 */
export function langAttributeProblems(attrs, values) {
  const problems = [];
  const byLang = {};
  for (const [name, value] of Object.entries(values)) {
    const want = textOf(String(fixedOf(value)));
    if (attrs[name] !== want) problems.push(`${name} is ${JSON.stringify(attrs[name] ?? null)}, expected ${JSON.stringify(want)} (without JavaScript)`);
    const entries = langEntries(value);
    if (entries !== null) byLang[name] = Object.fromEntries(entries.map(([lang, v]) => [lang, textOf(String(v))]));
  }
  let found = null;
  try {
    found = attrs[LANG_ATTRIBUTES.values] === undefined ? null : JSON.parse(attrs[LANG_ATTRIBUTES.values]);
  } catch {
    problems.push(`${LANG_ATTRIBUTES.values} is no JSON: ${JSON.stringify(attrs[LANG_ATTRIBUTES.values])}`);
    return problems;
  }
  const norm = (o) => (o === null ? null : JSON.stringify(Object.fromEntries(Object.entries(o).map(([n, t]) => [n, Object.fromEntries(Object.entries(t).map(([l, v]) => [l, textOf(String(v))]))]))));
  const want = Object.keys(byLang).length ? byLang : null;
  if (norm(found) !== norm(want)) problems.push(`${Object.keys(values).join(', ')} by language ${JSON.stringify(found)}, expected ${JSON.stringify(want)}`);
  return problems;
}

/**
 * The problems of the languages of a page of dist/.
 * @param {string} html the page
 * @param {{ where: string, langs: readonly string[], titles: Record<string, string>, switches: number }} expected
 *   `langs`, the page's languages, in order; `titles`, its title in each; `switches`, the number of
 *   buttons of the languages (1, in the compact bar; 2 on the home page, its big header's too)
 * @returns {string[]}
 */
export function pageLanguageProblems(html, { where, langs, titles, switches: count }) {
  const problems = [];
  const tags = tagsOf(html);
  const root = tags.find((t) => t.tag === 'html');
  if (root?.attrs.lang !== SITE_LANG) problems.push(`${where}: <html lang> is ${JSON.stringify(root?.attrs.lang ?? null)}, expected ${JSON.stringify(SITE_LANG)} (the site's default language, without JavaScript)`);

  // The head: the mechanism, after the title, exactly as langHead gives it.
  const head = headOf(langs, titles);
  const headEnd = html.indexOf('</head>');
  const titleEnd = html.indexOf('</title>');
  const styles = [...html.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)].filter((m) => m[1] === head.style);
  if (styles.length !== 1 || !(styles[0].index > titleEnd && styles[0].index < headEnd)) problems.push(`${where}: ${styles.length} <style> of the mechanism of languages (LANG_STYLE), expected 1 in the <head>, after its <title>`);
  const scripts = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)].map((m) => ({ attrs: attributesOf(m[1]), text: m[2], at: m.index }));
  const mechanism = scripts.filter((s) => s.text === head.script);
  if (mechanism.length !== 1 || !(mechanism[0].at > titleEnd && mechanism[0].at < headEnd)) {
    const boot = scripts.find((s) => s.text.startsWith(`(${LANG_BOOT})(window, `));
    problems.push(`${where}: ${mechanism.length} inline <script> of the mechanism of languages as langHead gives it for ${JSON.stringify(langs)} (default ${SITE_LANG}), expected 1 in the <head>, after its <title>${boot ? ` — found one given ${boot.text.slice(`(${LANG_BOOT})(window, `.length, -2)}` : ''}`);
  }
  for (const s of scripts) {
    if (s.text !== head.script && LANGUAGE_READER.test(s.text)) problems.push(`${where}: an inline <script> other than the mechanism's reads the browser's language or its storage: ${JSON.stringify(s.text.slice(0, 80))}`);
  }

  // Every language the page holds is one the mechanism is given.
  const held = new Set();
  for (const t of tags) {
    if (LANG_ATTRIBUTES.group in t.attrs) for (const l of t.attrs[LANG_ATTRIBUTES.group].split(' ')) held.add(l);
    if (LANG_ATTRIBUTES.values in t.attrs) {
      try {
        for (const v of Object.values(JSON.parse(t.attrs[LANG_ATTRIBUTES.values]))) for (const l of Object.keys(v)) held.add(l);
      } catch {
        problems.push(`${where}: a ${LANG_ATTRIBUTES.values} that is no JSON, on <${t.tag}>`);
      }
    }
  }
  const unknown = [...held].filter((l) => !langs.includes(l));
  if (unknown.length) problems.push(`${where}: the page holds ${unknown.join(', ')}, which the mechanism is not given (${langs.join(', ')})`);

  // The button of the languages.
  const groups = tags.filter((t) => 'data-lang-switch' in t.attrs);
  if (groups.length !== count) problems.push(`${where}: ${groups.length} button(s) of the languages [data-lang-switch], expected ${count}`);
  const bar = tags.find((t) => /\bsite-bar\b/.test(t.attrs.class ?? ''));
  if (!bar || !groups.some((g) => g.at > bar.at && g.at < closeOf(html, bar.tag, bar.at))) problems.push(`${where}: no button of the languages in the compact bar (.site-bar)`);
  for (const g of groups) {
    const close = closeOf(html, g.tag, g.at);
    const buttons = tags.filter((t) => t.at > g.at && t.at < close && LANG_ATTRIBUTES.choice in t.attrs);
    const choices = buttons.map((b) => b.attrs[LANG_ATTRIBUTES.choice]);
    if (g.attrs.role !== 'group') problems.push(`${where}: a button of the languages has role ${JSON.stringify(g.attrs.role ?? null)}, expected "group"`);
    if (!g.attrs['aria-label']) problems.push(`${where}: a button of the languages has no name (aria-label)`);
    if (JSON.stringify(choices) !== JSON.stringify([...langs])) problems.push(`${where}: a button of the languages proposes ${JSON.stringify(choices)}, the page holds ${JSON.stringify(langs)}`);
    for (const b of buttons) {
      const lang = b.attrs[LANG_ATTRIBUTES.choice];
      if (b.tag !== 'button' || b.attrs.type !== 'button') problems.push(`${where}: the ${lang} choice is not a <button type="button">`);
      if (b.attrs['aria-pressed'] !== String(lang === SITE_LANG)) problems.push(`${where}: the ${lang} choice's aria-pressed is ${JSON.stringify(b.attrs['aria-pressed'] ?? null)}, expected "${lang === SITE_LANG}" (without JavaScript, the page is in ${SITE_LANG})`);
    }
  }
  const strays = tags.filter((t) => LANG_ATTRIBUTES.choice in t.attrs && !groups.some((g) => t.at > g.at && t.at < closeOf(html, g.tag, g.at)));
  if (strays.length) problems.push(`${where}: ${strays.length} choice(s) of a language [${LANG_ATTRIBUTES.choice}] outside a button of the languages`);

  // Nothing of the mechanism of ticket #154.
  const old = tags.filter((t) => Object.keys(t.attrs).some(OLD_ATTRIBUTE));
  if (old.length) problems.push(`${where}: ${old.length} element(s) carry an attribute of the FR/EN button of ticket #154 (data-en, data-en-<attribute>, data-lang-only): ${[...new Set(old.map((t) => t.tag))].join(', ')}`);
  return problems;
}

/**
 * The files of dist/_astro/ (the scripts the pages load) that read the browser's language or its
 * storage: none may — the mechanism is inline in each page.
 * @param {Array<{ rel: string, text: string }>} scripts
 * @returns {string[]}
 */
export const scriptLanguageProblems = (scripts) =>
  scripts.filter((s) => LANGUAGE_READER.test(s.text)).map((s) => `dist/${s.rel} reads the browser's language or its storage: the engine's mechanism of languages, inline in each page, alone may`);
