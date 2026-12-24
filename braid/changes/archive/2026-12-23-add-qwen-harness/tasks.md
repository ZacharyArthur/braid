## 1. Confirm what the plan rests on

- [x] 1.1 In a throwaway `QWEN_HOME` with a local recording provider, in the terminal UI: a braid command recalled from history sends no `submitted_prompt`. Update design.md, and the spec if the answer differs

## 2. Hook wiring

- [x] 2.1 `.claude-plugin/plugin.json`: inline `hooks` for `SessionStart`, `UserPromptSubmit` and `SubagentStart`, exec form, `timeout: 15`; `SessionStart` matcher `startup|resume|clear|compact|branch`
- [x] 2.2 `git mv hooks/hooks.json hooks/shell.json`; `.codex-plugin/plugin.json` `hooks` and a new `.zcode-plugin/plugin.json` `hooks` point to `./hooks/shell.json`; fix the mentions in `extensions/braid.js` and `ai.mistral.vibe/hooks.toml`
- [x] 2.3 `check.cjs`: the inline hooks (event, `node`, exact `args`, timeout 1-15 s, the matcher fires on all five sources and not on `fork`); today's `hooks.json` checks moved to `shell.json`; the Codex and ZCode paths exist; `hooks/hooks.json` must not exist. Mutations: restoring `hooks/hooks.json`, dropping an event or dropping `branch` fails it
- [x] 2.4 Found while testing 7.3: Codex has loaded no hooks since 1.10.0, because beside a root `plugin.json` it takes none from its own manifest. The root manifest names the hooks and the display details under `extensions["com.openai"]`; `check.cjs` requires both, the details equal to `.codex-plugin/plugin.json`'s

## 3. The hook in Qwen

- [x] 3.1 `hooks/braid.cjs`: with `qwen-extension.json` at the plugin root, state goes to `braid/sessions/` under `QWEN_HOME` (leading `~` expanded, default `~/.qwen`) and a prompt reply ends with the payload's `timestamp`; the prompt read is `submitted_prompt`, else `prompt`; the header names Qwen
- [x] 3.2 `check.cjs`, on a plugin copy holding a `qwen-extension.json`:
  - an expanded `prompt` with `submitted_prompt: "/braid:braid lite"` switches the level
  - the same command at two timestamps gives two different replies, and so does the drift line
  - with `CLAUDE_PLUGIN_DATA`, `ZCODE_PLUGIN_DATA` and `PLUGIN_DATA` set, the state still lands under `QWEN_HOME`
  - without the file, replies carry no timestamp and state stays where it is today
  - mutations: dropping any of the three behaviors fails it
- [x] 3.3 Found in review: off, a Qwen compaction gets `BRAID OFF for this session.`, since Qwen puts the old core back when the hook returns nothing. `check.cjs`: at `compact` only, and only in Qwen

## 4. Skills

- [x] 4.1 Reword the `.claude/` paths in `skills/retro/SKILL.md`, `skills/skill/SKILL.md` and `skills/standards/delegation.md` (two). `check.cjs` runs Qwen's own pattern, `/(\$\{?HOME\}?\/|~\/)?\.claude(\/|$)/`, over the Markdown of every skill that isn't vendored and fails on a match
- [x] 4.2 `skills/retro/retro.cjs`: a `qwen` reader over `projects/*/chats/*.jsonl` (cwd from the records, time from the file's mtime, unparseable lines skipped); `run_shell_command` joins the shell tools; `qwen` joins the header. Its failures are:
  - a `tool_result` whose `toolCallResult.status` is `error`
  - a shell call with a non-zero numeric `resultDisplay.exitCode` whatever its status, since Qwen marks exit 1 from `rg`, `grep`, `diff` and `test` a success
  - never a cancelled or declined call
  - the text is `resultDisplay.output` for a shell call that has it, else `response.error`, which for shell calls is wrapped in Qwen's own lines; the command comes from the matching `functionCall`
- [x] 4.3 `check.cjs`, retro's fake home, with records shaped as Qwen writes them (the wrapper in `response.error`, the bare text in `resultDisplay.output`):
  - a failing `git` call that joins the `shell git` group
  - a success with exit code 1, counted; a cancelled call, not counted
  - a session in another folder, a file under `subagents/` (not read) and a corrupt line
  - `QWEN_HOME` and `QWEN_RUNTIME_DIR` cleared for the other cases and each tested once; the group counts updated
  - mutations: dropping `run_shell_command`, or reading `response.error` first, fails it
- [x] 4.4 `skills/retro/SKILL.md`: Qwen in the description and the global files; "all five" becomes "all six"; a router column (permissions `/permissions`; config `/settings`, `/hooks`, `/doctor`; MCP `/mcp`; skills or plugins `/skills`, `/extensions`, `/reload-plugins`; memory `/memory`); the standing line `/stats model`, `/context`, `/insight`
- [x] 4.5 `skills/standards`: Qwen in the AGENTS.md readers line; in `delegation.md` the tier line, the tiers row, the `Explore.md` file (`model: fast`, read-only tools), the review rule and how to confirm the model
- [x] 4.6 `skills/skill`: Qwen in the description, the user-only check and the invocation summary; its folders (`.qwen/skills/`, `~/.qwen/skills/`, and both `.agents/skills/` folders); a row in `evals.md` (fresh run: subagent; headless: `qwen --approval-mode auto --output-format stream-json "<q>" </dev/null`; a load shows as a `skill` call), with a line saying that headless Qwen blocks shell and file writes, so output evals use the subagent
- [x] 4.7 `skills/help/SKILL.md`: a Qwen row, and Qwen in the description
- [x] 4.9 Found in review, `retro.cjs` and its fixture: displays Qwen compresses, tools called through `tool_call`, archived sessions, a fork's copied records skipped, only files Qwen's own session name pattern matches (no ledgers, no archive index), a timeout grouped by its error; an unreadable or misshapen transcript, in any harness, drops alone, takes no place in the window and is reported; a blocked call gets a fixed error line, since auto mode's reason can quote the prompt. The same for Claude Code's auto mode, whose reasons 1.10.2 already printed, in both its wordings
- [ ] 4.8 Run the Qwen row of `evals.md` once with a real model. Checked so far with a fake provider: the command ends on its own and the `skill` call shows in the stream; whether `auto` mode approves the call, only a real model can say

## 5. Docs and records

- [x] 5.1 README: Qwen Code (CLI and Desktop) in the harness list; its install, update and uninstall section with the picker, `link` and gap notes; Claude Code 2.1.139 or later; the Updating line, with the Codex step (open `/hooks`, trust braid's hooks again); the `retro` and `skill` rows; the Mods paragraph
- [x] 5.2 AGENTS.md (six harnesses, Stack), `braid/GLOSSARY.md` (Explorer), `braid/map.md`, and CONTRIBUTING: Qwen installs the latest GitHub release, so a skipped `gh release create` leaves its users on the old version
- [x] 5.3 ADR 0002 amended (Qwen through Claude Code's manifest, inline hooks, the renamed file and why) and ADR 0014 (an explorer is offered where a selector such as `fast` names each user's own model); ADR 0015, one line (retro reads Qwen too)
- [x] 5.4 TESTING.md: a Qwen section covering 7.1 and 7.2, and "each hook the harness supports runs once" lines for Claude Code, Codex and ZCode (ZCode has no `SubagentStart`)
- [x] 5.5 Version 1.11.0 in all four manifests and a CHANGELOG entry that names the Codex step and the Claude Code minimum

## 6. Verify

- [x] 6.1 `node scripts/check.cjs && npx --yes markdownlint-cli2@0.23.3 && npx --yes @biomejs/biome@2.5.15 check --error-on-warnings`, then `claude plugin validate .` and `node bench/ab.cjs --fake`

## 7. By hand, before the release

Archived 2026-12-23 with 4.8 and 7.1 to 7.3 open, the user's call: the command lines of Claude Code, Codex, ZCode, Qwen and Vibe are tested, and the desktop apps are checked from `main` after the merge. A patch release follows if one fails.

- [ ] 7.1 Qwen CLI from PowerShell, the branch installed from a local path into a throwaway `QWEN_HOME`: core at session start, lite → full → lite, drift on two prompts, a resume at lite, `/clear`, `/branch` (starts at full, with the core), `stop braid`, a subagent, `/compress` in a long session; the model lists only braid's four model-invoked skills, and `/braid:help` runs
- [ ] 7.2 Qwen Code Desktop with the same install: the core and a level switch in its window, and whether its extension manager can install and update braid (the README says which)
- [ ] 7.3 Claude Code (terminal, and the Claude app if it runs hooks), Codex and ZCode, each **updated in place from 1.10.2**: no stale `hooks/hooks.json` is loaded, each hook the harness supports runs once, and the level switches. In Codex, note what it shows before the hooks are trusted again. Done 2026-12-23 for the Claude Code, Codex and ZCode command lines, in throwaway homes with a fake model; left: the apps
- [x] 7.4 Then `/braid:spec archive`
