---
Template: the step of CI that runs the check of the organisation in a member repository, readme-kit/<file>. Each member pastes it ONCE in its CI (`ci`), under the `steps:` of a job that has checked the repository out; the build looks for its line, as is, in that file and reports a member whose CI does not hold it. The engine's default, in English; an organisation replaces it with a member-check.md of its own in its folder of templates — the line stays the engine's (`line`), and the kit refuses a template that does not show it as is.
View: siteUrl (without a trailing /), siteHost, org, orgUrl, orgReadmeRepo (owner/name); file (its name in readme-kit/), ci (the file of a member's CI the build reads), source (the address the line fetches from, ending in /), script and config (the names of the check and of the configuration there), line (the line of CI: one shell command, the same for every member). Every key of the organisation's kit.yml.
Note: the delimiters are <% %> (the first line sets them), as in signal-workflow.md: the CI this step is pasted in holds GitHub's ${{ … }}, which a template that shows one keeps as written.
---

{{=<% %>=}}
# The check of <%&org%> — the step of readme-kit/<%&file%> of <%&orgReadmeRepo%>, pasted ONCE in
# <%&ci%>, under the `steps:` of a job that has checked the repository out (it needs node).
#
# At each run, it fetches the check of a member (<%&script%>) and the configuration of <%&org%>
# (<%&config%>) from <%&source%>, where each deployment of <%&siteUrl%>/ publishes them,
# then checks this repository as the build of the site reads it: the step fails when the check finds
# an error, and passes otherwise. When they cannot be fetched, it warns that NO CHECK RAN, and passes.
# A change of the rules reaches it within 5 minutes, with nothing to change here. Do not edit the
# line: the build of the site looks for it, as is, in <%&ci%>.
- name: Check of <%&org%>
  run: |
    <%&line%>
