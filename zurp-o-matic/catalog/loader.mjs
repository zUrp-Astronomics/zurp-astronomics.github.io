// SOURCE: zurp-astronomics-site — Astro content loader of the product repositories: reads the named source once per build, writes the posters and the catalog snapshot, fills the `repoProducts` collection
// AUTHOR: engineer
// DATE: 2026-10-06
// STATUS: active
// REVISED: 2026-10-06 (ticket #72) — full discovery: a repository whose product is invalid is
//   skipped, not fatal (`skipped`), a release with an unreadable date ignored (`ignoredReleases`),
//   both kept in the snapshot for the catalog report
// REVISED: 2026-10-10 (ticket #92) — the products folder of content/ is gone: the snapshot no
//   longer lists the organisation's repositories (`repositories` served only to discover the
//   repository of a product of that folder); each product carries its licences and its URL itself
// REVISED: 2026-10-12 (ticket #96) — the firmware: its files written under firmware/, each product's
//   `firmware` and the manifests rejected (`firmwareRejected`) kept in the snapshot
// REVISED: 2026-10-12 (ticket #101) — `install` replaces `firmware` (ESP Web Tools manifest, .hex,
//   .img.xz), `installRejected` replaces `firmwareRejected`; firmware/ holds the manifest and its files
// REVISED: 2026-10-16 (ticket #107) — firmware/ holds the web bench too; `benchProblems` (a bench not
//   published) kept in the snapshot, required by readSnapshot, warned at the build
// REVISED: 2026-10-20 (ticket #111) — the manual: its images written under manual/, each product's
//   `manual` (tabs rendered, images) and `manualProblems` kept in the snapshot, required by
//   readSnapshot, warned at the build one by one
// REVISED: 2026-10-21 (ticket #119) — the vocabulary of the manuals (content/site.yml under `root`)
//   given to readRepoProducts
//
// Declared in src/content.config.ts. At each build (and `astro dev`/`astro sync`) it:
//   1. reads the source named by ZURP_CATALOG (source.mjs) — the build fails without it;
//   2. reads and validates every product sheet (read.mjs): a product whose sheet has nothing to
//      publish is SKIPPED, with a warning naming the repository and the field (ticket #72: the site
//      publishes what it discovers), one without a poster published without it; a failed read of
//      the source (GitHub answering badly) still fails the build;
//   2b. compares them with the snapshot the previous deployment published (compare.mjs, through the
//      same backend); in the strict mode of the configuration (`strict`), fails the build, listing
//      them, when there is a problem of the read that fails it (STRICT_KINDS of problems.mjs) —
//      before anything is written: nothing to publish. What the comparison finds never fails it,
//      only goes to the snapshot and the report: a failed build would never replace the snapshot it
//      is compared with;
//   2c. reads the README.md and the signal workflow of each product's repository, and looks for the
//      line of the check in its workflows (member-kit.mjs: what it costs in requests);
//   3. EMPTIES .zurp-catalog/ (git-ignored) and writes there:
//        posters/<slug>.<ext>   each poster (none for a product without one), named after the SLUG (Astro names the optimised
//                               variants after the source file: _astro/<slug>.<hash>.webp, the
//                               names the posters of src/assets/posters/ had before ticket #49);
//        artifacts/<sha256>     each artifact of a product's release the engine downloads (the
//                               `download` kinds of the configuration, artifacts.mjs), named after
//                               the SHA-256 of its bytes, as the release carries them; the site
//                               publishes what its interpretation makes of them (for zUrp
//                               Astronomics, src/pages/[slug]/firmware/ and src/pages/[slug]/bench/)
//                               — their bytes never go in the snapshot;
//        manual/<sha256>.<ext>  each image of a product's manual, in its original bytes, named
//                               after their SHA-256 and the extension of its source; given to the
//                               collection as a local image (`image` of each image of the manual),
//                               the site produces its own variants of it — never in the snapshot;
//        member-files.json      the README.md and the signal workflow of each published member
//                               (member-kit.mjs), each its text or null, and the path of its
//                               workflow that holds the line of the check, or null: what the README kit
//                               checks them against, after the kit — never in the snapshot, never
//                               published;
//        remote.json            the snapshot of what was read (no image bytes), of the contract
//                               SNAPSHOT_CONTRACT (readSnapshot refuses any other): the scripts that run
//                               after the build (scripts/check-dist.mjs, zurp-o-matic/readme-kit.mjs)
//                               read THIS, so they see the catalog that was built — the source is
//                               never read twice. It is emptied first, so it never outlives a
//                               failed read: there is no fallback copy. Besides the products (each
//                               with its URL and its two licences, so the page and the README kit
//                               see the same ones), it keeps what was left out, ONE list of
//                               `problems` of one model (problems.mjs: a product skipped, a field of its sheet ignored, left out or missing, a section or a status out of the vocabulary, a release
//                               ignored, what is wrong in a manual, what the organisation's
//                               interpretation leaves out, and what the comparison finds), and the
//                               `comparison` with the snapshot the previous deployment published
//                               (compare.mjs: none, compared or impossible):
//                               zurp-o-matic/catalog/report.mjs prints them. It is the file a
//                               deployment publishes in the repository of the organisation README,
//                               the next build's comparison;
//   4. stores one entry per product, its `poster` (null without one) and the `image` of each image
//      of its manual given to the schema's image() as local files: Astro imports them like an image of src/assets/
//      (same `fsPath`, same variants, no original copied to dist/ as long as only `fsPath` is read
//      outside <Image>/getImage).

import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readConfig } from '../config.mjs';
import { problemWarning } from './report.mjs';
import { catalogSource, githubBackend, simulatorBackend, TOKEN_VAR } from './source.mjs';
import { readRepoProducts } from './read.mjs';
import { comparePublished, readPublished } from './compare.mjs';
import { failsStrict, problemShapeError } from './problems.mjs';
import { MEMBER_FILES_NAME, checkLine, checkSource, readMemberFiles } from './member-kit.mjs';
import { issueProblems, productSchema } from './schema.mjs';
import { vocabularyNotices } from './natures.mjs';

export const SNAPSHOT_DIR = '.zurp-catalog';
export const SNAPSHOT_FILE = `${SNAPSHOT_DIR}/remote.json`;
/**
 * The version of the snapshot's contract (its `contract`): what this engine writes and the only one
 * it reads. Changes whenever the shape of the snapshot does, so that a snapshot written by another
 * engine is refused (rebuild), never read askew.
 */
export const SNAPSHOT_CONTRACT = 15;
/** Where the build keeps the bytes of an artifact it downloaded (artifacts.mjs), named after their SHA-256. */
export const artifactFile = (root, sha256) => join(root, SNAPSHOT_DIR, 'artifacts', sha256);
/** Where the build keeps the original bytes of an image of a manual: its `file`, named after their SHA-256. */
export const manualFile = (root, file) => join(root, SNAPSHOT_DIR, 'manual', file);

/**
 * Reads the named source, compares it with the snapshot published (compare.mjs, through the same
 * backend) and writes .zurp-catalog/ under `root`. Returns the snapshot, every problem in it, and
 * the notices of the configuration (`notices`: the requirements of its natures out of its tabs of a
 * manual, natures.mjs vocabularyNotices — each a line of the build's log, never in the snapshot:
 * they are the organisation's configuration, no member repository's).
 * Throws, listing them, when the configuration is strict and there is a problem that fails it
 * (STRICT_KINDS of problems.mjs: never the comparison's) — then nothing is written.
 * `config`: the engine's configuration (default: zurp-o-matic.yml under `root`, ../config.mjs) —
 * the organisation read, its folders and names in a member repository, its vocabulary, the
 * simulator's folder, the repository of its README, its strict mode.
 * @param {{ root: string, env?: Record<string, string | undefined>, config?: ReturnType<typeof readConfig>, backend?: any }} options
 */
export async function readAndSnapshot({ root, env = process.env, config, backend }) {
  const outDir = join(root, SNAPSHOT_DIR);
  // Emptied BEFORE anything else: if the configuration or the source is missing or the read fails,
  // nothing of a previous build is left to be used.
  rmSync(outDir, { recursive: true, force: true });
  const cfg = config ?? readConfig(root);
  const source = catalogSource(env, { org: cfg.org, simulator: relative(cfg.root, cfg.files.simulator).split('\\').join('/') });
  const be =
    backend ??
    (source === 'github' ? githubBackend({ token: env[TOKEN_VAR] || undefined, org: cfg.org }) : simulatorBackend(cfg.files.simulator, { org: cfg.org }));
  const { products, problems: read } = await readRepoProducts(be, { config: cfg });
  const { comparison, problems: compared } = comparePublished(await readPublished(be, cfg), { products, problems: read }, cfg, SNAPSHOT_CONTRACT);
  const problems = [...read, ...compared];
  const failing = problems.filter(failsStrict);
  if (cfg.strict && failing.length) {
    throw new Error(
      `catalog: ${failing.length} problem(s), and ${cfg.file} is strict (\`strict: true\`): the build fails, nothing is published —\n` +
        failing.map((p) => `  [${p.severity}] ${p.message}`).join('\n') +
        (failing.length < problems.length
          ? `\nand ${problems.length - failing.length} problem(s) only reported, which never fail it —\n` +
            problems.filter((p) => !failsStrict(p)).map((p) => `  [${p.severity}] ${p.message}`).join('\n')
          : ''),
    );
  }
  // What each published member keeps of the README kit (member-kit.mjs): checked after the kit.
  const memberFiles = await readMemberFiles(be, products, checkLine(checkSource(cfg.orgReadmeRepo)));
  mkdirSync(join(outDir, 'posters'), { recursive: true });
  mkdirSync(join(outDir, 'artifacts'), { recursive: true });
  mkdirSync(join(outDir, 'manual'), { recursive: true });
  for (const p of products) {
    if (p.posterFile !== null) writeFileSync(join(outDir, 'posters', p.posterFile), p.posterBytes);
    for (const [sha256, bytes] of p.artifactFiles) writeFileSync(artifactFile(root, sha256), bytes);
    for (const [file, bytes] of p.manualFiles) writeFileSync(manualFile(root, file), bytes);
  }
  const snapshot = {
    contract: SNAPSHOT_CONTRACT,
    source,
    org: cfg.org,
    read: be.describe ?? source,
    products: products.map(({ posterBytes, artifactFiles, manualFiles, ...rest }) => rest),
    problems,
    comparison,
  };
  writeFileSync(join(root, SNAPSHOT_FILE), JSON.stringify(snapshot, null, 2) + '\n');
  writeFileSync(join(outDir, MEMBER_FILES_NAME), JSON.stringify(memberFiles, null, 2) + '\n');
  const notices = vocabularyNotices(cfg.natures, cfg.vocabulary.manualTabs).map((n) => `${relative(cfg.root, cfg.file).split('\\').join('/')}: ${n.message}`);
  return { snapshot, memberFiles, requests: be.requests, notices };
}

/**
 * The snapshot a build wrote (default: .zurp-catalog/remote.json under `root`). Throws, saying to
 * rebuild, when there is none (no build yet, or a build that failed reading), when it is not JSON or not one,
 * when it is of another contract than this engine's (SNAPSHOT_CONTRACT: written by another engine),
 * when one of its products does not satisfy the schema of a product of the organisation
 * (schema.mjs: the engine's base and the configuration's `sheetFields`), or one of its problems is
 * not of the model (problems.mjs) — never a fallback.
 * @param {string} file
 * @param {ReturnType<typeof readConfig>} [config] the engine's configuration (default: the site's)
 */
export function readSnapshot(file, config = readConfig()) {
  const rebuild = 'rebuild the site (ZURP_CATALOG=simulator|github)';
  if (!existsSync(file)) {
    throw new Error(`no catalog snapshot at ${file} — build the site first (ZURP_CATALOG=simulator|github)`);
  }
  let snapshot;
  try {
    snapshot = JSON.parse(readFileSync(file, 'utf8'));
  } catch (e) {
    throw new Error(`${file}: not a catalog snapshot, unreadable JSON (${e.message}) — ${rebuild}`);
  }
  if (snapshot === null || typeof snapshot !== 'object' || Array.isArray(snapshot)) throw new Error(`${file}: not a catalog snapshot — ${rebuild}`);
  if (snapshot.contract !== SNAPSHOT_CONTRACT) {
    const what = 'contract' in snapshot ? `of contract ${JSON.stringify(snapshot.contract)}` : 'without a contract version';
    throw new Error(`${file}: a catalog snapshot ${what}, this engine reads contract ${SNAPSHOT_CONTRACT} only — ${rebuild}`);
  }
  const lists = ['products', 'problems'];
  const comparison = snapshot.comparison;
  if (!lists.every((k) => Array.isArray(snapshot[k])) || !(comparison && typeof comparison === 'object' && ['none', 'compared', 'impossible'].includes(comparison.state))) {
    throw new Error(`${file}: not a catalog snapshot (${lists.join(', ')}, comparison) — rebuild`);
  }
  snapshot.problems.forEach((p, i) => {
    const why = problemShapeError(p);
    if (why) throw new Error(`${file}: problem #${i + 1} is not a problem of the catalog (${why}) — ${rebuild}`);
  });
  const schema = productSchema(config);
  snapshot.products.forEach((p, i) => {
    const parsed = schema.safeParse(p);
    if (!parsed.success) {
      const name = typeof p?.slug === 'string' ? `product ${p.slug}` : `product #${i + 1}`;
      throw new Error(`${file}: ${name} does not satisfy the schema of a product (${issueProblems(parsed.error.issues).join('; ')}) — ${rebuild}`);
    }
  });
  return snapshot;
}

/**
 * The Astro loader (src/content.config.ts): the configuration is the zurp-o-matic.yml of the
 * site's root (Astro's `root`).
 */
export function repoProductsLoader() {
  return {
    name: 'zurp-repo-products',
    async load({ store, parseData, logger, config }) {
      const root = fileURLToPath(config.root);
      const { snapshot, requests, notices } = await readAndSnapshot({ root });
      store.clear();
      for (const p of snapshot.products) {
        const { posterFile, ...fields } = p;
        // The local files of the snapshot, relative to it (`filePath`): the poster, the images of the manual.
        const manual = p.manual && { ...p.manual, images: p.manual.images.map((i) => ({ ...i, image: `./manual/${i.file}` })) };
        const data = await parseData({
          id: p.slug,
          data: { ...fields, manual, poster: posterFile === null ? null : `./posters/${posterFile}` },
          filePath: join(root, SNAPSHOT_FILE),
        });
        store.set({ id: p.slug, data, filePath: SNAPSHOT_FILE });
      }
      for (const p of snapshot.problems) logger.warn(problemWarning(p));
      // The configuration's notices (natures.mjs, vocabularyNotices): said, the build goes on.
      for (const n of notices) logger.warn(n);
      logger.info(
        `catalog source: ${snapshot.read} — ${snapshot.products.length} product(s) with a sheet` +
          (snapshot.problems.length ? `, ${snapshot.problems.length} problem(s)` : '') +
          (snapshot.products.length ? ` (${snapshot.products.map((p) => p.slug + (p.release ? ` ${p.release.tag}` : '')).join(', ')})` : '') +
          `; licences detected by GitHub: ${snapshot.products.filter((p) => p.license).map((p) => `${p.slug} ${p.license.spdx_id ?? p.license.name}`).join(', ') || 'none'}` +
          `; files of the root: ${snapshot.products.flatMap((p) => Object.entries(p.repoFiles).filter(([, text]) => text !== null).map(([path]) => `${p.slug} ${path}`)).join(', ') || 'none'}` +
          `; artifacts: ${snapshot.products.filter((p) => p.artifacts).map((p) => `${p.slug} ${p.artifacts.tag} (${p.artifacts.files.length})`).join(', ') || 'none'}` +
          `; manual: ${snapshot.products.filter((p) => p.manual).map((p) => `${p.slug} (${p.manual.tabs.map((t) => `${t.id} ${t.files.map((f) => f.lang).join('/')}`).join(', ')})`).join(', ') || 'none'}` +
          (requests !== undefined ? `, ${requests} API request(s)` : ''),
      );
    },
  };
}
