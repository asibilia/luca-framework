import { Context, Effect, Layer } from 'effect'

import {
    bindingSpecsOf,
    type EnvOf,
    type ResourcesDecl,
} from '../logic/resources.ts'

/**
 * The request's Worker bindings as an Effect service. Service Layers are
 * built once at module level and read `Bindings` when a method runs, so a
 * server-function call provides only this (from `locals.env`), and tests
 * provide fakes (`fakeBindings`, `@alecsibilia/ui-kit/test`).
 *
 * The value is the lazy env from `bindingsOf(resources).lazy(env)`: each
 * binding is checked when it is used, not before, so a call that never
 * touches D1 runs where there are no bindings (the build-time prerender).
 */
export class Bindings extends Context.Service<
    Bindings,
    Readonly<Record<string, unknown>>
>()('@alecsibilia/ui-kit/server/Bindings') {
    static layer(
        env: Readonly<Record<string, unknown>>
    ): Layer.Layer<Bindings> {
        return Layer.succeed(Bindings, env)
    }
}

function hasMethod(value: unknown, name: string): boolean {
    return (
        typeof value === 'object' &&
        value !== null &&
        typeof Reflect.get(value, name) === 'function'
    )
}

/** What `bindingsOf` gives an app: its binding names and typed access to them. */
export interface AppBindings<R extends ResourcesDecl> {
    /** Every binding the declaration gives (the dev server checks its platform has them all). */
    readonly names: readonly string[]
    /** `env` with each binding checked when read: a missing one throws, naming it. */
    readonly lazy: (env: unknown) => EnvOf<R>
    /** `env` checked whole, or a throw naming the first missing binding. */
    readonly parse: (env: unknown) => EnvOf<R>
    /** This call's bindings, typed (`const { DB } = yield* appEnv`). */
    readonly env: Effect.Effect<EnvOf<R>, never, Bindings>
}

/**
 * Typed bindings for a resource declaration (`src/resources.ts`): the same
 * names Alchemy deploys and local workerd runs, so they can't drift. A
 * missing binding is a deploy or dev-setup bug: it throws (a defect,
 * `Unexpected` on the wire), never a typed failure.
 *
 * @example
 * ```ts
 * export const { env: appEnv } = bindingsOf(resources)
 * const { DB } = yield* appEnv
 * ```
 */
export function bindingsOf<const R extends ResourcesDecl>(
    resources: R
): AppBindings<R> {
    const specs = bindingSpecsOf(resources)
    const names = Object.keys(specs)
    const bindingOf = (env: unknown, name: string): unknown => {
        if (typeof env !== 'object' || env === null) {
            throw new Error(
                'Worker env missing: no bindings on the request event'
            )
        }
        const value: unknown = Reflect.get(env, name)
        const spec = specs[name]
        // A send email binding is the one optional kind: only `prod` has it.
        if (spec?.kind === 'send email' && value === undefined) return value
        if (spec && !hasMethod(value, spec.method)) {
            throw new Error(
                `Worker env missing the ${spec.kind} binding \`${name}\``
            )
        }
        return value
    }
    const lazy = (env: unknown): EnvOf<R> => {
        const out: Record<string, unknown> = {}
        for (const name of names) {
            Object.defineProperty(out, name, {
                enumerable: true,
                get: () => bindingOf(env, name),
            })
        }
        // The getters above check each binding against its declared kind.
        return out as EnvOf<R>
    }
    const parse = (env: unknown): EnvOf<R> => {
        for (const name of names) bindingOf(env, name)
        return env as EnvOf<R>
    }
    return {
        names,
        lazy,
        parse,
        env: Effect.gen(function* () {
            // `Bindings` holds `lazy(env)` for this declaration (`createRunner`).
            return (yield* Bindings) as EnvOf<R>
        }),
    }
}
