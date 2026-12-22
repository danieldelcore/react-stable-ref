<p align="center">
  <img width="300" src="./assets/logo.png" alt="A determined red dachshund chasing its tail in a loop">
</p>

# react-stable-ref

[Documentation](https://danieldelcore.github.io/react-stable-ref/docs/) · [API reference](https://danieldelcore.github.io/react-stable-ref/docs/api/) · [Storybook](https://danieldelcore.github.io/react-stable-ref/)

Test whether your React hooks keep the same references across renders and how
many times React updates a component during an interaction. Install this as a
**dev dependency** and use it in your test files. Your application code can stay unchanged.

The examples include tiny components and hooks so you can run each test on its own.
In your test suite, import the component or hook you already use.

A reference is **stable** when you get the same object, array or function back.
Two arrays can both contain `['Alex']` and still be different arrays. That
matters when a consumer uses the array as an Effect dependency and a fresh
array makes it resubscribe.

| What do you want to test? | Start here |
| --- | --- |
| Does my hook return the same list on every render? | [expectHook](#expecthook) |
| Does one field stay stable when an unrelated prop changes? | [expectStable](#expectstable) |
| Which fields changed between two results? | [diffDependencies](#diffdependencies) |
| How many updates did a click cause? | [createRenderTracker](#createrendertracker) |
| Which dependencies changed over several renders? | [useDependencyMonitor](#usedependencymonitor) |
| Can I reproduce a problem by forcing more renders? | [useRenderStressTest](#userenderstresstest) |
| Did a change exceed our limits in CI? | [compareReports](#comparereports) |

For a complete component example, start with [express shipping](#createrendertracker).
For a hook that makes duplicate requests, see [product search](#usedependencymonitor).

## Test setup

In a React 18.2 or 19 project with a matching version of React DOM, install
the library and test tools as development dependencies.

```sh
npm install -D react-stable-ref@1 @testing-library/react@16 @testing-library/dom vitest jsdom
```

**Upgrading from 0.5?** Version 1 uses ESM and requires React 18.2 or 19.
The original hooks remain available. `useStableRefTester` now stops after
ten updates. `useWhichDepChanged` compares values with `Object.is`.
Production builds disable the diagnostic hooks and overlay.

Each example is a standalone Vitest test. Copy one into `stability.test.jsx`
and run `npx vitest run --environment jsdom stability.test.jsx`.

## expectHook

Use `expectHook(() => useSomething()).rerender(n).toRemainStable()` when
**the entire return value** should stay the same with unchanged inputs.

A project picker feeds a memoized list. If the projects haven't changed,
filtering them again would give the list a fresh array on every parent update.

```jsx
import { useMemo } from 'react';
import { expect, it } from 'vitest';
import { renderHook } from '@testing-library/react';
import { expectHook } from 'react-stable-ref/testing';

function useActiveProjects(projects) {
    return useMemo(() => projects.filter(p => !p.archived), [projects]);
}

it('hides archived projects and reuses the visible list between updates', () => {
    const projects = [{ name: 'Atlas' }, { name: 'Old site', archived: true }];
    const picker = renderHook(() => useActiveProjects(projects));
    expect(picker.result.current).toEqual([{ name: 'Atlas' }]);
    picker.unmount();

    expectHook(() => useActiveProjects(projects)).rerender(5).toRemainStable();
});
```

The helper mounts the hook, compares each result with the first using
`Object.is`, then unmounts. Calling `.rerender()` runs one update. Try returning
`projects.filter(p => !p.archived)` directly without a compiler. The list
still contains Atlas, but the stability check catches the new array.

## expectStable

Use `expectStable(before, after)` when **you control what changes** or only
one part of the result needs to stay stable. It throws if the two values
differ by `Object.is`.

A cart's quantity changes frequently. Its checkout button only needs a new
payment handler when the order changes.

```jsx
import { useCallback } from 'react';
import { renderHook } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { expectStable } from 'react-stable-ref/testing';

function useCart({ orderId, quantity, pay }) {
    const checkout = useCallback(() => pay(orderId), [orderId, pay]);
    return { total: quantity * 12, checkout };
}

it('updates the total without replacing checkout, then pays the new order', () => {
    const pay = vi.fn();
    const cart = renderHook(useCart, {
        initialProps: { orderId: 'A', quantity: 1, pay },
    });
    const before = cart.result.current.checkout;

    cart.rerender({ orderId: 'A', quantity: 2, pay });
    expect(cart.result.current.total).toBe(24);
    expectStable(before, cart.result.current.checkout);

    cart.rerender({ orderId: 'B', quantity: 1, pay });
    cart.result.current.checkout();
    expect(pay).toHaveBeenCalledWith('B');
    cart.unmount();
});
```

Checking the whole cart would fail because its total changed. Checking only
the callback could miss an old order ID. The final assertion catches that bug.

## diffDependencies

Use `diffDependencies(before, after, compare?)` when a stability assertion
fails and you want to see **which named values changed**. It works without
mounting React and returns an empty array when everything stayed the same.

When someone goes to the next page of search results, the page number should
change and the active filters should stay intact.

```jsx
import { expect, it } from 'vitest';
import { diffDependencies } from 'react-stable-ref';

function nextPage(search) {
    return { ...search, page: search.page + 1 };
}

it('keeps the same filters when paging through sale items', () => {
    const search = { page: 1, filters: { onSale: true } };
    const next = nextPage(search);

    expect(next.page).toBe(2);
    expect(diffDependencies(search, next, 'deep')).toEqual([
        { key: 'page', kind: 'value' },
    ]);
});
```

If a refactor copies `filters` as well, the failure includes
`{ key: 'filters', kind: 'equivalent' }`. A filter picker watching that
reference could now reset its selection on every page change.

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

A checkout should show the new total as soon as the shopper selects express
shipping. Updating the total in an Effect would add a second commit.

```jsx
import React, { useState } from 'react';
import { fireEvent, render } from '@testing-library/react';
import { expect, it } from 'vitest';
import { createRenderTracker } from 'react-stable-ref';

function Shipping() {
    const [express, setExpress] = useState(false);
    return (
        <label>
            <input type="checkbox" checked={express}
                onChange={e => setExpress(e.target.checked)} />
            Express shipping · Total ${express ? 35 : 25}
        </label>
    );
}

it('shows the express total in the same update as the checkbox', () => {
    const tracker = createRenderTracker({ name: 'Shipping' });
    const view = render(<tracker.Profiler><Shipping /></tracker.Profiler>);
    tracker.reset(); // Exclude the initial mount.

    fireEvent.click(view.getByRole('checkbox'));

    expect(view.getByRole('checkbox').checked).toBe(true);
    expect(view.getByText(/Total \$35/)).toBeTruthy();
    expect(tracker.getReport().commits).toBe(1);
    view.unmount();
});
```

Check the behaviour first. A broken checkbox could produce zero commits.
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

A customer can edit an order note without changing the invoice. Put the
profiler **inside** the memoized preview to count only its own updates.

```jsx
import React, { memo, useState } from 'react';
import { fireEvent, render } from '@testing-library/react';
import { expect, it } from 'vitest';
import { createRenderTracker, matchers } from 'react-stable-ref/testing';

expect.extend(matchers);

it('keeps the invoice preview mounted without redrawing it while typing', () => {
    const tracker = createRenderTracker({ name: 'Invoice' });
    const Invoice = memo(function Invoice({ total }) {
        return <tracker.Profiler><p>Amount due: ${total}</p></tracker.Profiler>;
    });

    function Order() {
        const [note, setNote] = useState('');
        return <>
            <input aria-label="Order note" value={note}
                onChange={e => setNote(e.target.value)} />
            <Invoice total={42} />
        </>;
    }

    const view = render(<Order />);
    const input = view.getByLabelText('Order note');
    fireEvent.change(input, { target: { value: 'Leave at door' } });

    expect(input.value).toBe('Leave at door');
    expect(view.getByText('Amount due: $42')).toBeTruthy();
    expect(tracker).toHaveCommittedAtMost(1); // Mount only.
    view.unmount();
});
```

Try passing an inline object such as `options={{}}` to `Invoice`. Without a
compiler, each keystroke creates a new prop and defeats memoization. The
amount still looks correct, but the test reports a second commit.

### RenderTracker

Use `<RenderTracker>` when you only need a callback for each limit exceeded.
It takes the same options as `createRenderTracker` at mount. For a password
field, allow one commit to mount and one to reveal the password.

```jsx
import React, { useState } from 'react';
import { fireEvent, render } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { RenderTracker } from 'react-stable-ref';

function PasswordField() {
    const [visible, setVisible] = useState(false);
    return <>
        <input aria-label="Password" type={visible ? 'text' : 'password'} />
        <button onClick={() => setVisible(!visible)}>{visible ? 'Hide' : 'Show'}</button>
    </>;
}

it('reveals the password without clearing what the user typed', () => {
    const warn = vi.fn();
    const view = render(
        <RenderTracker maxCommits={2} onViolation={warn}>
            <PasswordField />
        </RenderTracker>
    );
    const input = view.getByLabelText('Password');
    fireEvent.change(input, { target: { value: 'example' } });
    fireEvent.click(view.getByRole('button', { name: 'Show' }));

    expect(view.getByLabelText('Password').type).toBe('text');
    expect(view.getByLabelText('Password').value).toBe('example');
    expect(warn).not.toHaveBeenCalled();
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

Opening a product's details should leave its search request alone. Changing
the category should fetch a new set of products. The test watches the exact
request object the hook passes to the API.

```jsx
import { useEffect, useMemo } from 'react';
import { renderHook } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { useDependencyMonitor } from 'react-stable-ref';

function useProducts(category, load) {
    const request = useMemo(() => ({ category }), [category]);
    useEffect(() => { load(request); }, [load, request]);
    return request;
}

it('fetches products only when the category changes', () => {
    const load = vi.fn();
    const changes = vi.fn();
    const view = renderHook(({ category }) => {
        const request = useProducts(category, load);
        useDependencyMonitor('Products', { request }, {
            compare: 'deep', onChange: changes,
        });
    }, { initialProps: { category: 'Books', selected: null } });
    load.mockClear(); // Ignore the initial fetch.

    view.rerender({ category: 'Books', selected: 'Dune' });
    expect(load).not.toHaveBeenCalled();
    expect(changes).not.toHaveBeenCalled();

    view.rerender({ category: 'Music', selected: null });
    expect(load).toHaveBeenCalledTimes(1);
    expect(load).toHaveBeenCalledWith({ category: 'Music' });
    expect(changes).toHaveBeenCalledWith([{ key: 'request', kind: 'different' }]);
    view.unmount();
});
```

If selecting Dune causes another request, check the recorded changes.
An `equivalent` request means the hook rebuilt the same search parameters.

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

A sort change should take the reader back to page one and preserve their
search. Observe the actual state returned by the hook after the action.

```jsx
import { useState } from 'react';
import { act, renderHook } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { useWhichDepChanged } from 'react-stable-ref';

function useSearch(initial) {
    const [search, setSearch] = useState(initial);
    const sortBy = sort => setSearch(s => ({ ...s, sort, page: 1 }));
    return { search, sortBy };
}

it('resets pagination but keeps the query when sorting by price', () => {
    const changes = vi.fn();
    const view = renderHook(() => {
        const result = useSearch({ query: 'shoes', page: 3, sort: 'rating' });
        useWhichDepChanged(result.search, changes);
        return result;
    });

    act(() => view.result.current.sortBy('price'));

    expect(view.result.current.search.query).toBe('shoes');
    expect(changes).toHaveBeenCalledWith({
        page: { from: 3, to: 1 },
        sort: { from: 'rating', to: 'price' },
    });
    view.unmount();
});
```

## useRenderStressTest

Use `useRenderStressTest(options)` when you need repeated renders to reproduce
a problem. Pass `step` to a test button to trigger one update per click.
When calling `step()` directly in a hook test, wrap the call in `act` instead.

A chat sidebar might refresh while someone is typing. Simulate two parent
updates and check that the editor keeps the unsent message.

```jsx
import React, { useState } from 'react';
import { fireEvent, render } from '@testing-library/react';
import { expect, it } from 'vitest';
import { useRenderStressTest } from 'react-stable-ref';

function ReplyBox() {
    const [draft, setDraft] = useState('');
    return <textarea aria-label="Reply" value={draft}
        onChange={e => setDraft(e.target.value)} />;
}

function ChatFixture() {
    const { step, count } = useRenderStressTest({ iterations: 2 });
    return <>
        <button onClick={step}>Refresh sidebar ({count})</button>
        <ReplyBox />
    </>;
}

it('preserves the draft across sidebar refreshes', () => {
    const chat = render(<ChatFixture />);
    fireEvent.change(chat.getByLabelText('Reply'), { target: { value: 'Almost done' } });
    fireEvent.click(chat.getByRole('button'));
    fireEvent.click(chat.getByRole('button'));

    expect(chat.getByText('Refresh sidebar (2)')).toBeTruthy();
    expect(chat.getByLabelText('Reply').value).toBe('Almost done');
    chat.unmount();
});
```

Read the textarea again after refreshing. If someone adds a changing
`key` to the editor, React will replace it and the new textarea will be empty.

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

A saved baseline says filtering the contacts list took one commit after
mount. Check that the same search still returns the right contact within
that limit.

```jsx
import React, { useState } from 'react';
import { fireEvent, render } from '@testing-library/react';
import { expect, it } from 'vitest';
import { createRenderTracker } from 'react-stable-ref';
import { createReporter, defineConfig, compareReports } from 'react-stable-ref/reporting';

function Contacts() {
    const [query, setQuery] = useState('');
    const matches = ['Alex', 'Kim'].filter(name => name.startsWith(query));
    return <>
        <input aria-label="Find contact" onChange={e => setQuery(e.target.value)} />
        <ul>{matches.map(name => <li key={name}>{name}</li>)}</ul>
    </>;
}

it('filters contacts within the previous release’s commit budget', () => {
    const baseline = [{ version: 1, name: 'Contacts', commits: 1, dependencies: [] }];
    const tracker = createRenderTracker({ name: 'Contacts' });
    const snapshot = createReporter([tracker]);
    const config = defineConfig({ budgets: { maxCommitIncrease: 0 } });
    const view = render(<tracker.Profiler><Contacts /></tracker.Profiler>);
    tracker.reset();

    fireEvent.change(view.getByLabelText('Find contact'), { target: { value: 'Ki' } });

    expect(view.getByRole('listitem').textContent).toBe('Kim');
    const [row] = compareReports(baseline, snapshot(), config);
    expect(row).toMatchObject({ name: 'Contacts', failed: false });
    view.unmount();
});
```

The example uses an inline baseline. In CI, load the saved snapshot from a
reviewed revision. Keep inputs, React version, compiler and Strict Mode settings
consistent. Deriving the filtered list in an Effect would add another commit
and fail the comparison even though the final list still shows Kim.

To limit equivalent object replacements, set `budgets.maxUnstableReferences`.
Connect a monitor with `compare: 'deep'` and `onChange: tracker.record` first.
The limit counts events classified as `equivalent` per tracker. It excludes
function replacements and objects checked only by identity.

### CLI

Save each snapshot array as JSON. Run the following in the project with the
library installed. The final config file is optional.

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

Run `npm ci` and `npm ci --prefix docs`, then `npm run docs:build` to generate
the static site in `docs/dist`. Serve that directory with a local HTTP server.
Guide chapters reuse this README. The reference reads public entry points
from package.json and JSDoc from the emitted TypeScript declarations.
Add a summary to every new export. Pushes to master rebuild and deploy
Storybook at the Pages root and the guide under /docs/.

Use Node 24 and run `npm ci`, then `npm run check` for type checks, tests and the compiler comparison.
The [test suite](tests) contains more examples.

MIT © Daniel Del Core.
