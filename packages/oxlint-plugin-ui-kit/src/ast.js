// Shared ESTree helpers for @alecsibilia/oxlint-plugin-ui-kit rules (plain
// JS: oxlint loads JS plugins with Node, so no TypeScript step).
import fs from 'node:fs'
import path from 'node:path'

/** @typedef {{ type: string, parent?: AstNode, [key: string]: any }} AstNode */

export const FUNCTION_TYPES = new Set([
    'FunctionDeclaration',
    'FunctionExpression',
    'ArrowFunctionExpression',
])

export const JSX_TYPES = new Set(['JSXElement', 'JSXFragment'])

/** @param {AstNode | null | undefined} node */
export const isFunction = (node) =>
    node != null && FUNCTION_TYPES.has(node.type)

/** Strips TS wrappers and parentheses (oxlint's ESTree drops parens already). */
export const unwrap = (node) => {
    let current = node
    while (
        current &&
        (current.type === 'ParenthesizedExpression' ||
            current.type === 'TSAsExpression' ||
            current.type === 'TSSatisfiesExpression' ||
            current.type === 'TSNonNullExpression' ||
            current.type === 'ChainExpression')
    ) {
        current = current.expression
    }
    return current
}

/** Every ancestor of `node`, nearest first. */
export function* ancestors(node) {
    let current = node.parent
    while (current) {
        yield current
        current = current.parent
    }
}

/** Is `node` inside a JSX expression container (`attr={...}` or `{...}` child)? */
export const isInsideJsxContainer = (node) => {
    for (const a of ancestors(node)) {
        if (a.type === 'JSXExpressionContainer') return true
    }
    return false
}

/** Is `node` inside any function (so it runs at call time, not module load)? */
export const isInsideFunction = (node) => {
    for (const a of ancestors(node)) {
        if (isFunction(a)) return true
        // Instance field initializers run per construction, not at module load.
        if (a.type === 'PropertyDefinition' && !a.static) return true
    }
    return false
}

/** Root identifier name of `a`, `a.b.c`, `a[b]`, `a!.b` (else undefined). */
export const rootIdentifierName = (node) => {
    let current = unwrap(node)
    while (current && current.type === 'MemberExpression') {
        current = unwrap(current.object)
    }
    return current?.type === 'Identifier' ? current.name : undefined
}

/** Static property name of a member expression (`a.b` or `a["b"]`). */
export const memberPropertyName = (node) => {
    if (!node || node.type !== 'MemberExpression') return undefined
    if (!node.computed && node.property.type === 'Identifier')
        return node.property.name
    if (
        node.computed &&
        node.property.type === 'Literal' &&
        typeof node.property.value === 'string'
    ) {
        return node.property.value
    }
    return undefined
}

/** `obj.prop(...)` / `obj.prop` with both names static: returns `obj.prop`. */
export const staticMemberPath = (node) => {
    const target = unwrap(node)
    if (!target || target.type !== 'MemberExpression') return undefined
    const object = unwrap(target.object)
    const prop = memberPropertyName(target)
    if (object?.type !== 'Identifier' || prop === undefined) return undefined
    return `${object.name}.${prop}`
}

/** Name of a callee: `f` for `f()`, `b` for `a.b()`. */
export const calleeName = (callee) => {
    const target = unwrap(callee)
    if (target?.type === 'Identifier') return target.name
    return memberPropertyName(target)
}

/** Tag name of a JSX opening element when it is a plain identifier. */
export const jsxTagName = (opening) =>
    opening?.name?.type === 'JSXIdentifier' ? opening.name.name : undefined

export const isPascalCase = (name) =>
    typeof name === 'string' && /^[A-Z]/.test(name)

/** Does this function return JSX directly (not from nested functions)? */
export const returnsJsx = (fn) => {
    const body = fn.body
    if (!body) return false
    if (body.type !== 'BlockStatement') return JSX_TYPES.has(unwrap(body)?.type)
    let found = false
    const walk = (node) => {
        if (found || !node || typeof node.type !== 'string') return
        if (isFunction(node)) return
        if (node.type === 'ReturnStatement') {
            if (JSX_TYPES.has(unwrap(node.argument)?.type)) found = true
            return
        }
        forEachChild(node, walk)
    }
    forEachChild(body, walk)
    return found
}

/** Calls `visit` on every direct child node of `node`. */
export const forEachChild = (node, visit) => {
    for (const key of Object.keys(node)) {
        if (key === 'parent' || key === 'loc' || key === 'range') continue
        const value = node[key]
        if (Array.isArray(value)) {
            for (const item of value) {
                if (item && typeof item.type === 'string') visit(item)
            }
        } else if (value && typeof value.type === 'string') {
            visit(value)
        }
    }
}

/**
 * A component: PascalCase function declaration, a function bound to a
 * PascalCase const, or any function that returns JSX.
 */
export const isComponent = (fn) => {
    if (fn.type === 'FunctionDeclaration' && isPascalCase(fn.id?.name))
        return true
    const parent = fn.parent
    if (
        parent?.type === 'VariableDeclarator' &&
        parent.init === fn &&
        parent.id.type === 'Identifier' &&
        isPascalCase(parent.id.name)
    ) {
        return true
    }
    return returnsJsx(fn)
}

/** Binding pattern of a parameter (`{a}`, `[a]`, `{a} = {}`), or undefined. */
export const destructuringPattern = (param) => {
    const target = param?.type === 'AssignmentPattern' ? param.left : param
    if (target?.type === 'ObjectPattern' || target?.type === 'ArrayPattern')
        return target
    return undefined
}

/** Plain identifier name of a parameter (`a`, `a = 1`, `a: T`), or undefined. */
export const paramIdentifierName = (param) => {
    const target = param?.type === 'AssignmentPattern' ? param.left : param
    return target?.type === 'Identifier' ? target.name : undefined
}

/** Is this import / export / re-export type-only (erased at runtime)? */
export const isTypeOnlyImport = (node) => {
    if (node.importKind === 'type' || node.exportKind === 'type') return true
    const specifiers = node.specifiers ?? []
    return (
        node.type === 'ImportDeclaration' &&
        specifiers.length > 0 &&
        specifiers.every(
            (s) => s.type === 'ImportSpecifier' && s.importKind === 'type'
        )
    )
}

/** Module source string of an import/export node, or undefined. */
export const moduleSource = (node) => {
    const source = node.source
    return source?.type === 'Literal' && typeof source.value === 'string'
        ? source.value
        : undefined
}

/**
 * Visitor that calls `check(node, source)` for every static import,
 * re-export, and dynamic `import("...")` in a file.
 */
export const moduleSourceVisitor = (check) => ({
    ImportDeclaration: (node) => check(node, moduleSource(node)),
    ExportNamedDeclaration: (node) => {
        if (node.source) check(node, moduleSource(node))
    },
    ExportAllDeclaration: (node) => check(node, moduleSource(node)),
    ImportExpression: (node) => check(node, moduleSource(node)),
})

/** Does the program start with the given directive prologue (e.g. "use server")? */
export const hasDirective = (bodyStatements, directive) => {
    for (const statement of bodyStatements ?? []) {
        if (
            statement.type !== 'ExpressionStatement' ||
            typeof statement.directive !== 'string'
        )
            return false
        if (statement.directive === directive) return true
    }
    return false
}

/**
 * Resolves `name` from the scope at `node` and says whether it is a
 * `const` / `let` / `var` declared at module scope (imports and undeclared
 * globals are not). Falls back to `true` when the scope API is unavailable.
 */
export const isModuleVariable = (context, node, name) => {
    const sourceCode = context.sourceCode
    if (typeof sourceCode?.getScope !== 'function') return true
    let scope = sourceCode.getScope(node)
    while (scope) {
        const variable = scope.set?.get(name)
        if (variable) {
            const isModuleScope =
                scope.type === 'module' || scope.type === 'global'
            return (
                isModuleScope &&
                variable.defs.some((d) => d.type === 'Variable')
            )
        }
        scope = scope.upper
    }
    return false
}

/** Import source of a `.model.ts` module (`./x.model.ts`, `./x.model`, `./x.model.js`). */
export const isModelSource = (source) =>
    typeof source === 'string' && /\.model(?:\.[cm]?[jt]sx?)?$/.test(source)

/**
 * Kit calls that return a `[state, send]` pair: a local model
 * (`createModel`) or the page's shared model, looked up by an island or
 * read by a static page (`usePageModel`).
 */
export const MODEL_HOOKS = new Set(['createModel', 'usePageModel'])

/**
 * Default island-file patterns (regexes on the file path): a hydrated
 * island module (`planner-island.tsx`), a client-only island module
 * (`planner-chart-island.lazy.tsx`), or anything in an `islands/` folder.
 * Everything else in an app is static server HTML, unless the island table
 * reaches it (see `islandTableClosure`).
 */
export const DEFAULT_ISLAND_FILES = [
    '-island(?:\\.lazy)?\\.[cm]?[jt]sx?$',
    '(^|/)islands/',
]

/** File path of the file being linted (oxlint gives an absolute path). */
export const filenameOf = (context) =>
    (context.filename ?? context.getFilename?.() ?? '').replaceAll('\\', '/')

/** Is this file island code by name, per `patterns` (regex strings)? */
export const isIslandFile = (filename, patterns = DEFAULT_ISLAND_FILES) =>
    patterns.some((p) => new RegExp(p).test(filename))

/** Static `import` / `export ... from` statements; group 1 is `type ` for type-only ones (erased, not followed). */
const STATIC_IMPORT_RE =
    /(?:^|[;\n])\s*(?:import|export)\s+(type\s+)?(?:[^"';]*?\bfrom\s*)?["']([^"']+)["']/g
const DYNAMIC_IMPORT_RE = /\bimport\s*\(\s*["']([^"']+)["']/g
const RESOLVE_EXTENSIONS = [
    '',
    '.ts',
    '.tsx',
    '.js',
    '.jsx',
    '/index.ts',
    '/index.tsx',
]
const closureCache = new Map()

const resolveRelative = (fromFile, spec) => {
    if (!spec.startsWith('.')) return undefined
    const base = path.resolve(path.dirname(fromFile), spec)
    for (const ext of RESOLVE_EXTENSIONS) {
        const candidate = base + ext
        try {
            if (fs.statSync(candidate).isFile()) return candidate
        } catch {
            // not this one
        }
    }
    return undefined
}

/**
 * Every app file the island table (`src/islands.ts`, `defineIslands({...})`)
 * reaches: each entry's `load: () => import(...)` module and, transitively,
 * every relative module those import statically (type-only imports and
 * `?raw`-style imports skipped). This is the
 * island code: it runs in the browser. Cached per table file per process
 * (an editor's long-lived language server re-reads on restart).
 * Packages (`@alecsibilia/ui-kit/*`) are not followed.
 */
export const islandTableClosure = (tableFile) => {
    if (closureCache.has(tableFile)) return closureCache.get(tableFile)
    const seen = new Set()
    const visit = (file, isTable) => {
        if (seen.has(file)) return
        if (!isTable) seen.add(file)
        let code = ''
        try {
            code = fs.readFileSync(file, 'utf8')
        } catch {
            return
        }
        // From the table, follow only its lazy `import()` thunks (the islands);
        // from island code, only static imports (a lazy `import()` there is a
        // route's page or a nested `*-island.lazy.tsx`, its own chunk). Query-suffixed
        // imports (`?raw`, `?url`) are text, not code.
        const specs = isTable
            ? [...code.matchAll(DYNAMIC_IMPORT_RE)].map((m) => m[1])
            : [...code.matchAll(STATIC_IMPORT_RE)]
                  .filter((m) => !m[1])
                  .map((m) => m[2])
        for (const spec of specs) {
            if (spec.includes('?')) continue
            const resolved = resolveRelative(file, spec)
            if (resolved) visit(resolved, false)
        }
    }
    visit(tableFile, true)
    closureCache.set(tableFile, seen)
    return seen
}

/** The nearest `src/islands.ts` above `filename` (the kit's island table convention), or undefined. */
export const findIslandTable = (filename) => {
    let dir = path.dirname(filename)
    while (dir && dir !== path.dirname(dir)) {
        if (path.basename(dir) === 'src') {
            for (const name of ['islands.ts', 'islands.tsx']) {
                const candidate = path.join(dir, name)
                if (fs.existsSync(candidate)) return candidate
            }
            return undefined
        }
        dir = path.dirname(dir)
    }
    return undefined
}

/**
 * Is this file island code (browser JS)? By name (`patterns`), or because
 * the island table reaches it (`islandTable` option: a path relative to
 * the working directory; default: the nearest `src/islands.ts`).
 */
export const isIslandCode = (filename, options = {}) => {
    if (isIslandFile(filename, options.islandFiles ?? DEFAULT_ISLAND_FILES))
        return true
    const table = options.islandTable
        ? path.resolve(options.islandTable)
        : findIslandTable(filename)
    if (!table) return false
    return islandTableClosure(table).has(path.resolve(filename))
}

/** Is this file an island *module* (`planner-island.tsx` / `*-island.lazy.tsx`: what a `load` thunk imports)? */
export const isIslandModule = (filename) =>
    /-island(?:\.lazy)?\.[cm]?[jt]sx?$/.test(filename)

/** JSX attribute name when it is a plain identifier (`onClick`), else undefined. */
export const jsxAttributeName = (attribute) =>
    attribute?.type === 'JSXAttribute' &&
    attribute.name?.type === 'JSXIdentifier'
        ? attribute.name.name
        : undefined

/** Event-handler prop name (`onClick`, `onSubmit`, ...). */
export const isHandlerName = (name) =>
    typeof name === 'string' && /^on[A-Z]/.test(name)

/**
 * What a view file can call: names imported (as values) from `.model.ts`
 * files, the `[state, send, ...]` bindings of `createModel(...)` /
 * `usePageModel(...)`, and
 * `const x = createServerValue(...)` accessors (kit reads, like `state()`).
 * File-wide, not per component: a heuristic.
 */
export const collectViewBindings = (program) => {
    const modelImports = new Set()
    const stateNames = new Set()
    const sendNames = new Set()
    for (const statement of program.body) {
        if (
            statement.type !== 'ImportDeclaration' ||
            !isModelSource(moduleSource(statement))
        )
            continue
        if (statement.importKind === 'type') continue
        for (const s of statement.specifiers ?? []) {
            if (s.type === 'ImportSpecifier' && s.importKind === 'type')
                continue
            modelImports.add(s.local.name)
        }
    }
    const walk = (node) => {
        if (
            node.type === 'VariableDeclarator' &&
            node.id.type === 'ArrayPattern' &&
            unwrap(node.init)?.type === 'CallExpression' &&
            MODEL_HOOKS.has(calleeName(unwrap(node.init).callee))
        ) {
            node.id.elements.forEach((el, i) => {
                if (el?.type !== 'Identifier') return
                ;(i === 0 ? stateNames : sendNames).add(el.name)
            })
        }
        if (
            node.type === 'VariableDeclarator' &&
            node.id.type === 'Identifier' &&
            unwrap(node.init)?.type === 'CallExpression' &&
            calleeName(unwrap(node.init).callee) === 'createServerValue'
        ) {
            stateNames.add(node.id.name)
        }
        forEachChild(node, walk)
    }
    walk(program)
    return { modelImports, stateNames, sendNames }
}

/** Is `callee` a send function: a `createModel` send binding, or `props.send*`? */
export const isSendCallee = (callee, sendNames) => {
    const target = unwrap(callee)
    if (target?.type === 'Identifier') return sendNames.has(target.name)
    const prop = memberPropertyName(target)
    return (
        target?.type === 'MemberExpression' &&
        unwrap(target.object)?.type === 'Identifier' &&
        unwrap(target.object).name === 'props' &&
        prop !== undefined &&
        /^send/.test(prop)
    )
}
