# Publishing the UI kit

How `@alecsibilia/ui-kit` and `@alecsibilia/oxlint-plugin-ui-kit` get to npm, and the owner's one-time setup for each new package.

## Overview

The kit and its lint plugin publish the same way as `@alecsibilia/luca`: changesets, the Version PR, and the `release.yml` workflow publishing over npm trusted publishing (OIDC, no npm token). They are their own changesets `fixed` group, so they always share one version.

- **Version group.** The kit and plugin are one fixed group, separate from luca's (`.changeset/config.json`). They are a different product on a different version line (`0.x` against luca's `14.x`). Joining luca's group would put the kit on `14.0.0-alpha.N` and bump luca on every kit change, and the other way round. The plugin stays fixed to the kit because its rules check the kit's API.
- **Pre mode.** Changesets is in pre mode `alpha`, so every release is `-alpha.N`. The publish job refuses any other version.
- **npm tags.** Until a package has a stable (non-prerelease) version on npm, `latest` is the newest alpha, and so is `alpha`. Once a stable version ships, `latest` follows stable releases only and alphas move `alpha` alone.

## How a release runs

1. A PR that changes the kit or plugin adds a changeset (`bunx changeset`). Either package's changeset bumps both.
2. On merge to `main`, the `version` job opens or updates the Version PR. `scripts/release-plan.ts` names the kit's new version in its title.
3. When the Version PR merges, `release-plan.ts` sees no pending changesets and asks npm whether each package's version is there. If either is missing, the `publish-ui-kit` job runs:
   - the PR checks (`bun scripts/run-checks.ts`) and the pack check (`check-pack.ts`);
   - `bun pm pack` for both (the kit's `prepack` builds `dist/` and points `exports` at it; Bun turns `catalog:` and `workspace:` into real versions);
   - `check-install.ts` on the two tarballs (below);
   - npm 11.21.3, the first line able to change tags over trusted publishing;
   - for each package not on npm yet at that version (so a re-run publishes only what's missing): with no stable version on npm, `npm publish <tarball> --tag latest`, then `npm dist-tag add <name>@<version> alpha`; with one, `npm publish <tarball> --tag alpha`. The publish goes out under `latest` because a publish needs no extra npm permission, while moving a tag needs "Allow npm dist-tag" on the trusted publisher (checklist step 2). Without it, the `alpha` move only warns, and `latest` is still right;
   - a GitHub prerelease tagged `ui-kit@<version>`, with notes from `packages/ui-kit/CHANGELOG.md`.

The luca `publish` job and `publish-ui-kit` are independent: one failing doesn't stop the other.

Provenance is automatic: npm adds a provenance attestation to every trusted publish from a public GitHub repo. No `--provenance` flag is needed ([npm docs](https://docs.npmjs.com/trusted-publishers#automatic-provenance-generation)).

## The install check

`bun packages/ui-kit/scripts/check-install.ts [kit.tgz plugin.tgz]` proves the tarballs work in another project. It runs in the gate on every PR (packing both itself) and in the publish job (on the tarballs it publishes). It:

- fails if any third-party version either package pins exactly was published less than 5 days ago (it reads the publish times from the npm registry);
- makes a throwaway consumer project in the temp folder, outside the repo, whose `bunfig.toml` sets `minimumReleaseAge = 432000` and `minimumReleaseAgeExcludes = ["@alecsibilia/ui-kit", "@alecsibilia/oxlint-plugin-ui-kit"]`;
- installs both tarballs there under that release age with every peer dependency the kit names, and oxlint;
- imports every public subpath under Bun, with the kit's `test/solid-preload`;
- imports `/alchemy`, `/vite` and `/build` under Node;
- loads `/test/view` the way a view probe does: `bun --conditions=browser` with the kit's `test/dom-preload`;
- lints a view that breaks the rules with an `.oxlintrc.json` that `extends` the plugin's `recommended.json`, and expects `ui-kit(no-logic-in-jsx)`.

It prints both tarball sizes. Set `KEEP_CONSUMER=1` to keep the consumer project for a look.

## Owner checklist: npm setup for a new package

npm sets a trusted publisher up on the package's own settings page, so the package has to exist on npm first ([npm docs, step 1](https://docs.npmjs.com/trusted-publishers#step-1-add-a-first-trusted-publisher-on-npmjscom)). Do this once per package: for `@alecsibilia/ui-kit` and `@alecsibilia/oxlint-plugin-ui-kit` now, and for any package added later.

1. **Publish the first version by hand**, from an up-to-date `main`, logged in to npm (`npm login`):

    ```bash
    rm -rf /tmp/ui-kit-pack
    (cd packages/ui-kit && bun pm pack --destination /tmp/ui-kit-pack)
    (cd packages/oxlint-plugin-ui-kit && bun pm pack --destination /tmp/ui-kit-pack)
    bun packages/ui-kit/scripts/check-install.ts /tmp/ui-kit-pack/alecsibilia-ui-kit-*.tgz /tmp/ui-kit-pack/alecsibilia-oxlint-plugin-ui-kit-*.tgz
    npm publish /tmp/ui-kit-pack/alecsibilia-oxlint-plugin-ui-kit-*.tgz --tag alpha --access public
    npm publish /tmp/ui-kit-pack/alecsibilia-ui-kit-*.tgz --tag alpha --access public
    ```

    Pack with `bun pm pack`, never `npm pack`: npm leaves `catalog:` ranges in the manifest. This first version has no provenance; every later one does.

2. **Add the trusted publisher** on npmjs.com, for each package: Packages → the package → Settings → Trusted publishing → GitHub Actions:
    - Organization or user: `asibilia`
    - Repository: `luca-framework`
    - Workflow filename: `release.yml`
    - Environment name: `npm-publish`
    - Allowed actions: tick **`npm publish`**. A trusted publisher made after Sep 3, 2026 allows only `npm stage publish` unless you choose more, and the workflow runs `npm publish` ([npm docs](https://docs.npmjs.com/trusted-publishers#for-github-actions)).
    - Also tick **Allow npm dist-tag**, so the workflow can keep `alpha` on the newest version too. It's off by default, and publishing doesn't grant it ([npm docs](https://docs.npmjs.com/trusted-publishers#managing-dist-tags-with-trusted-publishing)).

3. **Mind the 2-day window.** A new trusted publisher has to complete its first successful publish within 2 days, or it expires and you delete it and make a new one ([npm docs](https://docs.npmjs.com/trusted-publishers)). Add it when a Version PR that bumps the kit is ready to merge, then merge that PR.

4. **Check it.** After the Version PR merges, the Release workflow's "Publish the UI kit" job is green, and `npm view @alecsibilia/ui-kit dist-tags` shows the new version under both `latest` and `alpha`. If `alpha` didn't move, the job has a warning: tick "Allow npm dist-tag" (step 2).

5. **Optional, once CI publishes:** Settings → Publishing access → "Require two-factor authentication and disallow tokens", as npm recommends for packages with a trusted publisher.

If the Version PR merges before steps 1 and 2, the publish job fails at `npm publish` and nothing is published. Do the setup, then re-run the job.

## Consumers

- Install with no tag: while there's no stable version, `latest` is the newest alpha (see the kit's [README](../README.md#install)).
- A repo with a `bunfig.toml` `minimumReleaseAge` (this one has 7 days) refuses a fresh alpha, so it excludes the two kit names in its `minimumReleaseAgeExcludes` (see the [README](../README.md#install)). That works for a release age of up to 5 days, because the kit's own third-party pins are kept older than 5 days: a younger pin would still be refused, and the install check fails on one before publish. A longer release age (this repo's is 7 days) can refuse a kit pin between 5 and 7 days old, so such a repo excludes that pin too until it ages (this repo excludes `effect` and `vite`). Bun ignores a scope wildcard such as `@alecsibilia/*`, so list both names.
- The published kit keeps its views as Solid JSX for the app's Vite build. Plain Bun needs `preload = ["@alecsibilia/ui-kit/test/solid-preload"]` to import them.

## Moving `latest` by hand

For a version published before the job moved `latest` (such as `0.1.0-alpha.1`, from the release before this change), move it once from your machine, logged in to npm:

```bash
npm dist-tag add @alecsibilia/ui-kit@0.1.0-alpha.1 latest
npm dist-tag add @alecsibilia/oxlint-plugin-ui-kit@0.1.0-alpha.1 latest
npm view @alecsibilia/ui-kit dist-tags
```

## Related documentation

- [ui-kit-structure.md](ui-kit-structure.md): the packages, subpaths and export conditions.
- `.github/workflows/release.yml` and `scripts/release-plan.ts`: the release itself.
