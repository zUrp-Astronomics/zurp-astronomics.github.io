---
Template: the table of one list of products of the organisation README ({{> projects}} of org-readme.md), one row per product. The engine's default, in English; an organisation replaces it with a projects-table.md of its own in its folder of templates.
View: products — each product with every field, the engine's and the organisation's (`sheetFields`), null when it does not have it: name, slug, section, status, repo (its repository), release (tag, publishedAt) or null, posterPath (its poster in its repository, null for a product published without one), readmeImagePath (the image its sheet names for its README, `readmeImage`, by its path in its repository, null without one: this table shows the poster, a template of the organisation may show this image)…; a field of the organisation written by language is written in every language (`{{tagline}}`: each language, in the sheet's order, joined by ` / `), or in one inside {{#inLang}}<lang>|…{{/inLang}}; and everything the view of org-readme.md holds, higher in the context — org_readme among it: org_readme.summary, the field of the product `projectSummary` of the configuration names, null without it; {{#org_readme.text}}…{{/org_readme.text}}, its content as a plain text on one line.
Note: the poster and the name lead to the product's repository; the poster is the file of the repository, served by GitHub (`raw/HEAD/`: its default branch). A product without a poster shows none: no image of a file that does not exist, no empty cell — its one cell takes both columns. Every row is 640 wide, 112 of it the poster's column: GitHub gives a table the width of its cells, so the tables of two sections are aligned whatever they hold. The table is HTML: a blank line in it would end it.
---

<table>
{{#products}}
<tr>
{{#posterPath}}
<td width="112"><a href="{{{repo}}}"><img src="{{{repo}}}/raw/HEAD/{{posterPath}}" alt="{{#org_readme.text}}{{{name}}}{{/org_readme.text}}" width="100"></a></td>
<td width="528">{{/posterPath}}{{^posterPath}}<td colspan="2" width="640">{{/posterPath}}<b><a href="{{{repo}}}">{{#org_readme.text}}{{{name}}}{{/org_readme.text}}</a></b>{{#org_readme.summary}}<br>{{{.}}}{{/org_readme.summary}}<br><sub><code>{{#org_readme.text}}{{{status}}}{{/org_readme.text}}</code>{{#release}} · <a href="{{{repo}}}/releases">{{tag}}</a>{{/release}}</sub></td>
</tr>
{{/products}}
</table>
