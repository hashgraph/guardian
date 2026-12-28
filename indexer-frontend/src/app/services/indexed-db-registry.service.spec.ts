import { IndexedDbRegistryService } from './indexed-db-registry.service';

describe('IndexedDbRegistryService', () => {
    const database = 'registry-test';
    const store = 'files';

    let service: IndexedDbRegistryService;

    beforeEach(async () => {
        service = new IndexedDbRegistryService();
        await service.registerStores(database, [{ name: store, options: { keyPath: 'id' } }]);
    });

    afterEach(async () => {
        (await service.getDB(database)).close();
        await new Promise((resolve) => {
            indexedDB.deleteDatabase(database).onsuccess = resolve;
        });
    });

    it('keeps the connection of one reader open while others ask for it', async () => {
        await service.put(database, store, { id: '1', text: 'first' });
        const connection = await service.getDB(database);

        await Promise.all([service.getDB(database), service.getDB(database)]);

        expect(await connection.get(store, '1')).toEqual({ id: '1', text: 'first' });
    });

    it('serves many readers and writers at the same time', async () => {
        const ids = Array.from({ length: 50 }, (_, index) => String(index));

        const found = await Promise.all(ids.map(async (id) => {
            await service.put(database, store, { id });
            return service.get(database, store, id);
        }));

        expect(found).toEqual(ids.map((id) => ({ id })));
    });

    it('opens a new connection after the browser has closed the old one', async () => {
        const connection = await service.getDB(database);
        connection.close();
        connection.dispatchEvent(new Event('close'));

        await service.put(database, store, { id: '1' });

        expect(await service.get(database, store, '1')).toEqual({ id: '1' });
    });

    it('tries again after the database could not be opened', async () => {
        const connection = await service.getDB(database);
        connection.close();
        connection.dispatchEvent(new Event('close'));
        const openDatabase = indexedDB.open.bind(indexedDB);
        const open = vi.spyOn(indexedDB, 'open').mockImplementationOnce((name) => {
            const request = openDatabase(name, 2);
            request.addEventListener('upgradeneeded', () => request.transaction!.abort());
            return request;
        });

        await expect(service.getDB(database)).rejects.toThrow();
        await service.put(database, store, { id: '1' });

        expect(open).toHaveBeenCalledTimes(2);
        expect(await service.get(database, store, '1')).toEqual({ id: '1' });
    });
});
