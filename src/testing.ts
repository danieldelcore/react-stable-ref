import { renderHook } from '@testing-library/react/pure.js';
import { diffDependencies } from './diff.js';
import type { Tracker } from './tracker.js';
export { createRenderTracker } from './tracker.js';
export function expectStable<T>(before: T, after: T) {
    if (Object.is(before, after)) return;
    const details =
        before &&
        after &&
        typeof before === 'object' &&
        typeof after === 'object'
            ? diffDependencies(before, after)
                  .map(({ key, kind }) => key + ' (' + kind + ')')
                  .join(', ')
            : '';
    throw new Error(
        'Expected stable identity' +
            (details ? '. Changed fields: ' + details : ''),
    );
}
export function expectHook<T>(hook: () => T) {
    return {
        rerender(times = 1) {
            if (!Number.isSafeInteger(times) || times < 1)
                throw new RangeError('Expected a positive rerender count');
            return {
                toRemainStable() {
                    const view = renderHook(hook);
                    try {
                        const initial = view.result.current;
                        for (let i = 0; i < times; i++) {
                            view.rerender();
                            expectStable(initial, view.result.current);
                        }
                    } finally {
                        view.unmount();
                    }
                },
            };
        },
    };
}
export const matchers = {
    toHaveCommittedAtMost(tracker: Tracker, limit: number) {
        const { commits, name } = tracker.getReport();
        const pass = commits > 0 && commits <= limit;
        return {
            pass,
            message: () =>
                commits === 0
                    ? 'No commits measured for ' + name
                    : name +
                      ' committed ' +
                      commits +
                      ' times. Expected ' +
                      (pass ? 'more than ' : 'at most ') +
                      limit,
        };
    },
};
