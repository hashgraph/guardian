// A fake of the Verra registry lookup API (GET /projects, /proponents, /vvbs), for the e2e tests of the
// external connections and data sources and for local development. No dependencies, deterministic data.
//
//   node scripts/registry-stub.mjs [port]     # REGISTRY_STUB_PORT, REGISTRY_STUB_KEY, REGISTRY_STUB_HOST override the defaults
//
// The item shapes follow verra-api-requirements.md. Error modes are switched with POST /__admin/mode
// {"mode":"ok"|"429"|"500"}, or for one request with the query flag ?__mode=429. GET /__admin/last-request
// returns the last data request, POST /__admin/reset restores the mode and forgets the last request.
import http from 'node:http';
import { pathToFileURL } from 'node:url';

export const DEFAULT_PORT = 4310;
export const DEFAULT_API_KEY = 'stub-key';
export const DEFAULT_PAGE_SIZE = 50;
export const MAX_PAGE_SIZE = 100;
export const RETRY_AFTER_SECONDS = 2;
export const VM0047_PROJECT_COUNT = 263;

const MODES = ['ok', '429', '500'];
const PROJECT_STATUSES = ['Registered', 'Under validation', 'Under development', 'Inactive', 'Registration requested'];
const VVB_STATUSES = ['Active', 'Suspended'];
const COUNTRIES = [['Kenya', 'Nakuru'], ['Brazil', 'Para'], ['India', 'Gujarat'], ['Indonesia', 'Kalimantan'], ['Peru', 'Madre de Dios'], ['Ghana', 'Ashanti'], ['Vietnam', 'Nghe An']];
const ORG_WORDS = ['Carbon', 'Forest', 'Climate', 'Green', 'Terra', 'Blue', 'Solar', 'Verde', 'Eco', 'Nature'];
const ORG_SUFFIXES = ['Ltd', 'Partners', 'Foundation', 'Group', 'Capital', 'Trust'];
const PROJECT_TOPICS = ['improved cookstoves', 'soil carbon', 'reforestation', 'mangrove restoration', 'agroforestry', 'grassland', 'rice methane', 'wind power'];
const OTHER_METHODOLOGIES = [['VM0033', '2.1'], ['VM0042', '2.0'], ['AMS-III.D', '3.0'], ['ACM0001', '1.0']];
const OTHER_PROJECT_COUNT = 60;
const PROPONENT_COUNT = 120;
const VVB_COUNT = 25;

// mulberry32: a small seeded generator, so every start serves the same data.
function createRandom(seed) {
    let state = seed >>> 0;
    return () => {
        state = (state + 0x6D2B79F5) >>> 0;
        let t = state;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

const pick = (random, list) => list[Math.floor(random() * list.length)];
const orgName = (random, index) => `${pick(random, ORG_WORDS)} ${pick(random, ORG_WORDS)} ${pick(random, ORG_SUFFIXES)} ${index}`;

export function generateData() {
    const random = createRandom(7360);
    const proponents = Array.from({ length: PROPONENT_COUNT }, (_, index) => ({
        hubId: `ORG-${String(index + 1).padStart(4, '0')}`,
        organizationName: orgName(random, index + 1),
        contactName: `Contact ${index + 1}`,
        country: pick(random, COUNTRIES)[0],
    }));
    const vvbs = Array.from({ length: VVB_COUNT }, (_, index) => ({
        hubId: `ORG-${String(PROPONENT_COUNT + index + 1).padStart(4, '0')}`,
        organizationName: `${pick(random, ORG_WORDS)} Verification ${index + 1}`,
        status: index % 5 === 4 ? 'Suspended' : 'Active',
        programs: index % 3 === 0 ? ['VCS', 'CCB'] : ['VCS'],
        sectoralScopes: [String(1 + (index % 15))],
    }));
    const projects = [];
    const addProject = (methodology, version, program) => {
        const [country, region] = pick(random, COUNTRIES);
        const proponent = pick(random, proponents);
        const vvb = pick(random, vvbs);
        projects.push({
            projectId: String(1000 + projects.length),
            projectName: `${pick(random, ORG_WORDS)} ${pick(random, PROJECT_TOPICS)} project ${projects.length + 1}`,
            proponent: [{ hubId: proponent.hubId, name: proponent.organizationName }],
            methodologies: [{ code: methodology, version }],
            status: pick(random, PROJECT_STATUSES),
            program,
            vvb: { hubId: vvb.hubId, name: vvb.organizationName },
            country,
            region,
        });
    };
    for (let index = 0; index < VM0047_PROJECT_COUNT; index++) {
        addProject('VM0047', '1.0', index % 13 === 0 ? 'VCS + CCB' : 'VCS');
    }
    for (let index = 0; index < OTHER_PROJECT_COUNT; index++) {
        const [code, version] = OTHER_METHODOLOGIES[index % OTHER_METHODOLOGIES.length];
        addProject(code, version, index % 7 === 0 ? 'CCB' : index % 5 === 0 ? 'VCS + CCB' : 'VCS');
    }
    return { projects, proponents, vvbs };
}

const lower = (value) => String(value ?? '').toLowerCase();
const includes = (value, needle) => lower(value).includes(lower(needle));

// Joint VCS + CCB projects are listed under VCS (question Q2 of the requirements).
const programMatches = (item, wanted) => lower(item.program) === lower(wanted)
    || (lower(wanted) === 'vcs' && lower(item.program) === 'vcs + ccb');

const FILTERS = {
    projects: {
        id: 'projectId',
        search: (item, term) => includes(item.projectId, term) || includes(item.projectName, term),
        filters: {
            status: (item, value) => lower(item.status) === lower(value),
            program: programMatches,
            methodology: (item, value) => item.methodologies.some((methodology) => lower(methodology.code) === lower(value)),
        },
    },
    proponents: {
        id: 'hubId',
        search: (item, term) => includes(item.hubId, term) || includes(item.organizationName, term),
        filters: {},
    },
    vvbs: {
        id: 'hubId',
        search: (item, term) => includes(item.hubId, term) || includes(item.organizationName, term),
        filters: { status: (item, value) => lower(item.status) === lower(value) },
    },
};

const sendJson = (response, status, body, headers = {}) => {
    const payload = JSON.stringify(body);
    response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Content-Length': Buffer.byteLength(payload), ...headers });
    response.end(payload);
};
const sendError = (response, status, message, headers) => sendJson(response, status, { error: { status, message } }, headers);

function readBody(request) {
    return new Promise((resolve) => {
        const chunks = [];
        request.on('data', (chunk) => chunks.push(chunk));
        request.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    });
}

const parsePositiveInteger = (raw, fallback) => {
    if (raw === null || raw === '') {
        return fallback;
    }
    return /^\d+$/.test(raw) && Number(raw) >= 1 ? Number(raw) : null;
};

function listItems(kind, data, query, response) {
    const page = parsePositiveInteger(query.get('page'), 1);
    const requestedSize = parsePositiveInteger(query.get('pageSize'), DEFAULT_PAGE_SIZE);
    if (page === null || requestedSize === null) {
        return sendError(response, 400, 'page and pageSize must be positive integers');
    }
    const pageSize = Math.min(requestedSize, MAX_PAGE_SIZE);
    const { search, filters } = FILTERS[kind];
    const term = query.get('search');
    let items = data[kind];
    if (term) {
        items = items.filter((item) => search(item, term));
    }
    for (const [name, matches] of Object.entries(filters)) {
        const value = query.get(name);
        if (value) {
            items = items.filter((item) => matches(item, value));
        }
    }
    const start = (page - 1) * pageSize;
    return sendJson(response, 200, { items: items.slice(start, start + pageSize), page, pageSize, total: items.length });
}

// start(port, { apiKey, host }) resolves with { port, url, apiKey, stop }; port 0 picks a free one.
export function start(port = DEFAULT_PORT, { apiKey = DEFAULT_API_KEY, host = '127.0.0.1' } = {}) {
    const data = generateData();
    let mode = 'ok';
    let lastRequest = null;

    const handleAdmin = async (request, response, pathname) => {
        if (request.method === 'GET' && pathname === '/__admin/last-request') {
            return sendJson(response, 200, { lastRequest });
        }
        if (request.method === 'GET' && pathname === '/__admin/mode') {
            return sendJson(response, 200, { mode });
        }
        if (request.method === 'POST' && pathname === '/__admin/mode') {
            let requested;
            try {
                requested = JSON.parse((await readBody(request)) || '{}').mode;
            } catch {
                requested = undefined;
            }
            if (!MODES.includes(requested)) {
                return sendError(response, 400, `mode must be one of ${MODES.join(', ')}`);
            }
            mode = requested;
            return sendJson(response, 200, { mode });
        }
        if (request.method === 'POST' && pathname === '/__admin/reset') {
            mode = 'ok';
            lastRequest = null;
            return sendJson(response, 200, { mode });
        }
        return sendError(response, 404, 'Not found');
    };

    const handleData = (request, response, url) => {
        lastRequest = { method: request.method, path: url.pathname, query: Object.fromEntries(url.searchParams), headers: { ...request.headers } };
        if (request.method !== 'GET') {
            return sendError(response, 405, 'Only GET is supported', { Allow: 'GET' });
        }
        if (request.headers['x-api-key'] !== apiKey) {
            return sendError(response, 401, 'Missing or invalid x-api-key');
        }
        const effectiveMode = url.searchParams.get('__mode') ?? mode;
        if (effectiveMode === '429') {
            return sendError(response, 429, 'Rate limit exceeded', { 'Retry-After': String(RETRY_AFTER_SECONDS) });
        }
        if (effectiveMode === '500') {
            return sendError(response, 500, 'Internal server error');
        }
        const [, kind, id] = url.pathname.split('/');
        if (!Object.hasOwn(FILTERS, kind) || (id !== undefined && kind !== 'projects') || url.pathname.split('/').length > 3) {
            return sendError(response, 404, 'Not found');
        }
        if (id !== undefined) {
            const found = data.projects.find((project) => project.projectId === decodeURIComponent(id));
            return found ? sendJson(response, 200, found) : sendError(response, 404, `Project ${id} not found`);
        }
        return listItems(kind, data, url.searchParams, response);
    };

    const server = http.createServer((request, response) => {
        const url = new URL(request.url, 'http://registry-stub');
        const pathname = url.pathname.replace(/\/+$/, '') || '/';
        const handled = pathname.startsWith('/__admin/') ? handleAdmin(request, response, pathname) : handleData(request, response, url);
        Promise.resolve(handled).catch((error) => {
            if (!response.headersSent) {
                sendError(response, 500, String(error?.message ?? error));
            }
        });
    });

    return new Promise((resolve, reject) => {
        server.once('error', reject);
        server.listen(port, host, () => {
            server.off('error', reject);
            const boundPort = server.address().port;
            resolve({
                port: boundPort,
                url: `http://${host}:${boundPort}`,
                apiKey,
                server,
                stop: () => stop({ server }),
            });
        });
    });
}

// Accepts the object start() resolved with.
export function stop(instance) {
    return new Promise((resolve) => {
        instance.server.close(() => resolve());
        instance.server.closeAllConnections?.();
    });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
    const port = Number(process.argv[2] ?? process.env.REGISTRY_STUB_PORT ?? DEFAULT_PORT);
    const apiKey = process.env.REGISTRY_STUB_KEY ?? DEFAULT_API_KEY;
    const host = process.env.REGISTRY_STUB_HOST ?? '127.0.0.1';
    const instance = await start(port, { apiKey, host });
    console.log(`registry stub listening on ${instance.url} (x-api-key: ${apiKey})`);
    const shutdown = () => stop(instance).then(() => process.exit(0));
    process.on('SIGTERM', shutdown);
    process.on('SIGINT', shutdown);
}
