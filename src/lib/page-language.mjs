// The product page in two languages (ticket #154): French, the page's language, and English, shown
// by its FR/EN button (src/components/v2/LanguageSwitch.astro) — one build, both languages in the
// page, no route of their own.
//
// WHICH PAGE: the page of a product whose sheet writes at least one English field — `taglineEn`,
// `categoryEn`, `descriptionEn`, `posterAltEn` (zurp-o-matic.yml, `sheetFields`). Every other page is
// French only, and stays as it was: none of the attributes below, no button, no script.
//
// WHAT IT SHOWS IN ENGLISH: the texts of the page's interface, those of content/en.yml (header, titles,
// the manual's tabs, the Install block, the block of the fabrication files, the badges, the footer), and each field of the sheet that
// has its English version; a field without one shows its French (the fall-back), marked `lang="fr"`.
// The manual shows each tab's `.en.md` in English and its `.fr.md` in French, both in the page, each
// in its language only (`data-lang-only`); a tab written in one language shows it in both
// (src/lib/manual.mjs, manualTextsShown). The page's <head> stays French.
//
// HOW (the contract between the page and the script of the button): the page is written in French,
// as without the button; each element of the interface carries its English beside it —
//   data-en              its text in English (the element holds nothing but that text);
//   data-en-<attribute>  the English value of one of its attributes (`alt`, `title`, `aria-label`),
//                        and `data-en-lang="fr"` on a French text that stays French in English;
//   data-lang-only       an element shown in that language only (`hidden` in the other): the
//                        paragraphs of a description, which need not be as many in both languages,
//                        the texts of a tab of the manual written in both, and the footer's small
//                        line (content/footer/legalese.md and its .en.md: it holds a link).
// The script switches each of them, and <html lang>, without reloading the page.
//
// Plain JavaScript, so that the page, the guard of dist/ (scripts/lib/check-manual.mjs) and the
// tests share it.
import { fill, siteView } from './content.mjs';
import { licenseStamps } from './license-stamp.mjs';

/** The page's language, without JavaScript and until the button is pressed. */
export const PAGE_LANGUAGE = 'fr';
/** The other language of a page with the button. */
export const OTHER_LANGUAGE = 'en';

/** The fields of a sheet that have an English version, and the field of the sheet that holds it. */
export const ENGLISH_FIELDS = Object.freeze({
  tagline: 'taglineEn',
  category: 'categoryEn',
  description: 'descriptionEn',
  posterAlt: 'posterAltEn',
});

const present = (v) => v !== undefined && v !== null;

/**
 * Whether the page of `product` has the FR/EN button: its sheet writes an English field.
 * @param {Record<string, unknown>} product
 */
export function hasEnglish(product) {
  return Object.values(ENGLISH_FIELDS).some((field) => present(product?.[field]));
}

/**
 * The value a page in `lang` shows of the field `field` of the sheet, and the language it is in: in
 * English its English version when the sheet writes one, its French otherwise; null when the sheet
 * writes neither.
 * @param {Record<string, unknown>} product
 * @param {keyof typeof ENGLISH_FIELDS} field
 * @param {'fr' | 'en'} lang
 * @returns {{ value: any, lang: 'fr' | 'en' } | null}
 */
export function sheetFieldIn(product, field, lang) {
  if (!Object.hasOwn(ENGLISH_FIELDS, field)) throw new Error(`page-language: ${JSON.stringify(field)} is no field with an English version`);
  if (lang === OTHER_LANGUAGE && present(product?.[ENGLISH_FIELDS[field]])) return { value: product[ENGLISH_FIELDS[field]], lang: OTHER_LANGUAGE };
  return present(product?.[field]) ? { value: product[field], lang: PAGE_LANGUAGE } : null;
}

/**
 * What an element showing the field `field` carries for English: `text`, its English version (its
 * text, or the value of the attribute it shows the field in), when the sheet writes one; `lang:
 * 'fr'` when it shows its French in English too; null when the sheet writes neither.
 * @param {Record<string, unknown>} product
 * @param {keyof typeof ENGLISH_FIELDS} field
 * @param {{ format?: (value: any) => string }} [options] `format`: what the page makes of the value
 *   (the same in both languages)
 * @returns {{ text: string, lang?: undefined } | { text?: undefined, lang: 'fr' } | null}
 */
export function sheetFieldEnglish(product, field, { format = (v) => v } = {}) {
  const shown = sheetFieldIn(product, field, OTHER_LANGUAGE);
  if (!shown) return null;
  return shown.lang === OTHER_LANGUAGE ? { text: format(shown.value) } : { lang: PAGE_LANGUAGE };
}

/**
 * The paragraphs of the « About » section (the sheet's `description`), each with the attributes of
 * its <p> (undefined: not written). Without the button, the French ones, bare, as the page always
 * drew them. With it and a `descriptionEn`, the French ones shown in French only, then the English
 * ones (`lang="en"`), hidden until the button shows English: the two need not be as many. With it
 * and no `descriptionEn`, the French ones, marked French in English (`data-en-lang`).
 * @param {Record<string, any>} product
 * @param {boolean} bilingual whether the page has the button (hasEnglish)
 * @returns {Array<{ text: string, lang?: string, enLang?: string, only?: string, hidden?: boolean }>}
 */
export function descriptionParagraphs(product, bilingual) {
  const french = product?.description ?? [];
  if (!bilingual) return french.map((text) => ({ text }));
  const shown = sheetFieldIn(product, 'description', OTHER_LANGUAGE);
  if (shown?.lang !== OTHER_LANGUAGE) return french.map((text) => ({ text, enLang: PAGE_LANGUAGE }));
  return [
    ...french.map((text) => ({ text, only: PAGE_LANGUAGE })),
    ...shown.value.map((text) => ({ text, lang: OTHER_LANGUAGE, only: OTHER_LANGUAGE, hidden: true })),
  ];
}

/**
 * The English of the interface of the page of `product`, from content/en.yml: what each text of the
 * page becomes in English, its markers filled as the page fills the French ones. Null for a page
 * without the button.
 * @param {Record<string, any>} product
 * @param {{ en: ReturnType<typeof import('./content.mjs').englishContent>, site: any, licences: any }} texts
 *   content/en.yml, content/site.yml (siteContent: the name), content/licences.yml (licenseContent)
 */
export function pageEnglish(product, { en, site, licences }) {
  if (!hasEnglish(product)) return null;
  const { install, manual, fab } = en.product;
  const { bench } = install;
  const stamps = licenseStamps(product, {
    ...licences,
    software: { ...licences.software, ...en.licences.software },
    hardware: { ...licences.hardware, ...en.licences.hardware },
  });
  return {
    header: { plateAlt: en.header.plateAlt, homeLabel: en.header.homeLabel, subtitle: en.header.subtitle },
    language: { label: en.product.language.label },
    status: en.statuses[product.status] ?? null,
    licences: { software: stamps.software?.text ?? null, hardware: stamps.hardware?.text ?? null },
    basedOn: present(product.basedOn) ? fill(en.product.basedOn, { basedOn: product.basedOn }) : null,
    aboutTitle: en.product.aboutTitle,
    repoLink: en.product.repoLink,
    manual: { label: fill(manual.label, { product: product.name }), tabs: manual.tabs },
    install: {
      title: install.title,
      version: product.install ? fill(install.version, { tag: product.install.tag }) : null,
      esp: install.esp,
      download: (file) => fill(install.download, { file }),
      hex: install.hex,
      img: install.img,
      bench: { intro: bench.intro, button: bench.button, tab: bench.tab, close: bench.close, frame: fill(bench.frame, { product: product.name }) },
    },
    fab: {
      title: fab.title,
      version: product.fab ? fill(fab.version, { tag: product.fab.tag }) : null,
      intro: fab.intro,
      board: (board) => fill(fab.board, { board }),
      all: (file) => fill(fab.all, { file }),
      file: (id, file, suffix = null) => fill(suffix === null ? fab.file : fab.variant, { label: fab.files[id], suffix, file }),
    },
    footer: {
      orgLabel: en.footer.orgLabel,
      productLine: fill(en.footer.productLine, { ...siteView({ ...site, affiliation: en.affiliation }), product: product.name }),
      backToTop: en.footer.backToTop,
      panelAlt: en.footer.panelAlt,
      panelTitle: en.footer.panelTitle,
    },
  };
}
