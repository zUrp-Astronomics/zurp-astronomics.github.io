// What the product page offers to FABRICATE a product's boards: the fabrication files attached to the
// release the engine reads (zurp-o-matic/catalog/artifacts.mjs), named as § 5 of the README kit's
// guide names the files of `1_Board/` (content/readme-kit/guide.md, « Fichiers de carte »), and the
// zip of a board's fabrication files, its « download all ». zUrp Astronomics' rules, held here and
// nowhere else; the site's interpretation (src/lib/catalog-interpretation.mjs) calls readFab, the
// page (src/pages/[slug]/index.astro) places what it gives, the guard of dist/ checks it
// (scripts/lib/check-fab.mjs).
//
// THE DECISIONS (the human's, 2026-12-03): the page offers the files of the RELEASE, never those of
// `main`; the zip attached to the release IS the « download all »; the norm of the files is § 5 of
// the guide. Each file is LINKED where GitHub serves it (`fetch: link`): the site never downloads nor
// copies a Gerber or a spreadsheet (no byte of them in the build, nor in dist/).
//
// THE KINDS (FAB_ARTIFACTS): one kind per row of the table of § 5, and one for the zip, each linked
// and each selecting the release read — zurp-o-matic.yml (`artifacts`) declares them exactly so, and
// test/fab.test.mjs keeps the two equal. Their patterns are loose on purpose (`*_1-Schematics*`):
// they take the exact name and its variants (the engine's `*` is one character or more), the
// engine delivers what looks like a board file, the site recognises the names below and reports
// the others (`org-notice`: the page loses nothing it showed), never shows them.
//
// THE NAMES RECOGNISED (§ 5): `<Product>-v<version>_<n>-<Nature>.<ext>`, or, for a product of several
// boards, `<Product>-<Board>-v<version>_<n>-<Nature>.<ext>`; the zip, `<Product>[-<Board>]-v<version>_fab.zip`.
//   - the files are a closed list (FAB_FILES): `<n>-<Nature>.<ext>` is one of them, case included;
//   - a file may DECLINE its nature with a suffix (ticket #160): `<n>-<Nature><sep><suffix>.<ext>`,
//     `<sep>` one of `_`, `-`, `.` and `<suffix>` letters, digits, `_` and `-`, starting with a
//     letter or a digit (`_0-README.fr.txt`, `_1-Schematics_logic.png`, `_2-view_3D-bot.png`): a
//     variant of that nature, never another one — `<n>`, `<Nature>` and `<ext>` stay those of
//     FAB_FILES (`_1-Schematix_logic.png`, `_4-BoM_v2.pdf`, `_6-Foo.pdf` are none);
//   - the STEP of the 3D view may be zipped (`zip` in FAB_FILES): `_2-view_3D.step.zip` is it;
//   - the number of `_` before `<n>` (or before `fab.zip`) may be more than one: the repositories
//     differ by that alone, and a name with `__3-Gerber.zip` is the same file as one with `_3-Gerber.zip`;
//   - `<version>` starts with a digit and holds no `_`; the prefix before `-v<version>` is the board's.
// A name that is none of these is not a fabrication file.
//
// THE BOARDS: the files of one prefix and one version (`<Product>[-<Board>]-v<version>`, case aside)
// are one board, never mixed with another's; each has its own zip. A board is named by what its prefix adds
// to the product's name (`Main-board`), null for the one board of a product (the prefix is the
// product's name), or by its whole prefix when it does not start with the product's name.
//
// Plain JavaScript importing nothing of Astro: the engine imports the interpretation in a plain Node
// process too.

/** The stable anchor of the fabrication block on a product page. */
export const FAB_ANCHOR = 'fab';

/** The zip of a board's fabrication files, its « download all »: `<Product>[-<Board>]-v<version>` then this. */
export const FAB_ZIP_SUFFIX = '_fab.zip';

/**
 * The files of a board (§ 5 of the guide), in the order of the table: `id` the site's (the texts of
 * content/site.yml `product.fab.files`), `n` and `file` what follows `_` in the name (`<Nature>.<ext>`),
 * `zip` true when the file may be attached zipped (`<file>.zip`: a STEP outgrows what git takes).
 */
export const FAB_FILES = Object.freeze(
  [
    { id: 'readme', n: 0, file: 'README.txt' },
    { id: 'schematics-pdf', n: 1, file: 'Schematics.pdf' },
    { id: 'schematics-png', n: 1, file: 'Schematics.png' },
    { id: 'view-3d-png', n: 2, file: 'view_3D.png' },
    { id: 'view-3d-step', n: 2, file: 'view_3D.step', zip: true },
    { id: 'view-top', n: 2, file: 'view_top.png' },
    { id: 'view-bot', n: 2, file: 'view_bot.png' },
    { id: 'gerber', n: 3, file: 'Gerber.zip' },
    { id: 'bom', n: 4, file: 'BoM.xlsx' },
    { id: 'pnp', n: 5, file: 'PnP.xlsx' },
  ].map((f) => Object.freeze(f)),
);

/**
 * The kinds of artifact (`artifacts` of zurp-o-matic.yml) of the fabrication files: one per row of
 * the table of § 5 and one for the zip, all linked, all selecting the release read.
 */
export const FAB_ARTIFACTS = Object.freeze({
  kinds: Object.freeze({
    'board-readme': Object.freeze({ match: '*_0-README*', fetch: 'link' }),
    'board-schematics': Object.freeze({ match: '*_1-Schematics*', fetch: 'link' }),
    'board-views': Object.freeze({ match: '*_2-view_*', fetch: 'link' }),
    'board-gerber': Object.freeze({ match: '*_3-Gerber*', fetch: 'link' }),
    'board-bom': Object.freeze({ match: '*_4-BoM*', fetch: 'link' }),
    'board-pnp': Object.freeze({ match: '*_5-PnP*', fetch: 'link' }),
    'board-fab': Object.freeze({ match: `*${FAB_ZIP_SUFFIX}`, fetch: 'link' }),
  }),
});

/** Whether `kind` is a kind of artifact of the fabrication files. */
export const isFabKind = (kind) => Object.hasOwn(FAB_ARTIFACTS.kinds, kind);

/**
 * What the `artifacts` of a configuration (zurp-o-matic/config.mjs) get wrong of the fabrication
 * kinds: a kind missing, of another pattern or fetch, or not selecting the release. Empty when they
 * are declared as FAB_ARTIFACTS says.
 * @param {{ kinds: Record<string, { match: string, fetch: string }>, select: readonly string[] }} artifacts
 */
export function fabArtifactProblems(artifacts) {
  const problems = [];
  for (const [id, want] of Object.entries(FAB_ARTIFACTS.kinds)) {
    const got = artifacts.kinds[id];
    if (!got) {
      problems.push(`\`artifacts.kinds.${id}\`: missing — the site reads it as { match: ${JSON.stringify(want.match)}, fetch: ${want.fetch} }`);
      continue;
    }
    for (const key of ['match', 'fetch']) {
      if (got[key] !== want[key]) problems.push(`\`artifacts.kinds.${id}.${key}\`: ${JSON.stringify(got[key])}, the site reads ${JSON.stringify(want[key])}`);
    }
    if (!artifacts.select.includes(id)) problems.push(`\`artifacts.select\`: must hold \`${id}\` — a release carrying only fabrication files is read`);
  }
  return problems;
}

const NAME = /^(?<prefix>.+?)-v(?<version>[0-9][^_]*)_+(?:(?<n>[0-9])-(?<file>.+)|fab\.zip)$/;

/** The suffix that declines a nature: after one of `_`, `-`, `.`, before the extension. */
const SUFFIX = '[A-Za-z0-9][A-Za-z0-9_-]*';
const literal = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** Each file of FAB_FILES and what follows `_<n>-` in its names: its nature, a suffix or none, its extension. */
const NATURES = FAB_FILES.map((f) => {
  const dot = f.file.indexOf('.');
  const ext = f.file.slice(dot + 1);
  const exts = [ext, ...(f.zip ? [`${ext}.zip`] : [])].map(literal).join('|');
  return { f, name: new RegExp(`^${literal(f.file.slice(0, dot))}(?:[_.-](?<suffix>${SUFFIX}))?\\.(?:${exts})$`) };
});

/**
 * What the name of a file attached to a release is to the site: a file of a board (`file` its id in
 * FAB_FILES, and `suffix` when the name declines its nature), the zip of a board (`file` null), or
 * null when it is neither (THE NAMES RECOGNISED above).
 * @param {unknown} name
 * @returns {null | { prefix: string, version: string, file: string | null, suffix?: string }}
 */
export function fabFileOf(name) {
  if (typeof name !== 'string') return null;
  const m = NAME.exec(name);
  if (!m) return null;
  const { prefix, version, n, file } = m.groups;
  if (n === undefined) return { prefix, version, file: null };
  for (const nature of NATURES) {
    if (String(nature.f.n) !== n) continue;
    const read = nature.name.exec(file);
    if (!read) continue;
    const { suffix } = read.groups;
    return suffix === undefined ? { prefix, version, file: nature.f.id } : { prefix, version, file: nature.f.id, suffix };
  }
  return null;
}

/** The board a prefix names, for a product named `name` (THE BOARDS above). */
function boardOf(prefix, name) {
  const p = prefix.toLowerCase();
  const n = String(name ?? '').toLowerCase();
  if (n && p === n) return null;
  if (n && p.startsWith(`${n}-`)) return prefix.slice(n.length + 1);
  return prefix;
}

const byText = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

/**
 * What a product offers to fabricate, from the artifacts of its release (the snapshot's `artifacts`).
 * Returns:
 *   fab        null (no fabrication file recognised), or
 *              { tag, boards: [{ board, version, zip: null | { name, size, url },
 *                                files: [{ id, suffix, name, size, url }] }] }
 *              (the boards by name, the one of the product first; the files in the order of FAB_FILES,
 *              each nature's file without a suffix first, then its variants by suffix — `suffix` null
 *              for the first);
 *   problems   one `org-notice` per file of a fabrication kind the page does not show (the release
 *              and the file): a name § 5 does not give, a second zip of one board;
 *   published  the names of the files shown.
 * Pure: the engine calls it during the read of the catalog (through the interpretation), the site
 * again when it renders.
 * @param {{ origin: string, name?: string, artifacts: null | { tag: string, files: Array<{ kind: string, name: string, size: number, url: string | null }> } }} product
 */
export function readFab(product) {
  const artifacts = product.artifacts;
  if (!artifacts) return { fab: null, problems: [], published: [] };
  const problems = [];
  const notShown = (name, why) =>
    problems.push({ kind: 'org-notice', release: artifacts.tag, file: name, field: null, message: `${product.origin}, release ${JSON.stringify(artifacts.tag)} (${name}): ${why} — not shown` });
  const boards = new Map();
  // The engine delivers the files by name: of two zips of one board (`_fab.zip`, `__fab.zip`), the
  // first is its « download all », the other is reported.
  for (const f of artifacts.files.filter((a) => isFabKind(a.kind))) {
    const read = fabFileOf(f.name);
    if (!read) {
      notShown(f.name, `not the name of a board file (<Product>[-<Board>]-v<version>_<n>-<Nature>[<_-.><suffix>].<ext>, or <Product>[-<Board>]-v<version>${FAB_ZIP_SUFFIX})`);
      continue;
    }
    const key = `${read.prefix}-v${read.version}`.toLowerCase();
    if (!boards.has(key)) boards.set(key, { key, board: boardOf(read.prefix, product.name), version: read.version, zip: null, files: [] });
    const board = boards.get(key);
    const file = { name: f.name, size: f.size, url: f.url };
    if (read.file !== null) board.files.push({ id: read.file, suffix: read.suffix ?? null, ...file });
    else if (!board.zip) board.zip = file;
    else notShown(f.name, `a second zip of the board ${read.prefix}-v${read.version} (${board.zip.name} is its « download all »)`);
  }
  const order = (id) => FAB_FILES.findIndex((f) => f.id === id);
  const list = [...boards.values()].sort((a, b) => (b.board === null) - (a.board === null) || byText(a.key, b.key));
  for (const b of list) b.files.sort((x, y) => order(x.id) - order(y.id) || byText(x.suffix ?? '', y.suffix ?? '') || byText(x.name, y.name));
  if (!list.length) return { fab: null, problems, published: [] };
  const shown = list.map(({ board, version, zip, files }) => ({ board, version, zip, files }));
  const published = shown.flatMap((b) => [...(b.zip ? [b.zip.name] : []), ...b.files.map((f) => f.name)]);
  return { fab: { tag: artifacts.tag, boards: shown }, problems, published };
}

/**
 * What a page needs to offer the fabrication files of `product` (its `fab` from readFab), null when
 * it has none: the attributes of each element the guard of dist/ reads (scripts/lib/check-fab.mjs),
 * for the page to spread on its own elements with its own texts and style.
 *   block   the <section> that holds it: its stable anchor `#fab`, and the marker the guard finds it by;
 *   boards  each board, its `attributes` (its marker), its name (null: the product's one board), its
 *           zip (`attributes` of its link: `href` where GitHub serves it, its marker) and its files
 *           (each with its `id`, its `suffix` — null, or what declines its nature —, its `name` and
 *           the attributes of its link: its `data-fab-suffix` too when it has a suffix).
 * @param {{ fab?: null | NonNullable<ReturnType<typeof readFab>['fab']> }} product
 */
export function fabPage(product) {
  const fab = product.fab;
  if (!fab) return null;
  return {
    tag: fab.tag,
    block: { id: FAB_ANCHOR, 'data-fab': '' },
    boards: fab.boards.map((b) => ({
      board: b.board,
      attributes: { 'data-fab-board': b.board ?? '' },
      zip: b.zip && { name: b.zip.name, attributes: { href: b.zip.url, 'data-fab-all': '' } },
      files: b.files.map((f) => {
        const suffix = f.suffix ?? null;
        const attributes = { href: f.url, 'data-fab-file': f.id, ...(suffix === null ? {} : { 'data-fab-suffix': suffix }) };
        return { id: f.id, suffix, name: f.name, attributes };
      }),
    })),
  };
}
