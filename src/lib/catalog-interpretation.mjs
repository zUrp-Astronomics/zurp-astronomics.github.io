// zUrp Astronomics' interpretation of what the engine reads (zurp-o-matic/catalog/interpretation.mjs
// says the interface): the module zurp-o-matic.yml names (`files.interpretation`). The engine
// delivers generic data — the artifacts of a product's release (`artifacts`), the files of its
// repository's root the configuration declares (`repoFiles`) —, and its install tool reads the
// formats of an install; this module says what they mean for this organisation:
//   install          what the product page offers to install: its ESP Web Tools manifest, its .hex
//                    and .img.xz links, its web bench — the engine's install tool
//                    (zurp-o-matic/install/install.mjs, readInstall, through src/lib/install.mjs);
//   fab              what the product page offers to fabricate its boards: the fabrication files of
//                    its release named as § 5 of the guide says, and the zip of each board, linked
//                    where GitHub serves them (src/lib/fab.mjs, readFab); a file of a fabrication kind
//                    under another name is reported (`org-notice`), not shown;
//   hardwareLicense  its hardware licence, the first line of LICENSE-HARDWARE
//                    (src/lib/license-stamp.mjs).
// And what the site says of a product's manual, which the engine delivers whatever the name of each
// file and in every language it is written in (src/lib/manual.mjs, manualProblems): a file whose
// name is no tab of the site, not shown (a notice); a file in a language the site does not show,
// left out; an H1 of a file it shows, against the norm of § 7 of the guide.
// The engine calls `interpret` during the read of the catalog, for its problems (they join the
// catalog's list: the report, the strict mode for what it leaves out) and for the artifacts it publishes; the site calls it
// again on the snapshot's products when it renders (src/data/catalog.ts, scripts/check-dist.mjs:
// `withInterpretation`), the bytes read beside the snapshot. One pure function: the two sides see the
// same install.
//
// Plain JavaScript importing nothing of Astro: the engine imports it in a plain Node process too
// (the README kit, zurp-o-matic/readme-kit.mjs, for `readmeKitValues`).

import { ESP_CHIP_FAMILIES, ESP_MANIFEST, ESP_WEB_TOOLS_VERSION, readInstall } from './install.mjs';
import { FAB_ZIP_SUFFIX, readFab } from './fab.mjs';
import { HARDWARE_LICENSE_FILE, hardwareLicenseOf } from './license-stamp.mjs';
import { MANUAL_LANGS_SHOWN, manualProblems } from './manual.mjs';

/**
 * The organisation's reading of a product of the snapshot.
 * @param {{ origin: string, artifacts: any, repoFiles: Record<string, string | null>, manual?: any }} product
 * @param {{ bytes: (sha256: string) => Buffer }} io the bytes of a downloaded artifact
 * @returns {{ fields: { install: ReturnType<typeof readInstall>['install'], fab: ReturnType<typeof readFab>['fab'], hardwareLicense: { title: string } | null }, problems: Array<ReturnType<typeof readInstall>['problems'][number] | ReturnType<typeof readFab>['problems'][number] | ReturnType<typeof manualProblems>[number]>, published: string[] }}
 */
export function interpret(product, { bytes }) {
  const installed = readInstall(product, { bytes });
  const fab = readFab(product);
  return {
    fields: { hardwareLicense: hardwareLicenseOf(product.repoFiles?.[HARDWARE_LICENSE_FILE]), install: installed.install, fab: fab.fab },
    problems: [...installed.problems, ...fab.problems, ...manualProblems(product)],
    published: [...installed.published, ...fab.published],
  };
}

/**
 * A product of the built catalog with the fields this organisation reads in it (`install`, `fab`,
 * `hardwareLicense`).
 * @template {{ origin: string, artifacts: any, repoFiles: Record<string, string | null> }} P
 * @param {P} product
 * @param {(sha256: string) => Buffer} bytes the bytes of a downloaded artifact: the file beside the
 *   snapshot (zurp-o-matic/catalog/loader.mjs, artifactFile)
 * @returns {P & ReturnType<typeof interpret>['fields']}
 */
export function withInterpretation(product, bytes) {
  return { ...product, ...interpret(product, { bytes }).fields };
}

/**
 * The values of this organisation's domain the README kit's guide shows (content/readme-kit/guide.md):
 * § 5, the end of the name of a board's fabrication zip; § 6, the ESP manifest's exact name, the ESP
 * Web Tools version the site loads, its chip families; § 7, the languages the site shows a manual in.
 */
export const readmeKitValues = Object.freeze({
  fabZip: FAB_ZIP_SUFFIX,
  espManifest: ESP_MANIFEST,
  espWebToolsVersion: ESP_WEB_TOOLS_VERSION,
  espChipFamilies: ESP_CHIP_FAMILIES.map((f) => `\`${f}\``).join(', '),
  manualLangs: MANUAL_LANGS_SHOWN.map((l) => `\`${l}\``).join(', '),
});
