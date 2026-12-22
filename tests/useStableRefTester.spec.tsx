import { it, describe, expect, vi, beforeEach, afterEach } from 'vitest';
import React, { useEffect, FC, ReactNode } from 'react';
import { render, act, cleanup } from '@testing-library/react';
import useStableRefTester from '../src/useStableRefTester.js';

interface ButtonProps {
    onRender: () => void;
    children: ReactNode;
}

beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
});
afterEach(() => {
    vi.useRealTimers();
});

describe('useStableRefTester', () => {
    afterEach(() => cleanup());

    it('triggers a rerender at every interval', () => {
        const UnstableButton: FC<ButtonProps> = ({ onRender, children }) => {
            const unstableArray = ['1', '2', '3'];
            useStableRefTester();

            useEffect(() => {
                onRender();
            }, [unstableArray]);

            return <button type="button">{children}</button>;
        };

        const onRender = vi.fn();

        render(
            <UnstableButton onRender={onRender}>Hello world</UnstableButton>,
        );

        act(() => {
            vi.advanceTimersByTime(1000);
        });

        expect(onRender).toHaveBeenCalledTimes(2);
    });

    it('does not trigger a rerender at every interval with a stable reference', () => {
        const StableButton: FC<ButtonProps> = ({ onRender, children }) => {
            const unstableArray = ['1', '2', '3'];
            const stableArrayHash = JSON.stringify(unstableArray);

            useStableRefTester();

            useEffect(() => {
                onRender();
            }, [stableArrayHash]);

            return <button type="button">{children}</button>;
        };

        const onRender = vi.fn();

        render(<StableButton onRender={onRender}>Hello world</StableButton>);

        act(() => {
            vi.advanceTimersByTime(1000);
        });

        expect(onRender).toHaveBeenCalledTimes(1);
    });
});
