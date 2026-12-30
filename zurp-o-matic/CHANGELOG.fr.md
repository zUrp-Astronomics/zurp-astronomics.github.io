# Changelog de zurp-o-matic

**Date** : 2026-12-30
**Dernière révision** : 2026-12-30
**Statut** : actif — ce qui change dans chaque version du moteur, et ce qu'un site fait pour la prendre, en français
**Référencé par** : `zurp-o-matic/setup/README.fr.md` (§ 10), le `README.fr.md` du dépôt du moteur, son manuel français (`9_Assets/manual/`), `zurp-o-matic/CHANGELOG.md` (sa version anglaise)

[English](CHANGELOG.md) · **Français**

| Élément | Valeur |
|---|---|
| Ordre | Version la plus récente en premier |
| Étapes de toute mise à jour | [Guide de mise en place](setup/README.fr.md#10-mettre-à-jour-le-moteur), § 10 |
| Actions d'une version | Pour un site qui a la version précédente. Elles s'ajoutent aux étapes du § 10 |
| Plusieurs versions d'un coup | Actions de chaque version, de la plus ancienne à la plus récente. Un seul build et un seul premier déploiement pour toutes |
| Dépendance npm, clé de configuration, fichier du kit README, contrat du snapshot | Inchangés quand la version ne les nomme pas |

## v1.1.0

### Changements

| Élément | Changement |
|---|---|
| Contrôle d'un membre | Le kit README a un workflow complet, `readme-kit/zurp-check.yml`, qu'un membre copie tel quel en `.github/workflows/zurp-check.yml`. L'étape de CI, `readme-kit/member-check.yml`, est pour un membre qui a déjà une CI |
| Ligne du contrôle chez un membre | Trouvée dans tout fichier `.yml` ou `.yaml` de `.github/workflows/` et `.gitea/workflows/`. Avant : dans `.gitea/workflows/ci.yml` seulement, et un membre dont la CI est sur GitHub était toujours signalé |
| Requêtes à l'API de GitHub pour comparer un membre au kit, par build | 3 avec la ligne dans `.github/workflows/zurp-check.yml`, 4 dans `.gitea/workflows/ci.yml`. Ligne ailleurs ou absente : 4, plus 1 par dossier listé et 1 par autre workflow lu. Avant : 3 |
| Gabarits du kit README | Nouveau gabarit `check-workflow.md`, pour `readme-kit/zurp-check.yml`. Le gabarit `guide.md` reçoit aussi `check.workflow` et `check.folders` |
| Affiche non déclarée dans une fiche | Avis `poster-undeclared` : le mode strict n'échoue pas. `poster-left-out`, qui le fait échouer, ne vaut que pour une affiche déclarée dont le fichier est absent ou indécodable |
| Contrat du snapshot | 15. Avant : 14 |
| README d'organisation, gabarit `org-readme.md` du moteur | Montre `name`, `tagline` et `signature` de `files.readmeKitSiteTexts`, et la présentation de `files.readmeKitPitch`. Sans `name`, le titre reste `org`. Un autre texte non donné ne laisse aucune ligne |
| Tableaux du README d'organisation, gabarit `projects-table.md` du moteur | Même largeur dans toutes les sections. Un projet sans affiche n'a pas de case vide |
| Clé de configuration `projectSummary` | Nouvelle, facultative : champ de `sheetFields`, de type `text`, montré sous le nom de chaque projet par le gabarit `projects-table.md` du moteur |
| Paquet npm du moteur non installé | Une commande du moteur nomme le paquet, dit quoi lancer, et sort avec le code 1. Avant : l'erreur de Node et sa pile d'appels |
| Build du site | Plus d'avertissement de Vite sur l'import de `files.interpretation` |
| Fins de ligne | Le dossier du moteur a un `.gitattributes` : git garde ses octets, avec `core.autocrlf=true` aussi |
| seedfault | Version 1.0.2 : textes et mesures réécrits. Il est présenté comme le projet d'homologation du moteur |
| Releases du moteur | Le zip du dossier `zurp-o-matic/` et sa somme SHA-256 sont joints à chaque release |
| Changelog | `CHANGELOG.md` et `CHANGELOG.fr.md`, dans le dossier du moteur |
| Guide de mise en place, § 2 | Commandes qui téléchargent la dernière release, vérifient sa somme et la déballent. Cas d'une release sans fichiers joints. Avertissement de npm sur le script d'installation d'`esbuild` |
| Guide de mise en place, § 4.4 | L'exemple place aussi les images d'un manuel, et une page montre comment l'appeler |
| Guide de mise en place, § 6 et § 7 | Runs annulés par une rafale de signaux. Adresse du formulaire de chaque jeton, déjà rempli. Droit `admin:org` dont `gh` a besoin pour un secret d'organisation |
| Guide de mise en place, § 8.2 | Ce que commite chaque déploiement quand rien n'a changé : le deuxième commite encore, le troisième non. Avant : le deuxième était dit sans commit |
| Guide de mise en place, § 8.4 | Nouveau : check-list d'un site fini, ce qu'un agent fait seul et ce qu'il demande à l'humain |
| Gabarit `guide.md` du kit README, § 4 | Cas où une image du manuel est écartée, et leur effet |
| Textes | Guide de mise en place, guide des membres et commentaires du `deploy.yml` de référence mis à jour. Aucune étape de `deploy.yml` ne change |

### Actions

| Cas | Action |
|---|---|
| Tout site | Copier le dossier avec ses fichiers cachés : `.gitattributes` est nouveau, et `integrity.mjs` échoue sans lui |
| Tout site | Reconstruire le site : un snapshot du contrat 14 est refusé |
| Premier déploiement | Aucune : le rapport dit `comparison-impossible`, parce que le snapshot publié a le contrat d'avant. L'avis disparaît au déploiement suivant |
| Site qui tient une liste des fichiers de la suite du moteur | Ajouter `zurp-o-matic/test/packages.test.mjs` |
| Organisation qui a son propre `guide.md` | Y ajouter le workflow `readme-kit/zurp-check.yml`, les dossiers où la ligne du contrôle est trouvée, l'affiche non déclarée, qui n'est pas une faute, et les cas où une image du manuel est écartée. Modèle : `zurp-o-matic/readme-kit/guide.md`, « Starting a project », § 3, § 4, § 7 et § 8 |
| Organisation qui a son propre `member-check.md` | Corriger l'endroit où coller l'étape, si le gabarit ne donne que `.gitea/workflows/ci.yml` |
| Organisation dont le kit est dans une autre langue | Ajouter un `check-workflow.md` traduit au dossier `files.readmeKitTemplates`. Sans lui, ce workflow est en anglais |
| Gabarit `org-readme.md` du moteur utilisé, et `files.readmeKitSiteTexts` ou `files.readmeKitPitch` déclaré | Lire `profile/README.md` après le déploiement : ces textes y apparaissent maintenant. Pour un autre choix de textes, écrire un `org-readme.md` de l'organisation |
| Membre signalé sans la ligne du contrôle | Dans son dépôt, copier `readme-kit/zurp-check.yml` en `.github/workflows/zurp-check.yml`. S'il a déjà une CI, y coller plutôt l'étape de `readme-kit/member-check.yml` |
| Facultatif : manuels montrés sans leurs images | Reprendre l'exemple du guide de mise en place, § 4.4 |
| Facultatif : site déjà en ligne | Suivre la check-list du guide de mise en place, § 8.4 |
| Facultatif : un texte sous le nom de chaque projet dans le README d'organisation | Déclarer `projectSummary` dans `zurp-o-matic.yml` |
| Facultatif : seedfault déjà dans l'organisation | Le réécrire dans un dossier vide, `node zurp-o-matic/seedfault.mjs --out <dossier>`, puis remplacer les fichiers de son dépôt |

## v1.0.1 — 2026-12-30

### Changements

| Élément | Changement |
|---|---|
| `manualLink` | Pour la racine du dépôt, `../../` et `/./` donnent `path: ''`, comme `/`. Avant : `'.'` |
| Gabarit `guide.md` du kit README | Nouvelle aide `{{#tableCell}}…{{/tableCell}}` : écrit une valeur dans une cellule de tableau, `\|` compris |
| Textes | Guide de mise en place et guide des membres réécrits, avec les mêmes règles. Le guide des membres est publié au prochain déploiement, sauf si l'organisation a son propre `guide.md` |

### Actions

| Cas | Action |
|---|---|
| Site qui teste `'.'` dans le `path` rendu par `manualLink` | Retirer le test : la racine est `''` |
| Facultatif : organisation qui a son propre `guide.md` | Utiliser `{{#tableCell}}` pour chaque valeur écrite dans un tableau |

## v1.0.0 — 2026-12-30

### Changements

| Élément | Changement |
|---|---|
| Champ `readmeImage` d'une fiche | Nouveau, facultatif : image de l'en-tête du README du projet, à la place de l'affiche. Le site garde l'affiche. Mêmes règles que `poster` |
| Image de `readmeImage` absente ou indécodable | L'en-tête montre l'affiche, s'il y en a une. Le rapport dit `readme-image-left-out`, qui fait échouer le mode strict |
| Gabarits `product-header.md`, `org-readme.md` et `projects-table.md` | Reçoivent `readmeImagePath`, le chemin de cette image, vide sans image. Le produit livré au site l'a aussi |
| Contrat du snapshot | 14. Avant : 13 |
| Dépendance npm | `github-slugger`, `^2.0.0` |
| Liens et titres d'un manuel | `manualLink` dit où mène un lien, avec sa langue et sa section. `manualHeadings` donne l'ancre de chaque titre. Les deux dans `zurp-o-matic/catalog/manual-links.mjs` |
| Texte dans une image | `textLine`, dans `zurp-o-matic/text-line.mjs`, dessine une ligne avec le fichier de police donné, ou échoue : jamais une autre police. Pour un caractère absent de la police, l'erreur porte `missingCharacters` |
| Sections et statuts | Reconnus quelle que soit leur casse : `Released` dans une fiche est `released` de la configuration, et le produit porte la forme de la configuration. Dans `zurp-o-matic.yml`, chacun s'écrit librement : `Test benches` |
| seedfault | Projet complet livré avec le moteur, pour prouver une installation : `node zurp-o-matic/seedfault.mjs --out <dossier>` l'écrit pour l'organisation |
| `deploy.yml` de référence | L'étape « Setup Node » lit la version dans `.node-version`, à la racine du site. Avant : `node-version: 24` |
| Suite du moteur | Plus rapide. À lancer quand le moteur, Node ou `package-lock.json` change, et non plus à chaque run de la CI |
| Guide des membres | Dit comment demander une section, un onglet ou un champ, et les quatre conditions pour l'obtenir |
| Textes | Configuration de départ du guide de mise en place : les quatre onglets du manuel de seedfault |

### Actions

| Cas | Action |
|---|---|
| Tout site | Déclarer `github-slugger`, `^2.0.0`, dans `dependencies` de `package.json`, puis lancer `npm install` |
| `readmeImage` déclaré dans `sheetFields` | Le retirer de `sheetFields` : le champ est au moteur, et la configuration est refusée avec lui |
| Organisation qui a son propre `product-header.md` | Y ajouter `readmeImagePath`, comme ci-dessous. Sans lui, l'image de `readmeImage` n'apparaît jamais. L'en-tête d'un projet sans `readmeImage` ne change pas : rien à recoller |
| Organisation qui a son propre `guide.md` | Y ajouter le champ `readmeImage`, et sa règle : recoller l'en-tête quand le champ est ajouté, changé ou retiré. Modèle : `zurp-o-matic/readme-kit/guide.md`, § 3 et § 6 |
| Étape « Setup Node » de la référence recopiée dans le `deploy.yml` du site | Créer `.node-version` à la racine du site, avec la version exacte de Node. Sans lui, le déploiement s'arrête |
| Site qui tient une liste des fichiers de la suite du moteur | Ajouter `manual-links.test.mjs`, `seedfault.test.mjs` et `text-line.test.mjs`, dans `zurp-o-matic/test/` |
| Tout site | Reconstruire le site : un snapshot du contrat 13 est refusé |
| Premier déploiement | Aucune : le rapport dit `comparison-impossible`, parce que le snapshot publié a le contrat d'avant. L'avis disparaît au déploiement suivant |
| Facultatif : site qui lit les liens ou fabrique les ancres des manuels lui-même | Utiliser `manualLink` et `manualHeadings` (guide de mise en place, § 4.4). Une ancre qui n'était pas celle de GitHub change |
| Facultatif : site qui dessine un texte dans une image | Utiliser `textLine` (guide de mise en place, § 4.3). Pour un texte écrit par un membre, garder le `catch` de l'exemple : sans lui, un caractère absent de la police arrête tout le site |
| Facultatif : suite du moteur lancée à chaque run de la CI du site | La lancer seulement quand le moteur, Node ou `package-lock.json` change. Garder `integrity.mjs` à chaque déploiement (guide de mise en place, § 5) |

Dans `product-header.md` :

```
{{#readmeImagePath}}
<a href="{{{siteUrl}}}/"><img src="{{readmeImagePath}}" alt="Preview" width="800"></a>
{{/readmeImagePath}}
{{^readmeImagePath}}
… l'affiche, telle que le gabarit la montre aujourd'hui …
{{/readmeImagePath}}
```

## v1.0.0-beta.1 — 2026-12-10

### Changements

| Élément | Changement |
|---|---|
| Moteur | Première version publiée |

### Actions

Aucune action : aucune version ne la précède.
