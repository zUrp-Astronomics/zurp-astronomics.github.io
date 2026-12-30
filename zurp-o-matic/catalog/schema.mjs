// The one schema of a product: the engine's base (fields.mjs) and the organisation's own fields
// (`sheetFields` of zurp-o-matic.yml, ../config.mjs), as zod schemas. Everything that says what a
// product is reads it here, and nowhere else:
//   - the reading of a member's sheet (readSheet, called by read.mjs): what skips its product (a
//     field of the base it cannot do without — name, section, status — missing or not a text), what
//     is published and said (a field unknown or deduced, ignored; a field ill-formed, left out; a
//     field of the organisation it expects, missing; a section or a status out of the vocabulary,
//     published as written), each named by its field;
//   - the schema of the site's content collection (collectionSchema, src/content.config.ts), whose
//     type is the type of the products the pages read;
//   - the check of the catalog snapshot when it is read back (productSchema, loader.mjs).
// The engine names none of the organisation's fields: they are data of the configuration, turned
// into zod here by their declared type.
//
// zod is Astro's (astro/zod): the collection's schema is built with it, so there is one zod.

import { DEDUCED, IMAGE_FIELDS, listedAs } from './fields.mjs';
import { LANG_TAG } from './languages.mjs';
import { manualSchema } from './manual-schema.mjs';
import { notInstalled } from '../packages.mjs';

const { z } = await import('astro/zod').catch(notInstalled('astro'));

/** The file names a poster may have, and the image of a README header. */
export const POSTER_EXT = /\.(png|jpe?g|webp|avif)$/i;

const isMapping = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isText = (v) => typeof v === 'string' && v.trim() !== '';
/** The message of a field's type check: `missing` when the field is absent, else `what` (of the value, when a function). */
const missingOr = (what) => (iss) => (iss.input === undefined ? 'missing' : typeof what === 'function' ? what(iss.input) : what);

/**
 * The zod schema of a field of the organisation, of its declaration (../config.mjs: type text,
 * number, list or opaque; `optional`; a text's `pattern` and `means`, a list's `items`). An opaque
 * value is any value of the sheet, passed on as written: the engine checks nothing of it, the
 * organisation's interpretation does (fields.mjs). Nothing of it the snapshot (JSON) cannot carry
 * reaches it: the sheet is read without YAML's dates and its numbers that are not finite
 * (read.mjs), an unquoted date or `.inf` its text.
 * @param {{ type: string, optional?: boolean, pattern?: string, means?: string, items?: any }} spec
 * @returns {import('astro/zod').ZodType}
 */
export function fieldSchema(spec) {
  let schema;
  if (spec.type === 'text') {
    schema = z.string({ error: missingOr('must be a non-empty text') });
    if (spec.pattern) {
      const re = new RegExp(spec.pattern);
      schema = schema.regex(re, { error: (iss) => `${JSON.stringify(iss.input)} is not ${spec.means ?? `a text matching ${spec.pattern}`}` });
    }
    schema = schema.trim().min(1, { error: 'must be a non-empty text' });
  } else if (spec.type === 'number') {
    schema = z.number({ error: missingOr((v) => `${JSON.stringify(v)} is not a number`) });
  } else if (spec.type === 'list') {
    schema = z.array(fieldSchema(spec.items), { error: missingOr('must be a list') }).min(1, { error: 'must hold at least one item' });
  } else if (spec.type === 'opaque') {
    // Any value, nothing of it checked: its interpretation, the organisation's, does — an unquoted
    // `.inf` or `.nan` included, its text as written (read.mjs). `null` is absent (readSheet leaves
    // an optional one out of the product).
    schema = z.unknown().superRefine((v, ctx) => {
      if ((v === undefined || v === null) && !spec.optional) ctx.addIssue({ code: 'custom', message: v === null ? 'is empty (null)' : 'missing' });
    });
  } else {
    throw new Error(`zurp-o-matic: no field type ${JSON.stringify(spec.type)}`);
  }
  return spec.optional ? schema.optional() : schema;
}

/**
 * The zod schema of a field of the organisation as a sheet writes it: its value (fieldSchema), or a
 * TABLE OF LANGUAGES of its value (languages.mjs) — `{ <lang>: <value>, … }`, each key a language
 * tag (LANG_TAG), each value of the declared type with the same checks, the table delivered as
 * written, in its order (each value as its type parses it: a text trimmed). A value written once is
 * parsed as before, without a language. For `text`, `number` and `list`, every mapping is read as a
 * table: one that is empty, holds a key that is no language tag or a value off its type fails, each
 * issue at its place (`tagline.fr`), and the field is left out (readSheet). An `opaque` field is
 * any value: a table of languages is one by its keys only (langEntries of languages.mjs), its values
 * unchecked like any opaque value — so fieldSchema is its schema as it is.
 * @param {Parameters<typeof fieldSchema>[0]} spec
 * @returns {import('astro/zod').ZodType}
 */
export function sheetFieldSchema(spec) {
  if (spec.type === 'opaque') return fieldSchema(spec);
  const value = fieldSchema({ ...spec, optional: false });
  const schema = z.unknown().transform((input, ctx) => {
    const issue = (message, path = []) => ctx.issues.push({ code: 'custom', message, input, path });
    if (!isMapping(input)) {
      const parsed = value.safeParse(input);
      if (parsed.success) return parsed.data;
      for (const i of parsed.error.issues) issue(i.message, i.path);
      return z.NEVER;
    }
    const entries = Object.entries(input);
    if (!entries.length) {
      issue('is an empty table of languages (write the value, or one value per language tag)');
      return z.NEVER;
    }
    const table = {};
    let ok = true;
    for (const [lang, v] of entries) {
      if (!LANG_TAG.test(lang)) {
        issue(`${JSON.stringify(lang)} is not a language tag (${LANG_TAG.source}): a mapping is written by language, one value per language tag`, [lang]);
        ok = false;
        continue;
      }
      const parsed = value.safeParse(v);
      if (parsed.success) table[lang] = parsed.data;
      else {
        for (const i of parsed.error.issues) issue(i.message, [lang, ...i.path]);
        ok = false;
      }
    }
    return ok ? table : z.NEVER;
  });
  return spec.optional ? schema.optional() : schema;
}

/**
 * An image a sheet names (IMAGE_FIELDS of fields.mjs), its poster or the image of its README header: a
 * file of the assets folder, by a path inside it, of a format POSTER_EXT names.
 * The image of the README header is optional like the poster, and one ill-formed is left out the same:
 * the header then shows the poster. The poster is optional (sheetShape): a sheet without one, or whose `poster` is ill-formed, publishes its product
 * without a poster (readSheet, read.mjs) — the doctrine « blocking by danger only » (2026-12-02):
 * the pages and the README kit render a product without one. A path out of the assets folder (a
 * leading /, a `..`) stays refused, as it always was: it is never read (read.mjs reads only a
 * poster this schema accepts), the field left out of the product. REACTIVATE the requirement (no
 * `.optional()` in sheetShape) if a page or the README kit of a site comes to need a poster to be
 * true — today each renders a product without one.
 */
function imageSchema(assets) {
  return z.string({ error: missingOr(`must name a file of ${assets}/`) }).superRefine((p, ctx) => {
    if (!isText(p)) ctx.addIssue({ code: 'custom', message: `must name a file of ${assets}/` });
    else if (p.startsWith('/') || p.split('/').some((s) => s === '..' || s === '.' || s === '')) {
      ctx.addIssue({ code: 'custom', message: `${JSON.stringify(p)} must be a path inside ${assets}/ (no leading /, no ..)` });
    } else if (!POSTER_EXT.test(p)) {
      ctx.addIssue({ code: 'custom', message: `${JSON.stringify(p)} is not a PNG, JPEG, WebP or AVIF file` });
    }
  });
}

/**
 * An https:// URL, trimmed. Optional: absent, it is left out of the product.
 */
const httpsUrlSchema = () =>
  z
    .string({ error: (iss) => `${JSON.stringify(iss.input)} is not an https:// URL` })
    .trim()
    .superRefine((v, ctx) => {
      let ok = false;
      try {
        ok = new URL(v).protocol === 'https:';
      } catch {
        ok = false;
      }
      if (!ok) ctx.addIssue({ code: 'custom', message: `${JSON.stringify(v)} is not an https:// URL` });
    })
    .optional();

/**
 * The natures a sheet declares (`kinds`, natures.mjs): a list, empty included, of non-empty texts,
 * each trimmed. Which natures exist is not checked here: an unknown one, or one listed twice, is
 * published as written and said by the evaluation of the natures (natures.mjs) — a notice of the
 * build, never a reason to leave the product out.
 */
const kindsSchema = () =>
  z.array(z.string({ error: 'must be a non-empty text (a nature)' }).trim().min(1, { error: 'must be a non-empty text (a nature)' }), { error: 'must be a list of natures ([] for none)' }).optional();

/**
 * The fields of a sheet: the base's a member writes (name, section, status; poster, readmeImage,
 * kinds, custom, url, docs, optional — fields.mjs), then the organisation's, in their order. Only the
 * organisation's may be written by language (sheetFieldSchema, languages.mjs): the base's are the
 * engine's — identifiers, a name, files, URLs —, each written once.
 *
 * WHAT A PRODUCT CARRIES, NOT WHAT THE ORGANISATION EXPECTS. `section` and `status` are any text: one
 * of the vocabulary, whatever its case, is carried as the vocabulary writes it (readSheet); a
 * value out of the vocabulary (`vocabulary.sections`, `vocabulary.statuses`) is published as
 * written, said by a notice (readSheet), never rewritten — the human's principle of 2026-12-03, « le
 * moteur bloque le danger, signale l'inattention, respecte l'intention »: the engine cannot tell a
 * typo from a choice, the site renders a value out of its vocabulary as it decides. Every field of
 * the organisation is optional here, `optional` or not in its declaration: a product is published
 * without one missing or ill-formed, said (readSheet: a field it declares required and the sheet
 * does not write is « expected »). The snapshot and the content collection read this shape
 * (productSchema, collectionSchema): a page reads a product whose field of the organisation may be
 * absent, and whose section or status may be none of the vocabulary.
 * @param {{ members: { assets: string }, sheetFields: Record<string, any> }} config
 */
export function sheetShape({ members: { assets }, sheetFields }) {
  return {
    name: fieldSchema({ type: 'text' }),
    section: fieldSchema({ type: 'text' }),
    status: fieldSchema({ type: 'text' }),
    poster: imageSchema(assets).optional(),
    readmeImage: imageSchema(assets).optional(),
    kinds: kindsSchema(),
    // The label of the nature `custom` (natures.mjs): a non-empty text — written empty, it is ill-typed.
    custom: z.string({ error: 'must be a non-empty text (the label of the nature custom)' }).trim().min(1, { error: 'must be a non-empty text (the label of the nature custom)' }).optional(),
    url: httpsUrlSchema(),
    docs: httpsUrlSchema(),
    ...Object.fromEntries(Object.entries(sheetFields).map(([name, spec]) => [name, sheetFieldSchema({ ...spec, optional: true })])),
  };
}

/** `description[0]`, `size.width`: the field an issue of zod is about. */
const fieldOf = (path) => path.map((k, i) => (typeof k === 'number' ? `[${k}]` : i ? `.${String(k)}` : String(k))).join('');

/**
 * One problem per field of a failed parse, `field \`<field>\`: <message>` (the first issue of
 * each); a key a strict object does not know is an unknown field.
 */
export function issueProblems(issues) {
  const seen = new Map();
  for (const issue of issues) {
    const unknown = issue.code === 'unrecognized_keys';
    for (const field of unknown ? issue.keys.map((k) => fieldOf([...issue.path, k])) : [fieldOf(issue.path)]) {
      if (!seen.has(field)) seen.set(field, `field \`${field}\`: ${unknown ? 'unknown field' : issue.message}`);
    }
  }
  return [...seen.values()];
}

/** The notice of a field a sheet writes that is not of its schema: ignored, the product published without it. */
const ignoredText = (key) =>
  Object.hasOwn(DEDUCED, key)
    ? `field \`${key}\`: not allowed in the sheet (${DEDUCED[key]}) — ignored, the engine's value is published`
    : `field \`${key}\`: unknown field — ignored, the product is published without it`;

/**
 * Reads a parsed sheet against the schema of the organisation (sheetShape). Only what leaves nothing
 * to publish skips the product (the doctrine « blocking by danger only », adopted for the engine on
 * 2026-12-02, and the human's principle of 2026-12-03: the engine blocks the danger, says the
 * inattention, respects the intention); the rest is published and said:
 *   problems      the product is skipped: the sheet is not a mapping, or a field of the base it
 *                 cannot do without (`name`, `section`, `status`) is missing or not a non-empty text;
 *   ignored       a field that is not of the schema — unknown (a typo, a field of another
 *                 organisation) or deduced by the engine (DEDUCED, whose value the engine keeps):
 *                 left out of the product, which is published. REACTIVATE the skip (a problem) if a
 *                 field unknown to the schema can change what a page or the README kit says — today
 *                 nothing reads a field the schema does not declare;
 *   leftOut       a field ill-formed (of the wrong type, empty, out of its pattern, an empty list, an
 *                 URL that is not https://, an image out of the assets folder or of a format not
 *                 admitted) — an optional one of the base, or one of the organisation, `optional` or
 *                 not: left out of the product, never published as written;
 *   missing       a field of the organisation it declares required (not `optional`) and the sheet
 *                 does not write (absent, or written empty: `null`): the product is published
 *                 without it, the notice saying it is expected — the oversight a member wants to see.
 *                 An optional one not written is said by nothing;
 *   offVocabulary a section or a status written as a text out of the vocabulary
 *                 (`vocabulary.sections`, `vocabulary.statuses` of ../config.mjs), its case aside:
 *                 published as written, the notice naming the value and the values expected. The
 *                 engine never rewrites it: the site renders it as it decides.
 * Each is a list of { field, text }: the field of the sheet (its first level), and the text
 * `field \`<field>\`: …` that says it. `fields`, when the product is not skipped: the fields as a
 * product carries them (texts trimmed; a field ill-formed, or an opaque one written `null`, left
 * out).
 * A section or a status that differs from an entry of the vocabulary by its case alone names that
 * entry: said by nothing, and `fields` holds it as the vocabulary writes it — the sites, the README
 * kit and the natures compare the section and the status of a product with the configuration's by
 * strict equality.
 * @param {unknown} sheet
 * @param {Parameters<typeof sheetShape>[0] & { vocabulary: { sections: readonly string[], statuses: readonly string[] } }} config
 *   the engine's configuration (../config.mjs)
 * @returns {{ problems: string[], ignored: Array<{ field: string, text: string }>, leftOut: Array<{ field: string, text: string }>, missing: Array<{ field: string, text: string }>, offVocabulary: Array<{ field: string, text: string }>, fields: Record<string, unknown> | null }}
 */
export function readSheet(sheet, config) {
  const notices = { ignored: [], leftOut: [], missing: [], offVocabulary: [] };
  if (!isMapping(sheet)) return { problems: ['the sheet is not a YAML mapping of fields'], ...notices, fields: null };
  const shape = sheetShape(config);
  const problems = [];
  for (const key of Object.keys(sheet)) if (!Object.hasOwn(shape, key)) notices.ignored.push({ field: key, text: ignoredText(key) });
  const vocabulary = { section: config.vocabulary.sections, status: config.vocabulary.statuses };
  const fields = {};
  for (const [key, schema] of Object.entries(shape)) {
    const own = config.sheetFields[key];
    // A field of the organisation it expects written empty (`tagline:`, null — the example of a sheet
    // copied unfilled) is not written: said missing, as when absent.
    const value = own && !own.optional && sheet[key] === null ? undefined : sheet[key];
    const parsed = schema.safeParse(value);
    if (parsed.success) {
      // The entry of the vocabulary a section or a status names, whatever its case.
      const listed = Object.hasOwn(vocabulary, key) ? listedAs(vocabulary[key], parsed.data) : undefined;
      // An opaque field written empty (`null`) is absent: left out, as when not written.
      const absent = parsed.data === undefined || (parsed.data === null && own?.type === 'opaque');
      if (!absent) fields[key] = listed ?? parsed.data;
      else if (own && !own.optional) notices.missing.push({ field: key, text: `field \`${key}\`: missing — expected by the organisation, the product is published without it` });
      if (Object.hasOwn(vocabulary, key) && listed === undefined) {
        notices.offVocabulary.push({ field: key, text: `field \`${key}\`: ${JSON.stringify(parsed.data)} is not ${key === 'section' ? 'a section' : 'a status'} of the vocabulary (expected one of: ${vocabulary[key].join(', ')}) — published as written` });
      }
      continue;
    }
    const texts = issueProblems(parsed.error.issues.map((i) => ({ ...i, path: [key, ...i.path] })));
    if (schema.safeParse(undefined).success) {
      notices.leftOut.push({ field: key, text: `${texts.join('; ')} — the field \`${key}\` is left out, the product is published without it` });
    } else {
      problems.push(...texts);
    }
  }
  return { problems, ...notices, fields: problems.length ? null : fields };
}

/**
 * The fields of a product, in their order: its slug and origin, the sheet's fields but its images,
 * what the engine reads of its repository, the path of its poster there and the file of its poster
 * — both null for a product published without a poster (read.mjs), never a path to a file that is
 * not there —, and the path of the image of its README header, null without one, the same.
 * @param {Parameters<typeof sheetShape>[0] & { artifacts: { kinds: Record<string, unknown> }, repoFiles: readonly string[] }} config
 * @param {import('astro/zod').ZodType} [image] the content collection's schema of a local image
 *   (Astro's image()), for the images of the manual
 */
function productShape(config, image) {
  const sheet = Object.fromEntries(Object.entries(sheetShape(config)).filter(([name]) => !Object.hasOwn(IMAGE_FIELDS, name)));
  const kinds = Object.keys(config.artifacts.kinds);
  const artifact = z.object({
    kind: z.enum(/** @type {[string, ...string[]]} */ (kinds.length ? kinds : [''])),
    name: z.string(),
    size: z.number(),
    url: z.string().nullable(),
    sha256: z.string().nullable(),
    published: z.boolean(),
  });
  return {
    slug: z.string(),
    origin: z.string(),
    ...sheet,
    repo: z.string(),
    release: z.object({ tag: z.string(), publishedAt: z.string() }).nullable(),
    license: z.object({ spdx_id: z.string().nullable(), name: z.string().nullable() }).nullable(),
    // The artifacts of the organisation's kinds (catalog/artifacts.mjs): none without a kind.
    artifacts: kinds.length ? z.object({ tag: z.string(), publishedAt: z.string(), files: z.array(artifact) }).nullable() : z.null(),
    // Each file of the root the organisation reads, its text or null (read.mjs).
    repoFiles: z.strictObject(Object.fromEntries(config.repoFiles.map((path) => [path, z.string().nullable()]))),
    manual: manualSchema(z, image),
    posterPath: z.string().nullable(),
    posterFile: z.string().nullable(),
    readmeImagePath: z.string().nullable(),
  };
}

/**
 * A product as the catalog snapshot keeps it (loader.mjs): every field of the schema, and no other.
 * @param {Parameters<typeof productShape>[0]} config
 */
export function productSchema(config) {
  return z.strictObject(productShape(config));
}

/**
 * The schema of the site's content collection of products: the product, its poster given as
 * `poster` in place of the snapshot's file name (null for a product without a poster), and each
 * image of its manual given as `image` too, both local files of the snapshot through `image`
 * (Astro's image() of the collection). The image of its README header is its path in the repository
 * only (`readmeImagePath`), as the snapshot has it: no local file.
 * @param {Parameters<typeof productShape>[0]} config
 * @param {import('astro/zod').ZodType} image
 */
export function collectionSchema(config, image) {
  const { posterFile: _, ...shape } = productShape(config, image);
  return z.object({ ...shape, poster: image.nullable() });
}
