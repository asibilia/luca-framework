/**
 * True outside production builds. Vite replaces `import.meta.env.PROD`
 * statically (`true` in `vite build`, `false` in `vite dev`); under Bun
 * (`bun test`) `import.meta.env` is `process.env`, so `NODE_ENV` decides.
 * Read as strings so the check typechecks under both Vite and Bun types.
 * Plain Node (a Vite config loading the app's tables) has no
 * `import.meta.env`: dev.
 */
export const IS_DEV: boolean =
    String(import.meta.env?.PROD) !== 'true' &&
    String(import.meta.env?.NODE_ENV) !== 'production'
