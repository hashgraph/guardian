// Copies the documentation screenshots of the last docs run (cypress.docs.config.js) into docs/.gitbook/assets and
// puts each one in its page, where cypress/e2e/docs-screenshots/manifest.json says. Running it again with the same
// screenshots changes nothing: an image keeps its file name, and a page that already shows it is left alone.
// Usage: node scripts/docs-screenshots.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const E2E_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ASSETS_DIR = '.gitbook/assets';
const ID_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const LIST_ITEM = /^\s*(?:[-*+]|\d+\.)\s+/;
const BLOCK_START = [LIST_ITEM, /^\s*#{1,6}\s/, /^\s*</, /^\s*\|/, /^\s*```/];

export const DEFAULT_PATHS = {
    docsDir: path.join(E2E_DIR, '..', 'docs'),
    screenshotsDir: path.join(E2E_DIR, 'cypress', 'screenshots', 'docs'),
    manifest: path.join(E2E_DIR, 'cypress', 'e2e', 'docs-screenshots', 'manifest.json'),
};

export const assetName = (id) => `ui-${id}.png`;

const escapeHtml = (text) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export function figureHtml(src, alt, caption = '') {
    return `<figure><img src="${src}" alt="${escapeHtml(alt)}"><figcaption>${escapeHtml(caption)}</figcaption></figure>`;
}

// Inserts `figure` after the paragraph or list item that contains `sentence`, which must appear once in the page.
// In a list item the figure is indented as the item's content, so it stays inside the item.
export function insertFigure(markdown, sentence, figure) {
    const occurrences = markdown.split(sentence).length - 1;
    if (occurrences !== 1) {
        throw new Error(occurrences ? `"${sentence}" appears ${occurrences} times` : `"${sentence}" not found`);
    }
    const lines = markdown.split('\n');
    const start = lines.findIndex((line) => line.includes(sentence));
    if (start < 0) {
        throw new Error(`"${sentence}" not found on a single line`);
    }
    let end = start;
    while (end + 1 < lines.length && lines[end + 1].trim() !== '' && !BLOCK_START.some((pattern) => pattern.test(lines[end + 1]))) {
        end++;
    }
    const indent = ' '.repeat((lines[start].match(LIST_ITEM) ?? lines[start].match(/^\s*/))[0].length);
    const followedByBlank = end + 1 >= lines.length || lines[end + 1] === '';
    lines.splice(end + 1, 0, '', indent + figure, ...(followedByBlank ? [] : ['']));
    return lines.join('\n');
}

// A source ends with the quote of <img src="…">, the parenthesis of ![](…) or the bracket of ![](<…>), the form GitBook
// writes for names with spaces. The name may also be percent-encoded.
const referencesAsset = (line, name) => [name, encodeURI(name)]
    .some((candidate) => ['"', ')', '>'].some((end) => line.includes(`${ASSETS_DIR}/${candidate}${end}`)));

// Removes the lines that show one of the assets (a figure, an <img> or a Markdown image), and one of the two blank
// lines that surrounded each.
export function removeFigures(markdown, names) {
    const lines = markdown.split('\n');
    const removed = [];
    for (const name of names) {
        for (let index = lines.findIndex((line) => isImageLine(line, name)); index >= 0; index = lines.findIndex((line) => isImageLine(line, name))) {
            const blankAround = index > 0 && lines[index - 1] === '' && lines[index + 1] === '';
            lines.splice(index, blankAround ? 2 : 1);
            if (!removed.includes(name)) {
                removed.push(name);
            }
        }
    }
    return { markdown: lines.join('\n'), removed };
}

function isImageLine(line, name) {
    const trimmed = line.trim();
    return ['<figure', '<img', '!['].some((start) => trimmed.startsWith(start)) && referencesAsset(line, name);
}

export function validateManifest(entries, docsDir) {
    const problems = [];
    const counts = new Map();
    for (const entry of entries) {
        counts.set(entry.id, (counts.get(entry.id) ?? 0) + 1);
        if (!ID_PATTERN.test(entry.id ?? '')) {
            problems.push(`"${entry.id}": the id must be lowercase words joined by hyphens`);
        }
        if (!entry.page || !fs.existsSync(path.join(docsDir, entry.page))) {
            problems.push(`"${entry.id}": page ${entry.page} does not exist under ${docsDir}`);
        }
        for (const field of ['after', 'alt']) {
            if (!entry[field]) {
                problems.push(`"${entry.id}": ${field} is required`);
            }
        }
    }
    for (const [id, count] of counts) {
        if (count > 1) {
            problems.push(`"${id}" appears ${count} times`);
        }
    }
    if (problems.length) {
        throw new Error(`Invalid docs screenshot manifest:\n- ${problems.join('\n- ')}`);
    }
}

// Cypress saves the screenshots of a spec under a folder named after it; the id is the file name. The screenshots
// Cypress takes of a failed test end in "(failed).png" and are not documentation.
export function findScreenshots(dir) {
    const screenshots = new Map();
    if (!fs.existsSync(dir)) {
        return screenshots;
    }
    for (const file of fs.readdirSync(dir, { recursive: true })) {
        if (!file.endsWith('.png') || file.endsWith('(failed).png')) {
            continue;
        }
        const id = path.basename(file, '.png');
        if (screenshots.has(id)) {
            throw new Error(`Screenshot "${id}" was captured by more than one spec: ${screenshots.get(id)} and ${path.join(dir, file)}`);
        }
        screenshots.set(id, path.join(dir, file));
    }
    return screenshots;
}

function markdownFiles(docsDir) {
    return fs.readdirSync(docsDir, { recursive: true })
        .filter((file) => file.endsWith('.md') && !file.split(path.sep).includes('.gitbook'));
}

// Every page is computed before any file is written, so a manifest error leaves the docs untouched.
export function syncDocsScreenshots({ docsDir, screenshotsDir, manifest }) {
    const entries = JSON.parse(fs.readFileSync(manifest, 'utf8'));
    validateManifest(entries, docsDir);
    const screenshots = findScreenshots(screenshotsDir);
    const declared = new Set(entries.map((entry) => entry.id));
    const undeclared = [...screenshots.keys()].filter((id) => !declared.has(id));
    if (undeclared.length) {
        throw new Error(`Screenshots ${undeclared.join(', ')} are not in the manifest: add an entry for each`);
    }

    const report = { assetsWritten: [], assetsUnchanged: [], figuresInserted: [], figuresPresent: [], imagesRemoved: [], notCaptured: [], unreferencedAssets: [] };
    const pages = new Map();
    const assets = [];
    for (const entry of entries) {
        const screenshot = screenshots.get(entry.id);
        if (!screenshot) {
            report.notCaptured.push(entry.id);
            continue;
        }
        const name = assetName(entry.id);
        assets.push({ name, screenshot });
        const pagePath = path.join(docsDir, entry.page);
        let markdown = pages.get(entry.page) ?? fs.readFileSync(pagePath, 'utf8');
        const removal = removeFigures(markdown, entry.replaces ?? []);
        markdown = removal.markdown;
        report.imagesRemoved.push(...removal.removed.map((removedName) => `${entry.page}: ${removedName}`));
        if (markdown.split('\n').some((line) => referencesAsset(line, name))) {
            report.figuresPresent.push(entry.id);
        } else {
            const src = path.relative(path.dirname(pagePath), path.join(docsDir, ASSETS_DIR, name)).split(path.sep).join('/');
            try {
                markdown = insertFigure(markdown, entry.after, figureHtml(src, entry.alt, entry.caption));
            } catch (error) {
                throw new Error(`Docs screenshot "${entry.id}" in ${entry.page}: ${error.message}`, { cause: error });
            }
            report.figuresInserted.push(entry.id);
        }
        pages.set(entry.page, markdown);
    }

    for (const { name, screenshot } of assets) {
        const target = path.join(docsDir, ASSETS_DIR, name);
        const image = fs.readFileSync(screenshot);
        if (fs.existsSync(target) && fs.readFileSync(target).equals(image)) {
            report.assetsUnchanged.push(name);
        } else {
            fs.writeFileSync(target, image);
            report.assetsWritten.push(name);
        }
    }
    for (const [page, markdown] of pages) {
        const pagePath = path.join(docsDir, page);
        if (fs.readFileSync(pagePath, 'utf8') !== markdown) {
            fs.writeFileSync(pagePath, markdown);
        }
    }

    const replaced = [...new Set(entries.flatMap((entry) => entry.replaces ?? []))]
        .filter((name) => fs.existsSync(path.join(docsDir, ASSETS_DIR, name)));
    if (replaced.length) {
        const texts = markdownFiles(docsDir).map((file) => fs.readFileSync(path.join(docsDir, file), 'utf8'));
        report.unreferencedAssets = replaced.filter((name) => !texts.some((text) => text.split('\n').some((line) => referencesAsset(line, name))));
    }
    return report;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
    const report = syncDocsScreenshots(DEFAULT_PATHS);
    const sections = [
        ['Images written to docs/.gitbook/assets', report.assetsWritten],
        ['Images unchanged', report.assetsUnchanged],
        ['Figures inserted', report.figuresInserted],
        ['Figures already in their page', report.figuresPresent],
        ['Old images removed from pages', report.imagesRemoved],
        ['Manifest entries without a screenshot in this run', report.notCaptured],
        ['Replaced assets no page uses any more (delete them if nothing else needs them)', report.unreferencedAssets],
    ];
    for (const [title, items] of sections) {
        console.log(`${title}: ${items.length ? `\n  ${items.join('\n  ')}` : 'none'}`);
    }
}
