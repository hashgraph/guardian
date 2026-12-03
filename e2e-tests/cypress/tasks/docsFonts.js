// The documentation screenshots must not depend on the font servers: a font request that stalls leaves the page without its
// fonts and fails the capture. The fonts the app loads from Google Fonts are kept in a cache folder and served from it.
// The stylesheets are the only thing asked of the network at every run: when one differs from the cached copy, the new copy
// replaces it and the font files it names (their URLs are versioned) are downloaded; offline, the cached copy is used.
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const STYLESHEET_LINK = /href="(https:\/\/fonts\.googleapis\.com\/[^"]*\?[^"]*)"/g;
const FONT_FILE_URL = /url\((https:\/\/fonts\.gstatic\.com\/[^)]+)\)/g;
const STYLESHEET_TIMEOUT_MS = 8000;
const FONT_FILE_TIMEOUT_MS = 30000;

const cacheFileBase = (cacheDir, url) => path.join(cacheDir, crypto.createHash('sha256').update(url).digest('hex'));

function readCached(cacheDir, url) {
    const base = cacheFileBase(cacheDir, url);
    if (!fs.existsSync(`${base}.json`)) {
        return null;
    }
    return { contentType: JSON.parse(fs.readFileSync(`${base}.json`, 'utf8')).contentType, body: fs.readFileSync(`${base}.body`) };
}

function writeCached(cacheDir, url, { contentType, body }) {
    const base = cacheFileBase(cacheDir, url);
    fs.mkdirSync(cacheDir, { recursive: true });
    fs.writeFileSync(`${base}.body`, body);
    fs.writeFileSync(`${base}.json`, JSON.stringify({ url, contentType }, null, 2));
}

async function download({ fetchImpl, url, userAgent, timeoutMs }) {
    const response = await fetchImpl(url, { headers: { 'User-Agent': userAgent }, signal: AbortSignal.timeout(timeoutMs) });
    if (!response.ok) {
        throw new Error(`${url} answered ${response.status}`);
    }
    return { contentType: response.headers.get('content-type'), body: Buffer.from(await response.arrayBuffer()) };
}

// Google answers with different font files for different browsers: ask as the browser of the run does.
async function loadStylesheet({ cacheDir, fetchImpl, url, userAgent }) {
    const cached = readCached(cacheDir, url);
    try {
        const fresh = await download({ fetchImpl, url, userAgent, timeoutMs: STYLESHEET_TIMEOUT_MS });
        if (!cached || !fresh.body.equals(cached.body)) {
            writeCached(cacheDir, url, fresh);
        }
        return fresh;
    } catch (error) {
        if (!cached) {
            throw new Error(`Font stylesheet ${url} is not cached and cannot be downloaded (${error.message}); on a machine behind a TLS proxy, set NODE_OPTIONS=--use-system-ca`, { cause: error });
        }
        console.warn(`Font stylesheet ${url} not refreshed (${error.message}); using the cached copy`);
        return cached;
    }
}

async function loadFontFile({ cacheDir, fetchImpl, url, userAgent }) {
    const cached = readCached(cacheDir, url);
    if (cached) {
        return cached;
    }
    const fresh = await download({ fetchImpl, url, userAgent, timeoutMs: FONT_FILE_TIMEOUT_MS });
    writeCached(cacheDir, url, fresh);
    return fresh;
}

const stylesheetUrlsOf = (indexHtml) => [...indexHtml.matchAll(STYLESHEET_LINK)].map((match) => match[1].replaceAll('&amp;', '&'));

// The responses to serve for every Google Fonts URL the page asks for: { url: { contentType, bodyBase64 } }.
async function prepareDocsFonts({ cacheDir, indexHtml, userAgent, fetchImpl = fetch }) {
    const stylesheetUrls = stylesheetUrlsOf(indexHtml);
    if (!stylesheetUrls.length) {
        throw new Error('No Google Fonts stylesheet found in index.html: the docs fonts cache has nothing to serve');
    }
    const stylesheets = await Promise.all(stylesheetUrls.map((url) => loadStylesheet({ cacheDir, fetchImpl, url, userAgent })));
    const fontFileUrls = [...new Set(stylesheets.flatMap((stylesheet) => [...stylesheet.body.toString('utf8').matchAll(FONT_FILE_URL)].map((match) => match[1])))];
    const fontFiles = await Promise.all(fontFileUrls.map((url) => loadFontFile({ cacheDir, fetchImpl, url, userAgent })));
    const routes = {};
    [...stylesheetUrls, ...fontFileUrls].forEach((url, index) => {
        const { contentType, body } = [...stylesheets, ...fontFiles][index];
        routes[url] = { contentType, bodyBase64: body.toString('base64') };
    });
    return routes;
}

module.exports = { prepareDocsFonts, stylesheetUrlsOf };
