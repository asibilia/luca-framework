/**
 * App-facing kit surface. Deliberately NOT re-exported: `Show` and
 * `Errored` (branching is `<Match>` only; page errors go through
 * `<PageBoundary>`), raw signals/stores/effects. `For` must be keyed by a
 * stable id (`keyed={(row) => row.id}`), enforced by
 * the lint plugin (`ui-kit/no-logic-in-jsx`, `ui-kit/no-destructure-props`).
 */
export { For, type Element as View } from 'solid-js'
export { PageBoundary } from './boundary.tsx'
export {
    matchTag,
    ok,
    err,
    isOk,
    isErr,
    type Tagged,
    type TagHandlers,
    type Ok,
    type Err,
    type Result as ResultValue,
} from '../logic/result.ts'
export { Result, type ResultViewProps } from './result-view.tsx'
export {
    createQueryRegistry,
    type AnyQueryFn,
    type AnyQueryRegistry,
    type QueryDef,
    type QueryRegistry,
    type RegistryIdOf,
    type RegistryInputOf,
} from '../logic/query-def.ts'
export {
    createMutationRegistry,
    type MutationDef,
    type MutationRegistry,
    type MutationSpec,
} from '../logic/mutation-def.ts'
export {
    refetch,
    navigate,
    readStorage,
    writeStorage,
    scrollToTop,
    KIT_COMMAND_TAGS,
    type KitCommand,
    type NavigateCommand,
    type RefetchCommand,
    type ScrollToTopCommand,
    type StorageReadCommand,
    type StorageWriteCommand,
} from '../logic/kit-commands.ts'
export {
    every,
    channel,
    presence,
    roomSaved,
    type RoomDocSaved,
    type RoomEvent,
    type RoomPresence,
    type RoomSubscription,
    type ChannelStatus,
    type ChannelSubscription,
    type EverySubscription,
    type Subscription,
    type SubscriptionKeySource,
} from '../logic/subscriptions.ts'
export {
    createSubscriptionRunner,
    jitteredDelay,
    RECONNECT_MAX_MS,
    RECONNECT_MIN_MS,
    STABLE_OPEN_MS,
    type SocketLike,
    type SubscriptionRunner,
    type SubscriptionRunnerDeps,
} from '../runtime/subscription-runner.ts'
export { inputKeyOf, queryIdOf } from '../logic/query-key.ts'

export {
    Query,
    createServerValue,
    type QueryProps,
    QueryErrorNotice,
    UNEXPECTED_QUERY_MESSAGE,
    type QueryMeta,
    type QueryFailure,
    type QueryError,
    type QueryErrorCases,
    type UnexpectedQueryError,
} from './query.tsx'
export { Match, type MatchCases, type MatchProps } from './match.ts'
export { Form, FormField, FormSubmit, type FormProps } from './form.tsx'
export {
    FormTextArea,
    FormCodeField,
    FormChoiceTiles,
    FormSegmentedControl,
} from './form-fields.tsx'
export {
    fieldErrorOf,
    formFieldsOf,
    formIdle,
    FORM_UNEXPECTED_MESSAGE,
    formMessageOf,
    formStatusOf,
    formSubmitting,
    isFormPending,
    type FieldError,
    type FormFailure,
    type FormFields,
    type FormFlash,
    type FormStatus,
} from '../logic/form-state.ts'
export {
    AppScope,
    type AgentSurfaceFlag,
    type SiteSettings,
} from './app-scope.ts'
export { Head } from './head-view.ts'
export { AgentActions, type PageAgentRegistry } from './agent-actions-view.ts'
export {
    absoluteUrl,
    headTagsFor,
    pageTitle,
    type HeadAlternate,
    type HeadSpec,
    type JsonLd,
    type RobotsDirective,
    type RouteHead,
    type SiteHead,
} from '../logic/head.ts'
export {
    agentActions,
    agentField,
    type AgentActions as AgentActionMap,
    type AgentEffect,
} from '../logic/agent-actions.ts'
export {
    listen,
    messageForOutcome,
    type ListenSpec,
    type Listens,
    type QueryListener,
} from '../logic/listen.ts'
export {
    createKitScope,
    createQueryCache,
    createQueryOutcomeChannel,
    createQueryInvalidations,
    type KitScope,
    type QueryInvalidations,
    type QueryCache,
    type QueryCacheLease,
    type QueryOutcome,
    type QueryOutcomeChannel,
    type QueryOutcomeEvent,
    type QueryOutcomeListener,
} from '../runtime/query-scope.ts'
export {
    createModel,
    type CommandContext,
    type CommandHandlers,
    type InitResult,
    type TraceEntry,
} from './model.ts'
export {
    Island,
    IslandScripts,
    type IslandComponentProps,
    type IslandProps,
    type IslandWake,
    type NestedIslandProps,
    type PageIslandProps,
} from './island.tsx'
export { PageNavigation } from './navigation-head.tsx'
export {
    defineIslands,
    type IslandDef,
    type IslandModule,
    type IslandSpec,
    type IslandTable,
    type Json,
    type LazyIslandWake,
    type PageIslandWake,
} from '../logic/island-def.ts'
export { pageModelIn, usePageModel } from './page-model.ts'
export {
    caughtUpWith,
    rebaseDraft,
    type Rebased,
    type SaveConflictError,
} from '../logic/draft-rebase.ts'
export {
    definePageModel,
    type PageModelDef,
    type PageModelPeers,
    type PageModelSpec,
} from '../logic/page-model-def.ts'
export { currentUrl, currentPathname } from './router.ts'
export { normalizePathname, resolveRoute } from '../logic/path.ts'
export {
    routePathsOf,
    routeEntryFor,
    prerenderedPathsOf,
    DEFAULT_SSR_MODE,
    matchRoute,
    hrefFor,
    lazyPage,
    effectiveSpeculation,
    routePresence,
    sameRoute,
    decodeSearch,
    searchParam,
    type IntParam,
    type OneOfParam,
    type PageModule,
    type ParamNames,
    type ParamsOf,
    type PathRouteOf,
    type PathTagOf,
    type NavigationMode,
    type NavigationSpec,
    type SectionOf,
    routeSection,
    type RenderMode,
    type RouteAuth,
    type RouteEntry,
    type Speculation,
    type RouteMatch,
    type RouteOf,
    type RoutePathSpec,
    type RoutePaths,
    type RouteTable,
    type SsrMode,
    type SearchOf,
    type SearchParamSpec,
    type SearchParamValue,
    type SearchSpec,
    type TextParam,
} from '../logic/route-table.ts'
export { createRoutePages, type PageProps } from './route-pages.ts'
export {
    afterSignIn,
    initRouter,
    routerListens,
    routerUrlChanged,
    signInRouteFor,
    updateRouter,
    Who,
    type RouterAuth,
    type RouterModel,
    type RouterMsg,
} from '../logic/route-model.ts'
export type {
    CollabStatus,
    CollabStatusChanged,
} from '../live/collab-status.ts'
