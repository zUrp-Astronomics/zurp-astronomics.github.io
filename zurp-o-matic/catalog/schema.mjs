// The one schema of a product: the engine's base (fields.mjs) and the organisation's own fields
// (`sheetFields` of zurp-o-matic.yml, ../config.mjs), as zod schemas. Everything that says what a
// product is reads it here, and nowhere else:
//   - the validation of a member's sheet (readSheet, called by read.mjs): a field neither of the
//     base nor of the organisation is unknown, a deduced one is refused, each problem named by its
//     field;
//   - the schema of the site's content collection (collectionSchema, src/content.config.ts), whose
//     type is the type of the products the pages read;
//   - the check of the catalog snapshot when it is read back (productSchema, loader.mjs).
// The engine names none of the organisation's fields: they are data of the configuration, turned
// into zod here by their declared type.
//
// zod is Astro's (astro/zod): the collection's schema is built with it, so there is one zod.

import { z } from 'astro/zod';
import { DEDUCED } from './fields.mjs';
import { manualSchema } from './manual-schema.mjs';

/** The file names a poster may have. */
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

/** A poster: a file of the assets folder, by a path inside it, of a format POSTER_EXT names. */
function posterSchema(assets) {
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
 * The fields of a sheet: the base's a member writes (name, section, status, poster; kinds, custom,
 * url, docs, optional — fields.mjs), then the organisation's, in their order.
 * @param {{ members: { assets: string }, vocabulary: { sections: readonly string[], statuses: readonly string[] }, sheetFields: Record<string, any> }} config
 */
export function sheetShape({ members: { assets }, vocabulary: { sections, statuses }, sheetFields }) {
  const ids = (list) => /** @type {[string, ...string[]]} */ ([...list]);
  return {
    name: fieldSchema({ type: 'text' }),
    section: z.enum(ids(sections), { error: missingOr((v) => `unknown section ${JSON.stringify(v)} (expected one of: ${sections.join(', ')})`) }),
    status: z.enum(ids(statuses), { error: missingOr((v) => `${JSON.stringify(v)} is not one of: ${statuses.join(', ')}`) }),
    poster: posterSchema(assets),
    kinds: kindsSchema(),
    // The label of the nature `custom` (natures.mjs): a non-empty text — written empty, it is ill-typed.
    custom: z.string({ error: 'must be a non-empty text (the label of the nature custom)' }).trim().min(1, { error: 'must be a non-empty text (the label of the nature custom)' }).optional(),
    url: httpsUrlSchema(),
    docs: httpsUrlSchema(),
    ...Object.fromEntries(Object.entries(sheetFields).map(([name, spec]) => [name, fieldSchema(spec)])),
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

/**
 * Validates a parsed sheet against the schema of the organisation (sheetShape): a field that is not
 * in it is a problem — deduced by the engine (DEDUCED), or unknown (a typo) —, and so is every field
 * that does not satisfy its schema. Returns the problems (empty when valid) and, when valid, the
 * fields as a product carries them (texts trimmed; an optional opaque field written `null` left out).
 * @param {unknown} sheet
 * @param {Parameters<typeof sheetShape>[0]} config the engine's configuration (../config.mjs)
 * @returns {{ problems: string[], fields: Record<string, unknown> | null }}
 */
export function readSheet(sheet, config) {
  if (!isMapping(sheet)) return { problems: ['the sheet is not a YAML mapping of fields'], fields: null };
  const shape = sheetShape(config);
  const problems = [];
  for (const key of Object.keys(sheet)) {
    if (Object.hasOwn(shape, key)) continue;
    problems.push(Object.hasOwn(DEDUCED, key) ? `field \`${key}\`: not allowed in the sheet (${DEDUCED[key]})` : `field \`${key}\`: unknown field`);
  }
  const parsed = z.object(shape).safeParse(sheet);
  if (!parsed.success) problems.push(...issueProblems(parsed.error.issues));
  if (problems.length) return { problems, fields: null };
  // An optional opaque field written empty (`null`) is absent: left out, as when not written.
  const fields = Object.fromEntries(Object.entries(parsed.data).filter(([k, v]) => !(v == null && config.sheetFields[k]?.type === 'opaque')));
  return { problems, fields };
}

/**
 * The fields of a product, in their order: its slug and origin, the sheet's fields but the poster,
 * what the engine reads of its repository, the path of its poster there and the file of its poster.
 * @param {Parameters<typeof sheetShape>[0] & { artifacts: { kinds: Record<string, unknown> }, repoFiles: readonly string[] }} config
 * @param {import('astro/zod').ZodType} [image] the content collection's schema of a local image
 *   (Astro's image()), for the images of the manual
 */
function productShape(config, image) {
  const { poster: _, ...sheet } = sheetShape(config);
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
    posterPath: z.string(),
    posterFile: z.string(),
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
 * `poster` in place of the snapshot's file name, and each image of its manual given as `image` too,
 * both local files of the snapshot through `image` (Astro's image() of the collection).
 * @param {Parameters<typeof productShape>[0]} config
 * @param {import('astro/zod').ZodType} image
 */
export function collectionSchema(config, image) {
  const { posterFile: _, ...shape } = productShape(config, image);
  return z.object({ ...shape, poster: image });
}
