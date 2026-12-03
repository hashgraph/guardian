// The documentation screenshots are taken at twice the CSS pixel density, in a window larger than the
// 1440 x 900 viewport so Cypress does not scale them down. In run mode Cypress forces a scale factor of 1
// and Electron ignores both settings, so the docs run needs Chromium (or Chrome) with these switches.
const DOCS_SCALE_FACTOR = 2;
const DOCS_WINDOW_SIZE = '1600,1100';

function withDocsWindow(browser, launchOptions) {
    if (browser.family !== 'chromium' || browser.name === 'electron') {
        throw new Error(`Documentation screenshots need Chromium or Chrome (--browser chromium), not ${browser.name}: it ignores the scale factor and the window size`);
    }
    const args = launchOptions.args.filter((arg) => !arg.startsWith('--force-device-scale-factor=') && !arg.startsWith('--window-size='));
    args.push(`--force-device-scale-factor=${DOCS_SCALE_FACTOR}`, `--window-size=${DOCS_WINDOW_SIZE}`);
    launchOptions.args = args;
    return launchOptions;
}

module.exports = { DOCS_SCALE_FACTOR, withDocsWindow };
