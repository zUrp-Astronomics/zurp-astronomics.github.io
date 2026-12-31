// Stable URLs /brand/icons/<slug>.webp: the image the organisation README shows for a project.
//
// One WebP, 300 px wide at most, per product whose sheet names an image by `icon` that can be shown —
// the poster's own file by the organisation's norm. Read in the project's repository, checked and
// encoded while the catalog is read (src/lib/project-icon.mjs): this route serves those bytes. A
// product without `icon`, or whose image is left out, has none: the README shows its poster
// (content/readme-kit/projects-table.md).
// Linked by URL from the organisation README: never move or rename. Convention: src/lib/brand-images.ts.
import { readFileSync } from 'node:fs';
import type { APIRoute } from 'astro';
import { getCatalog } from '../../../data/catalog';
import { iconFile } from '../../../lib/project-icon.mjs';

export async function getStaticPaths() {
  return (await getCatalog()).filter((p) => p.icon !== undefined).map((p) => ({ params: { slug: p.slug } }));
}

// The build's working directory is the site's root, as in src/data/catalog.ts.
export const GET: APIRoute = ({ params }) =>
  new Response(readFileSync(iconFile(process.cwd(), params.slug!)), { headers: { 'Content-Type': 'image/webp' } });
