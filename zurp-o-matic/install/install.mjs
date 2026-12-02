// The install tool of the engine: what a product's release offers to install, read from the
// artifacts the engine delivers (../catalog/artifacts.mjs) — its ESP Web Tools manifest (validated)
// and the images it names, its web bench, its STM32 `.hex` and its Raspberry Pi `.img.xz` (linked) —,
// the problems of it the catalog's report says, the paths it is published at in dist/, and what a
// page needs to offer it. The one place of the engine that knows these formats: the rest of the
// engine reads artifacts by the kinds an organisation declares, and knows no format
// (test/frontier.test.mjs, test 2).
//
// HOW A SITE USES IT. The organisation declares the kinds of artifact the tool reads, as they are
// below (INSTALL_ARTIFACTS: `artifacts` of its zurp-o-matic.yml); its interpretation
// (`files.interpretation`, ../catalog/interpretation.mjs) calls readInstall and returns its
// problems and the names it publishes; the routes of the site serve the files (routes.mjs); its
// post-build guard calls the guard of dist/ (check-dist.mjs); a page that shows the install places
// what installPage gives it, with its own texts and style, and loads the two browser modules
// (esp-web-tools.mjs, bench-dialog.mjs). Whether a site shows the install, where, with which texts
// and which style is the site's: nothing of that is here. setup/README.md says it step by step.
//
// THE CONTRACT WITH THE MEMBERS (fixed: a member builds its release workflow on it):
//   - the member pushes a semver tag; its CI builds, creates the release with its files, then
//     signals the site;
//   - files are named `<product>_<version>_<target>.<ext>`, lower case; the one exception is the ESP
//     manifest, recognised by its exact name `manifest.json`;
//   - ESP: one merged image per chip (offset 0) and a `manifest.json` in the ESP Web Tools format,
//     each `path` the name of a `.bin` attached to the same release; STM32: a `.hex`; Raspberry Pi:
//     an `.img.xz`; a product running an upstream firmware publishes nothing.
// The tools are the canon of the open hardware world: ESP Web Tools (esphome/esp-web-tools) — ONE
// manifest.json per product covers all its chips, the tool detects the chip plugged in and picks
// its build, and downloads from the browser: the site serves the manifest and the files it names
// —; a `.hex` (it carries its load address) flashed over SWD; an `.img.xz` written by Raspberry Pi
// Imager or Etcher. The `.hex` and the `.img.xz` are LINKED where GitHub serves them
// (`browser_download_url`): the site never copies them.
//
// WHAT THE ENGINE READS FOR IT (INSTALL_ARTIFACTS): the kinds `esp-manifest` (manifest.json),
// `esp-image` (*.bin) and `bench` (*_bench.html), downloaded; `hex` (*.hex) and `img` (*.img.xz),
// linked; the release read is the latest published one (drafts left out, prereleases included)
// carrying a manifest.json, a .hex or an .img.xz — a bench alone selects no release, and a later
// release without one takes nothing away. Only the files of those kinds of that release are read: a
// file the manifest names that is of none of the downloaded kinds is not delivered, and the manifest
// is rejected.
//
// THE MANIFEST (validated against ESP Web Tools 10.4.0, the version the page loads — checked in its
// sources, src/const.ts and src/flash.ts; the suite compares ESP_CHIP_FAMILIES with the package
// installed, so a new pin cannot leave it stale):
//   - an object, `name` and `version` non-empty texts, `builds` a non-empty list;
//   - each `chipFamily` one of the families of src/const.ts (ESP_CHIP_FAMILIES below);
//   - `serialType`, when present, `cdc` or `uart`; the pair (chipFamily, serialType) appears once:
//     since 10.3.0 a canonical manifest may carry two builds of one chip that differ by serialType,
//     and src/flash.ts picks the build by that pair (an absent serialType is the fallback, a value of
//     its own). A canonical manifest is never refused;
//   - each build has a non-empty list of parts, each with `path` the bare name of a file the engine
//     delivered from the same release (no `/`, no URL: the browser resolves it relative to the
//     manifest's URL and must find that very file) and `offset` an integer ≥ 0.
//   Every other field (new_install_prompt_erase, improv, funding_url…) passes as is: not judged.
//   An invalid manifest, or one naming a file not delivered: the ESP part is NOT published — no fall
//   back to an older release, the product page stays online (with its .hex or .img.xz if the release
//   carries some), each problem reported (`org-left-out`, naming the release, the manifest and the
//   field), never thrown.
//
// THE BENCH: a self-contained HTML page a product attaches to its release, that drives the board
// over Web Serial and speaks the protocol of the firmware of THAT release, `*_bench.html`.
//   - it is taken from the release read and from no other: it follows the firmware whose protocol
//     it speaks; the release read without a bench has none — no fall back to an older one;
//   - it is published only BESIDE an install (a valid ESP, or a .hex / .img.xz): it adds to the
//     install, it never creates one. When the release carries only an invalid manifest as
//     installable file, its bench is not published;
//   - two benches or more in the release: none is published;
//   - these two cases are problems (`org-left-out`), one per bench, naming its file — the rest of the
//     install is untouched;
//   - its bytes are served as is (the path below, versioned by its content): never judged, never
//     rewritten. WHY copied and served by the site rather than linked: Web Serial
//     (navigator.serial.requestPort) is refused in an iframe of another origin without
//     allow="serial", and the files of a GitHub release are of another origin, served without CORS;
//     from the site's own origin the page's iframe (allow="serial") reaches the port picker
//     (measured on 2026-10-16, Chromium 156 and Firefox 157).
//
// PATHS IN dist/:
//   <slug>/firmware/<id>/manifest.json   the manifest, copied AS IS (the bytes of the release);
//   <slug>/firmware/<id>/<file>          each file it names, beside it.
// ESP Web Tools resolves each part's `path` relative to the manifest's URL (its docs: « Part paths
// are resolved relative to the path of the manifest »; src/flash.ts: `new URL(part.path,
// manifestURL)`), so nothing is rewritten. <id> changes as soon as the manifest or one of its files
// does (espId below). WHY: GitHub Pages caches 10 minutes. At a fixed path a browser could pair a
// new manifest with an image still in its cache and flash a mix; at a versioned path the worst case
// is a stale but coherent pair, or a clean 404, for 10 minutes at most. No stable URL is promised to
// the members: their README links the product page, which the site rewrites at each build.
//   <slug>/bench/<id>/<file>             the web bench, copied AS IS, under its name in the release;
//                                        <id> is the start of its SHA-256 (benchId), for the same
//                                        reason of cache. A folder of its own, NOT beside the
//                                        manifest: a product may have a bench without an ESP
//                                        publication (a .hex only), and firmware/ stays exactly the
//                                        ESP publication (check-dist.mjs, espDirProblems).
// The slug is [a-z0-9_-] (../catalog/read.mjs), the id hexadecimal: only the file name needs
// encoding in a URL.

import { createHash } from 'node:crypto';
import { fieldOf } from '../catalog/problems.mjs';

/** The kinds of artifact (`artifacts.kinds` of zurp-o-matic.yml) the tool reads, by their role. */
export const ARTIFACT_KINDS = Object.freeze({ manifest: 'esp-manifest', image: 'esp-image', bench: 'bench', hex: 'hex', img: 'img' });

/** The ESP Web Tools manifest a product attaches to a release, recognised by this exact name. */
export const ESP_MANIFEST = 'manifest.json';

/** The suffix of a product's web bench, `<product>_<version>_bench.html`. */
export const BENCH_SUFFIX = '_bench.html';

/**
 * What the organisation declares in `artifacts` of its zurp-o-matic.yml for the tool, exactly: each
 * kind with its pattern and how it is fetched, and the kinds that select the release read. Its other
 * kinds, if any, are its own: the tool reads none of them.
 */
export const INSTALL_ARTIFACTS = Object.freeze({
  kinds: Object.freeze({
    [ARTIFACT_KINDS.manifest]: Object.freeze({ match: ESP_MANIFEST, fetch: 'download' }),
    [ARTIFACT_KINDS.image]: Object.freeze({ match: '*.bin', fetch: 'download' }),
    [ARTIFACT_KINDS.bench]: Object.freeze({ match: `*${BENCH_SUFFIX}`, fetch: 'download' }),
    [ARTIFACT_KINDS.hex]: Object.freeze({ match: '*.hex', fetch: 'link' }),
    [ARTIFACT_KINDS.img]: Object.freeze({ match: '*.img.xz', fetch: 'link' }),
  }),
  select: Object.freeze([ARTIFACT_KINDS.manifest, ARTIFACT_KINDS.hex, ARTIFACT_KINDS.img]),
});

/** The ESP Web Tools a page loads: exactly this version (the package.json of the site pins it, esp-web-tools.mjs loads it). */
export const ESP_WEB_TOOLS_VERSION = '10.4.0';

/**
 * The chip families ESP Web Tools 10.4.0 knows: `Build["chipFamily"]` in its src/const.ts (the names
 * esptool-js gives the chip it detects). The suite reads them from the installed package.
 */
export const ESP_CHIP_FAMILIES = Object.freeze([
  'ESP32',
  'ESP32-C2',
  'ESP32-C3',
  'ESP32-C5',
  'ESP32-C6',
  'ESP32-C61',
  'ESP32-H2',
  'ESP32-P4',
  'ESP32-S2',
  'ESP32-S3',
  'ESP8266',
]);

/** `Build["serialType"]` in ESP Web Tools' src/const.ts. */
export const ESP_SERIAL_TYPES = Object.freeze(['cdc', 'uart']);

/** The files linked for download, by kind (an STM32 `.hex`, a Raspberry Pi `.img.xz`), in the order a page groups them. */
export const DOWNLOAD_KINDS = Object.freeze([ARTIFACT_KINDS.hex, ARTIFACT_KINDS.img]);

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isText = (v) => typeof v === 'string' && v.trim() !== '';

/**
 * What the `artifacts` of a configuration (../config.mjs) get wrong of the kinds the tool reads,
 * one text per difference with INSTALL_ARTIFACTS: a kind missing, of another pattern or fetch, a
 * kind that should select the release and does not, or the reverse. Empty when the organisation
 * declares them as the tool reads them.
 * @param {{ kinds: Record<string, { match: string, fetch: string }>, select: readonly string[] }} artifacts
 */
export function installArtifactProblems(artifacts) {
  const problems = [];
  for (const [id, want] of Object.entries(INSTALL_ARTIFACTS.kinds)) {
    const got = artifacts.kinds[id];
    if (!got) {
      problems.push(`\`artifacts.kinds.${id}\`: missing — the install tool reads it as { match: ${JSON.stringify(want.match)}, fetch: ${want.fetch} }`);
      continue;
    }
    for (const key of ['match', 'fetch']) {
      if (got[key] !== want[key]) problems.push(`\`artifacts.kinds.${id}.${key}\`: ${JSON.stringify(got[key])}, the install tool reads ${JSON.stringify(want[key])}`);
    }
    const selects = INSTALL_ARTIFACTS.select.includes(id);
    if (artifacts.select.includes(id) !== selects) {
      problems.push(`\`artifacts.select\`: ${selects ? 'must hold' : 'must not hold'} \`${id}\` — the install tool reads the latest release carrying ${INSTALL_ARTIFACTS.select.map((k) => INSTALL_ARTIFACTS.kinds[k].match).join(', ')}`);
    }
  }
  return problems;
}

/**
 * Whether the organisation uses the install tool: false when its configuration declares none of
 * the tool's kinds, true when it declares them as the tool reads them. Throws, naming every
 * difference, when it declares some of them otherwise.
 * @param {Parameters<typeof installArtifactProblems>[0]} artifacts
 */
export function usesInstall(artifacts) {
  if (!Object.keys(INSTALL_ARTIFACTS.kinds).some((id) => Object.hasOwn(artifacts.kinds, id))) return false;
  const problems = installArtifactProblems(artifacts);
  if (problems.length) throw new Error(`zurp-o-matic: the install tool's kinds of artifact are declared otherwise than it reads them — ${problems.join('; ')}`);
  return true;
}

/**
 * Whether a manifest's `path` is the bare name of a file, which a browser resolving it relative to
 * the manifest's URL finds under that very name (no directory, no URL, no query, no fragment).
 */
export function isBareFileName(path) {
  if (!isText(path) || path === '.' || path === '..' || /[/\\]/.test(path)) return false;
  try {
    const url = new URL(path, 'https://site.invalid/dir/');
    return url.origin === 'https://site.invalid' && !url.search && !url.hash && decodeURIComponent(url.pathname) === `/dir/${path}`;
  } catch {
    return false;
  }
}

/**
 * Validates a parsed ESP Web Tools manifest against the files the engine delivered from its release
 * (downloaded: their bytes are beside the snapshot). Returns the list of problems (empty when
 * valid), each naming its field.
 * @param {unknown} manifest
 * @param {Array<{ name: string }>} delivered the files of the same release the site can serve
 */
export function espManifestProblems(manifest, delivered) {
  if (!isObject(manifest)) return ['the manifest is not a JSON object'];
  const problems = [];
  for (const key of ['name', 'version']) {
    if (!(key in manifest)) problems.push(`field \`${key}\`: missing`);
    else if (!isText(manifest[key])) problems.push(`field \`${key}\`: must be a non-empty text`);
  }
  const builds = manifest.builds;
  if (!('builds' in manifest)) return [...problems, 'field `builds`: missing'];
  if (!Array.isArray(builds) || builds.length === 0) return [...problems, 'field `builds`: must be a list of at least one build'];
  const served = new Set(delivered.map((a) => a.name));
  const pairs = new Map();
  builds.forEach((build, b) => {
    const at = `builds[${b}]`;
    if (!isObject(build)) {
      problems.push(`field \`${at}\`: must be an object { chipFamily, parts }`);
      return;
    }
    let pairOk = true;
    if (!('chipFamily' in build)) {
      problems.push(`field \`${at}.chipFamily\`: missing`);
      pairOk = false;
    } else if (!ESP_CHIP_FAMILIES.includes(build.chipFamily)) {
      problems.push(`field \`${at}.chipFamily\`: ${JSON.stringify(build.chipFamily)} is not a chip family of ESP Web Tools ${ESP_WEB_TOOLS_VERSION} (${ESP_CHIP_FAMILIES.join(', ')})`);
      pairOk = false;
    }
    if ('serialType' in build && build.serialType !== undefined && !ESP_SERIAL_TYPES.includes(build.serialType)) {
      problems.push(`field \`${at}.serialType\`: ${JSON.stringify(build.serialType)} is not one of: ${ESP_SERIAL_TYPES.join(', ')}`);
      pairOk = false;
    }
    if (pairOk) {
      const key = `${build.chipFamily}\u0000${build.serialType ?? ''}`;
      const label = build.serialType === undefined ? `${build.chipFamily} without serialType` : `${build.chipFamily} with serialType ${build.serialType}`;
      if (pairs.has(key)) problems.push(`field \`${at}\`: a second build for ${label} (the first is builds[${pairs.get(key)}]) — ESP Web Tools picks a build by chipFamily and serialType`);
      else pairs.set(key, b);
    }
    const parts = build.parts;
    if (!Array.isArray(parts) || parts.length === 0) {
      problems.push(`field \`${at}.parts\`: must be a list of at least one part`);
      return;
    }
    parts.forEach((part, i) => {
      const where = `${at}.parts[${i}]`;
      if (!isObject(part)) {
        problems.push(`field \`${where}\`: must be an object { path, offset }`);
        return;
      }
      const path = part.path;
      if (!('path' in part)) problems.push(`field \`${where}.path\`: missing`);
      else if (!isBareFileName(path)) problems.push(`field \`${where}.path\`: ${JSON.stringify(path)} must be the bare name of a file attached to this release (no /, no URL)`);
      else if (path === ESP_MANIFEST || !served.has(path)) problems.push(`field \`${where}.path\`: ${JSON.stringify(path)} is not a file of this release the site downloads (attached, of a kind it downloads)`);
      if (!('offset' in part)) problems.push(`field \`${where}.offset\`: missing`);
      else if (!Number.isSafeInteger(part.offset) || part.offset < 0) problems.push(`field \`${where}.offset\`: ${JSON.stringify(part.offset)} is not an integer ≥ 0`);
    });
  });
  return problems;
}

/** The id of a published ESP folder: it changes as soon as the manifest or a file it names does. */
export function espId(manifestSha256, files) {
  const lines = [manifestSha256, ...[...files].sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0)).map((f) => `${f.name} ${f.sha256}`)];
  return createHash('sha256').update(lines.join('\n')).digest('hex').slice(0, 16);
}

/** The id of a published bench: it changes as soon as its bytes do. */
export const benchId = (benchSha256) => benchSha256.slice(0, 16);

/**
 * What a product publishes to install, from the artifacts of its release (the snapshot's
 * `artifacts`, ../catalog/artifacts.mjs). Returns:
 *   install    null (no artifact, or only an invalid manifest as installable file), or
 *              { tag, publishedAt,
 *                esp: null | { id, name, version, builds: [{ chipFamily, serialType }],
 *                              manifest: { name, size, sha256 }, files: [{ name, size, sha256 }] },
 *                downloads: [{ kind: 'hex' | 'img', name, size, url }],
 *                bench: null | { id, name, size, sha256 } }
 *              (builds in the manifest's order, files in the order the manifest first names them,
 *              downloads by name);
 *   problems   the problems of the engine's model (../catalog/problems.mjs, without the
 *              repository: the engine adds it), all `org-left-out`: one per problem of the manifest
 *              (the release, the manifest and the field: then `esp` is null), one per bench not
 *              published (the release and the bench's file);
 *   published  the names of the artifacts the install publishes (the manifest and the files it
 *              names, the files to download, the bench).
 * Pure: the same product and the same bytes give the same install — the engine calls it during
 * the read of the catalog (through the interpretation), the site again when it renders.
 * @param {{ origin: string, artifacts: null | { tag: string, publishedAt: string, files: Array<{ kind: string, name: string, size: number, url: string | null, sha256: string | null }> } }} product
 * @param {{ bytes: (sha256: string) => Buffer }} io the bytes of a downloaded artifact
 */
export function readInstall(product, { bytes }) {
  const artifacts = product.artifacts;
  if (!artifacts) return { install: null, problems: [], published: [] };
  const { tag, publishedAt, files } = artifacts;
  const release = `${product.origin}, release ${JSON.stringify(tag)}`;
  const problems = [];

  const downloads = files.filter((f) => DOWNLOAD_KINDS.includes(f.kind)).map((f) => ({ kind: f.kind, name: f.name, size: f.size, url: f.url }));

  let esp = null;
  const manifestFile = files.find((f) => f.kind === ARTIFACT_KINDS.manifest && f.sha256);
  if (manifestFile) {
    const delivered = files.filter((f) => f.sha256 && f !== manifestFile);
    const raw = bytes(manifestFile.sha256);
    let manifest;
    let texts;
    try {
      manifest = JSON.parse(raw.toString('utf8').replace(/^﻿/, ''));
      texts = espManifestProblems(manifest, delivered);
    } catch (e) {
      texts = [`not valid JSON — ${String(e?.message ?? e).split('\n')[0]}`];
    }
    if (texts.length) {
      for (const text of texts) {
        problems.push({ kind: 'org-left-out', release: tag, file: manifestFile.name, field: fieldOf(text), message: `${release} (${manifestFile.name}): ESP manifest rejected, the ESP install not published — ${text}` });
      }
    } else {
      const named = [...new Set(manifest.builds.flatMap((b) => b.parts.map((p) => p.path)))].map((name) => {
        const f = delivered.find((d) => d.name === name);
        return { name: f.name, size: f.size, sha256: f.sha256 };
      });
      const own = { name: manifestFile.name, size: manifestFile.size, sha256: manifestFile.sha256 };
      esp = {
        id: espId(own.sha256, named),
        name: manifest.name.trim(),
        version: manifest.version.trim(),
        builds: manifest.builds.map((b) => ({ chipFamily: b.chipFamily, serialType: b.serialType ?? null })),
        manifest: own,
        files: named,
      };
    }
  }
  const installs = Boolean(esp || downloads.length);

  // The bench: beside a published install only, and only when it is the one bench of the release.
  let bench = null;
  const benches = files.filter((f) => f.kind === ARTIFACT_KINDS.bench && f.sha256);
  const names = benches.map((f) => f.name);
  const notPublished = (f, why) => ({ kind: 'org-left-out', release: tag, file: f.name, field: null, message: `${release} (bench): ${f.name} not published — ${why}` });
  if (benches.length && !installs) {
    for (const f of benches) problems.push(notPublished(f, 'the release publishes nothing to install (its ESP manifest is rejected), and a bench is published only beside an install'));
  } else if (benches.length > 1) {
    for (const f of benches) problems.push(notPublished(f, `${benches.length} files ending in ${BENCH_SUFFIX} (${names.join(', ')}) — a release carries one bench at most: none is published`));
  } else if (benches.length) {
    const f = benches[0];
    bench = { id: benchId(f.sha256), name: f.name, size: f.size, sha256: f.sha256 };
  }
  const install = installs ? { tag, publishedAt, esp, downloads, bench } : null;
  const published = install ? [...(esp ? [esp.manifest.name, ...esp.files.map((f) => f.name)] : []), ...downloads.map((d) => d.name), ...(bench ? [bench.name] : [])] : [];
  return { install, problems, published };
}

/** The folder of a product's ESP publication, relative to the site root. */
export const espDirPath = (slug, esp) => `${slug}/firmware/${esp.id}`;

/** The manifest's published path, relative to the site root. */
export const espManifestPath = (slug, esp) => `${espDirPath(slug, esp)}/${esp.manifest.name}`;

/** The manifest's URL path on the site (what the button's `manifest` attribute holds). */
export const espManifestUrlPath = (slug, esp) => `/${espDirPath(slug, esp)}/${encodeURIComponent(esp.manifest.name)}`;

/** Every published path of a product's ESP folder: the manifest first, then the files it names. */
export const espPublishedPaths = (slug, esp) => [esp.manifest, ...esp.files].map((f) => `${espDirPath(slug, esp)}/${f.name}`);

/** The chip families of a manifest's builds, each once, in the manifest's order. */
export const espChipFamilies = (esp) => [...new Set(esp.builds.map((b) => b.chipFamily))];

/** The folder of a product's web bench, relative to the site root. */
export const benchDirPath = (slug, bench) => `${slug}/bench/${bench.id}`;

/** The bench's published path, relative to the site root. */
export const benchPath = (slug, bench) => `${benchDirPath(slug, bench)}/${bench.name}`;

/** The bench's URL path on the site (the frame's `src` once opened, the « new tab » link's `href`). */
export const benchUrlPath = (slug, bench) => `/${benchDirPath(slug, bench)}/${encodeURIComponent(bench.name)}`;

/**
 * What a page needs to offer the install of `product` (a product of the built catalog, its
 * `install` from readInstall), null when it has none: the attributes of each element the guard of
 * dist/ reads (check-dist.mjs, installBlockProblems), for the page to spread on its own elements
 * (`{...attributes}` in Astro; an empty value is the attribute alone), with its own texts, classes
 * and layout.
 *   tag        the release installed (the version a page says);
 *   block      the <section> that holds the install: its stable anchor `#install`, and the marker
 *              the guard finds it by;
 *   esp        null, or `element` — the <esp-web-install-button> (its `manifest`, the URL of the
 *              copied manifest) — and `activate` — the page's button inside it, which opens ESP Web
 *              Tools (its slot); the page loads esp-web-tools.mjs;
 *   downloads  the files to download, grouped by kind in DOWNLOAD_KINDS' order (only the kinds the
 *              release carries), each with its `name` and the attributes of its link (`href`, where
 *              GitHub serves it, and its marker);
 *   bench      null, or the attributes of its four elements: `button` (opens the dialog), `tab` (the
 *              « new tab » link), `dialog` and `frame` (an <iframe> allow="serial", without `src`:
 *              set when the dialog opens — bench-dialog.mjs, which the page loads).
 * @param {{ slug: string, install: null | ReturnType<typeof readInstall>['install'] }} product
 */
export function installPage(product) {
  const install = product.install;
  if (!install) return null;
  const url = install.bench && benchUrlPath(product.slug, install.bench);
  return {
    tag: install.tag,
    block: { id: 'install', 'data-install': '' },
    esp: install.esp && { element: { manifest: espManifestUrlPath(product.slug, install.esp) }, activate: { slot: 'activate' } },
    downloads: DOWNLOAD_KINDS.map((kind) => ({
      kind,
      files: install.downloads.filter((d) => d.kind === kind).map((d) => ({ name: d.name, attributes: { href: d.url, 'data-download': kind } })),
    })).filter((g) => g.files.length),
    bench: install.bench && {
      button: { type: 'button', 'data-bench': url, 'aria-haspopup': 'dialog' },
      tab: { href: url, target: '_blank', rel: 'noopener', 'data-bench-tab': '' },
      dialog: { 'data-bench-dialog': '' },
      frame: { allow: 'serial', 'data-bench-frame': '' },
    },
  };
}

/**
 * What the engine's guide of the members says of the install (`install` of its view,
 * ../readme-kit.mjs): null when the organisation does not use the tool (usesInstall), else what a
 * member attaches to its release to be installable.
 * @param {Parameters<typeof usesInstall>[0]} artifacts
 */
export function installKitView(artifacts) {
  if (!usesInstall(artifacts)) return null;
  const withLast = (list) => list.map((id, i) => ({ id, last: i === list.length - 1 }));
  const { kinds } = INSTALL_ARTIFACTS;
  return {
    manifest: ESP_MANIFEST,
    image: kinds[ARTIFACT_KINDS.image].match,
    bench: kinds[ARTIFACT_KINDS.bench].match,
    hex: kinds[ARTIFACT_KINDS.hex].match,
    img: kinds[ARTIFACT_KINDS.img].match,
    espWebToolsVersion: ESP_WEB_TOOLS_VERSION,
    chipFamilies: withLast([...ESP_CHIP_FAMILIES]),
    serialTypes: withLast([...ESP_SERIAL_TYPES]),
  };
}
