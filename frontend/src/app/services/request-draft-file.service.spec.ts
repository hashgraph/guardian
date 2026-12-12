import { TestBed } from '@angular/core/testing';
import { DialogService } from 'primeng/dynamicdialog';
import { RequestDraftFileService } from './request-draft-file.service';
import { TablePersistenceService } from './table-persistence.service';
import { ToastService } from './toast.service';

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
        const result = await importFile({ type: 'request-vc-draft', document: { name: 'A' } });

        expect(result?.document).toEqual({ name: 'A' });
        expect(result?.tables).toEqual({});
        expect(result?.mismatch).toBe(false);
    });

    it('hands the tables of the file to the table restore', async () => {
        const document = { name: 'A' };

        await service.applyImportedDraft(document, { 'p1__b1__k': 'C1\r\n1' });

        expect(restoreTablesFromDraft).toHaveBeenCalledWith(document, { 'p1__b1__k': 'C1\r\n1' });
        expect(toast.success).toHaveBeenCalled();
    });
});
