import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { afterEach, beforeEach, describe, it } from 'node:test';

const require = createRequire(import.meta.url);
const { prepareDocsFonts, stylesheetUrlsOf } = require('../cypress/tasks/docsFonts.js');

const STYLESHEET = 'https://fonts.googleapis.com/css2?family=Inter:wght@400;500&display=swap';
const INDEX_HTML = `<link href="https://fonts.googleapis.com" rel="preconnect" /><link href="${STYLESHEET.replaceAll('&', '&amp;')}" rel="stylesheet" />`;
const FONT_V1 = 'https://fonts.gstatic.com/s/inter/v1/inter.woff2';
const FONT_V2 = 'https://fonts.gstatic.com/s/inter/v2/inter.woff2';
const cssNaming = (fontUrl) => `@font-face { font-family: Inter; src: url(${fontUrl}) format('woff2'); }`;

// A fetch that answers from a map and counts the requests; a URL that is not in the map fails like an unreachable server.
function fakeFetch(answers) {
    const requests = [];
    const fetchImpl = async (url) => {
        requests.push(url);
        if (!(url in answers)) {
            throw new Error('network unreachable');
        }
        const { body, contentType } = answers[url];
        return new Response(body, { headers: { 'content-type': contentType } });
    };
    return { fetchImpl, requests };
}

describe('docs fonts cache', () => {
    let cacheDir;

    beforeEach(() => {
        cacheDir = fs.mkdtempSync(path.join(os.tmpdir(), 'docs-fonts-'));
    });

    afterEach(() => {
        fs.rmSync(cacheDir, { recursive: true, force: true });
    });

    const prepare = (fetchImpl, indexHtml = INDEX_HTML) => prepareDocsFonts({ cacheDir, indexHtml, userAgent: 'TestBrowser/1', fetchImpl });
    const online = (fontUrl, fontBytes = 'font-bytes') => ({
        [STYLESHEET]: { body: cssNaming(fontUrl), contentType: 'text/css; charset=utf-8' },
        [fontUrl]: { body: fontBytes, contentType: 'font/woff2' },
    });

    it('reads the stylesheet links of index.html, with their entities decoded, and not the preconnect link', () => {
        assert.deepEqual(stylesheetUrlsOf(INDEX_HTML), [STYLESHEET]);
    });

    it('serves the stylesheet and the font file it names, with their content types', async () => {
        const routes = await prepare(fakeFetch(online(FONT_V1)).fetchImpl);
        assert.deepEqual(Object.keys(routes), [STYLESHEET, FONT_V1]);
        assert.equal(routes[STYLESHEET].contentType, 'text/css; charset=utf-8');
        assert.equal(Buffer.from(routes[STYLESHEET].bodyBase64, 'base64').toString(), cssNaming(FONT_V1));
        assert.equal(routes[FONT_V1].contentType, 'font/woff2');
        assert.equal(Buffer.from(routes[FONT_V1].bodyBase64, 'base64').toString(), 'font-bytes');
    });

    it('serves the cached copies when the network is unreachable', async () => {
        const first = await prepare(fakeFetch(online(FONT_V1)).fetchImpl);
        const offline = await prepare(fakeFetch({}).fetchImpl);
        assert.deepEqual(offline, first);
    });

    it('does not download a font file it already has', async () => {
        await prepare(fakeFetch(online(FONT_V1)).fetchImpl);
        const second = fakeFetch(online(FONT_V1));
        await prepare(second.fetchImpl);
        assert.deepEqual(second.requests, [STYLESHEET]);
    });

    it('downloads the new font file when the stylesheet names another one, and then works offline with it', async () => {
        await prepare(fakeFetch(online(FONT_V1)).fetchImpl);
        const updated = fakeFetch(online(FONT_V2, 'new-font-bytes'));
        const routes = await prepare(updated.fetchImpl);
        assert.deepEqual(Object.keys(routes), [STYLESHEET, FONT_V2]);
        assert.deepEqual(updated.requests, [STYLESHEET, FONT_V2]);
        const offline = await prepare(fakeFetch({}).fetchImpl);
        assert.deepEqual(offline, routes);
    });

    it('fails, saying how, when nothing is cached and the network is unreachable', async () => {
        await assert.rejects(prepare(fakeFetch({}).fetchImpl), /not cached and cannot be downloaded.*NODE_OPTIONS=--use-system-ca/);
    });

    it('fails when a font file is neither cached nor reachable, instead of serving an incomplete set', async () => {
        const { [FONT_V1]: unreachable, ...onlyStylesheet } = online(FONT_V1);
        assert.ok(unreachable);
        await assert.rejects(prepare(fakeFetch(onlyStylesheet).fetchImpl), /network unreachable/);
    });

    it('fails when index.html lists no Google Fonts stylesheet', async () => {
        await assert.rejects(prepare(fakeFetch({}).fetchImpl, '<html></html>'), /No Google Fonts stylesheet/);
    });
});
