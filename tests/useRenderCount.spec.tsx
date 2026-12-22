import { it, describe, expect, afterEach } from 'vitest';
import React, { FC } from 'react';
import { render, cleanup } from '@testing-library/react';
import useRenderCount from '../src/useRenderCount.js';

const UnstableButton: FC = () => {
    const count = useRenderCount();
    return <button type="button">{count}</button>;
};

afterEach(cleanup);
describe('useRenderCount', () => {
    it('should initialize the count at 1', () => {
        const { queryByText } = render(<UnstableButton />);
        expect(queryByText('1')).not.toBe(null);
    });

    it('should count every render correctly', () => {
        const { rerender, queryByText } = render(<UnstableButton />);

        rerender(<UnstableButton />);
        rerender(<UnstableButton />);
        rerender(<UnstableButton />);

        expect(queryByText('4')).not.toBe(null);
    });
});
