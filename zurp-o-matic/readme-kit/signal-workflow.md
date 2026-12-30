---
Template: the signal workflow of a member, readme-kit/<file> (the name of `workflow`), written only when the site's repository is known (`siteRepo` of the configuration, or deduced from a site <org>.github.io). Each member copies it ONCE, as is, to `workflow` in its repository; the build compares the member's copy with it and reports a difference. The engine's default, in English; an organisation replaces it with a signal-workflow.md of its own in its folder of templates (its own is then the reference).
View: siteUrl (without a trailing /), siteHost, org, orgUrl, orgReadmeRepo (owner/name); siteRepo (owner/name: the target of the signal), event (the event it sends, the one the site's deployment listens to), secret (the organisation secret it sends it with), workflow (its path in a member repository), file (its name in readme-kit/); watched (path, last: what a push to main must touch to signal, as patterns of `paths` — the files the engine reads of a member: the folder of the assets, the files of the root the organisation reads, the files its licence is detected in, its README, the workflow itself, .gitea/workflows/ci.yml; its other workflows, where the build looks for the line of the check, are left out; catalog/member-kit.mjs, watchedPaths). natures — the natures a sheet may declare (`kinds`), resolved from the configuration (the engine's, none requiring anything, each given the organisation's requirements under its name, then the organisation's own), in order: id; custom (for the nature `custom`: field — the field of the sheet that holds its label —; null for every other); requires — its requirements, in order, each with every form of a requirement as a key, null but its own: manual (the name of a file of the manual), field (a field of the sheet), repoFile (a file of the repository's root), anyOf (one of several: requires — the requirements one of which is enough, of this same shape); manualFile (the path of the file a `manual` names, `<lang>` in it, else null); said (the requirement in a sentence, ready to show — the way to show an `anyOf` nested in another); last —; last. releasedStatus (the status the organisation publishes, `readmeKit.releasedStatus` of the configuration: a requirement of a nature not met at it is the gravest finding of the natures, a warning of the check of a member all the same — none fails it; null when the organisation has none). Every key of the organisation's kit.yml.
Note: the delimiters are <% %> (the first line sets them): GitHub's own expressions, ${{ … }}, stay as written. A template that keeps {{ }} names `secrets.…` as a value of its view, and the kit refuses to be written.
---

{{=<% %>=}}
# <%&workflow%> — copied as is from readme-kit/<%&file%> of <%&orgReadmeRepo%>:
# do not edit it, the build of the site compares it with that file and reports a difference.
#
# Signals the site of <%&org%> that this repository changed: the site reads it again (its sheet, its
# releases, its files) and deploys itself — <%&siteUrl%>/
name: Signal the site

on:
  release:
    types: [published, unpublished, deleted]
  push:
    branches: [main]
    paths:
<%#watched%>
      - '<%&path%>'
<%/watched%>
  workflow_dispatch:

permissions: {}

jobs:
  signal:
    runs-on: ubuntu-latest
    steps:
      - name: Signal the site (<%&event%>)
        env:
          GH_TOKEN: ${{ secrets.<%&secret%> }}
        run: gh api repos/<%&siteRepo%>/dispatches -f event_type=<%&event%>
