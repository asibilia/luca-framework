/**
 * How a binding name becomes part of a Cloudflare resource name. Every D1
 * database and R2 bucket name the kit builds (`<app>-<part>`, plus
 * `-local` or `-<stage>`) uses `resourceNamePart`, so local and deployed
 * names share one rule.
 */

/**
 * A binding name as part of a resource name: lowercase, each `_` a `-`.
 * A binding with no underscore gives the same part it always did, so no
 * deployed resource is renamed.
 *
 * @param binding - the binding name, as declared (`DEVICE_FILES`)
 * @returns the resource name part (`device-files`)
 *
 * @example
 * resourceNamePart('DEVICE_FILES') // 'device-files'
 * resourceNamePart('FILES') // 'files'
 */
export function resourceNamePart(binding: string): string {
    return binding.toLowerCase().replaceAll('_', '-')
}

/**
 * What is wrong with an R2 bucket name, or `undefined` when it is valid.
 * Cloudflare's rule: 3 to 63 characters, only lowercase letters, numbers
 * and dashes, and no dash at the start or end.
 *
 * @param name - the whole bucket name
 * @returns the broken part of the rule, or `undefined`
 *
 * @example
 * bucketNameProblem('my-app-files') // undefined
 * bucketNameProblem('my-app-$files') // 'may hold only lowercase letters, ...'
 */
export function bucketNameProblem(name: string): string | undefined {
    if (name.length < 3 || name.length > 63)
        return `must be 3 to 63 characters (it is ${name.length})`
    if (!/^[a-z0-9-]+$/.test(name))
        return 'may hold only lowercase letters, numbers and dashes'
    if (name.startsWith('-') || name.endsWith('-'))
        return 'may not start or end with a dash'
    return undefined
}
