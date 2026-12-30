// The organisation's interpretation of what the engine reads: a module of its site, named by its
// configuration (`files.interpretation` of zurp-o-matic.yml, ../config.mjs), the one module of the
// site the engine imports. The engine delivers data, the organisation says what they mean (G4): the
// formats of its release artifacts, the files of its members' roots — for an install, by calling the
// engine's install tool (../install/install.mjs, readInstall), which knows those formats. Without that key, there is no
// interpretation: the engine delivers what it reads, every artifact counts as published, and the
// organisation reports nothing of its own.
//
// THE MODULE exports
//   interpret(product, { bytes })  called by the engine for every product it read (read.mjs), during
//       the read of the catalog, before anything is written — so that its problems are in the
//       catalog's one list (problems.mjs) when the strict mode (its org-left-out; an org-notice is
//       only reported) and the comparison read it. `product`
//       is the product as the snapshot keeps it (its sheet's fields and what the engine deduced:
//       `artifacts`, `repoFiles`…); `bytes(sha256)` gives the bytes of a downloaded artifact. It
//       returns an object holding
//         problems   a list of { kind, release?, file?, field?, message }: `kind` one of the kinds
//                    of problem the engine gives an organisation (ORGANISATION_KINDS of
//                    problems.mjs — the severity is the engine's table's, never the organisation's:
//                    it cannot leave a product out; a `severity` the module writes is ignored), the
//                    place and the message its own; the engine adds the repository;
//         published  optional, the names of the artifacts the organisation publishes (each a file
//                    of `product.artifacts`): the others are marked `published: false`; left out,
//                    every artifact is published;
//       and whatever else the site wants of it: the engine reads nothing more. The site calls the
//       same function on the same product when it renders (from the snapshot, `bytes` from the
//       files beside it): the function is pure, the two sides see the same thing;
//   readmeKitValues  optional, an object of values the README kit's guide shows (readme-kit.mjs),
//       beside the engine's own: values of the organisation's domain the engine does not know;
//   compareInSection(a, b)  optional, the organisation's order of the products inside a section, a
//       comparator as Array.prototype.sort takes it (negative: `a` first). Left out, the engine's
//       default stands (assemble.mjs: the latest release first, then those without a release, by
//       name). It replaces the order inside a section only: the sections keep the configuration's
//       order (`vocabulary.sections`). `a` and `b` are two products of the same section as the
//       snapshot keeps them — the engine's base (name, slug, section, status, release { tag,
//       publishedAt }, licence, artifacts, repoFiles, manual…) and the organisation's own fields
//       (`sheetFields`) —, never with what `interpret` adds; it must not read `poster` (on the site,
//       an image import: reading it would copy the original into dist/). Both sides call it on the
//       same products — the scripts after the build (built.mjs, the README kit) and the site
//       (src/data/catalog.ts) — through assembleCatalog: they see the same order.
// A module that does not hold to this is the organisation's error: the build fails, naming it.

import { existsSync } from 'node:fs';
import { relative } from 'node:path';
import { pathToFileURL } from 'node:url';
import { ORGANISATION_KINDS, problem } from './problems.mjs';

const isMapping = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const textOrNull = (v) => v === undefined || v === null || (typeof v === 'string' && v !== '');

/**
 * The organisation's interpretation (`files.interpretation`), imported; null without one.
 * @param {{ root: string, files: { interpretation: string | null } }} config
 * @returns {Promise<null | { file: string, interpret: (product: any, io: { bytes: (sha256: string) => Buffer }) => any, readmeKitValues: Record<string, unknown>, compareInSection: ((a: any, b: any) => number) | null }>}
 */
export async function loadInterpretation(config) {
  if (!config.files.interpretation) return null;
  const file = relative(config.root, config.files.interpretation).split('\\').join('/');
  if (!existsSync(config.files.interpretation)) throw new Error(`zurp-o-matic: \`files.interpretation\`: ${file} does not exist`);
  // Node loads this module, whose path only the configuration knows: Vite, which reads the import() of a
  // site's build, is told to leave this one as it is, and not to warn of it.
  const mod = await import(/* @vite-ignore */ pathToFileURL(config.files.interpretation).href);
  if (typeof mod.interpret !== 'function') throw new Error(`zurp-o-matic: \`files.interpretation\`: ${file} exports no function \`interpret\``);
  const values = mod.readmeKitValues ?? {};
  if (!isMapping(values)) throw new Error(`zurp-o-matic: \`files.interpretation\`: ${file} exports a \`readmeKitValues\` that is not an object`);
  const order = mod.compareInSection ?? null;
  if (order !== null && typeof order !== 'function') throw new Error(`zurp-o-matic: \`files.interpretation\`: ${file} exports a \`compareInSection\` that is not a function`);
  return { file, interpret: mod.interpret, readmeKitValues: values, compareInSection: order };
}

/**
 * The interpretation of one product, read: its problems (problems.mjs, of the repository `repo`)
 * and the names of its artifacts it publishes. Throws, naming the module and the product, when what
 * it returns does not hold to the interface above.
 * @param {NonNullable<Awaited<ReturnType<typeof loadInterpretation>>>} interpretation
 * @param {{ slug: string, artifacts: null | { files: Array<{ name: string }> } }} product
 * @param {{ repo: string, bytes: (sha256: string) => Buffer }} io
 */
export function interpretProduct(interpretation, product, { repo, bytes }) {
  const fail = (why) => {
    throw new Error(`zurp-o-matic: ${interpretation.file}: interpret() of ${product.slug} ${why}`);
  };
  const result = interpretation.interpret(product, { bytes });
  if (!isMapping(result)) fail('returns no object');
  if (!Array.isArray(result.problems)) fail('returns no list of `problems`');
  const problems = result.problems.map((p, i) => {
    if (!isMapping(p)) fail(`returns a problem #${i + 1} that is not an object`);
    if (!ORGANISATION_KINDS.includes(p.kind)) fail(`returns a problem #${i + 1} of kind ${JSON.stringify(p.kind ?? null)}, not one of ${ORGANISATION_KINDS.join(', ')}`);
    if (typeof p.message !== 'string' || p.message === '') fail(`returns a problem #${i + 1} without its message`);
    if (![p.release, p.file, p.field].every(textOrNull)) fail(`returns a problem #${i + 1} whose \`release\`, \`file\` or \`field\` is not a text or null`);
    return problem(p.kind, { repo, release: p.release ?? null, file: p.file ?? null, field: p.field ?? null, message: p.message });
  });
  const names = (product.artifacts?.files ?? []).map((f) => f.name);
  let published = null;
  if (result.published !== undefined) {
    if (!Array.isArray(result.published)) fail('returns a `published` that is not a list of names');
    for (const name of result.published) if (!names.includes(name)) fail(`publishes ${JSON.stringify(name)}, not an artifact of the product`);
    published = new Set(result.published);
  }
  return { problems, published };
}
