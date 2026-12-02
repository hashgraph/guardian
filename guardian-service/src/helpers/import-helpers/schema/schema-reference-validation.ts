import {
    canReadSchema,
    createSchemaReferenceValidator,
    IOwner,
    ISchema,
    schemaFieldDefinitionsChanged,
    SchemaReferenceDocument,
    SchemaReferenceFinding,
    SchemaReferenceValidationRequest,
    SchemaStatus
} from '@guardian/interfaces';

type StoredSchema = Partial<SchemaReferenceDocument> & Pick<ISchema, 'owner' | 'status' | 'active' | 'system'> & {
    id: string;
};

type Candidate = SchemaReferenceDocument & { iri: string; id?: string };

interface SchemaReferenceStore {
    findSchemasByIds(ids: string[]): Promise<StoredSchema[]>;
    findDraftChildren(iris: string[]): Promise<StoredSchema[]>;
    findDraftParents(iris: string[]): Promise<StoredSchema[]>;
    canAccessPolicy(policyId: string): Promise<boolean>;
    findPackage(request: { policyId: string } | { toolId: string }): Promise<{ topicId: string; schemas: StoredSchema[] }>;
    findPackageChildren(iris: string[], topic: string): Promise<StoredSchema[]>;
}

function candidate(schema: Partial<SchemaReferenceDocument> & { id?: string }): Candidate | undefined {
    const iri = schema.iri || schema.document?.$id;
    if (iri && schema.document) { return { ...schema, iri, document: schema.document }; }
}

async function collectDefinitions(roots: StoredSchema[],
    find: (iris: string[]) => Promise<StoredSchema[]>): Promise<StoredSchema[]> {
    const records = new Map<string, StoredSchema>();
    const lookedUp = new Set<string>();
    let pending = roots;
    while (pending.length) {
        const children = new Set<string>();
        for (const record of pending) {
            if (!record.iri || records.has(record.iri)) { continue; }
            records.set(record.iri, record);
            for (const iri of Object.keys(record.document?.$defs ?? {})) {
                children.add(iri);
            }
        }
        const missing = [...children].filter(iri => !records.has(iri) && !lookedUp.has(iri));
        missing.forEach(iri => lookedUp.add(iri));
        pending = missing.length ? await find(missing) : [];
    }
    return [...records.values()];
}

async function validateBatch(schemas: (SchemaReferenceDocument & { id?: string })[], owner: IOwner,
    store: SchemaReferenceStore, validateChildReferences: ReturnType<typeof createSchemaReferenceValidator>): Promise<SchemaReferenceFinding[]> {
    const ids = [...new Set(schemas.flatMap(schema => schema.id ? [schema.id] : []))];
    const previous = new Map((ids.length ? await store.findSchemasByIds(ids) : [])
        .filter(schema => schema.owner === owner.owner).map(schema => [schema.id, schema]));
    if (ids.some(id => !previous.has(id))) { throw new Error('Schema not found.'); }

    const newVersion = schemas.find(schema => schema.id && previous.get(schema.id)?.status === SchemaStatus.PUBLISHED);
    const written = newVersion ? [...schemas.filter(schema => !schema.id), newVersion] : schemas;
    const resolver = new Map<string, Candidate>();
    const outgoing: Candidate[] = [];
    const changed = new Set<string>();

    for (const input of written) {
        const stored = previous.get(input.id);
        const next = candidate({ ...input, iri: stored?.iri || input.iri });
        if (!next || (input !== newVersion && resolver.has(next.iri))) {
            throw new Error('The schema batch contains a duplicate or unidentified schema.');
        }
        outgoing.push(next);
        if (input === newVersion) { continue; }
        resolver.set(next.iri, next);
        if (stored?.document && schemaFieldDefinitionsChanged(stored.document, next.document)) {
            changed.add(next.iri);
        }
    }

    const resolve = (iri: string) => resolver.get(iri)?.document;
    const findings = outgoing.flatMap(parent => {
        const old = previous.get(parent.id);
        const before = old?.status === SchemaStatus.PUBLISHED ? undefined : old?.document ?? parent.document;
        return validateChildReferences(parent, resolve, before);
    });

    if (changed.size) {
        const parents = await store.findDraftParents([...changed]);
        for (const record of parents) {
            if (record.owner !== owner.owner || resolver.has(record.iri)) { continue; }
            const parent = candidate(record);
            if (!parent) { continue; }
            const after = validateChildReferences(parent, resolve, parent.document);
            if (!after.length) { continue; }
            const before = new Map(validateChildReferences(parent).map(item => [item.identity, item.level]));
            findings.push(...after.filter(item => !before.has(item.identity)
                || (item.level === 'error' && before.get(item.identity) === 'warning')));
        }
    }
    return findings;
}

export async function checkSchemaReferences(
    request: SchemaReferenceValidationRequest,
    owner: IOwner,
    store: SchemaReferenceStore
): Promise<SchemaReferenceFinding[]> {
    const validateChildReferences = createSchemaReferenceValidator();
    if ('schemas' in request) { return validateBatch(request.schemas, owner, store, validateChildReferences); }

    if ('schemaId' in request) {
        const [schema] = await store.findSchemasByIds([request.schemaId]);
        const publish = request.action === 'publish';
        if (!schema || (publish ? schema.owner !== owner.owner || schema.status === SchemaStatus.PUBLISHED : !canReadSchema(schema, owner))) {
            throw new Error('Schema not found.');
        }
        const selected = candidate(schema);
        if (!selected) { return []; }
        if (!publish) {
            const parents = await store.findDraftParents([selected.iri]);
            return [...new Map([schema, ...parents.filter(parent => canReadSchema(parent, owner))]
                .map(record => [record.iri, record])).values()].flatMap(record => {
                    const parent = candidate(record);
                    return parent ? validateChildReferences(parent, iri => iri === selected.iri ? selected.document : undefined) : [];
                });
        }

        const records = await collectDefinitions([schema], store.findDraftChildren);
        const drafts = new Map(records.flatMap(record => {
            const item = candidate(record);
            return item ? [[item.iri, item] as const] : [];
        }));
        const resolve = (iri: string) => drafts.get(iri)?.document;
        const findings = [...drafts.values()].flatMap(parent => validateChildReferences(parent, resolve));
        for (const record of await store.findDraftParents([...drafts.keys()])) {
            if (record.owner !== owner.owner || drafts.has(record.iri)) { continue; }
            const parent = candidate(record);
            if (!parent) { continue; }
            findings.push(...validateChildReferences(parent, resolve)
                .filter(finding => finding.relatedIris.some(iri => drafts.has(iri))));
        }
        return findings;
    }

    if ('policyId' in request && !await store.canAccessPolicy(request.policyId)) {
        throw new Error('Policy or tool not found.');
    }
    const { topicId, schemas } = await store.findPackage(request);
    const records = await collectDefinitions(schemas, iris => store.findPackageChildren(iris, topicId));
    const byIri = new Map(records.map(row => [row.iri, row.document]));
    return schemas.flatMap(record => {
        const parent = candidate(record);
        return parent && record.status !== SchemaStatus.PUBLISHED
            ? validateChildReferences(parent, iri => byIri.get(iri)) : [];
    });
}
