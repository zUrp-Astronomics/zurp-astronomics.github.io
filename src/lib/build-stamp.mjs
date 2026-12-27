// The build stamp of the footer: what the engine says of the build (zurp-o-matic/build-stamp.mjs,
// `buildStamp()` — its name, its page, the day of the build, the commit built), worded by the site.
// The engine gives the data, the site the words, the place and the look (the human's rule of
// 2026-12-07); src/components/v2/Footer.astro renders what `stampView` gives.
//
// One line, in each language of the site's texts (content/site.yml `footer.stamp`, its English in
// content/en.yml): the engine's name, then the day of the build followed by the short commit
// (`dateRev`). Without a commit (`rev: null`), the day alone (`date`) — no commit and no word
// introducing one: a stamp never shows a commit it could not read.

import { buildStamp } from '../../zurp-o-matic/build-stamp.mjs';
import { fill } from './content.mjs';
import { SITE_TEXT_LANGS, oneIfSame } from './languages.mjs';

export { buildStamp };

/**
 * What the footer shows of a build stamp: `href` the engine's page, `title` the commit in full (or
 * null), `engine` the engine's name, and `date`, what follows it, in each of SITE_TEXT_LANGS (a table
 * of languages, or one text when all say the same, oneIfSame).
 * @param {{ engine: string, page: string, date: string, commit: string | null, rev: string | null }} stamp
 *   buildStamp()
 * @param {Record<string, { site: { footer: { stamp: { date: string, dateRev: string } } } }>} texts
 *   siteTexts()
 */
export function stampView(stamp, texts) {
  const said = ({ date, dateRev }) => (stamp.rev ? fill(dateRev, { date: stamp.date, rev: stamp.rev }) : fill(date, { date: stamp.date }));
  return {
    href: stamp.page,
    title: stamp.commit ?? null,
    engine: stamp.engine,
    date: oneIfSame(Object.fromEntries(SITE_TEXT_LANGS.map((lang) => [lang, said(texts[lang].site.footer.stamp)]))),
  };
}
