import { Context, Layer } from 'effect'

interface RequestInfoShape {
    /** The request URL (`http://localhost/` outside a request: a cron, a probe). */
    readonly url: URL
    /** `CF-Connecting-IP`; absent under `vite dev` and outside a request. */
    readonly client_ip: string | undefined
}

/**
 * What a program may know about the request it serves, provided per call
 * (rate limit keys, absolute URLs). Never the raw request: programs stay
 * testable with a plain value.
 */
export class RequestInfo extends Context.Service<
    RequestInfo,
    RequestInfoShape
>()('@alecsibilia/ui-kit/server/RequestInfo') {
    static layer(info: RequestInfoShape): Layer.Layer<RequestInfo> {
        return Layer.succeed(RequestInfo, info)
    }
}
