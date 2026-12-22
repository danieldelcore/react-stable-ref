import { it, expect } from 'vitest';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
it('distinguishes regression, success and invalid input', () => {
    const dir = mkdtempSync(join(tmpdir(), 'stable-ref-'));
    function run(commits: number) {
        for (const count of [1, commits])
            writeFileSync(
                join(dir, String(count)),
                JSON.stringify([
                    {
                        name: 'example',
                        version: 1,
                        commits: count,
                        dependencies: [],
                    },
                ]),
            );
        return spawnSync(process.execPath, [
            'lib/cli.js',
            'compare',
            join(dir, '1'),
            join(dir, String(commits)),
        ]).status;
    }
    expect(run(1)).toBe(0);
    expect(run(2)).toBe(1);
    expect(run(0)).toBe(2);
});
