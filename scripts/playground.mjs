import { build } from 'esbuild';
import { writeFileSync } from 'node:fs';
const { outputFiles } = await build({
    stdin: {
        contents:
            "import {createRoot} from 'react-dom/client';import {Playground} from './examples/Playground.stories.tsx';createRoot(document.getElementById('app')).render(<Playground/>)",
        resolveDir: process.cwd(),
        loader: 'tsx',
    },
    bundle: true,
    write: false,
    minify: true,
    jsx: 'automatic',
    define: { 'process.env.NODE_ENV': '"development"' },
});
const html =
    '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>React Stable Ref</title><div id="app"></div><script>' +
    outputFiles[0].text.replaceAll('</script', '<\\/script') +
    '</script></html>';
writeFileSync('playground.html', html);
