import {
    Profiler as ReactProfiler,
    useState,
    type ReactNode,
    type ProfilerOnRenderCallback,
} from 'react';
import { enabled } from './environment.js';
import type { Change } from './diff.js';
export type Commit = {
    phase: Parameters<ProfilerOnRenderCallback>[1];
    actualDuration: number;
    baseDuration: number;
    commitTime: number;
};
export type Budget = { maxCommits?: number; maxDuration?: number };
export type Violation = { metric: keyof Budget; limit: number; actual: number };
type Options = Budget & {
    name?: string;
    historyLimit?: number;
    onViolation?: (issue: Violation) => void;
};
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
export type Tracker = ReturnType<typeof createRenderTracker>;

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
export function RenderTracker({
    children,
    ...options
}: Options & { children: ReactNode }) {
    const [tracker] = useState(() => createRenderTracker(options));
    return <tracker.Profiler>{children}</tracker.Profiler>;
}
