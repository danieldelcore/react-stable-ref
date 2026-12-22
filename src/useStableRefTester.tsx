import { useEffect, useState } from 'react';
import { enabled } from './environment.js';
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
export default function useStableRefTester(timeout = 1000) {
    return useRenderStressTest({
        interval: timeout,
        iterations: 10,
        autoStart: true,
    }).count;
}
