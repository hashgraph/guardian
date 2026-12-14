import { TestBed } from '@angular/core/testing';
import { DialogService } from 'primeng/dynamicdialog';
import { RequestDraftFileService } from './request-draft-file.service';
import { TablePersistenceService } from './table-persistence.service';
import { ToastService } from './toast.service';
import { ArtifactService } from './artifact.service';
import { IPFSService } from './ipfs.service';
import { IndexedDbRegistryService } from './indexed-db-registry.service';
import { GzipService } from './gzip.service';
import { DB_NAME, STORES_NAME } from '../constants';

describe('RequestDraftFileService — tables in the draft file', () => {
    const context = { schema: { iri: '#s&1.0.0' }, policyId: 'p1', blockId: 'b1' };
    let service: RequestDraftFileService;
    let collectTablesForDraftFile: ReturnType<typeof vi.fn>;
    let restoreTablesFromDraft: ReturnType<typeof vi.fn>;
    let toast: { error: ReturnType<typeof vi.fn>; success: ReturnType<typeof vi.fn>; warn: ReturnType<typeof vi.fn> };
    let saved: Blob[];

    beforeEach(() => {
        collectTablesForDraftFile = vi.fn();
        restoreTablesFromDraft = vi.fn().mockResolvedValue(undefined);
        toast = { error: vi.fn(), success: vi.fn(), warn: vi.fn() };
        saved = [];
        vi.spyOn(URL, 'createObjectURL').mockImplementation((blob: Blob | MediaSource) => {
            if (blob instanceof Blob) {
                saved.push(blob);
            }
            return 'blob:draft';
        });
        vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
        vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
        TestBed.configureTestingModule({
            providers: [
                RequestDraftFileService,
                { provide: ToastService, useValue: toast },
                { provide: DialogService, useValue: {} },
                { provide: TablePersistenceService, useValue: { collectTablesForDraftFile, restoreTablesFromDraft } },
            ],
        });
        service = TestBed.inject(RequestDraftFileService);
    });

    afterEach(() => vi.restoreAllMocks());

    const savedEnvelope = async (): Promise<Record<string, unknown>> => {
        expect(saved.length).toBe(1);
        return JSON.parse(await saved[0].text());
    };

    it('writes the CSV of every browser table into a tables section and keeps the document as it is', async () => {
        const document = { results: JSON.stringify({ type: 'table', idbKey: 'p1__b1__k', columnKeys: ['C1'], rows: [{ C1: '1' }] }) };
        collectTablesForDraftFile.mockResolvedValue({ 'p1__b1__k': 'C1\r\n1\r\n2' });

        await service.exportDraft(context, document);

        const envelope = await savedEnvelope();
        expect(collectTablesForDraftFile).toHaveBeenCalledWith(document);
        expect(envelope['document']).toEqual(document);
        expect(envelope['tables']).toEqual({ 'p1__b1__k': 'C1\r\n1\r\n2' });
    });

    it('writes no tables section when the form holds no browser table', async () => {
        collectTablesForDraftFile.mockResolvedValue({});

        await service.exportDraft(context, { name: 'A' });

        const envelope = await savedEnvelope();
        expect('tables' in envelope).toBe(false);
        expect(envelope['document']).toEqual({ name: 'A' });
    });

    it('saves no file and shows an error when the table data cannot be read', async () => {
        collectTablesForDraftFile.mockRejectedValue(new Error('broken'));

        await service.exportDraft(context, { name: 'A' });

        expect(saved).toEqual([]);
        expect(toast.error).toHaveBeenCalled();
    });

    const importFile = (content: unknown) => service.importDraftFromFile(
        new File([JSON.stringify(content)], 'draft.json', { type: 'application/json' }),
        context,
        false
    );

    it('reads the tables section of a draft file and keeps only text entries', async () => {
        const result = await importFile({
            type: 'request-vc-draft',
            document: { name: 'A' },
            tables: { 'p1__b1__k': 'C1\r\n1', 'p1__b1__bad': 5 },
        });

        expect(result?.document).toEqual({ name: 'A' });
        expect(result?.tables).toEqual({ 'p1__b1__k': 'C1\r\n1' });
    });

    it('loads a draft file saved without a tables section as before', async () => {
        const legacyTable = JSON.stringify({ type: 'table', columnKeys: ['value'], idbKey: 'p1__b1__P__0' });
        const result = await importFile({ type: 'request-vc-draft', document: { name: 'A', entries: [{ P: legacyTable }] } });

        expect(result?.document).toEqual({ name: 'A', entries: [{ P: legacyTable }] });
        expect(result?.tables).toEqual({});
        expect(result?.mismatch).toBe(false);
    });

    it('hands the tables of the file to the table restore', async () => {
        const document = { name: 'A' };

        await service.applyImportedDraft(document, { 'p1__b1__k': 'C1\r\n1' }, { policyId: 'p2', blockId: 'b2' });

        expect(restoreTablesFromDraft).toHaveBeenCalledWith(document, { 'p1__b1__k': 'C1\r\n1' }, 'p2__b2');
        expect(toast.success).toHaveBeenCalled();
    });
});

describe('RequestDraftFileService — an old draft file opened through the import', () => {
    it('opens a draft saved before the tables section with its legacy browser record and rows', async () => {
        const blob = new Blob(['zipped'], { type: 'application/gzip' });
        const draftStore: Record<string, unknown> = { 'p1__b1__P__0': { id: 'p1__b1__P__0', blob } };
        const put = vi.fn().mockResolvedValue(undefined);
        const gzip = vi.fn();
        const toast = { error: vi.fn(), success: vi.fn(), warn: vi.fn() };
        TestBed.configureTestingModule({
            providers: [
                RequestDraftFileService,
                TablePersistenceService,
                { provide: ToastService, useValue: toast },
                { provide: DialogService, useValue: {} },
                { provide: ArtifactService, useValue: {} },
                { provide: IPFSService, useValue: {} },
                {
                    provide: IndexedDbRegistryService,
                    useValue: {
                        registerStores: vi.fn().mockResolvedValue(undefined),
                        get: async (_db: string, store: string, key: string) =>
                            store === STORES_NAME.DRAFT_STORE ? draftStore[key] ?? null : null,
                        put,
                    },
                },
                { provide: GzipService, useValue: { gzip } },
            ],
        });
        const service = TestBed.inject(RequestDraftFileService);
        const legacyTable = JSON.stringify({
            type: 'table', columnKeys: ['value'], columnNames: ['Value'], rows: [{ value: '10' }], idbKey: 'p1__b1__P__0'
        });
        const envelope = { type: 'request-vc-draft', policyId: 'p1', blockId: 'b1', document: { entries: [{ P: legacyTable }] } };
        const file = new File([JSON.stringify(envelope)], 'draft.json', { type: 'application/json' });
        const context = { policyId: 'p1', blockId: 'b1' };

        const result = await service.importDraftFromFile(file, context, false);
        await service.applyImportedDraft(result!.document, result!.tables, context);

        expect(result!.tables).toEqual({});
        expect(result!.document).toEqual({ entries: [{ P: legacyTable }] });
        expect(gzip).not.toHaveBeenCalled();
        expect(put).toHaveBeenCalledWith(DB_NAME.TABLES, STORES_NAME.FILES_STORE, expect.objectContaining({ id: 'p1__b1__P__0', blob }));
        expect(toast.success).toHaveBeenCalled();
    });
});
