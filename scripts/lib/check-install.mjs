// What a product's page and its install folders must be in dist/ after the build is the guard of the
// engine's install tool (zurp-o-matic/install/check-dist.mjs): the #install block, the ESP Web Tools
// button and its script, the bench's button, link and frame, the download links, the firmware/ and
// bench/ folders, no stray bench. The site writes none of its rules, and gives it no text: the words
// of the block are the site's (content/site.yml `product.install`), and the guard compares none.
// textOf and attributesOf, the guard's readers of a page, serve scripts/lib/check-manual.mjs too.

export * from '../../zurp-o-matic/install/check-dist.mjs';
