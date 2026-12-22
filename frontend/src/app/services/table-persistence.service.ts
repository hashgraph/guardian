import { Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { ArtifactService } from './artifact.service';
import { IPFSService } from './ipfs.service';
import { IndexedDbRegistryService } from './indexed-db-registry.service';
import { ITableField } from '@guardian/interfaces';
import { GzipService } from './gzip.service';

import {DB_NAME, STORES_NAME} from "../constants";

@Injectable({ providedIn: 'root' })
export class TablePersistenceService {
    private draftMode = false;
    private pendingGridFsFiles: { fileId: string; idbKey: string }[] = [];
    private uploadedByKey = new Map<string, { fileId: string; cid: string | null }>();
    private storesReady?: Promise<void>;

    constructor(
        private artifactService: ArtifactService,
        private ipfsService: IPFSService,
        private indexedDb: IndexedDbRegistryService,
        private gzip: GzipService
    ) {}

    public async persistTablesInDocument(root: unknown, isDryRun: boolean, policyId: string = '', blockId: string = '', draft: boolean = false): Promise<void> {
        this.draftMode = draft;
        this.pendingGridFsFiles = [];
        this.uploadedByKey.clear();
        await this.visitNode(root, isDryRun);
    }

    public async inlineTablesForPreview(root: unknown): Promise<void> {
        await this.visitPreviewNode(root);
    }

    private async visitPreviewNode(node: unknown): Promise<void> {
        if (Array.isArray(node)) {
            for (let index = 0; index < node.length; index += 1) {
                const element = node[index];
                if (typeof element === 'string') {
                    node[index] = await this.inlineTableString(element);
                } else {
                    await this.visitPreviewNode(element);
                }
            }
            return;
        }

        if (node && typeof node === 'object') {
            for (const key of Object.keys(node)) {
                const value = Reflect.get(node, key);
                if (typeof value === 'string') {
                    Reflect.set(node, key, await this.inlineTableString(value));
                } else {
                    await this.visitPreviewNode(value);
                }
            }
        }
    }

    private async inlineTableString(input: string): Promise<string> {
        const parsed = this.tryParseTable(input);
        const idbKey = parsed?.idbKey?.trim();
        if (!parsed || !idbKey) {
            return input;
        }
        const csv = await this.readCsvFromIndexedDb(idbKey);
        if (csv === null) {
            return input;
        }
        const inline: Record<string, unknown> = { type: 'table', fileId: `preview-${idbKey}`, csv };
        if (Array.isArray(parsed.columnNames) && parsed.columnNames.length) {
            inline['columnNames'] = parsed.columnNames;
            if (Array.isArray(parsed.columnKeys) && parsed.columnKeys.length) {
                inline['columnKeys'] = parsed.columnKeys;
            }
        }
        return JSON.stringify(inline);
    }

    public async collectTablesForDraftFile(root: unknown): Promise<Record<string, string>> {
        const tables: Record<string, string> = {};
        await this.visitTableStrings(root, async (table) => {
            const idbKey = table.idbKey?.trim();
            if (!idbKey || Object.prototype.hasOwnProperty.call(tables, idbKey)) {
                return;
            }
            const csv = await this.readCsvFromIndexedDb(idbKey);
            if (csv !== null) {
                tables[idbKey] = csv;
            }
        });
        return tables;
    }

    private async visitTableStrings(node: unknown, visit: (table: ITableField) => Promise<void>): Promise<void> {
        if (typeof node === 'string') {
            const table = this.tryParseTable(node);
            if (table) {
                await visit(table);
            }
            return;
        }
        if (node && typeof node === 'object') {
            for (const value of Object.values(node)) {
                await this.visitTableStrings(value, visit);
            }
        }
    }

    private async readCsvFromIndexedDb(idbKey: string): Promise<string | null> {
        const file = await this.readFileFromIndexedDb(idbKey);
        if (!file) {
            return null;
        }
        return await this.gzip.gunzipToText(file);
    }

    private async saveCsvToIndexedDb(idbKey: string, csv: string): Promise<boolean> {
        const file = new File([csv], 'table.csv', { type: 'text/csv;charset=utf-8' });
        const blob = await this.gzip.gzip(file);
        return await this.saveToIndexedDb(DB_NAME.TABLES, STORES_NAME.FILES_STORE, {
            id: idbKey,
            originalName: file.name,
            originalSize: file.size,
            gzSize: blob.size,
            delimiter: ',',
            createdAt: Date.now(),
            blob
        });
    }

    private ensureStores(): Promise<void> {
        if (!this.storesReady) {
            this.storesReady = this.indexedDb.registerStores(DB_NAME.TABLES, [
                { name: STORES_NAME.DRAFT_STORE, options: { keyPath: 'id' } },
                { name: STORES_NAME.FILES_STORE, options: { keyPath: 'id' } },
                { name: STORES_NAME.FILES_VIEW_STORE, options: { keyPath: 'id' } }
            ]);
        }
        return this.storesReady;
    }

    private async copyToDraftStore(idbKey: string): Promise<boolean> {
        const key = (idbKey || '').trim();
        if (!key) {
           return false;
        }

        try {
            const rec: any = await this.indexedDb.get(DB_NAME.TABLES, STORES_NAME.FILES_STORE, key);
            if (!rec) {
                return false;
            }

            await this.indexedDb.put(DB_NAME.TABLES, STORES_NAME.DRAFT_STORE, { ...rec, id: key });
            return true;
        } catch {
            return false;
        }
    }

    private async visitNode(node: unknown, isDryRun: boolean): Promise<void> {
        if (Array.isArray(node)) {
            for (let index = 0; index < node.length; index += 1) {
                const element = node[index];
                if (typeof element === 'string') {
                    node[index] = await this.processTableString(element, isDryRun);
                } else {
                    await this.visitNode(element, isDryRun);
                }
            }
            return;
        }

        if (node && typeof node === 'object') {
            const object = node as Record<string, unknown>;
            const keys = Object.keys(object);
            for (const key of keys) {
                const value = object[key];
                if (typeof value === 'string') {
                    object[key] = await this.processTableString(value, isDryRun);
                } else {
                    await this.visitNode(value, isDryRun);
                }
            }
        }
    }

    private async processTableString(input: string, isDryRun: boolean): Promise<string> {
        const parsed = this.tryParseTable(input);
        if (!parsed) {
            return input;
        }

        const idbKey = parsed.idbKey?.trim();
        const existingFileId = parsed.fileId?.trim();
        const existingCid = parsed.cid?.trim();

        if (this.draftMode) {
            if (idbKey) {
                await this.copyToDraftStore(idbKey);
            }

            return input;
        }

        const uploaded = idbKey ? this.uploadedByKey.get(idbKey) : undefined;
        if (uploaded) {
            return this.buildCompactTableJson(uploaded.fileId, uploaded.cid, parsed.columnKeys, parsed.columnNames);
        }

        let fileFromIndexedDb: File | null = null;
        if (idbKey) {
            fileFromIndexedDb = await this.readFileFromIndexedDb(idbKey);
        }

        if (fileFromIndexedDb) {
            const fileId = await this.uploadToGridFs(fileFromIndexedDb, idbKey ?? "", existingFileId);
            const cid = await this.uploadToIpfs(fileFromIndexedDb, isDryRun);
            this.uploadedByKey.set(idbKey ?? "", { fileId, cid });
            await this.deleteFromIndexedDb(idbKey);
            return this.buildCompactTableJson(fileId, cid, parsed.columnKeys, parsed.columnNames);
        }

        return this.buildCompactTableJson(
            existingFileId || null,
            existingCid || null,
            parsed.columnKeys,
            parsed.columnNames
        );
    }

    private tryParseTable(value: unknown): ITableField | null {
        if (typeof value !== 'string') {
            return null;
        }

        const trimmed = value.trim();
        if (!trimmed) {
            return null;
        }

        if (!(trimmed.startsWith('{') || trimmed.startsWith('['))) {
            return null;
        }

        try {
            const parsed = JSON.parse(trimmed);
            if (parsed && parsed.type === 'table') {
                return parsed as ITableField;
            }
            return null;
        } catch {
            return null;
        }
    }


    private async readFileFromIndexedDb(key: string): Promise<File | null> {
        try {
            const record: any = await this.indexedDb.get(DB_NAME.TABLES, STORES_NAME.FILES_STORE, key);
            if (!record || !record.blob) {
                return null;
            }

            const blob: Blob = record.blob as Blob;
            const fileName = typeof record.originalName === 'string' && record.originalName ? record.originalName : 'table.csv.gz';
            const mimeType = (blob as any)?.type && String((blob as any).type).trim() ? String((blob as any).type).trim() : 'application/gzip';

            return new File([blob], fileName, { type: mimeType });
        } catch {
            return null;
        }
    }

    private async deleteFromIndexedDb(key?: string): Promise<void> {
        const normalized = (key || '').trim();
        if (!normalized) {
            return;
        }

        try {
            await this.indexedDb.delete(DB_NAME.TABLES, STORES_NAME.FILES_STORE, normalized);
            await this.indexedDb.delete(DB_NAME.TABLES, STORES_NAME.DRAFT_STORE, normalized);
        } catch {}
    }

    private async uploadToGridFs(file: File, idbKey: string, existingFileId?: string): Promise<string> {
        const response = await firstValueFrom(this.artifactService.upsertFile(file, existingFileId));

        const fileId = response.fileId;

        this.pendingGridFsFiles.push({
            fileId,
            idbKey,
        });

        return fileId;
    }

    private async uploadToIpfs(file: File, isDryRun: boolean): Promise<string | null> {
        if (isDryRun) {
            return null;
        }

        const cid = await firstValueFrom(this.ipfsService.addFileDirect(file));

        if (typeof cid === 'string' && cid.trim()) {
            return cid.trim();
        }

        return null;
    }

    private buildCompactTableJson(
        fileId?: string | null,
        cid?: string | null,
        columnKeys?: string[] | null,
        columnNames?: string[] | null
    ): string {
        const compact: any = { type: 'table' };

        if (fileId && fileId.trim()) {
            compact.fileId = fileId.trim();
        }

        if (cid && cid.trim()) {
            compact.cid = cid.trim();
        }

        if (Array.isArray(columnNames) && columnNames.length) {
            compact.columnNames = columnNames;

            if (Array.isArray(columnKeys) && columnKeys.length) {
                compact.columnKeys = columnKeys;
            }
        }

        return JSON.stringify(compact);
    }

    public async restoreTablesFromDraft(
        node: unknown,
        tables: Record<string, string> = {},
        keyPrefix?: string
    ): Promise<void> {
        await this.restoreTablesIn(node, tables, keyPrefix);
    }

    private async restoreTablesIn(
        node: unknown,
        tables: Record<string, string>,
        keyPrefix: string | undefined
    ): Promise<void> {
        if (Array.isArray(node)) {
            for (let index = 0; index < node.length; index += 1) {
                const element = node[index];

                if (typeof element === 'string') {
                    const tableField = this.tryParseTable(element);

                    if (tableField?.idbKey) {
                        const idbKey = await this.restoreTableKey(tableField.idbKey, tables, keyPrefix);
                        if (idbKey !== tableField.idbKey) {
                            node[index] = JSON.stringify({ ...tableField, idbKey });
                        }
                    }
                } else {
                    await this.restoreTablesIn(element, tables, keyPrefix);
                }
            }

            return;
        }

        if (node && typeof node === 'object') {
            const objectNode = node as Record<string, unknown>;
            const objectKeys = Object.keys(objectNode);

            for (const objectKey of objectKeys) {
                const objectValue = objectNode[objectKey];

                if (typeof objectValue === 'string') {
                    const tableField = this.tryParseTable(objectValue);

                    if (tableField?.idbKey) {
                        const idbKey = await this.restoreTableKey(tableField.idbKey, tables, keyPrefix);
                        if (idbKey !== tableField.idbKey) {
                            objectNode[objectKey] = JSON.stringify({ ...tableField, idbKey });
                        }
                    }
                } else {
                    await this.restoreTablesIn(objectValue, tables, keyPrefix);
                }
            }
        }
    }

    private async restoreTableKey(
        idbKey: string,
        tables: Record<string, string>,
        keyPrefix: string | undefined
    ): Promise<string> {
        const fileKey = idbKey.trim();
        if (keyPrefix === undefined || !Object.prototype.hasOwnProperty.call(tables, fileKey)) {
            await this.restoreOneFromDraft(idbKey, tables);
            return idbKey;
        }
        const freshKey = `${keyPrefix}__${crypto.randomUUID()}`;
        await this.restoreOneFromDraft(freshKey, { [freshKey]: tables[fileKey] });
        return freshKey;
    }

    private async restoreOneFromDraft(idbKey: string, tables: Record<string, string>): Promise<boolean> {
        const normalizedKey = (idbKey || '').trim();

        if (!normalizedKey) {
            return false;
        }

        try {
            await this.ensureStores();

            if (Object.prototype.hasOwnProperty.call(tables, normalizedKey)) {
                return await this.saveCsvToIndexedDb(normalizedKey, tables[normalizedKey]);
            }

            const draftRecord: any = await this.indexedDb.get(
                DB_NAME.TABLES,
                STORES_NAME.DRAFT_STORE,
                normalizedKey
            );

            if (!draftRecord) {
                return false;
            }

            await this.indexedDb.put(
                DB_NAME.TABLES,
                STORES_NAME.FILES_STORE,
                { ...draftRecord, id: normalizedKey }
            );

            return true;
        } catch {
            return false;
        }
    }

    public async rollbackIpfsUploads(): Promise<void> {
        const gridFiles = [...this.pendingGridFsFiles];
        this.pendingGridFsFiles = [];

        for (const { fileId, idbKey } of gridFiles) {
            try {
                const blob = await firstValueFrom(this.artifactService.getFileBlob(fileId));

                const csvText = await this.gzip.gunzipToText(blob);
                const originalSize = new Blob([csvText]).size;

                const record = {
                    id: idbKey,
                    originalName: `${fileId}.csv.gz`,
                    originalSize,
                    gzSize: blob.size,
                    delimiter: ',',
                    createdAt: Date.now(),
                    blob
                };

                await Promise.all([
                    this.saveToIndexedDb(DB_NAME.TABLES, STORES_NAME.FILES_STORE, record),
                    this.saveToIndexedDb(DB_NAME.TABLES, STORES_NAME.DRAFT_STORE, record)
                ]);

                await firstValueFrom(this.artifactService.deleteFile(fileId));
            } catch {}
        }
    }

    public async saveToIndexedDb(
        dbName: string,
        storeName: string,
        record: {
            id: string,
            originalName: string;
            originalSize: number;
            gzSize: number;
            delimiter: string;
            createdAt: number;
            blob: Blob;
        }
    ): Promise<boolean> {
        try {
            await this.indexedDb.put(dbName, storeName, record);
            return true;
        } catch {
            return false;
        }
    }
}
