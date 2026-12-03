# AGENTS.md — dsh-plugin-work-dashboard

## Identity

- GitHub: `skillre/dsh-plugin-work-dashboard`
- npm: `@skillre/dsh-plugin-work-dashboard`
- Row ID: `skillre-work-dashboard`
- Generated against DSH `0.2.2-rc.5` on `2026-12-03`

## How this plugin is built

Use the **official `dsh-doc` skill and live `cordis_inspect_*` tools** for every
DSH API fact — Service signatures, Event modes, Slot names, tool registration,
theme tokens, manifest fields. This file does not restate them and neither does
the fleet.

Never take an API from another plugin, from memory, or from an older README.

## Release

**A tag is the release.** Pushing to `main` publishes nothing.

```sh
npm run check
npm version patch|minor|major   # writes package.json, commits, tags v<version>
git push --follow-tags          # the tag starts the release
```

`.github/workflows/release.yml` runs on `v*`:

1. requires the tag and `package.json` to name the same version — `npm version`
   writes both, so they cannot disagree;
2. runs `npm run check` and packs the tarball;
3. waits for **one** approval on the `npm-publish` environment, then publishes
   with npm Trusted Publishing and provenance (skipping a version already on npm);
4. attaches release notes to the tag.

Breaking changes are `npm version major`. Nothing here guesses a version.

## Rules that actually matter

- No `file:` / `link:` / `workspace:` dependency specs, ever. They hide API drift
  between the plugin's own `node_modules` and the host's.
- Never test-install into the user's own DSH profile. Use a throwaway
  `DSH_HOME` and clean it up.
- Keep `package.json#files` honest: it must cover `lib/`, `cordis.patch.yml`,
  `locale/*.json` and `icon.svg`, or the package will not load after install.
- Do not edit the DSH installation or shipped presets.

## Local checks

```sh
npm install
npm run check      # typecheck + test + pack:check
```

## Plugin-specific rules

That command belongs to the fleet root, not to this checkout: the dispatch preflight, the
repository-settings provisioning and the market rebuild all read `plugins.json`, which lives there.
Use the managed thin wrapper above; provisioning/auth and market remain separate parent tasks.
