---
Date: 2026-10-06
Dernière révision: 2027-01-02
Statut: actif — gabarit du mode d'emploi du kit (zUrp-Astronomics/.github → readme-kit/README.md), en français
Référencé par: zurp-o-matic/readme-kit.mjs
Marqueurs: siteUrl (le site, sans `/` final : les adresses du site — l'avatar, la plaque émaillée et la signature du pied de page, le JSON de statut et les badges de licence, `<produit>` à la place du slug, les cartes d'aperçu — s'écrivent ici), orgUrl, orgSettingsUrl, begin / end (kit.yml, header), footerBegin / footerEnd (kit.yml, footer) ; products (name, slug, repo, repoPath) ; espManifest (le nom exact du manifeste ESP), espWebToolsVersion (la version d'ESP Web Tools que charge le site), espChipFamilies (ses familles de puces, séparées par des virgules), fabZip (la fin du nom du zip de fabrication d'une carte, § 5) — ces quatre-là viennent du site (`readmeKitValues` de `src/lib/catalog-interpretation.mjs`), pas du moteur, siteRepo (le dépôt du site, `owner/nom`, à qui envoyer le signal) ; manualTabs (le vocabulaire des onglets du manuel, `site.yml` `product.manual.tabs`, dans l'ordre de la page : id, title, holds, last pour le dernier) ; signal (le workflow de signal que le kit écrit, null quand le dépôt du site est inconnu : workflow, son chemin dans un dépôt produit, file, son nom dans readme-kit/, siteRepo, event, secret, le secret de l'org qu'il envoie, watched — path, last : les motifs `paths` du workflow, ce qu'un push sur `main` doit toucher pour l'envoyer, dans son ordre) — le § 8 les montre ; members (assets, sheet : le dossier des ressources et le chemin de la fiche dans un dépôt produit), sheetFields (les champs de la fiche, ceux du moteur puis ceux de l'org, dans l'ordre : name, type, items — type, items —, required, means, pattern, values — ids : id, last —, poster, base, last), sections (id, title, titled, last), statuses (id, last), posterFormats (ext, last), check (le contrôle d'un dépôt produit dans sa CI : source, config — l'adresse où la configuration du site est publiée telle quelle —, file — le nom de l'étape de CI dans readme-kit/ —, workflow — le workflow entier : workflow, son chemin dans un dépôt produit, file, son nom dans readme-kit/, nodeVersion, la version de Node qu'il installe —, folders — path, last : les dossiers dont le build lit les workflows pour y trouver la ligne du contrôle), natures (id ; custom — field — pour la nature `custom`, nul sinon ; requires — manual, manualFile, field, repoFile, anyOf — requires, de même forme —, said, last — ; last), releasedStatus (le statut publié, ou nul) — le § 9 les montre, le § 2 posterFormats, et le § 8 check. Le § 6 change de délimiteurs (`<% %>`) le temps d'un extrait de workflow, dont les `${{ … }}` ne sont pas des marqueurs
---

# Kit README — mode d'emploi

**Date** : 2026-10-03
**Dernière révision** : 2027-01-01
**Statut** : généré par `zurp-o-matic/readme-kit.mjs` (dépôt du site) à chaque déploiement — ne pas éditer à la main
**Référencé par** : `.github/workflows/deploy.yml` du site (job « README de l'org »), `readme-kit/README.md` du site

<!-- {{{generated}}} -->

Ce dossier (`readme-kit/` du dépôt [zUrp-Astronomics/.github]({{{orgUrl}}}/.github)) et le README de
l'organisation (`profile/README.md`, même dépôt) sont **régénérés à chaque déploiement du site**
({{{siteUrl}}}), depuis le catalogue avec lequel le site vient d'être construit : noms, accroches,
slogans, statuts, sections, ordre, « based on » et liens sont ceux du site en ligne.
N'édite aucun de ces fichiers : ils sont écrasés au déploiement suivant. Pour changer un texte,
change la fiche du produit (`9_Assets/zurp.yml` de son dépôt).

Le travail est fait par le workflow GitHub Actions `.github/workflows/deploy.yml` du dépôt du
site : construction, déploiement, puis copie du kit ici (job « README de l'org »). Il tourne à chaque
push sur `main` du site, à chaque signal `zurp-catalog` envoyé par un dépôt produit (release
publiée, `9_Assets/` modifié… : son workflow de signal, § 8), une fois chaque nuit (ce qui rattrape
un signal manqué), ou à la main (onglet **Actions** du site → « Deploy to GitHub Pages » → **Run
workflow**).

## 1. README de l'organisation

`profile/README.md` est le README affiché sur la page de l'organisation. **Ne le modifie pas à la
main** : il est réécrit à chaque déploiement.

Le job s'authentifie avec le secret d'Actions `README_SYNC_TOKEN` du dépôt du site (jeton à accès
fin, Contents en lecture-écriture sur le seul dépôt `.github`). S'il échoue, c'est probablement le
jeton : expiré, pas encore approuvé par l'organisation, ou branche protégée dans `.github`. Le
site, lui, est déjà déployé à ce moment-là.

**Où mènent les liens.** Dans la liste des projets, la miniature et le nom mènent tous deux au
dépôt du produit : ce README se lit sur GitHub. Le petit badge **Website** placé après l'accroche, et
lui seul, mène à la page du produit sur le site (`{{{siteUrl}}}/<produit>/`). Dans une section, le
produit dont la release est la plus récente vient en tête ; les produits sans release suivent, par
ordre alphabétique.

**L'image de chaque projet : `icon:`.** La miniature d'un projet, dans cette liste, est l'image que
nomme le champ `icon:` de sa fiche. **La norme de l'organisation est d'y nommer l'affiche**, le même
fichier que `poster:` :

```yaml
poster: affiche.png
icon: affiche.png
```

Deux champs, un seul fichier : c'est voulu, et rien n'est signalé. Le champ peut aussi nommer une
autre image, une icône à part.

- **Le fichier** est dans `{{{members.assets}}}/`, et le champ porte son chemin dans ce dossier, sans `/` en tête ni
  `..` (`icon: images/icone.png` pour `{{{members.assets}}}/images/icone.png`). Il s'écrit une seule fois, sans
  langues.
- **Les formats** : {{#posterFormats}}`.{{{ext}}}`{{^last}}, {{/last}}{{/posterFormats}}. Un fond transparent le reste.
- **La taille affichée** : 100 px de large, l'image entière, dans ses proportions. Le site en sert une
  copie allégée : le poids et les dimensions du fichier sont libres.
- **Rien d'autre ne change** : ni le site (la page du produit, sa tuile, sa carte d'aperçu), ni le
  bloc d'en-tête du README de ton dépôt (§ 2), qui n'est pas à recoller.
- **Sans le champ**, la liste montre l'affiche, et rien n'est signalé.
- **Si l'image manque** — un fichier absent ou illisible, un chemin ou un format refusé, un champ écrit
  par langue —, le produit est publié et la liste montre l'affiche, ou aucune image pour un produit
  sans affiche. Le rapport du catalogue le signale (§ 9). Le contrôle lancé dans ton dépôt (§ 8), lui,
  ne voit pas une image d'`icon:` absente ou mal nommée : regarde le rapport.

## 2. En-tête et pied de page de README de chaque produit

Pour chaque produit, copie le bloc de `repos/<produit>.md` (ce dossier) **en tête** du `README.md`
de son dépôt. Le bloc va du commentaire `<!-- {{{begin}}} … -->` au commentaire
`<!-- {{{end}}} -->`, tous deux inclus. Il ne contient que des adresses, dont le contenu est tenu à
jour ailleurs : ses badges **se mettent à jour seuls** quand le site se reconstruit (release publiée
dans un dépôt, `9_Assets/` modifié). Ne le modifie pas : le build vérifie qu'il est collé tel quel
(§ 8). Le texte du README (titre, présentation, documentation) s'écrit à la main sous le bloc, comme
dans tout dépôt.

**Quand le recoller.** Le bloc porte le chemin de l'image qu'il montre. Une fois collé, il se recolle
donc quand la fiche nomme une autre image pour lui, et seulement alors :

- tu ajoutes, changes ou retires `readmeImage:` ;
- sans `readmeImage:`, tu ajoutes, changes ou retires `poster:`.

Le nouveau bloc est dans `repos/<produit>.md` après le déploiement du site qui suit : colle-le à la
place de l'ancien. C'est la seule exception au « never again » de son commentaire d'ouverture.
Remplacer le fichier de l'image sous le même nom ne demande rien.

Dans l'ordre :

- **L'image** : celle que nomme le champ `readmeImage:` de la fiche, sinon **l'affiche** du produit,
  celle que nomme son champ `poster:`. C'est un fichier de `9_Assets/`, dans le dépôt lui-même, en
  chemin relatif : elle s'affiche aussi dans un clone hors ligne. Elle mène à la page du produit sur
  le site.
- **Le badge de statut**, dessiné par shields.io depuis `{{{siteUrl}}}/brand/status/<produit>.json`, que le site réécrit à
  chaque build : le statut du produit et, s'il en a une, le tag de sa dernière release.
- **Le badge de licence logicielle**, `{{{siteUrl}}}/brand/badges/<produit>/software.svg`, dessiné par le site à chaque build :
  la licence du fichier `LICENSE` à la racine du dépôt, telle que GitHub la détecte (`MIT`,
  `GPL-3.0`…).
- **Le badge de licence matérielle**, `{{{siteUrl}}}/brand/badges/<produit>/hardware.svg`, dessiné de même : la licence du
  fichier `LICENSE-HARDWARE` à la racine du dépôt, reconnue à sa première ligne, son titre officiel
  (« Open Community License (OCL v1.1) » donne `OCL v1.1`).

Un dépôt sans `LICENSE`, ou sans `LICENSE-HARDWARE`, n'affiche rien à la place du badge
correspondant : l'image existe, vide. Le badge apparaît au build du site qui suit l'arrivée du
fichier, sans toucher au README. La page du produit sur le site porte les mêmes licences, en deux
tampons, « Logiciel · … » et « Matériel · … » en français, « Software · … » et « Hardware · … » en
anglais.

**Montrer une autre image que l'affiche.** Une photo de l'engin construit, ou une capture de son
interface : pose le fichier dans `9_Assets/` et nomme-le dans la fiche par `readmeImage:`, son chemin
dans ce dossier (`readmeImage: photos/engin.webp` pour `9_Assets/photos/engin.webp`). Ses règles sont
celles de `poster:` : un chemin sans `/` en tête ni `..`, une image au format
{{#posterFormats}}`.{{{ext}}}`{{^last}}, {{/last}}{{/posterFormats}}. Puis recolle le bloc (ci-dessus) : il montre cette image à la place de l'affiche, en plus grand. **Le site, lui, garde
l'affiche** : la page du produit, sa tuile et sa carte d'aperçu (§ 3) ne montrent jamais l'image de
`readmeImage:`. Le champ est facultatif : sans lui, le bloc montre l'affiche, et rien n'est signalé.

**Si cette image manque** — le fichier est absent, illisible, hors de `9_Assets/` ou d'un autre
format —, le produit est publié quand même, le bloc de `repos/<produit>.md` montre l'affiche (aucune
image pour un produit sans affiche), et le rapport du catalogue le signale (§ 9) : « Images of a
README header left out » pour un fichier absent ou illisible, « Fields of a sheet left out,
ill-formed » pour un chemin ou un format refusé. Un README où le bloc est déjà collé avec cette image
est alors signalé comme différent (§ 8) : ne recolle rien, remets l'image en état au chemin que porte
le bloc, et les deux avis disparaissent au build suivant.

GitHub met en cache les images des README : après un build, un badge peut montrer l'ancienne valeur
pendant quelques minutes.

**Un bloc collé avant cette version** (affiche et badge de statut seulement, ou avec l'ancien badge
de licence de GitHub, `![licence](https://img.shields.io/github/license/…)`) : **recolle-le une
fois**, marqueurs compris, pour recevoir les deux badges de licence. Un dépôt qui porte encore un
ancien en-tête (nom, slogan, badges de licence, phrase de licence) : remplace-le de même, une
dernière fois, par ce bloc.

**Le pied de page**, le même pour tous les produits. Copie le bloc de `footer.md` (ce dossier :
[`zUrp-Astronomics/.github` → `readme-kit/footer.md`]({{{orgUrl}}}/.github/blob/main/readme-kit/footer.md))
**à la fin** du `README.md` de chaque dépôt, après les deux parties de langue, **une seule fois**. Le
bloc va du commentaire `<!-- {{{footerBegin}}} … -->` au commentaire `<!-- {{{footerEnd}}} -->`, tous
deux inclus. Il **remplace la signature écrite à la main** : un README n'a pas d'autre signature.
Il ne contient que des adresses, et il **se met à jour seul** : lui ne se recolle jamais. Ne le
modifie pas. Dans l'ordre :

- **La plaque émaillée** zUrp Astronomics, {{{siteUrl}}}/brand/zurp-plate.webp, la photo de l'en-tête du site. Elle mène
  au site.
- **La signature**, {{{siteUrl}}}/brand/signature.png, une image que le site dessine à chaque build depuis ses
  textes (`content/site.yml` du dépôt du site : `signature` et `header.subtitle`) : changer la
  signature, c'est changer ce fichier, et tous les README suivent au build suivant (après le cache de
  GitHub, quelques minutes). Elle se lit sur le fond clair comme sur le fond sombre de GitHub.
- **Les liens** vers le site et vers l'organisation GitHub, en texte.

**Un README qui porte encore une signature écrite à la main** (`<p align="center"><sub><a
href="{{{siteUrl}}}/">zUrp Astronomics</a> — a subsidiary of zUrp Industries. …</sub></p>`, ou toute
autre) : remplace-la par ce bloc, une dernière fois.

**La norme du README produit** (décisions de l'humain, 2026-10-10 et 2026-10-20). Elle vaut pour
tous les produits. Le README de [Basilisk]({{{orgUrl}}}/Basilisk) est le premier à la suivre : il
sert de modèle, la norme reste générique.

**Qui écrit quoi.** Le **projet écrit le fond** de son README, dans les deux langues, et de
`9_Assets/` : sa fiche, son manuel (§ 7), ses images. **L'architecte du site tient la forme** :
cette norme, les blocs communs, et une relecture de forme avant la première publication du README et
avant chaque release. Le projet lui envoie ses fichiers ; l'architecte du site renvoie des
corrections de forme, jamais une réécriture du fond. En cas de désaccord, l'humain tranche. Le bloc
d'en-tête et le bloc de pied de page ne sont ni écrits ni modifiés par le projet (ci-dessus).

**Deux langues : le français, puis l'anglais.** Les deux parties portent les mêmes sections, dans le
même ordre. De haut en bas :

1. **La tête commune**, une seule fois : le bloc d'en-tête ; le nom en titre centré, le slogan
   dessous ; une barre de liens (site, documentation si `7_Docs/` existe, releases, organisation) ;
   la bannière de statut quand il y en a une (`wip` : « Work in progress — do not build yet » ;
   `future` : « Design phase »).
2. **La ligne de langue**, sous la tête : elle mène à la partie anglaise par une ancre.
3. **La partie française**, de `## Pourquoi <Nom> ?` à `## Licence`.
4. **La partie anglaise**, de `## Why <Nom>?` à `## License`. Elle commence par ce titre, et c'est
   son ancre que vise la ligne de langue.
5. **Le bloc de pied de page**, une seule fois, qui ferme le fichier : il porte la signature (ci-dessus),
   à la place de toute signature écrite à la main.

Le squelette, sur l'exemple de Basilisk (`…` : ce que le projet écrit) :

```markdown
<!-- {{{begin}}} … -->
… le bloc d'en-tête de repos/<produit>.md, collé une fois …
<!-- {{{end}}} -->

<h1 align="center">Basilisk</h1>

<p align="center"><strong><em>Bend the glass to your will</em></strong></p>

<p align="center">… la barre de liens …</p>

<p align="center"><strong>Français</strong> · <a href="#why-basilisk"><strong>English below</strong></a></p>

---

## Pourquoi Basilisk ?
…
## Licence
…

---

## Why Basilisk?
…
## License
…

---

<!-- {{{footerBegin}}} … -->
… le bloc de pied de page de footer.md, collé une fois …
<!-- {{{footerEnd}}} -->
```

**L'ancre de la ligne de langue** est celle que GitHub donne au titre `## Why <Nom>?` : le texte du
titre en minuscules, chaque espace remplacé par `-`, la ponctuation retirée (`?`, `.`, `&`… ; les
`-` et `_` restent). `## Why Basilisk?` donne `#why-basilisk` ; un nom en deux mots, `## Why Iron
Maiden?`, donne `#why-iron-maiden`.

**Les sections**, dans chaque langue, dans cet ordre :

| partie anglaise | partie française |
|---|---|
| `## Why <Nom>?` | `## Pourquoi <Nom> ?` |
| `## At a glance` | `## En bref` |
| `## Hardware` | `## Matériel` |
| `## Assembly` | `## Assemblage` |
| `## Software` | `## Logiciel` |
| `## Build` | `## Fabrication` |
| `## Documentation` | `## La documentation` |
| `## Status & roadmap` | `## État et feuille de route` |
| `## Credits` | `## Remerciements` |
| `## Repository layout` | `## Contenu du dépôt` |
| `## License` | `## Licence` |

`Why <Nom>?` est le paragraphe qui promet de ridiculiser l'équivalent du commerce, bâti uniquement sur
des faits du dépôt ; `At a glance`, les caractéristiques. **La liste n'est pas fermée** : un projet
ajoute la section dont il a besoin, à sa place (Basilisk a une section `Flash`, entre `Software` et
`Build`). **Une section n'existe que si le dépôt a de quoi la remplir** : un produit qui n'a rien à
assembler n'a pas de section Assembly.

**Assembly** résume l'assemblage : les pièces, les grandes étapes. Elle vient après Hardware et
renvoie au détail : l'information brute reste dans les dossiers du dépôt (`1_Board/`, `2_Hardware/`,
`3_3D-Models/`), le pas-à-pas complet dans l'onglet Assembly du manuel de la page produit (§ 7).

**Le ton**, que relit l'architecte du site : une seule voix, « we » / « nous », comme le manifeste du
site ; aucun texte qui vieillit (date relative, « cette semaine », numéro de version écrit dans la
prose) — un état plutôt qu'une date. `Why <Nom>?` reste bâti uniquement sur des faits du dépôt.

**Les images et la documentation.** Toute image est un chemin relatif vers `9_Assets/`, en WebP à la
taille d'affichage ; l'original reste là où il est produit. Le détail technique vit dans `7_Docs/`,
au projet.

**Les deux fichiers de licence.** `LICENSE` porte la licence **logicielle** (MIT, GPL…) : c'est
celle que GitHub reconnaît et affiche dans l'encadré « About » du dépôt. `LICENSE-HARDWARE` porte la
licence **matérielle** (OCL v1.1, CERN-OHL…), son titre officiel en première ligne. Le site ne
déplace ni ne corrige aucune licence : il affiche ce que le dépôt déclare, à l'endroit où il le
déclare — une licence matérielle posée dans `LICENSE` s'affiche comme la licence logicielle du
produit.

## 3. Carte d'aperçu (Social preview) de chaque dépôt

Chaque dépôt a sa carte, 1280 × 640 px, JPEG de moins de 1 Mo, servie par le site à une URL stable.
Ouvre l'URL, enregistre l'image, puis dans le dépôt : **Settings → General → Social preview → Edit →
Upload an image…** Les cartes sont produites par le build du site : elles sont en ligne une fois le
site déployé.

| Produit | En-tête à coller | Dépôt GitHub | Carte d'aperçu à téléverser |
|---|---|---|---|
{{#products}}
| {{{name}}} | [`repos/{{{slug}}}.md`](repos/{{{slug}}}.md) | [{{{repoPath}}}]({{{repo}}}) | {{{siteUrl}}}/brand/social/{{{slug}}}.jpg |
{{/products}}

## 4. Avatar de l'organisation

L'avatar (un Z rouge sur un fond bleu quadrillé, 480 × 480 px, PNG) est servi par le site à
{{{siteUrl}}}/brand/avatar.png : enregistre l'image, puis téléverse-la dans les **Settings** de l'organisation
({{{orgSettingsUrl}}}), rubrique **Profile picture** (**Edit → Upload a photo…**). Il est produit
par le build du site : en ligne une fois le site déployé.

## 5. Arborescence et nommage des dépôts produit

Chaque dépôt produit suit la même arborescence. Un dossier sans objet est absent ; chaque dossier
présent porte un `README.md` d'une phrase (colonne de droite, adaptée au produit). Git refuse un
fichier de plus de 100 Mo.

| dossier | contenu | phrase du `README.md` du dossier |
|---|---|---|
| `0_Datasheets/` | datasheets des composants | Les datasheets des composants utilisés (PDF du fabricant, nom d'origine). |
| `1_Board/` | fabrication de la carte électronique | Les fichiers de fabrication de la carte, tels que les sort l'outil de CAO. |
| `2_Hardware/` | mécanique hors carte : boîtier, pièces, sources de conception (STEP, F3D), nomenclature mécanique | La mécanique hors carte. |
| `3_3D-Models/` | fichiers prêts à imprimer (3MF, STL) | Les fichiers prêts à imprimer, tirés de `2_Hardware/`. |
| `4_Firmware/` | firmware : sources, build, tests | Le firmware de la carte. |
| `5_App/` | applications PC / téléphone, outils de configuration | Les applications qui parlent au produit. |
| `6_Driver/` | drivers (INDI, ASCOM…) | Les drivers. |
| `7_Docs/` | documentation du projet : protocole, notes de conception | La documentation du projet ; le README racine reste la porte d'entrée. |
| `8_References/` | documents de référence externes (normes, projets amont) | Ce que le projet consulte, pas ce qu'il produit. |
| `9_Assets/` | images des README et de la doc ; vitrine du site (`zurp.yml` + affiche, § 9) ; manuel du produit, publié par le site (`manual/`, § 7) | Les ressources pour l'extérieur, et la vitrine lue par le site. |

### Fichiers de carte (`1_Board/`)

`<Produit>-v<version>_<n>-<Nature>.<ext>`, où `n` dit la nature du fichier :

| n | fichier | exemple |
|---|---|---|
| 0 | fiche de la carte, texte | `Basilisk-v1.0b_0-README.txt` |
| 1 | schéma, PDF et PNG | `…_1-Schematics.pdf`, `…_1-Schematics.png` |
| 2 | vues : 3D (PNG + STEP), dessus, dessous | `…_2-view_3D.png`, `…_2-view_3D.step`, `…_2-view_top.png`, `…_2-view_bot.png` |
| 3 | Gerber RS-274X + perçages Excellon, zippés | `…_3-Gerber.zip` |
| 4 | nomenclature (références LCSC) | `…_4-BoM.xlsx` |
| 5 | placement, coordonnées en mm | `…_5-PnP.xlsx` |

**Variantes d'une nature** : un fichier peut porter un suffixe après sa nature, derrière un
séparateur `_`, `-` ou `.`, pour en distinguer des variantes :
`<Produit>-v<version>_<n>-<Nature><séparateur><suffixe>.<ext>`. Le suffixe est fait de lettres, de
chiffres, de `_` et de `-`, et commence par une lettre ou un chiffre. Par exemple une langue
(`…_0-README.fr.txt`, la fiche en français à côté de `…_0-README.txt`), une face
(`…_2-view_3D_top.png`, `…_2-view_3D-bot.png`), une partie du schéma (`…_1-Schematics_logic.png`,
`…_1-Schematics_power.png`). Le suffixe décline une nature du tableau, il n'en crée pas une : le
numéro, la nature et l'extension restent ceux du tableau (`…_1-Schematix_logic.png`,
`…_4-BoM_v2.pdf` ou `…_6-Notes.txt` ne sont pas des fichiers de carte). Seule exception à
l'extension : le STEP de la vue 3D peut être zippé, `…_2-view_3D.step.zip`, quand il dépasse ce que
git accepte.

**Plusieurs cartes** : un sous-dossier par carte, `1_Board/<Carte>/` (ex. `1_Board/Main-board/`,
`1_Board/SHC/`). Le nom de la carte entre dans le préfixe :
`<Produit>-<Carte>-v<version>_<n>-<Nature>.<ext>`. Une carte unique reste à plat dans `1_Board/`.

Modèle de la fiche `_0-README.txt` :

```
<Produit> - <Carte> v<X.Y>
zUrp Astronomics - lordzurp.dev@gmail.com
Projet : <lien EasyEDA/OSHWLab>   Repo : <lien GitHub>

FICHIERS
  1-Schematics.pdf   schéma
  2-Views            vues dessus / dessous / 3D
  3-Gerber.zip       Gerbers RS-274X + perçages Excellon
  4-BoM.xlsx         nomenclature, références LCSC
  5-PnP.xlsx         placement, coordonnées en mm

PCB
  Couches      : <n>
  Dimensions   : <L> x <l> mm
  Épaisseur    : <mm>
  Cuivre       : <oz>
  Vernis       : <couleur>      Sérigraphie : <couleur>
  Finition     : <HASL ROHS / ENIG>

ASSEMBLAGE
  Face         : <dessus uniquement / deux faces>
  Composants   : <n> lignes BoM, <n> placements
  Non montés   : <n>

POINTS D'ATTENTION
  - <à remplir>
```

### Les fichiers de fabrication dans la release

La page du produit sur le site propose les fichiers de fabrication de ses cartes, pris dans **la
release** du produit (jamais dans `main`) : son bloc **Fabriquer** (ancre `#fab`), dans l'onglet
**Assembly** quand le produit a un manuel (§ 7), dans la page sinon. Chaque fichier y est lié là où
GitHub le sert : le site ne le copie pas.

- **Le zip de fabrication**, le « tout télécharger » d'une carte : les fichiers de la carte (ceux du
  tableau ci-dessus) dans un seul zip, nommé comme eux, `<Produit>-v<version>{{{fabZip}}}` (par
  exemple `Basilisk-v1.0b{{{fabZip}}}`) ; avec plusieurs cartes, un zip par carte,
  `<Produit>-<Carte>-v<version>{{{fabZip}}}`. Ce n'est pas le `_3-Gerber.zip`, qui ne porte que les
  Gerber et les perçages.
- **On l'attache à la release**, avec le logiciel quand le produit en publie un (§ 6) : dans
  `out/` du workflow de release, il part avec les autres fichiers.
- **On peut aussi attacher les fichiers du tableau un par un**, sous leur nom de `1_Board/` : la page
  montre ce qui est attaché, le zip et chaque fichier, carte par carte, sans mélanger les cartes.
  Quels fichiers, un par un ou seulement le zip, c'est le choix du produit.
- **Le nom fait foi.** Le nombre de `_` avant le numéro peut varier (`__3-Gerber.zip` est reconnu
  comme `_3-Gerber.zip`) ; une variante (un suffixe, ci-dessus) est montrée dans sa nature, après le
  fichier sans suffixe, son suffixe affiché ; un fichier qui ne suit aucun nom du tableau, avec ou
  sans suffixe, n'est pas montré, et le build le signale quand il ressemble à un fichier de carte.
- **Une seule release est lue par produit** : la plus récente qui porte un fichier lu, logiciel ou
  fabrication (§ 6, « La release retenue »). Une release porte donc **tout** ce que le produit
  publie : une release qui ne porterait que la fabrication ferait disparaître l'install de la page,
  et une qui ne porterait que le logiciel, les fichiers de fabrication.

### Fichiers mécaniques (`2_Hardware/`, `3_3D-Models/`)

`<Produit>-v<version>_<pièce>.<ext>`, le même préfixe que les fichiers de carte :

- **`<Produit>`** est le nom du produit, comme pour les cartes (`Basilisk`, `Berserker`) : un fichier
  qui ne le porte pas ne dit pas de quel produit il est.
- **`-v<version>`** est obligatoire, avec le même séparateur `-v` que pour les cartes :
  `Basilisk-v1.0_…`, jamais `Basilisk_v1.0_…` ni `Basilisk_…`.
- **`<pièce>`** nomme la pièce, en minuscules, avec des tirets entre les mots : `enclosure`,
  `carter-electronique`, `coldplate-top`.

Les sources de `2_Hardware/` (STEP, F3D) et les fichiers de `3_3D-Models/` en 3MF ou STL s'arrêtent
à `<pièce>` : rien ne suit avant l'extension.

**Les fichiers d'impression, `.bgcode` et `.gcode`**, sont deux formats d'un même fichier, traités de
la même façon ; ils ont leur place dans `3_3D-Models/`, avec les 3MF et STL. Les nouveaux fichiers
sont en `.bgcode` ; les `.gcode` sont d'anciens fichiers. Seul leur préfixe est réglé,
`<Produit>-v<version>_<pièce>` : ce qui suit `<pièce>`, après un `_`, est libre (réglages, matière,
durée…). Cette suite libre ne vaut que pour eux, pas pour un 3MF, un STL, un STEP ou un F3D.

Exemples, des fichiers des dépôts réécrits selon la règle (la version est celle du nom d'origine ; là
où il n'en portait pas, `v1.0` n'est qu'un exemple, à remplacer par celle du produit) :

| dossier | nom d'origine | nom selon la règle |
|---|---|---|
| `2_Hardware/` | `Maelstrom_ColdPlate-Top.step` | `Maelstrom-v1.0_coldplate-top.step` |
| `3_3D-Models/` | `Basilisk_v1.0_enclosure.3mf` | `Basilisk-v1.0_enclosure.3mf` |
| `3_3D-Models/` | `Berserker_v2.1_carter-electronique.3mf` | `Berserker-v2.1_carter-electronique.3mf` |
| `3_3D-Models/` | `SHC_case_top.3mf` (Unicorn) | `Unicorn-v1.0_shc-case-top.3mf` |
| `3_3D-Models/` | — | `Berserker-v2.1_base_0.2mm_PC_MK3S_6h40m.bgcode` |
| `3_3D-Models/` | — | `Berserker-v2.1_base_0.2mm_PC_MK3S_6h40m.gcode` (ancien fichier) |

## 6. Publier un logiciel

Un produit publie le logiciel de sa carte dans une release GitHub, construite par GitHub Actions. Le
site la lit et, sur la page du produit, dans son bloc **Install** (ancre `#install`), propose de
l'installer. Quand le produit a un manuel (§ 7), ce bloc est dans l'onglet **Setup** de sa page ;
sans manuel, il est dans la page, sous la présentation du produit. Une seule façon de faire pour tous les produits, avec l'outil habituel de chaque
famille : ESP Web Tools pour un ESP, un `.hex` pour un STM32, une image `.img.xz` pour un Raspberry
Pi. Ce qui suit est le contrat entre le site et les produits ; le site le vérifie à chaque build.

### Commun à toutes les familles

1. **Un tag semver** (`v1.2.0`), poussé sur le dépôt, lance le workflow de release.
2. **GitHub Actions construit** les fichiers, **crée la release** et les y attache, avec
   `softprops/action-gh-release`.
3. **Les fichiers sont nommés** `<produit>_<version>_<cible>.<ext>`, en minuscules : `<produit>` est
   le slug (le nom du dépôt en minuscules), `<version>` le tag sans le `v`, `<cible>` la puce ou la
   carte. Par exemple : `basilisk_1.2.0_esp32s3.bin`, `maelstrom_1.2.0_stm32f411.hex`,
   `cyclops_1.2.0_rpi4.img.xz`. **Seule exception : le manifeste ESP**, reconnu par son nom exact
   `{{{espManifest}}}`.
4. **Le workflow envoie ensuite le signal `zurp-catalog`** au site, avec `ZURP_SITE_DISPATCH`, le
   secret de l'org qu'utilise déjà le workflow de signal du dépôt (`zurp-site.yml`, § 8). Tant que
   ce signal n'est pas parti, la release n'apparaît pas : le build que lance la publication de la
   release peut partir avant que les fichiers soient attachés.

{{=<% %>=}}
```yaml
on:
  push:
    tags: ['v*.*.*']

permissions:
  contents: write

jobs:
  release:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      # … construire les fichiers de la release dans out/ …
      - name: Release
        uses: softprops/action-gh-release@v2
        with:
          files: out/*
      - name: Signal the site (zurp-catalog)
        env:
          GH_TOKEN: ${{ secrets.ZURP_SITE_DISPATCH }}
        run: gh api repos/<%& siteRepo %>/dispatches -f event_type=zurp-catalog
```
<%={{ }}=%>

**La release retenue.** Le site lit **une seule release** par produit : la plus récente release
publiée (brouillons exclus, prereleases comprises) **qui porte au moins un fichier lu** — un fichier
installable, `{{{espManifest}}}`, un `*.hex` ou un `*.img.xz`, ou un fichier de fabrication (§ 5,
« Les fichiers de fabrication dans la release »). Une release porte donc **tout** ce que le produit
publie, logiciel et fabrication : une release plus récente qui ne porterait que les fichiers de
fabrication serait la release retenue, et l'install disparaîtrait de la page. Une release plus
récente sans aucun fichier lu laisse publiée la précédente : c'est le cas normal pendant qu'une
release se construit. La version installée est le tag de cette release ; elle peut être plus
ancienne que la version affichée du produit.

### ESP : ESP Web Tools

Une **image fusionnée par puce** (`esptool.py merge_bin`, écrite à l'offset 0) et un
**`{{{espManifest}}}`** au format d'[ESP Web Tools](https://github.com/esphome/esp-web-tools). Le
bouton de la page détecte la puce branchée et choisit son build : un seul manifeste couvre toutes
les puces du produit.

```json
{
  "name": "Basilisk",
  "version": "1.2.0",
  "new_install_prompt_erase": true,
  "builds": [
    { "chipFamily": "ESP32-S3", "parts": [ { "path": "basilisk_1.2.0_esp32s3.bin", "offset": 0 } ] },
    { "chipFamily": "ESP32-C3", "parts": [ { "path": "basilisk_1.2.0_esp32c3.bin", "offset": 0 } ] }
  ]
}
```

- `name` et `version` : des textes non vides (la version : le tag sans le `v`).
- `builds` : au moins un. `chipFamily` est une famille que reconnaît ESP Web Tools
  {{{espWebToolsVersion}}}, la version que charge le site : {{{espChipFamilies}}}.
- `serialType`, facultatif : `cdc` (USB natif de la puce) ou `uart` (pont USB-série). Deux builds
  d'une même puce peuvent ne différer que par lui ; le couple (`chipFamily`, `serialType`)
  n'apparaît qu'une fois.
- Chaque part : `path`, le nom d'un fichier attaché à la **même** release (sans `/`, jamais une URL),
  et `offset`, un entier (`0` pour une image fusionnée).
- Les autres champs d'ESP Web Tools (`new_install_prompt_erase`, `funding_url`…) passent tels quels.

Le site copie le manifeste tel quel, avec les fichiers qu'il nomme, sur GitHub Pages : ESP Web Tools
les télécharge depuis le navigateur. Un manifeste invalide, ou un fichier qu'il nomme que la release
ne porte pas : **l'ESP n'est pas publié**, et le site ne revient pas à une release plus ancienne. La
page du produit reste en ligne ; le rapport du catalogue (résumé du job `build` du déploiement du
site, onglet **Actions**) dit pourquoi, champ par champ. Corrige la release, puis renvoie le signal.

### STM32 : un `.hex`

Un `.hex`, qui porte son adresse de chargement. La page du produit le lie là où GitHub le sert, avec
une notice courte : un ST-Link en SWD, STM32CubeProgrammer, ouvrir le `.hex`, **Download**. Ce qui
est propre au produit (où sont ses pastilles SWD…) va dans son README.

### Raspberry Pi : un `.img.xz`

Une image `.img.xz`, que l'utilisateur écrit sur une carte microSD avec Raspberry Pi Imager
(« Use custom ») ou Etcher. La page du produit la lie là où GitHub la sert, avec cette notice.

### Banc web : un `_bench.html`

Un produit peut joindre à sa release un **banc web** : une page HTML autonome (sans dépendance ni
appel réseau) qui pilote la carte par Web Serial et parle le protocole du firmware de **cette**
release. La page du produit l'ouvre, dans son bloc Install, par-dessus la page (bouton
**Banc** en français, **Bench** en anglais) ou dans un nouvel onglet.

- **Son nom** : `<produit>_<version>_bench.html`, en minuscules (par exemple
  `basilisk_1.2.0_bench.html`). Le site le reconnaît au suffixe exact `_bench.html` ; un seul par
  release : avec deux bancs ou plus, aucun n'est publié.
- **La même release que le firmware** : le banc est pris dans la release retenue (ci-dessus), et
  dans aucune autre. Il suit le firmware dont il parle le protocole : une release retenue sans banc
  n'a pas de banc, le site ne reprend pas celui d'une release plus ancienne.
- **Un banc seul ne publie rien** : il ne rend pas une release installable, et il n'est publié qu'à
  côté d'une installation publiée (un ESP valide, un `.hex` ou un `.img.xz`). Une release dont le
  seul fichier installable est un manifeste invalide ne publie pas non plus son banc ; le rapport du
  catalogue le dit, à part des manifestes rejetés.
- **Servi par le site, sur sa propre origine** : le site copie le banc tel quel, octet pour octet, sur
  GitHub Pages, et la page l'ouvre dans un cadre qui a le droit d'accéder au port série. Web Serial est
  refusé dans un cadre d'une autre origine, et les fichiers d'une release GitHub sont d'une autre
  origine : un lien vers la release ne marcherait pas.

### Firmware de l'amont

Un produit qui tourne sous le firmware d'un projet amont (Unicorn, sous le firmware TeenAstro) **ne
publie rien** : le site n'a rien à faire, et sa page n'a pas de bloc Install.

### La phrase du README du produit

Mot pour mot, dans le texte du README (jamais dans le bloc d'en-tête du § 2, collé dans tous les
produits), `<slug>` remplacé par le slug du produit :

- ESP :

  ```markdown
  Install it from your browser on the [product page]({{{siteUrl}}}/<slug>/) (Firefox, Chrome or Edge).
  ```

- STM32 et Raspberry Pi :

  ```markdown
  Install it from your browser on the [product page]({{{siteUrl}}}/<slug>/).
  ```

Le signal à la main, avec `gh` connecté sous un compte qui peut écrire dans le dépôt du site :
`gh api repos/{{{siteRepo}}}/dispatches -f event_type=zurp-catalog` — ou, dans l'onglet **Actions**
du site, « Deploy to GitHub Pages » → **Run workflow**.

## 7. Le manuel d'un produit

La page d'un produit sur le site est son **manuel d'assemblage et d'utilisation**, en onglets ; son
README présente le projet et le contenu du dépôt. Le projet écrit le fond du manuel ; le site en
tient la forme : mêmes onglets, mêmes titres, même style sur toutes les pages. Ce qui s'écarte de
cette norme est signalé au build, jamais corrigé en silence.

### Les fichiers

Les onglets forment un **vocabulaire commun**, tenu par l'agence (l'architecte du site) et le même
pour tous les produits. Le voici, dans l'ordre de la page ; chaque onglet est un fichier facultatif
de `9_Assets/manual/`, au nom fixe :

| onglet | fichier | ce qu'il porte |
|---|---|---|
{{#manualTabs}}
| {{{title}}} | `{{{id}}}.fr.md`, `{{{id}}}.en.md` | {{{holds}}} |
{{/manualTabs}}

- **Tout fichier est livré, seuls ces onglets sont affichés.** Chaque fichier `<nom>.<langue>.md`
  de `9_Assets/manual/` est lu et livré au site, quel que soit son nom ; la page n'en montre que les
  onglets de ce vocabulaire, dans chaque langue où il est écrit. Un fichier d'un autre nom
  (`api.en.md`, `notes.en.md`…) n'est affiché nulle part, et il est **signalé au build** (voir plus
  bas) ; un `.md` qui n'est pas nommé `<nom>.<langue>.md` (`Overview.md`, `setup.md`…) n'est pas
  lu, et il est signalé de même. Les images du manuel, et ce qui est rangé dans un sous-dossier, ne
  sont pas concernés.
- **Les titres des onglets sont ceux du site**, pas ceux du projet : le fichier n'en porte pas.
- **Un onglet sans fichier n'apparaît pas.** Un produit sans aucun fichier de manuel garde sa page
  sans onglets : la présentation de sa fiche (`description` de `zurp.yml`), puis son bloc Install.

### La langue

Chaque onglet s'écrit dans une langue ou plusieurs, un fichier par langue : `<onglet>.fr.md`,
`<onglet>.en.md`… — toute langue écrite comme une étiquette de langue (`fr`, `en`, `pt-BR`). **Écris
le manuel en `.fr.md` et en `.en.md`.** La page porte toutes les langues d'un onglet, et le lecteur
en voit une : celle qu'il a choisie avec le bouton des langues, en haut de chaque page, sinon celle de
son navigateur, sinon l'anglais, la langue par défaut du site — celle qu'on voit sans JavaScript.

- **Un onglet écrit en `.fr.md` et en `.en.md`** montre son français à un lecteur du français, son
  anglais aux autres.
- **Un onglet écrit dans une seule langue** (l'autre fichier absent ou illisible) montre ce fichier à
  tout lecteur, marqué de sa langue : aucune traduction n'est exigée, et rien ne signale qu'elle
  manque.

Il en va de même d'un champ de la fiche écrit par langue (§ 9).

### Le Markdown

- **Un en-tête facultatif** entre deux lignes `---`, en tête du fichier (date, statut…) : il n'est
  jamais affiché.
- **Pas de titre de niveau 1** (`# …`) : le site pose le nom du produit et le titre de l'onglet. Les
  sections commencent à `##`. Un `#` est affiché tel quel, et signalé.
- **Pas de HTML** : une balise écrite dans un manuel s'affiche en texte, elle n'est pas interprétée.
  Tout ce qui se met en forme passe par le Markdown.
- **Les liens** : un lien vers un autre fichier du manuel (`[Setup](setup.en.md)`) mène à son onglet
  sur la page ; un lien relatif vers un autre fichier du dépôt (`[schéma](../../1_Board/…pdf)`, relatif
  au fichier `.md`) mène à ce fichier sur GitHub ; un lien absolu (`https://…`) est inchangé.
  Un lien vers une section marche aussi, avec l'ancre que GitHub donne à son titre : `[…](#calibration)`
  dans le même fichier, `[…](setup.en.md#calibration)` vers un autre onglet.

### Les images

- **Relatives au fichier `.md`** (`![légende](images/vue.png)`, depuis `9_Assets/manual/`), et
  **seulement sous `9_Assets/`** : une image ailleurs dans le dépôt, ou en ligne, n'est pas affichée.
- **PNG, JPEG, WebP ou AVIF.** Le site les décode et les sert lui-même, réencodées en WebP : aucune
  image de plus de 600 Ko dans le site construit. Une source plus lourde passe — une image qui
  dépasserait encore, une fois réencodée, est servie moins fine, puis moins large —, mais elle
  alourdit le dépôt : vise moins de 1 Mo, 1600 px de large au plus (le site ne sert pas plus large).
- **Une image est écartée** dans l'un de ces cas :
  - absente du dépôt : un chemin faux, un fichier qui n'a pas été poussé ;
  - hors de `9_Assets/` : `../../7_Docs/plan.png` ;
  - donnée par une adresse du web : `https://…`, un badge par exemple ;
  - d'un autre format que ceux-là : `.svg`, `.gif` ;
  - illisible : un fichier abîmé, ou qui n'est pas une image de l'un de ces formats.
- **Une image écartée n'est pas affichée**, et un lien qui ne contenait qu'elle disparaît avec elle. La
  page et le reste du manuel sont publiés. Le rapport du build et le contrôle de ton dépôt (§ 8) la
  signalent, en nommant le fichier du manuel et l'image. **En mode strict (§ 9), elle fait échouer le
  build du site**, et rien n'est publié.

### Le bloc Install dans Setup

Quand le produit a quelque chose à installer (§ 6), le bloc **Install** du site (bouton ESP,
téléchargements, banc) est dans l'onglet **Setup**, après le texte du projet, et dans aucun autre.
Un produit qui a un manuel et quelque chose à installer a un onglet Setup même sans `setup.*.md` :
il ne porte alors que le bloc Install. L'ancre `#install` de la page ouvre l'onglet Setup.

De même, quand la release du produit porte des fichiers de fabrication (§ 5), le bloc **Fabriquer**
du site est dans l'onglet **Assembly**, après le texte du projet, et dans aucun autre ; un produit
qui a un manuel et des fichiers de fabrication a un onglet Assembly même sans `assembly.*.md`. L'ancre
`#fab` de la page ouvre l'onglet Assembly.

Chaque onglet a son ancre, stable, son nom de fichier sans la langue : {{#manualTabs}}`{{{siteUrl}}}/<slug>/#{{{id}}}`{{^last}}, {{/last}}{{/manualTabs}}.
Sans ancre, la page s'ouvre sur son premier onglet.

### Demander un onglet

Un manuel qui a besoin d'un onglet absent du vocabulaire ne l'invente pas : son projet le demande,
en disant ce que l'onglet porterait. La règle est celle de tout élément nouveau (§ 9, « Demander un
élément nouveau »). Un onglet admis entre dans le vocabulaire et sert à tous les produits, avec le
même titre sur toutes les pages : le projet écrit son fichier, et le site le publie au build suivant.

Tant que l'onglet n'existe pas, son fichier est livré mais signalé au build, et la page ne
l'affiche pas : le reste du manuel l'est.

### Ce que le site signale

Le rapport du catalogue (résumé du job `build` du déploiement du site, onglet **Actions**) dit, par
produit, quels onglets ont été publiés et dans quelle langue, puis chaque problème de manuel, en
nommant le dépôt et le fichier :

- un fichier hors vocabulaire : un `.md` de `9_Assets/manual/` dont le nom n'est pas celui d'un
  onglet (voir « Demander un onglet »), ou qui n'est pas nommé `<nom>.<langue>.md` ;
- une image écartée (voir « Les images ») ;
- un titre de niveau 1 (`# …`) ;
- un lien vers une section absente (`#calibration` sans titre de ce nom dans le fichier visé), avec
  l'ancre écrite : le lien est publié, mais il ne mène à aucune section ;
- un fichier illisible (pas du texte UTF-8).

Aucun de ces problèmes ne retire le produit du site : le site publie, le rapport signale, et la
correction se fait dans le dépôt du produit. **En mode strict (§ 9)**, ceux qui laissent de côté une
part du manuel font échouer le build : une image écartée, un `.md` qui n'est pas nommé
`<nom>.<langue>.md`, un fichier illisible. Le rapport les range sous « Manual problems », et les
autres, qui n'arrêtent jamais le build, sous « Notices of the organisation ».

## 8. Le workflow de signal, et ce que le build compare

{{#signal}}
Le site relit ses dépôts produit à chacun de ses déploiements ; un dépôt produit lui dit qu'il a
changé en lui envoyant un signal. Ce signal part d'un workflow que le kit écrit dans ce dossier :
[`{{{file}}}`]({{{file}}}) ([`zUrp-Astronomics/.github` → `readme-kit/{{{file}}}`]({{{orgUrl}}}/.github/blob/main/readme-kit/{{{file}}})).

**Copie-le tel quel** dans le dépôt du produit, vers `{{{workflow}}}`, **une seule fois**, et ne le
retouche pas : ni traduction, ni commentaire, ni mise en forme. Il est en anglais : zUrp Astronomics
garde le workflow du moteur du site, sans le remplacer. Le kit le tient à jour ici ; s'il change, le
build le dit (ci-dessous), et tu le recopies, tel quel, une fois de plus.

Il envoie l'évènement `{{{event}}}` au dépôt du site, [{{{siteRepo}}}](https://github.com/{{{siteRepo}}}),
avec le secret de l'organisation `{{{secret}}}` (un jeton qui a le droit d'envoyer un évènement à ce
dépôt), dans trois cas :

- une release du dépôt **publiée, dépubliée ou supprimée** ;
- un push sur `main` qui touche un fichier que le site lit du dépôt, l'un de ces chemins (motifs
  `paths` de GitHub Actions) : {{#watched}}`{{{path}}}`{{^last}}, {{/last}}{{/watched}} ;
- à la main : onglet **Actions** du dépôt du produit, le workflow, **Run workflow**.

Tant qu'un dépôt ne l'a pas copié, chaque build le signale par un avis (ci-dessous) : c'est le
rappel de le copier, pas un défaut du dépôt.
{{/signal}}
{{^signal}}
Le kit n'écrit pas de workflow de signal : le dépôt du site, <{{{siteUrl}}}/>, ne lui est pas connu.
{{/signal}}

**Ce que le build compare.** À chaque build, le site lit, dans chaque dépôt produit publié, son
`README.md`{{#signal}} et son `{{{workflow}}}`{{/signal}}, les compare à ce kit, et cherche la ligne du
contrôle (ci-dessous) dans ses workflows. Il signale :

- un `README.md` absent ;
- un bloc d'en-tête (`repos/<produit>.md`, § 2) absent du `README.md`, ou retouché ;
- un bloc de pied de page (`footer.md`, § 2) absent du `README.md`, ou retouché ;
{{#signal}}
- un `{{{workflow}}}` absent, ou différent de [`{{{file}}}`]({{{file}}}) ;
{{/signal}}
- la ligne du contrôle absente : aucun fichier `.yml` ou `.yaml` de {{#check.folders}}`{{{path}}}/`{{^last}} ou de {{/last}}{{/check.folders}} ne la porte.

**C'est un avis, jamais un échec** : le produit est publié quand même, et le build ne s'arrête pas,
même en mode strict. Les avis sont dans le résumé du job `build` du déploiement du site (onglet
**Actions**, « Members against the README kit »), chacun nommant le dépôt et le fichier, le bloc ou la ligne.

**La comparaison est faite à l'identique** : un écart est un écart, même dans un commentaire, même
dans une fin de ligne. Un bloc est « retouché » quand le `README.md` en porte la première ou la
dernière ligne, mais pas le bloc entier ; « absent » sinon. C'est aussi ce que dit l'avis quand la
fiche nomme une autre image et que l'ancien bloc est encore en place (§ 2, « Quand le recoller »).
Pour effacer l'avis, remets le bloc, ou recopie le workflow, tel quel — sauf quand le fichier de
l'image que montre le bloc manque ou est illisible : celle de `readmeImage:` (§ 2, « Si cette image
manque ») ou, dans une fiche sans `readmeImage:`, l'affiche de `poster:`. Ne recolle rien alors :
répare le fichier, au chemin que porte le bloc, et l'avis disparaît au build suivant. Pour la ligne du
contrôle, installe le contrôle, ou remets sa ligne telle quelle, comme suit.

### Le contrôle, dans la CI de ton dépôt

Le contrôle dit, dans la CI de ton dépôt, ce que le build du site fera de lui, sans attendre ce build.
À chaque run, il lit ta fiche, les images que nomment `poster:` et `readmeImage:`, ton manuel et tes
natures avec le code du site, puis compare ton dépôt à ce kit, comme ci-dessus. **Il ne lit pas
l'image d'`icon:`** (§ 1) : absente, illisible ou mal nommée, seul le rapport du build du site le dit.

- **Il échoue** quand le build retirerait le produit du site (§ 9, « Ce qui retire un produit du
  site »), en nommant le fichier et le champ.
- **Il passe** quand il ne trouve que d'autres écarts : chacun est un avertissement dans son journal.

**Installe-le une seule fois**, de l'une de ces deux façons. Les deux fichiers sont en anglais, comme
le workflow de signal.

- **Le cas simple** : copie [`{{{check.workflow.file}}}`]({{{check.workflow.file}}}) vers `{{{check.workflow.workflow}}}` dans le dépôt du
  produit. C'est un workflow entier, lancé à chaque push et à chaque pull request ; il ne demande
  aucun secret.
- **Ton projet a déjà une CI** : pose l'étape de [`{{{check.file}}}`]({{{check.file}}}) dans un de ses workflows, sous les
  `steps:` d'un job qui a déjà récupéré le dépôt (`actions/checkout`) et qui a `node`
  {{{check.workflow.nodeVersion}}} ou plus récent.

**Sa ligne ne se retouche pas.** Le workflow et l'étape portent la même, celle qui commence par
`node --input-type=module`, et elle est la même pour tous les produits. Le build la cherche telle
quelle dans les fichiers `.yml` et `.yaml` posés directement dans {{#check.folders}}`{{{path}}}/`{{^last}} ou {{/last}}{{/check.folders}}, pas dans
leurs sous-dossiers : changée d'un caractère, elle n'est plus trouvée. Du reste du workflow, rien
n'est comparé.
{{#signal}}

Un push qui n'ajoute que `{{{check.workflow.workflow}}}` n'envoie pas le signal : l'avis disparaît au
déploiement suivant du site, au plus tard celui de la nuit.
{{/signal}}

**Rien d'autre à tenir à jour** : à chaque run, la ligne récupère le contrôle et la configuration du
site à <{{{check.source}}}>. Un changement des règles arrive dans ta CI en 5 minutes au plus. Quand elle ne
peut pas les récupérer, elle avertit qu'aucun contrôle n'a eu lieu (`NO CHECK RAN`), et l'étape passe.

## 9. La fiche d'un produit : la norme, et ce qui arrive hors norme

La fiche d'un produit, `{{{members.sheet}}}` de son dépôt, est ce que le site
lit de lui à chaque build : son nom, sa section, son statut, ses textes, son affiche, ses natures.
Ce qui suit est la norme du site, tirée de sa configuration à chaque déploiement. Le site surveille
les inattentions, pas les choix : une valeur hors de la norme est permise, elle est publiée et
signalée. Cette section dit ce qui arrive alors, comment demander un élément que la norme n'a pas,
et ce qui, seul, retire un produit du site.

### Les champs

Dans l'ordre d'une fiche :

{{#sheetFields}}
- **`{{{name}}}`** — {{#base}}{{#required}}**obligatoire**{{/required}}{{/base}}{{^base}}{{#required}}**attendu**{{/required}}{{/base}}{{^required}}facultatif{{/required}} ; `{{{type}}}`{{#items}} de `{{{type}}}`{{#items}} de `{{{type}}}`{{/items}}{{/items}}{{#values}}, l'un de {{#ids}}`{{{id}}}`{{^last}}, {{/last}}{{/ids}}{{/values}}{{#pattern}}, qui suit l'expression régulière `{{{pattern}}}`{{/pattern}}{{#poster}}, le chemin d'une image de `{{{members.assets}}}/` (sans `/` en tête, sans `..`), au format {{#posterFormats}}`.{{{ext}}}`{{^last}}, {{/last}}{{/posterFormats}}{{/poster}}{{#means}} (« {{{means}}} »){{/means}}.
{{/sheetFields}}

- **Obligatoire** : sans lui, il n'y a rien à publier ; absent, vide ou d'un autre type, il retire le
  produit du site (ci-dessous, « Ce qui retire un produit »).
- **Attendu** : la norme du site. Absent (ou écrit vide), le produit est publié sans lui, et le
  rapport le signale.
- **Facultatif** : absent, le produit est publié sans lui, et le rapport n'en dit rien, sauf dans
  trois cas : l'affiche, `poster` (« Pas d'affiche déclarée », ci-dessous) ; le libellé `custom`,
  quand `kinds:` porte la nature `custom` ; un champ qu'exige une nature que la fiche déclare (« Les
  natures d'un projet », ci-dessous). Dans ces trois cas, c'est un avis, jamais un échec, même en
  mode strict.

Un `text` est un texte non vide ; un `number`, un nombre ; un `list`, une liste non vide d'éléments
de son type ; une valeur `opaque`, toute valeur YAML, lue telle qu'écrite. Ce que le site déduit du
dépôt ne s'écrit pas dans la fiche : le slug (le nom du dépôt en minuscules), le lien vers le dépôt,
la dernière release, la licence, le manuel (§ 7).

### Un champ dans plusieurs langues

Un champ propre au site, sauf `icon`, s'écrit une fois, ou **par langue** : sous le champ, une ligne
par langue, son étiquette (`fr`, `en`, `pt-BR`, comme les fichiers du manuel) puis sa valeur, du type
du champ. **C'est la forme à employer** pour un texte du produit, en français et en anglais :

```yaml
tagline:
  fr: La phrase en français.
  en: The sentence in English.
description:
  fr:
    - Le premier paragraphe.
  en:
    - The first paragraph.
    - The second one.
```

La page du produit et sa tuile sur l'accueil portent toutes les langues, et le lecteur en voit une,
comme pour le manuel (§ 7) : celle qu'il a choisie avec le bouton des langues, sinon celle de son
navigateur, sinon l'anglais ; un champ qui n'a pas cette langue montre une langue qu'il a. Le README
de l'organisation montre l'anglais d'une accroche, ou la première langue écrite s'il manque. Un champ écrit
une fois, sans langue, est montré tel quel à tout lecteur : le site ne devine jamais sa langue. Un champ
dans une seule langue n'est pas une faute : rien ne signale qu'une traduction manque. Une langue mal
écrite, ou une valeur d'un autre type, retire le champ, signalé comme tout champ mal formé. Les champs
du moteur ({{#sheetFields}}{{#base}}`{{{name}}}` {{/base}}{{/sheetFields}}) et `icon` s'écrivent une fois.

### Les sections et les statuts

`section:` est l'une des sections du catalogue, dans leur ordre :

{{#sections}}
- `{{{id}}}`{{#titled}} — {{{title}}}{{/titled}}
{{/sections}}

`status:` est l'un de {{#statuses}}`{{{id}}}`{{^last}}, {{/last}}{{/statuses}}. Le statut s'écrit à la
main : il n'est jamais déduit des releases.{{#releasedStatus}} `{{{releasedStatus}}}` est le statut
publié : celui auquel une exigence de nature non remplie est l'avis le plus grave (ci-dessous, « Les
natures d'un projet »).{{/releasedStatus}}

Une section ou un statut absent de ces listes se demande : « Demander un élément nouveau »,
ci-dessous.

### Ce que le site fait d'une fiche hors norme

Le produit est publié, la valeur telle qu'écrite ou sans le champ, et rien n'est corrigé en
silence, à une exception près : une section ou un statut qui ne diffère d'une valeur de la liste que
par la casse (`Released` pour `released`) est ramené à la forme de la liste, sans avis. Le reste :

- **Une section hors de la liste** (une faute de frappe, ou une section que le projet veut) : le
  produit est publié avec sa section telle qu'écrite, jamais remplacée. La page d'accueil lui donne
  une étagère à elle, après celles de la liste, titrée par la valeur écrite.
- **Un statut hors de la liste** : le produit est publié avec son statut tel qu'écrit. Le badge de
  statut de sa page porte la valeur écrite ; le badge de statut de son README (§ 2) aussi, en gris.
- **Un champ attendu absent**, ou écrit vide : le produit est publié sans ce champ.
- **Un champ mal formé** — d'un autre type, un texte vide ou qui ne suit pas son expression
  régulière, une liste vide, une adresse qui n'est pas `https://`, une affiche ou une image de
  `readmeImage` hors de `{{{members.assets}}}/` ou d'un format non admis —, attendu ou facultatif : il
  est retiré, et le produit est publié sans lui. Un champ obligatoire mal formé, lui, retire le produit (ci-dessous).
- **Un champ que la fiche n'a pas à porter** — inconnu (une faute de frappe, le champ d'une autre
  organisation) ou que le site déduit (le slug, la release…) — : il est ignoré, le produit est
  publié.
- **Pas d'affiche déclarée** — la fiche n'a pas de `poster:` — : c'est permis. Le produit est publié
  sans affiche, et le rapport le dit par un avis qui ne fait jamais échouer le build, même en mode
  strict. Sa page montre son nom en titre, sa tuile de la page d'accueil n'a pas d'image, et sa carte
  d'aperçu (§ 3) est dessinée sans elle. L'en-tête de son README n'a pas d'image non plus, sauf si la
  fiche en nomme une par `readmeImage` (§ 2).
- **Une affiche déclarée qui manque** — un fichier absent, ou des octets qui ne sont pas une image — :
  le produit est publié sans affiche, de la même façon, mais c'est une faute : elle fait échouer le
  mode strict.
- **L'image de `readmeImage` manque** — un fichier absent, ou des octets qui ne sont pas une image — :
  le produit est publié, et l'en-tête de son README montre l'affiche (§ 2). Rien ne change sur le
  site, qui ne montre jamais cette image. Ne pas déclarer `readmeImage` n'est pas un écart.
- **L'image d'`icon` ne peut pas être montrée** — un fichier absent, des octets qui ne sont pas une
  image, un chemin ou un format refusé, un champ écrit par langue — : le produit est publié, et sa
  ligne du README de l'organisation montre l'affiche (§ 1). C'est un avis, qui ne fait jamais échouer
  le build, même en mode strict. Ne pas déclarer `icon` n'est pas un écart.

Un champ absent ou retiré n'est affiché nulle part : la page du produit, sa tuile et sa carte
d'aperçu n'ont rien à sa place. Deux exceptions, des replis du site : sans `accent`, la page et la
tuile prennent la couleur du site ; une affiche sans `posterAlt` prend le nom du produit pour texte
alternatif, sur sa page comme sur sa tuile.

**Chacun de ces écarts est un avis du rapport du catalogue** (résumé du job `build` du déploiement
du site, onglet **Actions**), qui nomme le dépôt, la fiche et le champ, la valeur écrite et celles
de la liste pour une section ou un statut : « Sections or statuses out of the vocabulary », « Fields
of a sheet expected and missing », « Fields of a sheet left out, ill-formed », « Fields of a sheet
ignored, unknown or deduced », « Posters declared and left out, absent or undecodable », « Products
that declare no poster, optional », « Images of a README header left out », et « Notices of the
organisation » pour l'image d'`icon`.
**Un avis n'arrête jamais le build** hors du mode strict. Le mode strict est la clé `strict` de la
configuration du site, publiée telle quelle à <{{{check.source}}}{{{check.config}}}> : quand elle vaut `true`, chacun de ces écarts,
sauf un champ ignoré et une affiche non déclarée, fait échouer le build, et rien n'est publié ;
l'image d'`icon` qui ne peut pas être montrée non plus ne l'arrête pas.

Une faute de frappe se corrige dans la fiche. Une section, un statut ou un champ que le projet veut
voir dans la norme se demande, selon la règle qui suit.

### Demander un élément nouveau

La norme est commune à tous les produits. Un projet qui a besoin d'un élément qu'elle n'a pas — un
onglet du manuel (§ 7), une section du catalogue, un champ de la fiche — le demande à l'architecte du
site, en disant à quoi il servirait. La règle est la même pour tous : l'élément est admis si quatre
conditions tiennent.

1. **Il n'existe pas déjà sous un autre nom.** Sinon, la réponse est celui à employer.
2. **Son nom est général** : il peut servir à d'autres produits que celui qui le demande.
3. **Il a ses titres en anglais et en français.**
4. **Sa place est fixée une fois**, la même partout.

L'architecte ajoute l'élément admis à la configuration du site, pour tous les produits.

**L'humain tranche le fond et les contestations.** Le fond, c'est un nouveau statut, ou le rangement
d'un produit dans une section ; une contestation, c'est un projet qui n'accepte pas la réponse reçue.
Là aussi, la demande se fait à l'architecte du site, qui la porte à l'humain.

D'ici là, rien ne change pour un élément hors de la norme : il est publié ou signalé comme le disent
« Demander un onglet » (§ 7) pour un onglet, et « Ce que le site fait d'une fiche hors norme »
(ci-dessus) pour une section, un statut ou un champ.

### Ce qui retire un produit du site

Un produit n'est pas publié dans ces cas, et seulement dans ceux-là :

- sa fiche n'est pas du YAML lisible ;
- sa fiche n'est pas une table de champs (une liste, un texte seul…) ;
- un champ **obligatoire** de la liste ci-dessus est absent, vide, ou n'est pas un texte ;
- le nom du dépôt ne peut pas être une adresse du site : son slug, le nom en minuscules, n'est pas
  fait de lettres minuscules, de chiffres, de `-` et de `_` (commençant par une lettre ou un
  chiffre), ou c'est un nom que la configuration du site réserve à ses propres pages.

Le rapport le dit dans « Products skipped (not published) », chaque problème nommant le dépôt et le
champ ; hors du mode strict, le build publie les autres produits. Rien d'autre ne retire un
produit : ni une valeur hors de la liste, ni un champ attendu absent, ni l'affiche, ni l'image de
`readmeImage` ou d'`icon`, ni les natures. Corrige la fiche : le produit revient au build suivant.

### Les natures d'un projet

`kinds:` dit ce qu'est le projet : ses natures, chacune l'une de celles-ci — une liste vide, ou pas
de `kinds:`, n'en déclare aucune : le contrôle de ton dépôt (§ 8) le fait remarquer, le rapport n'en
dit rien. Ce que chacune demande est ce que la configuration du site en déclare :

{{#natures}}
- `{{{id}}}` : {{#custom}}seulement son libellé, `{{{field}}}:` dans la fiche, ce qu'est le projet, écrit quand `kinds:` porte `{{{id}}}`, et seulement alors{{/custom}}{{^custom}}{{^requires}}aucune exigence{{/requires}}{{#requires}}{{#manual}}un fichier du manuel, `{{{manualFile}}}`, lisible et non vide (une langue suffit, § 7){{/manual}}{{#field}}le champ `{{{field}}}` dans la fiche, bien formé{{/field}}{{#repoFile}}le fichier `{{{repoFile}}}` à la racine du dépôt{{/repoFile}}{{#anyOf}}l'un de : {{#requires}}{{#manual}}un fichier du manuel, `{{{manualFile}}}`, lisible et non vide (une langue suffit, § 7){{/manual}}{{#field}}le champ `{{{field}}}` dans la fiche, bien formé{{/field}}{{#repoFile}}le fichier `{{{repoFile}}}` à la racine du dépôt{{/repoFile}}{{#anyOf}}{{{said}}}{{/anyOf}}{{^last}} ; ou {{/last}}{{/requires}}{{/anyOf}}{{^last}} ; et {{/last}}{{/requires}}{{/custom}}.
{{/natures}}

**Une exigence non remplie est un avis, jamais un échec**, même en mode strict : le produit est
publié avec ses natures telles qu'écrites.{{#releasedStatus}} Au statut `{{{releasedStatus}}}`, le
statut publié, c'est l'avis le plus grave, que le rapport liste à part (« Requirements of natures not
met — the project is at the status published ») ; à tout autre statut, un avis ordinaire
(« Requirements of natures not met »).{{/releasedStatus}} Une faute de déclaration — une nature
qui n'est pas de cette liste, une nature écrite deux fois{{#natures}}{{#custom}}, `{{{id}}}` sans
son libellé (`{{{field}}}:`) ou ce libellé sans `{{{id}}}`{{/custom}}{{/natures}} — est un avis de
même (« Natures declared wrong »), et le produit est publié.
