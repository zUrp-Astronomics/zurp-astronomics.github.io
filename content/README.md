# content/ — les textes et les ressources du site

**Date** : 2026-10-06
**Dernière révision** : 2027-01-01
**Statut** : actif — tout texte destiné au lecteur vit ici ; le code (`src/`, `scripts/`) ne fait que le placer
**Référencé par** : `src/lib/content.mjs`, `src/lib/status-badge.mjs`, `src/lib/license-stamp.mjs`, `src/lib/license-badge.mjs`, `src/lib/signature-image.mjs`, `zurp-o-matic/readme-kit.mjs`, `CLAUDE.md`

Une structure fixe d'un côté (`src/`, `scripts/`), les ressources de l'autre : ce dossier. Pour
changer un mot du site ou du README de l'organisation, on édite un fichier d'ici, jamais du code. Le
changement part au déploiement suivant (push sur `main`).

## Ce qui est où

| Fichier | Ce qu'il porte | Où ça sort |
|---|---|---|
| `site.yml` | le nom, l'accroche (`tagline`, d'un seul tenant ; `home.taglineLines`, les mêmes mots sur les lignes du papier punaisé de l'accueil : pour déplacer la coupure, déplacer les mots), l'affiliation (« une filiale de… », écrite une fois : la signature la reprend), la signature, l'organisation GitHub, les titres, libellés et textes alternatifs des pages, la phrase à la craie sous la devise (`home.chalkLine`), dans le grand en-tête de l'accueil et, à 720 px et plus, dans la barre réduite de toutes les pages, les mots des deux notes à la craie autour de l'affiche et de ses deux croquis (`home.sketches`), la ligne manuscrite du pied de page (`footer.stamp`) ; le bloc « Install » d'une page produit (`product.install` : titre, version, bouton ESP, liens de téléchargement et leurs notices, et le banc web : son intro, son bouton, son lien « nouvel onglet », le bouton qui le ferme, le nom de son cadre) ; le bloc « Fabriquer » d'une page produit (`product.fab` : titre, version, intro, nom d'une carte, « tout télécharger », et ce qu'est chaque fichier de fabrication du § 5 du guide, par l'identifiant du site) ; le bouton des langues, en haut de chaque page (`language` : son nom pour les lecteurs d'écran, le nom de chaque langue) ; le vocabulaire des onglets du manuel d'un produit (`product.manual.tabs` : pour chaque onglet son identifiant, son titre et ce qu'il porte, dans l'ordre de la page) et le nom de leur rangée pour les lecteurs d'écran (`product.manual.label`), comme ceux d'un bloc de code et d'un tableau d'un manuel (`product.manual.frames`) | tout le site ; le nom aussi dans le README de l'org (son accroche et sa signature sont en anglais : `readme-kit/kit.yml`) et sur les cartes d'aperçu ; la signature et le sous-titre (`header.subtitle`) aussi sur l'image de signature du pied de page des README produit (`/brand/signature.png`) ; le sous-titre, en anglais (`en.yml`), est aussi la description de l'aperçu des liens vers l'accueil et vers toute page sans description propre, et il est écrit dans l'image de cet aperçu (`public/brand/site-card.jpg`, fournie, à refaire s'il change) |
| `catalog.yml` | les sections (ordre, titres), les libellés de statut (et la couleur de leur badge README), les textes du badge de statut (`statusBadge`) | accueil, pages produit et JSON de statut des badges (`/brand/status/<slug>.json`, rendu par shields.io dans l'en-tête de chaque README produit) |
| `licences.yml` | le vocabulaire des deux licences d'un produit : le texte des tampons « Logiciel · … » et « Matériel · … » (en anglais, `en.yml` : « Software · … » et « Hardware · … »), le libellé générique d'une licence non reconnue, le libellé et la couleur des badges de licence, la table des titres de licences matérielles (titre officiel → libellé court, nom complet) | pages produit (tampons), en-tête de README de chaque produit (badges `/brand/badges/<slug>/software.svg` et `hardware.svg`) |
| `en.yml` | l'anglais de chaque texte court du site, chacun sous le chemin de sa clé française (`site.yml`, `catalog.yml`, `licences.yml`) : l'accroche, l'accueil (texte alternatif de l'affiche, phrase à la craie, lignes de l'accroche, titres, mots des notes et des croquis à la craie), les titres des sections, les libellés de statut, l'en-tête, le pied de page, la page produit (titres, onglets du manuel, blocs « Install » et « Fabriquer », tampons de licence) ; chaque clé est exigée, une clé absente fait échouer le build en la nommant, et `test/catalog.test.mjs` (test 17) échoue sur un texte français sans son anglais. N'en ont pas : les noms, les flèches, la signature (rien que ses marqueurs), le nom de chaque langue sur le bouton des langues (`language.names`), et ce que seul lit le kit README (`holds`, `statusBadge`, badges de licence). Chaque page porte le français et l'anglais, et le lecteur en voit un (le mécanisme de langue du moteur, `src/lib/languages.mjs`) : celui du bouton des langues, sinon celui de son navigateur, sinon l'anglais, la langue par défaut du site, celle d'une page sans JavaScript. Le README de l'org, tout en anglais, montre l'accroche, l'affiliation et les titres des sections : `readme-kit/kit.yml` et `readme-kit/sections.yml` en portent la copie, à changer avec eux (`test/kit.test.mjs`, test 6, échoue sinon en nommant le texte) | tout le site, en anglais ; README de l'org, par ces deux copies |
| `home/pitch.md` | le pitch, sur une ligne | accueil (étiquette de l'affiche) |
| `home/manifesto.md` | le manifeste | accueil |
| `home/pitch.en.md`, `home/manifesto.en.md` | l'anglais de chacun des deux fichiers ci-dessus, à côté de son français (`<nom>.en.md`) ; chacun est exigé | accueil, en anglais ; le pitch aussi dans le README de l'org (« Hi here ») |
| `readme-kit/org-readme.md` | le gabarit du README de l'organisation, tout en anglais | `zUrp-Astronomics/.github` → `profile/README.md` |
| `readme-kit/projects-table.md` | le tableau d'une liste de projets de ce README : l'accroche de chaque produit en anglais, ou dans la première langue de sa fiche s'il n'y en a pas, et son image : celle que nomme le champ `icon` de sa fiche, sinon son affiche | idem |
| `readme-kit/product-header.md` | le gabarit de l'en-tête de README d'un produit, collé une fois, et recollé seulement quand la fiche nomme une autre image pour lui (§ 2 du guide) : le chemin de cette image (`readmeImage`, sinon l'affiche) et des URL (badge de statut, badges de licence logicielle et matérielle), aucun texte de la fiche | `…/.github` → `readme-kit/repos/<slug>.md` |
| `readme-kit/product-footer.md` | le gabarit du pied de page des README produit, le même pour tous, collé une fois à la fin à la place de la signature écrite à la main : la plaque émaillée et la signature (images servies par le site), les liens vers le site et l'org | `…/.github` → `readme-kit/footer.md` |
| `readme-kit/guide.md` | le gabarit du mode d'emploi du kit (en français), dont les normes des dépôts produit : image du projet dans le README de l'organisation (§ 1), README (§ 2), arborescence (§ 5), publication d'un logiciel (§ 6), manuel d'un produit (§ 7) | `…/.github` → `readme-kit/README.md` |
| `readme-kit/kit.yml` | les textes courts partagés par ces gabarits (dont `header` : marqueurs, commentaire et textes alternatifs de l'en-tête produit ; `footer` : ceux du pied de page, et les libellés de ses liens ; `orgReadme` : l'accroche et l'affiliation anglaises du README de l'org, copies de `en.yml`) | idem |
| `readme-kit/sections.yml` | les titres anglais des sections, copie de `en.yml` dans la forme que lit le moteur (une liste `id`, `title`) | README de l'org, liste des sections du mode d'emploi (§ 9) |

**Les licences des produits ne sont pas ici**, seulement leur vocabulaire (`licences.yml`). Un
produit a deux licences, chacune déclarée par un fichier à la racine de son dépôt :

- la licence **logicielle**, le fichier `LICENSE`, telle que GitHub la détecte : le tampon porte son
  identifiant SPDX (« Logiciel · GPL-3.0 », en anglais « Software · GPL-3.0 »), ou le libellé
  générique (`software.unrecognised`) quand GitHub ne la reconnaît pas ;
- la licence **matérielle**, le fichier `LICENSE-HARDWARE`, reconnue à sa première ligne non vide
  dans la table `hardware.titles` (casse et espaces ignorés) : le tampon porte son libellé court
  (« Matériel · OCL v1.1 », en anglais « Hardware · OCL v1.1 »), ou le libellé générique
  (`hardware.unrecognised`) pour un titre absent de la table.

Un fichier absent (ou vide) : rien pour cette licence, ni tampon ni badge — jamais une erreur. Le
site n'invente ni ne corrige aucune licence : il affiche ce que le dépôt déclare, à l'endroit où il
le déclare. Le README de l'organisation n'en affiche aucune. Pour changer la licence d'un produit,
on change le fichier de son dépôt ; pour qu'une licence matérielle de plus soit nommée, on ajoute son
titre officiel à `hardware.titles`.

## Les formats

- **YAML** (`.yml`) pour les données courtes. Un texte long s'écrit en bloc replié (`>-`) : les
  retours à la ligne y deviennent des espaces.
- **Markdown** (`.md`) pour la prose et les gabarits ; l'anglais d'une prose du site est le fichier
  de même nom en `.en.md`, à côté de son français. Chaque fichier commence par un en-tête entre
  deux lignes `---` (date, statut, où il sert) : il ne fait jamais partie du texte. Dans la prose du
  site, un paragraphe se termine par une ligne vide ; `[texte](url "titre")` fait un lien ;
  `&nbsp;` est une espace insécable, gardée telle quelle.
- **Marqueurs** `{{…}}` (Mustache, sans logique) : le code les remplit, l'humain les place.
  `{{x}}` insère une valeur échappée pour le HTML (dans une balise : `alt="{{name}}"`), `{{{x}}}` la
  valeur telle quelle (dans du Markdown). `{{#liste}}…{{/liste}}` se répète pour chaque élément (et
  s'affiche si la valeur existe), `{{^x}}…{{/x}}` s'affiche quand `x` est absent ou vide.
  `{{> projects}}` insère `readme-kit/projects-table.md`. Dans les gabarits du kit,
  `{{#badge}}libellé|message|couleur{{/badge}}` écrit un badge shields.io, et
  `{{#urlencode}}…{{/urlencode}}` encode une adresse pour la passer dans une autre. Un champ qu'une
  fiche écrit par langue s'écrit dans toutes ses langues (` / ` entre elles), ou dans une seule entre
  `{{#inLang}}fr|` et `{{/inLang}}`. Ce que chaque
  gabarit reçoit est listé dans son en-tête (`Marqueurs`).
- **Les adresses du site** que montrent les README s'écrivent dans les gabarits du kit, depuis
  `{{{siteUrl}}}` (le site, sans `/` final) et le `{{{slug}}}` du produit : le code n'en écrit
  aucune. Au build, chaque adresse du site que cite le kit doit être un fichier du site construit
  (`zurp-o-matic/kit-urls.mjs`), sinon le déploiement s'arrête en la nommant ; une adresse d'exemple
  porte un emplacement `<produit>` ou `<slug>` à la place du slug.

## Les produits : dans leur dépôt, pas ici

Aucun produit n'est décrit dans ce dossier. Chaque produit a son dépôt dans l'organisation, qui porte
sa fiche `9_Assets/zurp.yml` et son affiche : le site les lit au build, avec ses releases et ses
licences (`zurp-o-matic/catalog/`), et publie ce qu'il y découvre — aucune liste de produits n'est tenue à
la main. Le lien « Source » d'un produit est son dépôt. Pour changer le texte d'un produit, on change
sa fiche, dans son dépôt.

## Les logiciels : dans les releases des produits, pas ici

Un produit publie son logiciel dans une release de son dépôt (la norme : § 6 de
`readme-kit/guide.md`) : pour un ESP, un `manifest.json` d'ESP Web Tools et ses images ; pour un
STM32, un `.hex` ; pour un Raspberry Pi, un `.img.xz`. Sa page porte alors un bloc « Install » (ancre
`#install`) : le bouton d'ESP Web Tools, ou les liens de téléchargement, chacun suivi de sa notice.
Quand la même release joint un banc web (`<produit>_<version>_bench.html`), le bloc porte aussi un
bouton qui l'ouvre par-dessus la page et un lien qui l'ouvre dans un nouvel onglet.
Ici ne vivent que les mots de ce bloc (`site.yml`, `product.install`, le banc sous
`product.install.bench`) ; `{{tag}}` y est le tag de la release installée, `{{file}}` le nom d'un
fichier à télécharger, `{{product}}` (dans `bench.frame`) le nom du produit. Aucun texte sur les
navigateurs : quand un navigateur ne sait pas installer, ESP Web Tools le dit lui-même. Un produit
sans rien à installer n'a pas de bloc, ni de banc.

## Les manuels : dans les dépôts des produits, pas ici

Le manuel d'un produit est écrit par son projet, dans son dépôt : `9_Assets/manual/`, un fichier
Markdown par onglet et par langue (la norme : § 7 de `readme-kit/guide.md`). Sa page porte alors des
onglets, dans l'ordre du vocabulaire — chacun seulement quand son fichier existe ; le bloc
« Install » est dans l'onglet Setup, et l'onglet marqué `replacesAbout` (Overview) remplace la
section « About ». Ici vit le **vocabulaire des onglets** (`site.yml`, `product.manual.tabs`), le
même pour tous les produits : `site.yml` en porte l'ordre et les textes, et les mêmes identifiants,
dans le même ordre, sont dans `zurp-o-matic.yml` (`vocabulary.manualTabs`). Pour chaque onglet : son
identifiant (le nom de son fichier et son ancre), son titre et une ligne en français qui dit ce
qu'il porte (la table du § 7 du guide), et, sur un seul onglet au plus, `replacesAbout: true` (cet
onglet remplace « About ») ; ajouter, retirer ou réordonner un onglet, c'est éditer les deux listes.
Un `.md` de `9_Assets/manual/` hors du vocabulaire est signalé au build et n'est pas publié ; une
entrée mal formée de la liste fait échouer le build. Ici vit aussi le nom de la rangée d'onglets
pour les lecteurs d'écran (`product.manual.label`, `{{product}}` : le nom du produit). Un produit
sans manuel garde sa page sans onglets.
