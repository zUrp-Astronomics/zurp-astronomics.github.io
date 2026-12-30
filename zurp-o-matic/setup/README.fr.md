# Mettre en place zurp-o-matic dans une organisation GitHub

**Date** : 2026-12-05
**Dernière révision** : 2026-12-30
**Statut** : actif — la mise en place du moteur, d'une organisation GitHub vide à un site en ligne, en français
**Référencé par** : `zurp-o-matic/setup/README.md` (sa version anglaise), le `README.fr.md` du dépôt du moteur, son manuel français (`9_Assets/manual/`), `zurp-o-matic/CHANGELOG.fr.md`

[English](README.md) · **Français**

Ce guide met en place le site d'une organisation GitHub, d'une organisation vide à un site en ligne.

| Élément | Valeur |
|---|---|
| Lecteur | Qui installe ou règle le site d'une organisation |
| Règles pour un dépôt membre | Guide généré pour les membres (§ 9) |
| Organisation des exemples | `Acme-Tools`, fictive, site `https://acme-tools.github.io`. Remplacer les deux par les vôtres |
| Hébergement | Au choix de l'organisation. Le workflow de référence utilise GitHub Pages |
| Jetons | Au choix de l'organisation : jeton d'accès personnel ou GitHub App (§ 7.5). Le workflow de référence lit deux secrets |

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

### Dépôts

| Dépôt | Contenu |
|---|---|
| Site, `Acme-Tools/acme-tools.github.io` | Site Astro, dossier du moteur `zurp-o-matic/`, configuration `zurp-o-matic.yml`, workflow `.github/workflows/deploy.yml` (référence : [`deploy.yml`](deploy.yml)) |
| README de l'organisation, `Acme-Tools/.github`, public | Fichiers écrits par chaque déploiement, listés ci-dessous. GitHub affiche `profile/README.md` sur la page de l'organisation |
| Membres : chaque dépôt public qui contient une fiche | Fiche, assets, workflow de signal, workflow ou étape de CI qui contrôle le dépôt tel que le build le lira |

Un déploiement n'écrit dans aucun autre dépôt que `Acme-Tools/.github`.

### Fichiers écrits dans `Acme-Tools/.github`

| Chemin | Contenu |
|---|---|
| `profile/README.md` | README de l'organisation |
| `readme-kit/README.md` | Guide des membres |
| `readme-kit/repos/` | En-tête du README de chaque membre |
| `readme-kit/footer.md` | Pied de page des README des membres |
| `readme-kit/zurp-site.yml` | Workflow de signal. Non écrit quand le dépôt du site est inconnu (`siteRepo`, § 11) |
| `readme-kit/zurp-check.yml` | Workflow du contrôle d'un membre |
| `readme-kit/member-check.yml` | Étape de CI du contrôle d'un membre, pour un membre qui a déjà une CI |
| `readme-kit/check/` | Contrôle d'un membre, et la configuration qu'il lit |
| `readme-kit/hardware/product.yml.example` | Exemple de fiche, pour un nouveau membre. Dossier et nom : `members` de la configuration |
| `readme-kit/member-readme.md` | Squelette de README, pour un nouveau membre |
| `zurp-o-matic/snapshot.json` | Catalogue publié par ce déploiement. Le build suivant s'y compare |
| `zurp-o-matic/report.md` | Rapport du build |

### Mise à jour du site

1. Un membre change : une release, ou un push sur `main` d'un fichier que surveille son workflow de signal (assets, `repoFiles`, licence, README, workflow de signal, `.gitea/workflows/ci.yml`).
2. Son workflow de signal envoie l'événement `zurp-catalog` au dépôt du site, avec le secret d'organisation `ZURP_SITE_DISPATCH`.
3. Le déploiement du site lit chaque dépôt public de l'organisation, construit le site et le déploie.
4. Le déploiement pousse le kit, le snapshot et le rapport dans `Acme-Tools/.github`, avec le secret `README_SYNC_TOKEN`.

Un rebuild quotidien rattrape un signal perdu. Un push qui ne change qu'un autre workflow du membre,
celui du contrôle compris, n'envoie aucun signal : le déploiement suivant le lit.

## 2. Le dépôt du site et le moteur

### Hébergement

| Site | Réglage |
|---|---|
| Dépôt `<org>.github.io`, servi à `https://<org>.github.io` | Aucun : le moteur déduit le dépôt du site |
| GitHub Pages, à une autre adresse | Déclarer `siteRepo` (§ 11) |
| Autre hébergeur | Déclarer `siteRepo` (§ 11) et remplacer le job `deploy` du workflow |

### Où prendre le moteur

Prendre le moteur dans sa dernière release, jamais dans la branche `main`, qui peut être entre deux
versions. La release porte deux fichiers : `zurp-o-matic-<tag>.zip`, le dossier `zurp-o-matic/`, et sa
somme `zurp-o-matic-<tag>.zip.sha256`.

1. Aller à la racine du site.
2. Remplacer `<owner>/<repository>` par le dépôt du moteur, puis lancer ces commandes. Elles lisent le tag de la dernière release, téléchargent les deux fichiers, vérifient la somme, et déballent le dossier à la racine du site, à la place de celui qui s'y trouve :

   ```sh
   REPO='<owner>/<repository>'   # le dépôt du moteur
   SITE=$PWD                     # la racine du site
   TAG=$(curl -fsSL -o /dev/null -w '%{url_effective}' "https://github.com/$REPO/releases/latest")
   TAG=${TAG##*/}
   (cd "$(mktemp -d)" &&
     curl -fsSLO "https://github.com/$REPO/releases/download/$TAG/zurp-o-matic-$TAG.zip" &&
     curl -fsSLO "https://github.com/$REPO/releases/download/$TAG/zurp-o-matic-$TAG.zip.sha256" &&
     sha256sum -c "zurp-o-matic-$TAG.zip.sha256" &&
     rm -rf "$SITE/zurp-o-matic" &&
     unzip -q "zurp-o-matic-$TAG.zip" -d "$SITE")
   ```

3. Si le téléchargement échoue avec l'erreur 404, la release n'a pas de fichier joint. Extraire le dossier de son tag, dans le même shell :

   ```sh
   (cd "$(mktemp -d)" &&
     git clone -q --bare --depth 1 --branch "$TAG" "https://github.com/$REPO.git" engine.git &&
     git -C engine.git -c core.autocrlf=false archive -o ../engine.tar "$TAG" zurp-o-matic &&
     rm -rf "$SITE/zurp-o-matic" &&
     tar -xf engine.tar -C "$SITE")
   ```

| Cas | Résultat |
|---|---|
| Dépôt du moteur | Celui où vous lisez ce guide sur GitHub. Depuis un site déjà installé : la page `buildStamp().page` y mène (§ 4) |
| Dernière release | L'adresse `releases/latest` y mène ([Linking to releases](https://docs.github.com/en/repositories/releasing-projects-on-github/linking-to-releases#linking-to-the-latest-release)) |
| Téléchargement qui échoue, ou somme différente | Les commandes s'arrêtent. Le dossier en place n'est pas touché |
| Dossier extrait du tag | Pas de somme d'un zip. `node zurp-o-matic/integrity.mjs` vérifie chaque fichier contre le manifeste du dossier |
| Système sans `sha256sum`, comme macOS | Remplacer `sha256sum -c` par `shasum -a 256 -c` |

### Installation du moteur

1. Mettre le dossier `zurp-o-matic/` de la dernière release, en entier, fichiers cachés compris, à la racine du site, à côté de `package.json` : « Où prendre le moteur », ci-dessus.
2. Déclarer les dépendances npm ci-dessous dans `dependencies` du `package.json` du site.
3. Ajouter à `package.json` un script `build` qui construit le site (`astro build`). Le déploiement lance `npm run build`.
4. Lancer `npm install`, puis commiter `package.json` et `package-lock.json`. L'avertissement sur le script d'installation d'`esbuild` ne demande aucune action (ci-dessous).
5. Créer `.node-version` à la racine du site, et le commiter.
6. Ajouter `dist/`, `.astro/`, `node_modules` et `.zurp-catalog/` au `.gitignore` du site.
7. Vérifier le dossier : `node zurp-o-matic/integrity.mjs`.

Ne pas modifier le dossier : le déploiement s'arrête sur tout écart avec son manifeste,
`zurp-o-matic/SHA256SUMS`. Les valeurs de l'organisation sont dans `zurp-o-matic.yml` et dans les
fichiers du site qu'il nomme. Pour mettre à jour le moteur : § 10.

Le build écrit dans `.zurp-catalog/` le snapshot `remote.json`, les affiches, le rapport `report.md`
et le kit README `readme-kit/`.

### Dépendances npm

Le moteur tourne sur Node 24 ou plus récent. Il n'a pas de `package.json` à lui. Il importe des modules
`node:`, le module que nomme `files.interpretation`, et ces paquets :

| Paquet | Version utilisée pour développer le moteur | Usage |
|---|---|---|
| `astro` | `^7.3.5` | Collection de contenu et son schéma (`astro/zod`) |
| `esbuild` | `0.28.2` | Emballe le contrôle d'un membre en un seul fichier. Sans lui, le kit README s'arrête et rien n'est publié. L'épingler exactement : le contrôle publié change avec sa version |
| `github-slugger` | `^2.0.0` | Ancres que GitHub donne aux titres des manuels (§ 4.4) |
| `js-yaml` | `^4.3.2` | Configuration, fiches, textes du kit |
| `markdown-it` | `^14.3.2` | Lit les titres des manuels (§ 4.4) |
| `mustache` | `4.2.0` | Gabarits du kit README. Épingler cette version exacte : la vérification des gabarits dépend de son code interne |
| `sharp` | `^0.35.5` | Affiches, images des manuels, texte dans une image (§ 4.3) |
| `esp-web-tools` | `10.4.0` | Outil d'installation (§ 4.1). Épingler cette version exacte : les manifestes des membres sont validés contre elle, et la suite du moteur échoue sans elle |

Avec npm 11.19.1, la version livrée avec Node 24.22.3, `npm install` et `npm ci` écrivent
`1 package has install scripts not yet covered by allowScripts: esbuild@0.28.2 (postinstall: node install.js)`,
et réussissent. Aucune action n'est nécessaire : `esbuild` marche, et écrit le même contrôle d'un membre, que son script tourne ou non.

### La version de Node, `.node-version`

Une ligne, la version exacte avec laquelle le site est construit et testé :

```
24.22.3
```

| Contenu du fichier | Résultat |
|---|---|
| Trois nombres | Le déploiement installe cette version (§ 6, étape « Setup Node ») |
| `24` seul | Le déploiement installe le dernier Node 24, qui peut différer de la version testée |
| Version inférieure à 24 | Non prise en charge par le moteur |
| Fichier absent | Le déploiement échoue avant le build |

Pour changer de Node, changer ce fichier : le workflow ne contient aucune version.

## 3. La configuration de l'organisation

1. Écrire `zurp-o-matic.yml` à la racine du site, à partir de l'exemple ci-dessous.
2. Remplacer les valeurs de l'exemple. Chaque clé est décrite au § 11.
3. Vérifier le fichier : `node zurp-o-matic/config.mjs org`.

Le moteur refuse un fichier dont une clé est inconnue, manquante ou mal formée, et nomme chacune.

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

| Commande | Affiche |
|---|---|
| `node zurp-o-matic/config.mjs org` | L'organisation |
| `node zurp-o-matic/config.mjs site` | L'URL du site |
| `node zurp-o-matic/config.mjs org-readme-repo` | Le dépôt du README de l'organisation, `Acme-Tools/.github`. Le déploiement lance cette commande |

### Fichiers facultatifs

| Clé | Fichier du site | Sans lui |
|---|---|---|
| `files.interpretation` | Module qui interprète ce que le moteur a lu | Le moteur livre ce qu'il lit, inchangé |
| `files.readmeKitTemplates` | Dossier de gabarits du kit README | Les gabarits du moteur, en anglais |

### Le module d'interprétation

| Export | Fonction |
|---|---|
| `interpret(product, { bytes })` | Obligatoire. Dit ce que signifient les fichiers joints à une release (`artifacts`) et les fichiers de la racine d'un membre (`repoFiles`) |
| `readmeKitValues` | Facultatif. Valeurs du domaine de l'organisation, données au gabarit du guide des membres |
| `compareInSection(a, b)` | Facultatif. Ordre des produits dans une section. Par défaut : la release la plus récente d'abord, puis les produits sans release, par nom |

Le contrat du module est l'en-tête de `zurp-o-matic/catalog/interpretation.mjs`.

### Le README de l'organisation sans gabarit

Les gabarits du moteur montrent les textes que donne la configuration, et n'ajoutent aucune phrase.
Chaque clé est facultative.

1. Écrire les textes du site et la présentation dans des fichiers du site.
2. Les nommer dans `zurp-o-matic.yml`, avec le champ de fiche à montrer pour chaque projet :

```yaml
projectSummary: tagline     # un texte de sheetFields

files:
  simulator: catalog-simulator
  dist: dist
  readmeKitSiteTexts: content/site.yml      # name, tagline, signature
  readmeKitSections: content/catalog.yml    # les titres des sections
  readmeKitPitch: content/pitch.md          # du Markdown, après un front matter
```

| Partie du README de l'organisation | Source | Sans elle |
|---|---|---|
| Titre | `name` de `files.readmeKitSiteTexts` | `org` |
| Phrase sous le titre | `tagline` de `files.readmeKitSiteTexts` | Rien |
| Présentation, sous l'en-tête | `files.readmeKitPitch`, son Markdown tel qu'il est écrit | Rien |
| Titre de chaque section | `files.readmeKitSections` | L'identifiant de la section |
| Texte sous le nom de chaque projet | Champ de sa fiche que nomme `projectSummary`, dans chaque langue où il est écrit | Rien |
| Dernière ligne | `signature` de `files.readmeKitSiteTexts` | Rien |

Ces textes, sauf la présentation, sont montrés en texte brut : le Markdown et le HTML n'y sont pas
interprétés. Pour une autre mise en page, remplacer `org-readme.md` ou `projects-table.md`, comme
ci-dessous.

### Les gabarits du kit README

| Cas | Résultat |
|---|---|
| Gabarit du même nom qu'un de ceux du moteur (`zurp-o-matic/readme-kit/`) | Remplace ce gabarit seulement |
| `kit.yml` dans le dossier | Ses textes courts sont donnés à chaque gabarit |
| Clé de `kit.yml` que le moteur donne déjà à un gabarit | Le kit s'arrête, rien n'est publié |
| Gabarit qui nomme une valeur inconnue | Le kit s'arrête, rien n'est publié |
| Gabarits du moteur, traduits | Kit dans une autre langue |

Les valeurs que reçoit un gabarit sont dans son front matter. Les fonctions disponibles sont dans
l'en-tête de `zurp-o-matic/readme-kit.mjs`.

| Valeur donnée à chaque gabarit | Contenu |
|---|---|
| `natures` | Natures qu'un projet peut déclarer, chacune avec ses exigences, d'après `natures` de la configuration (§ 11) |
| `releasedStatus` | Statut que publie l'organisation, `readmeKit.releasedStatus`. Une exigence non remplie à ce statut est le constat le plus grave des natures. Elle reste un avertissement du contrôle d'un membre |

Dans un guide de l'organisation, afficher les exigences d'après `natures` : une liste écrite à la main
ne suit pas la configuration.

| Champ dans un gabarit | Sortie |
|---|---|
| `{{tagline}}`, un texte écrit par langue (§ 4.2) | Chaque langue, dans l'ordre de la fiche, jointes par ` / ` : `The sentence / La phrase` |
| `{{#description}}…{{/description}}`, une liste écrite par langue | Les éléments de chaque langue |
| `{{#inLang}}fr\|…{{/inLang}}` | Les champs contenus, dans cette langue. Un champ sans cette langue : sa première langue |
| Champ écrit une seule fois | Sa valeur |

## 4. Brancher le moteur dans le site Astro

Le moteur ne rend aucune page. Il donne au site une collection de contenu, et un rapport à la fin de
chaque build.

1. Créer `src/content.config.ts`.
2. Ajouter le rapport à `astro.config.mjs`.
3. Lire le catalogue dans les pages.
4. Rendre les produits décrits au § 5, « Ce que les pages doivent rendre ».
5. Suivre la check-list du § 8.4.

Pour voir un site complet, ouvrir celui que donne, avec son code, la section « Démonstration » du README
du dépôt du moteur. Ce dépôt est celui d'où le moteur est pris (§ 2).

### La collection, `src/content.config.ts`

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

### Le rapport, `astro.config.mjs`

L'URL du site vient de la configuration. Le hook écrit le rapport une fois le build terminé :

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

| Sortie du rapport | Condition |
|---|---|
| Journal du build | Chaque build |
| Résumé du job | Sur GitHub Actions |
| `.zurp-catalog/report.md` | Chaque build. Publié par le déploiement |

Sans ce hook, le job `org-readme` échoue : le site est déployé, le kit, le snapshot et le rapport ne
sont pas publiés.

### Lire le catalogue

| Lecteur | Source |
|---|---|
| Page | Collection Astro `repoProducts` |
| Page qui a besoin de l'ordre d'affichage | `assembleCatalog` de `zurp-o-matic/catalog/assemble.mjs` |
| Script lancé après le build | `loadBuiltCatalog` de `zurp-o-matic/catalog/built.mjs`, dans l'ordre d'affichage |

Chaque URL du site que cite le kit README doit être un fichier du site construit. Le déploiement le
vérifie avec `zurp-o-matic/kit-urls.mjs`.

### Le tampon de build

`buildStamp()` de `zurp-o-matic/build-stamp.mjs` dit de quoi le site a été construit. Le site choisit la
place, l'aspect et les mots.

| Clé | Valeur |
|---|---|
| `engine` | Nom du moteur, `zurp-o-matic` |
| `page` | Adresse publique de la page du moteur, en https, finissant par `/`. La même pour tous les sites, sans clé dans la configuration. Un site dont le catalogue contient le moteur peut lier sa propre page de celui-ci |
| `date` | Jour du build en UTC, `AAAA-MM-JJ` |
| `commit` | Commit du site, en entier (40 ou 64 caractères hexadécimaux) : `GITHUB_SHA` quand il a cette forme, sinon `git rev-parse HEAD`, sinon `null` |
| `rev` | 7 premiers caractères de `commit`, ou `null` |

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

| Cas | Résultat |
|---|---|
| Plusieurs appels dans un processus | Le même objet figé, avec une seule date. Avec `astro dev`, le jour de son lancement |
| Racine du site | Répertoire courant, ou `buildStamp({ root })` au premier appel |
| Script lancé après le build | `builtCommit()` donne le commit, `shortRev(commit)` sa forme courte. Le module n'a besoin d'aucun paquet npm |
| Snapshot, rapport, kit README | Ils ne contiennent ni date ni commit du build, et ne changent qu'avec le catalogue |

### 4.1 L'outil d'installation (facultatif)

`zurp-o-matic/install/` propose sur le site d'installer ce que publient les membres :

| Fichier de la release | Installation |
|---|---|
| Firmware ESP | Flashé depuis le navigateur, avec ESP Web Tools |
| Banc web | Page qui pilote la carte par Web Serial |
| `.hex` STM32, `.img.xz` Raspberry Pi | Lien de téléchargement |

| Décidé par | Sujet |
|---|---|
| L'outil | Contrat avec les membres, release lue, validation du manifeste ESP Web Tools et de ses familles de puces, choix du banc, chemins dans `dist/` (chaque dossier versionné par son contenu), fichiers servis par les routes, garde de `dist/` |
| Le site | Affichage ou non de l'installation, sa place, ses textes, son style |
| Le guide des membres (§ 9), d'après la configuration | Fichiers qu'un membre joint à une release |

Les règles de l'outil sont dans l'en-tête de `zurp-o-matic/install/install.mjs`.

1. Installer le paquet npm `esp-web-tools`, à la version exacte du § 2.
2. Déclarer ces sortes dans `artifacts` de `zurp-o-matic.yml`, exactement comme ci-dessous. D'autres sortes de l'organisation peuvent s'y ajouter.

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

3. Appeler `readInstall` dans le module d'interprétation (§ 3) :

   ```js
   import { readInstall } from '../../zurp-o-matic/install/install.mjs';

   export function interpret(product, { bytes }) {
     const { install, problems, published } = readInstall(product, { bytes });
     return { fields: { install }, problems, published };
   }
   ```

4. Appeler `readInstall` de nouveau là où le site lit ses produits, pour que chacun ait `install`. Les octets se lisent avec `artifactFile` de `zurp-o-matic/catalog/loader.mjs`.
5. Créer la route `src/pages/[slug]/firmware/[id]/[file].ts` :

   ```ts
   import type { APIRoute } from 'astro';
   import { getCatalog } from '../../../../data/catalog'; // les produits du site, chacun avec `install`
   import { firmwarePaths, installFileResponse } from '../../../../../zurp-o-matic/install/routes.mjs';

   export async function getStaticPaths() {
     return firmwarePaths(await getCatalog());
   }

   export const GET: APIRoute<{ sha256: string; type: string }> = ({ props }) => installFileResponse(process.cwd(), props);
   ```

6. Créer la route `src/pages/[slug]/bench/[id]/[file].ts`, la même avec `benchPaths`.
7. Appeler `installDistProblems` dans le contrôle de `dist/` du site, après le build.
8. Pour montrer l'installation sur une page, étaler les attributs de `installPage(product)` sur les éléments de la page, et charger ESP Web Tools dans le composant qui contient le bouton :

   ```astro
   <esp-web-install-button {...view.esp.element}>
     <button {...view.esp.activate} class="install-button">{texts.button}</button>
   </esp-web-install-button>
   <script>
     import '../../zurp-o-matic/install/esp-web-tools.mjs';
   </script>
   ```

9. Pour montrer le banc, ouvrir son dialogue depuis un script de la page :

   ```astro
   <script>
     import { openBenchDialogs } from '../../../zurp-o-matic/install/bench-dialog.mjs';
     openBenchDialogs(document);
   </script>
   ```

10. Si une page montre l'installation, appeler `installBlockProblems` sur chaque page de produit, dans le contrôle de `dist/` du site.

| Cas | Résultat |
|---|---|
| Sortes déclarées autrement | Le kit README s'arrête et nomme chaque différence. `installArtifactProblems` donne la même liste au contrôle du site |
| Problème trouvé par `readInstall` | Dans le rapport. Échec du build en mode strict |
| Artefact nommé dans `published` | Marqué comme publié dans le catalogue |
| Installation montrée sur aucune page | Les deux routes restent obligatoires : la garde attend les fichiers dans `dist/` |
| Navigateur qui ne peut pas installer | Message d'ESP Web Tools. La page ne remplit que le slot `activate` |

| Fonction de `zurp-o-matic/install/check-dist.mjs` | Vérifie |
|---|---|
| `installDistProblems(distDir, products)` | Dossiers `firmware/` et `bench/` de chaque produit : fichiers ESP par leur taille, banc par son SHA-256, aucun autre fichier. Aucun autre fichier `*_bench.html` dans tout `dist/` |
| `installBlockProblems(html, product, { distDir })` | Sur une page de produit : le bloc et son ancre, un paragraphe avec le tag installé, le bouton et son script, le banc, les liens de téléchargement et leurs URL. Les mots du bloc ne sont pas vérifiés |
| `installArtifactProblems(artifacts)` | Sortes déclarées dans la configuration |

| Clé de `installPage(product)` | Contenu |
|---|---|
| `tag` | Release installée |
| `block` | Attributs de la `<section>` qui contient l'installation, ancre `#install` |
| `esp` | Attributs de `<esp-web-install-button>` (`element`) et du bouton qu'il contient (`activate`), ou `null` |
| `downloads` | Liens de téléchargement par sorte, chacun avec son nom et ses attributs |
| `bench` | Attributs du bouton, du lien « nouvel onglet », du dialogue et du cadre (`button`, `tab`, `dialog`, `frame`), ou `null` |

`installPage(product)` rend `null` pour un produit sans installation.

### 4.2 Les langues

| Contenu | Langues |
|---|---|
| Champ de `sheetFields` | Écrit une seule fois, ou une fois par langue : un mapping des tags de langue vers sa valeur |
| Manuel | Un fichier par nom et par langue, `<name>.<lang>.md` |
| Kit README | Toutes les langues (§ 3) |

Le moteur n'a pas de langue préférée. Il livre chaque langue telle qu'elle est écrite, et une valeur
écrite une seule fois sans langue. Une page montre la langue de son lecteur avec
`zurp-o-matic/lang/page.mjs`, dont l'en-tête donne chaque règle. La langue montrée est la première
qui s'applique :

1. La langue choisie avec le bouton, quand la page l'a. Le choix est gardé d'une page à l'autre et d'une visite à la suivante.
2. La première langue du navigateur (`navigator.languages`) que la page a. `fr-FR` compte comme `fr`.
3. La langue par défaut du site, `defaultLang`. Le site la donne aux fonctions ci-dessous : la configuration n'a pas de clé pour elle.

| Cas | Résultat |
|---|---|
| Contenu sans la langue montrée | Montré dans la langue par défaut, sinon dans sa première langue. Rien ne dit qu'une traduction manque |
| Pas de JavaScript | Langue par défaut, sinon la première langue du contenu |
| Changement de langue | Aucune requête : chaque langue est dans la page. `<html lang>` et le titre changent, le choix est gardé |
| Stockage bloqué (fenêtre privée) | Le choix n'est pas gardé, la liste ci-dessus s'applique |

Pour brancher une page :

1. Passer chaque contenu écrit par langue à `langVersions(value, defaultLang)` :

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

2. Passer chaque attribut écrit par langue, comme l'`alt` d'une image, à `langAttributes({ alt }, defaultLang)`.
3. Passer chaque sortie qui ne peut pas changer avec le lecteur, comme un `<meta>` ou une image dessinée au build, à `fixedValue(value, defaultLang)`.
4. Ajouter `langHead` à la tête de chaque page, après son `<title>` :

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

5. Ajouter le bouton.

| Fonction | Résultat |
|---|---|
| `langVersions(value, defaultLang)` | `null` pour une valeur écrite une seule fois : la rendre telle quelle. Sinon `group`, les attributs du conteneur, et `versions`, une par langue, chacune avec sa `value` et ses `attrs`. L'élément de chaque version est un enfant direct du conteneur |
| `langAttributes(values, defaultLang)` | Attributs de l'élément : la langue par défaut, et les autres langues appliquées par le script |
| `fixedValue(value, defaultLang)` | Valeur dans la langue par défaut, sinon dans sa première langue |
| `langHead({ langs, defaultLang, titles })` | `style`, qui cache les autres versions sans JavaScript, et `script`, qui applique la langue avant le premier affichage et branche le bouton. `titles`, facultatif : titre de la page par langue |
| `pageLangs(values)` | Langues de la page, d'après les valeurs qu'elle montre |

| Valeur donnée à `langVersions` | Source |
|---|---|
| Champ d'un produit | `product.tagline` |
| Fichiers d'un même nom d'un manuel | `Object.fromEntries(files.map((f) => [f.lang, f]))` |
| Texte du site | Mapping des tags de langue vers le texte |

| Bouton | Balisage |
|---|---|
| Un élément par langue de la page | `data-lang-choice="<lang>"`. Le script pose `aria-pressed` |
| Liste | `<select data-lang-select>`, dont les options sont les langues |

Le moteur ne donne aucun composant : la place, l'aspect et les textes du bouton sont ceux du site.

### 4.3 Un texte dans une image (facultatif)

`textLine` de `zurp-o-matic/text-line.mjs` dessine une ligne de texte, pour une image que le site fait au
build : carte de partage, signature pour les README, affiche provisoire. Le site fournit la police : le
moteur n'en livre aucune.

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

| Élément | Valeur |
|---|---|
| Résultat | `data`, un PNG transparent coupé à l'encre du texte, `width` et `height` |
| Texte | Une ligne par appel, prise telle qu'elle est écrite, `&`, `<` et `>` compris |
| Chemin relatif | Depuis le répertoire courant, la racine du site pendant un build |
| Police variable | Dessinée dans son instance par défaut |

| Cas | Résultat |
|---|---|
| Fichier de police absent, ou qui n'est pas une police | Erreur qui nomme le fichier |
| Caractère sans glyphe dans la police | Erreur qui nomme le fichier, avec la propriété `missingCharacters`, la liste de ces caractères. Aucune autre erreur ne l'a |
| Texte dessiné dans une autre police | Erreur qui nomme le fichier |
| Erreur que le site n'attrape pas | Le build s'arrête, le site en ligne est inchangé |

Ne pas poser un texte directement avec `sharp` : il cherche une police par son nom, et remplace une
police introuvable par une autre sans erreur. Le défaut peut n'apparaître que sur la machine du
déploiement.

| Texte | Traitement |
|---|---|
| Écrit par le site | Pas de `catch` : corriger le texte ou la police avant de publier |
| Écrit par un membre, comme `product.name` | `catch` sur `missingCharacters`, comme dans l'exemple : un caractère d'une fiche ne doit pas arrêter le site de l'organisation. La carte est dessinée sans la ligne, et le journal du build le dit. Toute autre erreur arrête le build |

Le site peut aussi dessiner un autre texte, ou aucune image.

### 4.4 Les liens et les titres d'un manuel (facultatif)

Un membre écrit les liens de son manuel pour GitHub : `setup.en.md#wiring`, `#wiring`,
`../../README.md`. Deux fonctions de `zurp-o-matic/catalog/manual-links.mjs` disent où ils mènent,
depuis le catalogue déjà lu, sans requête. L'en-tête du module donne chaque règle.

`manualLink(product, from, href)` décrit le lien `href`, écrit dans le fichier `from` du manuel (son
chemin, `files[].file`) :

| `kind` | Ce que le lien désigne | Ce qui vient avec |
|---|---|---|
| `manual` | Un fichier du manuel livré par le moteur. Le fichier où le lien est écrit, quand le lien n'a pas de chemin (`#wiring`, `?plain=1`, `#`, ou vide) | `name`, `lang`, `path`, `section`, `sectionFound`, `url` |
| `manual-absent` | Un fichier du manuel non livré : un nom `<name>.<lang>.md`, directement dans le dossier du manuel | `name`, `lang`, `path`, `section`, `url` |
| `repository` | Tout autre fichier ou dossier du dépôt | `path` (vide pour la racine), `url` |
| `outside` | Un chemin qui sort du dépôt | Rien |
| `absolute` | Une adresse : `https:`, `mailto:`, `//hôte` | `url`, inchangée |

| Champ | Valeur |
|---|---|
| `url` | Adresse du lien sur GitHub, sa requête et son fragment conservés (`?plain=1#L3`) |
| `path` | Chemin dans le dépôt. Pour la sorte `repository`, le moteur ne vérifie pas qu'il existe : l'adresse peut ne mener à rien |
| `section` | Section demandée, décodée, ou `null`. Donnée même quand le fichier ne l'a pas : `#install` ou `#top` peut être une ancre de la page |
| `sectionFound` | Si le fichier a la section. `null` quand aucune n'est demandée |
| `lang` | Langue du fichier. Le moteur n'apparie aucun titre d'une langue avec celui d'une autre |

Un encodage mal formé (`%E0%A4`) est pris tel qu'il est écrit. Aucun lien ne lève d'erreur. Un `from`
qui n'est pas un fichier du manuel livré par le moteur en lève une.

`manualHeadings(markdown)` donne les titres d'un fichier, dans l'ordre du texte :

| Champ | Valeur |
|---|---|
| `level` | Niveau du titre, de 1 à 6 |
| `anchor` | Ancre que GitHub lui donne, ou `null` pour un titre fait de ponctuation seule |

Avec `markdown-it` et `html: false`, le n-ième titre de la liste est le n-ième titre de la page.

Les images d'un manuel sont dans le produit. Le moteur n'écrit aucun `<img>` : le site relie chaque image
que montre un texte à celle que le moteur livre.

| Champ | Valeur |
|---|---|
| `files[].images[].src` | Image montrée par le fichier, son adresse telle que `markdown-it` la donne dans `src` |
| `files[].images[].target` | Chemin de cette image dans le dépôt, ou `null` pour une adresse sur le web ou un chemin hors du dépôt |
| `manual.images[].source` | Chemin dans le dépôt d'une image livrée. Une image dont le `target` n'est aucun `source` n'est pas livrée, et le rapport dit pourquoi |
| `manual.images[].image` | L'image pour une page : `src`, `width` et `height`, comme Astro donne une image locale. Dans la collection `repoProducts` seulement |
| `manual.images[].file` | Nom de son fichier dans `.zurp-catalog/manual/`, pour un script lancé après le build |

Le site décide du rendu, de l'`id` de chaque titre, des onglets, de la place et de la taille des images,
des fichiers et des langues montrés, et de ce que devient un lien dont le fichier ou la section est
absent, ou une image non livrée.

Dans cet exemple, la page tient chaque texte du manuel dans un élément dont l'`id` est `<name>.<lang>`
(`setup.en`). Le fichier `src/lib/manual.mjs` :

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

// L'image d'un texte : celle que le moteur livre, jamais plus large que son conteneur. Une image non livrée
// laisse son texte alternatif : son adresse, écrite pour GitHub, ne mène à rien sur le site.
function placeImage(token, product, file) {
  const target = file.images.find((i) => i.src === token.attrGet('src'))?.target;
  const delivered = product.manual.images.find((i) => i.source === target);
  if (!delivered) {
    // `target` est null ou absent de `images` : le rapport du build la nomme.
    const alt = markdown.renderer.renderInlineAsText(token.children, markdown.options, {});
    Object.assign(token, { type: 'text', tag: '', content: alt });
    return;
  }
  const { src, width, height } = delivered.image;
  // Les dimensions réservent la place de l'image avant son chargement.
  const attributes = { src, width, height, loading: 'lazy', style: 'max-width: 100%; height: auto' };
  for (const [name, value] of Object.entries(attributes)) token.attrSet(name, String(value));
}

// Le HTML de `file`, un des fichiers de l'onglet `name` ; `tabs` : les noms des onglets que montre la page.
// `product` : le `data` d'une entrée de la collection `repoProducts`.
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

Une page qui montre chaque texte du manuel, `src/pages/[slug].astro` :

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

| Image de l'exemple | Rendu |
|---|---|
| Livrée par le moteur | L'image d'origine, copiée par Astro dans `dist/` |
| Plus large que son conteneur | Réduite à la largeur du conteneur, ses proportions gardées |
| Non livrée : absente, hors du dossier d'assets, sur le web, d'un format refusé ou illisible | Son texte alternatif, à sa place |

| Lien de l'exemple | Mène à |
|---|---|
| Section que le fichier a | La section |
| Section que le fichier n'a pas | Le début du texte. Une page qui a ses propres ancres teste d'abord `link.section` |
| Fichier que la page ne montre pas | GitHub |
| Chemin hors du dépôt | Le dépôt |

## 5. Le build hors ligne, la porte de publication, le mode strict

### La source du catalogue

| `ZURP_CATALOG` | Source | Jeton |
|---|---|---|
| `github` | L'organisation sur GitHub | `ZURP_GITHUB_TOKEN`. Le déploiement lui donne son `GITHUB_TOKEN` |
| `simulator` | Le dossier `files.simulator`, hors ligne | Aucun |
| Absente | Aucune : le build échoue | Aucun |

### Le simulateur

| Chemin dans `files.simulator` | Contenu |
|---|---|
| `repos/<name>/` | Fichiers du dépôt, sur sa branche par défaut |
| `releases/<name>.json` | Ses releases |
| `releases/<name>/<tag>/` | Fichiers joints à une release |
| `licenses/<name>.json` | Sa licence, telle que GitHub la détecte |
| `repos/<orgReadmeRepo>/zurp-o-matic/snapshot.json` | Snapshot déjà publié, pour la comparaison |

Le format est dans l'en-tête de `simulatorBackend`, `zurp-o-matic/catalog/source.mjs`.

| Cas | Résultat |
|---|---|
| Dossier `repos/` absent | Le build échoue |
| Aucun membre dans `repos/` | Catalogue vide : le kit README s'arrête |

Pour remplir le simulateur avec seedfault, le projet d'homologation du § 8.1 :

```sh
node zurp-o-matic/seedfault.mjs --out catalog-simulator/repos/seedfault  # <files.simulator>/repos/seedfault
```

### Le build hors ligne

Sur un clone du site :

```sh
npm ci
ZURP_CATALOG=simulator npm run build    # le site, dans dist/ ; le snapshot et le rapport dans .zurp-catalog/
node zurp-o-matic/readme-kit.mjs        # le kit README, dans .zurp-catalog/readme-kit/
node zurp-o-matic/kit-urls.mjs          # chaque URL du site que cite le kit est un fichier de dist/
node zurp-o-matic/publish-gate.mjs      # refuse : ce catalogue a été lu dans le simulateur
node --test zurp-o-matic/test/*.test.mjs  # la suite propre du moteur, sur son organisation fictive
```

### Quand lancer les vérifications du moteur

| Commande | Quand |
|---|---|
| `node zurp-o-matic/integrity.mjs` | À chaque CI |
| `node --test zurp-o-matic/test/*.test.mjs` | Quand `zurp-o-matic/`, la version de Node ou `package-lock.json` change. La suite ne lit rien d'autre du site |

### La porte de publication

`node zurp-o-matic/publish-gate.mjs` lit le snapshot du build. Le déploiement la lance avant de publier
le site et le kit.

| Catalogue | Résultat |
|---|---|
| Lu sur GitHub | Accepté |
| Lu dans le simulateur | Refusé. Il peut être construit n'importe où, CI du site comprise |
| Snapshot absent ou illisible | Refusé |

### Le mode strict

| Problème | `strict: false`, par défaut | `strict: true` |
|---|---|---|
| Membre écarté | Reste du catalogue publié | Échec |
| Champ d'une fiche mal formé | Publié sans | Échec |
| Champ attendu et manquant | Publié sans | Échec |
| Affiche déclarée et écartée : fichier absent ou indécodable | Publié sans | Échec |
| Image d'en-tête de README (`readmeImage`) écartée : fichier absent ou indécodable | Publié sans | Échec |
| Release ignorée : date illisible | Publié sans | Échec |
| Fichier ou image d'un manuel écarté | Publié sans | Échec |
| Partie écartée par l'interprétation | Publié sans | Échec |
| Section ou statut hors du vocabulaire | Publié tel quel | Échec |
| Affiche non déclarée | Publié sans, signalé | Publié sans, signalé |
| Champ d'une fiche ignoré : inconnu ou déduit par le moteur | Signalé | Signalé |
| Nature mal déclarée, ou exigence d'une nature non remplie | Signalé | Signalé |
| Avis de l'interprétation | Signalé | Signalé |
| Écart avec le snapshot publié | Signalé | Signalé |
| Membre en décalage avec le kit README | Signalé | Signalé |

Le rapport nomme chaque problème et sa raison. Sur un échec, rien n'est publié.

### Ce qui écarte un membre

| Élément | Refusé |
|---|---|
| Fiche | YAML invalide, ou qui n'est pas un mapping |
| `name`, `section`, `status` | Manquant, ou qui n'est pas un texte |
| Slug (nom du dépôt en minuscules) | Inutilisable comme adresse de page, ou listé dans `reservedSlugs` |

Toute autre faute laisse le membre publié :

| Faute dans la fiche | Résultat | Problème signalé |
|---|---|---|
| Champ ni du moteur ni de `sheetFields`, ou déduit par le moteur | Ignoré | `sheet-field-ignored` |
| Champ qui n'est pas de son type | Écarté | `sheet-field-left-out` |
| Champ de `sheetFields` non `optional`, non écrit | Publié sans | `sheet-field-missing` |
| Section ou statut hors du vocabulaire, casse mise à part | Publié tel quel | `sheet-off-vocabulary` |
| `poster` ou `readmeImage` hors du dossier des assets, ou d'une extension refusée | Jamais lu, publié sans | `sheet-field-left-out` |
| Fichier de `poster` absent ou indécodable | Publié sans affiche | `poster-left-out` |
| `poster` non déclaré : permis, pas une faute | Publié sans affiche | `poster-undeclared` |
| Fichier de `readmeImage` absent ou indécodable | Publié sans | `readme-image-left-out` |
| `readmeImage` non déclaré | Publié sans | Aucun |

Le contrôle d'un membre, dans sa CI, échoue sur ce qui écarte le membre. Il signale le reste en
avertissements.

### Ce que les pages doivent rendre

Chaque page, carte ou URL du site doit accepter ces produits :

| Produit | Rendu |
|---|---|
| Section hors du vocabulaire | Section montrée après les autres. Ordre du moteur : `vocabulary.sections`, puis les autres par nom |
| Statut hors du vocabulaire | Statut sans libellé propre |
| Champ de `sheetFields` absent, `optional` ou non | Produit sans ce champ |
| Pas d'affiche : `poster` vaut `null` dans la collection, `posterPath` et `posterFile` dans le snapshot | Aucune image : son fichier n'existe pas |

| Kit README du moteur | Sortie |
|---|---|
| Section sans titre dans les textes du site | Titrée par son identifiant |
| Produit sans affiche | Pas d'affiche. L'en-tête de son README montre son `readmeImage`, quand il en a un |

| Dans un gabarit de l'organisation | Condition à écrire |
|---|---|
| `posterPath` | `{{#posterPath}}…{{/posterPath}}` |
| URL du site tirée de l'affiche | La même, sauf si le site sert cette URL pour chaque produit : `zurp-o-matic/kit-urls.mjs` échoue sur une URL qui n'est pas un fichier de `dist/` |

### L'image d'en-tête d'un README

Un membre peut nommer dans sa fiche, par `readmeImage`, une image qui remplace l'affiche dans l'en-tête
de son README. C'est un champ du moteur : `sheetFields` ne peut pas le déclarer.

| Champ du produit | Valeur |
|---|---|
| `posterPath` | Chemin de l'affiche. Le site montre l'affiche partout |
| `readmeImagePath` | Chemin de l'image dans le dépôt du membre, ou `null`. Le site n'en a aucun fichier local |

| Gabarit | Image |
|---|---|
| `product-header.md` du moteur | `readmeImagePath`, sinon l'affiche |
| `projects-table.md` du moteur | L'affiche |
| `product-header.md` de l'organisation | Employer `readmeImagePath`, comme ci-dessous. Sinon l'image n'est montrée nulle part |
| `projects-table.md` de l'organisation | `readmeImagePath` est disponible, de la même façon |
| `guide.md` de l'organisation | Décrire le champ, et demander de recoller l'en-tête quand `readmeImage` est ajouté, changé ou retiré |

```
{{#readmeImagePath}}<img src="{{readmeImagePath}}" alt="Preview" width="800">{{/readmeImagePath}}
{{^readmeImagePath}}{{#posterPath}}<img src="{{posterPath}}" alt="Poster" width="420">{{/posterPath}}{{/readmeImagePath}}
```

## 6. Le workflow de déploiement

1. Copier [`deploy.yml`](deploy.yml) en `.github/workflows/deploy.yml` du dépôt du site.
2. Ajouter les contrôles propres du site sur le build à l'endroit marqué « THE SITE'S OWN CHECKS », chacun dans son étape.
3. Changer les déclencheurs, si besoin.
4. Ajouter la garde du propriétaire, si le dépôt peut être copié sous un autre propriétaire.

Garder les étapes du moteur telles quelles, dans leur ordre. Le fichier ne nomme aucune organisation :
ses valeurs viennent de `zurp-o-matic.yml` et de GitHub.

### Jobs

| Job | Fonction |
|---|---|
| `build` | Construit et vérifie le site et le kit README |
| `deploy` | Déploie le site sur GitHub Pages |
| `org-readme` | Extrait le dépôt du README de l'organisation avec `README_SYNC_TOKEN`, remplace `profile/README.md`, `readme-kit/`, `zurp-o-matic/snapshot.json` et `zurp-o-matic/report.md`, commite si un fichier a changé |

Étapes de `build` :

1. Vérifier le dossier du moteur contre son manifeste.
2. Installer les dépendances.
3. Lire dans la configuration le dépôt du README de l'organisation.
4. Construire le site, avec le catalogue lu sur GitHub.
5. Lancer les contrôles propres du site.
6. Écrire le kit README.
7. Vérifier les URL du kit contre `dist/`.
8. Passer la porte de publication.
9. Téléverser le site, le kit, le snapshot et le rapport.

### Déclencheurs

| Déclencheur | Origine |
|---|---|
| Push sur `main` | Le dépôt du site |
| Événement `zurp-catalog` | Workflow de signal d'un membre |
| Lancement manuel | GitHub Actions |
| `schedule`, une fois par jour | Rattrape un signal perdu. Sans lui, un signal perdu attend le déploiement suivant |

### Runs annulés

Plusieurs signaux en peu de temps laissent des runs marqués « Cancelled » dans les Actions du dépôt du
site. C'est normal : aucune action n'est nécessaire.

| Élément | Valeur |
|---|---|
| Cause | `concurrency` du workflow, groupe `pages` : un run en cours, un en attente. Un nouveau run prend la place de celui qui attend, que GitHub annule ([Control the concurrency of workflows and jobs](https://docs.github.com/en/actions/how-tos/write-workflows/choose-when-workflows-run/control-workflow-concurrency)) |
| Run en cours | Jamais annulé par un nouveau : `cancel-in-progress: false` |
| Changements des runs annulés | Dans le dernier run : chaque run relit tous les membres sur GitHub, à son build |
| Run à regarder | Le dernier. Il doit réussir |

### Tester les contrôles propres du site

1. Copier un `dist/` construit.
2. Altérer la copie.
3. Lancer le contrôle sur la copie, et chercher le message de la règle éprouvée.
4. Retirer la règle du contrôle, et voir le test échouer une fois.

| Pratique | Raison |
|---|---|
| Mettre plusieurs altérations dans une copie, chacune là où elle n'en cache pas une autre, et reconnaître chacune à son message | Copier et lire `dist/` prend l'essentiel du temps |
| Lancer un contrôle qui ne lit que le CSS une fois par CSS différent | Plusieurs pages partagent souvent le même CSS |
| Chercher le message de la règle, au-delà de l'échec du contrôle | Une autre règle peut refuser la même altération |

### La garde du propriétaire

Une copie du dépôt du site sous un autre propriétaire lance aussi ce workflow : un fork, ou un dépôt qui
portait le site dans un dossier et le met à sa racine. Elle déploie le site sur ses propres Pages, et
pousse le kit dans votre `.github` si son jeton le permet.

1. Ajouter cette condition à chaque job, `build`, `deploy` et `org-readme` :

   ```yaml
   if: github.repository_owner == 'Acme-Tools'
   ```

2. Remplacer `Acme-Tools` par votre organisation, écrite en toutes lettres : GitHub évalue la condition avant le checkout, quand `zurp-o-matic.yml` ne peut pas être lu.
3. Si `org` change dans `zurp-o-matic.yml`, changer aussi la condition.

La condition ne demande ni secret ni variable.

## 7. GitHub : Pages, le dépôt `.github`, les deux jetons

### 7.1 Pages

1. Dans le dépôt du site, ouvrir Settings → Pages → Build and deployment.
2. Régler Source sur GitHub Actions.

| Élément | Valeur |
|---|---|
| Action qui déploie | `actions/deploy-pages` |
| Permissions qu'elle demande | `pages: write` et `id-token: write`, déclarées dans le workflow de référence |
| Fichiers cachés de `dist/`, comme `.well-known/` | Publiés avec le reste : la référence téléverse le site avec `include-hidden-files: true` |

Documentation de GitHub :

- [Configuring a publishing source for your GitHub Pages site — Publishing with a custom GitHub Actions workflow](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site#publishing-with-a-custom-github-actions-workflow)
- [Using custom workflows with GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages)

### 7.2 Le dépôt du README de l'organisation, `<org>/.github`, public

1. Créer le dépôt `.github` dans l'organisation, **public**.
2. Ajouter un premier commit, par exemple avec le « Add a README file » de GitHub : le déploiement a besoin d'une branche par défaut à extraire.
3. Nommer le dépôt dans `zurp-o-matic.yml` : `orgReadmeRepo: .github`.

| Élément | Si le dépôt est privé |
|---|---|
| README de l'organisation, `profile/README.md` | Non affiché : GitHub ne l'affiche que depuis un dépôt public nommé `.github` ([Customizing your organization's profile](https://docs.github.com/en/organizations/collaborating-with-groups-in-organizations/customizing-your-organizations-profile#adding-a-public-organization-profile-readme)) |
| Contrôle des membres | Jamais lancé. La CI de chaque membre récupère le contrôle et la configuration sans jeton, à `https://raw.githubusercontent.com/Acme-Tools/.github/HEAD/readme-kit/check/`. La récupération échoue, l'étape avertit qu'aucun contrôle n'a tourné, et passe |

### 7.3 `README_SYNC_TOKEN` — le déploiement pousse dans `<org>/.github`

Le job `org-readme` pousse dans un autre dépôt que le sien. Le `GITHUB_TOKEN` du job ne peut pas le
faire.

1. Créer un jeton d'accès personnel à granularité fine (*fine-grained personal access token*) avec les réglages ci-dessous. Cette adresse ouvre le formulaire avec son nom, son propriétaire, sa durée et sa permission déjà remplis : `https://github.com/settings/personal-access-tokens/new?name=README_SYNC_TOKEN&target_name=Acme-Tools&expires_in=90&contents=write`. Remplacer `Acme-Tools` par votre organisation, et `90` par le nombre de jours. Choisir le dépôt à la main : l'adresse ne peut pas le donner.
2. Si l'organisation exige l'approbation des jetons à granularité fine, le faire approuver par un propriétaire. D'ici là, le jeton reste `pending` et ne lit que les ressources publiques.
3. L'enregistrer comme secret nommé `README_SYNC_TOKEN` dans le dépôt du site : Settings → Secrets and variables → Actions. Un secret d'organisation que le dépôt du site peut lire convient aussi.
4. Noter sa date d'expiration (§ 7.5).

| Réglage | Valeur |
|---|---|
| Resource owner | L'organisation |
| Repository access | Only select repositories → `Acme-Tools/.github`, et aucun autre |
| Permission de dépôt | **Contents: Read and write**. Le checkout lit le dépôt, et le commit est poussé avec git en HTTPS |
| Metadata | Read-only, ajoutée par le formulaire à tout jeton qui reçoit une permission de dépôt *(non vérifié : introuvable dans la documentation de GitHub ; page la plus proche : [Permissions required for fine-grained personal access tokens — Metadata](https://docs.github.com/en/rest/authentication/permissions-required-for-fine-grained-personal-access-tokens#repository-permissions-for-metadata))* |
| Toute autre permission | Aucune. Le kit n'écrit aucun fichier sous `.github/workflows/` de ce dépôt |
| Expiration | § 7.5 |

| Sujet | Documentation de GitHub |
|---|---|
| Propriétaire de la ressource, accès aux dépôts, approbation. L'exemple « Push access to repositories » est `contents=write` | [Managing your personal access tokens — Creating a fine-grained personal access token](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/managing-your-personal-access-tokens#creating-a-fine-grained-personal-access-token) |
| Paramètres de l'adresse du formulaire : `name`, `target_name`, `expires_in` (1 à 366, ou `none`), et une permission. Aucun ne donne le dépôt | [Managing your personal access tokens — Supported query parameters](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/managing-your-personal-access-tokens#supported-query-parameters) |
| Permission Contents | [Permissions required for fine-grained personal access tokens — Contents](https://docs.github.com/en/rest/authentication/permissions-required-for-fine-grained-personal-access-tokens#repository-permissions-for-contents) |
| Blocage, approbation et durée de vie maximale des jetons à granularité fine dans une organisation | [Setting a personal access token policy for your organization](https://docs.github.com/en/organizations/managing-programmatic-access-to-your-organization/setting-a-personal-access-token-policy-for-your-organization) |

### 7.4 `ZURP_SITE_DISPATCH` — les membres préviennent le site

Le workflow de signal de chaque membre, `zurp-site.yml` du kit README, envoie l'événement
`zurp-catalog` au dépôt du site (`POST /repos/{owner}/{repo}/dispatches`). Il lit le jeton dans le
secret d'organisation `ZURP_SITE_DISPATCH`.

1. Créer un jeton d'accès personnel à granularité fine avec les réglages ci-dessous. Adresse du formulaire déjà rempli, comme au § 7.3 : `https://github.com/settings/personal-access-tokens/new?name=ZURP_SITE_DISPATCH&target_name=Acme-Tools&expires_in=90&contents=write`. Remplacer `Acme-Tools` et `90`, et choisir le dépôt à la main.
2. Le faire approuver, si l'organisation l'exige (§ 7.3).
3. Ouvrir, dans l'organisation, Settings → Secrets and variables → Actions → New organization secret.
4. Nommer le secret `ZURP_SITE_DISPATCH`, et coller le jeton.
5. Régler Repository access sur All repositories.
6. Noter la date d'expiration du jeton (§ 7.5).

Avec la CLI GitHub, ces commandes remplacent les étapes 3 à 5 :

```sh
gh auth login --scopes "admin:org"    # une fois : le droit de gérer les secrets d'une organisation
gh secret set --org Acme-Tools ZURP_SITE_DISPATCH --visibility all
```

`gh` n'a pas le droit `admin:org` par défaut ([Using secrets in GitHub Actions — Creating secrets for an organization](https://docs.github.com/en/actions/how-tos/write-workflows/choose-what-workflows-do/use-secrets#creating-secrets-for-an-organization)).
Un propriétaire de l'organisation confirme la connexion dans un navigateur. La seconde commande demande le jeton. Sans `--visibility`, seuls les
dépôts privés reçoivent le secret, et les membres sont publics ([Using secrets in GitHub Actions — Creating secrets for an organization](https://docs.github.com/en/actions/how-tos/write-workflows/choose-what-workflows-do/use-secrets#creating-secrets-for-an-organization)).

| Réglage | Valeur |
|---|---|
| Resource owner | L'organisation |
| Repository access | Only select repositories → le dépôt du site, `Acme-Tools/acme-tools.github.io`, et aucun autre |
| Permission de dépôt | **Contents: Read and write**, exigée pour créer un événement `repository_dispatch` |
| Metadata | Read-only, comme au § 7.3 *(non vérifié, même page la plus proche)* |
| Expiration | § 7.5 |

| Sujet | Documentation de GitHub |
|---|---|
| Permission Contents, `POST /repos/{owner}/{repo}/dispatches` : write | [Permissions required for fine-grained personal access tokens — Contents](https://docs.github.com/en/rest/authentication/permissions-required-for-fine-grained-personal-access-tokens#repository-permissions-for-contents) |
| Paramètres de l'adresse du formulaire | [Managing your personal access tokens — Supported query parameters](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/managing-your-personal-access-tokens#supported-query-parameters) |
| Point d'accès qui reçoit le signal | [Create a repository dispatch event](https://docs.github.com/en/rest/repos/repos#create-a-repository-dispatch-event) |

| Repository access du secret | Membres qui le reçoivent |
|---|---|
| All repositories | Tous |
| Selected repositories | Ceux ajoutés à la liste. Un nouveau membre ne le reçoit pas tant qu'il n'y est pas ajouté |
| Private repositories | Aucun membre public |

| Élément | Pour un membre qui ne reçoit pas le secret |
|---|---|
| Jeton du signal | Chaîne vide ([Using secrets in GitHub Actions — Using secrets in a workflow](https://docs.github.com/en/actions/how-tos/write-workflows/choose-what-workflows-do/use-secrets#using-secrets-in-a-workflow)) |
| Run du workflow de signal | Échoue, dans les Actions du membre |
| Site | Non prévenu. Son journal de build n'en dit rien |
| Changement du membre | Publié au prochain rebuild quotidien, ou au prochain déploiement pour une autre raison |

### 7.5 Expiration et renouvellement

1. Choisir l'expiration de chaque jeton à sa création.
2. Noter la date là où vous la verrez.
3. Avant cette date, créer un nouveau jeton avec les mêmes réglages, et remplacer la valeur du secret.

| Cas | Résultat |
|---|---|
| Durée de vie d'un jeton à granularité fine | Limitée par l'organisation, à 366 jours par défaut ([Setting a personal access token policy for your organization — maximum lifetime](https://docs.github.com/en/organizations/managing-programmatic-access-to-your-organization/setting-a-personal-access-token-policy-for-your-organization#enforcing-a-maximum-lifetime-policy-for-personal-access-tokens)) |
| Jeton inutilisé depuis un an | Révoqué par GitHub ([Token expiration and revocation](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/token-expiration-and-revocation)) |
| Jeton expiré ou révoqué | Il ne peut pas être restauré (même page). En créer un nouveau |

| Jeton expiré | Résultat |
|---|---|
| `README_SYNC_TOKEN` | Le job `org-readme` échoue à son checkout. Le site est toujours déployé. Le README de l'organisation, le kit, le contrôle des membres, le snapshot et le rapport ne sont plus publiés, et les builds suivants se comparent à un ancien snapshot |
| `ZURP_SITE_DISPATCH` | Le signal de chaque membre échoue. Seuls les déclencheurs propres du site le reconstruisent : le rebuild quotidien publie un changement dans la journée |

#### Le rebuild quotidien

GitHub désactive les workflows planifiés d'un dépôt public après 60 jours sans activité
([Events that trigger workflows — schedule](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#schedule)).

1. Regarder de temps en temps les Actions du dépôt du site.
2. Si le workflow est désactivé, le réactiver ([Disabling and enabling a workflow](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/disable-and-enable-workflows)).

#### Une GitHub App à la place d'un jeton personnel

Une GitHub App installée sur l'organisation peut émettre un jeton de courte durée dans le workflow.
Aucun jeton personnel n'est stocké ([Making authenticated API requests with a GitHub App in a GitHub Actions workflow](https://docs.github.com/en/apps/creating-github-apps/authenticating-with-a-github-app/making-authenticated-api-requests-with-a-github-app-in-a-github-actions-workflow)).

1. Donner à l'App les permissions du jeton qu'elle remplace, sur le même dépôt.
2. Ajouter au workflow l'étape qui émet le jeton.
3. Utiliser ce jeton là où la référence lit le secret.

## 8. Le premier déploiement, et comment le vérifier

### 8.1 Avant lui : seedfault, un membre pour homologuer l'installation

Il faut un membre au premier déploiement : le kit README refuse un catalogue vide, et rien n'est
déployé. Le moteur fournit seedfault, le projet d'homologation de zurp-o-matic. Il sert à vérifier que
le moteur s'est bien déployé. Il est complet : une fiche, une affiche, un manuel en deux langues avec
une image.

1. Depuis la racine du site, écrire son dépôt dans un dossier absent ou vide :

   ```sh
   node zurp-o-matic/seedfault.mjs --out ../seedfault
   ```

2. Créer le dépôt `Acme-Tools/seedfault` sur GitHub, public et vierge : ni README, ni licence, ni `.gitignore`. Le nommer exactement `seedfault` : l'adresse de sa page et les liens de son README découlent de ce nom.
3. Le pousser tel quel :

   ```sh
   cd ../seedfault
   git init -b main
   git add .
   git commit -m "seedfault, pour homologuer l'installation"
   git remote add origin https://github.com/Acme-Tools/seedfault.git
   git push -u origin main
   ```

Ce push envoie le signal (§ 7.4). Si le site est déjà sur `main` avec son workflow, le premier
déploiement démarre de lui-même.

Ne modifier aucun fichier de seedfault, sa fiche comprise : l'installation est homologuée quand le
moteur le publie tel qu'il est écrit.

La commande ne demande ni build, ni réseau, ni jeton.

| Élément écrit | Origine |
|---|---|
| Noms du dossier, de la fiche et du manuel | `members` de la configuration |
| En-tête, pied de page et liens du README, workflow de signal | Kit README et configuration de l'organisation |
| Tout autre fichier | seedfault, inchangé |

| Cas | Résultat |
|---|---|
| Dossier non vide | Refusé, rien n'est écrit |
| Dépôt du site inconnu (`siteRepo`, § 11) | Aucun workflow de signal n'est écrit, et la commande le dit |
| Section `homologation` et statut `released` dans le vocabulaire, comme au § 3 | seedfault est publié, en mode strict aussi |
| Section ou statut hors du vocabulaire | seedfault est publié, et chacun est rapporté. En mode strict, le build échoue (§ 5) |
| Champ requis par `sheetFields` que seedfault n'écrit pas | seedfault est publié, et le champ est rapporté. En mode strict, le build échoue (§ 5) |

### 8.2 Le déploiement

1. Pousser le site sur `main`, ou lancer le workflow à la main : Actions → Deploy to GitHub Pages → Run workflow.
2. Lire le rapport du catalogue, dans le résumé du job `build`. Le moteur l'écrit en anglais.
3. Vérifier les points listés à la fin de cette section.
4. Relancer le workflow, et attendre sa fin. Puis le lancer une troisième fois, et vérifier les commits avec le tableau « Déploiement » ci-dessous.

| Partie du rapport | Contenu |
|---|---|
| Membres publiés | Chacun avec son origine |
| Dépôts écartés | Chacun avec la raison |
| Comparaison | Écarts avec le snapshot publié |

Au premier déploiement, aucun snapshot n'est publié. Le rapport le dit par cette ligne, qui n'est pas
une erreur :

```
comparison: no snapshot published (Acme-Tools/.github, zurp-o-matic/snapshot.json) — a first publication, nothing compared
```

| Snapshot publié | Résultat de la comparaison |
|---|---|
| Aucun | La ligne ci-dessus, aucun problème |
| Lisible | `comparison: with the snapshot published (Acme-Tools/.github, zurp-o-matic/snapshot.json), 3 product(s) — 0 problem(s)` |
| Illisible : pas du JSON, pas un snapshot, ou d'un autre contrat | Problème `comparison-impossible`, rapporté. Le build n'échoue pas |

Chaque déploiement se compare au snapshot du précédent, et publie le résultat de la comparaison dans son
propre snapshot et son propre rapport. Un résultat qui change fait un commit.

| Déploiement | Commit de `org-readme` |
|---|---|
| Premier | Tous les fichiers : aucun snapshot n'était publié |
| Deuxième, quand rien n'a changé | `zurp-o-matic/snapshot.json` et `zurp-o-matic/report.md` : la comparaison passe de « no snapshot published » à « with the snapshot published » |
| Troisième, quand rien n'a changé | Aucun : « README kit, snapshot and report already up to date » |
| Celui qui publie un membre ajouté ou retiré | Le changement |
| Le suivant, quand rien d'autre n'a changé | Un commit de plus, des deux mêmes fichiers : la comparaison donne le nombre de produits du snapshot publié, qui a changé |
| Celui d'après, quand rien d'autre n'a changé | Aucun |

| Point à vérifier | Attendu |
|---|---|
| URL du site, donnée par le job `deploy` | Le site est en ligne |
| `Acme-Tools/.github` | Un nouveau commit du déploiement, avec chaque fichier listé au § 1 |
| Page de l'organisation sur GitHub | Le README de l'organisation |
| `https://raw.githubusercontent.com/Acme-Tools/.github/HEAD/readme-kit/check/zurp-o-matic.yml`, sans être connecté | La configuration de l'organisation |
| Troisième déploiement, quand rien n'a changé | `org-readme` ne commite rien |

### 8.3 L'installation homologuée, et seedfault retiré

L'installation est homologuée quand seedfault, poussé tel quel, se voit à ces endroits :

| Endroit | Attendu |
|---|---|
| Sa page sur le site | Son affiche, son manuel, et l'image de son manuel, une vue éclatée dans `assembly` |
| Onglets de son manuel | `overview`, `assembly`, `setup` et `usage`. Le moteur livre les quatre fichiers. Un site qui ne montre que les onglets de `vocabulary.manualTabs` ne montre que ceux qui y figurent : la liste du § 3 a les quatre |
| README de l'organisation, sur la page de l'organisation | seedfault dans la liste |
| Rapport | `1 product(s) published, 0 skipped` quand il est le seul membre, et une ligne `seedfault` avec son dépôt et son manuel |

Ces avertissements sont normaux, et seedfault est publié malgré tout :

| Avertissement | Cause |
|---|---|
| Champs ignorés | seedfault écrit des champs que l'organisation ne déclare pas. Avec la configuration du § 3 : `slogan`, `category`, `posterAlt`, `accent`, `measurements`, `fileStatus` |
| Ligne du contrôle absente | seedfault n'a pas de CI |

Pour retirer seedfault :

1. Attendre qu'au moins un autre membre soit publié. Sans autre membre, le catalogue serait vide et le kit README le refuserait : chaque déploiement échouerait, et le site en ligne garderait seedfault.
2. Supprimer le dépôt `Acme-Tools/seedfault`.
3. Lancer le workflow à la main, ou attendre le rebuild quotidien : la suppression n'envoie aucun signal.

Le rapport de ce déploiement dit `product gone since the last deployment`. Le rapport suivant ne le dit
plus.

### 8.4 La check-list d'un site fini

1. Faire chaque point du premier tableau, et le vérifier sur le site en ligne.
2. Préparer les fichiers du second tableau, et les donner à l'humain avec l'adresse de chaque réglage.
3. Dire ce qui est fait, et ce qui attend l'humain.

Ce que l'agent fait seul :

| Point | Fait quand |
|---|---|
| Favicon | Chaque page a un `<link rel="icon">`, dont le fichier est dans `dist/` |
| Page 404 | `src/pages/404.astro` existe, et une adresse qui n'existe pas la montre. GitHub Pages sert `404.html` ([Creating a custom 404 page](https://docs.github.com/en/pages/getting-started-with-github-pages/creating-a-custom-404-page-for-your-github-pages-site)) |
| Carte d'aperçu | Chaque page a `og:title`, `og:description` et `og:image`, l'adresse `https://` complète d'une image de `dist/`. Pour y dessiner un texte : § 4.3 |
| Rendu sur mobile | À 360 px de large, aucune page ne défile de côté : accueil, produit, manuel avec son image, tableaux, page 404 |
| Produit sans affiche | Sa carte, sa page et sa carte d'aperçu ne montrent aucune image cassée (§ 5) |
| Chaque langue | Chaque page est lue dans chaque langue : textes, titre, bouton, `<html lang>` (§ 4.2) |
| README de l'organisation | `profile/README.md` montre le nom, la phrase, la présentation et les titres des sections (§ 3) |
| Nom, description et adresse de l'organisation | Réglés : `gh api --method PATCH /orgs/Acme-Tools -f name='…' -f description='…' -f blog='https://acme-tools.github.io'`. La description a 160 caractères au plus, et le compte est propriétaire ([Update an organization](https://docs.github.com/en/rest/orgs/orgs#update-an-organization)) |
| Description de chaque dépôt | Réglée, avec l'adresse de sa page : `gh repo edit Acme-Tools/<repository> --description '…' --homepage '…'` ([Update a repository](https://docs.github.com/en/rest/repos/repos#update-a-repository)) |
| Workflow de contrôle des membres | Chaque membre a `.github/workflows/zurp-check.yml`, ou l'étape dans sa CI, et le rapport ne dit plus que sa ligne manque (§ 9). seedfault reste sans elle (§ 8.3) |

Ce que l'agent demande à l'humain :

| Point | Préparé par l'agent | Réglage | Pourquoi l'humain |
|---|---|---|---|
| Avatar de l'organisation | Une image carrée, lisible en petit | `https://github.com/organizations/Acme-Tools/settings/profile` → Upload new picture | GitHub ne décrit que ce réglage ([Changing your organization's profile picture](https://docs.github.com/en/organizations/collaborating-with-groups-in-organizations/customizing-your-organizations-profile#changing-your-organizations-profile-picture)), et [Update an organization](https://docs.github.com/en/rest/orgs/orgs#update-an-organization) n'a aucun paramètre pour lui |
| Carte d'aperçu de chaque dépôt, celui du site et `.github` compris | Une image par dépôt : PNG, JPG ou GIF de moins de 1 Mo, 1280 × 640 px | `https://github.com/Acme-Tools/<repository>/settings` → Social preview → Edit → Upload an image | GitHub ne décrit que ce réglage ([Customizing your repository's social media preview](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/customizing-your-repository/customizing-your-repositorys-social-media-preview)). Qu'aucune API ne le permette : *(non vérifié)* |

## 9. Les membres

Envoyer les membres à leur guide, `readme-kit/README.md` de `Acme-Tools/.github`. Le kit le génère à
chaque déploiement, d'après la configuration.

### Contenu du guide

| Sujet | Contenu |
|---|---|
| Démarrage d'un projet | Exemple de fiche, tiré de la configuration, à copier et remplir. Squelette de README, à copier |
| Fiche, images et manuel, dans le dossier d'assets | Champs, requis ou non, sections, statuts, formats |
| Natures, `kinds` de la fiche : ce que le projet dit être | Ce qu'exige chaque nature, d'après `natures` (§ 11). Une exigence non remplie est un avertissement du contrôle, à tout statut |
| Workflow de signal, `.github/workflows/zurp-site.yml` | Copié une fois, tel quel. Il lui faut le secret d'organisation `ZURP_SITE_DISPATCH` (§ 7.4) |
| Workflow du contrôle, `readme-kit/zurp-check.yml` | Copié une fois, tel quel, en `.github/workflows/zurp-check.yml`. Il ne lui faut aucun secret. Il récupère le contrôle depuis `Acme-Tools/.github` à chaque run (§ 7.2) |
| Étape de CI, `readme-kit/member-check.yml` | Pour un membre qui a déjà une CI : collée une fois dans celle-ci, à la place du workflow du contrôle. Elle récupère le même contrôle |
| Fichiers à joindre à une release pour être installable, quand le site utilise l'outil d'installation (§ 4.1) | Fichiers, leurs noms, règles du manifeste ESP Web Tools, banc |
| En-tête et pied de page du README | Collés une fois. L'en-tête est collé de nouveau quand la fiche lui nomme une autre image (`readmeImage`, sinon `poster`) |

### Membres en décalage avec le kit

Un écart avec le kit ne fait jamais échouer le build, ni le contrôle d'un membre.

| Endroit | Contenu |
|---|---|
| `zurp-o-matic/report.md` de `Acme-Tools/.github`, à sa fin | Chaque écart de chaque membre, lisible sans être connecté |
| CI du membre | Les écarts de ce membre, dans les mêmes mots, en avertissements |
| Annotations du run du déploiement | 10 avertissements par étape au plus, la limite de GitHub. Au-delà, la dernière annotation compte les autres et renvoie à `zurp-o-matic/report.md` |

Le build cherche la ligne du contrôle dans les fichiers `.yml` et `.yaml` placés directement dans
`.github/workflows/` et `.gitea/workflows/` du membre. Il s'arrête au premier fichier qui la contient.

| Endroit de la ligne | Requêtes à l'API de GitHub, par membre et par build |
|---|---|
| `.github/workflows/zurp-check.yml` | 1 |
| `.gitea/workflows/ci.yml` | 2 |
| Un autre workflow, ou aucun | 2, plus 1 par dossier listé et 1 par autre workflow lu |

## 10. Mettre à jour le moteur

1. Noter la version installée : la première section de `zurp-o-matic/CHANGELOG.fr.md`, dans le dossier en place.
2. Remplacer le dossier `zurp-o-matic/` par celui de la dernière release, fichiers cachés compris : les commandes du § 2, « Où prendre le moteur », vérifient le nouveau, suppriment l'ancien, et déballent le nouveau à sa place.
3. Vérifier le dossier : `node zurp-o-matic/integrity.mjs`.
4. Dans le [changelog](../CHANGELOG.fr.md) du nouveau dossier, lire « Actions » de chaque version après celle installée, la nouvelle comprise, de la plus ancienne à la plus récente. Faire chaque action dont le cas est celui du site, avec les étapes ci-dessous.
5. Comparer la version de Node au § 2. Créer `.node-version` si le site n'en a pas : l'étape « Setup Node » de la référence le lit.
6. Comparer les dépendances npm au § 2. Déclarer dans le `package.json` du site chacune de celles qui sont ajoutées ou changées.
7. Lancer `npm install`, puis commiter `package.json` et `package-lock.json`.
8. Comparer `zurp-o-matic/setup/deploy.yml` au `.github/workflows/deploy.yml` du site. Recopier chaque étape du moteur ajoutée ou changée, et garder les contrôles propres du site à leur place.
9. Vérifier la configuration : `node zurp-o-matic/config.mjs org`. Corriger chaque clé qu'elle nomme : inconnue, manquante ou mal formée.
10. Lancer la suite du moteur depuis la racine du site : `node --test zurp-o-matic/test/*.test.mjs`. Elle prouve la nouvelle version sur le Node et le `package-lock.json` du site.

| Cas | Résultat |
|---|---|
| Pas de `CHANGELOG.fr.md` dans le dossier en place | La version installée est la `v1.0.1` ou une version antérieure. Si elle n'est pas connue, lire les actions à partir de la `v1.0.0` |
| Fichier du dossier modifié, ajouté ou manquant | `integrity.mjs` échoue et le nomme. Le déploiement lance ce contrôle avant le build, et s'arrête |
| Correction faite dans le dossier | Perdue à la mise à jour suivante |
| Git réglé pour réécrire les fins de ligne (`core.autocrlf=true`) | Sans effet sur le dossier : son `.gitattributes` garde ses octets. Le site n'ajoute rien |
| `.gitattributes` du dossier, un fichier caché, non copié | `integrity.mjs` échoue et le nomme |
| `zurp-o-matic.yml` | Non remplacé : il est hors du dossier |

Quand lancer les deux contrôles entre deux mises à jour : § 5.

## 11. Référence : chaque clé de la configuration

`zurp-o-matic.yml` est un mapping des clés ci-dessous. `members.assets` est la clé `assets` du mapping
`members`.

| Règle | Effet |
|---|---|
| Clé absente de cette liste | Refusée |
| « Requise » | Dans sa section : les clés d'une section facultative ne sont lues que quand la section est écrite |
| Chemins de `files` | Relatifs au dossier de `zurp-o-matic.yml` |

| Clé | Requise | Par défaut | Sens |
|---|---|---|---|
| `org` | oui | — | Organisation GitHub. Ses dépôts publics qui contiennent une fiche sont les membres |
| `site` | oui | — | URL du site, `https://`, sans requête ni fragment. Un `/` final est retiré. Sert au `site` d'Astro et à chaque URL du site dans le kit README |
| `siteRepo` | non | `<org>/<org>.github.io` quand `site` est `https://<org>.github.io` ; aucun sinon | Dépôt du site, `owner/name`, auquel les membres envoient leur signal. Quand il est inconnu, le kit n'écrit aucun workflow de signal, et le dit |
| `reservedSlugs` | oui | — | Slugs qu'aucun membre ne peut avoir : les dossiers des pages propres du site. `[]` pour aucun. Un membre dont le slug (nom de son dépôt en minuscules) y figure est écarté et rapporté |
| `orgReadmeRepo` | oui | — | Nom du dépôt du README de l'organisation, dans l'organisation : `.github` (§ 7.2). Le kit, le snapshot et le rapport y sont publiés. Le build suivant se compare à ce snapshot |
| `strict` | non | `false` | `true` : le build échoue sur les problèmes que le § 5 marque comme un échec, par exemple un membre ou un champ écarté, ou une section hors du vocabulaire. `false` : le site publie ce qu'il trouve, et rapporte |
| `members` | oui | — | Où un dépôt membre garde ce que lit le moteur : les trois clés ci-dessous. Chacune est un seul nom, sans `/` |
| `members.assets` | oui | — | Dossier d'un dépôt membre que lit le moteur |
| `members.sheet` | oui | — | Fichier de la fiche, dans `members.assets`. Un dépôt qui ne l'a pas n'est pas un membre |
| `members.manual` | oui | — | Dossier du manuel, dans `members.assets` |
| `vocabulary` | oui | — | Mots du catalogue : les trois listes ci-dessous, aucune vide. Leurs titres sont ceux du site |
| `vocabulary.sections` | oui | — | Sections du catalogue, dans leur ordre. Tout texte (`Homologation`, `Bancs d'essai`), sans espace au début ni à la fin. Deux sections ne peuvent pas différer par la seule casse. La `section` d'une fiche est reconnue quelle que soit sa casse, et le produit la porte telle qu'elle est écrite ici. Un autre texte est publié tel que la fiche l'écrit, après les sections de cette liste, et rapporté |
| `vocabulary.statuses` | oui | — | Statuts d'une fiche, `status`. Mêmes règles que `vocabulary.sections` : tout texte, jamais deux qui diffèrent par la seule casse, reconnu quelle que soit sa casse, porté tel qu'il est écrit ici. Un autre texte est publié tel que la fiche l'écrit, et rapporté |
| `vocabulary.manualTabs` | oui | — | Noms des fichiers d'un manuel que le site montre en onglets, dans leur ordre. Chacun est un identifiant, qui sert de nom de fichier et d'ancre : lettres minuscules, chiffres, `-` et `_`, une lettre d'abord. Sert au guide des membres. Le moteur livre chaque fichier d'un manuel, quel que soit son nom |
| `readmeKit` | non | aucun : produits listés par section seulement | Groupes de produits donnés au gabarit `org-readme.md` de l'organisation (§ 3) : les deux clés ci-dessous. Le gabarit du moteur ne montre que la liste par section |
| `readmeKit.releasedStatus` | non | aucun | Statut de `vocabulary.statuses`, écrit comme il l'est là. Le gabarit reçoit les produits de ce statut dans une liste à part, par section. Le rapport liste à part les exigences d'une nature non remplies à ce statut |
| `readmeKit.futureSection` | non | aucune | Section de `vocabulary.sections`, écrite comme elle l'est là. Le gabarit reçoit ses produits dans une liste à part, sans ceux de `readmeKit.releasedStatus` |
| `sheetFields` | oui | — | Champs d'une fiche que l'organisation ajoute à ceux du moteur, dans l'ordre d'un produit : `<name>: { type, optional?, … }`, décrits plus bas. `{}` pour aucun. Un champ d'une fiche qui n'est ni du moteur ni déclaré ici est ignoré et rapporté, et le produit est publié |
| `projectSummary` | non | aucun : aucun texte sous le nom d'un projet | Nom du champ de `sheetFields`, de type `text`, que le gabarit du moteur montre sous le nom de chaque projet dans le README de l'organisation (§ 3), dans chaque langue où il est écrit. Un projet sans ce champ n'a pas cette ligne. Un nom absent de `sheetFields`, ou d'un autre type, est refusé |
| `artifacts` | non | aucun : aucun fichier joint à une release n'est lu | Fichiers joints à une release que lit le moteur : les deux clés ci-dessous |
| `artifacts.kinds` | oui (quand `artifacts` est écrit) | — | Sortes de fichier, `<kind>: { match, fetch }`, décrites plus bas |
| `artifacts.select` | oui (quand `artifacts` est écrit) | — | Sortes qui désignent la release lue : la plus récente qui porte un fichier de l'une d'elles. Au moins une quand il y a une sorte |
| `repoFiles` | non | `[]` : aucun | Fichiers d'un dépôt membre que lit le moteur, par leur chemin depuis sa racine. Chacun est livré comme son texte, ou comme rien quand il est absent |
| `natures` | non | celles du moteur : `hardware`, `firmware`, `software`, `web`, `custom`, aucune n'exigeant rien | Ce qu'exige chaque nature qu'un projet peut déclarer, et les natures que l'organisation ajoute, décrites plus bas |
| `files` | oui | — | Fichiers du site que lit le moteur : les clés ci-dessous. Il n'en lit aucun autre |
| `files.simulator` | oui | — | Dossier des dépôts d'imitation du build hors ligne (§ 5) |
| `files.readmeKitTemplates` | non | aucun : les gabarits du moteur | Dossier des gabarits du kit README de l'organisation, et de son `kit.yml` (§ 3) |
| `files.readmeKitSiteTexts` | non | aucun | Fichier YAML des textes du site, décrit plus bas |
| `files.readmeKitSections` | non | aucun : une section est titrée par son identifiant | Fichier YAML des titres des sections : `sections`, une liste de `{ id, title }`. Une section sans titre dans ce fichier, du vocabulaire ou non, est titrée par son identifiant, et le kit le dit |
| `files.readmeKitPitch` | non | aucun | Fichier Markdown, avec un front matter, de la présentation du README de l'organisation, montrée sous son en-tête (§ 3). Aussi donnée au gabarit `org-readme.md` de l'organisation, sous le nom `pitch` |
| `files.dist` | oui | — | Dossier du site construit (le `dist` d'Astro). Chaque URL du site que cite le kit doit en être un fichier |
| `files.interpretation` | non | aucun : le moteur livre ce qu'il lit | Module du site qui interprète ce qui a été lu (§ 3). Le moteur n'importe aucun autre module du site |

### Les textes du site, `files.readmeKitSiteTexts`

| Clé du fichier | Usage |
|---|---|
| `name`, `tagline`, `signature` | Textes du README de l'organisation : son titre, la phrase sous ce titre, sa dernière ligne (§ 3). Aussi donnés au gabarit `org-readme.md` de l'organisation, sous ces noms |
| `affiliation` | Dans `signature`, `{{name}}` et `{{affiliation}}` sont remplacés par les valeurs de ces deux clés |
| `product.manual.tabs` | Liste de `{ id, title, holds }` : titre et contenu de chaque onglet de `vocabulary.manualTabs`, pour le guide des membres. Quand la liste est écrite, un onglet qui ne les a pas est titré par son identifiant, et le kit le dit |

### Les champs d'une fiche, `sheetFields`

| Clé d'un champ | Types | Valeur |
|---|---|---|
| `type` | Tous | Requise. `text`, `number`, `list` ou `opaque` (`zurp-o-matic/catalog/fields.mjs`) |
| `optional` | Tous, sauf dans `items` | `true` pour un champ facultatif. Par défaut, le champ est requis |
| `pattern` | `text` | Facultative. Expression régulière à laquelle le texte correspond |
| `means` | `text` | Facultative. Ce que signifie le motif, pour les messages |
| `items` | `list` | Requise. Déclaration de chaque élément, de tout type sauf `opaque` |

| Champ dans une fiche | Résultat |
|---|---|
| Requis, manquant | Rapporté comme attendu. Le produit est publié sans lui |
| Facultatif, manquant | Rien n'est rapporté |
| Pas de son type, requis ou non | Écarté et rapporté. Le produit est publié |
| Type `opaque` | Transmis tel qu'il est écrit : le module d'interprétation le juge |
| Écrit par langue (§ 4.2), un mapping de tags de langue | Accepté quand chaque valeur est du type du champ (`zurp-o-matic/catalog/languages.mjs`) |
| Type `opaque`, un mapping | Écrit par langue quand chaque clé est un tag de langue. Sinon, le mapping est la valeur |
| Champ du moteur | Écrit une seule fois, sans langue |

```yaml
sheetFields:
  accent: { type: text, pattern: '^#[0-9a-fA-F]{6}$', means: 'a #rrggbb colour' }
  description: { type: list, items: { type: text } }
  measurements: { type: opaque, optional: true }
```

### Les sortes de fichier, `artifacts.kinds`

Le nom d'une sorte est un identifiant : lettres minuscules, chiffres, `-` et `_`, une lettre d'abord.

| Clé d'une sorte | Valeur |
|---|---|
| `match` | Nom d'un fichier joint à une release, sans `/`. `*` tient lieu d'un caractère ou plus |
| `fetch` | `download` : le moteur télécharge le fichier. `link` : le moteur ne donne que son URL |

```yaml
artifacts:
  kinds:
    firmware: { match: '*.fw', fetch: download }
    archive: { match: '*.tar.gz', fetch: link }
  select: [firmware]
```

### Les natures, `natures`

Une nature est un identifiant qui contient `requires`, une liste d'exigences. Les natures du moteur
n'exigent rien, parce que le moteur ne connaît pas les noms de votre manuel : écrire chaque exigence
ici, dans les noms de votre vocabulaire.

| Nom dans `natures` | Résultat |
|---|---|
| `hardware`, `firmware`, `software`, `web` | La nature du moteur reçoit ces exigences |
| `custom` | Refusé. Cette nature du moteur n'exige que son libellé, et ne se redéfinit pas |
| Un autre nom | Nature de l'organisation, ajoutée après celles du moteur |
| `natures` non écrit | Un membre déclare ses natures, et aucune exigence n'est jamais « non remplie » |

| Exigence | Remplie par | Valeur acceptée |
|---|---|---|
| `{ manual: <name> }` | Un fichier du manuel de ce nom, non vide | Nom de `vocabulary.manualTabs`. Un autre nom est gardé, avec un avertissement du journal de build qui nomme la nature, le fichier et les onglets : le site ne montre aucun onglet pour la page demandée |
| `{ field: <name> }` | Le champ, présent dans la fiche | Champ du moteur ou de `sheetFields` |
| `{ repoFile: <path> }` | Le fichier, présent dans le dépôt | Fichier de `repoFiles` |
| `{ anyOf: [ … ] }` | L'une des exigences de la liste | Deux exigences ou plus |

L'en-tête de `zurp-o-matic/catalog/natures.mjs` décrit ces formes.

Avec le vocabulaire du § 3 (`manualTabs: [overview, assembly, setup, usage]`) et `repoFiles: [NOTICE.txt]` :

```yaml
natures:
  hardware: { requires: [{ manual: assembly }] }                               # un fichier du manuel
  firmware: { requires: [{ manual: setup }, { field: basedOn }] }              # et un champ de la fiche
  software: { requires: [{ anyOf: [{ manual: usage }, { field: docs }] }] }    # l'un des deux
  web: { requires: [{ field: url }] }
  kit: { requires: [{ repoFile: NOTICE.txt }] }                                # la nature propre à l'organisation
```
