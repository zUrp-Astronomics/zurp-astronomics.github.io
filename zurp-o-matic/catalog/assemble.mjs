// SOURCE: zurp-astronomics-site — assembles the full catalog: the products read from their repositories, in display order (sections, then the order inside a section)
// AUTHOR: engineer
// DATE: 2026-10-06
// STATUS: active
// REVISED: 2026-10-06 (ticket #72) — full discovery: no list of published products (a product nobody
//   holds is not in the catalog, without an error)
// REVISED: 2026-10-10 (ticket #92) — the products folder of content/ is gone: the catalog comes
//   only from the organisation's repositories, there is nothing left to merge
//
// Used, with the same inputs, by the site (src/data/catalog.ts) and by the scripts that run after
// the build (built.mjs → check-dist, readme-kit, the catalog report): they all see the
// same catalog.
//
// RULES (the human's, 2026-10-06):
//   - the site publishes what it discovers: no list of products is kept by hand (ticket #72). A
//     product in no repository of the organisation is not in the catalog, and its URLs are not
//     generated;
//   - sections keep their fixed order (the configuration's, zurp-o-matic.yml `vocabulary.sections`):
//     no organisation changes it. A section a product writes out of it is published as written (the
//     human's principle of 2026-12-03: the engine respects the intention, says the inattention —
//     schema.mjs): after the sections given, the sections out of them, by name (catalogSections).
//     A section its sheet writes in another case than the configuration is no such section: the
//     product read carries it as the configuration writes it (schema.mjs, readSheet), and the
//     comparison here is strict;
//   - inside a section, the ENGINE'S DEFAULT (`compareInSection` below): the products with a release
//     first, the latest release on top (by its `published_at`); then those without a release, by
//     name in alphabetical order. There is no `order` field of a sheet.
//
// THE ORGANISATION'S ORDER. The default is a rule of presentation, the organisation's to replace:
// its interpretation (`files.interpretation`, interpretation.mjs) may export `compareInSection(a, b)`,
// a comparator of two products of the same section, as Array.prototype.sort takes it. The caller
// passes it as `order` (from loadInterpretation, on both sides: built.mjs and src/data/catalog.ts);
// it then replaces the default inside every section, and only there. It receives the products as
// the snapshot keeps them — the engine's base (name, slug, section, status, release { tag,
// publishedAt }, licence, artifacts, repoFiles, manual…) and the organisation's own fields
// (`sheetFields`) —, never what its `interpret` adds to them: the site orders them before it reads
// them. Like the engine, it reads nothing of `poster` (below).
//
// It never reads anything of a product's `poster` (an image import, see src/lib/brand-images.ts:
// reading a property of it would copy the original file into dist/).

const byName = (a, b) => {
  const c = a.name.localeCompare(b.name, 'en', { sensitivity: 'base' });
  return c !== 0 ? c : a.name < b.name ? -1 : a.name > b.name ? 1 : 0;
};

/** The engine's default order inside a section: latest release first, then no release, by name. */
export function compareInSection(a, b) {
  const ta = a.release ? Date.parse(a.release.publishedAt) : null;
  const tb = b.release ? Date.parse(b.release.publishedAt) : null;
  if (ta !== null && tb !== null && ta !== tb) return tb - ta;
  if (ta !== null && tb === null) return -1;
  if (ta === null && tb !== null) return 1;
  return byName(a, b);
}

/** Two identifiers of a section by name: case aside first, then as written — never two equal. */
const byId = (a, b) => {
  const c = a.localeCompare(b, 'en', { sensitivity: 'base' });
  return c !== 0 ? c : a < b ? -1 : a > b ? 1 : 0;
};

/**
 * The sections of a catalog, in display order: `sections` (the organisation's, in their order), then
 * each section the products write that is none of them, by name (byId) — a section out of the
 * vocabulary, published as written (schema.mjs). Each one `{ id }` of `sections` as given; one out of
 * them, `{ id }` alone.
 * @template {{ id: string }} S
 * @param {readonly S[]} sections
 * @param {readonly { section: string }[]} products
 * @returns {Array<S | { id: string }>}
 */
export function catalogSections(sections, products) {
  const known = new Set(sections.map((s) => s.id));
  const others = [...new Set(products.map((p) => p.section).filter((id) => !known.has(id)))].sort(byId);
  return [...sections, ...others.map((id) => ({ id }))];
}

/**
 * @template {{ slug: string, name: string, section: string, release?: { tag: string, publishedAt: string } | null, origin?: string }} P
 * @param {{ products: P[], sections: readonly { id: string }[], order?: ((a: P, b: P) => number) | null }} input
 *   `order`: the organisation's order inside a section (its interpretation's `compareInSection`);
 *   left out or null, the engine's default.
 * @returns {P[]} the products in display order (by section — those of `sections`, then those out of
 *   them by name: catalogSections —, then by the in-section order).
 */
export function assembleCatalog({ products, sections, order = null }) {
  const compare = order ?? compareInSection;
  if (typeof compare !== 'function') throw new Error('catalog: the order inside a section is not a function');
  const problems = [];
  const where = (p) => p.origin ?? 'a product repository';
  // Two products with the same slug cannot be read (a slug is the repository name, and GitHub
  // refuses two names equal but for the case): a program error.
  const seen = new Map();
  for (const p of products) {
    if (seen.has(p.slug)) problems.push(`slug \`${p.slug}\` is read twice: in ${seen.get(p.slug)} and in ${where(p)}`);
    else seen.set(p.slug, where(p));
  }
  if (problems.length) {
    throw new Error(`catalog: ${problems.length} problem(s):\n${problems.map((p) => `  - ${p}`).join('\n')}`);
  }
  return catalogSections(sections, products).flatMap((s) => products.filter((p) => p.section === s.id).sort(compare));
}
