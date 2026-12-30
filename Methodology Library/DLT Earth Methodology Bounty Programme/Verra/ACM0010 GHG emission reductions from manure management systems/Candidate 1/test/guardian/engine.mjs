import { load } from './load.mjs';
import { importPolicy, store, DatabaseServer, PolicyImportExportHelper, generateSchemaContext, TOPIC, OWNER } from './import.mjs';
const { ObjectId } = await load('node_modules/bson/lib/bson.cjs');
const { Users } = await load('common/dist/helpers/users.js');
const { Token } = await load('common/dist/entity/token.js');
const { Policy } = await load('common/dist/entity/policy.js');
const { DryRun } = await load('common/dist/entity/dry-run.js');
const { DataBaseHelper } = await load('common/dist/helpers/db-helper.js');
const { VcHelper } = await load('hedera/dist/vc-helper.js');
const { HederaDidDocument } = await load('hedera/dist/vcjs/index.js');
const { SchemaHelper, GenerateUUIDv4, UserRole } = await load('interfaces/dist/index.js');
const { PrivateKey } = await load('node_modules/@hiero-ledger/sdk/lib/index.js');
const { BlockTreeGenerator } = await load(`policy-service/dist/policy-engine/block-tree-generator.js`); const { PolicyValidator } = await load(`policy-service/dist/policy-engine/block-validators/index.js`); const { PolicyComponentsUtils } = await load(`policy-service/dist/policy-engine/policy-components-utils.js`);
export { store, DatabaseServer, PolicyComponentsUtils, DryRun, DataBaseHelper };
const { PinoLogger } = await load('common/dist/helpers/pino-logger.js');
export const errors = [];
for (const level of ['info', 'warn', 'error', 'debug']) { PinoLogger.prototype[level] = async function (m) { if (level === 'error' || level === 'warn') { errors.push(`${level}: ${m?.message || m}`); } }; } const people = new Map();
Users.prototype.getUser = async (n) => people.get(n); Users.prototype.getUserById = async (d) => [...people.values()].find((u) => u.did === d); Users.prototype.getUserByAccount = async (a) => [...people.values()].find((u) => u.hederaAccountId === a);
Users.prototype.relayerAccountExist = async () => false; Users.prototype.getHederaAccount = async (d) => [...people.values()].find((u) => u.did === d); Users.prototype.getUsersByIds = async (ds) => [...people.values()].filter((u) => ds.includes(u.did));
export async function person(name, role, n) {
    const key = PrivateKey.generateED25519(); const document = await HederaDidDocument.generate('testnet', key, '0.0.500');
    const keys = document.getPrivateKeys(); const did = document.getDid();
    const u = { id: name, username: name, did, role, hederaAccountId: `0.0.${1000 + n}`, hederaAccountKey: key.toString(), location: 'local' }; people.set(name, u); return { ...u, document: document.getDocument(), keys };
}
const { Wallet } = await load('common/dist/helpers/wallet.js'); const { DidDocument } = await load('common/dist/entity/did-document.js');
const keyring = new Map(); Wallet.prototype.getKey = async (token, type, name) => keyring.get(`${type}|${name}`) ?? keyring.get(name); Wallet.prototype.getUserKey = async (did, type, name) => keyring.get(`${type}|${name}`) ?? keyring.get(name); Wallet.prototype.getUserSignOptions = async () => ({ signType: 'INTERNAL' });
export async function start(file) {
    const registry = await person('registry', UserRole.STANDARD_REGISTRY, 0);
    const methods = {}; registry.keys.forEach((k) => { methods[k.type] = k.id; keyring.set(k.id, k.key); }); keyring.set(registry.did, registry.hederaAccountKey);
    await new DataBaseHelper(DidDocument).save({ did: registry.did, document: registry.document, verificationMethods: methods });
    const { parts, result } = await importPolicy(file, registry.did);
    const { policy } = parts; const model = { ...policy, _id: new ObjectId(), topicId: TOPIC, instanceTopicId: '0.0.701', owner: registry.did, creator: registry.did, ownerId: 'registry', status: 'DRY-RUN', availability: 'private', locationType: 'local', version: 'Dry Run' };
    const tokenMap = parts.tokens.map((t, i) => ({ oldID: t.id, newID: t.id, oldTokenID: t.tokenId, newTokenID: `0.0.${900 + i}` }));
    for (const [i, t] of parts.tokens.entries()) { await new DataBaseHelper(Token).save({ ...t, tokenId: `0.0.${900 + i}`, owner: registry.did, creator: registry.did, draftToken: true, policyId: String(model._id) }).catch((e) => errors.push(`token ${e.message}`)); }
    await PolicyImportExportHelper.replaceConfig(model, result.schemasMap, [], tokenMap, []);
    for (const s of await DatabaseServer.getSchemas({ topicId: TOPIC })) { s.context = generateSchemaContext(s); SchemaHelper.updateIRI(s); await DatabaseServer.updateSchema(s.id, s); }
    const row = await new DataBaseHelper(Policy).save(model); const id = row.id;
    const log = (level) => async (m, tags) => { const text = m?.message ? `${m.message}` : String(m); if (level !== 'info') { errors.push(`${level}: ${text}`); } };
    const logger = { info: log('info'), warn: log('warn'), error: log('error'), debug: log('info') };
    const generator = new BlockTreeGenerator(); generator.getPolicyMessages = () => {}; generator.publish = async () => {}; generator.initRecordEvents = async () => {};
    const db = new DatabaseServer(id); await add(id, registry, 'Administrator', true);
    const topic = (topicId, type) => ({ topicId, type, name: type, description: type, owner: registry.did, policyId: id, policyUUID: row.uuid, static: false, submitKey: null, key: registry.hederaAccountKey });
    for (const t of [topic(TOPIC, 'POLICY_TOPIC'), topic('0.0.701', 'INSTANCE_POLICY_TOPIC')]) { await db.saveTopic(t); await DatabaseServer.saveTopic(t); }
    const validator = new PolicyValidator(row, true); const root = await generator.generate(row, false, validator, logger, 'registry', false);
    if (root.type === 'error') { throw new Error(`engine: ${root.message}`); }
    return { id, root, validator, registry, policy: row, db, result };
}
export async function add(policyId, u, name = u.username, active = false) {
    await DatabaseServer.createVirtualUser(policyId, name, u.did, u.hederaAccountId, u.hederaAccountKey, active, false, { did: u.did, document: u.document, status: 'CREATE', keys: u.keys.map((k) => ({ did: u.did, type: k.id, key: k.key })) });
}
