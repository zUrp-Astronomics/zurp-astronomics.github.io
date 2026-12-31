# Simulateur du catalogue

**Date** : 2026-10-06
**Dernière révision** : 2027-01-01
**Statut** : actif — source `ZURP_CATALOG=simulator` du build (tests, CI Gitea)
**Référencé par** : `zurp-o-matic/catalog/source.mjs`, `zurp-o-matic/catalog/loader.mjs`, `CLAUDE.md` (`## Test`)

Des dépôts produit imités, pour construire le site sans réseau ni jeton GitHub. Ils sont lus par le
même code que les dépôts de l'organisation (`zurp-o-matic/catalog/source.mjs`) : seul le « backend » change.

```
repos/<nom>/…            l'arbre du dépôt <nom> : 9_Assets/zurp.yml et son affiche, 9_Assets/manual/, LICENSE-HARDWARE
releases/<nom>.json      ses releases, comme l'API GitHub les liste, SANS `assets` ; absent = aucune release
releases/<nom>/<tag>/…   les fichiers attachés à sa release <tag> ; absent = aucun
licenses/<nom>.json      sa licence, comme l'API GitHub la donne dans la liste des dépôts ; absent = aucune
```

**Berserker n'a pas d'affiche** : sa fiche ne déclare pas de `poster:`, ce qui est permis. Le build le
publie sans affiche (un avis `poster-undeclared` au rapport, qui ne fait jamais échouer le mode strict,
et un avertissement du contrôle d'un membre), et le site le rend sans image : c'est le produit sans
affiche du simulateur.

**Chimera, Golem et Hydra sortent de la baseline de l'organisation** (le principe de l'humain du
2026-12-03 : le moteur bloque le danger, signale l'inattention, respecte l'intention) : chacun est
publié tel qu'écrit, avec un avis au rapport et un avertissement du contrôle d'un membre, et le site
le rend.

- **Chimera** écrit une section hors du vocabulaire (`observatories`) : un avis
  `sheet-off-vocabulary` ; l'accueil lui donne une étagère après les sections connues, titrée par
  son identifiant.
- **Golem** écrit un statut hors du vocabulaire (`retired`) : un avis `sheet-off-vocabulary` ; sa
  page et son badge de statut montrent son identifiant.
- **Hydra** n'écrit que `name`, `section`, `status` et son affiche, aucun champ de l'organisation :
  un avis `sheet-field-missing` par champ attendu (ceux qui ne sont pas `optional`) ; sa page les
  rend absents. Son affiche n'a pas de `posterAlt` : le site lui donne le nom du produit pour texte
  alternatif, sur sa tuile et sur sa page.

Chimera et Golem n'ont pas d'affiche, comme Berserker.

**Aucune fiche d'ici n'écrit `icon`**, l'image d'un projet dans le README de l'organisation : chaque
ligne y montre l'affiche. `test/project-icon.test.mjs` construit son propre simulateur pour ce champ,
l'affiche nommée dans `icon` comprise.

**Les langues d'une fiche** (le mécanisme de langue du moteur, `zurp-o-matic/lang/page.mjs`, par
`src/lib/languages.mjs`) : chaque page porte chaque texte dans toutes ses langues, et le lecteur en
voit une — celle du bouton, sinon celle de son navigateur, sinon l'anglais, la langue par défaut du
site (celle d'une page sans JavaScript). Le simulateur en exerce les deux formes :

- **Wraith écrit par langue** (`tagline`, `description` et `posterAlt`, sous le champ une ligne par
  langue, `fr:` et `en:`) : la page porte les deux, sa présentation (« La bête ») un paragraphe en
  français et deux en anglais, le texte alternatif de son affiche écrit `en` puis `fr` ; le README
  de l'organisation écrit les deux langues de son accroche.
- **Basilisk et Unicorn écrivent aussi par langue** : Basilisk `tagline`, `description` et
  `posterAlt` (sa `category` écrite une fois), Unicorn `tagline`, `category` et `description` (son
  `posterAlt` écrit une fois).
- **Les autres écrivent chaque champ une fois, sans langue** : la page le montre tel quel, dans les
  deux langues.

**Les fichiers attachés à une release** sont ceux de son dossier `releases/<nom>/<tag>/` : le
simulateur les liste comme GitHub (`assets` de chaque release : `{ id, name, size,
browser_download_url }`, la taille lue sur le disque, l'adresse construite comme GitHub la donne :
`https://github.com/<org>/<dépôt>/releases/download/<tag>/<nom>`) et les sert tels quels. Un
`assets` écrit dans `releases/<nom>.json` est refusé : le dossier est la seule vérité. C'est là
qu'un produit attache ce qu'il publie (norme : § 6 de `content/readme-kit/guide.md`).

- **Basilisk** (ESP) : sa release `v0.1.0` porte un `manifest.json` d'ESP Web Tools valide pour deux
  familles de puces (`ESP32-S3`, `ESP32-C3`, une image fusionnée chacune) et un banc web,
  `basilisk_0.1.0_bench.html` ; sa release `v0.2.0`, plus récente, n'a qu'une image et pas de
  manifeste (ses fichiers « en cours d'attache »), plus un banc au contenu différent,
  `basilisk_0.2.0_bench.html`. Le build publie donc l'ESP et le banc de `v0.1.0` — un banc ne rend
  pas une release installable, celui de `v0.2.0` n'est ni téléchargé ni publié —, et la version du
  produit reste `v0.2.0`.
- **Maelstrom** (STM32) : sa release `v0.1.0` porte un `.hex`.
- **Cyclops** (Raspberry Pi) : sa release `v0.1.0` porte un `.img.xz`.
- **Unicorn** (matériel seul : son firmware est celui de TeenAstro, il n'en publie aucun) : sa
  release `v1.2.0` porte les fichiers de fabrication de sa carte unique, nommés comme le dit le § 5
  du guide (`Unicorn-v1.2_0-README.txt` … `Unicorn-v1.2_5-PnP.xlsx`, dont un Gerber à deux `_`,
  `Unicorn-v1.2__3-Gerber.zip`), des variantes à suffixe de plusieurs natures
  (`Unicorn-v1.2_0-README.fr.txt`, `…_1-Schematics_logic.png`, `…_1-Schematics_power.png`,
  `…_2-view_3D_top.png`, `…_2-view_3D-bot.png`) et le STEP zippé `Unicorn-v1.2_2-view_3D.step.zip`,
  à côté de leurs noms exacts, son zip `Unicorn-v1.2_fab.zip` et un fichier qui ne suit aucun nom
  du § 5, `Unicorn_4-BoM.xlsx` (sans version) : le build lie les premiers dans le bloc `#fab` de sa
  page, sans bloc `#install`, et signale le dernier (`org-notice`), sans le montrer.
- **Kraken** (plusieurs cartes) : sa release `v1.0.0` porte les fichiers de deux cartes,
  `Kraken-Main-board-v1.0_…` et `Kraken-SHC-v1.0_…` (dont `Kraken-SHC-v1.0__3-Gerber.zip`, à deux
  `_`), et un zip par carte : sa page en fait deux groupes, chacun son « tout télécharger ».

**Les manuels** (norme : § 7 de `content/readme-kit/guide.md`) sont des manuels de
démonstration, pas ceux des produits :

- **Basilisk** (`repos/basilisk/9_Assets/manual/`) exerce toute la norme : `overview.en.md` (un
  en-tête `---`, une image de plus de 600 Ko, `images/basilisk-on-the-bench.png`, que le site sert
  réencodée sous le plafond ; un lien vers un autre onglet, un vers un fichier du dépôt, un lien
  absolu, du HTML brut affiché en texte) et `overview.fr.md` (la même image, une seule variante) :
  l'onglet Overview porte les deux textes, le français pour un lecteur du français, l'anglais pour
  les autres (et sans JavaScript) ; pas d'`assembly` (onglet absent) ; `setup.fr.md` seul (affiché à
  tout lecteur, marqué `lang="fr"`, avec le bloc Install) ; `usage.en.md`, qui porte un titre de niveau 1, une image manquante et une image
  hors de `9_Assets/` : trois avertissements du rapport du catalogue.
  Les fichiers hors du vocabulaire des onglets (`content/site.yml`, `product.manual.tabs`) :
  `api.en.md` (un onglet qui n'existe pas) et `notes.en.md`, livrés par le moteur, affichés nulle
  part et signalés par l'interprétation du site (`org-notice`) ; `Overview.md` (un nom d'onglet,
  mais avec une majuscule et sans langue), qui n'est pas nommé `<nom>.<langue>.md` : signalé par le
  moteur (`manual-left-out`), jamais lu — un avertissement chacun, et aucun n'est publié ;
  `wiring-diagram.png`, une image à la racine de `manual/` qu'aucun fichier ne montre, et
  `drafts/assembly.en.md`, dans un sous-dossier : ni signalés, ni publiés. Chacun de ces `.md` porte
  le marqueur `ZURP-NOT-PUBLISHED`, qu'aucun onglet de la page ne doit contenir
  (`test/manual.test.mjs`, test 7).
- **Cyclops** (`repos/cyclops/9_Assets/manual/`) a un manuel sans `setup.*.md` et une installation
  (son `.img.xz`) : sa page a un onglet Setup qui ne porte que le bloc Install.
- **Kraken** (`repos/kraken/9_Assets/manual/`) a un manuel sans `assembly.*.md` et des fichiers de
  fabrication : sa page a un onglet Assembly qui ne porte que le bloc `#fab`. Son `overview` est
  écrit en `.en.md` et en `.fr.md` : sa page porte les deux, comme celle de Basilisk.
- Les autres produits n'ont pas de manuel : leur page est sans onglets (Maelstrom, par exemple, garde
  son bloc Install sous « About », Unicorn son bloc `#fab`).

Ces fichiers sont de petits fichiers texte factices : **ce ne sont ni des firmwares, ni des
images, ni des bancs, ni des fichiers de fabrication** (les deux pages de banc ne pilotent rien).

Les noms de dossier sont en minuscules : ils font l'URL du dépôt, donc le lien « Source ».

**Il n'est jamais publié** : il se construit partout, GitHub Actions compris, mais la porte de
publication du moteur (`zurp-o-matic/publish-gate.mjs`, que `.github/workflows/deploy.yml` passe
avant tout envoi) refuse un snapshot dont la source est `simulator`.
