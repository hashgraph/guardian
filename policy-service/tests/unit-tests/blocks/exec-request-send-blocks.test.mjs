import assert from 'node:assert/strict';
import { LocationType, DocumentStatus, DocumentSignature } from '@guardian/interfaces';
import { MessageServer } from '@guardian/hedera/message/message-server';
import { VcDocument as VcDocumentRef } from '@guardian/hedera/vcjs/vc-document';
import { VcHelper } from '@guardian/hedera/vc-helper';
import { PolicyUtils } from '../../../dist/policy-engine/helpers/utils.js';
import { PolicyActionsUtils } from '../../../dist/policy-engine/policy-actions/utils.js';
import { DocumentType } from '../../../dist/policy-engine/interfaces/document.type.js';
import { makeBlock, makeUser, makeDb, restoreHarness } from './_block-exec-harness.mjs';
import { RequestVcDocumentBlock } from '../../../dist/policy-engine/blocks/request-vc-document-block.js';
import { RequestVcDocumentBlockAddon } from '../../../dist/policy-engine/blocks/request-vc-document-block-addon.js';
import { SendToGuardianBlock } from '../../../dist/policy-engine/blocks/send-to-guardian-block.js';
import { RevokeBlock } from '../../../dist/policy-engine/blocks/revoke-block.js';
import { RevocationBlock } from '../../../dist/policy-engine/blocks/revocation-block.js';
import { UploadVcDocumentBlock } from '../../../dist/policy-engine/blocks/upload-vc-document-block.js';

const _origUtils = {};
const _origActions = {};
const _origMsg = {};

function patchUtils(map) {
    for (const [k, v] of Object.entries(map)) {
        if (!(k in _origUtils)) _origUtils[k] = PolicyUtils[k];
        PolicyUtils[k] = v;
    }
}
function patchActions(map) {
    for (const [k, v] of Object.entries(map)) {
        if (!(k in _origActions)) _origActions[k] = PolicyActionsUtils[k];
        PolicyActionsUtils[k] = v;
    }
}
function patchMsg(map) {
    for (const [k, v] of Object.entries(map)) {
        if (!(k in _origMsg)) _origMsg[k] = MessageServer[k];
        MessageServer[k] = v;
    }
}
function restoreStatics() {
    for (const [k, v] of Object.entries(_origUtils)) PolicyUtils[k] = v;
    for (const [k, v] of Object.entries(_origActions)) PolicyActionsUtils[k] = v;
    for (const [k, v] of Object.entries(_origMsg)) MessageServer[k] = v;
    for (const k of Object.keys(_origUtils)) delete _origUtils[k];
    for (const k of Object.keys(_origActions)) delete _origActions[k];
    for (const k of Object.keys(_origMsg)) delete _origMsg[k];
}

function captureEvents(block) {
    const events = [];
    block.triggerEvents = async (...a) => { events.push(a); };
    return events;
}

after(() => { restoreStatics(); restoreHarness(); });

describe('@unit exec RequestVcDocumentBlock.getData', () => {
    afterEach(() => restoreStatics());

    function mk(opts = {}, schema = { iri: '#Schema', fields: [{ name: 'a' }], conditions: [{ x: 1 }] }) {
        const { block, db } = makeBlock(RequestVcDocumentBlock, { options: opts.options || {}, ...opts });
        block._schema = schema;
        return { block, db };
    }

    it('returns the block envelope id/blockType/actionType', async () => {
        const { block } = mk({ uuid: 'r1', tag: 'rt' });
        const d = await block.getData(makeUser());
        assert.equal(d.id, 'r1');
        assert.equal(d.blockType, 'requestVcDocumentBlock');
        assert.equal(d.actionType, LocationType.REMOTE);
    });

    it('sends a lightweight schema reference, not the full schema', async () => {
        const { block } = mk({}, { id: 'sid', iri: '#S', uuid: 'su', name: 'S', version: '1', fields: [{ name: 'x' }], conditions: [{ c: 1 }] });
        const d = await block.getData(makeUser());
        assert.deepEqual(d.schema, { id: 'sid', iri: '#S', uuid: 'su', name: 'S', version: '1' });
    });

    it('is readonly only when REMOTE block AND remote user', async () => {
        const { block } = mk();
        assert.equal((await block.getData(makeUser({ location: LocationType.REMOTE }))).readonly, true);
    });

    it('is not readonly for a local user on a remote block', async () => {
        const { block } = mk();
        assert.equal((await block.getData(makeUser({ location: LocationType.LOCAL }))).readonly, false);
    });

    it('passes through presetSchema / presetFields options', async () => {
        const { block } = mk({ options: { presetSchema: '#Preset', presetFields: [{ name: 'f' }] } });
        const d = await block.getData(makeUser());
        assert.equal(d.presetSchema, '#Preset');
        assert.deepEqual(d.presetFields, [{ name: 'f' }]);
    });

    it('defaults editType to "new" when unset', async () => {
        const d = await mk().block.getData(makeUser());
        assert.equal(d.editType, 'new');
    });

    it('keeps an explicit editType', async () => {
        const d = await mk({ options: { editType: 'edit' } }).block.getData(makeUser());
        assert.equal(d.editType, 'edit');
    });

    it('coerces relayerAccount / enableAdditionalData option to boolean', async () => {
        const d = await mk({ options: { relayerAccount: 'x', enableAdditionalData: 1 } }).block.getData(makeUser());
        assert.equal(d.relayerAccount, true);
        assert.equal(d.enableAdditionalData, true);
    });

    it('relayerAccount/enableAdditionalData false when unset', async () => {
        const d = await mk().block.getData(makeUser());
        assert.equal(d.relayerAccount, false);
        assert.equal(d.enableAdditionalData, false);
    });

    it('defaults uiMetaData to {} and hideFields to []', async () => {
        const d = await mk().block.getData(makeUser());
        assert.deepEqual(d.uiMetaData, {});
        assert.deepEqual(d.hideFields, []);
    });

    it('passes through uiMetaData and hideFields', async () => {
        const d = await mk({ options: { uiMetaData: { title: 'T' }, hideFields: ['h'] } }).block.getData(makeUser());
        assert.deepEqual(d.uiMetaData, { title: 'T' });
        assert.deepEqual(d.hideFields, ['h']);
    });

    it('data is null when there are no source children', async () => {
        const d = await mk().block.getData(makeUser());
        assert.equal(d.data, null);
    });

    it('data takes the first source when sources exist', async () => {
        const { block } = mk();
        block.getSources = async () => [{ id: 'first' }, { id: 'second' }];
        const d = await block.getData(makeUser());
        assert.deepEqual(d.data, { id: 'first' });
    });

    it('restoreData is undefined when no per-user state', async () => {
        const d = await mk().block.getData(makeUser());
        assert.equal(d.restoreData, undefined);
    });

    it('restoreData reflects stored per-user restore payload', async () => {
        const { block } = mk();
        const user = makeUser({ id: 'u-7' });
        block.state['u-7'] = { restoreData: { doc: 1 } };
        const d = await block.getData(user);
        assert.deepEqual(d.restoreData, { doc: 1 });
    });
});

describe('@unit exec RequestVcDocumentBlock.restoreAction', () => {
    afterEach(() => restoreStatics());

    function mk() {
        const { block } = makeBlock(RequestVcDocumentBlock, { options: {} });
        block._schema = { iri: '#S' };
        return block;
    }

    it('no-ops when event has no data', async () => {
        const block = mk();
        await block.restoreAction({ user: makeUser() });
        assert.equal(block.state[makeUser().id], undefined);
    });

    it('no-ops when event has no user', async () => {
        const block = mk();
        await block.restoreAction({ data: { data: { x: 1 } } });
        assert.deepEqual(Object.keys(block.state).filter((k) => k !== 'active'), []);
    });

    it('stores restoreData under a fresh per-user state', async () => {
        const block = mk();
        const user = makeUser({ id: 'u-1' });
        await block.restoreAction({ user, data: { data: { vc: 1 } } });
        assert.deepEqual(block.state['u-1'].restoreData, { vc: 1 });
    });

    it('merges restoreData into an existing per-user state', async () => {
        const block = mk();
        const user = makeUser({ id: 'u-2' });
        block.state['u-2'] = { keep: true };
        await block.restoreAction({ user, data: { data: { vc: 2 } } });
        assert.equal(block.state['u-2'].keep, true);
        assert.deepEqual(block.state['u-2'].restoreData, { vc: 2 });
    });
});

describe('@unit exec RequestVcDocumentBlock.setData validation + preset', () => {
    afterEach(() => restoreStatics());

    function mk(options = {}) {
        const { block, db } = makeBlock(RequestVcDocumentBlock, { options });
        block._schema = { iri: '#S', fields: [], type: 'TestType', contextURL: 'ctx://x' };
        block.tenantContext = { tenantId: 'tenant-1' };
        const events = captureEvents(block);
        return { block, db, events };
    }

    function stubHappyPath() {
        patchUtils({
            getRelationships: async () => null,
            getRelayerAccountAndOwner: async (_ref, user) => [null, user],
            getSubjectId: () => 'subj-1',
            getCredentialSubject: (d) => (d && d.document) || null,
            setAutoCalculateFields: () => {},
            setGuardianVersion: () => {},
            getGroupContext: async () => null,
            getBlockTags: async () => [],
            setDocumentTags: () => {},
            getHederaAccounts: () => ({}),
            createVC: (ref, owner, vc) => ({ owner: owner.did, document: vc, policyId: ref.policyId }),
            setDocumentRef: (item) => item,
        });
        patchActions({
            generateId: async () => null,
            signVC: async ({ subject }) => ({ subject, toCredentialHash: () => 'h', toJsonTree: () => ({}) }),
        });
    }

    it('throws when document is missing (prepareDocument)', async () => {
        const { block } = mk();
        stubHappyPath();
        await assert.rejects(() => block.setData(makeUser(), { document: null }, null, null));
    });

    it('throws when user has no did', async () => {
        const { block } = mk();
        await assert.rejects(
            () => block.setData(makeUser({ did: null }), { document: { a: 1 } }, null, null),
            /did/
        );
    });

    it('deletes restoreData for the user before processing', async () => {
        const { block } = mk();
        const user = makeUser({ id: 'u-r' });
        block.state['u-r'] = { restoreData: { old: 1 } };
        stubHappyPath();
        block.getVcHelperOk = true;
        await assert.rejects(() => block.setData(user, { document: null }, null, null));
        assert.equal(block.state['u-r'].restoreData, undefined);
    });

    it('rejects when readonly preset field was modified', async () => {
        const { block } = mk({ presetSchema: '#P', presetFields: [{ name: 'a', value: 'a', readonly: true }] });
        patchUtils({
            getRelationships: async () => ({ messageId: 'm1', document: { credentialSubject: { a: 'orig' } } }),
            getRelayerAccountAndOwner: async (_r, u) => [null, u],
            getSubjectId: () => 'subj',
            getCredentialSubject: (d) => d.document.credentialSubject,
            setAutoCalculateFields: () => {},
            setGuardianVersion: () => {},
        });
        patchActions({ generateId: async () => null });
        await assert.rejects(
            () => block.setData(makeUser(), { document: { a: 'changed' } }, null, null),
            /readonly|Readonly/i
        );
    });

    it('throws when reference document has no subject id', async () => {
        const { block } = mk();
        patchUtils({
            getRelationships: async () => ({ messageId: 'm1', document: {} }),
            getRelayerAccountAndOwner: async (_r, u) => [null, u],
            getSubjectId: () => null,
            setAutoCalculateFields: () => {},
            setGuardianVersion: () => {},
        });
        patchActions({ generateId: async () => null });
        await assert.rejects(
            () => block.setData(makeUser(), { document: { a: 1 }, ref: 'x' }, null, null),
            /Reference document not found/
        );
    });
});

describe('@unit exec RequestVcDocumentBlockAddon.getData', () => {
    afterEach(() => restoreStatics());

    function mk(options = {}) {
        const { block } = makeBlock(RequestVcDocumentBlockAddon, { options });
        block._schema = { id: 'aid', iri: '#Addon', uuid: 'au', name: 'A', version: '2', fields: [{ name: 'q' }], conditions: [{ c: 9 }] };
        return block;
    }

    it('returns envelope with id/blockType', async () => {
        const d = await mk().getData(makeUser());
        assert.equal(d.blockType, 'requestVcDocumentBlockAddon');
        assert.equal(d.id, 'uuid-1');
    });

    it('spreads options into the envelope', async () => {
        const d = await mk({ presetSchema: '#P', custom: 42 }).getData(makeUser());
        assert.equal(d.presetSchema, '#P');
        assert.equal(d.custom, 42);
    });

    it('sends a lightweight schema reference, not the full schema', async () => {
        const d = await mk().getData(makeUser());
        assert.deepEqual(d.schema, { id: 'aid', iri: '#Addon', uuid: 'au', name: 'A', version: '2' });
    });

    it('readonly true for remote user', async () => {
        assert.equal((await mk().getData(makeUser({ location: LocationType.REMOTE }))).readonly, true);
    });

    it('readonly false for local user', async () => {
        assert.equal((await mk().getData(makeUser({ location: LocationType.LOCAL }))).readonly, false);
    });
});

describe('@unit exec RequestVcDocumentBlockAddon.checkPreset', () => {
    afterEach(() => restoreStatics());

    function mk(options = {}) {
        const { block } = makeBlock(RequestVcDocumentBlockAddon, { options });
        block._schema = { iri: '#S' };
        return block;
    }

    it('valid when no presetFields configured', async () => {
        const block = mk();
        const res = await block.checkPreset(block, { a: 1 }, null, makeUser());
        assert.equal(res.valid, true);
    });

    it('valid when presetFields present but no readonly+value entries', async () => {
        const block = mk({ presetSchema: '#P', presetFields: [{ name: 'a', readonly: false }] });
        const res = await block.checkPreset(block, { a: 1 }, { document: { credentialSubject: { a: 1 } } }, makeUser());
        assert.equal(res.valid, true);
    });

    it('valid when documentRef is missing even with readonly fields', async () => {
        const block = mk({ presetSchema: '#P', presetFields: [{ name: 'a', value: 'a', readonly: true }] });
        const res = await block.checkPreset(block, { a: 1 }, null, makeUser());
        assert.equal(res.valid, true);
    });

    it('invalid when preset document cannot be resolved', async () => {
        const block = mk({ presetSchema: '#P', presetFields: [{ name: 'a', value: 'a', readonly: true }] });
        patchUtils({ getCredentialSubject: () => null });
        const res = await block.checkPreset(block, { a: 1 }, { document: {} }, makeUser());
        assert.equal(res.valid, false);
        assert.match(res.error, /can not be verified/);
    });

    it('invalid when a readonly field was changed', async () => {
        const block = mk({ presetSchema: '#P', presetFields: [{ name: 'a', value: 'a', readonly: true }] });
        patchUtils({ getCredentialSubject: () => ({ a: 'orig' }) });
        const res = await block.checkPreset(block, { a: 'changed' }, { document: { credentialSubject: { a: 'orig' } } }, makeUser());
        assert.equal(res.valid, false);
        assert.match(res.error, /can not be modified/);
    });

    it('valid when readonly field is unchanged', async () => {
        const block = mk({ presetSchema: '#P', presetFields: [{ name: 'a', value: 'a', readonly: true }] });
        patchUtils({ getCredentialSubject: () => ({ a: 'same' }) });
        const res = await block.checkPreset(block, { a: 'same' }, { document: { credentialSubject: { a: 'same' } } }, makeUser());
        assert.equal(res.valid, true);
    });

    describe('nested paths, conditions and system keys', () => {
        const f = (name, over = {}) => ({
            name, title: name, description: name, type: 'string', required: false,
            isArray: false, isRef: false, readOnly: false, fields: null, conditions: null, ...over,
        });
        const locations = f('projectLocations', { isRef: true, isArray: true, fields: [f('location')] });
        const conditions = [{
            ifCondition: { field: f('has'), fieldValue: 'true' },
            thenFields: [f('projectLocations')],
            elseFields: [],
        }];
        const withSchema = (presetFields, schema) => {
            const block = mk({ presetSchema: '#P', presetFields });
            block._schema = schema;
            return block;
        };
        const ref = (subject) => ({ document: { credentialSubject: subject } });
        const ro = (name, value = name) => ({ name, value, readonly: true });
        beforeEach(() => {
            patchUtils({ getCredentialSubject: (d) => d?.document?.credentialSubject || null });
        });

        it('hidden conditional field is accepted, visible missing or changed one is rejected', async () => {
            const block = withSchema([ro('projectLocations')], { iri: '#S', fields: [locations], conditions });
            const preset = ref({ projectLocations: [{ location: 'A' }] });
            assert.equal((await block.checkPreset(block, { has: 'false' }, preset, makeUser())).valid, true);
            assert.equal((await block.checkPreset(block, { has: 'true' }, preset, makeUser())).valid, false);
            assert.equal((await block.checkPreset(block, { has: 'true', projectLocations: [{ location: 'B' }] }, preset, makeUser())).valid, false);
        });

        it('ignores type and @context stamped on sub-schema objects', async () => {
            const block = withSchema([ro('projectLocations')], { iri: '#S', fields: [locations], conditions: [] });
            const preset = ref({ projectLocations: [{ location: 'A', type: 'Other', '@context': ['ctx:other'] }] });
            const doc = { projectLocations: [{ location: 'A', type: 'Loc', '@context': ['ctx:loc'] }] };
            assert.equal((await block.checkPreset(block, doc, preset, makeUser())).valid, true);
        });

        it('incompatible mapping is not enforced', async () => {
            const block = withSchema(
                [{ name: 'a.b', value: 'src.x', readonly: true, nameLevel: 0, valueLevel: 1 }],
                { iri: '#S', fields: [f('a', { isRef: true, fields: [f('b')] })], conditions: [] }
            );
            const preset = ref({ src: [{ x: 1 }, { x: 2 }] });
            assert.equal((await block.checkPreset(block, { a: { b: 'any' } }, preset, makeUser())).valid, true);
        });

        it('nested array path and flattening of a deeper source', async () => {
            const nested = withSchema(
                [{ name: 'locs.name', value: 'places.title', readonly: true, nameLevel: 1, valueLevel: 1 }],
                { iri: '#S', fields: [f('locs', { isRef: true, isArray: true, fields: [f('name')] })], conditions: [] }
            );
            const preset = ref({ places: [{ title: 'A' }, { title: 'B' }] });
            assert.equal((await nested.checkPreset(nested, { locs: [{ name: 'A' }, { name: 'B' }] }, preset, makeUser())).valid, true);
            assert.equal((await nested.checkPreset(nested, { locs: [{ name: 'A' }, { name: 'X' }] }, preset, makeUser())).valid, false);

            const flat = withSchema(
                [{ name: 'tags', value: 'groups.items.tag', readonly: true, nameLevel: 1, valueLevel: 2 }],
                { iri: '#S', fields: [f('tags', { isArray: true })], conditions: [] }
            );
            const deep = ref({ groups: [{ items: [{ tag: 'a' }, { tag: 'b' }] }, { items: [{ tag: 'c' }] }] });
            assert.equal((await flat.checkPreset(flat, { tags: ['a', 'b', 'c'] }, deep, makeUser())).valid, true);
        });
    });
});

describe('@unit exec RequestVcDocumentBlock.checkPreset', () => {
    afterEach(() => restoreStatics());

    const f = (name, over = {}) => ({
        name, title: name, description: name, type: 'string', required: false,
        isArray: false, isRef: false, readOnly: false, fields: null, conditions: null, ...over,
    });
    // `has == true` reveals projectLocations
    const conditions = [{
        ifCondition: { field: f('has'), fieldValue: 'true' },
        thenFields: [f('projectLocations')],
        elseFields: [],
    }];
    const locations = f('projectLocations', { isRef: true, isArray: true, fields: [f('location')] });
    const ro = (name, value = name) => ({ name, value, readonly: true });

    function mk(presetFields, schema = { iri: '#S', fields: [], conditions: [] }) {
        const { block } = makeBlock(RequestVcDocumentBlock, { options: { presetSchema: '#P', presetFields } });
        block._schema = schema;
        return block;
    }
    const source = (subject) => ({ document: { credentialSubject: subject } });
    const check = (block, doc, ref, user = makeUser()) => block.checkPreset(block, doc, ref, user);

    beforeEach(() => {
        patchUtils({ getCredentialSubject: (d) => d?.document?.credentialSubject || null });
    });

    it('plain readonly field: valid when unchanged, invalid when changed', async () => {
        const block = mk([ro('a')]);
        const ref = source({ a: 'x' });
        assert.equal((await check(block, { a: 'x' }, ref)).valid, true);
        const res = await check(block, { a: 'y' }, ref);
        assert.equal(res.valid, false);
        assert.match(res.error, /\(a\) can not be modified/);
    });

    it('hidden conditional field absent from the document is valid', async () => {
        const block = mk([ro('projectLocations')], { iri: '#S', fields: [locations], conditions });
        const ref = source({ projectLocations: [{ location: 'A' }] });
        assert.equal((await check(block, { has: 'false' }, ref)).valid, true);
    });

    it('visible conditional field that is missing or null is rejected', async () => {
        const block = mk([ro('projectLocations')], { iri: '#S', fields: [locations], conditions });
        const ref = source({ projectLocations: [{ location: 'A' }] });
        assert.equal((await check(block, { has: 'true' }, ref)).valid, false);
        assert.equal((await check(block, { has: 'true', projectLocations: null }, ref)).valid, false);
    });

    it('visible conditional field with tampered value is rejected', async () => {
        const block = mk([ro('projectLocations')], { iri: '#S', fields: [locations], conditions });
        const ref = source({ projectLocations: [{ location: 'A' }] });
        const res = await check(block, { has: 'true', projectLocations: [{ location: 'B' }] }, ref);
        assert.equal(res.valid, false);
    });

    it('ignores type and @context stamped on sub-schema objects', async () => {
        const block = mk([ro('projectLocations')], { iri: '#S', fields: [locations], conditions: [] });
        const ref = source({ projectLocations: [{ location: 'A', type: 'Other', '@context': ['ctx:other'] }] });
        const doc = { projectLocations: [{ location: 'A', type: 'Loc', '@context': ['ctx:loc'] }] };
        assert.equal((await check(block, doc, ref)).valid, true);
    });

    it('nested path with arrays reads one value per entry', async () => {
        const block = mk([{ name: 'locs.name', value: 'places.title', readonly: true, nameLevel: 1, valueLevel: 1 }], {
            iri: '#S',
            fields: [f('locs', { isRef: true, isArray: true, fields: [f('name')] })],
            conditions: [],
        });
        const ref = source({ places: [{ title: 'A' }, { title: 'B' }] });
        assert.equal((await check(block, { locs: [{ name: 'A' }, { name: 'B' }] }, ref)).valid, true);
        assert.equal((await check(block, { locs: [{ name: 'A' }, { name: 'X' }] }, ref)).valid, false);
    });

    it('deeper source is flattened to the target depth', async () => {
        const block = mk([{ name: 'tags', value: 'groups.items.tag', readonly: true, nameLevel: 1, valueLevel: 2 }], {
            iri: '#S',
            fields: [f('tags', { isArray: true })],
            conditions: [],
        });
        const ref = source({ groups: [{ items: [{ tag: 'a' }, { tag: 'b' }] }, { items: [{ tag: 'c' }] }] });
        assert.equal((await check(block, { tags: ['a', 'b', 'c'] }, ref)).valid, true);
    });

    describe('two mappings into one target array from sources of different length', () => {
        const block = () => mk([
            { name: 'a.b', value: 's.b', readonly: true, nameLevel: 1, valueLevel: 1 },
            { name: 'a.c', value: 't.c', readonly: true, nameLevel: 1, valueLevel: 1 },
        ], {
            iri: '#S',
            fields: [f('a', { isRef: true, isArray: true, fields: [f('b'), f('c')] })],
            conditions: [],
        });
        const ref = source({ s: [{ b: 1 }, { b: 2 }, { b: 3 }], t: [{ c: 'x' }, { c: 'y' }] });

        it('the padding entry the form creates for the shorter source is accepted', async () => {
            const doc = { a: [{ b: 1, c: 'x' }, { b: 2, c: 'y' }, { b: 3 }] };
            assert.equal((await check(block(), doc, ref)).valid, true);
        });

        it('a value put into the padding entry is rejected', async () => {
            const doc = { a: [{ b: 1, c: 'x' }, { b: 2, c: 'y' }, { b: 3, c: 'z' }] };
            const res = await check(block(), doc, ref);
            assert.equal(res.valid, false);
            assert.match(res.error, /\(a\.c\)/);
        });

        it('a removed entry is still rejected', async () => {
            const doc = { a: [{ b: 1, c: 'x' }, { b: 2 }, { b: 3 }] };
            assert.equal((await check(block(), doc, ref)).valid, false);
        });
    });

    describe('visibility conditions of the block (presetConditions)', () => {
        // rows[] { name, parameters { oy, fy } }: `fy` is required by the schema, shown only on the condition
        const leaf = () => f('v');
        const schema = {
            iri: '#S',
            fields: [f('rows', {
                isRef: true, isArray: true,
                fields: [f('name'), f('parameters', {
                    isRef: true,
                    fields: [
                        f('oy', { isRef: true, fields: [leaf()] }),
                        f('fy', { isRef: true, required: true, fields: [leaf()] }),
                    ],
                })],
            })],
            conditions: [],
        };
        const block = (presetConditions) => {
            const { block: result } = makeBlock(RequestVcDocumentBlock, {
                options: { presetSchema: '#P', presetFields: [], presetConditions },
            });
            result._schema = schema;
            return result;
        };
        const flag = { source: 'q.flag', value: 'true', target: 'rows.parameters.fy' };
        const perRow = { source: 'rows.flag', value: 'true', target: 'rows.parameters.fy' };
        const fy = { fy: { v: 'x' } };
        const docOf = (...params) => ({ rows: params.map((parameters, i) => ({ name: `r${i}`, parameters })) });

        it('accepts a document without the hidden field and rejects a value in it', async () => {
            const ref = source({ q: { flag: false } });
            assert.equal((await check(block([flag]), docOf({}, {}), ref)).valid, true);
            const res = await check(block([flag]), docOf({}, fy), ref);
            assert.equal(res.valid, false);
            assert.match(res.error, /\(rows\[1\]\.parameters\.fy\) is not allowed: q\.flag is not true/);
        });

        it('requires a required field where the condition shows it', async () => {
            const ref = source({ q: { flag: true } });
            assert.equal((await check(block([flag]), docOf(fy, fy), ref)).valid, true);
            const res = await check(block([flag]), docOf(fy, {}), ref);
            assert.equal(res.valid, false);
            assert.match(res.error, /\(rows\[1\]\.parameters\.fy\) is required/);
        });

        it('does not demand a schema-required child while its optional parent object is absent', async () => {
            const ref = source({ q: { flag: true } });
            assert.equal((await check(block([flag]), { rows: [{ name: 'r0' }] }, ref)).valid, true);
            const res = await check(block([flag]), { rows: [{ name: 'r0', parameters: {} }] }, ref);
            assert.equal(res.valid, false);
            assert.match(res.error, /\(rows\[0\]\.parameters\.fy\) is required/);
        });

        it('handles deep nesting: any absent optional object above the target skips the demand', async () => {
            const deep = {
                iri: '#S',
                fields: [f('rows', {
                    isRef: true, isArray: true,
                    fields: [f('a', { isRef: true, fields: [f('b', { isRef: true, fields: [f('fy', { required: true })] })] })],
                })],
                conditions: [],
            };
            const { block: b } = makeBlock(RequestVcDocumentBlock, {
                options: { presetSchema: '#P', presetFields: [], presetConditions: [{ source: 'q.flag', value: 'true', target: 'rows.a.b.fy' }] },
            });
            b._schema = deep;
            const ref = source({ q: { flag: true } });
            assert.equal((await check(b, { rows: [{}, { a: {} }] }, ref)).valid, true);
            const res = await check(b, { rows: [{}, { a: { b: {} } }] }, ref);
            assert.equal(res.valid, false);
            assert.match(res.error, /rows\[1\]\.a\.b\.fy\) is required/);
            assert.equal((await check(b, { rows: [{ a: { b: { fy: 'x' } } }] }, ref)).valid, true);
        });

        it('the required toggle does not demand the field while its optional parent is absent', async () => {
            const ref = source({ q: { flag: true } });
            const optional = { source: 'q.flag', value: 'true', target: 'rows.parameters.oy', required: true };
            assert.equal((await check(block([optional]), { rows: [{ name: 'r0' }] }, ref)).valid, true);
            const res = await check(block([optional]), { rows: [{ name: 'r0', parameters: {} }] }, ref);
            assert.equal(res.valid, false);
            assert.match(res.error, /oy\) is required/);
        });

        it('does not demand a schema-required field that the schema own condition hides', async () => {
            // `fy` is required but lives in the then branch of `has == yes`
            const conditional = {
                iri: '#S',
                fields: [f('has'), f('fy', { required: true })],
                conditions: [{
                    ifCondition: { field: f('has'), fieldValue: 'yes' },
                    thenFields: [f('fy')],
                    elseFields: [],
                }],
            };
            const { block: b } = makeBlock(RequestVcDocumentBlock, {
                options: { presetSchema: '#P', presetFields: [], presetConditions: [{ source: 'q.flag', value: 'true', target: 'fy' }] },
            });
            b._schema = conditional;
            const ref = source({ q: { flag: true } });
            assert.equal((await check(b, { has: 'no' }, ref)).valid, true);
            const res = await check(b, { has: 'yes' }, ref);
            assert.equal(res.valid, false);
            assert.match(res.error, /\(fy\) is required/);
            assert.equal((await check(b, { has: 'yes', fy: 'x' }, ref)).valid, true);
        });

        it('applies the schema own condition per entry of a repeatable sub-schema', async () => {
            const item = f('items', {
                isRef: true, isArray: true,
                fields: [f('has'), f('fy', { required: true })],
                conditions: [{
                    ifCondition: { field: f('has'), fieldValue: 'yes' },
                    thenFields: [f('fy')],
                    elseFields: [],
                }],
            });
            const { block: b } = makeBlock(RequestVcDocumentBlock, {
                options: { presetSchema: '#P', presetFields: [], presetConditions: [{ source: 'q.flag', value: 'true', target: 'items.fy' }] },
            });
            b._schema = { iri: '#S', fields: [item], conditions: [] };
            const ref = source({ q: { flag: true } });
            assert.equal((await check(b, { items: [{ has: 'no' }, { has: 'yes', fy: 'x' }] }, ref)).valid, true);
            const res = await check(b, { items: [{ has: 'no' }, { has: 'yes' }] }, ref);
            assert.equal(res.valid, false);
            assert.match(res.error, /items\[1\]\.fy\) is required/);
        });

        describe('chained schema conditions (A reveals B, B reveals C)', () => {
            const trig = (name, value) => ({ field: f(name), fieldValue: value });
            const chain = (secondBranch) => {
                const { block: result } = makeBlock(RequestVcDocumentBlock, {
                    options: { presetSchema: '#P', presetFields: [], presetConditions: [{ source: 'q.flag', value: 'true', target: 'c.text' }] },
                });
                result._schema = {
                    iri: '#S',
                    fields: [f('a'), f('b'), f('c', { isRef: true, fields: [f('text', { required: true })] })],
                    conditions: [
                        { ifCondition: trig('a', 'x'), thenFields: [f('b')], elseFields: [] },
                        { ifCondition: trig('b', 'y'), thenFields: secondBranch === 'then' ? [f('c')] : [], elseFields: secondBranch === 'else' ? [f('c')] : [] },
                    ],
                };
                return result;
            };
            const ref = () => source({ q: { flag: true } });

            it('C under a then branch: demanded only when A and B both open it', async () => {
                const b = chain('then');
                assert.equal((await check(b, { a: 'n' }, ref())).valid, true);
                assert.equal((await check(b, { a: 'x', b: 'z' }, ref())).valid, true);
                assert.equal((await check(b, { a: 'x', b: 'y', c: {} }, ref())).valid, false);
                assert.equal((await check(b, { a: 'x', b: 'y', c: { text: 't' } }, ref())).valid, true);
            });

            it('C under an else branch: not demanded while B was never asked', async () => {
                const b = chain('else');
                assert.equal((await check(b, { a: 'n' }, ref())).valid, true);
                assert.equal((await check(b, { a: 'x', b: 'y' }, ref())).valid, true);
                assert.equal((await check(b, { a: 'x', b: 'z', c: {} }, ref())).valid, false);
            });
        });

        describe('cross-schema target behind a hidden trigger', () => {
            it('is not demanded by an else branch while its trigger field was never asked', async () => {
                const { block: result } = makeBlock(RequestVcDocumentBlock, {
                    options: { presetSchema: '#P', presetFields: [], presetConditions: [{ source: 'q.flag', value: 'true', target: 'c.text' }] },
                });
                const f2 = (name, over = {}) => ({ name, title: name, description: name, type: 'string', required: false, isArray: false, isRef: false, readOnly: false, fields: null, conditions: null, ...over });
                result._schema = {
                    iri: '#S',
                    fields: [f2('a'), f2('b'), f2('c', { isRef: true, fields: [f2('note'), f2('text', { required: true })] })],
                    conditions: [
                        { ifCondition: { field: f2('a'), fieldValue: 'x' }, thenFields: [f2('b')], elseFields: [] },
                        { ifCondition: { field: f2('b'), fieldValue: 'y' }, thenFields: [], elseFields: [], elseTargets: [{ field: f2('text'), fieldPath: ['c', 'text'] }] },
                    ],
                };
                const ref = source({ q: { flag: true } });
                assert.equal((await check(result, { a: 'n', c: { note: 'n' } }, ref)).valid, true);
                assert.equal((await check(result, { a: 'x', b: 'z', c: { note: 'n' } }, ref)).valid, false);
            });
        });

        describe('a list of sub-forms as the target of a condition', () => {
            const lf = (name, over = {}) => ({
                name, title: name, description: name, type: 'string', required: false,
                isArray: false, isRef: false, readOnly: false, fields: null, conditions: null, ...over,
            });
            const rowsField = (over = {}) => lf('rows', { isRef: true, isArray: true, fields: [lf('name')], ...over });
            const listBlock = (fields, extra = {}) => {
                const { block: result } = makeBlock(RequestVcDocumentBlock, {
                    options: { presetSchema: '#P', presetFields: [], presetConditions: [{ source: 'q.flag', value: 'true', target: 'rows', ...extra }] },
                });
                result._schema = { iri: '#S', fields, conditions: [] };
                return result;
            };
            const shown = () => source({ q: { flag: true } });
            const hiddenRef = () => source({ q: { flag: false } });

            it('rejects a shown required list that is missing, empty or sent as an object', async () => {
                const b = listBlock([lf('title'), rowsField({ required: true })]);
                for (const doc of [{ title: 't' }, { title: 't', rows: [] }, { title: 't', rows: {} }]) {
                    const res = await check(b, doc, shown());
                    assert.equal(res.valid, false, JSON.stringify(doc));
                    assert.match(res.error, /Field \(rows\) is required/);
                }
                assert.equal((await check(b, { title: 't', rows: [{ name: 'a' }] }, shown())).valid, true);
            });

            it('the Required toggle demands a list the schema leaves optional', async () => {
                const b = listBlock([lf('title'), rowsField()], { required: true });
                assert.equal((await check(b, { title: 't', rows: [] }, shown())).valid, false);
                assert.equal((await check(b, { title: 't' }, shown())).valid, false);
                assert.equal((await check(b, { title: 't', rows: [{ name: 'a' }] }, shown())).valid, true);
            });

            it('demands nothing from a hidden list, and rejects a list with data', async () => {
                const b = listBlock([lf('title'), rowsField({ required: true })]);
                assert.equal((await check(b, { title: 't' }, hiddenRef())).valid, true);
                assert.equal((await check(b, { title: 't', rows: [] }, hiddenRef())).valid, true);
                const res = await check(b, { title: 't', rows: [{ name: 'a' }] }, hiddenRef());
                assert.equal(res.valid, false);
                assert.match(res.error, /Field \(rows\[0\]\) is not allowed/);
            });

            it('a list governed by a list source hides its entries one by one', async () => {
                const { block: result } = makeBlock(RequestVcDocumentBlock, {
                    options: { presetSchema: '#P', presetFields: [], presetConditions: [{ source: 'items.flag', value: 'yes', target: 'rows' }] },
                });
                result._schema = { iri: '#S', fields: [lf('title'), rowsField()], conditions: [] };
                const ref = source({ items: [{ flag: 'yes' }, { flag: 'no' }] });
                assert.equal((await check(result, { title: 't', rows: [{ name: 'a' }] }, ref)).valid, true);
                const res = await check(result, { title: 't', rows: [{ name: 'a' }, { name: 'b' }] }, ref);
                assert.equal(res.valid, false);
                assert.match(res.error, /Field \(rows\[1\]\) is not allowed/);
            });

            it('a required list governed by a list source is still demanded as a whole', async () => {
                const { block: result } = makeBlock(RequestVcDocumentBlock, {
                    options: { presetSchema: '#P', presetFields: [], presetConditions: [{ source: 'items.flag', value: 'yes', target: 'rows' }] },
                });
                result._schema = { iri: '#S', fields: [lf('title'), rowsField({ required: true })], conditions: [] };
                const ref = source({ items: [{ flag: 'yes' }, { flag: 'no' }] });
                assert.equal((await check(result, { title: 't', rows: [] }, ref)).valid, false);
                assert.equal((await check(result, { title: 't', rows: [{ name: 'a' }] }, ref)).valid, true);
            });

            describe('double check of lists governed by a list source', () => {
                const withSource = (fields, target = 'rows', required = false) => {
                    const { block: result } = makeBlock(RequestVcDocumentBlock, {
                        options: { presetSchema: '#P', presetFields: [], presetConditions: [{ source: 'items.flag', value: 'yes', target, required }] },
                    });
                    result._schema = { iri: '#S', fields, conditions: [] };
                    return result;
                };
                const allHidden = () => source({ items: [{ flag: 'no' }, { flag: 'no' }] });
                const allShown = () => source({ items: [{ flag: 'yes' }, { flag: 'yes' }] });
                const mixed = () => source({ items: [{ flag: 'yes' }, { flag: 'no' }] });

                it('demands nothing while every entry hides the list, and rejects data in any entry', async () => {
                    const b = withSource([lf('title'), rowsField({ required: true })]);
                    assert.equal((await check(b, { title: 't', rows: [] }, allHidden())).valid, true);
                    assert.equal((await check(b, { title: 't' }, allHidden())).valid, true);
                    const res = await check(b, { title: 't', rows: [{ name: 'a' }] }, allHidden());
                    assert.equal(res.valid, false);
                    assert.match(res.error, /Field \(rows\[0\]\) is not allowed/);
                });

                it('accepts every entry when all of them are shown, and demands the list', async () => {
                    const b = withSource([lf('title'), rowsField({ required: true })]);
                    assert.equal((await check(b, { title: 't', rows: [{ name: 'a' }, { name: 'b' }] }, allShown())).valid, true);
                    assert.equal((await check(b, { title: 't', rows: [] }, allShown())).valid, false);
                });

                it('the Required toggle demands a list the schema leaves optional while one entry shows it', async () => {
                    const b = withSource([lf('title'), rowsField()], 'rows', true);
                    assert.equal((await check(b, { title: 't', rows: [] }, mixed())).valid, false);
                    assert.equal((await check(b, { title: 't', rows: [{ name: 'a' }] }, mixed())).valid, true);
                });

                it('a draft accepts an empty list but still rejects data in a hidden entry', async () => {
                    const b = withSource([lf('title'), rowsField({ required: true })]);
                    assert.equal((await b.checkPreset(b, { title: 't', rows: [] }, mixed(), makeUser(), false)).valid, true);
                    assert.equal((await b.checkPreset(b, { title: 't', rows: [{ name: 'a' }, { name: 'b' }] }, mixed(), makeUser(), false)).valid, false);
                });

                it('rejects a hidden list sent as an object', async () => {
                    const b = withSource([lf('title'), rowsField()]);
                    const res = await check(b, { title: 't', rows: { name: 'a' } }, allHidden());
                    assert.equal(res.valid, false);
                    assert.match(res.error, /is not allowed/);
                });

                it('a list inside a list is judged by its group index', async () => {
                    const groups = lf('groups', { isRef: true, isArray: true, fields: [lf('label'), rowsField({ required: true })] });
                    const b = withSource([groups], 'groups.rows');
                    const ok = { groups: [{ label: 'a', rows: [{ name: 'x' }] }, { label: 'b', rows: [] }] };
                    assert.equal((await check(b, ok, mixed())).valid, true);
                    const filledHidden = await check(b, { groups: [{ label: 'a', rows: [{ name: 'x' }] }, { label: 'b', rows: [{ name: 'y' }] }] }, mixed());
                    assert.equal(filledHidden.valid, false);
                    assert.match(filledHidden.error, /Field \(groups\[1\]\.rows\[0\]\) is not allowed/);
                    const emptyShown = await check(b, { groups: [{ label: 'a', rows: [] }, { label: 'b', rows: [] }] }, mixed());
                    assert.equal(emptyShown.valid, false);
                    assert.match(emptyShown.error, /Field \(groups\[0\]\.rows\) is required/);
                });
            });

            it('a draft does not demand the list', async () => {
                const b = listBlock([lf('title'), rowsField({ required: true })]);
                assert.equal((await b.checkPreset(b, { title: 't' }, shown(), makeUser(), false)).valid, true);
                assert.equal((await b.checkPreset(b, { title: 't' }, shown(), makeUser(), true)).valid, false);
            });

            it('a list inside an entry of another list is demanded per entry', async () => {
                const { block: result } = makeBlock(RequestVcDocumentBlock, {
                    options: { presetSchema: '#P', presetFields: [], presetConditions: [{ source: 'q.flag', value: 'true', target: 'groups.rows' }] },
                });
                result._schema = {
                    iri: '#S',
                    fields: [lf('groups', { isRef: true, isArray: true, fields: [lf('label'), rowsField({ required: true })] })],
                    conditions: [],
                };
                assert.equal((await check(result, { groups: [{ label: 'a', rows: [{ name: 'x' }] }, { label: 'b', rows: [{ name: 'y' }] }] }, shown())).valid, true);
                const res = await check(result, { groups: [{ label: 'a', rows: [{ name: 'x' }] }, { label: 'b', rows: [] }] }, shown());
                assert.equal(res.valid, false);
                assert.match(res.error, /Field \(groups\[1\]\.rows\) is required/);
            });
        });

        describe('comparators on a list source decide what the submit accepts', () => {
            const lf = (name, over = {}) => ({
                name, title: name, description: name, type: 'string', required: false,
                isArray: false, isRef: false, readOnly: false, fields: null, conditions: null, ...over,
            });
            const blockOf = (condition, fields) => {
                const { block: result } = makeBlock(RequestVcDocumentBlock, {
                    options: { presetSchema: '#P', presetFields: [], presetConditions: [{ target: 'fy', ...condition }] },
                });
                result._schema = { iri: '#S', fields, conditions: [] };
                return result;
            };
            const plain = [lf('fy', { required: true })];
            const verdict = async (b, preset, doc) => (await check(b, doc, source(preset))).valid;

            it('equals needs every entry, contains needs one entry', async () => {
                const each = blockOf({ source: 'tags', value: 'a' }, plain);
                const some = blockOf({ source: 'tags', value: 'a', comparator: 'contains' }, plain);
                // shown: fy is demanded, hidden: fy is not allowed
                for (const [tags, eachShown, someShown] of [
                    [['a', 'a'], true, true],
                    [['a', 'b'], false, true],
                    [['b'], false, false],
                    [[], false, false],
                ]) {
                    for (const [name, b, shown] of [['equals', each, eachShown], ['contains', some, someShown]]) {
                        assert.equal(await verdict(b, { tags }, {}), !shown, `${name} ${JSON.stringify(tags)} without fy`);
                        assert.equal(await verdict(b, { tags }, { fy: 'x' }), shown, `${name} ${JSON.stringify(tags)} with fy`);
                    }
                }
            });

            it('a source that is absent or null hides the target for both comparators', async () => {
                for (const comparator of [undefined, 'contains']) {
                    const b = blockOf({ source: 'tags', value: 'a', ...(comparator ? { comparator } : {}) }, plain);
                    assert.equal(await verdict(b, {}, { fy: 'x' }), false);
                    assert.equal(await verdict(b, { tags: null }, { fy: 'x' }), false);
                    assert.equal(await verdict(b, {}, {}), true);
                }
            });

            it('a list source inside a list of sub-forms governs the entry with the same index', async () => {
                const fields = [lf('rows', { isRef: true, isArray: true, fields: [lf('name'), lf('fy', { required: true })] })];
                const target = 'rows.fy';
                const each = blockOf({ source: 'rows.tags', value: 'a', target }, fields);
                const some = blockOf({ source: 'rows.tags', value: 'a', target, comparator: 'contains' }, fields);
                const preset = { rows: [{ tags: ['a', 'a'] }, { tags: ['a', 'b'] }, { tags: [] }] };
                // equals: entry 0 shown only. contains: entries 0 and 1 shown
                assert.equal(await verdict(each, preset, { rows: [{ fy: 'x' }, {}, {}] }), true);
                assert.equal(await verdict(each, preset, { rows: [{ fy: 'x' }, { fy: 'x' }, {}] }), false);
                assert.equal(await verdict(some, preset, { rows: [{ fy: 'x' }, { fy: 'x' }, {}] }), true);
                assert.equal(await verdict(some, preset, { rows: [{ fy: 'x' }, {}, {}] }), false);
                assert.equal(await verdict(some, preset, { rows: [{ fy: 'x' }, { fy: 'x' }, { fy: 'x' }] }), false);
            });
        });

        describe('error texts follow the comparator and print any value', () => {
            const lf = (name, over = {}) => ({
                name, title: name, description: name, type: 'string', required: false,
                isArray: false, isRef: false, readOnly: false, fields: null, conditions: null, ...over,
            });
            const messageFor = async (condition, preset, doc) => {
                const { block: result } = makeBlock(RequestVcDocumentBlock, {
                    options: { presetSchema: '#P', presetFields: [], presetConditions: [{ target: 'fy', source: 'q.flag', ...condition }] },
                });
                result._schema = { iri: '#S', fields: [lf('fy', { required: true })], conditions: [] };
                return (await check(result, doc, source(preset))).error;
            };

            it('equals keeps "is" and "is not"', async () => {
                assert.match(await messageFor({ value: 'yes' }, { q: { flag: 'yes' } }, {}), /fy\) is required: q\.flag is yes\./);
                assert.match(await messageFor({ value: 'yes' }, { q: { flag: 'no' } }, { fy: 'x' }), /fy\) is not allowed: q\.flag is not yes\./);
            });

            it('contains says "contains" and "does not contain"', async () => {
                const contains = { comparator: 'contains', value: 'a' };
                assert.match(await messageFor(contains, { q: { flag: ['a', 'b'] } }, {}), /is required: q\.flag contains a\./);
                assert.match(await messageFor(contains, { q: { flag: ['b'] } }, { fy: 'x' }), /is not allowed: q\.flag does not contain a\./);
            });

            it('an object or array value prints as JSON', async () => {
                assert.match(await messageFor({ value: ['a', 'b'] }, { q: { flag: 'x' } }, { fy: 'v' }), /q\.flag is not \["a","b"\]\./);
                const objectMessage = await messageFor({ value: { k: 1 } }, { q: { flag: 'x' } }, { fy: 'v' });
                assert.match(objectMessage, /q\.flag is not \{"k":1\}\./);
                assert.doesNotMatch(objectMessage, /\[object Object\]/);
            });
        });

        describe('complex schema condition combinations', () => {
            const sf = (name, over = {}) => ({
                name, title: name, description: name, type: 'string', required: false,
                isArray: false, isRef: false, readOnly: false, fields: null, conditions: null, ...over,
            });
            const trig = (name, value, fieldPath) => ({ field: sf(name), fieldValue: value, ...(fieldPath ? { fieldPath } : {}) });
            const to = (...path) => ({ field: sf(path[path.length - 1]), fieldPath: path });
            const text = () => sf('text', { required: true });
            const build = (fields, conditions, target, extra = {}) => {
                const { block: result } = makeBlock(RequestVcDocumentBlock, {
                    options: { presetSchema: '#P', presetFields: [], presetConditions: [{ source: 'q.flag', value: 'true', target, ...extra }] },
                });
                result._schema = { iri: '#S', fields, conditions };
                return result;
            };
            const ref = () => source({ q: { flag: true } });
            const ok = async (b, doc) => assert.equal((await check(b, doc, ref())).valid, true, JSON.stringify(doc));
            const bad = async (b, doc, pattern) => {
                const res = await check(b, doc, ref());
                assert.equal(res.valid, false, JSON.stringify(doc));
                if (pattern) { assert.match(res.error, pattern); }
            };

            it('three level chain A > B > C > D', async () => {
                const b = build(
                    [sf('a'), sf('b'), sf('c'), sf('d', { isRef: true, fields: [text()] })],
                    [
                        { ifCondition: trig('a', 'x'), thenFields: [sf('b')], elseFields: [] },
                        { ifCondition: trig('b', 'y'), thenFields: [sf('c')], elseFields: [] },
                        { ifCondition: trig('c', 'z'), thenFields: [sf('d')], elseFields: [] },
                    ],
                    'd.text'
                );
                await ok(b, { a: 'n' });
                await ok(b, { a: 'x', b: 'n' });
                await ok(b, { a: 'x', b: 'y', c: 'n' });
                await bad(b, { a: 'x', b: 'y', c: 'z', d: {} }, /d\.text\) is required/);
                await ok(b, { a: 'x', b: 'y', c: 'z', d: { text: 't' } });
            });

            it('AND trigger needs every predicate open and true', async () => {
                const b = build(
                    [sf('a'), sf('b'), sf('c', { isRef: true, fields: [text()] })],
                    [
                        { ifCondition: trig('a', 'x'), thenFields: [sf('b')], elseFields: [] },
                        { ifCondition: { AND: [trig('a', 'x'), trig('b', 'y')] }, thenFields: [sf('c')], elseFields: [] },
                    ],
                    'c.text'
                );
                await ok(b, { a: 'n' });
                await ok(b, { a: 'x', b: 'n' });
                await bad(b, { a: 'x', b: 'y', c: {} }, /c\.text\) is required/);
            });

            it('OR trigger stays reachable through the predicate that is asked', async () => {
                const b = build(
                    [sf('a'), sf('b'), sf('c', { isRef: true, fields: [text()] })],
                    [
                        { ifCondition: trig('a', 'x'), thenFields: [sf('b')], elseFields: [] },
                        { ifCondition: { OR: [trig('a', 'x'), trig('b', 'y')] }, thenFields: [], elseFields: [sf('c')] },
                    ],
                    'c.text'
                );
                // a is always asked and the OR is false: the else branch shows c
                await bad(b, { a: 'n', c: {} }, /c\.text\) is required/);
                await ok(b, { a: 'x', c: { text: 't' } });
                await ok(b, { a: 'x' });
            });

            it('else branch of a condition whose trigger is open and false demands the field', async () => {
                const b = build(
                    [sf('a'), sf('b'), sf('c', { isRef: true, fields: [text()] })],
                    [
                        { ifCondition: trig('a', 'x'), thenFields: [sf('b')], elseFields: [] },
                        { ifCondition: trig('b', 'y'), thenFields: [], elseFields: [sf('c')] },
                    ],
                    'c.text'
                );
                await ok(b, { a: 'n' });
                await bad(b, { a: 'x', b: 'z', c: {} }, /c\.text\) is required/);
                await ok(b, { a: 'x', b: 'y' });
            });

            it('required toggle on the preset condition is also skipped for a hidden field', async () => {
                const b = build(
                    [sf('a'), sf('c', { isRef: true, fields: [sf('text')] })],
                    [{ ifCondition: trig('a', 'x'), thenFields: [sf('c')], elseFields: [] }],
                    'c.text',
                    { required: true }
                );
                await ok(b, { a: 'n' });
                await bad(b, { a: 'x', c: {} }, /c\.text\) is required/);
            });

            it('a preset condition that hides still rejects a value the schema condition shows', async () => {
                const { block: result } = makeBlock(RequestVcDocumentBlock, {
                    options: { presetSchema: '#P', presetFields: [], presetConditions: [{ source: 'q.flag', value: 'false', target: 'c' }] },
                });
                result._schema = {
                    iri: '#S',
                    fields: [sf('a'), sf('c')],
                    conditions: [{ ifCondition: trig('a', 'x'), thenFields: [sf('c')], elseFields: [] }],
                };
                await bad(result, { a: 'x', c: 'v' }, /\(c\) is not allowed/);
                await ok(result, { a: 'x' });
            });

            it('chain inside every entry of a repeatable sub-schema', async () => {
                const b = build(
                    [sf('rows', {
                        isRef: true, isArray: true,
                        fields: [sf('a'), sf('b'), sf('c', { isRef: true, fields: [text()] })],
                        conditions: [
                            { ifCondition: trig('a', 'x'), thenFields: [sf('b')], elseFields: [] },
                            { ifCondition: trig('b', 'y'), thenFields: [sf('c')], elseFields: [] },
                        ],
                    })],
                    [],
                    'rows.c.text'
                );
                await ok(b, { rows: [{ a: 'n' }, { a: 'x', b: 'z' }, { a: 'x', b: 'y', c: { text: 't' } }] });
                await bad(b, { rows: [{ a: 'n' }, { a: 'x', b: 'y', c: {} }] }, /rows\[1\]\.c\.text\) is required/);
            });

            it('cross target owned by a sub-schema level, relative to that level', async () => {
                const b = build(
                    [sf('applicant', {
                        isRef: true,
                        fields: [sf('has'), sf('address', { isRef: true, fields: [sf('street'), text()] })],
                        conditions: [{ ifCondition: trig('has', 'yes'), thenFields: [], elseFields: [], thenTargets: [to('address', 'text')] }],
                    })],
                    [],
                    'applicant.address.text'
                );
                await ok(b, { applicant: { has: 'no', address: { street: 's' } } });
                await bad(b, { applicant: { has: 'yes', address: { street: 's' } } }, /applicant\.address\.text\) is required/);
            });

            it('cross target revealed by a field that another condition reveals', async () => {
                const b = build(
                    [sf('a'), sf('b'), sf('c', { isRef: true, fields: [sf('note'), text()] })],
                    [
                        { ifCondition: trig('a', 'x'), thenFields: [sf('b')], elseFields: [] },
                        { ifCondition: trig('b', 'y'), thenFields: [], elseFields: [], thenTargets: [to('c', 'text')] },
                    ],
                    'c.text'
                );
                const group = { note: 'n' };
                await ok(b, { a: 'n', c: group });
                await ok(b, { a: 'x', b: 'z', c: group });
                await bad(b, { a: 'x', b: 'y', c: group }, /c\.text\) is required/);
            });

            it('a target entry the trigger list has no counterpart for is not governed', async () => {
                const b = build(
                    [
                        sf('rows', { isRef: true, isArray: true, fields: [sf('flag')] }),
                        sf('items', { isRef: true, isArray: true, fields: [sf('note'), text()] }),
                    ],
                    [{ ifCondition: trig('flag', 'yes', ['rows', 'flag']), thenFields: [], elseFields: [], elseTargets: [to('items', 'text')] }],
                    'items.text'
                );
                const items = [{ note: 'a' }, { note: 'b' }];
                // entry 0 pairs with rows[0] (yes: else target hidden); entry 1 has no row, the form never shows it
                await ok(b, { rows: [{ flag: 'yes' }], items });
            });
        });

        describe('cross-schema conditions of the schema (thenTargets, elseTargets)', () => {
            const target = (...fieldPath) => ({ field: f(fieldPath[fieldPath.length - 1]), fieldPath });
            const trigger = (name, value, fieldPath) => ({ field: f(name), fieldValue: value, ...(fieldPath ? { fieldPath } : {}) });
            const blockOf = (schemaFields, schemaConditions, targetPath) => {
                const { block: result } = makeBlock(RequestVcDocumentBlock, {
                    options: { presetSchema: '#P', presetFields: [], presetConditions: [{ source: 'q.flag', value: 'true', target: targetPath }] },
                });
                result._schema = { iri: '#S', fields: schemaFields, conditions: schemaConditions };
                return result;
            };
            const ref = () => source({ q: { flag: true } });
            const detail = () => f('detail', { required: true });

            it('does not demand a cross target the condition hides, demands it where it shows', async () => {
                const b = blockOf(
                    [f('kind'), f('field_1', { isRef: true, fields: [f('note'), detail()] })],
                    [{ ifCondition: trigger('kind', 'full'), thenFields: [], elseFields: [], thenTargets: [target('field_1', 'detail')] }],
                    'field_1.detail'
                );
                assert.equal((await check(b, { kind: 'short', field_1: { note: 'x' } }, ref())).valid, true);
                const res = await check(b, { kind: 'full', field_1: { note: 'x' } }, ref());
                assert.equal(res.valid, false);
                assert.match(res.error, /field_1\.detail\) is required/);
                assert.equal((await check(b, { kind: 'full', field_1: { note: 'x', detail: 'd' } }, ref())).valid, true);
            });

            it('an elseTargets entry is shown when the condition is false', async () => {
                const b = blockOf(
                    [f('kind'), f('field_1', { isRef: true, fields: [f('note'), detail()] })],
                    [{ ifCondition: trigger('kind', 'full'), thenFields: [], elseFields: [], elseTargets: [target('field_1', 'detail')] }],
                    'field_1.detail'
                );
                assert.equal((await check(b, { kind: 'full', field_1: { note: 'x' } }, ref())).valid, true);
                assert.equal((await check(b, { kind: 'short', field_1: { note: 'x' } }, ref())).valid, false);
            });

            it('pairs a trigger inside a list with the target entry of the same index', async () => {
                const b = blockOf(
                    [
                        f('rows', { isRef: true, isArray: true, fields: [f('flag')] }),
                        f('items', { isRef: true, isArray: true, fields: [f('note'), detail()] }),
                    ],
                    [{
                        ifCondition: trigger('flag', 'yes', ['rows', 'flag']),
                        thenFields: [], elseFields: [],
                        thenTargets: [target('items', 'detail')],
                    }],
                    'items.detail'
                );
                const rows = [{ flag: 'no' }, { flag: 'yes' }];
                assert.equal((await check(b, { rows, items: [{ note: 'a' }, { note: 'b', detail: 'd' }] }, ref())).valid, true);
                const res = await check(b, { rows, items: [{ note: 'a' }, { note: 'b' }] }, ref());
                assert.equal(res.valid, false);
                assert.match(res.error, /items\[1\]\.detail\) is required/);
            });

            it('a target owned by two conditions is hidden only when neither shows it', async () => {
                const b = blockOf(
                    [f('first'), f('second'), f('field_1', { isRef: true, fields: [f('note'), detail()] })],
                    [
                        { ifCondition: trigger('first', 'a'), thenFields: [], elseFields: [], thenTargets: [target('field_1', 'detail')] },
                        { ifCondition: trigger('second', 'b'), thenFields: [], elseFields: [], thenTargets: [target('field_1', 'detail')] },
                    ],
                    'field_1.detail'
                );
                const group = { note: 'x' };
                assert.equal((await check(b, { first: 'x', second: 'y', field_1: group }, ref())).valid, true);
                assert.equal((await check(b, { first: 'a', second: 'y', field_1: group }, ref())).valid, false);
                assert.equal((await check(b, { first: 'x', second: 'b', field_1: group }, ref())).valid, false);
            });
        });

        it('ignores the conditions in edit mode', async () => {
            const ref = source({ q: { flag: false } });
            const hiddenWithValue = docOf(fy);
            const withOptions = (extra) => {
                const { block: result } = makeBlock(RequestVcDocumentBlock, {
                    options: { presetSchema: '#P', presetFields: [], presetConditions: [flag], ...extra },
                });
                result._schema = schema;
                return result;
            };
            assert.equal((await check(withOptions({}), hiddenWithValue, ref)).valid, false);
            assert.equal((await check(withOptions({ editType: 'edit' }), hiddenWithValue, ref)).valid, true);
        });

        it('the required toggle makes a shown optional field mandatory, off leaves it optional', async () => {
            const ref = source({ q: { flag: true } });
            const optional = { source: 'q.flag', value: 'true', target: 'rows.parameters.oy' };
            const oy = { oy: { v: 'x' } };
            const rowsOf = (...params) => ({ rows: params.map((parameters, i) => ({ name: `r${i}`, parameters: { ...fy, ...parameters } })) });
            assert.equal((await check(block([optional]), rowsOf({}, {}), ref)).valid, true);
            const res = await check(block([{ ...optional, required: true }]), rowsOf(oy, {}), ref);
            assert.equal(res.valid, false);
            assert.match(res.error, /\(rows\[1\]\.parameters\.oy\) is required/);
            assert.equal((await check(block([{ ...optional, required: true }]), rowsOf(oy, oy), ref)).valid, true);
            // hidden: still not allowed, required or not
            const off = source({ q: { flag: false } });
            assert.equal((await check(block([{ ...optional, required: true }]), rowsOf({}, {}), off)).valid, true);
            assert.equal((await check(block([optional]), rowsOf(oy, {}), off)).valid, false);
        });

        it('does not demand a field that another condition on it hides', async () => {
            const ref = source({ q: { flag: true, other: false } });
            const required = { source: 'q.flag', value: 'true', target: 'rows.parameters.oy', required: true };
            const hides = { source: 'q.other', value: 'true', target: 'rows.parameters.oy' };
            const rowsOf = (...params) => ({ rows: params.map((parameters, i) => ({ name: `r${i}`, parameters: { ...fy, ...parameters } })) });
            assert.equal((await check(block([required, hides]), rowsOf({}, {}), ref)).valid, true);
        });

        it('an empty source value hides the field', async () => {
            const ref = source({ q: {} });
            assert.equal((await check(block([flag]), docOf({}, {}), ref)).valid, true);
            assert.equal((await check(block([flag]), docOf(fy, {}), ref)).valid, false);
        });

        it('a source inside an array decides entry by entry', async () => {
            const ref = source({ rows: [{ flag: true }, { flag: false }] });
            assert.equal((await check(block([perRow]), docOf(fy, {}), ref)).valid, true);
            assert.equal((await check(block([perRow]), docOf({}, {}), ref)).valid, false);
            assert.equal((await check(block([perRow]), docOf(fy, fy), ref)).valid, false);
        });

        it('a draft or a preview does not demand a field the condition shows', async () => {
            const ref = source({ q: { flag: true } });
            const b = block([flag]);
            assert.equal((await check(b, docOf(fy, {}), ref)).valid, false);
            assert.equal((await b.checkPreset(b, docOf(fy, {}), ref, makeUser(), false)).valid, true);
            // a value in a hidden field is still refused
            const off = source({ q: { flag: false } });
            assert.equal((await b.checkPreset(b, docOf(fy), off, makeUser(), false)).valid, false);
        });

        describe('together with readonly mappings into the hidden object', () => {
            const withMappings = () => {
                const { block: result } = makeBlock(RequestVcDocumentBlock, {
                    options: {
                        presetSchema: '#P',
                        presetFields: [
                            { name: 'rows.name', value: 'rows.name', readonly: true, nameLevel: 1, valueLevel: 1 },
                            { name: 'rows.parameters.fy.v', value: 'rows.parameters.fy.v', readonly: true, nameLevel: 1, valueLevel: 1 },
                        ],
                        presetConditions: [flag],
                    },
                });
                result._schema = schema;
                return result;
            };
            const mr = (flagValue) => source({
                q: { flag: flagValue },
                rows: [{ name: 'A', parameters: { fy: { v: 'x' } } }],
            });

            it('a readonly field the condition hides is not expected in the document', async () => {
                const doc = { rows: [{ name: 'A', parameters: {} }] };
                assert.equal((await check(withMappings(), doc, mr(false))).valid, true);
            });

            it('the same field is still checked where the condition shows it', async () => {
                const kept = { rows: [{ name: 'A', parameters: { fy: { v: 'x' } } }] };
                const changed = { rows: [{ name: 'A', parameters: { fy: { v: 'y' } } }] };
                assert.equal((await check(withMappings(), kept, mr(true))).valid, true);
                const res = await check(withMappings(), changed, mr(true));
                assert.equal(res.valid, false);
                assert.match(res.error, /parameters\.fy\.v\) can not be modified/);
            });
        });

        describe('readonly mappings next to conditions', () => {
            const mk = (presetFields, presetConditions) => {
                const { block: result } = makeBlock(RequestVcDocumentBlock, {
                    options: { presetSchema: '#P', presetFields, presetConditions },
                });
                result._schema = schema;
                return result;
            };
            const mr = (flagValue) => source({ q: { flag: flagValue }, rows: [{ name: 'A', parameters: { fy: { v: 'x' } } }] });

            it('a root readonly mapping the condition hides is not expected', async () => {
                const rootSchema = { iri: '#R', fields: [f('title'), f('fy', { required: true })], conditions: [] };
                const { block: result } = makeBlock(RequestVcDocumentBlock, {
                    options: {
                        presetSchema: '#P',
                        presetFields: [{ name: 'fy', value: 'fy', readonly: true }],
                        presetConditions: [{ source: 'q.flag', value: 'true', target: 'fy' }],
                    },
                });
                result._schema = rootSchema;
                const ref = source({ q: { flag: false }, fy: 'x' });
                assert.equal((await check(result, { title: 't' }, ref)).valid, true);
                const shown = source({ q: { flag: true }, fy: 'x' });
                assert.equal((await check(result, { title: 't', fy: 'x' }, shown)).valid, true);
                assert.equal((await check(result, { title: 't', fy: 'y' }, shown)).valid, false);
            });

            it('a readonly mapping of a whole object keeps no child the condition hides', async () => {
                const fields = [{ name: 'rows.parameters', value: 'rows.parameters', readonly: true, nameLevel: 1, valueLevel: 1 }];
                const doc = { rows: [{ name: 'A', parameters: { fy: { v: 'x' } } }] };
                const hiddenDoc = { rows: [{ name: 'A', parameters: {} }] };
                assert.equal((await check(mk(fields, [flag]), hiddenDoc, mr(false))).valid, true);
                assert.equal((await check(mk(fields, [flag]), doc, mr(true))).valid, true);
                assert.equal((await check(mk(fields, [flag]), hiddenDoc, mr(true))).valid, false);
            });
        });

        it('ignores a condition whose target is not in the block schema', async () => {
            const gone = { source: 'q.flag', value: 'true', target: 'rows.parameters.gone', required: true };
            const ref = source({ q: { flag: true } });
            assert.equal((await check(block([gone]), docOf(fy, fy), ref)).valid, true);
            const hidden = source({ q: { flag: false } });
            assert.equal((await check(block([gone]), docOf({ gone: { v: 'x' }, ...fy }), hidden)).valid, true);
        });

        it('ignores a condition that has no value, an empty string is a value', async () => {
            const unfinished = { ...flag, value: undefined };
            assert.equal((await check(block([unfinished]), docOf(fy), source({ q: { flag: false } }))).valid, true);
            // compares to an empty string like a schema condition: only a present empty field shows `fy`
            const empty = { ...flag, value: '' };
            assert.equal((await check(block([empty]), docOf({}), source({ q: { flag: '' } }))).valid, false);
            assert.equal((await check(block([empty]), docOf(fy), source({ q: { flag: '' } }))).valid, true);
            assert.equal((await check(block([empty]), docOf({}), source({ q: {} }))).valid, true);
            assert.equal((await check(block([empty]), docOf(fy), source({ q: {} }))).valid, false);
        });

        it('does nothing without a reference document or without conditions', async () => {
            assert.equal((await check(block([flag]), docOf(fy), null)).valid, true);
            assert.equal((await check(block([]), docOf(fy), source({ q: { flag: false } }))).valid, true);
        });
    });

    describe('entries of an array filled by readonly mappings', () => {
        // rows[] { name, note }: `note` is the user's own field, only `name` is mapped
        const schema = {
            iri: '#S',
            fields: [f('rows', { isRef: true, isArray: true, fields: [f('name'), f('note')] })],
            conditions: [],
        };
        const mapping = (readonly) => ({ name: 'rows.name', value: 'src.name', readonly, nameLevel: 1, valueLevel: 1 });
        const ref = source({ src: [{ name: 'A' }, { name: 'B' }] });
        const same = () => ({ rows: [{ name: 'A', note: 'x' }, { name: 'B', note: 'y' }] });

        it('accepts the same entries with the user fields filled in', async () => {
            assert.equal((await check(mk([mapping(true)], schema), same(), ref)).valid, true);
        });

        it('rejects an added entry that has no readonly value', async () => {
            const doc = same();
            doc.rows.push({ note: 'z' });
            const res = await check(mk([mapping(true)], schema), doc, ref);
            assert.equal(res.valid, false);
            assert.match(res.error, /\(rows\) entries can not be added or removed/);
        });

        it('rejects an added empty entry and a removed entry', async () => {
            const added = same();
            added.rows.push({});
            assert.equal((await check(mk([mapping(true)], schema), added, ref)).valid, false);
            const removed = same();
            removed.rows.pop();
            assert.equal((await check(mk([mapping(true)], schema), removed, ref)).valid, false);
        });

        it('does not lock the array when the mapping is not readonly', async () => {
            const doc = same();
            doc.rows.push({ name: 'C', note: 'z' });
            assert.equal((await check(mk([mapping(false)], schema), doc, ref)).valid, true);
        });

        it('keeps the longest source when two mappings fill one array', async () => {
            const two = [
                mapping(true),
                { name: 'rows.note', value: 'other.note', readonly: true, nameLevel: 1, valueLevel: 1 },
            ];
            const both = source({ src: [{ name: 'A' }, { name: 'B' }, { name: 'C' }], other: [{ note: 'n' }] });
            const ok = { rows: [{ name: 'A', note: 'n' }, { name: 'B' }, { name: 'C' }] };
            assert.equal((await check(mk(two, schema), ok, both)).valid, true);
            const extra = { rows: [...ok.rows, {}] };
            assert.equal((await check(mk(two, schema), extra, both)).valid, false);
        });
    });

    describe('an object the preset document does not have', () => {
        // rows[] { name, parameters { oy { v }, fy { v } } }: the preset has `oy` only
        const leaf = () => f('v');
        const schema = {
            iri: '#S',
            fields: [f('rows', {
                isRef: true, isArray: true,
                fields: [f('name'), f('parameters', {
                    isRef: true,
                    fields: [
                        f('oy', { isRef: true, fields: [leaf()] }),
                        f('fy', { isRef: true, fields: [leaf()] }),
                    ],
                })],
            })],
            conditions: [],
        };
        const block = () => mk([
            { name: 'rows.name', value: 'rows.name', readonly: true, nameLevel: 1, valueLevel: 1 },
            { name: 'rows.parameters.oy.v', value: 'rows.parameters.oy.v', readonly: true, nameLevel: 1, valueLevel: 1 },
            { name: 'rows.parameters.fy.v', value: 'rows.parameters.fy.v', readonly: true, nameLevel: 1, valueLevel: 1 },
        ], schema);
        const ref = source({ rows: [{ name: 'A', parameters: { oy: { v: 1 } } }] });

        it('accepts a submission that does not have the object either', async () => {
            const doc = { rows: [{ name: 'A', parameters: { oy: { v: 1 } } }] };
            assert.equal((await check(block(), doc, ref)).valid, true);
        });

        it('rejects a value put into it', async () => {
            const doc = { rows: [{ name: 'A', parameters: { oy: { v: 1 }, fy: { v: 'x' } } }] };
            const res = await check(block(), doc, ref);
            assert.equal(res.valid, false);
            assert.match(res.error, /fy\.v/);
        });
    });

    describe('conditions inside a sub-schema', () => {
        // applicant { has, name }: `name` is shown only when applicant.has == 'true'
        const applicant = f('applicant', {
            isRef: true,
            fields: [f('has'), f('name')],
            conditions: [{
                ifCondition: { field: f('has'), fieldValue: 'true' },
                thenFields: [f('name')],
                elseFields: [],
            }],
        });
        const schema = { iri: '#S', fields: [applicant], conditions: [] };
        const preset = () => source({ applicant: { name: 'Ann' } });

        it('accepts a readonly nested field that its sub-schema condition hides', async () => {
            const block = mk([ro('applicant.name')], schema);
            assert.equal((await check(block, { applicant: { has: 'false' } }, preset())).valid, true);
        });

        it('still rejects it when the condition shows the field and the value is missing or changed', async () => {
            const block = mk([ro('applicant.name')], schema);
            assert.equal((await check(block, { applicant: { has: 'true' } }, preset())).valid, false);
            assert.equal((await check(block, { applicant: { has: 'true', name: 'Bob' } }, preset())).valid, false);
            assert.equal((await check(block, { applicant: { has: 'true', name: 'Ann' } }, preset())).valid, true);
        });

        it('a readonly condition input can not be used to hide a readonly field', async () => {
            // `has` is readonly too, so the preset value 'true' decides: `name` must be present and equal
            const block = mk([ro('applicant.has'), ro('applicant.name')], schema);
            const ref = source({ applicant: { has: 'true', name: 'Ann' } });
            assert.equal((await check(block, { applicant: { has: 'false' } }, ref)).valid, false);
            assert.equal((await check(block, { applicant: { has: 'true', name: 'Ann' } }, ref)).valid, true);
        });

        it('accepts when every entry of a repeatable sub-schema hides the field', async () => {
            const list = f('applicants', { isRef: true, isArray: true, fields: applicant.fields, conditions: applicant.conditions });
            const block = mk(
                [{ name: 'applicants.name', value: 'src.name', readonly: true, nameLevel: 1, valueLevel: 1 }],
                { iri: '#S', fields: [list], conditions: [] }
            );
            const ref = source({ src: [{ name: 'A' }, { name: 'B' }] });
            const doc = { applicants: [{ has: 'false' }, { has: 'false' }] };
            assert.equal((await check(block, doc, ref)).valid, true);
        });

        it('accepts a repeatable list where only some entries hide the field', async () => {
            const list = f('applicants', { isRef: true, isArray: true, fields: applicant.fields, conditions: applicant.conditions });
            const block = mk(
                [{ name: 'applicants.name', value: 'src.name', readonly: true, nameLevel: 1, valueLevel: 1 }],
                { iri: '#S', fields: [list], conditions: [] }
            );
            const ref = source({ src: [{ name: 'A' }, { name: 'B' }] });
            assert.equal((await check(block, { applicants: [{ has: 'false' }, { has: 'true', name: 'B' }] }, ref)).valid, true);
            assert.equal((await check(block, { applicants: [{ has: 'false' }, { has: 'true', name: 'X' }] }, ref)).valid, false);
        });

        it('rejects a repeatable entry that shows the field with a changed value', async () => {
            const list = f('applicants', { isRef: true, isArray: true, fields: applicant.fields, conditions: applicant.conditions });
            const block = mk(
                [{ name: 'applicants.name', value: 'src.name', readonly: true, nameLevel: 1, valueLevel: 1 }],
                { iri: '#S', fields: [list], conditions: [] }
            );
            const ref = source({ src: [{ name: 'A' }, { name: 'B' }] });
            const doc = { applicants: [{ has: 'true', name: 'A' }, { has: 'true', name: 'X' }] };
            assert.equal((await check(block, doc, ref)).valid, false);
        });
    });

    it('without ref the check is skipped, as before', async () => {
        const block = mk([ro('a')]);
        block.getSources = async () => [source({ a: 'orig' })];
        assert.equal((await check(block, { a: 'changed' }, null)).valid, true);
    });

    it('non readonly mappings are not checked', async () => {
        const block = mk([{ name: 'a', value: 'a', readonly: false }]);
        assert.equal((await check(block, { a: 'changed' }, source({ a: 'x' }))).valid, true);
    });
});

describe('@unit exec SendToGuardianBlock.mapDocument', () => {
    afterEach(() => restoreStatics());
    const block = () => makeBlock(SendToGuardianBlock, { options: {} }).block;

    it('copies all non-id keys from new doc onto old', () => {
        const out = block().mapDocument({ keep: 1 }, { foo: 'bar', baz: 2 });
        assert.equal(out.foo, 'bar');
        assert.equal(out.baz, 2);
        assert.equal(out.keep, 1);
    });

    it('does not copy id / _id', () => {
        const out = block().mapDocument({ id: 'OLD', _id: 'OLD2' }, { id: 'NEW', _id: 'NEW2', x: 1 });
        assert.equal(out.id, 'OLD');
        assert.equal(out._id, 'OLD2');
        assert.equal(out.x, 1);
    });

    it('skips function-valued properties', () => {
        const out = block().mapDocument({}, { fn: () => 1, value: 5 });
        assert.equal(out.fn, undefined);
        assert.equal(out.value, 5);
    });

    it('returns the same old reference', () => {
        const old = {};
        assert.equal(block().mapDocument(old, { a: 1 }), old);
    });
});

describe('@unit exec SendToGuardianBlock.getTopicOwner', () => {
    afterEach(() => restoreStatics());
    const block = () => makeBlock(SendToGuardianBlock, { options: {} }).block;

    it('defaults to document.owner', () => {
        assert.equal(block().getTopicOwner({}, { owner: 'did:doc' }, undefined), 'did:doc');
    });

    it('type "user" uses document.owner', () => {
        assert.equal(block().getTopicOwner({}, { owner: 'did:u' }, 'user'), 'did:u');
    });

    it('type "root" uses ref.policyOwner', () => {
        assert.equal(block().getTopicOwner({ policyOwner: 'did:root' }, { owner: 'did:u' }, 'root'), 'did:root');
    });

    it('type "issuer" uses document issuer', () => {
        patchUtils({ getDocumentIssuer: () => 'did:issuer' });
        assert.equal(block().getTopicOwner({}, { owner: 'did:u', document: {} }, 'issuer'), 'did:issuer');
    });

    it('throws when topic owner cannot be resolved', () => {
        assert.throws(() => block().getTopicOwner({}, { owner: null }, 'user'), /Topic owner not found/);
    });
});

describe('@unit exec SendToGuardianBlock VC/DID/VP record lookup', () => {
    afterEach(() => restoreStatics());

    it('getVCRecord queries by draftId when draft', async () => {
        const db = makeDb();
        const { block } = makeBlock(SendToGuardianBlock, { options: {}, componentsOverrides: { databaseServer: db } });
        await block.getVCRecord({ draft: true, draftId: 'd1' }, 'auto', block);
        const call = db.__calls.find((c) => c.name === 'getVcDocument');
        assert.equal(call.args[0].draft.$eq, true);
        assert.equal(call.args[0].id.$eq, 'd1');
    });

    it('getVCRecord queries by hash (non-revoke) when hash present', async () => {
        const db = makeDb();
        const { block } = makeBlock(SendToGuardianBlock, { options: {}, componentsOverrides: { databaseServer: db } });
        await block.getVCRecord({ hash: 'H' }, 'auto', block);
        const call = db.__calls.find((c) => c.name === 'getVcDocument');
        assert.equal(call.args[0].hash.$eq, 'H');
        assert.deepEqual(call.args[0].hederaStatus, { $not: { $eq: DocumentStatus.REVOKE } });
    });

    it('getVCRecord returns null without draft/hash', async () => {
        const db = makeDb();
        const { block } = makeBlock(SendToGuardianBlock, { options: {}, componentsOverrides: { databaseServer: db } });
        assert.equal(await block.getVCRecord({}, 'auto', block), null);
        assert.equal(db.__calls.some((c) => c.name === 'getVcDocument'), false);
    });

    it('getDIDRecord queries by did', async () => {
        const db = makeDb();
        const { block } = makeBlock(SendToGuardianBlock, { options: {}, componentsOverrides: { databaseServer: db } });
        await block.getDIDRecord({ did: 'did:x' }, 'auto', block);
        const call = db.__calls.find((c) => c.name === 'getVcDocument');
        assert.equal(call.args[0].did.$eq, 'did:x');
    });

    it('getDIDRecord null without did', async () => {
        const db = makeDb();
        const { block } = makeBlock(SendToGuardianBlock, { options: {}, componentsOverrides: { databaseServer: db } });
        assert.equal(await block.getDIDRecord({}, 'auto', block), null);
    });

    it('getVPRecord queries by hash', async () => {
        const db = makeDb({ getVpDocument: async (q) => ({ q }) });
        const { block } = makeBlock(SendToGuardianBlock, { options: {}, componentsOverrides: { databaseServer: db } });
        const out = await block.getVPRecord({ hash: 'VPH' }, 'auto', block);
        assert.equal(out.q.hash.$eq, 'VPH');
    });

    it('getVPRecord null without hash', async () => {
        const db = makeDb({ getVpDocument: async () => ({}) });
        const { block } = makeBlock(SendToGuardianBlock, { options: {}, componentsOverrides: { databaseServer: db } });
        assert.equal(await block.getVPRecord({}, 'auto', block), null);
    });

    it('getApprovalRecord fetches by id', async () => {
        const db = makeDb({ getApprovalDocument: async (id) => ({ id }) });
        const { block } = makeBlock(SendToGuardianBlock, { options: {}, componentsOverrides: { databaseServer: db } });
        const out = await block.getApprovalRecord({ id: 'A1' }, 'auto', block);
        assert.equal(out.id, 'A1');
    });

    it('getApprovalRecord undefined without id', async () => {
        const db = makeDb({ getApprovalDocument: async () => ({}) });
        const { block } = makeBlock(SendToGuardianBlock, { options: {}, componentsOverrides: { databaseServer: db } });
        assert.equal(await block.getApprovalRecord({}, 'auto', block), undefined);
    });
});

describe('@unit exec SendToGuardianBlock.updateApproval/Did/VP records', () => {
    afterEach(() => restoreStatics());

    it('updateApprovalRecord updates existing approval', async () => {
        const db = makeDb({
            getApprovalDocument: async () => ({ id: 'EXIST', existing: true }),
            updateApproval: async (d) => ({ updated: d }),
        });
        const { block } = makeBlock(SendToGuardianBlock, { options: {}, componentsOverrides: { databaseServer: db } });
        const out = await block.updateApprovalRecord({ id: 'EXIST', newField: 1 }, 'auto', block);
        assert.equal(out.updated.newField, 1);
        assert.equal(out.updated.existing, true);
    });

    it('updateApprovalRecord saves new approval, stripping id/_id', async () => {
        const db = makeDb({
            getApprovalDocument: async () => null,
            saveApproval: async (d) => d,
        });
        const { block } = makeBlock(SendToGuardianBlock, { options: {}, componentsOverrides: { databaseServer: db } });
        const out = await block.updateApprovalRecord({ id: 'X', _id: 'Y', field: 2 }, 'auto', block);
        assert.equal(out.id, undefined);
        assert.equal(out._id, undefined);
        assert.equal(out.field, 2);
    });

    it('updateDIDRecord updates existing did', async () => {
        const db = makeDb({
            getVcDocument: async () => ({ did: 'd', existing: true }),
            updateDid: async (d) => ({ updated: d }),
        });
        const { block } = makeBlock(SendToGuardianBlock, { options: {}, componentsOverrides: { databaseServer: db } });
        const out = await block.updateDIDRecord({ did: 'd', extra: 1 }, 'auto', block);
        assert.equal(out.updated.extra, 1);
    });

    it('updateDIDRecord saves new did when none exists', async () => {
        const db = makeDb({ getVcDocument: async () => null, saveDid: async (d) => d });
        const { block } = makeBlock(SendToGuardianBlock, { options: {}, componentsOverrides: { databaseServer: db } });
        const out = await block.updateDIDRecord({ id: 'I', _id: 'J', did: 'd' }, 'auto', block);
        assert.equal(out.id, undefined);
        assert.equal(out._id, undefined);
    });

    it('updateVPRecord updates existing vp', async () => {
        const db = makeDb({
            getVpDocument: async () => ({ hash: 'h', existing: true }),
            updateVP: async (d) => ({ updated: d }),
        });
        const { block } = makeBlock(SendToGuardianBlock, { options: {}, componentsOverrides: { databaseServer: db } });
        const out = await block.updateVPRecord({ hash: 'h', x: 3 }, 'auto', block);
        assert.equal(out.updated.x, 3);
    });

    it('updateVPRecord saves new vp when none exists', async () => {
        const db = makeDb({ getVpDocument: async () => null, saveVP: async (d) => d });
        const { block } = makeBlock(SendToGuardianBlock, { options: {}, componentsOverrides: { databaseServer: db } });
        const out = await block.updateVPRecord({ id: 'I', _id: 'J', hash: 'h' }, 'auto', block);
        assert.equal(out.id, undefined);
        assert.equal(out._id, undefined);
    });
});

describe('@unit exec SendToGuardianBlock.updateVCRecord', () => {
    afterEach(() => restoreStatics());

    it('updates existing VC via PolicyUtils.updateVC and saves state', async () => {
        const updated = [];
        const states = [];
        patchUtils({
            updateVC: async (_ref, doc) => { updated.push(doc); return doc; },
            saveDocumentState: async (_ref, doc) => { states.push(doc); },
        });
        const db = makeDb({ getVcDocument: async () => ({ hash: 'h', existing: true }) });
        const { block } = makeBlock(SendToGuardianBlock, { options: {}, componentsOverrides: { databaseServer: db } });
        const out = await block.updateVCRecord({ hash: 'h', field: 1 }, 'auto', block, 'uid');
        assert.equal(out.field, 1);
        assert.equal(updated.length, 1);
        assert.equal(states.length, 1);
    });

    it('saves new VC when none exists and strips id/_id', async () => {
        const saved = [];
        patchUtils({
            saveVC: async (_ref, doc) => { saved.push(doc); return doc; },
            saveDocumentState: async () => {},
        });
        const db = makeDb({ getVcDocument: async () => null });
        const { block } = makeBlock(SendToGuardianBlock, { options: {}, componentsOverrides: { databaseServer: db } });
        const out = await block.updateVCRecord({ id: 'I', _id: 'J', hash: 'h' }, 'auto', block, 'uid');
        assert.equal(out.id, undefined);
        assert.equal(out._id, undefined);
        assert.equal(saved.length, 1);
    });

    it('skips saveDocumentState when option skipSaveState is set', async () => {
        const states = [];
        patchUtils({
            saveVC: async (_ref, doc) => doc,
            saveDocumentState: async (_ref, doc) => { states.push(doc); },
        });
        const db = makeDb({ getVcDocument: async () => null });
        const { block } = makeBlock(SendToGuardianBlock, { options: { skipSaveState: true }, componentsOverrides: { databaseServer: db } });
        await block.updateVCRecord({ hash: 'h' }, 'auto', block, 'uid');
        assert.equal(states.length, 0);
    });

    it('drops draftId on existing record when not a draft', async () => {
        let savedOld;
        patchUtils({
            updateVC: async (_ref, doc) => { savedOld = doc; return doc; },
            saveDocumentState: async () => {},
        });
        const db = makeDb({ getVcDocument: async () => ({ hash: 'h', draftId: 'OLD-DRAFT' }) });
        const { block } = makeBlock(SendToGuardianBlock, { options: {}, componentsOverrides: { databaseServer: db } });
        await block.updateVCRecord({ hash: 'h', draftId: 'NEW-DRAFT' }, 'auto', block, 'uid');
        assert.equal(savedOld.draftId, undefined);
    });
});

describe('@unit exec SendToGuardianBlock.updateMessage family', () => {
    afterEach(() => restoreStatics());

    function mk(dbOverrides = {}) {
        const db = makeDb(dbOverrides);
        const { block } = makeBlock(SendToGuardianBlock, { options: {}, componentsOverrides: { databaseServer: db } });
        return { block, db };
    }

    it('updateMessage routes DID to updateDIDMessage (no old -> seeds messageIds)', async () => {
        const { block } = mk({ getVcDocument: async () => null });
        const out = await block.updateMessage({ messageId: 'm1', did: 'd' }, DocumentType.DID, block, 'uid');
        assert.deepEqual(out.messageIds, ['m1']);
    });

    it('updateMessage routes VC to updateVCMessage and updates the found record', async () => {
        let updated;
        patchUtils({ updateVC: async (_ref, doc) => { updated = doc; } });
        const { block } = mk({ getVcDocument: async () => ({ hash: 'h', messageIds: ['old'] }) });
        const out = await block.updateMessage({ hash: 'h', messageId: 'm2', topicId: 't', messageHash: 'mh' }, DocumentType.VerifiableCredential, block, 'uid');
        assert.equal(updated.messageId, 'm2');
        assert.deepEqual(updated.messageIds, ['old', 'm2']);
        assert.equal(out.messageId, 'm2');
    });

    it('updateVCMessage seeds messageIds when no old record', async () => {
        const { block } = mk({ getVcDocument: async () => null });
        const out = await block.updateMessage({ hash: 'h', messageId: 'm3' }, DocumentType.VerifiableCredential, block, 'uid');
        assert.deepEqual(out.messageIds, ['m3']);
    });

    it('updateMessage routes VP to updateVPMessage', async () => {
        const { block } = mk({ getVpDocument: async () => ({ hash: 'h', messageIds: ['p0'] }), updateVP: async () => {} });
        const out = await block.updateMessage({ hash: 'h', messageId: 'p1' }, DocumentType.VerifiablePresentation, block, 'uid');
        assert.equal(out.messageId, 'p1');
    });

    it('updateMessage returns undefined for an unknown type', async () => {
        const { block } = mk();
        assert.equal(await block.updateMessage({}, 'mystery', block, 'uid'), undefined);
    });
});

describe('@unit exec SendToGuardianBlock.sendByType', () => {
    afterEach(() => restoreStatics());

    function mk(options) {
        const db = makeDb({ getVcDocument: async () => null, saveVP: async (d) => d });
        const { block } = makeBlock(SendToGuardianBlock, { options, componentsOverrides: { databaseServer: db } });
        return { block, db };
    }

    it('vc-documents routes to updateVCRecord', async () => {
        patchUtils({ saveVC: async (_r, d) => ({ via: 'vc', d }), saveDocumentState: async () => {} });
        const { block } = mk({ dataType: 'vc-documents' });
        const out = await block.sendByType({ hash: 'h' }, block, 'uid');
        assert.equal(out.via, 'vc');
    });

    it('did-documents routes to updateDIDRecord', async () => {
        const db = makeDb({ getVcDocument: async () => null, saveDid: async (d) => ({ via: 'did', d }) });
        const { block } = makeBlock(SendToGuardianBlock, { options: { dataType: 'did-documents' }, componentsOverrides: { databaseServer: db } });
        const out = await block.sendByType({ did: 'd' }, block, 'uid');
        assert.equal(out.via, 'did');
    });

    it('approve routes to updateApprovalRecord', async () => {
        const db = makeDb({ getApprovalDocument: async () => null, saveApproval: async (d) => ({ via: 'approve', d }) });
        const { block } = makeBlock(SendToGuardianBlock, { options: { dataType: 'approve' }, componentsOverrides: { databaseServer: db } });
        const out = await block.sendByType({ id: 'x' }, block, 'uid');
        assert.equal(out.via, 'approve');
    });

    it('throws BlockActionError for an unknown dataType', async () => {
        const { block } = mk({ dataType: 'whoknows' });
        await assert.rejects(() => block.sendByType({}, block, 'uid'), /unknown/);
    });

    it('stamps documentFields from the policy cache', async () => {
        patchUtils({ saveVC: async (_r, d) => d, saveDocumentState: async () => {} });
        const { block } = mk({ dataType: 'vc-documents' });
        const out = await block.sendByType({ hash: 'h' }, block, 'uid');
        assert.ok(Array.isArray(out.documentFields));
    });
});

describe('@unit exec SendToGuardianBlock.sendToDatabase', () => {
    afterEach(() => restoreStatics());

    it('sets edited=false and seeds startMessageId from messageId', async () => {
        let saved;
        patchUtils({ saveVC: async (_r, d) => { saved = d; return d; }, saveDocumentState: async () => {} });
        const db = makeDb({ getVcDocument: async () => null });
        const { block } = makeBlock(SendToGuardianBlock, { options: {}, componentsOverrides: { databaseServer: db } });
        await block.sendToDatabase({ hash: 'h', messageId: 'mm' }, DocumentType.VerifiableCredential, block, 'uid');
        assert.equal(saved.edited, false);
        assert.equal(saved.startMessageId, 'mm');
    });

    it('routes DID type to updateDIDRecord', async () => {
        const db = makeDb({ getVcDocument: async () => null, saveDid: async (d) => ({ did: true, d }) });
        const { block } = makeBlock(SendToGuardianBlock, { options: {}, componentsOverrides: { databaseServer: db } });
        const out = await block.sendToDatabase({ did: 'd' }, DocumentType.DID, block, 'uid');
        assert.equal(out.did, true);
    });

    it('routes VP type to updateVPRecord', async () => {
        const db = makeDb({ getVpDocument: async () => null, saveVP: async (d) => ({ vp: true, d }) });
        const { block } = makeBlock(SendToGuardianBlock, { options: {}, componentsOverrides: { databaseServer: db } });
        const out = await block.sendToDatabase({ hash: 'h' }, DocumentType.VerifiablePresentation, block, 'uid');
        assert.equal(out.vp, true);
    });
});

describe('@unit exec SendToGuardianBlock.updateVersion', () => {
    afterEach(() => restoreStatics());

    it('marks old VC edited and updates when it belongs to the policy', async () => {
        let updated;
        patchUtils({ updateVC: async (_ref, doc) => { updated = doc; } });
        const db = makeDb({ getVcDocument: async () => ({ policyId: 'policy-1' }) });
        const { block } = makeBlock(SendToGuardianBlock, { options: {}, componentsOverrides: { databaseServer: db } });
        await block.updateVersion({ id: 'x' }, 'uid');
        assert.equal(updated.edited, true);
    });

    it('does nothing when old VC belongs to another policy', async () => {
        let called = false;
        patchUtils({ updateVC: async () => { called = true; } });
        const db = makeDb({ getVcDocument: async () => ({ policyId: 'other' }) });
        const { block } = makeBlock(SendToGuardianBlock, { options: {}, componentsOverrides: { databaseServer: db } });
        await block.updateVersion({ id: 'x' }, 'uid');
        assert.equal(called, false);
    });

    it('does nothing when no old VC is found', async () => {
        let called = false;
        patchUtils({ updateVC: async () => { called = true; } });
        const db = makeDb({ getVcDocument: async () => null });
        const { block } = makeBlock(SendToGuardianBlock, { options: {}, componentsOverrides: { databaseServer: db } });
        await block.updateVersion({ id: 'x' }, 'uid');
        assert.equal(called, false);
    });
});

describe('@unit exec SendToGuardianBlock.runAction', () => {
    afterEach(() => restoreStatics());

    function mk(options = {}) {
        const { block } = makeBlock(SendToGuardianBlock, { options });
        const events = captureEvents(block);
        const sent = [];
        block.documentSender = async (doc) => { sent.push(doc); return { ...doc, processed: true }; };
        patchUtils({ getBlockTags: async () => [], setDocumentTags: () => {} });
        return { block, events, sent };
    }

    it('processes a single document and triggers Run/Refresh events', async () => {
        const { block, events } = mk();
        const out = await block.runAction({ user: makeUser(), data: { data: { hash: 'h' } } });
        assert.equal(out.data.processed, true);
        const types = events.map((e) => e[0]);
        assert.ok(types.includes('RunEvent'));
        assert.ok(types.includes('RefreshEvent'));
    });

    it('processes an array of documents', async () => {
        const { block, sent } = mk();
        const out = await block.runAction({ user: makeUser(), data: { data: [{ hash: 'a' }, { hash: 'b' }] } });
        assert.equal(sent.length, 2);
        assert.equal(out.data.length, 2);
        assert.ok(out.data.every((d) => d.processed));
    });

    it('updateVersion is invoked for a single old document', async () => {
        const { block } = mk();
        const updated = [];
        block.updateVersion = async (old) => updated.push(old);
        await block.runAction({ user: makeUser(), data: { data: { hash: 'h' }, old: { id: 'o1' } } });
        assert.equal(updated.length, 1);
    });

    it('updateVersion is invoked for each old document in an array', async () => {
        const { block } = mk();
        const updated = [];
        block.updateVersion = async (old) => updated.push(old);
        await block.runAction({ user: makeUser(), data: { data: { hash: 'h' }, old: [{ id: 'o1' }, { id: 'o2' }] } });
        assert.equal(updated.length, 2);
    });

    it('returns event.data', async () => {
        const { block } = mk();
        const ev = { user: makeUser(), data: { data: { hash: 'h' } } };
        const out = await block.runAction(ev);
        assert.equal(out, ev.data);
    });
});

describe('@unit exec RevokeBlock / RevocationBlock helpers', () => {
    afterEach(() => restoreStatics());

    for (const [name, Block] of [['RevokeBlock', RevokeBlock], ['RevocationBlock', RevocationBlock]]) {
        describe(`${name}.findRelatedMessageIds`, () => {
            const mk = () => makeBlock(Block, { options: {} }).block;

            it('throws when the seed topic message is empty', async () => {
                await assert.rejects(() => mk().findRelatedMessageIds(null, []), /empty/);
            });

            it('returns a single entry with undefined parentIds for an isolated message', async () => {
                const out = await mk().findRelatedMessageIds({ id: 'a' }, [{ id: 'a' }]);
                assert.equal(out.length, 1);
                assert.equal(out[0].id, 'a');
                assert.equal(out[0].parentIds, undefined);
            });

            it('walks relationships and records parentIds', async () => {
                const msgs = [
                    { id: 'a', relationships: [] },
                    { id: 'b', relationships: ['a'] },
                    { id: 'c', relationships: ['b'] },
                ];
                const out = await mk().findRelatedMessageIds(msgs[0], msgs);
                const ids = out.map((x) => x.id).sort();
                assert.deepEqual(ids, ['a', 'b', 'c']);
                const b = out.find((x) => x.id === 'b');
                assert.deepEqual(b.parentIds, ['a']);
            });

            it('merges multiple parents for a shared child', async () => {
                const msgs = [
                    { id: 'a', relationships: [] },
                    { id: 'b', relationships: [] },
                    { id: 'c', relationships: ['a', 'b'] },
                ];
                const seed = { id: 'root' };
                msgs.push({ id: 'root', relationships: [] });
                const all = [
                    { id: 'root', relationships: [] },
                    { id: 'a', relationships: ['root'] },
                    { id: 'b', relationships: ['root'] },
                    { id: 'c', relationships: ['a', 'b'] },
                ];
                const out = await mk().findRelatedMessageIds(all[0], all);
                const c = out.find((x) => x.id === 'c');
                assert.deepEqual(c.parentIds.sort(), ['a', 'b']);
            });
        });

        describe(`${name}.findDocumentByMessageIds`, () => {
            it('queries VC/VP/DID with an $in filter and concatenates results', async () => {
                let vcArgs;
                const db = makeDb({
                    getVcDocuments: async (filters, other) => { vcArgs = [filters, other]; return [{ t: 'vc' }]; },
                    getVpDocuments: async () => [{ t: 'vp' }],
                    getDidDocuments: async () => [{ t: 'did' }],
                });
                const { block } = makeBlock(Block, { options: {}, componentsOverrides: { databaseServer: db } });
                const out = await block.findDocumentByMessageIds(['m1', 'm2']);
                assert.deepEqual(out.map((d) => d.t), ['vc', 'vp', 'did']);
                assert.deepEqual(vcArgs[0].messageId.$in, ['m1', 'm2']);
                assert.deepEqual(vcArgs[1].orderBy, { messageId: 'ASC' });
            });

            it('returns empty array when nothing matches', async () => {
                const db = makeDb({
                    getVcDocuments: async () => [],
                    getVpDocuments: async () => [],
                    getDidDocuments: async () => [],
                });
                const { block } = makeBlock(Block, { options: {}, componentsOverrides: { databaseServer: db } });
                assert.deepEqual(await block.findDocumentByMessageIds(['x']), []);
            });
        });
    }
});

describe('@unit exec RevokeBlock.runAction', () => {
    afterEach(() => restoreStatics());

    function fakeMessage(id, relationships, revoked = false) {
        return {
            id,
            relationships,
            _revoked: revoked,
            _revokeArgs: null,
            isRevoked() { return this._revoked; },
            revoke(comment, did, parentIds) { this._revoked = true; this._revokeArgs = { comment, did, parentIds }; },
        };
    }

    function setup(opts = {}) {
        const messages = opts.messages || [fakeMessage('m1', [])];
        const docs = opts.docs || [{ messageId: 'm1', option: {} }];
        const db = makeDb({
            getTopics: async () => [{ topicId: '0.0.9' }],
            getVcDocuments: async () => docs,
            getVpDocuments: async () => [],
            getDidDocuments: async () => [],
        });
        const { block } = makeBlock(RevokeBlock, { options: opts.options || {}, componentsOverrides: { databaseServer: db } });
        const events = captureEvents(block);
        const sent = [];
        patchMsg({ getMessages: async () => messages });
        patchUtils({
            getDocumentRelayerAccount: async () => null,
            updateVC: async () => {},
            saveDocumentState: async () => {},
        });
        patchActions({ sendMessages: async (o) => { sent.push(o); } });
        return { block, events, sent, db, messages };
    }

    it('revokes the target message and sends update messages', async () => {
        const { block, sent, messages } = setup();
        await block.runAction({
            user: makeUser({ did: 'did:revoker' }),
            data: { data: { messageId: 'm1', owner: 'did:o', option: { comment: ['c'] } } },
        });
        assert.equal(messages[0]._revoked, true);
        assert.equal(messages[0]._revokeArgs.did, 'did:revoker');
        assert.equal(sent.length, 1);
        assert.equal(sent[0].messages.length, 1);
    });

    it('takes the first element when data is an array', async () => {
        const { block, messages } = setup();
        await block.runAction({
            user: makeUser({ did: 'd' }),
            data: { data: [{ messageId: 'm1', owner: 'o', option: { comment: [] } }, { messageId: 'zzz' }] },
        });
        assert.equal(messages[0]._revoked, true);
    });

    it('triggers Run and Release events', async () => {
        const { block, events } = setup();
        await block.runAction({
            user: makeUser({ did: 'd' }),
            data: { data: { messageId: 'm1', owner: 'o', option: { comment: [] } } },
        });
        const types = events.map((e) => e[0]);
        assert.ok(types.includes('RunEvent'));
        assert.ok(types.includes('ReleaseEvent'));
    });

    it('stamps Revoked status onto matched documents', async () => {
        const docs = [{ messageId: 'm1', option: {} }];
        const { block } = setup({ docs });
        await block.runAction({
            user: makeUser({ did: 'd' }),
            data: { data: { messageId: 'm1', owner: 'o', option: { comment: ['note'] } } },
        });
        assert.equal(docs[0].option.status, 'Revoked');
    });

    it('still re-revokes the seed message even if already revoked (seed is always added)', async () => {
        const messages = [fakeMessage('m1', [], true)];
        const { block, sent } = setup({ messages });
        await block.runAction({
            user: makeUser({ did: 'd' }),
            data: { data: { messageId: 'm1', owner: 'o', option: { comment: [] } } },
        });
        assert.equal(sent[0].messages.length, 1);
    });

    it('updatePrevDoc updates a previous document status via uiMetaData', async () => {
        const prev = { option: {} };
        const db = makeDb({
            getTopics: async () => [{ topicId: '0.0.9' }],
            getVcDocuments: async (filters) => (filters.messageId.$in.includes('rel-1') ? [prev] : [{ messageId: 'm1', option: {} }]),
            getVpDocuments: async () => [],
            getDidDocuments: async () => [],
        });
        const { block } = makeBlock(RevokeBlock, {
            options: { uiMetaData: { updatePrevDoc: true, prevDocStatus: 'Archived' } },
            componentsOverrides: { databaseServer: db },
        });
        captureEvents(block);
        patchMsg({ getMessages: async () => [fakeMessage('m1', [])] });
        const updatedPrev = [];
        patchUtils({
            getDocumentRelayerAccount: async () => null,
            updateVC: async (_r, d) => updatedPrev.push(d),
            saveDocumentState: async () => {},
        });
        patchActions({ sendMessages: async () => {} });
        await block.runAction({
            user: makeUser({ did: 'd' }),
            data: { data: { messageId: 'm1', owner: 'o', option: { comment: [] }, relationships: ['rel-1'] } },
        });
        assert.equal(updatedPrev.length, 1);
        assert.equal(prev.option.status, 'Archived');
    });
});

describe('@unit exec RevocationBlock.runAction', () => {
    afterEach(() => restoreStatics());

    function fakeMessage(id, relationships, revoked = false) {
        return {
            id,
            relationships,
            _revoked: revoked,
            isRevoked() { return this._revoked; },
            revoke() { this._revoked = true; },
        };
    }

    function setup(options = {}) {
        const docs = [{ messageId: 'm1', option: {} }];
        const db = makeDb({
            getTopics: async () => [{ topicId: '0.0.9' }],
            getVcDocuments: async () => docs,
            getVpDocuments: async () => [],
            getDidDocuments: async () => [],
        });
        const { block } = makeBlock(RevocationBlock, { options, componentsOverrides: { databaseServer: db } });
        const events = captureEvents(block);
        patchMsg({ getMessages: async () => [fakeMessage('m1', [])] });
        patchUtils({
            getDocumentRelayerAccount: async () => null,
            updateVC: async () => {},
            saveDocumentState: async () => {},
        });
        const sent = [];
        patchActions({ sendMessages: async (o) => sent.push(o) });
        return { block, events, sent, docs };
    }

    it('revokes and triggers Run/Release events', async () => {
        const { block, events } = setup();
        await block.runAction({
            user: makeUser({ did: 'd' }),
            data: { data: { messageId: 'm1', owner: 'o', option: { comment: [] } } },
        });
        const types = events.map((e) => e[0]);
        assert.ok(types.includes('RunEvent'));
        assert.ok(types.includes('ReleaseEvent'));
    });

    it('uses block options.updatePrevDoc (not uiMetaData) for the prev-doc branch', async () => {
        const prev = { option: {} };
        const db = makeDb({
            getTopics: async () => [{ topicId: '0.0.9' }],
            getVcDocuments: async (filters) => (filters.messageId.$in.includes('rel-1') ? [prev] : [{ messageId: 'm1', option: {} }]),
            getVpDocuments: async () => [],
            getDidDocuments: async () => [],
        });
        const { block } = makeBlock(RevocationBlock, {
            options: { updatePrevDoc: true, prevDocStatus: 'Reset' },
            componentsOverrides: { databaseServer: db },
        });
        captureEvents(block);
        patchMsg({ getMessages: async () => [fakeMessage('m1', [])] });
        const updated = [];
        patchUtils({
            getDocumentRelayerAccount: async () => null,
            updateVC: async (_r, d) => updated.push(d),
            saveDocumentState: async () => {},
        });
        patchActions({ sendMessages: async () => {} });
        await block.runAction({
            user: makeUser({ did: 'd' }),
            data: { data: { messageId: 'm1', owner: 'o', option: { comment: [] }, relationships: ['rel-1'] } },
        });
        assert.equal(updated.length, 1);
        assert.equal(prev.option.status, 'Reset');
    });

    it('stamps Revoked status onto matched documents', async () => {
        const { block, docs } = setup();
        await block.runAction({
            user: makeUser({ did: 'd' }),
            data: { data: { messageId: 'm1', owner: 'o', option: { comment: ['n'] } } },
        });
        assert.equal(docs[0].option.status, 'Revoked');
    });
});

describe('@unit exec UploadVcDocumentBlock.getData', () => {
    afterEach(() => restoreStatics());

    function mk(options = {}, extra = {}) {
        return makeBlock(UploadVcDocumentBlock, { options, ...extra }).block;
    }

    it('returns id/blockType/actionType envelope', async () => {
        const d = await mk({}, { uuid: 'up-1' }).getData(makeUser());
        assert.equal(d.id, 'up-1');
        assert.equal(d.blockType, 'uploadVcDocumentBlock');
        assert.equal(d.actionType, LocationType.REMOTE);
    });

    it('defaults uiMetaData to {}', async () => {
        const d = await mk().getData(makeUser());
        assert.deepEqual(d.uiMetaData, {});
    });

    it('passes through uiMetaData', async () => {
        const d = await mk({ uiMetaData: { type: 'page' } }).getData(makeUser());
        assert.deepEqual(d.uiMetaData, { type: 'page' });
    });

    it('readonly true for a remote user', async () => {
        assert.equal((await mk().getData(makeUser({ location: LocationType.REMOTE }))).readonly, true);
    });

    it('readonly false for a local user', async () => {
        assert.equal((await mk().getData(makeUser({ location: LocationType.LOCAL }))).readonly, false);
    });
});

describe('@unit exec UploadVcDocumentBlock.setData', () => {
    afterEach(() => restoreStatics());

    function mk(options = {}) {
        const { block } = makeBlock(UploadVcDocumentBlock, { options });
        block.tenantContext = { tenantId: 'tenant-1' };
        const events = captureEvents(block);
        return { block, events };
    }

    it('throws when user has no did', async () => {
        const { block } = mk();
        await assert.rejects(
            () => block.setData(makeUser({ did: null }), { documents: [] }, null, null),
            /did/
        );
    });

    it('verified documents land in retArray, invalid ones in badArray', async () => {
        const { block } = mk({ entityType: 'E', schema: '#S' });
        patchUtils({
            getBlockTags: async () => [],
            setDocumentTags: () => {},
            createVC: (_ref, user, vc) => ({ owner: user.did, document: vc }),
            getErrorMessage: (e) => String(e),
        });
        const goodDoc = { ok: true };
        const badDoc = { ok: false };
        const ret = await runWithStubbedVerification(block, [goodDoc, badDoc], (doc) => doc.ok);
        assert.equal(ret.verified.length, 1);
        assert.equal(ret.invalid.length, 1);
        assert.equal(ret.invalid[0], badDoc);
    });

    it('marks verified docs with VERIFIED signature, schema and entityType', async () => {
        const { block } = mk({ entityType: 'EType', schema: '#Sch' });
        patchUtils({
            getBlockTags: async () => [],
            setDocumentTags: () => {},
            createVC: (_ref, user, vc) => ({ owner: user.did, document: vc }),
            getErrorMessage: (e) => String(e),
        });
        const ret = await runWithStubbedVerification(block, [{ ok: true }], () => true);
        assert.equal(ret.verified[0].signature, DocumentSignature.VERIFIED);
        assert.equal(ret.verified[0].schema, '#Sch');
        assert.equal(ret.verified[0].type, 'EType');
    });

    it('triggers Run/Refresh/Release events', async () => {
        const { block, events } = mk();
        patchUtils({
            getBlockTags: async () => [],
            setDocumentTags: () => {},
            createVC: (_ref, user, vc) => ({ owner: user.did, document: vc }),
            getErrorMessage: (e) => String(e),
        });
        await runWithStubbedVerification(block, [{ ok: true }], () => true);
        const types = events.map((e) => e[0]);
        assert.ok(types.includes('RunEvent'));
        assert.ok(types.includes('RefreshEvent'));
        assert.ok(types.includes('ReleaseEvent'));
    });

    it('all-invalid input yields empty verified list', async () => {
        const { block } = mk();
        patchUtils({
            getBlockTags: async () => [],
            setDocumentTags: () => {},
            getErrorMessage: (e) => String(e),
        });
        const ret = await runWithStubbedVerification(block, [{ ok: false }, { ok: false }], () => false);
        assert.equal(ret.verified.length, 0);
        assert.equal(ret.invalid.length, 2);
    });
});

async function runWithStubbedVerification(block, documents, verifyFn) {
    const origFromJsonTree = VcDocumentRef.fromJsonTree;
    VcDocumentRef.fromJsonTree = (d) => d;
    const origProto = VcHelper.prototype;
    const origVerifySchema = origProto.verifySchema;
    const origVerifyVC = origProto.verifyVC;
    origProto.verifySchema = async function (doc) { return { ok: verifyFn(doc) }; };
    origProto.verifyVC = async function (doc) { return verifyFn(doc); };
    try {
        return await block.setData(makeUser(), { documents }, null, null);
    } finally {
        VcDocumentRef.fromJsonTree = origFromJsonTree;
        origProto.verifySchema = origVerifySchema;
        origProto.verifyVC = origVerifyVC;
    }
}
