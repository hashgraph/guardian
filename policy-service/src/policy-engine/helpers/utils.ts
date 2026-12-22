import { IAuthUser } from '@guardian/common/interfaces/auth.interface';
import { KeyType, Wallet } from '@guardian/common/helpers/wallet';
import { NotificationHelper } from '@guardian/common/notification/notification-helper';
import { Schema as SchemaCollection } from '@guardian/common/entity/schema';
import { Token } from '@guardian/common/entity/token';
import { Topic } from '@guardian/common/entity/topic';
import { Users } from '@guardian/common/helpers/users';
import { VcDocument as VcDocumentCollection } from '@guardian/common/entity/vc-document';
import { Workers } from '@guardian/common/helpers/workers';
import { EncryptVcHelper } from '@guardian/common/helpers/encrypt-vc-helper';
import { SchemaConverterUtils } from '@guardian/common/helpers/schema-converter-utils';
import { Tag } from '@guardian/common/entity/tag';
import { HederaDidDocument } from '@guardian/hedera/vcjs/did/hedera-did-document';
import { TopicConfig } from '@guardian/hedera/topic';
import { TopicHelper } from '@guardian/hedera/topic-helper';
import { VcDocument, VcDocument as HVcDocument } from '@guardian/hedera/vcjs/vc-document';
import { VcSubject } from '@guardian/hedera/vcjs/vc-subject';
import { VpDocument } from '@guardian/hedera/vcjs/vp-document';
import { DidDocumentStatus, DocumentSignature, DocumentStatus, ISchema, SERVICE_CREDENTIAL_SCHEMAS, Schema, SchemaCondition, SchemaEntity, SchemaField, SchemaHelper, SignatureType, TagType, TopicType, WorkerTaskType, createReadOnlyDefaultValidator } from '@guardian/interfaces';
import { TokenId, TopicId } from '@hiero-ledger/sdk';
import { FilterQuery } from '@mikro-orm/core';
import * as mathjs from 'mathjs';
import { DocumentType } from '../interfaces/document.type.js';
import { PolicyComponentsUtils } from '../policy-components-utils.js';
import { AnyBlockType, IPolicyDocument } from '../policy-engine.interface.js';
import { IHederaCredentials, IRelayerAccount, PolicyUser, UserCredentials } from '../policy-user.js';
import { guardianVersion } from '../../version.js';
import { buildTableHelper } from '../helpers/table-field-core.js';
import { withSubmittedTableValues } from './table-field.js';
import { ownValue, writeOwnValue } from './document-field.js';
import { assertPreviewFiniteResult, collectPreviewUnavailablePaths, evaluatePreviewFormula, isPreviewRelayerAccount, keepPreviewDocumentOrigins } from './preview.js';

interface ReadOnlyDefaultTarget {
    field: SchemaField;
    parent: object;
    path: string[];
}

interface ReadOnlyLinkTarget {
    parent: object;
    path: string[];
    name: string;
}

interface ReadOnlyLinkWrite {
    target: ReadOnlyLinkTarget;
    value: unknown;
}

interface ReadOnlyDefaults {
    refresh(): void;
    finish(source?: object, includeDiscoveredDefaults?: boolean): void;
    isLockedField(parent: object, name: string): boolean;
}

export enum QueryType {
    eq = 'equal',
    ne = 'not_equal',
    in = 'in',
    nin = 'not_in',
    gt = 'gt',
    gte = 'gte',
    lt = 'lt',
    lte = 'lte',
    regex = 'regex'
}

/**
 * Policy engine utils
 */
export class PolicyUtils {
    /**
     * User service
     */
    private static readonly users = new Users();

    /**
     * Wallet helper
     */
    private static readonly walletHelper = new Wallet();

    /**
     * Custom Functions
     */
    private static readonly customFunctions = mathjs.create({
        ...mathjs.all,
        createEqual: mathjs.factory('equal', [], () => function equal(a: any, b: any) {
            return a === b
        }),
        createUnequal: mathjs.factory('unequal', [], () => function unequal(a: any, b: any) {
            return a !== b
        }),
        createSmaller: mathjs.factory('smaller', [], () => function smaller(a: any, b: any) {
            return a < b
        }),
        createSmallerEq: mathjs.factory('smallerEq', [], () => function smallerEq(a: any, b: any) {
            return a <= b
        }),
        createLarger: mathjs.factory('larger', [], () => function larger(a: any, b: any) {
            return a > b
        }),
        createLargerEq: mathjs.factory('largerEq', [], () => function largerEq(a: any, b: any) {
            return a >= b
        }),
        createCompare: mathjs.factory('compare', [], () => function compare(a: any, b: any) {
            return a > b ? 1 : a < b ? -1 : 0
        })
    });

    /**
     * Variables
     * @param formula
     */
    public static variables(formula: string): string[] {
        const variables = [];
        try {
            mathjs.parse(formula).traverse((node: any) => {
                if (node.isSymbolNode && !mathjs[node.name]) {
                    variables.push(node.name);
                }
            });
            return variables;
        } catch (error) {
            return variables;
        }
    }

    /**
     * Evaluate
     * @param formula
     * @param scope
     */
    public static evaluateFormula(formula: string, scope: any) {
        // tslint:disable-next-line:only-arrow-functions
        return (function (math: any, _formula: string, _scope: any) {
            try {
                return math.evaluate(_formula, _scope);
            } catch (error) {
                return 'Incorrect formula';
            }
        }).call(null, mathjs, formula, scope);
    }

    /**
     * Evaluate
     * @param formula
     * @param scope
     */
    public static evaluateCustomFormula(formula: string, scope: any) {
        // tslint:disable-next-line:only-arrow-functions
        return (function (math: any, _formula: string, _scope: any) {
            try {
                return math.evaluate(_formula, _scope);
            } catch (error) {
                return 'Incorrect formula';
            }
        }).call(null, PolicyUtils.customFunctions, formula, scope);
    }

    /**
     * Get VC scope
     * @param item
     */
    public static getVCScope(item: VcDocument) {
        return item.getCredentialSubject(0).getFields();
    }

    /**
     * Get VC scope
     * @param item
     */
    public static createVcFromSubject(subject: any): VcDocument {
        const vc = new VcDocument();
        const credentialSubject = VcSubject.create(subject);
        vc.addCredentialSubject(credentialSubject);
        return vc;
    }

    /**
     * Aggregate
     * @param rule
     * @param vcs
     */
    public static aggregate(rule: string, vcs: VcDocument[]): number {
        let amount = 0;
        for (const element of vcs) {
            const scope = PolicyUtils.getVCScope(element);
            const value = parseFloat(evaluatePreviewFormula(rule, scope, element));
            amount += value;
        }
        assertPreviewFiniteResult(amount);
        return amount;
    }

    /**
     * Create Serial Numbers Array
     * @param startRule
     * @param endRule
     */
    public static aggregateSerialRange(startRule: number, endRule: number): number[] {
        const from = Math.min(startRule, endRule);
        const to = Math.max(startRule, endRule);
        const len = to - from + 1;
        const serialNumbers: number[] = Array.from({ length: len }, (_, i) => from + i);

        return serialNumbers
    }

    /**
     * Token amount
     * @param token
     * @param amount
     * @param method
     */
    public static tokenAmount(token: Token, amount: number, method: string): [number, string] {
        const decimals = parseFloat(token.decimals) || 0;
        const _decimals = Math.pow(10, decimals);
        let tokenValue: number;
        switch (method) {
            case 'ceil':
                tokenValue = Math.ceil(amount * _decimals);
                break;
            case 'floor':
                tokenValue = Math.floor(amount * _decimals);
                break;
            case 'round':
            default:
                tokenValue = Math.round(amount * _decimals);
        }
        const tokenAmount = (tokenValue / _decimals).toFixed(decimals);
        return [tokenValue, tokenAmount];
    }

    /**
     * Split chunk
     * @param array
     * @param chunk
     */
    public static splitChunk<T>(array: T[], chunk: number): T[][] {
        const res: T[][] = [];
        let i: number;
        let j: number;
        for (i = 0, j = array.length; i < j; i += chunk) {
            res.push(array.slice(i, i + chunk));
        }
        return res;
    }

    /**
     * Get Object Value
     * @param data
     * @param field
     */
    public static getObjectValue<T>(data: any, field: string): T {
        if (field) {
            const keys = field.split('.');
            let result = data;
            for (const key of keys) {
                if (!result) {
                    return null;
                }
                if (key === 'L' && Array.isArray(result)) {
                    result = result[result.length - 1];
                } else {
                    result = result[key];
                }
            }
            return result;
        }
        return null;
    }

    /**
     * Set Object Value
     * @param data
     * @param field
     * @param value
     */
    public static setObjectValue(data: any, field: string, value: any): void {
        if (field) {
            const keys = field.split('.');
            let result = data;
            for (let i = 0; i < keys.length - 1; i++) {
                if (!result) {
                    return;
                }
                const key = keys[i];
                if (key === 'L' && Array.isArray(result)) {
                    result = result[result.length - 1];
                } else {
                    result = result[key];
                }
            }
            result[keys[keys.length - 1]] = value;
        }
    }

    /**
     * Get array
     * @param data
     */
    public static getArray<T>(data: T | T[]): T[] {
        if (Array.isArray(data)) {
            return data as T[];
        } else {
            return [data];
        }
    }

    /**
     * Get Hedera Accounts
     * @param vc
     * @param defaultAccount
     * @param schema
     */
    public static getHederaAccounts(
        vc: HVcDocument,
        defaultAccount: string,
        schema: Schema
    ): { [x: string]: string } {
        const result: { [x: string]: string } = {};
        if (schema) {
            const fields = schema.searchFields((f) => f.customType === 'hederaAccount');
            for (const field of fields) {
                result[field.path] = vc.getField(field.path);
            }
        }
        result.default = defaultAccount;
        return result;
    }

    /**
     * Get Schema Context
     * @param ref
     * @param schema
     */
    public static getSchemaContext(ref: AnyBlockType, schema: SchemaCollection): string {
        if (ref.dryRun) {
            return `schema:${schema.iri.slice(1)}`;
        } else {
            return schema.contextURL;
        }
    }

    /**
     * Get subject id
     * @param data
     */
    public static getSubjectId(data: any): string {
        try {
            if (data && data.document) {
                if (Array.isArray(data.document.credentialSubject)) {
                    return data.document.credentialSubject[0].id;
                } else {
                    return data.document.credentialSubject.id;
                }
            }
        } catch (error) {
            return null;
        }
        return null;
    }

    /**
     * Get subject
     * @param data
     */
    public static getCredentialSubject(data: any): any {
        try {
            if (data && data.document) {
                if (Array.isArray(data.document.credentialSubject)) {
                    return data.document.credentialSubject[0];
                } else {
                    return data.document.credentialSubject;
                }
            }
        } catch (error) {
            return null;
        }
        return null;
    }

    /**
     * Get subject
     * @param document
     */
    public static getCredentialSubjectByDocument(document: any): any {
        try {
            if (document) {
                if (Array.isArray(document.credentialSubject)) {
                    return document.credentialSubject[0];
                } else {
                    return document.credentialSubject;
                }
            }
        } catch (error) {
            return null;
        }
        return null;
    }

    /**
     * Get Document Type
     * @param document
     */
    public static getDocumentType(document: IPolicyDocument): DocumentType {
        if (document && document.document) {
            if (document.document.verifiableCredential) {
                return DocumentType.VerifiablePresentation;
            }
            if (document.document.credentialSubject) {
                return DocumentType.VerifiableCredential;
            }
            if (document.document.verificationMethod) {
                return DocumentType.DID;
            }
        }
        return null;
    }

    /**
     * Check Document Schema
     * @param ref
     * @param document
     * @param schema
     */
    public static checkDocumentSchema(ref: AnyBlockType, document: any, schema: SchemaCollection): boolean {
        const iri = schema.iri ? schema.iri.slice(1) : null;
        const context = PolicyUtils.getSchemaContext(ref, schema);
        if (document && document.document) {
            if (Array.isArray(document.document.credentialSubject)) {
                return (
                    document.document.credentialSubject[0]['@context'].indexOf(context) > -1 &&
                    document.document.credentialSubject[0].type === iri
                );
            } else {
                return (
                    document.document.credentialSubject['@context'].indexOf(context) > -1 &&
                    document.document.credentialSubject.type === iri
                );
            }
        }
        return true;
    }

    /**
     * Coerce a string config/document value to the best comparable type:
     * 'null'/'true'/'false' -> primitives, numeric string -> number,
     * ISO date string (YYYY-MM-DD…) -> timestamp number, anything else -> string.
     */
    public static coerceComparable(v: any): any {
        if (typeof v !== 'string') { return v; }
        if (v === 'null') { return null; }
        if (v === 'true') { return true; }
        if (v === 'false') { return false; }
        const n = Number(v);
        if (!isNaN(n) && v.trim() !== '') { return n; }
        if (/^\d{4}-\d{2}-\d{2}/.test(v)) {
            const d = new Date(v);
            if (!isNaN(d.getTime())) { return d.getTime(); }
        }
        return v;
    }

    /**
     * Resolve a dot-notation field path against a value.
     * When an intermediate segment is an array the remainder of the path is
     * mapped over each element, returning an array of leaf values.
     * @param data
     * @param field
     */
    public static resolveFieldPath(data: any, field: string): any {
        if (!field || data === null || data === undefined) {
            return null;
        }
        const dot = field.indexOf('.');
        const key = dot === -1 ? field : field.slice(0, dot);
        const rest = dot === -1 ? null : field.slice(dot + 1);

        if (Array.isArray(data)) {
            if (key === 'L') {
                const last = data[data.length - 1];
                if (rest === null) {
                    return last ?? null;
                }
                return PolicyUtils.resolveFieldPath(last, rest);
            }
            const idx = Number(key);
            if (Number.isInteger(idx) && idx >= 0 && String(idx) === key) {
                const item = data[idx];
                if (rest === null) {
                    return item ?? null;
                }
                return PolicyUtils.resolveFieldPath(item, rest);
            }
            return data.map((item) => PolicyUtils.resolveFieldPath(item, field));
        }

        const value = data[key];
        if (rest === null) {
            return value ?? null;
        }
        return PolicyUtils.resolveFieldPath(value, rest);
    }

    private static compareScalarPair(left: any, type: string, right: any): boolean {
        // A field that's simply absent resolves to null/undefined. Every operator but
        // an explicit `equal` null check must fail closed here - otherwise not_equal/
        // not_in trivially pass for a side that lacks the field, validating nothing.
        if (left === null || left === undefined) {
            // Both sides unresolved - nothing to compare, so the condition is not applicable.
            if (right === null || right === undefined) {
                return true;
            }
            return type === 'equal' && PolicyUtils.coerceComparable(right) === null;
        }
        switch (type) {
            case 'equal':
                return PolicyUtils.comparableEquals(left, right);
            case 'not_equal':
                return !PolicyUtils.comparableEquals(left, right);
            case 'in': {
                const list = String(right).split(',').map((v: string) => v.trim());
                return list.includes(String(left));
            }
            case 'not_in': {
                const list = String(right).split(',').map((v: string) => v.trim());
                return !list.includes(String(left));
            }
            case 'gt':
                return PolicyUtils.coerceComparable(left) > PolicyUtils.coerceComparable(right);
            case 'gte':
                return PolicyUtils.coerceComparable(left) >= PolicyUtils.coerceComparable(right);
            case 'lt':
                return PolicyUtils.coerceComparable(left) < PolicyUtils.coerceComparable(right);
            case 'lte':
                return PolicyUtils.coerceComparable(left) <= PolicyUtils.coerceComparable(right);
            default:
                return false;
        }
    }

    /**
     * Evaluate a condition against resolved field values with for-all array semantics.
     * @param left
     * @param type
     * @param right
     */
    public static evaluateFieldCondition(left: any, type: string, right: any): boolean {
        const leftIsArray = Array.isArray(left);
        const rightIsArray = Array.isArray(right);

        // in/not_in must come before the pairwise branch (otherwise equal-length arrays
        // get positional comparison instead of membership) and before the empty-array
        // guard, which is inverted for not_in: a scalar is trivially not in the empty set.
        if (type === 'in' || type === 'not_in') {
            if (leftIsArray) {
                if (left.length === 0) { return false; }
                return left.every((l: any) => PolicyUtils.evaluateFieldCondition(l, type, right));
            }
            if (rightIsArray) {
                // coerce both sides — consistent with compareScalarPair's string path
                const cl = PolicyUtils.coerceComparable(left);
                const haystack = right.flat(Infinity).map((v: any) => PolicyUtils.coerceComparable(v));
                return type === 'in' ? haystack.includes(cl) : !haystack.includes(cl);
            }
            return PolicyUtils.compareScalarPair(left, type, right);
        }

        // Empty array vs scalar — no elements to validate, fail-closed. [] vs [] passes.
        if (leftIsArray && left.length === 0 && !rightIsArray) { return false; }
        if (rightIsArray && right.length === 0 && !leftIsArray) { return false; }

        if (leftIsArray && rightIsArray) {
            if (left.length !== right.length) { return false; }
            return left.every((l: any, i: number) =>
                PolicyUtils.evaluateFieldCondition(l, type, right[i])
            );
        }
        // Array-left + scalar-right: for-all broadcast - resolveFieldPath maps over a
        // collection and returns an array of leaf values, so this is the normal case for
        // conditions like `items[].amount gt 5` (every item's amount must satisfy the threshold).
        if (leftIsArray) {
            return left.every((l: any) => PolicyUtils.evaluateFieldCondition(l, type, right));
        }
        // Scalar-left + array-right on non-in/not_in: reject rather than fall through to
        // compareScalarPair, which would coerce the array via String() and produce
        // inconsistent results (e.g. 5 gt [3] -> true, 5 gt [3,4] -> false via NaN).
        // A scalar left with an array right means the condition paths are misconfigured —
        // the collection field should always be on the left.
        if (rightIsArray) { return false; }
        return PolicyUtils.compareScalarPair(left, type, right);
    }

    /**
     * Key-order-independent structural stringification, used so two values loaded
     * from different documents (objects/arrays with the same content but different
     * key order or reference identity) compare equal.
     * @param value
     */
    private static stableStringify(value: any): string {
        if (value === null || typeof value !== 'object') {
            return JSON.stringify(value) ?? 'undefined';
        }
        if (Array.isArray(value)) {
            return `[${value.map((item) => PolicyUtils.stableStringify(item)).join(',')}]`;
        }
        const keys = Object.keys(value).sort();
        return `{${keys.map((key) => `${JSON.stringify(key)}:${PolicyUtils.stableStringify(value[key])}`).join(',')}}`;
    }

    /**
     * Equality that coerces both sides and compares objects/arrays structurally
     * instead of by reference, so two structurally identical values loaded from two
     * different documents compare equal.
     * @param left
     * @param right
     */
    public static comparableEquals(left: any, right: any): boolean {
        const l = PolicyUtils.coerceComparable(left);
        const r = PolicyUtils.coerceComparable(right);
        if (l === r) {
            return true;
        }
        if (l && r && typeof l === 'object' && typeof r === 'object') {
            return PolicyUtils.stableStringify(l) === PolicyUtils.stableStringify(r);
        }
        return false;
    }

    /**
     * Check Document Field
     * @param document
     * @param filter
     */
    public static checkDocumentField(document: any, filter: any): boolean {
        if (!document) { return false; }

        // New-style condition (valueSource explicitly set): array-aware resolution
        if (filter.valueSource !== undefined) {
            const left = PolicyUtils.resolveFieldPath(document, filter.field);
            const right = filter.valueSource === 'document'
                ? PolicyUtils.resolveFieldPath(document, filter.value)
                : filter.value;
            return PolicyUtils.evaluateFieldCondition(left, filter.type, right);
        }

        // Legacy path (no valueSource): keeps old policies working, but fails closed
        // when the field is missing from the document.
        const value = PolicyUtils.getObjectValue(document, filter.field);
        // A field the document doesn't carry resolves to null/undefined. Every
        // operator but an explicit `equal` null check must fail closed here -
        // otherwise not_equal/not_in trivially pass for a document that simply
        // lacks the field, validating nothing.
        if (value === null || value === undefined) {
            return filter.type === 'equal' && PolicyUtils.coerceComparable(filter.value) === null;
        }
        switch (filter.type) {
            case 'equal':
                return PolicyUtils.comparableEquals(value, filter.value);
            case 'not_equal':
                return !PolicyUtils.comparableEquals(value, filter.value);
            case 'in': {
                if (Array.isArray(value)) {
                    return value.indexOf(filter.value) > -1;
                }
                const list = String(filter.value).split(',').map((v: string) => v.trim());
                return list.includes(String(value));
            }
            case 'not_in': {
                if (Array.isArray(value)) {
                    return value.indexOf(filter.value) === -1;
                }
                const list = String(filter.value).split(',').map((v: string) => v.trim());
                return !list.includes(String(value));
            }
            case 'gt':
                return PolicyUtils.coerceComparable(value) > PolicyUtils.coerceComparable(filter.value);
            case 'gte':
                return PolicyUtils.coerceComparable(value) >= PolicyUtils.coerceComparable(filter.value);
            case 'lt':
                return PolicyUtils.coerceComparable(value) < PolicyUtils.coerceComparable(filter.value);
            case 'lte':
                return PolicyUtils.coerceComparable(value) <= PolicyUtils.coerceComparable(filter.value);
            default:
                return false;
        }
    }

    /**
     * Walk the array structure to find the first scalar pair that fails the condition,
     * returning descriptive sentinels for empty or length-mismatched arrays.
     * @param left
     * @param type
     * @param right
     */
    public static firstFailingPair(left: any, type: string, right: any): [any, any] {
        const leftIsArray = Array.isArray(left);
        const rightIsArray = Array.isArray(right);

        if (type === 'in' || type === 'not_in') {
            if (leftIsArray) {
                if (left.length === 0) { return ['(empty array)', right]; }
                for (const l of left) {
                    if (!PolicyUtils.evaluateFieldCondition(l, type, right)) {
                        return PolicyUtils.firstFailingPair(l, type, right);
                    }
                }
            }
            return [left, right];
        }

        if (leftIsArray && rightIsArray) {
            if (left.length === 0)  { return ['(empty array)', '(empty array)']; }
            if (left.length !== right.length) {
                return [`(${left.length} element(s))`, `(${right.length} element(s) – length mismatch)`];
            }
            for (let i = 0; i < left.length; i++) {
                if (!PolicyUtils.evaluateFieldCondition(left[i], type, right[i])) {
                    return PolicyUtils.firstFailingPair(left[i], type, right[i]);
                }
            }
        } else if (leftIsArray) {
            if (left.length === 0) { return ['(empty array)', right]; }
            for (const l of left) {
                if (!PolicyUtils.evaluateFieldCondition(l, type, right)) {
                    return PolicyUtils.firstFailingPair(l, type, right);
                }
            }
        }

        return [left, right];
    }

    /**
     * Check Document Ref
     * @param document
     */
    public static getDocumentRef(document: IPolicyDocument) {
        let item: any = null;
        if (document && document.document) {
            if (document.document.credentialSubject) {
                const credentialSubject = document.document.credentialSubject;
                if (Array.isArray(credentialSubject)) {
                    item = credentialSubject[0];
                } else {
                    item = credentialSubject;
                }
            } else if (document.document.verifiableCredential) {
                let vc: any = null;
                const verifiableCredential = document.document.verifiableCredential;
                if (Array.isArray(verifiableCredential)) {
                    vc = verifiableCredential[0];
                } else {
                    vc = verifiableCredential;
                }
                const credentialSubject = vc.credentialSubject;
                if (Array.isArray(credentialSubject)) {
                    item = credentialSubject[0];
                } else {
                    item = credentialSubject;
                }
            }
        }
        if (item) {
            return item.ref;
        } else {
            return null;
        }
    }

    /**
     * associate
     * @param ref
     * @param token
     * @param user
     * @param userId
     */
    public static async associate(
        ref: AnyBlockType,
        token: Token,
        user: IHederaCredentials | IRelayerAccount,
        userId: string | null
    ): Promise<boolean> {
        if (ref.dryRun) {
            return await ref.databaseServer.virtualAssociate(user.hederaAccountId, token);
        } else {
            const workers = new Workers();
            const result = await workers.addNonRetryableTask({
                type: WorkerTaskType.ASSOCIATE_TOKEN,
                data: {
                    tokenId: token.tokenId,
                    userID: user.hederaAccountId,
                    userKey: user.hederaAccountKey,
                    associate: true,
                    dryRun: ref.dryRun,
                    payload: { userId }
                }
            }, {
                priority: 20,
                dryRun: ref.dryRun,
                mockId: null
            });
            await NotificationHelper.info(
                `Associate token`,
                `${token.tokenName} associated`,
                user?.id
            );
            return result;
        }
    }

    /**
     * dissociate
     * @param ref
     * @param token
     * @param user
     * @param userId
     */
    public static async dissociate(
        ref: AnyBlockType,
        token: Token,
        user: IHederaCredentials | IRelayerAccount,
        userId: string | null
    ): Promise<boolean> {
        if (ref.dryRun) {
            return await ref.databaseServer.virtualDissociate(user.hederaAccountId, token.tokenId);
        } else {
            const workers = new Workers();
            const result = await workers.addNonRetryableTask({
                type: WorkerTaskType.ASSOCIATE_TOKEN,
                data: {
                    tokenId: token.tokenId,
                    userID: user.hederaAccountId,
                    userKey: user.hederaAccountKey,
                    associate: false,
                    dryRun: ref.dryRun,
                    payload: { userId }
                }
            }, {
                priority: 20,
                dryRun: ref.dryRun,
                mockId: null
            });
            await NotificationHelper.info(
                `Dissociate token`,
                `${token.tokenName} dissociated`,
                user?.id
            );
            return result
        }
    }

    /**
     * freeze
     * @param ref
     * @param token
     * @param user
     * @param root
     * @param userId
     */
    public static async freeze(
        ref: AnyBlockType,
        token: Token,
        user: IHederaCredentials,
        root: IHederaCredentials,
        userId: string | null
    ): Promise<boolean> {
        if (ref.dryRun) {
            return await ref.databaseServer.virtualFreeze(user.hederaAccountId, token.tokenId);
        } else {
            const workers = new Workers();
            const freezeKey = await PolicyUtils.walletHelper.getUserKey(token.owner, KeyType.TOKEN_FREEZE_KEY, token.tokenId, userId);
            return await workers.addNonRetryableTask({
                type: WorkerTaskType.FREEZE_TOKEN,
                data: {
                    hederaAccountId: root.hederaAccountId,
                    hederaAccountKey: root.hederaAccountKey,
                    freezeKey,
                    token,
                    freeze: true,
                    dryRun: ref.dryRun,
                    payload: { userId }
                }
            }, {
                priority: 20,
                dryRun: ref.dryRun,
                mockId: null
            });
        }
    }

    /**
     * unfreeze
     * @param ref
     * @param token
     * @param user
     * @param root
     * @param userId
     */
    public static async unfreeze(
        ref: AnyBlockType,
        token: Token,
        user: IHederaCredentials,
        root: IHederaCredentials,
        userId: string | null
    ): Promise<boolean> {
        if (ref.dryRun) {
            return await ref.databaseServer.virtualUnfreeze(user.hederaAccountId, token.tokenId);
        } else {
            const workers = new Workers();
            const freezeKey = await PolicyUtils.walletHelper.getUserKey(token.owner, KeyType.TOKEN_FREEZE_KEY, token.tokenId, userId);
            return await workers.addRetryableTask({
                type: WorkerTaskType.FREEZE_TOKEN,
                data: {
                    hederaAccountId: root.hederaAccountId,
                    hederaAccountKey: root.hederaAccountKey,
                    freezeKey,
                    token,
                    freeze: false,
                    dryRun: ref.dryRun,
                    payload: { userId }
                }
            }, {
                priority: 20,
                dryRun: ref.dryRun,
                mockId: null
            });
        }
    }

    /**
     * grantKyc
     * @param ref
     * @param token
     * @param user
     * @param root
     * @param userId
     */
    public static async grantKyc(
        ref: AnyBlockType,
        token: Token,
        user: IHederaCredentials,
        root: IHederaCredentials,
        userId: string | null
    ): Promise<boolean> {
        if (ref.dryRun) {
            return await ref.databaseServer.virtualGrantKyc(user.hederaAccountId, token.tokenId);
        } else {
            const workers = new Workers();
            const kycKey = await PolicyUtils.walletHelper.getUserKey(token.owner, KeyType.TOKEN_KYC_KEY, token.tokenId, userId);
            return await workers.addRetryableTask({
                type: WorkerTaskType.GRANT_KYC_TOKEN,
                data: {
                    hederaAccountId: root.hederaAccountId,
                    hederaAccountKey: root.hederaAccountKey,
                    userHederaAccountId: user.hederaAccountId,
                    token,
                    kycKey,
                    grant: true,
                    dryRun: ref.dryRun,
                    payload: { userId }
                }
            }, {
                priority: 20,
                dryRun: ref.dryRun,
                mockId: null
            });
        }
    }

    /**
     * revokeKyc
     * @param ref
     * @param token
     * @param user
     * @param root
     * @param userId
     */
    public static async revokeKyc(
        ref: AnyBlockType,
        token: Token,
        user: IHederaCredentials,
        root: IHederaCredentials,
        userId: string | null
    ): Promise<boolean> {
        if (ref.dryRun) {
            return await ref.databaseServer.virtualRevokeKyc(user.hederaAccountId, token.tokenId);
        } else {
            const workers = new Workers();
            const kycKey = await PolicyUtils.walletHelper.getUserKey(token.owner, KeyType.TOKEN_KYC_KEY, token.tokenId, userId);
            return await workers.addRetryableTask({
                type: WorkerTaskType.GRANT_KYC_TOKEN,
                data: {
                    hederaAccountId: root.hederaAccountId,
                    hederaAccountKey: root.hederaAccountKey,
                    userHederaAccountId: user.hederaAccountId,
                    token,
                    kycKey,
                    grant: false,
                    dryRun: ref.dryRun,
                    payload: { userId }
                }
            }, {
                priority: 20,
                dryRun: ref.dryRun,
                mockId: null
            });
        }
    }

    /**
     * Create token by template
     * @param ref
     * @param tokenTemplate
     * @param user
     * @param userId
     * @returns
     */
    public static async createTokenByTemplate(
        ref: AnyBlockType,
        tokenTemplate: any,
        user: UserCredentials,
        userId: string | null
    ): Promise<Token> {
        let tokenId: string;
        const owner = user.did;
        const policyId = ref.policyId;
        const adminId = user.hederaAccountId;

        if (ref.mockId) {
            const workers = new Workers();
            const hederaAccountKey = await user.loadHederaKey(ref, userId);
            const createdToken = await workers.addRetryableTask({
                type: WorkerTaskType.CREATE_TOKEN,
                data: {
                    operatorId: user.hederaAccountId,
                    operatorKey: hederaAccountKey,
                    payload: { userId },
                    ...tokenTemplate
                }
            }, {
                priority: 20,
                dryRun: ref.dryRun,
                mockId: ref.mockId
            });
            tokenId = createdToken.tokenId;
        } else if (ref.dryRun) {
            tokenId = new TokenId(Date.now()).toString();
        } else {
            const workers = new Workers();
            const hederaAccountKey = await user.loadHederaKey(ref, userId);

            const createdToken = await workers.addRetryableTask({
                type: WorkerTaskType.CREATE_TOKEN,
                data: {
                    operatorId: user.hederaAccountId,
                    operatorKey: hederaAccountKey,
                    payload: { userId },
                    ...tokenTemplate
                }
            }, {
                priority: 20,
                dryRun: ref.dryRun,
                mockId: null
            });
            tokenId = createdToken.tokenId;

            const walletHelper = new Wallet();
            await Promise.all([
                walletHelper.setUserKey(
                    user.did,
                    KeyType.TOKEN_TREASURY_KEY,
                    createdToken.tokenId,
                    createdToken.treasuryKey,
                    userId
                ),
                walletHelper.setUserKey(
                    user.did,
                    KeyType.TOKEN_ADMIN_KEY,
                    createdToken.tokenId,
                    createdToken.adminKey,
                    userId
                ),
                walletHelper.setUserKey(
                    user.did,
                    KeyType.TOKEN_FREEZE_KEY,
                    createdToken.tokenId,
                    createdToken.freezeKey,
                    userId
                ),
                walletHelper.setUserKey(
                    user.did,
                    KeyType.TOKEN_KYC_KEY,
                    createdToken.tokenId,
                    createdToken.kycKey,
                    userId
                ),
                walletHelper.setUserKey(
                    user.did,
                    KeyType.TOKEN_SUPPLY_KEY,
                    createdToken.tokenId,
                    createdToken.supplyKey,
                    userId
                ),
                walletHelper.setUserKey(
                    user.did,
                    KeyType.TOKEN_WIPE_KEY,
                    createdToken.tokenId,
                    createdToken.wipeKey,
                    userId
                ),
            ]);
        }

        return await ref.databaseServer.createToken({
            ...tokenTemplate,
            tokenId,
            owner,
            policyId,
            adminId
        });
    }

    /**
     * Get topic
     * @param ref
     * @param topicName
     * @param root
     * @param user
     * @param userId
     */
    public static async getOrCreateTopic(
        ref: AnyBlockType,
        topicName: string,
        root: UserCredentials,
        user: UserCredentials,
        userId: string | null,
        memoObj?: any
    ): Promise<TopicConfig> {
        const rootTopic = await TopicConfig.fromObject(
            await ref.databaseServer.getTopic({
                policyId: ref.policyId,
                type: TopicType.InstancePolicyTopic
            }), !ref.dryRun, userId);

        if (!topicName) {
            return rootTopic;
        }

        if (topicName === 'root') {
            return rootTopic;
        }

        let topic: TopicConfig;

        const policyTopics = ref.policyInstance.policyTopics || [];
        const config = policyTopics.find(e => e.name === topicName);
        if (!config) {
            throw new Error(`Topic "${topicName}" does not exist`);
        }

        const topicOwner = config.static ? root.did : user.did;
        topic = await TopicConfig.fromObject(
            await ref.databaseServer.getTopic({
                policyId: ref.policyId,
                type: TopicType.DynamicTopic,
                name: topicName,
                owner: topicOwner
            }), !ref.dryRun, userId);

        if (!topic) {
            const hederaCred = config.static
                ? (await root.loadHederaCredentials(ref, userId))
                : (await user.loadHederaCredentials(ref, userId));

            const signOptions = config.static
                ? (await root.loadSignOptions(ref, userId))
                : (await user.loadSignOptions(ref, userId));
            const topicHelper = new TopicHelper(
                hederaCred.hederaAccountId,
                hederaCred.hederaAccountKey,
                signOptions,
                ref.dryRun,
            );
            topic = await topicHelper.create({
                type: TopicType.DynamicTopic,
                owner: topicOwner,
                name: config.name,
                description: config.description,
                policyId: ref.policyId,
                policyUUID: null,
                memo: config.memo,
                memoObj: config.memoObj === 'doc'
                    ? memoObj
                    : config
            }, {
                admin: true,
                submit: true
            }, {
                userId,
                mockId: ref.mockId
            });
            if (!ref.dryRun) {
                await topic.saveKeys(userId);
            }
            await topicHelper.twoWayLink({
                topic,
                parent: rootTopic,
                rationale: null,
                userId,
                mockId: ref.mockId
            });
            await ref.databaseServer.saveTopic(topic.toObject());
        }

        return topic;
    }

    /**
     * Get topic
     * @param ref
     * @param topicId
     * @param userId
     */
    public static async getPolicyTopic(ref: AnyBlockType, topicId: string | TopicId, userId: string | null): Promise<TopicConfig> {
        let topic: Topic;
        if (topicId) {
            topic = await ref.databaseServer.getTopic({ policyId: ref.policyId, topicId: topicId.toString() });
        }
        if (!topic) {
            topic = await ref.databaseServer.getTopic({ policyId: ref.policyId, type: TopicType.InstancePolicyTopic });
        }
        if (!topic) {
            throw new Error(`Topic does not exist`);
        }
        return await TopicConfig.fromObject(topic, !ref.dryRun, userId);
    }

    /**
     * Get topic
     * @param ref
     * @param userId
     */
    public static async getInstancePolicyTopic(ref: AnyBlockType, userId: string | null): Promise<TopicConfig> {
        const topic = await ref.databaseServer.getTopic({ policyId: ref.policyId, type: TopicType.InstancePolicyTopic });
        if (!topic) {
            throw new Error(`Topic does not exist`);
        }
        return await TopicConfig.fromObject(topic, !ref.dryRun, userId);
    }

    /**
     * Get Policy User
     * @param ref
     * @param did
     * @param uuid
     * @param userId
     */
    public static async getPolicyUser(ref: AnyBlockType, did: string, uuid: string, userId: string | null): Promise<PolicyUser> {
        if (uuid) {
            return await PolicyComponentsUtils.GetPolicyUserByDID(did, uuid, ref, userId);
        } else {
            return await PolicyComponentsUtils.GetPolicyUserByDID(did, null, ref, userId);
        }
    }

    /**
     * Get Policy User By Id
     * @param ref
     * @param userId
     */
    public static async getPolicyUserById(ref: AnyBlockType, userId: string): Promise<PolicyUser> {
        if (userId.startsWith('did:')) {
            return await PolicyComponentsUtils.GetPolicyUserByDID(userId, null, ref, userId);
        } else {
            const [uuid, did] = userId.split(/:(.*)/s, 2);
            return await PolicyComponentsUtils.GetPolicyUserByDID(did, uuid, ref, userId);
        }
    }

    /**
     * Get Policy User
     * @param ref
     * @param document
     * @param userId
     */
    public static async getDocumentOwner(
        ref: AnyBlockType,
        document: IPolicyDocument,
        userId: string | null
    ): Promise<PolicyUser> {
        return await PolicyComponentsUtils.GetPolicyUserByDID(document.owner, document.group, ref, userId);
    }

    /**
     * Get Document Relayer Account
     * @param ref
     * @param document
     * @param userId
     */
    public static async getDocumentRelayerAccount(
        ref: AnyBlockType,
        document: IPolicyDocument,
        userId: string | null
    ): Promise<string> {
        return PolicyUtils.getUserRelayerAccount(ref, document?.owner, document?.relayerAccount, userId);
    }

    /**
     * Get User Relayer Account
     * @param ref
     * @param did
     * @param relayerAccount
     * @param userId
     */
    public static async getUserRelayerAccount(
        ref: AnyBlockType,
        did: string,
        relayerAccount: string,
        userId: string | null
    ): Promise<string> {
        if (ref.dryRun) {
            const userFull = await ref.components.getVirtualUser(did);
            return userFull?.hederaAccountId;
        } else {
            if (relayerAccount && isPreviewRelayerAccount(did, relayerAccount)) {
                return relayerAccount;
            }
            const config = await PolicyUtils.users.getUserRelayerAccount(did, relayerAccount, userId);
            return config?.account;
        }
    }

    /**
     * Get User Relayer Account
     * @param ref
     * @param did
     * @param relayerAccount
     * @param userId
     */
    public static async getRefRelayerAccount(
        ref: AnyBlockType,
        did: string,
        relayerAccount: string,
        documentRef: IPolicyDocument | null,
        userId: string | null
    ): Promise<string> {
        if (documentRef && !relayerAccount) {
            return PolicyUtils.getDocumentRelayerAccount(ref, documentRef, userId);
        } else {
            return PolicyUtils.getUserRelayerAccount(ref, did, relayerAccount, userId);
        }
    }

    /**
     * Get Policy User
     * @param ref
     * @param document
     * @param userId
     */
    public static async getUserByIssuer(ref: AnyBlockType, document: IPolicyDocument, userId: string | null): Promise<PolicyUser> {
        const did = PolicyUtils.getDocumentIssuer(document.document) || document.owner;
        return await PolicyComponentsUtils.GetPolicyUserByDID(did, document.group, ref, userId);
    }

    /**
     * Get Scope Id
     * @param document
     */
    public static getScopeId(document: IPolicyDocument): string {
        if (document.group) {
            return `${document.group}:${document.owner}`;
        } else {
            return document.owner;
        }
    }

    /**
     * Get User
     * @param ref
     * @param did
     * @param userId
     */
    public static async getUser(ref: AnyBlockType, did: string, userId: string | null): Promise<IAuthUser> {
        if (ref.dryRun) {
            return await ref.databaseServer.getVirtualUser(did);
        } else {
            return await PolicyUtils.users.getUserById(did, userId);
        }
    }

    /**
     * Get Hedera Account Id
     * @param ref
     * @param did
     * @param userId
     */
    public static async getHederaAccountId(ref: AnyBlockType, did: string, userId: string | null): Promise<string> {
        if (ref.dryRun) {
            const userFull = await ref.databaseServer.getVirtualUser(did);
            return userFull.hederaAccountId;
        } else {
            const userFull = await PolicyUtils.users.getUserById(did, userId);
            if (!userFull) {
                throw new Error('User not found');
            }
            return userFull.hederaAccountId;
        }
    }

    /**
     * Get Hedera Account and Private Key
     * @param ref
     * @param did
     */
    public static async getUserCredentials(ref: AnyBlockType, did: string, userId: string | null): Promise<UserCredentials> {
        return await UserCredentials.create(ref, did, userId);
    }

    /**
     * Get Hedera Account and Private Key
     * @param ref
     * @param did
     */
    public static async getUserCredentialsByAccount(ref: AnyBlockType, accountId: string, userId: string | null): Promise<UserCredentials> {
        return await UserCredentials.createByAccount(ref, accountId, userId);
    }

    /**
     * Get Hedera Account and Private Key
     * @param hederaAccountId
     * @param hederaAccountKey
     */
    public static createHederaCredentials(
        hederaAccountId: string,
        hederaAccountKey: string = null,
        id: string = null,
    ): IHederaCredentials {
        return { hederaAccountId, hederaAccountKey, id }
    }

    /**
     * Get Private Key
     * @param ref
     * @param userDid
     * @param type
     * @param keyName
     * @param userId
     */
    public static async getAccountKey(ref: AnyBlockType, userDid: string, type: KeyType, keyName: string, userId: string | null): Promise<string> {
        if (ref.dryRun) {
            const userFull = await ref.databaseServer.getVirtualUser(userDid);
            if (!userFull) {
                throw new Error('User not found');
            }
            return await ref.databaseServer.getVirtualKey(userDid, keyName);
        } else {
            const userFull = await PolicyUtils.users.getUserById(userDid, userId);
            if (!userFull) {
                throw new Error('User not found');
            }
            return await PolicyUtils.walletHelper.getKey(userFull.walletToken, type, keyName);
        }
    }

    /**
     * Save Private Key
     * @param ref
     * @param userDid
     * @param type
     * @param keyName
     * @param key
     * @param userId
     */
    public static async setAccountKey(ref: AnyBlockType, userDid: string, type: KeyType, keyName: string, key: string, userId: string | null): Promise<void> {
        if (ref.dryRun) {
            await ref.databaseServer.setVirtualKey(userDid, keyName, key);
        } else {
            const userFull = await PolicyUtils.users.getUserById(userDid, userId);
            if (!userFull) {
                throw new Error('User not found');
            }
            await PolicyUtils.walletHelper.setKey(userFull.walletToken, type, keyName, key);
        }
    }

    /**
     * Get all standard registry accounts
     */
    public static async getAllStandardRegistryAccounts(ref: AnyBlockType, countResult: boolean, userId: string | null): Promise<any[] | number> {
        if (ref.dryRun) {
            return (countResult) ? 0 : [];
        } else {
            if (countResult) {
                return (await PolicyUtils.users.getAllStandardRegistryAccounts(userId)).length;
            }
            return await PolicyUtils.users.getAllStandardRegistryAccounts(userId) as any;
        }
    }

    /**
     * Get Relationships
     * @param policyId
     * @param refId
     */
    public static async getRelationships(
        ref: AnyBlockType,
        policyId: string,
        refId: any
    ): Promise<VcDocumentCollection> {
        if (refId) {
            let documentRef: any = null;
            if (typeof (refId) === 'string') {
                documentRef = await ref.databaseServer.getVcDocument({
                    'policyId': { $eq: policyId },
                    $or: [
                        { 'document.credentialSubject.id': { $eq: refId } },
                        { 'document.credentialSubject.0.id': { $eq: refId } }
                    ]
                } as unknown as FilterQuery<VcDocumentCollection>);
            } else if (typeof (refId) === 'object') {
                const objectId = refId.id || refId._id;
                if (objectId) {
                    documentRef = await ref.databaseServer.getVcDocument(objectId);
                    if (documentRef && documentRef.policyId !== policyId) {
                        documentRef = null;
                    }
                } else {
                    const id = PolicyUtils.getSubjectId(refId);
                    documentRef = await ref.databaseServer.getVcDocument({
                        'policyId': { $eq: policyId },
                        'document.credentialSubject.id': { $eq: id }
                    } as FilterQuery<VcDocumentCollection>);
                }
            }
            if (!documentRef) {
                throw new Error('Invalid relationships');
            }
            return documentRef;
        } else {
            return null;
        }
    }

    /**
     * Get error message
     * @param error
     */
    public static getErrorMessage(error: string | Error | any): string {
        if (typeof error === 'string') {
            return error;
        } else if (error.message) {
            return error.message;
        } else if (error.error) {
            return error.error;
        } else if (error.name) {
            return error.name;
        } else {
            console.error(error);
            return 'Unidentified error';
        }
    }

    /**
     * Create Document
     * @param ref
     * @param owner
     * @param document
     */
    public static createPolicyDocument(
        ref: AnyBlockType,
        owner: PolicyUser,
        document: any
    ): IPolicyDocument {
        return {
            policyId: ref.policyId,
            tag: ref.tag,
            document,
            owner: owner.did,
            group: owner.group
        };
    }

    /**
     * Create DID Document
     * @param ref
     * @param owner
     * @param document
     */
    public static createDID(
        ref: AnyBlockType,
        owner: PolicyUser,
        document: HederaDidDocument
    ): IPolicyDocument {
        return {
            policyId: ref.policyId,
            tag: ref.tag,
            did: document.getDid(),
            document: document.getDocument(),
            owner: owner.did,
            group: owner.group,
            status: DidDocumentStatus.CREATE
        };
    }

    /**
     * Create VP Document
     * @param ref
     * @param owner
     * @param document
     */
    public static createVP(
        ref: AnyBlockType,
        owner: PolicyUser,
        document: VpDocument,
        recordActionId: string | null = null
    ): IPolicyDocument {
        return {
            policyId: ref.policyId,
            tag: ref.tag,
            hash: document.toCredentialHash(),
            document: document.toJsonTree(),
            owner: owner.did,
            group: owner.group,
            status: DocumentStatus.NEW,
            signature: DocumentSignature.NEW,
            recordActionId
        };
    }

    /**
     * Create VC Document
     * @param ref
     * @param owner
     * @param document
     */
    public static createUnsignedVC(
        ref: AnyBlockType, document: VcDocument,
        recordActionId: string | null = null

    ): IPolicyDocument {
        return {
            policyId: ref.policyId,
            tag: ref.tag,
            document: document.toJsonTree(),
            recordActionId
        };
    }

    /**
     * Create VC Document
     * @param ref
     * @param owner
     * @param document
     */
    public static createVC(
        ref: AnyBlockType,
        owner: PolicyUser,
        document: VcDocument,
        recordActionId: string | null = null
    ): IPolicyDocument {
        return {
            policyId: ref.policyId,
            tag: ref.tag,
            hash: document.toCredentialHash(),
            document: document.toJsonTree(),
            owner: owner.did,
            group: owner.group,
            hederaStatus: DocumentStatus.NEW,
            signature: DocumentSignature.NEW,
            recordActionId
        };
    }

    /**
     * Create VC Document
     * @param ref
     * @param document
     */
    public static async saveVC(
        ref: AnyBlockType,
        document: IPolicyDocument,
        userId: string | null
    ): Promise<IPolicyDocument> {
        await PolicyUtils.encryptVC(ref, document, userId);
        return await ref.databaseServer.saveVC(document);
    }

    /**
     * Create VC Document
     * @param ref
     * @param document
     */
    public static async updateVC(
        ref: AnyBlockType,
        document: VcDocumentCollection,
        userId: string | null
    ): Promise<IPolicyDocument> {
        await PolicyUtils.encryptVC(ref, document, userId);
        return await ref.databaseServer.updateVC(document);
    }

    /**
     * Create VC Document
     * @param ref
     * @param document
     */
    public static async saveDocumentState(
        ref: AnyBlockType,
        document: IPolicyDocument
    ): Promise<IPolicyDocument> {
        const state = { ...document };
        if (state.encryptedDocument) {
            delete state.document;
        }
        return await ref.databaseServer.saveDocumentState({
            documentId: document.id,
            document: state,
            policyId: ref.policyId
        });
    }

    public static needEncryptVC(document: IPolicyDocument): boolean {
        return document?.document?.proof?.type === SignatureType.BbsBlsSignature2020;
    }

    public static async encryptVC(
        ref: AnyBlockType,
        document: IPolicyDocument,
        userId: string | null
    ): Promise<IPolicyDocument> {
        if (PolicyUtils.needEncryptVC(document)) {
            const messageKey = await UserCredentials.loadMessageKeyOrPrivateKey(ref, document.owner, userId);
            const data = JSON.stringify(document.document);
            document.encryptedDocument = await EncryptVcHelper.encrypt(data, messageKey);
        }
        return document;
    }

    /**
     * Clone VC Document
     * @param ref
     * @param document
     */
    public static cloneVC(ref: AnyBlockType, document: IPolicyDocument): VcDocumentCollection {
        const clone = Object.assign({}, document);
        clone.policyId = ref.policyId;
        if (document.document) {
            clone.document = JSON.parse(JSON.stringify(document.document));
        }
        keepPreviewDocumentOrigins(document, clone);
        return clone as VcDocumentCollection;
    }

    /**
     * Update Document Ref
     * @param ref
     * @param owner
     * @param document
     */
    public static setDocumentRef(document: IPolicyDocument, ref: IPolicyDocument): IPolicyDocument {
        if (!document.relationships || !document.relationships.length) {
            document.relationships = null;
        }

        if (ref && ref.messageId) {
            document.relationships = [ref.messageId];
        }

        if (ref && ref.accounts) {
            document.accounts = Object.assign({}, ref.accounts, document.accounts);
        }

        if (ref && ref.tokens) {
            document.tokens = Object.assign({}, ref.tokens, document.tokens);
        }

        return document;
    }

    /**
     * Get Group VC by User
     * @param ref
     * @param user
     */
    public static async getGroupContext(ref: AnyBlockType, user: PolicyUser): Promise<any> {
        const policyGroups = PolicyUtils.getGroupTemplates<any>(ref);
        if (policyGroups.length === 0) {
            return null;
        }
        const group = await ref.databaseServer.getUserInGroup(ref.policyId, user.did, user.group);
        if (group && group.messageId) {
            const groupSchema = await PolicyUtils.loadSchemaByType(ref, SchemaEntity.ISSUER);
            return {
                groupId: group.messageId,
                context: groupSchema.contextURL,
                type: groupSchema.name
            }
        }
        return null;
    }

    /**
     * Get document issuer (DID)
     * @param document
     */
    public static getDocumentIssuer(document: any): string {
        if (document && document.issuer) {
            if (typeof document.issuer === 'string') {
                return document.issuer;
            } else {
                return document.issuer.id || null;
            }
        } else {
            return null
        }
    }

    /**
     * Load schema by type
     * @param ref
     * @param type
     */
    public static async loadSchemaByType(ref: AnyBlockType, type: SchemaEntity): Promise<SchemaCollection> {
        return await ref.components.loadSchemaByType(type);
    }

    /**
     * Load schema by id
     * @param ref
     * @param type
     */
    public static async loadSchemaByID(ref: AnyBlockType, id: string): Promise<SchemaCollection> {
        return await ref.components.loadSchemaByID(id);
    }

    /**
     * Load schema by id
     * @param ref
     * @param uuid
     */
    public static async getArtifactFile(ref: AnyBlockType, uuid: string): Promise<string> {
        if (!uuid) {
            throw new Error(`File does not exist`);
        }
        const file = await ref.components.loadArtifactByID(uuid);
        if (typeof file === 'string') {
            return file;
        } else {
            throw new Error(`File does not exist`);
        }
    }

    /**
     * Load token template by name
     * @param ref
     * @param name
     */
    public static getTokenTemplate<T>(ref: AnyBlockType, name: any): T {
        return ref.components.getTokenTemplate<T>(name);
    }

    /**
     * Find Group Template
     * @param ref
     * @param name
     */
    public static getGroupTemplate<T>(ref: AnyBlockType, name: string): T {
        return ref.components.getGroupTemplate<T>(name);
    }

    /**
     * Get Group Templates
     * @param ref
     * @param name
     */
    public static getGroupTemplates<T>(ref: AnyBlockType): T[] {
        return ref.components.getGroupTemplates<T>();
    }

    /**
     * Find Role Template
     * @param ref
     * @param name
     */
    public static getRoleTemplate<T>(ref: AnyBlockType, name: string): T {
        return ref.components.getRoleTemplate<T>(name);
    }

    public static getQueryFilter(key: string, value: any) {
        const queryKey = String(key)
            .replace('document.credentialSubject.0', 'firstCredentialSubject')
            .replace('document.verifiableCredential.0.credentialSubject.0', 'firstCredentialSubject')
            .replace('document.verifiableCredential.0', 'firstVerifiableCredential');

        let queryOperation: string = '$eq';
        let queryValue: any = value;
        if (typeof value === 'object') {
            [queryOperation, queryValue] = Object.entries(value)[0];
        }

        //Check number value
        const numberValue = PolicyUtils.parseQueryNumberValue(queryValue);
        if (numberValue) {
            if (queryOperation === '$nin') {
                return {
                    $and: [
                        { $not: { $in: [`\$${queryKey}`, numberValue[0]] } },
                        { $not: { $in: [`\$${queryKey}`, numberValue[1]] } }
                    ]
                }
            } else if (queryOperation === '$ne') {
                return {
                    $and: [
                        { [`${queryOperation}`]: [`\$${queryKey}`, numberValue[0]] },
                        { [`${queryOperation}`]: [`\$${queryKey}`, numberValue[1]] }
                    ]
                }
            } else {
                return {
                    $or: [
                        { [`${queryOperation}`]: [`\$${queryKey}`, numberValue[0]] },
                        { [`${queryOperation}`]: [`\$${queryKey}`, numberValue[1]] }
                    ]
                }
            }
        } else {
            if (queryOperation === '$nin') {
                return { $not: { $in: [`\$${queryKey}`, queryValue] } }
            } else {
                return { [`${queryOperation}`]: [`\$${queryKey}`, queryValue] };
            }
        }
    }

    public static parseQueryNumberValue(value: any) {
        if (Array.isArray(value)) {
            if (value.length) {
                const stringValue: string[] = [];
                const numberValue: number[] = [];
                for (const v of value) {
                    if (isNaN(v)) {
                        return null;
                    } else {
                        stringValue.push(String(v));
                        numberValue.push(Number(v));
                    }
                }
                return [stringValue, numberValue];
            } else {
                return null;
            }
        } else {
            if (isNaN(value)) {
                return null;
            } else {
                return [String(value), Number(value)];
            }
        }
    }

    public static parseQuery(type: string, value: string) {
        let queryType: QueryType;
        let queryValue: any;
        if (type === 'user_defined') {
            const [userType, userValue] = PolicyUtils.parseFilterValue(value);
            queryType = userType;
            queryValue = PolicyUtils.getQueryValue(queryType, userValue);
        } else {
            queryType = type as QueryType;
            queryValue = PolicyUtils.getQueryValue(queryType, value);
        }
        const queryExpression = PolicyUtils.getQueryExpression(queryType, queryValue);
        return {
            type: queryType,
            value: queryValue,
            expression: queryExpression
        }
    }

    public static parseFilterValue(value: string): [QueryType, string] {
        if (typeof value === 'string') {
            if (value.startsWith('eq:')) {
                return [QueryType.eq, value.substring('eq'.length + 1)];
            }
            if (value.startsWith('ne:')) {
                return [QueryType.ne, value.substring('ne'.length + 1)];
            }
            if (value.startsWith('in:')) {
                return [QueryType.in, value.substring('in'.length + 1)];
            }
            if (value.startsWith('nin:')) {
                return [QueryType.nin, value.substring('nin'.length + 1)];
            }
            if (value.startsWith('gt:')) {
                return [QueryType.gt, value.substring('gt'.length + 1)];
            }
            if (value.startsWith('gte:')) {
                return [QueryType.gte, value.substring('gte'.length + 1)];
            }
            if (value.startsWith('lt:')) {
                return [QueryType.lt, value.substring('lt'.length + 1)];
            }
            if (value.startsWith('lte:')) {
                return [QueryType.lte, value.substring('lte'.length + 1)];
            }
            if (value.startsWith('regex:')) {
                return [QueryType.regex, value.substring('regex'.length + 1)];
            }
        }
        return [null, value];
    }

    public static getQueryValue(queryType: QueryType, value: any): any {
        if (typeof value === 'number') {
            value = String(value);
        }
        if (typeof value !== 'string') {
            return null;
        }
        switch (queryType) {
            case QueryType.eq:
                return value;
            case QueryType.ne:
                return value;
            case QueryType.in:
                return value.split(',');
            case QueryType.nin:
                return value.split(',');
            case QueryType.gt:
                return value;
            case QueryType.gte:
                return value;
            case QueryType.lt:
                return value;
            case QueryType.lte:
                return value;
            case QueryType.regex:
                return '.*' + value + '.*'
            default:
                return null;
        }
    }

    public static getQueryExpression(queryType: QueryType, value: any): any {
        if (value === null || value === undefined) {
            return null;
        }
        switch (queryType) {
            case QueryType.eq:
                return { $eq: value }
            case QueryType.ne:
                return { $ne: value }
            case QueryType.in:
                return { $in: value }
            case QueryType.nin:
                return { $nin: value }
            case QueryType.gt:
                return { $gt: value }
            case QueryType.gte:
                return { $gte: value }
            case QueryType.lt:
                return { $lt: value }
            case QueryType.lte:
                return { $lte: value }
            case QueryType.regex:
                return { $regex: value }
            default:
                return null;
        }
    }

    /**
     * Add Guardian version to Credential Subject
     * @param credentialSubject
     * @param schema
     */
    public static setGuardianVersion(credentialSubject: any, schema: ISchema): void {
        if (SchemaConverterUtils.versionCompare(schema.codeVersion, '1.1.0') > 0) {
            credentialSubject.guardianVersion = guardianVersion;
        }
    }

    public static setReadOnlyDefaultFields(
        fields: SchemaField[] | undefined,
        document: unknown,
        conditions?: SchemaCondition[],
        schema?: Pick<Schema, 'document' | 'arrayDependencies'>
    ): ReadOnlyDefaults | undefined {
        const hasLockedField = (scope: SchemaField[]): boolean =>
            (scope || []).some(field => SchemaHelper.isDefaultReadOnly(field) || (field.isRef && hasLockedField(field.fields)));
        if (!hasLockedField(fields)) {
            return;
        }

        const targets: ReadOnlyDefaultTarget[] = [];
        let hasConditions = !!conditions?.length;
        const collect = (scope: SchemaField[], node: unknown, prefix: string[]): void => {
            if (!node || typeof node !== 'object' || Array.isArray(node)) {
                return;
            }
            for (const field of scope || []) {
                if (SchemaHelper.isDefaultReadOnly(field)) {
                    targets.push({ field, parent: node, path: [...prefix, field.name] });
                } else if (field.isRef) {
                    const value = ownValue(node, field.name);
                    const path = [...prefix, field.name];
                    hasConditions ||= !!field.conditions?.length;
                    if (Array.isArray(value)) {
                        for (let index = 0; index < value.length; index++) {
                            collect(field.fields, ownValue(value, index), [...path, String(index)]);
                        }
                    } else {
                        collect(field.fields, value, path);
                    }
                }
            }
        };
        collect(fields, document, []);

        const originals = new WeakMap<object, Map<string, { present: boolean; value: unknown }>>();
        const lockedNames = new WeakMap<object, Set<string>>();
        for (const { field, parent } of targets) {
            const names = lockedNames.get(parent) || new Set<string>();
            names.add(field.name);
            lockedNames.set(parent, names);
        }
        const links = schema
            ? SchemaHelper.collectArrayDependencies(schema.document, schema.arrayDependencies)
                .filter(link => Array.isArray(link?.on) && Array.isArray(link.field) &&
                    Array.isArray(link.valueMappings) && link.valueMappings.length > 0)
            : [];
        const convertedDefaults = new Map<SchemaField, unknown>();
        const validateDefault = createReadOnlyDefaultValidator();
        const readDefault = (field: SchemaField): unknown => {
            if (!convertedDefaults.has(field)) {
                convertedDefaults.set(field, SchemaHelper.getReadOnlyDefaultValue(field, validateDefault));
            }
            return convertedDefaults.get(field);
        };
        const saveOriginal = (parent: object, name: string): void => {
            let saved = originals.get(parent);
            if (!saved) {
                saved = new Map();
                originals.set(parent, saved);
            }
            if (!saved.has(name)) {
                saved.set(name, { present: Object.hasOwn(parent, name), value: ownValue(parent, name) });
            }
        };
        const restoreOriginal = (parent: object, name: string): boolean => {
            const saved = originals.get(parent);
            const original = saved?.get(name);
            if (!original) {
                return false;
            }
            if (original.present) {
                writeOwnValue(parent, name, original.value);
            } else {
                Reflect.deleteProperty(parent, name);
            }
            saved.delete(name);
            return true;
        };
        const readPath = (root: unknown, path: string[]): unknown => {
            let node = root;
            for (const part of path) {
                if (!node || typeof node !== 'object') {
                    return undefined;
                }
                node = ownValue(node, part);
            }
            return node;
        };
        const collectLinkTargets = (): Map<string, ReadOnlyLinkTarget[]> => {
            const outgoing = new Map<string, ReadOnlyLinkTarget[]>();
            for (const link of links) {
                const from = readPath(document, link.on);
                const to = readPath(document, link.field);
                if (!Array.isArray(from) || !Array.isArray(to)) {
                    continue;
                }
                const length = Math.min(from.length, to.length);
                for (let index = 0; index < length; index++) {
                    const sourceRow = ownValue(from, index);
                    if (!sourceRow || typeof sourceRow !== 'object') {
                        continue;
                    }
                    const row = String(index);
                    for (const mapping of link.valueMappings) {
                        if (!Array.isArray(mapping?.source) || !mapping.source.length ||
                            !Array.isArray(mapping.target) || !mapping.target.length) {
                            continue;
                        }
                        const path = [...link.field, row, ...mapping.target];
                        const parent = readPath(document, path.slice(0, -1));
                        if (!parent || typeof parent !== 'object' || Array.isArray(parent)) {
                            continue;
                        }
                        const key = JSON.stringify([...link.on, row, ...mapping.source]);
                        const target = { parent, path, name: path.at(-1) };
                        const destinations = outgoing.get(key);
                        if (destinations) {
                            destinations.push(target);
                        } else {
                            outgoing.set(key, [target]);
                        }
                    }
                }
            }
            return outgoing;
        };
        let linkedWrites = new Map<string, ReadOnlyLinkWrite>();
        const synchronizeLinks = (
            outgoing: Map<string, ReadOnlyLinkTarget[]>,
            lockedPaths: Set<string>,
            enforced: Set<ReadOnlyDefaultTarget>,
            visible: (path: string[]) => boolean
        ): boolean => {
            const reachable = new Map<string, unknown>();
            for (const { field, path } of enforced) {
                reachable.set(JSON.stringify(path), readDefault(field));
            }
            const active = new Map<string, ReadOnlyLinkWrite>();
            for (const [key, value] of reachable) {
                for (const target of outgoing.get(key) || []) {
                    const targetKey = JSON.stringify(target.path);
                    if (lockedPaths.has(targetKey) || reachable.has(targetKey) || !visible(target.path)) {
                        continue;
                    }
                    reachable.set(targetKey, value);
                    active.set(targetKey, { target, value });
                }
            }

            let changed = false;
            for (const [key, { target }] of linkedWrites) {
                if (active.get(key)?.target.parent !== target.parent) {
                    restoreOriginal(target.parent, target.name);
                    changed = true;
                }
            }
            for (const [key, { target, value }] of active) {
                const previous = linkedWrites.get(key);
                changed ||= !previous || previous.target.parent !== target.parent || !Object.is(previous.value, value);
                saveOriginal(target.parent, target.name);
                writeOwnValue(target.parent, target.name, structuredClone(value));
            }
            linkedWrites = active;
            return changed;
        };
        const apply = (source?: object, includeDiscoveredDefaults = false): void => {
            const enforced = new Set<ReadOnlyDefaultTarget>();
            const outgoing = links.length ? collectLinkTargets() : null;
            const lockedPaths = outgoing && new Set(targets.map(({ path }) => JSON.stringify(path)));
            const linkedTargetCount = outgoing ? [...outgoing.values()].reduce((count, next) => count + next.length, 0) : 0;
            const maxPasses = targets.length + linkedTargetCount;
            for (let pass = 0; pass <= maxPasses; pass++) {
                const unavailable = hasConditions
                    ? new Set(withSubmittedTableValues(document, () => collectPreviewUnavailablePaths(fields, conditions, document)))
                    : null;
                const visible = (path: string[]): boolean =>
                    !unavailable || !path.some((_, index) => unavailable.has(path.slice(0, index + 1).join('.')));
                let changed = false;
                for (const target of targets) {
                    const { field, parent, path } = target;
                    const { name } = field;
                    if (visible(path)) {
                        if (!enforced.has(target)) {
                            saveOriginal(parent, name);
                            writeOwnValue(parent, name, structuredClone(readDefault(field)));
                            enforced.add(target);
                            changed = true;
                        }
                    } else if (restoreOriginal(parent, name)) {
                        enforced.delete(target);
                        changed = true;
                    }
                }
                if (outgoing && (outgoing.size || linkedWrites.size)) {
                    changed = synchronizeLinks(outgoing, lockedPaths, enforced, visible) || changed;
                }
                if (!changed || !hasConditions) {
                    break;
                }
            }
            if (source) {
                for (const { field, path } of enforced) {
                    let parent: unknown = source;
                    let current: unknown = document;
                    for (const part of path.slice(0, -1)) {
                        if (!parent || typeof parent !== 'object' || !current || typeof current !== 'object') {
                            parent = undefined;
                            break;
                        }
                        current = ownValue(current, part);
                        if (!current || typeof current !== 'object') {
                            parent = undefined;
                            break;
                        }
                        if (includeDiscoveredDefaults && !Object.hasOwn(parent, part)) {
                            writeOwnValue(parent, part, Array.isArray(current) ? [] : {});
                        }
                        parent = ownValue(parent, part);
                    }
                    if (parent && typeof parent === 'object' && !Array.isArray(parent)) {
                        writeOwnValue(parent, field.name, structuredClone(readDefault(field)));
                    }
                }
                for (const { target, value } of linkedWrites.values()) {
                    const parent = readPath(source, target.path.slice(0, -1));
                    if (parent && typeof parent === 'object' && !Array.isArray(parent)) {
                        writeOwnValue(parent, target.name, structuredClone(value));
                    }
                }
            }
        };
        const refresh = (source?: object, includeDiscoveredDefaults = false): void => {
            targets.length = 0;
            collect(fields, document, []);
            if (targets.length || linkedWrites.size) {
                apply(source, includeDiscoveredDefaults);
            }
        };
        if (targets.length) { apply(); }
        return {
            refresh,
            isLockedField: (parent, name) => lockedNames.get(parent)?.has(name) || originals.get(parent)?.has(name) || false,
            finish: refresh
        };
    }

    public static setAutoCalculateFields(schema: Schema, document: any, beforeFormula?: () => void): void {
        PolicyUtils.autoCalculateFields(schema.fields, document, beforeFormula);
    }

    private static autoCalculateFields(fields: SchemaField[], document: any, beforeFormula?: () => void): any {
        if (!document || typeof document !== 'object' || Array.isArray(document)) {
            return;
        }
        for (const field of fields) {
            if (field.isRef) {
                const child = ownValue(document, field.name);
                if (Array.isArray(child)) {
                    for (let index = 0; index < child.length; index++) {
                        PolicyUtils.autoCalculateFields(field.fields, ownValue(child, index), beforeFormula);
                    }
                } else {
                    PolicyUtils.autoCalculateFields(field.fields, child, beforeFormula);
                }
            } else if (field.autocalculate) {
                beforeFormula?.();
                const result = PolicyUtils.autoCalculateField(field, document);
                if (result === undefined) {
                    delete document[field.name];
                } else {
                    writeOwnValue(document, field.name, result);
                }
            }
        }
    }

    public static autoCalculateField(field: SchemaField, document: any, compile: (name: string, body: string) => Function = Function): any {
        try {
            const func = compile('table', `with (this) { return ${field.expression} }`);

            const table = buildTableHelper();

            return func.apply(document, [table]);
        } catch (error) {
            throw Error(`Invalid expression: ${field.path}`);
        }
    }

    private static async loadUser(
        did: string,
        ref: AnyBlockType | null,
        userId: string | null
    ): Promise<IAuthUser> {
        if (ref && ref.dryRun) {
            return ref.components.getVirtualUser(did);
        } else {
            return PolicyUtils.users.getUserById(did, userId);
        }
    }

    private static async loadRelayerAccountKey(
        did: string,
        relayerAccount: string,
        ref: AnyBlockType | null,
        userId: string | null
    ): Promise<string | null> {
        if (ref && ref.dryRun) {
            return ref.databaseServer.getVirtualKey(did, `${did}/${relayerAccount}`);
        } else {
            return PolicyUtils.walletHelper.getUserKey(did, KeyType.RELAYER_ACCOUNT, `${did}/${relayerAccount}`, userId);
        }
    }

    private static async loadHederaKey(
        did: string,
        ref: AnyBlockType | null,
        userId: string | null
    ): Promise<string | null> {
        if (ref && ref.dryRun) {
            return ref.databaseServer.getVirtualKey(did, did);
        } else {
            return PolicyUtils.walletHelper.getUserKey(did, KeyType.KEY, did, userId);
        }
    }

    public static async loadRelayerAccount(
        did: string,
        relayerAccount: string,
        ref: AnyBlockType | null,
        userId: string | null
    ) {
        const userFull = await PolicyUtils.loadUser(did, ref, userId);
        const hederaAccountId: string = userFull?.hederaAccountId;
        if (relayerAccount && relayerAccount !== hederaAccountId) {
            const relayerAccountKey = await PolicyUtils.loadRelayerAccountKey(did, relayerAccount, ref, userId);
            return {
                location: userFull.location,
                hederaAccountId: relayerAccount,
                hederaAccountKey: relayerAccountKey
            }
        } else {
            const hederaKey = await PolicyUtils.loadHederaKey(did, ref, userId);
            return {
                location: userFull.location,
                hederaAccountId,
                hederaAccountKey: hederaKey,
            }
        }
    }

    public static async getRelayerAccountAndOwner(
        ref: AnyBlockType,
        user: PolicyUser,
        relayerAccount: string | null | undefined,
        documentRef: IPolicyDocument,
        inherit: boolean,
    ): Promise<[string, PolicyUser]> {
        try {
            let account: string;
            let owner: PolicyUser;
            if (ref.dryRun) {
                account = await PolicyUtils.getUserRelayerAccount(ref, user.did, null, user.userId);
                owner = user;
                return [account, owner];
            } else if (relayerAccount) {
                account = relayerAccount;
                owner = user;
                return [account, owner];
            } else if (documentRef) {
                if (inherit) {
                    account = await PolicyUtils.getDocumentRelayerAccount(ref, documentRef, user.userId);
                    if (documentRef.owner === user.did) {
                        owner = user;
                    } else {
                        owner = await PolicyUtils.getPolicyUser(ref, documentRef.owner, documentRef.group, user.userId);
                    }
                    return [account, owner];
                } else {
                    account = await PolicyUtils.getUserRelayerAccount(ref, user.did, null, user.userId);
                    owner = user;
                    return [account, owner];
                }
            } else {
                account = await PolicyUtils.getUserRelayerAccount(ref, user.did, null, user.userId);
                owner = user;
                return [account, owner];
            }
        } catch (error) {
            throw Error(`Invalid relayer account.`);
        }
    }

    public static async checkAccountBalance(
        ref: AnyBlockType,
        relayerAccount?: string | any,
        userId?: string
    ) {
        try {
            if (relayerAccount) {
                const workers = new Workers();
                const info = await workers.addNonRetryableTask({
                    type: WorkerTaskType.GET_ACCOUNT_INFO_REST,
                    data: {
                        hederaAccountId: typeof relayerAccount === 'string' ? relayerAccount : relayerAccount?.account,
                        payload: { userId }
                    }
                }, {
                    priority: 20,
                    dryRun: ref.dryRun,
                    mockId: ref.mockId
                });
                return (info.balance / 100000000) > 1;
            }
            return true;
        } catch (error) {
            return null;
        }
    }

    /**
     * Get block tags
     * @param ref
     */
    public static async getBlockTags(ref: AnyBlockType): Promise<any[]> {
        const target = ref.policyId;
        const filter: any = {
            localTarget: target,
            entity: TagType.PolicyBlock,
            linkedItems: { $in: [ref.uuid] }
        }
        const tags = await ref.databaseServer.getTags(filter);
        return tags.map(({ _id, ...rest }) => rest);
    }
    /**
     * Set document tags
     * @param document
     * @param tags
     */
    public static setDocumentTags(document: IPolicyDocument, tags: Tag[]) {
        if (!document?.document || !tags || tags.length <= 0) {
            return;
        }
        document.document.tags = document.document.tags || [];
        for (const tag of tags) {
            if (!tag.inheritTags) {
                continue;
            }
            if (document.document.tags.some(item => item.messageId === tag.messageId)) {
                continue;
            }
            const shortTag = {
                name: tag.name,
                description: tag.description,
                owner: tag.owner,
                target: tag.target,
                topicId: tag.topicId,
                messageId: tag.messageId,
                inheritTags: tag.inheritTags || false
            }
            document.document.tags.push(shortTag);
        }
    }

    public static async findRelationships(
        ref: AnyBlockType,
        target: IPolicyDocument
    ): Promise<IPolicyDocument[]> {
        const owner = target.owner;
        const map = new Map<string, IPolicyDocument>();
        if (target.messageId) {
            map.set(target.messageId, null);
        }
        if (Array.isArray(target.relationships)) {
            for (const messageId of target.relationships) {
                await PolicyUtils._findRelationships(ref, ref.policyId, messageId, owner, map);
            }
        }
        map.delete(target.messageId);

        const result: IPolicyDocument[] = [];
        for (const doc of map.values()) {
            result.push(doc)
        }

        return result.sort((a, b) => a.messageId > b.messageId ? 1 : -1);
    }

    private static async _findRelationships(
        ref: AnyBlockType,
        policyId: string,
        messageId: string,
        owner: string,
        map: Map<string, IPolicyDocument>
    ) {
        if (map.has(messageId)) {
            return;
        }
        const vc = await ref.databaseServer.getVcDocument({
            policyId,
            owner,
            messageId
        });
        if (!vc) {
            return;
        }

        map.set(messageId, vc);
        if (Array.isArray(vc.relationships)) {
            for (const id of vc.relationships) {
                await PolicyUtils._findRelationships(ref, policyId, id, owner, map);
            }
        }
    }

    public static deepAssign(target, ...sources) {
        if (target === null) {
            throw new TypeError('Cannot convert undefined or null to object');
        }

        const isObject = (obj) =>
            obj && typeof obj === 'object' && !Array.isArray(obj);

        for (const source of sources) {
            if (!isObject(source) && !Array.isArray(source)) {
                continue;
            }

            for (const key of Object.keys(source)) {
            const value = source[key];

            if (Array.isArray(value)) {
                target[key] = value.map((item) =>
                isObject(item) ? PolicyUtils.deepAssign({}, item) : item
                );
            } else if (isObject(value)) {
                if (!isObject(target[key])) {
                target[key] = {};
                }
                PolicyUtils.deepAssign(target[key], value);
            } else {
                target[key] = value;
            }
            }
        }

        return target;
    }

    /**
     * Get integration credentials for a user and service type.
     * Priority: policyId-specific first, then global (null policyId).
     * Returns the service token (see `extractIntegrationToken`) or null if not found.
     */
    public static async getIntegrationUserCredentials(
        ref: AnyBlockType,
        user: PolicyUser,
        serviceType: string
    ): Promise<string | null> {
        if (!user || !user.did) {
            return null;
        }

        const dryRun = !!ref.dryRun;

        // Precedence: user+policy → user+global → SR+policy → SR+global
        const lookups = [
            { ownerId: user.did, policyId: ref.policyId },
            { ownerId: user.did, policyId: null },
            { ownerId: ref.policyOwner, policyId: ref.policyId },
            { ownerId: ref.policyOwner, policyId: null },
        ];

        let record: any = null;
        for (const { ownerId, policyId } of lookups) {
            record = await ref.databaseServer.getExternalCredential({ ownerId, serviceType, policyId, dryRun });
            if (record) {
                break;
            }
        }

        if (!record) {
            return null;
        }

        // Get secret key from Wallet
        try {
            const keyPath = `${record.serviceType}/${record.policyId || 'global'}/${record.dryRun ? 'dryrun' : 'production'}`;
            const token = await PolicyUtils.getAccountKey(
                ref, record.ownerId, KeyType.INTEGRATION_KEY, keyPath, user.userId
            );
            return PolicyUtils.extractIntegrationToken(serviceType, token);
        } catch (e) {
            return null;
        }
    }

    /**
     * Get the token of a service from the value stored in the wallet.
     * The credential service stores the credential fields as a JSON object
     * (`{"bearerToken": "..."}`); the token is the first field of the service schema.
     * A value that is not a JSON object is a plain token and is returned as it is.
     * @param serviceType
     * @param raw
     */
    private static extractIntegrationToken(serviceType: string, raw: string | null): string | null {
        if (!raw) {
            return null;
        }

        let fields: any;
        try {
            fields = JSON.parse(raw);
        } catch (e) {
            return raw;
        }
        if (!fields || typeof fields !== 'object' || Array.isArray(fields)) {
            return raw;
        }

        const schema = SERVICE_CREDENTIAL_SCHEMAS.find(s => s.serviceType === serviceType);
        if (!schema) {
            return raw;
        }
        const token = fields[schema.fields[0].name];
        return (typeof token === 'string' && token) || null;
    }
}
