import { defineConfig } from 'astro/config';
import { execSync } from 'node:child_process';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readConfig } from './zurp-o-matic/config.mjs';

// The organisation's configuration of its engine (zurp-o-matic.yml, beside this file).
const zurpConfig = readConfig(fileURLToPath(new URL('.', import.meta.url)));

const commitHash = (
  process.env.GITHUB_SHA ||
  execSync('git rev-parse HEAD').toString().trim()
).slice(0, 7);
const buildDate = new Date().toISOString().slice(0, 16).replace('T', ' ') + 'Z';

// The catalog report (ticket #72, zurp-o-matic/catalog/report.mjs): at the end of every build, the catalog
// that was built — each product with its origin and « Source » link, each problem of the catalog with
// its reason, the comparison with the snapshot the last deployment published — in the build log, on
// GitHub Actions in the job summary, and in .zurp-catalog/report.md, which a deployment publishes.
const catalogReport = {
  name: 'zurp-catalog-report',
  hooks: {
    'astro:build:done': async () => {
      const { loadBuiltCatalog } = await import('./zurp-o-matic/catalog/built.mjs');
      const { catalogReport: report, publishCatalogReport, REPORT_FILE } = await import('./zurp-o-matic/catalog/report.mjs');
      const file = join(zurpConfig.root, REPORT_FILE);
      publishCatalogReport(report(await loadBuiltCatalog({ root: zurpConfig.root, config: zurpConfig }), zurpConfig), { file });
    },
  },
};

export default defineConfig({
  // The site's URL is the organisation's configuration (zurp-o-matic.yml), the engine's too.
  site: zurpConfig.site,
  integrations: [catalogReport],
  // Astro 7 defaults to 'jsx': JSX whitespace rules, which drop the whitespace around elements at a
  // line break — in running text too: a sentence whose link starts a new line read "…firmware
  // underGPL-3.0" (measured in ticket #43 on the licence sentence of the product pages, removed in
  // ticket #66). `true` is the lossless compression Astro 4 applied by default: the pages render as
  // they did, templates untouched.
  compressHTML: true,
  // Astro's and Vite's caches stay out of node_modules: in CI, node_modules is a link to an
  // immutable dependencies entry, which a build must not write into (scripts/ci/README.md, § 4.9).
  cacheDir: './.cache/astro/',
  vite: {
    cacheDir: './.cache/vite/',
    define: {
      'import.meta.env.PUBLIC_COMMIT_HASH': JSON.stringify(commitHash),
      'import.meta.env.PUBLIC_BUILD_DATE': JSON.stringify(buildDate),
    },
  },
});
