// Documentation screenshots (see "Documentation screenshots" in README.md): the project configuration with its
// own specs, output folder and browser window. The specs end in .docs.js, so the normal runs never pick them up.
// The docsFonts task prepares the Google Fonts files the specs serve from cypress/fixtures/docs/fonts.
const { defineConfig } = require('cypress');
const base = require('./cypress.config.js');
const fs = require('node:fs');
const path = require('node:path');
const { DOCS_SCALE_FACTOR, withDocsWindow } = require('./cypress/tasks/docsBrowser');
const { prepareDocsFonts } = require('./cypress/tasks/docsFonts');

const DOCS_FONTS_CACHE = path.join(__dirname, 'cypress', 'fixtures', 'docs', 'fonts');
const APP_INDEX_HTML = path.join(__dirname, '..', 'frontend', 'src', 'index.html');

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
            on('task', {
                docsFonts: (userAgent) => prepareDocsFonts({ cacheDir: DOCS_FONTS_CACHE, indexHtml: fs.readFileSync(APP_INDEX_HTML, 'utf8'), userAgent }),
            });
            return resolvedConfig;
        },
    },
});
