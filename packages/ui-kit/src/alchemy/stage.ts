import { resourceNamePart } from '../logic/resource-names.ts'

/**
 * Stage naming for an app's Alchemy stack: `prod` (bare names) and PR
 * previews `pr-<n>` (every resource name gets `-<stage>`). Pure, so tests
 * and the local tooling share it with `uiKitApp`.
 */

/** The production stage. Every other stage is a PR preview (`pr-<n>`). */
export const PRODUCTION_STAGE = 'prod'

/** A resource name for a stage: bare on production, `<base>-<stage>` elsewhere. */
export function stageName({
    base,
    stage,
}: {
    readonly base: string
    readonly stage: string
}): string {
    return stage === PRODUCTION_STAGE ? base : `${base}-${stage}`
}

/** The Cloudflare resource names a declaration gets on a stage, by binding. */
export function stageResourceNames({
    name,
    d1,
    r2,
    stage,
}: {
    name: string
    d1: readonly string[]
    r2: readonly string[]
    stage: string
}): {
    readonly worker: string
    readonly d1: Readonly<Record<string, string>>
    readonly r2: Readonly<Record<string, string>>
} {
    const suffixed = (binding: string, index: number) =>
        stageName({
            base: index === 0 ? name : `${name}-${resourceNamePart(binding)}`,
            stage,
        })
    return {
        worker: stageName({ base: name, stage }),
        d1: Object.fromEntries(d1.map((b, i) => [b, suffixed(b, i)])),
        r2: Object.fromEntries(
            r2.map((b) => [
                b,
                stageName({ base: `${name}-${resourceNamePart(b)}`, stage }),
            ])
        ),
    }
}
