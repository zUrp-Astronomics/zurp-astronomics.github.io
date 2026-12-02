// ESP Web Tools in a page, for the browser: the module a page that shows an ESP install loads (in
// Astro, `<script>import '…/zurp-o-matic/install/esp-web-tools.mjs';</script>`), which defines
// <esp-web-install-button>. Loaded at EXACTLY the version the site's package.json pins
// (ESP_WEB_TOOLS_VERSION of install.mjs, the version its manifests are validated against): the npm
// package, bundled by the build into the site's own files — no third-party CDN at run time.
//
// WHY dist/web/install-button.js AND NOT THE PACKAGE'S ENTRY (`import 'esp-web-tools'`). The entry,
// dist/install-button.js, is unbundled: it imports @material/web by internal paths
// (`@material/web/dialog/internal/dialog-styles.js`), and the @material/web its `^2.2.0` range
// installs (2.5.0, measured 2026-10-12) renamed them (`dialog-styles.cssresult.js`): the build fails.
// dist/web/install-button.js is the bundle ESP Web Tools itself builds and publishes in the same
// package (the file its docs load from a CDN), self-contained (relative imports only): the pinned
// version's own code, whatever its dependencies' ranges resolve to.
//
// The page fills the `activate` slot only (installPage of install.mjs): the button, with the site's
// text. The `unsupported` and `not-allowed` slots are left to ESP Web Tools' own default messages:
// no text of a site on browsers.

import 'esp-web-tools/dist/web/install-button.js';
