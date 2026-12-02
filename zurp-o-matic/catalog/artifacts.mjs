// The files attached to a member's releases, read as the organisation declares them (`artifacts` of
// zurp-o-matic.yml, ../config.mjs) — this reader knows no format: a kind of artifact is a pattern of
// a file name and how its files are fetched, and nothing else.
//
// THE ONE EXCEPTION, THE INSTALL TOOL (../install/install.mjs). The formats of an install — an ESP
// Web Tools manifest and the images it names, a web bench, an STM32 .hex, a Raspberry Pi .img.xz —
// are the engine's: its install tool validates them, chooses what is published, publishes it in
// dist/ and guards it, for every organisation that declares its kinds here (INSTALL_ARTIFACTS) and
// calls it from its interpretation. Every other format stays the organisation's, in its site.
//
// THE KINDS. Each kind has `match`, a file name where `*` stands for one character or more (every
// other character is itself, case included), and `fetch`:
//   download  the engine downloads the file's bytes (checked against the size the release lists) and
//             delivers them by their SHA-256: beside the snapshot, never in it (loader.mjs);
//   link      the engine gives the file's URL (`browser_download_url`, where GitHub serves it), never
//             its bytes.
// A file is of the first kind, in the order of the configuration, whose pattern its name matches;
// a file of no kind is not read at all.
//
// THE RELEASE (the rule of the catalog since ticket #101): the latest published release — drafts and
// unreadable dates left out, by `published_at`, prereleases included, as read.mjs's latestRelease —
// that carries AT LEAST ONE file of a kind of `artifacts.select`. A later release without one takes
// nothing away: that is the nominal case while a release is being built. Only that release is read:
// a file of another release is never downloaded nor linked.
//
// WHAT IS DELIVERED, per product: `artifacts`, null when no release carries a file of a selecting
// kind, or { tag, publishedAt, files }: each file of a kind in that release, by name — its kind, its
// name, its size, its URL (null when the backend gives none: a file of a `link` kind always has one),
// its SHA-256 (downloaded files; null for a link) and `published`: whether the organisation's
// interpretation publishes it (interpretation.mjs; true without one). Nothing is judged here: what a
// file means is the organisation's interpretation, in its site — or, for an install, the install
// tool it calls.
//
// A failure of the backend (a failed download, a size that does not match, a file to link without
// its URL) throws: the build fails, as everywhere.

import { createHash } from 'node:crypto';

/**
 * The regular expression of a kind's `match`: the whole name, `*` one character or more.
 * @param {string} match
 */
export function matchPattern(match) {
  return new RegExp(`^${match.split('*').map((part) => part.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('.+')}$`);
}

/**
 * The kind of a file attached to a release (the first of `kinds` whose pattern its name matches), or null.
 * @param {unknown} name
 * @param {Record<string, { match: string }>} kinds
 */
export function artifactKind(name, kinds) {
  if (typeof name !== 'string') return null;
  for (const [id, { match }] of Object.entries(kinds)) if (matchPattern(match).test(name)) return id;
  return null;
}

/**
 * The release whose artifacts are read: the latest published one (drafts and unreadable dates left
 * out, as latestRelease does) carrying a file of a selecting kind; null when none does.
 * @param {any[]} releases as the backend lists them (GitHub's objects, `assets` included)
 * @param {{ artifacts: { kinds: Record<string, { match: string }>, select: readonly string[] } }} config
 * @returns {{ tag: string, publishedAt: string, release: any } | null}
 */
export function artifactRelease(releases, { artifacts: { kinds, select } }) {
  let best = null;
  for (const r of releases) {
    if (r.draft || !r.published_at) continue;
    const t = Date.parse(r.published_at);
    if (Number.isNaN(t)) continue; // reported by latestRelease (read.mjs)
    if (!(r.assets ?? []).some((a) => select.includes(artifactKind(a?.name, kinds)))) continue;
    if (!best || t > best.t) best = { t, tag: String(r.tag_name), publishedAt: new Date(t).toISOString(), release: r };
  }
  return best && { tag: best.tag, publishedAt: best.publishedAt, release: best.release };
}

const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');
const byName = (a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0);

/**
 * What repository `repo` attaches to its releases, of the kinds the organisation declares. Returns
 *   artifacts  null, or { tag, publishedAt, files: [{ kind, name, size, url, sha256, published }] }
 *              (files by name; `published` true, the interpretation's to set: read.mjs);
 *   files      Map sha256 → bytes of every file downloaded (never in the snapshot).
 * Downloads the files of the `download` kinds of the release selected, and nothing else.
 * @param {{ downloadAsset(repo: string, release: any, asset: any): Promise<Buffer> }} backend
 * @param {string} repo
 * @param {any[]} releases
 * @param {Parameters<typeof artifactRelease>[1] & { artifacts: { kinds: Record<string, { fetch: string }> } }} config
 */
export async function readArtifacts(backend, repo, releases, config) {
  const files = new Map();
  const selected = artifactRelease(releases, config);
  if (!selected) return { artifacts: null, files };
  const { tag, publishedAt, release } = selected;
  const { kinds } = config.artifacts;
  const delivered = [];
  for (const asset of (release.assets ?? []).filter((a) => artifactKind(a?.name, kinds)).sort(byName)) {
    const kind = artifactKind(asset.name, kinds);
    const url = typeof asset.browser_download_url === 'string' && /^https:\/\//.test(asset.browser_download_url) ? asset.browser_download_url : null;
    if (kinds[kind].fetch === 'link') {
      if (!url) throw new Error(`catalog: repository ${repo}, release ${JSON.stringify(tag)}: the backend lists ${asset.name} without a browser_download_url`);
      delivered.push({ kind, name: asset.name, size: asset.size, url, sha256: null, published: true });
      continue;
    }
    const bytes = await download(backend, repo, release, asset);
    const own = sha256(bytes);
    files.set(own, bytes); // as is: the bytes attached to the release
    delivered.push({ kind, name: asset.name, size: bytes.length, url, sha256: own, published: true });
  }
  return { artifacts: { tag, publishedAt, files: delivered }, files };
}

/** The bytes of `asset`, checked against the size the release lists: a mismatch is the backend's failure. */
async function download(backend, repo, release, asset) {
  const bytes = await backend.downloadAsset(repo, release, asset);
  if (typeof asset.size === 'number' && bytes.length !== asset.size) {
    throw new Error(
      `catalog: repository ${repo}, release ${JSON.stringify(release.tag_name)}: ${asset.name} downloaded as ${bytes.length} bytes, the release lists ${asset.size}`,
    );
  }
  return bytes;
}
