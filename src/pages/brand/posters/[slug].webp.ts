// Stable URLs /brand/posters/<slug>.webp: each product's series 2 poster, README size.
//
// Published at https://zurp-astronomics.github.io/brand/posters/<slug>.webp — one WebP
// 600 px wide per product of the catalog (src/data/catalog.ts; <slug> = its `slug`), rendered at build
// time from the product's `poster`, the same source as the site. A new product gets its URL with no change here.
// A product the engine publishes without a poster has none: no URL is served for it (the README
// kit's templates cite this URL only for a product with a poster, content/readme-kit/).
// A poster too heavy at that size is served lighter, then narrower (src/lib/poster-images.ts).
// Linked by URL from the GitHub READMEs: never move or rename. Convention: src/lib/brand-images.ts.
import type { APIRoute } from 'astro';
import { getCatalog, type CatalogProduct } from '../../../data/catalog';
import { brandPoster } from '../../../lib/poster-images';

export async function getStaticPaths() {
  return (await getCatalog()).filter((p) => p.poster !== null).map((p) => ({ params: { slug: p.slug }, props: { product: p } }));
}

export const GET: APIRoute<{ product: CatalogProduct }> = ({ props }) =>
  brandPoster(props.product.poster!);
