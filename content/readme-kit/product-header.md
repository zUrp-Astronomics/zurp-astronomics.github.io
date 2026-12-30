---
Date: 2026-10-06
Dernière révision: 2026-12-30
Statut: actif — gabarit de l'en-tête de README de chaque produit (zUrp-Astronomics/.github → readme-kit/repos/<slug>.md), collé une fois en tête du README du dépôt, et recollé seulement quand la fiche nomme une autre image pour lui (guide.md, § 2)
Référencé par: zurp-o-matic/readme-kit.mjs
Marqueurs: header.begin, header.end, header.notice, header.readmeImageAlt, header.posterAlt, header.statusAlt, header.softwareAlt, header.hardwareAlt (kit.yml) ; siteUrl (le site, sans `/` final), slug (celui du produit), readmeImagePath (l'image que la fiche nomme pour son README, champ `readmeImage:`, son chemin dans le dépôt du produit ; nul quand la fiche n'en nomme pas, ou que l'image est écartée : absente, illisible, mal nommée), posterPath (l'affiche dans le dépôt du produit, le fichier que nomme le champ `poster:` de sa fiche, chemin relatif : un clone hors ligne l'affiche ; nul pour un produit publié sans affiche) — le bloc montre readmeImagePath, sinon posterPath, sinon aucune image ; {{#urlencode}}…{{/urlencode}} encode une adresse pour la passer dans une autre (le JSON de statut au badge shields.io « endpoint »). Les adresses du site s'écrivent ici : la page du produit, le JSON de statut, les badges de licence (SVG dessinés par le site, vides quand le dépôt ne déclare pas la licence)
Note: aucun texte de la fiche ici (nom, slogan, accroche, « based on », alt de l'affiche) — le bloc n'est pas recollé quand un texte change, il se périmerait. Sans `readmeImage:`, le bloc est à l'octet près celui déjà collé dans les README des projets : ne change ni sa ligne d'affiche, ni son commentaire d'ouverture. Le texte du README s'écrit à la main, sous le bloc. Dans l'ordre : l'image (celle de `readmeImage:`, une photo ou une capture, en 800 px de large ; sinon l'affiche, en 420), qui mène à la page du produit, le badge de statut, le badge logiciel, le badge matériel.
---

<!-- {{{header.begin}}} — {{{header.notice}}} -->
<div align="center">

{{#readmeImagePath}}
<a href="{{{siteUrl}}}/{{{slug}}}/"><img src="{{readmeImagePath}}" alt="{{header.readmeImageAlt}}" width="800"></a>
{{/readmeImagePath}}
{{^readmeImagePath}}
{{#posterPath}}
<a href="{{{siteUrl}}}/{{{slug}}}/"><img src="{{posterPath}}" alt="{{header.posterAlt}}" width="420"></a>
{{/posterPath}}
{{/readmeImagePath}}

![{{{header.statusAlt}}}](https://img.shields.io/endpoint?url={{#urlencode}}{{{siteUrl}}}/brand/status/{{{slug}}}.json{{/urlencode}})
![{{{header.softwareAlt}}}]({{{siteUrl}}}/brand/badges/{{{slug}}}/software.svg)
![{{{header.hardwareAlt}}}]({{{siteUrl}}}/brand/badges/{{{slug}}}/hardware.svg)

</div>

<!-- {{{header.end}}} -->
