import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

describe('topic-listener-service database connection at start', () => {
    const source = readFileSync(new URL('../src/app.ts', import.meta.url), 'utf8');

    it('waits for the database and its indexes', () => {
        const [, config] = source.match(/Promise\.all\(\[[^]*?\n {4}connectDatabase\(\{\n([^]*?)\n {4}\}\),/) ?? [];
        assert.match(config ?? '', /^ {8}ensureIndexes: true,?$/m);
        assert.doesNotMatch(source, /MikroORM\.init/);
    });
});
