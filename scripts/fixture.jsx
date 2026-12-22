import { useDependencyMonitor } from '../lib/index.js';
export function People({ tick, record }) {
    const options = { sort: 'name' };
    useDependencyMonitor(
        'People',
        { options },
        { compare: 'deep', onChange: record },
    );
    return <span>{tick}</span>;
}
