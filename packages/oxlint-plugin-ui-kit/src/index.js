// @alecsibilia/oxlint-plugin-ui-kit: lint rules for apps built on
// @alecsibilia/ui-kit (the kit's docs/ui-kit-rules.md, "Enforcement",
// and docs/ui-kit-structure.md, section 4), modelled on
// @foldkit/oxlint-plugin. Wire with oxlint
// `jsPlugins: [{ "name": "ui-kit", "specifier": "@alecsibilia/oxlint-plugin-ui-kit" }]`,
// or extend the preset `recommended.json`.
import browserTaskNoServer from './rules/browser-task-no-server.js'
import clientOnlyDynamicImport from './rules/client-only-dynamic-import.js'
import componentBodyBindingsOnly from './rules/component-body-bindings-only.js'
import featureName from './rules/feature-name.js'
import featureWiring from './rules/feature-wiring.js'
import forRequiresKeyed from './rules/for-requires-keyed.js'
import formMutationFromRegistry from './rules/form-mutation-from-registry.js'
import htmlJsxOnlyInComponents from './rules/html-jsx-only-in-components.js'
import interactiveOnlyInIslands from './rules/interactive-only-in-islands.js'
import islandPersist from './rules/island-persist.js'
import islandPropsJson from './rules/island-props-json.js'
import islandStateViaPageModel from './rules/island-state-via-page-model.js'
import jsxCallsSendOrSelector from './rules/jsx-calls-send-or-selector.js'
import jsxHandlerSendsMessage from './rules/jsx-handler-sends-message.js'
import layerImports from './rules/layer-imports.js'
import layerPlacement from './rules/layer-placement.js'
import liveRoomAuthorize from './rules/live-room-authorize.js'
import localeFormatInModel from './rules/locale-format-in-model.js'
import modelImportsPure from './rules/model-imports-pure.js'
import noBooleanInModel from './rules/no-boolean-in-model.js'
import noDestructureProps from './rules/no-destructure-props.js'
import noEffectValueImport from './rules/no-effect-value-import.js'
import noHardcodedRouteStrings from './rules/no-hardcoded-route-strings.js'
import noImpureCallInModel from './rules/no-impure-call-in-model.js'
import noLateHydration from './rules/no-late-hydration.js'
import noLogicInJsx from './rules/no-logic-in-jsx.js'
import noModelInitFromQuery from './rules/no-model-init-from-query.js'
import noModuleLevelMutableState from './rules/no-module-level-mutable-state.js'
import noModuleScopeImpureCall from './rules/no-module-scope-impure-call.js'
import noNullableInModel from './rules/no-nullable-in-model.js'
import noPublicCacheWithSession from './rules/no-public-cache-with-session.js'
import noRawCookies from './rules/no-raw-cookies.js'
import noRawStyleProps from './rules/no-raw-style-props.js'
import noRawWebsocket from './rules/no-raw-websocket.js'
import noShowOrErrored from './rules/no-show-or-errored.js'
import noSolidImports from './rules/no-solid-imports.js'
import noSwitchOnTag from './rules/no-switch-on-tag.js'
import persistInClientSection from './rules/persist-in-client-section.js'
import routeHeadRequired from './rules/route-head-required.js'
import routeNavigation from './rules/route-navigation.js'
import routeTableLiteralPaths from './rules/route-table-literal-paths.js'
import schemaSnakeCase from './rules/schema-snake-case.js'
import tableTargets from './rules/table-targets.js'
import useServerDecodesInput from './rules/use-server-decodes-input.js'
import writesOnlyViaMutations from './rules/writes-only-via-mutations.js'

export const rules = {
    'browser-task-no-server': browserTaskNoServer,
    'client-only-dynamic-import': clientOnlyDynamicImport,
    'component-body-bindings-only': componentBodyBindingsOnly,
    'feature-name': featureName,
    'feature-wiring': featureWiring,
    'for-requires-keyed': forRequiresKeyed,
    'form-mutation-from-registry': formMutationFromRegistry,
    'html-jsx-only-in-components': htmlJsxOnlyInComponents,
    'interactive-only-in-islands': interactiveOnlyInIslands,
    'island-persist': islandPersist,
    'island-props-json': islandPropsJson,
    'island-state-via-page-model': islandStateViaPageModel,
    'jsx-calls-send-or-selector': jsxCallsSendOrSelector,
    'jsx-handler-sends-message': jsxHandlerSendsMessage,
    'layer-imports': layerImports,
    'layer-placement': layerPlacement,
    'live-room-authorize': liveRoomAuthorize,
    'locale-format-in-model': localeFormatInModel,
    'model-imports-pure': modelImportsPure,
    'no-boolean-in-model': noBooleanInModel,
    'no-destructure-props': noDestructureProps,
    'no-effect-value-import': noEffectValueImport,
    'no-hardcoded-route-strings': noHardcodedRouteStrings,
    'no-impure-call-in-model': noImpureCallInModel,
    'no-late-hydration': noLateHydration,
    'no-logic-in-jsx': noLogicInJsx,
    'no-model-init-from-query': noModelInitFromQuery,
    'no-module-level-mutable-state': noModuleLevelMutableState,
    'no-module-scope-impure-call': noModuleScopeImpureCall,
    'no-nullable-in-model': noNullableInModel,
    'no-public-cache-with-session': noPublicCacheWithSession,
    'no-raw-cookies': noRawCookies,
    'no-raw-style-props': noRawStyleProps,
    'no-raw-websocket': noRawWebsocket,
    'no-show-or-errored': noShowOrErrored,
    'no-solid-imports': noSolidImports,
    'no-switch-on-tag': noSwitchOnTag,
    'persist-in-client-section': persistInClientSection,
    'route-head-required': routeHeadRequired,
    'route-navigation': routeNavigation,
    'route-table-literal-paths': routeTableLiteralPaths,
    'schema-snake-case': schemaSnakeCase,
    'table-targets': tableTargets,
    'use-server-decodes-input': useServerDecodesInput,
    'writes-only-via-mutations': writesOnlyViaMutations,
}

export default {
    meta: { name: 'ui-kit' },
    rules,
}
