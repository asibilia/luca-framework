import {
    LayerCategory,
    type ArchitectureStepSpec,
} from './architecture-content.ts'
import {
    noLogicInJsxRuleSource,
    kitServerSource,
    jsxRuntimeSource,
    plannerModelTestSource,
    dpsIslandSource,
    plannerServerSource,
    servicesSource,
    plannerWorkspaceSource,
    makeIslandsSnippet,
    makeLiveRoomsSnippet,
    makePageTransitionsSnippet,
    makeSnippet,
} from './architecture-snippet-sources.lazy.ts'

/** The workbench steps on writes, the server, tests and lint. */
export const ARCHITECTURE_MORE_STEPS: readonly ArchitectureStepSpec[] = [
    {
        id: 'planner-workspace',
        shortLabel: '09 workspace.tsx',
        title: 'Dumb Solid JSX Renderer (Zero Logic, Zero Raw HTML)',
        layer: LayerCategory.ClosedUI,
        controlsOnDemo:
            'Gear Loadout Planner UI, Help Dialog, Toast, and real-time Message & Command Trace log.',
        why: 'Views only bind model getters to @alecsibilia/ui-kit/ui components and dispatch Messages — zero solid-js imports, zero createEffect, zero raw HTML tags.',
        snippet: makeSnippet(
            'planner-workspace',
            'packages/ui-kit/examples/demo/src/views/planner-workspace.tsx',
            plannerWorkspaceSource,
            { start: 'export function PlannerWorkspace(', maxLines: 110 }
        ),
    },
    {
        id: 'closed-jsx-runtime',
        shortLabel: '10 jsx-runtime.ts',
        title: 'Closed UI Kit Type Boundary',
        layer: LayerCategory.ClosedUI,
        controlsOnDemo:
            'Compile-time enforcement across every .tsx file in packages/ui-kit/examples/demo.',
        why: "Setting jsxImportSource: '@alecsibilia/ui-kit/ui' with an empty JSX.IntrinsicElements makes raw <div>/<span>/<button> a TypeScript error, guarded by closed-kit.test.ts.",
        snippet: makeSnippet(
            'closed-jsx-runtime',
            'packages/ui-kit/src/ui/jsx-runtime.ts',
            jsxRuntimeSource
        ),
    },
    {
        id: 'planner-server',
        shortLabel: '11 planner.server.ts',
        title: "Solid 2.0 'use server' RPC Endpoints",
        layer: LayerCategory.Server,
        controlsOnDemo:
            'Server entrypoints for Character, Plan, Draft Save, Telemetry, Live Feed, and Architecture Feedback.',
        why: "Thin 'use server' wrappers delegate every request to pure Effect programs via runEffectResult({ effect: program, layer: AppLiveLayer }), keeping server code out of client bundles.",
        snippet: makeSnippet(
            'planner-server',
            'packages/ui-kit/examples/demo/src/server/functions/planner.server.ts',
            plannerServerSource
        ),
    },
    {
        id: 'effect-services',
        shortLabel: '12 services.ts',
        title: 'Effect 4.2 Services, Layers & Schema Validation',
        layer: LayerCategory.Server,
        controlsOnDemo:
            'CharacterRepo (40ms + CharacterNotFound), PlanRepo (80ms + saves), SimTelemetry (120ms + SimOverloaded), MarketFeed (60ms), and FeedbackStore (DEMO_LATENCY_MS: / is sent whole, so the slowest read is its server wait).',
        why: 'Context.Service + Layer compose dependencies cleanly and swap out for 0ms fake Layers in unit tests; Schema.decodeUnknownEffect validates untrusted inputs.',
        snippet: makeSnippet(
            'effect-services',
            'packages/ui-kit/examples/demo/src/server/services/planner.services.ts',
            servicesSource,
            { start: 'export class CharacterRepo', maxLines: 135 }
        ),
    },
    {
        id: 'kit-server-bridge',
        shortLabel: '13 server.ts',
        title: 'runEffectResult Plain-JSON Boundary (0 Effect in Browser)',
        layer: LayerCategory.Server,
        controlsOnDemo:
            "Every 'use server' RPC boundary between Effect 4.2 server programs and Solid 2.0 client/SSR.",
        why: "Catches expected TaggedErrors and forwards only _tag, message and schema-declared fields (no stack, cause or ~effect internals) as plain JSON Result<T, E>; defects are logged server-side and rethrown as a bare 'Unexpected server error' — 0 Effect bytes enter client bundles.",
        snippet: makeSnippet(
            'kit-server-bridge',
            'packages/ui-kit/src/server/run-effect.ts',
            kitServerSource
        ),
    },
    {
        id: 'kit-island',
        shortLabel: '14 islands + page models',
        title: 'Static HTML, Islands and Page Models',
        layer: LayerCategory.Islands,
        controlsOnDemo:
            'Every page: static server HTML; only islands ship JS. On /: the planner and trace islands share one page model, and the character badge, Break/Fix control and panel share another. Lazy: DPS Chart (interaction), Upgrade Explorer (visible). CodeMirror 6 is a nested client-only island in this workbench.',
        why: "The page renders inside <NoHydration>; each <Island of={islands.x}> re-enters with <Hydration id>. The client entry never renders the app: it hydrates every island root in one pass at load (a later hydrate would replace server DOM, solidjs/solid#3845), then starts the page models. Page models are one Foldkit model per page, created outside every island root (signals work across roots), so islands share fine-grained state without props or a bus. A lazy island is a client-only render over its server fallback; the table fixes each island's wake, so there is no way to ask for a late hydrate. A page with no island ships no JS.",
        snippet: makeIslandsSnippet(),
    },
    {
        id: 'dps-island',
        shortLabel: '15 dps-chart.island.tsx',
        title: 'Lazy Client Island (1.47 kB Split Chunk)',
        layer: LayerCategory.Islands,
        controlsOnDemo:
            'Interactive DPS Simulator Breakdown on / — stays 0 JS HTML until hovered, focused, or clicked.',
        why: 'Even lazy islands follow the exact same rules: createModel + @alecsibilia/ui-kit/ui, zero solid-js imports, zero raw HTML tags.',
        snippet: makeSnippet(
            'dps-island',
            'packages/ui-kit/examples/demo/src/islands/live-demo-dps-chart-island.lazy.tsx',
            dpsIslandSource
        ),
    },
    {
        id: 'live-rooms',
        shortLabel: '15b live rooms (client)',
        title: 'Live Rooms: Presence as Messages, Kit Cursors, a Yjs Doc in an Island',
        layer: LayerCategory.Islands,
        controlsOnDemo:
            "The presence badge under the nav on pages that opt in (presence: true in the route table: / and /plans/:planId; the page's room) and the plan's room badge (plan header, and the planner section on /, persisted across client navigation); live cursors over /plans/voltar-main; the plan notes editor (owner + invited members edit, everyone else reads) and the invite form.",
        why: "One declaration (declareLiveRooms) types every room ref: a room's `cursors` capability is a literal type, so <LiveCursors> only accepts cursor rooms. The page shares one ref-counted socket per room (KitScope.rooms()) between presence(...) subscriptions in any model, the kit's cursor overlay and the collab part. Presence reaches models as Messages; cursors never do (one SVG transform write per moved cursor, out of the trace); the Yjs doc stays in the island and the model hears only CollabStatusChanged and roomSaved -> Refetch. No idle traffic: no keepalives, awareness renewals stop after 30 s idle, hidden tabs drop their caret at once and their doc socket after 30 s. Sign-in, sign-out and invites (changesAccess) reopen the rooms in every tab; 4403 reconnects at once.",
        snippet: makeLiveRoomsSnippet(),
    },
    {
        id: 'page-transitions',
        shortLabel: '15c page transitions',
        title: 'Page Transitions: View Transitions, Speculation Rules, Client Navigation',
        layer: LayerCategory.Islands,
        controlsOnDemo:
            'Every same-origin link crossfades (no JS) and is prefetched on hover; /architecture is prerendered on hover. Between / and /plans/voltar-main (section "app"), links swap the page without a new document: the plan presence badge keeps its socket and the planner\'s unsaved draft and trace carry over. /sign-in and /account are a second section ("account"): signing in swaps to the account page. / -> /account crosses sections: a full load that drops the persisted badge, models and sockets.',
        why: 'Layer 1 is zero JS and safe everywhere: @view-transition in the UI kit (reduced motion off), speculation rules generated from the route table (never auth-only routes or /_server). Layer 2 is opt-in per route, by named section (navigation: { client: "app" }; the app\'s sections are a closed type, RouteTable<"app" | "account">, and lint checks the literal): pages swap in place only within their section, and each page\'s head lists only its own section\'s routes, so crossing sections is a plain full load that resets persisted islands, page models and room sockets. Within a section the kit fetches the next page, re-runs only the inline scripts the response\'s own CSP allows, gives its islands fresh hydration ids, re-opens Solid\'s hydration in one pinned kit function, and hydrates the new islands in one pass. <Island persist> moves the live element across; page models with persist: true survive (new islands hydrate against init, then show the live state). Room sockets are held across the swap, so a shared room never reconnects. Anything unexpected is a full page load.',
        snippet: makePageTransitionsSnippet(),
    },
    {
        id: 'story-tests',
        shortLabel: '16 planner.model.test.ts',
        title: '0ms Foldkit story() Tests (Zero DOM, Zero JSX)',
        layer: LayerCategory.Logic,
        controlsOnDemo:
            'Tests slot edits, SavingStale races, save guards, modal enum, live feed polling, and telemetry modes in <1ms.',
        why: 'Pure reducers + pure Command values let us verify complex async races synchronously without jsdom, flaky timers, or component mounting.',
        snippet: makeSnippet(
            'story-tests',
            'packages/ui-kit/examples/demo/src/models/planner.model.test.ts',
            plannerModelTestSource,
            { start: "describe('planner.model", maxLines: 105 }
        ),
    },
    {
        id: 'dumb-jsx-lint',
        shortLabel: '17 ui-kit/no-logic-in-jsx',
        title: '"Dumb JSX" as Lint Rules (the ui-kit oxlint plugin)',
        layer: LayerCategory.ClosedUI,
        controlsOnDemo:
            "Every .tsx file under packages/ui-kit/examples/demo/src — no ?:, &&, ||, ??, ===, !==, !, matchTag() or block-bodied callbacks inside JSX, no <Show>/<Errored>, every <For> keyed by a stable id, and no destructuring of props or handler params (Solid's reactivity trap).",
        why: "JSX only reads state and sends Messages. Decisions move into .model.ts selectors (slotBadge, feedStatusBadge, submitButtonLabel, ...) or kit parts (<Match>, <Query error>); <Show> is not available to app code, and <For> must be keyed by a stable id so rebuilt arrays never remount rows. Destructuring props, <Match>/<Query> case params or JSX callback params reads them once and silently drops later updates, so it is banned too (like eslint-plugin-solid's no-destructure) — read props.x / s.x instead. The rules live in the kit's oxlint plugin (@alecsibilia/oxlint-plugin-ui-kit: no-logic-in-jsx, no-destructure-props, no-show-or-errored, for-requires-keyed, ...), run in editors and in `bun run lint`, and each one proves the banned forms are caught with invalid fixtures.",
        snippet: makeSnippet(
            'dumb-jsx-lint',
            'packages/oxlint-plugin-ui-kit/src/rules/no-logic-in-jsx.js',
            noLogicInJsxRuleSource,
            { start: 'const COMPARISONS', end: 'create(context) {' }
        ),
    },
]
