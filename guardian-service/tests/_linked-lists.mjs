import { IwaVersion, Schema, SchemaEntity } from '@guardian/interfaces';

export const field = (name, extra = {}) => ({
    name, title: name, description: name, type: 'string', required: false,
    isArray: false, isRef: false, readOnly: false, hidden: false, ...extra
});
const link = (target) => ({ on: ['groups'], field: [target], kind: 'array' });

export const allLinks = [link('answers'), link('params')];

export const brokenLinks = [
    ['a link that is null', null],
    ...['on', 'field'].flatMap((side) => [
        ['a text', 'groups'], ['a number', 5], ['true', true], ['an object', { 0: 'groups' }]
    ].map(([name, value]) => [`"${side}" that is ${name}`, { ...link('answers'), [side]: value }]))
];

export const setLinks = ({ document }, arrayDependencies) => {
    document.$comment = JSON.stringify({ ...JSON.parse(document.$comment), arrayDependencies });
};

export function buildSchema(name, fields, { conditions = [], links = [], version = '', extra = {} } = {}) {
    const schema = new Schema();
    schema.uuid = `uuid-${name.toLowerCase()}`;
    schema.version = version;
    schema.iri = version ? `#${schema.uuid}&${version}` : `#${schema.uuid}`;
    schema.name = name;
    schema.description = name;
    schema.contextURL = `schema:${schema.uuid}`;
    schema.arrayDependencies = links;
    fields.forEach((item, index) => { item.order = index; });
    schema.update(fields, conditions, true);
    const $defs = {};
    for (const { type, isRef, source } of fields) {
        if (isRef) {
            const { $defs: nested, ...document } = source.document;
            Object.assign($defs, nested, { [type]: document });
        }
    }
    return {
        uuid: schema.uuid, iri: schema.iri, name, description: name, version, entity: SchemaEntity.NONE,
        iwaVersion: IwaVersion.V1, contextURL: schema.contextURL,
        fields: schema.fields, document: { ...schema.document, $defs }, ...extra
    };
}

export const reference = (name, source, isArray = true, extra = {}) =>
    field(name, { isRef: true, isArray, type: source.iri, fields: source.fields, source, ...extra });

export const showParam = (answers, params, comparator, names = ['value']) => ({
    ifCondition: {
        field: answers.fields.find((item) => item.name === 'applicable'), fieldValue: 'Yes',
        fieldPath: ['answers', 'applicable'], ...(comparator ? { comparator } : {})
    },
    thenFields: [], elseFields: [], elseTargets: [],
    thenTargets: names.map((name) => ({
        field: params.fields.find((item) => item.name === name), fieldPath: ['params', name]
    }))
});

export function linkedLists({ comparator, links = allLinks, id = (name) => name, version = '', extra = () => ({}) } = {}) {
    const own = (prefix, items) => items.map((item) => ({ ...item, templateFieldId: `${prefix}-${item.name}` }));
    const options = (name, rest = {}) => ({ ...rest, version, extra: extra(name) });
    const groups = buildSchema(id('Groups'), own('groups', [field('title')]), options('Groups'));
    const answers = buildSchema(id('Answers'), own('answers', [field('applicable')]), options('Answers'));
    const params = buildSchema(id('Params'), own('params', [field('note'), field('value')]), options('Params'));
    const lists = own('report', [reference('groups', groups), reference('answers', answers), reference('params', params)]);
    const report = buildSchema(id('Report'), lists, options('Report', {
        links, conditions: [showParam(answers, params, comparator)]
    }));
    return { groups, answers, params, report };
}

export const rows = (schemas) => JSON.parse(JSON.stringify(schemas.map(({ fields, ...row }) => row)));

export const comparators = (row) => new Schema(row, true).conditions
    .flatMap(({ ifCondition }) => ifCondition.AND || ifCondition.OR || [ifCondition])
    .map((predicate) => predicate.comparator);
