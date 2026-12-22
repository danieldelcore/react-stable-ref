import {
    Profiler as ReactProfiler,
    useState,
    type ReactNode,
    type ProfilerOnRenderCallback,
} from 'react';
import { enabled } from './environment.js';
import type { Change } from './diff.js';
/** One Profiler observation. Durations and timestamps are in milliseconds. */
export type Commit = {
    phase: Parameters<ProfilerOnRenderCallback>[1];
    actualDuration: number;
    baseDuration: number;
    commitTime: number;
};
/** Optional ceilings for total commits and the render time of a single commit. */
export type Budget = { maxCommits?: number; maxDuration?: number };
/** An exceeded budget with its configured limit and observed value. */
export type Violation = { metric: keyof Budget; limit: number; actual: number };
/** Tracker settings. Set historyLimit to zero to collect totals without timing history. */
type Options = Budget & {
    name?: string;
    historyLimit?: number;
    onViolation?: (issue: Violation) => void;
};
/** A versioned snapshot of counts, recent timing samples and dependency changes. No raw prop values are collected. */
export type Report = {
    version: 1;
    name: string;
    commits: number;
    totalDuration: number;
    maxDuration: number;
    violations: number;
    droppedChanges: number;
    history: Commit[];
    dependencies: { key: string; kind: Change['kind']; count: number }[];
};
/** The Profiler component and measurement methods returned by createRenderTracker. */
export type Tracker = ReturnType<typeof createRenderTracker>;

/**
 * Measure commits for a single subtree. Create one tracker per test.
 * @param options Name the subtree, set maxCommits or maxDuration and handle violations with onViolation. History retains 50 commits by default.
 * @returns Wrap the subtree in tracker.Profiler. Call reset() to exclude mounting, record(changes) to collect dependency changes and getReport() for a detached snapshot.
 */
export function createRenderTracker({
    name = 'Root',
    historyLimit = 50,
    ...options
}: Options = {}) {
    if (!Number.isSafeInteger(historyLimit) || historyLimit < 0)
        throw new RangeError('Invalid history limit');
    const empty = (): Report => ({
        name,
        version: 1,
        commits: 0,
        totalDuration: 0,
        maxDuration: 0,
        violations: 0,
        droppedChanges: 0,
        history: [],
        dependencies: [],
    });
    let report = empty();
    function record(changes: Change[]) {
        if (!enabled) return;
        for (const { key, kind } of changes) {
            const entry = report.dependencies.find(
                (row) => row.key === key && row.kind === kind,
            );
            if (entry) entry.count++;
            else if (report.dependencies.length < 256)
                report.dependencies.push({ key, kind, count: 1 });
            else report.droppedChanges++;
        }
    }
    const onRender: ProfilerOnRenderCallback = (
        _,
        phase,
        actualDuration,
        baseDuration,
        _start,
        commitTime,
    ) => {
        if (!enabled) return;
        report.commits++;
        report.totalDuration += actualDuration;
        report.maxDuration = Math.max(report.maxDuration, actualDuration);
        if (historyLimit) {
            report.history.push({
                phase,
                actualDuration,
                baseDuration,
                commitTime,
            });
            if (report.history.length > historyLimit) report.history.shift();
        }
        function check(metric: keyof Budget, actual: number) {
            const limit = options[metric];
            if (limit !== undefined && actual > limit) {
                report.violations++;
                options.onViolation?.({ metric, limit, actual });
            }
        }
        check('maxCommits', report.commits);
        check('maxDuration', actualDuration);
    };
    function Profiler({ children }: { children: ReactNode }) {
        return enabled ? (
            <ReactProfiler id={name} onRender={onRender}>
                {children}
            </ReactProfiler>
        ) : (
            <>{children}</>
        );
    }
    return {
        Profiler,
        record,
        getReport: (): Report => structuredClone(report),
        reset: () => {
            report = empty();
        },
    };
}
/**
 * Wrap a subtree to receive a callback whenever it exceeds a budget.
 * @param props Children and tracker settings read at mount. Include the initial mount in maxCommits.
 * @remarks Use createRenderTracker when a test needs to inspect or reset the report.
 */
export function RenderTracker({
    children,
    ...options
}: Options & { children: ReactNode }) {
    const [tracker] = useState(() => createRenderTracker(options));
    return <tracker.Profiler>{children}</tracker.Profiler>;
}
