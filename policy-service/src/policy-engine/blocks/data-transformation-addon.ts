import { PolicyComponentsUtils } from '../policy-components-utils.js';
import { IPolicyAddonBlock, IPolicyCalculateBlock, IPolicyDocument, IPolicyEventState } from '../policy-engine.interface.js';
import { ChildrenType, ControlType, PropertyType } from '../interfaces/block-about.js';
import { PolicyUser } from '../policy-user.js';
import { fileURLToPath } from 'node:url';
import { Worker } from 'node:worker_threads';
import { BasicBlock } from '../helpers/decorators/basic-block.js';
import path from 'node:path';
import { LocationType } from '@guardian/interfaces';
import { toPlainIds } from '@guardian/common/helpers/plain-ids';
import { ActionCallback } from '../helpers/decorators/event-callback.js';
import { PolicyInputEventType } from '../interfaces/policy-event-type.js';
import { IPolicyEvent } from '@policy-engine/interfaces/policy-event.js';

const filename = fileURLToPath(import.meta.url);

@BasicBlock({
    blockType: 'dataTransformationAddon',
    commonBlock: true,
    actionType: LocationType.LOCAL,
    canMock: false,
    about: {
        label: 'Data Transformation Addon',
        title: `Add 'Data Transformation' Addon`,
        post: false,
        get: true,
        children: ChildrenType.None,
        control: ControlType.Special,
        input: [
            PolicyInputEventType.GetDataEvent
        ],
        output: null,
        defaultEvent: false,
        properties: [{
            name: 'expression',
            label: 'Expression',
            title: 'Expression',
            type: PropertyType.Code,
            editable: true,
        }]
    },
    variables: []
})
export class DataTransformationAddon {
    async getTransformedData(transformationBlock: IPolicyAddonBlock, user: PolicyUser, data: any) {
        return new Promise<IPolicyDocument | IPolicyDocument[]>(async (resolve, reject) => {
            const importCode = `const [done, user, documents, sources] = arguments;\r\n`;
            const expression = transformationBlock.options.expression || '';

            const sources: IPolicyDocument[] = await this.getSources(user) || [];

            const worker = new Worker(path.join(path.dirname(filename), '..', 'helpers', 'data-transformation-addon-worker.js'), {
                workerData: {
                    execFunc: `${importCode}${expression}`,
                    user,
                    documents: toPlainIds(data),
                    sources: toPlainIds(sources),
                },
            });

            // Release the worker's V8 isolate; without this each invocation leaks ~30 MB.
            const cleanup = () => {
                worker.terminate().catch(() => {
                    // Ignore errors during worker termination
                });
            };
            worker.on('exit', (code) => {
                cleanup();
                if (code !== 0 && code !== null) {
                    reject(new Error(`Data transformation worker exited with code ${code}`));
                }
            });
            const done = async (result: any | any[], final: boolean) => {
                if (!result) {
                    if (final) {
                        cleanup();
                        resolve(null);
                    }
                    return;
                }
                if (final) { cleanup(); }
                resolve(result);
            }

            worker.on('error', (error) => {
                cleanup();
                reject(error);
            });
            worker.on('message', async (result: any) => {
                try {
                    await done(result.result, result.final);
                } catch (error) {
                    cleanup();
                    reject(error);
                }
            });
        });
    }

    async getData(user: PolicyUser, uuid: string, queryParams: any) {
        const ref = PolicyComponentsUtils.GetBlockRef<IPolicyAddonBlock>(this);
        const parentBlock: IPolicyAddonBlock = ref.parent as IPolicyAddonBlock;
        if (parentBlock) {
            const parentData = await parentBlock.getData(user, uuid, queryParams);
            return await this.getTransformedData(ref, user, parentData.data);
        }
    }

    protected async getSources(user: PolicyUser): Promise<any[]> {
        const data = [];
        const ref = PolicyComponentsUtils.GetBlockRef<IPolicyCalculateBlock>(this);
        for (const child of ref.children) {
            if (child.blockClassName === 'SourceAddon') {
                const childData = await (child as IPolicyAddonBlock).getFromSource(user, null);
                for (const item of childData) {
                    data.push(item);
                }
            }
        }
        return data;
    }

    @ActionCallback({
        type: PolicyInputEventType.GetDataEvent
    })
    async startAction(event: IPolicyEvent<IPolicyEventState>) {
        const { user, data } = event;
        const ref = PolicyComponentsUtils.GetBlockRef<IPolicyAddonBlock>(this);
        const id = Array.isArray(data.data) ? data.data[0].id : data.data.id;

        return await this.getData(user, ref.uuid, { filterByUUID: id });
    }
}
