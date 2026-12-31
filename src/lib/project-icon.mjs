// The image the organisation README shows for a project (`icon` of its sheet, a field of the
// organisation: `sheetFields` of zurp-o-matic.yml): read in the project's repository during the
// build, served at a stable URL, /brand/icons/<slug>.webp (src/pages/brand/icons/[slug].webp.ts),
// which the README kit's table of projects cites (content/readme-kit/projects-table.md).
//
// THE FIELD: the path of an image in the members' assets folder, by the engine's own rule for a poster
// (no leading /, no `..`, PNG, JPEG, WebP or AVIF), written once, never by language. It may be the
// very file `poster` names: that is the organisation's norm, neither a mistake nor something to
// report. Without it, the table shows the poster, and nothing is said.
//
// WHY HERE. The engine passes a field of the organisation on as it is written: it reads no image of
// it, and takes a table of languages in any text. The site reads the image itself, as soon as the
// engine's loader has read the catalog (src/content.config.ts): the build is the one step of the
// deployment that has GitHub's token. What it finds goes to the snapshot of the catalog, which the kit
// and scripts/check-dist.mjs read after the build:
//   - an image that can be shown: the product keeps its `icon`, the bytes to serve are in
//     .zurp-catalog/icons/<slug>.webp;
//   - one that cannot (its file absent or no image, its path or its extension refused, the field
//     written by language): the product loses its `icon`, so the table shows its poster, if any, and
//     the reason is a problem of the catalog, in the build's log and its report. An `org-notice`: it
//     never stops a publication, strict mode included.
// A read of GitHub that fails otherwise than by an absent file fails the build, like every other
// read of the catalog, and leaves no snapshot behind.

import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

import { SNAPSHOT_DIR, SNAPSHOT_FILE, readSnapshot } from '../../zurp-o-matic/catalog/loader.mjs';
import { problem } from '../../zurp-o-matic/catalog/problems.mjs';
import { sheetImageProblem } from '../../zurp-o-matic/catalog/read.mjs';
import { problemWarning } from '../../zurp-o-matic/catalog/report.mjs';
import { sheetShape } from '../../zurp-o-matic/catalog/schema.mjs';
import { TOKEN_VAR, githubBackend, simulatorBackend } from '../../zurp-o-matic/catalog/source.mjs';
import { readConfig } from '../../zurp-o-matic/config.mjs';
import { underCeiling } from './poster-weight.mjs';

/** The width served, in px: the README shows it 100 px wide, sharp up to three pixels per px. */
const ICON_WIDTH = 300;
/** The most a side of a WebP can be, in px: a very high image is narrowed to hold in it. */
const WEBP_MAX_SIDE = 16383;
const QUALITY = 80;

/** The bytes the site serves for the icon of a product, beside the snapshot. */
export const iconFile = (root, slug) => join(root, SNAPSHOT_DIR, 'icons', `${slug}.webp`);

/**
 * The image as served: a WebP ICON_WIDTH px wide at most, whole, upright, in its proportions, its
 * transparency kept; lighter, then narrower, when it would be over the ceiling of dist/.
 * @param {Buffer} bytes
 * @param {string} path the file, for the message
 * @returns {Promise<Buffer>}
 */
async function served(bytes, path) {
  let data;
  await underCeiling([ICON_WIDTH], QUALITY, async function* ({ widths, quality }) {
    data = await sharp(bytes, { animated: true })
      .rotate()
      .resize({ width: widths[0], height: WEBP_MAX_SIDE, fit: 'inside', withoutEnlargement: true })
      .webp({ quality })
      .toBuffer();
    yield data.length;
  }, path);
  return data;
}

/**
 * The icon a product names: the bytes to serve, or why there are none.
 * @returns {Promise<{ data: Buffer } | { why: string }>}
 */
async function readIcon(icon, repo, { backend, config }) {
  if (typeof icon !== 'string') return { why: 'is written by language — it is written once, the path of one image' };
  // The engine's rule for the poster, whose messages read alone.
  const parsed = sheetShape(config).poster.safeParse(icon);
  if (!parsed.success) return { why: parsed.error.issues[0].message };
  const path = `${config.members.assets}/${icon}`;
  const bytes = await backend.readFile(repo, path);
  if (bytes === null) return { why: `${path} does not exist in the repository` };
  const bad = await sheetImageProblem(bytes);
  if (bad) return { why: `${path} ${bad}` };
  try {
    return { data: await served(bytes, path) };
  } catch (e) {
    return { why: `${path} cannot be made into the image of the README (${String(e?.message ?? e).split('\n')[0]})` };
  }
}

/**
 * Reads the icon of every product of the snapshot the engine has just written under `root`, from the
 * source it was read from, and rewrites the snapshot: see the top of this file.
 * @param {{ root: string, env?: Record<string, string | undefined> }} options
 * @returns {Promise<{ shown: string[], leftOut: string[], problems: Array<ReturnType<typeof problem>> }>}
 *   the slugs whose icon is served, those whose icon is left out, and the reasons
 */
export async function readProjectIcons({ root, env = process.env }) {
  const config = readConfig(root);
  const file = join(root, SNAPSHOT_FILE);
  const snapshot = readSnapshot(file, config);
  const found = { shown: [], leftOut: [], problems: [] };
  const named = snapshot.products.filter((p) => p.icon !== undefined);
  if (!named.length) return found;
  const { org } = config;
  const backend = snapshot.source === 'github' ? githubBackend({ token: env[TOKEN_VAR] || undefined, org }) : simulatorBackend(config.files.simulator, { org });
  mkdirSync(dirname(iconFile(root, '_')), { recursive: true });
  for (const product of named) {
    // The repository's name as its organisation writes it: the slug has lost its case.
    const repo = decodeURIComponent(new URL(product.repo).pathname.split('/').at(-1));
    const { data, why } = await readIcon(product.icon, repo, { backend, config });
    if (data) {
      writeFileSync(iconFile(root, product.slug), data);
      found.shown.push(product.slug);
      continue;
    }
    delete product.icon;
    found.leftOut.push(product.slug);
    const instead = product.posterPath === null ? 'no image' : 'the poster';
    const message = `${product.origin} (${config.members.sheet}): field \`icon\`: ${why} — the product is published without it, the organisation README shows ${instead}`;
    found.problems.push(problem('org-notice', { repo, file: config.members.sheet, field: 'icon', message }));
  }
  snapshot.problems.push(...found.problems);
  writeFileSync(file, JSON.stringify(snapshot, null, 2) + '\n');
  return found;
}

/**
 * The engine's loader of the products (zurp-o-matic/catalog/loader.mjs), then their icons. The
 * collection is what the snapshot says: a product whose icon is left out has none on either side.
 * @template {{ load(context: any): Promise<void> }} L
 * @param {L} loader
 * @returns {L}
 */
export function withProjectIcons(loader) {
  return {
    ...loader,
    async load(context) {
      await loader.load(context);
      const { store, logger, config } = context;
      const root = fileURLToPath(config.root);
      try {
        const { shown, leftOut, problems } = await readProjectIcons({ root });
        for (const slug of leftOut) {
          const entry = store.get(slug);
          const { icon: _, ...data } = entry.data;
          store.set({ ...entry, data });
        }
        for (const p of problems) logger.warn(problemWarning(p));
        if (shown.length) logger.info(`icons of the organisation README: ${shown.join(', ')}`);
      } catch (e) {
        // Nothing of a failed read is left to be used, as when the engine's own fails.
        rmSync(join(root, SNAPSHOT_DIR), { recursive: true, force: true });
        throw e;
      }
    },
  };
}
