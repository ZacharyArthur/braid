# Contributing

The gate in [AGENTS.md](AGENTS.md#before-saying-done) must pass before every commit; CI runs it (`check.cjs` on Windows and Ubuntu, the lints on Ubuntu).

## Adding a skill

`/braid:skill` walks through writing one. In this repo it also needs:

1. `skills/<name>/SKILL.md`: `license: MIT` in the frontmatter; ≤ 8 KB per markdown file unless vendored.
2. User-only (the default; the always-on budget has little room): `disable-model-invocation: true`, the description ends "Only when the user explicitly invokes it.", and `skills/<name>/agents/openai.yaml` sets `allow_implicit_invocation: false`. Model-invoked: description ≤ 300 chars and a reason it must load on its own.
3. A row in [UPSTREAM.md](UPSTREAM.md) (`clean-room` with `-` cells if it has no source). Vendored: keep the upstream `LICENSE`. Based or derived: the upstream notice in `THIRD-PARTY-NOTICES`.
4. A row in the README's skill table and in `skills/help/SKILL.md`.
5. A `CHANGELOG.md` entry and a version bump in all four `plugin.json` files (the root one is Vibe's and Codex's): minor for a new skill or verb, major for a rename or removal.
6. `node scripts/check.cjs`, then the harness checklist in [TESTING.md](TESTING.md) before the release.

## Adding a mod

Mods are Claude Code only (ADR 0011): each is its own plugin, so they never touch braid's manifests, budget or version. Claude Code's built-in `plugin-authoring` skill writes one.

1. `mods/<name>/`: no `.claude-plugin/plugin.json` (claude.ai skips a plugin with another nested inside it, ADR 0013), `hooks/hooks.json` naming one module, the module, and at least one `*.test.ts` that loops its body over the `terminal` and `desktop` surfaces. Values kept in `$.state` are declared in `types/index.d.ts`.
2. An entry in `.claude-plugin/marketplace.json` with `"source": "./mods/<name>"`, a description opening "Claude Code only:", its own `version`, `author`, `homepage`, `license: MIT` and `"strict": false` (the entry is the whole manifest). Never in `.agents/plugins/marketplace.json`: that is Codex's.
3. A row in the README's Mods table, and a `CHANGELOG.md` entry. Bump the mod's own version on each change; braid's version moves only when braid's files do.
4. The mod checks in [AGENTS.md](AGENTS.md#commands), plus the usual gate.

## Releasing

1. On the change's branch, before the PR: the new `version` in all four `plugin.json` files (the root one is Vibe's and Codex's) (semver as the top of `CHANGELOG.md` defines it), and the change's CHANGELOG entry under `## [X.Y.Z] - YYYY-MM-DD`.
2. After the squash merge, on that commit in `main`: `git tag -a vX.Y.Z -m "braid vX.Y.Z" <commit>`, then `git push origin vX.Y.Z`.
3. `gh release create vX.Y.Z --verify-tag --title "braid vX.Y.Z" --notes-file <notes>`, the notes being that version's CHANGELOG section without its heading. Don't skip it: Qwen Code installs and updates from the latest GitHub release, so without one its users stay on the old version.

## Syncing upstream

See [UPSTREAM.md](UPSTREAM.md#syncing).
