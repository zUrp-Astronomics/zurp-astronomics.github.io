// What a product's page and its install folders must be in dist/ after the build is the guard of the
// engine's install tool (zurp-o-matic/install/check-dist.mjs): the #install block, the ESP Web Tools
// button and its script, the bench's button, link and frame, the download links, the firmware/ and
// bench/ folders, no stray bench. The site gives it its texts (content/site.yml `product.install`,
// installTexts below) and writes none of its rules. textOf and attributesOf, the guard's readers of
// a page, serve scripts/lib/check-manual.mjs too.

import { fill } from '../../src/lib/content.mjs';

export * from '../../zurp-o-matic/install/check-dist.mjs';

/**
 * The texts the guard expects in the #install block (installBlockProblems), from the site's
 * `product.install` of content/site.yml.
 * @param {{ title: string, version: string, download: string, bench: { button: string, tab: string } }} texts
 */
export const installTexts = (texts) => ({
  title: texts.title,
  version: (tag) => fill(texts.version, { tag }),
  download: (file) => fill(texts.download, { file }),
  benchButton: texts.bench.button,
  benchTab: texts.bench.tab,
});
