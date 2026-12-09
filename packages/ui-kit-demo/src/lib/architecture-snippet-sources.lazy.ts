import { type ControlMapRow, type SnippetSpec } from './architecture-content.ts'
import { extractSnippet } from './architecture-extract-snippet.ts'

import noLogicInJsxRuleSource from '../../../oxlint-plugin-ui-kit/src/rules/no-logic-in-jsx.js?raw'
import kitIslandsClientSource from '../../../ui-kit/src/client/hydration-pass.ts?raw'
import kitHydrationResetSource from '../../../ui-kit/src/client/hydration-reset.ts?raw'
import kitNavClientSource from '../../../ui-kit/src/client/nav-client.ts?raw'
import kitDocProviderSource from '../../../ui-kit/src/elements/editor/doc-provider.ts?raw'
import kitCursorEngineSource from '../../../ui-kit/src/live/cursors/cursor-engine.ts?raw'
import kitAgentActionsSource from '../../../ui-kit/src/logic/agent-actions.ts?raw'
import kitFormStateSource from '../../../ui-kit/src/logic/form-state.ts?raw'
import kitHeadSource from '../../../ui-kit/src/logic/head.ts?raw'
import kitCommandsSource from '../../../ui-kit/src/logic/kit-commands.ts?raw'
import kitListenSource from '../../../ui-kit/src/logic/listen.ts?raw'
import kitMutationDefSource from '../../../ui-kit/src/logic/mutation-def.ts?raw'
import kitNavigationPolicySource from '../../../ui-kit/src/logic/navigation-policy.ts?raw'
import kitQueryDefSource from '../../../ui-kit/src/logic/query-def.ts?raw'
import kitRouteModelSource from '../../../ui-kit/src/logic/route-model.ts?raw'
import kitRouteTableSource from '../../../ui-kit/src/logic/route-table.ts?raw'
import kitSeoSource from '../../../ui-kit/src/logic/seo.ts?raw'
import kitSubscriptionsSource from '../../../ui-kit/src/logic/subscriptions.ts?raw'
import kitScopeSource from '../../../ui-kit/src/runtime/query-scope.ts?raw'
import kitRoomHubSource from '../../../ui-kit/src/runtime/room-hub.ts?raw'
import kitServerSource from '../../../ui-kit/src/server/run-effect.ts?raw'
import jsxRuntimeSource from '../../../ui-kit/src/ui/jsx-runtime.ts?raw'
import kitAgentSurfaceSource from '../../../ui-kit/src/view/agent-surface.ts?raw'
import kitFormSource from '../../../ui-kit/src/view/form.tsx?raw'
import kitHeadViewSource from '../../../ui-kit/src/view/head-view.ts?raw'
import kitIslandSource from '../../../ui-kit/src/view/island.tsx?raw'
import kitMatchSource from '../../../ui-kit/src/view/match.ts?raw'
import kitModelSource from '../../../ui-kit/src/view/model.ts?raw'
import kitPageModelSource from '../../../ui-kit/src/view/page-model.ts?raw'
import kitQueryEffectsSource from '../../../ui-kit/src/view/query-effects.ts?raw'
import kitQueryOkSource from '../../../ui-kit/src/view/query-ok.ts?raw'
import kitQuerySource from '../../../ui-kit/src/view/query.tsx?raw'
import appSource from '../app.tsx?raw'
import plannerCommandsSource from '../commands/planner.commands.ts?raw'
import islandsTableSource from '../islands.ts?raw'
import dpsIslandSource from '../islands/live-demo-dps-chart-island.lazy.tsx?raw'
import planNotesIslandSource from '../islands/plan-notes-island.tsx?raw'
import traceIslandSource from '../islands/planner-trace-island.tsx?raw'
import liveRoomsSource from '../live-rooms.ts?raw'
import accountModelSource from '../models/account.model.ts?raw'
import planNotesModelSource from '../models/plan-notes.model.ts?raw'
import plannerModelTestSource from '../models/planner.model.test.ts?raw'
import plannerModelSource from '../models/planner.model.ts?raw'
import presenceModelSource from '../models/presence.model.ts?raw'
import routeModelSource from '../models/shell.model.ts?raw'
import plannerMutationsSource from '../mutations/planner.mutations.ts?raw'
import plannerPageModelSource from '../page-models/planner.page-model.ts?raw'
import signInPageSource from '../pages/account-sign-in-page.tsx?raw'
import planDetailPageSource from '../pages/plan-detail-page.tsx?raw'
import plannerQueriesSource from '../queries/planner.queries.ts?raw'
import routesSource from '../routes.ts?raw'
import plannerServerSource from '../server/functions/planner.server.ts?raw'
import servicesSource from '../server/services/planner.services.ts?raw'
import siteSource from '../site.ts?raw'
import characterPanelsSource from '../views/character-panels.tsx?raw'
import plannerWorkspaceSource from '../views/planner-workspace.tsx?raw'
import telemetryPanelSource from '../views/telemetry-panel.tsx?raw'

/*
 * Client-only, /architecture-only sources: the `?raw` imports below pull real
 * source text (~130 kB) into whichever chunk imports these files. Only
 * `architecture-snippets.lazy.ts` imports them, and only
 * `architecture.queries.ts` imports that, through a dynamic `import()`, so
 * it becomes its own lazy chunk and never lands in the shared client entry
 * (guarded by tests/client-bundle.e2e.test.ts).
 */

export const CONTROL_MAP_ROWS: readonly ControlMapRow[] = [
    {
        id: 'shell',
        demoSection: 'SSR Header Banner + page head',
        renderingMode: 'SSR whole (default)',
        primitives:
            'createServerValue(), <DocumentShell lang>, <Header>, route table head -> useHead (title, description, canonical, OG/Twitter, JSON-LD)',
        sourceFiles: 'Document.tsx, App.tsx, routes.ts, site.ts',
        targetSnippetId: 'app-query-panels',
    },
    {
        id: 'character',
        demoSection: 'Character Overview + header badge (~40ms, Break / Fix)',
        renderingMode: 'SSR whole + shared read (Way 1)',
        primitives:
            '<Query query={plannerQueries.character} input={source().characterId} error={{ CharacterNotFound, Unexpected }} /> x2, <AppScope> dedupe, <Match> Break/Fix control',
        sourceFiles:
            'character-panels.tsx, character-source.model.ts, query-scope.ts',
        targetSnippetId: 'app-query-panels',
    },
    {
        id: 'telemetry',
        demoSection: 'Realm Sim Telemetry (~120ms, the slowest read + Error)',
        renderingMode: 'SSR whole + Refetch + agent action (telemetry.refresh)',
        primitives:
            'createModel, <Query query={plannerQueries.simStats} input={telemetryInput(req())} error={{ SimOverloaded: (e, meta) => ..., Unexpected }} />, RetryRequested -> kit Refetch Command (Retrying... from meta.isPending())',
        sourceFiles: 'telemetry-panel.tsx, planner.server.ts, services.ts',
        targetSnippetId: 'planner-server',
    },
    {
        id: 'feed',
        demoSection:
            'Live Market & Raid Feed (~60ms, then Durable Object pushes)',
        renderingMode: 'SSR whole (first frame) + channel subscription',
        primitives:
            "createModel({ subscriptions, listens }), channel({ url: '/live/feed', decode: parseLiveFeedMessage, ... }), FeedMode enum (Pause = no subscription), Poll Now -> kit Refetch of planner/liveFeed (Polling... = meta.isPending())",
        sourceFiles: 'live-feed-panel.tsx, live-feed.model.ts',
        targetSnippetId: 'kit-model',
    },
    {
        id: 'planner',
        demoSection: 'Gear Loadout Planner + Trace (~80ms, Blocked state)',
        renderingMode:
            'Two islands, one page model + listen (Way 2) + agent actions (planner.*)',
        primitives:
            "definePageModel / usePageModel (planner + trace islands share one model), matchTag, listen('planner'), <Match on={plan().availability}>, ctx.mutate({ mutation: plannerMutations.saveDraft }) -> SaveFinished decided in update -> refetch planner/plan; SaveConflict -> rebaseDraft (edits on top) -> save again",
        sourceFiles:
            'planner.page-model.ts, planner.model.ts, planner-island.tsx, trace-island.tsx, planner-workspace.tsx',
        targetSnippetId: 'kit-island',
    },
    {
        id: 'dps-island',
        demoSection: 'Interactive DPS Breakdown',
        renderingMode:
            "Lazy island (table wake: 'interaction'; client-only render)",
        primitives:
            '<Island of={islands.dpsChart} fallback={...}> (the waking click is replayed on the matching button), <DataTable> -> <BarChart>',
        sourceFiles:
            'packages/ui-kit/src/view/island.tsx, live-demo-dps-chart-island.lazy.tsx',
        targetSnippetId: 'dps-island',
    },
    {
        id: 'live-rooms',
        demoSection:
            'Presence badge (routes with presence: true: / and /plans/:planId), live cursors + collaborative notes + invite (/plans/voltar-main)',
        renderingMode:
            'Hydrated islands over one shared room socket per room; the editor is a nested client-only island',
        primitives:
            'presence({ room, toMessage }) + roomSaved(...) subscriptions, <LiveCursors room> (kit island part, cursors: true rooms only), <CollabText doc send> (Yjs, CodeMirror; status Messages only), <Form mutation={planCollabMutations.invite}> (changesAccess)',
        sourceFiles:
            'shared/live-rooms.ts, presence.model.ts, plan-notes.model.ts, plan-notes-island.tsx, kit/src/live/client/*',
        targetSnippetId: 'live-rooms',
    },
    {
        id: 'page-transitions',
        demoSection:
            'Every link (crossfade + hover prefetch); / <-> /plans/voltar-main (section "app") and /sign-in <-> /account (section "account") by client navigation; / -> /account is a full load',
        renderingMode:
            'Layer 1: cross-document view transitions + speculation rules (0 JS). Layer 2 (navigation: { client: "<section>" }): fetch + swap + a fresh hydration pass, within a named section only',
        primitives:
            'route table navigation: { client: section } (sections a closed set: RouteTable<AppSection>) / speculate / presence, <PageNavigation routes>, <Island persist>, definePageModel({ persist: true })',
        sourceFiles:
            'routes.ts, Document.tsx, kit/src/navigation-policy.ts, kit/src/nav-client.ts, kit/src/hydration-reset.ts',
        targetSnippetId: 'page-transitions',
    },
    {
        id: 'upgrade-island',
        demoSection: 'Upgrade Path Explorer',
        renderingMode:
            "Lazy island (table wake: 'visible'; client-only render)",
        primitives:
            '<Island of={islands.upgradeExplorer} fallback={...}>, IntersectionObserver + scroll wake',
        sourceFiles:
            'packages/ui-kit/src/view/island.tsx, live-demo-upgrade-explorer-island.lazy.tsx',
        targetSnippetId: 'kit-island',
    },
]

export function makeSnippet(
    id: string,
    filename: string,
    raw: string,
    options?: {
        readonly start?: string
        readonly end?: string
        readonly maxLines?: number
    }
): SnippetSpec {
    const { code, startLine } = extractSnippet(raw, options)
    return { id, filename, code, startLine }
}

/**
 * Character panels (two `<Query>`s on the same query + input, each with an
 * exhaustive `error={{ ... }}` case object), then the telemetry panel's case
 * object (retry = `RetryRequested` Message), then App.tsx's streamed
 * sections and `<AppScope>` root. Line numbers follow character-panels.tsx.
 */
export function makeQueryPanelsSnippet(): SnippetSpec {
    const character = makeSnippet(
        'app-query-panels',
        'packages/ui-kit-demo/src/views/character-panels.tsx',
        characterPanelsSource,
        { start: 'export function CharacterOverviewPanel(' }
    )
    const telemetry = extractSnippet(telemetryPanelSource, {
        start: '        // Exhaustive error cases',
        end: '      />',
    })
    const app = extractSnippet(appSource, {
        start: 'export default function App()',
        maxLines: 30,
    })
    const table = extractSnippet(routesSource, { start: 'export const routes' })
    return {
        ...character,
        code: `${character.code}\n\n// --- packages/ui-kit-demo/src/views/telemetry-panel.tsx ---\n${telemetry.code}\n\n// --- packages/ui-kit-demo/src/app.tsx ---\n${app.code}\n\n// --- packages/ui-kit-demo/src/routes.ts ---\n${table.code}`,
    }
}

/**
 * planner.model.ts `plannerListens` (line numbers follow planner.model.ts)
 * followed by the kit's `listen` implementation.
 */
export function makeListenSnippet(): SnippetSpec {
    const model = makeSnippet(
        'kit-listen',
        'packages/ui-kit-demo/src/models/planner.model.ts',
        plannerModelSource,
        { start: '* Way 2: the planner', end: '});' }
    )
    const kit = extractSnippet(kitListenSource)
    return {
        ...model,
        code: `${model.code}\n\n// --- packages/ui-kit/src/logic/listen.ts ---\n${kit.code}`,
    }
}

/**
 * The island table, the planner's page models, the trace island (a second
 * island reading the planner's model), then the kit: `usePageModel`, the
 * client entry's one hydration pass, and `<Island>`. Line numbers follow
 * islands.ts.
 */
export function makeIslandsSnippet(): SnippetSpec {
    const table = makeSnippet(
        'kit-island',
        'packages/ui-kit-demo/src/islands.ts',
        islandsTableSource
    )
    const pageModels = extractSnippet(plannerPageModelSource, {
        start: 'export const tracePage',
    })
    const trace = extractSnippet(traceIslandSource, {
        start: 'export default function TraceIsland',
    })
    const usePage = extractSnippet(kitPageModelSource, {
        start: 'export function pageModelIn',
    })
    const client = extractSnippet(kitIslandsClientSource, {
        start: 'export function createHydrationPass',
    })
    const island = extractSnippet(kitIslandSource, {
        start: 'function PageIsland',
    })
    return {
        ...table,
        code: `${table.code}\n\n// --- packages/ui-kit-demo/src/page-models/planner.page-model.ts ---\n${pageModels.code}\n\n// --- packages/ui-kit-demo/src/islands/planner-trace-island.tsx ---\n${trace.code}\n\n// --- packages/ui-kit/src/view/page-model.ts ---\n${usePage.code}\n\n// --- packages/ui-kit/src/client/hydration-pass.ts ---\n${client.code}\n\n// --- packages/ui-kit/src/view/island.tsx ---\n${island.code}`,
    }
}

/**
 * Live rooms, client side: the declaration (typed refs, cursors as a room
 * capability), presence as Messages, the notes card (status Messages,
 * `saved` -> Refetch), then the kit's hub, cursor engine and doc provider.
 */
export function makeLiveRoomsSnippet(): SnippetSpec {
    const decl = makeSnippet(
        'live-rooms',
        'packages/ui-kit-demo/src/live-rooms.ts',
        liveRoomsSource,
        {
            start: 'export const LIVE_ROOMS',
        }
    )
    const presence = extractSnippet(presenceModelSource, {
        start: 'export interface PresenceModel',
        end: '// Selectors',
    })
    const notes = extractSnippet(planNotesModelSource, {
        start: 'export function updatePlanNotes',
        end: '// Selectors',
    })
    const island = extractSnippet(planNotesIslandSource, {
        start: 'export default function PlanNotesIsland',
    })
    const hub = extractSnippet(kitRoomHubSource, {
        start: 'export function createRoomHub',
        maxLines: 60,
    })
    const cursors = extractSnippet(kitCursorEngineSource, {
        start: '  const applyCursors',
        maxLines: 24,
    })
    const provider = extractSnippet(kitDocProviderSource, {
        start: '  const onAwarenessUpdate',
        maxLines: 40,
    })
    return {
        ...decl,
        code: `${decl.code}\n\n// --- packages/ui-kit-demo/src/models/presence.model.ts ---\n${presence.code}\n\n// --- packages/ui-kit-demo/src/models/plan-notes.model.ts ---\n${notes.code}\n\n// --- packages/ui-kit-demo/src/islands/plan-notes-island.tsx ---\n${island.code}\n\n// --- packages/ui-kit/src/runtime/room-hub.ts ---\n${hub.code}\n\n// --- packages/ui-kit/src/live/cursors/cursor-engine.ts ---\n${cursors.code}\n\n// --- packages/ui-kit/src/elements/editor/doc-provider.ts ---\n${provider.code}`,
    }
}

/**
 * Page transitions: the route table's opt-ins, the speculation rules built
 * from it, the client navigation's swap, and the kit's one Solid reset.
 */
export function makePageTransitionsSnippet(): SnippetSpec {
    const table = makeSnippet(
        'page-transitions',
        'packages/ui-kit-demo/src/routes.ts',
        routesSource,
        {
            start: 'export const routes',
            maxLines: 40,
        }
    )
    const rules = extractSnippet(kitNavigationPolicySource, {
        start: 'export function speculationRulesFor',
        maxLines: 32,
    })
    const swap = extractSnippet(kitNavClientSource, {
        start: '    const swap = (): void => {',
        end: '    };',
    })
    const reset = extractSnippet(kitHydrationResetSource, {
        start: 'export function reopenHydration',
        maxLines: 12,
    })
    return {
        ...table,
        code: `${table.code}\n\n// --- packages/ui-kit/src/logic/navigation-policy.ts ---\n${rules.code}\n\n// --- packages/ui-kit/src/client/nav-client.ts ---\n${swap.code}\n\n// --- packages/ui-kit/src/client/hydration-reset.ts ---\n${reset.code}`,
    }
}

export {
    kitAgentActionsSource,
    kitAgentSurfaceSource,
    kitFormStateSource,
    kitFormSource,
    kitHeadViewSource,
    kitHeadSource,
    kitHydrationResetSource,
    kitCursorEngineSource,
    kitDocProviderSource,
    kitRoomHubSource,
    kitNavClientSource,
    kitNavigationPolicySource,
    kitSeoSource,
    noLogicInJsxRuleSource,
    kitIslandsClientSource,
    kitCommandsSource,
    kitListenSource,
    kitMutationDefSource,
    kitQueryDefSource,
    kitRouteModelSource,
    kitRouteTableSource,
    kitSubscriptionsSource,
    kitScopeSource,
    kitServerSource,
    jsxRuntimeSource,
    kitIslandSource,
    kitMatchSource,
    kitModelSource,
    kitPageModelSource,
    kitQueryEffectsSource,
    kitQueryOkSource,
    kitQuerySource,
    plannerModelTestSource,
    appSource,
    plannerCommandsSource,
    islandsTableSource,
    dpsIslandSource,
    planNotesIslandSource,
    traceIslandSource,
    liveRoomsSource,
    accountModelSource,
    planNotesModelSource,
    plannerModelSource,
    presenceModelSource,
    routeModelSource,
    plannerMutationsSource,
    plannerPageModelSource,
    signInPageSource,
    planDetailPageSource,
    plannerQueriesSource,
    routesSource,
    plannerServerSource,
    servicesSource,
    siteSource,
    characterPanelsSource,
    plannerWorkspaceSource,
    telemetryPanelSource,
}
