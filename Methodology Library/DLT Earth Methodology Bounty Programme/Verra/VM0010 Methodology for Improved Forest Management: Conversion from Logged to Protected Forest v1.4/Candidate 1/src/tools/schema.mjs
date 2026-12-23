/**
 * Compiles the compact field lists of src/schemas into Guardian schema files.
 *
 * Every nested object is a separate schema referenced with $ref/$defs: Guardian drops the fields of an
 * inline object on import, so an inline object would be neither validated nor shown in the form.
 */
import { createHash } from 'node:crypto';

/** Stable UUID, so that the build is reproducible. */
export function uuid(seed) {
    const h = createHash('sha256').update(seed).digest('hex');
    return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

const TEXT = 'https://www.schema.org/text';
const make = (kind) => (name, title, options = {}) => ({ kind, name, title, ...options });
export const text = make('text');
export const date = make('date');
export const number = make('number');
export const integer = make('integer');
export const bool = make('bool');
export const choice = (name, title, values, options = {}) => ({ kind: 'choice', name, title, values, ...options });
export const group = (name, title, schema, options = {}) => ({ kind: 'group', name, title, schema, ...options });
export const many = (name, title, schema, options = {}) => ({ kind: 'group', name, title, schema, array: true, ...options });
export const numbers = (name, title, options = {}) => ({ kind: 'number', name, title, array: true, ...options });
/** All fields are required unless `optional: true`. */
export const schema = (key, name, description, fields, options = {}) => ({ key, name, description, fields, ...options });

const system = () => ({
    '@context': { oneOf: [{ type: 'string' }, { type: 'array', items: { type: 'string' } }], readOnly: true },
    type: { oneOf: [{ type: 'string' }, { type: 'array', items: { type: 'string' } }], readOnly: true },
    id: { type: 'string', readOnly: true },
});

export function compile(namespace, roots) {
    const iri = (s) => `#${uuid(`${namespace}/${s.key}`)}`;
    const found = new Map();
    const collect = (s) => {
        if (found.has(s.key)) {
            if (found.get(s.key) !== s) { throw new Error(`two schemas share the key ${s.key}`); }
            return;
        }
        found.set(s.key, s);
        s.fields.filter((f) => f.kind === 'group').forEach((f) => collect(f.schema));
    };
    roots.forEach(collect);

    const body = (s) => {
        const properties = system();
        const required = ['@context', 'type'];
        if (s.root) {
            properties.policyId = { title: 'Policy Id', description: 'Policy Id', readOnly: true, type: 'string', $comment: JSON.stringify({ term: 'policyId', '@id': TEXT }) };
            properties.ref = { title: 'Relationships', description: 'Relationships', readOnly: true, type: 'string', $comment: JSON.stringify({ term: 'ref', '@id': TEXT }) };
            properties.guardianVersion = { title: 'Guardian Version', description: 'Guardian Version', readOnly: true, type: 'string', $comment: JSON.stringify({ term: 'guardianVersion', '@id': TEXT }) };
            required.push('policyId');
        }
        const names = new Set(['@context', 'type', 'id', 'policyId', 'ref', 'guardianVersion']);
        s.fields.forEach((f, orderPosition) => {
            if (names.has(f.name)) { throw new Error(`${s.key}.${f.name} is reserved or used twice`); }
            names.add(f.name);
            const target = f.kind === 'group' ? iri(f.schema) : null;
            const comment = { term: f.name, '@id': target ? `schema:${iri(s).slice(1)}${target}` : TEXT, orderPosition };
            let value;
            if (f.kind === 'group') { value = { $ref: target }; }
            else if (f.kind === 'choice') { value = { type: 'string', enum: f.values }; comment.customType = 'enum'; }
            else if (f.kind === 'date') { value = { type: 'string', format: 'date' }; }
            else if (f.kind === 'bool') { value = { type: 'boolean' }; }
            else { value = { type: f.kind === 'text' ? 'string' : f.kind }; }
            if (f.unit) { comment.unit = f.unit; comment.unitSystem = 'postfix'; }
            properties[f.name] = {
                title: f.title, // Guardian shows the description of a group as the name of its section.
                description: f.help && f.kind !== 'group' ? `${f.title}. ${f.help}` : f.title, readOnly: !!f.readOnly,
                ...(f.array ? { type: 'array', items: value } : value), $comment: JSON.stringify(comment),
            };
            if (!f.optional) { required.push(f.name); }
        });
        return {
            $id: iri(s), $comment: JSON.stringify({ term: iri(s).slice(1), '@id': `schema:${iri(s).slice(1)}${iri(s)}` }),
            title: s.name, description: s.description, type: 'object', properties, required, additionalProperties: false,
        };
    };
    const reachable = (s, set = new Set()) => {
        s.fields.filter((f) => f.kind === 'group').forEach((f) => { if (!set.has(f.schema)) { set.add(f.schema); reachable(f.schema, set); } });
        return set;
    };
    return [...found.values()].map((s) => {
        const document = body(s);
        const defs = [...reachable(s)];
        document.$defs = Object.fromEntries(defs.map((d) => [iri(d), body(d)]));
        const id = iri(s);
        return {
            key: s.key, uuid: id.slice(1), iri: id, name: s.name, description: s.description, entity: s.root ? 'VC' : 'NONE',
            version: '', status: 'DRAFT', readonly: false, system: false, active: false, category: 'POLICY', codeVersion: '1.2.0',
            defs: defs.map(iri), document,
        };
    });
}
