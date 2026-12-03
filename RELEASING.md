# Releasing @skillre/dsh-plugin-work-dashboard

**A tag is the release.** Pushing to `main` publishes nothing.

```sh
npm run check
npm version patch|minor|major   # writes package.json, commits, tags v<version>
git push --follow-tags          # the tag starts the release
```

`npm version` writes `package.json` and the tag together, which is why the
workflow can require them to agree instead of guessing.

## What the tag starts

`.github/workflows/release.yml`, on `v*`:

1. **verify** — the tag must be `v<semver>` and name the same version as
   `package.json`; a mismatch fails before anything is built
2. **build** — `npm ci`, `npm run check`, `npm pack`
3. **publish** — waits for **one** approval on the `npm-publish` environment,
   then publishes the packed tarball with npm Trusted Publishing and provenance;
   a version already on npm is skipped, so a re-run is safe
4. **release** — attaches generated release notes to the tag (idempotent)

## Version numbers

| Change | Command |
|---|---|
| fix | `npm version patch` |
| new capability | `npm version minor` |
| breaking change | `npm version major` |

Nothing moves a version automatically. A pre-release version such as
`0.15.0-rc.1` publishes under the `next` dist-tag instead of `latest`.

## Rollback

A published version cannot be unpublished usefully. Deprecate it and ship a fix:

```sh
npm deprecate @skillre/dsh-plugin-work-dashboard@x.y.z "broken: use x.y.(z-1)"
```

Then `npm version patch` and push the new tag.

## If publication is disabled

The `publish` job requires the repository variable
`NPM_TRUSTED_PUBLISHING_READY=true`. While it is unset, the workflow stops at
`bootstrap-required` and prints what is missing instead of publishing.
