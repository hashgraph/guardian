/** Test helpers: the calculation library, the packaged scripts and a schema check. */
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { inflateRawSync } from 'node:zlib';

export const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const plain = (value) => JSON.parse(JSON.stringify(value));
export const library = vm.runInNewContext(`${fs.readFileSync(path.join(root, 'src/logic/core.js'), 'utf8')};ACM0010`, { Date });

/** Reads the package without the ZIP code of the build, so that an error there cannot hide itself. */
export function readPackage(buffer = fs.readFileSync(path.join(root, 'ACM0010.policy'))) {
    const files = new Map(); let end = buffer.length - 22;
    while (buffer.readUInt32LE(end) !== 0x06054b50) { end--; }
    let at = buffer.readUInt32LE(end + 16);
    for (let n = buffer.readUInt16LE(end + 10); n > 0; n--) {
        const [method, size, name, extra, comment, start] = [buffer.readUInt16LE(at + 10), buffer.readUInt32LE(at + 20), buffer.readUInt16LE(at + 28), buffer.readUInt16LE(at + 30), buffer.readUInt16LE(at + 32), buffer.readUInt32LE(at + 42)];
        const from = start + 30 + buffer.readUInt16LE(start + 26) + buffer.readUInt16LE(start + 28);
        const data = buffer.subarray(from, from + size);
        files.set(buffer.toString('utf8', at + 46, at + 46 + name), (method === 8 ? inflateRawSync(data) : data).toString('utf8'));
        at += 46 + name + extra + comment;
    }
    return files;
}
export const documentOf = (s) => (typeof s.document === 'string' ? JSON.parse(s.document) : s.document);

/** Runs a customLogicBlock script as Guardian does: `documents`, `sources` and `done`. */
export function runScript(expression, documents, sources = []) {
    let output;
    vm.runInNewContext(expression, { documents: plain(documents), sources: plain(sources), done: (value) => { output = value; }, Date });
    return output === undefined || output === null ? output : plain(output);
}

/** Checks a subject against a schema as Guardian stores it. System fields are added by Guardian and are not checked. */
export function schemaErrors(document, subject) {
    const system = new Set(['@context', 'type', 'id', 'policyId', 'guardianVersion']); const errors = [];
    const check = (s, value, at) => {
        if (s.$ref) { check(document.$defs[s.$ref], value, at); return; }
        if (s.type === 'array') { if (!Array.isArray(value)) { errors.push(`${at} is not a list`); } else { value.forEach((v, i) => check(s.items, v, `${at}/${i}`)); } return; }
        if (s.type === 'object') {
            if (!value || typeof value !== 'object' || Array.isArray(value)) { errors.push(`${at} is not an object`); return; }
            (s.required || []).filter((k) => !system.has(k) && value[k] === undefined).forEach((k) => errors.push(`${at}/${k} is missing`));
            Object.keys(value).forEach((k) => { if (!s.properties[k]) { errors.push(`${at}/${k} is not declared`); } else if (!system.has(k)) { check(s.properties[k], value[k], `${at}/${k}`); } });
            return;
        }
        const kind = s.type === 'integer' ? Number.isInteger(value) : typeof value === s.type && (s.type !== 'number' || Number.isFinite(value));
        if (!kind) { errors.push(`${at} is not a ${s.type}`); }
        if (s.enum && !s.enum.includes(value)) { errors.push(`${at} is not an option`); }
        if (s.format === 'date' && !/^\d{4}-\d{2}-\d{2}$/.test(value)) { errors.push(`${at} is not a date`); }
    };
    check(document, subject, '');
    return errors;
}
