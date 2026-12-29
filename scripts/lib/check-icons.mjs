// The icons of the site: each one a page declares is a file of dist/, and /favicon.ico is there, which
// no page declares because browsers and tools request it on their own (src/layouts/V2Layout.astro).
//
// Pure checks, called by scripts/check-dist.mjs on every page of dist/ and tested by
// test/icons.test.mjs. No list of icons is kept here: what the pages declare is what is checked.
//
// Two things are not asked for:
//   - an icon written in the page itself (a `data:` address): the 404 page declares an empty one, on
//     purpose, so that nothing is requested (public/404.html);
//   - the icons of the benches (*_bench.html): the product repositories' pages, served as they are. A
//     member's page must not stop the site's deployment.

import { existsSync, statSync } from 'node:fs';
import { join } from 'node:path';

import { attributesOf } from './check-install.mjs';

/** The file requested without being declared, at the root of the site. */
export const FAVICON = 'favicon.ico';
/** The words of a `rel` that make its <link> an icon. */
const ICON_REL = /^(icon|apple-touch-icon(-precomposed)?|mask-icon)$/i;

/** Whether `rel`, a file of dist/, is a page whose icons are the site's. */
export const readsIcons = (rel) => /\.html$/i.test(rel) && !/_bench\.html$/i.test(rel);

/** The address of each icon the <head> of `html` declares ('' for one without an address). */
export function iconsOf(html) {
  const head = html.split(/<\/head\s*>/i)[0].replace(/<!--[\s\S]*?-->/g, '');
  return [...head.matchAll(/<link\b([^>]*)>/gi)]
    .map(([, attrs]) => attributesOf(attrs))
    .filter(({ rel = '' }) => rel.split(/\s+/).some((word) => ICON_REL.test(word)))
    .map(({ href = '' }) => href.trim());
}

/**
 * What is wrong with the icons of `pages`, the pages of `distDir`.
 * @param {{ rel: string, html: string }[]} pages
 * @param {{ distDir: string, site: string }} dist `site`: the site's URL (zurp-o-matic.yml)
 * @returns {{ declared: number, problems: string[] }} `declared`: the icons declared, `data:` left out
 */
export function iconProblems(pages, { distDir, site }) {
  const { origin } = new URL(site);
  const isFile = (path) => existsSync(join(distDir, path)) && statSync(join(distDir, path)).isFile();
  const served = (href, rel) => {
    if (href === '') return false;
    const at = new URL(href, `${origin}/${rel}`);
    return at.origin === origin && isFile(decodeURIComponent(at.pathname));
  };
  const problems = [];
  let declared = 0;
  for (const { rel, html } of pages) {
    for (const href of iconsOf(html)) {
      if (/^data:/i.test(href)) continue;
      declared++;
      if (!served(href, rel)) problems.push(`dist/${rel}: its icon ${href || '(no address)'} is not a file of dist/`);
    }
  }
  if (!isFile(FAVICON)) problems.push(`missing file: dist/${FAVICON}, which browsers request on their own`);
  return { declared, problems };
}
