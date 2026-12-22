import { useRef, useEffect } from 'react';
import { enabled } from './environment.js';
import { diffDependencies, type Comparison, type Change } from './diff.js';
export type Changes<T> = {
    [K in keyof T]?: { from: T[K] | undefined; to: T[K] | undefined };
};
type Options = {
    compare?: Comparison;
    warnAfter?: number;
    enabled?: boolean;
    onChange?: (changes: Change[]) => void;
};

function useChanges<T extends object>(
    deps: T,
    active: boolean,
    compare: Comparison,
    handle: (changes: Change[], previous: T, update: number) => void,
) {
    const ref = useRef<{ deps: T; updates: number } | null>(null);
    useEffect(() => {
        if (!enabled || !active) {
            ref.current = null;
            return;
        }
        const prev = ref.current;
        const snapshot = { ...deps };
        const changes = prev
            ? diffDependencies(prev.deps, snapshot, compare)
            : [];
        const updates = (prev?.updates ?? 0) + (changes.length ? 1 : 0);
        ref.current = { deps: snapshot, updates };
        if (!prev) return;
        if (changes.length) handle(changes, prev.deps, updates);
    });
}
export function useDependencyMonitor<T extends object>(
    name: string,
    deps: T,
    options: Options = {},
) {
    useChanges(
        deps,
        options.enabled ?? true,
        options.compare ?? 'identity',
        (changes, _, update) => {
            if (options.onChange) options.onChange(changes);
            else if (update >= (options.warnAfter ?? 1))
                console.info('[' + name + ']', changes);
        },
    );
}
export const useWhyDidYouRender = useDependencyMonitor;
export default function useWhichDepChanged<T extends object>(
    dependencies: T,
    onChange?: (changes: Changes<T>) => void,
) {
    useChanges(dependencies, true, 'identity', (changes, before) => {
        const values = Object.fromEntries(
            changes.map(({ key }) => [
                key,
                {
                    from: Object.hasOwn(before, key)
                        ? before[key as keyof T]
                        : undefined,
                    to: Object.hasOwn(dependencies, key)
                        ? dependencies[key as keyof T]
                        : undefined,
                },
            ]),
        ) as Changes<T>;
        if (onChange) onChange(values);
        else console.log('[useWhichDepChanged]', values);
    });
}
