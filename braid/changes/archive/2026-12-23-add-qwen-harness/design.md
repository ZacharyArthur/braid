## Evidence (Qwen Code 0.30.9, Windows, 2026-12-21)

"Docs" means the reference shipped in 0.30.9 (`bundled/qc-helper/docs`). "Source" means its installed bundle. "Probe" means a throwaway `QWEN_HOME` with a provider on `127.0.0.1` that records each request and answers `ok`; no real model was called and `~/.qwen` was only read.

| Claim | Backed by |
|---|---|
| `qwen extensions install ZacharyArthur/braid:braid` installs braid 1.10.2 from the latest GitHub release; `update braid` then says up to date | probe |
| Without `:braid`, a picker offers `braid` and `braid-context` | probe |
| `:braid` converts the Claude plugin: writes `qwen-extension.json`, deletes the root `plugin.json`, keeps `hooks/hooks.json` | probe; source, `convertCompatibleExtension` |
| With an Agent Plugins `plugin.json` (1.0.0) at the root, Qwen loads that format and no hooks, even beside a `qwen-extension.json`; `link` does the same | docs, Agent Plugins; source, `loadExtensionManifest` |
| Started outside Git Bash on Windows, Qwen runs hooks through `cmd.exe` and escapes the quotes: braid's hook fails with `Cannot find module '…\"C:\…\braid.cjs"'` and nothing is shown | probe, debug log; source, `getShellConfiguration` |
| Exec form (`args`) uses no shell, but `${CLAUDE_PLUGIN_ROOT}` in `args` is filled in only for hooks inline in the manifest, not in a hooks file | source, `substituteHookVariables`, `recursivelyHydrateStrings`; probe of the inline form |
| A manifest that names its hooks file by path keeps a temp path after install | Qwen issue 17390, open |
| Inline exec form: the core lands in the system prompt (`<qwen:session-start-context>`), untruncated; lite carries over a resume | probe, request bodies |
| `SessionStart` sources: `startup`, `resume`, `clear`, `compact`, `branch` | docs, Hooks |
| After compaction Qwen fires `SessionStart` with `compact` and replaces the session context | source; probe of the finished branch: `/compress` in the terminal UI, set to lite, brought the core back at lite |
| `SubagentStart` fires and the subagent's request carries the core | probe |
| Hooks get no plugin data folder; `QWEN_HOME` is passed when set | probe, hook environment |
| Terminal UI: for `/braid:braid ultra`, `prompt` is the expanded skill body and `submitted_prompt` the typed text; today the level stays | probe (Qwen's own `node-pty`) |
| ACP, which Desktop's daemon speaks, and headless `-p`: `prompt` is the typed text | probe |
| `submitted_prompt` is left out after history recall and in Vim mode | docs, UserPromptSubmit; probe for history recall (Up, then Enter) |
| Hook text byte-identical to text already in the conversation is dropped: in lite → full → lite the third confirmation, and every drift line after the first, never reach the model | probe; docs, "unconditional with no opt-out" |
| Install rewrites `.claude/` to `.qwen/` in every `.md`: four lines in `retro`, `skill` and `standards` | probe, diff of the installed copy |
| The model sees `braid:braid`, `braid:domain-modeling`, `braid:grilling`, `braid:map`; `/braid:help` still runs | probe |
| Headless with text input, `--approval-mode auto` denies shell, `edit` and `write_file` calls outright | probe; docs, Approval Mode; source; found by two round 1 reviewers |
| Chat records: `type: "tool_result"`, `toolCallResult.status: "error"`, `resultDisplay.exitCode`, the command in the matching `functionCall`; subagents sit in a separate `subagents/` folder | probe |
| A shell failure's bare output is in `resultDisplay.output`; `functionResponse.response.error` wraps it (`Directory: …`, `Exit Code: …`), so its signature would not match other harnesses' | probe; round 1 ran retro's own `signature` on both |
| Exit 1 from `rg`, `grep`, `diff` and `test` is recorded as a success | source, `isShellExitError` |
| Hook text has its angle brackets escaped, so the core's `>` arrives as `&gt;`; the model reads it either way | round 1, request body |
| `~/.qwen/AGENTS.md` and the project's `AGENTS.md` both load by default; braid's own root `AGENTS.md` is not injected | round 1, marker files; source |
| An agent file's `model: fast` is each user's `fastModel`, else the session's model; a project agent named `Explore` replaces the built-in | docs, Subagents |
| Desktop bundles the same 0.30.9 runtime and uses `~/.qwen` | installed files |
| Claude Code 2.1.354 runs the inline exec form once per event, with its data folder; with `hooks/hooks.json` also present, twice | probe, isolated config, local endpoint |
| Claude Code gained exec-form hooks in 2.1.139 | its changelog |
| Claude Code has a `fork` source that today's matcher leaves out | its hooks reference; round 1 |
| ZCode reads `hooks/hooks.json` and also a `hooks` path in its manifest; its events do not include `SubagentStart` | ZCode's source, `listPluginHookSources` and its event list |
| Codex stores hook trust under a key with the hooks file's path (`braid@braid:hooks/hooks.json:session_start:0:0`) | the author's Codex config |
| Beside a root `plugin.json`, Codex 0.180.0 loads hooks only when its `extensions["com.openai"].hooks` names them; with 1.10.2 it lists none. Named: 3 hooks on 0.175.0, 0.176.1, 0.177.0, 0.177.1, 0.178.0, 0.179.0 and 0.180.0; none on 13 versions from 0.151.0 to 0.174.0; 3 on 0.144.6, which ignores the root manifest. Without a `com.openai` section the display details still come from `.codex-plugin/plugin.json`; with one, only from there | `hooks/list` of each version's app server, throwaway `CODEX_HOME`; OpenAI's plugin docs |
| Updated in place from 1.10.2, before trust is given again, Codex runs no braid hook and `codex exec` says nothing about it | 0.180.0, fake model |
| The inline hooks run with a space in `QWEN_HOME`, and with no `node` Qwen answers normally | round 1, probe |
| Updated in place from 1.10.2 to the finished branch, Claude Code and Qwen are left with no `hooks/hooks.json`; Qwen asks `[Y/n]` first, and its level switch works afterwards | probe, local marketplace and path in isolated homes |
| After a compaction whose `SessionStart` hook returns nothing, Qwen puts the previous session context back: with braid off, the core returned | round 1 of the code review; probe, `/compress` after "stop braid", before and after the fix |
| Displays of 8 KiB to 4 MiB are stored deflated in `$qwenDisplayEnvelope`; a fork's copied records carry `forkedFrom`; archived sessions move to `chats/archive/`; archiving also writes `archive/archive-meta.jsonl`; Qwen tells its session files by `/^[0-9a-fA-F-]{32,36}\.jsonl$/`; `qwen serve` writes `<id>.ledger.jsonl` beside a session; a deferred tool is recorded as `tool_call` | source; the reviewers' own runs |
| A call the user declines in the terminal UI is recorded as `cancelled`; one a permission rule blocks as `error`, `execution_denied` | probe |

Not verified, and covered by tasks 4.8 and 7.x: any real model, Desktop's own window and extension manager, what Codex's own screens show before trust is given again, ZCode's marketplace over GitHub (its CLI was tested from a local folder), and the Codex, ZCode and Claude apps.

Not verified and not covered: macOS and Linux, and Claude Code before 2.1.139, which the README calls unsupported.

## How the hooks reach Qwen

The command string has to work in Git Bash, PowerShell and Qwen's `cmd.exe`, and any quote breaks the last one. Dropping the quotes breaks paths with spaces and, in bash, backslashes. So Qwen needs exec form, and for that Claude Code's manifest must name the hooks: Qwen's own lookup of `hooks/hooks.json` does not fill in the path.

- **Inline hooks in Claude Code's manifest, the hooks file renamed** (chosen by the user; all four round 1 reviewers agree). Each harness runs one set of hooks. The cost is a one-time change to three working harnesses: Codex users trust the hooks again, and Claude Code needs 2.1.139. `check.cjs` guards both wirings, and TESTING.md re-checks each by hand.
- **Keep `hooks/hooks.json` and add guarded inline hooks**, which exit at once unless Qwen runs them. A round 1 reviewer ran it in Qwen and Claude Code. Codex and ZCode don't change, but Claude Code starts a second, idle Node process on every hook event for good, and AGENTS.md's "one hook process per harness event" no longer holds. The better choice if re-trusting in Codex is unacceptable.
- **An exec-form hooks file named in Claude Code's manifest.** It works in Qwen, but Claude Code still loads `hooks/hooks.json` too, so it needs the same rename plus one more file.
- **Agent Plugins 1.1.0 hooks in the root `plugin.json`.** Vibe accepts only the 1.0.0 schema there, and Qwen's event list for it has no `SubagentStart`.
- **A Qwen build attached to each release** (native manifest, no `plugin.json`). It touches no other harness, but adds a build script, a release step, and a copy nobody runs in development.
- **Inline hooks beside today's `hooks/hooks.json`**: Claude Code would run each hook twice (measured).
- **A second marketplace entry for Qwen**: Qwen names the extension after the entry, so every skill would become `/braid-qwen:<skill>`.
- **`"shell": "bash"` on each hook**: Qwen then runs whatever `bash` is on PATH, which on Windows can be WSL's.
- **Leave it and document Git Bash**: Desktop can't be started that way.

## Telling Qwen apart in the hook

The hook looks for `qwen-extension.json` at the plugin's root. Qwen writes it at install and the repo never holds it. Environment variables were the alternative, but a harness started from another's shell inherits them, which is how state ended up in the wrong folder before. The payload has no clear marker: its event names are Claude Code's.

## Beating the duplicate filter

The filter compares exact text, so the reply needs something that changes. The payload's `timestamp` is already there and needs no stored counter. Session and subagent text isn't filtered, so it stays as it is.
