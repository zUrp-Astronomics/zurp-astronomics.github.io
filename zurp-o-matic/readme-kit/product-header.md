---
Template: the header of a product's README, readme-kit/repos/<slug>.md, pasted ONCE at the top of the README of its repository, and again only when its sheet names another image for it. The engine's default, in English; an organisation replaces it with a product-header.md of its own in its folder of templates.
View: siteUrl (the site, without a trailing /), siteHost, org, orgUrl; slug (the product's), repo (its repository's URL), repoPath (owner/name), posterPath (its poster, the file its sheet names, by its path in the repository: an offline clone shows it too; null for a product published without a poster), readmeImagePath (the image its sheet names for its README, `readmeImage`, by its path in the repository; null for a product without one, or whose image is left out: absent, or no image) — the block shows readmeImagePath, else posterPath, else no image. natures — the natures a sheet may declare (`kinds`), resolved from the configuration (the engine's, none requiring anything, each given the organisation's requirements under its name, then the organisation's own), in order: id; custom (for the nature `custom`: field — the field of the sheet that holds its label —; null for every other); requires — its requirements, in order, each with every form of a requirement as a key, null but its own: manual (the name of a file of the manual), field (a field of the sheet), repoFile (a file of the repository's root), anyOf (one of several: requires — the requirements one of which is enough, of this same shape); manualFile (the path of the file a `manual` names, `<lang>` in it, else null); said (the requirement in a sentence, ready to show — the way to show an `anyOf` nested in another); last —; last. releasedStatus (the status the organisation publishes, `readmeKit.releasedStatus` of the configuration: a requirement of a nature not met at it is the gravest finding of the natures, a warning of the check of a member all the same — none fails it; null when the organisation has none). Every key of the organisation's kit.yml.
Note: no text of the sheet here (its name, any field of the organisation): the block is not pasted again when one changes, it would go stale. Only addresses whose content is kept up to date elsewhere: the image in the repository, the release badge drawn by shields.io from GitHub.
---

<!-- readme-kit:header:begin — paste this block once, at the top of the README, and never again: what it shows is kept up to date elsewhere. Do not edit it. -->
<div align="center">

{{#readmeImagePath}}
<a href="{{{siteUrl}}}/"><img src="{{readmeImagePath}}" alt="Preview" width="800"></a>
{{/readmeImagePath}}
{{^readmeImagePath}}
{{#posterPath}}
<a href="{{{siteUrl}}}/"><img src="{{posterPath}}" alt="Poster" width="420"></a>
{{/posterPath}}
{{/readmeImagePath}}

[![Latest release](https://img.shields.io/github/v/release/{{{repoPath}}}?include_prereleases&sort=date)]({{{repo}}}/releases)

</div>
<!-- readme-kit:header:end -->
