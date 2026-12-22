// Captures for the documentation, run with cypress.docs.config.js (see "Documentation screenshots" in README.md).
// The look was chosen on samples: the element alone on a neutral background, as a card with rounded corners and a
// shadow, at 2x, in the Light theme with the instance's own branding; a full page only where the context matters;
// a numbered callout only on task pages.
import { TIMEOUTS } from './CustomHelpers/timeouts';

const FRAME_PADDING = 32;
// room left between a framed element and the viewport edges: the padding plus the shadow
const FRAME_MARGIN = 40;
// how long the canvases of a map must stay the same before it is captured
const MAP_SETTLE_MS = 500;
const MAP_CAPTURE_ATTEMPTS = 3;
const TARGET = 'data-docs-target';
const CALLOUT = 'data-docs-callout';
const EXTRA = 'data-docs-extra';
const STYLE_ID = 'docs-screenshot-style';
const ID_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/;

// Motion, the caret, toasts, focus rings, the hover state under the pointer and scrollbars differ from one run to the next.
const STILL_PAGE_CSS = `
*, *::before, *::after { animation: none !important; transition: none !important; caret-color: transparent !important; }
p-toast, .p-toast { display: none !important; }
:focus, :focus-visible { outline: none !important; }
* { pointer-events: none !important; }
.p-tab:focus-visible, .p-tab[data-p-focused='true'] { box-shadow: none !important; outline: none !important; }
* { scrollbar-width: none !important; }
*::-webkit-scrollbar { display: none !important; }
`;
// The signed-in user, the balance and the number of notifications are not part of what a page documents.
const FULL_PAGE_CSS = `app-new-header .user-box, app-new-header .balance-chip, app-new-header app-notification .badge, app-new-header app-notification .badge-dot { visibility: hidden !important; }`;
// Only the target and what it contains are painted; its ancestors stay hidden, so their backgrounds do not show, and do
// not clip: a scroll container around the target would cut its shadow.
const FRAME_CSS = `
html, body { background: #EEF1F5 !important; }
body *:not([${TARGET}]):not([${TARGET}] *):not([${EXTRA}]):not([${EXTRA}] *):not([${CALLOUT}]) { visibility: hidden !important; }
[${TARGET}], [${EXTRA}] { visibility: visible !important; }
:has([${TARGET}]) { overflow: visible !important; }
[${TARGET}] { border-radius: 12px !important; overflow: hidden !important; box-shadow: 0 6px 18px rgba(15, 23, 42, 0.12), 0 1px 3px rgba(15, 23, 42, 0.08) !important; }
`;

// Chromium reports this when a layout settles over more than one frame. It is not a failure of the app, and it can
// land in a hook after the last capture.
Cypress.on('uncaught:exception', (error) => !error.message.includes('ResizeObserver loop completed with undelivered notifications'));

// Call in beforeEach: the pages open in the Light theme of `username`, the maps show a plain tile instead of OpenStreetMap
// and the fonts come from cypress/fixtures/docs/fonts, so the images do not depend on the user's choice or on the network.
export function useDocsLook(username) {
    cy.on('window:before:load', (win) => {
        win.localStorage.setItem(`GUARDIAN_APP_THEME:${username}`, 'light');
    });
    cy.intercept({ url: /^https:\/\/([a-c]\.)?tile\.openstreetmap\.org\// }, { fixture: 'docs/tile.png' });
    serveFontsFromCache();
}

// The fonts come from the cache of the docs run (cypress/tasks/docsFonts.js), not from Google Fonts, whose answers can stall.
// The task is asked once per spec file; the routes it returns are registered again for every test.
let fontRoutes;
const bytesOf = (base64) => Uint8Array.from(atob(base64), (character) => character.charCodeAt(0)).buffer;

function serveFontsFromCache() {
    if (!fontRoutes) {
        cy.task('docsFonts', navigator.userAgent, { timeout: TIMEOUTS.longOperation }).then((routes) => { fontRoutes = routes; });
    }
    cy.then(() => {
        cy.intercept({ url: /^https:\/\/fonts\.(googleapis|gstatic)\.com\/./ }, (request) => {
            const route = fontRoutes[request.url];
            if (!route) {
                throw new Error(`Docs fonts: ${request.url} is not in the fonts cache; the app asks for a font index.html does not list`);
            }
            request.reply({ statusCode: 200, headers: { 'content-type': route.contentType, 'access-control-allow-origin': '*' }, body: bytesOf(route.bodyBase64) });
        });
    });
}

// A cheap summary of what a canvas shows: the sum of one byte in every sixty-fourth.
function canvasFingerprint(canvas) {
    const pixels = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
    let sum = 0;
    for (let index = 0; index < pixels.length; index += 64) {
        sum += pixels[index];
    }
    return sum;
}

// A map canvas shows something when a pixel differs from the first one, which is the plain tile.
function hasDrawnShapes(canvas) {
    const pixels = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
    const [red, green, blue] = pixels;
    for (let index = 4; index < pixels.length; index += 4) {
        if (Math.abs(pixels[index] - red) > 8 || Math.abs(pixels[index + 1] - green) > 8 || Math.abs(pixels[index + 2] - blue) > 8) {
            return true;
        }
    }
    return false;
}

// Replaces the text of the element, leaving its child elements (a label next to a value) as they are; an input gets a new value.
function replaceTextNodes(element, text) {
    if (element instanceof element.ownerDocument.defaultView.HTMLInputElement) {
        element.value = typeof text === 'function' ? text(element.value) : text;
        return;
    }
    const walker = element.ownerDocument.createTreeWalker(element, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        if (node.textContent.trim()) {
            node.textContent = typeof text === 'function' ? text(node.textContent) : text;
        }
    }
}

function addStyle(doc, css) {
    const style = doc.getElementById(STYLE_ID) ?? doc.head.appendChild(Object.assign(doc.createElement('style'), { id: STYLE_ID }));
    style.textContent += css;
}

// PrimeNG places the active bar of a tab list once, from the position the tab has while its dialog is still opening, so it
// lands up to a device pixel off from run to run. Place it again, with the same formula, on the settled layout.
function settleActiveBars(doc) {
    doc.querySelectorAll('.p-tablist-active-bar').forEach((bar) => {
        const tabList = bar.closest('.p-tablist-tab-list');
        const activeTab = tabList?.querySelector('[data-pc-name="tab"][data-p-active="true"]');
        if (activeTab) {
            bar.style.width = `${activeTab.offsetWidth}px`;
            bar.style.left = `${activeTab.getBoundingClientRect().left - tabList.getBoundingClientRect().left}px`;
        }
    });
}

function cleanUp(doc) {
    doc.getElementById(STYLE_ID)?.remove();
    doc.querySelectorAll(`[${CALLOUT}]`).forEach((element) => element.remove());
    doc.querySelectorAll(`[${EXTRA}]`).forEach((element) => element.removeAttribute(EXTRA));
    doc.querySelectorAll(`[${TARGET}]`).forEach((element) => {
        element.removeAttribute(TARGET);
        element.style.removeProperty('transform');
        element.style.removeProperty('padding');
        element.style.removeProperty('max-height');
        element.style.removeProperty('max-width');
        element.style.removeProperty('background-color');
    });
}

// A framed capture needs FRAME_MARGIN of free viewport around the element. An element that reaches the right edge is
// narrowed; if it does not narrow (a table cell), it is moved with a transform, which its container may clip, so it is
// the second choice. One that reaches the bottom edge is moved up, or shortened when there is no room above (a
// full-height panel). One that still does not fit is refused.
function fitInViewport(id, element, win) {
    const before = element.getBoundingClientRect();
    const overflowRight = Math.max(0, before.right - (win.innerWidth - FRAME_MARGIN));
    const overflowBottom = Math.max(0, before.bottom - (win.innerHeight - FRAME_MARGIN));
    let shiftLeft = 0;
    if (overflowRight) {
        element.style.setProperty('max-width', `${before.width - overflowRight}px`, 'important');
        if (element.getBoundingClientRect().right > win.innerWidth - FRAME_MARGIN + 0.5) {
            element.style.removeProperty('max-width');
            shiftLeft = overflowRight;
        }
    }
    const canMoveUp = before.top - overflowBottom >= FRAME_PADDING;
    if (shiftLeft || (overflowBottom && canMoveUp)) {
        element.style.setProperty('transform', `translate(${-shiftLeft}px, ${canMoveUp ? -overflowBottom : 0}px)`, 'important');
    }
    if (overflowBottom && !canMoveUp) {
        element.style.setProperty('max-height', `${before.height - overflowBottom}px`, 'important');
    }
    const after = element.getBoundingClientRect();
    const fits = after.left >= FRAME_PADDING && after.top >= FRAME_PADDING
        && after.right <= win.innerWidth - FRAME_PADDING && after.bottom <= win.innerHeight - FRAME_PADDING;
    if (!fits) {
        const box = ['left', 'top', 'right', 'bottom'].map((side) => `${side} ${Math.round(after[side])}`).join(', ');
        throw new Error(`Docs capture "${id}": the element (${box}) does not leave ${FRAME_PADDING}px of viewport around it; capture a smaller element or a full page`);
    }
}

// The target, and the extra elements painted with it, plus the frame padding, kept inside the viewport.
function framedArea(doc) {
    const rects = [...doc.querySelectorAll(`[${TARGET}], [${EXTRA}]`)].map((element) => element.getBoundingClientRect());
    const win = doc.defaultView;
    const left = Math.max(0, Math.min(...rects.map((rect) => rect.left)) - FRAME_PADDING);
    const top = Math.max(0, Math.min(...rects.map((rect) => rect.top)) - FRAME_PADDING);
    const right = Math.min(win.innerWidth, Math.max(...rects.map((rect) => rect.right)) + FRAME_PADDING);
    const bottom = Math.min(win.innerHeight, Math.max(...rects.map((rect) => rect.bottom)) + FRAME_PADDING);
    return { x: left, y: top, width: right - left, height: bottom - top };
}

// The areas of the maps in the capture, relative to the clip, for checking that the image shows them.
function mapAreas(doc) {
    return [...doc.querySelectorAll('.ol-viewport')].map((viewport) => viewport.getBoundingClientRect());
}

// The screenshot itself resizes the page, so an OpenLayers map can redraw after the checks and come out blank. The
// saved image is read back, and the capture repeated when a map area shows a single colour.
function screenshotClip(id, clip, maps, attemptsLeft) {
    let savedPath;
    cy.screenshot(id, { capture: 'viewport', clip, overwrite: true, onAfterScreenshot: (_, details) => { savedPath = details.path; } });
    if (!maps.length) {
        return;
    }
    cy.then(() => cy.readFile(savedPath, 'base64', { log: false })).then((base64) => new Cypress.Promise((resolve) => {
        const image = new Image();
        image.onload = () => {
            const canvas = document.createElement('canvas');
            canvas.width = image.width;
            canvas.height = image.height;
            const context = canvas.getContext('2d');
            context.drawImage(image, 0, 0);
            const scale = image.width / clip.width;
            const blank = maps.some((map) => {
                const { data } = context.getImageData(Math.round((map.left - clip.x) * scale), Math.round((map.top - clip.y) * scale), Math.round(map.width * scale), Math.round(map.height * scale));
                for (let index = 4; index < data.length; index += 4) {
                    if (data[index] !== data[0] || data[index + 1] !== data[1] || data[index + 2] !== data[2]) {
                        return false;
                    }
                }
                return true;
            });
            resolve(blank);
        };
        image.src = `data:image/png;base64,${base64}`;
    })).then((blank) => {
        if (blank) {
            if (attemptsLeft <= 1) {
                throw new Error(`Docs capture "${id}": a map is blank in the saved image after ${MAP_CAPTURE_ATTEMPTS} attempts`);
            }
            screenshotClip(id, clip, maps, attemptsLeft - 1);
        }
    });
}

// An orange box around the element a step refers to, with its step number at the top-left corner.
function drawCallout(id, $highlights, number) {
    const elements = $highlights.map(($highlight) => {
        if ($highlight.length !== 1) {
            throw new Error(`Docs capture "${id}": a highlight selector matches ${$highlight.length} elements, expected 1`);
        }
        return $highlight[0];
    });
    const doc = elements[0].ownerDocument;
    const rects = elements.map((element) => element.getBoundingClientRect());
    const rect = {
        left: Math.min(...rects.map((r) => r.left)),
        top: Math.min(...rects.map((r) => r.top)),
        right: Math.max(...rects.map((r) => r.right)),
        bottom: Math.max(...rects.map((r) => r.bottom)),
    };
    rect.width = rect.right - rect.left;
    rect.height = rect.bottom - rect.top;
    const box = doc.createElement('div');
    box.setAttribute(CALLOUT, '');
    box.style.cssText = `position:fixed;z-index:2147483647;pointer-events:none;visibility:visible !important;left:${rect.left - 6}px;top:${rect.top - 6}px;width:${rect.width + 12}px;height:${rect.height + 12}px;border:3px solid #F97316;border-radius:10px;box-sizing:border-box;`;
    doc.body.append(box);
    if (number === null) {
        return;
    }
    const marker = doc.createElement('div');
    marker.setAttribute(CALLOUT, '');
    marker.textContent = String(number);
    marker.style.cssText = `position:fixed;z-index:2147483647;pointer-events:none;visibility:visible !important;left:${rect.left - 22}px;top:${rect.top - 22}px;width:28px;height:28px;border-radius:50%;background:#F97316;color:#fff;font:700 15px/28px Inter, sans-serif;text-align:center;box-shadow:0 2px 6px rgba(0,0,0,.25);`;
    doc.body.append(marker);
}

// The demo policy copies are named `Docs 3.8 demo <random>`, and their ids are in URLs: show them without the variable part.
export const hideCopySuffix = (text) => text.replace(/(Docs 3\.8 demo) \d+/g, '$1').replace(/[0-9a-f]{24}/g, '6a1b2c3d4e5f60718293a4b5');

// The Document details card of a document view shows its id, its issuer DID, its issue date and its relayer account, which
// change at each run.
// `scope` is a selector that limits them to one view; a saved document also shows its relayer account.
export const documentDetailsMasks = (scope = '', { relayerAccount = false } = {}) => ({
    [`${scope} .sf-ro-cell:has(.sf-ro-lt:contains("Document ID")) .sf-dd-mono`]: 'urn:uuid:6a1b2c3d-4e5f-4071-8293-a4b5c6d7e8f9',
    [`${scope} .sf-ro-cell:has(.sf-ro-lt:contains("Issuer")) .sf-dd-mono`]: 'did:hedera:testnet:8mVq3LkRt2XaYb6NfH4cZpW1sE7uDgJ5oKiA9TxBnC2y_0.0.1001',
    [`${scope} .sf-ro-cell:has(.sf-ro-lt:contains("Issued")) .sf-ro-value`]: 'Dec 1, 2026, 9:00 AM',
    ...(relayerAccount ? { [`${scope} .sf-ro-cell:has(.sf-ro-lt:contains("Relayer account")) .sf-dd-mono`]: '0.0.1001' } : {}),
});

// Saves cypress/screenshots/docs/<spec>/<id>.png; the manifest says where the image goes in the docs.
//   target: selector of the one element to capture, framed; or fullPage: true for the whole viewport.
//   inset: padding in px added inside the target, for a section that has none of its own and would touch the frame.
//   alsoVisible: selector (or list) of elements outside the target that stay painted, such as the open list of a dropdown.
//   highlight: selector of the element a task step refers to (or a list: one box around all of them, for a control and the
//   text under it), boxed and numbered with `step` (default 1; null: no number,
//   for a sentence that is not a numbered step).
//   keepScroll: selector of a scrolled panel inside the target whose scroll position must survive the framing, for a section
//   that is scrolled into view before the capture.
//   replaceText: { selector: text } for values that change between runs (DIDs, dates, random suffixes); it replaces the text
//   nodes of the elements, and the text can be a function of the current text. The demo policy copy has a random suffix: use hideCopySuffix.
export function captureDoc(id, { target, fullPage = false, inset = 0, alsoVisible = [], highlight, step = 1, replaceText = {}, keepScroll }) {
    if (!ID_PATTERN.test(id)) {
        throw new Error(`Docs capture id "${id}" must be lowercase words joined by hyphens`);
    }
    if (Boolean(target) === fullPage) {
        throw new Error(`Docs capture "${id}": give either a target selector or fullPage: true`);
    }
    cy.window().its('devicePixelRatio').should('equal', Cypress.expose('docsScaleFactor'), 'pixel ratio of a run with cypress.docs.config.js');
    cy.document().its('fonts.status', { timeout: TIMEOUTS.ui }).should('equal', 'loaded');
    // a form or a page dims itself while it loads; the policy viewer and its blocks show a preloader instead
    cy.get('body', { timeout: TIMEOUTS.backend }).should(($body) => {
        expect($body.find('.guardian-loading:visible, .preloader-image:visible').length, 'loading indicators on the page').to.eq(0);
    });
    for (const [selector, text] of Object.entries(replaceText)) {
        cy.get(selector).then(($elements) => $elements.each((_, element) => replaceTextNodes(element, text)));
    }
    for (const selector of [alsoVisible].flat()) {
        cy.get(selector).should('be.visible').then(($extra) => $extra.each((_, element) => element.setAttribute(EXTRA, '')));
    }
    // framing the target resets the scroll of the panels inside it; keepScroll names the ones to put back
    const scrolled = [];
    if (keepScroll) {
        cy.get(target).find(keepScroll).then(($panels) => $panels.each((_, panel) => { scrolled.push([panel, panel.scrollTop]); }));
    }
    cy.document().then((doc) => {
        addStyle(doc, fullPage ? STILL_PAGE_CSS + FULL_PAGE_CSS : STILL_PAGE_CSS);
        settleActiveBars(doc);
    });
    if (target) {
        cy.get(target).should('be.visible').then(($target) => {
            if ($target.length !== 1) {
                throw new Error(`Docs capture "${id}": the target selector matches ${$target.length} elements, expected 1`);
            }
            const element = $target[0];
            const win = element.ownerDocument.defaultView;
            element.setAttribute(TARGET, '');
            if (win.getComputedStyle(element).backgroundColor === 'rgba(0, 0, 0, 0)') {
                element.style.setProperty('background-color', '#fff', 'important');
            }
            addStyle(element.ownerDocument, FRAME_CSS);
            if (inset) {
                element.style.setProperty('padding', `${inset}px`, 'important');
            }
            fitInViewport(id, element, win);
            scrolled.forEach(([scrolledElement, scrollTop]) => { scrolledElement.scrollTop = scrollTop; });
        });
    }
    // drawn last, because the frame moves the layout
    if (highlight) {
        const highlighted = [];
        for (const selector of [highlight].flat()) {
            cy.get(selector).should('be.visible').then(($highlight) => { highlighted.push($highlight); });
        }
        cy.then(() => drawCallout(id, highlighted, step));
    }
    // an OpenLayers map draws its tiles and then its shapes, redraws when the frame resizes it, and animates when it fits
    // them: wait, after the frame, until each map of the capture shows a shape and has not changed for a moment
    const mapState = { fingerprint: null, since: 0 };
    cy.get('body', { timeout: TIMEOUTS.backend }).should(($body) => {
        const scope = target ? $body.find(target) : $body;
        const unmounted = scope.find('.map').toArray().filter((container) => !container.querySelector('.ol-viewport'));
        expect(unmounted.length, 'map containers OpenLayers has not drawn into yet').to.eq(0);
        const viewports = scope.find('.ol-viewport').toArray();
        const undrawn = viewports.filter((viewport) => ![...viewport.querySelectorAll('canvas')].some(hasDrawnShapes));
        expect(undrawn.length, 'maps that show no shape yet').to.eq(0);
        if (!viewports.length) {
            return;
        }
        const fingerprint = viewports.map((viewport) => [...viewport.querySelectorAll('canvas')].map(canvasFingerprint).join(',')).join(';');
        if (fingerprint !== mapState.fingerprint) {
            mapState.fingerprint = fingerprint;
            mapState.since = Date.now();
        }
        expect(Date.now() - mapState.since, 'ms since the maps last changed').to.be.at.least(MAP_SETTLE_MS);
    });
    if (target) {
        // A clip of the viewport, not an element screenshot: that one scrolls the page, which closes an open dropdown.
        cy.document().then((doc) => screenshotClip(id, framedArea(doc), mapAreas(doc), MAP_CAPTURE_ATTEMPTS));
    } else {
        cy.screenshot(id, { capture: 'viewport', overwrite: true });
    }
    cy.document().then(cleanUp);
}
