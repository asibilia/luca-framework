import {
    LayerCategory,
    type ArchitectureStepSpec,
} from './architecture-content.ts'
import {
    kitAgentActionsSource,
    kitAgentSurfaceSource,
    kitFormStateSource,
    kitFormSource,
    kitHeadViewSource,
    kitHeadSource,
    kitSeoSource,
    kitCommandsSource,
    kitMutationDefSource,
    kitQueryDefSource,
    kitRouteModelSource,
    kitRouteTableSource,
    kitSubscriptionsSource,
    kitScopeSource,
    kitMatchSource,
    kitModelSource,
    kitQueryEffectsSource,
    kitQueryOkSource,
    kitQuerySource,
    plannerCommandsSource,
    accountModelSource,
    plannerModelSource,
    routeModelSource,
    plannerMutationsSource,
    signInPageSource,
    planDetailPageSource,
    plannerQueriesSource,
    routesSource,
    siteSource,
    makeListenSnippet,
    makeQueryPanelsSnippet,
    makeSnippet,
} from './architecture-snippet-sources.lazy.ts'

/** The workbench steps on reads, models, islands and the closed kit. */
export const ARCHITECTURE_CORE_STEPS: readonly ArchitectureStepSpec[] = [
    {
        id: 'app-query-panels',
        shortLabel: '01 character-panels.tsx',
        title: '<Query> with exhaustive error={{ Tag: (e) => <View/>, Unexpected }} case objects',
        layer: LayerCategory.Streaming,
        controlsOnDemo:
            'Character Overview + header badge (same query + input, one server call), Break / Fix control, Telemetry typed error + Retry, and the <AppScope> root.',
        why: "error is either omitted (kit default notice + kit-internal Try again) or an exhaustive case object typed like <Match>: a missing tag, a missing Unexpected, or the old function form fail tsc. App code never calls retry; retrying is a Message whose update returns the kit's Refetch Command (or changes `input`). Both character <Query>s share one fetch through <AppScope> (Way 1), each rendering its own in-place error. App.tsx renders the route table (routes.ts: path, render mode, lazy page, NotFound) through createRoutePages.",
        snippet: makeQueryPanelsSnippet(),
    },
    {
        id: 'routes-params',
        shortLabel: '01b routes.ts',
        title: 'One route table: path params, search params, auth, render mode',
        layer: LayerCategory.Streaming,
        controlsOnDemo:
            'Nav links, /plans/:planId?tab=gear|stats (tabs are URLs; Back / Forward work), /account (auth: required), /sign-in?next=..., and the 404 page.',
        why: "routes.ts declares every route's path pattern, search params (plain-data decoders with fallbacks: searchParam.oneOf / text / int), render mode, ssr (whole by default; stream is opt-in), auth, head and lazy page. The same pure matcher runs in the Worker (routeEntryFor: entry, tag, decoded params, before any render, so auth redirects need no page code), in the route model (matchRoute, hrefFor) and in tests; no Effect in the browser. Routes are data ({ _tag, params, search }); navigating is a Navigated Message whose update returns the kit's Navigate Command, and Back / Forward or a Navigate from any other model arrive as UrlChanged. Pages get their narrowed route as props, so new params of the same route update in place. The kit's route model (updateRouter) also guards auth: \"required\" routes in the browser exactly like the Worker (anonymous -> /sign-in?next=, signed out on a protected page -> sign-in, signed in on sign-in -> next if it is a page of the table): the app names its sign-in route once (routeAuth) and its viewer query once (routerListens), and every read failing Unauthorized counts as signed out.",
        snippet: makeSnippet(
            'routes-params',
            'packages/ui-kit/examples/demo/src/routes.ts',
            `${routesSource.trimEnd()}\n\n// --- packages/ui-kit/examples/demo/src/models/shell.model.ts ---\n${routeModelSource.trimEnd()}\n\n// --- packages/ui-kit/src/logic/route-model.ts ---\n${kitRouteModelSource.trimEnd()}\n\n// --- packages/ui-kit/examples/demo/src/pages/plan-detail-page.tsx ---\n${planDetailPageSource.trimEnd()}\n\n// --- packages/ui-kit/src/logic/route-table.ts ---\n${kitRouteTableSource.trimEnd()}`
        ),
    },
    {
        id: 'forms-auth',
        shortLabel: '01c <Form>',
        title: '<Form> bound to a mutation: works without JS, enhanced with JS',
        layer: LayerCategory.Server,
        controlsOnDemo:
            'The sign-in form, the rename form and Sign out on /account (try them with JS off).',
        why: "<Form mutation={accountMutations.signIn}> renders a real <form method=post action={mutation.url}>. Without JS the server's formActionHandler answers 303 (to _next on success, else back with a one-shot flash) and the page renders the outcome: field errors from ValidationFailed.field_errors at their fields, typed values back in the inputs, and the form's success slot (the rename form's \"Display name saved\"). With JS a submit is a Message; update returns a Command that runs the same mutation, and the result Message sets the model's FormStatus (formStatusOf): pending, field errors and the notice are data. Fields are closed parts (<FormField>, <FormSubmit>) with no error props to wire.",
        snippet: makeSnippet(
            'forms-auth',
            'packages/ui-kit/examples/demo/src/pages/account-sign-in-page.tsx',
            `${signInPageSource.trimEnd()}\n\n// --- packages/ui-kit/examples/demo/src/models/account.model.ts ---\n${accountModelSource.trimEnd()}\n\n// --- packages/ui-kit/src/view/form.tsx ---\n${kitFormSource.trimEnd()}\n\n// --- packages/ui-kit/src/logic/form-state.ts ---\n${kitFormStateSource.trimEnd()}`
        ),
    },
    {
        id: 'head-seo-agents',
        shortLabel: '01d head, SEO & agents',
        title: 'Head as data, sitemap from the table, and the agent action surface (draft)',
        layer: LayerCategory.Streaming,
        controlsOnDemo:
            "The tab title and meta change as you navigate (/, /architecture, /plans/voltar-main); view source with JS off: every panel, the title, canonical, Open Graph and JSON-LD are in the HTML; /sitemap.xml and /robots.txt; in dev, window.ourAgentActions.list() / .call('planner.equipItem', { itemId: 'helm-earthshatter' }).",
        why: "Each route declares head data in the table (title + description required on public routes: lint our/route-head-required); a page refines it from its query value with <Head head={planHead(route, plan)} />. The kit turns a HeadSpec into Solid 2's own useHead tags: spliced into the SSR / prerendered <head> (pages are whole by default, so the head is final at the first byte) and replaced on client navigation, keyed so a page's <Head> wins over its route's tag by tag. Canonical and og:url are absolute on the site origin; JSON-LD goes out as <script type=application/ld+json> data blocks, which the CSP doesn't govern (not executed), so they need no nonce and stay out of the prerender hashes. The same table feeds sitemap.xml and robots.txt at build (param routes through providers). Agent actions (behind the site's agents flag) are declared next to the model: a name, a description, an input schema the kit both publishes (JSON Schema in a head data block, and WebMCP tools on document.modelContext) and checks, and toMessage building the same Message a click sends. An agent acts with the user's permissions, through update and mutations; nothing new is exposed on the server.",
        snippet: makeSnippet(
            'head-seo-agents',
            'packages/ui-kit/src/logic/head.ts',
            `${kitHeadSource.trimEnd()}\n\n// --- packages/ui-kit/src/view/head-view.ts ---\n${kitHeadViewSource.trimEnd()}\n\n// --- packages/ui-kit/examples/demo/src/site.ts ---\n${siteSource.trimEnd()}\n\n// --- packages/ui-kit/src/logic/seo.ts ---\n${kitSeoSource.trimEnd()}\n\n// --- packages/ui-kit/src/logic/agent-actions.ts ---\n${kitAgentActionsSource.trimEnd()}\n\n// --- packages/ui-kit/src/view/agent-surface.ts ---\n${kitAgentSurfaceSource.trimEnd()}`
        ),
    },
    {
        id: 'planner-queries',
        shortLabel: '02 planner.queries.ts',
        title: 'Per-Feature Query Registry (createQueryRegistry)',
        layer: LayerCategory.Streaming,
        controlsOnDemo:
            'Branded QueryDef registry (character, liveFeed, plan, simStats) used by every <Query> on /.',
        why: "createQueryRegistry({ id: 'planner', queries: {...} }) gives every query an id ('planner/plan') that listen(), refetch() and mutation invalidates refer to, so registries never cross-talk. Brands each entry with a private Symbol so raw functions fail tsc, and stays scoped per feature for route-level tree-shaking.",
        snippet: makeSnippet(
            'planner-queries',
            'packages/ui-kit/examples/demo/src/queries/planner.queries.ts',
            `${plannerQueriesSource.trimEnd()}\n\n// --- packages/ui-kit/src/logic/query-def.ts ---\n${kitQueryDefSource.trimEnd()}`
        ),
    },
    {
        id: 'kit-query',
        shortLabel: '03 query.tsx',
        title: '<Query> (ok and error cases get meta) & createServerValue',
        layer: LayerCategory.Streaming,
        controlsOnDemo:
            'Every streamed server read across / (input change -> pending fallback; Refetch -> old value in place with Refreshing...).',
        why: 'Encapsulates Solid 2.0 createMemo, <Errored>, <Loading>, isPending and the kit-internal retry inside @alecsibilia/ui-kit so packages/ui-kit/examples/demo has zero solid-js imports. ok runs once per success: on the server it gets the settled value once it lands (no not-ready throw per field read); in the browser record values arrive as a live read-only projection, so a Refetch (kit Command, mutation invalidates, or Try again) updates bindings in place and keeps DOM, focus and local state; a new input is new data, so <Loading on={input}> shows pending again. Typed failures and thrown errors (as { _tag: "Unexpected" }) render through the optional exhaustive case object via <Match>. Inside <AppScope> each execution is deduped per query id + input + generation (per request on the server, per page in the browser) and every settled outcome is published by query id + input, client-side only, for listen(). Error cases get the same meta as ok (meta.isPending() while a retry runs), typed with NoInfer so E always comes from the query. createServerValue stays for values only the server render knows (the shell\'s render time): init Commands run in the browser after hydration, so they can\'t produce it.',
        snippet: makeSnippet(
            'kit-query',
            'packages/ui-kit/src/view/query.tsx',
            `${kitQuerySource.trimEnd()}\n\n// --- packages/ui-kit/src/view/query-ok.ts ---\n${kitQueryOkSource.trimEnd()}\n\n// --- packages/ui-kit/src/view/query-effects.ts ---\n${kitQueryEffectsSource.trimEnd()}\n\n// --- packages/ui-kit/src/runtime/query-scope.ts ---\n${kitScopeSource.trimEnd()}`
        ),
    },
    {
        id: 'kit-match',
        shortLabel: '04 match.ts',
        title: '<Match on={value}>{{ Tag: (v) => <View v={v} /> }}</Match> — exhaustive and fine-grained',
        layer: LayerCategory.ClosedUI,
        controlsOnDemo:
            'Planner Available / Blocked switch, both toasts, the Break / Fix control, and every <Query error={...}> case object.',
        why: "A memo on `_tag` + keyed <Show> re-runs a case only when the tag changes. Within a tag, the case gets a live view whose reads go through the current value, so a same-tag change (Break again -> failures 2, new detail) updates only the bound text nodes; the BlockedPanel DOM node is kept (checked in packages/ui-kit/src/view/match.test.ts against Solid's client build and in the browser).",
        snippet: makeSnippet(
            'kit-match',
            'packages/ui-kit/src/view/match.ts',
            kitMatchSource
        ),
    },
    {
        id: 'kit-listen',
        shortLabel: '05 listen()',
        title: 'Errors -> Messages (Way 2): listen() as plain data in planner.model.ts',
        layer: LayerCategory.Logic,
        controlsOnDemo:
            'Gear Planner goes Blocked when the character query fails anywhere on / and returns on success; CharacterUnavailable / CharacterAvailable show up in the Message trace.',
        why: 'The .model.ts declares which Message to send when a named registry query fails or succeeds; createModel({ listens }) subscribes to the <Query> outcome channel of the nearest <AppScope> (one per SSR request / page, never module-global). Delivery is client-only after hydration; the channel replays the latest outcome per query to late subscribers and drops exact repeats (two panels, one fetch -> one Message).',
        snippet: makeListenSnippet(),
    },
    {
        id: 'planner-model',
        shortLabel: '06 planner.model.ts',
        title: 'Pure Foldkit State Machine (matchTag + Concise Guards)',
        layer: LayerCategory.Logic,
        controlsOnDemo:
            'Gear Loadout Planner save lifecycle (Clean / Dirty / SavingCurrent / SavingStale) and Toast state.',
        why: 'Zero Solid/DOM imports and zero booleans. One data path: the model is never seeded from the plan query. It holds only a draft (edits on top of the server plan) and UI state; the view reads the plan from <Query> and selectors lay the draft over it (shownSlots, shownDps). Server data reaches the model only as Messages: the edit carries its base plan, the save result carries the new revision, and the refetched plan (listen) drops a saved draft once the query caught up.',
        snippet: makeSnippet(
            'planner-model',
            'packages/ui-kit/examples/demo/src/models/planner.model.ts',
            plannerModelSource
        ),
    },
    {
        id: 'kit-model',
        shortLabel: '07 model.ts',
        title: 'Solid-Backed createModel & Command Runner',
        layer: LayerCategory.Logic,
        controlsOnDemo:
            'Every interactive model on / (Planner, Live Feed polling, Telemetry, Trace) and /architecture (Stepped review).',
        why: "Reconciles plain-object models into fine-grained Solid stores. The Command runner runs async work as plain promises (no Solid action), so the model's own writes (Saving...) commit at once: the model is the pending UI. Kit Commands (Refetch) and ctx.mutate invalidate queries after the current batch commits. init may be [model, commands] (Elm init): the Commands run once in the browser after hydration (/architecture loads its local drafts this way; no onReady in views). App Command handlers get only mutate, debounce, cancel and send; reads go through <Query> + Refetch, and browser effects are kit Commands (StorageRead, StorageWrite, ScrollToTop), so nothing bypasses the registries. A mutation's invalidation runs even if the model unmounted mid-write, and a throwing toMessage / update is logged and routed to the error path. subscriptions(model) is data (every, channel) that the kit starts after hydration, re-diffs by key after every Message (repeated derived keys all run; explicit keys include the URL / interval and must be unique), and stops on disposal; channels back off with jitter and reset only after staying open 10 s.",
        snippet: makeSnippet(
            'kit-model',
            'packages/ui-kit/src/view/model.ts',
            `${kitModelSource.trimEnd()}\n\n// --- packages/ui-kit/src/logic/kit-commands.ts ---\n${kitCommandsSource.trimEnd()}\n\n// --- packages/ui-kit/src/logic/subscriptions.ts ---\n${kitSubscriptionsSource.trimEnd()}`
        ),
    },
    {
        id: 'planner-commands',
        shortLabel: '08 commands.ts',
        title: 'Exhaustive CommandHandlers for Side Effects',
        layer: LayerCategory.Logic,
        controlsOnDemo:
            '1.5s debounced autosave, 3s toast auto-dismiss, and server draft persistence (then the plan query refetches: Syncing from server...) in the Gear Planner.',
        why: 'Side effects live strictly outside the pure reducer. TypeScript guarantees every emitted PlanCommand tag has a handler. Writes are declared in a mutation registry next to the reads: saveDraft invalidates planner/plan, so after Ok the kit refetches it and the model drops its saved draft (PlanRefetched): query data is truth. toMessage only wraps the result (SaveFinished); success vs failure is decided in update.',
        snippet: makeSnippet(
            'planner-commands',
            'packages/ui-kit/examples/demo/src/commands/planner.commands.ts',
            `${plannerCommandsSource.trimEnd()}\n\n// --- packages/ui-kit/examples/demo/src/mutations/planner.mutations.ts ---\n${plannerMutationsSource.trimEnd()}\n\n// --- packages/ui-kit/src/logic/mutation-def.ts ---\n${kitMutationDefSource.trimEnd()}`
        ),
    },
]
