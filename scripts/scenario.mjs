import { mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { transformSync } from '@babel/core';
import { transform } from 'esbuild';
import { JSDOM } from 'jsdom';
import { strict as assert } from 'node:assert';
import React from 'react';
import { createRenderTracker } from '../lib/index.js';
import { compareReports } from '../lib/reporting.js';

const dom = new JSDOM('<!DOCTYPE html><body></body>');
globalThis.window = dom.window;
globalThis.document = window.document;
const { render } = await import('@testing-library/react/pure.js');
mkdirSync('reports', { recursive: true });
async function scenario(compiled) {
    let source = readFileSync('scripts/fixture.jsx', 'utf8');
    if (compiled) {
        source = transformSync(source, {
            filename: 'fixture.jsx',
            parserOpts: { plugins: ['jsx'] },
            plugins: [
                [
                    'babel-plugin-react-compiler',
                    { panicThreshold: 'all_errors' },
                ],
            ],
        }).code;
        assert.match(source, /compiler-runtime/);
    }
    const name = compiled ? 'compiled' : 'plain';
    const { code } = await transform(source, {
        loader: 'jsx',
        jsx: 'automatic',
        format: 'esm',
    });
    writeFileSync('reports/' + name + '.mjs', code);
    const { People } = await import('../reports/' + name + '.mjs');
    const tracker = createRenderTracker({ name: 'People' });
    const view = (tick) =>
        React.createElement(
            tracker.Profiler,
            null,
            React.createElement(People, { tick, record: tracker.record }),
        );
    const screen = render(view(0));
    try {
        for (let i = 1; i <= 5; i++) screen.rerender(view(i));
        assert.equal(screen.container.textContent, '5');
        const report = [tracker.getReport()];
        assert.equal(report[0].commits, 6);
        writeFileSync(
            'reports/' + name + '.json',
            JSON.stringify(report, null, 2),
        );
        console.log(name, report[0].commits, 'commits', report[0].dependencies);
        return report;
    } finally {
        screen.unmount();
    }
}
const plain = await scenario(false);
if (React.version.startsWith('19.')) {
    const compiled = await scenario(true);
    console.table(compareReports(plain, compiled));
}
dom.window.close();
