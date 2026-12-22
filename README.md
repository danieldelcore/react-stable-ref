<p align="center"><img src="./assets/logo.png" width="180" alt=""></p>

# react-stable-ref 🤷‍♂️

**Catch React performance regressions in tests.** Check whether a hook keeps
returning the same object, see which dependencies change, and set a commit
budget for an interaction.

[Try the demo](#try-it-in-two-minutes) · [Write a test](#test-a-hook-contract) ·
[Compare in CI](#compare-two-runs-in-ci) · [API](#api-at-a-glance) ·
[Upgrade from 0.5](#upgrading-from-05)

## Why would I use this?

Suppose typing into a search box reconnects a subscription on every keystroke.
The room hasn't changed. The dependency has.

```tsx
const options = { roomId };

useEffect(() => {
    const connection = connect(options);
    return () => connection.disconnect();
}, [options]);
```

Every time this code creates a new object, React sees a different dependency.
[React compares dependencies with Object.is](https://react.dev/reference/react/useEffect#removing-unnecessary-object-dependencies).
Two objects can contain exactly the same fields and still have different identities.

Add this hook alongside the Effect to check your hypothesis.

```tsx
import { useDependencyMonitor } from 'react-stable-ref';

useDependencyMonitor('Room', { roomId, options }, { compare: 'deep' });
```

If the console shows `[Room] [{ key: 'options', kind: 'equivalent' }]`,
the object changed identity while its inspected contents stayed equal.
If the Effect only needs the room ID, make that relationship explicit.

```tsx
useEffect(() => {
    const connection = connect({ roomId });
    return () => connection.disconnect();
}, [roomId]);
```

Now repeat the interaction and check how often the connection opens.
The component may still update on every keystroke. That's fine if the text
needs to change. **The goal here is to stop reconnecting.**

## Try it in two minutes

From a checkout of this branch, use Node 24 and npm.

```sh
npm ci
npm run playground
```

Open the generated **playground.html** locally. The page works offline.
For the Storybook version, run `npm run dev` and open the URL it prints.

1. Expand **People** in the panel and click **Step** twice. Each step creates
   a new options object. The equivalent count rises.
2. Select **Reuse the options object**. The switch itself replaces the old
   object once. Note the count after that switch.
3. Click **Step** again. Commits still increase, but the equivalent count stays put.
4. Choose **Export JSON** to save a snapshot. **Pause** freezes the display
   while tracking continues. The panel's **Reset** clears the measurements.
   **Reset steps** resets the simulated input.

### What the numbers mean

| Measurement | What it tells you |
| --- | --- |
| Render attempt | React called a component. React can retry or discard work. This package does not count all attempts. |
| Commit | React's [Profiler](https://react.dev/reference/react/Profiler) reported an update to the measured subtree, including the initial mount. Multiple components can participate in one commit. |
| Dependency change | A named value differed between observations after commits. It may be a consequence of the update. |
| Duration | React's estimate of rendering work in milliseconds. Network time, browser paint and the full interaction latency are outside this measurement. |

[Strict Mode](https://react.dev/reference/react/StrictMode) can repeat component
calls and Effect setup in development. Keep the React version, Strict Mode
setting, compiler, fixtures and interaction sequence consistent when comparing runs.

## Install the beta locally

This branch targets React 18.2+ and React 19, with ESM and TypeScript declarations.
Pack the checkout to try these APIs before publication.

```sh
# In this repository after npm ci
npm pack

# In your application, using the path to the tarball
npm install /path/to/react-stable-ref-1.0.0-beta.1.tgz
```

The core needs only React. The testing entry point also needs React DOM,
React Testing Library 16 and its DOM peer. For the examples below, install
the following in a React DOM app.

```sh
npm install -D @testing-library/react@16 @testing-library/dom vitest jsdom
```

## Test a hook contract

Use identity assertions when a consumer depends on a stable reference.
For example, a child may subscribe to a callback in an Effect.

```tsx
// @vitest-environment jsdom
import { useCallback } from 'react';
import { it } from 'vitest';
import { expectHook } from 'react-stable-ref/testing';

function useSave(roomId: string) {
    return useCallback(() => roomId, [roomId]);
}

it('keeps the save callback while the room stays the same', () => {
    expectHook(() => useSave('general')).rerender(5).toRemainStable();
});
```

The helper mounts once, compares each result to the original with
`Object.is`, then unmounts even if an assertion fails. To change props,
use Testing Library directly and assert both sides of the contract.

```tsx
import { renderHook } from '@testing-library/react';
import { expect } from 'vitest';
import { expectStable } from 'react-stable-ref/testing';

it('saves to the new room after a switch', () => {
    const view = renderHook((room) => useSave(room), {
        initialProps: 'general',
    });
    const before = view.result.current;
    view.rerender('general');
    expectStable(before, view.result.current);
    view.rerender('support');
    expect(view.result.current()).toBe('support');
    view.unmount();
});
```

A stable callback that reads stale data is a bug. Always pair stability checks
with a behaviour test. If only one property must stay stable, assert against
that property instead of the whole return object.

## Give an interaction a commit budget

The following is a complete Vitest test. Save it as `counter.test.tsx`.

```tsx
// @vitest-environment jsdom
import { useState } from 'react';
import { expect, it } from 'vitest';
import { fireEvent, render } from '@testing-library/react';
import { createRenderTracker } from 'react-stable-ref';

function Counter() {
    const [count, setCount] = useState(0);
    return <button onClick={() => setCount(n => n + 1)}>{count}</button>;
}

it('shows the new count in one update', () => {
    const tracker = createRenderTracker({ name: 'Counter' });
    const view = render(<tracker.Profiler><Counter /></tracker.Profiler>);
    tracker.reset(); // Exclude the mount.

    const button = view.getByRole('button');
    fireEvent.click(button);
    expect(button.textContent).toBe('1');
    expect(tracker.getReport().commits).toBe(1);
    view.unmount();
});
```

Create a fresh tracker per test. In an app, keep it stable with
`useState(() => createRenderTracker({ name: 'Counter' }))`. Recreating the
Profiler component on every render can remount its children. For async work,
wait for the final UI before reading the report.

For a ceiling, register `expect.extend(matchers)` with the `matchers` export
from `react-stable-ref/testing` in Jest or Vitest. Then use
`expect(tracker).toHaveCommittedAtMost(2)`. TypeScript users can also assert
on `getReport().commits` directly without custom matcher declarations.
The matcher fails when nothing was measured, so accidentally disabled
instrumentation cannot silently pass.

## Collect reference changes and commits together

```tsx
import { useState } from 'react';
import { createRenderTracker, useDependencyMonitor, type Tracker } from 'react-stable-ref';
import { RenderOverlay } from 'react-stable-ref/devtools';

function People({ tracker, sort }: { tracker: Tracker; sort: string }) {
    const options = { sort };
    useDependencyMonitor('People', { options }, {
        compare: 'deep',
        onChange: tracker.record,
    });
    return <p>Sorted by {sort}</p>;
}

export function Page() {
    const [tracker] = useState(() => createRenderTracker({
        name: 'People',
        maxCommits: 6,
        historyLimit: 20,
        onViolation: issue => console.warn(issue),
    }));
    return (
        <>
            <tracker.Profiler><People tracker={tracker} sort="name" /></tracker.Profiler>
            <RenderOverlay trackers={[tracker]} />
        </>
    );
}
```

Put the overlay outside the measured subtree so refreshing the panel doesn't
add commits to your measurement. A tracker sees the entire wrapped subtree.
It sees dependency names only when you connect a monitor to `tracker.record`.

### Reading a diagnostic

| Kind | Meaning |
| --- | --- |
| `added` / `removed` | A key appeared or disappeared, even if its value was undefined. |
| `value` | A primitive changed or the value changed category. |
| `function` | Two functions have different identities. Their behaviour may differ. |
| `reference` | Two objects have different identities. Contents were not compared. |
| `equivalent` | Identity changed and the selected comparison found equal contents. |
| `different` | The comparison did not establish equivalence. |

Identity is the default. Use `compare: 'deep'` selectively for plain objects
and arrays. It follows enumerable string keys, handles cycles and stops beyond
64 levels. Dates, Maps and class instances with distinct identities are treated
as different. Avoid getters, proxies and large structures. A custom
`compare(previous, current, key)` can return true for equivalent objects.
Neither strategy detects in-place mutation of a shared reference or changes
how React schedules Effects.

## Compare two runs in CI

Run the included [scenario](scripts/scenario.mjs) with the default React 19 install.

```sh
npm run check
node lib/cli.js compare reports/plain.json reports/compiled.json
```

The [fixture](scripts/fixture.jsx) displays a changing number through five
updates. Here is the result from the local React 19 run.

| Build | Commits including mount | Equivalent changes to options |
| --- | ---: | ---: |
| Plain | 6 | 5 |
| React Compiler | 6 | 0 |

The compiler reused the options object. The number on screen still needed
five updates. This example demonstrates a change in identity, with no evidence
of a speedup. The React 18 check runs the plain fixture only.

### Use your own baseline

1. Run a repeatable interaction against a known good revision. Save the
   overlay export or serialize `createReporter([tracker])()` from
   `react-stable-ref/reporting` as `baseline.json`.
2. Run the same interaction on your branch and save `current.json`.
   Keep the baseline under review. Generating both files from the new
   revision would hide regressions.
3. Optionally add a JSON configuration file such as `budgets.json`.

```json
{
  "budgets": { "maxCommitIncrease": 10, "maxUnstableReferences": 0 },
  "components": { "People": { "maxCommits": 8 } }
}
```

```sh
npx react-stable-ref compare baseline.json current.json budgets.json
```

The percentage is numeric. A baseline of 10 permits 11 commits at 10%.
The absolute component ceiling also applies. By default any commit increase
fails. The optional reference budget counts **equivalent change events per
tracker** in the current run. Enable deep or custom comparison to collect them.
A recreated function is reported separately. Durations are deliberately
excluded from the pass/fail decision because machine load affects them.

The CLI writes JSON to stdout and exits with **0** on success, **1** on a
regression, or **2** on input errors. Give trackers distinct names in each
file. Missing components, zero commits, duplicate names and dropped dependency
events invalidate a comparison. See the [GitHub Actions workflow](.github/workflows/check.yml)
and [checked-in baseline](examples/baseline.json).

For programmatic use, call `compareReports(before, after, config)` from
`react-stable-ref/reporting`. The same JSON works with a coding assistant.
Ask it to identify the changed keys, inspect their consumers, propose one
change and rerun the original scenario. Verify behaviour before accepting
any improvement in counts.

## API at a glance

| Import | Purpose |
| --- | --- |
| `react-stable-ref` | `createRenderTracker`, `RenderTracker`, `useDependencyMonitor`, its alias `useWhyDidYouRender`, `diffDependencies`, `useRenderStressTest` and the legacy APIs |
| `react-stable-ref/testing` | `expectStable`, `expectHook`, `matchers`, `createRenderTracker` |
| `react-stable-ref/devtools` | `RenderOverlay` with an explicit list of trackers and optional `enabled` flag |
| `react-stable-ref/reporting` | `createReporter`, `compareReports`, `defineConfig` |

- **Tracker** records up to 50 recent commits by default. Set `historyLimit: 0`
  to keep totals only. Each commit includes phase, actual duration, base duration
  and commit time. Each tracker stores up to 256 distinct dependency key/kind
  pairs. Additional pairs increment `droppedChanges`.
- **Budgets** call `onViolation` for each exceeded limit on each commit.
  `maxDuration` applies to one commit in milliseconds. The convenience wrapper
  `<RenderTracker name="List" maxCommits={5} onViolation={log}>` reads its
  options on mount. Use the factory when you need snapshots or reset.
- **Monitor** accepts `enabled`, `compare`, `warnAfter` and `onChange`.
  The first observation sets a baseline. The console threshold counts updates
  with changes. A supplied callback receives every change batch instead.
- **Stress test** returns `start`, `stop`, `step`, `reset`, `count` and `running`.
  Defaults are 10 steps, 100 ms apart, with manual start. Call reset before
  repeating a completed run. Steps are state updates and may be batched.
  See the [interactive example](examples/Playground.stories.tsx).

### Production and privacy

Instrumentation runs when the build exposes `NODE_ENV` as development or test.
Missing or production mode disables monitoring, timers, profiling and the overlay.
The standalone playground and Storybook are explicitly built for inspection.
Keep diagnostic components in client code. Omit them from production trees if
you need to avoid even the cost of calling the hooks.

Reports include tracker names, dependency keys, event counts and timings.
Raw dependency values stay out of reports. Use generic names and review JSON
before sharing. The legacy `useWhichDepChanged` API still exposes raw values
to its callback or development console.

## Upgrading from 0.5

- Use ESM imports. React 16 and 17 are outside the supported range.
- `useWhichDepChanged` keeps its from/to callback and now follows `Object.is`.
  Repeated NaN is stable and a change from +0 to -0 is observable.
- `useStableRefTester(timeout)` now stops after ten steps. Use
  `useRenderStressTest` for manual control or a different limit.
- `useRenderCount` and `RenderCount` remain approximate display helpers.
  Controlled `count={0}` works. Use a tracker for assertions.
- Deep and custom comparison are diagnostic options. The library does not
  replace React's Effect hooks.

## Development

Run `npm test` for the build and Vitest suite, `npm run check` for type checks,
tests and the compiler experiment, and `npm run stories` for static Storybook.

MIT © Daniel Del Core. Illustration by [Pablo Stanley, Open Peeps](https://www.openpeeps.com/).
