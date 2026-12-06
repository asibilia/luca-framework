import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import {
    callProgram,
    fakeAppEnv,
    fakeDemoD1,
    withCookie,
} from './fake-app-env.ts'

import { signInProgram } from '../../src/server/programs/account.programs.ts'
import { sessions } from '../../src/server/services/account.services.ts'

/*
 * Read policies of the demo's server functions. The functions only load
 * compiled (`GET` takes a server-function reference), so the policy each
 * `GET` read hands `runRead` is read from its source; tests run the
 * programs behind the shared reads.
 */

const FUNCTIONS_DIR = join(import.meta.dir, '../../src/server/functions')

/** Each `GET` read in `src/server/functions/<file>`: its export name and policy. */
export function readPoliciesOf(
    file: string
): Record<string, 'Private' | 'Shared'> {
    const source = readFileSync(join(FUNCTIONS_DIR, file), 'utf8')
    const tables = Object.fromEntries(
        [...source.matchAll(/^\s+(\w+): (PRIVATE_READ|sharedRead)\b/gm)].map(
            (m) => [m[1]!, m[2]!]
        )
    )
    const policies: Record<string, 'Private' | 'Shared'> = {}
    for (const m of source.matchAll(
        /export const (\w+) = GET\([\s\S]*?runRead\(\s*\{\s*policy:\s*([\w.]+)/g
    )) {
        const policy = m[2]!.startsWith('READ_CACHE.')
            ? tables[m[2]!.slice('READ_CACHE.'.length)]!
            : m[2]!
        policies[m[1]!] = policy === 'PRIVATE_READ' ? 'Private' : 'Shared'
    }
    return policies
}

/**
 * A signed-in request's session as the Worker hands it to a server
 * function (a lazy lookup), with its fake env; `lookups()` counts the
 * session lookups since.
 */
export async function lazySignedInCall() {
    const db = fakeDemoD1()
    const env = fakeAppEnv({ DB: db })
    const signed = await callProgram(
        signInProgram({ display_name: 'Voltar' }),
        {
            env,
        }
    )
    const session = sessions.lazy(
        withCookie('http://127.0.0.1:5400/_server', signed.record.cookies[0]!),
        () => db,
        Date.now()
    )
    const before = db.sessionLookups()
    return {
        options: { env, session },
        lookups: () => db.sessionLookups() - before,
    }
}
