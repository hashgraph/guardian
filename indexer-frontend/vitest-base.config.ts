import { defineConfig } from 'vitest/config';
import type { BrowserCommand } from 'vitest/node';

const moveMouseOutsidePage: BrowserCommand<[]> = async ({ page }) => {
    await page.mouse.move(-1, -1);
};

const ciReporters = [
    'default',
    ['junit', { outputFile: '../test_results/indexer-frontend.xml' }],
    ['github-actions', { jobSummary: { enabled: false } }],
] as const;

export default defineConfig({
    test: {
        restoreMocks: true,
        ...(process.env['GITHUB_ACTIONS'] ? { reporters: [...ciReporters] } : {}),
        browser: {
            viewport: { width: 1280, height: 720 },
            commands: { moveMouseOutsidePage },
        },
    },
});
