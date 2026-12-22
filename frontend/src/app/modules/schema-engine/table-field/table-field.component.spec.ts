import { TableFormulaButtonComponent } from '../../common/table-dialog/table-formula-button.component';
import { CUSTOM_ELEMENTS_SCHEMA } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormControl } from '@angular/forms';
import { By } from '@angular/platform-browser';
import { Subject } from 'rxjs';
import { DialogService } from 'primeng/dynamicdialog';
import { Tooltip, TooltipModule } from 'primeng/tooltip';
import { TableFieldComponent } from './table-field.component';
import { CsvService } from '../../../services/csv.service';
import { ArtifactService } from '../../../services/artifact.service';
import { IndexedDbRegistryService } from '../../../services/indexed-db-registry.service';
import { GzipService } from '../../../services/gzip.service';
import { IPFSService } from '../../../services/ipfs.service';

describe('TableFieldComponent', () => {
    const declared = [
        { name: 'Year', key: 'year' },
        { name: 'CO2 (tonnes)', key: 'co2_tonnes' },
    ];

    const build = (imports: any[] = [], csvService: Partial<CsvService> = {}): TableFieldComponent => {
        TestBed.resetTestingModule();
        TestBed.configureTestingModule({
            imports,
            declarations: [TableFieldComponent],
            providers: [
                { provide: DialogService, useValue: {} },
                { provide: CsvService, useValue: csvService },
                { provide: ArtifactService, useValue: {} },
                { provide: IndexedDbRegistryService, useValue: { registerStores: () => Promise.resolve() } },
                { provide: GzipService, useValue: {} },
                { provide: IPFSService, useValue: {} },
            ],
            schemas: [CUSTOM_ELEMENTS_SCHEMA],
        });

        return TestBed.createComponent(TableFieldComponent).componentInstance;
    };

    it('reads the declared columns off the item field', () => {
        const component = build();
        component.item = { name: 'field4', field: { tableColumns: declared } } as any;

        expect(component.hasDeclaredColumns).toBe(true);
        expect(component.previewHeaderNameFor('co2_tonnes', 1)).toBe('CO2 (tonnes)');
    });

    it('falls back to the spread copy when the field object carries none', () => {
        const component = build();
        component.item = { name: 'field4', tableColumns: declared, field: {} } as any;

        expect(component.hasDeclaredColumns).toBe(true);
    });

    it('has none for an array element handed in without an owner field', () => {
        const component = build();
        component.item = { name: 'field4', index: '0' } as any;

        expect(component.hasDeclaredColumns).toBe(false);
    });

    it('takes them from ownerField for an array element', () => {
        const component = build();
        component.item = { name: 'field4', index: '0' } as any;
        component.ownerField = { tableColumns: declared } as any;

        expect(component.hasDeclaredColumns).toBe(true);
        expect(component.previewHeaderNameFor('year', 0)).toBe('Year');
    });

    it('has none when nothing declares columns', () => {
        const component = build();
        component.item = { name: 'field4', field: {} } as any;

        expect(component.hasDeclaredColumns).toBe(false);
        expect(component.previewHeaderNameFor('C1', 0)).toBe('A');
    });

    it('falls back to spreadsheet letters for a value that carries keys but no names', () => {
        const component = build();
        component.item = {
            name: 'field4',
            field: {},
            control: { value: JSON.stringify({ type: 'table', columnKeys: ['C1', 'C2'], rows: [] }) },
        } as any;

        expect(component.previewHeaderNameFor('C1', 0)).toBe('A');
        expect(component.previewHeaderNameFor('C2', 1)).toBe('B');
    });

    it('uses the stored names when the value carries them', () => {
        const component = build();
        component.item = {
            name: 'field4',
            field: {},
            control: {
                value: JSON.stringify({
                    type: 'table',
                    columnKeys: ['year', 'co2_tonnes'],
                    columnNames: ['Year', 'CO2 (tonnes)'],
                    rows: [],
                }),
            },
        } as any;

        expect(component.previewHeaderNameFor('year', 0)).toBe('Year');
        expect(component.previewHeaderNameFor('co2_tonnes', 1)).toBe('CO2 (tonnes)');
    });

    describe('CSV download names', () => {
        afterEach(() => vi.restoreAllMocks());

        for (const repeated of [false, true]) {
            it(`uses the form description for a downloaded file with repeated=${repeated}`, async () => {
                const component = build([], new CsvService());
                const description = 'BECH4,manure/y: (one row per project instance and year)';
                const control = { value: JSON.stringify({ type: 'table', columnKeys: ['C1'], rows: [{ C1: '10' }] }) };
                component.item = repeated
                    ? { name: 'field4', index: '0', control } as any
                    : { name: 'field4', title: 'Technical title', description, field: {}, control } as any;
                component.ownerField = { description: repeated ? description : 'Other description' } as any;
                const names: string[] = [];
                vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function(this: HTMLAnchorElement) {
                    names.push(this.download);
                });

                await component.downloadCsv();

                expect(names).toEqual(['BECH4,manure_y_ (one row per project instance and year).csv']);
                expect(component.importError).toBeUndefined();
            });
        }

        it('uses a timestamp when the form description is empty', () => {
            const component = build();
            component.item = { name: 'field4', title: 'Title', description: '', field: {} } as any;
            vi.spyOn(Date, 'now').mockReturnValue(1795624180459);

            expect(component['makeDownloadFileName']()).toBe('table-1795624180459.csv');
        });
    });

    it('shows blank preview rows only when columns are declared', () => {
        const withColumns = build();
        withColumns.item = { name: 'field4', field: { tableColumns: declared } } as any;

        expect(withColumns.previewHeaderKeysLimited).toEqual(['year', 'co2_tonnes']);
        expect(withColumns.previewRowsLimited.length).toBe(4);
        expect(withColumns.previewRowsLimited[0]).toEqual({ year: '', co2_tonnes: '' });
        expect(withColumns.previewRowsLimited).toBe(withColumns.previewRowsLimited);

        const without = build();
        without.item = { name: 'field4', field: {} } as any;

        expect(without.previewHeaderKeysLimited).toEqual([]);
        expect(without.previewRowsLimited).toEqual([]);
    });

    it('puts the full column name on the preview header as a tooltip', () => {
        const longName = 'Estimated net reductions and removals (tCO2e)';
        build([TooltipModule]);
        const fixture = TestBed.createComponent(TableFieldComponent);
        fixture.componentInstance.item = {
            name: 'field4',
            field: { tableColumns: [{ name: longName, key: 'net' }] },
        } as any;
        fixture.detectChanges();

        const header = fixture.debugElement.query(By.css('.table-field__cell--head'));

        expect(header.injector.get(Tooltip).content).toBe(longName);
        expect(header.nativeElement.querySelector('.table-field__head-text')?.textContent?.trim()).toBe(longName);
    });

    it('keeps the uploaded file in the browser when the field is destroyed', () => {
        const deleted: string[] = [];
        TestBed.resetTestingModule();
        TestBed.configureTestingModule({
            declarations: [TableFieldComponent],
            providers: [
                { provide: DialogService, useValue: {} },
                { provide: CsvService, useValue: {} },
                { provide: ArtifactService, useValue: {} },
                {
                    provide: IndexedDbRegistryService,
                    useValue: {
                        registerStores: () => Promise.resolve(),
                        delete: (_db: string, _store: string, key: string) => {
                            deleted.push(key);
                            return Promise.resolve();
                        }
                    }
                },
                { provide: GzipService, useValue: {} },
                { provide: IPFSService, useValue: {} },
            ],
            schemas: [CUSTOM_ELEMENTS_SCHEMA],
        });

        const component = TestBed.createComponent(TableFieldComponent).componentInstance;
        component.item = { name: 'field4', field: {} } as any;
        vi.spyOn(component as any, 'readTable').mockReturnValue({
            type: 'table',
            columnKeys: [],
            rows: [],
            idbKey: 'policy__block__field4__0'
        });

        component.ngOnDestroy();

        expect(deleted).toEqual([]);
    });
    describe('opening a table that also carries an older server file', () => {
        const open = async (hasLocalRecord: boolean, preset?: string) => {
            const downloads: string[] = [];
            TestBed.resetTestingModule();
            TestBed.configureTestingModule({
                declarations: [TableFieldComponent],
                providers: [
                    { provide: DialogService, useValue: {} },
                    { provide: CsvService, useValue: {} },
                    {
                        provide: ArtifactService,
                        useValue: {
                            getFileBlob: (fileId: string) => {
                                downloads.push(`file:${fileId}`);
                                return { subscribe: () => undefined };
                            }
                        }
                    },
                    {
                        provide: IndexedDbRegistryService,
                        useValue: {
                            registerStores: () => Promise.resolve(),
                            get: async (_db: string, _store: string, key: string) =>
                                hasLocalRecord && key === 'p1__b1__restored' ? { id: key, blob: new Blob(['x']) } : undefined
                        }
                    },
                    { provide: GzipService, useValue: {} },
                    {
                        provide: IPFSService,
                        useValue: {
                            getFile: (cid: string) => {
                                downloads.push(`cid:${cid}`);
                                return { subscribe: () => undefined };
                            }
                        }
                    },
                ],
                schemas: [CUSTOM_ELEMENTS_SCHEMA],
            });
            const component = TestBed.createComponent(TableFieldComponent).componentInstance;
            const value = JSON.stringify({
                type: 'table',
                columnKeys: ['v'],
                columnNames: ['V'],
                rows: [{ v: '100' }, { v: '200' }],
                idbKey: 'p1__b1__restored',
                cid: 'old-cid'
            });
            const control = new FormControl<string | null>(value);
            component.item = { name: 'table', field: {}, control, preset } as any;

            await component.ngOnInit();

            return { downloads, rows: JSON.parse(String(control.value)).rows };
        };

        it('keeps the rows restored in the browser and does not download the older file', async () => {
            const preset = JSON.stringify({ type: 'table', cid: 'preset-cid' });

            const result = await open(true, preset);

            expect(result.downloads).toEqual([]);
            expect(result.rows).toEqual([{ v: '100' }, { v: '200' }]);
        });

        it('still downloads the server file when the browser has no rows for the table', async () => {
            const result = await open(false);

            expect(result.downloads).toEqual(['cid:old-cid']);
        });
    });

    describe('browser key of an imported table', () => {
        const importInto = async (value: string | null): Promise<{ idbKey: string; stored: string[] }> => {
            const stored: string[] = [];
            TestBed.resetTestingModule();
            TestBed.configureTestingModule({
                declarations: [TableFieldComponent],
                providers: [
                    { provide: DialogService, useValue: {} },
                    { provide: CsvService, useValue: { parseCsvToTable: () => ({ columnKeys: ['C1'], rows: [{ C1: '1' }] }) } },
                    { provide: ArtifactService, useValue: {} },
                    {
                        provide: IndexedDbRegistryService,
                        useValue: {
                            registerStores: () => Promise.resolve(),
                            put: async (_db: string, _store: string, record: { id: string }) => {
                                stored.push(record.id);
                            },
                        },
                    },
                    { provide: GzipService, useValue: { gzip: async (file: File) => file } },
                    { provide: IPFSService, useValue: {} },
                ],
                schemas: [CUSTOM_ELEMENTS_SCHEMA],
            });
            const component = TestBed.createComponent(TableFieldComponent).componentInstance;
            const control = new FormControl<string | null>(value);
            component.item = { name: 'valueAppliedFor', field: {}, control } as any;
            component.policyId = 'p1';
            component.blockId = 'b1';

            await component.onFileChange({ target: { files: [new File(['C1\n1'], 'p.csv')], value: '' } } as any);

            return { idbKey: JSON.parse(String(control.value)).idbKey, stored };
        };

        it('gives two tables with the same field name different keys under the policy prefix', async () => {
            const first = await importInto(null);
            const second = await importInto(null);

            expect(first.idbKey.startsWith('p1__b1__')).toBe(true);
            expect(second.idbKey.startsWith('p1__b1__')).toBe(true);
            expect(first.idbKey).not.toBe(second.idbKey);
            expect(first.idbKey).not.toContain('valueAppliedFor');
            expect(first.stored).toEqual([first.idbKey]);
        });

        it('keeps the key a table already has', async () => {
            const existing = JSON.stringify({ type: 'table', columnKeys: ['C1'], rows: [], idbKey: 'p1__b1__valueAppliedFor__0' });

            const result = await importInto(existing);

            expect(result.idbKey).toBe('p1__b1__valueAppliedFor__0');
            expect(result.stored).toEqual(['p1__b1__valueAppliedFor__0']);
        });
    });

    describe('importing a CSV into a table with declared columns', () => {
        const wideColumns = Array.from({ length: 11 }, (_, index) => ({ name: `Column ${index + 1}`, key: `c${index + 1}` }));
        const wideCsv = [
            wideColumns.map((column) => column.key).join(','),
            wideColumns.map((_, index) => String(index + 1)).join(','),
        ].join('\n');

        const importWide = async (value: string | null) => {
            const csvService = new CsvService();
            const stored: Blob[] = [];
            const records = new Map<string, { blob: Blob }>();
            const editor = { rowData: [] as Record<string, string>[], onClose: new Subject<any>() };
            TestBed.resetTestingModule();
            TestBed.configureTestingModule({
                declarations: [TableFieldComponent],
                providers: [
                    { provide: CsvService, useValue: csvService },
                    { provide: ArtifactService, useValue: {} },
                    {
                        provide: IndexedDbRegistryService,
                        useValue: {
                            registerStores: () => Promise.resolve(),
                            put: async (_db: string, _store: string, record: { id: string; blob: Blob }) => {
                                stored.push(record.blob);
                                records.set(record.id, record);
                            },
                            get: async (_db: string, _store: string, id: string) => records.get(id),
                        },
                    },
                    { provide: GzipService, useValue: { gzip: async (file: File) => file } },
                    { provide: IPFSService, useValue: {} },
                ],
                schemas: [CUSTOM_ELEMENTS_SCHEMA],
            });
            TestBed.overrideComponent(TableFieldComponent, {
                set: {
                    providers: [{
                        provide: DialogService,
                        useValue: {
                            open: (_component: unknown, config: { data: { rowData: Record<string, string>[] } }) => {
                                editor.rowData = config.data.rowData;
                                return { onClose: editor.onClose };
                            },
                        },
                    }],
                },
            });
            const component = TestBed.createComponent(TableFieldComponent).componentInstance;
            const control = new FormControl<string | null>(value);
            component.item = { name: 'wide', field: { tableColumns: wideColumns }, control } as any;
            component.policyId = 'p1';
            component.blockId = 'b1';

            await component.onFileChange({ target: { files: [new File([wideCsv], 'wide.csv')], value: '' } } as any);

            const saveInEditor = async () => {
                await component.openModal();
                editor.onClose.next({ rowData: editor.rowData });
                await new Promise((resolve) => setTimeout(resolve));
                return JSON.parse(String(control.value));
            };

            return { csvService, stored, saveInEditor, table: JSON.parse(String(control.value)) };
        };

        it('keeps every column key, so the stored file is read back with the columns after ten', async () => {
            const { csvService, stored, table } = await importWide(null);

            expect(table.columnKeys).toEqual(wideColumns.map((column) => column.key));
            expect(table.columnNames).toEqual(wideColumns.map((column) => column.name));
            expect(Object.keys(table.rows[0])).toHaveLength(10);

            const reread = csvService.parseCsvToTable(await stored[0].text(), ',', table.columnKeys);
            expect(reread.rows[0]['c11']).toBe('11');
        });

        it('keeps every column key after Save in the table editor, so the columns after ten survive', async () => {
            const { csvService, stored, saveInEditor } = await importWide(null);

            const saved = await saveInEditor();

            expect(saved.columnKeys).toEqual(wideColumns.map((column) => column.key));
            expect(saved.columnNames).toEqual(wideColumns.map((column) => column.name));
            expect(stored).toHaveLength(2);

            const reread = csvService.parseCsvToTable(await stored[1].text(), ',', saved.columnKeys);
            expect(reread.rows[0]['c11']).toBe('11');
        });

        it('forgets the server file of the earlier value, so Submit stores a new file', async () => {
            const earlier = JSON.stringify({
                type: 'table',
                columnKeys: ['c1'],
                columnNames: ['Column 1'],
                fileId: 'earlier-file',
                cid: 'earlier-cid',
            });

            const { table } = await importWide(earlier);

            expect(table.fileId).toBeUndefined();
            expect(table.cid).toBeUndefined();
            expect(table.idbKey.startsWith('p1__b1__')).toBe(true);
        });
    });

    it('exposes declared column actions before data exists and leaves undeclared columns without Fx', () => {
        const component = build();
        component.item = { name: 'table', field: { tableColumns: declared } } as any;
        const action = { label: 'Show formulas for Year', open: vi.fn() };
        component.formulaActions = { column: key => key === 'year' ? action : null };
        expect(component.columnFormula('year')).toBe(action);
        expect(component.columnFormula('co2_tonnes')).toBeNull();
        component.item = { name: 'table', field: {} } as any;
        expect(component.columnFormula('year')).toBeNull();
    });

    it('renders a clickable column Fx before a file is attached, including on a read-only form', () => {
        build([TableFormulaButtonComponent, TooltipModule]);
        const fixture = TestBed.createComponent(TableFieldComponent);
        const open = vi.fn();
        fixture.componentInstance.item = { name: 'table', field: { tableColumns: declared } } as any;
        fixture.componentInstance.readonly = true;
        fixture.componentInstance.formulaActions = { column: key => key === 'year' ? { label: 'Show Year formulas', open } : null };
        fixture.detectChanges();
        const buttons = fixture.nativeElement.querySelectorAll('app-table-formula-button button');
        expect(buttons.length).toBe(1);
        expect(buttons[0].disabled).toBe(false);
        buttons[0].click();
        expect(open).toHaveBeenCalledOnce();
    });

});
