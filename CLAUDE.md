# CLAUDE.md — zurp-astronomics-site

Site vitrine statique de **zUrp Astronomics** (matériel d'astronomie amateur low-tech, DIY), en
Astro, publié sur GitHub Pages (`https://zurp-astronomics.github.io`) par
`.github/workflows/deploy.yml`. Son catalogue est lu par le moteur commun, `zurp-o-matic/` (une copie,
identique à l'octet près à celui de zurp-o-matic, qui ne se modifie jamais ici), configuré pour
l'organisation GitHub **zUrp-Astronomics** par `zurp-o-matic.yml`.

## Stack

- Astro (Node 24, `engines` de `package.json` ; la version exacte est dans `.node-version`, sa seule
  source, que lisent la CI et `deploy.yml`), ESM. Une structure fixe d'un côté (`src/`,
  `scripts/` : structure et logique), les ressources de l'autre : **`content/`**, à la racine, porte
  tout texte destiné au lecteur (YAML pour les données courtes, Markdown pour la prose et les
  gabarits, marqueurs Mustache). `content/README.md` dit ce qui est où ; `src/lib/content.mjs` le lit.
- **Le moteur, `zurp-o-matic/`**, à la racine : il lit les dépôts membres de l'organisation et en
  tire le catalogue (sources GitHub et simulateur, lecture et validation des fiches, loader Astro et
  snapshot `.zurp-catalog/`, assemblage, rapport, artefacts de release, manuel, lecteur du snapshot
  `catalog/built.mjs`), le kit README (`readme-kit.mjs`), la vérification de ses URL du site
  contre `dist/` (`kit-urls.mjs`), la porte de publication (`publish-gate.mjs` : seul un
  snapshot lu sur GitHub se publie) et le contrôle d'un membre (`member-check/` : sa lecture d'un
  dépôt membre et l'évaluation des natures, emballées par esbuild en un seul fichier que `node`
  lance seul, sharp remplacé par la lecture de la structure des images) et l'outil d'installation
  (`install/` : ce qu'une release offre à installer, avec toutes ses règles — voir plus bas). Il
  porte aussi sa mise en place, `setup/` : `README.md`, le guide qui mène une organisation GitHub vide à un site en ligne
  (dépôts, configuration, câblage dans Astro, build hors ligne, porte de publication, mode strict,
  Pages, jetons, membres, mise à jour du moteur, chaque clé de la configuration), et `deploy.yml`, le
  workflow de déploiement de référence (à comparer à `.github/workflows/deploy.yml` après une mise à
  jour du moteur). Il n'écrit aucune route
  du site (celles du kit sont dans ses gabarits, les slugs réservés dans `zurp-o-matic.yml` ; les
  deux routes d'installation sont au site, qui y sert ce que dit `install/routes.mjs`) et ne
  rend rien : il livre le manuel tel qu'écrit, le site le rend. Hors de son outil d'installation, il
  ne connaît aucun format : il livre les artefacts de release et les fichiers de dépôt que l'org
  déclare, le site les interprète.
  Il n'importe rien hors de son dossier (paquets npm du site et `node:` seulement) sauf le module
  d'interprétation que sa configuration nomme (`files.interpretation`), ne lit du site que les
  fichiers que sa configuration nomme, et le site l'importe par chemin relatif. C'est une copie : il
  se met à jour en remplaçant son dossier par celui de zurp-o-matic, jamais en le modifiant ici. Le
  rendu (pages, composants, layout, `src/lib/` hors catalogue, `content/`, contrôles de `scripts/`)
  est au site.
- **La configuration de l'organisation, `zurp-o-matic.yml`**, à la racine, hors du dossier du moteur
  (`zurp-o-matic/config.mjs` la lit et refuse une clé mal formée) : l'org, l'URL du site (lue aussi
  par `astro.config.mjs`), le dépôt du README d'org (lu par `deploy.yml`), les dossiers et noms d'un
  dépôt membre (`9_Assets`, `zurp.yml`, `manual`), les identifiants du catalogue (sections, statuts,
  onglets du manuel), les champs de fiche propres à l'org (`sheetFields`, chacun d'un des quatre
  types de `zurp-o-matic/catalog/fields.mjs` : `text`, `number`, `list`, et `opaque`, toute valeur
  passée telle qu'écrite et vérifiée par l'interprétation du site, jamais par le moteur),
  ses sortes d'artefacts de release (`artifacts` : un motif de nom, téléchargé ou lien seulement, et
  les sortes qui retiennent une release), les fichiers de la racine d'un dépôt membre qu'elle lit
  (`repoFiles` : `LICENSE-HARDWARE`), les natures d'un projet qu'elle ajoute à celles du moteur ou
  remplace (`natures`, facultatif : `zurp-o-matic/catalog/natures.mjs`, où vivent celles du moteur
  et leur évaluation) et les fichiers du site que le moteur lit, dont le module qui
  interprète artefacts et fichiers (`files.interpretation` : `src/lib/catalog-interpretation.mjs`). Les
  identifiants y sont aussi dans `content/` (titres, libellés, couleurs : le rendu) : les deux se
  changent ensemble, `test/engine.test.mjs` le vérifie.
- Le catalogue est lu au build dans les dépôts produit de l'organisation, et seulement là
  (`9_Assets/zurp.yml`, son affiche s'il en a une, + releases GitHub, `zurp-o-matic/catalog/`). Des fichiers attachés aux
  releases, seule compte UNE release, la plus récente qui porte un fichier d'une sorte qui la retient
  (`zurp-o-matic/catalog/artifacts.mjs`) : le moteur en télécharge les sortes « téléchargées »
  (`manifest.json`, `*.bin`, `*_bench.html`, dans `.zurp-catalog/artifacts/<sha256>`) et donne le
  lien des autres (`*.hex`, `*.img.xz`, et les fichiers de fabrication des cartes). Une release porte
  donc tout ce que le produit publie : les fichiers de fabrication retiennent une release comme le
  firmware, et une release qui ne porterait qu'eux ferait disparaître l'install de la page. Les
  fichiers de fabrication sont au site (`src/lib/fab.mjs`, ticket #156) : leurs sortes dans
  `zurp-o-matic.yml` (`board-*`, une par ligne du tableau du § 5 du guide, et `board-fab`, le zip
  d'une carte, `*_fab.zip`), les noms qu'il reconnaît (ceux du § 5, le nombre de `_` libre, une
  nature déclinée par un suffixe après `_`, `-` ou `.`, ticket #160, et le STEP zippé ; un autre
  est signalé, `org-notice`, jamais montré), le bloc `#fab` de la page produit (chaque carte, son zip
  et ses fichiers, liés là où GitHub les sert ; dans l'onglet Assembly quand le produit a un manuel,
  créé s'il le faut, dans la page sinon ; textes `product.fab` de `content/site.yml`) et sa garde
  (`scripts/lib/check-fab.mjs`). Ce qu'installent les autres est l'outil d'installation du moteur,
  `zurp-o-matic/install/`, qui en porte toutes les règles, et aucune ne s'écrit dans le site : le
  contrat avec les membres, la validation du manifeste d'ESP Web Tools, le banc, les liens, les
  problèmes, les chemins dans `dist/` et la vue du bloc `#install` (`install.mjs`), ce que servent
  les routes (`routes.mjs`), la garde de `dist/` (`check-dist.mjs`), le bouton d'ESP Web Tools
  (`esp-web-tools.mjs`) et le dialogue du banc (`bench-dialog.mjs`). Le `manifest.json` d'ESP Web
  Tools et les fichiers qu'il nomme sont servis par Pages (`<slug>/firmware/<id>/`, pour le bouton
  d'ESP Web Tools, épinglé à 10.4.0 dans `package.json`) ; son banc web (`*_bench.html`, un seul, et
  seulement à côté d'une installation publiée) est servi tel quel par Pages (`<slug>/bench/<id>/`,
  ouvert dans une iframe `allow="serial"` de la page) ; ses `.hex` et `.img.xz` sont liés là où
  GitHub les sert, jamais téléchargés (norme au § 6 de `content/readme-kit/guide.md`). Le site s'y
  branche : l'interprétation (`src/lib/catalog-interpretation.mjs`) appelle sa lecture
  (`readInstall`) pendant la lecture du catalogue (ses problèmes vont au rapport, et au mode strict
  ceux qui retirent quelque chose) ; `src/lib/install.mjs` réexporte l'outil pour les modules du
  site ; les routes `src/pages/[slug]/firmware/[id]/[file].ts` et `src/pages/[slug]/bench/[id]/[file].ts`
  servent ce que dit `routes.mjs` ; `src/components/v2/EspInstallButton.astro` charge
  `esp-web-tools.mjs` ; `scripts/lib/check-install.mjs` réexporte la garde pour
  `scripts/check-dist.mjs`, qui ne lui donne aucun texte : elle confronte le bloc au catalogue
  (version, bouton, banc, liens), jamais ses mots. Le site garde ses textes
  (`content/site.yml`, `product.install`), son style, et la place du bloc dans la page : la page
  produit (`src/pages/[slug]/index.astro`) pose ce que donne `installPage`, charge
  `bench-dialog.mjs`, et donne le bloc à `src/components/v2/ManualTabs.astro`, qui le met dans
  l'onglet Setup quand le produit a un manuel. Une règle d'installation qui manque se demande à
  zurp-o-matic. La licence
  matérielle est la première ligne de `LICENSE-HARDWARE`, lu par le moteur et interprété par le site
  (`src/lib/license-stamp.mjs`). Une page par produit ; le lien « Source » d'un produit est son
  dépôt. Le manuel d'un produit, `9_Assets/manual/<nom>.<langue>.md` et les images qu'il montre
  (`zurp-o-matic/catalog/manual.mjs`, tous les noms et toutes les langues livrés ; la page porte
  chaque langue d'un onglet par le mécanisme de langue, une langue seule montrée à tout lecteur,
  `src/lib/manual.mjs`), fait de sa page des onglets, le bloc Install dans Setup (norme au
  § 7 du guide) ; les onglets possibles sont le vocabulaire, leurs identifiants dans
  `zurp-o-matic.yml` (`vocabulary.manualTabs`, que seul le kit README lit) et leurs titres dans
  `content/site.yml` (`product.manual.tabs`), et un fichier livré hors vocabulaire est signalé par
  l'interprétation du site (`org-notice`), jamais affiché ; un `.md` qui n'est pas nommé
  `<nom>.<langue>.md` est signalé au rapport du catalogue, jamais lu. Le moteur le livre tel
  qu'écrit : le Markdown de chaque fichier, ses
  images dans leurs octets d'origine (`.zurp-catalog/manual/<sha256>.<ext>`) ; le site le rend
  (`src/lib/manual.mjs`, markdown-it, sur la page produit) et sert de chaque image une variante
  WebP d'Astro (`getImage`, `_astro/`, 1600 px de large au plus), sous le plafond de 600 Ko de
  `scripts/check-dist.mjs`. Un titre du manuel a pour `id` `<onglet>.<langue>.<ancre de GitHub>`
  (`setup.fr.calibration`), et les liens écrits avec l'ancre de GitHub y sont ramenés ; une section
  absente est signalée (`org-notice`). Ce que désigne un lien, son adresse sur GitHub et l'ancre de
  chaque titre sont la réponse du moteur (`zurp-o-matic/catalog/manual-links.mjs`), jamais calculés par
  le site, qui ne dit que l'endroit où le lien mène sur sa page.
- **Les langues** : le mécanisme est au moteur (`zurp-o-matic/lang/page.mjs`), le site le branche
  par `src/lib/languages.mjs` (`SITE_LANG = 'en'`, la langue par défaut, décision de l'humain du
  2026-12-04). Chaque page porte chaque contenu dans toutes ses langues — les textes du site en
  français (`content/site.yml`, `catalog.yml`, `licences.yml`, les `.md`) et en anglais
  (`content/en.yml`, les `.en.md`), un champ de fiche écrit une fois ou par langue
  (`tagline: { fr: …, en: … }`, `sheetValue`), chaque langue d'un onglet du manuel — et
  le lecteur en voit une : celle du bouton des langues (`src/components/v2/LanguageSwitch.astro`,
  dans l'en-tête de chaque page, son choix mémorisé), sinon celle de son navigateur, sinon l'anglais,
  la langue d'une page sans JavaScript. Le `<head>` de chaque page porte, après son `<title>`, le
  `<style>` et le `<script>` inline de `langHead` (`src/layouts/V2Layout.astro`) ; un texte s'écrit
  par `src/components/v2/Lang.astro` (un groupe, une version par langue), un attribut par
  `attributesOf` (`data-lang-attrs`), ce qui ne change pas avec le lecteur (meta, carte d'aperçu) par
  `fixedOf`. La garde de `dist/` (`scripts/lib/check-languages.mjs`) vérifie le mécanisme et le
  bouton sur chaque page.
- La source du catalogue est toujours nommée par `ZURP_CATALOG` : `github` (déploiement) ou
  `simulator` (`catalog-simulator/`, hors ligne — voir son `README.md`).
- Le kit README de l'organisation est généré au déploiement depuis ce même catalogue
  (`zurp-o-matic/readme-kit.mjs`), par des gabarits Mustache : ceux du moteur, en anglais
  (`zurp-o-matic/readme-kit/`, dont le guide du membre généré depuis la configuration), chacun
  remplacé par le fichier de même nom du dossier que nomme `files.readmeKitTemplates`
  (`content/readme-kit/`). Le site en remplace cinq : `guide.md`, `org-readme.md`,
  `product-footer.md`, `product-header.md` et `projects-table.md`. Cinq restent ceux du moteur, en
  anglais, exprès : `signal-workflow.md` (le workflow de signal), `check-workflow.md` (le workflow du
  contrôle d'un membre, `readme-kit/zurp-check.yml`), `member-check.md` (l'étape de CI du même
  contrôle, pour un membre qui a déjà une CI), `member-readme.md` (le squelette du README d'un membre)
  et `member-sheet.md` (l'exemple de fiche d'un membre). `content/readme-kit/kit.yml` n'est pas un
  gabarit : il porte les textes courts de l'org, lus à part et donnés à chaque gabarit. Le
  README de l'organisation est tout en anglais : son accroche et l'affiliation de sa signature
  (`kit.yml`, `orgReadme`) et les titres des sections (`content/readme-kit/sections.yml`) sont des
  copies de `content/en.yml`, à changer avec lui (`test/kit.test.mjs` le vérifie) ; son pitch est
  `content/home/pitch.en.md`. Le
  kit publie aussi le contrôle d'un membre, emballé par `member-check/bundle.mjs`, et la
  configuration de l'org telle quelle (`readme-kit/check/`), que la ligne du contrôle, la même dans `readme-kit/zurp-check.yml` et `readme-kit/member-check.yml`, récupère sur
  `raw.githubusercontent.com` à chaque run d'un membre ; le build signale en avis un membre dont aucun
  workflow (`.yml` ou `.yaml` de `.github/workflows/` et de `.gitea/workflows/`) n'a cette ligne. Il est
  poussé dans `zUrp-Astronomics/.github` avec le snapshot du catalogue et son rapport ;
  `readme-kit/README.md` dit quels gabarits existent, ce que reçoit chacun, comment les remplacer
  (une autre langue comprise) et où le kit est publié.

## Commands

- `ZURP_CATALOG=simulator npm run dev` — serveur de développement (catalogue du simulateur).
- `ZURP_CATALOG=simulator npm run build` — build du site dans `dist/` ; `ZURP_CATALOG=github` lit
  l'organisation sur GitHub (jeton facultatif dans `ZURP_GITHUB_TOKEN`).
- `node scripts/check-dist.mjs` — après un build : contrôle le rendu dans `dist/` (poids des images,
  bloc Install, bloc des fichiers de fabrication, onglets du manuel, lien GitHub, styles, icônes
  déclarées par les pages et `/favicon.ico`).
- `npm run readme-kit` (`node zurp-o-matic/readme-kit.mjs`) — après un build : écrit le kit README
  dans `.zurp-catalog/readme-kit/` depuis le catalogue construit et ses gabarits (ceux de l'org,
  sinon ceux du moteur) ; échoue sans rien écrire si un gabarit nomme une valeur absente de sa vue
  (le fichier et chaque nom nommés).
- `node zurp-o-matic/kit-urls.mjs` — après le kit : chaque URL du site que cite le kit est un
  fichier de `dist/`, sinon échec (l'URL et le fichier du kit nommés).
- `node zurp-o-matic/publish-gate.mjs` — après un build, avant toute publication (`deploy.yml`) :
  échoue si le snapshot du build n'a pas été lu sur GitHub (simulateur, absent, illisible, d'un
  autre contrat).
- `npm test` — tests du site (`test/`) : son interprétation, ses pages, sa configuration, son kit,
  son déploiement, sa frontière avec le moteur et `content/` ; après un build, le comportement des
  onglets du manuel sur les pages de `dist/` (`test/manual-tabs.test.mjs`, le script de la page
  joué dans le DOM simulé de jsdom, dépendance de développement) et leur bande collée sous la
  barre (`test/manual-band.test.mjs` : sa géométrie lue dans le CSS construit, jsdom ne calculant
  aucune mise en page, et son script) ; un seul test :
  `node --test --test-name-pattern='<motif>' test/catalog.test.mjs`.
- `node --test zurp-o-matic/test/*.test.mjs` — la suite du moteur embarqué, sur son jeu de données
  générique (`zurp-o-matic/test/data/`, une org fictive) : elle part avec le moteur et ne lit rien
  du site ; jouée par `## Test`.
- `node zurp-o-matic/config.mjs <org | site | org-readme-repo>` — imprime une valeur de
  `zurp-o-matic.yml` (pour un workflow).
- `node zurp-o-matic/member-check/bundle.mjs [--out <fichier>]` — écrit le contrôle d'un membre en
  un seul fichier (`.zurp-catalog/member-check.mjs` par défaut), sans autre import que `node:` ; il
  se lance dans le dépôt d'un membre : `node <fichier> --config <zurp-o-matic.yml de l'org>
  [--root <dépôt>] [--repo <nom>] [--kit <kit>]` — rouge (sortie 1) seulement sur ce que le build écarterait
  (`product-skipped` : la fiche, le slug) ; tout le reste en avertissement, la sortie à 0 : ce que le
  build publie sans, ou tel qu'écrit hors du vocabulaire (champ inconnu ou déduit, champ mal formé,
  champ que l'org attend et que la fiche n'écrit pas, affiche non déclarée, ou déclarée et
  écartée, image de `readmeImage` écartée, section ou statut hors du vocabulaire publié tel qu'écrit), une affiche, une image de
  `readmeImage` ou du manuel dont l'extension n'est pas le format, une faute de déclaration des
  natures, une exigence non remplie à tout statut, aucune nature déclarée, une part du manuel laissée
  de côté, un écart avec le kit README ; sortie 2 sur une commande mal formée, une configuration
  absente ou refusée, ou un `--root` qui n'est pas un dossier.
  `node zurp-o-matic/member-check/check.mjs` (mêmes arguments) le joue sans l'emballer.
- `node zurp-o-matic/integrity.mjs` — le dossier du moteur contre son manifeste
  (`zurp-o-matic/SHA256SUMS`, le SHA-256 de chacun de ses fichiers) : échoue sur un fichier modifié,
  ajouté ou manquant, chacun nommé. Joué hors de `## Test`, à dessein : par une étape de la CI après
  la suite, et avant le build dans `deploy.yml` (« Engine integrity »). La sonde `test-relevance`
  rejoue `## Test` sur l'arbre de base avec le harnais de la tête ; y comparer le dossier livré
  rendrait rouge la base de toute PR qui touche un test du moteur.
- Mettre à jour le moteur : remplacer le dossier `zurp-o-matic/` entier par celui de zurp-o-matic
  (son manifeste et ses fichiers cachés compris : sans `.gitattributes`, `integrity.mjs` échoue), jamais
  l'éditer ici ; faire ce que demande `zurp-o-matic/CHANGELOG.fr.md` pour chaque version prise ; puis `node zurp-o-matic/integrity.mjs` et `## Test`.

## Conventions

- Changer un texte : éditer `content/` (jamais `src/` ni `scripts/`), puis les commandes ci-dessus
  pour le voir. Aucun texte destiné au lecteur dans le code.
- Le site publie le kit README de l'organisation et la norme des dépôts produit (arborescence,
  nommage des fichiers de carte : § 5 de `content/readme-kit/guide.md`) ; il ne commite pas le kit.
- Aucune liste de produits n'est tenue à la main (le site publie ce qu'il découvre). Un produit de
  plus = un dépôt de plus dans l'organisation (et dans `catalog-simulator/repos/` pour le build hors
  ligne).

## Gotchas

- `ZURP_CATALOG` n'a aucun défaut : un build sans source échoue. Les deux sources se construisent
  partout, GitHub Actions compris ; c'est la publication qui refuse le simulateur : la porte
  `zurp-o-matic/publish-gate.mjs` lit le snapshot du build et ne laisse passer qu'un `source: github`,
  avant tout envoi de `deploy.yml`. En local et en CI Gitea, toujours `ZURP_CATALOG=simulator`.
- `npm run readme-kit` et `scripts/check-dist.mjs` lisent le catalogue construit
  (`.zurp-catalog/`, ignoré par git) : lance un build avant ; `zurp-o-matic/kit-urls.mjs` lit le kit
  écrit et `dist/` : lance le kit avant.
- Ce qu'un projet met dans son affiche, sa fiche ou son manuel n'arrête pas la mise en ligne. Une
  image tirée d'une affiche ou d'un manuel se fabrique avec les réglages que rend `lightImage`
  (`src/lib/poster-images.ts`) : ceux de la page tant que tout le jeu tient sous le plafond de 600 Ko
  de `scripts/check-dist.mjs`, sinon de plus légers (la qualité, puis la largeur). `check-dist` garde
  sa limite, comme filet. « ↗ » écrit par un projet, dans son manuel ou sa fiche, est un mot comme un
  autre, montré tel quel : `check-dist` le reconnaît aux textes du catalogue, sans liste de champs,
  et ne juge que la flèche du site. Un lien du site qui ouvre un nouvel onglet porte donc la sienne
  dans un élément marqué `data-new-tab-arrow`, sinon il est refusé ; aucun autre lien n'en montre
  (`scripts/lib/check-style.mjs`). L'ordre d'allègement est `src/lib/poster-weight.mjs`, commun aux
  trois sites de la maison et copié à l'octet de zurp-embedded-site, commentaires compris (ils
  décrivent Embedded) : il ne se modifie jamais ici. `test/posters.test.mjs` le vérifie.
- Une fiche invalide dans un dépôt produit ne fait pas échouer le build. Le produit n'est sauté
  (`product-skipped`) que s'il n'a rien à publier (`zurp-o-matic/catalog/read.mjs`) : un champ de la
  base (`name`, `section`, `status`) absent ou qui n'est pas un texte, un YAML illisible, une fiche
  qui n'est pas un mapping, un slug réservé ou impossible. Le reste est publié et signalé (le
  principe de l'humain du 2026-12-03 : le moteur bloque le danger, signale l'inattention, respecte
  l'intention) : un champ inconnu ou déduit est ignoré (`sheet-field-ignored`) ; tout autre champ mal
  formé est retiré (`sheet-field-left-out`, une affiche ou une image de `readmeImage` hors de
  `9_Assets/` ou d'une extension refusée comprise) ; un champ de `sheetFields` que l'org attend (sans
  `optional: true`) et que la fiche n'écrit pas, ou écrit vide, est dit manquant
  (`sheet-field-missing`), le produit publié sans lui ; une section ou un statut qui ne
  diffère du vocabulaire que par la casse est ramené à la forme du vocabulaire, sans avis (`Released`
  devient `released`) ; hors du vocabulaire, il est publié tel qu'écrit, jamais réécrit
  (`sheet-off-vocabulary`) ; un produit sans affiche est publié sans elle : non déclarée, c'est permis,
  un simple avis (`poster-undeclared`) ; déclarée mais absente ou illisible, c'est une faute
  (`poster-left-out`) ; une
  image de `readmeImage` absente ou illisible est écartée (`readme-image-left-out`), et l'en-tête du
  README montre l'affiche. Dans `vocabulary`, la configuration n'accepte que `sections`, `statuses` et
  `manualTabs`. Le site rend ce qui sort de sa base : une section hors vocabulaire sur sa propre
  étagère après les siennes, titrée par son identifiant (`src/pages/index.astro`) ; un statut hors vocabulaire par son identifiant, sur
  l'étiquette de « à venir » ; un champ absent par rien à sa place, sans `accent` le rouge du site,
  sans `posterAlt` le nom du produit pour `alt`
  (`src/pages/[slug]/index.astro`) — Chimera, Golem et Hydra l'exercent au simulateur. Seul le
  rapport du catalogue en fin de build le dit — sauf en mode strict (`strict: true` de
  `zurp-o-matic.yml`, désactivé chez Astronomics), où font échouer le build tout problème de la
  lecture qui retire quelque chose de la publication (produit sauté, champ mal formé retiré, champ
  attendu manquant, affiche déclarée ou image de `readmeImage` laissée de côté, release ignorée, part du manuel
  ou de l'interprétation de l'org laissée de côté) et une section ou un statut hors du vocabulaire,
  bien qu'il soit publié et ne retire rien ; un champ ignoré, une affiche non déclarée, ce que la comparaison avec le déploiement précédent trouve
  (produit disparu, release reculée, snapshot publié illisible), une simple remarque de
  l'interprétation (`org-notice`), un écart d'un membre avec le kit README (`member-kit`), une faute
  de déclaration des natures d'un produit (`nature-notice` : nature inconnue ou listée deux fois,
  `custom` et son libellé en désaccord) et une exigence d'une nature déclarée non remplie
  (`nature-unmet`, `nature-unmet-blocking`, à tout statut ; le produit est publié avec ses natures
  telles qu'écrites) sont seulement rapportés, jamais un échec : un build en échec ne remplacerait
  jamais le snapshot comparé. Les écarts sont une
  seule liste de problèmes, chacun avec sa gravité et son effet sur le strict
  (`zurp-o-matic/catalog/problems.mjs`, la table des sortes d'écart, `STRICT_KINDS`) ; le build se
  compare au snapshot publié par le déploiement précédent dans le dépôt du README d'org
  (`zurp-o-matic/catalog/compare.mjs`, lu par le backend : sans lui, rien n'est comparé).
- Une section, un statut ou un onglet ajouté se déclare deux fois : son identifiant dans
  `zurp-o-matic.yml`, ses textes dans `content/`. Ceux d'un statut sont son libellé et la couleur de son
  badge (`content/catalog.yml`), et son libellé anglais (`content/en.yml`) : le build échoue s'il en
  manque un, la clé nommée. Son étiquette sur la page produit est celle de « à venir »
  (`.badge-status`, `src/pages/[slug]/index.astro`), comme celle d'un statut hors vocabulaire, tant
  qu'il n'a pas sa propre règle `.badge-<identifiant>`. Une configuration absente ou mal formée fait
  échouer le build, la clé nommée.
- Les sortes d'artefact de release de l'installation sont celles de l'outil d'installation du
  moteur : il les lit par `ARTIFACT_KINDS` (`zurp-o-matic/install/install.mjs:99`) et dit dans
  `INSTALL_ARTIFACTS` comment l'org les déclare. `zurp-o-matic.yml` (`artifacts`) les déclare
  exactement ainsi : elles ne se changent pas ici, une sorte de plus ou de moins se demande à
  zurp-o-matic. L'accord avec le `zurp-o-matic.yml` du site est vérifié par `test/install.test.mjs`
  (test 9), par `scripts/check-dist.mjs` (`installArtifactProblems`) et par le kit README, qui
  échoue sur un désaccord (`usesInstall`). Un fichier que le manifeste ESP nomme hors des sortes
  téléchargées n'est pas livré : le manifeste est rejeté.
- `readmeImage`, un champ du moteur, est l'image que le bloc d'en-tête du README d'un projet montre à la
  place de l'affiche (`content/readme-kit/product-header.md`, `readmeImagePath`) ; le site ne la montre
  jamais, exprès. Le bloc est déjà collé dans les README des projets, et comparé à l'identique : sans
  `readmeImage`, il ne change pas d'un octet, commentaire d'ouverture (`header.notice` de `kit.yml`)
  compris — il dit « never again », exprès, et le § 2 du guide dit la seule exception : la fiche nomme
  une autre image. `test/kit.test.mjs` (7) et `test/catalog.test.mjs` (7) le vérifient.
- `icon`, un champ de l'org (`sheetFields`), est l'image d'un projet dans le README de l'organisation
  (`content/readme-kit/projects-table.md`), à la place de la miniature de son affiche. Les projets y
  nomment leur affiche, le même fichier que `poster` : c'est la norme (§ 1 du guide), pas un doublon à
  signaler ni à simplifier. Le moteur n'en lit rien : le site lit l'image pendant le build, seule étape
  qui a le jeton GitHub, juste après le loader du moteur (`src/lib/project-icon.mjs`, branché dans
  `src/content.config.ts`), et la sert à `/brand/icons/<slug>.webp`. Inutilisable (fichier absent ou
  illisible, chemin ou extension refusés, écrite par langue), elle est retirée du snapshot, la ligne
  montre l'affiche, et un `org-notice` le dit : jamais un échec, même en mode strict. Une panne de
  GitHub, elle, fait échouer le build. Le contrôle d'un membre ne lit pas cette image, limite acceptée.
  Le champ ne change rien d'autre : ni les pages, ni `/brand/posters/<slug>.webp`, ni les blocs
  d'en-tête. `test/project-icon.test.mjs` le vérifie.
- Le moteur (`zurp-o-matic/`) ne se modifie pas ici : il est identique à celui de zurp-o-matic, et
  se remplace en entier. Ce qu'il ne sait pas fournir se demande à zurp-o-matic.
- Chaque job de `deploy.yml` porte la garde `if: github.repository_owner == 'zUrp-Astronomics'` :
  une copie du site chez un autre propriétaire ne déploie rien. `test/publish.test.mjs` la vérifie ;
  elle reste.
- Une seule largeur de fenêtre change la mise en page, sur tout le site : 720 px. À 720 px et plus, la
  page d'ordinateur, qui rétrécit sans saut (`clamp()`, `min()`, `vw`) : ses règles sont hors de toute
  media query. En dessous, la version téléphone, toute sous `@media (width < 720px)`. Aucune autre
  largeur, dans une media query ni dans un attribut `sizes` ; ce qui dépend de la place laissée passe
  par `auto-fill` ou les unités et requêtes de conteneur. Une seule hauteur compte, et pour une seule
  chose : sous 480 px de haut (un téléphone couché), à toute largeur, la bande des onglets du manuel
  n'est plus collée sous la barre et défile avec la page (`@media (height < 480px)`,
  `ManualTabs.astro`). `test/breakpoint.test.mjs` vérifie les deux limites sur `dist/`.
- Les quatre polices des pages (Archivo, Covered By Your Grace, Russo One, Special Elite) sont servies par
  le site, jamais par Google : `src/assets/fonts/fonts.css`, que le layout importe. Ses fichiers `.woff2`
  sont ceux de Google Fonts, à l'octet près : des cotes d'en-tête et de bande sont calculées sur leurs
  chasses. Un navigateur ne télécharge que les alphabets de la page, 185 Ko au plus en français ou en
  anglais. `test/display-font.test.mjs` le vérifie.
- Il n'y a qu'un mur, bleu suie quadrillé, le même sur l'accueil et les pages produit, écrit une seule
  fois dans `V2Layout.astro` (`--z2-wall-*`, le fond de `body`) ; la barre réduite en est une bande plus
  sombre (`SiteHeader.astro`), et `theme-color` en a la couleur. `--z2-soot`, le noir des coins des
  fichiers d'affiche, n'est pas le mur : c'est le cadre de l'affiche d'une page produit, qui reste noir.
  Les deux bandeaux de titre de l'accueil sont rouge usé uni, à lettres crème, et penchent
  (`.home-band`) ; ceux des pages produit sont noirs, tramés, à lettres rouges, et droits.
  L'accueil a aussi deux dessins à la craie, décoratifs, qu'aucune page produit ne porte
  (`src/components/v2/home/`, mots dans `home.sketches` de `content/`) : la Lune après les montures,
  la feuille de la fusée, dont la flèche pointe exprès vers le bas sous le mot « UP » / « HAUT »,
  après les produits à venir. Ils ne prennent jamais la place d'un produit (`sketchOf`,
  `src/lib/home.mjs`) : la Lune n'est dessinée que dans une
  case libre des trois colonnes, la feuille passe sur sa propre rangée faute de case ; sous 720 px, la
  Lune n'est pas dessinée et la feuille a toujours sa rangée. À 720 px et plus, deux
  notes à la craie accompagnent l'affiche, chacune avec sa flèche (`PosterNote.astro`, même dossier,
  mots dans `home.sketches.poster`), décoratives elles aussi : l'une, au-dessus du papier punaisé,
  désigne le scotch du coin haut droit ; l'autre, sous le tampon, désigne le chat, et sa flèche
  traverse exprès le cadre de l'affiche. Cette flèche s'étire entre le chat et le tampon : sa pointe
  suit l'affiche (`100cqw`, la largeur de `.display`), ses mots suivent le tampon ; la place est
  comptée au pixel entre le tampon et le bandeau rouge, vers 866 px de fenêtre. Ce sont les seules
  différences d'aspect, et elles sont exprès : elles sont écrites dans `src/pages/index.astro` (la
  craie sous la classe `home` de `<html>`) et ces trois composants, jamais dans le layout ;
  la découpe, la police et les marges intérieures des bandeaux (`.z2-band`), la plaque usée, le bouton
  des langues et le pied de page sont les styles communs, sans copie pour l'accueil. Les fichiers
  d'affiche ont une marge noire opaque, que le bleu montrerait : la tuile la rogne (`.frame`,
  `src/components/v2/PosterTile.astro`), et l'étiquette noire s'accole à la plaque sans couvrir sa
  signature. Sous la devise, une phrase est écrite à la craie (`.chalk-line`, `home.chalkLine` de
  `content/`, une seule source), par `SiteHeader.astro` : dans le grand en-tête de l'accueil, coupée après
  sa virgule quand elle prend deux lignes, sur un petit téléphone, et, à 720 px et plus, dans la barre
  réduite de toutes les pages. C'est un vrai texte, penché exprès partout, pages produit
  comprises : c'est la seule chose qui y penche (`TILTED_EVERYWHERE`, `scripts/lib/check-style.mjs`).
  Sur l'accueil penchent aussi, et rien d'autre, l'affiche, son scotch, son étiquette, les mots des notes
  à la craie, les deux bandeaux de titre et la feuille de la fusée (`TILTED_HOME`) ; le pied de page est
  droit partout. `scripts/check-dist.mjs` refuse toute autre chose qui penche. `test/home.test.mjs`
  vérifie ce que l'œil ne voit pas d'emblée : le même mur partout, rien de l'accueil seul sur une page
  produit, la place des dessins et des notes à chaque largeur, le contraste des textes posés sur le mur.
  Les couleurs, les ombres, les angles et les tailles propres au site ne sont pas testés, exprès :
  l'humain les juge à l'œil. Deux valeurs sont testées malgré tout, parce que des largeurs ont été
  mesurées avec : l'angle de la craie dans la barre (`test/header.test.mjs`, 13b) et les 20 px des mots
  des notes, leur espacement compris (`test/home.test.mjs`, 21).
- Les positions et les tailles des deux en-têtes et du bouton des langues sont un accord entre les trois
  sites de la maison (Astronomics, Embedded, SoftWorks) : elles ne s'arrondissent pas et ne s'adaptent
  pas à la grille du site. Les cotes se lisent à côté du CSS qui les fait, et en prose nulle part
  ailleurs : `src/components/v2/SiteHeader.astro` pour les en-têtes,
  `src/components/v2/LanguageSwitch.astro` pour le bouton. Une plaque se mesure sur ce qu'on voit :
  l'image, plus grande, moins sa découpe. Voulu, à ne pas « corriger » :
  - le bouton : sur grand écran, il dépasse à droite du contenu et du papier punaisé, au bord d'une
    colonne plus large que la leur ; à 720 px et plus, il est à la même hauteur dans les deux en-têtes :
    dans la barre, au milieu du bleu, pas de la barre entière ;
  - le galon, qui ferme la barre sur toute la largeur de la fenêtre : le noir à points du pied de page
    (`--z2-soot-dots`) et un filet de son rouge (`--z2-red`), des valeurs communes, jamais recopiées. Le
    grand en-tête n'a ni galon ni filet ;
  - le grand en-tête : le scotch dépasse au-dessus du haut de l'affiche, qui est la cote ; sur téléphone,
    l'affiche commence plus bas que ce qui suit l'en-tête des deux autres sites, parce que c'est le
    scotch qui commence à leur hauteur. Sur une page étroite, la plaque rétrécit autour de son milieu.
    Sur téléphone, à toute largeur, c'est l'ensemble de la plaque et du bouton qui est au milieu de la
    page, pas la plaque seule, sauf sans JavaScript, où il n'y a pas de bouton ; la devise et la phrase à
    la craie restent au milieu de la page, exprès, pas sous la plaque. Un texte qui passe sur deux
    lignes, coupé après sa virgule, fait descendre d'autant ce qui le suit. Les tailles y suivent la largeur
    de la page (`cqw`, barre de défilement déduite), pas celle de la fenêtre ;
  - la barre : à 720 px et plus, la plaque est aussi loin du bord gauche de la page que le bouton l'est
    du bord droit, donc à gauche du contenu, pas alignée sur lui ; la devise et, dessous, la phrase à la
    craie sont de part et d'autre du milieu commun de la plaque et du bouton, centrées entre les deux,
    pas dans la fenêtre. En dessous, elle n'a que la devise, sous la plaque, qui n'est pas au milieu du
    bleu ;
  - la devise et la phrase à la craie ont chacune la même taille dans les deux langues, réglée sur la
    française, la plus longue. La devise du grand en-tête a, sur grand écran, la taille de celle de la
    barre ; celle de la barre des téléphones, la taille de celle de zUrp Embedded.

  `--site-bar-h` est la seule source de la hauteur de la barre, galon compris. Quand l'étiquette est plus
  haute que l'affiche (fenêtre étroite, en français), elle dépasse de sa rangée des deux côtés (`.aside`,
  `src/pages/index.astro`) : elle ne fait pas descendre l'affiche. La photo de la plaque a un pourtour
  brun, que son `clip-path` retire ; le fichier reste entier, les README le lisent aussi.
  `test/header.test.mjs` tient les cotes de l'accord, en chiffres, exprès (une dérive de quelques pixels
  ne se voit pas sur un site seul), et ce qui doit tenir à chaque largeur ; `test/home.test.mjs`, la place
  de l'affiche, de l'étiquette et du scotch.
- La bande des onglets du manuel (`src/components/v2/ManualTabs.astro`) tient sur une ligne qui défile.
  Quand les onglets et le lien GitHub n'y tiennent pas, une flèche est au bord où il reste quelque
  chose à voir : le script de la page produit le déduit de ce qui dépasse (`data-more` sur la bande),
  jamais d'une largeur. Les flèches sont pour le pointeur seul, exprès : hors de la liste d'onglets,
  hors de l'ordre de tabulation, cachées aux lecteurs d'écran, qui atteignent tout sans elles ; elles
  n'ont donc aucun texte. La rangée est coupée au bord intérieur de la flèche, pas recouverte : la
  bande n'a pas de fond à elle quand elle n'est pas collée. `test/manual-band.test.mjs` vérifie la rangée
  et ses flèches.
- Sans JavaScript, le manuel est lu en entier : tous les panneaux à la suite, chacun sous le titre de son
  onglet (`.manual-title`, le même texte que l'onglet, qui n'est montré que là), sans les onglets, qui ne
  répondraient pas ; le nom du produit et le lien GitHub restent dans la bande. Seul le CSS le fait
  (`ManualTabs.astro`), sous `html:not([data-lang-shown])` : le script des langues marque la racine dans
  le `<head>`, avant la première peinture. Les panneaux restent donc écrits `hidden`, exprès : avec
  JavaScript, aucun ne se montre pendant le chargement. `test/manual-tabs.test.mjs` et
  `scripts/lib/check-manual.mjs` le vérifient.
- Le pied de page (`src/components/v2/Footer.astro`) est le même sur toutes les pages, à la lettre :
  aucune propriété, aucune variante, aucune ligne propre à un produit. Il finit par une ligne
  manuscrite nue et droite, « zurp-o-matic · date · rév. révision », sans phrase ni cadre : le tampon encadré et
  sa phrase sont à zUrp Embedded. `test/home.test.mjs` vérifie qu'il est le même partout,
  `test/languages.test.mjs` ce que dit sa dernière ligne.
- La page 404 (`public/404.html`, un seul fichier, son image comprise, en base64 sur sa longue ligne
  de la fin ; servi tel quel à la racine) est la même, à l'octet près, sur les trois sites (zUrp
  Astronomics, zUrp Embedded, zUrp SoftWorks) : l'image de zUrp Industries sur du noir, sans texte,
  ni aide, ni lien visible, exprès.
  Elle n'a rien du site, ni gabarit, ni mécanisme de langue, ni nom d'Astronomics ; son titre et le nom
  accessible de son lien sont écrits dans le fichier, en anglais seulement : c'est l'exception à la
  règle des textes dans `content/`. `test/not-found.test.mjs` le vérifie.
- Un seul mécanisme de langue, celui du moteur : aucun code du site ne lit la langue du navigateur
  (`navigator.language(s)`) ni n'écrit son stockage (`localStorage`, `sessionStorage`) —
  `test/languages.test.mjs` et `scripts/lib/check-languages.mjs` échouent sinon. Un texte ajouté à
  une page porte son anglais : sa clé dans `content/en.yml`, placé par `inSiteLangs` et `Lang.astro`
  (ou `attributesOf` pour un attribut), sinon `test/languages.test.mjs` échoue (une page en anglais
  ne montre aucun texte français du site).

## Test

```sh
command -v node >/dev/null && command -v npm >/dev/null && [ "$(node -v)" = "v$(cat .node-version)" ] || { echo "Prérequis absent : node et npm (la version de .node-version)."; exit 75; }
{ node -v && cat package-lock.json; } | cmp -s - node_modules/.pret || { rm -rf node_modules && npm ci --no-audit --no-fund --no-update-notifier && { node -v && cat package-lock.json; } >node_modules/.pret; } || { echo "Prérequis absent : les dépendances npm de package-lock.json."; exit 75; }
ZURP_CATALOG=simulator ASTRO_TELEMETRY_DISABLED=1 node_modules/.bin/astro build
node scripts/check-dist.mjs
node zurp-o-matic/readme-kit.mjs
node zurp-o-matic/kit-urls.mjs
node --test test/*.test.mjs
node --test zurp-o-matic/test/*.test.mjs
```

## Harness

```
scripts/check-dist.mjs scripts/lib/check-fab.mjs scripts/lib/check-icons.mjs scripts/lib/check-install.mjs scripts/lib/check-languages.mjs scripts/lib/check-manual.mjs scripts/lib/check-style.mjs test/breakpoint.test.mjs test/catalog.test.mjs test/contrast.test.mjs test/display-font.test.mjs test/engine.test.mjs test/fab.test.mjs test/header.test.mjs test/home.test.mjs test/icons.test.mjs test/install.test.mjs test/kit.test.mjs test/languages.test.mjs test/long-words.test.mjs test/manual-band.test.mjs test/manual-tabs.test.mjs test/manual.test.mjs test/not-found.test.mjs test/posters.test.mjs test/problems.test.mjs test/project-icon.test.mjs test/publish.test.mjs test/social-card.test.mjs test/style.test.mjs test/support.mjs zurp-o-matic/test/artifacts.test.mjs zurp-o-matic/test/catalog.test.mjs zurp-o-matic/test/config.test.mjs zurp-o-matic/test/frontier.test.mjs zurp-o-matic/test/integrity.test.mjs zurp-o-matic/test/kit.test.mjs zurp-o-matic/test/languages.test.mjs zurp-o-matic/test/manual-links.test.mjs zurp-o-matic/test/manual.test.mjs zurp-o-matic/test/member-check.test.mjs zurp-o-matic/test/natures.test.mjs zurp-o-matic/test/packages.test.mjs zurp-o-matic/test/problems.test.mjs zurp-o-matic/test/publish.test.mjs zurp-o-matic/test/seedfault.test.mjs zurp-o-matic/test/snapshot.test.mjs zurp-o-matic/test/stamp.test.mjs zurp-o-matic/test/support.mjs zurp-o-matic/test/text-line.test.mjs zurp-o-matic/test/data/lib/reading.mjs
```
