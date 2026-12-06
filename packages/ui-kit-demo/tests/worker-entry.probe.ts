/**
 * Runs the built Worker (`dist/server/server.js`, path in argv[2]) under
 * Bun with an empty `env` (no D1/R2: a page that needed data would fail)
 * and a fake feed Durable Object, and prints what it answers as JSON for
 * `tests/worker-entry.e2e.test.ts`. A separate process: the bundle carries its
 * own Solid server runtime, which must not share globals with other tests.
 */
interface Probe {
    readonly status: number
    readonly contentType: string | null
    readonly serverTiming: string | null
    readonly csp: string | null
    readonly notFoundPage: boolean
    /** `<title>` text, `robots` content and whether a canonical link is in the `<head>`. */
    readonly head: {
        readonly title: string
        readonly robots: string
        readonly canonical: boolean
        readonly inHead: boolean
    }
}

const worker = (await import(process.argv[2] ?? '')) as {
    default: {
        fetch(request: Request, env: unknown, ctx: unknown): Promise<Response>
    }
}
const feedOpened: string[] = []
const env = {
    FEED_CHANNEL: {
        idFromName: (name: string) => name,
        get: () => ({
            fetch: async (request: Request) => {
                feedOpened.push(request.headers.get('origin') ?? '')
                return new Response(null, { status: 204 })
            },
        }),
    },
}
const ctx = { waitUntil() {} }

async function probe(path: string, init: RequestInit = {}): Promise<Probe> {
    const response = await worker.default.fetch(
        new Request(`https://spike.example${path}`, init),
        env,
        ctx
    )
    const body = await response.text()
    return {
        status: response.status,
        contentType: response.headers.get('content-type'),
        serverTiming: response.headers.get('server-timing'),
        csp: response.headers.get('content-security-policy'),
        notFoundPage:
            body.includes('data-testid="not-found-card"') ||
            body.includes('not-found-card'),
        head: {
            title: /<title[^>]*>([^<]*)<\/title>/.exec(body)?.[1] ?? '',
            robots:
                /<meta name="robots" content="([^"]*)"/.exec(body)?.[1] ?? '',
            canonical: body.includes('rel="canonical"'),
            // Whole render: the head tags land before `</head>`, not in a later chunk.
            inHead:
                body.indexOf('<title') > -1 &&
                body.indexOf('<title') < body.indexOf('</head>'),
        },
    }
}

const upgrade = (origin: string) => ({
    headers: { Upgrade: 'websocket', Origin: origin },
})

console.log(
    JSON.stringify({
        nope: await probe('/nope', { headers: { accept: 'text/html' } }),
        nestedNope: await probe('/a/b/c'),
        postNope: await probe('/nope', { method: 'POST' }),
        asset: await probe('/assets/missing-abc123.js'),
        image: await probe('/missing.png'),
        serverFunction: await probe('/_server/nope'),
        sameOrigin: await probe('/live/feed', upgrade('https://spike.example')),
        crossOrigin: await probe('/live/feed', upgrade('https://evil.example')),
        feedOpened,
    })
)

export {}
