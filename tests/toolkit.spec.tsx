import { it, expect, vi, afterEach } from 'vitest';
import { StrictMode, useMemo } from 'react';
import {
    render,
    fireEvent,
    cleanup,
    act,
    renderHook,
} from '@testing-library/react';
import {
    createRenderTracker,
    diffDependencies,
    RenderCount,
    useDependencyMonitor,
    useRenderStressTest,
} from '../src/index.js';
import { expectHook, expectStable, matchers } from '../src/testing.js';
import { compareReports, createReporter } from '../src/reporting.js';
import { RenderOverlay } from '../src/devtools.js';
afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.unstubAllEnvs();
    vi.resetModules();
});
it('compares React identities and key presence separately', () => {
    expect(
        diffDependencies(
            { n: NaN, z: 0, old: undefined },
            { n: NaN, z: -0, added: undefined },
        ),
    ).toEqual([
        { key: 'z', kind: 'value' },
        { key: 'old', kind: 'removed' },
        { key: 'added', kind: 'added' },
    ]);
});
it('supports cycles, arrays, opaque objects and custom comparison', () => {
    const first: Record<string, unknown> = { a: [1] };
    first.self = first;
    const second: Record<string, unknown> = { a: [1] };
    second.self = second;
    expect(diffDependencies({ first }, { first: second }, 'deep')[0].kind).toBe(
        'equivalent',
    );
    expect(
        diffDependencies({ a: new Date() }, { a: new Date() }, 'deep')[0].kind,
    ).toBe('different');
    expect(diffDependencies({ a: {} }, { a: {} }, () => true)[0].kind).toBe(
        'equivalent',
    );
});
it('detects unstable hooks and identifies changed fields', () => {
    expectHook(() => useMemo(() => ({}), []))
        .rerender(3)
        .toRemainStable();
    expect(() =>
        expectHook(() => ({ save: () => 0 }))
            .rerender(2)
            .toRemainStable(),
    ).toThrow('save (function)');
    expect(() => expectStable({ a: 1 }, { a: 1 })).toThrow('stable identity');
});
it('counts Strict Mode commits, records redacted changes, bounds history and resets', () => {
    const onViolation = vi.fn();
    const t = createRenderTracker({
        name: 'Users',
        historyLimit: 1,
        maxCommits: 1,
        onViolation,
    });
    function Users() {
        useDependencyMonitor(
            'Users',
            { options: { token: 'sensitive' } },
            { compare: 'deep', onChange: t.record },
        );
        return null;
    }
    const tree = () => (
        <StrictMode>
            <t.Profiler>
                <Users />
            </t.Profiler>
        </StrictMode>
    );
    const view = render(tree());
    view.rerender(tree());
    const report = t.getReport();
    expect(report.commits).toEqual(2);
    expect(report.history.map((row) => row.phase)).toEqual(['update']);
    expect(report.dependencies).toEqual([
        { key: 'options', kind: 'equivalent', count: 1 },
    ]);
    expect(JSON.stringify(report)).not.toContain('sensitive');
    expect(onViolation).toHaveBeenCalledTimes(1);
    expect(matchers.toHaveCommittedAtMost(t, 2).pass).toBe(true);
    t.reset();
    expect(matchers.toHaveCommittedAtMost(t, 2).pass).toBe(false);
    expect(t.getReport().dependencies).toEqual([]);
});
it('checks relative and absolute budgets and rejects mismatched scenarios', () => {
    const t = createRenderTracker();
    render(<t.Profiler>ok</t.Profiler>);
    const baseline = createReporter([t])();
    const current = [{ ...baseline[0], commits: 2 }];
    expect(compareReports(baseline, current)[0].failed).toBe(true);
    expect(
        compareReports(baseline, current, {
            budgets: { maxCommitIncrease: 100 },
        })[0].failed,
    ).toBe(false);
    expect(
        compareReports(baseline, current, {
            components: { Root: { maxCommits: 1 } },
        })[0].failed,
    ).toBe(true);
    expect(() =>
        compareReports(baseline, [{ ...current[0], name: 'other' }]),
    ).toThrow();
    expect(() => compareReports([], [])).toThrow();
});
it('stress controls stop at the limit and clear pending work', () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const { result, unmount } = renderHook(() =>
        useRenderStressTest({ iterations: 2 }),
    );
    act(() => result.current.step());
    act(() => result.current.start());
    act(() => vi.advanceTimersByTime(100));
    expect(result.current.count).toBe(2);
    expect(result.current.running).toBe(false);
    act(() => result.current.reset());
    expect(result.current.count).toBe(0);
    act(() => result.current.start());
    unmount();
    expect(vi.getTimerCount()).toBe(0);
});
it('respects controlled zero and can pause and reset the overlay', () => {
    const tracker = createRenderTracker();
    const view = render(
        <>
            <tracker.Profiler>
                <RenderCount count={0} />
            </tracker.Profiler>
            <RenderOverlay trackers={[tracker]} />
        </>,
    );
    expect(view.getByText('0')).toBeTruthy();
    fireEvent.click(view.getByText('Pause'));
    expect(view.getByText('Resume')).toBeTruthy();
    fireEvent.click(view.getByText('Reset'));
    expect(tracker.getReport().commits).toBe(0);
});
it('disables instrumentation in production', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.resetModules();
    const env = await import('../src/environment.js');
    expect(env.enabled).toBe(false);
});
it('rejects unknown thresholds and incomplete reference counts', () => {
    const tracker = createRenderTracker();
    render(<tracker.Profiler>test</tracker.Profiler>);
    const rows = [tracker.getReport()];
    expect(() =>
        compareReports(rows, rows, JSON.parse('{"budget":{}}')),
    ).toThrow();
    for (let i = 0; i < 257; i++)
        tracker.record([{ key: String(i), kind: 'function' }]);
    expect(() => compareReports(rows, [tracker.getReport()])).toThrow(
        'incomplete',
    );
});
it('enforces equivalent reference budgets independently of commit counts', () => {
    const tracker = createRenderTracker();
    render(<tracker.Profiler>test</tracker.Profiler>);
    const base = [tracker.getReport()];
    tracker.record([{ key: 'config', kind: 'equivalent' }]);
    const [result] = compareReports(base, [tracker.getReport()], {
        budgets: { maxUnstableReferences: 0 },
    });
    expect(result).toMatchObject({
        failed: true,
        equivalent: 1,
        equivalentBefore: 0,
        delta: 0,
    });
});
