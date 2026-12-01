/**
 * Removes the `required` mark of the fields a request block hides by its own conditions,
 * so a document without them still meets the schema.
 *
 * The mark lives in the sub-schema that owns the field, which every entry of a list shares:
 * the caller checks the entries that do show the field itself.
 * @param schema schema document (a copy: it is changed in place)
 * @param paths dotted paths of the hidden fields, arrays are not marked (`rows.parameters.fy`)
 */
export function makeOptional(schema: any, paths: string[] | null | undefined): void {
    for (const path of paths || []) {
        makePathOptional(schema, String(path).split('.'));
    }
}

function makePathOptional(schema: any, keys: string[]): void {
    let node = schema;
    for (let index = 0; index < keys.length; index++) {
        const key = keys[index];
        if (!node || typeof node !== 'object') {
            return;
        }
        if (index === keys.length - 1) {
            if (Array.isArray(node.required)) {
                node.required = node.required.filter((name: string) => name !== key);
            }
            return;
        }
        const property = node.properties?.[key];
        const item = property?.items || property;
        const ref = item?.$ref;
        node = ref && schema.$defs?.[ref] ? schema.$defs[ref] : item;
    }
}
