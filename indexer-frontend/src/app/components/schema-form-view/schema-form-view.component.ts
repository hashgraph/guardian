import {
    DatePipe,
    JsonPipe,
    NgFor,
    NgIf,
    NgTemplateOutlet,
} from '@angular/common';
import {
    ChangeDetectionStrategy,
    ChangeDetectorRef,
    Component,
    Input,
    QueryList,
    ViewChildren,
} from '@angular/core';
import { ButtonModule } from 'primeng/button';
import { FormsModule } from '@angular/forms';
import { SchemaField, Schema } from '@indexer/interfaces';
import { DialogService } from 'primeng/dynamicdialog';
import { FormulasViewDialog } from '../../dialogs/formulas-view-dialog/formulas-view-dialog.component';
import {TableViewerComponent} from '../table-viewer/table-viewer.component';
import { PaginatorComponent } from '../paginator/paginator.component';
import { isSafeHref, richTextToText, withNewTabLinks } from './rich-text-view';
import { collectImageReferences, markdownToHtml } from './markdown-view';
import { ArtifactsService } from '@services/artifacts.service';
import { IndexerDialogService } from '@services/indexer-dialog.service';
import { firstValueFrom } from 'rxjs';

const GEO_JSON_MAX_ROWS = 10;
const RECORDS_PAGE_SIZE = 25;
const RECORD_TEXT_VALUES = 4;

/**
 * Form view by schema
 */
@Component({
    selector: 'app-schema-form-view',
    templateUrl: './schema-form-view.component.html',
    styleUrls: ['./schema-form-view.component.scss'],
    standalone: true,
    imports: [
        ButtonModule,
        NgIf,
        NgFor,
        NgTemplateOutlet,
        JsonPipe,
        FormsModule,
        TableViewerComponent,
        PaginatorComponent,
    ],
    providers: [DatePipe, { provide: DialogService, useClass: IndexerDialogService }],
    changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SchemaFormViewComponent {
    @Input('private-fields') hide: { [x: string]: boolean } = {};
    @Input('schema') schema?: Schema;
    @Input('fields') schemaFields!: SchemaField[];
    @Input('delimiter-hide') delimiterHide: boolean = false;
    @Input('values') values: any;
    @Input() formulas?: any;
    @Input('analytics') analytics?: any;

    @ViewChildren(SchemaFormViewComponent) private forms!: QueryList<SchemaFormViewComponent>;

    fields: any[] | undefined = [];
    readonly recordsPageSizes = [10, 25, 50, 100];

    private resolvedImages = new Map<string, string | null>();
    private pendingImages = new Map<string, Promise<string | null>>();
    private loadingGeoFiles = new Set<string>();
    private geoFileErrors = new Map<string, string>();

    constructor(
        private dialogService: DialogService,
        private changeDetector: ChangeDetectorRef,
        private artifacts: ArtifactsService,
        private datePipe: DatePipe
    ) { }

    isBooleanView(item: boolean | any): string {
        return typeof item === 'boolean' ? String(item) : 'Unset';
    }

    ngOnChanges() {
        this.hide = this.hide || {};
        if (this.schemaFields) {
            this.update(this.schemaFields);
            return;
        } else if (this.schema) {
            this.update(this.schema.fields);
            return;
        }
        this.update();
    }

    update(schemaFields?: SchemaField[]) {
        if (!schemaFields) {
            return;
        }

        const fields: any[] = [];
        for (const field of schemaFields) {
            if (this.hide[field.name]) {
                continue;
            }
            const item: any = {
                ...field,
                fullPath: field.fullPath || '',
                hide: false,
                isInvalidType: false,
            };
            if (!field.isArray && !field.isRef) {
                item.value =
                    !this.values ||
                        this.values[item.name] === null ||
                        this.values[item.name] === undefined
                        ? ''
                        : this.values[item.name];
                if (this.isRichText(item)) {
                    this.loadRichTextImages(item.value);
                }
            }
            if (!field.isArray && field.isRef) {
                item.fields = field.fields;
            }

            if (field.isArray && !field.isRef) {
                let value: any = [];
                if (
                    this.values &&
                    this.values[item.name] !== null &&
                    this.values[item.name] !== undefined
                ) {
                    const fieldValue = this.values[item.name];
                    if (Array.isArray(fieldValue)) {
                        value = fieldValue.map((fieldItem) => {
                            return {
                                value: fieldItem,
                            };
                        });
                    } else {
                        value = [
                            {
                                value: fieldValue,
                            },
                        ];
                        item.isInvalidType = true;
                    }
                }

                if (this.isRichText(item)) {
                    for (const listItem of value) {
                        this.loadRichTextImages(listItem.value);
                    }
                }

                item.list = value;
            }

            if (field.isArray && field.isRef) {
                item.fields = field.fields;
                let value = [];
                if (Array.isArray(this.values?.[item.name])) {
                    value = this.values[item.name];
                }

                item.list = value;
                item.open = new Set<number>();
                item.paged = value.length > RECORDS_PAGE_SIZE;
                this.setPage(item, { pageIndex: 0, pageSize: RECORDS_PAGE_SIZE });
            }
            fields.push(item);
        }
        this.fields = fields;
    }

    setPage(item: any, { pageIndex, pageSize }: { pageIndex: number, pageSize: number }) {
        const start = pageIndex * pageSize;
        item.pageIndex = pageIndex;
        item.pageSize = pageSize;
        item.page = item.list.slice(start, start + pageSize).map((value: any, position: number) => {
            const index = start + position;
            const [title, ...details] = this.getRecordTexts(item.fields, value);
            return {
                index,
                value,
                title: title ?? `${item.description} #${index + 1}`,
                details: details.join(' · '),
            };
        });
    }

    private getRecordTexts(fields: SchemaField[] | undefined, value: any): string[] {
        const texts: string[] = [];
        for (const field of fields || []) {
            if (field.isArray || field.isRef || field.hidden || field.customType === 'table' || this.hide[field.name]) {
                continue;
            }
            const fieldValue = value?.[field.name];
            const text = this.isRichText(field)
                ? richTextToText(this.getRichTextValue(fieldValue))
                : typeof fieldValue === 'object' ? '' : String(fieldValue ?? '');
            if (text) {
                texts.push(text);
            }
            if (texts.length === RECORD_TEXT_VALUES) {
                break;
            }
        }
        return texts;
    }

    toggleRecord(item: any, index: number) {
        if (!item.open.delete(index)) {
            item.open.add(index);
        }
    }

    expandAll(item: any) {
        item.page.forEach((record: any) => item.open.add(record.index));
    }

    collapseAll(item: any) {
        item.page.forEach((record: any) => item.open.delete(record.index));
    }

    hasOpenRecords(item: any): boolean {
        return item.page.some((record: any) => item.open.has(record.index));
    }

    openField(fullPath: string): boolean {
        if (this.fields?.some((item) => item.fullPath === fullPath) || this.openFieldInForms(fullPath)) {
            return true;
        }
        for (const item of this.fields || []) {
            if (!item.isArray || !this.isNested(item)) {
                continue;
            }
            const hasField = (value: any) => this.hasField(item.fields, value, fullPath);
            let index = item.page.find((record: any) => hasField(record.value))?.index ?? -1;
            if (index < 0) {
                index = item.list.findIndex(hasField);
                if (index < 0) {
                    continue;
                }
                this.setPage(item, { pageIndex: Math.floor(index / item.pageSize), pageSize: item.pageSize });
            }
            item.open.add(index);
            this.changeDetector.markForCheck();
            this.changeDetector.detectChanges();
            return this.openFieldInForms(fullPath);
        }
        return false;
    }

    private openFieldInForms(fullPath: string): boolean {
        return this.forms.some((form) => form.openField(fullPath));
    }

    private hasField(fields: SchemaField[] | undefined, values: any, fullPath: string): boolean {
        return !!fields?.some((field) => {
            if (this.hide[field.name]) {
                return false;
            }
            if (field.fullPath === fullPath) {
                return true;
            }
            const value = values?.[field.name];
            if (!value || !this.isNested(field)) {
                return false;
            }
            return field.isArray
                ? Array.isArray(value) && value.some((record) => this.hasField(field.fields, record, fullPath))
                : this.hasField(field.fields, value, fullPath);
        });
    }

    private isNested(item: SchemaField): boolean {
        return item.isRef && item.customType !== 'geo';
    }

    isTime(item: SchemaField): boolean {
        return item.type === 'string' && item.format === 'time';
    }

    isDate(item: SchemaField): boolean {
        return item.type === 'string' && item.format === 'date';
    }

    isDateTime(item: SchemaField): boolean {
        return item.type === 'string' && item.format === 'date-time';
    }

    getDateTime(value: any): any {
        try {
            return this.datePipe.transform(value, 'medium');
        } catch {
            return value;
        }
    }

    isBoolean(item: SchemaField): boolean {
        return item.type === 'boolean';
    }

    isIPFS(item: SchemaField): boolean {
        return (
            item.pattern === '^((https)://)?ipfs.io/ipfs/.+' ||
            item.pattern === '^ipfs://.+'
        );
    }

    isInput(item: SchemaField): boolean {
        return (
            (item.type === 'string' ||
                item.type === 'number' ||
                item.type === 'integer') &&
            item.format !== 'date' &&
            item.format !== 'time' &&
            item.format !== 'date-time' &&
            item.customType !== 'table' &&
            item.customType !== 'richText'
        );
    }

    isRichText(item: SchemaField): boolean {
        return item.customType === 'richText';
    }

    getRichTextValue(value: unknown): string {
        const markdown = typeof value === 'string' ? value : '';
        const resolved = new Map<string, string>();
        for (const reference of collectImageReferences(markdown)) {
            const source = this.resolvedImages.get(reference);
            if (source) {
                resolved.set(reference, source);
            }
        }
        return withNewTabLinks(markdownToHtml(markdown, resolved));
    }

    private loadRichTextImages(value: unknown): void {
        const references = collectImageReferences(typeof value === 'string' ? value : '');
        if (!references.length) {
            return;
        }
        Promise.all(references.map((reference) => this.loadImage(reference)))
            .finally(() => this.changeDetector.markForCheck());
    }

    private async loadImage(reference: string): Promise<string | null> {
        if (this.resolvedImages.has(reference)) {
            return this.resolvedImages.get(reference) || null;
        }

        let request = this.pendingImages.get(reference);
        if (!request) {
            const cid = reference.replace(/^ipfs:\/\//, '');
            const fileId = this.analytics?.richTextImages?.[cid];
            if (!fileId) {
                return null;
            }
            request = firstValueFrom(this.artifacts.getFileBlob(fileId))
                .then(response => {
                    const blob = response.body;
                    if (!blob) throw new Error('Image is not available');
                    return new Promise<string>((resolve, reject) => {
                        const reader = new FileReader();
                        reader.onload = () => typeof reader.result === 'string'
                            ? resolve(reader.result) : reject(new Error('Image could not be read'));
                        reader.onerror = () => reject(new Error('Image could not be read'));
                        reader.readAsDataURL(new Blob([blob], { type: 'image/jpeg' }));
                    });
                })
                .catch(() => null)
                .finally(() => this.pendingImages.delete(reference));
            this.pendingImages.set(reference, request);
        }

        const source = await request;
        if (source) this.resolvedImages.set(reference, source);
        return source;
    }

    onRichTextLinkClick(event: MouseEvent): void {
        const target = event.target;
        if (!(target instanceof Element)) {
            return;
        }
        const link = target.closest('a');
        const href = link?.getAttribute('href') || '';
        if (!href || !isSafeHref(href)) {
            return;
        }
        event.preventDefault();
        window.open(href, '_blank', 'noopener,noreferrer');
    }

    getGeoRows(value: unknown): number {
        const lines = JSON.stringify(value, null, 2)?.split('\n').length || 1;
        return Math.min(lines, GEO_JSON_MAX_ROWS);
    }

    isGeoFileLoading(link: any): boolean {
        return !!link?.cid && this.loadingGeoFiles.has(link.cid);
    }

    getGeoFileError(link: any): string | undefined {
        return link?.cid ? this.geoFileErrors.get(link.cid) : undefined;
    }

    getGeoFileId(link: any): string | undefined {
        return link?.cid ? this.analytics?.geoFiles?.[link.cid] : undefined;
    }

    async downloadGeoFile(link: any): Promise<void> {
        const cid = link?.cid;
        const fileId = this.getGeoFileId(link);
        if (!cid || !fileId || this.loadingGeoFiles.has(cid)) {
            return;
        }
        this.loadingGeoFiles.add(cid);
        this.geoFileErrors.delete(cid);
        this.changeDetector.markForCheck();
        try {
            const response = await firstValueFrom(this.artifacts.getFileBlob(fileId));
            if (!response.body) {
                throw new Error('File not found');
            }
            let blob: Blob = response.body;
            const head = new Uint8Array(await blob.slice(0, 2).arrayBuffer());
            if (head[0] === 0x1f && head[1] === 0x8b) {
                blob = await new Response(
                    blob.stream().pipeThrough(new DecompressionStream('gzip'))
                ).blob();
            }
            const url = URL.createObjectURL(blob);
            const anchor = document.createElement('a');
            anchor.href = url;
            anchor.download = link.name || cid;
            document.body.appendChild(anchor);
            anchor.click();
            anchor.remove();
            URL.revokeObjectURL(url);
        } catch {
            this.geoFileErrors.set(cid, 'Failed to download the original file.');
        } finally {
            this.loadingGeoFiles.delete(cid);
            this.changeDetector.markForCheck();
        }
    }

    isPrefix(item: SchemaField): boolean {
        return item.unitSystem === 'prefix';
    }

    isPostfix(item: SchemaField): boolean {
        return item.unitSystem === 'postfix';
    }

    public isFormulas(item: any) {
        return this.formulas ? this.formulas[item.fullPath] : undefined;
    }

    public showFormulas(formulas: any) {
        const dialogRef = this.dialogService.open(FormulasViewDialog, {
            showHeader: false,
            width: '950px',
            styleClass: 'guardian-dialog',
            data: formulas,
        });
        dialogRef?.onClose.subscribe((result: any) => { });
    }
}
