import { findPreviewScriptFields } from '../helpers/preview-script-fields.js';
import { Worker } from 'node:worker_threads';
import path from 'node:path';
import { ActionCallback, BasicBlock } from '../helpers/decorators/index.js';
import { CatchErrors } from '../helpers/decorators/catch-errors.js';
import { PolicyComponentsUtils } from '../policy-components-utils.js';
import { IPolicyAddonBlock, IPolicyCalculateBlock, IPolicyDocument, IPolicyEventState } from '../policy-engine.interface.js';
import { VcHelper } from '@guardian/hedera/vc-helper';
import { ArtifactType, LocationType, Schema, SchemaHelper, ScriptLanguageOption } from '@guardian/interfaces';
import { IPolicyEvent, PolicyInputEventType, PolicyOutputEventType } from '../interfaces/index.js';
import { ChildrenType, ControlType, PropertyType } from '../interfaces/block-about.js';
import { PolicyUser } from '../policy-user.js';
import { PolicyUtils } from '../helpers/utils.js';
import { ExternalDocuments, ExternalEvent, ExternalEventType } from '../interfaces/external-event.js';
import { fileURLToPath } from 'node:url';
import { PolicyActionsUtils } from '../policy-actions/utils.js';
import { IGenerateDidBatch } from '../policy-actions/generate-did.js';
import { BlockActionError } from '../errors/index.js';
import { collectTablesPack, hydrateTablesInObject, loadFileTextById } from '../helpers/table-field.js';
import { toPlainIds } from '@guardian/common/helpers/plain-ids';
import { isPlainObject } from '@guardian/common/helpers/table-csv';
import { deleteTableOutputFiles, IStoredTable } from '../helpers/table-output-store.js';
import { hasTableOutputValue, storeSchemaTableOutputs } from '../helpers/schema-table-output.js';
import { RecordActionStep } from '../record-action-step.js';
import { buildSandboxWorkerEnv } from '../helpers/workers/sandbox-worker-env.js';
import {
    PreviewScope,
    assertPreviewCalculationResult,
    getPreviewChangedPaths,
    getPreviewComputed,
    getPreviewDocumentSchema,
    getPreviewSubject,
    isPreviewComputedRead,
    keepPreviewDocumentOrigins,
    getPreviewCopyTargets,
    normalizePreviewPath,
    recoverPreviewCopiedFields,
    resolvePreviewDocumentRead,
    setPreviewComputed,
    setPreviewDocumentSchema
} from '../helpers/preview.js';
import {
    collectPreviewNonFiniteNames,
    IPreviewCopyDiagnosis,
    IPreviewCopyTarget,
    isPreviewFieldFailure,
    isPreviewFiniteResult
} from '../helpers/workers/preview-copy-diagnosis.js';
import type { IPreviewWriteRecord } from '../helpers/workers/preview-read-tracker.js';
import { isPythonSandboxDisabled, PYTHON_DISABLED_MESSAGE } from '../helpers/workers/python-sandbox-mode.js';

const filename = fileURLToPath(import.meta.url);

interface IMetadata {
    owner: PolicyUser;
    relayerAccount: string;
    id: string;
    reference: string;
    accounts: any;
    tokens: any;
    relationships: any[];
    issuer: string;
    // didDocument: HederaDidDocument;
}

/**
 * Custom logic block
 */
@BasicBlock({
    blockType: 'customLogicBlock',
    commonBlock: true,
    actionType: LocationType.REMOTE,
    canMock: false,
    about: {
        label: 'Custom Logic',
        title: `Add 'Custom Logic' Block`,
        post: false,
        get: false,
        children: ChildrenType.Special,
        control: ControlType.Server,
        input: [
            PolicyInputEventType.RunEvent
        ],
        output: [
            PolicyOutputEventType.RunEvent,
            PolicyOutputEventType.RefreshEvent,
            PolicyOutputEventType.ErrorEvent
        ],
        defaultEvent: true,
        properties: [
            {
                name: 'unsigned',
                label: 'Unsigned VC',
                title: 'Unsigned document',
                type: PropertyType.Checkbox,
                editable: true
            },
            {
                name: 'passOriginal',
                label: 'Pass original',
                title: 'Pass original document',
                type: PropertyType.Checkbox,
                editable: true
            },
            {
                name: 'selectedScriptLanguage',
                label: 'Script Language',
                title: 'Select script language',
                type: PropertyType.Select,
                editable: true,
                items: [
                    {
                        label: 'JavaScript',
                        value: ScriptLanguageOption.JAVASCRIPT
                    },
                    {
                        label: 'Python',
                        value: ScriptLanguageOption.PYTHON
                    }
                ],
                default: 'javascript'
            }
        ]
    },
    variables: [
        { path: 'options.outputSchema', alias: 'schema', type: 'Schema' }
    ]
})
export class CustomLogicBlock {
    /**
     * After init callback
     */
    public afterInit() {
        // console.log('Custom logic block');
    }

    /**
     * Action callback
     * @event PolicyEventType.Run
     * @param {IPolicyEvent} event
     */
    @ActionCallback({
        output: [
            PolicyOutputEventType.RunEvent,
            PolicyOutputEventType.RefreshEvent,
            PolicyOutputEventType.ErrorEvent
        ]
    })
    @CatchErrors()
    public async runAction(event: IPolicyEvent<IPolicyEventState>) {
        const ref = PolicyComponentsUtils.GetBlockRef<IPolicyCalculateBlock>(this);

        // This block has no UI, so whenever it finishes without handing work to the next
        // child, the enclosing step must not be left pointing at it.
        const unparkParentStep = async () => {
            const parent = ref.parent as any;
            if (parent?.blockType === 'interfaceStepBlock' && typeof parent.unparkStalledChild === 'function') {
                try {
                    await parent.unparkStalledChild(event.user, ref, event.actionStatus);
                } catch (unparkError) {
                    ref.error(`unparkStalledChild failed: ${PolicyUtils.getErrorMessage(unparkError)}`);
                }
            }
        };

        try {
            const triggerEvents = async (documents: IPolicyDocument | IPolicyDocument[]) => {
                if (!documents) {
                    if (event.actionStatus?.preview) {
                        return;
                    }
                    // An empty result is a legitimate script outcome (`done(null)`, or a bare
                    // `return` when a source lookup misses), but it must not silently kill the
                    // workflow. Skipping every event left an interfaceStepBlock parked on this
                    // non-UI block with nothing to render, so the viewer showed "This step isn't
                    // available to you right now" forever. Nothing goes downstream (still no
                    // RunEvent), but refresh the viewer and tell the step the chain ended here.
                    ref.warn('custom logic returned an empty result; nothing passed downstream');
                    await unparkParentStep();
                    await ref.triggerEvents(PolicyOutputEventType.RefreshEvent, event.user, event.data, event.actionStatus);
                    return;
                }
                const outData: IPolicyEventState = { ...event.data, data: documents };
                // event.actionStatus.saveResult(event.data);

                await ref.triggerEvents(PolicyOutputEventType.RunEvent, event.user, outData, event.actionStatus);
                await ref.triggerEvents(PolicyOutputEventType.ReleaseEvent, event.user, null, event.actionStatus);
                await ref.triggerEvents(PolicyOutputEventType.RefreshEvent, event.user, outData, event.actionStatus);
                PolicyComponentsUtils.ExternalEventFn(new ExternalEvent(ExternalEventType.Run, ref, event?.user, {
                    documents: ExternalDocuments(outData?.data)
                }));
            }
            await this.execute(event.data, event.user, triggerEvents, event?.user?.userId, event.actionStatus);
            ref.backup();
        } catch (error) {
            if (event.actionStatus?.preview) {
                event.actionStatus.addError(error, ref.blockType);
                if (!event.actionStatus.getPreviewSource()?.discovery) {
                    await ref.triggerEvents(PolicyOutputEventType.ErrorEvent, event.user, event.data, event.actionStatus);
                }
                return event.data;
            }
            const message = PolicyUtils.getErrorMessage(error);
            ref.error(message);
            // Also surface to the UI: this local catch pre-empts @CatchErrors, which would
            // otherwise broadcast the failure via BlockErrorFn. Without it the error is logged only.
            PolicyComponentsUtils.BlockErrorFn(ref.blockType, message, event.user)
                .catch((broadcastError) => ref.error(PolicyUtils.getErrorMessage(broadcastError)));
            ref.triggerEvents(PolicyOutputEventType.ErrorEvent, event.user, event.data, event.actionStatus);
            // Surfacing the error still left the step parked here, so the user got a toast
            // *and* a permanent "step isn't available" screen. Rewind as well.
            await unparkParentStep();
        }

        return event.data;
    }

    /**
     * Get sources
     * @param user
     * @param globalFilters
     * @protected
     */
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

    /**
     * Execute logic
     * @param state
     * @param user
     * @param triggerEvents
     * @param userId
     */
    execute(
        state: IPolicyEventState,
        user: PolicyUser,
        triggerEvents: (documents: IPolicyDocument | IPolicyDocument[]) => void,
        userId: string | null,
        actionStatus: RecordActionStep
    ): Promise<IPolicyDocument | IPolicyDocument[]> {
        return new Promise<IPolicyDocument | IPolicyDocument[]>(async (resolve, reject) => {
            let settled = false;
            // Set synchronously when a terminal 'complete' message starts being handled, so
            // the worker 'exit' fallback below does not race the in-progress completion.
            let finalizing = false;
            const safeResolve = (value: any) => {
                if (!settled) {
                    settled = true;
                    resolve(value);
                }
            };
            const safeReject = (err: any) => {
                if (!settled) {
                    settled = true;
                    reject(err);
                }
            };
            try {
                const ref = PolicyComponentsUtils.GetBlockRef<IPolicyCalculateBlock>(this);
                const options = await ref.getOptions(user);

                let documents: IPolicyDocument[];
                if (Array.isArray(state.data)) {
                    documents = state.data;
                } else {
                    documents = [state.data];
                }

                let metadata: IMetadata;
                if (options.unsigned) {
                    metadata = null;
                } else {
                    if (!documents || !documents.length) {
                        throw new BlockActionError('Invalid input VC', ref.blockType, ref.uuid);
                    }
                    metadata = await this.aggregateMetadata(documents, user, ref, userId);
                }
                let readDocuments = documents;
                const didBatch: IGenerateDidBatch = {};
                const scriptReads = new Set<string>();
                const scriptWrites: { path: string; document: number | null }[] = [];
                const scriptSources = new Map<unknown, number>();
                const done = async (result: any | any[], final: boolean) => {
                    if (actionStatus?.preview && !actionStatus.getPreviewSource()?.discovery) {
                        assertPreviewCalculationResult(result);
                    }
                    if (!result) {
                        await triggerEvents(null);
                        if (final) {
                            try {
                                disposeTables();
                            } catch {
                                //
                            }

                            safeResolve(null);
                        }
                        return;
                    }
                    const createItem = async (json: any): Promise<IPolicyDocument> => {
                        if (options.passOriginal) {
                            return json;
                        }
                        if (options.unsigned) {
                            return await this.createUnsignedDocument(json, ref, actionStatus?.id);
                        } else {
                            return await this.createDocument(json, metadata, ref, userId, actionStatus?.id, user, didBatch);
                        }
                    }
                    const storedTables: IStoredTable[] = [];
                    const processing = async (json: any): Promise<IPolicyDocument> => {
                        await this.storeResultTables(ref, options, json, userId, storedTables, !!actionStatus?.preview);
                        const item = await createItem(json);
                        if (!actionStatus?.preview) {
                            return item;
                        }
                        const found = scriptSources.get(json) ?? -1;
                        const source = found >= 0 ? readDocuments[found] : documents[documents.length === 1 ? 0 : -1];
                        if (found >= 0) {
                            keepPreviewDocumentOrigins(source, item);
                        }
                        if (options.passOriginal) {
                            const schemas = new Set((source ? [source] : documents).map(getPreviewDocumentSchema));
                            setPreviewDocumentSchema(item, schemas.size === 1 ? [...schemas][0] : null);
                        } else if (options.unsigned) {
                            setPreviewDocumentSchema(item, options.outputSchema);
                        }
                        const output = options.passOriginal ? getPreviewSubject(json) : json;
                        const reads = scriptSources.has(json) && found < 0 && !options.passOriginal ? scriptReads : null;
                        return setPreviewComputed(item, [
                            ...getPreviewComputed(source),
                            ...scriptWrites.filter((write) => found >= 0 && write.document === found).map((write) => write.path),
                            ...getPreviewChangedPaths(source ? getPreviewSubject(source) : output, output, reads)
                        ]);
                    }
                    let items: IPolicyDocument | IPolicyDocument[];
                    try {
                        items = Array.isArray(result)
                            ? await this.processItems(result, processing, ref)
                            : await processing(result);
                    } catch (error) {
                        await deleteTableOutputFiles(ref, storedTables);
                        throw error;
                    }
                    await triggerEvents(items);
                    if (final) {
                        try {
                            disposeTables();
                        } catch {
                            return safeResolve(items);
                        }
                        safeResolve(items);
                    }
                }

                const files = Array.isArray(options.artifacts) ? options.artifacts : [];
                const execCodeArtifacts = files.filter((file: any) => file.type === ArtifactType.EXECUTABLE_CODE);
                let execCode = '';
                for (const execCodeArtifact of execCodeArtifacts) { // todo for python???
                    const artifactFile = await PolicyUtils.getArtifactFile(ref, execCodeArtifact.uuid);
                    execCode += artifactFile;
                }

                const artifacts = [];
                const jsonArtifacts = files.filter((file: any) => file.type === ArtifactType.JSON);
                for (const jsonArtifact of jsonArtifacts) {
                    const artifactFile = await PolicyUtils.getArtifactFile(ref, jsonArtifact.uuid);
                    artifacts.push(JSON.parse(artifactFile));
                }

                const sources: IPolicyDocument[] = await this.getSources(user);
                if (actionStatus?.preview) {
                    readDocuments = [...documents, ...sources];
                }

                const context = await ref.debugContext({ documents, sources });

                const disposeTables = await hydrateTablesInObject(
                    context.documents,
                    async (fileId: string) => loadFileTextById(ref, fileId),
                );

                const tablesPack: Record<string, { rows: any[]; columnKeys: string[] }> = {};

                collectTablesPack(context.documents, tablesPack);

                const expression = options.expression || '';
                const previewSource = actionStatus?.preview ? actionStatus.getPreviewSource() : null;
                const addScriptFields = (data: any) => {
                    if (!previewSource || !Array.isArray(data?.sites)) {
                        return;
                    }
                    const form = readDocuments.some((document) => [previewSource.schema, null].includes(getPreviewDocumentSchema(document)));
                    const fields = findPreviewScriptFields(`${execCode}${expression}`, data.sites, data.unexecuted || [], previewSource.schema, form ? previewSource.paths : []);
                    for (const read of fields) {
                        const document = typeof read.document === 'number' ? readDocuments[read.document] : undefined;
                        const origin = document
                            ? resolvePreviewDocumentRead(document, read.fullPath ?? read.path)
                            : !isPreviewComputedRead(documents, read.schema, read.path) ? { schema: read.schema, path: read.fullPath ?? read.path } : null;
                        if (origin) {
                            actionStatus.addPreviewRead(origin.schema, origin.path);
                        }
                    }
                };
                if (options.selectedScriptLanguage === ScriptLanguageOption.PYTHON) {
                    if (isPythonSandboxDisabled()) {
                        try { disposeTables(); } catch { /* */ }
                        safeReject(new Error(PYTHON_DISABLED_MESSAGE));
                        return;
                    }

                    const pythonWorkerData = {
                        execFunc: `${execCode}${expression}`,
                        user,
                        artifacts,
                        documents: context.documents,
                        sources: context.sources,
                        tablesPack
                    };

                    const pythonTimeoutMs = parseInt(process.env.PYTHON_SANDBOX_TIMEOUT_MS, 10);
                    if (!Number.isFinite(pythonTimeoutMs) || pythonTimeoutMs <= 0) {
                        safeReject(new Error('PYTHON_SANDBOX_TIMEOUT_MS is not configured (must be a positive integer)'));
                        return;
                    }

                    if (process.env.PYTHON_SANDBOX_MODE === 'docker') {
                        const { runPythonInDocker } = await import('../helpers/workers/custom-logic-python-docker-worker.js');
                        try {
                            const pendingDones: Promise<void>[] = [];
                            await runPythonInDocker(pythonWorkerData, {
                                onDone: (result, final) => {
                                    pendingDones.push(done(result, final).catch(safeReject));
                                },
                                onDebug: (result) => {
                                    ref.debug(result);
                                }
                            });
                            // Wait for all done() calls to complete before resolving
                            if (pendingDones.length > 0) {
                                await Promise.all(pendingDones);
                            } else {
                                try { disposeTables(); } catch { /* */ }
                                safeResolve(null);
                            }
                        } catch (error) {
                            try { disposeTables(); } catch { /* */ }
                            safeReject(error);
                        }
                    } else {
                        // Give the worker an explicit minimal env instead of inheriting the
                        // full process environment. The worker reads nothing from process.env;
                        // these keys cover Node/pyodide runtime needs.
                        const sandboxEnv = buildSandboxWorkerEnv();

                        // Cap the pyodide worker's heap (MB) so a misbehaving script can't exhaust
                        // host memory. Env-tunable; the default is conservative.
                        const parsedHeapMb = parseInt(process.env.PYTHON_SANDBOX_HEAP_MB, 10);
                        const maxOldGenerationSizeMb = Number.isFinite(parsedHeapMb) && parsedHeapMb > 0
                            ? parsedHeapMb
                            : 512;

                        const worker = new Worker(
                            path.join(path.dirname(filename), '..', 'helpers', 'workers', 'custom-logic-python-worker.js'),
                            {
                                workerData: toPlainIds(pythonWorkerData),
                                env: sandboxEnv,
                                resourceLimits: { maxOldGenerationSizeMb }
                            });

                        const pendingDones: Promise<void>[] = [];

                        // Timeout for Pyodide worker
                        const workerTimer = setTimeout(() => {
                            worker.terminate();
                            safeReject(new Error('Python sandbox execution timed out'));
                        }, pythonTimeoutMs);

                        worker.on('exit', async (code) => {
                            clearTimeout(workerTimer);
                            // Fallback only: normal completion is handled by the 'complete'
                            // message below. Reaching here unsettled means the worker died
                            // without sending a terminal message (crash, OOM heap cap, terminate).
                            if (settled || finalizing) {
                                // A terminal message already drove resolution; just make sure
                                // tables are released (e.g. the python-error path doesn't dispose).
                                try { disposeTables(); } catch { /* */ }
                                return;
                            }
                            if (pendingDones.length > 0) {
                                try { await Promise.all(pendingDones); } catch { /* already handled */ }
                            } else {
                                try { disposeTables(); } catch { /* */ }
                            }
                            if (code !== 0 && code !== null) {
                                safeReject(new Error(`Python worker exited with code ${code}`));
                            } else {
                                safeResolve(null);
                            }
                        });
                        worker.on('error', (error) => {
                            clearTimeout(workerTimer);
                            try { disposeTables(); } catch { /* */ }
                            safeReject(error);
                        });
                        worker.on('message', async (data) => {
                            if (data?.error) {
                                clearTimeout(workerTimer);
                                safeReject(new Error(data.error));
                                return;
                            }
                            // Terminal sentinel: every done/debug message preceding it on this
                            // FIFO channel has already been handled, so awaiting pendingDones
                            // here drains them all before we dispose and resolve. disposeTables
                            // is idempotent, so calling it here (a final done() may have already
                            // disposed) is safe; safeResolve(null) is a no-op once a done() with
                            // final=true has resolved with its result.
                            if (data?.type === 'complete') {
                                finalizing = true;
                                clearTimeout(workerTimer);
                                if (pendingDones.length > 0) {
                                    try { await Promise.all(pendingDones); } catch { /* already handled */ }
                                }
                                try { disposeTables(); } catch { /* */ }
                                safeResolve(null);
                                return;
                            }
                            try {
                                if (data?.type === 'done') {
                                    pendingDones.push(done(data.result, data.final).catch(safeReject));
                                }
                                if (data?.type === 'debug') {
                                    ref.debug(data.result);
                                }
                            } catch (error) {
                                clearTimeout(workerTimer);
                                safeReject(error);
                            }
                        });
                    }
                } else {
                    const workerFile = path.join(path.dirname(filename), '..', 'helpers', 'workers', 'custom-logic-worker.js');
                    const workerData = {
                        execFunc: `${execCode}${expression}`,
                        user,
                        artifacts,
                        documents: toPlainIds(context.documents),
                        sources: toPlainIds(context.sources),
                        tablesPack,
                        trackReads: !!actionStatus?.preview,
                        schemas: actionStatus?.preview
                            ? readDocuments.map(getPreviewDocumentSchema)
                            : []
                    };
                    const enumerated: IPreviewWriteRecord[] = [];
                    const diagnose = (targets: IPreviewCopyTarget[]) => new Promise<IPreviewCopyDiagnosis | null>((resolveDiagnosis) => {
                        const diagnostic = new Worker(workerFile, { workerData: { ...workerData, diagnose: targets }, env: buildSandboxWorkerEnv() });
                        const finish = (value: IPreviewCopyDiagnosis | null) => {
                            clearTimeout(timer);
                            diagnostic.terminate().catch(() => undefined);
                            resolveDiagnosis(value);
                        };
                        const timer = setTimeout(() => finish(null), 30000);
                        diagnostic.on('message', (message) => {
                            if (message?.type === 'diagnosis') {
                                finish(message.diagnosis);
                            }
                        });
                        diagnostic.on('error', () => finish(null));
                        diagnostic.on('exit', () => finish(null));
                    });
                    let recovering = false;
                    const fail = async (error: unknown, fieldFailure: boolean, outputs: string[] = []) => {
                        recovering = true;
                        if (actionStatus?.preview && fieldFailure) {
                            const targets = getPreviewCopyTargets(actionStatus, enumerated,
                                (record) => typeof record.document === 'number' ? readDocuments[record.document] : null);
                            await recoverPreviewCopiedFields(actionStatus, targets, workerData.execFunc, diagnose, [], undefined, outputs);
                        }
                        reject(error);
                    };
                    const worker = new Worker(workerFile, { workerData, env: buildSandboxWorkerEnv() });
                    // Release the worker's V8 isolate; without this each invocation leaks ~30 MB.
                    const cleanup = () => {
                        worker.terminate().catch(() => {
                            // Ignore errors during worker termination
                        });
                    };
                    worker.on('exit', (code) => {
                        cleanup();
                        if (code !== 0 && code !== null && !recovering) {
                            reject(new Error(`Custom logic worker exited with code ${code}`));
                        }
                    });
                    worker.on('error', (error) => {
                        cleanup();
                        if (!recovering) {
                            reject(error);
                        }
                    });
                    worker.on('message', async (data) => {
                        addScriptFields(data);
                        if (Array.isArray(data?.reads)) {
                            for (const read of data.reads) {
                                scriptReads.add(normalizePreviewPath(read.path));
                            }
                        }
                        if (Array.isArray(data?.writes)) {
                            scriptWrites.push(...data.writes);
                        }
                        if (Array.isArray(data?.enumerated)) {
                            enumerated.push(...data.enumerated);
                        }
                        if (Array.isArray(data?.sources)) {
                            const results = Array.isArray(data.result) ? data.result : [data.result];
                            results.forEach((item: unknown, index: number) => scriptSources.set(item, data.sources[index]));
                        }
                        // A thrown script posts an 'error' sentinel; reject so runAction's catch
                        // surfaces it (BlockErrorFn + log) instead of silently parking the step.
                        if (data?.error) {
                            cleanup();
                            await fail(new Error(data.error), isPreviewFieldFailure(data.errorName, data.error));
                            return;
                        }
                        try {
                            if (data?.type === 'done') {
                                await done(data.result, data.final);
                                if (data.final) { cleanup(); }
                            }
                            if (data?.type === 'debug') {
                                ref.debug(data.message);
                            }
                        } catch (error) {
                            cleanup();
                            await fail(error, data?.type === 'done' && !isPreviewFiniteResult(data.result), collectPreviewNonFiniteNames(data?.result));
                        }
                    });
                }
            } catch (error) {
                safeReject(error);
            }
        });
    }

    private async storeResultTables(
        ref: IPolicyCalculateBlock,
        options: { passOriginal?: boolean; outputSchema?: string },
        json: unknown,
        userId: string | null,
        storedTables: IStoredTable[],
        preview: boolean
    ): Promise<void> {
        if (!hasTableOutputValue(json) || !isPlainObject(json)) {
            return;
        }
        const schemaId = options.passOriginal ? json.schema : options.outputSchema;
        if (typeof schemaId !== 'string' || !schemaId) {
            return;
        }
        const schemaCollection = await PolicyUtils.loadSchemaByID(ref, schemaId);
        if (!schemaCollection) {
            throw new BlockActionError(`Table output schema "${schemaId}" was not found`, ref.blockType, ref.uuid);
        }
        const schema = new Schema(schemaCollection);
        const subject = options.passOriginal
            ? (isPlainObject(json.document) ? json.document.credentialSubject : undefined)
            : json;
        const subjects = options.passOriginal && Array.isArray(subject) ? subject : [subject];
        for (const item of subjects) {
            await storeSchemaTableOutputs(ref, schema.fields, item, userId, storedTables, preview);
        }
    }

    /**
     * Process result items with bounded concurrency
     * @param items
     * @param task
     * @param ref
     */
    private async processItems(
        items: any[],
        task: (json: any) => Promise<IPolicyDocument>,
        ref: IPolicyCalculateBlock
    ): Promise<IPolicyDocument[]> {
        // Recording and replay consume UUID/DID sequences in order, so they require sequential processing.
        let limit = 1;
        if (!ref.components.runAndRecordController) {
            const configured = parseInt(process.env.CUSTOM_LOGIC_CONCURRENCY, 10);
            limit = Number.isFinite(configured) && configured > 0 ? configured : 10;
        }
        limit = Math.min(limit, items.length);
        const results = new Array<IPolicyDocument>(items.length);
        let index = 0;
        let failed = false;
        const workers: Promise<void>[] = [];
        for (let i = 0; i < limit; i++) {
            workers.push((async () => {
                while (!failed && index < items.length) {
                    const current = index++;
                    try {
                        results[current] = await task(items[current]);
                    } catch (error) {
                        failed = true;
                        throw error;
                    }
                }
            })());
        }
        const settled = await Promise.allSettled(workers);
        const failure = settled.find((s) => s.status === 'rejected');
        if (failure) {
            throw (failure as PromiseRejectedResult).reason;
        }
        return results;
    }

    /**
     * Generate document metadata
     * @param documents
     * @param user
     * @param ref
     * @param userId
     */
    private async aggregateMetadata(
        documents: IPolicyDocument | IPolicyDocument[],
        user: PolicyUser,
        ref: IPolicyCalculateBlock,
        userId: string | null
    ): Promise<IMetadata> {
        const isArray = Array.isArray(documents);
        const firstDocument = isArray ? documents[0] : documents;
        const owner = await PolicyUtils.getDocumentOwner(ref, firstDocument, userId);
        const relayerAccount = await PolicyUtils.getDocumentRelayerAccount(ref, firstDocument, userId);
        const relationships = [];
        const options = await ref.getOptions(user);
        let accounts: any = {};
        let tokens: any = {};
        let id: string;
        let reference: string;
        if (isArray) {
            const credentialSubject = documents[0].document?.credentialSubject;
            if (credentialSubject) {
                if (Array.isArray(credentialSubject)) {
                    id = credentialSubject[0].id;
                    reference = credentialSubject[0].ref;
                } else if (credentialSubject) {
                    id = credentialSubject.id;
                    reference = credentialSubject.ref;
                }
            }
            for (const doc of documents) {
                accounts = Object.assign(accounts, doc.accounts);
                tokens = Object.assign(tokens, doc.tokens);
                if (doc.messageId) {
                    relationships.push(doc.messageId);
                }
            }
        } else {
            const credentialSubject = documents.document?.credentialSubject;
            if (credentialSubject) {
                if (Array.isArray(credentialSubject)) {
                    id = credentialSubject[0].id;
                    reference = credentialSubject[0].ref;
                } else if (credentialSubject) {
                    id = credentialSubject.id;
                    reference = credentialSubject.ref;
                }
            }
            accounts = Object.assign(accounts, documents.accounts);
            tokens = Object.assign(tokens, documents.tokens);
            if (documents.messageId) {
                relationships.push(documents.messageId);
            }
        }

        let issuer: string;
        switch (options.documentSigner) {
            case 'owner':
                issuer = owner.did;
                break;
            case 'issuer':
                issuer = PolicyUtils.getDocumentIssuer(firstDocument.document);
                break;
            default:
                issuer = ref.policyOwner
                break;
        }

        return { owner, relayerAccount, id, reference, accounts, tokens, relationships, issuer };
    }

    /**
     * Generate signed document
     * @param json
     * @param metadata
     * @param ref
     */
    private async createDocument(
        json: any,
        metadata: IMetadata,
        ref: IPolicyCalculateBlock,
        userId: string | null,
        actionStatusId: string,
        user?: PolicyUser,
        didBatch?: IGenerateDidBatch
    ): Promise<IPolicyDocument> {
        const {
            owner,
            relayerAccount,
            id,
            reference,
            accounts,
            tokens,
            relationships,
            issuer
        } = metadata;

        // <-- new vc
        const VCHelper = new VcHelper();

        const options = await ref.getOptions(user);

        const outputSchema = await PolicyUtils.loadSchemaByID(ref, options.outputSchema);
        const vcSubject: any = {
            ...SchemaHelper.getContext(outputSchema),
            ...json
        }
        vcSubject.policyId = ref.policyId;
        vcSubject.id = id;

        PolicyUtils.setGuardianVersion(vcSubject, outputSchema);

        if (reference) {
            vcSubject.ref = reference;
        }
        if (ref.dryRun) {
            VCHelper.addDryRunContext(vcSubject);
        }
        if (!PreviewScope.current()?.preview) {
            const res = await VCHelper.verifySubject(vcSubject);
            if (!res.ok) {
                throw new Error(JSON.stringify(res.error));
            }
        }

        const uuid = await ref.components.generateUUID(actionStatusId);

        const newId = await PolicyActionsUtils.generateId({
            ref,
            type: options.idType,
            user: owner,
            relayerAccount,
            userId
        }, actionStatusId, didBatch);
        if (newId) {
            vcSubject.id = newId;
        }

        const newVC = await PolicyActionsUtils.signVC({
            ref,
            subject: vcSubject,
            issuer,
            relayerAccount,
            options: { uuid },
            userId
        });

        const item = PolicyUtils.createVC(ref, owner, newVC, actionStatusId);

        const tags = await PolicyUtils.getBlockTags(ref);
        PolicyUtils.setDocumentTags(item, tags);

        item.type = outputSchema.iri;
        item.schema = outputSchema.iri;
        item.relationships = relationships.length ? relationships : null;
        item.accounts = accounts && Object.keys(accounts).length ? accounts : null;
        item.tokens = tokens && Object.keys(tokens).length ? tokens : null;
        item.relayerAccount = relayerAccount;
        // -->

        return item;
    }

    /**
     * Generate unsigned document
     * @param json
     * @param ref
     */
    private async createUnsignedDocument(
        json: any,
        ref: IPolicyCalculateBlock,
        recordActionId: string
    ): Promise<IPolicyDocument> {
        const vc = PolicyUtils.createVcFromSubject(json);
        return PolicyUtils.createUnsignedVC(ref, vc, recordActionId);
    }
}
