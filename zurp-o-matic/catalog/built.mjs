// SOURCE: zurp-astronomics-site — the catalog of the last build, for the scripts that run after it (check-dist, readme-kit)
// AUTHOR: engineer
// DATE: 2026-10-06
// STATUS: active
// REVISED: 2026-10-06 (ticket #72) — no published list any more: the catalog is what was discovered;
//   it also gives what was left out (skipped, ignored releases)
// REVISED: 2026-10-10 (ticket #92) — the products folder of content/ is gone: the catalog is the
//   snapshot's products
// REVISED: 2026-10-12 (ticket #96) — the firmware manifests rejected (`firmwareRejected`); `siteUrl()`,
//   the `site` of astro.config.mjs, for the absolute URLs (README kit, firmware TOML checks)
// REVISED: 2026-10-12 (ticket #101) — the ESP manifests rejected are `installRejected`
// REVISED: 2026-10-16 (ticket #107) — the benches not published, `benchProblems`
// REVISED: 2026-10-20 (ticket #111) — what is wrong in the manuals, `manualProblems` (the products
//   carry their `manual` themselves: they are passed whole)
//
// The same catalog the site was built with, assembled by the same function (assemble.mjs) from the
// same inputs:
//   - the snapshot the build's loader wrote, .zurp-catalog/remote.json (loader.mjs): the products
//     read from their repositories, from the source the build named. These scripts never read
//     GitHub (or the simulator) themselves: what they check and publish is what was built. No
//     snapshot (no build yet, or a build that failed reading) → they fail. It also holds the
//     problems of the catalog (problems.mjs) and its comparison with the snapshot published
//     (compare.mjs), for the catalog report (report.mjs);
//   - the sections, in their order: the configuration's (zurp-o-matic.yml, ../config.mjs), the
//     order the site assembles its catalog in, then those its products write out of them, by name
//     (assemble.mjs, catalogSections). Their titles are the site's: the catalog gives their ids
//     only;
//   - the order inside a section: the organisation's (`compareInSection` of its interpretation,
//     interpretation.mjs), the one the site passes too; without it, the engine's default.

import { join } from 'node:path';
import { readConfig, siteRoot } from '../config.mjs';
import { assembleCatalog, catalogSections } from './assemble.mjs';
import { loadInterpretation } from './interpretation.mjs';
import { SNAPSHOT_FILE, readSnapshot as readSnapshotFile } from './loader.mjs';

/**
 * The snapshot written by the build (default: .zurp-catalog/remote.json of the site), checked
 * against the contract and the schema of a product of `config` (default: the site's) — loader.mjs.
 */
export function readSnapshot(file = join(siteRoot, SNAPSHOT_FILE), config = readConfig()) {
  return readSnapshotFile(file, config);
}

/**
 * The full catalog of the last build, in display order. `config`: the engine's configuration
 * (default: zurp-o-matic.yml under `root`).
 * @param {{ snapshotFile?: string, root?: string, config?: ReturnType<typeof readConfig> }} options
 */
export async function loadBuiltCatalog({ snapshotFile, root = siteRoot, config = readConfig(root) } = {}) {
  const sections = config.vocabulary.sections.map((id) => ({ id }));
  const snapshot = readSnapshot(snapshotFile ?? join(root, SNAPSHOT_FILE), config);
  const interpretation = await loadInterpretation(config);
  return {
    products: assembleCatalog({ products: snapshot.products, sections, order: interpretation?.compareInSection }),
    // The vocabulary's, then those out of it the products write, by name.
    sections: catalogSections(sections, snapshot.products),
    source: snapshot.source,
    org: snapshot.org,
    read: snapshot.read,
    problems: snapshot.problems,
    comparison: snapshot.comparison,
  };
}
