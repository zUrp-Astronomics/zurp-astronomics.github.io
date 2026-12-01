---
Template: the footer of every product's README, readme-kit/footer.md, the same for every product, pasted ONCE at the end of the README of each repository and never again. The engine's default, in English; an organisation replaces it with a product-footer.md of its own in its folder of templates.
View: siteUrl (the site, without a trailing /), siteHost (the site without its scheme), org (the organisation's name), orgUrl (its page on GitHub). Every key of the organisation's kit.yml.
Note: no product in it — it is the same for all — and only stable links.
---

<!-- readme-kit:footer:begin — paste this block once, at the end of the README, and never again. Do not edit it. -->
<p align="center"><a href="{{{siteUrl}}}/">{{siteHost}}</a> · <a href="{{{orgUrl}}}">{{org}} on GitHub</a></p>
<!-- readme-kit:footer:end -->
