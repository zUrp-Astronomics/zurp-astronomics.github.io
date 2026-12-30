// What a link written in a file of a member's manual designates, and the anchor GitHub gives each
// heading of such a file. For the site, which renders the manual: the engine answers with data, never
// with a tag nor a text for a reader. The site finds the links as it renders, asks what each one is,
// and decides where it leads on its pages.
//
//   manualLink(product, 'docs/manual/setup.fr.md', 'usage.fr.md#étape-2')
//   manualHeadings(file.markdown)
//
// Both answer from the catalog already read (manual.mjs, the `manual` of a product): no request, no
// file read. No other module of the engine calls this one: the check of a member (member-check/) is
// bundled without its packages.
//
// THE HEADINGS. They are read with markdown-it, which this module alone may import, and only to
// parse: a reader written by hand would differ from the sites' on a title underlined by `---`, in a
// quote or in a list. Two readings:
//   - which lines are headings: without interpreting the raw HTML (`html: false`), as a site that
//     shows it as text does. The n-th heading of the list is then the n-th heading of its page;
//   - the text of a title: its raw HTML recognised, and left out, as on GitHub. An image leaves
//     nothing either, nor does its alternative text.
// The anchor is github-slugger's: lower case, no punctuation, `-` for each space, then `-1`, `-2`… for
// the titles of the file that say the same. A title of punctuation alone leaves an empty anchor, which
// is none: null. A second one in the file has `-1`, as github-slugger counts.
//
// THE LINKS. A link is read as GitHub reads it: relative to the folder of its file, `/` being the root
// of the repository. It may be given as the Markdown writes it or as markdown-it does
// (percent-encoded): the answer is the same as a rule, not always. No link throws.
//   - A malformed escape leaves the whole path, or the whole section, that holds it as given, `%`
//     included: the answer may then depend on the spelling. `#é%E0%A4` asks for the section
//     `é%E0%A4`; encoded, `#%C3%A9%E0%A4`, for `%C3%A9%E0%A4`.
//   - An absolute address is given back unchanged, in the spelling it came in.
//   - Without a path — empty, `#`, `?…`, `#section` — it designates the file it is written in.
//   - Only a file of the manual can be said absent: the folder of the manual is the one the engine
//     lists. Of any other path of the repository, nothing says whether it exists.
//   - The section a link asks for is given even when the file has none of that name: it may be an
//     anchor of the site's page, which the engine does not know. Case counts.
//   - The address on GitHub is that of the default branch (`HEAD`). `/blob/` serves a folder too:
//     GitHub redirects it.

import { posix } from 'node:path';
import GithubSlugger from 'github-slugger';
import MarkdownIt from 'markdown-it';
import { encodeRef, isAbsoluteRef, manualFileOf, resolveInRepo, splitRef } from './manual.mjs';

/** Finds the headings, as a site that does not interpret raw HTML. */
const pageReader = new MarkdownIt({ html: false });
/** Reads the text of a title, as GitHub: its raw HTML is HTML. */
const titleReader = new MarkdownIt({ html: true });

/** The text of a title of a Markdown text, `env` holding the link definitions of that text. */
function titleText(title, env) {
  const [{ children }] = titleReader.parseInline(title, env);
  return children.map((t) => (t.type === 'text' || t.type === 'code_inline' ? t.content : t.type.endsWith('break') ? '\n' : '')).join('');
}

/**
 * The headings of a file of a manual, in the order of the text: the level of each (1 to 6) and its
 * anchor on GitHub, null when its title leaves none.
 * @param {string} markdown the file's text, as the engine delivers it (`files[].markdown`)
 * @returns {Array<{ level: number, anchor: string | null }>}
 */
export function manualHeadings(markdown) {
  const env = {};
  const tokens = pageReader.parse(markdown, env);
  const slugger = new GithubSlugger();
  return tokens.flatMap((t, i) =>
    t.type === 'heading_open' ? [{ level: Number(t.tag.slice(1)), anchor: slugger.slug(titleText(tokens[i + 1].content, env)) || null }] : [],
  );
}

/** The section a suffix `?…#…` names, percent-decoded (as written when an escape is malformed); null without one. */
function sectionOf(suffix) {
  const at = suffix.indexOf('#');
  const raw = at < 0 ? '' : suffix.slice(at + 1);
  try {
    return decodeURIComponent(raw) || null;
  } catch {
    return raw;
  }
}

/** The address on GitHub of `path` (from the root of the repository, '' the root itself), followed by `suffix`. */
function addressOf(repo, path, suffix) {
  const root = repo.replace(/\/+$/, '');
  return `${root}${path && `/blob/HEAD/${path.toWellFormed().split('/').map(encodeURIComponent).join('/')}`}${suffix}`;
}

/**
 * What the link `href`, written in the file `from` of the manual of `product`, designates. `kind`
 * tells the answers apart:
 *   - `manual`: a file of the manual the engine delivered — its `name`, its `lang`, its `path` in the
 *     repository, the `section` asked for, decoded (null without one), `sectionFound`, whether that
 *     file has it (null without a section), and `url`, the address of the link on GitHub;
 *   - `manual-absent`: a name of a file of the manual (`<name>.<lang>.md`, right in its folder) the
 *     engine did not deliver — the same, without `sectionFound`;
 *   - `repository`: any other file or folder of the repository — its `path` (`''`, the root) and its
 *     `url`, with the query and the fragment of the link. Whether it exists is not known;
 *   - `outside`: a path that climbs out of the repository — nothing else;
 *   - `absolute`: an address with a scheme (`https:`, `mailto:`) or a `//host` — `url`, unchanged.
 * @param {{ repo: string, manual: null | { tabs: Array<{ id: string, files: Array<{ lang: string, file: string, markdown: string }> }> } }} product
 *   a product of the catalog
 * @param {string} from the path of the file the link is written in (its `file`, one of the manual's);
 *   throws when the engine delivered no such file: a fault of the caller, not of the manual
 * @param {string} href the link, as written or as markdown-it encodes it
 * @returns {{ kind: 'manual', name: string, lang: string, path: string, section: string | null, sectionFound: boolean | null, url: string }
 *   | { kind: 'manual-absent', name: string, lang: string, path: string, section: string | null, url: string }
 *   | { kind: 'repository', path: string, url: string }
 *   | { kind: 'outside' }
 *   | { kind: 'absolute', url: string }}
 */
export function manualLink(product, from, href) {
  const files = (product.manual?.tabs ?? []).flatMap((t) => t.files);
  if (!files.some((f) => f.file === from)) throw new Error(`manual link: ${from} is no file of the manual of ${product.repo} the engine delivered`);
  if (isAbsoluteRef(href)) return { kind: 'absolute', url: href };

  const { path: ref, suffix } = splitRef(href);
  const manualDir = posix.dirname(from);
  const target = ref ? resolveInRepo(ref, manualDir) : from;
  if (target === null) return { kind: 'outside' };
  // The root written with a trailing slash (`../../`, `/./`) resolves to `.`: the root is ''.
  const path = target === '.' ? '' : target;

  const named = posix.dirname(path) === manualDir ? manualFileOf(posix.basename(path)) : null;
  if (!named) return { kind: 'repository', path, url: addressOf(product.repo, path, encodeRef(suffix)) };

  const section = sectionOf(suffix);
  const query = encodeRef(suffix.split('#')[0]);
  const link = { ...named, path, section, url: addressOf(product.repo, path, `${query}${section === null ? '' : `#${encodeURI(section.toWellFormed())}`}`) };
  const file = files.find((f) => f.file === path);
  if (!file) return { kind: 'manual-absent', ...link };
  return { kind: 'manual', ...link, sectionFound: section === null ? null : manualHeadings(file.markdown).some((h) => h.anchor === section) };
}
