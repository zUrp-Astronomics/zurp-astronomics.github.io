// SOURCE: zurp-astronomics-site — what the site makes of the artifacts of a product's release: its ESP Web Tools manifest (validated), its .hex and .img.xz (linked), its web bench, their problems; the paths of its ESP Web Tools folder and of its web bench in dist/
// AUTHOR: engineer
// DATE: 2026-10-12
// STATUS: active — ticket #101 (replaces src/lib/firmware.mjs, the ESP Launchpad TOML of ticket #96)
// REVISED: 2026-10-16 (ticket #107) — the web bench, in a folder of its own: <slug>/bench/<id>/<file>
//
// zUrp Astronomics' interpretation of the artifacts the engine reads (zurp-o-matic/catalog/artifacts.mjs,
// the kinds of `artifacts` in zurp-o-matic.yml): the engine knows no format, the site does. Called
// through src/lib/catalog-interpretation.mjs — by the engine during the read of the catalog (for its
// problems), and by the site when it renders (src/data/catalog.ts, scripts/check-dist.mjs): one pure
// function of the snapshot's product and the bytes beside it, so both sides see the same install.
// Plain JavaScript, so that the page (src/pages/[slug]/…), the post-build guard and the tests share it.
//
// WHY (ticket #101, the human: « on n'invente pas la roue »). One publication for every product, in
// the 2026 canon of the OSS tinker world:
//   - ESP: ESP Web Tools (esphome/esp-web-tools, used by ESPHome, WLED, Tasmota…). ONE manifest.json
//     per product covers all its chips: the tool detects the chip plugged in and picks its build. It
//     downloads from the browser, so the site serves the manifest and the files it names from Pages;
//   - STM32: a `.hex` (it carries its load address), flashed over SWD (ST-Link, STM32CubeProgrammer);
//   - RPi: an `.img.xz`, written by Raspberry Pi Imager or Etcher.
// The .hex and the .img.xz are LINKED where GitHub serves them (`browser_download_url`): the site
// never copies them.
//
// THE CONTRACT WITH THE PRODUCTS (sent to starfleet and to Basilisk on 2026-10-12 — FIXED):
//   - the product pushes a semver tag; its GitHub Actions build, create the release with its files,
//     then send the `zurp-catalog` dispatch (secret ZURP_SITE_DISPATCH);
//   - files are named `<product>_<version>_<target>.<ext>`, lower case; the one exception is the ESP
//     manifest, recognised by its exact name `manifest.json`;
//   - ESP: one merged image per chip (offset 0) and a `manifest.json` in the ESP Web Tools format,
//     each `path` the name of a `.bin` attached to the same release; STM32: a `.hex`; RPi: an
//     `.img.xz`; a product running an upstream firmware (Unicorn, TeenAstro) publishes nothing.
// The naming is the products' norm, § 5-6 of content/readme-kit/guide.md.
//
// WHAT THE ENGINE READS FOR IT (zurp-o-matic.yml, `artifacts`): the kinds `esp-manifest`
// (manifest.json), `esp-image` (*.bin) and `bench` (*_bench.html), downloaded; `hex` (*.hex) and
// `img` (*.img.xz), linked; the release read is the latest published one (drafts left out,
// prereleases included) carrying a manifest.json, a .hex or an .img.xz — a bench alone selects no
// release, and a later release without one takes nothing away. Only the files of those kinds of that
// release are read: a file the manifest names that is of none of the downloaded kinds is not
// delivered, and the manifest is rejected.
//
// THE MANIFEST (validated against ESP Web Tools 10.4.0, the version the page loads, package.json —
// checked in its sources, src/const.ts and src/flash.ts):
//   - an object, `name` and `version` non-empty texts, `builds` a non-empty list;
//   - each `chipFamily` one of the families of src/const.ts (ESP_CHIP_FAMILIES below; test/install.test.mjs
//     compares it with node_modules/esp-web-tools/src/const.ts, so a new pin cannot leave it stale);
//   - `serialType`, when present, `cdc` or `uart`; the pair (chipFamily, serialType) appears once: since
//     10.3.0 a canonical manifest may carry two builds of one chip that differ by serialType, and
//     src/flash.ts picks the build by that pair (an absent serialType is the fallback, a value of its
//     own). The site never refuses a canonical manifest;
//   - each build has a non-empty list of parts, each with `path` the bare name of a file the engine
//     delivered from the same release (no `/`, no URL: the browser resolves it relative to the
//     manifest's URL and must find that very file) and `offset` an integer ≥ 0.
//   Every other field (new_install_prompt_erase, improv, funding_url…) passes as is: not judged.
//   An invalid manifest, or one naming a file not delivered: the ESP part is NOT published — no fall
//   back to an older release, the product page stays online (with its .hex or .img.xz if the release
//   carries some), each problem reported (`org-left-out`, naming the release, the manifest and the
//   field), never thrown.
//
// THE BENCH (ticket #107): a self-contained HTML page a product attaches to its release, that drives
// the board over Web Serial and speaks the protocol of the firmware of THAT release, `*_bench.html`.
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
//     (measured by Basilisk on 2026-10-16, Chromium 156 and Firefox 157).
//
// PATHS IN dist/:
//   <slug>/firmware/<id>/manifest.json   the manifest, copied AS IS (the bytes of the release);
//   <slug>/firmware/<id>/<file>          each file it names, beside it.
// ESP Web Tools resolves each part's `path` relative to the manifest's URL (its docs: « Part paths
// are resolved relative to the path of the manifest »; src/flash.ts: `new URL(part.path,
// manifestURL)`), so nothing is rewritten. <id> changes as soon as the manifest or one of its files
// does (espId below). WHY: Pages caches 10 minutes. At a fixed path a browser
// could pair a new manifest with an image still in its cache and flash a mix; at a versioned path the
// worst case is a stale but coherent pair, or a clean 404, for 10 minutes at most. No stable URL is
// promised to the products: their README links the product page (the contract's sentence, § 6 of
// content/readme-kit/guide.md), which the site rewrites at each build.
//   <slug>/bench/<id>/<file>             the web bench (ticket #107), copied AS IS, under its name in
//                                        the release; <id> is the start of its SHA-256 (benchId), for
//                                        the same reason of cache. A folder of its own, NOT beside the
//                                        manifest: a product may have a bench without an ESP
//                                        publication (a .hex only), and firmware/ stays exactly the ESP
//                                        publication (scripts/lib/check-install.mjs, espDirProblems).
// The slug is [a-z0-9_-] (read.mjs), the id hexadecimal: only the file name needs encoding in a URL.


import { createHash } from 'node:crypto';
import { fieldOf } from '../../zurp-o-matic/catalog/problems.mjs';

/** The kinds of artifact of zurp-o-matic.yml (`artifacts.kinds`) this interpretation reads. */
export const ARTIFACT_KINDS = Object.freeze({ manifest: 'esp-manifest', image: 'esp-image', bench: 'bench', hex: 'hex', img: 'img' });

/** The ESP Web Tools manifest a product attaches to a release, recognised by this exact name. */
export const ESP_MANIFEST = 'manifest.json';

/** The ESP Web Tools the product page loads: exactly this version (package.json pins it). */
export const ESP_WEB_TOOLS_VERSION = '10.4.0';

/**
 * The chip families ESP Web Tools 10.4.0 knows: `Build["chipFamily"]` in its src/const.ts (the names
 * esptool-js gives the chip it detects). test/install.test.mjs reads them from the installed package.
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

/** The files linked for download, by kind (an STM32 `.hex`, a Raspberry Pi `.img.xz`), in the order the page groups them. */
export const DOWNLOAD_KINDS = Object.freeze([ARTIFACT_KINDS.hex, ARTIFACT_KINDS.img]);

/** The suffix of a product's web bench, `<product>_<version>_bench.html` (ticket #107). */
export const BENCH_SUFFIX = '_bench.html';

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isText = (v) => typeof v === 'string' && v.trim() !== '';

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
 * `artifacts`, zurp-o-matic/catalog/artifacts.mjs). Returns:
 *   install    null (no artifact, or only an invalid manifest as installable file), or
 *              { tag, publishedAt,
 *                esp: null | { id, name, version, builds: [{ chipFamily, serialType }],
 *                              manifest: { name, size, sha256 }, files: [{ name, size, sha256 }] },
 *                downloads: [{ kind: 'hex' | 'img', name, size, url }],
 *                bench: null | { id, name, size, sha256 } }
 *              (builds in the manifest's order, files in the order the manifest first names them,
 *              downloads by name);
 *   problems   the problems of the engine's model (zurp-o-matic/catalog/problems.mjs, without the
 *              repository: the engine adds it), all `org-left-out`: one per problem of the manifest
 *              (the release, the manifest and the field: then `esp` is null), one per bench not
 *              published (the release and the bench's file);
 *   published  the names of the artifacts the page publishes (the manifest and the files it names,
 *              the files to download, the bench).
 * Pure: the same product and the same bytes give the same install.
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
      manifest = JSON.parse(raw.toString('utf8').replace(/^\uFEFF/, ''));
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

/** The bench's URL path on the site (the iframe's `src`, the « new tab » link's `href`). */
export const benchUrlPath = (slug, bench) => `/${benchDirPath(slug, bench)}/${encodeURIComponent(bench.name)}`;
