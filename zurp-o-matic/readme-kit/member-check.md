---
Template: the step of CI that runs the check of the organisation in a member repository, readme-kit/<file>, for a member that has a CI (check-workflow.md is the whole workflow, for the others). It is pasted ONCE in a workflow of the member, under the `steps:` of a job that has checked the repository out; the build looks for its line, as is, in every workflow of the member (the .yml and .yaml files of .github/workflows/ and .gitea/workflows/) and reports a member none of whose workflows holds it. The engine's default, in English; an organisation replaces it with a member-check.md of its own in its folder of templates — the line stays the engine's (`line`), and the kit refuses a template that does not show it as is.
View: siteUrl (without a trailing /), siteHost, org, orgUrl, orgReadmeRepo (owner/name); file (its name in readme-kit/), ci (.gitea/workflows/ci.yml, one of the workflows of a member the build looks for the line in), source (the address the line fetches from, ending in /), script and config (the names of the check and of the configuration there), line (the line of CI: one shell command, the same for every member). natures — the natures a sheet may declare (`kinds`), resolved from the configuration (the engine's, none requiring anything, each given the organisation's requirements under its name, then the organisation's own), in order: id; custom (for the nature `custom`: field — the field of the sheet that holds its label —; null for every other); requires — its requirements, in order, each with every form of a requirement as a key, null but its own: manual (the name of a file of the manual), field (a field of the sheet), repoFile (a file of the repository's root), anyOf (one of several: requires — the requirements one of which is enough, of this same shape); manualFile (the path of the file a `manual` names, `<lang>` in it, else null); said (the requirement in a sentence, ready to show — the way to show an `anyOf` nested in another); last —; last. releasedStatus (the status the organisation publishes, `readmeKit.releasedStatus` of the configuration: a requirement of a nature not met at it is the gravest finding of the natures, a warning of the check of a member all the same — none fails it; null when the organisation has none). Every key of the organisation's kit.yml.
Note: the delimiters are <% %> (the first line sets them), as in signal-workflow.md: the CI this step is pasted in holds GitHub's ${{ … }}, which a template that shows one keeps as written.
---

{{=<% %>=}}
# The check of <%&org%> — the step of readme-kit/<%&file%> of <%&orgReadmeRepo%>, pasted ONCE in
# a workflow of .github/workflows/ or .gitea/workflows/, under the `steps:` of a job that has checked
# the repository out (it needs node).
#
# At each run, it fetches the check of a member (<%&script%>) and the configuration of <%&org%>
# (<%&config%>) from <%&source%>, where each deployment of <%&siteUrl%>/ publishes them,
# then checks this repository as the build of the site reads it: the step fails when the check finds
# an error, and passes otherwise. When they cannot be fetched, it warns that NO CHECK RAN, and passes.
# A change of the rules reaches it within 5 minutes, with nothing to change here. Do not edit the
# line: the build of the site looks for it, as is, in the workflows of the repository.
- name: Check of <%&org%>
  run: |
    <%&line%>
