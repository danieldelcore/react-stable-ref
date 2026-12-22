import type { Report } from './tracker.js';
/** Comparison thresholds by percentage, equivalent change count and component name. */
export type Config = {
    budgets?: { maxCommitIncrease?: number; maxUnstableReferences?: number };
    components?: Record<string, { maxCommits: number }>;
};
/**
 * Type-check comparison settings and return the same configuration object.
 * @param config Set maxCommitIncrease as a numeric percentage and maxUnstableReferences as an absolute count of equivalent replacements per tracker.
 */
export const defineConfig = (config: Config) => config;
/**
 * Collect a fresh snapshot of multiple trackers when an interaction finishes.
 * @param trackers Trackers with distinct names.
 * @returns A function returning an array of reports suitable for JSON serialization.
 */
export function createReporter(trackers: readonly { getReport(): Report }[]) {
    return () => trackers.map((t) => t.getReport());
}
function validate(rows: Report[]) {
    if (!Array.isArray(rows) || !rows.length)
        throw new Error('Expected a nonempty array of reports');
    const seen = new Set<string>();
    for (const row of rows) {
        if (
            row.version !== 1 ||
            (row.droppedChanges ?? 0) !== 0 ||
            typeof row.name !== 'string' ||
            !row.name ||
            seen.has(row.name) ||
            !Number.isSafeInteger(row.commits) ||
            row.commits < 1 ||
            !Array.isArray(row.dependencies) ||
            row.dependencies.some(
                (d) =>
                    typeof d.key !== 'string' ||
                    !Number.isSafeInteger(d.count) ||
                    d.count < 1 ||
                    ![
                        'added',
                        'removed',
                        'value',
                        'function',
                        'reference',
                        'equivalent',
                        'different',
                    ].includes(d.kind),
            )
        )
            throw new Error(
                'Invalid, incomplete or duplicate report: ' + row.name,
            );
        seen.add(row.name);
    }
    return seen;
}
/**
 * Compare the same interaction across two builds. The default allows no increase in commits.
 * @param before Baseline reports from a reviewed revision.
 * @param after Current reports with matching names.
 * @param config Optional limits. A component must satisfy every applicable limit.
 * @returns One row per tracker. Assert that failed is false for each row.
 * @throws Invalid budgets, missing trackers, zero commits or incomplete reports.
 */
export function compareReports(
    before: Report[],
    after: Report[],
    config: Config = {},
) {
    const checkKeys = (value: unknown, allowed?: string[]) => {
        if (
            !value ||
            typeof value !== 'object' ||
            Array.isArray(value) ||
            (allowed &&
                Object.keys(value).some((key) => !allowed.includes(key)))
        )
            throw new Error('Invalid comparison config');
    };
    checkKeys(config, ['budgets', 'components']);
    if (config.budgets !== undefined)
        checkKeys(config.budgets, [
            'maxCommitIncrease',
            'maxUnstableReferences',
        ]);
    if (config.components !== undefined) checkKeys(config.components);
    const names = validate(before);
    validate(after);
    if (
        names.size !== after.length ||
        after.some((row) => !names.has(row.name))
    )
        throw new Error('Component sets differ');
    const { maxCommitIncrease = 0, maxUnstableReferences } =
        config.budgets ?? {};
    for (const [name, budget] of Object.entries(config.components ?? {})) {
        if (
            !names.has(name) ||
            !Number.isSafeInteger(budget.maxCommits) ||
            budget.maxCommits < 0
        )
            throw new Error('Invalid component budget: ' + name);
    }
    if (
        !Number.isFinite(maxCommitIncrease) ||
        maxCommitIncrease < 0 ||
        (maxUnstableReferences !== undefined &&
            (!Number.isSafeInteger(maxUnstableReferences) ||
                maxUnstableReferences < 0))
    )
        throw new Error('Invalid budget');
    return after.map((row) => {
        const base = before.find((b) => b.name === row.name)!;
        const delta = row.commits - base.commits;
        const equivalent = row.dependencies
            .filter((d) => d.kind === 'equivalent')
            .reduce((n, d) => n + d.count, 0);
        const equivalentBefore = base.dependencies
            .filter((d) => d.kind === 'equivalent')
            .reduce((n, d) => n + d.count, 0);
        const limit = config.components?.[row.name]?.maxCommits;
        return {
            name: row.name,
            before: base.commits,
            after: row.commits,
            delta,
            equivalentBefore,
            equivalent,
            failed:
                delta * 100 > base.commits * maxCommitIncrease ||
                (limit !== undefined && row.commits > limit) ||
                (maxUnstableReferences !== undefined &&
                    equivalent > maxUnstableReferences),
        };
    });
}
