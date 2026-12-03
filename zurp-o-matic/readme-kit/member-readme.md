---
Template: the skeleton of a member's README, readme-kit/member-readme.md, regenerated at each deployment of the site. A new member copies it ONCE to the README.md of its repository: it says where to paste the header block of the project (readme-kit/repos/<slug>.md) and the footer block (readme-kit/footer.md); the rest is the project's, written by hand. No licence in it: that is each project's choice. The engine's default, in English; an organisation replaces it with a member-readme.md of its own in its folder of templates.
View: siteUrl (without a trailing /), siteHost, org, orgUrl, orgReadmeRepo (owner/name), kitUrl (the folder readme-kit/ of orgReadmeRepo, on GitHub). natures — the natures a sheet may declare (`kinds`), resolved from the configuration (the engine's, none requiring anything, each given the organisation's requirements under its name, then the organisation's own), in order: id; custom (for the nature `custom`: field — the field of the sheet that holds its label —; null for every other); requires — its requirements, in order, each with every form of a requirement as a key, null but its own: manual (the name of a file of the manual), field (a field of the sheet), repoFile (a file of the repository's root), anyOf (one of several: requires — the requirements one of which is enough, of this same shape); manualFile (the path of the file a `manual` names, `<lang>` in it, else null); said (the requirement in a sentence, ready to show — the way to show an `anyOf` nested in another); last —; last. releasedStatus (the status the organisation publishes, `readmeKit.releasedStatus` of the configuration: a requirement of a nature not met at it is the gravest finding of the natures, a warning of the check of a member all the same — none fails it; null when the organisation has none). Every key of the organisation's kit.yml.
Note: nothing of a product in it — it is the same for all —, and neither block itself: each is pasted from its own file, which the kit keeps up to date.
---

<!-- The skeleton of the README of a project of {{{org}}}: readme-kit/member-readme.md of {{{orgReadmeRepo}}}, regenerated at each deployment of the site, {{{siteUrl}}}/ — copy it ONCE to README.md at the root of the repository, replace each comment below with what it says, write the rest as the project wants, then delete this comment. The guide of the members, readme-kit/README.md, says more: {{{kitUrl}}} -->

<!-- Paste here, once, the header block of the project: readme-kit/repos/<slug>.md of {{{orgReadmeRepo}}}, <slug> being the name of the repository in lower case. That file is there once the site has published the project. -->

# The name of the project

<!-- What the project is, what it does, how to build it and use it. -->

<!-- Paste here, once, at the very end of the README, the footer block: readme-kit/footer.md of {{{orgReadmeRepo}}}, the same for every project. -->
