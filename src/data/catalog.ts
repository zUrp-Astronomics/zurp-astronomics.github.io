// The site's full catalog: the products read from their repositories, in display order.
//
// A PRODUCT IS THE ENGINE'S SCHEMA. Its type is the type of an entry of the collection
// `repoProducts`, whose schema is the engine's schema of a product (src/content.config.ts,
// zurp-o-matic/catalog/schema.mjs): the engine's base (name, section, status, poster, slug, repo,
// release, software licence, artifacts of its release, files of its root, manual, and the path of the
// image of its README, which only the README kit shows: the site keeps the poster) and the
// organisation's own fields (`sheetFields` of zurp-o-matic.yml). No field is declared here: a field
// added to the configuration reaches the pages with no change here.
//
// WHAT THE SITE READS IN IT. The engine knows no format: the site's interpretation
// (src/lib/catalog-interpretation.mjs, the module zurp-o-matic.yml names) adds to each product what
// zUrp Astronomics makes of its artifacts and of its files — `install` (the ESP Web Tools manifest,
// the .hex / .img.xz links, the web bench: src/lib/install.mjs), `fab` (the fabrication files of its
// boards: src/lib/fab.mjs) and `hardwareLicense` (src/lib/license-stamp.mjs) — the same function the
// engine called while reading, on the same product, the bytes read beside the snapshot.
//
// Every page and endpoint of src/pages/ that lists products reads `getCatalog()`. The scripts that run
// after the build assemble the same catalog from the same snapshot
// (zurp-o-matic/catalog/built.mjs), with the same function
// (zurp-o-matic/catalog/assemble.mjs) and the same order inside a section: the one the organisation's
// interpretation declares (`compareInSection`, zurp-o-matic/catalog/interpretation.mjs, loaded as the
// scripts load it), else the engine's default (the latest release first, then by name); the sections
// in their fixed order, then those out of the vocabulary, by name (catalogSections). The products are ordered before the site's interpretation reads them: the
// order compares what the scripts compare. The catalog report (what was found, skipped, ignored) is
// written once, at the end of the build (astro.config.mjs, zurp-o-matic/catalog/report.mjs).
import { getCollection, type CollectionEntry } from 'astro:content';
import { readFileSync } from 'node:fs';
import { assembleCatalog } from '../../zurp-o-matic/catalog/assemble.mjs';
import { loadInterpretation } from '../../zurp-o-matic/catalog/interpretation.mjs';
import { artifactFile } from '../../zurp-o-matic/catalog/loader.mjs';
import { readConfig } from '../../zurp-o-matic/config.mjs';
import { catalogContent } from '../lib/content.mjs';
import { withInterpretation, type interpret } from '../lib/catalog-interpretation.mjs';

/**
 * A product of the catalog, as the pages read it: an entry of the collection, its poster an image
 * import, and what the site's interpretation reads in it.
 */
export type CatalogProduct = CollectionEntry<'repoProducts'>['data'] & ReturnType<typeof interpret>['fields'];

/** The bytes of a downloaded artifact, beside the snapshot (the build's working directory is the site's root). */
const artifactBytes = (sha256: string) => readFileSync(artifactFile(process.cwd(), sha256));

let catalog: Promise<CatalogProduct[]> | undefined;

export function getCatalog(): Promise<CatalogProduct[]> {
  catalog ??= (async () => {
    const { sections } = catalogContent();
    // The configuration of the site's root: the working directory, as in src/content.config.ts.
    const interpretation = await loadInterpretation(readConfig(process.cwd()));
    const products = (await getCollection('repoProducts')).map((entry) => entry.data);
    return assembleCatalog({ products, sections, order: interpretation?.compareInSection }).map((product) => withInterpretation(product, artifactBytes));
  })();
  return catalog;
}
