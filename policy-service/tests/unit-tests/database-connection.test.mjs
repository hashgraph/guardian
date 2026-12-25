import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

describe('policy-service database connection at start', () => {
    for (const file of ['src/app.ts', 'src/api/policy-process.ts']) {
        it(`${file} waits for the database and its indexes`, () => {
            const source = readFileSync(new URL(`../../${file}`, import.meta.url), 'utf8');
            const [, config] = source.match(/Promise\.all\(\[[^]*?\n {4}connectDatabase\(\{\n([^]*?)\n {4}\}\),/) ?? [];
            assert.match(config ?? '', /^ {8}ensureIndexes: true,?$/m);
            assert.doesNotMatch(source, /MikroORM\.init/);
        });
    }
});
