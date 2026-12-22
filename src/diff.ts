export type Comparison =
    | 'identity'
    | 'deep'
    | ((previous: unknown, current: unknown, key: string) => boolean);
export type Change = {
    key: string;
    kind:
        | 'added'
        | 'removed'
        | 'value'
        | 'function'
        | 'reference'
        | 'equivalent'
        | 'different';
};
const object = (x: unknown): x is Record<string, unknown> =>
    x !== null && typeof x === 'object';

// Compare plain data only. Preserve graph topology and bail out on deep nesting.
function equal(
    a: unknown,
    b: unknown,
    left = new WeakMap(),
    right = new WeakMap(),
    depth = 0,
): boolean {
    if (Object.is(a, b)) return true;
    if (!object(a) || !object(b) || depth > 64) return false;
    if (left.has(a) || right.has(b))
        return left.get(a) === b && right.get(b) === a;
    const proto = Object.getPrototypeOf(a);
    if (proto !== Object.getPrototypeOf(b)) return false;
    if (Array.isArray(a)) {
        if (!Array.isArray(b) || a.length !== b.length) return false;
    } else if (proto !== Object.prototype && proto !== null) return false;
    left.set(a, b);
    right.set(b, a);
    const keys = Object.keys(a);
    return (
        keys.length === Object.keys(b).length &&
        keys.every(
            (k) =>
                Object.hasOwn(b, k) &&
                equal(a[k], b[k], left, right, depth + 1),
        )
    );
}

export function diffDependencies(
    before: object,
    after: object,
    compare: Comparison = 'identity',
): Change[] {
    const changes: Change[] = [];
    for (const key of new Set([
        ...Object.keys(before),
        ...Object.keys(after),
    ])) {
        const a = (before as Record<string, unknown>)[key],
            b = (after as Record<string, unknown>)[key];
        let kind: Change['kind'];
        if (!Object.hasOwn(before, key)) kind = 'added';
        else if (!Object.hasOwn(after, key)) kind = 'removed';
        else if (Object.is(a, b)) continue;
        else if (typeof a === 'function' && typeof b === 'function')
            kind = 'function';
        else if (object(a) && object(b)) {
            if (compare === 'identity') kind = 'reference';
            else
                kind = (compare === 'deep' ? equal(a, b) : compare(a, b, key))
                    ? 'equivalent'
                    : 'different';
        } else kind = 'value';
        changes.push({ key, kind });
    }
    return changes;
}
