// The comparison of a build with the snapshot the previous deployment published. A product that
// disappears breaks the README of its member (its badges, already pasted, answer 404), and a
// version that goes back is a release deleted or unpublished: neither is an error of a sheet, so
// only a comparison sees them.
//
// WHERE THE PUBLISHED SNAPSHOT IS. Each deployment pushes the snapshot of its build to the
// repository of the organisation README (`orgReadmeRepo` of zurp-o-matic.yml), at
// PUBLISHED_SNAPSHOT, with the report at PUBLISHED_REPORT (.github/workflows/deploy.yml, job
// `org-readme`): the one repository the engine writes in. The build reads it back through the
// backend it reads the members with (source.mjs `readFile`), so the simulator exercises it offline
// like GitHub: a simulator holding repos/<orgReadmeRepo>/<PUBLISHED_SNAPSHOT> has a published
// snapshot. That repository has no sheet: it is never a member.
//
// WHAT IS READ of it: its contract, the slug of each product and its latest release (tag,
// published_at) — nothing else, not the schema of its products: a snapshot whose products changed
// shape is still compared, as long as its contract is this engine's.
//
// WHAT IT GIVES, problems of the catalog (problems.mjs), after those of the read:
//   product-gone           a product of the published snapshot that is not in this catalog
//                          (skipped by this build, or no member holds it any more);
//   release-receded        a product whose latest release was published before the one the
//                          published snapshot has, or which has no release any more;
//   comparison-impossible  the published snapshot is not JSON, not a snapshot, of another contract,
//                          or a product of it without a slug or with a release unreadable — the
//                          build goes on, nothing compared.
// No published snapshot (a first publication) is no problem: the comparison says so, the report
// prints it in one line. A failed read of the backend (anything but a 404) is the backend's: it
// fails the build, like every other read.

import { problem } from './problems.mjs';

/** Where a deployment pushes the snapshot of its build, in the repository of the organisation README. */
export const PUBLISHED_SNAPSHOT = 'zurp-o-matic/snapshot.json';
/** Where a deployment pushes the report of its build (report.mjs, its Markdown), beside the snapshot. */
export const PUBLISHED_REPORT = 'zurp-o-matic/report.md';

const isMapping = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isDate = (v) => typeof v === 'string' && !Number.isNaN(Date.parse(v));

/** The name of the repository of the organisation README, without its owner (`orgReadmeRepo` is owner/name, ../config.mjs). */
export const orgReadmeName = (config) => config.orgReadmeRepo.slice(config.org.length + 1);

/**
 * The snapshot the previous deployment published, as the backend reads it: its bytes, or null
 * when there is none.
 * @param {{ readFile(repo: string, path: string): Promise<Buffer | null> }} backend
 * @param {{ org: string, orgReadmeRepo: string }} config
 */
export async function readPublished(backend, config) {
  return backend.readFile(orgReadmeName(config), PUBLISHED_SNAPSHOT);
}

/**
 * What the snapshot published holds for the comparison, or why it cannot be compared.
 * @param {Buffer} raw
 * @param {number} contract the contract this engine reads (loader.mjs)
 * @returns {{ products: Array<{ slug: string, release: null | { tag: string, publishedAt: string } }> } | { impossible: string }}
 */
function publishedOf(raw, contract) {
  let snapshot;
  try {
    snapshot = JSON.parse(raw.toString('utf8'));
  } catch (e) {
    return { impossible: `not JSON (${String(e?.message ?? e).split('\n')[0]})` };
  }
  if (!isMapping(snapshot)) return { impossible: 'not a catalog snapshot' };
  if (snapshot.contract !== contract) {
    const what = 'contract' in snapshot ? `of contract ${JSON.stringify(snapshot.contract)}` : 'without a contract version';
    return { impossible: `a catalog snapshot ${what}, this engine compares contract ${contract} only` };
  }
  if (!Array.isArray(snapshot.products)) return { impossible: 'not a catalog snapshot (no list of products)' };
  const products = [];
  for (const [i, p] of snapshot.products.entries()) {
    if (!isMapping(p) || typeof p.slug !== 'string' || p.slug === '') return { impossible: `product #${i + 1} has no slug` };
    const r = p.release;
    if (r !== null && !(isMapping(r) && typeof r.tag === 'string' && isDate(r.publishedAt))) {
      return { impossible: `product ${p.slug}: its release is not { tag, publishedAt }` };
    }
    products.push({ slug: p.slug, release: r && { tag: r.tag, publishedAt: r.publishedAt } });
  }
  return { products };
}

/** The name of a product's repository: the last segment of its URL (`repo`). */
const repoName = (product) => String(product.repo).replace(/\/+$/, '').split('/').pop() || product.slug;

const version = (release) => (release ? `${release.tag} (published ${release.publishedAt})` : 'no release');

/**
 * This build compared with the snapshot published: `comparison`, what the snapshot keeps of it —
 * { repo, file, state: 'none' | 'compared' | 'impossible', products: number | null } (`products`: the
 * products of the published snapshot, when compared) —, and the problems it finds.
 * @param {Buffer | null} raw the published snapshot, as readPublished gives it
 * @param {{ products: Array<{ slug: string, repo: string, release: null | { tag: string, publishedAt: string } }>, problems: Array<{ kind: string, repo: string }> }} built
 *   the products of this build and the problems of its read (a product skipped is said so)
 * @param {{ org: string, orgReadmeRepo: string }} config
 * @param {number} contract the contract this engine reads (loader.mjs)
 */
export function comparePublished(raw, { products, problems }, config, contract) {
  const where = `${config.orgReadmeRepo}, ${PUBLISHED_SNAPSHOT}`;
  const comparison = { repo: config.orgReadmeRepo, file: PUBLISHED_SNAPSHOT, state: 'none', products: null };
  if (raw === null) return { comparison, problems: [] };
  const published = publishedOf(raw, contract);
  if ('impossible' in published) {
    const message = `the snapshot published (${where}): ${published.impossible} — comparison impossible, nothing compared`;
    return {
      comparison: { ...comparison, state: 'impossible' },
      problems: [problem('comparison-impossible', { repo: orgReadmeName(config), file: PUBLISHED_SNAPSHOT, message })],
    };
  }
  const found = [];
  for (const before of published.products) {
    const now = products.find((p) => p.slug === before.slug);
    if (!now) {
      const skipped = problems.find((p) => p.kind === 'product-skipped' && p.repo.toLowerCase() === before.slug);
      const why = skipped
        ? `skipped by this build (repository ${skipped.repo}: its problems are reported)`
        : 'no member repository holds it any more (removed, renamed, made private, or its sheet deleted)';
      found.push(problem('product-gone', { repo: skipped?.repo ?? before.slug, message: `product ${before.slug}: published by the last deployment (${where}), not in this catalog — ${why}` }));
      continue;
    }
    const was = before.release;
    if (!was) continue;
    const is = now.release;
    if (!is || Date.parse(is.publishedAt) < Date.parse(was.publishedAt)) {
      found.push(
        problem('release-receded', {
          repo: repoName(now),
          release: is?.tag ?? null,
          message: `product ${now.slug}: its latest release is ${version(is)}, the last deployment published ${version(was)} (${where}) — a release deleted or unpublished`,
        }),
      );
    }
  }
  return { comparison: { ...comparison, state: 'compared', products: published.products.length }, problems: found };
}
