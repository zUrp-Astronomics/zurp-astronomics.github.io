// The fields of a product that are the engine's: the BASE of every organisation's product. The
// engine reads or computes them; an organisation adds its own fields beside them (`sheetFields` of
// zurp-o-matic.yml, ../config.mjs), never one of these. schema.mjs turns the base and the
// organisation's fields into the one schema of a product.
//
// No zod here: ../config.mjs reads this module to refuse an organisation's field that would
// redeclare one of the engine's, and the configuration is read by workflows too.

/**
 * The fields of the base a member writes in its sheet, in their order: its name, its section, its
 * status (required); its poster (optional: without one, the product is published without a poster,
 * said — read.mjs), the image the header of its README shows in place of the poster (optional: without
 * one, the header shows the poster, said by nothing), its natures, the label of its `custom` nature,
 * the URL of its page and the URL of its documentation (optional: natures.mjs says what they are for).
 */
export const BASE_SHEET_FIELDS = ['name', 'section', 'status', 'poster', 'readmeImage', 'kinds', 'custom', 'url', 'docs'];

/**
 * The fields of the base the engine deduces, in their order in a product (beside the sheet's):
 * where it was read, its « Source » link, its latest release, its software licence (as GitHub
 * detects it), the artifacts of its release and the files of its repository's root the organisation
 * declares (`artifacts`, `repoFiles` of zurp-o-matic.yml), its manual, the path of its poster in its
 * repository, the file of its poster in the snapshot, the path of the image of its README header in
 * its repository.
 */
export const BASE_PRODUCT_FIELDS = ['slug', 'origin', 'repo', 'release', 'license', 'artifacts', 'repoFiles', 'manual', 'posterPath', 'posterFile', 'readmeImagePath'];

/**
 * The fields of a sheet that name an image of the assets folder, each with the field of the product
 * that carries it: its path in the repository, null for a product without it (read.mjs).
 */
export const IMAGE_FIELDS = Object.freeze({ poster: 'posterPath', readmeImage: 'readmeImagePath' });

/** Why a field the engine deduces is never written in a sheet: every deduced field, and the old names of some. */
export const DEDUCED = {
  slug: 'the slug is the repository name in lower case',
  origin: 'the origin is the repository the sheet is read from',
  repo: 'the « Source » link is the repository URL',
  release: 'the release comes from the GitHub releases',
  license: "the licence is the repository's LICENSE file, as GitHub detects it",
  artifacts: 'the artifacts are read from the files attached to a release',
  repoFiles: "the files of the repository's root are read from the repository",
  manual: "the manual is read from the files of the repository's manual folder",
  posterPath: 'the poster is the file named by `poster`',
  posterFile: 'the poster is the file named by `poster`',
  readmeImagePath: 'the image of the README header is the file named by `readmeImage`',
  version: 'the version is the tag of the latest GitHub release',
  order: "the order inside a section is the engine's default (the release dates, then the names) or the one the organisation's interpretation declares (`compareInSection`)",
};

/**
 * Why `name` cannot be a field of an organisation, or null when it can: a field of the base, or one
 * the engine deduces.
 * @param {string} name
 */
export function engineField(name) {
  if (BASE_SHEET_FIELDS.includes(name)) return `a field of the engine's base (${BASE_SHEET_FIELDS.join(', ')}), not the organisation's to declare`;
  if (Object.hasOwn(DEDUCED, name)) return `a field the engine deduces (${DEDUCED[name]}), never declared by the organisation`;
  return null;
}

/**
 * A section or a status without its case: two of one list are the same when this is the same. The
 * case, and nothing else — accents and spaces make another word.
 * @param {string} text
 */
export const withoutCase = (text) => text.toLowerCase();

/**
 * The entry of `list` (`vocabulary.sections` or `vocabulary.statuses` of zurp-o-matic.yml) that
 * `text` names, as the list writes it, whatever the case of either; undefined when it names none.
 * @param {readonly string[]} list
 * @param {string} text
 */
export const listedAs = (list, text) => list.find((entry) => withoutCase(entry) === withoutCase(text));

/** The types of a field of an organisation, and the keys each one takes beside `type` and `optional`. */
export const FIELD_TYPES = {
  // A non-empty text, trimmed; `pattern` (a regular expression the text as written matches) and
  // `means` (what it is, for the message: « a #rrggbb colour ») are optional.
  text: ['pattern', 'means'],
  // A finite number. An unquoted `.inf` or `.nan` is a text (read.mjs): refused, as any text.
  number: [],
  // A non-empty list, each item of the type `items` declares (text, number or list; no `optional`).
  list: ['items'],
  // Any value, passed on as the sheet writes it: a mapping, a list, a text, a number, a boolean, at
  // any depth. The engine checks nothing of it, not even its first level: what it must be is the
  // organisation's to check, in its interpretation (`files.interpretation` of zurp-o-matic.yml).
  // `null` is absent. Sheets are read without YAML's conversion of dates and of the numbers that
  // are not finite (read.mjs): an unquoted date, `.inf` or `.nan` is its text, the same in the
  // catalog and in its snapshot (JSON), and its product is published — what the text is worth is
  // the interpretation's to judge. Never the `items` of a list: the list itself is declared opaque.
  opaque: [],
};
