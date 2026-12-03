import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { afterEach, beforeEach, describe, it } from 'node:test';
import { assetName, figureHtml, findScreenshots, insertFigure, removeFigures, syncDocsScreenshots, validateManifest } from './docs-screenshots.mjs';

const require = createRequire(import.meta.url);
const { withDocsWindow } = require('../cypress/tasks/docsBrowser.js');

const PNG = Buffer.from('89504e470d0a1a0a', 'hex');
const FIGURE = '<figure><img src="x.png" alt="X"><figcaption></figcaption></figure>';

describe('figureHtml', () => {
    it('writes a GitBook figure on one line, with alt text and caption escaped', () => {
        assert.equal(figureHtml('../a.png', 'The "Preview" <button>', 'Fees & limits'),
            '<figure><img src="../a.png" alt="The &quot;Preview&quot; &lt;button&gt;"><figcaption>Fees &amp; limits</figcaption></figure>');
    });
});

describe('insertFigure', () => {
    it('puts the figure after the paragraph that contains the sentence, between blank lines', () => {
        const page = 'Intro.\n\nThe form shows the banner. It has a button.\nSecond line of the paragraph.\nThird line.\n\n## Next\n';
        assert.equal(insertFigure(page, 'shows the banner', FIGURE),
            `Intro.\n\nThe form shows the banner. It has a button.\nSecond line of the paragraph.\nThird line.\n\n${FIGURE}\n\n## Next\n`);
    });

    it('indents the figure as the content of the list item that contains the sentence', () => {
        const page = '1. Open the form.\n2. Click **Preview**.\n3. Check the results.\n';
        assert.equal(insertFigure(page, 'Click **Preview**', FIGURE),
            `1. Open the form.\n2. Click **Preview**.\n\n   ${FIGURE}\n\n3. Check the results.\n`);
    });

    it('keeps the indentation of GitBook list items with wider markers and of nested items', () => {
        assert.equal(insertFigure('3.  The dialog opens.\n', 'dialog opens', FIGURE), `3.  The dialog opens.\n\n    ${FIGURE}\n`);
        assert.equal(insertFigure('* Parent\n  * Child item\n* Next\n', 'Child item', FIGURE), `* Parent\n  * Child item\n\n    ${FIGURE}\n\n* Next\n`);
    });

    it('fails when the sentence is missing or appears more than once', () => {
        assert.throws(() => insertFigure('Some text.\n', 'Other text', FIGURE), /not found/);
        assert.throws(() => insertFigure('Click Save.\n\nClick Save.\n', 'Click Save', FIGURE), /2 times/);
    });
});

describe('removeFigures', () => {
    it('removes the figures and images of the given assets with one of the blank lines around them', () => {
        const page = 'Before.\n\n<figure><img src="../../.gitbook/assets/old (1).png" alt=""><figcaption></figcaption></figure>\n\nAfter.\n\n  <img src="../../.gitbook/assets/old2.png" alt="">\n\nEnd.\n';
        const { markdown, removed } = removeFigures(page, ['old (1).png', 'old2.png']);
        assert.equal(markdown, 'Before.\n\nAfter.\n\nEnd.\n');
        assert.deepEqual(removed, ['old (1).png', 'old2.png']);
    });

    it('removes Markdown images, also in the angle-bracket form GitBook writes for names with spaces', () => {
        const page = 'Text.\n\n![](<../../../.gitbook/assets/4 (21).png>)\n\nMore.\n\n![alt](../../.gitbook/assets/plain.png)\n\nEnd.\n';
        const { markdown, removed } = removeFigures(page, ['4 (21).png', 'plain.png']);
        assert.equal(markdown, 'Text.\n\nMore.\n\nEnd.\n');
        assert.deepEqual(removed, ['4 (21).png', 'plain.png']);
    });

    it('leaves images of other assets whose names end the same way', () => {
        const page = '<figure><img src="../.gitbook/assets/bold.png" alt=""><figcaption></figcaption></figure>\n';
        assert.deepEqual(removeFigures(page, ['old.png']), { markdown: page, removed: [] });
    });
});

describe('validateManifest', () => {
    it('lists every invalid entry: id format, duplicates, missing page, missing fields', () => {
        const docsDir = fs.mkdtempSync(path.join(os.tmpdir(), 'docs-manifest-'));
        fs.writeFileSync(path.join(docsDir, 'page.md'), 'Text.\n');
        const entries = [
            { id: 'ok-one', page: 'page.md', after: 'Text.', alt: 'A' },
            { id: 'ok-one', page: 'page.md', after: 'Text.', alt: 'A' },
            { id: 'Bad_Id', page: 'page.md', after: 'Text.', alt: 'A' },
            { id: 'no-page', page: 'missing.md', after: 'Text.', alt: 'A' },
            { id: 'no-alt', page: 'page.md', after: 'Text.' },
        ];
        assert.throws(() => validateManifest(entries, docsDir), (error) => {
            assert.match(error.message, /"ok-one" appears 2 times/);
            assert.match(error.message, /"Bad_Id": the id must be/);
            assert.match(error.message, /"no-page": page missing\.md does not exist/);
            assert.match(error.message, /"no-alt": alt is required/);
            return true;
        });
        fs.rmSync(docsDir, { recursive: true });
    });
});

describe('findScreenshots', () => {
    it('maps the id of each PNG under the folder to its path, and fails on an id captured twice', () => {
        const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'docs-shots-'));
        fs.mkdirSync(path.join(dir, 'a.docs.js'));
        fs.mkdirSync(path.join(dir, 'b.docs.js'));
        fs.writeFileSync(path.join(dir, 'a.docs.js', 'one.png'), PNG);
        fs.writeFileSync(path.join(dir, 'b.docs.js', 'two.png'), PNG);
        assert.deepEqual([...findScreenshots(dir).keys()].sort(), ['one', 'two']);
        fs.writeFileSync(path.join(dir, 'b.docs.js', 'one.png'), PNG);
        assert.throws(() => findScreenshots(dir), /"one" was captured by more than one spec/);
        fs.rmSync(dir, { recursive: true });
    });

    it('finds nothing when no run has saved screenshots yet', () => {
        assert.equal(findScreenshots(path.join(os.tmpdir(), 'no-such-docs-shots')).size, 0);
    });
});

describe('syncDocsScreenshots', () => {
    let root;
    let paths;
    const read = (relative) => fs.readFileSync(path.join(paths.docsDir, relative), 'utf8');
    const writeManifest = (entries) => fs.writeFileSync(paths.manifest, JSON.stringify(entries));

    beforeEach(() => {
        root = fs.mkdtempSync(path.join(os.tmpdir(), 'docs-sync-'));
        paths = { docsDir: path.join(root, 'docs'), screenshotsDir: path.join(root, 'shots'), manifest: path.join(root, 'manifest.json') };
        fs.mkdirSync(path.join(paths.docsDir, '.gitbook', 'assets'), { recursive: true });
        fs.mkdirSync(path.join(paths.docsDir, 'guide', 'forms'), { recursive: true });
        fs.mkdirSync(path.join(paths.screenshotsDir, 'forms.docs.js'), { recursive: true });
        fs.writeFileSync(path.join(paths.docsDir, '.gitbook', 'assets', 'old.png'), PNG);
        fs.writeFileSync(path.join(paths.docsDir, 'guide', 'forms', 'fill.md'),
            '# Fill\n\n1. Click **Preview**.\n\n   <figure><img src="../../.gitbook/assets/old.png" alt=""><figcaption></figcaption></figure>\n2. Done.\n');
        fs.writeFileSync(path.join(paths.screenshotsDir, 'forms.docs.js', 'form-preview.png'), PNG);
    });

    afterEach(() => fs.rmSync(root, { recursive: true }));

    it('copies the PNG, inserts its figure, removes the image it replaces and reports the asset left unreferenced', () => {
        writeManifest([{ id: 'form-preview', page: 'guide/forms/fill.md', after: 'Click **Preview**', alt: 'The Preview button', caption: 'Preview', replaces: ['old.png'] }]);
        const report = syncDocsScreenshots(paths);
        assert.deepEqual(fs.readFileSync(path.join(paths.docsDir, '.gitbook', 'assets', assetName('form-preview'))), PNG);
        assert.equal(read('guide/forms/fill.md'),
            '# Fill\n\n1. Click **Preview**.\n\n   <figure><img src="../../.gitbook/assets/ui-form-preview.png" alt="The Preview button"><figcaption>Preview</figcaption></figure>\n\n2. Done.\n');
        assert.deepEqual(report, {
            assetsWritten: ['ui-form-preview.png'], assetsUnchanged: [], figuresInserted: ['form-preview'], figuresPresent: [],
            imagesRemoved: ['guide/forms/fill.md: old.png'], notCaptured: [], unreferencedAssets: ['old.png'],
        });
    });

    it('changes nothing on a second run with the same screenshots', () => {
        writeManifest([{ id: 'form-preview', page: 'guide/forms/fill.md', after: 'Click **Preview**', alt: 'The Preview button', replaces: ['old.png'] }]);
        syncDocsScreenshots(paths);
        const page = read('guide/forms/fill.md');
        const report = syncDocsScreenshots(paths);
        assert.equal(read('guide/forms/fill.md'), page);
        assert.deepEqual(report.assetsUnchanged, ['ui-form-preview.png']);
        assert.deepEqual(report.figuresPresent, ['form-preview']);
        assert.deepEqual([report.assetsWritten, report.figuresInserted, report.imagesRemoved], [[], [], []]);
    });

    it('leaves the page of an entry that this run did not capture as it is, and lists the entry', () => {
        writeManifest([
            { id: 'form-preview', page: 'guide/forms/fill.md', after: 'Click **Preview**', alt: 'A' },
            { id: 'form-done', page: 'guide/forms/fill.md', after: 'Done.', alt: 'B' },
        ]);
        const report = syncDocsScreenshots(paths);
        assert.deepEqual(report.notCaptured, ['form-done']);
        assert.doesNotMatch(read('guide/forms/fill.md'), /ui-form-done/);
    });

    it('fails on a screenshot that the manifest does not declare, before changing any file', () => {
        writeManifest([]);
        const page = read('guide/forms/fill.md');
        assert.throws(() => syncDocsScreenshots(paths), /form-preview.*not in the manifest/);
        assert.equal(read('guide/forms/fill.md'), page);
        assert.equal(fs.existsSync(path.join(paths.docsDir, '.gitbook', 'assets', assetName('form-preview'))), false);
    });
});

describe('withDocsWindow', () => {
    it('replaces the scale factor and the window size Cypress passes to Chromium', () => {
        const options = withDocsWindow({ family: 'chromium', name: 'chromium' }, { args: ['--a', '--force-device-scale-factor=1', '--window-size=1280,720'] });
        assert.deepEqual(options.args, ['--a', '--force-device-scale-factor=2', '--window-size=1600,1100']);
    });

    it('refuses Electron, which ignores both switches', () => {
        assert.throws(() => withDocsWindow({ family: 'chromium', name: 'electron' }, { args: [] }), /--browser chromium/);
    });
});
