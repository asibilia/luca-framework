---
'@alecsibilia/ui-kit': minor
'@alecsibilia/oxlint-plugin-ui-kit': minor
'@luca/ui-kit-demo': patch
---

The UI kit's public functions now take one object argument instead of positional arguments (luca's coding standard), for example `hrefFor({ table, route })`, `navigate({ href, replace })`, `createQueryRegistry({ id, queries })`, `ctx.mutate({ mutation, input, toMessage })` and `runRead({ policy, program })`. Key names are the old parameter names. Kept positional on purpose: `update`-shaped functions (`updateRouter(model, msg)`), `story(update, init)`, `matchTag(value, handlers)`, callbacks whose shape a platform fixes (Solid's `handleNoJS`, the Worker route), and single-argument functions. The lint plugin's `no-public-cache-with-session`, `live-room-authorize` and `no-hardcoded-route-strings` rules read the new call shapes.

Migration: wrap the arguments in an object named after the parameters, e.g. `roomRef(LIVE_ROOMS, 'plan', id)` becomes `roomRef({ decl: LIVE_ROOMS, type: 'plan', key: id })`, and `every(1000, toMessage, { key })` becomes `every({ ms: 1000, toMessage, key })` (trailing option objects are spread into the one object). The PR lists every changed signature.
