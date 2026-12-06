import { createSignal } from 'solid-js'

import { loadPlan } from '../server/functions/plans.ts'

/** Views may use Solid; `server/functions/` are RPC stubs in the browser. */
export const usePlan = () => {
    const [n] = createSignal(0)
    return { n, loadPlan }
}
