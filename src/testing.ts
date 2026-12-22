import { renderHook } from '@testing-library/react/pure.js';
import { diffDependencies } from './diff.js';
import type { Tracker } from './tracker.js';
export { createRenderTracker } from './tracker.js';
/**
 * Assert that a value kept its identity across two observations.
 * @param before The original value, captured before the interaction.
 * @param after The value after the update. Compare a single field when the wrapper is expected to change.
 * @throws An error listing changed fields when Object.is returns false.
 */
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
/**
 * Mount a hook and check its result across repeated renders with the same inputs.
 * @param hook A zero-argument hook or a closure over stable inputs.
 * @returns Call .rerender(n).toRemainStable() to compare each result with the first. The default is one update. The helper unmounts the hook even on failure.
 */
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
/**
 * Register the commit matcher with expect.extend(matchers) in Vitest or Jest.
 * @example expect(tracker).toHaveCommittedAtMost(2)
 * @remarks Fails when the tracker recorded zero commits. Include the mount when testing a subtree that should skip updates.
 */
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
