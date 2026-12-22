import {assert, expect} from 'chai';
import esmock from 'esmock';
import sinon from 'sinon';

//mocks
import {DataBaseHelper, ormMock} from '../database-helper/mocks-database-helper.mjs';

//entities
import {TestEntity} from '../database-helper/test-entities.mjs';
import {Schema} from '../../../dist/entity/index.js'

const {DatabaseServer} = await esmock('../../../dist/database-modules/database-server.js', {
	'../../../dist/helpers/db-helper.js': {DataBaseHelper},
});

describe('DatabaseServer', function () {
	let dbServer;
	let db;
	
	before(() => {
		DatabaseServer.connectBD(ormMock);
		DatabaseServer.connectGridFS()
		
		dbServer = new DatabaseServer();
		
		db = DataBaseHelper.orm.em.getDriver().getConnection().getDb();
		
		Object.keys(db).forEach(key => delete db[key]);
	});
	
	describe('DatabaseServer GridFS Methods', () => {
		it('should save and load a file correctly', async () => {
			const buffer = Buffer.from('test file content');
			const fileId = await DatabaseServer.saveFile('test-file', buffer);
			
			const loadedBuffer = await DatabaseServer.loadFile(fileId);
			assert.deepEqual(loadedBuffer, buffer);
		});
	});
	
	describe('create Method', function () {
		it('should create and return the correct entity', function () {
			const entityData = {name: 'Test Entity'};
			
			const result = dbServer.create(TestEntity, entityData);
			
			assert.isNotNull(result);
			assert.equal(result.name, 'Test Entity');
			assert.equal(db[TestEntity.name].length, 1);
			assert.equal(db[TestEntity.name][0].name, 'Test Entity');
		});
	});
	
	describe('save Method', function () {
		it('should save and return the correct entity', async function () {
			const entityData = {name: 'Test Entity 2'};
			
			const savedEntity = await dbServer.save(TestEntity, entityData);
			
			assert.isNotNull(savedEntity);
			assert.equal(savedEntity.name, 'Test Entity 2');
		});
		
	});
	
	describe('findOne Method', function () {
		it('should return the correct entity based on filters', async function () {
			const entityData = {name: 'Test Entity 3'};
			await dbServer.create(TestEntity, entityData);
			
			const foundEntity = await dbServer.findOne(TestEntity, {name: 'Test Entity 3'});
			
			assert.isNotNull(foundEntity);
			assert.equal(foundEntity.name, 'Test Entity 3');
		});
	});
	
	describe('remove Method', function () {
		it('should remove the correct entity', async function () {
			const entityData = {name: 'Test Entity 4'};
			const createdEntity = dbServer.create(TestEntity, entityData);
			
			await dbServer.remove(TestEntity, createdEntity);
			
			const foundEntity = await dbServer.findOne(TestEntity, {name: 'Test Entity 4'});
			assert.isUndefined(foundEntity);
		});
	});
	
	describe('update Method', function () {
		it('should remove the correct entity', async function () {
			const entityData = {name: 'Test Entity 4'};
			const createdEntity = await dbServer.create(TestEntity, entityData);
			
			createdEntity.name = "Updated Entity 4"
			
			const updatedEntity = await dbServer.update(TestEntity, null, createdEntity);
			
			assert.isNotNull(updatedEntity);
			assert.equal(updatedEntity.name, 'Updated Entity 4');
		});
	});
	
	describe('Aggregate Method', function () {
		it('should aggregate data correctly', async function () {
			const pipeline = [{$match: {name: 'Test Entity'}}];
			const results = await dbServer.aggregate(TestEntity, pipeline);
			
			assert.isArray(results);
			assert.lengthOf(results, 1);
			assert.equal(results[0].name, 'Test Entity');
		})
	});
	
	describe('Find and Count Methods', function () {
		it('should find and count entities correctly', async function () {
			try {
				const [entities, count] = await dbServer.findAndCount(TestEntity, {name: 'Test Entity'});
				
				assert.isArray(entities);
				assert.lengthOf(entities, 1);
				assert.isNumber(count);
				assert.equal(count, 1);
			} catch (e) {
				console.log(e)
			}
		});
		
		it('should count entities correctly based on filters', async function () {
			const count = await dbServer.count(TestEntity, {name: 'Test Entity'});
			
			assert.isNumber(count);
			assert.equal(count, 1);
		});
		
		it('should count all entities if no filters are provided', async function () {
			const count = await dbServer.count(TestEntity);
			
			assert.isNumber(count);
			assert.equal(count, 4);
		});
		
		it('should return null if entity not found in findOne', async function () {
			const result = await dbServer.findOne(TestEntity, {name: 'Non-existent Entity'});
			
			assert.isUndefined(result);
		});
		
		it('should return empty array and count 0 if no entities found in findAndCount', async function () {
			const [entities, count] = await dbServer.findAndCount(TestEntity, {name: 'Non-existent Entity'});
			
			assert.isArray(entities);
			assert.lengthOf(entities, 0);
			assert.equal(count, 0);
		});
	});
	
	describe('FindAll Method', function () {
		it('should find all entities correctly', async function () {
			
			const entities = await dbServer.findAll(TestEntity);
			
			assert.isArray(entities);
			assert.lengthOf(entities, 4);
			assert.equal(entities[0].name, 'Test Entity');
			assert.equal(entities[1].name, 'Test Entity 2');
			assert.equal(entities[2].name, 'Test Entity 3');
			assert.equal(entities[3].name, 'Updated Entity 4');
		});
	});
	
	describe('CreateMuchData Method', function () {
		it('should create a lot of data correctly', async function () {
			const existingEntities = await dbServer.findAll(TestEntity);
			await dbServer.remove(TestEntity, existingEntities);
			
			
			const initialCount = await dbServer.count(TestEntity);
			assert.equal(initialCount, 0);
			
			await dbServer.createMuchData(TestEntity, {name: 'Batch Entity'}, 10);
			
			const entities = await dbServer.find(TestEntity, {name: 'Batch Entity'});
			assert.isArray(entities);
			assert.lengthOf(entities, 10);
			
			const finalCount = await dbServer.count(TestEntity);
			assert.equal(finalCount, initialCount + 10);
		});
	});
	
	describe('saveMany Method', function () {
		it('should save multiple entities correctly', async function () {
			const existingEntities = await dbServer.findAll(TestEntity);
			await dbServer.remove(TestEntity, existingEntities);
			
			const entitiesData = [
				{name: 'Entity 1'},
				{name: 'Entity 2'}
			];
			
			const savedEntities = await dbServer.saveMany(TestEntity, entitiesData);
			
			assert.isArray(savedEntities);
			assert.lengthOf(savedEntities, 2);
			assert.equal(savedEntities[0].name, 'Entity 1');
			assert.equal(savedEntities[1].name, 'Entity 2');
			
			const allEntities = await dbServer.findAll(TestEntity);
			assert.lengthOf(allEntities, 2);
		});
	});
	
	describe('updateMany Method', function () {
		it('should update multiple entities correctly', async function () {
			const savedEntities = await dbServer.findAll(TestEntity);
			
			const entitiesToUpdate = savedEntities.map(entity => ({
				name: `Updated ${entity.name}`,
				id: entity.id
			}));
			
			const updatedEntities = await dbServer.updateMany(TestEntity, entitiesToUpdate);
			
			assert.isArray(updatedEntities);
			assert.lengthOf(updatedEntities, 2);
			assert.equal(updatedEntities[0].name, 'Updated Entity 1');
			assert.equal(updatedEntities[1].name, 'Updated Entity 2');
			
			const allEntities = await dbServer.findAll(TestEntity);
			assert.lengthOf(allEntities, 2);
			assert.equal(allEntities[0].name, 'Updated Entity 1');
			assert.equal(allEntities[1].name, 'Updated Entity 2');
		});
	});
	
	describe('saveSchemas Method', function () {
		it('should save schemas correctly with saveSchemas', async () => {
			const schemasToSave = [{name: 'schema1'}, {name: 'schema2'}];
			
			const savedSchemas = await DatabaseServer.saveSchemas(schemasToSave);
			
			assert.isArray(savedSchemas);
			assert.lengthOf(savedSchemas, 2);
			assert.equal(savedSchemas[0].name, 'schema1');
			assert.equal(savedSchemas[1].name, 'schema2');
			
			const savedInDb = db[Schema.name];
			
			assert.equal(savedInDb.length, 2);
			assert.equal(savedInDb[0].name, 'schema1');
			assert.equal(savedInDb[1].name, 'schema2');
		})
	})
	
	describe('updateSchemas Method', function () {
		it('should update schemas by changing their names', async () => {
			const existingSchemas = await db[Schema.name];
			
			assert.isArray(existingSchemas);
			assert.lengthOf(existingSchemas, 2);
			assert.equal(existingSchemas[0].name, 'schema1');
			assert.equal(existingSchemas[1].name, 'schema2');
			
			existingSchemas[0].name = 'updatedSchema1';
			existingSchemas[1].name = 'updatedSchema2';
			
			await DatabaseServer.updateSchemas(existingSchemas);
			
			const updatedSchemas = db[Schema.name];
			
			assert.isArray(updatedSchemas);
			assert.lengthOf(updatedSchemas, 2);
			assert.equal(updatedSchemas[0].name, 'updatedSchema1');
			assert.equal(updatedSchemas[1].name, 'updatedSchema2');
		});
	});

	describe('updatePolicyConfig Method', function () {
		afterEach(() => {
			sinon.restore();
		});

		it('stores the policy tag edited in Policy Details', async function () {
			const stored = {id: 'p1', name: 'Verra project registration', policyTag: 'Old_tag', config: {}};
			sinon.stub(DataBaseHelper.prototype, 'findOne').resolves(stored);
			const save = sinon.stub(DataBaseHelper.prototype, 'save').resolvesArg(0);

			const result = await DatabaseServer.updatePolicyConfig('p1', {
				name: 'Verra project registration',
				policyTag: 'New_tag',
				config: {}
			});

			assert.equal(result.policyTag, 'New_tag');
			assert.equal(save.firstCall.args[0].policyTag, 'New_tag');
		});
	});

	describe('Active virtual user pointer (dry-run)', function () {
		let findOneStub;
		let saveStub;
		let findStub;

		beforeEach(() => {
			findOneStub = sinon.stub(DataBaseHelper.prototype, 'findOne');
			saveStub = sinon.stub(DataBaseHelper.prototype, 'save').resolvesArg(0);
			findStub = sinon.stub(DataBaseHelper.prototype, 'find');
		});

		afterEach(() => {
			sinon.restore();
		});

		describe('getVirtualUser', function () {
			it('reads the legacy shared active-flag pointer when no userId is given', async function () {
				findOneStub.resolves({did: 'did:shared', active: true});

				const result = await DatabaseServer.getVirtualUser('policy-1');

				assert.equal(result.did, 'did:shared');
				assert.equal(findOneStub.callCount, 1);
				assert.deepEqual(findOneStub.firstCall.args[0], {
					dryRunId: 'policy-1',
					dryRunClass: 'VirtualUsers',
					active: true,
				});
			});

			it('resolves the per-user pointer and then the matching persona when userId is given', async function () {
				findOneStub.onCall(0).resolves({did: 'did:persona-a'});
				findOneStub.onCall(1).resolves({did: 'did:persona-a', username: 'persona-a'});

				const result = await DatabaseServer.getVirtualUser('policy-1', 'real-user-a');

				assert.equal(result.username, 'persona-a');
				assert.equal(findOneStub.callCount, 2);
				assert.deepEqual(findOneStub.firstCall.args[0], {
					dryRunId: 'policy-1',
					dryRunClass: 'ActiveVirtualUser',
					userId: 'real-user-a',
				});
				assert.deepEqual(findOneStub.secondCall.args[0], {
					dryRunId: 'policy-1',
					dryRunClass: 'VirtualUsers',
					did: 'did:persona-a',
				});
			});

			it('returns null without a second lookup when the real user has no pointer yet', async function () {
				findOneStub.onCall(0).resolves(null);

				const result = await DatabaseServer.getVirtualUser('policy-1', 'real-user-b');

				assert.isNull(result);
				assert.equal(findOneStub.callCount, 1);
			});

			it('returns null when the pointer exists but has no did', async function () {
				findOneStub.onCall(0).resolves({userId: 'real-user-b'});

				const result = await DatabaseServer.getVirtualUser('policy-1', 'real-user-b');

				assert.isNull(result);
				assert.equal(findOneStub.callCount, 1);
			});

			it('keeps two real users on independently selected personas for the same policy', async function () {
				findOneStub.withArgs(sinon.match({dryRunClass: 'ActiveVirtualUser', userId: 'user-a'})).resolves({did: 'did:a'});
				findOneStub.withArgs(sinon.match({dryRunClass: 'ActiveVirtualUser', userId: 'user-b'})).resolves({did: 'did:b'});
				findOneStub.withArgs(sinon.match({dryRunClass: 'VirtualUsers', did: 'did:a'})).resolves({did: 'did:a', username: 'persona-a'});
				findOneStub.withArgs(sinon.match({dryRunClass: 'VirtualUsers', did: 'did:b'})).resolves({did: 'did:b', username: 'persona-b'});

				const userA = await DatabaseServer.getVirtualUser('policy-1', 'user-a');
				const userB = await DatabaseServer.getVirtualUser('policy-1', 'user-b');

				assert.equal(userA.username, 'persona-a');
				assert.equal(userB.username, 'persona-b');
			});
		});

		describe('setVirtualUser', function () {
			it('updates the existing per-user pointer in place instead of touching the shared active flag', async function () {
				const pointer = {id: 'ptr-1', did: 'did:old', userId: 'user-a'};
				findOneStub.resolves(pointer);

				await DatabaseServer.setVirtualUser('policy-1', 'did:new', 'user-a');

				assert.equal(pointer.did, 'did:new');
				assert.equal(saveStub.callCount, 1);
				assert.strictEqual(saveStub.firstCall.args[0], pointer);
				assert.equal(findStub.called, false);
			});

			it('creates a new per-user pointer when none exists yet', async function () {
				findOneStub.resolves(null);

				await DatabaseServer.setVirtualUser('policy-1', 'did:new', 'user-a');

				assert.equal(saveStub.callCount, 1);
				const saved = saveStub.firstCall.args[0];
				assert.equal(saved.did, 'did:new');
				assert.equal(saved.userId, 'user-a');
				assert.equal(saved.dryRunClass, 'ActiveVirtualUser');
				assert.equal(saved.dryRunId, 'policy-1');
			});

			it('falls back to the legacy shared active-flag behavior when userId is omitted', async function () {
				const users = [
					{did: 'did:x', active: false},
					{did: 'did:y', active: true},
				];
				findStub.resolves(users);

				await DatabaseServer.setVirtualUser('policy-1', 'did:x');

				assert.deepEqual(findStub.firstCall.args[0], {
					dryRunId: 'policy-1',
					dryRunClass: 'VirtualUsers',
				});
				assert.equal(users[0].active, true);
				assert.equal(users[1].active, false);
				assert.equal(saveStub.callCount, 2);
				assert.equal(findOneStub.called, false);
			});

			it('does not let one real user switching personas affect another real user', async function () {
				const pointerA = {id: 'ptr-a', did: 'did:a-old', userId: 'user-a'};
				const pointerB = {id: 'ptr-b', did: 'did:b', userId: 'user-b'};
				findOneStub.withArgs(sinon.match({userId: 'user-a'})).resolves(pointerA);
				findOneStub.withArgs(sinon.match({userId: 'user-b'})).resolves(pointerB);

				await DatabaseServer.setVirtualUser('policy-1', 'did:a-new', 'user-a');

				assert.equal(pointerA.did, 'did:a-new');
				assert.equal(pointerB.did, 'did:b');
			});
		});

		describe('getVirtualUsers', function () {
			it('recomputes active per real user instead of trusting the stored shared flag when userId is given', async function () {
				const users = [
					{did: 'did:a', active: true},
					{did: 'did:b', active: false},
				];
				findStub.resolves(users);
				findOneStub.withArgs(sinon.match({dryRunClass: 'ActiveVirtualUser', userId: 'user-b'})).resolves({did: 'did:b'});

				const result = await DatabaseServer.getVirtualUsers('policy-1', undefined, false, false, 'user-b');

				assert.equal(result[0].active, false);
				assert.equal(result[1].active, true);
			});

			it('marks every persona inactive for a real user with no pointer yet', async function () {
				const users = [
					{did: 'did:a', active: true},
					{did: 'did:b', active: false},
				];
				findStub.resolves(users);
				findOneStub.withArgs(sinon.match({dryRunClass: 'ActiveVirtualUser', userId: 'user-c'})).resolves(null);

				const result = await DatabaseServer.getVirtualUsers('policy-1', undefined, false, false, 'user-c');

				assert.equal(result[0].active, false);
				assert.equal(result[1].active, false);
			});

			it('keeps two real users seeing independently highlighted personas for the same policy', async function () {
				const usersForA = [{did: 'did:a', active: false}, {did: 'did:b', active: false}];
				const usersForB = [{did: 'did:a', active: false}, {did: 'did:b', active: false}];
				findOneStub.withArgs(sinon.match({dryRunClass: 'ActiveVirtualUser', userId: 'user-a'})).resolves({did: 'did:a'});
				findOneStub.withArgs(sinon.match({dryRunClass: 'ActiveVirtualUser', userId: 'user-b'})).resolves({did: 'did:b'});

				findStub.resolves(usersForA);
				const resultA = await DatabaseServer.getVirtualUsers('policy-1', undefined, false, false, 'user-a');
				assert.equal(resultA.find((u) => u.did === 'did:a').active, true);
				assert.equal(resultA.find((u) => u.did === 'did:b').active, false);

				findStub.resolves(usersForB);
				const resultB = await DatabaseServer.getVirtualUsers('policy-1', undefined, false, false, 'user-b');
				assert.equal(resultB.find((u) => u.did === 'did:a').active, false);
				assert.equal(resultB.find((u) => u.did === 'did:b').active, true);
			});

			it('falls back to the raw stored active flag when userId is omitted (legacy/background callers)', async function () {
				const users = [
					{did: 'did:a', active: false},
					{did: 'did:b', active: true},
				];
				findStub.resolves(users);

				const result = await DatabaseServer.getVirtualUsers('policy-1');

				assert.equal(result[0].active, false);
				assert.equal(result[1].active, true);
				assert.equal(findOneStub.called, false);
			});
		});
	});
	describe('getDocumentStateHistory', function () {
		afterEach(() => sinon.restore());

		it('reads dry-run states through the entity loader so the document is present', async function () {
			const server = new DatabaseServer('dry-1');
			const states = [{ createDate: new Date(1), document: { option: { status: 'Approved' } }, extra: 'x' }];
			const find = sinon.stub(server, 'getDocumentStates').resolves(states);
			const aggregate = sinon.stub(server, 'aggregate');

			const result = await server.getDocumentStateHistory({ documentId: 'd' }, ['option.status']);

			assert.deepEqual(result, [{ createDate: new Date(1), document: { option: { status: 'Approved' } } }]);
			assert.isTrue(find.calledOnceWith({ documentId: 'd' }));
			assert.isFalse(aggregate.called);
		});

		it('projects only the requested top-level keys outside dry run', async function () {
			const server = new DatabaseServer();
			const aggregate = sinon.stub(server, 'aggregate').resolves([]);

			await server.getDocumentStateHistory({ documentId: 'd' }, ['option.status', 'option.comment']);

			const pipeline = aggregate.firstCall.args[1];
			assert.deepEqual(pipeline[1], { $project: { _id: 0, createDate: 1, 'document.option': 1 } });
		});
	});
});
