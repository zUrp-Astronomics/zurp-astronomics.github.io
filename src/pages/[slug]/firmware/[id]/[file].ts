// /<slug>/firmware/<id>/<file>: a product's ESP Web Tools manifest, copied as is, and the files it
// names, in one folder that changes with their content. The paths and the answer are the engine's
// install tool (zurp-o-matic/install/routes.mjs): this route decides nothing.
import type { APIRoute } from 'astro';
import { getCatalog } from '../../../../data/catalog';
import { firmwarePaths, installFileResponse } from '../../../../../zurp-o-matic/install/routes.mjs';

export async function getStaticPaths() {
  return firmwarePaths(await getCatalog());
}

export const GET: APIRoute<{ sha256: string; type: string }> = ({ props }) => installFileResponse(process.cwd(), props);
