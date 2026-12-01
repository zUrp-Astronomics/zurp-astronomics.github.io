// Acme-Tools' interpretation of what the engine reads (`files.interpretation` of the data set's
// configuration; catalog/interpretation.mjs says the interface). A firmware image (`*.fw`) is
// published when its bytes open on FW; its notes, only beside a firmware published; an archive is
// linked as it is. A file of a manual that opens on `<!-- draft -->` is left out; an H1 in a file of
// a manual is a notice: Acme-Tools' manuals start their sections at ##.

/** The interpretation of one product: its problems, the names of the artifacts published. */
export function interpret(product, { bytes }) {
  const problems = [];
  const published = [];
  const files = product.artifacts?.files ?? [];
  const at = (f) => `${product.origin}, release "${product.artifacts.tag}" (${f.name})`;
  for (const f of files.filter((x) => x.kind === 'firmware')) {
    if (bytes(f.sha256).toString('utf8').startsWith('FW')) published.push(f.name);
    else problems.push({ kind: 'org-left-out', release: product.artifacts.tag, file: f.name, field: 'header', message: `${at(f)}: not a firmware image — not published` });
  }
  const firmware = published.length > 0;
  for (const f of files.filter((x) => x.kind === 'notes')) {
    if (firmware) published.push(f.name);
    else problems.push({ kind: 'org-left-out', release: product.artifacts.tag, file: f.name, field: null, message: `${at(f)}: notes without a firmware published — not published` });
  }
  for (const f of files.filter((x) => x.kind !== 'firmware' && x.kind !== 'notes')) published.push(f.name);
  for (const tab of product.manual?.tabs ?? []) {
    for (const f of tab.files) {
      if (/^\s*<!-- draft -->/.test(f.markdown)) problems.push({ kind: 'org-left-out', file: f.file, message: `${product.origin}, ${f.file}: a draft — not published` });
      const h1 = f.markdown.match(/^# (.+)$/m);
      if (h1) problems.push({ kind: 'org-notice', file: f.file, message: `${product.origin}, ${f.file}: a level-1 heading (# ${h1[1]}) — rendered as written` });
    }
  }
  return { problems, published };
}

/** What the README kit's guide may show of Acme-Tools' domain. */
export const readmeKitValues = { firmwareSuffix: '.fw' };
