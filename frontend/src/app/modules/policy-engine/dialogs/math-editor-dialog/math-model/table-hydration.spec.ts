import { of } from 'rxjs';
import { buildTableHelper } from '@guardian/interfaces';
import { CsvService } from 'src/app/services/csv.service';
import { DocumentMap } from './document-map';
import { hydrateDocumentMapTables, hydrateDocumentTables, TABLE_TEST_MAX_ROWS } from './table-hydration';

describe('hydrateDocumentTables', () => {
    const CSV = 'Year,CO2 (tonnes),Region\n2023,42,Europe\n2024,45,Europe\n2025,48,Asia';

    let requested: string[];
    let deps: any;

    function makeDeps(csvText: string): any {
        requested = [];
        return {
            artifactService: {
                getFileBlob: (fileId: string) => {
                    requested.push(fileId);
                    return of(new Blob([csvText]));
                }
            },
            gzipService: {
                gunzipToText: (_blob: any) => Promise.resolve(csvText)
            },
            csvService: new CsvService(),
            idb: { get: (_db: string, _store: string, _key: string) => Promise.resolve(null) }
        };
    }

    function storedTable(fileId: string): string {
        return JSON.stringify({
            type: 'table',
            fileId,
            columnKeys: ['year', 'co2_tonnes', 'region'],
            columnNames: ['Year', 'CO2 (tonnes)', 'Region']
        });
    }

    beforeEach(() => {
        deps = makeDeps(CSV);
    });

    it('fills in the rows of a table that carries only a fileId', async () => {
        const document: any = { tableData: storedTable('file-1') };

        await hydrateDocumentTables(document, deps);

        expect(requested).toEqual(['file-1']);
        expect(buildTableHelper().col(document.tableData, 'co2_tonnes'))
            .toEqual(['42', '45', '48']);
    });

    it('reads the whole file from IndexedDB when the value holds only a preview', async () => {
        const preview = {
            type: 'table',
            columnKeys: ['year', 'co2_tonnes', 'region'],
            columnNames: ['Year', 'CO2 (tonnes)', 'Region'],
            rows: [{ year: '2023', co2_tonnes: '1', region: 'Europe' }],
            idbKey: 'draft-key',
            sizeBytes: 16421239
        };
        const document: any = { tableData: JSON.stringify(preview) };
        const idbDeps = {
            ...deps,
            idb: {
                get: (_db: string, _store: string, key: string) => {
                    expect(key).toEqual('draft-key');
                    return Promise.resolve({ id: key, blob: new Blob([CSV]) });
                }
            }
        };

        await hydrateDocumentTables(document, idbDeps);

        expect(requested).toEqual([]);
        expect(buildTableHelper().col(document.tableData, 'co2_tonnes'))
            .toEqual(['42', '45', '48']);
    });

    it('says so instead of summing a preview when the large file is gone from the page', async () => {
        const preview = {
            type: 'table',
            columnKeys: ['year', 'co2_tonnes', 'region'],
            columnNames: ['Year', 'CO2 (tonnes)', 'Region'],
            rows: [{ year: '2023', co2_tonnes: '1', region: 'Europe' }],
            idbKey: 'gone-key',
            sizeBytes: 16421239
        };
        const value = JSON.stringify(preview);
        const document: any = { tableData: value };

        let message = '';
        try {
            await hydrateDocumentTables(document, deps);
        } catch (error) {
            message = String(error);
        }

        expect(message).toContain('no longer available in this browser');
        expect(message).toContain('tableData');
        expect(document.tableData).toBe(value);
    });

    it('reads the whole small file from IndexedDB instead of trusting the ten-row preview', async () => {
        const lines = ['Year,CO2 (tonnes),Region'];
        for (let year = 2001; year <= 2011; year += 1) {
            lines.push(`${year},1,Europe`);
        }
        const preview = {
            type: 'table',
            columnKeys: ['year', 'co2_tonnes', 'region'],
            columnNames: ['Year', 'CO2 (tonnes)', 'Region'],
            rows: [{ year: '2001', co2_tonnes: '1', region: 'Europe' }],
            idbKey: 'small-key',
            sizeBytes: 180
        };
        const document: any = { tableData: JSON.stringify(preview) };
        const idbDeps = {
            ...makeDeps(lines.join('\n')),
            idb: {
                get: (_db: string, _store: string, key: string) =>
                    Promise.resolve({ id: key, blob: new Blob([lines.join('\n')]) })
            }
        };

        await hydrateDocumentTables(document, idbDeps);

        expect(buildTableHelper().col(document.tableData, 'co2_tonnes').length).toEqual(11);
    });

    it('re-reads a legacy table held as a preview and keys it by the file header', async () => {
        const preview = {
            type: 'table',
            columnKeys: ['C1', 'C2', 'C3'],
            rows: [
                { C1: 'Year', C2: 'CO2 (tonnes)', C3: 'Region' },
                { C1: '2023', C2: '42', C3: 'Europe' }
            ],
            idbKey: 'legacy-key',
            sizeBytes: 68
        };
        const document: any = { tableLegacy: JSON.stringify(preview) };
        const idbDeps = {
            ...deps,
            idb: {
                get: (_db: string, _store: string, key: string) =>
                    Promise.resolve({ id: key, blob: new Blob([CSV]) })
            }
        };

        await hydrateDocumentTables(document, idbDeps);

        expect(buildTableHelper().col(document.tableLegacy, 'CO2 (tonnes)'))
            .toEqual(['42', '45', '48']);
    });

    it('refuses a table with more cells than the server accepts, and changes nothing', async () => {
        const lines = ['Year,CO2 (tonnes),Region'];
        for (let index = 0; index < 40; index += 1) {
            lines.push('2023,1,Europe');
        }
        const value = storedTable('file-wide');
        const document: any = { tableData: value };

        let message = '';
        try {
            await hydrateDocumentTables(document, makeDeps(lines.join('\n')), { maxCells: 60 });
        } catch (error) {
            message = String(error);
        }

        expect(message).toContain('limited to 60');
        expect(message).toContain('tableData');
        expect(document.tableData).toBe(value);
    });

    it('reaches a table inside a sub-schema and inside an array', async () => {
        const document: any = {
            siteTables: { siteName: 'Site A', siteDeclared: storedTable('file-2') },
            more: [{ siteDeclared: storedTable('file-3') }]
        };

        await hydrateDocumentTables(document, deps);

        expect(requested).toEqual(['file-2', 'file-3']);
        expect(buildTableHelper().col(document.siteTables.siteDeclared, 'co2_tonnes'))
            .toEqual(['42', '45', '48']);
        expect(buildTableHelper().col(document.more[0].siteDeclared, 'co2_tonnes'))
            .toEqual(['42', '45', '48']);
    });

    it('fills in every table of a list, also inside a list of sub-schema entries', async () => {
        const document: any = {
            tables: [storedTable('file-4'), JSON.parse(storedTable('file-5'))],
            entries: [{ tables: [[storedTable('file-6')]] }],
            labels: ['a', 'b']
        };

        await hydrateDocumentTables(document, deps);

        expect(requested).toEqual(['file-4', 'file-5', 'file-6']);
        expect(buildTableHelper().col(document.tables[0], 'co2_tonnes')).toEqual(['42', '45', '48']);
        expect(buildTableHelper().col(document.tables[1], 'co2_tonnes')).toEqual(['42', '45', '48']);
        expect(buildTableHelper().col(document.entries[0].tables[0][0], 'co2_tonnes')).toEqual(['42', '45', '48']);
        expect(document.labels).toEqual(['a', 'b']);
    });

    it('names the list field, not the position, when a table of a list has no rows', async () => {
        const document: any = { tables: [JSON.stringify({ type: 'table', idbKey: 'gone' })] };

        let message = '';
        try {
            await hydrateDocumentTables(document, deps);
        } catch (error) {
            message = String(error);
        }

        expect(message).toContain('Field "tables"');
    });

    it('re-keys a legacy table the browser stored with C1, C2, C3 and the header as data', async () => {
        const uploaded = {
            type: 'table',
            columnKeys: ['C1', 'C2', 'C3'],
            rows: [
                { C1: 'Year', C2: 'CO2 (tonnes)', C3: 'Region' },
                { C1: '2023', C2: '42', C3: 'Europe' },
                { C1: '2024', C2: '45', C3: 'Europe' },
                { C1: '2025', C2: '48', C3: 'Asia' }
            ]
        };
        const document: any = { tableLegacy: JSON.stringify(uploaded) };

        await hydrateDocumentTables(document, deps);

        expect(requested).toEqual([]);
        expect(buildTableHelper().col(document.tableLegacy, 'CO2 (tonnes)'))
            .toEqual(['42', '45', '48']);
    });

    it('reads a legacy table fetched by fileId under its file header, as the server does', async () => {
        const document: any = {
            tableLegacy: JSON.stringify({ type: 'table', fileId: 'file-legacy' })
        };

        await hydrateDocumentTables(document, deps);

        expect(requested).toEqual(['file-legacy']);
        expect(buildTableHelper().col(document.tableLegacy, 'CO2 (tonnes)'))
            .toEqual(['42', '45', '48']);
    });

    it('drops a blank row of the saved CSV, as the server does', async () => {
        deps = makeDeps('Year,CO2 (tonnes),Region\n2023,10,Europe\n,,\n2024,20,Asia');
        const document: any = { tables: [storedTable('file-blank')] };

        await hydrateDocumentTables(document, deps);

        expect(buildTableHelper().col(document.tables[0], 'co2_tonnes')).toEqual(['10', '20']);
    });

    it('trims the spaces around each cell of the saved CSV, as the server does', async () => {
        deps = makeDeps('Year,CO2 (tonnes),Region\n2023,10, Europe \n" 2024 ",20,Asia');
        const single: any = { table: storedTable('file-spaces') };
        const list: any = { tables: [storedTable('file-spaces')] };

        await hydrateDocumentTables(single, deps);
        await hydrateDocumentTables(list, deps);

        for (const table of [single.table, list.tables[0]]) {
            expect(buildTableHelper().col(table, 'year')).toEqual(['2023', '2024']);
            expect(buildTableHelper().col(table, 'region')).toEqual(['Europe', 'Asia']);
        }
    });

    it('keeps a row whose only value is after the ten preview columns, as the server does', async () => {
        const names = Array.from({ length: 11 }, (_: unknown, index: number) => `Column ${index + 1}`);
        const keys = names.map((_: string, index: number) => `c${index + 1}`);
        deps = makeDeps([
            names.join(','),
            `10${','.repeat(10)}`,
            `${','.repeat(10)}99`,
            `20${','.repeat(10)}`
        ].join('\n'));
        const value = JSON.stringify({
            type: 'table',
            fileId: 'file-wide-row',
            columnKeys: keys.slice(0, 10),
            columnNames: names
        });
        const single: any = { table: value };
        const list: any = { tables: [value] };

        await hydrateDocumentTables(single, deps);
        await hydrateDocumentTables(list, deps);

        for (const table of [single.table, list.tables[0]]) {
            expect(table.columnKeys).toEqual(keys.slice(0, 10));
            expect(buildTableHelper().col(table, 'c1')).toEqual(['10', '', '20']);
            expect(buildTableHelper().col(table, 'c10')).toEqual(['', '', '']);
        }
    });

    it('keys a legacy table by its trimmed file header, as the server does', async () => {
        deps = makeDeps(' Year , Value \n2023, 10 ');
        const document: any = { tableLegacy: JSON.stringify({ type: 'table', fileId: 'file-legacy-spaces' }) };

        await hydrateDocumentTables(document, deps);

        expect(buildTableHelper().col(document.tableLegacy, 'Value')).toEqual(['10']);
    });

    it('loads a large table of a list without refusing the whole input', async () => {
        const lines = ['Year,CO2 (tonnes),Region'];
        for (let i = 0; i <= TABLE_TEST_MAX_ROWS; i++) {
            lines.push('2023,1,Europe');
        }
        deps = makeDeps(lines.join('\n'));
        const document: any = { amount: 42, tables: [storedTable('file-big')] };

        await hydrateDocumentTables(document, deps);

        expect(document.amount).toBe(42);
        expect(document.tables[0].rows.length).toBe(TABLE_TEST_MAX_ROWS + 1);
    });

    it('refuses a file with more rows than testing allows, and changes nothing', async () => {
        const lines = ['Year,CO2 (tonnes),Region'];
        for (let i = 0; i <= TABLE_TEST_MAX_ROWS; i++) {
            lines.push(`2023,1,Europe`);
        }
        const value = storedTable('file-big');
        const document: any = { tableData: value };

        let message = '';
        try {
            await hydrateDocumentTables(document, makeDeps(lines.join('\n')));
        } catch (error) {
            message = String(error);
        }

        expect(message).toContain('testing is limited to');
        expect(message).toContain('tableData');
        expect(document.tableData).toBe(value);
    });

    it('hydrates tables in the current document and every relationship', async () => {
        const documents = new DocumentMap();
        documents.addDocument({
            schema: '#main',
            document: { tableData: storedTable('file-main') }
        });
        documents.addRelationships([{
            schema: '#related',
            document: { tableData: storedTable('file-related') }
        }]);

        await hydrateDocumentMapTables(documents, deps);

        expect(requested).toEqual(['file-main', 'file-related']);
        expect(buildTableHelper().col(documents.getCurrent().tableData, 'co2_tonnes'))
            .toEqual(['42', '45', '48']);
        expect(buildTableHelper().col(documents.getDocument('#related').tableData, 'co2_tonnes'))
            .toEqual(['42', '45', '48']);
    });
});
