import { Schema } from '@guardian/interfaces';
import Ajv from 'ajv';

const scalar = (extra = {}) => ({ type: 'string', ...extra });
const locked = () => scalar({ default: 'Verra', $comment: '{"defaultReadOnly":true}' });
const object = properties => ({ type: 'object', properties, required: [], additionalProperties: false });
const ref = name => ({ $ref: name });
const condition = (trigger, target, branch = 'then') => ({
    if: { properties: trigger, required: Object.keys(trigger) },
    [branch]: { properties: target },
});
const nested = (path, leaf) => path.reduceRight((value, key) => ({ [key]: { properties: value } }), leaf);

export function buildDefaultSchema(raw) {
    const defs = {};
    for (const [iri, document] of Object.entries(raw.$defs || {})) {
        const child = new Schema({ iri, uuid: iri.slice(1), document: { ...document, $id: iri, $defs: raw.$defs } });
        if (child.conditions.length !== (document.allOf?.length || 0)) {
            throw new Error(`Fixture lost conditions in ${iri}.`);
        }
        child.update(child.fields, child.conditions);
        defs[iri] = child.document;
    }
    const { allOf, ...plain } = raw;
    const schema = new Schema({ iri: '#NestedDefaults', uuid: 'NestedDefaults', document: { ...plain, $id: '#NestedDefaults', $defs: defs } });
    const conditions = (allOf || []).map(entry => toCondition(schema.fields, entry));
    schema.update(schema.fields, conditions);
    schema.document.$defs = defs;
    const built = new Schema({ iri: schema.iri, uuid: 'NestedDefaults', document: structuredClone(schema.document) });
    if (built.conditions.length !== conditions.length) {
        throw new Error(`Fixture lost conditions: expected ${conditions.length}, parsed ${built.conditions.length}.`);
    }
    return built;
}

function leaves(properties, path = []) {
    return Object.entries(properties || {}).flatMap(([name, value]) => {
        const inner = value?.items?.properties && !value.type && !value.$ref ? value.items.properties
            : value?.properties && !value.type && !value.$ref ? value.properties : null;
        return inner ? leaves(inner, [...path, name]) : [{ path: [...path, name], value }];
    });
}

function resolve(fields, path) {
    let level = fields;
    let field;
    for (const name of path) {
        field = level.find(item => item.name === name);
        level = field?.fields || [];
    }
    if (!field) { throw new Error(`Fixture field not found: ${path.join('.')}`); }
    return field;
}

function toCondition(fields, entry) {
    const [trigger] = leaves(entry.if.properties);
    const branch = name => {
        const items = leaves(entry[name]?.properties);
        return {
            fields: items.filter(item => item.path.length === 1).map(item => resolve(fields, item.path)),
            targets: items.filter(item => item.path.length > 1).map(item => ({ field: { ...resolve(fields, item.path) }, fieldPath: item.path }))
        };
    };
    const then = branch('then');
    const otherwise = branch('else');
    return {
        ifCondition: {
            field: resolve(fields, trigger.path),
            fieldValue: trigger.value.const,
            ...(trigger.path.length > 1 ? { fieldPath: trigger.path } : {})
        },
        thenFields: then.fields, elseFields: otherwise.fields,
        thenTargets: then.targets, elseTargets: otherwise.targets
    };
}

function stamp(fields, value) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) { return; }
    value['@context'] = 'ctx';
    value.type = 'Subject';
    for (const field of fields || []) {
        if (!field.isRef || !value[field.name]) { continue; }
        for (const child of Array.isArray(value[field.name]) ? value[field.name] : [value[field.name]]) {
            stamp(field.fields, child);
        }
    }
}

export function nestedDefaultCases() {
    const cases = [];
    const add = (name, raw, create, value, active = kind => kind === 'project', flagged = true, forbidsInactive = true) => {
        const schema = buildDefaultSchema(raw);
        const ajv = new Ajv({ strict: false, allErrors: true });
        const validate = ajv.compile(schema.document);
        cases.push({ name, schema, active, flagged, value, forbidsInactive, create(kind, incoming) {
            const document = create(kind, incoming);
            stamp(schema.fields, document);
            return document;
        }, validate });
    };
    for (const branch of ['then', 'else']) {
        const child = object({ country: locked(), note: scalar() });
        add(`parent ${branch} target`, { ...object({ kind: scalar(), section: ref('#Section') }),
            $defs: { '#Section': child }, allOf: [condition({ kind: { const: 'project' } },
                nested(['section'], { country: scalar() }), branch)] },
        (kind, incoming) => ({ kind, section: { note: 'kept', ...(incoming === undefined ? {} : { country: incoming }) } }),
        doc => doc.section.country, kind => branch === 'then' ? kind === 'project' : kind !== 'project');
    }
    add('parent target in repeated entries', { ...object({ kind: scalar(), items: { type: 'array', items: ref('#Entry') } }),
        $defs: { '#Entry': object({ country: locked() }) },
        allOf: [condition({ kind: { const: 'project' } }, { items: { items: { properties: { country: scalar() } } } })] },
    (kind, incoming) => ({ kind, items: [0, 1].map(() => incoming === undefined ? {} : { country: incoming }) }),
    doc => doc.items[0].country);
    add('local condition in repeated entries', { ...object({ items: { type: 'array', items: ref('#Entry') } }),
        $defs: { '#Entry': { ...object({ kind: scalar(), country: locked() }),
            allOf: [condition({ kind: { const: 'project' } }, { country: locked() })] } } },
    (kind, incoming) => ({ items: [{ kind, ...(incoming === undefined ? {} : { country: incoming }) }] }),
    doc => doc.items[0].country);
    add('two nested levels', { ...object({ kind: scalar(), a: ref('#Outer') }),
        $defs: { '#Outer': object({ b: ref('#Inner') }), '#Inner': object({ country: locked() }) },
        allOf: [condition({ kind: { const: 'project' } }, nested(['a', 'b'], { country: scalar() }))] },
    (kind, incoming) => ({ kind, a: { b: incoming === undefined ? {} : { country: incoming } } }), doc => doc.a.b.country);
    add('nested trigger and root target', { ...object({ section: ref('#Section'), country: locked() }),
        $defs: { '#Section': object({ kind: scalar() }) },
        allOf: [condition(nested(['section'], { kind: { const: 'project' } }), { country: locked() })] },
    (kind, incoming) => ({ section: { kind }, ...(incoming === undefined ? {} : { country: incoming }) }), doc => doc.country);
    add('nested locked trigger', { ...object({ section: ref('#Section'), country: locked() }),
        $defs: { '#Section': object({ kind: scalar({ default: 'project', $comment: '{"defaultReadOnly":true}' }) }) },
        allOf: [condition(nested(['section'], { kind: { const: 'project' } }), { country: locked() })] },
    (kind, incoming) => ({ section: { kind }, ...(incoming === undefined ? {} : { country: incoming }) }), doc => doc.country, () => true);
    add('conditional container', { ...object({ kind: scalar(), section: ref('#Section') }),
        $defs: { '#Section': object({ country: locked() }) },
        allOf: [condition({ kind: { const: 'project' } }, { section: ref('#Section') })] },
    (kind, incoming) => ({ kind, ...(kind === 'project' || incoming !== undefined
        ? { section: incoming === undefined ? {} : { country: incoming } } : {}) }), doc => doc.section?.country);
    add('parent and local conditions', { ...object({ kind: scalar(), section: ref('#Section') }),
        $defs: { '#Section': { ...object({ enabled: scalar(), country: locked() }),
            allOf: [condition({ enabled: { const: 'yes' } }, { country: locked() })] } },
        allOf: [condition({ kind: { const: 'project' } }, nested(['section'], { country: scalar() }))] },
    (kind, incoming) => ({ kind, section: { enabled: 'yes', ...(incoming === undefined ? {} : { country: incoming }) } }), doc => doc.section.country);
    add('ordinary nested Default', { ...object({ kind: scalar(), section: ref('#Section') }),
        $defs: { '#Section': object({ country: scalar({ default: 'ordinary' }) }) },
        allOf: [condition({ kind: { const: 'project' } }, nested(['section'], { country: scalar() }))] },
    (kind, incoming) => ({ kind, section: incoming === undefined ? {} : { country: incoming } }), doc => doc.section.country,
    kind => kind === 'project', false);
    add('entry-scoped parent trigger through a list', { ...object({ items: { type: 'array', items: ref('#Entry') } }),
        $defs: { '#Entry': object({ kind: scalar(), country: locked() }) },
        allOf: [condition({ items: { properties: { kind: { const: 'project' } } } },
            { items: { properties: { country: scalar() } } })] },
    (kind, incoming) => ({ items: [{ kind, ...(incoming === undefined ? {} : { country: incoming }) }] }), doc => doc.items[0].country, kind => kind === 'project', true, false);
    add('root locked trigger', { ...object({ kind: scalar({ default: 'project', $comment: '{"defaultReadOnly":true}' }), country: locked() }),
        allOf: [condition({ kind: { const: 'project' } }, { country: locked() })] },
    (kind, incoming) => ({ kind, ...(incoming === undefined ? {} : { country: incoming }) }), doc => doc.country, () => true);
    add('closed local condition with open parent', { ...object({ kind: scalar(), section: ref('#Section') }),
        $defs: { '#Section': { ...object({ enabled: scalar(), country: locked() }),
            allOf: [condition({ enabled: { const: 'yes' } }, { country: locked() })] } },
        allOf: [condition({ kind: { const: 'project' } }, nested(['section'], { country: scalar() }))] },
    (kind, incoming) => ({ kind, section: { enabled: 'no', ...(incoming === undefined ? {} : { country: incoming }) } }), doc => doc.section.country, () => false);
    add('nested trigger hidden by another parent condition', { ...object({ kind: scalar(), section: ref('#Section'), country: locked() }),
        $defs: { '#Section': object({ trigger: scalar({ default: 'project', $comment: '{"defaultReadOnly":true}' }) }) },
        allOf: [condition({ kind: { const: 'project' } }, nested(['section'], { trigger: scalar() })),
            condition(nested(['section'], { trigger: { const: 'project' } }), { country: locked() })] },
    (kind, incoming) => ({ kind, section: {}, ...(incoming === undefined ? {} : { country: incoming }) }), doc => doc.country);
    add('paired arrays', { ...object({ sources: { type: 'array', items: ref('#Source') }, targets: { type: 'array', items: ref('#Target') } }),
        $defs: { '#Source': object({ kind: scalar() }), '#Target': object({ country: locked() }) },
        allOf: [condition({ sources: { properties: { kind: { const: 'project' } } } },
            { targets: { properties: { country: scalar() } } })] },
    (kind, incoming) => ({ sources: [{ kind }], targets: [incoming === undefined ? {} : { country: incoming }] }), doc => doc.targets[0].country, () => false, true, false);
    add('list trigger without a target entry', { ...object({ sources: { type: 'array', items: ref('#Source') }, country: locked() }),
        $defs: { '#Source': object({ kind: scalar() }) },
        allOf: [condition({ sources: { properties: { kind: { const: 'project' } } } }, { country: locked() })] },
    (kind, incoming) => ({ sources: [{ kind }], ...(incoming === undefined ? {} : { country: incoming }) }), doc => doc.country, () => false, true, false);
    return cases;
}
