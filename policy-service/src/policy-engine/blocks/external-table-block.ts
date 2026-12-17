import { DataSourceBlock } from '../helpers/decorators/data-source-block.js';
import { PolicyInputEventType } from '../interfaces/index.js';
import { ChildrenType, ControlType } from '../interfaces/block-about.js';
import { PolicyComponentsUtils } from '../policy-components-utils.js';
import { PolicyUser } from '../policy-user.js';
import { LocationType } from '@guardian/interfaces';
import { IPolicyGetData } from '@policy-engine/policy-engine.interface.js';
import {
    ExternalDataService, pageSizeOf, readExternalPage, sharedExternalDataService
} from '../helpers/external-data-service.js';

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
            pageSize: pageSizeOf(options, query),
            total: 0,
            fetchedAt: null,
            error: null,
            columns: [],
            filters: [],
            title: typeof options?.title === 'string' ? options.title : '',
            description: typeof options?.description === 'string' ? options.description : '',
            showRefresh: !!options?.showRefresh,
            emptyText: options?.emptyText || ''
        };

        await readExternalPage(this.service ?? sharedExternalDataService(), ref, options, query, result);
        return result;
    }
}
