import assert from 'node:assert/strict';
import { DatabaseServer } from '@guardian/common';
import { QueueEvents } from '@guardian/interfaces';
import { QueueService } from '../dist/queue-service/queue-service.js';

const service = new QueueService();

const captureHandlers = async () => {
    const handlers = new Map();
    const parent = Object.getPrototypeOf(QueueService.prototype);
    const originalInit = parent.init;
    const originalGetMessages = service.getMessages;
    const originalSetInterval = globalThis.setInterval;
    parent.init = async function () {};
    service.getMessages = (subject, callback) => {
        handlers.set(subject, callback);
    };
    globalThis.setInterval = () => 0;
    try {
        await service.init();
    } finally {
        parent.init = originalInit;
        service.getMessages = originalGetMessages;
        globalThis.setInterval = originalSetInterval;
    }
    return handlers;
};

const stubFindAndCount = (rows) => {
    const calls = [];
    const original = DatabaseServer.prototype.findAndCount;
    DatabaseServer.prototype.findAndCount = async function (entityClass, filters, options) {
        calls.push({ filters, options });
        return [rows, rows.length];
    };
    calls.restore = () => {
        DatabaseServer.prototype.findAndCount = original;
    };
    return calls;
};

describe('QueueService task list status filters', () => {
    it('selects finished tasks for COMPLETE', () => {
        assert.deepEqual(service.getTaskStatusFilters('COMPLETE'), { done: true });
    });

    it('selects failed tasks that are not finished for ERROR', () => {
        assert.deepEqual(service.getTaskStatusFilters('ERROR'), {
            done: { $ne: true },
            isError: true
        });
    });

    it('selects sent tasks that are neither finished nor failed for PROCESSING', () => {
        assert.deepEqual(service.getTaskStatusFilters('PROCESSING'), {
            done: { $ne: true },
            isError: { $ne: true },
            sent: true
        });
    });

    it('selects tasks that are not sent, finished or failed for IN QUEUE', () => {
        assert.deepEqual(service.getTaskStatusFilters('IN QUEUE'), {
            done: { $ne: true },
            isError: { $ne: true },
            sent: { $ne: true }
        });
    });

    it('adds no status condition when no status or an unknown status is given', () => {
        assert.deepEqual(service.getTaskStatusFilters(''), {});
        assert.deepEqual(service.getTaskStatusFilters(undefined), {});
        assert.deepEqual(service.getTaskStatusFilters('UNKNOWN'), {});
    });

    it('never requires a status flag to be stored as false, because a new task has none of them', () => {
        for (const status of ['COMPLETE', 'ERROR', 'PROCESSING', 'IN QUEUE']) {
            const filters = service.getTaskStatusFilters(status);
            for (const [key, value] of Object.entries(filters)) {
                assert.notEqual(value, false, `${status} filters ${key} by false`);
            }
        }
    });
});

describe('QueueService task list request', () => {
    let handlers;

    before(async () => {
        handlers = await captureHandlers();
    });

    it('passes the user, the interception check and the PROCESSING conditions to the query', async () => {
        const calls = stubFindAndCount([]);
        try {
            await handlers.get(QueueEvents.GET_TASKS_BY_USER)({
                user: { id: 'user-1' },
                pageIndex: 0,
                pageSize: 10,
                status: 'PROCESSING'
            });
        } finally {
            calls.restore();
        }
        assert.equal(calls.length, 1);
        assert.deepEqual(calls[0].filters, {
            userId: 'user-1',
            interception: { $ne: null },
            done: { $ne: true },
            isError: { $ne: true },
            sent: true
        });
        assert.equal(calls[0].options.limit, 10);
        assert.equal(calls[0].options.offset, 0);
    });

    it('passes the IN QUEUE conditions to the query', async () => {
        const calls = stubFindAndCount([]);
        try {
            await handlers.get(QueueEvents.GET_TASKS_BY_USER)({
                user: { id: 'user-1' },
                pageIndex: 1,
                pageSize: 5,
                status: 'IN QUEUE'
            });
        } finally {
            calls.restore();
        }
        assert.deepEqual(calls[0].filters, {
            userId: 'user-1',
            interception: { $ne: null },
            done: { $ne: true },
            isError: { $ne: true },
            sent: { $ne: true }
        });
        assert.equal(calls[0].options.offset, 5);
    });

    it('keeps only the user and interception conditions for All', async () => {
        const calls = stubFindAndCount([]);
        try {
            await handlers.get(QueueEvents.GET_TASKS_BY_USER)({
                user: { id: 'user-1' },
                pageIndex: 0,
                pageSize: 10,
                status: ''
            });
        } finally {
            calls.restore();
        }
        assert.deepEqual(calls[0].filters, {
            userId: 'user-1',
            interception: { $ne: null }
        });
    });

    it('still strips internal fields from the returned tasks', async () => {
        const row = {
            _id: 'db-id',
            taskId: 'task-1',
            type: 'send-hedera',
            sent: true,
            data: { payload: 'x' },
            dataFileId: 'file-1',
            userId: 'user-1',
            priority: 10,
            attempt: 0,
            attempts: 3,
            dispatchAttempt: 0,
            dataSize: 10
        };
        const calls = stubFindAndCount([row]);
        let response;
        try {
            response = await handlers.get(QueueEvents.GET_TASKS_BY_USER)({
                user: { id: 'user-1' },
                pageIndex: 0,
                pageSize: 10,
                status: 'PROCESSING'
            });
        } finally {
            calls.restore();
        }
        assert.deepEqual(response.body, [[{ taskId: 'task-1', type: 'send-hedera', sent: true }], 1]);
    });
});
