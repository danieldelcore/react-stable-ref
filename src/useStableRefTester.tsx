import { useEffect, useState } from 'react';
import { enabled } from './environment.js';
/**
 * Reproduce unrelated parent updates in a test fixture.
 * @param options Defaults to ten iterations, 100 ms apart, with autoStart disabled.
 * @returns Call step() for a single update or start() and stop() for timed updates. reset() clears count and stops the timer. running reports timer activity.
 */
export function useRenderStressTest({
    interval = 100,
    iterations = 10,
    autoStart = false,
}: { interval?: number; iterations?: number; autoStart?: boolean } = {}) {
    const [count, setCount] = useState(0);
    const [playing, setPlaying] = useState(enabled && autoStart);
    const limit = Number.isSafeInteger(iterations)
        ? Math.max(0, iterations)
        : 0;
    const running = enabled && playing && count < limit;
    useEffect(() => {
        if (!running) return;
        const id = setTimeout(
            () => setCount((n) => Math.min(limit, n + 1)),
            Math.max(0, interval),
        );
        return () => clearTimeout(id);
    }, [running, count, interval, limit]);
    return {
        count,
        running,
        start: () => enabled && setPlaying(true),
        stop: () => setPlaying(false),
        step: () => enabled && setCount((n) => Math.min(limit, n + 1)),
        reset: () => {
            setPlaying(false);
            setCount(0);
        },
    };
}
/**
 * Automatically schedule up to ten updates in a legacy test fixture.
 * @param timeout Delay between steps in milliseconds. Defaults to 1000.
 * @returns Number of steps requested. React may batch multiple updates.
 */
export default function useStableRefTester(timeout = 1000) {
    return useRenderStressTest({
        interval: timeout,
        iterations: 10,
        autoStart: true,
    }).count;
}
