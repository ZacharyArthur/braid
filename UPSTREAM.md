# Upstream

Single source of truth for where vendored, based and derived skills came from. SHAs live only here.

- **vendored**: verbatim except surgical edits. Sync by merging upstream diffs.
- **based**: upstream's text as the base, braid's edits as renames and whole added blocks ([ADR 0012](braid/adr/0012-ponytail-is-the-base-text.md)). Sync by three-way merge.
- **derived**: substantially rewritten. Watch upstream for ideas, don't merge.
- **clean-room**: no upstream code; listed for credit. Where a row has a SHA, it is the commit last reviewed for ideas, not a copy source.

## Syncing

Before each release, or whenever you want to know what's new upstream:

```bash
node scripts/upstream.cjs
```

For every row with a SHA it prints how far upstream has moved and the files changed under that row's path: `●` something to read, `○` upstream moved but not here, `✓` up to date. Read-only; needs `gh`, signed in. `node scripts/upstream.cjs grilling wayfind` checks just those rows. To read a row's diff:

```bash
gh api repos/<owner>/<repo>/compare/<sha>...HEAD --jq '.files[] | select(.filename | startswith("<path>")) | .patch'
```

At GitHub's 300-file limit, the script keeps reported matches and checks the remaining paths by blob or tree ID. A mode-only change to an individual file outside that list can escape detection. For `compare capped at <tip>`, run `git diff <sha> <tip> -- <path>` in an upstream clone containing both revisions to see the full diff.

Then, by kind:

- **vendored**: copy the row's Path files (minus its exclusions) over the skill folder verbatim and commit that alone (`<skill>: sync upstream <short-sha>`). Re-apply braid's surgical edits in a second commit, so the next diff stays mergeable ([ADR 0003](braid/adr/0003-vendor-verbatim-with-pins.md)). Keep its `LICENSE` current.
- **based**: fetch the row's files at the old pin and at the new commit, and merge each into braid's copy (`skills/ponytail/SKILL.md` → `skills/braid/core.md`, `hooks/ponytail-map.js` → `hooks/map.cjs`, `skills/ponytail-<skill>/SKILL.md` → `skills/<skill>/SKILL.md`; the rest of ponytail's `hooks/` is read for ideas only): `git merge-file <braid-file> <old> <new>`. Upstream's changes land where braid didn't edit; a conflict marks a line braid renamed or wrapped, resolved by hand. Commit as `<skill>: sync upstream <short-sha>`. After a core sync, re-measure ponytail's worst-case always-on cost and update `PONYTAIL_ALWAYS_ON` in `scripts/check.cjs` (how it's measured is in the comment there); the check keeps braid within ~300 tokens of it.
- **derived**: read the diff for ideas worth having and write them fresh, in braid's words and at braid's size ([ADR 0008](braid/adr/0008-clean-room-over-porting-products.md)). Never a merge.
- **clean-room**: as derived, but never paste upstream text, not even a sentence. A skill with several sources gets one row per source.

Every kind: bump the SHA to the commit you reviewed, even when you took nothing, so the next run starts from there. Run `node scripts/check.cjs`, and add a patch entry to `CHANGELOG.md` when a skill changed.

## Sources

| Skill | Kind | Repo | Path | SHA | License |
|---|---|---|---|---|---|
| `braid` | based | DietrichGebert/ponytail | skills/ponytail/SKILL.md, hooks/ | c01848810e995f356b91dfcf5d1d24fa8c5dda67 | MIT |
| `grilling` | vendored | mattpocock/skills | skills/productivity/grilling | 6634aff3416b6cd9cc6ac825ab68349096ff35eb | MIT |
| `grill-me` | vendored | mattpocock/skills | skills/productivity/grill-me | 6634aff3416b6cd9cc6ac825ab68349096ff35eb | MIT |
| `grill-with-docs` | vendored | mattpocock/skills | skills/engineering/grill-with-docs | 6634aff3416b6cd9cc6ac825ab68349096ff35eb | MIT |
| `domain-modeling` | vendored | mattpocock/skills | skills/engineering/domain-modeling | 6634aff3416b6cd9cc6ac825ab68349096ff35eb | MIT |
| `adhd` | vendored | ayghri/i-have-adhd | skills/i-have-adhd | 658a9d0ff51e087300d864d8fa3569426337f997 | MIT |
| `humanizer` | vendored | blader/humanizer | SKILL.md, agents/openai.yaml | 772ddef05eaca885ea74a24eb3ff56c96a200a3b | MIT |
| `security-audit` | vendored | cloudflare/security-audit-skill | skills/security-audit | c1c8a8c1471069fb0e188eeaff69b8e8db6564a8 | MIT |
| `systematic-debugging` | vendored | obra/superpowers | skills/systematic-debugging | 522986dabe61efd8bee711a6ffe30df679cf6195 | MIT |
| `review` | based | DietrichGebert/ponytail | skills/ponytail-review | c01848810e995f356b91dfcf5d1d24fa8c5dda67 | MIT |
| `audit` | based | DietrichGebert/ponytail | skills/ponytail-audit | c01848810e995f356b91dfcf5d1d24fa8c5dda67 | MIT |
| `debt` | based | DietrichGebert/ponytail | skills/ponytail-debt | c01848810e995f356b91dfcf5d1d24fa8c5dda67 | MIT |
| `map` | clean-room | Graphify-Labs/graphify | graphify/skill.md, docs/how-it-works.md | 2229fd5871a460d383406b889fe3ba1f7108a418 | Apache-2.0 (ideas only) |
| `spec` | derived | Fission-AI/openspec | docs/concepts.md, src/core/templates/workflows | b63cc4fb9a9c57b3685d2189113107eefca8ffcb | MIT |
| `wayfind` | clean-room | mattpocock/skills | skills/engineering/wayfinder | 6634aff3416b6cd9cc6ac825ab68349096ff35eb | MIT (idea only) |
| `handoff` | clean-room | mattpocock/skills | skills/productivity/handoff | 6634aff3416b6cd9cc6ac825ab68349096ff35eb | MIT (idea only) |
| `xreview` | clean-room | - | - | - | - |
| `design` | clean-room | pbakaus/impeccable | plugin/skills/impeccable/SKILL.md, plugin/skills/impeccable/reference/craft-floor.md | ba1ff6f68a9f5ac8b0ef3275214765a0ec41a83f | Apache-2.0 (ideas only) |
| `design` | clean-room | Leonxlnx/taste-skill | skills/taste-skill | bada7b70eb0c0f0d59ebfeac5c3022d54646b0eb | MIT (ideas only) |
| `design` | clean-room | nextlevelbuilder/ui-ux-pro-max-skill | .claude/skills/ui-ux-pro-max/SKILL.md | 379cf5c88b5e7978040eb244b8e1ad684e4e63f6 | MIT (ideas only) |
| `standards` | clean-room | - | - | - | - |
| `skill` | clean-room | anthropics/skills | skills/skill-creator | c82f95bc9d46711013adb11f692bcd915f559ce0 | Apache-2.0 (ideas only) |
| `skill` | clean-room | openai/codex | codex-rs/skills/src/assets/samples/skill-creator | f3db17136230eb1613c06906ee78aa6c13619c9f | Apache-2.0 (ideas only) |
| `skill` | clean-room | agentskills/agentskills | docs/skill-creation | 83021e2be457a9b6679148719c1f6074f0ad975e | Apache-2.0 (ideas only) |
| `help` | clean-room | - | - | - | - |
| `retro` | clean-room | - | - | - | - |
