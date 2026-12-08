import {
    copyFileSync,
    existsSync,
    mkdirSync,
    readdirSync,
    readFileSync,
    rmSync,
    statSync,
} from 'node:fs'
import { join, resolve } from 'node:path'

import type { ResourcesDecl } from '../logic/resources.ts'

/**
 * D1 migrations as Alchemy and wrangler apply them: one folder per
 * database. The sessions database gets the kit's own migrations first
 * (`0000-ui-kit-<file>`, the `sessions` table), then the app's, so one
 * folder holds both and D1's migration table tracks them together. With
 * `sessions.schema: 'app'` the app's migrations create `sessions` and the
 * kit adds none.
 */

/** The kit's migrations folder (the package's `migrations/`). */
export const KIT_MIGRATIONS = resolve(import.meta.dirname, '../../migrations')

/** The prefix kit migrations get in an assembled folder (sorts before the app's `0001-...`). */
export const KIT_MIGRATION_PREFIX = '0000-ui-kit-'

/** Where the kit writes generated files for an app (gitignored). */
export const GENERATED_DIR = '.ui-kit'

/** Where the assembled migrations folder of one D1 binding lives (absolute). */
export function migrationsFolder({
    appDir,
    binding,
}: {
    appDir: string
    binding: string
}): string {
    return resolve(appDir, GENERATED_DIR, 'migrations', binding)
}

/** The files an assembled folder holds for one database, in apply order: `[name, source path]`. */
export function migrationPlan({
    appDir,
    resources,
    binding,
}: {
    appDir: string
    resources: ResourcesDecl
    binding: string
}): [string, string][] {
    const sessions = resources.sessions
    const kitDb = sessions?.schema === 'app' ? undefined : sessions?.database
    const kit: [string, string][] =
        kitDb === binding
            ? readdirSync(KIT_MIGRATIONS)
                  .filter((file) => file.endsWith('.sql'))
                  .sort()
                  .map((file) => [
                      `${KIT_MIGRATION_PREFIX}${file}`,
                      join(KIT_MIGRATIONS, file),
                  ])
            : []
    const dir = resources.d1?.[binding]?.migrations
    const app: [string, string][] =
        dir === undefined
            ? []
            : readdirSync(resolve(appDir, dir))
                  .filter((file) => file.endsWith('.sql'))
                  .sort()
                  .map((file) => [file, resolve(appDir, dir, file)])
    return [...kit, ...app]
}

/** The kit's `sessions` migration, whose columns an app-owned table must have. */
export const KIT_SESSIONS_FILE = join(KIT_MIGRATIONS, '0001-sessions.sql')

/** How an app imports the kit's sessions migration. */
const EXPORTED_SESSIONS = '@alecsibilia/ui-kit/migrations/0001-sessions.sql'

/** Words that start a table constraint, not a column, in `CREATE TABLE`. */
const TABLE_CONSTRAINT =
    /^(primary\s+key|unique|check|foreign\s+key|constraint)\b/i

/** A column definition's name, maybe quoted. */
const COLUMN_NAME = /^["`[]?(\w+)/

/** `CREATE TABLE sessions (`, up to its opening parenthesis. */
const CREATE_SESSIONS =
    /\bcreate\s+table\s+(?:if\s+not\s+exists\s+)?["`[]?sessions["`\]]?\s*\(/gi

/** `ALTER TABLE sessions ADD [COLUMN] <name>`. */
const ADD_SESSIONS_COLUMN =
    /\balter\s+table\s+["`[]?sessions["`\]]?\s+add\s+(?:column\s+)?["`[]?(\w+)/gi

/** SQL with its line and block comments removed. */
function withoutComments(sql: string): string {
    return sql.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/--[^\n]*/g, ' ')
}

/** The top-level, comma-separated parts of the parenthesised list at `open`. */
function definitionsAt({ sql, open }: { sql: string; open: number }): string[] {
    const parts: string[] = []
    let depth = 0
    let start = open + 1
    for (let i = open; i < sql.length; i++) {
        const char = sql[i]
        if (char === '(') {
            depth += 1
        } else if (char === ')') {
            depth -= 1
            if (depth === 0) {
                parts.push(sql.slice(start, i))
                break
            }
        } else if (char === ',' && depth === 1) {
            parts.push(sql.slice(start, i))
            start = i + 1
        }
    }
    return parts.map((part) => part.trim()).filter((part) => part !== '')
}

/**
 * The `sessions` table's columns (lowercase) as the SQL creates and alters
 * it, or `undefined` when no statement creates it.
 */
function sessionsColumnsOf({
    sources,
}: {
    sources: readonly string[]
}): Set<string> | undefined {
    let created = false
    const columns = new Set<string>()
    for (const source of sources) {
        const sql = withoutComments(source)
        for (const match of sql.matchAll(CREATE_SESSIONS)) {
            created = true
            const open = match.index + match[0].length - 1
            for (const definition of definitionsAt({ sql, open })) {
                if (TABLE_CONSTRAINT.test(definition)) continue
                const name = COLUMN_NAME.exec(definition)?.[1]
                if (name !== undefined) columns.add(name.toLowerCase())
            }
        }
        for (const match of sql.matchAll(ADD_SESSIONS_COLUMN)) {
            const name = match[1]
            if (name !== undefined) columns.add(name.toLowerCase())
        }
    }
    return created ? columns : undefined
}

/**
 * The kit's `sessions` columns (lowercase, in file order), read from its
 * `0001-sessions.sql` (`file` defaults to it). The one reader of that
 * contract: the deploy check and the given local file check both use it.
 */
export function kitSessionsColumns({
    file = KIT_SESSIONS_FILE,
}: { file?: string } = {}): string[] {
    const sql = readFileSync(file, 'utf8')
    return [...(sessionsColumnsOf({ sources: [sql] }) ?? [])]
}

/**
 * Checks an app-owned `sessions` table (`sessions.schema: 'app'`): the
 * sessions database's `migrations` folder must exist, some `.sql` file in
 * it must create `sessions`, and the table (with any `ALTER TABLE sessions
 * ADD COLUMN`) must have every column of the kit's `0001-sessions.sql`.
 * Returns the problems (empty when none), naming the folder as declared.
 * `kitSessionsFile` defaults to the kit's own file.
 */
export function sessionsSchemaProblems({
    appDir,
    resources,
    kitSessionsFile = KIT_SESSIONS_FILE,
}: {
    appDir: string
    resources: ResourcesDecl
    kitSessionsFile?: string
}): string[] {
    const binding = resources.sessions?.database
    const appOwned = resources.sessions?.schema === 'app'
    if (binding === undefined || !appOwned) return []
    const folder = resources.d1?.[binding]?.migrations
    if (folder === undefined) return []
    const dir = resolve(appDir, folder)
    if (!existsSync(dir) || !statSync(dir).isDirectory()) {
        return [
            `sessions.schema is "app" but d1.${binding}.migrations "${folder}" is not a folder.`,
        ]
    }
    const sources = readdirSync(dir)
        .filter((file) => file.endsWith('.sql'))
        .sort()
        .map((file) => readFileSync(join(dir, file), 'utf8'))
    const app = sessionsColumnsOf({ sources })
    if (app === undefined) {
        return [
            `sessions.schema is "app" but no migration in ${folder} creates the sessions table. Copy ${EXPORTED_SESSIONS}.`,
        ]
    }
    const kit = kitSessionsColumns({ file: kitSessionsFile })
    const missing = kit.filter((column) => !app.has(column))
    if (missing.length === 0) return []
    const one = missing.length === 1
    const noun = one ? 'column' : 'columns'
    const pronoun = one ? 'it' : 'them'
    const names = missing.join(', ')
    return [
        `sessions.schema is "app" but the sessions table in ${folder} lacks the kit's ${noun} ${names}. Add a migration that adds ${pronoun} (see ${EXPORTED_SESSIONS}).`,
    ]
}

/**
 * Writes each D1 database's assembled migrations folder under
 * `<appDir>/.ui-kit/migrations/<binding>/` and returns the folders by
 * binding (absolute paths).
 */
export function assembleMigrations({
    appDir,
    resources,
}: {
    appDir: string
    resources: ResourcesDecl
}): Readonly<Record<string, string>> {
    const out: Record<string, string> = {}
    for (const binding of Object.keys(resources.d1 ?? {})) {
        const dir = migrationsFolder({ appDir, binding })
        rmSync(dir, { recursive: true, force: true })
        mkdirSync(dir, { recursive: true })
        for (const [name, source] of migrationPlan({
            appDir,
            resources,
            binding,
        })) {
            copyFileSync(source, join(dir, name))
        }
        out[binding] = dir
    }
    return out
}
