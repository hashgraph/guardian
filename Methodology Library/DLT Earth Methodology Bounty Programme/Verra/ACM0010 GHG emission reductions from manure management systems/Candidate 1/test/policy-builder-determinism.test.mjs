/**
 * Determinism guard for build-policy.mjs output (ACM0010.policy).
 *
 * Behavior: the packaged zip lists systemSchemas/ entries in sorted name
 * order and schemas/ entries longest-IRI-first (then name), regardless of
 * filesystem enumeration order, so rebuilds are byte-stable for a given zlib
 * version (this test asserts entry order in the existing artifact; rebuild
 * equality is proven separately by double-build checks). policy.json stays
 * first, matching the container layout used by repository precedents.
 * The schemas/ order changed 2026-12-13 (parity with VM0010): Guardian's
 * importer remaps schema ids in zip order via global substring RegExp
 * replacement, so a shorter IRI slug replaced before a longer IRI containing
 * it corrupts that IRI and import fails with "Invalid defs" (see
 * load-artifact.test.mjs).
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';

import { SLICE_DIR } from './_artifact.mjs';

function zipEntryNames() {
    const buf = readFileSync(join(SLICE_DIR, 'ACM0010.policy'));
    let eocd = -1;
    for (let i = buf.length - 22; i >= 0; i--) {
        if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
    }
    assert.ok(eocd >= 0, 'policy artifact is not a zip (no EOCD)');
    const count = buf.readUInt16LE(eocd + 10);
    let ptr = buf.readUInt32LE(eocd + 16);
    const names = [];
    for (let i = 0; i < count; i++) {
        assert.equal(buf.readUInt32LE(ptr), 0x02014b50, 'bad central directory header');
        const nameLen = buf.readUInt16LE(ptr + 28);
        const extraLen = buf.readUInt16LE(ptr + 30);
        const commentLen = buf.readUInt16LE(ptr + 32);
        names.push(buf.toString('utf8', ptr + 46, ptr + 46 + nameLen));
        ptr += 46 + nameLen + extraLen + commentLen;
    }
    return names;
}

test('policy.json is the first zip entry', () => {
    assert.equal(zipEntryNames()[0], 'policy.json');
});

test('schemas/ entries are packed longest-IRI-first for deterministic, corruption-free rebuilds', () => {
    const schemas = zipEntryNames().filter((n) => n.startsWith('schemas/'));
    assert.ok(schemas.length > 0, 'no schema entries found');
    const expected = [...schemas].sort((a, b) => (b.length - a.length) || (a < b ? -1 : a > b ? 1 : 0));
    assert.deepEqual(schemas, expected, 'schemas/ entries must be longest-first (Guardian import remapping is substring-unsafe in any other order)');
});

test('systemSchemas/ entries are packed in sorted order', () => {
    const system = zipEntryNames().filter((n) => n.startsWith('systemSchemas/'));
    assert.ok(system.length > 0, 'no system schema entries found');
    assert.deepEqual(system, [...system].sort(), 'systemSchemas/ entries must be sorted for deterministic rebuilds');
});

test('build-policy.mjs rebuilds the committed artifact byte for byte from this folder', () => {
    const artifactPath = join(SLICE_DIR, 'ACM0010.policy');
    const committed = readFileSync(artifactPath);
    const build = spawnSync(process.execPath, [join(SLICE_DIR, 'build-policy.mjs')], { encoding: 'utf8' });
    assert.equal(build.status, 0, `build-policy.mjs failed:\n${build.stderr}`);
    assert.ok(readFileSync(artifactPath).equals(committed), 'the rebuilt ACM0010.policy differs from the committed one');
});
