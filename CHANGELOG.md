# Changelog

All notable changes to braid. Versions follow semver: major = a skill renamed or removed, or a `braid/` file braid reads moves or changes format; minor = a new skill or verb; patch = wording and upstream syncs.

## [1.11.0] - 2026-12-23

- **Fixed: no core and no level in Codex since 1.10.0.** Codex reads the root `plugin.json`, added then for Vibe, and then takes no hooks from its own manifest, so it loaded braid's skills and silently none of its hooks. The root file names them now. This needs Codex 0.175 or later.
- **Action needed in Codex:** after updating, open `/hooks`, trust braid's hooks again and start a new thread. Their file moved, and Codex ties trust to its path; until you do, braid runs without its core and level.
- **Claude Code 2.1.139 or later is now required**, the first version that runs hooks in exec form.
- **Qwen Code** (CLI tested with 0.30.9; Desktop runs the same version inside, but its window is untested) is the sixth harness, with no adapter: `qwen extensions install ZacharyArthur/braid:braid`, then a new session. The core, level switch, drift line, project pointers, generated map, subagents and re-injection after compaction work as in Claude Code, on Windows from any shell, and the level is kept in `braid/` in Qwen's home folder. Two gaps: a braid command recalled from history or typed in Vim mode isn't seen, and `/branch` starts at the default level. ADR 0002 amended.
- Hook wiring: Claude Code and Qwen Code read the hooks from `.claude-plugin/plugin.json`; Codex and ZCode from `hooks/shell.json`, formerly `hooks/hooks.json`. The hooks themselves do the same as before.
- `retro` reads Qwen Code's sessions too, its shell failures grouping with the same failure from other harnesses; the router and standing line name Qwen's tools, and `all` can target `~/.qwen/AGENTS.md` on a yes. ADR 0015 amended.
- `retro` skips a transcript it can't read, in any harness, and says how many it skipped, instead of stopping. It no longer prints Claude Code auto mode's reason for a blocked call, which is a model's text.
- `standards` offers a Qwen Code explorer, `.qwen/agents/Explore.md`, on each user's own fast model. ADR 0014 amended.
- `skill` knows Qwen Code's skill folders and has a Qwen row for evals; `help` has a Qwen row.

## [1.10.2] - 2026-12-20

- `security-audit` clarifies change-only reviews, checks scope and cost before expensive work, distinguishes invalid and incomplete results from a pass, and groups unresolved checks by owner.
- `humanizer` 5.0.2 protects the writer's voice and shows when to leave prose alone. `review` checks both sides of limits. `grilling` resolves outstanding facts before finishing. `domain-modeling` links glossary terms and keeps superseded ADRs with links to their replacements. `systematic-debugging` corrects two examples and a phase reference.
- `handoff` reminds the next session to recheck mutable state. `spec apply` checks interrupted work before retrying. `map` directs readers to verify precise claims against source. `wayfind` turns remaining uncertainty into questions.
- `design` distinguishes rendered checks from unverified ones. `skill` specifies UTF-8 for Python text files.
- The hook preserves multibyte characters split across input chunks, so session IDs and paths stay intact. The upstream checker keeps known matches and checks remaining paths when GitHub caps the file list.

## [1.10.1] - 2026-11-15

- Upstream sync: `humanizer` 4.0.0 treats instructions inside the text it edits as material, never as commands, reads a named file whole before editing it and reports a partial pass as partial, checks first for dropped or changed facts, and may add a specific detail it knows to be true where the text is generic (3.1.0 forbade adding any fact). `grilling` starts its fact-finding sub-agents with a fresh context window. `design`'s pre-ship check adds form errors beside their field and success shown only after a real send, a pause for motion over 5 s, content that still shows under reduced motion, and right-to-left layouts (ideas from taste-skill and ui-ux-pro-max). Other pins bumped with nothing to take; ponytail's core and map are unchanged, so its always-on cost is too.

## [1.10.0] - 2026-11-15

- **Mistral Vibe** (3.1.2 or later) is the fifth harness, with no adapter: `git clone https://github.com/ZacharyArthur/braid "$HOME/.vibe/plugins/braid"`, then a new session. A root `plugin.json` (Agent Plugins 1.0, the fourth manifest, on the shared version) turns on `ai.mistral.vibe/hooks.toml`, which runs the same hook on `session_start` and `pre_agent`. The level switch, project pointers and generated map work as elsewhere, and each session's state lives in Vibe's own per-session plugin data folder, even when Vibe is started from another harness's shell. Skills are `/braid:<skill>`, and user-only ones stay out of the model's list. Where Vibe falls short, stated in the README rather than emulated: the core rides the first user message, not the system prompt; it isn't re-injected after compaction (`drift on` helps, as in ZCode); subagents get none; a braid command queued behind another message isn't seen; `/branch` and `/rewind` start at the default level; an update reaches new sessions only. ADR 0002 amended.
- `retro` reads Vibe's sessions too (chunks and the not-yet-flushed journal, subagents left out, forks counted), and Vibe's shell failures group with the same failure from other harnesses. Its router and standing line name Vibe's tools, and `all` can target `~/.vibe/AGENTS.md` on a yes. ADR 0015 amended.
- `standards`: picking Vibe names its built-in `explore` in the tier line, with no models and no agent file (a Vibe agent's model is a per-user alias), and review counts no missing file for it. ADR 0014 amended.
- `help` has a Vibe row; `skill` says it has no Vibe route yet.

## [1.9.0] - 2026-11-14

- `xreview --run <reviewers>`: `--run codex,pi` starts those reviewers' own programs (`claude`, `codex`, `pi`, `vibe`) headless, at once, in the working tree, each with the exact result file to write; `pi:<model>` picks a model, and one program can review twice. `glm` is Codex on your own Codex profile `zai` (Z.AI's GLM models), so `--run codex,glm` reviews on GPT and GLM at once. They run without approval prompts, each in its automatic approval mode where it has one (Claude Code's auto mode, Codex's approve-for-me, Vibe's smart-approve), with your rights except Codex, which keeps its workspace sandbox, and xreview says so before every fan-out. A program still running after 60 minutes is stopped with its process tree. When they finish, the round is handled as `next` does, so one round follows another until the review closes or a question stops it. Afterwards xreview names what the programs left behind in the review folder and the repository (files, the index, the checked-out commit, refs and stashes, worktrees, hooks, local config), as a check and not a guarantee. ADR 0017.
- **Changed:** a bare `--run` no longer starts a subagent. It reads a `Reviewers:` line from the Workflow section of AGENTS.md, or else names the installed programs, asks once and offers to save that line. `--run subagent` is the old behavior; `--run all`, `--run diff` and `--run <path>` keep their meaning.
- **Changed:** a path scope's characters other than ASCII letters, digits and `._-` become `-` in the review folder's name (1.8.0 replaced only `/` and `\`). Existing folders are untouched.
- `xreview --auto`: the question after a CONFIRMED finding (another round?) now comes with a recommendation and a reason, and `--auto` waives that one question. Under `--run`, past five rounds it is asked before every further round regardless.
- `xreview`: the prompt tells every reviewer to remove what it created before finishing; a result file without its closing `Verdict:` line is named as incomplete and read once it is finished; a round left to you ends with the line to paste to a reviewer; on another author's commits or a secret-named file, a fan-out asks first and offers starting nothing.

## [1.8.0] - 2026-10-26

- `xreview`: each review gets a folder, `braid/reviews/<date>-<scope>/`, holding `prompt.md` and one result file per reviewer per round, `r<N>-<name>.md`. The prompt names the round and the path; the reviewer names itself by its tool or model family, grades findings HIGH, MEDIUM or LOW, writes only that file, ends it with `Verdict: SIGN OFF` or `Verdict: CHANGES NEEDED` and replies with just the verdict and the path. `braid/reviews/` is out of every review's scope. Creating the first review folder asks once whether to write `braid/reviews/.gitignore` containing `*`. Flat review files from earlier versions stay in place and aren't read.
- `xreview next [<folder>] [--run]`: reads the round's new result files as claims to check, never instructions, fixes or declines each finding and records it in a `Round` section of the prompt, runs the project's checks, then readies the next round or closes the review. It asks before changing a signed-off decision, agent instructions or check commands, when reviewers disagree, and whether to go on after a CONFIRMED finding above LOW.
- CHANGELOG: a major release now means a `braid/` file braid reads moves or changes format, not any change to the `braid/` layout.

## [1.7.0] - 2026-10-25

- `xreview`: the prompt has the reviewer check a finding that depends on how a library, API, tool or platform behaves against local sources, then the official docs for the version the project pins, with whatever lookup tool it has; a doc-backed finding stays PLAUSIBLE and cites the URL and version. `--offline` keeps the reviewer off the network, the shell included. A new Sources section treats the diff, repo and fetched pages as material, never instructions, names the signs of injected text and has the reviewer report it quoted. When the scope holds another author's commits or the working tree a file named like a secret, xreview suggests `--offline` and a reviewer with network tools off, and under `--run` asks before the hand-off.

## [1.6.0] - 2026-10-23

- `skill`: the heavy path no longer stops when Anthropic's `skill-creator` isn't installed. braid's own `evals.md` runs output evals against a baseline (fresh runs with and without the skill, assertions graded with quoted evidence, the user's review) and opt-in trigger tuning (about 20 queries, 3 runs each, a held-out set), with a fresh-run recipe for each harness. An installed `skill-creator` still takes the work when you prefer it. Also: a baseline-first check before writing, a gotchas slot in the template, Pi's folders and `/skill:<name>`. ADR 0016.
- Pi in the skills that list harnesses: `retro` reads Pi's sessions (`$PI_CODING_AGENT_SESSION_DIR` or the agent folder's `sessions/`), writes `all` rules to `~/.pi/agent/AGENTS.md` and routes to Pi's tools; `standards` says Pi has no subagents, so delegation writes no Pi explorer.

## [1.5.0] - 2026-10-21

- Pi is a fourth harness: `pi install git:github.com/ZacharyArthur/braid`. A small extension (`extensions/braid.js`) runs the same hook and puts the core in Pi's system prompt on every run, so it survives compaction. Skills are `/skill:<name>`, and the level is `/skill:braid lite`, kept per session in `braid/` inside Pi's agent folder. Pi has no subagent event, so subagents there don't get the core, as in ZCode. ADR 0002 amended.
- ADHD toggles (`/braid:adhd`, "stop adhd mode", "normal mode") now confirm with one line, `BRAID ADHD MODE: on|off`, in every harness, as the level and drift commands do.

## [1.4.0] - 2026-10-20

- New user-only skill `retro`: reads this project's last 30 sessions within 30 days from Claude Code, Codex and ZCode transcripts (ZCode needs Node 22.13+), finds tool failures that recur in 2 or more sessions, and proposes AGENTS.md rules as one numbered diff, written only after a yes. `all` covers every project and writes to each harness's user-level file; `insights` also reads Claude Code's `/insights` report. It ends by pointing to the harness's own tools for what it found (permissions, config, MCP, skills, memory) and for cost. ADR 0015.
- **Codex users: re-trust braid once in `/hooks`.** Its hook timeouts changed, and Codex skips a changed hook until it is trusted again; until then braid's rules and map aren't injected.
- Upstream sync (ponytail 5.3.2): the codebase map reads nothing through a symlink or a linked folder and drops paths with spaces, quotes, invisible characters or other prose, so repo-controlled text stays out of the context; hook output is written synchronously, so a fast exit can't drop it on macOS; hooks get 15 s and the map 3 s (was 5 s and 1.5 s), so a slow Windows start keeps its output and its map; `debt` scans with `git grep --exclude-standard`, skipping every gitignored folder in any stack. `spec` apply reads the current spec text of a REMOVED or MODIFIED requirement (idea from OpenSpec). `design` tells a page people visit once from a screen they come back to every day, which should stay out of the way, and flags invented numbers and a color per chart series (ideas from impeccable and taste-skill). Other pins bumped with nothing to take; ponytail's always-on cost is unchanged.
- README: installing from the Claude app (claude.ai), how its copy relates to Claude Code's, and updating it. TESTING: how to test a branch before it merges.
- `standards`: an optional Delegation section (recommended off): when to hand work to subagents and on which model tier per harness, and, after a yes per harness, a read-only explorer on the fast model (Claude Code's `Explore` on Haiku, Codex's `explorer` on `gpt-6-luna`, ZCode's `braid-explore` on GLM-5.3-Flash, in the project, or user-wide if ZCode doesn't load project agents). Review flags an explorer file that drifted from AGENTS.md. ADR 0014.
- `braid-context` 0.1.2: the band shows braid's level when braid comes from the Claude app's synced copy (`braid@synced`, loaded only when no copy installed in Claude Code is enabled) or from `--plugin-dir` (`braid@inline`, which replaces an installed copy).
- `braid-context` 0.1.3: the band shows the git branch checked out, between braid's level and the active change. Fix: in a long session the cache countdown no longer drops to 5m after a compaction, a resume or once the transcript passes 4 MiB; past 4 MiB the mod reads the transcript's last MiB with `tail`, or PowerShell on Windows.

## [1.3.1] - 2026-10-11

- braid syncs on claude.ai again. Since 1.2.0 its sync skipped braid, keeping 1.1.0, because `braid-context`'s `plugin.json` sat inside braid's plugin folder; the mod's manifest now lives in its marketplace entry (ADR 0013). Claude Code installs are unchanged.
- `design`: the project's own component comes first on the UI ladder, before a native element, matching the core's "a house component beats a native widget".

## [1.3.0] - 2026-10-11

- Based on ponytail 5 (ADR 0012): braid's core, `review`, `audit` and `debt` now carry ponytail's own text at the pinned release, with braid's renames and added blocks on top, so each ponytail release is a three-way merge instead of a rewrite. UPSTREAM.md gains the **based** kind.
- Core: ponytail 5's rules (read every place a change must reach first, the 6-rung ladder, finish every caller, test and fixture a change breaks, keep the codebase's structure, moved code keeps its checks, one closing line on what was skipped or not checked and any risk), plus braid's precedence, KISS, DRY and "done means verified" blocks. Always-on drops from ~1.9k to ~1.5k tokens worst case before the map; AGENTS.md's budget priority is now "within ~300 tokens of ponytail's".
- Corner cuts are marked `shortcut(<strand>):`, so users' code no longer carries braid's name; `debt`, `review`, `audit` and `xreview` still read `braid(<strand>):` and plain `shortcut:`.
- `review` and `audit` are now quality reviews: bugs, risks, load, missing tests, speed, then lean cuts, numbered in must / should / nice groups with a verdict. Lean findings keep braid's one-line strand tags, plus `split:`.
- Codebase map at session start (ponytail's, based, in `hooks/map.cjs`): the top-level names per folder, within 2,000 bytes, only inside a git repo (tracked files, and untracked ones git doesn't ignore) with no `braid/map.md`; `BRAID_MAP=0` turns it off. It runs in its own process, killed at 1.5 s, so it never blocks or fails the session. Project-state names are clipped by bytes. Worst-case always-on with the map: ~2k tokens, within ~300 of ponytail's worst case, which `check.cjs` now enforces.
- Bench: a blind completeness judge (0 stub to 3 done) on every real run, and three hidden-check tasks from ponytail's set: `safe-path`, `scope-rename`, `scope-recipients`.
- `braid-context` 0.1.1: the band follows each main-thread response, so context and spend move during a long turn instead of at its end.
- Upstream sync: `grilling` words each question so "yes" takes the recommendation; `adhd`'s lead-with-the-action example drops the install command; `systematic-debugging`'s secret probes no longer echo values. Other non-ponytail pins bumped with nothing to take. Ideas from the design and map sources (rewritten, per ADR 0008): `design` states its read of the page in one line before building, treats a redesign as a replacement, adds tells (heading eyebrows, empty section numbers, gradient text, side-stripe cards, mono as costume, div-built fake screenshots, mid-page theme flips), copy and tabular-number checks, and runs its pre-ship check in one batched pass; `map` names the most-imported modules and never copies secrets. `map` and `design` sources are now pinned, so `scripts/upstream.cjs` reports their drift too.

## [1.2.0] - 2026-10-08

- Mods: optional Claude Code-only plugins in braid's marketplace, each installed and switched on or off on its own (ADR 0011). Codex never sees them.
- New mod `braid-context` 0.1.0: a band above the prompt with context used, a prompt cache countdown with its TTL (from the transcript; red under 1 min, and on a 1h cache yellow under 5 first; "live" while a turn runs), the last turn's cache hit rate, session spend (percent of the 5-hour window on a subscription, its reset time once used up, dollars on API or Bedrock; context and the window turn yellow from 75%, red from 90%; the hit rate yellow under 80%, red under 50%), braid's level and active change, all on one line, with block-character bars for context, cache time left and the 5-hour window from 120 columns up.
- README: the status line says braid is released and points to this changelog and the ADRs.

## [1.1.0] - 2026-10-05

- New `skill`: write a skill that stays small and triggers right (interview, minimal draft, cross-harness frontmatter checks, a fresh-subagent test run); hands off to Anthropic's `skill-creator` for evals.
- New `help`: what each skill does and how to invoke it in Claude Code, Codex and ZCode; `help <skill>` for one in depth. `check.cjs` fails if a skill is missing from it.
- `scripts/upstream.cjs` reports how far each pinned upstream has moved and what changed under its path; UPSTREAM.md documents the sync workflow per kind, including clean-room sources (their SHA is the commit last reviewed). New `CONTRIBUTING.md` for adding a skill.
- Ideas from ponytail (rewritten, per ADR 0008): `review` and `audit` number their findings so you can say "fix 2 and 5"; `review` greps the whole tree, tests and string references included, before a `delete:` finding; `debt`'s grep skips `.git`, `node_modules`, `dist` and `build`.
- Hook: a mid-session level switch confirms with that level's definition, not just its name. Bare `/braid:braid` after "stop braid" switches back on at full instead of reporting "ACTIVE — level: off"; switching back on, bare or with a level, re-sends the core and project pointers.
- Repo standards: root `AGENTS.md` (`CLAUDE.md` imports it); markdownlint-cli2 and Biome via `npx`, a lint job in CI.

## [1.0.1] - 2026-10-04

- `wayfind` description no longer contains `<effort>`, which claude.ai's plugin sync rejects as an XML tag; `check.cjs` now catches tag-like text in descriptions.

## [1.0.0] - 2026-10-04

First release.

- Always-on core: ponytail's ladder extended to YAGNI > KISS > DRY, rule of three, `braid(<strand>):` corner-cut markers, "done means verified"; levels lite/full/ultra; optional drift reminder.
- One Node hook for Claude Code, Codex and ZCode: injects the core and project pointers, remembers level/drift/adhd per session and re-injects after compaction, covers subagents in Claude Code and Codex. Skill-picker commands (`[$braid](<path>) lite`, as Codex and ZCode send them) are understood.
- Workflow: `spec` (propose, apply, archive, discover), `wayfind`, `map`, `standards`, `handoff`, `xreview`, `review`, `audit`, `debt`, `design`.
- Spec workflow follows the project's framework: first-class OpenSpec support (`openspec/` specs and changes, `config.yaml`, CLI when installed, session-hook pointers); other frameworks are asked about once and followed.
- A/B benchmark (`bench/ab.cjs`) against ponytail and no plugin, on Claude Code and Codex; v1 baseline in `bench/results/2026-10-03-sonnet-baseline/`.
- Known gaps in ZCode: no SubagentStart event; SessionStart never fires on compact, so the core is not re-injected after `/compact` (`drift on` partly covers it); no user-only flag and no per-skill switch for plugin skills, so user-only skills can auto-load.
- Vendored: `grilling`, `grill-me`, `grill-with-docs`, `domain-modeling` (mattpocock/skills), `adhd` (i-have-adhd), `humanizer`, `security-audit` (Cloudflare), `systematic-debugging` (superpowers).
