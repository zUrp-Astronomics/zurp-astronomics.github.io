---
Template: the table of one list of products of the organisation README ({{> projects}} of org-readme.md), one row per product. The engine's default, in English; an organisation replaces it with a projects-table.md of its own in its folder of templates.
View: products — each product with every field, the engine's and the organisation's (`sheetFields`), null when it does not have it: name, slug, section, status, repo (its repository), release (tag, publishedAt) or null, posterPath (its poster in its repository, null for a product published without one), readmeImagePath (the image its sheet names for its README, `readmeImage`, by its path in its repository, null without one: this table shows the poster, a template of the organisation may show this image)…; a field of the organisation written by language is written in every language (`{{tagline}}`: each language, in the sheet's order, joined by ` / `), or in one inside {{#inLang}}<lang>|…{{/inLang}}; and everything the view of org-readme.md holds, higher in the context.
Note: the poster and the name lead to the product's repository; the poster is the file of the repository, served by GitHub (`raw/HEAD/`: its default branch). A product without a poster shows none: no image of a file that does not exist.
---

<table>
{{#products}}
<tr>
<td width="112">{{#posterPath}}<a href="{{{repo}}}"><img src="{{{repo}}}/raw/HEAD/{{{posterPath}}}" alt="{{name}}" width="100"></a>{{/posterPath}}</td>
<td><b><a href="{{{repo}}}">{{name}}</a></b><br><sub><code>{{status}}</code>{{#release}} · <a href="{{{repo}}}/releases">{{tag}}</a>{{/release}}</sub></td>
</tr>
{{/products}}
</table>
