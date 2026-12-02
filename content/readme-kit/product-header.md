---
Date: 2026-10-06
Dernière révision: 2026-12-02
Statut: actif — gabarit de l'en-tête de README de chaque produit (zUrp-Astronomics/.github → readme-kit/repos/<slug>.md), collé une fois en tête du README du dépôt et jamais recollé
Référencé par: zurp-o-matic/readme-kit.mjs
Marqueurs: header.begin, header.end, header.notice, header.posterAlt, header.statusAlt, header.softwareAlt, header.hardwareAlt (kit.yml) ; siteUrl (le site, sans `/` final), slug (celui du produit), posterPath (l'affiche dans le dépôt du produit, le fichier que nomme le champ `poster:` de sa fiche, chemin relatif : un clone hors ligne l'affiche ; nul pour un produit publié sans affiche, et le bloc n'en montre alors aucune) ; {{#urlencode}}…{{/urlencode}} encode une adresse pour la passer dans une autre (le JSON de statut au badge shields.io « endpoint »). Les adresses du site s'écrivent ici : la page du produit, le JSON de statut, les badges de licence (SVG dessinés par le site, vides quand le dépôt ne déclare pas la licence)
Note: aucun texte de la fiche ici (nom, slogan, accroche, « based on », alt de l'affiche) — le bloc n'est jamais recollé, un tel texte se périmerait. Le texte du README s'écrit à la main, sous le bloc. Dans l'ordre : l'affiche, le badge de statut, le badge logiciel, le badge matériel.
---

<!-- {{{header.begin}}} — {{{header.notice}}} -->
<div align="center">

{{#posterPath}}
<a href="{{{siteUrl}}}/{{{slug}}}/"><img src="{{posterPath}}" alt="{{header.posterAlt}}" width="420"></a>
{{/posterPath}}

![{{{header.statusAlt}}}](https://img.shields.io/endpoint?url={{#urlencode}}{{{siteUrl}}}/brand/status/{{{slug}}}.json{{/urlencode}})
![{{{header.softwareAlt}}}]({{{siteUrl}}}/brand/badges/{{{slug}}}/software.svg)
![{{{header.hardwareAlt}}}]({{{siteUrl}}}/brand/badges/{{{slug}}}/hardware.svg)

</div>

<!-- {{{header.end}}} -->
