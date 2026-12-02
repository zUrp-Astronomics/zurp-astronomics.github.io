// /<slug>/bench/<id>/<file>: a product's web bench, copied as is from the release it installs from,
// in a folder that changes with its content, served from the site's own origin. The paths and the
// answer are the engine's install tool (zurp-o-matic/install/routes.mjs): this route decides nothing.
import type { APIRoute } from 'astro';
import { getCatalog } from '../../../../data/catalog';
import { benchPaths, installFileResponse } from '../../../../../zurp-o-matic/install/routes.mjs';

export async function getStaticPaths() {
  return benchPaths(await getCatalog());
}

export const GET: APIRoute<{ sha256: string; type: string }> = ({ props }) => installFileResponse(process.cwd(), props);
