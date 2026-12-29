---
Date: 2026-10-06
Dernière révision: 2026-12-29
Statut: actif — gabarit du README de l'organisation (zUrp-Astronomics/.github → profile/README.md), régénéré à chaque déploiement
Référencé par: zurp-o-matic/readme-kit.mjs
Marqueurs: voir content/README.md — siteUrl (le site, sans `/` final : les adresses du site s'écrivent ici, dans les gabarits) ; {{x}} échappé pour le HTML, {{{x}}} tel quel ; {{#badge}}libellé|message|couleur{{/badge}} = un badge shields.io ; {{> projects}} = le tableau de projects-table.md ; orgReadme.tagline, orgReadme.affiliation (kit.yml) = l'accroche et l'affiliation en anglais : ce README est tout en anglais, et `tagline` et `signature` que donne le moteur sont les textes français de site.yml ; title (sections.yml) = le titre anglais d'une section ; pitch = home/pitch.en.md
---

<!-- zUrp-Astronomics/.github → profile/README.md — {{{generated}}}. Copy the whole file. -->
<div align="center">

<img src="{{{siteUrl}}}/brand/low-tech-diy.webp" alt="{{panelAlt}}" width="480">

# {{{name}}}

*{{{orgReadme.tagline}}}*

{{#badge}}status|work in progress|orange{{/badge}}
{{#badge}}tech|open hardware|informational{{/badge}}

[**🌐 {{{siteHost}}}**]({{{siteUrl}}})

</div>

---

## 👋 Hi here

Welcome to DIY hell. {{{pitch}}}

## 🚀 Projects

### Work in Progress ⚠ NOT YET VALIDATED ⚠

{{#wipSections}}
#### {{{title}}}

{{> projects}}

{{/wipSections}}
{{#future}}
### {{{title}}}

{{> projects}}

{{/future}}
### Released ✅

{{#releasedSections}}
#### {{{title}}}

{{> projects}}

{{/releasedSections}}
{{^releasedSections}}
*Soon ©️*

{{/releasedSections}}
---

<div align="center">

*{{{name}}} — {{{orgReadme.affiliation}}}.*

</div>
