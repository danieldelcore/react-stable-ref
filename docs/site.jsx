import { renderToStaticMarkup } from 'react-dom/server';
import { css } from 'trousers';
import { ThemeProvider, loadTheme } from '@precursor/theme';
import Stack from '@precursor/stack';
import Inline from '@precursor/inline';

const theme = await loadTheme({ colorMode: 'light' });
const repo = 'https://github.com/danieldelcore/react-stable-ref';
const mast = css('masthead', {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: '18px',
    paddingBlock: '21px',
    borderBottom: '2px solid currentColor',
});
const hero = css('hero', {
    display: 'grid',
    alignItems: 'center',
    gridTemplateColumns: 'minmax(0, 57fr) minmax(0, 43fr)',
    gap: '2vw',
    paddingBlock: 'clamp(42px, 5vw, 74px)',
    '@media (max-width: 740px)': { gridTemplateColumns: 'minmax(0, 1fr)' },
});
const columns = css('columns', {
    display: 'grid',
    gridTemplateColumns: 'minmax(185px, 1fr) minmax(0, 3fr)',
    gap: '6vw',
    paddingBlock: '52px',
    '@media (max-width: 740px)': {
        gridTemplateColumns: 'minmax(0, 1fr)',
        paddingBlock: '28px',
    },
});
const action = css('action', {
    display: 'inline-flex',
    padding: '12px 20px',
    backgroundColor: 'var(--ink)',
    borderRadius: '32px',
    color: 'var(--paper)',
    fontWeight: 600,
    fontSize: '15px',
    textDecoration: 'none',
    ':hover': { backgroundColor: 'var(--blue)', color: 'white' },
});
const num = (i) => String(i + 1).padStart(2, '0');
function Home({ guides, version }) {
    return (
        <>
            <section css={hero} className="cover">
                <div>
                    <span className="meta">
                        React testing &nbsp; / &nbsp; v{version}
                    </span>
                    <h1>
                        Same value.
                        <br />
                        <em>New reference.</em>
                    </h1>
                    <p className="lead">
                        A little library of testing utilities for React
                        re-renders, unstable references and other things that
                        go round in circles.
                    </p>
                    <Inline gap="m">
                        <a css={action} href="start/">
                            Get started ↗
                        </a>
                        <a className="secondary" href="api/">
                            Explore the API →
                        </a>
                    </Inline>
                </div>
                <figure>
                    <img
                        src="logo.png"
                        width="1254"
                        height="1254"
                        alt="A determined red dachshund chasing its tail in a loop"
                    />
                    <figcaption>One more render!</figcaption>
                </figure>
            </section>
            <section className="rule" css={columns}>
                <div>
                    <span className="meta">Contents</span>
                    <h2>Field guide</h2>
                </div>
                <div className="chapters">
                    {guides.map((g, i) => (
                        <a key={g.id} href={g.id + '/'} className="row">
                            <span className="num">{num(i)}</span>
                            <span>
                                <strong>{g.title}</strong>
                                <small>{g.description}</small>
                            </span>
                            <span>↗</span>
                        </a>
                    ))}
                </div>
            </section>
        </>
    );
}
function Guide({ guides, id }) {
    const index = guides.findIndex((g) => g.id === id),
        g = guides[index],
        next = guides[index + 1];
    return (
        <div css={columns}>
            <aside>
                <nav aria-label="Chapters">
                    <Stack gap="s">
                        <span className="meta">Field guide</span>
                        {guides.map((entry, i) => (
                            <a
                                key={entry.id}
                                aria-current={
                                    id === entry.id ? 'page' : undefined
                                }
                                href={'../' + entry.id + '/'}
                            >
                                {num(i)} &nbsp; {entry.title}
                            </a>
                        ))}
                    </Stack>
                </nav>
            </aside>
            <article>
                <span className="meta">
                    Chapter {num(index)} / {num(guides.length - 1)}
                </span>
                <h1>{g.title}</h1>
                <div
                    className="prose"
                    dangerouslySetInnerHTML={{ __html: g.html }}
                />
                <a
                    className="next"
                    href={next ? '../' + next.id + '/' : '../api/'}
                >
                    Next &nbsp; / &nbsp; {next?.title ?? 'API reference'} →
                </a>
            </article>
        </div>
    );
}
function Reference({ api, highlight, guides }) {
    return (
        <div css={columns}>
            <aside>
                <nav aria-label="Packages">
                    <Stack gap="s">
                        <span className="meta">Entry points</span>
                        {api.map((m) => (
                            <a key={m.specifier} href={'#' + m.specifier}>
                                {m.specifier}
                            </a>
                        ))}
                    </Stack>
                </nav>
            </aside>
            <article>
                <span className="meta">Public exports</span>
                <h1>API reference</h1>
                <label className="filter" hidden>
                    Filter by name or purpose
                    <input type="search" placeholder="e.g. expectStable" />
                </label>
                <p id="results" role="status"></p>
                {api.map(({ specifier, entries }) => (
                    <section className="module" key={specifier}>
                        <h2 id={specifier}>{specifier}</h2>
                        {entries.map(
                            ({ name, type, summary, tags, signature }) => {
                                const id = specifier + '-' + name;
                                const guide =
                                    guides.find((g) =>
                                        g.body.includes('## ' + name + '\n'),
                                    ) ??
                                    guides.find((g) =>
                                        new RegExp('\\b' + name + '\\b').test(
                                            g.body,
                                        ),
                                    );
                                return (
                                    <section
                                        className="entry"
                                        key={name}
                                        id={id}
                                    >
                                        <h3>
                                            <a href={'#' + id}>{name}</a>
                                            <small>
                                                {type ? 'Type' : 'API'}
                                            </small>
                                        </h3>
                                        <p>{summary}</p>
                                        <pre>
                                            <code>
                                                {'import { ' +
                                                    (type ? 'type ' : '') +
                                                    name +
                                                    " } from '" +
                                                    specifier +
                                                    "';"}
                                            </code>
                                        </pre>
                                        {tags.length > 0 && (
                                            <dl>
                                                {tags.map(
                                                    ({ title, detail }, i) => (
                                                        <div key={i}>
                                                            <dt>{title}</dt>
                                                            <dd>{detail}</dd>
                                                        </div>
                                                    ),
                                                )}
                                            </dl>
                                        )}
                                        <details>
                                            <summary>
                                                TypeScript signature
                                            </summary>
                                            <pre>
                                                <code
                                                    dangerouslySetInnerHTML={{
                                                        __html: highlight(
                                                            signature,
                                                        ),
                                                    }}
                                                />
                                            </pre>
                                        </details>
                                        {guide && (
                                            <a
                                                className="example"
                                                href={
                                                    '../' +
                                                    guide.id +
                                                    '/' +
                                                    (guide.body.includes(
                                                        '## ' + name + '\n',
                                                    )
                                                        ? '#' +
                                                          name.toLowerCase()
                                                        : '')
                                                }
                                            >
                                                {guide.title} →
                                            </a>
                                        )}
                                    </section>
                                );
                            },
                        )}
                    </section>
                ))}
            </article>
        </div>
    );
}
export function render(data) {
    const { id, guides } = data,
        base = id ? '../' : './',
        guide = guides.find((g) => g.id === id);
    const title =
        guide?.title ??
        (id ? 'API reference' : 'A field guide to testing React');
    return (
        '<!doctype html>' +
        renderToStaticMarkup(
            <html lang="en">
                <head>
                    <meta charSet="utf-8" />
                    <meta
                        name="viewport"
                        content="width=device-width, initial-scale=1"
                    />
                    <title>{title + ' — React Stable Ref'}</title>
                    <meta
                        name="description"
                        content={
                            guide?.description ??
                            'Test reference stability, React commit counts and performance regressions in CI.'
                        }
                    />
                    <link rel="icon" href={base + 'logo.png'} />
                    <link rel="stylesheet" href={base + 'site.css'} />
                    <script defer src={base + 'client.js'} />
                </head>
                <body>
                    <ThemeProvider
                        initialTheme={theme}
                        selection={{ colorMode: 'light' }}
                    >
                        <div className="sheet">
                            <a className="skip" href="#main">
                                Skip to content
                            </a>
                            <header css={mast}>
                                <a className="brand" href={base}>
                                    <span aria-hidden="true">↻</span> React
                                    Stable Ref
                                </a>
                                <nav aria-label="Main">
                                    <Inline gap="l">
                                        <a
                                            href={base + 'start/'}
                                            aria-current={
                                                guide ? 'true' : undefined
                                            }
                                        >
                                            Guides
                                        </a>
                                        <a
                                            href={base + 'api/'}
                                            aria-current={
                                                id === 'api'
                                                    ? 'page'
                                                    : undefined
                                            }
                                        >
                                            API reference
                                        </a>
                                        <a href={repo}>GitHub ↗</a>
                                    </Inline>
                                </nav>
                            </header>
                            <main id="main">
                                {!id ? (
                                    <Home {...data} />
                                ) : guide ? (
                                    <Guide {...data} />
                                ) : (
                                    <Reference {...data} />
                                )}
                            </main>
                            <footer>
                                <Inline gap="m">
                                    <a href={repo}>GitHub</a>
                                    <a href="https://www.npmjs.com/package/react-stable-ref">
                                        npm
                                    </a>
                                    <a href={base + '../'}>Storybook</a>
                                </Inline>
                                <span>
                                    Set with{' '}
                                    <a href="https://danieldelcore.github.io/trousers/docs/">
                                        Trousers
                                    </a>{' '}
                                    and{' '}
                                    <a href="https://danieldelcore.github.io/precursor/docs/">
                                        Precursor
                                    </a>
                                </span>
                            </footer>
                        </div>
                    </ThemeProvider>
                </body>
            </html>,
        )
    );
}
