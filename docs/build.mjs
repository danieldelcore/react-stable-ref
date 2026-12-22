import {
    readFileSync,
    writeFileSync,
    copyFileSync,
    mkdirSync,
    rmSync,
} from 'node:fs';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import trousers from '@trousers/esbuild';
import MarkdownIt from 'markdown-it';
import hljs from 'highlight.js';
import { JSDOM } from 'jsdom';
import { readApi } from './api.mjs';

process.chdir(fileURLToPath(new URL('.', import.meta.url)));
const pkg = JSON.parse(readFileSync('../package.json'));
const api = readApi(pkg);
const readme = readFileSync('../README.md', 'utf8');
const guideData = [
    [
        'start',
        'Test setup',
        'expectHook',
        'Install the tools and run a first test.',
    ],
    [
        'hooks',
        'expectHook',
        'diffDependencies',
        'Test a project picker and a checkout callback.',
    ],
    [
        'identity',
        'diffDependencies',
        'createRenderTracker',
        'Keep search filters stable across pages.',
    ],
    [
        'commits',
        'createRenderTracker',
        'useDependencyMonitor',
        'Measure shipping totals and invoice updates.',
    ],
    [
        'dependencies',
        'useDependencyMonitor',
        'useRenderStressTest',
        'Catch duplicate requests and unexpected resets.',
    ],
    [
        'stress',
        'useRenderStressTest',
        'Compare test runs',
        'Protect unsent drafts during refreshes.',
    ],
    [
        'ci',
        'Compare test runs',
        'Visual helpers for debugging tests',
        'Compare commit counts across releases.',
    ],
    [
        'debug',
        'Visual helpers for debugging tests',
        'Contributing',
        'Inspect a test fixture as it updates.',
    ],
];
const titles = [
    'Getting started',
    'Hook stability',
    'Comparing references',
    'Commit budgets',
    'Dependency changes',
    'Stress testing',
    'Regression testing',
    'Visual helpers',
];
const md = new MarkdownIt({
    highlight: (source, lang) =>
        hljs.getLanguage(lang)
            ? hljs.highlight(source, { language: lang }).value
            : '',
});
const slug = (s) =>
    s
        .toLowerCase()
        .replace(/[^a-z0-9 ]/g, '')
        .replaceAll(' ', '-');
md.renderer.rules.heading_open = (tokens, i) =>
    '<' + tokens[i].tag + ' id="' + slug(tokens[i + 1].content) + '">';
const guides = guideData.map(([id, from, to, description], i) => {
    const start = readme.indexOf('\n## ' + from + '\n'),
        end = readme.indexOf('\n## ' + to + '\n');
    if (start < 0 || end <= start)
        throw new Error('Missing guide section: ' + from);
    let body = readme.slice(start, end);
    if ([0, 6, 7].includes(i)) body = body.slice(body.indexOf('\n', 1));
    if (i === 0)
        body +=
            '\n### Your first assertion\n\n' +
            readme.split('\n## expectHook\n')[1].split('\n## ')[0];
    return { id, title: titles[i], description, body };
});
for (const g of guides) {
    const linked = g.body
        .replace(/\]\(#([\w-]+)\)/g, (_, hash) => {
            const target = guides.find((d) =>
                d.body
                    .split('\n')
                    .some(
                        (line) =>
                            /^##+ /.test(line) &&
                            slug(line.replace(/^#+ /, '')) === hash,
                    ),
            );
            if (!target) throw new Error('No guide for ' + hash);
            return '](../' + target.id + '/#' + hash + ')';
        })
        .replace(
            /\]\((examples\/|\.github\/)/g,
            '](https://github.com/danieldelcore/react-stable-ref/blob/master/$1',
        );
    g.html = md.render(linked);
}
rmSync('dist', { recursive: true, force: true });
mkdirSync('dist');
await build({
    absWorkingDir: process.cwd(),
    entryPoints: ['./site.jsx'],
    outfile: '.build/render.mjs',
    platform: 'node',
    format: 'esm',
    packages: 'external',
    bundle: true,
    jsx: 'automatic',
    jsxImportSource: '@trousers/react',
    plugins: [trousers()],
});
const { render } = await import('./.build/render.mjs');
const files = new Map();
for (const id of ['', ...guides.map((g) => g.id), 'api']) {
    const html = render({
        id,
        guides,
        api,
        version: pkg.version,
        highlight: (source) =>
            hljs.highlight(source, { language: 'typescript' }).value,
    });
    const path = id ? id + '/' : '';
    mkdirSync('dist/' + path, { recursive: true });
    writeFileSync('dist/' + path + 'index.html', html);
    files.set(path, new JSDOM(html).window.document);
}
const css = ['@precursor/theme', '@precursor/stack', '@precursor/inline'].map(
    (pkg) =>
        readFileSync(
            fileURLToPath(import.meta.resolve(pkg + '/styles.css')),
            'utf8',
        ).replace(/\/\*# sourceMappingURL=.*?\*\//g, ''),
);
writeFileSync(
    'dist/site.css',
    [
        ...css,
        ...['.build/render.css', 'site.css'].map((f) =>
            readFileSync(f, 'utf8'),
        ),
    ].join('\n'),
);
for (const [pkg, files] of Object.entries({
    '@fontsource-variable/newsreader': [
        'newsreader-latin-standard-normal',
        'newsreader-latin-standard-italic',
    ],
    '@fontsource-variable/public-sans': ['public-sans-latin-wght-normal'],
    '@fontsource/ibm-plex-mono': ['ibm-plex-mono-latin-400-normal'],
})) {
    for (const file of files)
        copyFileSync(
            'node_modules/' + pkg + '/files/' + file + '.woff2',
            'dist/' + file + '.woff2',
        );
    copyFileSync(
        'node_modules/' + pkg + '/LICENSE',
        'dist/' + pkg.split('/')[1] + '-LICENSE.txt',
    );
}
copyFileSync('../assets/logo.png', 'dist/logo.png');
copyFileSync('client.js', 'dist/client.js');
for (const [path, page] of files) {
    for (const link of page.querySelectorAll('a[href]')) {
        const url = new URL(
            link.getAttribute('href'),
            'https://local/docs/' + path,
        );
        if (
            url.origin !== 'https://local' ||
            !url.pathname.startsWith('/docs/')
        )
            continue;
        const dest = files.get(url.pathname.slice(6));
        if (!dest || (url.hash && !dest.getElementById(url.hash.slice(1))))
            throw new Error('Broken link in ' + path + ': ' + url);
    }
}
console.log(
    files.size,
    'pages and',
    api.flatMap((m) => m.entries).length,
    'documented exports',
);
