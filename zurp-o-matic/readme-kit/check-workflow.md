---
Template: the workflow that runs the check of the organisation in a member repository, readme-kit/<file> (the name of `workflow`). Each member without a CI copies it ONCE, as is, to `workflow` in its repository; one that has a CI may paste the step (member-check.md) in it instead. The build looks for its line, as is, in every workflow of the member (the .yml and .yaml files of .github/workflows/ and .gitea/workflows/); the rest of the copy is not compared. The engine's default, in English; an organisation replaces it with a check-workflow.md of its own in its folder of templates — the line stays the engine's (`line`), and the kit refuses a template that does not show it as is.
View: siteUrl (without a trailing /), siteHost, org, orgUrl, orgReadmeRepo (owner/name); workflow (its path in a member repository), file (its name in readme-kit/), nodeVersion (the major version of Node the check needs); ci (.gitea/workflows/ci.yml, one of the workflows of a member the build looks for the line in), source (the address the line fetches from, ending in /), script and config (the names of the check and of the configuration there), line (the line of CI: one shell command, the same for every member). natures — the natures a sheet may declare (`kinds`), resolved from the configuration (the engine's, none requiring anything, each given the organisation's requirements under its name, then the organisation's own), in order: id; custom (for the nature `custom`: field — the field of the sheet that holds its label —; null for every other); requires — its requirements, in order, each with every form of a requirement as a key, null but its own: manual (the name of a file of the manual), field (a field of the sheet), repoFile (a file of the repository's root), anyOf (one of several: requires — the requirements one of which is enough, of this same shape); manualFile (the path of the file a `manual` names, `<lang>` in it, else null); said (the requirement in a sentence, ready to show — the way to show an `anyOf` nested in another); last —; last. releasedStatus (the status the organisation publishes, `readmeKit.releasedStatus` of the configuration: a requirement of a nature not met at it is the gravest finding of the natures, a warning of the check of a member all the same — none fails it; null when the organisation has none). Every key of the organisation's kit.yml.
Note: the delimiters are <% %> (the first line sets them), as in signal-workflow.md: GitHub's own expressions, ${{ … }}, stay as written.
---

{{=<% %>=}}
# <%&workflow%> — copied as is from readme-kit/<%&file%> of <%&orgReadmeRepo%>.
#
# Checks this repository as the build of <%&siteUrl%>/ reads it, at each push and each pull request.
# The job fails when the check finds an error, and passes otherwise. It fetches the check at each run;
# when it cannot, it warns that NO CHECK RAN, and passes. A change of the rules reaches it within
# 5 minutes, with nothing to change here. Do not edit the line of the last step: the build of the site
# looks for it, as is, in the workflows of the repository.
name: Check of <%&org%>

on:
  push:
  pull_request:

permissions:
  contents: read

jobs:
  check:
    runs-on: ubuntu-latest
    steps:
      - name: Checkout
        uses: actions/checkout@v5
      - name: Setup Node
        uses: actions/setup-node@v5
        with:
          node-version: <%&nodeVersion%>
          # Nothing is installed: no package manager to look for.
          package-manager-cache: false
      - name: Check of <%&org%>
        run: |
          <%&line%>
