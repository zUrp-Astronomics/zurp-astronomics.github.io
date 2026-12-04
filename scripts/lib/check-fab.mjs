// What the #fab block of a product's page must be in dist/ after the build (ticket #156): the
// fabrication files of its boards as the built catalog says (src/lib/fab.mjs, fabPage). Called by
// scripts/check-dist.mjs on every product, tested by test/fab.test.mjs. It compares the block with
// the catalog — boards, links, their targets —, never its words, which are the site's
// (content/site.yml `product.fab`). Found by attributes (`data-fab…`), never by a class.
//
// THE PAGE (src/pages/[slug]/index.astro):
//   - a product WITHOUT fabrication files (`fab` null): no element carrying `data-fab`,
//     `data-fab-board`, `data-fab-all` or `data-fab-file`, and no element `id="fab"` — nothing
//     empty, no title alone;
//   - a product WITH them: exactly one block, `id="fab"` (its stable anchor) and `data-fab`; in it,
//     one group `data-fab-board` per board, in the catalog's order, named by its board (empty for the
//     one board of a product); in each group, the link to its zip (`data-fab-all`) when the catalog
//     has one, and one link per file (`data-fab-file`, its id; `data-fab-suffix`, the suffix of a
//     variant of its nature, ticket #160, absent otherwise), in the catalog's order — each to the
//     file's URL in the release, where GitHub serves it, in the same tab; no link of a board in
//     another's group. Where the block is (the Assembly tab, or the page) is checked with the manual
//     (scripts/lib/check-manual.mjs).

import { attributesOf } from './check-install.mjs';
import { fabPage } from '../../src/lib/fab.mjs';

const MARKERS = ['data-fab', 'data-fab-board', 'data-fab-all', 'data-fab-file', 'data-fab-suffix'];

/**
 * The problems of the #fab block on the page of `product`.
 * @param {string} html the page, dist/<slug>/index.html
 * @param {{ slug: string, fab?: unknown }} product from the built catalog, with the site's interpretation
 * @returns {string[]}
 */
export function fabBlockProblems(html, product) {
  const where = `dist/${product.slug}/index.html`;
  const tags = [...html.matchAll(/<([a-z][a-z0-9-]*)\b([^>]*)>/gi)].map((m) => ({ tag: m[1].toLowerCase(), attrs: attributesOf(m[2]), at: m.index }));
  const marked = tags.filter((t) => MARKERS.some((m) => m in t.attrs) || t.attrs.id === 'fab');
  const view = fabPage(product);
  if (!view) return marked.length ? [`${where}: ${marked.length} element(s) of a #fab block (${[...new Set(marked.map((t) => t.tag))].join(', ')}), the catalog holds no fabrication file for ${product.slug}`] : [];

  const blocks = tags.filter((t) => 'data-fab' in t.attrs);
  if (blocks.length !== 1) return [`${where}: ${blocks.length} #fab block(s) [data-fab], expected 1`];
  const [block] = blocks;
  const problems = [];
  if (block.attrs.id !== view.block.id) problems.push(`${where}: the #fab block's id is ${JSON.stringify(block.attrs.id ?? null)}, expected ${JSON.stringify(view.block.id)}`);
  const end = html.indexOf(`</${block.tag}>`, block.at);
  const inBlock = (t) => t.at > block.at && t.at < end;
  const stray = marked.filter((t) => t !== block && !inBlock(t));
  if (stray.length) problems.push(`${where}: ${stray.length} element(s) of the #fab block outside it`);

  const groups = tags.filter((t) => 'data-fab-board' in t.attrs && inBlock(t));
  const names = groups.map((g) => g.attrs['data-fab-board']);
  const want = view.boards.map((b) => b.attributes['data-fab-board']);
  if (JSON.stringify(names) !== JSON.stringify(want)) return [...problems, `${where}: the #fab block's boards are ${JSON.stringify(names)}, the catalog gives ${JSON.stringify(want)}`];
  view.boards.forEach((b, i) => {
    const from = groups[i].at;
    const to = groups[i + 1]?.at ?? end;
    const links = tags.filter((t) => t.tag === 'a' && t.at > from && t.at < to && ('data-fab-all' in t.attrs || 'data-fab-file' in t.attrs));
    const got = links.map((l) => ({ what: 'data-fab-all' in l.attrs ? 'all' : l.attrs['data-fab-file'], suffix: l.attrs['data-fab-suffix'] ?? null, href: l.attrs.href ?? null, blank: 'target' in l.attrs }));
    const expected = [...(b.zip ? [{ what: 'all', suffix: null, href: b.zip.attributes.href, blank: false }] : []), ...b.files.map((f) => ({ what: f.id, suffix: f.suffix, href: f.attributes.href, blank: false }))];
    if (JSON.stringify(got) !== JSON.stringify(expected)) {
      problems.push(`${where}: the links of the board ${JSON.stringify(names[i])} of the #fab block are ${JSON.stringify(got)}, the catalog gives ${JSON.stringify(expected)}`);
    }
  });
  return problems;
}
