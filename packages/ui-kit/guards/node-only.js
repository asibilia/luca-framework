// The kit's build-time subpaths (`/vite`, `/build`, `/alchemy`, `/test`)
// resolve here in a browser or Worker bundle, so a wrong-side import fails
// the build.
throw new Error(
    '@alecsibilia/ui-kit: a build-time (Node or Bun) subpath was imported into a browser or Worker bundle'
)
