import type { Report } from './tracker.js';
export type Config = {
    budgets?: { maxCommitIncrease?: number; maxUnstableReferences?: number };
    components?: Record<string, { maxCommits: number }>;
};
export const defineConfig = (config: Config) => config;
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
