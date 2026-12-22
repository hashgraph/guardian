import { EventBlock } from '../helpers/decorators/index.js';
import { PolicyComponentsUtils } from '../policy-components-utils.js';
import { IPolicyGetData } from '../policy-engine.interface.js';
import { ChildrenType, ControlType } from '../interfaces/block-about.js';
import { PolicyUser } from '../policy-user.js';
import { LocationType } from '@guardian/interfaces';
import {
    ExternalDataService, pageSizeOf, readExternalPage, resolveDataSource, sharedExternalDataService
} from '../helpers/external-data-service.js';

/**
 * External lookup addon: lets the user of a Request block pick a record of a data source and copy its values into
 * the form (the first step of the form)
 */
@EventBlock({
    blockType: 'externalLookupAddon',
    commonBlock: false,
    actionType: LocationType.REMOTE,
    canMock: false,
    about: {
        label: 'External lookup',
        title: `Add 'External lookup' Block`,
        post: false,
        get: true,
        children: ChildrenType.Special,
        control: ControlType.UI,
        input: null,
        output: null,
        defaultEvent: false
    },
    variables: []
})
export class ExternalLookupAddon {
    /**
     * Service of requests. Blocks of a policy process share one, so that its cache is shared.
     */
    protected service?: ExternalDataService;

    /**
     * Get block data
     * @param user User
     * @param uuid Block id
     * @param queryParams `filter.<name>`, `page`, `pageSize`
     */
    async getData(user: PolicyUser, uuid: string, queryParams: any): Promise<IPolicyGetData> {
        const ref = PolicyComponentsUtils.GetBlockRef<any>(this);
        const options = await ref.getOptions(user);
        const query = queryParams || {};
        const result: any = {
            id: ref.uuid,
            blockType: ref.blockType,
            actionType: ref.actionType,
            readonly: (
                ref.actionType === LocationType.REMOTE &&
                user.location === LocationType.REMOTE
            ),
            items: [],
            page: 1,
            pageSize: pageSizeOf(options, query),
            total: 0,
            fetchedAt: null,
            error: null,
            columns: [],
            filters: [],
            fixed: [],
            dataSource: options?.dataSource || '',
            mapping: Array.isArray(options?.mapping) ? options.mapping : [],
            mappedLabels: [],
            sourceName: options?.sourceName || '',
            recordName: options?.recordName || '',
            allowNew: options?.allowNew !== false
        };
        const ds = resolveDataSource(ref, options?.dataSource);
        if (ds) {
            result.fixed = fixedBindings(ds, options.parameters);
            // the step names the copied fields for the user ("Project ID"), not by the names of the form fields
            result.mappedLabels = result.mapping.map((row: any) =>
                (ds.fields || []).find((field) => field.path === row?.source)?.label || row?.field || '');
        }
        await readExternalPage(this.service ?? sharedExternalDataService(), ref, options, query, result);
        return result;
    }
}

/**
 * The parameters the block fixes, for the hint of the search ("Only projects with program VCS")
 */
function fixedBindings(ds: any, bindings: any): { name: string; value: string }[] {
    const fixed: { name: string; value: string }[] = [];
    for (const parameter of ds.parameters || []) {
        const binding = bindings?.[parameter.name];
        const source = binding?.source ?? parameter.mode;
        const value = binding ? binding.value : parameter.value;
        if (source === 'fixed' && value !== undefined && value !== null && value !== '') {
            fixed.push({ name: parameter.label || parameter.name, value: String(value) });
        }
    }
    return fixed;
}
