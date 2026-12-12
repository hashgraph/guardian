import type { Mock } from "vitest";
import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { TablePersistenceService } from './table-persistence.service';
import { ArtifactService } from './artifact.service';
import { IPFSService } from './ipfs.service';
import { IndexedDbRegistryService } from './indexed-db-registry.service';
import { GzipService } from './gzip.service';
import { DB_NAME, STORES_NAME } from '../constants';

describe('TablePersistenceService', () => {
    let service: TablePersistenceService;

    beforeEach(() => {
        TestBed.configureTestingModule({
            providers: [
                TablePersistenceService,
                { provide: ArtifactService, useValue: {} },
                { provide: IPFSService, useValue: {} },
                { provide: IndexedDbRegistryService, useValue: {} },
                { provide: GzipService, useValue: {} },
            ],
        });
        service = TestBed.inject(TablePersistenceService);
    });

    const persist = async (value: string): Promise<string> => {
        const document: Record<string, unknown> = { field0: value };
        await service.persistTablesInDocument(document, false);
        return String(document['field0']);
    };

    it('keeps the column keys and names in the compact value', async () => {
        const result = await persist(JSON.stringify({
            type: 'table',
            fileId: 'f1',
            cid: 'c1',
            columnKeys: ['year', 'co2_tonnes'],
            columnNames: ['Year', 'CO2 (tonnes)'],
        }));

        expect(JSON.parse(result)).toEqual({
            type: 'table',
            fileId: 'f1',
            cid: 'c1',
            columnKeys: ['year', 'co2_tonnes'],
            columnNames: ['Year', 'CO2 (tonnes)'],
        });
    });

    it('leaves a value with no column keys exactly as it is today', async () => {
        const result = await persist(JSON.stringify({ type: 'table', fileId: 'f1', cid: 'c1' }));

        expect(JSON.parse(result)).toEqual({ type: 'table', fileId: 'f1', cid: 'c1' });
    });

    it('writes neither list for empty arrays', async () => {
        const result = await persist(JSON.stringify({ type: 'table', fileId: 'f1', cid: 'c1', columnKeys: [], columnNames: [] }));

        const parsed = JSON.parse(result);

        expect('columnKeys' in parsed).toBe(false);
        expect('columnNames' in parsed).toBe(false);
    });

    it('writes neither list when the value carries keys but no names', async () => {
        const result = await persist(JSON.stringify({ type: 'table', fileId: 'f1', cid: 'c1', columnKeys: ['C1', 'C2'] }));

        const parsed = JSON.parse(result);

        expect('columnKeys' in parsed).toBe(false);
        expect('columnNames' in parsed).toBe(false);
    });

    it('leaves a value that is not a table alone', async () => {
        const result = await persist(JSON.stringify({ type: 'geo', fileId: 'f1' }));

        expect(JSON.parse(result)).toEqual({ type: 'geo', fileId: 'f1' });
    });
});

describe('TablePersistenceService rollback of a failed submit', () => {
    it('restores the GridFS file for a resubmit and keeps the IPFS content pinned', async () => {
        const blob = new Blob(['x'], { type: 'application/gzip' });
        const deleteCid = vi.fn().mockReturnValue(of(undefined));
        const deleteFile = vi.fn().mockReturnValue(of(true));
        const put = vi.fn().mockResolvedValue(undefined);
        TestBed.configureTestingModule({
            providers: [
                TablePersistenceService,
                {
                    provide: ArtifactService,
                    useValue: {
                        upsertFile: () => of({ fileId: 'f1' }),
                        getFileBlob: () => of(blob),
                        deleteFile,
                    },
                },
                { provide: IPFSService, useValue: { addFileDirect: () => of('c1'), deleteCid } },
                {
                    provide: IndexedDbRegistryService,
                    useValue: {
                        get: async () => ({ blob, originalName: 'table.csv.gz' }),
                        put,
                        delete: async () => undefined,
                    },
                },
                { provide: GzipService, useValue: { gunzipToText: async () => 'Year\r\n2020' } },
            ],
        });
        const service = TestBed.inject(TablePersistenceService);
        const document: Record<string, unknown> = { field0: JSON.stringify({ type: 'table', idbKey: 'k1' }) };

        await service.persistTablesInDocument(document, false);
        expect(JSON.parse(String(document['field0']))).toEqual({ type: 'table', fileId: 'f1', cid: 'c1' });

        await service.rollbackIpfsUploads();

        expect(deleteCid).not.toHaveBeenCalled();
        expect(put).toHaveBeenCalledWith(expect.any(String), expect.any(String), expect.objectContaining({ id: 'k1', blob }));
        expect(deleteFile).toHaveBeenCalledWith('f1');
    });
});

describe('TablePersistenceService — one upload per browser key', () => {
    const blob = new Blob(['zipped'], { type: 'application/gzip' });
    let service: TablePersistenceService;
    let upsertFile: Mock;
    let addFileDirect: Mock;
    let stored: Set<string>;

    beforeEach(() => {
        let uploads = 0;
        upsertFile = vi.fn(() => of({ fileId: `f${++uploads}` }));
        addFileDirect = vi.fn(() => of(`c${uploads}`));
        stored = new Set<string>();
        TestBed.configureTestingModule({
            providers: [
                TablePersistenceService,
                { provide: ArtifactService, useValue: { upsertFile } },
                { provide: IPFSService, useValue: { addFileDirect } },
                {
                    provide: IndexedDbRegistryService,
                    useValue: {
                        get: async (_db: string, _store: string, key: string) => stored.has(key) ? { blob, originalName: 'table.csv.gz' } : null,
                        delete: async (_db: string, _store: string, key: string) => {
                            stored.delete(key);
                        },
                    },
                },
                { provide: GzipService, useValue: {} },
            ],
        });
        service = TestBed.inject(TablePersistenceService);
    });

    const table = (idbKey: string, valueKey: string): string => JSON.stringify({
        type: 'table',
        idbKey,
        columnKeys: ['year', valueKey],
        columnNames: ['Year', valueKey],
    });

    it('gives every table its own file when the keys differ', async () => {
        stored.add('p1__b1__a');
        stored.add('p1__b1__b');
        const document: Record<string, unknown> = {
            entries: [
                { valueAppliedFor: table('p1__b1__a', 'valP') },
                { valueAppliedFor: table('p1__b1__b', 'valP') },
            ],
        };

        await service.persistTablesInDocument(document, false);

        const entries = document['entries'] as { valueAppliedFor: string }[];
        expect(JSON.parse(entries[0].valueAppliedFor).fileId).toBe('f1');
        expect(JSON.parse(entries[1].valueAppliedFor).fileId).toBe('f2');
        expect(upsertFile).toHaveBeenCalledTimes(2);
    });

    it('uploads once and gives the same file to two tables that share one key', async () => {
        stored.add('p1__b1__shared');
        const document: Record<string, unknown> = {
            source: table('p1__b1__shared', 'valP'),
            copy: table('p1__b1__shared', 'valP'),
        };

        await service.persistTablesInDocument(document, false);

        const expected = { type: 'table', fileId: 'f1', cid: 'c1', columnNames: ['Year', 'valP'], columnKeys: ['year', 'valP'] };
        expect(JSON.parse(String(document['source']))).toEqual(expected);
        expect(JSON.parse(String(document['copy']))).toEqual(expected);
        expect(upsertFile).toHaveBeenCalledTimes(1);
        expect(addFileDirect).toHaveBeenCalledTimes(1);
    });

    it('forgets the uploads of an earlier submit', async () => {
        stored.add('p1__b1__a');
        await service.persistTablesInDocument({ field0: table('p1__b1__a', 'valP') }, false);
        stored.add('p1__b1__a');
        const document: Record<string, unknown> = { field0: table('p1__b1__a', 'valP') };

        await service.persistTablesInDocument(document, false);

        expect(JSON.parse(String(document['field0'])).fileId).toBe('f2');
        expect(upsertFile).toHaveBeenCalledTimes(2);
    });
});

describe('TablePersistenceService — tables in a draft file', () => {
    const blob = new Blob(['zipped'], { type: 'application/gzip' });
    let service: TablePersistenceService;
    let put: Mock;
    let gzip: Mock;
    let registerStores: Mock;
    let local: Record<string, string>;
    let draftStore: Record<string, unknown>;

    beforeEach(() => {
        local = {};
        draftStore = {};
        const registered = new Set<string>();
        const requireRegistered = (db: string) => {
            if (!registered.has(db)) {
                throw new Error(`DB "${db}" is not registered`);
            }
        };
        registerStores = vi.fn(async (db: string) => {
            registered.add(db);
        });
        put = vi.fn(async (db: string) => {
            requireRegistered(db);
        });
        gzip = vi.fn(async (file: File) => new File([await file.text()], 'table.csv.gz', { type: 'application/gzip' }));
        TestBed.configureTestingModule({
            providers: [
                TablePersistenceService,
                { provide: ArtifactService, useValue: {} },
                { provide: IPFSService, useValue: {} },
                {
                    provide: IndexedDbRegistryService,
                    useValue: {
                        registerStores,
                        get: async (db: string, store: string, key: string) => {
                            if (store === STORES_NAME.DRAFT_STORE) {
                                requireRegistered(db);
                                return draftStore[key] ?? null;
                            }
                            return key in local ? { blob, originalName: key } : null;
                        },
                        put,
                    },
                },
                {
                    provide: GzipService,
                    useValue: {
                        gzip,
                        gunzipToText: async (file: File) => local[file.name],
                    },
                },
            ],
        });
        service = TestBed.inject(TablePersistenceService);
    });

    it('collects one CSV per browser key and skips stored and missing tables', async () => {
        local['p1__b1__a'] = 'Year\r\n2020';
        local['p1__b1__b'] = 'Year\r\n2021';
        const document = {
            source: JSON.stringify({ type: 'table', idbKey: 'p1__b1__a' }),
            entries: [
                { copy: JSON.stringify({ type: 'table', idbKey: 'p1__b1__a' }) },
                { other: JSON.stringify({ type: 'table', idbKey: 'p1__b1__b' }) },
            ],
            stored: JSON.stringify({ type: 'table', fileId: 'f1' }),
            missing: JSON.stringify({ type: 'table', idbKey: 'p1__b1__gone' }),
            text: 'hello',
        };
        const before = JSON.stringify(document);

        const tables = await service.collectTablesForDraftFile(document);

        expect(tables).toEqual({ 'p1__b1__a': 'Year\r\n2020', 'p1__b1__b': 'Year\r\n2021' });
        expect(JSON.stringify(document)).toBe(before);
    });

    it('puts the CSV of a draft file back into the browser under the key the document uses', async () => {
        const document = { results: [JSON.stringify({ type: 'table', idbKey: 'p1__b1__a' })] };

        await service.restoreTablesFromDraft(document, { 'p1__b1__a': 'Year\r\n2020', 'p1__b1__unused': 'x' });

        expect(put).toHaveBeenCalledTimes(1);
        expect(put).toHaveBeenCalledWith(DB_NAME.TABLES, STORES_NAME.FILES_STORE, expect.objectContaining({ id: 'p1__b1__a', delimiter: ',' }));
        const stored = put.mock.calls[0][2] as { blob: Blob };
        expect(await stored.blob.text()).toBe('Year\r\n2020');
    });

    it('creates the browser table stores itself before it puts a restored CSV back', async () => {
        const document = {
            first: JSON.stringify({ type: 'table', idbKey: 'p1__b1__a' }),
            second: JSON.stringify({ type: 'table', idbKey: 'p1__b1__b' }),
        };

        await service.restoreTablesFromDraft(document, { 'p1__b1__a': 'Year\r\n2020', 'p1__b1__b': 'Year\r\n2021' });

        expect(registerStores).toHaveBeenCalledTimes(1);
        expect(registerStores).toHaveBeenCalledWith(DB_NAME.TABLES, expect.arrayContaining([
            expect.objectContaining({ name: STORES_NAME.DRAFT_STORE }),
            expect.objectContaining({ name: STORES_NAME.FILES_STORE }),
        ]));
        expect(registerStores.mock.invocationCallOrder[0]).toBeLessThan(put.mock.invocationCallOrder[0]);
        expect(put).toHaveBeenCalledTimes(2);
    });

    it('still restores from the draft store a key the file does not carry', async () => {
        draftStore['p1__b1__a'] = { id: 'p1__b1__a', blob };
        const document = { results: JSON.stringify({ type: 'table', idbKey: 'p1__b1__a' }) };

        await service.restoreTablesFromDraft(document);

        expect(gzip).not.toHaveBeenCalled();
        expect(put).toHaveBeenCalledWith(DB_NAME.TABLES, STORES_NAME.FILES_STORE, expect.objectContaining({ id: 'p1__b1__a', blob }));
    });
});

describe('TablePersistenceService — tables inline for a preview', () => {
    const blob = new Blob(['zipped']);
    let service: TablePersistenceService;
    let upsertFile: Mock;
    let addFileDirect: Mock;

    beforeEach(() => {
        upsertFile = vi.fn();
        addFileDirect = vi.fn();
        TestBed.configureTestingModule({
            providers: [
                TablePersistenceService,
                { provide: ArtifactService, useValue: { upsertFile } },
                { provide: IPFSService, useValue: { addFileDirect } },
                {
                    provide: IndexedDbRegistryService,
                    useValue: {
                        get: async (_db: string, _store: string, key: string) => key === 'k1' ? { blob, originalName: 'table.csv.gz' } : null,
                    },
                },
                { provide: GzipService, useValue: { gunzipToText: async () => 'Year\r\n2020' } },
            ],
        });
        service = TestBed.inject(TablePersistenceService);
    });

    it('replaces a local table with its CSV and uploads nothing', async () => {
        const document: Record<string, unknown> = {
            field0: JSON.stringify({
                type: 'table',
                idbKey: 'k1',
                columnKeys: ['year'],
                columnNames: ['Year'],
            }),
            nested: { list: [JSON.stringify({ type: 'table', idbKey: 'k1' })] },
        };

        await service.inlineTablesForPreview(document);

        expect(JSON.parse(String(document['field0']))).toEqual({
            type: 'table',
            fileId: 'preview-k1',
            csv: 'Year\r\n2020',
            columnNames: ['Year'],
            columnKeys: ['year'],
        });
        const nested = document['nested'] as {
            list: string[];
        };
        expect(JSON.parse(nested.list[0])).toEqual({ type: 'table', fileId: 'preview-k1', csv: 'Year\r\n2020' });
        expect(upsertFile).not.toHaveBeenCalled();
        expect(addFileDirect).not.toHaveBeenCalled();
    });

    it('leaves a stored table, a missing local file and plain text as they are', async () => {
        const stored = JSON.stringify({ type: 'table', fileId: 'f1' });
        const missing = JSON.stringify({ type: 'table', idbKey: 'gone' });
        const document: Record<string, unknown> = { stored, missing, text: 'hello' };

        await service.inlineTablesForPreview(document);

        expect(document).toEqual({ stored, missing, text: 'hello' });
    });
});
