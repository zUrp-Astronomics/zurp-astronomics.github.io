// The files of an install, served by the routes of a site (install.mjs says the paths and why):
//   <slug>/firmware/<id>/<file>   the ESP Web Tools manifest of the release a product installs from,
//                                 copied as is, and each file it names, in ONE folder (ESP Web Tools
//                                 reads each part's `path` relative to the manifest's URL);
//   <slug>/bench/<id>/<file>      its web bench, copied as is, in text/html: Web Serial is refused in
//                                 an iframe of another origin, and the files of a GitHub release are
//                                 of another origin.
// The bytes are those the build downloaded from the release, kept beside the snapshot
// (../catalog/loader.mjs, artifactFile). A site writes two routes of its pages,
// `[slug]/firmware/[id]/[file]` and `[slug]/bench/[id]/[file]`, each exporting the paths and the
// answer given here: its routes decide nothing.

import { readFileSync } from 'node:fs';
import { artifactFile } from '../catalog/loader.mjs';

/** The type of each file served: the manifest as JSON, an image as bytes, the bench as a page. */
const TYPES = Object.freeze({ manifest: 'application/json', image: 'application/octet-stream', bench: 'text/html' });

/**
 * The paths of the route `[slug]/firmware/[id]/[file]`, as getStaticPaths returns them: the
 * manifest and each file it names of every product that publishes an ESP install.
 * @param {Array<{ slug: string, install: null | { esp: null | { id: string, manifest: { name: string, sha256: string }, files: Array<{ name: string, sha256: string }> } } }>} products the built catalog, with `install`
 */
export function firmwarePaths(products) {
  return products.flatMap((p) => {
    const esp = p.install?.esp;
    if (!esp) return [];
    return [esp.manifest, ...esp.files].map((f) => ({
      params: { slug: p.slug, id: esp.id, file: f.name },
      props: { sha256: f.sha256, type: f === esp.manifest ? TYPES.manifest : TYPES.image },
    }));
  });
}

/**
 * The paths of the route `[slug]/bench/[id]/[file]`, as getStaticPaths returns them: the bench of
 * every product that publishes one.
 * @param {Array<{ slug: string, install: null | { bench?: null | { id: string, name: string, sha256: string } } }>} products the built catalog, with `install`
 */
export function benchPaths(products) {
  return products.flatMap((p) => {
    const bench = p.install?.bench;
    if (!bench) return [];
    return [{ params: { slug: p.slug, id: bench.id, file: bench.name }, props: { sha256: bench.sha256, type: TYPES.bench } }];
  });
}

/**
 * The answer of either route: the bytes of the file, as the release carries them, with its type.
 * @param {string} root the site's root, where the snapshot and the bytes beside it are
 * @param {{ sha256: string, type: string }} props the props of a path above
 */
export function installFileResponse(root, { sha256, type }) {
  return new Response(readFileSync(artifactFile(root, sha256)), { headers: { 'Content-Type': type } });
}
