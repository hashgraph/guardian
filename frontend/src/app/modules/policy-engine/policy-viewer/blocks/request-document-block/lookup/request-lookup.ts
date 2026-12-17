/**
 * Pure helpers of the lookup step of the request form: the texts, the mapping and what a draft keeps.
 */

export interface ILookupMappingRow {
    field: string;
    source: string;
}

export interface ILookupData {
    sourceName?: string;
    recordName?: string;
    fixed?: { name: string; value: string }[];
    filters?: { name: string }[];
    mapping?: ILookupMappingRow[];
    /** Labels of the data source fields the mapping copies, in the order of the mapping */
    mappedLabels?: string[];
    columns?: { path: string; label: string }[];
}

export interface ILookupTexts {
    title: string;
    question: string;
    have: string;
    create: string;
    haveHint: string;
    searchHeading: string;
    searchHint: string;
    banner: string;
    tag: string;
    change: string;
    pick: string;
    empty: string;
}

/**
 * All texts of the step, built from the two names, the bindings and the mapping (design 7.2)
 * @param data Data of the addon
 */
export function lookupTexts(data: ILookupData): ILookupTexts {
    const source = data.sourceName || 'the registry';
    const record = data.recordName || 'record';
    const parts: string[] = [];
    if (data.filters?.length) {
        parts.push('Search by ID or name.');
    }
    if (data.mappedLabels?.length) {
        // "Project ID" reads as "project ID" in the middle of a sentence, "ID" stays as it is
        const names = data.mappedLabels.map((label) => /^[A-Z][a-z]/.test(label) ? label[0].toLowerCase() + label.slice(1) : label);
        const list = names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}` : names[0];
        parts.push(`Its ${list} ${names.length > 1 ? 'are' : 'is'} copied into the form.`);
    } else if (data.mapping?.length) {
        parts.push(`Its ${data.mapping.map((row) => row.field).join(', ')} are copied into the form.`);
    }
    return {
        title: source,
        question: `Do you already have this ${record} in ${source}?`,
        have: `I have a ${record} in ${source}`,
        create: `Create a new ${record}`,
        haveHint: parts.join(' '),
        searchHeading: `Find your ${record} in ${source}`,
        searchHint: data.fixed?.length
            ? `Only ${record}s with ${data.fixed.map((item) => `${item.name} ${item.value}`).join(', ')}.`
            : '',
        banner: `Filled from ${source}`,
        tag: `From ${source}`,
        change: `Change ${record}`,
        pick: `Pick a ${record} to continue`,
        empty: `No ${record}s match`
    };
}

/**
 * The values the mapping copies from a record into the form. A field the record does not have is left out.
 * @param item Record of the data source
 * @param mapping Field mapping of the addon
 */
export function applyMapping(item: { fields?: { [path: string]: any } }, mapping: ILookupMappingRow[] | null | undefined): { [field: string]: any } {
    const result: { [field: string]: any } = {};
    for (const row of mapping || []) {
        const value = item?.fields?.[row.source];
        if (value !== undefined && value !== null) {
            result[row.field] = value;
        }
    }
    return result;
}

/**
 * The form fields the mapping fills, in the shape the form takes as its read-only list
 * @param mapping Field mapping of the addon
 */
export function mappedFields(mapping: ILookupMappingRow[] | null | undefined): { name: string }[] {
    return (mapping || []).map((row) => ({ name: row.field }));
}

/**
 * The read-only list of the block together with the mapped fields
 * @param preset Read-only fields of the block
 * @param mapped Mapped fields
 * @param tag Tag shown next to the label of a mapped field
 */
export function mergeReadonly(preset: any[] | null | undefined, mapped: { name: string }[], tag?: string): any[] | null {
    if (!preset?.length && !mapped.length) {
        return preset ?? null;
    }
    const names = new Set((preset || []).map((item) => item.name));
    return [...(preset || []), ...mapped.filter((item) => !names.has(item.name)).map((item) => (tag ? { ...item, tag } : item))];
}

/**
 * Names the record in the banner by the values of the first two result columns
 * @param item Record
 * @param columns Result columns
 * @param readonlyCount How many form fields the record made read-only
 */
export function bannerSummary(item: { fields?: { [path: string]: any } }, columns: { path: string }[] | null | undefined, readonlyCount = 0): string {
    const record = (columns || [])
        .slice(0, 2)
        .map((column) => item?.fields?.[column.path])
        .filter((value) => value !== undefined && value !== null && value !== '')
        .join(' – ');
    const note = readonlyCount ? `${readonlyCount} ${readonlyCount === 1 ? 'field is' : 'fields are'} read-only.` : '';
    return record && note ? `${record}. ${note}` : record || note;
}

/**
 * What a draft keeps of the lookup: which data source filled the form, which fields it copied and the banner
 */
export interface ILookupDraft {
    dataSource: string;
    fields: string[];
    banner: string;
    summary: string;
}

export function lookupDraft(dataSource: string, fields: { name: string }[], banner: string, summary: string): ILookupDraft {
    return { dataSource, fields: fields.map((field) => field.name), banner, summary };
}

/**
 * Reads a stored lookup back: the fields stay read-only and the banner comes back
 * @param stored Value stored in a draft
 */
export function restoreLookupDraft(stored: any): { fields: { name: string }[]; banner: string; summary: string } | null {
    if (!stored || !Array.isArray(stored.fields)) {
        return null;
    }
    return {
        fields: stored.fields.map((name: string) => ({ name })),
        banner: String(stored.banner ?? ''),
        summary: String(stored.summary ?? '')
    };
}
