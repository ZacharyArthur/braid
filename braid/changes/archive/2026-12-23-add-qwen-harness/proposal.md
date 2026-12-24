## Why

Qwen Code (CLI and Desktop, 0.30.9) can already install braid from its Claude marketplace, and it looks fine: the skills work. But on Windows, unless Qwen is started from Git Bash, every hook fails silently, so there is no core, no level and no project state. The terminal UI also ignores level switches, repeated confirmations never reach the model, and three skills are installed with wrong paths. Fixing those four things makes Qwen a full harness, with fewer gaps than ZCode, Pi or Vibe.

## What changes

- Qwen Code becomes braid's sixth harness. It uses the Claude Code manifest, which Qwen converts at install, so there is no fifth manifest and no adapter. CLI and Desktop run the same runtime over the same `~/.qwen`, so one install serves both.
- **Hook wiring** (the options are in design.md):
  - `.claude-plugin/plugin.json` holds the three hooks inline, in exec form (`"command": "node", "args": ["${CLAUDE_PLUGIN_ROOT}/hooks/braid.cjs", "session"]`). Claude Code and Qwen read these. The `SessionStart` matcher is today's plus `branch`, a source only Qwen sends, so Claude Code's own sources fire as they do now.
  - `hooks/hooks.json` is renamed to `hooks/shell.json`, content unchanged. Codex's manifest points to the new name, and ZCode's gains a `hooks` path. The old name must go: Claude Code loads it on its own and would run every hook twice.
  - braid then needs Claude Code 2.1.139 or later, the first version with exec-form hooks.
- **`hooks/braid.cjs`**: a copy of braid with Qwen's `qwen-extension.json` at its root is running in Qwen. There:
  - state lives in `braid/sessions/` under `QWEN_HOME` (default `~/.qwen`), because Qwen passes no data folder and today's fallback is the temp folder
  - each prompt reply ends with the payload's timestamp, because Qwen drops hook text identical to text already in the conversation
  - in every harness, the prompt read is `submitted_prompt` when present, else `prompt`; only Qwen sends the former
- **Skill text**: the `.claude/` paths in `retro`, `skill` and `standards/delegation.md` are reworded (`agents/Explore.md` in `.claude`), because Qwen rewrites `.claude/` to `.qwen/` in every installed Markdown file.
- **`skills/retro`**: a Qwen reader over `projects/*/chats/*.jsonl` in the runtime folder (`QWEN_RUNTIME_DIR`, else `QWEN_HOME`, else `~/.qwen`); `run_shell_command` joins the shell tools; a router column; standing line `/stats model`, `/context`, `/insight`; global file `~/.qwen/AGENTS.md`.
- **`skills/standards`**: an explorer file, `.qwen/agents/Explore.md`, with `model: fast`. That names each user's own fast model, so a project file can carry it. Tier line: ``Qwen Code: Explore (`fast`)``, no mid tier model.
- **`skills/skill`**: Qwen's skill folders, and a Qwen row in `evals.md`.
- **`skills/help`**: a Qwen row, `/braid:<skill> [args]`.
- **Install** (README), then start a new session:
  - install: `qwen extensions install ZacharyArthur/braid:braid`. This takes the latest GitHub release, not `main`.
  - update: `qwen extensions update braid` · uninstall: `qwen extensions uninstall braid`
  - without `:braid`, Qwen shows a picker: choose `braid`, not `braid-context` (Claude Code only)
  - don't use `qwen extensions link` on a clone: it reads Vibe's root `plugin.json` and loads the skills without hooks
- **Gaps**, stated in the README and the spec:
  - A braid command recalled from the terminal UI's history, or typed in Vim mode, doesn't switch the level: Qwen withholds the typed text.
  - `/branch` starts at the default level, as in the other harnesses.
- **`scripts/check.cjs`**: both wirings, no `hooks/hooks.json`, the Qwen hook behavior, no `.claude/` in braid's own skills' Markdown, and a Qwen store in retro's fake home.
- Docs and records: README, AGENTS.md (six harnesses, Stack), CONTRIBUTING, TESTING.md (a Qwen section, and a hooks line for Claude Code, Codex and ZCode), glossary (Explorer), `braid/map.md`, ADRs 0002, 0014 and 0015 amended. Release 1.11.0.

## Impact

- Specs: `session` (Qwen harness added, map scenario), `retro`, `standards`, `skill`, `mods`.
- Code: `hooks/braid.cjs`, `hooks/hooks.json` → `hooks/shell.json`, the Claude Code, Codex and ZCode manifests, `skills/retro/retro.cjs`, `scripts/check.cjs`.
- **Existing users** get the same hooks through changed wiring:
  - **Codex: the hooks must be trusted again.** Codex stores trust under a key that holds the hooks file's path, so after the update braid has no core and no level until the user opens `/hooks` and trusts them. The README's Updating line and the CHANGELOG say so, as an action to take.
  - **Claude Code before 2.1.139 is not supported.** The README and CHANGELOG say so.
  - ZCode: nothing to do.
- Invariants: all four hold. Still four manifests on one version, the same always-on text, no new provenance. Qwen honors `disable-model-invocation`, so user-only needs no fourth mark.

## Out of scope

- Qwen as an xreview reviewer (`--run qwen`): the user's call. Whether that fan-out stays at all is a separate question for later.
- Reporting the Windows quoting bug to Qwen: it posts publicly under the user's name, so it is the user's call. A fix there would not change this design.
- A native `qwen-extension.json` in the repo: Qwen ignores it while Vibe's `plugin.json` sits at the root.
- `UserPromptExpansion` to close the history and Vim gap: Claude Code would read the same inline hook, for a rare case.
- `braid-context` in Qwen: its mods are experimental and off by default.
- Qwen in `bench/ab.cjs`: it covers `claude` and `codex` only.
- Reading `advanced.runtimeOutputDir` from Qwen's settings in retro: it reads no other harness's settings either.
