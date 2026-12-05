/**
 * `@alecsibilia/ui-kit/server` as a browser bundle sees it (the `browser`
 * export condition): only `GET`. An app's `"use server"` modules ship to
 * the browser as RPC stubs (Solid's compiler replaces each body), and the
 * one value they still import there is the `GET` wrapper. Anything else a
 * browser module imports from `/server` is a missing export: the client
 * build fails, which is the side guard.
 */
export { GET } from '@solidjs/web/server-functions'
