#!/usr/bin/env node
// The publication gate: only a catalog read on GitHub is published. The build may read either
// source, anywhere (catalog/source.mjs) — the simulator included, on GitHub Actions included, so
// that an organisation can run its suite offline in its own CI. What must never happen is to
// PUBLISH a site or a README kit built on the simulator: imitation products on the organisation's
// real page, and a false organisation README. That refusal is here, on the gesture of publishing.
//
// The gate reads the snapshot of the build (.zurp-catalog/remote.json, catalog/loader.mjs), not the
// environment: the snapshot says what was read (`source`), whatever the workflow's variables say.
// It passes only a snapshot this engine reads (readSnapshot: present, a snapshot, of this engine's
// contract, its products of the organisation's schema) whose `source` is `github`. Anything else is
// a failure, never a warning.
//
// Run after the build, the kit and their checks, before anything is published
// (.github/workflows/deploy.yml, before the Pages artifact and the README kit artifact are sent):
//   node zurp-o-matic/publish-gate.mjs [--root <site>] [--catalog <snapshot>]
// `--root`: the site whose zurp-o-matic.yml is read (default: the one holding this engine);
// `--catalog`: the snapshot (default: .zurp-catalog/remote.json of the site). Exit 1, the reason
// named, when the snapshot is not published; exit 0, the source and the organisation named, when it is.

import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readConfig } from './config.mjs';
import { SNAPSHOT_FILE, readSnapshot } from './catalog/loader.mjs';

/** The only source whose catalog is published. */
export const PUBLISHED_SOURCE = 'github';

/**
 * The snapshot at `file` when it may be published; throws, saying why, when it may not: no
 * snapshot, not one this engine reads (unreadable, of another contract, a product off the schema),
 * or read from another source than GitHub.
 * @param {string} file
 * @param {ReturnType<typeof readConfig>} config the engine's configuration (the schema of a product)
 */
export function publishableSnapshot(file, config) {
  let snapshot;
  try {
    snapshot = readSnapshot(file, config);
  } catch (e) {
    throw new Error(`${e.message} — not published`);
  }
  if (snapshot.source !== PUBLISHED_SOURCE) {
    throw new Error(
      `${file}: a catalog read from ${JSON.stringify(snapshot.source ?? null)} (${snapshot.read ?? 'no description'}), not from GitHub — not published. ` +
        `Only a catalog read from the organisation's repositories on GitHub is published: the simulator's repositories are imitations, ` +
        `and publishing them would put imitation products on the organisation's site and in its README. ` +
        `Build with ZURP_CATALOG=${PUBLISHED_SOURCE} to publish.`,
    );
  }
  return snapshot;
}

/**
 * The command: reads its arguments, passes or refuses the snapshot, says it. Returns its exit code.
 * @param {string[]} argv the arguments after the script
 * @param {{ log?: (line: string) => void, error?: (line: string) => void }} [io]
 */
export function main(argv, { log = console.log, error = console.error } = {}) {
  const arg = (name) => {
    const i = argv.indexOf(name);
    return i > -1 ? argv[i + 1] : undefined;
  };
  try {
    const config = readConfig(arg('--root') ? resolve(arg('--root')) : undefined);
    const file = resolve(arg('--catalog') ?? join(config.root, SNAPSHOT_FILE));
    const snapshot = publishableSnapshot(file, config);
    log(`publish gate: OK — the catalog of ${snapshot.org} read from ${snapshot.read} (${snapshot.products.length} product(s)) may be published`);
    return 0;
  } catch (e) {
    error(`publish gate: REFUSED — ${e.message}`);
    return 1;
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = main(process.argv.slice(2));
}
