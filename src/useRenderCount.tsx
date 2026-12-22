import { useEffect, useRef } from 'react';
import { enabled } from './environment.js';
// Legacy display only. Do not use this estimate for budgets.
/**
 * Display an estimated update count in a fixture. Use the Profiler for commit assertions.
 * @param initialCount First displayed value, defaulting to one.
 * @returns A count advanced after Effects run.
 */
export default function useRenderCount(initialCount = 1) {
    const count = useRef(initialCount);
    const render = {};
    const last = useRef<object | null>(null);
    useEffect(() => {
        if (enabled && last.current !== render) {
            count.current++;
            last.current = render;
        }
    });
    return count.current;
}
