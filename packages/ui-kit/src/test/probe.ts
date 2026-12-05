/**
 * `@alecsibilia/ui-kit/test/probe`: the kit runtime pieces an app's browser
 * probes drive directly under Solid's client build (`bun
 * --conditions=browser <name>.probe.ts`). JSX-free on purpose: Bun can't
 * load the kit's `.tsx` view parts outside a Solid compiler, so a probe
 * imports these instead of `/view`.
 */
export { createKitScope, type KitScope } from '../runtime/query-scope.ts'
export { createModel } from '../view/model.ts'
export { pageModelIn } from '../view/page-model.ts'
export { byId, liveView } from '../ui/list-keys.ts'
