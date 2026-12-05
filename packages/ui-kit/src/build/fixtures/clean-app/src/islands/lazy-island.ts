/** A dynamic `import()` is a lazy chunk, not followed from here. */
export const load = () => import('../server/programs.ts')
