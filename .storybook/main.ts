import type { StorybookConfig } from '@storybook/react-vite';
export default {
    framework: '@storybook/react-vite',
    stories: ['../examples/*.stories.tsx'],
    viteFinal(config) {
        config.resolve = {
            ...config.resolve,
            alias: [
                {
                    find: /^react-dom\/client$/,
                    replacement: 'react-dom/profiling',
                },
                ...(Array.isArray(config.resolve?.alias)
                    ? config.resolve.alias
                    : Object.entries(config.resolve?.alias ?? {}).map(
                          ([find, replacement]) => ({ find, replacement }),
                      )),
            ],
        };
        config.define = { ...config.define, __STABLE_REF_DEMO__: true };
        return config;
    },
} satisfies StorybookConfig;
