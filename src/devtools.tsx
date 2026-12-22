'use client';
import { useState, useEffect } from 'react';
import { enabled as development } from './environment.js';
import { createReporter } from './reporting.js';
import type { Tracker } from './tracker.js';

function Panel({ trackers }: { trackers: readonly Tracker[] }) {
    const snapshot = createReporter(trackers);
    const [reports, setReports] = useState(snapshot);
    const [paused, pause] = useState(false);
    useEffect(() => {
        if (paused) return;
        const timer = setInterval(
            () => setReports(createReporter(trackers)()),
            300,
        );
        return () => clearInterval(timer);
    }, [trackers, paused]);
    function download() {
        const href = URL.createObjectURL(
            new Blob([JSON.stringify(reports, null, 2)], {
                type: 'application/json',
            }),
        );
        const a = document.createElement('a');
        a.href = href;
        a.download = 'react-stable-ref.json';
        a.click();
        setTimeout(() => URL.revokeObjectURL(href), 1000);
    }
    return (
        <aside
            aria-label="React Stable Ref"
            style={{
                position: 'fixed',
                right: 16,
                bottom: 16,
                width: 'min(360px, calc(100vw - 32px))',
                maxHeight: '65vh',
                overflow: 'auto',
                background: '#142138',
                color: '#f7fafc',
                boxSizing: 'border-box',
                padding: 18,
                borderRadius: 16,
                font: '14px/1.65 system-ui',
                boxShadow: '0 8px 28px #13224433',
                zIndex: 9999,
            }}
        >
            <strong>React Stable Ref · {paused ? 'Paused' : 'Live'}</strong>
            {reports.map((r) => (
                <details
                    key={r.name}
                    style={{
                        paddingBlock: 10,
                        borderBottom: '1px solid #576378',
                    }}
                >
                    <summary style={{ cursor: 'pointer', color: '#95f4d0' }}>
                        {r.name} · {r.commits} commits ·{' '}
                        {(r.totalDuration / (r.commits || 1)).toFixed(2)} ms avg
                    </summary>
                    <div>{r.violations} budget violations</div>
                    {r.dependencies.map((d) => (
                        <div key={d.kind + ':' + d.key}>
                            {d.key} · {d.kind} × {d.count}
                        </div>
                    ))}
                    <ol>
                        {r.history.slice(-10).map((h, i) => (
                            <li key={i}>
                                {h.phase} · {h.actualDuration.toFixed(2)} ms
                            </li>
                        ))}
                    </ol>
                </details>
            ))}
            <div style={{ display: 'flex', gap: 10, marginTop: 14 }}>
                <button onClick={() => pause(!paused)}>
                    {paused ? 'Resume' : 'Pause'}
                </button>
                <button
                    onClick={() => {
                        trackers.forEach((t) => t.reset());
                        setReports(snapshot());
                    }}
                >
                    Reset
                </button>
                <button onClick={download}>Export JSON</button>
            </div>
        </aside>
    );
}
/**
 * Inspect recent commits, budget violations and dependency changes in a manual test.
 * @param props Pass a trackers array and optional enabled flag. Mount outside measured subtrees to exclude panel refreshes.
 * @remarks Pause freezes the display. Reset clears tracker data. Export downloads the displayed JSON.
 */
export function RenderOverlay({
    trackers,
    enabled = true,
}: {
    trackers: readonly Tracker[];
    enabled?: boolean;
}) {
    return development && enabled ? <Panel trackers={trackers} /> : null;
}
