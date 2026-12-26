---
Template: the example of a member's sheet, readme-kit/<assets>/<sheet>.example (the sheet a member keeps, `members` of the configuration, `.example` added), regenerated at each deployment of the site from the schema of the organisation. A new member copies it ONCE to its sheet, then fills it; the engine never reads it. Every field of a sheet, each under a comment that says its rule: a required one written empty, so that a copy left unfilled is said by the build and by the check of a member, each naming a field to fill; an optional one commented out. The engine's default, in English; an organisation replaces it with a member-sheet.md of its own in its folder of templates — the kit refuses one that does not make a YAML mapping.
View: siteUrl (without a trailing /), siteHost, org, orgUrl, orgReadmeRepo (owner/name); file (its path in the kit, readme-kit/…); members (assets, sheet, manual: paths in a member repository); fields — every field of a sheet, the engine's then the organisation's, in order: name, type, items (type, items: the items of a list, or null), typeSaid (the type in words, every level of its items said, as `list of list of text`), required, means (on one line), pattern, values (ids: id, last — the identifiers it must be one of, or null), poster (true for the poster's), opaque (true for a field of type opaque), base (true for the engine's), last; posterFormats (ext, last). natures — the natures a sheet may declare (`kinds`), resolved from the configuration (the engine's, none requiring anything, each given the organisation's requirements under its name, then the organisation's own), in order: id; custom (for the nature `custom`: field — the field of the sheet that holds its label —; null for every other); requires — its requirements, in order, each with every form of a requirement as a key, null but its own: manual (the name of a file of the manual), field (a field of the sheet), repoFile (a file of the repository's root), anyOf (one of several: requires — the requirements one of which is enough, of this same shape); manualFile (the path of the file a `manual` names, `<lang>` in it, else null); said (the requirement in a sentence, ready to show — the way to show an `anyOf` nested in another); last —; last. releasedStatus (the status the organisation publishes, `readmeKit.releasedStatus` of the configuration: a requirement of a nature not met at it is the gravest finding of the natures, a warning of the check of a member all the same — none fails it; null when the organisation has none). Every key of the organisation's kit.yml.
Note: a YAML file — a text of the view goes in a comment (#), never in a value.
---

# The sheet of a project of {{{org}}} — {{{file}}} of {{{orgReadmeRepo}}}, regenerated at each
# deployment of the site of {{{org}}} ({{{siteUrl}}}/) from its configuration.
#
# Copy it ONCE to {{{members.sheet}}} in the repository of the project, then fill it: that file is
# the sheet the site reads, never this one.
#
# Each field is under a comment that says what it must be. A required field is empty: until name,
# section and status are filled, the site leaves the project out of its catalog; until each other
# one is, it publishes the project without it. Its report — and the check of a member in the CI of
# the project — names each field to fill. An optional field is commented out:
# uncomment it to write it. A field that is not below is ignored, and said. The guide of the members,
# readme-kit/README.md of {{{orgReadmeRepo}}}, says the whole contract.
{{#fields}}

# {{{name}}} — {{#required}}required{{/required}}{{^required}}optional{{/required}}; {{{typeSaid}}}{{#means}}: {{{means}}}{{/means}}{{#pattern}} — it matches the regular expression `{{{pattern}}}`{{/pattern}}{{#values}}: one of {{#ids}}`{{{id}}}`{{^last}}, {{/last}}{{/ids}}{{/values}}{{#poster}}: the path of the poster in `{{{members.assets}}}/`, a file of one of these formats: {{#posterFormats}}`.{{{ext}}}`{{^last}}, {{/last}}{{/posterFormats}}{{/poster}}{{#opaque}}: any YAML value, of the form the documentation of {{{org}}} gives{{/opaque}}.
{{#required}}
{{{name}}}:
{{/required}}
{{^required}}
# {{{name}}}:
{{/required}}
{{/fields}}
