/**
 * Authentication placement of an external connection (E1).
 * Only a single `header` placement is implemented; the rest is reserved.
 */
export interface IExternalAuthPlacement {
    /**
     * Where the key is put
     */
    in: 'header' | 'query' | 'path';
    /**
     * Header name (query parameter name for `query`)
     */
    name?: string;
}

/**
 * Authentication of an external connection
 */
export interface IExternalAuth {
    /**
     * Method
     */
    type: 'apiKey' | 'bearer' | 'none';
    /**
     * Placements (apiKey only)
     */
    placements?: IExternalAuthPlacement[];
}

/**
 * Key scope of an external connection (E2). Only `instance` is implemented.
 */
export type ExternalKeyScope = 'instance' | 'user' | 'userOrInstance';

/**
 * External connection (instance level). Never contains the key.
 */
export interface IExternalConnection {
    /**
     * Id
     */
    id?: string;
    /**
     * Stable unique name, `[a-z0-9-]+`
     */
    name: string;
    /**
     * Display name
     */
    title: string;
    /**
     * Base URL, `https` only (unless EXTERNAL_CONNECTIONS_ALLOW_LOCAL)
     */
    baseUrl: string;
    /**
     * Authentication
     */
    auth: IExternalAuth;
    /**
     * Key scope
     */
    keyScope: ExternalKeyScope;
    /**
     * Timeout, ms
     */
    timeoutMs: number;
    /**
     * Schema version (E10)
     */
    schemaVersion: number;
    /**
     * Preset (E10), reserved
     */
    preset?: string | null;
    /**
     * Created by (DID or username of the Standard Registry)
     */
    createdBy?: string;
    /**
     * Updated at
     */
    updatedAt?: Date | string;
    /**
     * Whether the key is stored. Output only
     */
    keySet?: boolean;
    /**
     * Policies that use the connection. Output only
     */
    usedBy?: IExternalConnectionUsage[];
}

/**
 * Policy (or tool, module) that uses a connection
 */
export interface IExternalConnectionUsage {
    /**
     * Id
     */
    id: string;
    /**
     * Name
     */
    name: string;
    /**
     * Status
     */
    status?: string;
    /**
     * Owner
     */
    owner?: string;
    /**
     * Kind
     */
    type?: 'policy' | 'tool' | 'module';
}

/**
 * Parameter of a data source
 */
export interface IExternalParameter {
    /**
     * Name of the request parameter
     */
    name: string;
    /**
     * Label shown to users
     */
    label?: string;
    /**
     * Location (E3). Only `query` is implemented
     */
    in: 'query' | 'path' | 'body';
    /**
     * Fixed value or filter for users
     */
    mode: 'fixed' | 'filter';
    /**
     * Fixed value
     */
    value?: string;
    /**
     * Filter input type
     */
    type?: 'text' | 'date' | 'select';
    /**
     * Minimum length of a text filter
     */
    minLength?: number;
    /**
     * Options of a select filter
     */
    options?: { value: string; label: string }[];
}

/**
 * Data source paging
 */
export interface IExternalPaging {
    /**
     * Type
     */
    type: 'page';
    /**
     * Page parameter
     */
    pageParam: string;
    /**
     * Page size parameter
     */
    sizeParam: string;
    /**
     * First page number
     */
    firstPage: number;
    /**
     * Maximum page size
     */
    maxPageSize: number;
}

/**
 * Data source response description
 */
export interface IExternalResponse {
    /**
     * Format (E5). Only `json` is implemented
     */
    format: 'json' | 'csv' | 'binary';
    /**
     * Path of the items array
     */
    itemsPath: string;
    /**
     * Path of the total count
     */
    totalPath?: string;
    /**
     * Response size limit, bytes
     */
    maxBytes?: number;
}

/**
 * Data source field
 */
export interface IExternalField {
    /**
     * Path in an item (dot notation, array indexes)
     */
    path: string;
    /**
     * Label
     */
    label: string;
}

/**
 * Data source (policy level, in the root block config)
 */
export interface IExternalDataSource {
    /**
     * Stable id within the policy
     */
    id: string;
    /**
     * Name
     */
    name: string;
    /**
     * Schema version (E10)
     */
    schemaVersion: number;
    /**
     * Preset it was created from (E10), reserved
     */
    basedOn?: string | null;
    /**
     * Connection name
     */
    connection: string;
    /**
     * Method (E4). Only `GET` is implemented
     */
    method: 'GET' | 'POST';
    /**
     * Path on the connection's base URL
     */
    path: string;
    /**
     * Parameters
     */
    parameters: IExternalParameter[];
    /**
     * Paging
     */
    paging?: IExternalPaging;
    /**
     * Response
     */
    response: IExternalResponse;
    /**
     * Fields
     */
    fields: IExternalField[];
}

/**
 * Binding of a data source parameter in a block (E6)
 */
export interface IExternalBinding {
    /**
     * Source of the value. `document` is reserved
     */
    source: 'fixed' | 'filter' | 'document';
    /**
     * Fixed value
     */
    value?: string;
    /**
     * Document path (reserved)
     */
    path?: string;
}

/**
 * Parameter bindings of a block
 */
export interface IExternalBindings {
    [parameterName: string]: IExternalBinding;
}

/**
 * Canonical, secret-free request descriptor (E8)
 */
export interface IRequestDescriptor {
    /**
     * Connection name
     */
    connection: string;
    /**
     * Method
     */
    method: string;
    /**
     * Path
     */
    path: string;
    /**
     * Query, keys sorted, values as strings
     */
    query: { [name: string]: string };
    /**
     * Body (reserved)
     */
    body: any;
    /**
     * Response format
     */
    format: string;
}

/**
 * Credential reference passed to the worker instead of a key (E2)
 */
export interface ICredentialReference {
    /**
     * Connection name
     */
    connection: string;
    /**
     * Single-use ticket (reserved for user-scoped keys)
     */
    ticket: string | null;
}

/**
 * Error codes of external data requests (E11). An open set.
 */
export enum ExternalDataErrorCode {
    ConnectionMissing = 'connection-missing',
    Unauthorized = 'unauthorized',
    RateLimited = 'rate-limited',
    Unavailable = 'unavailable',
    BadResponse = 'bad-response',
    CredentialMissing = 'credential-missing',
    UnsupportedFormat = 'unsupported-format',
    InvalidRequest = 'invalid-request'
}
