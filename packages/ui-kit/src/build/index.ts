/**
 * `@alecsibilia/ui-kit/build`: the `ui-kit` command's steps as functions
 * (prerender, SEO files, local preview, CPU measurement, the import-graph
 * check, feature listing, scaffolding and removal, the UI kit advocate's install). Bun only.
 */
export {
    ADVOCATE_FILE,
    ADVOCATE_TARGET,
    describeAdvocateInstall,
    installAdvocate,
    shippedAdvocate,
    type AdvocateInstall,
} from './advocate.ts'
export {
    loadResources,
    loadRoutes,
    loadSecurity,
    loadSeoTables,
} from './app-modules.ts'
export { checkApp, migrationNameProblems } from './check.ts'
export { main } from './cli.ts'
export {
    applyFeaturePlan,
    describeFeaturePlan,
    featureImporters,
    planFeatureAdd,
    planFeatureRemove,
    type FeaturePlan,
} from './feature-scaffold.ts'
export { featureFiles, readAppFeatures } from './feature.ts'
export { measureCpu } from './measure-cpu.ts'
export { prerender } from './prerender.ts'
export { preview } from './preview.ts'
export { SEO_FILES, seoFiles } from './seo-files.ts'
