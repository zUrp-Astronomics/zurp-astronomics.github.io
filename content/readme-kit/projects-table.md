---
Date: 2026-10-06
Dernière révision: 2027-01-01
Statut: actif — le tableau d'une liste de projets du README de l'organisation (une ligne par produit)
Référencé par: content/readme-kit/org-readme.md ({{> projects}}), zurp-o-matic/readme-kit.mjs
Marqueurs: par produit — name, slug, tagline, basedOn (chacun entre `{{#inLang}}en|` et `{{/inLang}}` : écrit par langue, il est montré en anglais, ou dans la première langue de la fiche s'il n'a pas d'anglais ; écrit une fois, tel quel), repo, icon (l'image que la fiche nomme pour cette ligne, présente seulement quand le site la sert ; nul sinon, et la ligne montre l'affiche), posterPath (nul pour un produit publié sans affiche : sa ligne n'a pas de miniature, le site ne sert pas `brand/posters/<slug>.webp` pour lui) (chaque champ d'un produit, vide quand il est absent : jamais la valeur du même nom du README de l'organisation) ; siteUrl (le site, sans `/` final) — la page du produit, `{{{siteUrl}}}/{{{slug}}}/`, et sa miniature, `{{{siteUrl}}}/brand/icons/{{{slug}}}.webp` avec `icon`, sinon `{{{siteUrl}}}/brand/posters/{{{slug}}}.webp`
Note: la miniature et le nom mènent à la page du produit sur le site ; le petit badge GitHub, et lui seul, mène au dépôt. L'image d'`icon` est souvent l'affiche elle-même : son texte alternatif est le nom du produit, juste pour une icône comme pour une affiche.
---

<table>
{{#products}}
<tr>
<td width="112">{{#icon}}<a href="{{{siteUrl}}}/{{{slug}}}/"><img src="{{{siteUrl}}}/brand/icons/{{{slug}}}.webp" alt="{{name}}" width="100"></a>{{/icon}}{{^icon}}{{#posterPath}}<a href="{{{siteUrl}}}/{{{slug}}}/"><img src="{{{siteUrl}}}/brand/posters/{{{slug}}}.webp" alt="{{name}} poster" width="100"></a>{{/posterPath}}{{/icon}}</td>
<td><b><a href="{{{siteUrl}}}/{{{slug}}}/">{{name}}</a></b> — {{#inLang}}en|{{tagline}}{{/inLang}} <a href="{{{repo}}}"><img src="https://img.shields.io/badge/-GitHub-181717?logo=github" alt="GitHub repository"></a>{{#basedOn}}<br><sub>Based on {{#inLang}}en|{{basedOn}}{{/inLang}}</sub>{{/basedOn}}</td>
</tr>
{{/products}}
</table>
