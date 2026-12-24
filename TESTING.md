# Testing

`node scripts/check.cjs` covers manifests, frontmatter, the hook's behavior and the token budget; CI runs it on Windows and Ubuntu. What it can't cover is each harness actually loading the plugin. Run this checklist once per release, with ponytail disabled so it can't mask results. The install commands below pull `main`; to test a branch before it merges, start Claude Code with `claude --plugin-dir <path to your checkout>` after disabling the installed braid (`claude plugin disable braid@braid`, then `enable` when done).

First, `node scripts/upstream.cjs`: sync or consciously skip anything it flags ([UPSTREAM.md](UPSTREAM.md#syncing)).

## Claude Code

```bash
claude plugin marketplace add ZacharyArthur/braid
claude plugin install braid@braid
```

In a new session:

- [ ] Ask "what braid level are you at?" → **full**, quoting `BRAID ACTIVE`
- [ ] `/braid:braid lite`, then `/compact`, then ask again → **lite**
- [ ] `/braid:braid drift on` → the next prompt carries a `braid: lite · ...` line; `drift off` removes it
- [ ] Spawn a subagent and ask it for its braid level → **lite**
- [ ] `/braid:adhd`, then `/compact` → answers stay ADHD-shaped; "stop adhd mode" ends it
- [ ] In a project: `/braid:spec propose add-something` → `braid/changes/add-something/` with `tasks.md`; a new session shows "Active change: braid/changes/add-something (0/N tasks)"
- [ ] "stop braid", then `/compact` → no braid rules in context
- [ ] Then bare `/braid:braid` → back at **full**, with the core and its Project state re-sent
- [ ] In a repo with code and no `braid/map.md`, ask "what does this code already define?" → it quotes the injected **Codebase map**; with `BRAID_MAP=0` set before launch, no map
- [ ] In a scratch repo, `/braid:standards`: accept the Delegation round as recommended → no Delegation section, no `.claude/agents/` or `.codex/agents/` file; again with braid's policy, yes to Claude Code only → the section plus `.claude/agents/Explore.md`; after a restart, `/tasks` shows Haiku on the next Explore run
- [ ] `/braid:humanizer`, `/braid:security-audit`, `/braid:help` and `/braid:skill` appear in the `/` menu; ask "make this sound less AI" without the command → humanizer does **not** auto-load
- [ ] Updated in place from the previous release: `/hooks` lists each of braid's three hooks once, and no `hooks/hooks.json` is left in the installed copy
- [ ] In a repo you've also used Codex, ZCode, Pi, Vibe or Qwen Code in, `/braid:retro` → its header counts sessions from each harness; cancel at the diff and nothing changes; `/braid:retro insights` with no `/insights` report says to run it first

## Codex

```bash
codex plugin marketplace add ZacharyArthur/braid
codex plugin add braid@braid
```

Run `codex`, open `/hooks`, review and trust braid's hooks, start a new thread. No braid hooks in `/hooks`, and no error: check that `codex features list` has `hooks` on, then that the root `plugin.json` still names them.

- [ ] Core injected (ask for the braid level)
- [ ] `$braid lite` confirms **lite**; resume that same thread later (`codex resume`) and ask again → still **lite** (proves UserPromptSubmit fires and Codex sends a session id)
- [ ] "stop braid", then bare `$braid` → back at **full**, core re-sent
- [ ] `$spec propose add-something` works
- [ ] User-only skills don't auto-trigger
- [ ] In a scratch repo, `$standards` with braid's delegation policy, yes to Codex → `.codex/agents/explorer.toml`; on the next explorer run, `/agent` to its thread, then `/status` shows `gpt-6-luna`
- [ ] Updated in place from the previous release: `/hooks` lists each of braid's three hooks once; if the hooks changed, note what Codex shows before they are trusted again

## ZCode

Install from the plugin marketplace (GitHub source `ZacharyArthur/braid`).

- [ ] Plugin loads; note any `hooks/shell.json` error (if ZCode rejects the file it shares with Codex, it needs its own)
- [ ] Reinstalled over the previous release: the session and prompt hooks each run once (ZCode has no `SubagentStart`)
- [ ] Core injected at session start
- [ ] After `/compact`: core rules are NOT re-injected (ZCode never fires SessionStart on compact) — the level survives only as the summary's paraphrase; with `drift on` the drift line still restates it on every prompt
- [ ] Skills listed in Settings → Skills (plugin skills have no switch there)
- [ ] `/braid:spec propose add-something` → `braid/changes/add-something/`; a new session's Project state shows it
- [ ] `/braid:standards` with braid's delegation policy, giving the model picker's Flash id: accept the ZCode project explorer → `.zcode/agents/braid-explore.md`; in a new session, ask which subagents it can delegate to and note whether Settings → Subagents lists it on Flash (record both in `delegation.md`). Not available: rerun `/braid:standards delegation`, accept the fallback → `~/.zcode/agents/braid-explore.md`, listed in a new session. Decline both → the Settings step is shown and nothing is written
- [ ] With the root `plugin.json` (Vibe's and Codex's manifest) in the tree, braid installs and its hooks run as before

## Pi

```bash
pi install git:github.com/ZacharyArthur/braid
```

To test a branch, `pi install <path to your checkout>` instead, and `pi remove <path to your checkout>` when done. In a new session:

- [ ] Ask "what braid level are you at?" → **full**
- [ ] `/skill:braid lite`, quit, `pi --continue`, ask again → still **lite** (state in `~/.pi/agent/braid/sessions/`)
- [ ] `/compact`, ask again → still **lite** (the core is in the system prompt on every run)
- [ ] `/skill:adhd` → ADHD-shaped answers; "normal mode" ends it, and they stay normal after `/compact`
- [ ] While an answer is streaming, send "stop braid" → the answer adjusts; the next prompt's answer says braid is off
- [ ] Then `/skill:braid` → back at **full**
- [ ] `/skill:help` lists every skill; ask "make this sound less AI" without the command → humanizer does **not** auto-load
- [ ] After a Pi session with a failed command in a repo, `/skill:retro` in that repo → its header counts `pi` sessions; the standing line names `/session`

## Vibe

Run the README's clone once in Windows PowerShell and once in a POSIX shell (Git Bash, macOS or Linux), each with `VIBE_HOME` set to a fresh folder and the clone's target changed to match: `"$env:VIBE_HOME/plugins/braid"` in PowerShell, `"$VIBE_HOME/plugins/braid"` in a POSIX shell (as written, it would install into your real `~/.vibe`). Then start a new session. To test a branch, clone your checkout's path instead.

- [ ] `/plugins` lists braid; the system prompt's plugin line carries no braid description
- [ ] Ask "what braid level are you at?" → **full**
- [ ] As a later message, `/braid:braid lite`; quit, `vibe --continue`, ask again → still **lite** (state under `logs/session/plugins/data/<session id>/braid/sessions/`)
- [ ] "stop braid", then bare `/braid:braid` → back at **full**
- [ ] `/braid:help` lists every skill; ask "make this sound less AI" without the command → humanizer does **not** auto-load, and `/braid:humanizer` still runs
- [ ] `/braid:braid drift on`, then `/compact`, then a prompt → the drift line still arrives (the core itself is not re-injected)
- [ ] The README's `pull`, with the same target, and a new commit, then a new session → the new hook runs; the old session keeps the old one
- [ ] After a Vibe session with a failed command in a repo, `/braid:retro` there → its header counts `vibe` sessions; the standing line names `/status`

## Qwen Code

On Windows, from PowerShell rather than Git Bash: Qwen runs hooks differently there. Set `QWEN_HOME` to a fresh folder, set a model up in it, then `qwen extensions install <path to your checkout>:braid`. A hook that fails shows nothing; set `QWEN_DEBUG_LOG_FILE=1` and read `debug/` in that folder (in `QWEN_RUNTIME_DIR` if that is set).

- [ ] Ask "what braid level are you at?" → **full**
- [ ] `/braid:braid lite`, `/braid:braid full`, `/braid:braid lite` → each confirmed in turn; quit, `qwen --continue`, ask again → still **lite** (state in `braid/sessions/` in that folder)
- [ ] `/braid:braid drift on` → each of the next two prompts carries a `braid: lite · ...` line
- [ ] Ask a subagent for its braid level → **lite**
- [ ] `/compress` in a long session, ask again → still **lite**; "stop braid", `/compress` again → no braid rules in context
- [ ] `/clear`, and `/branch` → the new session has the core, at **full**
- [ ] "stop braid", then bare `/braid:braid` → back at **full**
- [ ] `/braid:help` lists every skill; ask the model which braid skills it can load → only `braid`, `grilling`, `domain-modeling` and `map`
- [ ] After a session with a failed command in a repo, `/braid:retro` there → its header counts `qwen` sessions; the standing line names `/stats model`
- [ ] Desktop, with braid in the real `~/.qwen`: the core and a level switch in its window; note whether its extension manager can install and update braid

## A/B against ponytail

`bench/ab.cjs` runs every task in `bench/tasks/` three ways: braid, ponytail (at the commit braid is pinned to in UPSTREAM.md), and no plugin. Each run gets a fresh git repo outside your home folder and only that arm's rules. Nothing you have installed changes.

- **Claude Code** (`--agent claude`, default): `claude -p` with `--setting-sources project,local` (skips your installed plugins) and `--plugin-dir` for the arm's plugin, so its hooks and skills load for real.
- **Codex** (`--agent codex`): `codex exec --ignore-user-config --ephemeral` in a workspace-write sandbox; the arm's always-on text goes in as `developer_instructions` (braid's own hook output for that run dir, or ponytail's own instruction builder). Model defaults to the one in your `~/.codex/config.toml`.

```bash
node bench/ab.cjs --fake
```

`--fake` costs nothing: it applies each task's reference solution instead of calling an agent, to prove the harness and the checks work. Then the real thing:

```bash
node bench/ab.cjs --agent claude --model sonnet --runs 3
```

```bash
node bench/ab.cjs --agent codex --runs 3
```

`--tasks dry-reuse,dry-third`, `--arms braid,ponytail` and `--label <name>` narrow and name a run; `--model haiku --runs 1` is a cheap smoke test. Each invocation works in its own `braid-bench/run-<pid>-<time>/` folder and deletes only that, and writes a results folder of its own, so runs can go in parallel; `BRAID_BENCH_DIR` moves the parent folder.

Per run it records code lines added/removed and test lines (counted apart: a test the core rules asked for isn't bloat), whether the task's check passes, the DRY probe, tokens, cost (Claude only; Codex bills your plan), time, and turns or tool steps; the report shows medians. Results land in `bench/results/<date>-<agent>-<model>[-label]/` (`-2`, `-3`, ... if that exists; nothing is overwritten) (`report.md`, `runs.jsonl`, one `.diff` per run), with home paths, user name and host name redacted. Python checks use Python 3 from PATH or `uv python find`, else they show `skipped`. Runs happen in `C:\braid-bench` on Windows (`$TMPDIR/braid-bench` elsewhere) so a home-level `CLAUDE.md` can't leak in; when done, the script deletes the work dir and the session stubs Claude leaves in `~/.claude/projects`.

Tasks: five from ponytail's benchmark (prompts verbatim from its `benchmarks/promptfooconfig.yaml` at the pinned commit, MIT, plus one line naming the file to write), three from its agentic benchmark (`benchmarks/agentic/tasks.py`) with hidden checks: `safe-path` (no path traversal), `scope-rename` (the rename reaches fixtures and tests) and `scope-recipients` (one message to every subscriber, none seeing another's address), and braid's DRY tasks: `dry-third` (a third exact copy should become one shared function), `dry-reuse` (an existing helper should be reused, with the slug algorithm spelled out in the prompt), `dry-reuse-open` (same, prompt just says "slug") and `dry-reuse-mapped` (spelled out, repo has `braid/map.md`). No arm passes `scope-recipients` yet: on 2026-10-11 every run, plugin or not, put all subscribers in To (ponytail's own run on 2026-10-07 passed 2/5 for every arm), so 0/3 there is the expected result, not a broken task.
