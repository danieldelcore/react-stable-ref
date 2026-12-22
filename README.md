# react-stable-ref 🤷‍♂️

Test whether your React hooks keep the same references across renders and how
many times React updates a component during an interaction. Install this as a
**dev dependency** and use it in your test files. Your application code can stay unchanged.

A reference is **stable** when you get the same object, array or function back.
Two arrays can both contain `['Alex']` and still be different arrays. That
matters when a consumer uses the array as an Effect dependency and a fresh
array makes it resubscribe.

| What do you want to test? | Start here |
| --- | --- |
| Does my hook return the same callback on every render? | [expectHook](#expecthook) |
| Does one field stay stable when an unrelated prop changes? | [expectStable](#expectstable) |
| Which fields changed between two results? | [diffDependencies](#diffdependencies) |
| How many updates did a click cause? | [createRenderTracker](#createrendertracker) |
| Which dependencies changed over several renders? | [useDependencyMonitor](#usedependencymonitor) |
| Can I reproduce a problem by forcing more renders? | [useRenderStressTest](#userenderstresstest) |
| Did a change exceed our limits in CI? | [compareReports](#comparereports) |

## Test setup

This branch contains the **1.0 beta**. To run the examples in this checkout,
use Node 24 and run `npm ci` followed by `npm run build`. To use the beta in
another project, run `npm pack` here, then install the tarball in your React
18.2 or 19 project with a matching version of React DOM.

```sh
npm install -D /path/to/react-stable-ref-1.0.0-beta.1.tgz
npm install -D @testing-library/react@16 @testing-library/dom vitest jsdom
```

Each example is a standalone Vitest test. Copy one into `stability.test.jsx`
and run `npx vitest run --environment jsdom stability.test.jsx`.

## expectHook

Use `expectHook(() => useSomething()).rerender(n).toRemainStable()` when
**the entire return value** should stay the same with unchanged inputs.

```jsx
import { useCallback } from 'react';
import { it } from 'vitest';
import { expectHook } from 'react-stable-ref/testing';

function useReset(onChange) {
    return useCallback(() => onChange(''), [onChange]);
}

it('keeps the reset callback while onChange stays the same', () => {
    const onChange = () => {};
    expectHook(() => useReset(onChange)).rerender(5).toRemainStable();
});
```

The helper mounts the hook, compares each of five results with the first
using `Object.is`, then unmounts. Calling `.rerender()` runs one update.
Try returning `() => onChange('')` directly in an uncompiled test. Each render
creates a new function and the assertion fails with `Expected stable identity`.

## expectStable

Use `expectStable(before, after)` when **you control what changes** or only
one part of the result needs to stay stable. It throws if the two values
differ by `Object.is`.

```jsx
import { useCallback } from 'react';
import { renderHook } from '@testing-library/react';
import { expect, it } from 'vitest';
import { expectStable } from 'react-stable-ref/testing';

function useCart({ currency, expanded }) {
    const format = useCallback(price => currency + price, [currency]);
    return { format, expanded };
}

it('keeps the formatter when the cart opens and uses the latest currency', () => {
    const cart = renderHook(useCart, {
        initialProps: { currency: '$', expanded: false },
    });
    const before = cart.result.current.format;

    cart.rerender({ currency: '$', expanded: true });
    expectStable(before, cart.result.current.format);

    cart.rerender({ currency: '€', expanded: true });
    expect(cart.result.current.format(10)).toBe('€10');
    cart.unmount();
});
```

The cart returns a new wrapper object each time. Comparing only `format`
lets the other fields change. The final assertion catches a different bug
where the callback stays stable but keeps using the old currency.

## diffDependencies

Use `diffDependencies(before, after, compare?)` when a stability assertion
fails and you want to see **which named values changed**. It works without
mounting React and returns an empty array when everything stayed the same.

```jsx
import { expect, it } from 'vitest';
import { diffDependencies } from 'react-stable-ref';

it('distinguishes a new array from a new page number', () => {
    const before = { names: ['Alex'], page: 1, size: 20 };
    const after = { names: ['Alex'], page: 2, size: 20 };

    expect(diffDependencies(before, after, 'deep')).toEqual([
        { key: 'names', kind: 'equivalent' },
        { key: 'page', kind: 'value' },
    ]);
});
```

| Kind | What changed |
| --- | --- |
| `added` or `removed` | A key appeared or disappeared. |
| `value` | A primitive changed or the values changed type. |
| `function` | A function was replaced. |
| `reference` | An object or array was replaced. This is the default identity check. |
| `equivalent` or `different` | A replacement object passed or failed the optional content comparison. |

Use `'deep'` for plain objects and arrays, or pass
`(before, after, key) => boolean` to define equivalence for replacement
objects. Neither detects mutations made to the same object. Functions are
always compared by identity.

## createRenderTracker

Use `createRenderTracker({ name })` to measure **one interaction**. A commit
is an update React applied to the wrapped subtree. React can call several
components during a single commit.

```jsx
import React, { useState } from 'react';
import { fireEvent, render } from '@testing-library/react';
import { expect, it } from 'vitest';
import { createRenderTracker } from 'react-stable-ref';

function Counter() {
    const [count, setCount] = useState(0);
    return <button onClick={() => setCount(n => n + 1)}>{count}</button>;
}

it('increments the counter in one commit', () => {
    const tracker = createRenderTracker({ name: 'Counter' });
    const view = render(<tracker.Profiler><Counter /></tracker.Profiler>);
    tracker.reset(); // Ignore the initial mount.

    const button = view.getByRole('button');
    fireEvent.click(button);

    expect(button.textContent).toBe('1');
    expect(tracker.getReport().commits).toBe(1);
    view.unmount();
});
```

Check the behaviour first. A broken button could produce zero commits.
For async interactions, wait for the expected UI before reading the report.

| Tracker API | When to use it |
| --- | --- |
| `<tracker.Profiler>` | Wrap only the subtree you want to measure. Create one tracker per test. |
| `tracker.reset()` | Clear all measurements before the next interaction. |
| `tracker.getReport()` | Take a snapshot of counts, timings, violations and recent commits. The default history holds 50 commits. |
| `tracker.record(changes)` | Add dependency changes to the report. Pass it as the monitor's `onChange` callback. |

### toHaveCommittedAtMost

Use this matcher when several update counts are acceptable. Register it
once with `expect.extend(matchers)` in Vitest or Jest. It fails if the
count exceeds the limit **or if no commits were recorded**.

```jsx
import React from 'react';
import { render } from '@testing-library/react';
import { expect, it } from 'vitest';
import { createRenderTracker, matchers } from 'react-stable-ref/testing';

expect.extend(matchers);

it('mounts the heading in at most one commit', () => {
    const tracker = createRenderTracker();
    const view = render(<tracker.Profiler><h1>Cart</h1></tracker.Profiler>);
    expect(tracker).toHaveCommittedAtMost(1);
    view.unmount();
});
```

### RenderTracker

Use `<RenderTracker>` when you only need a callback for each limit exceeded.
It takes the same options as `createRenderTracker` at mount. Here the test
deliberately exceeds a one-commit budget to verify the warning.

```jsx
import React from 'react';
import { render } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { RenderTracker } from 'react-stable-ref';

it('reports the update that exceeds the budget', () => {
    const warn = vi.fn();
    const heading = text => (
        <RenderTracker maxCommits={1} onViolation={warn}>
            <h1>{text}</h1>
        </RenderTracker>
    );

    const view = render(heading('Cart'));
    expect(warn).not.toHaveBeenCalled();
    view.rerender(heading('Cart (1)'));
    expect(warn).toHaveBeenCalledWith({
        metric: 'maxCommits', limit: 1, actual: 2,
    });
    view.unmount();
});
```

`maxCommits` includes the mount. `maxDuration` limits the rendering time of
an individual commit in milliseconds. Prefer commit counts in CI because
timings vary with machine load.

## useDependencyMonitor

Use `useDependencyMonitor(name, values, options)` inside a test hook when you
want to **observe a sequence of changes**. The first render establishes a
baseline. Each subsequent update with changes produces one callback.

```jsx
import { renderHook } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { useDependencyMonitor } from 'react-stable-ref';

it('reports only the update that replaces the filters', () => {
    const onChange = vi.fn();
    const filters = { active: true };
    const view = renderHook(
        value => useDependencyMonitor('Search', { filters: value }, {
            compare: 'deep', onChange,
        }),
        { initialProps: filters },
    );

    view.rerender(filters);
    expect(onChange).not.toHaveBeenCalled();
    view.rerender({ active: true });
    expect(onChange).toHaveBeenCalledWith([
        { key: 'filters', kind: 'equivalent' },
    ]);
    view.unmount();
});
```

`compare` accepts the same options as [diffDependencies](#diffdependencies).
Set `enabled: false` to pause and discard the baseline. Without a callback,
changes go to the console. `warnAfter: 3` starts logging on the third update
with changes. It never delays callbacks.

### useWhyDidYouRender

This is another name for `useDependencyMonitor`. Use it with a props object
when investigating a component update. It only observes the keys you pass.
A changed prop alone doesn't prove it caused the update.

### useWhichDepChanged

Use `useWhichDepChanged(values, onChange)` when you need the **actual previous
and next values** in an assertion. Omit the callback only if those values
are safe to print in the console.

```jsx
import { renderHook } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { useWhichDepChanged } from 'react-stable-ref';

it('changes page without changing the search term', () => {
    const onChange = vi.fn();
    const view = renderHook(props => useWhichDepChanged(props, onChange), {
        initialProps: { query: 'react', page: 1 },
    });

    view.rerender({ query: 'react', page: 2 });
    expect(onChange).toHaveBeenCalledWith({ page: { from: 1, to: 2 } });
    view.unmount();
});
```

## useRenderStressTest

Use `useRenderStressTest(options)` when you need repeated renders to reproduce
a problem, such as an Effect reconnecting after unrelated updates. Call
`step()` inside `act` to trigger a single update without waiting for a timer.

```jsx
import { useEffect } from 'react';
import { act, renderHook } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { useRenderStressTest } from 'react-stable-ref';

it('stays connected through two unrelated updates', () => {
    const connect = vi.fn();
    const view = renderHook(() => {
        const controls = useRenderStressTest({ iterations: 2 });
        useEffect(() => { connect(); }, [connect]);
        return controls;
    });

    connect.mockClear(); // Ignore initial setup, including Strict Mode replay.
    act(() => { view.result.current.step(); });
    act(() => { view.result.current.step(); });

    expect(view.result.current.count).toBe(2);
    expect(connect).not.toHaveBeenCalled();
    view.unmount();
});
```

For timed updates, call `start()` or set `autoStart: true`. The defaults are
10 steps at 100 ms intervals. `stop()` pauses, `running` tells you whether
the timer is active and `reset()` stops and clears the step count. React can
batch updates, so use a tracker if you need the actual commit count.

### useStableRefTester

Use this older shortcut in tests that already rely on timed updates.
`useStableRefTester(500)` starts automatically and returns the step count.
It runs up to ten steps, 500 ms apart. The default interval is 1,000 ms.
For new tests, manual steps are easier to reproduce.

## Compare test runs

### createReporter

Use `createReporter([tracker])` when you need to save results from one or
more trackers. It returns a function. Call that function **after** each
interaction to get a new array of snapshots. Use distinct tracker names.

### defineConfig

Use `defineConfig(options)` to describe the limits for a comparison.
It returns the same object and provides TypeScript hints. Set
`budgets.maxCommitIncrease` to a percentage, such as `10` to allow 11 commits
when the baseline is 10. A component's `maxCommits` is an additional absolute
limit. Both limits apply.

### compareReports

Use `compareReports(baseline, current, config)` to compare the same scenario
across two runs. The default allows no increase in commits. The function
returns a row per tracker. **Assert on the returned rows** to fail a test.

```jsx
import React from 'react';
import { render } from '@testing-library/react';
import { expect, it } from 'vitest';
import { createRenderTracker } from 'react-stable-ref';
import { createReporter, defineConfig, compareReports } from 'react-stable-ref/reporting';

it('flags a second commit during startup', () => {
    const tracker = createRenderTracker({ name: 'Inbox' });
    const snapshot = createReporter([tracker]);
    const config = defineConfig({ components: { Inbox: { maxCommits: 1 } } });
    const inbox = text => <tracker.Profiler>{text}</tracker.Profiler>;

    const first = render(inbox('Ready'));
    const baseline = snapshot();
    first.unmount();

    tracker.reset();
    const second = render(inbox('Loading'));
    second.rerender(inbox('Ready'));
    const [row] = compareReports(baseline, snapshot(), config);

    expect(row).toMatchObject({ name: 'Inbox', before: 1, after: 2, failed: true });
    second.unmount();
});
```

This test deliberately introduces an extra commit. In a regression test,
load a reviewed baseline and expect `row.failed` to be `false`. Keep inputs,
React version, compiler and Strict Mode settings consistent.

To limit equivalent object replacements, set `budgets.maxUnstableReferences`.
Connect a monitor with `compare: 'deep'` and `onChange: tracker.record` first.
The limit counts events classified as `equivalent` per tracker. It excludes
function replacements and objects checked only by identity.

### CLI

Save each snapshot array as JSON. Run the following in the project with the
beta installed. The final config file is optional.

```sh
npx react-stable-ref compare baseline.json current.json budgets.json
```

Exit codes are `0` for pass, `1` for a regression and `2` for invalid input.
The CLI rejects missing trackers, duplicate names and zero-commit runs.
Reports store up to 256 distinct key and change-kind pairs per tracker.
Comparisons reject reports with dropped events.
See the [example baseline](examples/baseline.json) and [CI workflow](.github/workflows/check.yml).

## Visual helpers for debugging tests

| Helper | When to use it |
| --- | --- |
| `useRenderCount(initialCount)` | Display an approximate update count in an existing test fixture. It starts at 1 by default and advances after Effects run. |
| `<RenderCount />` | Show that estimate as a badge. Pass `count={0}` or another number to control the displayed value. |
| `<RenderOverlay trackers={[tracker]} />` | Inspect recent commits and dependency changes during a manual test. Import from `react-stable-ref/devtools` and mount outside the measured subtree. Pause freezes the display, reset clears measurements and export saves JSON. |

Use [createRenderTracker](#createrendertracker) for assertions. React can
retry renders and repeat Effect setup in development. The display helpers
cannot reliably count those attempts. Instrumentation is disabled in production.

## Contributing

Run `npm run check` for type checks, tests and the compiler comparison.
The [test suite](tests) contains more examples.

MIT © Daniel Del Core. Illustration by [Pablo Stanley, Open Peeps](https://www.openpeeps.com/).
