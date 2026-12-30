# Setting up zurp-o-matic in a GitHub organisation

**Date**: 2026-12-01
**Last revision**: 2026-12-30
**Status**: active — the setup of the engine, from an empty GitHub organisation to a site online
**Referenced by**: `zurp-o-matic/setup/deploy.yml`, `zurp-o-matic/config.mjs`, `zurp-o-matic/seedfault.mjs`, `zurp-o-matic/install/install.mjs`, `zurp-o-matic/lang/page.mjs`, the `README.md` of the engine's repository, its English manual (`9_Assets/manual/`), `zurp-o-matic/CHANGELOG.md`, `zurp-o-matic/setup/README.fr.md` (its French version)

**English** · [Français](README.fr.md)

This guide sets up the site of a GitHub organisation, from an empty organisation to a site online.

| Item | Value |
|---|---|
| Reader | Whoever installs or configures the site of an organisation |
| Rules for a member repository | Guide generated for the members (§ 9) |
| Organisation of the examples | `Acme-Tools`, fictive, site `https://acme-tools.github.io`. Replace both with your own |
| Hosting | The organisation's choice. The reference workflow uses GitHub Pages |
| Tokens | The organisation's choice: personal access token or GitHub App (§ 7.5). The reference workflow reads two secrets |

## Contents

1. [What you end up with](#1-what-you-end-up-with)
2. [The site's repository and the engine](#2-the-sites-repository-and-the-engine)
3. [The configuration of the organisation](#3-the-configuration-of-the-organisation)
4. [Wiring the engine into the Astro site](#4-wiring-the-engine-into-the-astro-site)
5. [The offline build, the publication gate, the strict mode](#5-the-offline-build-the-publication-gate-the-strict-mode)
6. [The deployment workflow](#6-the-deployment-workflow)
7. [GitHub: Pages, the `.github` repository, the two tokens](#7-github-pages-the-github-repository-the-two-tokens)
8. [The first deployment, and how to check it](#8-the-first-deployment-and-how-to-check-it)
9. [The members](#9-the-members)
10. [Updating the engine](#10-updating-the-engine)
11. [Reference: every key of the configuration](#11-reference-every-key-of-the-configuration)

## 1. What you end up with

### Repositories

| Repository | Contents |
|---|---|
| Site, `Acme-Tools/acme-tools.github.io` | Astro site, folder of the engine `zurp-o-matic/`, configuration `zurp-o-matic.yml`, workflow `.github/workflows/deploy.yml` (reference: [`deploy.yml`](deploy.yml)) |
| Organisation README, `Acme-Tools/.github`, public | Files written by each deployment, listed below. GitHub shows `profile/README.md` on the page of the organisation |
| Members: each public repository that holds a sheet | Sheet, assets, signal workflow, workflow or step of CI that checks the repository as the build will read it |

A deployment writes in no repository but `Acme-Tools/.github`.

### Files written in `Acme-Tools/.github`

| Path | Contents |
|---|---|
| `profile/README.md` | Organisation README |
| `readme-kit/README.md` | Guide of the members |
| `readme-kit/repos/` | Header of each member's README |
| `readme-kit/footer.md` | Footer of the members' READMEs |
| `readme-kit/zurp-site.yml` | Signal workflow. Not written when the site's repository is unknown (`siteRepo`, § 11) |
| `readme-kit/zurp-check.yml` | Workflow of the check of a member |
| `readme-kit/member-check.yml` | Step of CI of the check of a member, for a member that already has a CI |
| `readme-kit/check/` | Check of a member, and the configuration it reads |
| `readme-kit/hardware/product.yml.example` | Example of a sheet, for a new member. Folder and name: `members` of the configuration |
| `readme-kit/member-readme.md` | Skeleton of a README, for a new member |
| `zurp-o-matic/snapshot.json` | Catalog published by this deployment. The next build compares itself with it |
| `zurp-o-matic/report.md` | Report of the build |

### Update of the site

1. A member changes: a release, or a push to `main` of a file its signal workflow watches (assets, `repoFiles`, licence, README, signal workflow, `.gitea/workflows/ci.yml`).
2. Its signal workflow sends the event `zurp-catalog` to the site's repository, with the organisation secret `ZURP_SITE_DISPATCH`.
3. The site's deployment reads each public repository of the organisation, builds the site and deploys it.
4. The deployment pushes the kit, the snapshot and the report to `Acme-Tools/.github`, with the secret `README_SYNC_TOKEN`.

A daily rebuild catches up a lost signal. A push that changes only another workflow of the member, that
of the check included, sends no signal: the next deployment reads it.

## 2. The site's repository and the engine

### Hosting

| Site | Setting |
|---|---|
| Repository `<org>.github.io`, served at `https://<org>.github.io` | None: the engine deduces the site's repository |
| GitHub Pages, at another address | Declare `siteRepo` (§ 11) |
| Another host | Declare `siteRepo` (§ 11) and replace the job `deploy` of the workflow |

### Taking the engine

Take the engine in its latest release, never in the branch `main`, which may be between two versions.
The release carries two files: `zurp-o-matic-<tag>.zip`, the folder `zurp-o-matic/`, and its checksum
`zurp-o-matic-<tag>.zip.sha256`.

1. Go to the root of the site.
2. Replace `<owner>/<repository>` with the repository of the engine, then run these commands. They read the tag of the latest release, download both files, check the checksum, and unpack the folder at the root of the site, in place of the one there:

   ```sh
   REPO='<owner>/<repository>'   # the repository of the engine
   SITE=$PWD                     # the root of the site
   TAG=$(curl -fsSL -o /dev/null -w '%{url_effective}' "https://github.com/$REPO/releases/latest")
   TAG=${TAG##*/}
   (cd "$(mktemp -d)" &&
     curl -fsSLO "https://github.com/$REPO/releases/download/$TAG/zurp-o-matic-$TAG.zip" &&
     curl -fsSLO "https://github.com/$REPO/releases/download/$TAG/zurp-o-matic-$TAG.zip.sha256" &&
     sha256sum -c "zurp-o-matic-$TAG.zip.sha256" &&
     rm -rf "$SITE/zurp-o-matic" &&
     unzip -q "zurp-o-matic-$TAG.zip" -d "$SITE")
   ```

3. If the download fails with the error 404, the release has no file attached. Extract the folder of its tag, in the same shell:

   ```sh
   (cd "$(mktemp -d)" &&
     git clone -q --bare --depth 1 --branch "$TAG" "https://github.com/$REPO.git" engine.git &&
     git -C engine.git -c core.autocrlf=false archive -o ../engine.tar "$TAG" zurp-o-matic &&
     rm -rf "$SITE/zurp-o-matic" &&
     tar -xf engine.tar -C "$SITE")
   ```

| Case | Result |
|---|---|
| Repository of the engine | The one where you read this guide on GitHub. From a site already installed: the page `buildStamp().page` leads to it (§ 4) |
| Latest release | The address `releases/latest` leads to it ([Linking to releases](https://docs.github.com/en/repositories/releasing-projects-on-github/linking-to-releases#linking-to-the-latest-release)) |
| Download that fails, or checksum that differs | The commands stop. The folder in place is not touched |
| Folder extracted from the tag | No checksum of a zip. `node zurp-o-matic/integrity.mjs` checks each file against the manifest of the folder |
| System without `sha256sum`, such as macOS | Replace `sha256sum -c` with `shasum -a 256 -c` |

### Installing the engine

1. Put the whole folder `zurp-o-matic/` of the latest release, hidden files included, at the root of the site, beside `package.json`: « Taking the engine », above.
2. Declare the npm dependencies below in `dependencies` of the site's `package.json`.
3. Add to `package.json` a script `build` that builds the site (`astro build`). The deployment runs `npm run build`.
4. Run `npm install`, then commit `package.json` and `package-lock.json`. The warning on the install script of `esbuild` asks for no action (below).
5. Create `.node-version` at the root of the site, and commit it.
6. Add `dist/`, `.astro/`, `node_modules` and `.zurp-catalog/` to the site's `.gitignore`.
7. Check the folder: `node zurp-o-matic/integrity.mjs`.

Do not edit the folder: the deployment stops on any difference from its manifest,
`zurp-o-matic/SHA256SUMS`. The values of the organisation are in `zurp-o-matic.yml` and in the files
of the site it names. To update the engine: § 10.

The build writes in `.zurp-catalog/` the snapshot `remote.json`, the posters, the report `report.md`
and the README kit `readme-kit/`.

### npm dependencies

The engine runs on Node 24 or later. It has no `package.json` of its own. It imports `node:` modules,
the module named by `files.interpretation`, and these packages:

| Package | Version used to develop the engine | Use |
|---|---|---|
| `astro` | `^7.3.5` | Content collection and its schema (`astro/zod`) |
| `esbuild` | `0.28.2` | Bundles the check of a member into one file. Without it, the README kit stops and nothing is published. Pin it exactly: the published check changes with its version |
| `github-slugger` | `^2.0.0` | Anchors GitHub gives the headings of the manuals (§ 4.4) |
| `js-yaml` | `^4.3.2` | Configuration, sheets, texts of the kit |
| `markdown-it` | `^14.3.2` | Reads the headings of the manuals (§ 4.4) |
| `mustache` | `4.2.0` | Templates of the README kit. Pin this exact version: the check of the templates depends on its internals |
| `sharp` | `^0.35.5` | Posters, images of the manuals, text in an image (§ 4.3) |
| `esp-web-tools` | `10.4.0` | Install tool (§ 4.1). Pin this exact version: the manifests of the members are validated against it, and the engine's suite fails without it |

With npm 11.19.1, the version Node 24.22.3 ships, `npm install` and `npm ci` write
`1 package has install scripts not yet covered by allowScripts: esbuild@0.28.2 (postinstall: node install.js)`,
and succeed. No action is needed: `esbuild` works, and writes the same check of a member, whether its script runs or not.

### The version of Node, `.node-version`

One line, the exact version the site is built and tested with:

```
24.22.3
```

| Content of the file | Result |
|---|---|
| Three numbers | The deployment installs this version (§ 6, step « Setup Node ») |
| `24` alone | The deployment installs the latest Node 24, which may differ from the version tested |
| Version below 24 | Not supported by the engine |
| File absent | The deployment fails before the build |

To change Node, change this file: the workflow contains no version.

## 3. The configuration of the organisation

1. Write `zurp-o-matic.yml` at the root of the site, from the example below.
2. Replace the values of the example. Each key is described in § 11.
3. Check the file: `node zurp-o-matic/config.mjs org`.

The engine refuses a file with a key unknown, missing or ill-formed, and names each one.

```yaml
org: Acme-Tools
site: https://acme-tools.github.io
reservedSlugs: []
orgReadmeRepo: .github
strict: false

members:
  assets: hardware          # the folder of a member repository the engine reads
  sheet: product.yml        # the sheet, in that folder: a repository without it is not a member
  manual: manual            # the manual, in that folder

vocabulary:
  sections: [tools, lamps, homologation, future]   # homologation: the section of seedfault (§ 8.1)
  statuses: [draft, future, done, released]        # released: its status
  manualTabs: [overview, assembly, setup, usage]   # the four files of its manual (§ 8.3)

sheetFields:
  tagline: { type: text }
  description: { type: list, items: { type: text } }
  basedOn: { type: text, optional: true }

files:
  simulator: catalog-simulator
  dist: dist
```

| Command | Prints |
|---|---|
| `node zurp-o-matic/config.mjs org` | The organisation |
| `node zurp-o-matic/config.mjs site` | The site's URL |
| `node zurp-o-matic/config.mjs org-readme-repo` | The repository of the organisation README, `Acme-Tools/.github`. The deployment runs this command |

### Optional files

| Key | File of the site | Without it |
|---|---|---|
| `files.interpretation` | Module that interprets what the engine read | The engine delivers what it reads, unchanged |
| `files.readmeKitTemplates` | Folder of templates of the README kit | The engine's templates, in English |

### The interpretation module

| Export | Function |
|---|---|
| `interpret(product, { bytes })` | Required. Says what the files attached to a release (`artifacts`) and the files of a member's root (`repoFiles`) mean |
| `readmeKitValues` | Optional. Values of the organisation's domain, given to the template of the guide of the members |
| `compareInSection(a, b)` | Optional. Order of the products inside a section. By default: the latest release first, then the products without a release, by name |

The contract of the module is the header of `zurp-o-matic/catalog/interpretation.mjs`.

### The organisation README without a template

The engine's templates show the texts the configuration gives, and add no sentence. Each key is
optional.

1. Write the site's texts and the pitch in files of the site.
2. Name them in `zurp-o-matic.yml`, with the field of a sheet to show for each project:

```yaml
projectSummary: tagline     # a text of sheetFields

files:
  simulator: catalog-simulator
  dist: dist
  readmeKitSiteTexts: content/site.yml      # name, tagline, signature
  readmeKitSections: content/catalog.yml    # the titles of the sections
  readmeKitPitch: content/pitch.md          # Markdown, after a front matter
```

| Part of the organisation README | Source | Without it |
|---|---|---|
| Title | `name` of `files.readmeKitSiteTexts` | `org` |
| Sentence under the title | `tagline` of `files.readmeKitSiteTexts` | Nothing |
| Pitch, under the header | `files.readmeKitPitch`, its Markdown as written | Nothing |
| Title of each section | `files.readmeKitSections` | The identifier of the section |
| Text under the name of each project | Field of its sheet that `projectSummary` names, in every language it is written in | Nothing |
| Last line | `signature` of `files.readmeKitSiteTexts` | Nothing |

These texts, the pitch apart, are shown as plain text: Markdown or HTML in them is not interpreted. For
another layout, replace `org-readme.md` or `projects-table.md`, as below.

### The templates of the README kit

| Case | Result |
|---|---|
| Template with the name of one of the engine's (`zurp-o-matic/readme-kit/`) | Replaces that template only |
| `kit.yml` in the folder | Its short texts are given to every template |
| Key of `kit.yml` that the engine already gives a template | The kit stops, nothing is published |
| Template that names an unknown value | The kit stops, nothing is published |
| Engine's templates, translated | Kit in another language |

The values a template receives are in its front matter. The helpers are in the header of
`zurp-o-matic/readme-kit.mjs`.

| Value given to every template | Contents |
|---|---|
| `natures` | Natures a project may declare, each with its requirements, from `natures` of the configuration (§ 11) |
| `releasedStatus` | Status the organisation publishes, `readmeKit.releasedStatus`. A requirement not met at this status is the gravest finding of the natures. It stays a warning of the check of a member |

In a guide of the organisation, show the requirements from `natures`: a list written by hand does not
follow the configuration.

| Field in a template | Output |
|---|---|
| `{{tagline}}`, a text written by language (§ 4.2) | Every language, in the order of the sheet, joined by ` / `: `The sentence / La phrase` |
| `{{#description}}…{{/description}}`, a list written by language | The items of every language |
| `{{#inLang}}fr\|…{{/inLang}}` | The fields inside, in that language. A field without that language: its first language |
| Field written once | Its value |

## 4. Wiring the engine into the Astro site

The engine renders no page. It gives the site a content collection, and a report at the end of each
build.

1. Create `src/content.config.ts`.
2. Add the report to `astro.config.mjs`.
3. Read the catalog in the pages.
4. Render the products described in § 5, « What the pages must render ».
5. Go through the check-list of § 8.4.

To see a complete site, open the one that the section « Demonstration » of the README of the engine's
repository gives, with its code. That repository is the one the engine is taken from (§ 2).

### The collection, `src/content.config.ts`

```ts
import { defineCollection } from 'astro:content';
import { repoProductsLoader } from '../zurp-o-matic/catalog/loader.mjs';
import { collectionSchema } from '../zurp-o-matic/catalog/schema.mjs';
import { readConfig } from '../zurp-o-matic/config.mjs';

const config = readConfig(process.cwd());

const repoProducts = defineCollection({
  loader: repoProductsLoader(),
  schema: ({ image }) => collectionSchema(config, image()),
});

export const collections = { repoProducts };
```

### The report, `astro.config.mjs`

The URL of the site comes from the configuration. The hook writes the report when the build is done:

```js
import { defineConfig } from 'astro/config';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readConfig } from './zurp-o-matic/config.mjs';

const config = readConfig(fileURLToPath(new URL('.', import.meta.url)));

const catalogReport = {
  name: 'catalog-report',
  hooks: {
    'astro:build:done': async () => {
      const { loadBuiltCatalog } = await import('./zurp-o-matic/catalog/built.mjs');
      const { catalogReport, publishCatalogReport, REPORT_FILE } = await import('./zurp-o-matic/catalog/report.mjs');
      publishCatalogReport(catalogReport(await loadBuiltCatalog({ root: config.root, config })), { file: join(config.root, REPORT_FILE) });
    },
  },
};

export default defineConfig({ site: config.site, integrations: [catalogReport] });
```

| Output of the report | Condition |
|---|---|
| Build log | Each build |
| Job summary | On GitHub Actions |
| `.zurp-catalog/report.md` | Each build. Published by the deployment |

Without this hook, the job `org-readme` fails: the site is deployed, the kit, the snapshot and the
report are not published.

### Reading the catalog

| Reader | Source |
|---|---|
| Page | Astro collection `repoProducts` |
| Page that needs the display order | `assembleCatalog` of `zurp-o-matic/catalog/assemble.mjs` |
| Script run after the build | `loadBuiltCatalog` of `zurp-o-matic/catalog/built.mjs`, in display order |

Each URL of the site cited by the README kit must be a file of the built site. The deployment checks
it with `zurp-o-matic/kit-urls.mjs`.

### The build stamp

`buildStamp()` of `zurp-o-matic/build-stamp.mjs` says what the site was built from. The site chooses
the place, the look and the words.

| Key | Value |
|---|---|
| `engine` | Name of the engine, `zurp-o-matic` |
| `page` | Public address of the engine's page, https, ending with `/`. The same for every site, without a key in the configuration. A site whose catalog holds the engine may link to its own page of it |
| `date` | Day of the build in UTC, `YYYY-MM-DD` |
| `commit` | Commit of the site, in full (40 or 64 hexadecimal characters): `GITHUB_SHA` when it has that form, else `git rev-parse HEAD`, else `null` |
| `rev` | First 7 characters of `commit`, or `null` |

```astro
---
import { buildStamp } from '../../zurp-o-matic/build-stamp.mjs';
const stamp = buildStamp();
---
<footer>
  <a href={stamp.page}>{stamp.engine}</a> · {stamp.date}
  {stamp.rev && <code title={stamp.commit}>{stamp.rev}</code>}
</footer>
```

| Case | Result |
|---|---|
| Several calls in one process | The same frozen object, with one date. With `astro dev`, the day it started |
| Root of the site | Current directory, or `buildStamp({ root })` at the first call |
| Script run after the build | `builtCommit()` gives the commit, `shortRev(commit)` its short form. The module needs no npm package |
| Snapshot, report, README kit | They contain no date and no commit of the build, and change only with the catalog |

### 4.1 The install tool (optional)

`zurp-o-matic/install/` offers on the site what the members release to install:

| File of the release | Install |
|---|---|
| ESP firmware | Flashed from the browser, with ESP Web Tools |
| Web bench | Page that drives the board over Web Serial |
| STM32 `.hex`, Raspberry Pi `.img.xz` | Download link |

| Decided by | Subject |
|---|---|
| The tool | Contract with the members, release read, validation of the ESP Web Tools manifest and of its chip families, choice of the bench, paths in `dist/` (each folder versioned by its content), files served by the routes, guard of `dist/` |
| The site | Whether the install is shown, its place, its texts, its style |
| The guide of the members (§ 9), from the configuration | Files a member attaches to a release |

The rules of the tool are in the header of `zurp-o-matic/install/install.mjs`.

1. Install the npm package `esp-web-tools`, at the exact version of § 2.
2. Declare these kinds in `artifacts` of `zurp-o-matic.yml`, exactly as below. Other kinds of the organisation may be added.

   ```yaml
   artifacts:
     kinds:
       esp-manifest: { match: manifest.json, fetch: download }
       esp-image: { match: '*.bin', fetch: download }
       bench: { match: '*_bench.html', fetch: download }
       hex: { match: '*.hex', fetch: link }
       img: { match: '*.img.xz', fetch: link }
     select: [esp-manifest, hex, img]
   ```

3. Call `readInstall` in the interpretation module (§ 3):

   ```js
   import { readInstall } from '../../zurp-o-matic/install/install.mjs';

   export function interpret(product, { bytes }) {
     const { install, problems, published } = readInstall(product, { bytes });
     return { fields: { install }, problems, published };
   }
   ```

4. Call `readInstall` again where the site reads its products, so that each one has `install`. The bytes are read with `artifactFile` of `zurp-o-matic/catalog/loader.mjs`.
5. Create the route `src/pages/[slug]/firmware/[id]/[file].ts`:

   ```ts
   import type { APIRoute } from 'astro';
   import { getCatalog } from '../../../../data/catalog'; // the site's products, each with `install`
   import { firmwarePaths, installFileResponse } from '../../../../../zurp-o-matic/install/routes.mjs';

   export async function getStaticPaths() {
     return firmwarePaths(await getCatalog());
   }

   export const GET: APIRoute<{ sha256: string; type: string }> = ({ props }) => installFileResponse(process.cwd(), props);
   ```

6. Create the route `src/pages/[slug]/bench/[id]/[file].ts`, the same with `benchPaths`.
7. Call `installDistProblems` in the site's check of `dist/`, after the build.
8. To show the install on a page, spread the attributes of `installPage(product)` on the page's elements, and load ESP Web Tools in the component that holds the button:

   ```astro
   <esp-web-install-button {...view.esp.element}>
     <button {...view.esp.activate} class="install-button">{texts.button}</button>
   </esp-web-install-button>
   <script>
     import '../../zurp-o-matic/install/esp-web-tools.mjs';
   </script>
   ```

9. To show the bench, open its dialog from a script of the page:

   ```astro
   <script>
     import { openBenchDialogs } from '../../../zurp-o-matic/install/bench-dialog.mjs';
     openBenchDialogs(document);
   </script>
   ```

10. If a page shows the install, call `installBlockProblems` on each product page, in the site's check of `dist/`.

| Case | Result |
|---|---|
| Kinds declared otherwise | The README kit stops and names each difference. `installArtifactProblems` gives the same list to the site's check |
| Problem found by `readInstall` | In the report. Failure of the build in the strict mode |
| Artifact named in `published` | Marked as published in the catalog |
| Install shown on no page | The two routes are still required: the guard expects the files in `dist/` |
| Browser that cannot install | Message of ESP Web Tools. The page fills the slot `activate` only |

| Function of `zurp-o-matic/install/check-dist.mjs` | Checks |
|---|---|
| `installDistProblems(distDir, products)` | Folders `firmware/` and `bench/` of each product: ESP files by their size, bench by its SHA-256, no other file. No other file `*_bench.html` in the whole `dist/` |
| `installBlockProblems(html, product, { distDir })` | On a product page: the block and its anchor, a paragraph with the tag installed, the button and its script, the bench, the download links and their URLs. The words of the block are not checked |
| `installArtifactProblems(artifacts)` | Kinds declared in the configuration |

| Key of `installPage(product)` | Contents |
|---|---|
| `tag` | Release installed |
| `block` | Attributes of the `<section>` that holds the install, anchor `#install` |
| `esp` | Attributes of `<esp-web-install-button>` (`element`) and of the button inside it (`activate`), or `null` |
| `downloads` | Download links by kind, each with its name and its attributes |
| `bench` | Attributes of the button, the « new tab » link, the dialog and the frame (`button`, `tab`, `dialog`, `frame`), or `null` |

`installPage(product)` returns `null` for a product without an install.

### 4.2 Languages

| Content | Languages |
|---|---|
| Field of `sheetFields` | Written once, or once per language: a mapping of language tags to its value |
| Manual | One file per name and per language, `<name>.<lang>.md` |
| README kit | Every language (§ 3) |

The engine has no preferred language. It delivers every language as written, and a value written once
without a language. A page shows the language of its reader with `zurp-o-matic/lang/page.mjs`, whose
header gives each rule. The language shown is the first that applies:

1. The language chosen with the button, when the page has it. The choice is kept from page to page and from one visit to the next.
2. The first language of the browser (`navigator.languages`) that the page has. `fr-FR` counts as `fr`.
3. The default language of the site, `defaultLang`. The site gives it to the functions below: the configuration has no key for it.

| Case | Result |
|---|---|
| Content without the language shown | Shown in the default language, else in its first language. Nothing says a translation is missing |
| No JavaScript | Default language, else the first language of the content |
| Change of language | No request: every language is in the page. `<html lang>` and the title change, the choice is kept |
| Storage blocked (private window) | The choice is not kept, the list above applies |

To wire a page:

1. Pass each content written by language to `langVersions(value, defaultLang)`:

   ```astro
   ---
   import { langVersions } from '../../zurp-o-matic/lang/page.mjs';
   const tagline = langVersions(product.tagline, DEFAULT_LANG);
   ---
   {tagline ? (
     <p class="tagline" {...tagline.group}>{tagline.versions.map((v) => <span {...v.attrs}>{v.value}</span>)}</p>
   ) : (
     <p class="tagline">{product.tagline}</p>
   )}
   ```

2. Pass each attribute written by language, such as the `alt` of an image, to `langAttributes({ alt }, defaultLang)`.
3. Pass each output that cannot change with the reader, such as a `<meta>` or an image drawn at the build, to `fixedValue(value, defaultLang)`.
4. Add `langHead` to the head of every page, after its `<title>`:

   ```astro
   ---
   import { langHead, pageLangs } from '../../zurp-o-matic/lang/page.mjs';
   const head = langHead({ langs: pageLangs([product.tagline, product.description]), defaultLang: DEFAULT_LANG });
   ---
   <html lang={DEFAULT_LANG}>
     <head>
       <title>{title}</title>
       <style is:inline set:html={head.style}></style>
       <script is:inline set:html={head.script}></script>
     </head>
   ```

5. Add the button.

| Function | Result |
|---|---|
| `langVersions(value, defaultLang)` | `null` for a value written once: render it as it is. Else `group`, the attributes of the container, and `versions`, one per language, each with its `value` and its `attrs`. The element of each version is a direct child of the container |
| `langAttributes(values, defaultLang)` | Attributes of the element: the default language, and the other languages applied by the script |
| `fixedValue(value, defaultLang)` | Value in the default language, else in its first language |
| `langHead({ langs, defaultLang, titles })` | `style`, which hides the other versions without JavaScript, and `script`, which applies the language before the first paint and wires the button. `titles`, optional: title of the page by language |
| `pageLangs(values)` | Languages of the page, from the values it shows |

| Value given to `langVersions` | Source |
|---|---|
| Field of a product | `product.tagline` |
| Files of one name of a manual | `Object.fromEntries(files.map((f) => [f.lang, f]))` |
| Text of the site | Mapping of language tags to the text |

| Button | Markup |
|---|---|
| One element per language of the page | `data-lang-choice="<lang>"`. The script sets `aria-pressed` |
| List | `<select data-lang-select>`, whose options are the languages |

The engine gives no component: the place, the look and the texts of the button are the site's.

### 4.3 A text in an image (optional)

`textLine` of `zurp-o-matic/text-line.mjs` draws one line of text, for an image the site makes at the
build: social card, signature for the READMEs, provisional poster. The site supplies the font: the
engine ships none.

```js
import sharp from 'sharp';
import { textLine } from '../../zurp-o-matic/text-line.mjs';

// `product.name` is a text of a member: a character the font lacks leaves the line out, not the site down.
const name = await textLine(product.name, {
  fontFile: 'src/assets/fonts/Title-Bold.ttf', // a .ttf or .otf file of the site, its licence beside it
  size: 64, // px
  colour: '#f4ead0', // #rgb or #rrggbb
  maxWidth: 600, // px, optional: a wider line is set smaller, never cut
  spacing: 2, // px, optional: added between the letters
}).catch((error) => {
  if (!error.missingCharacters) throw error; // any other error stops the build
  console.warn(`card of ${product.slug}: drawn without its name — ${error.message}`);
  return null;
});
const lines = name ? [{ input: name.data, left: 40, top: 40 }] : [];
const card = await sharp(background).composite(lines).png().toBuffer();
```

| Element | Value |
|---|---|
| Result | `data`, a transparent PNG cut to the ink of the text, `width` and `height` |
| Text | One line per call, taken as written, `&`, `<` and `>` included |
| Relative path | From the current directory, the site's root during a build |
| Variable font | Drawn in its default instance |

| Case | Result |
|---|---|
| Font file absent, or not a font | Error that names the file |
| Character without a glyph in the font | Error that names the file, with the property `missingCharacters`, the list of these characters. No other error has it |
| Text drawn in another font | Error that names the file |
| Error not caught by the site | The build stops, the site online is unchanged |

Do not set a text with `sharp` directly: it finds a font by its name, and replaces a font not found by
another one without an error. The fault may show only on the machine of the deployment.

| Text | Handling |
|---|---|
| Written by the site | No `catch`: correct the text or the font before publication |
| Written by a member, such as `product.name` | `catch` on `missingCharacters`, as in the example: a character of one sheet must not stop the site of the organisation. The card is drawn without the line, and the build log says so. Any other error stops the build |

The site may also draw another text, or no image.

### 4.4 The links and the headings of a manual (optional)

A member writes the links of its manual for GitHub: `setup.en.md#wiring`, `#wiring`,
`../../README.md`. Two functions of `zurp-o-matic/catalog/manual-links.mjs` say where they lead, from
the catalog already read, without a request. The header of the module gives each rule.

`manualLink(product, from, href)` describes the link `href`, written in the file `from` of the manual
(its path, `files[].file`):

| `kind` | What the link designates | What comes with it |
|---|---|---|
| `manual` | A file of the manual delivered by the engine. The file the link is written in, when the link has no path (`#wiring`, `?plain=1`, `#`, or empty) | `name`, `lang`, `path`, `section`, `sectionFound`, `url` |
| `manual-absent` | A file of the manual not delivered: a name `<name>.<lang>.md`, right in the folder of the manual | `name`, `lang`, `path`, `section`, `url` |
| `repository` | Any other file or folder of the repository | `path` (empty for the root), `url` |
| `outside` | A path that climbs out of the repository | Nothing |
| `absolute` | An address: `https:`, `mailto:`, `//host` | `url`, unchanged |

| Field | Value |
|---|---|
| `url` | Address of the link on GitHub, its query and its fragment kept (`?plain=1#L3`) |
| `path` | Path in the repository. For the kind `repository`, the engine does not check that it exists: the address may lead to nothing |
| `section` | Section asked for, decoded, or `null`. Given even when the file does not have it: `#install` or `#top` may be an anchor of the page |
| `sectionFound` | Whether the file has the section. `null` when none is asked for |
| `lang` | Language of the file. The engine matches no heading of a language with that of another |

A malformed encoding (`%E0%A4`) is taken as written. No link throws an error. A `from` that is no
file of the manual delivered by the engine throws one.

`manualHeadings(markdown)` gives the headings of a file, in the order of the text:

| Field | Value |
|---|---|
| `level` | Level of the heading, 1 to 6 |
| `anchor` | Anchor GitHub gives it, or `null` for a title of punctuation alone |

With `markdown-it` and `html: false`, the n-th heading of the list is the n-th heading of the page.

The images of a manual are in the product. The engine writes no `<img>`: the site relates each image a
text shows to the one the engine delivers.

| Field | Value |
|---|---|
| `files[].images[].src` | Image shown by the file, its address as `markdown-it` gives it in `src` |
| `files[].images[].target` | Path of this image in the repository, or `null` for an address on the web or a path out of the repository |
| `manual.images[].source` | Path in the repository of an image delivered. An image whose `target` is no `source` is not delivered, and the report says why |
| `manual.images[].image` | The image for a page: `src`, `width` and `height`, as Astro gives a local image. In the collection `repoProducts` only |
| `manual.images[].file` | Name of its file in `.zurp-catalog/manual/`, for a script run after the build |

The site decides the rendering, the `id` of each heading, the tabs, the place and the size of the images,
the files and the languages shown, and what to do with a link whose file or section is absent, or with an
image not delivered.

In this example, the page holds each text of the manual in an element whose `id` is `<name>.<lang>`
(`setup.en`). The file `src/lib/manual.mjs`:

```js
import MarkdownIt from 'markdown-it';
import { manualHeadings, manualLink } from '../../zurp-o-matic/catalog/manual-links.mjs';

const markdown = new MarkdownIt({ html: false });

// Where a link leads: to the text, when the page shows it, else to GitHub.
function hrefOf(link, product, tabs) {
  if (link.kind === 'outside') return product.repo;
  if (link.kind !== 'manual' || !tabs.includes(link.name)) return link.url;
  const text = `#${link.name}.${link.lang}`;
  return link.sectionFound ? `${text}.${encodeURIComponent(link.section)}` : text;
}

// The image of a text: the one the engine delivers, never wider than its container. One not delivered
// leaves its alternative text: its address, written for GitHub, leads to nothing on the site.
function placeImage(token, product, file) {
  const target = file.images.find((i) => i.src === token.attrGet('src'))?.target;
  const delivered = product.manual.images.find((i) => i.source === target);
  if (!delivered) {
    // `target` is null or absent from `images`: the report of the build names it.
    const alt = markdown.renderer.renderInlineAsText(token.children, markdown.options, {});
    Object.assign(token, { type: 'text', tag: '', content: alt });
    return;
  }
  const { src, width, height } = delivered.image;
  // The dimensions reserve the place of the image before it loads.
  const attributes = { src, width, height, loading: 'lazy', style: 'max-width: 100%; height: auto' };
  for (const [name, value] of Object.entries(attributes)) token.attrSet(name, String(value));
}

// The HTML of `file`, one of the files of the tab `name`; `tabs`: the names of the tabs the page shows.
// `product`: the `data` of an entry of the collection `repoProducts`.
export function manualHtml(product, name, file, tabs) {
  const tokens = markdown.parse(file.markdown, {});
  const headings = manualHeadings(file.markdown);
  tokens.filter((t) => t.type === 'heading_open').forEach((title, n) => {
    const { anchor } = headings[n];
    if (anchor) title.attrSet('id', `${name}.${file.lang}.${anchor}`);
  });
  for (const token of tokens.flatMap((t) => t.children ?? [])) {
    if (token.type === 'image') placeImage(token, product, file);
    if (token.type !== 'link_open') continue;
    token.attrSet('href', hrefOf(manualLink(product, file.file, token.attrGet('href')), product, tabs));
  }
  return markdown.renderer.render(tokens, markdown.options, {});
}
```

A page that shows every text of the manual, `src/pages/[slug].astro`:

```astro
---
import { getCollection } from 'astro:content';
import { manualHtml } from '../lib/manual.mjs';

export async function getStaticPaths() {
  const products = (await getCollection('repoProducts')).map((entry) => entry.data);
  return products.map((product) => ({ params: { slug: product.slug }, props: { product } }));
}

const { product } = Astro.props;
const names = product.manual?.tabs.map((tab) => tab.id) ?? [];
---
<h1>{product.name}</h1>
{product.manual?.tabs.map((tab) => tab.files.map((file) => (
  <section id={`${tab.id}.${file.lang}`} lang={file.lang} set:html={manualHtml(product, tab.id, file, names)} />
)))}
```

| Image of the example | Rendering |
|---|---|
| Delivered by the engine | The original image, copied by Astro into `dist/` |
| Wider than its container | Reduced to the width of the container, its proportions kept |
| Not delivered: absent, out of the assets folder, on the web, of a refused format or unreadable | Its alternative text, in its place |

| Link of the example | Leads to |
|---|---|
| Section the file has | The section |
| Section the file does not have | The top of the text. A page with anchors of its own tests `link.section` first |
| File the page does not show | GitHub |
| Path out of the repository | The repository |

## 5. The offline build, the publication gate, the strict mode

### The source of the catalog

| `ZURP_CATALOG` | Source | Token |
|---|---|---|
| `github` | The organisation on GitHub | `ZURP_GITHUB_TOKEN`. The deployment gives it its `GITHUB_TOKEN` |
| `simulator` | The folder `files.simulator`, offline | None |
| Absent | None: the build fails | None |

### The simulator

| Path in `files.simulator` | Contents |
|---|---|
| `repos/<name>/` | Files of the repository, on its default branch |
| `releases/<name>.json` | Its releases |
| `releases/<name>/<tag>/` | Files attached to a release |
| `licenses/<name>.json` | Its licence, as GitHub detects it |
| `repos/<orgReadmeRepo>/zurp-o-matic/snapshot.json` | Snapshot already published, for the comparison |

The format is in the header of `simulatorBackend`, `zurp-o-matic/catalog/source.mjs`.

| Case | Result |
|---|---|
| Folder `repos/` absent | The build fails |
| No member in `repos/` | Empty catalog: the README kit stops |

To fill the simulator with seedfault, the homologation project of § 8.1:

```sh
node zurp-o-matic/seedfault.mjs --out catalog-simulator/repos/seedfault  # <files.simulator>/repos/seedfault
```

### The offline build

On a clone of the site:

```sh
npm ci
ZURP_CATALOG=simulator npm run build    # the site, in dist/; the snapshot and the report in .zurp-catalog/
node zurp-o-matic/readme-kit.mjs        # the README kit, in .zurp-catalog/readme-kit/
node zurp-o-matic/kit-urls.mjs          # every URL of the site the kit cites is a file of dist/
node zurp-o-matic/publish-gate.mjs      # refuses: this catalog was read from the simulator
node --test zurp-o-matic/test/*.test.mjs  # the engine's own suite, on its fictive organisation
```

### When to run the checks of the engine

| Command | When |
|---|---|
| `node zurp-o-matic/integrity.mjs` | At every CI |
| `node --test zurp-o-matic/test/*.test.mjs` | When `zurp-o-matic/`, the version of Node or `package-lock.json` changes. The suite reads nothing else of the site |

### The publication gate

`node zurp-o-matic/publish-gate.mjs` reads the snapshot of the build. The deployment runs it before it
publishes the site and the kit.

| Catalog | Result |
|---|---|
| Read on GitHub | Accepted |
| Read from the simulator | Refused. It can be built anywhere, the site's CI included |
| Snapshot absent or unreadable | Refused |

### The strict mode

| Problem | `strict: false`, by default | `strict: true` |
|---|---|---|
| Member left out | Rest of the catalog published | Failure |
| Field of a sheet ill-formed | Published without it | Failure |
| Field expected and missing | Published without it | Failure |
| Poster declared and left out: file absent or undecodable | Published without it | Failure |
| Image of a README header (`readmeImage`) left out: file absent or undecodable | Published without it | Failure |
| Release ignored: date unreadable | Published without it | Failure |
| File or image of a manual left out | Published without it | Failure |
| Part left out by the interpretation | Published without it | Failure |
| Section or status out of the vocabulary | Published as written | Failure |
| Poster not declared | Published without it, reported | Published without it, reported |
| Field of a sheet ignored: unknown or deduced by the engine | Reported | Reported |
| Nature declared wrong, or requirement of a nature not met | Reported | Reported |
| Notice of the interpretation | Reported | Reported |
| Difference from the snapshot published | Reported | Reported |
| Member out of step with the README kit | Reported | Reported |

The report names each problem and its reason. On a failure, nothing is published.

### What leaves a member out

| Element | Refused |
|---|---|
| Sheet | Invalid YAML, or not a mapping |
| `name`, `section`, `status` | Missing, or not a text |
| Slug (name of the repository in lower case) | Unusable as a page address, or listed in `reservedSlugs` |

Any other fault leaves the member published:

| Fault in the sheet | Result | Problem reported |
|---|---|---|
| Field neither the engine's nor of `sheetFields`, or deduced by the engine | Ignored | `sheet-field-ignored` |
| Field not of its type | Left out | `sheet-field-left-out` |
| Field of `sheetFields` not `optional`, not written | Published without it | `sheet-field-missing` |
| Section or status out of the vocabulary, its case aside | Published as written | `sheet-off-vocabulary` |
| `poster` or `readmeImage` out of the assets folder, or of a refused extension | Never read, published without it | `sheet-field-left-out` |
| File of `poster` absent or undecodable | Published without a poster | `poster-left-out` |
| `poster` not declared: permitted, not a fault | Published without a poster | `poster-undeclared` |
| File of `readmeImage` absent or undecodable | Published without it | `readme-image-left-out` |
| `readmeImage` not declared | Published without it | None |

The check of a member, in its CI, fails on what leaves the member out. It reports the rest as warnings.

### What the pages must render

Each page, card or URL of the site must accept these products:

| Product | Rendering |
|---|---|
| Section out of the vocabulary | Section shown after the others. Order of the engine: `vocabulary.sections`, then the others by name |
| Status out of the vocabulary | Status without a label of its own |
| Field of `sheetFields` absent, `optional` or not | Product without this field |
| No poster: `poster` is `null` in the collection, `posterPath` and `posterFile` in the snapshot | No image: its file does not exist |

| README kit of the engine | Output |
|---|---|
| Section without a title in the site's texts | Titled by its identifier |
| Product without a poster | No poster. The header of its README shows its `readmeImage`, when it has one |

| In a template of the organisation | Condition to write |
|---|---|
| `posterPath` | `{{#posterPath}}…{{/posterPath}}` |
| URL of the site drawn from the poster | The same, unless the site serves this URL for every product: `zurp-o-matic/kit-urls.mjs` fails on a URL that is not a file of `dist/` |

### The image of a README header

A member may name in its sheet, by `readmeImage`, an image that replaces the poster in the header of
its README. It is a field of the engine: `sheetFields` cannot declare it.

| Field of the product | Value |
|---|---|
| `posterPath` | Path of the poster. The site shows the poster everywhere |
| `readmeImagePath` | Path of the image in the member's repository, or `null`. The site has no local file of it |

| Template | Image |
|---|---|
| `product-header.md` of the engine | `readmeImagePath`, else the poster |
| `projects-table.md` of the engine | The poster |
| `product-header.md` of the organisation | Use `readmeImagePath`, as below. Otherwise the image is shown nowhere |
| `projects-table.md` of the organisation | `readmeImagePath` is available, in the same way |
| `guide.md` of the organisation | Describe the field, and ask to paste the header again when `readmeImage` is added, changed or removed |

```
{{#readmeImagePath}}<img src="{{readmeImagePath}}" alt="Preview" width="800">{{/readmeImagePath}}
{{^readmeImagePath}}{{#posterPath}}<img src="{{posterPath}}" alt="Poster" width="420">{{/posterPath}}{{/readmeImagePath}}
```

## 6. The deployment workflow

1. Copy [`deploy.yml`](deploy.yml) to `.github/workflows/deploy.yml` of the site's repository.
2. Add the site's own checks of the build at the place marked « THE SITE'S OWN CHECKS », each in its own step.
3. Change the triggers, if needed.
4. Add the owner guard, if the repository may be copied under another owner.

Keep the engine's steps as they are, in their order. The file names no organisation: its values come
from `zurp-o-matic.yml` and from GitHub.

### Jobs

| Job | Function |
|---|---|
| `build` | Builds and checks the site and the README kit |
| `deploy` | Deploys the site to GitHub Pages |
| `org-readme` | Checks out the repository of the organisation README with `README_SYNC_TOKEN`, replaces `profile/README.md`, `readme-kit/`, `zurp-o-matic/snapshot.json` and `zurp-o-matic/report.md`, commits if a file changed |

Steps of `build`:

1. Check the engine's folder against its manifest.
2. Install the dependencies.
3. Read the repository of the organisation README in the configuration.
4. Build the site, with the catalog read on GitHub.
5. Run the site's own checks.
6. Write the README kit.
7. Check the URLs of the kit against `dist/`.
8. Run the publication gate.
9. Upload the site, the kit, the snapshot and the report.

### Triggers

| Trigger | Origin |
|---|---|
| Push to `main` | The site's repository |
| Event `zurp-catalog` | Signal workflow of a member |
| Manual run | GitHub Actions |
| `schedule`, once a day | Catches up a lost signal. Without it, a lost signal waits for the next deployment |

### Cancelled runs

Several signals in a short time leave runs marked « Cancelled » in the Actions of the site's repository.
This is normal: no action is needed.

| Element | Value |
|---|---|
| Cause | `concurrency` of the workflow, group `pages`: one run in progress, one pending. A new run takes the place of the pending one, which GitHub cancels ([Control the concurrency of workflows and jobs](https://docs.github.com/en/actions/how-tos/write-workflows/choose-when-workflows-run/control-workflow-concurrency)) |
| Run in progress | Never cancelled by a new one: `cancel-in-progress: false` |
| Changes of the cancelled runs | In the last run: each run reads every member again on GitHub, at its build |
| Run to look at | The last one. It must succeed |

### Testing the site's own checks

1. Copy a built `dist/`.
2. Alter the copy.
3. Run the check on the copy, and look for the message of the rule tested.
4. Remove the rule from the check, and see the test fail once.

| Practice | Reason |
|---|---|
| Put several alterations in one copy, each where it hides no other, and recognise each by its message | Copying and reading `dist/` takes most of the time |
| Run a check that reads only the CSS once per different CSS | Several pages often share the same CSS |
| Look for the message of the rule, beyond the failure of the check | Another rule may refuse the same alteration |

### The owner guard

A copy of the site's repository under another owner runs this workflow too: a fork, or a repository
that carried the site in a folder and moves it to its root. It deploys the site to its own Pages, and
pushes the kit to your `.github` if its token allows it.

1. Add this condition to each job, `build`, `deploy` and `org-readme`:

   ```yaml
   if: github.repository_owner == 'Acme-Tools'
   ```

2. Replace `Acme-Tools` with your organisation, written in full: GitHub evaluates the condition before the checkout, when `zurp-o-matic.yml` cannot be read.
3. If `org` changes in `zurp-o-matic.yml`, change the condition too.

The condition needs no secret and no variable.

## 7. GitHub: Pages, the `.github` repository, the two tokens

### 7.1 Pages

1. In the site's repository, open Settings → Pages → Build and deployment.
2. Set Source to GitHub Actions.

| Element | Value |
|---|---|
| Action that deploys | `actions/deploy-pages` |
| Permissions it needs | `pages: write` and `id-token: write`, declared in the reference workflow |
| Hidden files of `dist/`, such as `.well-known/` | Published with the rest: the reference uploads the site with `include-hidden-files: true` |

GitHub documentation:

- [Configuring a publishing source for your GitHub Pages site — Publishing with a custom GitHub Actions workflow](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site#publishing-with-a-custom-github-actions-workflow)
- [Using custom workflows with GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages)

### 7.2 The repository of the organisation README, `<org>/.github`, public

1. Create the repository `.github` in the organisation, **public**.
2. Add a first commit, for example with GitHub's « Add a README file »: the deployment needs a default branch to check out.
3. Name the repository in `zurp-o-matic.yml`: `orgReadmeRepo: .github`.

| Element | If the repository is private |
|---|---|
| Organisation README, `profile/README.md` | Not shown: GitHub shows it only from a public repository named `.github` ([Customizing your organization's profile](https://docs.github.com/en/organizations/collaborating-with-groups-in-organizations/customizing-your-organizations-profile#adding-a-public-organization-profile-readme)) |
| Check of the members | Never run. The CI of each member fetches the check and the configuration without a token, from `https://raw.githubusercontent.com/Acme-Tools/.github/HEAD/readme-kit/check/`. The fetch fails, the step warns that no check ran, and passes |

### 7.3 `README_SYNC_TOKEN` — the deployment pushes to `<org>/.github`

The job `org-readme` pushes to another repository than its own. The `GITHUB_TOKEN` of the job cannot
do it.

1. Create a fine-grained personal access token with the settings below. This address opens the form with its name, its owner, its duration and its permission filled in: `https://github.com/settings/personal-access-tokens/new?name=README_SYNC_TOKEN&target_name=Acme-Tools&expires_in=90&contents=write`. Replace `Acme-Tools` with your organisation, and `90` with the number of days. Choose the repository by hand: the address cannot give it.
2. If the organisation requires the approval of fine-grained tokens, have an owner approve it. Until then, the token stays `pending` and reads public resources only.
3. Store it as a secret named `README_SYNC_TOKEN` in the site's repository: Settings → Secrets and variables → Actions. An organisation secret that the site's repository can read works too.
4. Note its expiration date (§ 7.5).

| Setting | Value |
|---|---|
| Resource owner | The organisation |
| Repository access | Only select repositories → `Acme-Tools/.github`, and no other |
| Repository permission | **Contents: Read and write**. The checkout reads the repository, and the commit is pushed with git over HTTPS |
| Metadata | Read-only, added by the form to any token given a repository permission *(not verified: not found in GitHub's documentation; closest page: [Permissions required for fine-grained personal access tokens — Metadata](https://docs.github.com/en/rest/authentication/permissions-required-for-fine-grained-personal-access-tokens#repository-permissions-for-metadata))* |
| Any other permission | None. The kit writes no file under `.github/workflows/` of that repository |
| Expiration | § 7.5 |

| Subject | GitHub documentation |
|---|---|
| Resource owner, repository access, approval. The example « Push access to repositories » is `contents=write` | [Managing your personal access tokens — Creating a fine-grained personal access token](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/managing-your-personal-access-tokens#creating-a-fine-grained-personal-access-token) |
| Parameters of the address of the form: `name`, `target_name`, `expires_in` (1 to 366, or `none`), and a permission. None gives the repository | [Managing your personal access tokens — Supported query parameters](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/managing-your-personal-access-tokens#supported-query-parameters) |
| Permission Contents | [Permissions required for fine-grained personal access tokens — Contents](https://docs.github.com/en/rest/authentication/permissions-required-for-fine-grained-personal-access-tokens#repository-permissions-for-contents) |
| Blocking, approval and maximum lifetime of fine-grained tokens in an organisation | [Setting a personal access token policy for your organization](https://docs.github.com/en/organizations/managing-programmatic-access-to-your-organization/setting-a-personal-access-token-policy-for-your-organization) |

### 7.4 `ZURP_SITE_DISPATCH` — the members signal the site

The signal workflow of each member, `zurp-site.yml` of the README kit, sends the event `zurp-catalog`
to the site's repository (`POST /repos/{owner}/{repo}/dispatches`). It reads the token in the
organisation secret `ZURP_SITE_DISPATCH`.

1. Create a fine-grained personal access token with the settings below. Address of the form filled in, as in § 7.3: `https://github.com/settings/personal-access-tokens/new?name=ZURP_SITE_DISPATCH&target_name=Acme-Tools&expires_in=90&contents=write`. Replace `Acme-Tools` and `90`, and choose the repository by hand.
2. Have it approved, if the organisation requires it (§ 7.3).
3. Open the organisation's Settings → Secrets and variables → Actions → New organization secret.
4. Name the secret `ZURP_SITE_DISPATCH`, and paste the token.
5. Set Repository access to All repositories.
6. Note the expiration date of the token (§ 7.5).

With the GitHub CLI, these commands replace steps 3 to 5:

```sh
gh auth login --scopes "admin:org"    # once: the right to manage the secrets of an organisation
gh secret set --org Acme-Tools ZURP_SITE_DISPATCH --visibility all
```

`gh` does not have the scope `admin:org` by default ([Using secrets in GitHub Actions — Creating secrets for an organization](https://docs.github.com/en/actions/how-tos/write-workflows/choose-what-workflows-do/use-secrets#creating-secrets-for-an-organization)).
An owner of the organisation confirms the login in a browser. The second command asks for the token. Without `--visibility`, only the
private repositories get the secret, and the members are public ([Using secrets in GitHub Actions — Creating secrets for an organization](https://docs.github.com/en/actions/how-tos/write-workflows/choose-what-workflows-do/use-secrets#creating-secrets-for-an-organization)).

| Setting | Value |
|---|---|
| Resource owner | The organisation |
| Repository access | Only select repositories → the site's repository, `Acme-Tools/acme-tools.github.io`, and no other |
| Repository permission | **Contents: Read and write**, required to create a `repository_dispatch` event |
| Metadata | Read-only, as in § 7.3 *(not verified, same closest page)* |
| Expiration | § 7.5 |

| Subject | GitHub documentation |
|---|---|
| Permission Contents, `POST /repos/{owner}/{repo}/dispatches`: write | [Permissions required for fine-grained personal access tokens — Contents](https://docs.github.com/en/rest/authentication/permissions-required-for-fine-grained-personal-access-tokens#repository-permissions-for-contents) |
| Parameters of the address of the form | [Managing your personal access tokens — Supported query parameters](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/managing-your-personal-access-tokens#supported-query-parameters) |
| Endpoint that receives the signal | [Create a repository dispatch event](https://docs.github.com/en/rest/repos/repos#create-a-repository-dispatch-event) |

| Repository access of the secret | Members that get it |
|---|---|
| All repositories | All |
| Selected repositories | Those added to the list. A new member does not get it until it is added |
| Private repositories | No public member |

| Element | For a member that does not get the secret |
|---|---|
| Token of the signal | Empty string ([Using secrets in GitHub Actions — Using secrets in a workflow](https://docs.github.com/en/actions/how-tos/write-workflows/choose-what-workflows-do/use-secrets#using-secrets-in-a-workflow)) |
| Run of the signal workflow | Fails, in the member's Actions |
| Site | Not told. Its build log says nothing of it |
| Change of the member | Published at the next daily rebuild, or at the next deployment for another reason |

### 7.5 Expiration and renewal

1. Choose the expiration of each token when you create it.
2. Note the date where you will see it.
3. Before that date, create a new token with the same settings, and replace the value of the secret.

| Case | Result |
|---|---|
| Lifetime of a fine-grained token | Limited by the organisation, to 366 days by default ([Setting a personal access token policy for your organization — maximum lifetime](https://docs.github.com/en/organizations/managing-programmatic-access-to-your-organization/setting-a-personal-access-token-policy-for-your-organization#enforcing-a-maximum-lifetime-policy-for-personal-access-tokens)) |
| Token unused for a year | Revoked by GitHub ([Token expiration and revocation](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/token-expiration-and-revocation)) |
| Token expired or revoked | It cannot be restored (same page). Create a new one |

| Expired token | Result |
|---|---|
| `README_SYNC_TOKEN` | The job `org-readme` fails at its checkout. The site is still deployed. The organisation README, the kit, the check of the members, the snapshot and the report are no longer published, and the next builds compare themselves with an old snapshot |
| `ZURP_SITE_DISPATCH` | The signal of every member fails. Only the site's own triggers rebuild it: the daily rebuild publishes a change within a day |

#### The daily rebuild

GitHub disables the scheduled workflows of a public repository after 60 days without activity
([Events that trigger workflows — schedule](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#schedule)).

1. Look at the Actions of the site's repository from time to time.
2. If the workflow is disabled, enable it again ([Disabling and enabling a workflow](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/disable-and-enable-workflows)).

#### A GitHub App instead of a personal token

A GitHub App installed on the organisation can issue a short-lived token in the workflow. No personal
token is stored ([Making authenticated API requests with a GitHub App in a GitHub Actions workflow](https://docs.github.com/en/apps/creating-github-apps/authenticating-with-a-github-app/making-authenticated-api-requests-with-a-github-app-in-a-github-actions-workflow)).

1. Give the App the permissions of the token it replaces, on the same repository.
2. Add to the workflow the step that issues the token.
3. Use this token where the reference reads the secret.

## 8. The first deployment, and how to check it

### 8.1 Before it: seedfault, a member to prove the installation

The first deployment needs a member: the README kit refuses an empty catalog, and nothing is deployed.
The engine supplies seedfault, the homologation project of zurp-o-matic. It serves to check that the
engine has been deployed properly. It is complete: a sheet, a poster, a manual in two languages with an
image.

1. From the root of the site, write its repository into a folder that is absent or empty:

   ```sh
   node zurp-o-matic/seedfault.mjs --out ../seedfault
   ```

2. Create the repository `Acme-Tools/seedfault` on GitHub, public and empty: no README, no licence, no `.gitignore`. Name it exactly `seedfault`: the address of its page and the links of its README follow from that name.
3. Push it as it is:

   ```sh
   cd ../seedfault
   git init -b main
   git add .
   git commit -m "seedfault, to prove the installation"
   git remote add origin https://github.com/Acme-Tools/seedfault.git
   git push -u origin main
   ```

This push sends the signal (§ 7.4). If the site is already on `main` with its workflow, the first
deployment starts by itself.

Do not edit any file of seedfault, its sheet included: the installation is proven when the engine
publishes it as written.

The command needs no build, no network and no token.

| Element written | Origin |
|---|---|
| Names of the folder, of the sheet and of the manual | `members` of the configuration |
| Header, footer and links of the README, signal workflow | README kit and configuration of the organisation |
| Every other file | seedfault, unchanged |

| Case | Result |
|---|---|
| Folder that is not empty | Refused, nothing is written |
| Site's repository unknown (`siteRepo`, § 11) | No signal workflow is written, and the command says so |
| Section `homologation` and status `released` in the vocabulary, as in § 3 | seedfault is published, in the strict mode too |
| Section or status out of the vocabulary | seedfault is published, and each is reported. In the strict mode, the build fails (§ 5) |
| Field required by `sheetFields` that seedfault does not write | seedfault is published, and the field is reported. In the strict mode, the build fails (§ 5) |

### 8.2 The deployment

1. Push the site to `main`, or run the workflow by hand: Actions → Deploy to GitHub Pages → Run workflow.
2. Read the report of the catalog, in the job summary of `build`.
3. Check the points listed at the end of this section.
4. Run the workflow again, and wait for its end. Then run it a third time, and check the commits against the table « Deployment » below.

| Part of the report | Contents |
|---|---|
| Members published | Each one with its origin |
| Repositories left out | Each one with the reason |
| Comparison | Differences from the snapshot published |

At the first deployment, no snapshot is published. The report says so in this line, which is no error:

```
comparison: no snapshot published (Acme-Tools/.github, zurp-o-matic/snapshot.json) — a first publication, nothing compared
```

| Snapshot published | Result of the comparison |
|---|---|
| None | The line above, no problem |
| Readable | `comparison: with the snapshot published (Acme-Tools/.github, zurp-o-matic/snapshot.json), 3 product(s) — 0 problem(s)` |
| Unreadable: not JSON, not a snapshot, or of another contract | Problem `comparison-impossible`, reported. The build does not fail |

Each deployment compares itself with the snapshot of the one before it, and publishes the result of the
comparison in its own snapshot and its own report. A result that changes makes a commit.

| Deployment | Commit of `org-readme` |
|---|---|
| First | Every file: no snapshot was published |
| Second, when nothing changed | `zurp-o-matic/snapshot.json` and `zurp-o-matic/report.md`: the comparison goes from « no snapshot published » to « with the snapshot published » |
| Third, when nothing changed | None: « README kit, snapshot and report already up to date » |
| The one that publishes a member added or removed | The change |
| The next one, when nothing else changed | One more commit, of the same two files: the comparison gives the number of products of the snapshot published, which has changed |
| The one after, when nothing else changed | None |

| Point to check | Expected |
|---|---|
| URL of the site, given by the job `deploy` | The site is online |
| `Acme-Tools/.github` | A new commit of the deployment, with every file listed in § 1 |
| Page of the organisation on GitHub | The organisation README |
| `https://raw.githubusercontent.com/Acme-Tools/.github/HEAD/readme-kit/check/zurp-o-matic.yml`, without being signed in | The configuration of the organisation |
| Third deployment, when nothing changed | `org-readme` commits nothing |

### 8.3 The installation proven, and seedfault removed

The installation is proven when seedfault, pushed as it is, shows in these places:

| Place | Expected |
|---|---|
| Its page on the site | Its poster, its manual, and the image of its manual, an exploded view in `assembly` |
| Tabs of its manual | `overview`, `assembly`, `setup` and `usage`. The engine delivers the four files. A site that shows only the tabs of `vocabulary.manualTabs` shows only those listed there: the list of § 3 has all four |
| Organisation README, on the page of the organisation | seedfault in the list |
| Report | `1 product(s) published, 0 skipped` when it is the only member, and a line `seedfault` with its repository and its manual |

These warnings are normal, and seedfault is published all the same:

| Warning | Cause |
|---|---|
| Fields ignored | seedfault writes fields that the organisation does not declare. With the configuration of § 3: `slogan`, `category`, `posterAlt`, `accent`, `measurements`, `fileStatus` |
| Line of the check absent | seedfault has no CI |

To remove seedfault:

1. Wait until at least one other member is published. Without another member, the catalog would be empty and the README kit would refuse it: every deployment would fail, and the site online would keep seedfault.
2. Delete the repository `Acme-Tools/seedfault`.
3. Run the workflow by hand, or wait for the daily rebuild: the deletion sends no signal.

The report of that deployment says `product gone since the last deployment`. The next report no longer
says it.

### 8.4 The check-list of a finished site

1. Do each point of the first table, and check it on the site online.
2. Prepare the files of the second table, and give them to the human with the address of each setting.
3. Report what is done, and what waits for the human.

What the agent does alone:

| Point | Done when |
|---|---|
| Favicon | Every page has a `<link rel="icon">`, whose file is in `dist/` |
| Page 404 | `src/pages/404.astro` exists, and an address that does not exist shows it. GitHub Pages serves `404.html` ([Creating a custom 404 page](https://docs.github.com/en/pages/getting-started-with-github-pages/creating-a-custom-404-page-for-your-github-pages-site)) |
| Social card | Every page has `og:title`, `og:description` and `og:image`, a full `https://` address of an image of `dist/`. To draw a text in it: § 4.3 |
| Rendering on a mobile | At 360 px wide, no page scrolls sideways: home, product, manual with its image, tables, page 404 |
| Product without a poster | Its card, its page and its social card show no broken image (§ 5) |
| Each language | Each page is read in each language: texts, title, button, `<html lang>` (§ 4.2) |
| Organisation README | `profile/README.md` shows the name, the sentence, the pitch and the titles of the sections (§ 3) |
| Name, description and address of the organisation | Set: `gh api --method PATCH /orgs/Acme-Tools -f name='…' -f description='…' -f blog='https://acme-tools.github.io'`. The description has 160 characters at most, and the account is an owner ([Update an organization](https://docs.github.com/en/rest/orgs/orgs#update-an-organization)) |
| Description of each repository | Set, with the address of its page: `gh repo edit Acme-Tools/<repository> --description '…' --homepage '…'` ([Update a repository](https://docs.github.com/en/rest/repos/repos#update-a-repository)) |
| Workflow of the check of the members | Each member has `.github/workflows/zurp-check.yml`, or the step in its CI, and the report no longer says its line is absent (§ 9). seedfault stays without it (§ 8.3) |

What the agent asks the human for:

| Point | Prepared by the agent | Setting | Why the human |
|---|---|---|---|
| Avatar of the organisation | A square image, readable at a small size | `https://github.com/organizations/Acme-Tools/settings/profile` → Upload new picture | GitHub describes this setting only ([Changing your organization's profile picture](https://docs.github.com/en/organizations/collaborating-with-groups-in-organizations/customizing-your-organizations-profile#changing-your-organizations-profile-picture)), and [Update an organization](https://docs.github.com/en/rest/orgs/orgs#update-an-organization) has no parameter for it |
| Social preview of each repository, the site's and `.github` included | One image per repository: PNG, JPG or GIF under 1 MB, 1280 × 640 px | `https://github.com/Acme-Tools/<repository>/settings` → Social preview → Edit → Upload an image | GitHub describes this setting only ([Customizing your repository's social media preview](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/customizing-your-repository/customizing-your-repositorys-social-media-preview)). That no API sets it: *(not verified)* |

## 9. The members

Send the members to their guide, `readme-kit/README.md` of `Acme-Tools/.github`. The kit generates it at
each deployment, from the configuration.

### Contents of the guide

| Subject | Contents |
|---|---|
| Start of a project | Example of a sheet, drawn from the configuration, to copy and fill. Skeleton of a README, to copy |
| Sheet, images and manual, in the assets folder | Fields, required or not, sections, statuses, formats |
| Natures, `kinds` of the sheet: what the project says it is | What each nature requires, from `natures` (§ 11). A requirement not met is a warning of the check, at any status |
| Signal workflow, `.github/workflows/zurp-site.yml` | Copied once, as is. It needs the organisation secret `ZURP_SITE_DISPATCH` (§ 7.4) |
| Workflow of the check, `readme-kit/zurp-check.yml` | Copied once, as is, to `.github/workflows/zurp-check.yml`. It needs no secret. It fetches the check from `Acme-Tools/.github` at each run (§ 7.2) |
| Step of CI, `readme-kit/member-check.yml` | For a member that already has a CI: pasted once in it, in place of the workflow of the check. It fetches the same check |
| Files to attach to a release to be installable, when the site uses the install tool (§ 4.1) | Files, their names, rules of the ESP Web Tools manifest, bench |
| Header and footer of the README | Pasted once. The header is pasted again when the sheet names another image for it (`readmeImage`, else `poster`) |

### Members out of step with the kit

A gap with the kit never fails the build, nor the check of a member.

| Place | Contents |
|---|---|
| `zurp-o-matic/report.md` of `Acme-Tools/.github`, at its end | Every gap of every member, readable without being signed in |
| CI of the member | The gaps of this member, in the same words, as warnings |
| Annotations of the deployment's run | 10 warnings per step at most, GitHub's limit. Past it, the last annotation counts the others and points to `zurp-o-matic/report.md` |

The build looks for the line of the check in the `.yml` and `.yaml` files directly in
`.github/workflows/` and `.gitea/workflows/` of the member. It stops at the first file that holds it.

| Place of the line | Requests to GitHub's API, per member and per build |
|---|---|
| `.github/workflows/zurp-check.yml` | 1 |
| `.gitea/workflows/ci.yml` | 2 |
| Another workflow, or none | 2, plus 1 per folder listed and 1 per other workflow read |

## 10. Updating the engine

1. Note the version installed: the first section of `zurp-o-matic/CHANGELOG.md`, in the folder in place.
2. Replace the folder `zurp-o-matic/` with that of the latest release, hidden files included: the commands of § 2, « Taking the engine », check the new one, delete the old one, and unpack the new one in its place.
3. Check the folder: `node zurp-o-matic/integrity.mjs`.
4. In the [changelog](../CHANGELOG.md) of the new folder, read « Actions » of each version after the one installed, the new one included, from the oldest to the most recent. Do each action whose case is the site's, with the steps below.
5. Compare the version of Node with § 2. Create `.node-version` if the site has none: the step « Setup Node » of the reference reads it.
6. Compare the npm dependencies with § 2. Declare in the site's `package.json` each one added or changed.
7. Run `npm install`, then commit `package.json` and `package-lock.json`.
8. Compare `zurp-o-matic/setup/deploy.yml` with the site's `.github/workflows/deploy.yml`. Copy each step of the engine added or changed, and keep the site's own checks at their place.
9. Check the configuration: `node zurp-o-matic/config.mjs org`. Correct each key it names: unknown, missing or ill-formed.
10. Run the engine's suite from the root of the site: `node --test zurp-o-matic/test/*.test.mjs`. It proves the new version on the site's Node and `package-lock.json`.

| Case | Result |
|---|---|
| No `CHANGELOG.md` in the folder in place | The version installed is `v1.0.1` or earlier. If it is not known, read the actions from `v1.0.0` on |
| File of the folder modified, added or missing | `integrity.mjs` fails and names it. The deployment runs this check before the build, and stops |
| Correction made in the folder | Lost at the next update |
| Git set to rewrite the line endings (`core.autocrlf=true`) | No effect on the folder: its `.gitattributes` keeps its bytes. The site adds nothing |
| `.gitattributes` of the folder, a hidden file, not copied | `integrity.mjs` fails and names it |
| `zurp-o-matic.yml` | Not replaced: it is outside the folder |

When to run the two checks between updates: § 5.

## 11. Reference: every key of the configuration

`zurp-o-matic.yml` is a mapping of the keys below. `members.assets` is the key `assets` of the mapping
`members`.

| Rule | Effect |
|---|---|
| Key not listed here | Refused |
| « Required » | Within its section: the keys of an optional section are read only when the section is written |
| Paths of `files` | Relative to the folder of `zurp-o-matic.yml` |

| Key | Required | Default | Meaning |
|---|---|---|---|
| `org` | yes | — | GitHub organisation. Its public repositories that hold a sheet are the members |
| `site` | yes | — | URL of the site, `https://`, without query or fragment. A trailing `/` is dropped. Used for Astro's `site` and for every URL of the site in the README kit |
| `siteRepo` | no | `<org>/<org>.github.io` when `site` is `https://<org>.github.io`; none otherwise | Repository of the site, `owner/name`, to which the members send their signal. When it is unknown, the kit writes no signal workflow, and says so |
| `reservedSlugs` | yes | — | Slugs no member may have: the folders of the site's own pages. `[]` for none. A member whose slug (name of its repository in lower case) is listed is left out and reported |
| `orgReadmeRepo` | yes | — | Name of the repository of the organisation README, in the organisation: `.github` (§ 7.2). The kit, the snapshot and the report are published there. The next build compares itself with that snapshot |
| `strict` | no | `false` | `true`: the build fails on the problems that § 5 marks as a failure, such as a member or a field left out, or a section out of the vocabulary. `false`: the site publishes what it finds, and reports |
| `members` | yes | — | Where a member repository keeps what the engine reads: the three keys below. Each is one name, without `/` |
| `members.assets` | yes | — | Folder of a member repository that the engine reads |
| `members.sheet` | yes | — | File of the sheet, in `members.assets`. A repository without it is not a member |
| `members.manual` | yes | — | Folder of the manual, in `members.assets` |
| `vocabulary` | yes | — | Words of the catalog: the three lists below, none of them empty. Their titles are the site's |
| `vocabulary.sections` | yes | — | Sections of the catalog, in their order. Any text (`Homologation`, `Test benches`), without a space at either end. Two sections cannot differ only by their case. The `section` of a sheet is recognised whatever its case, and the product carries it as written here. Another text is published as the sheet writes it, after the sections of this list, and reported |
| `vocabulary.statuses` | yes | — | Statuses of a sheet, `status`. Same rules as `vocabulary.sections`: any text, no two that differ only by their case, recognised whatever its case, carried as written here. Another text is published as the sheet writes it, and reported |
| `vocabulary.manualTabs` | yes | — | Names of the files of a manual that the site shows as tabs, in their order. Each is an identifier, used as a file name and as an anchor: lower case letters, digits, `-` and `_`, a letter first. Used by the guide of the members. The engine delivers every file of a manual, whatever its name |
| `readmeKit` | no | none: products listed by section only | Groups of products given to the template `org-readme.md` of the organisation (§ 3): the two keys below. The engine's template shows only the list by section |
| `readmeKit.releasedStatus` | no | none | Status of `vocabulary.statuses`, written as it is there. The template gets the products of that status in a list of their own, by section. The report lists apart the requirements of a nature not met at that status |
| `readmeKit.futureSection` | no | none | Section of `vocabulary.sections`, written as it is there. The template gets its products in a list of their own, without those of `readmeKit.releasedStatus` |
| `sheetFields` | yes | — | Fields of a sheet that the organisation adds to the engine's, in the order of a product: `<name>: { type, optional?, … }`, described below. `{}` for none. A field of a sheet that is neither the engine's nor declared here is ignored and reported, and the product is published |
| `projectSummary` | no | none: no text under the name of a project | Name of the field of `sheetFields`, of type `text`, that the engine's template shows under the name of each project in the organisation README (§ 3), in every language it is written in. A project without that field has no such line. A name that is not in `sheetFields`, or of another type, is refused |
| `artifacts` | no | none: no file attached to a release is read | Files attached to a release that the engine reads: the two keys below |
| `artifacts.kinds` | yes (when `artifacts` is written) | — | Kinds of file, `<kind>: { match, fetch }`, described below |
| `artifacts.select` | yes (when `artifacts` is written) | — | Kinds that select the release read: the latest release that carries a file of one of them. At least one when there is a kind |
| `repoFiles` | no | `[]`: none | Files of a member repository that the engine reads, by their path from its root. Each is delivered as its text, or as none when absent |
| `natures` | no | the engine's: `hardware`, `firmware`, `software`, `web`, `custom`, none requiring anything | What each nature a project may declare requires, and the natures the organisation adds, described below |
| `files` | yes | — | Files of the site that the engine reads: the keys below. It reads no other |
| `files.simulator` | yes | — | Folder of the imitation repositories of the offline build (§ 5) |
| `files.readmeKitTemplates` | no | none: the engine's templates | Folder of the organisation's templates of the README kit, and of its `kit.yml` (§ 3) |
| `files.readmeKitSiteTexts` | no | none | YAML file of the site's texts, described below |
| `files.readmeKitSections` | no | none: a section is titled by its identifier | YAML file of the titles of the sections: `sections`, a list of `{ id, title }`. A section without a title there, in the vocabulary or not, is titled by its identifier, and the kit says so |
| `files.readmeKitPitch` | no | none | Markdown file, with a front matter, of the pitch of the organisation README, shown under its header (§ 3). Also given to the template `org-readme.md` of the organisation, as `pitch` |
| `files.dist` | yes | — | Folder of the built site (Astro's `dist`). Every URL of the site that the kit cites must be a file of it |
| `files.interpretation` | no | none: the engine delivers what it reads | Module of the site that interprets what was read (§ 3). The engine imports no other module of the site |

### The site's texts, `files.readmeKitSiteTexts`

| Key of the file | Use |
|---|---|
| `name`, `tagline`, `signature` | Texts of the organisation README: its title, the sentence under it, its last line (§ 3). Also given to the template `org-readme.md` of the organisation, under these names |
| `affiliation` | In `signature`, `{{name}}` and `{{affiliation}}` are replaced by the values of these two keys |
| `product.manual.tabs` | List of `{ id, title, holds }`: title and contents of each tab of `vocabulary.manualTabs`, for the guide of the members. When the list is written, a tab without them is titled by its identifier, and the kit says so |

### The fields of a sheet, `sheetFields`

| Key of a field | Types | Value |
|---|---|---|
| `type` | All | Required. `text`, `number`, `list` or `opaque` (`zurp-o-matic/catalog/fields.mjs`) |
| `optional` | All, except in `items` | `true` for an optional field. By default, the field is required |
| `pattern` | `text` | Optional. Regular expression that the text matches |
| `means` | `text` | Optional. What the pattern means, for the messages |
| `items` | `list` | Required. Declaration of each item, of any type but `opaque` |

| Field in a sheet | Result |
|---|---|
| Required, missing | Reported as expected. The product is published without it |
| Optional, missing | Nothing is reported |
| Not of its type, required or not | Left out and reported. The product is published |
| Type `opaque` | Passed on as written: the interpretation module judges it |
| Written by language (§ 4.2), a mapping of language tags | Accepted when each value is of the field's type (`zurp-o-matic/catalog/languages.mjs`) |
| Type `opaque`, a mapping | Written by language when every key is a language tag. Otherwise, the mapping is the value |
| Field of the engine | Written once, without a language |

```yaml
sheetFields:
  accent: { type: text, pattern: '^#[0-9a-fA-F]{6}$', means: 'a #rrggbb colour' }
  description: { type: list, items: { type: text } }
  measurements: { type: opaque, optional: true }
```

### The kinds of file, `artifacts.kinds`

The name of a kind is an identifier: lower case letters, digits, `-` and `_`, a letter first.

| Key of a kind | Value |
|---|---|
| `match` | Name of a file attached to a release, without `/`. `*` stands for one character or more |
| `fetch` | `download`: the engine downloads the file. `link`: the engine gives its URL only |

```yaml
artifacts:
  kinds:
    firmware: { match: '*.fw', fetch: download }
    archive: { match: '*.tar.gz', fetch: link }
  select: [firmware]
```

### The natures, `natures`

A nature is an identifier that holds `requires`, a list of requirements. The engine's natures require
nothing, because the engine does not know the names of your manual: write each requirement here, in the
names of your vocabulary.

| Name in `natures` | Result |
|---|---|
| `hardware`, `firmware`, `software`, `web` | The engine's nature gets these requirements |
| `custom` | Refused. This nature of the engine requires only its label, and is not redefined |
| Another name | Nature of the organisation, added after the engine's |
| `natures` not written | A member declares its natures, and no requirement is ever « not met » |

| Requirement | Met by | Accepted value |
|---|---|---|
| `{ manual: <name> }` | A file of the manual of that name, not empty | Name of `vocabulary.manualTabs`. Another name is kept, with a warning in the build log that names the nature, the file and the tabs: the site shows no tab for the page it asks for |
| `{ field: <name> }` | The field, present in the sheet | Field of the engine or of `sheetFields` |
| `{ repoFile: <path> }` | The file, present in the repository | File of `repoFiles` |
| `{ anyOf: [ … ] }` | One of the requirements of the list | Two requirements or more |

The header of `zurp-o-matic/catalog/natures.mjs` describes these forms.

With the vocabulary of § 3 (`manualTabs: [overview, assembly, setup, usage]`) and `repoFiles: [NOTICE.txt]`:

```yaml
natures:
  hardware: { requires: [{ manual: assembly }] }                               # a file of the manual
  firmware: { requires: [{ manual: setup }, { field: basedOn }] }              # and a field of the sheet
  software: { requires: [{ anyOf: [{ manual: usage }, { field: docs }] }] }    # one of the two
  web: { requires: [{ field: url }] }
  kit: { requires: [{ repoFile: NOTICE.txt }] }                                # the organisation's own nature
```
