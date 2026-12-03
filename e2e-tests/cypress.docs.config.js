// Documentation screenshots (see "Documentation screenshots" in README.md): the project configuration with its
// own specs, output folder and browser window. The specs end in .docs.js, so the normal runs never pick them up.
const { defineConfig } = require('cypress');
const base = require('./cypress.config.js');
const { DOCS_SCALE_FACTOR, withDocsWindow } = require('./cypress/tasks/docsBrowser');

module.exports = defineConfig({
    ...base,
    expose: { ...base.expose, docsScaleFactor: DOCS_SCALE_FACTOR },
    screenshotsFolder: 'cypress/screenshots/docs',
    viewportWidth: 1440,
    viewportHeight: 900,
    e2e: {
        ...base.e2e,
        specPattern: 'cypress/e2e/docs-screenshots/**/*.docs.js',
        setupNodeEvents(on, config) {
            const resolvedConfig = base.e2e.setupNodeEvents(on, config);
            on('before:browser:launch', withDocsWindow);
            return resolvedConfig;
        },
    },
});
