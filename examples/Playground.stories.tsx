import { useMemo, useState } from 'react';
import {
    createRenderTracker,
    useDependencyMonitor,
    useRenderStressTest,
} from '../src/index.js';
import { RenderOverlay } from '../src/devtools.js';
export default { title: 'React Stable Ref/References' };
function List({
    stable,
    tracker,
}: {
    stable: boolean;
    tracker: ReturnType<typeof createRenderTracker>;
}) {
    const cached = useMemo(() => ({ sort: 'name' }), []);
    const options = stable ? cached : { sort: 'name' };
    useDependencyMonitor(
        'People',
        { options },
        { compare: 'deep', onChange: tracker.record },
    );
    return <p>Sorted by {options.sort} · Alex, Dani, Kim</p>;
}
export function Playground() {
    const [tracker] = useState(() =>
        createRenderTracker({ name: 'People', maxCommits: 6 }),
    );
    const [stable, setStable] = useState(false);
    const run = useRenderStressTest({ interval: 450, iterations: 10 });
    return (
        <main
            style={{
                maxWidth: 560,
                margin: '5vw auto',
                font: '17px/1.6 system-ui',
                color: '#142138',
            }}
        >
            <h1>Does a new reference matter?</h1>
            <p>
                Open People in the panel. Step twice and check the equivalent
                count. Then reuse the same object and step again.
            </p>
            <label>
                <input
                    type="checkbox"
                    checked={stable}
                    onChange={(e) => setStable(e.target.checked)}
                />{' '}
                Reuse the options object
            </label>
            <tracker.Profiler>
                <List stable={stable} tracker={tracker} />
            </tracker.Profiler>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
                <button
                    onClick={run.step}
                    disabled={run.running || run.count === 10}
                >
                    Step
                </button>
                <button
                    disabled={run.count === 10}
                    onClick={run.running ? run.stop : run.start}
                >
                    {run.running ? 'Stop' : 'Run'}
                </button>
                <button onClick={run.reset}>Reset steps</button>
                <span>{run.count} / 10</span>
            </div>
            <p>
                The list still commits when the parent updates. Only the options
                reference stabilizes.
            </p>
            <RenderOverlay trackers={[tracker]} />
        </main>
    );
}
