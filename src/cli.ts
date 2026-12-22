#!/usr/bin/env node
import { readFileSync } from 'node:fs';
import { compareReports } from './reporting.js';
const read = (file: string) => JSON.parse(readFileSync(file, 'utf8'));
try {
    const [command, base, current, config, ...rest] = process.argv.slice(2);
    if (command !== 'compare' || !base || !current || rest.length)
        throw new Error(
            'Usage: react-stable-ref compare baseline.json current.json [config.json]',
        );
    const rows = compareReports(
        read(base),
        read(current),
        config ? read(config) : {},
    );
    console.log(JSON.stringify(rows, null, 2));
    if (rows.some((row) => row.failed)) process.exitCode = 1;
} catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 2;
}
