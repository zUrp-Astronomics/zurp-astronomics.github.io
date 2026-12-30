# Mettre en place zurp-o-matic dans une organisation GitHub

**Date** : 2026-12-05
**Dernière révision** : 2026-12-30
**Statut** : actif — la mise en place du moteur, d'une organisation GitHub vide à un site en ligne, en français
**Référencé par** : `zurp-o-matic/setup/README.md` (sa version anglaise), le `README.md` du dépôt du moteur, son manuel français (`9_Assets/manual/setup.fr.md`)

[English](README.md) · **Français**

Ce guide mène une organisation GitHub de rien à un site en ligne, construit à partir de ce que
déclare chacun de ses dépôts membres, avec le README de l'organisation, le snapshot de son catalogue
et le rapport de son dernier build tenus à jour à chaque déploiement. Il s'adresse à qui met en
place le site d'une organisation ; ce que fait chaque dépôt membre se trouve dans le guide que le
moteur génère pour les membres (§ 9).

Les exemples prennent une organisation fictive, `Acme-Tools`, dont le site est
`https://acme-tools.github.io`. Remplacez-les par les vôtres.

Le moteur dit comment faire ; il ne décide pas pour vous. Où le site est hébergé et comment les deux
jetons sont émis (un jeton d'accès personnel, une GitHub App) relèvent du choix de votre organisation :
ce guide nomme les options, et le workflow de référence suppose GitHub Pages et deux secrets.

## Sommaire

1. [Ce que vous obtenez](#1-ce-que-vous-obtenez)
2. [Le dépôt du site et le moteur](#2-le-dépôt-du-site-et-le-moteur)
3. [La configuration de l'organisation](#3-la-configuration-de-lorganisation)
4. [Brancher le moteur dans le site Astro](#4-brancher-le-moteur-dans-le-site-astro)
5. [Le build hors ligne, la porte de publication, le mode strict](#5-le-build-hors-ligne-la-porte-de-publication-le-mode-strict)
6. [Le workflow de déploiement](#6-le-workflow-de-déploiement)
7. [GitHub : Pages, le dépôt `.github`, les deux jetons](#7-github--pages-le-dépôt-github-les-deux-jetons)
8. [Le premier déploiement, et comment le vérifier](#8-le-premier-déploiement-et-comment-le-vérifier)
9. [Les membres](#9-les-membres)
10. [Mettre à jour le moteur](#10-mettre-à-jour-le-moteur)
11. [Référence : chaque clé de la configuration](#11-référence--chaque-clé-de-la-configuration)

## 1. Ce que vous obtenez

Trois sortes de dépôts de l'organisation, chacune avec sa part :

- **le dépôt du site** — un site Astro, le dossier du moteur `zurp-o-matic/` à sa racine, la
  configuration de l'organisation `zurp-o-matic.yml` à côté, et le workflow de déploiement
  `.github/workflows/deploy.yml` (la référence est [`deploy.yml`](deploy.yml), à côté de ce guide).
  À chaque déploiement, il lit sur GitHub chaque dépôt public de l'organisation, construit le site,
  le déploie sur GitHub Pages, puis publie le kit README ;
- **le dépôt du README de l'organisation**, `Acme-Tools/.github`, public — GitHub affiche son
  `profile/README.md` sur la page de l'organisation. Chaque déploiement y écrit, et seulement là :
  `profile/README.md`, `readme-kit/` (le guide des membres, l'en-tête du README de chaque membre, le
  pied de page commun, le workflow de signal, l'étape de CI du contrôle d'un membre, l'exemple de
  fiche et le squelette de README dont part un nouveau membre, et, dans `readme-kit/check/`, ce
  contrôle et la configuration qu'il lit), ainsi que `zurp-o-matic/snapshot.json` et
  `zurp-o-matic/report.md` (le catalogue que ce déploiement a publié, et le rapport de son build ;
  le build suivant se compare à ce snapshot) ;
- **les membres** — chaque dépôt public qui tient une fiche. Chacun garde sa fiche et ses assets, un
  workflow de signal qui prévient le site quand ils changent, et une étape dans sa CI qui le contrôle
  tel que le build le lira.

Ce qui circule entre eux : un membre change (une release, ou un fichier que le build lit de lui : ses
assets, sa licence, son README…) → son workflow de signal envoie l'événement `zurp-catalog` au dépôt
du site avec le secret d'organisation `ZURP_SITE_DISPATCH` → le déploiement du site relit
l'organisation, déploie, et pousse le kit, le snapshot et le rapport dans `Acme-Tools/.github` avec
le secret `README_SYNC_TOKEN`. Un rebuild quotidien rattrape un signal perdu.

## 2. Le dépôt du site et le moteur

**L'hébergement.** La référence déploie sur GitHub Pages. Le cas le plus simple est le site Pages de
l'organisation elle-même : un dépôt nommé `<org>.github.io` (`Acme-Tools/acme-tools.github.io`), servi
à `https://acme-tools.github.io` ; le moteur en déduit alors seul le dépôt du site (`siteRepo`,
§ 11). Un site servi depuis un autre dépôt, ou par un autre hébergeur, déclare `siteRepo`, et un
hébergeur autre que Pages remplace le job `deploy` du workflow par le sien.

**Le moteur.** Copiez le dossier `zurp-o-matic/` en entier à la racine du site, à côté de
`package.json`. N'en modifiez jamais un fichier : c'est la version installée, et
`node zurp-o-matic/integrity.mjs` refuse un dossier qui diffère de son manifeste
(`zurp-o-matic/SHA256SUMS`) — le déploiement le lance avant de rien construire (§ 10). Tout ce qui est
à l'organisation vit hors de lui : `zurp-o-matic.yml`, et les fichiers du site que cette configuration
nomme.

**Node et les dépendances npm.** Le moteur tourne sur Node 24 ou plus récent. Il n'importe que des
modules `node:`, le module du site que nomme sa configuration (`files.interpretation`), et ces paquets
npm, que le site déclare dans son propre `package.json` (le moteur n'en a aucun) et verrouille dans
son `package-lock.json` :

| Paquet | Version avec laquelle le moteur est développé | Ce que le moteur en fait |
|---|---|---|
| `astro` | `^7.3.5` | la collection de contenu et son schéma (`astro/zod`) |
| `esbuild` | `0.28.2` | le kit README emballe le contrôle d'un membre en un seul fichier (`zurp-o-matic/member-check/bundle.mjs`) |
| `github-slugger` | `^2.0.0` | les ancres que GitHub donne aux titres des manuels (§ 4.4) |
| `js-yaml` | `^4.3.2` | la configuration, les fiches, les textes du kit |
| `markdown-it` | `^14.3.2` | les titres des manuels, lus et jamais rendus (§ 4.4) |
| `mustache` | `4.2.0` | les gabarits du kit README — une version exacte, celle du fichier de verrou : la garde du kit s'appuie sur ses entrailles |
| `sharp` | `^0.35.5` | les affiches et les images des manuels ; un texte posé dans une image, quand le site en dessine une (§ 4.3) |
| `esp-web-tools` | `10.4.0` | l'outil d'installation (§ 4.1) : ESP Web Tools, emballé par le build dans une page qui propose une installation ESP — une version exacte, `ESP_WEB_TOOLS_VERSION` de `zurp-o-matic/install/install.mjs` : les manifestes des membres sont validés contre elle, et la suite du moteur vérifie l'épinglage |

`esbuild` n'est pas facultatif : sans lui, le kit README s'arrête, et rien n'est publié. Le contrôle
emballé dépend de l'`esbuild` du fichier de verrou ; un site qui l'épingle exactement publie le même
contrôle à chaque déploiement.

Le `package.json` du site a aussi un script `build` qui construit le site (`astro build`) : le
déploiement lance `npm run build`.

**La version de Node, `.node-version`.** Créez le fichier `.node-version` à la racine du site, à côté
de `package.json`, et commitez-le. Il tient en une ligne, la version exacte de Node avec laquelle le
site est construit et testé — majeur, mineur et correctif, par exemple :

```
24.22.3
```

Elle doit satisfaire le minimum du moteur, Node 24. Écrivez les trois nombres : `24` seul serait le
dernier Node 24 au jour du déploiement, pas celui avec lequel vous avez testé. Le déploiement lit ce
fichier (§ 6, l'étape « Setup Node ») et installe cette version ; aucune version n'est écrite dans le
workflow, et sans le fichier le déploiement échoue avant de rien construire. Pour changer de Node,
changez ce fichier.

**Ce que git ignore.** Ajoutez au `.gitignore` du site : `dist/`, `.astro/`, `node_modules`, et
`.zurp-catalog/` — le dossier où le build écrit ce qu'il a lu (le snapshot `remote.json`, les
affiches, le rapport `report.md`, le kit README `readme-kit/`).

## 3. La configuration de l'organisation

Écrivez `zurp-o-matic.yml` à la racine du site. Il tient chaque valeur de l'organisation dont se sert
le moteur, et le moteur refuse un fichier dont une clé est inconnue, manquante ou mal formée, en les
nommant chacune. Chaque clé est décrite au § 11. Un point de départ :

```yaml
org: Acme-Tools
site: https://acme-tools.github.io
reservedSlugs: []
orgReadmeRepo: .github
strict: false

members:
  assets: hardware          # le dossier d'un dépôt membre que lit le moteur
  sheet: product.yml        # la fiche, dans ce dossier : un dépôt qui n'en a pas n'est pas un membre
  manual: manual            # le manuel, dans ce dossier

vocabulary:
  sections: [tools, lamps, homologation, future]   # homologation : la section de seedfault (§ 8.1)
  statuses: [draft, future, done, released]        # released : son statut
  manualTabs: [overview, assembly, setup, usage]   # les quatre fichiers de son manuel (§ 8.3)

sheetFields:
  tagline: { type: text }
  description: { type: list, items: { type: text } }
  basedOn: { type: text, optional: true }

files:
  simulator: catalog-simulator
  dist: dist
```

Pour la vérifier : `node zurp-o-matic/config.mjs org` affiche l'organisation, `site` l'URL du site,
`org-readme-repo` le dépôt du README de l'organisation (`Acme-Tools/.github`) — le déploiement lit ce
dernier à cet endroit.

Deux parties de la configuration sont facultatives, et chacune est un fichier du site que la
configuration nomme :

- **l'interprétation de l'organisation** (`files.interpretation`) : un module du site qui dit ce que
  signifient les fichiers que lit le moteur — les fichiers joints à une release (`artifacts`), les
  fichiers de la racine d'un membre (`repoFiles`) —, les valeurs de son domaine que montre le guide
  des membres, et, s'il en veut un, son propre ordre des produits à l'intérieur d'une section. Sans
  lui, le moteur livre ce qu'il lit, tel qu'il le lit. Son contrat est l'en-tête de
  `zurp-o-matic/catalog/interpretation.mjs` ;
- **les gabarits du kit README de l'organisation** (`files.readmeKitTemplates`) : un dossier où un
  gabarit du même nom qu'un de ceux du moteur (`zurp-o-matic/readme-kit/`) remplace celui-là, et
  seulement celui-là ; un `kit.yml` y donne de courts textes à chaque gabarit. Sans lui, le kit est
  celui du moteur, en anglais. Un kit dans une autre langue, ce sont les gabarits du moteur traduits,
  dans ce dossier. Ce que reçoit chaque gabarit est dit dans son front matter, et dans l'en-tête de
  `zurp-o-matic/readme-kit.mjs` : chacun reçoit les natures d'un projet, résolues depuis `natures`,
  chacune avec ses exigences (`natures`), et le statut que publie l'organisation
  (`releasedStatus`), auquel une exigence non remplie est le constat le plus grave des natures —
  un avertissement du contrôle d'un membre malgré tout —, et un guide de l'organisation montre d'après
  eux ce qu'exige chaque nature, jamais à la main. Un champ qu'un membre écrit par langue (§ 4.2),
  le kit l'écrit dans chaque langue : `{{tagline}}` donne chaque langue du champ, dans l'ordre où la
  fiche les écrit, jointes par ` / ` (`The sentence / La phrase`), une liste parcourt les éléments de
  chaque langue ; `{{#inLang}}fr|…{{/inLang}}` écrit les champs qu'il contient dans cette seule
  langue — ou dans la première langue qu'a un champ, quand il n'a pas celle-là. Un README n'a aucun
  lecteur dont la langue soit connue : le kit n'en choisit aucune. Un champ écrit une seule fois
  s'écrit comme avant.

## 4. Brancher le moteur dans le site Astro

Le moteur ne rend rien : les pages sont celles du site. Il donne au site une collection de contenu,
et un rapport à la fin de chaque build. Deux fichiers du site le branchent.

**`src/content.config.ts`** déclare la collection des produits avec le loader et le schéma du
moteur :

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

**`astro.config.mjs`** prend l'URL du site dans la configuration et écrit le rapport du catalogue une
fois le build terminé — dans le journal du build, dans le résumé du job sur GitHub Actions, et dans
`.zurp-catalog/report.md`, que publie le déploiement. Sans ce hook, pas de rapport, et le déploiement
s'arrête quand il le cherche :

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

Les pages lisent la collection — ou le catalogue entier dans l'ordre d'affichage, comme le lisent les
scripts d'après le build : `assembleCatalog` de `zurp-o-matic/catalog/assemble.mjs`. Chaque URL du
site que cite le kit README doit être un fichier du site construit : le déploiement le vérifie
(`zurp-o-matic/kit-urls.mjs`).

**Le tampon de build.** Une page qui dit de quoi elle a été construite — un pied de page avec le jour
du build et le commit publié, un lien vers le moteur — le lit dans `buildStamp()` de
`zurp-o-matic/build-stamp.mjs` (son en-tête en dit chaque règle). Le moteur donne les données ; leur
place, leur apparence et les mots qui les entourent sont ceux du site. Il rend un objet figé :

- `engine` : le nom du moteur, `zurp-o-matic` ;
- `page` : l'adresse publique de la page du moteur (en https, finissant par `/`) — un fait du moteur,
  le même pour tous les sites, pas une clé de la configuration ; un site dont le catalogue contient
  le moteur peut lier plutôt sa propre page de celui-ci ;
- `date` : le jour du build en UTC, `AAAA-MM-JJ` ;
- `commit` : le commit du site construit, en entier (40 ou 64 caractères hexadécimaux) —
  `GITHUB_SHA` quand il a cette forme (sur GitHub Actions, le commit que construit le déploiement),
  sinon ce que `git rev-parse HEAD` lit à la racine du site, sinon `null` : jamais une valeur
  inventée ;
- `rev` : ses 7 premiers caractères, ou `null` sans commit.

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

Il est lu une fois par processus — le premier appel lit l'horloge, l'environnement et git, et chaque
appel suivant reçoit le même objet (toutes les pages d'un build montrent une seule date, `astro dev`
le jour de son lancement) — depuis le répertoire courant, la racine du site, sauf si
`buildStamp({ root })` la nomme. `builtCommit()` et `shortRev()` du même module donnent le commit
seul, à un script joué après le build (un contrôle de `dist/`) ; le module n'importe que `node:`, il
tourne donc sans les paquets du site. Rien d'autre du moteur ne porte le tampon : le snapshot, le
rapport et le kit README restent sans date ni commit du build, et ne changent que quand le catalogue
change.

### 4.1 L'outil d'installation (facultatif)

Un site qui propose d'installer ce que publient ses membres — un firmware ESP flashé depuis le
navigateur avec ESP Web Tools, un banc web qui pilote la carte par Web Serial, un `.hex` STM32 ou un
`.img.xz` Raspberry Pi à télécharger — se sert de l'outil d'installation du moteur,
`zurp-o-matic/install/`. Les règles sont celles de l'outil : le contrat avec les membres, la release
lue, la validation du manifeste ESP Web Tools et de ses familles de puces, le choix du banc, les
chemins dans `dist/` (chaque dossier versionné par son contenu), les fichiers que servent les routes,
la garde de `dist/`. Son en-tête, `zurp-o-matic/install/install.mjs`, dit chacune et pourquoi. Le site
ne décide que de trois choses : s'il montre l'installation, où, et avec quels textes et quel style.
Ce qu'un membre joint à une release est dit par le guide des membres (§ 9), d'après la configuration.

Ce dont le site a besoin :

1. **Le paquet npm `esp-web-tools`**, à la version exacte du tableau du § 2, dans son `package.json`
   et son fichier de verrou.
2. **Les sortes d'artefact que lit l'outil**, dans `artifacts` de `zurp-o-matic.yml`, exactement comme
   ci-dessous (`INSTALL_ARTIFACTS` de `zurp-o-matic/install/install.mjs`) ; des sortes propres à
   l'organisation peuvent se tenir à côté. Déclarées autrement, le kit README s'arrête en nommant
   chaque différence — et la garde du site peut dire la même chose après le build
   (`installArtifactProblems`) :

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

3. **L'interprétation** (§ 3) appelle `readInstall` : ses problèmes rejoignent le rapport (mode strict
   compris), les noms qu'elle publie marquent les artefacts, et `install` est ce que lisent les pages.
   Le site rappelle la même fonction quand il rend, avec les octets lus à côté du snapshot
   (`artifactFile` de `zurp-o-matic/catalog/loader.mjs`), pour que chaque produit de ses pages porte
   `install` :

   ```js
   import { readInstall } from '../../zurp-o-matic/install/install.mjs';

   export function interpret(product, { bytes }) {
     const { install, problems, published } = readInstall(product, { bytes });
     return { fields: { install }, problems, published };
   }
   ```

4. **Deux routes** servent les fichiers, qu'une page montre l'installation ou non :
   `src/pages/[slug]/firmware/[id]/[file].ts` et `src/pages/[slug]/bench/[id]/[file].ts`, chacune les
   chemins et la réponse de `zurp-o-matic/install/routes.mjs` (`firmwarePaths`, `benchPaths`,
   `installFileResponse`) sur les produits que lisent les pages :

   ```ts
   import type { APIRoute } from 'astro';
   import { getCatalog } from '../../../../data/catalog'; // les produits du site, chacun avec `install`
   import { firmwarePaths, installFileResponse } from '../../../../../zurp-o-matic/install/routes.mjs';

   export async function getStaticPaths() {
     return firmwarePaths(await getCatalog());
   }

   export const GET: APIRoute<{ sha256: string; type: string }> = ({ props }) => installFileResponse(process.cwd(), props);
   ```

5. **La garde de `dist/`**, dans le contrôle propre du site après le build :
   `installDistProblems(distDir, products)` de `zurp-o-matic/install/check-dist.mjs` — les dossiers de
   chaque produit, à l'octet près, aucun banc égaré ; et, sur chaque page de produit quand le site
   montre l'installation, `installBlockProblems(html, product, { distDir })` : le bloc, son ancre, un
   paragraphe qui dit le tag installé, le bouton et son script, le banc, les liens de téléchargement et
   leurs URL — jamais les mots du bloc, qui sont ceux du site.
6. **La page, quand elle montre l'installation.** `installPage(product)` donne null, ou les attributs
   de chaque élément que lit la garde : le bloc (`#install`), le `<esp-web-install-button>` et le
   bouton qu'il contient, chaque lien de téléchargement, le bouton du banc, son lien « nouvel onglet »,
   son dialogue et son cadre. La page les étale sur ses propres éléments, avec ses textes, ses classes
   et sa mise en page ; le composant qui tient le bouton charge ESP Web Tools, et un script de la page
   ouvre le dialogue du banc :

   ```astro
   <esp-web-install-button {...view.esp.element}>
     <button {...view.esp.activate} class="install-button">{texts.button}</button>
   </esp-web-install-button>
   <script>
     import '../../zurp-o-matic/install/esp-web-tools.mjs';
   </script>
   ```

   ```astro
   <script>
     import { openBenchDialogs } from '../../../zurp-o-matic/install/bench-dialog.mjs';
     openBenchDialogs(document);
   </script>
   ```

   Les messages d'un navigateur qui ne peut pas installer sont ceux d'ESP Web Tools : la page ne
   remplit que son slot `activate` (`zurp-o-matic/install/esp-web-tools.mjs`).

### 4.2 Les langues

Un membre peut écrire un champ de votre organisation (`sheetFields`) une seule fois, ou une fois par
langue — un mapping des tags de langue vers sa valeur ; son manuel est déjà un fichier par nom et par
langue (`<name>.<lang>.md`). Le moteur ne connaît aucune langue et n'en préfère aucune : il livre
chaque langue telle qu'elle est écrite, et une valeur écrite une seule fois sans langue. Une page
montre à chaque lecteur la langue qu'il lit, avec le mécanisme du moteur, `zurp-o-matic/lang/page.mjs`
(son en-tête dit chaque règle) ; le kit README écrit chaque langue (§ 3). La règle, celle de
l'humain : les sources portent leur langue, le navigateur publie la sienne, la page montre ce qu'elle
a et ce qui correspond —

1. la langue que le lecteur a choisie avec le bouton, quand la page l'a (gardée d'une page à l'autre,
   et d'une visite à la suivante) ;
2. sinon la première langue du navigateur (`navigator.languages`) que la page a — `fr-FR` est `fr` ;
3. sinon la langue par défaut du site : **votre choix, donné au mécanisme** là où vous l'appelez — le
   moteur n'en a aucune, et la configuration n'a pas de clé pour elle.

Un contenu que la page n'a pas dans cette langue montre une langue qu'il a : aucun contenu ne
disparaît faute d'une traduction, et rien ne dit qu'il en manque une. Sans JavaScript, la page montre
la langue par défaut, ou la première langue d'un contenu. Le mécanisme ne donne aucun composant : la
place, l'aspect et les textes du bouton sont ceux du site. Ce que fait le site :

1. **Chaque contenu écrit par langue**, avec `langVersions(value, defaultLang)` : null pour une valeur
   écrite une seule fois (rendez-la telle quelle) ; sinon `group`, les attributs de l'élément qui tient
   les versions, et `versions`, une par langue, chacune avec sa `value` et ses `attrs`, que prend
   l'élément de cette version, enfant direct du groupe. Un champ d'un produit, les fichiers d'un même
   nom d'un manuel (`Object.fromEntries(files.map((f) => [f.lang, f]))`) et un texte du site écrit
   ainsi suivent le même chemin :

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

2. **Un attribut écrit par langue** (l'`alt` d'une image), avec `langAttributes({ alt },
   defaultLang)` : sa valeur sans JavaScript, les autres appliquées par le script.
3. **Une sortie qui ne peut pas changer avec le lecteur** — un `<meta>`, une image dessinée au
   build — prend `fixedValue(value, defaultLang)` : la langue par défaut, ou la première qu'a la
   valeur. Jamais le mapping lui-même.
4. **La tête de chaque page**, après son `<title>` : `langHead({ langs, defaultLang, titles })` donne
   le texte d'un `<style>` (les versions cachées sans JavaScript) et d'un `<script>` en ligne, qui
   choisit la langue et l'applique avant le premier affichage — rien n'est montré dans une langue pour
   être remplacé par une autre — et branche le bouton. `langs` est chaque langue que tient la page
   (`pageLangs(values)`, d'après les valeurs qu'elle montre) ; `titles`, le titre de la page par
   langue, quand elle en a un :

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

5. **Le bouton** : des éléments à vous, un par langue de la page, chacun
   `data-lang-choice="<lang>"` (un clic la choisit ; le script pose `aria-pressed`), ou un
   `<select data-lang-select>` dont les options sont les langues. Changer de langue ne fait aucune
   requête — chaque langue est déjà dans la page —, pose `<html lang>` et le titre, et garde le
   choix ; un stockage bloqué (une fenêtre privée) ne casse rien : la page se replie sur la règle.

### 4.3 Un texte dans une image (facultatif)

Un site qui dessine une image au build — une carte de partage, une signature pour les README, une
affiche provisoire — pose chaque ligne de son texte avec `textLine` du moteur,
`zurp-o-matic/text-line.mjs` (son en-tête dit comment elle marche), et met le résultat dans son image.
Ce qu'on dessine, et avec quelle police, est au site : le moteur ne livre aucune police.

```js
import sharp from 'sharp';
import { textLine } from '../../zurp-o-matic/text-line.mjs';

// `product.name` est un texte d'un membre : un caractère absent de la police ôte la ligne, pas le site.
const name = await textLine(product.name, {
  fontFile: 'src/assets/fonts/Title-Bold.ttf', // un fichier .ttf ou .otf du site, sa licence à côté
  size: 64, // px
  colour: '#f4ead0', // #rgb ou #rrggbb
  maxWidth: 600, // px, facultatif : une ligne plus large est réduite, jamais coupée
  spacing: 2, // px, facultatif : ajoutés entre les lettres
}).catch((error) => {
  if (!error.missingCharacters) throw error; // toute autre erreur arrête le build
  console.warn(`card of ${product.slug}: drawn without its name — ${error.message}`);
  return null;
});
const lines = name ? [{ input: name.data, left: 40, top: 40 }] : [];
const card = await sharp(background).composite(lines).png().toBuffer();
```

Elle rend `data`, un PNG transparent coupé à l'encre du texte, avec sa largeur `width` et sa hauteur
`height`. Le texte est pris tel qu'il est écrit, `&`, `<` et `>` compris ; une ligne par appel. Un chemin
relatif part du répertoire courant, la racine du site pendant un build. Une police variable est dessinée
dans son instance par défaut.

**Le piège qu'elle évite.** Pour un texte, `sharp` trouve la police par son nom, pas par le fichier : un
nom mal lu (« Condensed » ou « ExtraBold » pris pour un style) ne désigne aucune police, et la machine met
une des siennes à la place, sans erreur. Sur une machine sans autre police, l'image est juste : le défaut
ne se voit qu'une fois en ligne. `textLine` ne prend aucun nom, seulement le fichier, et elle échoue en
nommant le fichier — donc, sauf si le site attrape l'erreur, le build s'arrête, et le site en ligne reste
tel qu'il est — quand le fichier est absent ou n'est pas une police, quand il n'a pas de glyphe pour un
caractère du texte, et quand le texte est sorti dans une autre police.

**Un texte du site, un texte d'un membre.** Un texte que le site écrit lui-même se dessine sans `catch` : un
caractère absent de sa police est une faute du site, à corriger avant de publier. Un texte qu'un membre
écrit dans sa fiche, comme `product.name`, peut contenir n'importe quel caractère, un emoji compris, et ne
doit pas empêcher la publication de toute l'organisation. L'erreur d'un caractère sans glyphe a une
propriété `missingCharacters`, la liste de ces caractères ; aucune autre erreur de `textLine` ne l'a.
L'exemple ci-dessus la lit : il dessine la carte sans la ligne, le dit dans le journal du build, et laisse
toute autre erreur — une autre police, un fichier absent — arrêter le build. Ce que devient l'image est au
choix du site : sans la ligne, avec un autre texte, ou pas d'image du tout.

### 4.4 Les liens et les titres d'un manuel (facultatif)

Un membre écrit les liens de son manuel pour GitHub, où il le relit : `setup.en.md#wiring`, `#wiring`,
`../../README.md`. Sur vos pages, ils doivent mener au même endroit. Deux fonctions de
`zurp-o-matic/catalog/manual-links.mjs` (son en-tête dit chaque règle) disent ce qu'ils désignent,
depuis le catalogue déjà lu, sans requête ni lecture de fichier.

**Ce que le moteur donne.** `manualLink(product, from, href)` dit ce que désigne le lien `href`, écrit
dans le fichier `from` du manuel (son chemin, `files[].file`). Son `kind` est l'un de ces cinq :

| `kind` | Ce que le lien désigne | Ce qui vient avec |
|---|---|---|
| `manual` | un fichier du manuel livré par le moteur ; le fichier où le lien est écrit, quand le lien n'a pas de chemin (`#wiring`, `?plain=1`, `#`, ou vide) | `name`, `lang`, `path`, `section`, `sectionFound`, `url` |
| `manual-absent` | un fichier du manuel que le moteur n'a pas livré : un nom `<name>.<lang>.md`, directement dans le dossier du manuel | `name`, `lang`, `path`, `section`, `url` |
| `repository` | tout autre fichier ou dossier du dépôt | `path` (vide pour la racine), `url` |
| `outside` | un chemin qui sort du dépôt | rien |
| `absolute` | une adresse : `https:`, `mailto:`, `//hôte` | `url`, inchangée |

- `url` est l'adresse du lien sur GitHub, sa requête et son fragment conservés (`?plain=1#L3`).
- `section` est la section voulue, décodée, ou `null` ; `sectionFound` dit si le fichier l'a (`null`
  quand aucune n'est demandée). Une section que le fichier n'a pas est donnée quand même : `#install` ou
  `#top` peut être une ancre de votre page, que le moteur ne connaît pas.
- Un encodage mal formé (`%E0%A4`) est pris tel qu'il est écrit ; aucun lien ne lève d'erreur.

`manualHeadings(markdown)` donne les titres d'un fichier dans l'ordre du texte, chacun avec son niveau
`level` et son ancre `anchor`, celle que GitHub lui donne, ou `null` quand il n'en laisse aucune
(ponctuation seule). Avec `markdown-it` et `html: false`, le n-ième titre de la liste est le n-ième
titre de votre page.

**La limite.** D'un chemin `repository`, le moteur ne dit pas s'il existe : du dépôt d'un membre, il ne
liste que le dossier du manuel. Son adresse sur GitHub peut ne mener à rien.

**Ce qui reste au site** : le rendu, l'`id` de chaque titre dans la page, les onglets, les images, quels
fichiers du manuel sont montrés et dans quelle langue, et que faire d'un lien dont le fichier ou la
section est absent. Une section existe dans le fichier d'une langue : `lang` dit laquelle, et le moteur
n'apparie aucun titre d'une langue avec celui d'une autre.

Dans cet exemple, la page tient chaque texte du manuel dans un élément dont l'`id` est `<name>.<lang>`
(`setup.en`) :

```js
import MarkdownIt from 'markdown-it';
import { manualHeadings, manualLink } from '../../zurp-o-matic/catalog/manual-links.mjs';

const markdown = new MarkdownIt({ html: false });

// Où mène un lien : au texte, quand la page le montre, sinon sur GitHub.
function hrefOf(link, product, tabs) {
  if (link.kind === 'outside') return product.repo;
  if (link.kind !== 'manual' || !tabs.includes(link.name)) return link.url;
  const text = `#${link.name}.${link.lang}`;
  return link.sectionFound ? `${text}.${encodeURIComponent(link.section)}` : text;
}

// Le HTML de `file`, un des fichiers de l'onglet `name` ; `tabs` : les noms des onglets que montre la page.
// Les images restent telles qu'écrites : les placer est au site.
export function manualHtml(product, name, file, tabs) {
  const tokens = markdown.parse(file.markdown, {});
  const headings = manualHeadings(file.markdown);
  tokens.filter((t) => t.type === 'heading_open').forEach((title, n) => {
    const { anchor } = headings[n];
    if (anchor) title.attrSet('id', `${name}.${file.lang}.${anchor}`);
  });
  for (const token of tokens.flatMap((t) => t.children ?? [])) {
    if (token.type !== 'link_open') continue;
    token.attrSet('href', hrefOf(manualLink(product, file.file, token.attrGet('href')), product, tabs));
  }
  return markdown.renderer.render(tokens, markdown.options, {});
}
```

Un lien vers une section que le fichier n'a pas mène ici au début de ce texte. Une page qui a ses
propres ancres regarde d'abord `link.section`.

## 5. Le build hors ligne, la porte de publication, le mode strict

**L'endroit où le catalogue est lu** est toujours nommé, par la variable d'environnement
`ZURP_CATALOG`, et elle n'a pas de valeur par défaut — un build sans elle échoue :

- `ZURP_CATALOG=github` lit l'organisation sur GitHub, avec le jeton de `ZURP_GITHUB_TOKEN` (le
  déploiement lui donne son `GITHUB_TOKEN`) ;
- `ZURP_CATALOG=simulator` lit les dépôts d'imitation de `files.simulator`, hors ligne, sans jeton :
  `repos/<name>/…` (la branche par défaut de chaque dépôt), `releases/<name>.json` et
  `releases/<name>/<tag>/…` (ses releases et leurs fichiers), `licenses/<name>.json` (sa licence telle
  que GitHub la détecte). Le format est dans l'en-tête de `simulatorBackend`,
  `zurp-o-matic/catalog/source.mjs`. Un fichier `repos/<orgReadmeRepo>/zurp-o-matic/snapshot.json`
  y joue le snapshot déjà publié.

Un simulateur encore sans dépôt fait un catalogue vide, que le kit README refuse. La commande du § 8.1
y met seedfault, un projet fictif complet, pour un build hors ligne qui n'est pas vide :
`node zurp-o-matic/seedfault.mjs --out catalog-simulator/repos/seedfault`
(`<files.simulator>/repos/seedfault`).

Hors ligne, sur un clone du site :

```sh
npm ci
ZURP_CATALOG=simulator npm run build    # le site, dans dist/ ; le snapshot et le rapport dans .zurp-catalog/
node zurp-o-matic/readme-kit.mjs        # le kit README, dans .zurp-catalog/readme-kit/
node zurp-o-matic/kit-urls.mjs          # chaque URL du site que cite le kit est un fichier de dist/
node zurp-o-matic/publish-gate.mjs      # refuse : ce catalogue a été lu dans le simulateur
node --test zurp-o-matic/test/*.test.mjs  # la suite propre du moteur, sur son organisation fictive
```

**Quand jouer la suite du moteur** : quand `zurp-o-matic/`, la version de Node ou `package-lock.json`
change, et pas à chaque CI. Elle ne lit rien du site : rien d'autre ne peut changer son verdict.
`node zurp-o-matic/integrity.mjs` se joue à chaque fois, et tient le reste : le dossier est celui qui a
été livré, et qui a passé cette suite.

**La porte de publication**, `node zurp-o-matic/publish-gate.mjs`, lit le snapshot du build et ne
laisse passer qu'un catalogue lu sur GitHub. Un catalogue du simulateur peut être construit
n'importe où — dans votre propre CI aussi —, jamais publié : le déploiement passe la porte avant Pages
et avant le kit.

**Le mode strict** (`strict: true`) : un problème de ce que le build a lu qui écarte quelque chose —
un membre écarté, un champ d'une fiche écarté (mal formé) ou attendu et manquant, une affiche écartée
(aucune déclarée, son fichier absent, ou des octets qui ne se décodent pas), une image d'en-tête de
README (`readmeImage`) écartée (son fichier absent, ou des octets qui ne se décodent pas), une release
ignorée, une partie d'un manuel écartée, ce que l'interprétation écarte —, ou une section ou un statut hors du
vocabulaire, fait échouer le build, et rien n'est publié. Avec `strict: false`, la valeur par défaut,
le site publie ce qu'il trouve, et le rapport dit ce qui a été écarté et pourquoi. Dans les deux cas,
la comparaison avec le snapshot publié, les avis de l'interprétation, un champ d'une fiche ignoré
(inconnu ou déduit), les natures d'un membre (mal déclarées, ou une exigence non remplie — un
avertissement du contrôle d'un membre aussi, jamais son échec) et les écarts des membres par rapport
au kit sont seulement rapportés.

**Ce qui écarte un membre**, et seulement cela : rien à publier. Une fiche qui n'est pas un mapping
YAML, un `name`, une `section` ou un `status` manquant ou qui n'est pas un texte, un slug qui ne peut
pas être une page ou que réserve `reservedSlugs`. Le reste est publié et rapporté — le moteur bloque
le danger, dit l'oubli, et publie tel qu'il est écrit ce qu'un membre a choisi : un champ qui n'est ni
du moteur ni de `sheetFields` est ignoré, un champ qui n'est pas de son type est écarté du produit, un
champ de `sheetFields` non `optional` que la fiche n'écrit pas est dit attendu (le produit publié sans
lui), une section ou un statut hors du vocabulaire, casse mise à part, est publié tel qu'il est
écrit — jamais remplacé : le site le rend comme il l'entend —, et un membre sans affiche — aucune
déclarée, son fichier absent, hors du dossier des assets (jamais lu), d'une extension refusée ou qui
ne se décode pas — est publié sans (`poster-left-out`). Un `readmeImage` qui a l'une des mêmes fautes
est écarté aussi (`sheet-field-left-out` pour son chemin ou son extension, `readme-image-left-out`
pour son fichier) ; l'absence de `readmeImage` n'est signalée par rien. Le contrôle d'un membre, dans
sa CI, échoue sur ce que le build écarte, et dit le reste en avertissements.

**Un produit hors de la norme** est au site de le rendre : sa `section` ou son `status` peut n'être
aucun de ceux du vocabulaire, et n'importe quel champ de `sheetFields` peut lui manquer, `optional` ou
non. Chaque page, carte ou URL du site qui en lit un doit rendre le produit malgré tout — une section
hors du vocabulaire montrée après les autres (le moteur ordonne ainsi les sections : celles de
`vocabulary.sections`, puis les autres par nom), un statut sans libellé propre, un champ absent. Le
kit README du moteur montre chaque produit, sous une section titrée par son identifiant quand les
titres du site ne la titrent pas.

**Un produit sans affiche** est au site de le rendre : la collection de contenu donne son `poster` à
`null` (et le snapshot ses `posterPath` et `posterFile`), et chaque page, carte ou URL du site qui
montre une affiche doit n'en montrer aucune pour lui — aucune image d'un fichier qui n'est pas là. Le
kit README du moteur ne montre pas d'affiche pour lui non plus (l'en-tête de son README montre
toujours son `readmeImage`, quand il en a un) ; un gabarit de l'organisation qui
montre `posterPath` le tient dans `{{#posterPath}}…{{/posterPath}}`, et un gabarit qui cite une URL
du site tirée de l'affiche (une copie que le site sert à une URL stable, par exemple) de la même façon,
sauf si le site sert cette URL pour chaque produit (`zurp-o-matic/kit-urls.mjs` échoue sur une URL du
site qui n'est pas un fichier de `dist/`).

**L'image d'en-tête d'un README** est au choix du membre : sa fiche peut nommer, par `readmeImage`, une
image que l'en-tête de son README montre à la place de l'affiche — un champ du moteur, que
`sheetFields` ne peut pas déclarer. Le site garde l'affiche : `posterPath` est l'affiche partout, et
l'image est donnée à côté comme `readmeImagePath`, son chemin dans le dépôt du membre, `null` sans
image — jamais un fichier local du site. Le `product-header.md` du moteur la montre ; **une
organisation qui a son propre `product-header.md` doit l'y employer**, l'affiche en son absence, sinon
l'image n'est montrée à personne :

```
{{#readmeImagePath}}<img src="{{readmeImagePath}}" alt="Preview" width="800">{{/readmeImagePath}}
{{^readmeImagePath}}{{#posterPath}}<img src="{{posterPath}}" alt="Poster" width="420">{{/posterPath}}{{/readmeImagePath}}
```

Son propre `projects-table.md` peut la montrer de la même façon (celui du moteur montre l'affiche), et
son propre `guide.md` a à dire le champ, et que l'en-tête se recolle quand `readmeImage` est ajouté,
changé ou retiré.

## 6. Le workflow de déploiement

Copiez [`deploy.yml`](deploy.yml), à côté de ce guide, en `.github/workflows/deploy.yml` du dépôt du
site. Il ne nomme aucune organisation : ce qui est à vous est lu dans `zurp-o-matic.yml` ou donné par
GitHub. Ses trois jobs :

- `build` — vérifie le dossier du moteur contre son manifeste, installe les dépendances, lit dans la
  configuration le dépôt du README de l'organisation, construit le site sur GitHub, écrit le kit
  README, vérifie ses URL contre `dist/`, passe la porte de publication, et téléverse le site, le kit,
  le snapshot et le rapport ;
- `deploy` — déploie le site sur GitHub Pages ;
- `org-readme` — extrait le dépôt du README de l'organisation avec `README_SYNC_TOKEN`, remplace
  `profile/README.md`, `readme-kit/` (le contrôle d'un membre compris) ainsi que
  `zurp-o-matic/snapshot.json` et `report.md`, et ne commite que quand quelque chose a changé.

Ce que vous ajoutez, et seulement cela :

- **les contrôles propres de votre site sur le build**, chacun dans une étape à lui, à l'endroit que
  le workflow nomme « THE SITE'S OWN CHECKS », entre le build et le kit README — un contrôle des pages
  construites, par exemple. Gardez les étapes du moteur telles qu'elles sont, dans leur ordre ;
- **vos déclencheurs** : la référence se lance à un push sur `main`, à l'événement `zurp-catalog` des
  membres, à la main, et une fois par jour (`schedule`). Le rebuild quotidien est ce qui rattrape un
  signal perdu ; un site qui le retire n'est reconstruit que quand quelque chose le lui demande ;
- **la garde du propriétaire**, quand il vous la faut (ci-dessous).

**Des tests rapides pour vos propres contrôles.** Un contrôle de `dist/` s'éprouve en altérant un site
construit et en voyant le contrôle le refuser. Ce qui coûte est de copier et de lire `dist/`, pas de le
contrôler :

- mettez plusieurs altérations dans une seule copie de `dist/`, lue une fois, chacune là où elle n'en
  cache pas une autre, et reconnaissez chacune à son propre message ;
- jouez un contrôle qui ne lit que le CSS une fois par CSS différent, pas une fois par page : les pages
  partagent souvent le même ;
- méfiez-vous du test qui reste vert parce qu'un autre contrôle dit la même chose : « le contrôle
  échoue » ne prouve pas que la règle éprouvée échoue. Cherchez le message de cette règle, et voyez le
  test échouer une fois, la règle retirée.

**La garde du propriétaire.** Une copie du dépôt du site sous un autre propriétaire — un fork, ou un
dépôt qui porte le site dans un de ses dossiers et le met un jour à sa racine — lancerait aussi ce
workflow : elle construirait le site, le déploierait sur ses propres Pages, et pousserait le kit dans
votre `.github` avec le jeton qu'elle détient, quel qu'il soit. Si le dépôt de votre site peut être
copié ainsi, donnez à chaque job du workflow la condition
`if: github.repository_owner == 'Acme-Tools'`, votre organisation en littéral : le `if:` d'un job est
évalué avant tout checkout, `zurp-o-matic.yml` ne peut donc pas y être lu — tenez les deux d'accord à
la main. Donnez-la à chaque job, pas seulement à `build`. La condition lit une valeur que donne
GitHub, jamais un secret ni une variable que quelqu'un doit penser à poser.

## 7. GitHub : Pages, le dépôt `.github`, les deux jetons

### 7.1 Pages

Dans le dépôt du site : **Settings → Pages → Build and deployment → Source: GitHub Actions**. Le
workflow déploie avec `actions/deploy-pages`, grâce aux `pages: write` et `id-token: write` des jobs.
Les fichiers cachés de `dist/` (un `.well-known/`, par exemple) sont publiés avec le reste : la
référence envoie le site avec `include-hidden-files: true`.

- [Configuring a publishing source for your GitHub Pages site — Publishing with a custom GitHub Actions workflow](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site#publishing-with-a-custom-github-actions-workflow)
- [Using custom workflows with GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages)

### 7.2 Le dépôt du README de l'organisation, `<org>/.github`, public

Créez le dépôt `.github` dans l'organisation, **public**, avec un premier commit (le « Add a README
file » de GitHub suffit) pour qu'il ait une branche par défaut à extraire. Nommez-le dans la
configuration : `orgReadmeRepo: .github`.

Il doit être public, pour deux raisons :

- GitHub n'affiche le README de l'organisation, `profile/README.md`, que depuis un dépôt public nommé
  `.github` ([Customizing your organization's profile](https://docs.github.com/en/organizations/collaborating-with-groups-in-organizations/customizing-your-organizations-profile#adding-a-public-organization-profile-readme)) ;
- l'étape de CI de chaque membre récupère le contrôle et la configuration à
  `https://raw.githubusercontent.com/Acme-Tools/.github/HEAD/readme-kit/check/`, **sans jeton**.
  Depuis un dépôt privé, la récupération échoue : l'étape avertit qu'aucun contrôle n'a tourné, et
  passe — les membres ne sont jamais contrôlés.

### 7.3 `README_SYNC_TOKEN` — le déploiement pousse dans `<org>/.github`

Le job `org-readme` pousse dans un autre dépôt que le sien, ce que le `GITHUB_TOKEN` du job ne peut
pas faire. `README_SYNC_TOKEN` est un jeton qui le peut, et seulement là. Avec un jeton d'accès
personnel à granularité fine (*fine-grained personal access token*) :

- **Resource owner** : l'organisation. Si l'organisation exige l'approbation des jetons à granularité
  fine, le jeton reste `pending`, et ne lit que les ressources publiques, jusqu'à ce qu'un
  propriétaire l'approuve.
- **Repository access** : *Only select repositories* → `Acme-Tools/.github`, et aucun autre.
- **Permissions** : la permission de dépôt **Contents: Read and write** — le checkout lit le dépôt et
  le commit est poussé avec git en HTTPS. Rien d'autre : le kit n'écrit aucun fichier sous
  `.github/workflows/` de ce dépôt.
  - Metadata : Read-only, que le formulaire ajoute à tout jeton qui reçoit une permission de dépôt
    *(non vérifié : introuvable dans la documentation de GitHub ; la page la plus proche est
    [Permissions required for fine-grained personal access tokens — Metadata](https://docs.github.com/en/rest/authentication/permissions-required-for-fine-grained-personal-access-tokens#repository-permissions-for-metadata))*.
- **Expiration** : voir le § 7.5.

Enregistrez-le comme secret du dépôt du site, nommé `README_SYNC_TOKEN` (**Settings → Secrets and
variables → Actions**), ou comme secret d'organisation que le dépôt du site peut lire.

Les pages qui le fondent :

- [Managing your personal access tokens — Creating a fine-grained personal access token](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/managing-your-personal-access-tokens#creating-a-fine-grained-personal-access-token)
  (le propriétaire de la ressource, l'accès aux dépôts, l'approbation ; son exemple « Push access to
  repositories » est `contents=write`) ;
- [Permissions required for fine-grained personal access tokens — Contents](https://docs.github.com/en/rest/authentication/permissions-required-for-fine-grained-personal-access-tokens#repository-permissions-for-contents) ;
- [Setting a personal access token policy for your organization](https://docs.github.com/en/organizations/managing-programmatic-access-to-your-organization/setting-a-personal-access-token-policy-for-your-organization)
  (bloquer les jetons à granularité fine, les approuver, leur durée de vie maximale).

### 7.4 `ZURP_SITE_DISPATCH` — les membres préviennent le site

Le workflow de signal de chaque membre (`zurp-site.yml`, issu du kit README) envoie l'événement
`zurp-catalog` au dépôt du site (`POST /repos/{owner}/{repo}/dispatches`) avec le **secret
d'organisation** `ZURP_SITE_DISPATCH`. Avec un jeton d'accès personnel à granularité fine :

- **Resource owner** : l'organisation (et son approbation, comme plus haut).
- **Repository access** : *Only select repositories* → le dépôt du site
  (`Acme-Tools/acme-tools.github.io`), et aucun autre.
- **Permissions** : la permission de dépôt **Contents: Read and write** — celle qu'exige le point
  d'accès qui crée un événement `repository_dispatch` ([Permissions required for fine-grained personal
  access tokens — Contents](https://docs.github.com/en/rest/authentication/permissions-required-for-fine-grained-personal-access-tokens#repository-permissions-for-contents),
  `POST /repos/{owner}/{repo}/dispatches` : write ; le point d'accès : [Create a repository dispatch
  event](https://docs.github.com/en/rest/repos/repos#create-a-repository-dispatch-event)).
  - Metadata : Read-only, comme plus haut *(non vérifié, même page la plus proche)*.

Enregistrez-le comme secret d'**organisation** (**organisation Settings → Secrets and variables →
Actions → New organization secret**) nommé `ZURP_SITE_DISPATCH`, avec
**Repository access: All repositories**.
Avec la CLI GitHub : `gh secret set --org Acme-Tools ZURP_SITE_DISPATCH --visibility all` — sans
`--visibility`, la CLI ne rend le secret disponible qu'aux dépôts privés, et les membres, publics, ne
le reçoivent pas ([Using secrets in GitHub Actions — Creating secrets for an
organization](https://docs.github.com/en/actions/how-tos/write-workflows/choose-what-workflows-do/use-secrets#creating-secrets-for-an-organization)).

**Ce qui arrive à un dépôt que le secret n'atteint pas** — un nouveau membre, quand l'accès est
*Selected repositories* et que personne ne l'a ajouté ; tout membre public, quand il est *Private
repositories* : l'expression d'un secret non défini est une chaîne vide ([Using secrets in GitHub
Actions — Using secrets in a workflow](https://docs.github.com/en/actions/how-tos/write-workflows/choose-what-workflows-do/use-secrets#using-secrets-in-a-workflow)),
le signal part sans jeton, son run échoue dans les Actions du membre, et le site n'est pas prévenu :
son journal de build n'en dit rien. Le changement du membre atteint le site au prochain rebuild
quotidien, ou au prochain déploiement pour une autre raison.

### 7.5 Expiration et renouvellement

Un jeton à granularité fine expire : vous choisissez son expiration quand vous le créez, dans la
limite de la durée de vie maximale que permet l'organisation (366 jours par défaut), et GitHub révoque
un jeton inutilisé depuis un an. Un jeton expiré ne peut pas être restauré : créez-en un nouveau avec
les mêmes réglages et remplacez la valeur du secret
([Token expiration and revocation](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/token-expiration-and-revocation) ;
[Setting a personal access token policy for your organization — maximum lifetime](https://docs.github.com/en/organizations/managing-programmatic-access-to-your-organization/setting-a-personal-access-token-policy-for-your-organization#enforcing-a-maximum-lifetime-policy-for-personal-access-tokens)).
Notez les dates là où vous les verrez.

Ce que casse un jeton expiré :

- `README_SYNC_TOKEN` : le job `org-readme` échoue à son checkout. Le site est déployé malgré tout,
  mais le README de l'organisation, le kit, le contrôle des membres, le snapshot et le rapport ne sont
  plus publiés — et les builds suivants se comparent à un snapshot qui vieillit ;
- `ZURP_SITE_DISPATCH` : le signal de chaque membre échoue. Le site n'est plus reconstruit que par ses
  propres déclencheurs — le rebuild quotidien rattrape un signal perdu dans la journée.

Le rebuild quotidien a sa propre fin : **GitHub désactive les workflows planifiés d'un dépôt public
après 60 jours sans activité**. Regardez de temps en temps les Actions du site, et réactivez le
workflow quand il est désactivé ([Events that trigger workflows — schedule](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#schedule) ;
[Disabling and enabling a workflow](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/disable-and-enable-workflows)).

**Une autre sorte de jeton.** Les deux secrets sont des jetons ; la façon de les émettre relève du
choix de votre organisation. Une GitHub App installée sur l'organisation peut émettre un jeton de
courte durée dans le workflow au lieu d'un jeton personnel stocké ([Making authenticated API requests
with a GitHub App in a GitHub Actions
workflow](https://docs.github.com/en/apps/creating-github-apps/authenticating-with-a-github-app/making-authenticated-api-requests-with-a-github-app-in-a-github-actions-workflow)) :
l'étape qui l'émet donne alors le jeton là où la référence lit le secret, avec les mêmes permissions
sur le même dépôt.

## 8. Le premier déploiement, et comment le vérifier

### 8.1 Avant lui : seedfault, un membre pour homologuer l'installation

Il faut un membre au premier déploiement : le kit README refuse un catalogue vide, et rien n'est
déployé. Le moteur en porte un, **seedfault**, un projet fictif mais complet — une fiche, une affiche,
un manuel en deux langues avec une image. Publié en entier, il homologue l'installation, avant qu'un
de vos projets en dépende. Sa commande écrit son dépôt pour votre organisation : le dossier et la
fiche aux noms de vos `members`, l'en-tête et le pied de page de son README et son workflow de signal
tels que votre kit README les donne. Il ne lui faut ni build, ni réseau, ni jeton.

1. **Écrivez-le**, depuis la racine du site, dans un dossier absent ou vide (tout autre est refusé,
   sans y toucher) :

   ```sh
   node zurp-o-matic/seedfault.mjs --out ../seedfault
   ```

   Quand le dépôt du site est inconnu (`siteRepo`, § 11), elle n'écrit aucun workflow de signal, et le
   dit.
2. **Créez le dépôt** `Acme-Tools/seedfault` sur GitHub : **public**, vierge (ni README, ni licence,
   ni `.gitignore`), et nommé exactement `seedfault` — l'adresse de sa page et les liens de son README
   découlent de ce nom.
3. **Poussez-le tel quel** :

   ```sh
   cd ../seedfault
   git init -b main
   git add .
   git commit -m "seedfault, pour homologuer l'installation"
   git remote add origin https://github.com/Acme-Tools/seedfault.git
   git push -u origin main
   ```

   Ce push envoie le signal (§ 7.4) : quand le site est déjà sur `main` avec son workflow, il lance de
   lui-même le premier déploiement.

N'y modifiez rien, sa fiche moins que tout : c'est un témoin, que le moteur doit publier tel qu'il est
écrit. La configuration du § 3 déclare sa section, `homologation`, et son statut, `released` : avec
elle, il est publié en mode strict aussi. Sans eux, il est publié quand même, l'une et l'autre
rapportés hors du vocabulaire — mais le mode strict fait alors échouer le build (§ 5), comme il le
fait sur un champ que vos `sheetFields` exigent et que seedfault n'écrit pas.

### 8.2 Le déploiement

Poussez le site sur `main`, ou lancez le workflow à la main (**Actions → Deploy to GitHub Pages → Run
workflow**).

**Dans le résumé du job `build`**, le rapport du catalogue : chaque membre publié avec son origine,
chaque dépôt écarté avec la raison, et la comparaison avec le snapshot publié. Au premier
déploiement, il n'y en a pas, et le rapport le dit en une ligne, sans problème (le rapport est écrit
par le moteur, en anglais) :

```
comparison: no snapshot published (Acme-Tools/.github, zurp-o-matic/snapshot.json) — a first publication, nothing compared
```

Cette ligne n'est pas une erreur. Une comparaison n'est impossible que quand un snapshot est publié à
cet endroit et ne peut pas être lu (pas du JSON, pas un snapshot, d'un autre contrat) : le problème
`comparison-impossible`, rapporté, jamais un échec.

**Puis vérifiez :**

- le site est en ligne à son URL (le job `deploy` la donne) ;
- `Acme-Tools/.github` tient un nouveau commit du déploiement, avec `profile/README.md`, `readme-kit/`
  (le guide `readme-kit/README.md`, `repos/`, `footer.md`, le workflow de signal `zurp-site.yml`,
  `member-check.yml`, `check/`, l'exemple de fiche `hardware/product.yml.example` et le squelette de
  README `member-readme.md`) ainsi que `zurp-o-matic/snapshot.json` et `zurp-o-matic/report.md` ;
- le README de l'organisation s'affiche sur la page de l'organisation ;
- `https://raw.githubusercontent.com/Acme-Tools/.github/HEAD/readme-kit/check/zurp-o-matic.yml` répond
  sans être connecté.

**Le deuxième déploiement** (relancez-le) se compare à ce snapshot —
`comparison: with the snapshot published (Acme-Tools/.github, zurp-o-matic/snapshot.json), 3 product(s) — 0 problem(s)` —
et, quand rien n'a changé, `org-readme` ne commite rien : « README kit, snapshot and report already up
to date ».

### 8.3 L'installation homologuée, et seedfault retiré

**L'installation est homologuée** quand seedfault, poussé tel quel, se voit à trois endroits :

- **sa page est en ligne** sur le site, avec son affiche, son manuel et l'image de son manuel, une vue
  éclatée dans `assembly`. Son manuel a quatre fichiers, `overview`, `assembly`, `setup` et `usage`, et
  le moteur livre les quatre : un site qui ne montre que les onglets de son `vocabulary.manualTabs` ne
  montre que ceux qui y figurent — la liste du § 3 a les quatre ;
- **le README de l'organisation le liste**, sur la page de l'organisation ;
- **le rapport le compte parmi les projets publiés** : `1 product(s) published, 0 skipped` quand il est
  le seul, et une ligne `seedfault` avec son dépôt et son manuel.

**Des avertissements sont normaux, et ne bloquent rien** : seedfault écrit des champs que votre
organisation ne déclare pas (avec la configuration du § 3 : `slogan`, `category`, `posterAlt`,
`accent`, `measurements`, `fileStatus`), chacun dit ignoré ; et il n'a pas de CI, donc la ligne du
contrôle y est dite absente. Le projet est publié malgré tout.

**Pour le retirer**, supprimez son dépôt — **une fois au moins un autre membre publié**, jamais avant :
avec seedfault seul, le catalogue serait vide, le kit README le refuserait, chaque déploiement
échouerait, et le site en ligne garderait seedfault. La suppression n'envoie aucun signal : lancez le
workflow à la main, ou attendez le rebuild quotidien. Le rapport de ce déploiement dit seedfault
disparu (`product gone since the last deployment`), une fois : le suivant ne se compare plus à lui.

## 9. Les membres

Ce que fait chaque dépôt membre se trouve dans le guide que le kit génère pour eux, à chaque
déploiement, d'après votre configuration : `readme-kit/README.md` de `Acme-Tools/.github`. Envoyez-y
les membres. Il couvre :

- **comment démarrer un projet** : l'exemple de fiche que le kit tire de votre configuration, à
  copier et remplir, et le squelette de README, à copier ;
- **sa fiche**, dans son dossier d'assets, et ses images et son manuel : les champs de votre
  configuration, requis ou non, les sections et les statuts, les formats ;
- **ses natures** — ce que le projet dit être (`kinds` dans sa fiche) — et ce qu'exige chaque nature,
  tel que votre `natures` le déclare (§ 11 : les natures du moteur n'exigent rien) : une exigence non
  remplie est un avertissement du contrôle, à tout statut, jamais son échec ;
- **son workflow de signal**, `.github/workflows/zurp-site.yml`, copié une fois tel quel : il lui faut
  le secret d'organisation `ZURP_SITE_DISPATCH` (§ 7.4) ;
- **sa ligne de CI**, l'étape de `readme-kit/member-check.yml` collée une fois dans sa CI : elle
  récupère le contrôle depuis `Acme-Tools/.github` à chaque run (§ 7.2) ;
- **ce qu'il joint à une release pour être installable**, quand le site se sert de l'outil
  d'installation (§ 4.1) : les fichiers, leurs noms, les règles du manifeste ESP Web Tools, le banc ;
- l'en-tête et le pied de page de son README, collés une fois — l'en-tête de nouveau quand sa fiche lui
  nomme une autre image (`readmeImage`, sinon `poster`).

À chaque build, le rapport nomme chaque membre en décalage avec le kit — jamais un échec ; le contrôle
d'un membre dit les mêmes écarts, dans les mêmes mots, en avertissements dans la CI propre du membre.
Chacun de ces avis est dans `zurp-o-matic/report.md` de `Acme-Tools/.github`, à sa fin, que chacun lit
sans être connecté. Les annotations du run ne montrent que 10 avertissements par étape (la limite de
GitHub) ; au-delà, la dernière annotation compte les autres et renvoie à ce fichier.

## 10. Mettre à jour le moteur

Le moteur se met à jour en **remplaçant son dossier en entier** : supprimez `zurp-o-matic/`, copiez le
nouveau à sa place. N'en modifiez jamais un fichier, n'en ajoutez jamais : `node zurp-o-matic/integrity.mjs`
compare le dossier à son manifeste, `zurp-o-matic/SHA256SUMS`, et refuse un fichier modifié, ajouté
ou manquant, en nommant chacun — le déploiement le lance en premier, et s'arrête là. Une correction
faite dans votre copie serait de toute façon perdue à la mise à jour suivante. (Un checkout qui
réécrit les fins de ligne, le `core.autocrlf=true` de git, change aussi les octets : le contrôle le
dit.)

Après une mise à jour, comparez `zurp-o-matic/setup/deploy.yml` à votre `.github/workflows/deploy.yml` :
une étape du moteur ajoutée ou changée là est à ajouter ou à changer dans le vôtre, vos propres
contrôles gardés à leur place. Relisez le § 2 : une nouvelle version du moteur peut demander une
autre dépendance ou un Node plus récent, et l'étape « Setup Node » de la référence lit
`.node-version` — créez le fichier si votre site n'en a pas. `zurp-o-matic.yml` reste le vôtre ; une
clé que la nouvelle version n'accepte plus, ou exige désormais, est nommée par le build.

Jouez ensuite la suite du moteur, `node --test zurp-o-matic/test/*.test.mjs`, depuis la racine du site,
ses dépendances installées : elle prouve la nouvelle version sur votre Node et votre `package-lock.json`.
Rejouez-la quand l'un de ces deux change, et pas à chaque CI (§ 5) ; `integrity.mjs`, lui, se joue à
chaque fois.

## 11. Référence : chaque clé de la configuration

`zurp-o-matic.yml` est un mapping des clés ci-dessous ; les clés d'une section (`members.assets`) sont
les clés de ce mapping. Une clé absente d'ici est refusée. *Requise* s'entend dans sa section : les
clés d'une section facultative ne sont lues que quand la section est écrite. Les chemins de `files`
sont relatifs au dossier de `zurp-o-matic.yml`.

| Clé | Requise | Par défaut | Sens |
|---|---|---|---|
| `org` | oui | — | L'organisation GitHub ; ses dépôts publics qui tiennent une fiche sont les membres. |
| `site` | oui | — | L'URL du site, `https://` (sans requête ni fragment ; un `/` final est retiré) : le `site` d'Astro, et chaque URL du site dans le kit README. |
| `siteRepo` | non | `<org>/<org>.github.io` quand `site` est `https://<org>.github.io` ; aucun sinon | Le dépôt du site, `owner/name` : là où le signal de chaque membre envoie son événement. Sans lui, et non déduit, le kit n'écrit aucun workflow de signal, et le dit. |
| `reservedSlugs` | oui | — | Les slugs qu'aucun membre ne peut avoir — les dossiers des pages propres du site (`[]` pour aucun). Un membre dont le slug (le nom de son dépôt en minuscules) en est un est écarté, et rapporté. |
| `orgReadmeRepo` | oui | — | Le nom du dépôt du README de l'organisation, dans l'organisation : `.github` (§ 7.2). Le kit, le snapshot et le rapport y sont publiés ; le build suivant se compare à ce snapshot. |
| `strict` | non | `false` | `true` : un problème de ce que le build a lu qui écarte quelque chose, ou une section ou un statut hors du vocabulaire, fait échouer le build (§ 5). `false` : le site publie ce qu'il trouve, et rapporte. |
| `members` | oui | — | Où un dépôt membre garde ce que lit le moteur : les trois clés ci-dessous, chacune un nom (sans `/`). |
| `members.assets` | oui | — | Le dossier d'un dépôt membre que lit le moteur. |
| `members.sheet` | oui | — | Le fichier de la fiche, dans `members.assets` : un dépôt qui ne l'a pas n'est pas un membre. |
| `members.manual` | oui | — | Le dossier du manuel, dans `members.assets`. |
| `vocabulary` | oui | — | Les mots du catalogue : les trois listes ci-dessous, aucune vide. Leurs titres sont ceux du site. |
| `vocabulary.sections` | oui | — | Les sections du catalogue, dans leur ordre, chacune écrite comme vous l'entendez (`Homologation`, `Bancs d'essai`) : tout texte sans espace au début ni à la fin, et jamais deux qui ne diffèrent que par la casse. La `section` d'une fiche est l'une d'elles, quelle que soit sa casse, et son produit la porte telle qu'elle est écrite ici — un autre texte est publié tel que la fiche l'écrit, après elles, et rapporté. |
| `vocabulary.statuses` | oui | — | Les statuts que peut prendre le `status` d'une fiche, sous la même règle que `vocabulary.sections` : écrits comme vous l'entendez, reconnus quelle que soit la casse de la fiche, portés tels qu'ils sont écrits ici — un autre texte est publié tel que la fiche l'écrit, et rapporté. |
| `vocabulary.manualTabs` | oui | — | Les noms des fichiers d'un manuel que le site montre en onglets, dans leur ordre, chacun un identifiant (lettres minuscules, chiffres, `-` et `_`, une lettre d'abord) : c'est un nom de fichier et une ancre — pour le guide des membres ; le moteur livre chaque fichier d'un manuel, quel que soit son nom. |
| `readmeKit` | non | aucun : le README de l'organisation liste les produits par section | Comment le README de l'organisation regroupe les produits, à côté de sa liste par section : les deux clés ci-dessous. |
| `readmeKit.releasedStatus` | non | aucun | Un statut de `vocabulary.statuses`, écrit comme il l'est là : les produits de ce statut sont aussi listés à part, par section. |
| `readmeKit.futureSection` | non | aucune | Une section de `vocabulary.sections`, écrite comme elle l'est là, aussi listée à part. |
| `sheetFields` | oui | — | Les champs d'une fiche qui sont ceux de l'organisation, à côté de ceux du moteur (`{}` pour aucun), dans l'ordre d'un produit : `<name>: { type, optional?, … }` — ci-dessous. Une fiche qui tient un champ ni du moteur ni déclaré ici est publiée sans lui : le champ est ignoré, et rapporté. |
| `artifacts` | non | aucun : aucun fichier joint à une release n'est lu | Les fichiers joints à une release que lit le moteur : les deux clés ci-dessous. |
| `artifacts.kinds` | oui (quand `artifacts` est écrit) | — | Les sortes de fichier, `<kind>: { match, fetch }` — ci-dessous. |
| `artifacts.select` | oui (quand `artifacts` est écrit) | — | Les sortes dont une release doit porter un fichier pour être celle qui est lue — la plus récente de ces releases ; au moins une quand il y a une sorte. |
| `repoFiles` | non | `[]` : aucun | Les fichiers à la racine d'un dépôt membre que lit le moteur, par leur chemin là ; chacun livré comme son texte, ou rien quand il est absent. |
| `natures` | non | celles du moteur : `hardware`, `firmware`, `software`, `web`, `custom`, aucune n'exigeant rien | Ce qu'exige chaque nature qu'un projet peut déclarer — les natures du moteur n'exigent rien : chacune reçoit les exigences écrites ici sous son nom, puis les natures propres à l'organisation s'y ajoutent — ci-dessous. |
| `files` | oui | — | Les fichiers du site que lit le moteur, et rien d'autre : les clés ci-dessous. |
| `files.simulator` | oui | — | Le dossier des dépôts d'imitation du build hors ligne (§ 5). |
| `files.readmeKitTemplates` | non | aucun : les gabarits du moteur | Le dossier des gabarits du kit README de l'organisation, et son `kit.yml` (§ 3). |
| `files.readmeKitSiteTexts` | non | aucun | Un fichier YAML des textes du site que montre le kit : `name`, `tagline`, `affiliation`, `signature` (où `{{name}}` et `{{affiliation}}` sont remplacés par ces deux-là), et le titre et le contenu de chaque onglet du manuel (`product.manual.tabs` : `id`, `title`, `holds`, chaque onglet de `vocabulary.manualTabs` — un onglet qu'il ne titre pas est titré par son identifiant, et le kit le dit). |
| `files.readmeKitSections` | non | aucun : le titre d'une section est son identifiant | Un fichier YAML des titres des sections : `sections`, une liste de `{ id, title }` — une section qu'il ne titre pas, du vocabulaire ou non, est titrée par son identifiant, et le kit le dit. |
| `files.readmeKitPitch` | non | aucun | Un fichier Markdown (avec un front matter) de la présentation du README de l'organisation. |
| `files.dist` | oui | — | Le dossier du site construit (le `dist` d'Astro) : chaque URL du site que cite le kit doit en être un fichier. |
| `files.interpretation` | non | aucun : le moteur livre ce qu'il lit | Le module du site qui interprète ce qui a été lu (§ 3) — le seul module du site qu'importe le moteur. |

**Un champ de `sheetFields`** a un `type`, l'un de `text`, `number`, `list`, `opaque`
(`zurp-o-matic/catalog/fields.mjs`), et est requis sauf `optional: true`. Un champ requis manquant est
rapporté comme attendu, le produit publié sans lui ; un champ qui n'est pas de son type, requis ou
non, est écarté du produit, qui est publié, et rapporté. Un champ facultatif manquant n'est signalé
par rien. Un `text` peut avoir un `pattern` (une expression régulière à laquelle il correspond) et
`means` (ce que signifie le motif, pour les messages) ; une `list` a `items`, la déclaration de chaque
élément (pas `opaque`, et sans `optional`) ; une valeur `opaque` est transmise telle qu'elle est
écrite, pour que l'interprétation la juge. Chaque champ de `sheetFields` peut être écrit par un membre
une seule fois ou une fois par langue (§ 4.2) : un mapping de tags de langue, chaque valeur du type du
champ (`zurp-o-matic/catalog/languages.mjs`) ; pour un champ `opaque`, un mapping n'en est un que
quand chaque clé est un tag de langue — tout autre est la valeur, telle qu'elle est écrite. Les champs
du moteur s'écrivent une seule fois.

```yaml
sheetFields:
  accent: { type: text, pattern: '^#[0-9a-fA-F]{6}$', means: 'a #rrggbb colour' }
  description: { type: list, items: { type: text } }
  measurements: { type: opaque, optional: true }
```

**Une sorte de `artifacts.kinds`** est un identifiant, avec `match`, le nom d'un fichier joint à une
release où `*` tient lieu d'un caractère ou plus (pas de `/`), et `fetch` : `download` (le moteur
télécharge ses octets) ou `link` (il ne donne que son URL).

```yaml
artifacts:
  kinds:
    firmware: { match: '*.fw', fetch: download }
    archive: { match: '*.tar.gz', fetch: link }
  select: [firmware]
```

**Ce qu'exige une nature appartient à l'organisation.** Les natures du moteur — `hardware`,
`firmware`, `software`, `web` et `custom` — sont celles qu'une fiche peut déclarer, et aucune d'elles
n'exige rien : le moteur ne connaît pas les noms de votre manuel. Chaque exigence à laquelle un membre
est tenu est une exigence que vous écrivez ici, dans les noms de votre propre vocabulaire. Sans
`natures`, un membre déclare ses natures et aucune n'est jamais « non remplie ».

**Une nature de `natures`** est un identifiant qui tient `requires`, une liste d'exigences, chacune
l'une de : `{ manual: <name> }` (un fichier du manuel de ce nom, non vide), `{ field: <name> }` (un
champ de la fiche, présent), `{ repoFile: <path> }` (un fichier de `repoFiles`, présent),
`{ anyOf: [ … ] }` (l'une de deux exigences ou plus). Une nature du moteur écrite ici reçoit ces
exigences ; tout autre nom est une nature propre à l'organisation, ajoutée après celles du moteur.
`custom` est celle du moteur, n'exige rien d'autre que son libellé, et ne se redéfinit pas. Une
exigence `manual` nomme l'un de `vocabulary.manualTabs` : un nom hors d'eux demande à un membre une
page dont votre site ne montre aucun onglet — le build le dit, un avertissement de son journal qui
nomme la nature, le fichier et les onglets, et continue (la configuration est acceptée, l'exigence
gardée). Les formes, et pourquoi le moteur n'exige rien, sont dans l'en-tête de
`zurp-o-matic/catalog/natures.mjs`.

Avec le vocabulaire du § 3 (`manualTabs: [overview, assembly, setup, usage]`) et `repoFiles: [NOTICE.txt]` :

```yaml
natures:
  hardware: { requires: [{ manual: assembly }] }                               # un fichier du manuel
  firmware: { requires: [{ manual: setup }, { field: basedOn }] }              # et un champ de la fiche
  software: { requires: [{ anyOf: [{ manual: usage }, { field: docs }] }] }    # l'un des deux
  web: { requires: [{ field: url }] }
  kit: { requires: [{ repoFile: NOTICE.txt }] }                                # la nature propre à l'organisation
```
