// Content collections: `repoProducts`, the products read from the organisation's repositories
// (their sheet, poster, releases, licences, install and manual).
//
// The loader (zurp-o-matic/catalog/loader.mjs) reads the source named by ZURP_CATALOG (simulator |
// github, no default) and validates every sheet with messages naming the repository and the field
// (zurp-o-matic/catalog/read.mjs). The schema of the collection is the engine's schema of a product
// (zurp-o-matic/catalog/schema.mjs): its base and the organisation's own fields (`sheetFields` of
// zurp-o-matic.yml), each of them possibly absent; its `section` and `status` any text, a value out
// of that configuration's vocabulary published as written (a notice of the build). The tabs of the
// manual are none of the schema's: it takes a file of the manual under any name, and the site shows
// those of its vocabulary (src/lib/manual.mjs). No field of a product is declared here: the sheet
// is validated by that same schema and a snapshot read back is checked against it, so no field of a
// product is dropped here in silence. The poster becomes an image import with image().
// Once the engine has read the catalog, the site reads the image each sheet names for the organisation
// README (`icon`, withProjectIcons of src/lib/project-icon.mjs): the engine reads no image of a field
// of the organisation, and the build is the one step of the deployment that has GitHub's token.
// The site never reads this collection directly: it reads the full catalog (src/data/catalog.ts),
// this collection in display order.
import { defineCollection } from 'astro:content';
import { repoProductsLoader } from '../zurp-o-matic/catalog/loader.mjs';
import { collectionSchema } from '../zurp-o-matic/catalog/schema.mjs';
import { readConfig } from '../zurp-o-matic/config.mjs';
import { withProjectIcons } from './lib/project-icon.mjs';

// The configuration of the site's root: the working directory, as for content/ (src/lib/content.mjs).
const zurpConfig = readConfig(process.cwd());

const repoProducts = defineCollection({
  loader: withProjectIcons(repoProductsLoader()),
  schema: ({ image }) => collectionSchema(zurpConfig, image()),
});

export const collections = { repoProducts };
