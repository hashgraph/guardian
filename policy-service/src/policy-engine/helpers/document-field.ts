/** Read a submitted data property without consulting the object's prototype. */
export function ownValue(node: object, key: PropertyKey): unknown {
    return Object.getOwnPropertyDescriptor(node, key)?.value;
}

/** Keep existing property attributes, including a sealed field's writable value. */
export function writeOwnValue(node: object, key: PropertyKey, value: unknown): void {
    if (Object.hasOwn(node, key)) {
        Object.defineProperty(node, key, { value });
    } else {
        Object.defineProperty(node, key, { value, enumerable: true, writable: true, configurable: true });
    }
}
