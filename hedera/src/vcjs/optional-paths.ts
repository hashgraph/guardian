/**
 * Removes the `required` mark of the fields a request block hides by its own conditions,
 * so a document without them still meets the schema.
 *
 * The mark lives in the sub-schema that owns the field, which every entry of a list shares:
 * the caller checks the entries that do show the field itself. A sub-schema used by other
 * fields too is copied for the hidden path, so the other fields keep their required marks.
 * @param schema schema document (a copy: it is changed in place)
 * @param paths dotted paths of the hidden fields, arrays are not marked (`rows.parameters.fy`)
 */
export function makeOptional(schema: any, paths: string[] | null | undefined): void {
    let counter = 0;
    const copyName = (ref: string): string => {
        let name: string;
        do {
            name = `${ref}~optional${++counter}`;
        } while (schema.$defs?.[name]);
        return name;
    };

    // Copy on write: returns the node itself when the path changes nothing
    const optional = (node: any, keys: string[]): any => {
        if (!node || typeof node !== 'object') {
            return node;
        }
        const [key, ...rest] = keys;
        if (!rest.length) {
            if (!Array.isArray(node.required) || !node.required.includes(key)) {
                return node;
            }
            return { ...node, required: node.required.filter((name: string) => name !== key) };
        }
        const property = node.properties?.[key];
        const item = property?.items || property;
        const ref = item?.$ref;
        const owner = ref && schema.$defs?.[ref] ? schema.$defs[ref] : item;
        const changed = optional(owner, rest);
        if (changed === owner) {
            return node;
        }
        let replacement = changed;
        if (owner !== item) {
            const name = copyName(ref);
            schema.$defs[name] = owner.$id ? { ...changed, $id: name } : changed;
            replacement = { ...item, $ref: name };
        }
        return {
            ...node,
            properties: {
                ...node.properties,
                [key]: property.items ? { ...property, items: replacement } : replacement
            }
        };
    };

    for (const path of paths || []) {
        const result = optional(schema, String(path).split('.'));
        if (result !== schema) {
            schema.properties = result.properties;
            schema.required = result.required;
        }
    }
}
