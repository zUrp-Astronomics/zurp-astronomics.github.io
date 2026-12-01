---
Template: the signal workflow of a member, readme-kit/<file> (the name of `workflow`), written only when the site's repository is known (`siteRepo` of the configuration, or deduced from a site <org>.github.io). Each member copies it ONCE, as is, to `workflow` in its repository; the build compares the member's copy with it and reports a difference. The engine's default, in English; an organisation replaces it with a signal-workflow.md of its own in its folder of templates (its own is then the reference).
View: siteUrl (without a trailing /), siteHost, org, orgUrl, orgReadmeRepo (owner/name); siteRepo (owner/name: the target of the signal), event (the event it sends, the one the site's deployment listens to), secret (the organisation secret it sends it with), workflow (its path in a member repository), file (its name in readme-kit/); watched (path, last: what a push to main must touch to signal — the folder of the assets, the files of the root the engine reads, the workflow itself). Every key of the organisation's kit.yml.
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
