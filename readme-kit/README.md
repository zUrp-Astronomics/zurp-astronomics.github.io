# Kit README — où le trouver

**Date** : 2026-10-03
**Dernière révision** : 2027-01-01
**Statut** : actif — page fixe, sans donnée du catalogue ; dit aussi les gabarits du kit et comment une org les remplace
**Référencé par** : `zurp-o-matic/readme-kit.mjs`, `.github/workflows/deploy.yml`, `content/README.md`

Le kit README (README de l'organisation, en-tête de README de chaque produit, pied de page commun
des README produit, mode d'emploi) n'est
plus commité dans ce dépôt. Une partie du catalogue est lue sur GitHub au moment du build (fiches
`9_Assets/zurp.yml` et releases des dépôts produit) : un fichier commité ici ne pourrait plus être la
vérité du README de l'organisation, il divergerait sans bruit du site en ligne.

**Il est régénéré à chaque déploiement du site**, depuis le catalogue avec lequel le site vient
d'être construit, par le workflow GitHub Actions `.github/workflows/deploy.yml` (job « README de
l'org »), et copié dans le dépôt [zUrp-Astronomics/.github](https://github.com/zUrp-Astronomics/.github) :

| Quoi | Où |
|---|---|
| README de l'organisation (affiché sur la page de l'org) | [`profile/README.md`](https://github.com/zUrp-Astronomics/.github/blob/main/profile/README.md) |
| **En-tête de README de chaque produit**, à coller **une fois** en tête du README de son dépôt (que des adresses : il se met à jour seul), et à recoller seulement quand la fiche nomme une autre image pour lui (§ 2 du mode d'emploi) | [`readme-kit/repos/<produit>.md`](https://github.com/zUrp-Astronomics/.github/tree/main/readme-kit/repos) |
| **Pied de page des README produit**, le même pour tous, à coller **une fois** à la fin du README de chaque dépôt, à la place de la signature écrite à la main (la plaque émaillée et la signature, servies par le site, et les liens vers le site et l'org : il se met à jour seul) | [`readme-kit/footer.md`](https://github.com/zUrp-Astronomics/.github/blob/main/readme-kit/footer.md) |
| Mode d'emploi complet (en-têtes, pied de page, cartes d'aperçu, avatar, liens) | [`readme-kit/README.md`](https://github.com/zUrp-Astronomics/.github/blob/main/readme-kit/README.md) |
| **Workflow de signal**, le même pour tous, à copier **une fois**, tel quel, dans `.github/workflows/zurp-site.yml` de chaque dépôt produit : il envoie l'événement `zurp-catalog` au dépôt du site à chaque release publiée, dépubliée ou supprimée, et à chaque push sur `main` qui touche `9_Assets/` | [`readme-kit/zurp-site.yml`](https://github.com/zUrp-Astronomics/.github/blob/main/readme-kit/zurp-site.yml) |
| **Workflow du contrôle**, le même pour tous, à copier **une fois** dans `.github/workflows/zurp-check.yml` de chaque dépôt produit : sa ligne récupère le contrôle et la configuration ci-dessous à chaque run, et contrôle le dépôt (ci-dessous, « Le contrôle dans la CI d'un membre ») | [`readme-kit/zurp-check.yml`](https://github.com/zUrp-Astronomics/.github/blob/main/readme-kit/zurp-check.yml) |
| **Étape de CI du contrôle**, avec la même ligne, pour un dépôt produit qui a déjà une CI : à poser **une fois** dans l'un de ses workflows, à la place du workflow ci-dessus | [`readme-kit/member-check.yml`](https://github.com/zUrp-Astronomics/.github/blob/main/readme-kit/member-check.yml) |
| **Le contrôle d'un membre** (un seul fichier, `node` le lance seul) et **la configuration de l'org** qu'il lit (`zurp-o-matic.yml`, tel quel) | [`readme-kit/check/`](https://github.com/zUrp-Astronomics/.github/tree/main/readme-kit/check) |

**Pour changer un texte ou la mise en page du kit**, édite ses gabarits, `content/readme-kit/`
(README de l'org, en-tête produit, pied de page produit, mode d'emploi), et les textes qu'il partage avec le site dans
`content/` (accroche, pitch, signature et titres des sections, en anglais dans le README de l'org) :
`content/README.md` dit ce qui est où. Aucun code à toucher : les adresses du site que montrent les
README s'écrivent dans ces gabarits, et le déploiement s'arrête si l'une d'elles n'est pas un fichier
du site construit (`zurp-o-matic/kit-urls.mjs`).

## Les gabarits : ceux du moteur, remplacés un par un

Le moteur livre son propre kit, en anglais : `zurp-o-matic/readme-kit/`. Une organisation qui ne
déclare aucune clé de kit dans son `zurp-o-matic.yml` (ni `readmeKit`, ni `files.readmeKit*`)
obtient un kit complet depuis ces gabarits. Une organisation en remplace un en écrivant un fichier
**de même nom** dans le dossier que nomme `files.readmeKitTemplates` : ce gabarit-là, et lui seul,
est le sien ; les autres restent ceux du moteur. Astronomics en remplace cinq (`content/readme-kit/`) ;
cinq restent ceux du moteur : `signal-workflow.md` (le workflow de signal), `check-workflow.md` (le
workflow du contrôle), `member-check.md` (l'étape de CI du contrôle), `member-readme.md` (le squelette du README d'un membre) et
`member-sheet.md` (l'exemple de fiche d'un membre).
Une clé de fichier absente veut dire « défaut du moteur » : le kit ne lit aucun fichier du site que
la configuration ne nomme pas.

| Gabarit | Ce qu'il écrit | Ce que reçoit sa vue |
|---|---|---|
| `org-readme.md` | le README de l'organisation (`profile/README.md`) | `org`, `orgUrl`, `siteUrl`, `siteHost` ; `sections` : chaque section qui porte un produit, dans l'ordre du catalogue (`id`, `title`, `titled`, `products`) ; avec `readmeKit` dans la configuration, `wipSections`, `future`, `releasedSections` (le regroupement d'Astronomics : en cours par section, la section « future », publiés par section) ; avec `files.readmeKitSiteTexts`, `name`, `tagline`, `signature` ; avec `files.readmeKitPitch`, `pitch` ; `org_readme`, ce que le gabarit du moteur montre de ces textes et de chaque projet (`projectSummary`, qu'Astronomics ne déclare pas), prêt à insérer. Partiel : `{{> projects}}` |
| `projects-table.md` | le tableau d'une liste de produits de ce README (`{{> projects}}`) | `products` : chaque produit avec tous ses champs, ceux du moteur (`name`, `slug`, `section`, `status`, `repo`, `release`, `posterPath`…) et ceux de l'org (`sheetFields`), `null` quand il ne l'a pas ; et la vue de `org-readme.md`, plus haut dans le contexte. `icon`, un champ d'Astronomics, n'y est que si son image peut être montrée : le site la lit pendant le build et la sert à `/brand/icons/<slug>.webp` (`src/lib/project-icon.mjs`) ; sans lui, la ligne montre l'affiche |
| `product-header.md` | l'en-tête du README de chaque produit (`readme-kit/repos/<slug>.md`), collé une fois | `siteUrl`, `siteHost`, `org`, `orgUrl` ; `slug`, `repo`, `repoPath` (`owner/nom`), `posterPath` (l'affiche dans le dépôt, chemin relatif), `readmeImagePath` (l'image que la fiche nomme pour son README, `readmeImage`, chemin relatif ; `null` sans elle, ou quand elle est écartée). Le bloc porte le chemin de l'image qu'il montre : il se recolle quand la fiche en nomme une autre, et seulement alors. Aucun texte de la fiche : il s'y périmerait |
| `product-footer.md` | le pied du README de tous les produits (`readme-kit/footer.md`), collé une fois | `siteUrl`, `siteHost`, `org`, `orgUrl`. Aucun produit : il est le même pour tous |
| `signal-workflow.md` | le workflow de signal (`readme-kit/zurp-site.yml`), que chaque dépôt membre copie tel quel dans `.github/workflows/zurp-site.yml` ; écrit seulement quand le dépôt du site est connu (ci-dessous) | `siteUrl`, `siteHost`, `org`, `orgUrl`, `orgReadmeRepo` ; `siteRepo` (la cible du signal), `event` (`zurp-catalog`), `secret` (`ZURP_SITE_DISPATCH`), `workflow` (son chemin chez le membre), `file` (son nom dans `readme-kit/`) ; `watched` (`path` : ce qu'un push sur `main` doit toucher pour signaler — le dossier des assets, les fichiers de la racine que lit le moteur, le workflow lui-même). C'est du YAML : le gabarit change de délimiteurs (`{{=<% %>=}}` en première ligne), sinon les `${{ … }}` de GitHub seraient des noms absents de sa vue et le kit refuserait de s'écrire |
| `check-workflow.md` | le workflow du contrôle (`readme-kit/zurp-check.yml`), que chaque dépôt membre copie une fois dans `.github/workflows/zurp-check.yml` | la vue de `member-check.md` (`file` : son propre nom dans `readme-kit/`), plus `workflow` (son chemin chez le membre) et `nodeVersion` (la version majeure de Node qu'il installe). Le kit refuse de même un gabarit qui ne montre pas la ligne telle quelle. Du YAML, les délimiteurs `<% %>` comme `signal-workflow.md` |
| `member-check.md` | l'étape de CI du contrôle (`readme-kit/member-check.yml`), qu'un dépôt membre qui a déjà une CI pose une fois dans l'un de ses workflows, à la place du précédent | `siteUrl`, `siteHost`, `org`, `orgUrl`, `orgReadmeRepo` ; `file` (son nom dans `readme-kit/`), `ci` (`.gitea/workflows/ci.yml`, l'un des workflows d'un membre où le build cherche la ligne), `source` (l'adresse où la ligne récupère le contrôle, finie par `/`), `script` et `config` (les noms du contrôle et de la configuration à cette adresse), `line` (la ligne de CI, celle du moteur : le kit refuse un gabarit qui ne la montre pas telle quelle). Du YAML, les délimiteurs `<% %>` comme `signal-workflow.md` |
| `guide.md` | le guide du membre (`readme-kit/README.md`) : le contrat d'un dépôt membre, tiré de la configuration | `org`, `orgUrl`, `siteUrl`, `siteHost`, `orgReadmeRepo`, `orgSettingsUrl`, `siteRepo` (le dépôt du site : celui que déclare la configuration, sinon le dépôt GitHub Pages de l'org quand le site est `<org>.github.io`, `null` s'il est inconnu) ; `signal` (le workflow de signal : `workflow`, `file`, `siteRepo`, `event`, `secret` ; `null` quand le kit n'en écrit pas) ; `check` (le contrôle dans la CI d'un membre : la vue de `member-check.md` sans le site, plus `step`, l'étape telle que le kit l'écrit, `workflow`, le workflow du contrôle — `workflow`, `file`, `nodeVersion` —, et `folders`, les dossiers où le build cherche la ligne — `path`) ; `members` (`assets`, `sheet`, `manual`) ; `sheetFields` : chaque champ de la fiche, ceux du moteur puis ceux de l'org (`name`, `type`, `items`, `required`, `means`, `pattern`, `values.ids`, `poster`, `base`) ; `sections`, `statuses`, `posterFormats` ; `manualTabs` (`id`, `title`, `holds`, `titled`, `file`), `manualFile`, `manualLangTag` ; `artifacts.kinds` et `repoFiles.paths` (`null` quand l'org n'en déclare pas) ; `footerBlock` (le pied tel qu'écrit) ; `products` (`name`, `slug`, `repo`, `repoPath`) ; les valeurs de l'interprétation de l'org (`readmeKitValues`) ; avec un `kit.yml` à `header` et `footer`, `begin`, `end`, `footerBegin`, `footerEnd` |

Les listes portent `last` sur leur dernier élément (`{{^last}}, {{/last}}`). Chaque vue reçoit
aussi les trois aides `{{#badge}}libellé|message|couleur{{/badge}}`, `{{#urlencode}}…{{/urlencode}}` et
`{{#inLang}}fr|…{{/inLang}}` (les champs qu'une fiche écrit par langue, dans cette seule langue : sans
elle, un tel champ s'écrit dans toutes ses langues, séparées par ` / `), et **chaque clé du `kit.yml`** que l'org pose à côté de ses gabarits (ses textes courts : une clé
que le moteur donne déjà à la vue est refusée). Le détail de chaque vue est dans l'en-tête
(`View:`) du gabarit du moteur de même nom.

## Le workflow de signal, et ce que le build contrôle chez un membre

**La cible du signal** est le dépôt du site. Quand le site est `https://<org>.github.io`, elle se
déduit : `<org>/<org>.github.io` (pour Astronomics, `zUrp-Astronomics/zurp-astronomics.github.io`).
Pour un site servi ailleurs, l'org la déclare dans son `zurp-o-matic.yml`, `siteRepo: owner/nom` ;
sans elle, le kit n'écrit pas de workflow de signal et le dit dans sa sortie — il n'invente jamais
une cible.

**Ce que le build contrôle.** Pour chaque membre publié (un dépôt dont la fiche est valide : un
dépôt sans fiche n'est pas un membre), le build lit deux fichiers de plus, son `README.md` et son
`.github/workflows/zurp-site.yml`, et cherche la ligne du contrôle dans ses workflows, les fichiers
`.yml` et `.yaml` de `.github/workflows/` et de `.gitea/workflows/`. Il garde ces deux fichiers, et le
chemin du workflow qui porte la ligne, à côté de son snapshot
(`.zurp-catalog/member-files.json`, jamais publié). Ce que cela coûte **par membre et par build**, en
requêtes GitHub, sur les 1 000 par heure du jeton du build : trois quand la ligne est dans
`.github/workflows/zurp-check.yml`, quatre quand elle est dans `.gitea/workflows/ci.yml` ; ailleurs ou
absente, quatre, plus une par dossier listé et une par autre workflow lu.

Une fois le kit écrit, le build compare ce qu'il a lu à ce que le kit donne à ce membre
(`zurp-o-matic/catalog/member-kit.mjs`), et signale :

- le workflow de signal absent, ou différent de `readme-kit/zurp-site.yml` (quand le kit en écrit un) ;
- le `README.md` absent, sans le bloc d'en-tête de son produit (`readme-kit/repos/<slug>.md`), ou
  avec ce bloc retouché ;
- même chose pour le bloc de pied (`readme-kit/footer.md`) ;
- la ligne du contrôle, celle de `readme-kit/zurp-check.yml` et de `readme-kit/member-check.yml`, dans
  aucun workflow de ces deux dossiers.

La comparaison est **à l'identique** : le kit dit « collé tel quel, jamais retouché », une
différence est donc un écart, même dans un commentaire. Un bloc est cherché entier dans le
README ; absent entier, il est « retouché » si le README porte sa première ou sa dernière ligne (ses
commentaires d'ouverture et de fermeture), « absent » sinon. La ligne du contrôle est cherchée
telle quelle n'importe où dans un workflow (un `run:` d'une ligne ou une ligne d'un bloc `run: |`, § « Le
contrôle dans la CI d'un membre ») ; le reste de ce workflow n'est pas comparé. Chaque écart est un **avis** (la sorte
`member-kit` de `zurp-o-matic/catalog/problems.mjs`) qui nomme le dépôt et le fichier, le bloc ou la ligne : dans
le journal de l'étape « README kit » du build et dans le résumé du job `build`, sous le rapport du
catalogue. Un avis ne retire rien de la publication et ne fait jamais échouer le build, mode strict
compris. Le moteur ne fait que lire les dépôts membres : c'est l'humain qui corrige chez le membre.

**Ce que l'org remplace.** Les blocs et le workflow de référence sont ceux que rendent ses gabarits :
une org qui remplace `product-header.md`, `product-footer.md` ou `signal-workflow.md` change la
référence en même temps. La ligne du contrôle, elle, est celle du moteur : une org qui remplace
`check-workflow.md` ou `member-check.md` change le texte autour, jamais la ligne. Un workflow de signal traduit ou adapté (un autre secret, une autre branche) se fait
donc en remplaçant `signal-workflow.md`, jamais en retouchant la copie d'un membre.

**Le kit dans une autre langue.** Il n'y a pas de réglage de langue : les gabarits du moteur sont
en anglais, et une org qui veut son kit dans une autre langue remplace les gabarits dont le texte
est à traduire — en pratique, en copiant celui du moteur dans son dossier de gabarits et en
traduisant ses phrases, sans toucher aux marqueurs. Astronomics a ainsi son guide en français.

**Un gabarit ne nomme que des valeurs de sa vue** (celles que dit le front matter `Marqueurs:` de
chaque gabarit). Mustache affiche vide un nom absent : un `{{posterUrl}}` que la vue ne porte pas
donnerait `<img src="">` sans rien dire. Le kit refuse donc de s'écrire si un gabarit nomme une valeur
absente de sa vue — variable (`{{x}}`, `{{{x}}}`, `{{&x}}`), section (`{{#x}}`, `{{^x}}`) ou partiel
(`{{> x}}`) — et son message nomme chaque fichier de gabarit et chaque nom en cause. Pour « rien »,
le nom reste présent et vide (`null`, `''`, `false`, une liste vide) : c'est ainsi qu'un champ facultatif
absent d'une fiche arrive aux gabarits, et il ne fait pas échouer le kit.

Rien à lancer sur ta machine. Pour régénérer sans rien changer : onglet **Actions** du dépôt du site
→ « Deploy to GitHub Pages » → **Run workflow** (le kit suit chaque déploiement, y compris ceux
qu'envoie un dépôt produit à sa release).

Pour le voir en local après un build : `ZURP_CATALOG=simulator npm run build && npm run readme-kit`
écrit le kit dans `.zurp-catalog/readme-kit/` (ignoré par git), depuis le catalogue du simulateur.

## Le contrôle dans la CI d'un membre

Le contrôle d'un membre (`zurp-o-matic/member-check/`) dit, dans la CI du dépôt membre, ce que le
build du site fera de lui : sa fiche, son affiche, son manuel, ses natures et leurs exigences. Il
n'est **jamais copié chez le membre** : le kit le publie, emballé en un seul fichier
(`readme-kit/check/member-check.mjs`, celui qu'écrit `node zurp-o-matic/member-check/bundle.mjs`), avec
la configuration de l'org telle quelle (`readme-kit/check/zurp-o-matic.yml`), et le déploiement les
copie dans `<org>/.github` avec le reste du kit. Le membre copie **une fois**
`readme-kit/zurp-check.yml` dans `.github/workflows/zurp-check.yml` ; s'il a déjà une CI, il pose plutôt,
une fois, l'étape de `readme-kit/member-check.yml` dans l'un de ses workflows, sous
`.github/workflows/` ou `.gitea/workflows/`. La ligne est la même dans les deux, et pour tous les
membres, l'org écrite dedans par le kit, rien d'un membre ; à chaque run :

- elle récupère le contrôle et la configuration sur `raw.githubusercontent.com` (jamais l'API
  GitHub : ses 60 requêtes anonymes par heure sont partagées par adresse IP), sans jeton
  (`<org>/.github` est public) ;
- elle lance le contrôle sur le dépôt et sort comme lui : en échec s'il trouve une erreur, en succès
  sinon ;
- si la récupération échoue, elle avertit qu'**aucun contrôle n'a eu lieu**, et sort en succès.

**Un changement de règles met jusqu'à 5 minutes à arriver dans la CI des membres** : `raw` garde un
fichier 300 s en cache. Aucun geste chez les membres : le run suivant récupère la nouvelle version.
Pendant ces 5 minutes, un déploiement qui change à la fois le moteur et la configuration peut servir
le contrôle d'avant avec la configuration d'après (chacun a son cache) : le contrôle refuse alors la
configuration (sortie 2), et l'étape échoue jusqu'à ce que les deux soient à jour.
