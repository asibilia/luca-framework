// The virtual modules the kit's Vite plugin serves to its dev middleware
// (`dev-middleware.ts`), which the Solid plugin loads in the dev server's
// SSR module graph.
declare module 'virtual:ui-kit/server-app' {
    import type { ServerApp } from '../worker/server-app.ts'

    /** The app's server side (`src/server/layer.ts` `serverApp`). */
    export const serverApp: ServerApp<unknown>
}

declare module 'virtual:ui-kit/dev-config' {
    import type { LocalConfig } from './local-config.ts'

    /** The local workerd files and every binding name the app declares. */
    const config: {
        readonly local: LocalConfig
        readonly names: readonly string[]
    }
    export default config
}
