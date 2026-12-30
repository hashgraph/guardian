/** In-memory stand-in for the storage and the transport of Guardian. Everything above them is the code of Guardian. */
import { load } from './load.mjs';
const { DataBaseHelper } = await load('common/dist/helpers/db-helper.js');
const { Workers } = await load('common/dist/helpers/workers.js');
const { ObjectId } = await load('node_modules/bson/lib/bson.cjs');

export const store = new Map(); export const tasks = [];
const rows = (cls) => { if (!store.has(cls.name)) { store.set(cls.name, []); } return store.get(cls.name); };
const copy = (v) => (v === null || typeof v !== 'object' ? v : v instanceof Date ? new Date(v) : v instanceof ObjectId || v?._bsontype ? v : Buffer.isBuffer(v) ? v : Array.isArray(v) ? v.map(copy) : Object.fromEntries(Object.entries(v).filter(([, x]) => typeof x !== 'function').map(([k, x]) => [k, copy(x)])));
const str = (v) => (v && v._bsontype ? v.toString() : v);
const same = (a, b) => { a = str(a); b = str(b); return (a ?? null) === (b ?? null) || (a && b && typeof a === 'object' && JSON.stringify(a) === JSON.stringify(b)); };
function values(o, path) { let list = [o]; for (const k of path.split('.')) { list = list.flatMap((x) => (Array.isArray(x) && !/^\d+$/.test(k) ? x.map((y) => y?.[k]) : [x?.[k]])); } return list.flatMap((x) => (Array.isArray(x) ? [x, ...x] : [x])); }
function test(vals, c) {
    if (c && typeof c === 'object' && !(c instanceof Date) && !c._bsontype && !Array.isArray(c) && !(c instanceof RegExp) && Object.keys(c).some((k) => k.startsWith('$'))) {
        return Object.entries(c).every(([op, x]) => { switch (op) {
            case '$eq': return vals.some((v) => same(v, x)); case '$ne': return !vals.some((v) => same(v, x));
            case '$in': return vals.some((v) => x.some((y) => same(v, y))); case '$nin': return !vals.some((v) => x.some((y) => same(v, y)));
            case '$exists': return vals.some((v) => v !== undefined) === !!x; case '$not': return !test(vals, x);
            case '$gt': return vals.some((v) => v > x); case '$gte': return vals.some((v) => v >= x); case '$lt': return vals.some((v) => v < x); case '$lte': return vals.some((v) => v <= x);
            case '$regex': return vals.some((v) => new RegExp(x, c.$options || '').test(String(v ?? ''))); case '$options': return true;
            case '$elemMatch': return vals.some((v) => v && typeof v === 'object' && !Array.isArray(v) && matches(v, x));
            default: throw new Error(`memory: operator ${op}`); } });
    }
    if (c instanceof RegExp) { return vals.some((v) => c.test(String(v))); }
    return vals.some((v) => same(v, c));
}
export function matches(o, f) { return Object.entries(f || {}).every(([k, c]) => (k === '$and' ? c.every((x) => matches(o, x)) : k === '$or' ? c.some((x) => matches(o, x)) : k === '$nor' ? !c.some((x) => matches(o, x)) : k === '$expr' ? expr(o, c) : test(k === 'id' || k === '_id' ? [o._id] : values(o, k), c))); }
function expr(o, c) { throw new Error(`memory: $expr ${JSON.stringify(c)}`); }
const query = (f) => (typeof f === 'string' || f instanceof ObjectId || f?._bsontype ? { _id: f } : f || {});
const order = (list, by) => { const [[k, d]] = Object.entries(Array.isArray(by) ? by[0] : by); const sign = d === -1 || /desc/i.test(String(d)) ? -1 : 1; return [...list].sort((a, b) => { const x = str(values(a, k)[0]); const y = str(values(b, k)[0]); return x > y ? sign : x < y ? -sign : 0; }); };
const out = (cls, row) => { const o = Object.create(cls.prototype); Object.assign(o, copy(row)); o.id = String(row._id); return o; };
const P = DataBaseHelper.prototype; let clock = Date.now();
Object.assign(P, {
    async find(f, o = {}) { let r = rows(this.entityClass).filter((x) => matches(x, query(f))); if (o?.orderBy) { r = order(r, o.orderBy); } if (o?.offset) { r = r.slice(o.offset); } if (o?.limit) { r = r.slice(0, o.limit); } return r.map((x) => out(this.entityClass, x)); },
    async findAll(o) { return this.find({}, o); },
    async findOne(f, o = {}) { if (!f) { return null; } return (await this.find(f, { ...o, limit: 1 }))[0] ?? null; },
    async count(f) { return (await this.find(f)).length; },
    async findAndCount(f, o) { return [await this.find(f, o), await this.count(f)]; },
    create(e) { if (Array.isArray(e)) { return e.map((x) => this.create(x)); } const o = Object.create(this.entityClass.prototype); Object.assign(o, copy(e)); o._id ||= new ObjectId(); o.id = String(o._id); return o; },
    async save(e, f) {
        if (Array.isArray(e)) { return Promise.all(e.map((x) => this.save(x))); }
        const all = rows(this.entityClass); const at = e.id || e._id || f ? all.findIndex((x) => matches(x, query(f || e.id || e._id))) : -1; const now = new Date(clock++);
        const { id, ...rest } = copy({ ...e });
        if (at >= 0) { all[at] = { ...all[at], ...rest, _id: all[at]._id, updateDate: now }; return out(this.entityClass, all[at]); }
        const row = { ...rest, _id: rest._id ?? (id ? new ObjectId(id) : new ObjectId()), createDate: now, updateDate: now }; all.push(row); return out(this.entityClass, row);
    },
    async saveMany(e, f) { return Promise.all(e.map((x) => this.save(x, f))); }, async insertMany(e) { await this.save(e); }, async insert(e) { return this.save(e); }, async insertOrUpdate(e) { return this.save(e); },
    async update(e, f) { if (Array.isArray(e)) { return Promise.all(e.map((x) => this.update(x))); } if (!e.id && !e._id && !f) { return undefined; } const all = rows(this.entityClass); const { id, _id, ...rest } = copy({ ...e }); const done = []; all.forEach((x, n) => { if (matches(x, query(f || e.id || e._id))) { all[n] = { ...x, ...rest, updateDate: new Date(clock++) }; done.push(out(this.entityClass, all[n])); } }); return done.length === 1 ? done[0] : done; },
    async updateMany(e) { return this.update(e); },
    async updateManyRaw(f, u) { let n = 0; rows(this.entityClass).forEach((x) => { if (matches(x, f)) { n++; Object.assign(x, copy(u.$set || {})); } }); return n; },
    async delete(f) { const all = rows(this.entityClass); const keep = all.filter((x) => !matches(x, query(f))); const n = all.length - keep.length; store.set(this.entityClass.name, keep); return n; },
    async remove(e) { for (const x of [].concat(e)) { await this.delete(x.id || x._id); } },
    async aggregate(p) { return pipeline(rows(this.entityClass).map(copy), p); }, async aggregateDryRan(p, id, cls) { return pipeline(rows(this.entityClass).filter((x) => x.dryRunId === id && x.dryRunClass === cls).map(copy), p); },
});
function value(o, e) { if (typeof e === 'string' && e.startsWith('$')) { return values(o, e.slice(1))[0]; } if (e && typeof e === 'object') { const [[op, x]] = Object.entries(e); if (op === '$toString') { return String(str(value(o, x))); } if (op === '$toObjectId') { return value(o, x); } if (op === '$ifNull') { return value(o, x[0]) ?? value(o, x[1]); } throw new Error(`memory: expression ${op}`); } return e; }
function pipeline(list, stages) {
    for (const s of stages) { const [[op, x]] = Object.entries(s);
        if (op === '$match') { list = list.filter((o) => matches(o, x)); } else if (op === '$sort') { list = order(list, x); } else if (op === '$skip') { list = list.slice(x); } else if (op === '$limit') { list = list.slice(0, x); }
        else if (op === '$set' || op === '$addFields') { list.forEach((o) => { for (const [k, e] of Object.entries(x)) { o[k] = value(o, e); } }); } else if (op === '$count') { list = [{ [x]: list.length }]; } else if (op === '$unset') { list.forEach((o) => [].concat(x).forEach((k) => delete o[k])); }
        else if (op === '$project') { /* fields are left in */ } else if (op === '$lookup') { list.forEach((o) => { o[x.as] = []; }); } else { throw new Error(`memory: stage ${op} ${JSON.stringify(x).slice(0, 300)}`); } }
    list.forEach((o) => { o.id ??= String(o._id); }); return list;
}
DataBaseHelper._orm = { em: {} }; DataBaseHelper.orm ??= DataBaseHelper._orm;
const files = new Map();
DataBaseHelper.saveFile = async (name, buffer) => { const id = new ObjectId(); files.set(String(id), buffer); return id; };
DataBaseHelper.loadFile = async (id) => files.get(String(id));
let serial = 1; const run = async (task) => {
    tasks.push(task.type); const t = `17980${String(serial++).padStart(5, '0')}.000000001`;
    if (/ipfs|add-file|get-file/i.test(task.type)) { return { cid: `cid-${serial}`, url: `ipfs://cid-${serial}` }; }
    if (/hedera|send|topic/i.test(task.type)) { return t; }
    throw new Error(`memory: worker task ${task.type}`);
};
for (const k of ['addRetryableTask', 'addNonRetryableTask', 'addRetryableTaskDirect', 'addTask']) { if (k in Workers.prototype) { Workers.prototype[k] = run; } }

// Transport: messages to the other services (notifications, external events) are counted and dropped.
const { ExternalEventChannel } = await load('common/dist/mq/external-channel.js'); const { NatsService } = await load('common/dist/mq/nats-service.js');
export const sent = []; ExternalEventChannel.prototype.publishMessage = () => {};
for (const k of ['sendMessage', 'publish', 'sendRawMessage', 'sendMessageWithTimeout']) { if (NatsService.prototype[k]) { NatsService.prototype[k] = async (subject) => { sent.push(subject); return null; }; } }
