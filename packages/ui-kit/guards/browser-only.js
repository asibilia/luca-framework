// The kit's browser-only subpaths resolve here in a workerd bundle
// (`exports` condition `workerd`), so a wrong-side import fails the build.
throw new Error(
    '@alecsibilia/ui-kit: a browser-only subpath was imported into a Worker bundle'
)
