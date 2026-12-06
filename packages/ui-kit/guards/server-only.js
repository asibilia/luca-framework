// The kit's server-only subpaths resolve here in a browser bundle
// (`exports` condition `browser`), so a wrong-side import fails the build.
throw new Error(
    '@alecsibilia/ui-kit: a server-only subpath was imported into a browser bundle'
)
