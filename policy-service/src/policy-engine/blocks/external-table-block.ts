import { DataSourceBlock } from '../helpers/decorators/data-source-block.js';
import { PolicyInputEventType } from '../interfaces/index.js';
import { ChildrenType, ControlType } from '../interfaces/block-about.js';
import { PolicyComponentsUtils } from '../policy-components-utils.js';
import { PolicyUser } from '../policy-user.js';
import { LocationType } from '@guardian/interfaces';
import { IPolicyGetData } from '@policy-engine/policy-engine.interface.js';
import {
    ExternalDataService, errorState, filtersFromQuery, resolveDataSource, sharedExternalDataService, viewFilters
} from '../helpers/external-data-service.js';
import { ExternalDataError } from '@guardian/common/external-data/errors';

const DEFAULT_PAGE_SIZE = 10;

/**
 * External table block: a table of records read from an external API through a data source
 */
@DataSourceBlock({
    blockType: 'externalTableBlock',
    commonBlock: false,
    actionType: LocationType.LOCAL,
    canMock: false,
    about: {
        label: 'External table',
        title: `Add 'External table' Block`,
        post: false,
        get: true,
        children: ChildrenType.None,
        control: ControlType.UI,
        input: [
            PolicyInputEventType.RunEvent,
            PolicyInputEventType.RefreshEvent,
        ],
        output: null,
        defaultEvent: false
    },
    variables: []
})
export class ExternalTableBlock {
    /**
     * Service of requests. Blocks of a policy process share one, so that its cache is shared.
     */
    protected service?: ExternalDataService;

    /**
     * Get block data
     * @param user User
     * @param uuid Block id
     * @param queryParams `filter.<name>`, `page`, `pageSize`, `refresh`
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
            pageSize: this.pageSize(options, query),
            total: 0,
            fetchedAt: null,
            error: null,
            columns: [],
            filters: [],
            showRefresh: !!options?.showRefresh,
            emptyText: options?.emptyText || ''
        };

        const ds = resolveDataSource(ref, options?.dataSource);
        if (!ds) {
            result.error = errorState(new ExternalDataError('invalid-request', 'The data source of the block does not exist'));
            return result;
        }
        const paths = Array.isArray(options.columns) && options.columns.length
            ? options.columns
            : (ds.fields || []).map((field) => field.path);
        result.columns = paths.map((path: string) => ({
            path,
            label: (ds.fields || []).find((field) => field.path === path)?.label || path
        }));
        result.filters = viewFilters(ds, options.parameters);
        const page = Number.parseInt(query.page, 10);
        result.page = Number.isInteger(page) && page > 0 ? page : 1;

        try {
            const service = this.service ?? sharedExternalDataService();
            const answer = await service.execute(ds, options.parameters, {
                filters: filtersFromQuery(query),
                page: result.page,
                pageSize: result.pageSize
            }, { refresh: query.refresh === 'true' || query.refresh === true });
            const { items, total } = service.project(ds, answer.parsed);
            result.items = items;
            result.total = total;
            result.fetchedAt = answer.fetchedAt;
        } catch (error) {
            result.error = errorState(error);
        }
        return result;
    }

    private pageSize(options: any, query: any): number {
        const wanted = Number.parseInt(query.pageSize, 10);
        const configured = Number.parseInt(options?.pageSize, 10);
        if (Number.isInteger(wanted) && wanted > 0) {
            return wanted;
        }
        return Number.isInteger(configured) && configured > 0 ? configured : DEFAULT_PAGE_SIZE;
    }
}
