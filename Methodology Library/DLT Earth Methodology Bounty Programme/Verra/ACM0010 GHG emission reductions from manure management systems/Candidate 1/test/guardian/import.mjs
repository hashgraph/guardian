import { load } from './load.mjs';
import fs from 'node:fs'; import './memory.mjs'; import { store } from './memory.mjs';
const { PolicyImportExport } = await load('common/dist/import-export/policy.js');
const { DatabaseServer } = await load('common/dist/database-modules/database-server.js');
const { NewNotifier } = await load('common/dist/notification/notifier.js');
const { SchemaImport } = await load(`guardian-service/dist/helpers/import-helpers/schema/schema-import.js`); const { PolicyImportExportHelper } = await load(`guardian-service/dist/helpers/import-helpers/policy/policy-import-helper.js`); const { generateSchemaContext } = await load(`guardian-service/dist/helpers/import-helpers/schema/schema-publish-helper.js`);
export const TOPIC = '0.0.700'; export const OWNER = { creator: '', owner: '', id: 'sr', username: 'registry' };
export async function importPolicy(file, ownerDid) {
    Object.assign(OWNER, { creator: ownerDid, owner: ownerDid });
    const parts = await PolicyImportExport.parseZipFile(fs.readFileSync(file), true);
    const job = new SchemaImport('COMMON', NewNotifier.empty()); job.resolveAccount = async () => {}; job.resolveTopic = async () => { job.topicId = TOPIC; job.owner = OWNER; };
    const result = await job.import(parts.schemas, OWNER, { topicId: TOPIC, category: 'POLICY' }, 'sr');
    const system = new SchemaImport('COMMON', NewNotifier.empty()); system.resolveAccount = async () => {}; system.resolveTopic = async () => { system.topicId = TOPIC; system.owner = OWNER; };
    if (parts.systemSchemas?.length) { await system.importSystem(parts.systemSchemas, OWNER, { topicId: TOPIC, category: 'SYSTEM' }, 'sr'); }
    return { parts, result };
}
export { store, DatabaseServer, PolicyImportExportHelper, generateSchemaContext };
