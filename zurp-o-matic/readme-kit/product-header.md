---
Template: the header of a product's README, readme-kit/repos/<slug>.md, pasted ONCE at the top of the README of its repository and never again. The engine's default, in English; an organisation replaces it with a product-header.md of its own in its folder of templates.
View: siteUrl (the site, without a trailing /), siteHost, org, orgUrl; slug (the product's), repo (its repository's URL), repoPath (owner/name), posterPath (its poster, the file its sheet names, by its path in the repository: an offline clone shows it too). Every key of the organisation's kit.yml.
Note: no text of the sheet here (its name, any field of the organisation): the block is never pasted again, such a text would go stale. Only addresses whose content is kept up to date elsewhere: the poster in the repository, the release badge drawn by shields.io from GitHub.
---

<!-- readme-kit:header:begin — paste this block once, at the top of the README, and never again: what it shows is kept up to date elsewhere. Do not edit it. -->
<div align="center">

<a href="{{{siteUrl}}}/"><img src="{{posterPath}}" alt="Poster" width="420"></a>

[![Latest release](https://img.shields.io/github/v/release/{{{repoPath}}}?include_prereleases&sort=date)]({{{repo}}}/releases)

</div>
<!-- readme-kit:header:end -->
