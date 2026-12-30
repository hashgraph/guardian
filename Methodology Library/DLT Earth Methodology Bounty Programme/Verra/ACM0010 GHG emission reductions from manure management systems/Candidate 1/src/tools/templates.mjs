/** Reads the program templates and prepares their schemas for the policy. */
import fs from 'node:fs';
import path from 'node:path';
import { uuid } from './schema.mjs';
import { readZip } from './zip.mjs';

const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g;
const VERSION = /(#[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})&[0-9.]+/g;
// Provided by Guardian itself, so never shipped inside a template.
const BUILT_IN = ['#GeoJSON'];
const TEXT = 'https://www.schema.org/text';
const PLACEHOLDER = 'Enter methodology ID and version number';

function clean(node) {
    if (Array.isArray(node)) { node.forEach(clean); }
    else if (node && typeof node === 'object') {
        delete node.templateFieldId;
        Object.values(node).forEach(clean);
    }
}

/** Guardian does not accept "." or ":" in field keys (JSON-LD keywords such as @context are left alone). */
const safeKey = (key) => key.replace(/[.:]/g, '_');

function safeKeys(node) {
    if (Array.isArray(node)) { node.forEach(safeKeys); return; }
    if (!node || typeof node !== 'object') { return; }
    if (node.properties && typeof node.properties === 'object' && !Array.isArray(node.properties)) {
        const renamed = {};
        for (const [key, value] of Object.entries(node.properties)) {
            const next = safeKey(key);
            if (next in renamed) { throw new Error(`Template field keys collide after renaming: ${key}`); }
            renamed[next] = value;
            if (next !== key && value && typeof value.$comment === 'string') {
                const comment = JSON.parse(value.$comment);
                if (comment.term === key) { comment.term = next; }
                if (typeof comment['@id'] === 'string') { comment['@id'] = comment['@id'].replace(key, next); }
                value.$comment = JSON.stringify(comment);
            }
        }
        node.properties = renamed;
    }
    if (Array.isArray(node.required)) { node.required = node.required.map(safeKey); }
    Object.values(node).forEach(safeKeys);
}

export function loadTemplates(namespace, templates, library, here, methodology) {
    return templates.map((t) => {
        const archive = readZip(fs.readFileSync(path.join(t.library ? library : here, t.file)));
        const files = [...archive].filter(([n]) => n.endsWith('.json') && n !== 'schema-template.json' && !n.startsWith('tags/')).sort(([a], [b]) => (a < b ? -1 : 1));
        // The same template can be used by another policy of the registry: give its schemas IDs of their own.
        const rename = (text) => text.replace(VERSION, '$1').replace(UUID, (id) => uuid(`${namespace}/${t.key}/${id}`));
        const root = rename(t.root);
        const schemas = files.map(([, content]) => {
            const source = JSON.parse(content.toString('utf8'));
            if (typeof source.document === 'string') { source.document = JSON.parse(source.document); }
            const s = JSON.parse(rename(JSON.stringify({ uuid: source.iri.slice(1).split('&')[0], iri: source.iri.split('&')[0], name: source.name, description: source.description, entity: source.entity, document: source.document })));
            clean(s.document);
            safeKeys(s.document);
            const text = JSON.stringify(s.document).replaceAll(PLACEHOLDER, methodology);
            const document = JSON.parse(text);
            const isRoot = s.iri === root;
            if (isRoot) {
                const system = (name, title) => ({ title, description: title, readOnly: true, type: 'string', $comment: JSON.stringify({ term: name, '@id': TEXT }) });
                document.properties = {
                    ...document.properties, policyId: system('policyId', 'Policy Id'), ref: system('ref', 'Relationships'), guardianVersion: system('guardianVersion', 'Guardian Version'),
                };
                document.required = [...new Set([...(document.required || []), 'policyId'])];
                document.title = t.title;
            }
            return {
                uuid: s.uuid, iri: s.iri, name: isRoot ? t.title : s.name, description: s.description || '', entity: isRoot ? 'VC' : 'NONE', version: '', status: 'DRAFT', readonly: false, system: false, active: false,
                category: 'POLICY', codeVersion: '1.2.0', defs: Object.keys(document.$defs || {}), document,
            };
        });
        const main = schemas.find((s) => s.iri === root);
        if (!main) { throw new Error(`${t.file} has no schema ${t.root}`); }
        const missing = schemas.flatMap((s) => s.defs).filter((d) => !BUILT_IN.includes(d) && !schemas.some((s) => s.iri === d));
        if (missing.length) { throw new Error(`${t.file} lacks sub-schemas: ${[...new Set(missing)].join(', ')}`); }
        return { ...t, schemaKey: `template-${t.key}`, iri: root, schemas };
    });
}
