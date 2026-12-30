// SOURCE: zurp-astronomics-site — reads the product repositories: the sheet 9_Assets/zurp.yml, its poster, the GitHub releases, the artifacts of a release and the files of its root the organisation declares, interpreted by the organisation; validates the sheet
// AUTHOR: engineer
// DATE: 2026-10-06
// STATUS: active
// REVISED: 2026-10-06 (ticket #62) — the status is the sheet's, never deduced from a release (the
//   human: « repo public != projet releasé »); a release gives the version, the rank, a rebuild
// REVISED: 2026-10-06 (ticket #66) — each product carries `license`, its repository's licence as the
//   backend lists it (GitHub's detection of the LICENSE file; null when there is none)
// REVISED: 2026-10-06 (ticket #72) — full discovery: an invalid product is SKIPPED (reported, never
//   thrown: a repository's product is left out, the others are published); the poster is
//   decoded (sharp); a release with an unreadable `published_at` is ignored, reported
// REVISED: 2026-10-06 (ticket #75) — the hardware licence: LICENSE-HARDWARE at the root of a product's
//   repository, its first non-empty line (`hardwareLicense`), the one file read outside 9_Assets/
// REVISED: 2026-10-10 (ticket #92) — the products folder of content/ and its backend are gone:
//   every backend is a set of repositories, and every product's hardware licence is read from its
//   repository
// REVISED: 2026-10-12 (ticket #96) — the firmware: the manifest zurp-firmware.json of ONE release and
//   the files it names, the second exception to the rule below (arbitrated by the human); each
//   product carries `firmware`, the release rejected in `firmwareRejected`
// REVISED: 2026-10-12 (ticket #101) — the ESP Launchpad publication is gone: what a release publishes
//   to install (ESP Web Tools manifest.json, .hex, .img.xz) is `install`, a rejected manifest in
//   `installRejected`; the second exception below is rewritten
// REVISED: 2026-10-16 (ticket #107) — the web bench of the release selected (`install.bench`),
//   downloaded beside an install only; its problems in `benchProblems`, a key of their own
// REVISED: 2026-10-20 (ticket #111) — the manual: 9_Assets/manual/<tab>.<lang>.md and the images it
//   shows (manual.mjs), each product's `manual`, its problems in `manualProblems` (never a skip)
// REVISED: 2026-10-21 (ticket #119) — <tab> is a tab of the vocabulary (content/site.yml,
//   `manualTabIds`); 9_Assets/manual/ is listed (the backend's listDir), a .md outside the
//   vocabulary is in `manualProblems`
//
// THE RULES (the human's, 2026-10-06 — see the workshop's plans/catalogue-dynamique.md):
//   - the site reads ONLY 9_Assets/ of a product repository, plus its GitHub releases, plus the files
//     at its root the organisation declares (`repoFiles` of zurp-o-matic.yml: for zUrp Astronomics
//     its hardware licence, ticket #75 — an exception arbitrated by the human), each delivered as its
//     text, null when absent. Never the README, never the docs, no other file, no other directory
//     for the catalog: the README.md and the signal workflow of a published member are read by the
//     loader for the README kit only, never given to the catalog (member-kit.mjs).
//     9_Assets/manual/ is in 9_Assets/: the manual's files, by their names, and the images they show
//     (ticket #111, manual.mjs);
//   - of the files attached to the releases, it reads ONLY those of ONE release — the latest
//     published one carrying a file of a kind that selects a release — and of the kinds the
//     organisation declares (`artifacts` of zurp-o-matic.yml): the files of a `download` kind are
//     downloaded, those of a `link` kind only LISTED (their name, size and browser_download_url,
//     from the list of releases); nothing else attached is read (artifacts.mjs). What they mean is
//     the organisation's interpretation (interpretation.mjs), a module of its site: for zUrp
//     Astronomics, src/lib/catalog-interpretation.mjs;
//   - the sheet is 9_Assets/zurp.yml. A repository without it is not in the catalog (that leaves out
//     `.github`, the site's own repository, drafts);
//   - its fields are those of a product's schema (schema.mjs) minus what is deduced: the engine's
//     base (name, section, status, poster, readmeImage: fields.mjs) and the organisation's own
//     (`sheetFields` of zurp-o-matic.yml), checked by their declaration; any other field — unknown
//     (a typo, a field of another organisation) or deduced — is ignored, said by a notice (`sheet-field-ignored`), and
//     the product is published. What is deduced:
//       slug      the repository name in lower case (`Kraken` → `kraken`)
//       repo      the repository's URL (the « Source » link)
//       release   the latest release: its tag, as is (the version shown), and its `published_at`
//                 (the moment it appears on the Releases page; it ranks the product in its section)
//       license   the SOFTWARE licence: the one GitHub detects in the repository's LICENSE file, as
//                 the list of the organisation's repositories gives it (no other request, LICENSE is
//                 never read); null when there is none — never an error
//       artifacts null, or the files of the kinds the organisation declares of the release that
//                 carries them (its tag, its `published_at` — it may be older than `release`):
//                 artifacts.mjs; each marked `published` as the organisation's interpretation says
//       repoFiles each file of the root the organisation declares (`repoFiles`), its text (UTF-8, as
//                 written), null when the file is absent (a 404) — never an error. Any other failure
//                 of the read is the backend's, and fails the build like any other
//       manual    null, or the product's manual (ticket #111, manual.mjs): its tabs, each the
//                 Markdown of every file of it as written, in every language it is written in, and
//                 the images they show, in their original bytes; what is wrong in it is a problem
//                 (`manual-left-out`), the product is published all the same
//       posterPath
//                 the poster as the repository holds it, 9_Assets/<the file `poster:` names>: the
//                 README header shows it (readme-kit.mjs); null when the product is published
//                 without a poster (below)
//       readmeImagePath
//                 the image the README header shows in place of the poster, 9_Assets/<the file
//                 `readmeImage:` names>; null without one, or when it is left out (below)
//     The poster is the file of 9_Assets/ named by `poster:`;
//   - the status (`wip`, `future`, `released`) is WRITTEN in the sheet: the human decides it. It is
//     never deduced from the releases — an alpha release of a firmware does not make the product
//     released (« repo public != projet releasé »);
//   - a release gives the version shown, the rank in the section, a rebuild — and, when it carries
//     a file of a selecting kind, the artifacts (above) — nothing else. NO
//     analysis of a release's name, tag or pre-release box: « tant que ça pop ça update ». A
//     prerelease counts like any other. Only drafts are left out: they are not on the Releases page
//     (no `published_at`, and invisible without push access anyway);
//   - the sheets come from elsewhere, so they are read here (schema.mjs, readSheet). A product with
//     nothing to publish (a `name`, a `section` or a `status` missing or that is not a text,
//     unreadable YAML, a sheet that is no mapping, a slug reserved by the configuration
//     (`reservedSlugs`) or that cannot be a page) is SKIPPED: each of its problems is a
//     `product-skipped`, naming the repository and the field, and the others are read (ticket #72,
//     the human: « le site publie ce qu'il découvre »): the loader leaves it out of the catalog
//     with a warning (loader.mjs). The rest is published and said (the doctrine « blocking by
//     danger only », 2026-12-02, and the human's principle of 2026-12-03: the engine blocks the
//     danger, says the inattention, respects the intention): a field unknown or deduced is ignored
//     (`sheet-field-ignored`), a field ill-formed is left out (`sheet-field-left-out`: an image out
//     of the assets folder or of a refused extension included, never read), a field the
//     organisation expects and the sheet does not write is said missing (`sheet-field-missing`), a
//     section or a status out of the vocabulary is published as written (`sheet-off-vocabulary`),
//     never rewritten — one that differs from the vocabulary by its case alone is of it, carried as
//     the vocabulary writes it, said by nothing (schema.mjs, readSheet) —, and a product
//     without a poster is published without one — none declared is a notice (`poster-undeclared`: the
//     poster is optional), one declared whose file is absent or does not decode as an image is a
//     fault (`poster-left-out`) —, one whose `readmeImage` is absent or does not
//     decode without it (`readme-image-left-out`; none declared is said by nothing) — each naming
//     the repository, the sheet and the field;
//   - a release whose `published_at` cannot be read is IGNORED (`release-ignored`), the product is
//     read with its other releases;
//   - the natures a sheet declares (`kinds`, natures.mjs) are published as written: an unknown one,
//     one listed twice, `custom` without its label or a label without `custom` is a notice
//     (`nature-notice`), never a skip — only the types of `kinds` and `custom` are the sheet's; a
//     requirement of a nature declared and not met is a notice too (`nature-unmet`, and
//     `nature-unmet-blocking` at the status published), in the words of the upstream check, which
//     says each as a warning;
//   - what the organisation's interpretation finds wrong never skips the product: its problems are
//     of the kinds the engine gives an organisation (`org-left-out`, `org-notice`: problems.mjs),
//     each naming the repository and the place the organisation gives;
//   - only what was READ and is wrong, or is absent (a 404), skips a product: an error of the
//     backend itself (GitHub answering badly, source.mjs) is never caught here, it fails the build.
// Every gap is ONE list of problems of one model (problems.mjs: the repository, the release, the
// file, the field, the severity — what is not published — and the message).
//
// The backends are the two of source.mjs, the simulator and GitHub (ticket #92: the third one, for
// the products folder of content/, is gone with that folder).
//
// THE ORGANISATION'S VALUES ARE ITS CONFIGURATION (zurp-o-matic.yml, ../config.mjs): the folder of
// a member's assets (9_Assets above), the name of its sheet (zurp.yml), its manual's folder, the
// sections and the statuses of its vocabulary. Every function below that needs one is given the
// configuration.

import { readArtifacts } from './artifacts.mjs';
import { IMAGE_FIELDS } from './fields.mjs';
import { interpretProduct, loadInterpretation } from './interpretation.mjs';
import { readManual } from './manual.mjs';
import { evaluateNatures, findingPlace } from './natures.mjs';
import { fieldOf, problem } from './problems.mjs';
import { POSTER_EXT, readSheet } from './schema.mjs';
import { SLUG } from '../config.mjs';
import { notInstalled } from '../packages.mjs';

const { default: yaml } = await import('js-yaml').catch(notInstalled('js-yaml'));
const { default: sharp } = await import('sharp').catch(notInstalled('sharp'));

/**
 * YAML's floats but those that are not finite: `.inf`, `-.inf`, `+.inf`, `.nan`, in every case YAML
 * writes them (`.Inf`, `.NAN`...), are not resolved as numbers, so an unquoted one is the text
 * written. Every other float is read as YAML's own type reads it. Written with the explicit tag
 * (`!!float .inf`), one is a YAML error: no number can be built of it.
 */
const FINITE_FLOAT = new yaml.Type(yaml.types.float.tag, {
  kind: yaml.types.float.kind,
  resolve: (data) => yaml.types.float.resolve(data) && Number.isFinite(yaml.types.float.construct(data)),
  construct: yaml.types.float.construct,
  predicate: yaml.types.float.predicate,
  represent: yaml.types.float.represent,
  defaultStyle: yaml.types.float.defaultStyle,
});

/**
 * The YAML of a sheet: the core schema of YAML (mappings, lists, texts, numbers, booleans, null) and
 * its merge keys (`<<`), without its other types. A sheet is read as written, so that a value is
 * the same in the catalog and in its snapshot (JSON), and an opaque field (fields.mjs) is passed on
 * to the organisation's interpretation as the snapshot keeps it:
 *   - an unquoted date or timestamp is its text, never a Date;
 *   - an unquoted `.inf` or `.nan` (FINITE_FLOAT) is its text, never Infinity or NaN, which JSON
 *     cannot carry: no number that is not finite reaches a product, whatever its field (a field
 *     of type number written `.inf` is a text where a number is due: its product is skipped, or
 *     the field left out when it is optional);
 *   - no binary, set or ordered map either: their values are not JSON's.
 * The integers and the finite floats are YAML's (`1e3`, `0x1F`, `-0`, `3.3`).
 */
const SHEET_SCHEMA = yaml.CORE_SCHEMA.extend({ implicit: [FINITE_FLOAT, yaml.types.merge] });

/** Whether a sheet as YAML reads it is a mapping of fields. */
const isSheet = (sheet) => sheet !== null && typeof sheet === 'object' && !Array.isArray(sheet);

/** What sharp reports for the formats of POSTER_EXT (AVIF is a HEIF container). */
const POSTER_FORMATS = new Set(['png', 'jpeg', 'webp', 'heif']);

/**
 * The latest release of a list as GitHub returns it, by `published_at`; null when there is none.
 * Drafts (not on the Releases page) are left out; nothing else is looked at. A release whose
 * `published_at` cannot be read is left out too, and described in `ignored` (when given).
 * @param {Array<{ tag_name?: string, published_at?: string | null, draft?: boolean }>} releases
 * @param {Array<{ tag: string, message: string }>} [ignored] receives, per release left out for an
 *   unreadable date, its tag and the message
 * @returns {{ tag: string, publishedAt: string } | null}
 */
export function latestRelease(releases, ignored = []) {
  let best = null;
  for (const r of releases) {
    if (r.draft || !r.published_at) continue;
    const t = Date.parse(r.published_at);
    if (Number.isNaN(t)) {
      ignored.push({ tag: String(r.tag_name), message: `release ${JSON.stringify(r.tag_name)}: unreadable published_at ${JSON.stringify(r.published_at)} — release ignored` });
      continue;
    }
    if (!best || t > best.t) best = { t, tag: String(r.tag_name), publishedAt: new Date(t).toISOString() };
  }
  return best && { tag: best.tag, publishedAt: best.publishedAt };
}

/**
 * The files of the root of repository `repo` the organisation declares (`repoFiles`), each its text
 * (UTF-8, as written) or null when it is absent. A failed read (anything but a 404) is not caught:
 * it throws.
 * @param {{ readFile(repo: string, path: string): Promise<Buffer | null> }} backend
 * @param {string} repo
 * @param {readonly string[]} paths
 * @returns {Promise<Record<string, string | null>>}
 */
export async function readRepoFiles(backend, repo, paths) {
  const out = {};
  for (const path of paths) {
    const raw = await backend.readFile(repo, path);
    out[path] = raw === null ? null : raw.toString('utf8');
  }
  return out;
}

/**
 * The file and the field of a member repository a requirement of a nature not met is about
 * (problems.mjs): the sheet and the field for a field, the file of the root for one, none for a file
 * of the manual (absent: it has no path of its own) and for one of several.
 * @param {any} req
 * @param {{ sheet: string }} members
 * @returns {{ file: string | null, field: string | null }}
 */
function requirementWhere(req, members) {
  if ('field' in req) return { file: members.sheet, field: req.field };
  if ('repoFile' in req) return { file: req.repoFile, field: null };
  return { file: null, field: null };
}

/**
 * Why `bytes` cannot be a poster or the image of a README header, or null when they decode as a PNG,
 * JPEG, WebP or AVIF image. Decoded in full here, so that a corrupt file is left out of its product
 * (`poster-left-out`, `readme-image-left-out`), a poster never given to Astro's image pipeline, which
 * would fail the build on it.
 * @param {Buffer} bytes
 */
export async function sheetImageProblem(bytes) {
  try {
    const meta = await sharp(bytes).metadata();
    if (!POSTER_FORMATS.has(meta.format) || !meta.width || !meta.height) {
      return `is not a PNG, JPEG, WebP or AVIF image (read as ${JSON.stringify(meta.format ?? null)})`;
    }
    await sharp(bytes).stats();
    return null;
  } catch (e) {
    return `does not decode as an image (${String(e?.message ?? e).split('\n')[0]})`;
  }
}

/**
 * The image the field `field` of a sheet names (IMAGE_FIELDS of fields.mjs), read when the sheet names
 * it well (readSheet: a text, a path inside the assets folder, of a format POSTER_EXT names —
 * anything else is left out of the product, never read). Its `path` in the repository and its
 * `bytes` when they decode as an image, null both otherwise; `missing`: why a file named well is not
 * one, or null.
 * @param {{ readFile(repo: string, path: string): Promise<Buffer | null> }} backend
 * @param {string} repo
 * @param {{ sheet: any, leftOut: Array<{ field: string }>, assets: string }} read the sheet as YAML
 *   reads it, its fields left out (readSheet), the assets folder of a member
 * @param {string} field
 * @returns {Promise<{ path: string | null, bytes: Buffer | null, missing: string | null }>}
 */
async function readSheetImage(backend, repo, { sheet, leftOut, assets }, field) {
  const none = { path: null, bytes: null, missing: null };
  if (!isSheet(sheet) || typeof sheet[field] !== 'string' || leftOut.some((l) => l.field === field)) return none;
  const path = `${assets}/${sheet[field]}`;
  const bytes = await backend.readFile(repo, path);
  if (bytes === null) return { ...none, missing: `${path} does not exist in the repository` };
  const bad = await sheetImageProblem(bytes);
  return bad ? { ...none, missing: `${path} ${bad}` } : { path, bytes, missing: null };
}

/**
 * Reads every repository of the backend and returns the products it holds, in repository-name
 * order, with the problems found (problems.mjs), in the same order — never throws for a product:
 * an invalid one is skipped, each of its problems a `product-skipped` whose message is prefixed by
 * its place; what its sheet writes that is published without, or out of the vocabulary, is said
 * (`sheet-field-ignored`, `sheet-field-left-out`, `sheet-field-missing`, `sheet-off-vocabulary`),
 * and so is a product published
 * without a poster (`poster-undeclared`: none declared; `poster-left-out`: the one declared cannot be
 * shown) or without the image its sheet names for its README header
 * (`readme-image-left-out`). An error of the backend (a failed request) is not caught:
 * it throws.
 * The files of its root the organisation declares (`repoFiles`) and the artifacts of its release
 * (artifacts.mjs) are read once the product is valid, then given to the organisation's
 * interpretation (interpretation.mjs), whose problems join the list (`org-left-out`, `org-notice`)
 * and which says which artifacts it publishes; what is wrong in its manual is a `manual-left-out`.
 * @param {{ listRepos(): Promise<Array<{name: string, url: string, license?: { spdx_id: string | null, name: string | null } | null}>>, readFile(repo: string, path: string): Promise<Buffer | null>, listDir(repo: string, path: string): Promise<null | Array<{ name: string, type: string }>>, listReleases(repo: string): Promise<any[]>, downloadAsset(repo: string, release: any, asset: any): Promise<Buffer>, describe?: string }} backend
 * @param {{ config: ReturnType<typeof import('../config.mjs').parseConfig> }} options the engine's
 *   configuration: the organisation's folders and names in a member repository, its sections,
 *   statuses and manual tabs
 * @returns {Promise<{ products: any[], problems: Array<ReturnType<typeof problem>>, images: Array<{ repo: string, field: string, path: string, bytes: Buffer }> }>}
 *   `images`: each image a sheet names that was read and decodes, by its field and its path — those
 *   of a sheet refused included, for the upstream check (their extension)
 */
export async function readRepoProducts(backend, { config }) {
  const { assets, sheet: sheetPath } = config.members;
  const interpretation = await loadInterpretation(config);
  const products = [];
  const problems = [];
  const images = [];
  for (const { name: repoName, url, license } of await backend.listRepos()) {
    const raw = await backend.readFile(repoName, sheetPath);
    if (raw === null) continue; // no sheet: not in the catalog
    const where = `repository ${repoName} (${sheetPath})`;
    const origin = `repository ${repoName}`;
    // A problem of the sheet is in its file (a field of it, when it names one); the slug's is of the repository's name.
    let slugProblem = null;
    const skip = (texts) => {
      for (const text of texts) {
        const file = text === slugProblem ? null : sheetPath;
        problems.push(problem('product-skipped', { repo: repoName, file, field: fieldOf(text), message: `${where}: ${text}` }));
      }
    };
    let sheet;
    try {
      sheet = yaml.load(raw.toString('utf8'), { filename: `${repoName}/${sheetPath}`, schema: SHEET_SCHEMA });
    } catch (e) {
      skip([`not valid YAML — ${e.message.split('\n')[0]}`]);
      continue;
    }
    const slug = repoName.toLowerCase();
    const { problems: own, ignored: unread, leftOut, missing, offVocabulary, fields } = readSheet(sheet, config);
    // The slugs the site reserves are its configuration's (`reservedSlugs`): the engine has none.
    if (!SLUG.test(slug) || config.reservedSlugs.includes(slug)) {
      const reserved = config.reservedSlugs.length ? `; not ${config.reservedSlugs.join(', ')}` : '';
      slugProblem = `repository name: slug ${JSON.stringify(slug)} cannot be a page of the site (lower-case letters, digits, - and _ only${reserved})`;
      own.push(slugProblem);
    }
    // The poster: read when the sheet names it well (readSheetImage), even if another field skips the
    // product: the upstream check reads it (its extension). A product without one is published without
    // a poster, said: none declared (`poster-undeclared`, a notice: it is optional), or the one declared
    // absent or not decoding (`poster-left-out`, a fault) — the doctrine
    // « blocking by danger only », 2026-12-02: no poster endangers nothing, the pages and the README
    // kit render a product without one. Decoded here, so that bytes Astro could not read never
    // reach it. REACTIVATE the skip (these texts in `own`) if a site comes to need a poster to
    // render a product — today each renders one without.
    const poster = await readSheetImage(backend, repoName, { sheet, leftOut, assets }, 'poster');
    const [posterKind, posterMissing] = isSheet(sheet) && sheet.poster === undefined ? ['poster-undeclared', 'none declared'] : ['poster-left-out', poster.missing];
    // The image of the README header, read the same: without one, or with one left out, the header
    // shows the poster. None declared is a choice, said by nothing.
    const readmeImage = await readSheetImage(backend, repoName, { sheet, leftOut, assets }, 'readmeImage');
    for (const [field, { path, bytes }] of Object.entries({ poster, readmeImage })) {
      if (path !== null) images.push({ repo: repoName, field, path, bytes });
    }
    if (own.length) {
      skip(own);
      continue;
    }
    // What the sheet writes that the product is published without, or out of the vocabulary: each
    // said by its notice, in the words of the upstream check (../member-check/check.mjs says them as
    // its warnings). Said only of a product published: a product skipped is said by its skip alone.
    for (const [kind, list] of [['sheet-field-ignored', unread], ['sheet-field-left-out', leftOut], ['sheet-field-missing', missing], ['sheet-off-vocabulary', offVocabulary]]) {
      for (const { field, text } of list) problems.push(problem(kind, { repo: repoName, file: sheetPath, field, message: `${where}: ${text}` }));
    }
    if (posterMissing !== null) {
      problems.push(problem(posterKind, { repo: repoName, file: sheetPath, field: 'poster', message: `${where}: field \`poster\`: ${posterMissing} — the product is published without a poster` }));
    }
    if (readmeImage.missing !== null) {
      const shown = poster.path === null ? 'no image' : 'the poster';
      problems.push(problem('readme-image-left-out', { repo: repoName, file: sheetPath, field: 'readmeImage', message: `${where}: field \`readmeImage\`: ${readmeImage.missing} — the product is published without it, the header of its README shows ${shown}` }));
    }
    const ignored = [];
    const releases = await backend.listReleases(repoName);
    const release = latestRelease(releases, ignored);
    for (const { tag, message } of ignored) {
      problems.push(problem('release-ignored', { repo: repoName, release: tag, field: 'published_at', message: `${origin}: ${message}` }));
    }
    const repoFiles = await readRepoFiles(backend, repoName, config.repoFiles);
    const { artifacts, files: artifactFiles } = await readArtifacts(backend, repoName, releases, config);
    const { manual, problems: manualOwn, files: manualFiles } = await readManual(backend, repoName, { origin }, config);
    // The sheet's fields but its images: a product carries the path of each, never the sheet's value.
    const sheetFields = Object.fromEntries(Object.entries(fields).filter(([name]) => !Object.hasOwn(IMAGE_FIELDS, name)));
    const product = {
      slug,
      origin,
      // The sheet's fields, the base's and the organisation's, in the order of the schema.
      ...sheetFields,
      repo: url,
      release,
      license: license ?? null,
      artifacts,
      repoFiles,
      manual,
      // The poster as the member repository holds it, the file its sheet names: the path the
      // README header shows, relative to the repository's root. Null without a poster: a poster read
      // and decoded, or none, never a path to a file the product does not carry.
      posterPath: poster.path,
      // Named after the slug, not after the sheet's file: Astro names the optimised variants after
      // the source file (_astro/<name>.<hash>.webp). Null without a poster.
      posterFile: poster.path === null ? null : `${slug}${poster.path.match(POSTER_EXT)[0].toLowerCase()}`,
      // The image of the README header, in place of the poster there: its path, or null, the same.
      readmeImagePath: readmeImage.path,
    };
    // The organisation's reading of the product, as the snapshot will keep it: its problems, and
    // which of its artifacts it publishes.
    if (interpretation) {
      const bytes = (sha256) => {
        if (!artifactFiles.has(sha256)) throw new Error(`zurp-o-matic: ${interpretation.file}: interpret() of ${slug} asks for the bytes of ${sha256}, no artifact downloaded`);
        return artifactFiles.get(sha256);
      };
      const { problems: own, published } = interpretProduct(interpretation, product, { repo: repoName, bytes });
      problems.push(...own);
      if (published) for (const file of artifacts?.files ?? []) file.published = published.has(file.name);
    }
    problems.push(...manualOwn);
    // The natures it declares are published as written: what its declaration gets wrong (an unknown
    // nature, one listed twice, `custom` and its label at odds) and what they require that it lacks
    // are notices, never a skip, strict mode included (natures.mjs) — each in the words of the
    // upstream check (../member-check/check.mjs), which says each as a warning. A requirement not
    // met at the status published (its severity `error`) is `nature-unmet-blocking`, the kind of the
    // snapshot's contract: what it marks is the status, it blocks nothing. No nature declared is the
    // check's warning alone.
    for (const f of evaluateNatures(product, config.natures, config.readmeKit?.releasedStatus ?? null)) {
      const message = `${origin} (${findingPlace(f, config.members)}): ${f.message}`;
      if (f.reason === 'declaration') problems.push(problem('nature-notice', { repo: repoName, file: sheetPath, field: f.field, message }));
      if (f.reason === 'requirement') {
        const kind = f.severity === 'error' ? 'nature-unmet-blocking' : 'nature-unmet';
        problems.push(problem(kind, { repo: repoName, ...requirementWhere(f.requirement, config.members), message }));
      }
    }
    products.push({
      ...product,
      posterBytes: poster.bytes,
      // sha256 → bytes of each artifact downloaded: written beside the snapshot, never in it.
      artifactFiles,
      // local file name → original bytes of each image of the manual: written beside the snapshot, never in it.
      manualFiles,
    });
  }
  return { products, problems, images };
}
