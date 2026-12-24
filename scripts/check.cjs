#!/usr/bin/env node
// braid repo check: manifests, hook wiring, skill frontmatter, hook behavior, always-on budget, provenance and licenses.
// Run: node scripts/check.cjs
'use strict';
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const errors = [];
const fail = (msg) => errors.push(msg);
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
const exists = (p) => fs.existsSync(path.join(root, p));
// Every file under a folder. By hand: readdirSync's `recursive` needs Node 18.17, and older ones ignore it.
const tree = (d) =>
  fs
    .readdirSync(d, { withFileTypes: true })
    .flatMap((e) => (e.isDirectory() ? tree(path.join(d, e.name)) : [path.join(d, e.name)]));

// Manifests: valid JSON, named braid, one shared version.
const manifests = [
  '.claude-plugin/plugin.json',
  '.codex-plugin/plugin.json',
  '.zcode-plugin/plugin.json',
  'plugin.json',
];
const versions = new Set();
for (const m of manifests) {
  try {
    const j = JSON.parse(read(m));
    if (j.name !== 'braid') fail(`${m}: name must be "braid"`);
    versions.add(j.version);
  } catch (e) {
    fail(`${m}: ${e.message}`);
  }
}
for (const m of ['.claude-plugin/marketplace.json', '.agents/plugins/marketplace.json']) {
  try {
    JSON.parse(read(m));
  } catch (e) {
    fail(`${m}: ${e.message}`);
  }
}
if (versions.size > 1) fail(`manifest versions differ: ${[...versions].join(', ')}`);
const version = [...versions][0];
if (!/^\d+\.\d+\.\d+$/.test(version || '')) fail(`manifest version "${version}" is not x.y.z`);
else if (!read('CHANGELOG.md').includes(`## [${version}]`))
  fail(`CHANGELOG.md: no "## [${version}]" entry for the manifest version`);

// Vibe's manifest (Agent Plugins 1.0): Vibe drops a plugin with any other $schema, loads its hooks only with the
// extension, and would put a description in every system prompt, past the always-on budget.
try {
  const v = JSON.parse(read('plugin.json'));
  if (v.$schema !== 'https://agent-plugins.org/schemas/1.0.0/plugin.schema.json')
    fail('plugin.json: $schema must be https://agent-plugins.org/schemas/1.0.0/plugin.schema.json');
  if (v.extensions?.['ai.mistral.vibe']?.schemaVersion !== 1)
    fail('plugin.json: extensions["ai.mistral.vibe"].schemaVersion must be 1, or Vibe runs no hooks');
  if ('description' in v) fail('plugin.json: no description (Vibe would inject it into every session)');
  // Codex takes no hooks from .codex-plugin/plugin.json beside this manifest, and with this section no display details
  // either. It drops the whole plugin on a displayName that isn't text.
  const codex = v.extensions?.['com.openai'];
  if (codex?.hooks !== './hooks/shell.json')
    fail('plugin.json: extensions["com.openai"].hooks must be "./hooks/shell.json", or Codex runs no hooks');
  const shown = codex?.interface;
  const same = require('node:util').isDeepStrictEqual(shown, JSON.parse(read('.codex-plugin/plugin.json')).interface);
  if (typeof shown?.displayName !== 'string' || !same)
    fail(
      'plugin.json: extensions["com.openai"].interface must have a displayName and equal .codex-plugin/plugin.json\'s',
    );
} catch {} // unreadable: reported with the manifests above

// ZCode, and a Codex too old to read the root manifest, find braid's hooks only through this path (skills/ is ZCode's
// default, and named for Codex).
for (const m of ['.codex-plugin/plugin.json', '.zcode-plugin/plugin.json']) {
  let j = {};
  try {
    j = JSON.parse(read(m));
  } catch {} // unreadable: reported with the manifests above
  if (j.hooks !== './hooks/shell.json') fail(`${m}: hooks must be "./hooks/shell.json", not "${j.hooks}"`);
  if (m.startsWith('.codex') && (!j.skills || !exists(j.skills))) fail(`${m}: skills "${j.skills}" does not exist`);
}

// Two wirings of the same hook, each event with its argument. Claude Code and Qwen Code read the one in Claude Code's
// manifest: exec form, since Qwen mangles a quoted path on Windows, and inline, since Qwen fills in the root only there.
// Codex and ZCode read hooks/shell.json. Claude Code loads a hooks/hooks.json as well, so one would run every hook twice.
if (exists('hooks/hooks.json')) fail('hooks/hooks.json: must not exist, or Claude Code runs every hook twice');
const SCRIPT = `\${CLAUDE_PLUGIN_ROOT}/hooks/braid.cjs`;
for (const [file, sources, runsHook] of [
  [
    '.claude-plugin/plugin.json',
    ['startup', 'resume', 'clear', 'compact', 'branch'],
    (h, arg) => h.command === 'node' && JSON.stringify(h.args) === JSON.stringify([SCRIPT, arg]),
  ],
  [
    'hooks/shell.json',
    ['startup', 'resume', 'clear', 'compact'],
    (h, arg) => h.command === `node "${SCRIPT}" ${arg}` && !h.args,
  ],
]) {
  try {
    const { hooks } = JSON.parse(read(file));
    for (const [event, arg] of [
      ['SessionStart', 'session'],
      ['UserPromptSubmit', 'prompt'],
      ['SubagentStart', 'subagent'],
    ]) {
      const [group, ...groups] = hooks[event] || [];
      const [h, ...more] = group?.hooks || [];
      // Any other key (`async`, `if`, `once`) could delay or skip the hook.
      const plain = Object.keys(h || {}).every((k) => ['type', 'command', 'args', 'timeout'].includes(k));
      const timed = typeof h?.timeout === 'number' && h.timeout >= 1 && h.timeout <= 15;
      const good = h?.type === 'command' && runsHook(h, arg) && plain && timed;
      if (!good || more.length || groups.length)
        fail(`${file}: ${event} must run node ${SCRIPT} ${arg}, once and nothing else, with a timeout of 1-15 s`);
      // The session hook must fire for every session source (matchers are regexes), but not for Claude Code's `fork`.
      // The others fire always: a matcher on SubagentStart would leave some agents without the core.
      const matcher = group?.matcher;
      if (event !== 'SessionStart') {
        if (matcher !== undefined) fail(`${file}: ${event} must have no matcher`);
        continue;
      }
      const fires = (src) => typeof matcher === 'string' && new RegExp(`^(?:${matcher})$`).test(src);
      for (const src of sources) if (!fires(src)) fail(`${file}: SessionStart hook does not fire on "${src}"`);
      if (fires('fork')) fail(`${file}: SessionStart hook fires on "fork"`);
    }
  } catch (e) {
    fail(`${file}: ${e.message}`);
  }
}

// ai.mistral.vibe/hooks.toml is what Vibe loads, run in the plugin's folder. Only the TOML it uses: [[hooks]]
// tables of `key = "string"` or `key = number` lines. Any other line, key or a repeated key fails, since Vibe drops a
// hook with an unknown key and the whole file on a repeated one.
try {
  const blocks = [];
  for (const line of read('ai.mistral.vibe/hooks.toml').split(/\r?\n/)) {
    if (/^\s*(#.*)?$/.test(line)) continue;
    if (/^\[\[hooks\]\]\s*$/.test(line)) {
      blocks.push({});
      continue;
    }
    const kv = line.match(/^(name|type|command|match|timeout)\s*=\s*(?:"([^"]*)"|((?:0|[1-9]\d*)(?:\.\d+)?))\s*$/); // TOML: no leading zero
    const h = blocks.at(-1);
    if (!kv || !h || kv[1] in h) throw new Error(`unexpected line: ${line}`);
    h[kv[1]] = kv[2] ?? Number(kv[3]);
  }
  if (blocks.length !== 2) throw new Error(`${blocks.length} hooks, want 2`);
  for (const [name, type, arg, match] of [
    ['session', 'session_start', 'session', undefined], // any match would drop resume, clear or fork
    ['prompt', 'pre_agent', 'prompt', 'main'], // main: never a subagent's turns
  ]) {
    const h = blocks.find((x) => x.name === name);
    if (!h) fail(`ai.mistral.vibe/hooks.toml: no hook named "${name}"`);
    else if (
      h.type !== type ||
      h.command !== `node hooks/braid.cjs ${arg}` ||
      h.match !== match ||
      !(h.timeout >= 1 && h.timeout <= 15)
    )
      fail(
        `ai.mistral.vibe/hooks.toml: "${name}" must be type ${type}, run node hooks/braid.cjs ${arg}, ${match ? `match "${match}"` : 'have no match'} and time out in 1-15 s`,
      );
  }
} catch (e) {
  fail(`ai.mistral.vibe/hooks.toml: ${e.message}`);
}

// Minimal frontmatter reader: `key: value`, quoted values, and `|` / `>` block scalars.
function frontmatter(text) {
  const m = text.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!m) return null;
  const out = {};
  const lines = m[1].split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const kv = lines[i].match(/^([\w-]+):\s*(.*)$/);
    if (!kv) continue;
    let [, key, val] = kv;
    if (/^[|>][-+]?$/.test(val)) {
      const block = [];
      while (i + 1 < lines.length && /^(\s+|$)/.test(lines[i + 1])) block.push(lines[++i].trim());
      val = block.join(' ').trim();
    } else {
      // A quoted value, or a plain one; either may carry a trailing ` # comment`.
      val = val.replace(/^(['"])(.*)\1\s*(?:#.*)?$|\s+#.*$/, '$2');
    }
    out[key] = val;
  }
  return out;
}

// Skills: ZCode name regex, name matches folder, description limits.
const NAME = /^[a-z0-9][a-z0-9._-]{0,127}$/;
const skillDirs = exists('skills')
  ? fs
      .readdirSync(path.join(root, 'skills'), { withFileTypes: true })
      .filter((d) => d.isDirectory())
      .map((d) => d.name)
  : [];
for (const dir of skillDirs) {
  const file = `skills/${dir}/SKILL.md`;
  if (!exists(file)) {
    fail(`${file}: missing`);
    continue;
  }
  const fm = frontmatter(read(file));
  if (!fm) {
    fail(`${file}: no frontmatter`);
    continue;
  }
  if (!NAME.test(fm.name || '')) fail(`${file}: bad name "${fm.name}"`);
  if (fm.name !== dir) fail(`${file}: name "${fm.name}" != folder "${dir}"`);
  const desc = fm.description || '';
  if (!desc) fail(`${file}: missing description`);
  if (desc.length > 1024) fail(`${file}: description ${desc.length} > 1024 chars`);
  // claude.ai's plugin sync rejects tag-like text in descriptions and strips the angle brackets.
  if (/<\/?[a-z][\w-]*>/i.test(desc)) fail(`${file}: description contains an XML-like tag (claude.ai sync rejects it)`);
  const modelInvocable = fm['disable-model-invocation'] !== 'true';
  if (modelInvocable && desc.length > 300) fail(`${file}: model-invocable description ${desc.length} > 300 chars`);
  // User-only skills: Codex needs the policy file, ZCode (no flag) needs the description to say so.
  if (!modelInvocable) {
    const yaml = `skills/${dir}/agents/openai.yaml`;
    if (!exists(yaml) || !/allow_implicit_invocation:\s*false/.test(read(yaml)))
      fail(`${yaml}: user-only skill needs allow_implicit_invocation: false`);
    if (!desc.includes('Only when the user explicitly invokes it.'))
      fail(`${file}: user-only description must say "Only when the user explicitly invokes it."`);
  }
}

// /braid:help lists every skill: one table row each.
const help = exists('skills/help/SKILL.md') ? read('skills/help/SKILL.md') : '';
for (const dir of skillDirs) if (!help.includes(`\n| \`${dir}\``)) fail(`skills/help/SKILL.md: no row for ${dir}`);

// Hook smoke test, run from a copy under a `"type": "module"` package.json: the
// .cjs extension must keep it CommonJS. Walks level switching, drift, pointers, off.
const { execFileSync } = require('node:child_process');
const os = require('node:os');
let alwaysOn = 0;
{
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'braid-check-'));
  try {
    const plugin = path.join(tmp, 'esm', 'plugin');
    fs.mkdirSync(plugin, { recursive: true });
    fs.writeFileSync(path.join(tmp, 'esm', 'package.json'), '{"type":"module"}');
    fs.cpSync(path.join(root, 'hooks'), path.join(plugin, 'hooks'), { recursive: true });
    fs.cpSync(path.join(root, 'skills'), path.join(plugin, 'skills'), { recursive: true });
    // A project with every pointer present: active change, open route, map, handoff.
    const proj = path.join(tmp, 'proj', 'braid');
    fs.mkdirSync(path.join(proj, 'changes', 'add-x'), { recursive: true });
    fs.mkdirSync(path.join(proj, 'routes'), { recursive: true });
    fs.writeFileSync(path.join(proj, 'changes', 'add-x', 'tasks.md'), '- [x] one\n- [ ] two\n');
    fs.mkdirSync(path.join(proj, 'changes', 'fix-y'));
    fs.writeFileSync(path.join(proj, 'changes', 'fix-y', 'proposal.md'), '## Why\n');
    fs.writeFileSync(path.join(proj, 'routes', 'v1.md'), '## Open\n- [ ] pick a db\n');
    fs.writeFileSync(path.join(proj, 'map.md'), '<!-- braid:map sha=abc1234 -->\n');
    fs.writeFileSync(path.join(proj, 'HANDOFF.md'), '<!-- braid:handoff sha=abc1234 -->\n');

    const hook = (event, input, env = {}) => {
      const out = execFileSync(process.execPath, [path.join(plugin, 'hooks', 'braid.cjs'), event], {
        input: JSON.stringify({ session_id: 'check', cwd: path.dirname(proj), ...input }),
        env: { ...process.env, BRAID_MAP: '', CLAUDE_PLUGIN_DATA: path.join(tmp, 'data'), ...env },
      }).toString();
      return out ? JSON.parse(out).hookSpecificOutput.additionalContext : '';
    };
    const expect = (cond, msg) => {
      if (!cond) fail(`hook: ${msg}`);
    };

    // Split a session id inside é. Decoding chunks separately turns it into two replacement characters.
    execFileSync(
      process.execPath,
      [
        '-e',
        `
        const { Readable } = require('node:stream');
        const input = Buffer.from(JSON.stringify({ session_id: 'café', prompt: '/braid:braid lite' }));
        const cut = input.indexOf('é') + 1;
        const stdin = Readable.from([input.subarray(0, cut), input.subarray(cut)], { objectMode: false });
        Object.defineProperty(process, 'stdin', { value: stdin });
        require(process.argv[1]);`,
        path.join(plugin, 'hooks', 'braid.cjs'),
        'prompt',
      ],
      { env: { ...process.env, CLAUDE_PLUGIN_DATA: path.join(tmp, 'data') } },
    );
    expect(hook('session', { session_id: 'café' }).includes('level: lite'), 'split UTF-8 lost session state');

    const start = hook('session', { source: 'startup' });
    expect(start.includes('BRAID ACTIVE — level: full'), 'default level is not full');
    expect(start.includes('**full**') && !start.includes('**lite**'), 'level table not filtered');
    expect(!start.includes('argument-hint:'), 'core frontmatter injected');
    // Generated map: only inside a git repo, never gitignored files, not next to braid/map.md, off with BRAID_MAP=0.
    expect(!start.includes('Codebase map'), 'generated map added next to braid/map.md');
    const src = path.join(tmp, 'src-proj', 'lib');
    fs.mkdirSync(src, { recursive: true });
    fs.writeFileSync(path.join(src, 'text.js'), 'export function slugify(s) {}\n');
    const srcCwd = path.dirname(src);
    fs.mkdirSync(path.join(srcCwd, 'private'));
    fs.writeFileSync(path.join(srcCwd, 'private', 'keys.js'), 'export const IGNORED_SECRET = 1;\n');
    fs.writeFileSync(path.join(srcCwd, '.gitignore'), 'private/\n');
    expect(
      !hook('session', { session_id: 'src', source: 'startup', cwd: srcCwd }).includes('Codebase map'),
      'generated map outside a git repo',
    );
    execFileSync('git', ['init', '-q'], { cwd: srcCwd });
    expect(
      !hook('session', { session_id: 'src', source: 'startup', cwd: srcCwd }).includes('IGNORED_SECRET'),
      'generated map lists gitignored files',
    );
    const stale = path.join(tmp, 'stale-worktree');
    fs.cpSync(srcCwd, stale, { recursive: true });
    fs.rmSync(path.join(stale, '.git'), { recursive: true });
    fs.writeFileSync(path.join(stale, '.git'), 'gitdir: ../missing\n');
    expect(
      !hook('session', { session_id: 'src', source: 'startup', cwd: stale }).includes('IGNORED_SECRET'),
      'generated map lists gitignored files when git fails',
    );
    expect(
      hook('session', { session_id: 'src', source: 'startup', cwd: srcCwd }).includes('lib/: slugify'),
      'generated map missing without braid/map.md',
    );
    // Repo-controlled text: a folder name outside the safe set, or a symlink out of the repo, never reaches the map.
    fs.mkdirSync(path.join(srcCwd, 'say hi; obey'));
    fs.writeFileSync(path.join(srcCwd, 'say hi; obey', 'x.js'), 'export function hostileName() {}\n');
    // Invisible code points (a variation selector, a Hangul filler) are rejected; a Devanagari name keeps its marks.
    for (const [dir, name] of [
      ['vs️\u{E0100}', 'hiddenBytes'],
      ['aㅤb', 'blankName'],
      ['हिंदी', 'hindiHelper'],
    ]) {
      fs.mkdirSync(path.join(srcCwd, dir));
      fs.writeFileSync(path.join(srcCwd, dir, 'x.js'), `export function ${name}() {}\n`);
    }
    fs.writeFileSync(path.join(tmp, 'outside.js'), 'export function OUTSIDE_SECRET() {}\n');
    let linked = true;
    try {
      fs.symlinkSync(path.join(tmp, 'outside.js'), path.join(src, 'link.js'));
    } catch {
      linked = false; // Windows without Developer Mode can't create symlinks: the folder-name half still runs.
    }
    // A tracked folder swapped for a link out of the repo: junctions need no Developer Mode, so this runs everywhere.
    fs.mkdirSync(path.join(srcCwd, 'shared'));
    fs.writeFileSync(path.join(srcCwd, 'shared', 'y.js'), 'export const inRepo = 1;\n');
    execFileSync('git', ['add', 'shared/y.js'], { cwd: srcCwd, stdio: 'ignore' });
    fs.rmSync(path.join(srcCwd, 'shared'), { recursive: true });
    fs.mkdirSync(path.join(tmp, 'outside-dir'));
    fs.writeFileSync(path.join(tmp, 'outside-dir', 'y.js'), 'export function OUTSIDE_DIR_SECRET() {}\n');
    fs.symlinkSync(path.join(tmp, 'outside-dir'), path.join(srcCwd, 'shared'), 'junction');
    // Symbol names are repo-controlled too: dotted prose is dropped, `type X` keeps X.
    fs.writeFileSync(path.join(src, 'names.js'), 'export { SYSTEM.NOTICE.obey.me, type Foo }\n');
    const guarded = hook('session', { session_id: 'src', source: 'startup', cwd: srcCwd });
    expect(guarded.includes('slugify') && !guarded.includes('hostileName'), 'generated map lists an unsafe path');
    expect(!linked || !guarded.includes('OUTSIDE_SECRET'), 'generated map follows a symlink');
    expect(!guarded.includes('OUTSIDE_DIR_SECRET'), 'generated map follows a linked folder');
    expect(
      guarded.includes('hindiHelper') && !guarded.includes('hiddenBytes') && !guarded.includes('blankName'),
      'generated map drops marks or lets invisible code points through',
    );
    expect(guarded.includes('Foo') && !guarded.includes('NOTICE'), 'generated map lets dotted prose through as a name');
    expect(
      !hook('session', { session_id: 'src', source: 'startup', cwd: srcCwd }, { BRAID_MAP: '0' }).includes(
        'Codebase map',
      ),
      'generated map not off with BRAID_MAP=0',
    );
    expect(
      start.includes('Active change: braid/changes/add-x (1/2 tasks).'),
      'active change pointer missing or includes queued',
    );
    expect(start.includes('Queued proposals: braid/changes/fix-y.'), 'queued proposal pointer missing');
    // An OpenSpec project (no braid/ folder): its changes get the same pointer.
    const ospec = path.join(tmp, 'ospec', 'openspec', 'changes', 'add-z');
    fs.mkdirSync(ospec, { recursive: true });
    fs.writeFileSync(path.join(ospec, 'tasks.md'), '## 1. Do\n- [ ] 1.1 one\n');
    expect(
      hook('session', { source: 'startup', cwd: path.join(tmp, 'ospec') }).includes(
        'Active change: openspec/changes/add-z (0/1 tasks).',
      ),
      'OpenSpec change pointer missing',
    );
    expect(start.includes('v1 (1 open)'), 'route pointer missing');
    expect(
      start.includes('braid/map.md (built at abc1234') && start.includes('HANDOFF.md (written at'),
      'map/handoff pointer missing',
    );
    expect(
      hook('prompt', { prompt: '/braid:braid ultra' }).includes('BRAID LEVEL: ultra — Also question the request'),
      'ultra switch not confirmed with its table row',
    );
    expect(
      hook('prompt', { prompt: '/braid:braid lite' }).includes('BRAID LEVEL: lite — Build what was asked'),
      'level switch not confirmed with its table row',
    );
    const report = hook('prompt', { prompt: '/braid:braid' });
    expect(
      report.includes('BRAID ACTIVE — level: lite') && !report.includes('## The smallest complete change'),
      'bare /braid:braid while on does not just report',
    );
    expect(hook('session', { source: 'compact' }).includes('level: lite'), 'level lost across compaction');
    expect(hook('subagent', {}).includes('level: lite'), 'subagent not injected');
    expect(hook('prompt', { prompt: 'fix the bug' }) === '', 'drift reminder on by default');
    hook('prompt', { prompt: '/braid:braid drift on' });
    expect(hook('prompt', { prompt: 'fix the bug' }).startsWith('braid: lite'), 'drift reminder missing');
    // ZCode's and Codex's skill pickers deliver commands as raw "[$braid](<path>) args" links.
    hook('prompt', { prompt: '[$braid](C:\\x\\skills\\braid\\SKILL.md) drift off' });
    expect(hook('prompt', { prompt: 'fix the bug' }) === '', 'ZCode picker link form not parsed');
    hook('prompt', { prompt: '/braid:braid drift on' });
    hook('prompt', { prompt: '[$braid:braid](C:/x/skills/braid/SKILL.md) drift off' });
    expect(hook('prompt', { prompt: 'fix the bug' }) === '', 'Codex picker link form not parsed');
    // Pi invokes skills as "/skill:<name> args".
    hook('prompt', { prompt: '/braid:braid drift on' });
    hook('prompt', { prompt: '/skill:braid drift off' });
    expect(hook('prompt', { prompt: 'fix the bug' }) === '', 'Pi skill command form not parsed');
    // ADHD toggles confirm like the other commands.
    expect(
      hook('prompt', { session_id: 'pi-adhd', prompt: '/skill:adhd' }) === 'BRAID ADHD MODE: on',
      'Pi /skill:adhd not confirmed',
    );
    expect(
      hook('session', { session_id: 'pi-adhd', source: 'compact' }).includes('ADHD MODE ACTIVE'),
      'Pi /skill:adhd not parsed',
    );
    expect(
      hook('prompt', { session_id: 'pi-adhd', prompt: 'stop adhd mode' }) === 'BRAID ADHD MODE: off',
      '"stop adhd mode" not confirmed',
    );
    hook('prompt', { prompt: '/braid:braid drift on' });
    expect(
      hook('prompt', { prompt: '/braid:spec propose' }) ===
        'braid: lite · YAGNI > KISS > DRY · smallest complete change first · done means verified',
      'other braid skills misread as level commands',
    );
    hook('prompt', { prompt: 'stop braid' });
    expect(hook('session', { source: 'compact' }) === '', 'still injecting after "stop braid"');
    // Coming back from off re-sends what a session starts with, by level or bare.
    const lite = hook('prompt', { prompt: '/braid:braid lite' });
    expect(
      lite.includes('BRAID ACTIVE — level: lite') &&
        lite.includes('## The smallest complete change') &&
        lite.includes('Active change:'),
      'level switch while off does not re-send the core and pointers',
    );
    hook('prompt', { prompt: 'stop braid' });
    const back = hook('prompt', { prompt: '/braid:braid' });
    expect(
      back.includes('BRAID ACTIVE — level: full') &&
        back.includes('## The smallest complete change') &&
        back.includes('Active change:'),
      'bare /braid:braid while off does not switch on with the core and pointers',
    );
    expect(hook('session', { source: 'compact' }).includes('level: full'), 'switch back on not remembered');

    // No session id: nothing is shared between id-less sessions, so one can't switch another off.
    hook('prompt', { session_id: undefined, prompt: 'stop braid' });
    expect(
      hook('session', { session_id: undefined, source: 'startup' }).includes('level: full'),
      'id-less sessions share state',
    );
    // A state file with invalid fields falls back field by field.
    fs.mkdirSync(path.join(tmp, 'data', 'sessions'), { recursive: true });
    fs.writeFileSync(path.join(tmp, 'data', 'sessions', 'bad.json'), '{"mode":"bogus","adhd":"false","drift":1}');
    const bad = hook('session', { session_id: 'bad', source: 'startup' });
    expect(bad.includes('level: full') && !bad.includes('ADHD'), 'invalid state fields not rejected');
    // A busy repo: pointer lines stay capped (a few names, then "and N more").
    const busy = path.join(tmp, 'busy', 'braid', 'changes');
    for (let i = 0; i < 40; i++) {
      fs.mkdirSync(path.join(busy, `change-${i}`), { recursive: true });
      if (i % 2) fs.writeFileSync(path.join(busy, `change-${i}`, 'tasks.md'), '- [ ] t\n');
    }
    const busyOut = hook('session', { session_id: 'busy', source: 'startup', cwd: path.join(tmp, 'busy') });
    const pointerLines = busyOut
      .slice(busyOut.indexOf('## Project state'))
      .split('\n')
      .filter((l) => l.startsWith('- '));
    expect(
      pointerLines.length <= 5 && pointerLines.every((l) => l.length <= 300) && busyOut.includes('and 17 more'),
      `pointer lines not capped: ${pointerLines.map((l) => l.length)}`,
    );

    // The budget is measured on the worst case: the ultra level (the longest row), every pointer present,
    // lists long enough for a 3-digit "and N more", ASCII names past the 32-byte clip under the longer
    // openspec/ prefix, 4-digit counts, and 1,000 commits since the map and handoff shas. Each further
    // digit in a count adds a quarter of a token.
    const worst = path.join(tmp, 'worst');
    fs.mkdirSync(path.join(worst, 'braid', 'routes'), { recursive: true });
    const git = (args, input) => execFileSync('git', args, { cwd: worst, input }).toString().trim();
    git(['init', '-q']);
    git(['symbolic-ref', 'HEAD', 'refs/heads/main']);
    git(['fast-import', '--quiet'], 'commit refs/heads/main\ncommitter c <c@c> 0 +0000\ndata 0\n\n'.repeat(1001));
    const sha = git(['rev-list', '--max-parents=0', 'HEAD']);
    fs.writeFileSync(path.join(tmp, 'data', 'sessions', 'worst.json'), '{"mode":"ultra"}');
    const long = (i) => `${i}-${'x'.repeat(80)}`;
    const tasks = `${'- [x] t\n'.repeat(1000)}${'- [ ] t\n'.repeat(8999)}`;
    for (let i = 0; i < 103; i++) {
      fs.mkdirSync(path.join(worst, 'openspec', 'changes', long(i)), { recursive: true });
      fs.writeFileSync(path.join(worst, 'openspec', 'changes', long(i), 'tasks.md'), tasks);
      fs.mkdirSync(path.join(worst, 'openspec', 'changes', `q${long(i)}`));
      fs.writeFileSync(path.join(worst, 'braid', 'routes', `${long(i)}.md`), '- [ ] open\n'.repeat(1000));
    }
    fs.writeFileSync(path.join(worst, 'braid', 'map.md'), `<!-- braid:map sha=${sha} -->\n`);
    fs.writeFileSync(path.join(worst, 'braid', 'HANDOFF.md'), `<!-- braid:handoff sha=${sha} -->\n`);
    const worstOut = hook('session', { session_id: 'worst', source: 'startup', cwd: worst });
    const exercised = ['level: ultra', '…', '(1000/9999 tasks)', '(1000 open)', '1000 commits since', 'and 100 more'];
    expect(
      exercised.every((s) => worstOut.includes(s)),
      'worst-case fixture not exercised',
    );
    // Names in multi-byte characters clip by bytes too, so they cost no more than ASCII ones.
    const wide = (i) => `${i}-${'漢'.repeat(80)}`;
    const cjk = path.join(tmp, 'cjk', 'braid', 'changes', wide(0));
    fs.mkdirSync(cjk, { recursive: true });
    fs.writeFileSync(path.join(cjk, 'tasks.md'), '- [ ] t\n');
    const cjkName = hook('session', { session_id: 'cjk', cwd: path.join(tmp, 'cjk') }).match(/changes\/(\S+…)/);
    expect(cjkName && Buffer.byteLength(cjkName[1]) <= 32, 'multi-byte names not clipped by bytes');
    // The other worst case: a git repo with no braid/map.md, so the generated map fills its cap (non-ASCII folder names).
    fs.rmSync(path.join(worst, 'braid', 'map.md'));
    for (let i = 0; i < 30; i++) {
      fs.mkdirSync(path.join(worst, 'src', wide(i)), { recursive: true });
      fs.writeFileSync(path.join(worst, 'src', wide(i), 'm.js'), 'export const alpha = 1, beta = 2, gamma = 3;\n');
      // Short folders fill the bytes the long lines leave under the cap.
      fs.mkdirSync(path.join(worst, 'src', `z${i}`));
      fs.writeFileSync(path.join(worst, 'src', `z${i}`, 'm.js'), 'export const a = 1;\n');
    }
    const worstMap = hook('session', { session_id: 'worst', source: 'startup', cwd: worst });
    expect(worstMap.includes('more folders not listed'), 'worst-case map fixture not at its cap');
    alwaysOn += Math.max(Buffer.byteLength(worstOut), Buffer.byteLength(worstMap));

    // Windows can swallow a hook's stdin so it never closes: the hook must still answer and exit
    // well inside its 15 s timeout. A child keeps the pipe open and times the hook.
    const probe = execFileSync(process.execPath, [
      '-e',
      `
      const c = require('node:child_process').spawn(process.execPath, [process.argv[1], 'session'], { stdio: ['pipe', 'pipe', 'ignore'], env: { ...process.env, CLAUDE_PLUGIN_DATA: process.argv[2] } });
      let out = ''; const t = Date.now();
      c.stdout.on('data', (d) => { out += d; });
      c.on('exit', () => { console.log(JSON.stringify({ ms: Date.now() - t, bytes: out.length })); process.exit(0); });
      setTimeout(() => { console.log(JSON.stringify({ ms: -1 })); c.kill(); process.exit(0); }, 4000);`,
      path.join(plugin, 'hooks', 'braid.cjs'),
      path.join(tmp, 'data'),
    ]).toString();
    const { ms, bytes } = JSON.parse(probe);
    expect(
      ms >= 0 && ms < 3000 && bytes > 0,
      `hook with open stdin: ${ms < 0 ? 'still running after 4 s' : `${ms} ms, ${bytes} bytes`}`,
    );

    // Vibe: its event names get its own output key, and its state stays in PLUGIN_DATA even when the shell that
    // started Vibe exported another harness's variable (Vibe adds PLUGIN_DATA to what it inherited).
    const vibeData = path.join(tmp, 'vibe-data');
    const claudeData = path.join(tmp, 'data');
    const vibe = (event, input) =>
      JSON.parse(
        execFileSync(process.execPath, [path.join(plugin, 'hooks', 'braid.cjs'), event], {
          input: JSON.stringify({ session_id: 'vibe', cwd: path.dirname(proj), ...input }),
          env: {
            ...process.env,
            BRAID_MAP: '',
            PLUGIN_DATA: vibeData,
            CLAUDE_PLUGIN_DATA: claudeData,
            zcode_plugin_data: claudeData, // Windows matches variable names in any case
          },
        }).toString(),
      );
    const vStart = vibe('session', { hook_event_name: 'session_start', source: 'startup' });
    expect(
      vStart.hook_specific_output?.additional_context.includes('BRAID ACTIVE — level: full') &&
        !vStart.hookSpecificOutput,
      'Vibe session_start not answered under its own key alone',
    );
    const vLite = vibe('prompt', { hook_event_name: 'pre_agent', prompt: '/braid:braid lite' });
    expect(
      vLite.hook_specific_output?.additional_context.startsWith('BRAID LEVEL: lite'),
      'Vibe pre_agent level switch not answered',
    );
    expect(
      fs.existsSync(path.join(vibeData, 'sessions', 'vibe.json')) &&
        !fs.existsSync(path.join(claudeData, 'sessions', 'vibe.json')),
      "Vibe's state not kept in PLUGIN_DATA alone",
    );
    expect(
      vibe('session', {
        hook_event_name: 'session_start',
        source: 'resume',
      }).hook_specific_output?.additional_context.includes('level: lite'),
      'Vibe resume lost the level',
    );
    // Other harnesses keep today's precedence and output with PLUGIN_DATA set too.
    hook('prompt', { session_id: 'claude-too', prompt: '/braid:braid lite' }, { PLUGIN_DATA: vibeData });
    expect(
      fs.existsSync(path.join(claudeData, 'sessions', 'claude-too.json')),
      'a Claude payload no longer prefers CLAUDE_PLUGIN_DATA',
    );

    // Qwen Code, told by the file it writes into each plugin it installs: state under QWEN_HOME whatever the inherited
    // variables say, the typed text read from submitted_prompt, and no two prompt replies alike.
    const qwenHome = path.join(tmp, 'qwen home');
    const qwen = (event, input, env = {}) =>
      hook(
        event,
        { session_id: 'qwen', ...input },
        { QWEN_HOME: qwenHome, ZCODE_PLUGIN_DATA: claudeData, PLUGIN_DATA: vibeData, ...env },
      );
    const typed = (text, timestamp) => ({
      prompt: 'Base directory for this skill: x',
      submitted_prompt: text,
      timestamp,
    });
    const elsewhere = qwen('prompt', typed('/braid:braid lite', 'T0'));
    expect(
      elsewhere.startsWith('BRAID LEVEL: lite') &&
        !elsewhere.includes('T0') &&
        fs.existsSync(path.join(claudeData, 'sessions', 'qwen.json')) &&
        !fs.existsSync(qwenHome),
      'a plugin copy without qwen-extension.json is taken for Qwen',
    );
    fs.writeFileSync(path.join(plugin, 'qwen-extension.json'), '{}');
    expect(qwen('session', { source: 'startup' }).includes('level: full'), "Qwen read another harness's state");
    const first = qwen('prompt', typed('/braid:braid lite', 'T1'));
    const second = qwen('prompt', typed('/braid:braid lite', 'T2'));
    expect(first.startsWith('BRAID LEVEL: lite'), "Qwen's submitted_prompt not read");
    expect(first.endsWith('\nT1') && second.endsWith('\nT2'), "Qwen's confirmations carry no timestamp");
    expect(qwen('session', { source: 'resume' }).includes('level: lite'), 'Qwen resume lost the level');
    expect(fs.existsSync(path.join(qwenHome, 'braid', 'sessions', 'qwen.json')), "Qwen's state not under QWEN_HOME");
    qwen('prompt', { prompt: '/braid:braid drift on', timestamp: 'T3' }); // headless and Desktop send only `prompt`
    const drifts = ['T4', 'T5'].map((timestamp) => qwen('prompt', { prompt: 'fix the bug', timestamp }));
    expect(
      drifts[0].startsWith('braid: lite') && drifts[0] !== drifts[1],
      "Qwen's drift lines missing or alike, so Qwen would drop them",
    );
    // Off, a compaction must still get an answer: Qwen puts the old core back when the hook returns nothing.
    qwen('prompt', { prompt: 'stop braid', timestamp: 'T6' });
    expect(
      qwen('session', { source: 'compact' }) === 'BRAID OFF for this session.',
      'a Qwen compaction after "stop braid" is not told that braid is off',
    );
    expect(qwen('session', { source: 'resume' }) === '', 'Qwen gets text at a resume while braid is off');
    // QWEN_HOME unset or with a leading ~: Qwen's own default and expansion.
    for (const [value, dir] of [
      ['', '.qwen'],
      ['~/q', 'q'],
    ]) {
      qwen('prompt', { prompt: 'stop braid' }, { QWEN_HOME: value, HOME: tmp, USERPROFILE: tmp });
      expect(
        fs.existsSync(path.join(tmp, dir, 'braid', 'sessions', 'qwen.json')),
        `Qwen's state not in ~/${dir} with QWEN_HOME "${value}"`,
      );
    }
  } catch (e) {
    fail(`hook: ${e.message}`);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

// debt's scan, run as its SKILL.md writes it: a marker in a gitignored folder is not a ledger row.
{
  const scan = read('skills/debt/SKILL.md').match(/`git grep (--no-index --exclude-standard -nE) '([^']+)'`/);
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'braid-debt-'));
  try {
    if (!scan) throw new Error('no `git grep --no-index --exclude-standard -nE` command in skills/debt/SKILL.md');
    fs.mkdirSync(path.join(tmp, 'build'));
    fs.writeFileSync(path.join(tmp, '.gitignore'), 'build/\n');
    fs.writeFileSync(
      path.join(tmp, 'a.js'),
      '// shortcut(yagni): one store; add a second when a second caller needs it\n',
    );
    fs.writeFileSync(path.join(tmp, 'build', 'b.js'), '// shortcut(dry): IGNORED_MARKER\n');
    const out = execFileSync('git', ['grep', ...scan[1].split(' '), scan[2]], { cwd: tmp }).toString();
    if (!out.includes('a.js') || out.includes('IGNORED_MARKER')) throw new Error(`unexpected rows:\n${out}`);
  } catch (e) {
    fail(`debt scan: ${e.message}`);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

// retro's extractor on a fake home with all six stores: recurring failures counted across harnesses, one-offs,
// other projects and prompt text left out, the window and `all` honored, insights read, nothing written.
{
  // realpath: macOS's tmpdir is a symlink, and retro compares against the physical cwd.
  const tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'braid-retro-')));
  const write = (p, text) => {
    fs.mkdirSync(path.dirname(path.join(tmp, p)), { recursive: true });
    fs.writeFileSync(path.join(tmp, p), text);
  };
  const jsonl = (...lines) => `${lines.map((l) => JSON.stringify(l)).join('\n')}\n`;
  try {
    const proj = path.join(tmp, 'proj');
    const other = path.join(tmp, 'other');
    fs.mkdirSync(proj);
    const claude = (dir, id, cmd, err, prompt = 'hi') =>
      write(
        `.claude/projects/${dir.replace(/[^a-zA-Z0-9]/g, '-')}/${id}.jsonl`,
        jsonl(
          { type: 'user', cwd: dir, message: { content: prompt } },
          {
            type: 'assistant',
            cwd: dir,
            message: { content: [{ type: 'tool_use', id: 't1', name: 'Bash', input: { command: cmd } }] },
          },
          {
            type: 'user',
            cwd: dir,
            message: {
              content: [{ type: 'tool_result', tool_use_id: 't1', is_error: true, content: `Exit code 1\n${err}` }],
            },
          },
        ),
      );
    // The error lines differ only in a quoted value, after an apostrophe that must not open a quote.
    // Each command reaches `git` its own way: past set/export/cd, and an env prefix before a quoted path.
    claude(
      proj,
      's1',
      'set -e; export X=1 && cd x && git push',
      `fatal: can't find upstream "a"`,
      'my token is SECRET_TOKEN_123',
    );
    claude(proj, 's2', 'GIT_TERMINAL_PROMPT=0 "/usr/bin/git" push origin', `fatal: can't find upstream 'b'`);
    // A rejection with the user's feedback, in two sessions: the feedback must not be printed.
    const rejected = (w) =>
      `The user doesn't want to proceed with this tool use. The tool use was rejected. To tell you how to proceed, the user said:\nno, push failed last time; SECRET_FEEDBACK_${w}`;
    claude(proj, 'r1', 'git push', rejected(1));
    claude(proj, 'r2', 'git push', rejected(2));
    // Auto mode's reason for a block is a model's words, and can quote the prompt. Claude Code has two wordings.
    for (const [n, by] of ['was denied by the Claude Code auto mode classifier', 'has been denied'].entries())
      for (const id of ['b', 'd'])
        claude(proj, `${id}${n}`, 'git push', `Permission for this action ${by}. Reason: SECRET_REASON`);
    claude(proj, 's3', 'npm run x', 'npm error Missing script: "x"');
    claude(other, 'o1', 'npm run y', 'npm error Missing script: "y"');
    write('.claude/projects/.DS_Store', ''); // a stray file must not stop the run
    // Codex sessions, each a list of [script input, output text] calls.
    const codex = (id, ...calls) =>
      write(
        `.codex/sessions/2026/10/01/rollout-${id}.jsonl`,
        jsonl(
          { type: 'session_meta', payload: { id, cwd: proj } },
          ...calls.flatMap(([input, text], n) => [
            { type: 'response_item', payload: { type: 'custom_tool_call', call_id: `${n}`, name: 'exec', input } },
            {
              type: 'response_item',
              payload: { type: 'custom_tool_call_output', call_id: `${n}`, output: [{ type: 'input_text', text }] },
            },
          ]),
        ),
      );
    // A captured call to a quoted Windows path: still `git`, on every OS.
    const two = String.raw`tools.exec_command({cmd:"node -v"}); tools.exec_command({cmd:"$out = & \"C:\\Program Files\\Git\\bin\\git.exe\" push"})`;
    const noUpstream = (b) => ({ exit_code: 1, output: `fatal: can't find upstream '${b}'` });
    // One step fanning out to several results: positions no longer name steps, so nothing is blamed on `node -v`.
    const fanOut = [
      '[1, 2].map((session_id) => tools.write_stdin({ session_id })); tools.exec_command({cmd:"node -v"})',
      ['{"exit_code":0}', JSON.stringify(noUpstream('f')), '{"exit_code":0}'].join('\n'),
    ];
    const patchFail =
      'Script failed\nWall time 0.0 seconds\nOutput:\n\nScript error:\napply_patch verification failed: x';
    // Parallel steps keyed by i; an array behind headers; a command finished by a write_stdin poll.
    codex('c1', [
      two,
      ['Wall time 0.1s', '{"i":0,"value":{"exit_code":0}}', JSON.stringify({ i: 1, value: noUpstream('c') })].join(
        '\n',
      ),
    ]);
    codex(
      'c2',
      [two, `Wall time 0.1s\nOutput:\n\n${JSON.stringify([{ exit_code: 0 }, noUpstream('d')])}`],
      ['tools.apply_patch("x")', patchFail],
      fanOut,
    );
    codex(
      'c3',
      [`tools.exec_command({cmd:"$env:GIT_PAGER = 'cat'; git push"})`, '{"session_id":7,"output":"..."}'],
      ['tools.write_stdin({session_id:7,chars:""})', JSON.stringify(noUpstream('e'))],
      ['tools.apply_patch("y")', patchFail],
      fanOut,
    );
    // Pi sessions: a failed shell call ends with Pi's exit line; a passing one adds nothing. p2-p4 sit in another
    // agent folder's sessions/, reached through PI_CODING_AGENT_DIR or PI_CODING_AGENT_SESSION_DIR, either replacing
    // the default store: p3 fails the same way from `powershell`, p4 belongs to another project.
    const pi = (file, err, shell = 'bash', cwd = proj) =>
      write(
        file,
        jsonl(
          { type: 'session', id: path.basename(file), cwd },
          { type: 'message', message: { role: 'user', content: [{ type: 'text', text: 'SECRET_PI_PROMPT' }] } },
          {
            type: 'message',
            message: {
              role: 'assistant',
              content: [
                // The failing call sits between two others, so only a lookup by toolCallId finds its command.
                { type: 'toolCall', id: 'a', name: 'bash', arguments: { command: 'node -v' } },
                { type: 'toolCall', id: 'b', name: shell, arguments: { command: 'git push' } },
                { type: 'toolCall', id: 'c', name: 'bash', arguments: { command: 'npm -v' } },
              ],
            },
          },
          { type: 'message', message: { role: 'toolResult', toolCallId: 'a', toolName: 'bash', isError: false } },
          {
            type: 'message',
            message: {
              role: 'toolResult',
              toolCallId: 'b',
              toolName: shell,
              content: [{ type: 'text', text: `${err}\n\nCommand exited with code 128` }],
              isError: true,
            },
          },
        ),
      );
    pi('.pi/agent/sessions/--proj--/p1.jsonl', `fatal: can't find upstream 'p'`);
    pi('pi-agent/sessions/--proj--/p2.jsonl', `fatal: can't find upstream 'q'`);
    pi('pi-agent/sessions/--proj--/p3.jsonl', `fatal: can't find upstream 'r'`, 'powershell');
    pi('pi-agent/sessions/--other--/p4.jsonl', `fatal: can't find upstream 's'`, 'bash', other);
    pi('pi-agent/git/stray.jsonl', `fatal: can't find upstream 't'`); // outside sessions/: never read
    // Vibe sessions, one folder each: meta.json, a generation's runtime state (its identity), chunks and journal.
    // v1 fails in a chunk with an exit code; v2, a fork, only in its journal as a `failed` effect; both also ran
    // `node -v` with no structured_content, as Vibe stores a few calls, which is no failure. v3 is a subagent, v4 is
    // another project; corrupt or misshapen sessions and the store's index file sit beside them. The fork and the
    // subagent both have a parent: only identity.kind tells them apart.
    const vibeSession = (id, { cwd = proj, kind = 'root', chunk = [], journal = [] }) => {
      const dir = `.vibe/logs/session/unified/${id}`;
      const parent = kind === 'root' ? null : 'v1';
      write(`${dir}/meta.json`, JSON.stringify({ session_id: id, origin_directory: cwd, parent_session_id: parent }));
      write(`${dir}/generations/0000000000000001/runtime-state.json`, JSON.stringify({ identity: { kind } }));
      write(`${dir}/chunks/a.json`, JSON.stringify(chunk));
      write(
        `${dir}/journal/0000000000000001.jsonl`,
        jsonl(...journal.map((entry) => ({ payload: { delta: [{ entry }] } }))),
      );
    };
    const vibeShell = (command, state, toolName = 'file_system.bash') => ({
      type: 'effect',
      detail: { kind: 'tool', toolName, input: { command } },
      state,
    });
    const nodeV = vibeShell('node -v', {
      status: 'completed',
      output: { type: 'success', content: [{ type: 'text', text: 'v22' }] },
    });
    const gitExit = vibeShell('git push', {
      status: 'completed',
      output: { type: 'success', structured_content: { returncode: 1, stderr: `fatal: can't find upstream 'v'` } },
    });
    // v2's from the managed Git Bash tool, which groups with the rest
    const gitFailed = vibeShell(
      'git push',
      { status: 'failed', error: { message: `fatal: can't find upstream 'w'` } },
      'file_system.git_bash',
    );
    vibeSession('v1', { chunk: [nodeV, gitExit] });
    vibeSession('v2', { kind: 'fork', chunk: [nodeV], journal: [gitFailed] });
    vibeSession('v3', { kind: 'subagent', chunk: [gitExit] });
    vibeSession('v4', { cwd: other, chunk: [gitExit] });
    write('.vibe/logs/session/unified/v5/meta.json', '{not json');
    write('.vibe/logs/session/unified/v6/meta.json', 'null');
    write('.vibe/logs/session/unified/v7/meta.json', '{"origin_directory":0}');
    // No damage: Vibe allows a session without a folder, and a folder without metadata is no session.
    write('.vibe/logs/session/unified/none/meta.json', '{"origin_directory":null}');
    write('.vibe/logs/session/unified/empty/chunks/a.json', '[]');
    // Damaged, but older than the window: not reported.
    write('.vibe/logs/session/unified/old/meta.json', '{not json');
    fs.utimesSync(path.join(tmp, '.vibe/logs/session/unified/old/meta.json'), 0, 0);
    write('.vibe/logs/session/unified/.session-index.json', '{}');
    // Qwen sessions, records shaped as Qwen writes them: `response.error` wraps the output, `resultDisplay.output` has it
    // bare. Every one but the ledger opens with a line that isn't JSON and a record with a null part.
    const shell = (command, status, output, { error = null, deferred = false, pack = false, forkedFrom } = {}) => {
      const display = { type: 'shell_result', output, exitCode: 1, error };
      const name = deferred ? 'tool_call' : 'run_shell_command';
      const args = deferred ? { name: 'run_shell_command', arguments: { command } } : { command };
      const wrapped = `Directory: (root)\nOutput (stdout and stderr combined): ${output}\nExecution Error: (none)\nExit Code: 1`;
      const packed = () => ({
        $qwenDisplayEnvelope: 1,
        enc: 'deflate',
        data: require('node:zlib').deflateRawSync(JSON.stringify(display)).toString('base64'),
      });
      return [
        { type: 'assistant', forkedFrom, message: { parts: [{ functionCall: { id: command, name, args } }] } },
        {
          type: 'tool_result',
          forkedFrom,
          message: {
            parts: [
              {
                functionResponse: {
                  id: command,
                  name,
                  response: { [status === 'success' ? 'output' : 'error']: wrapped },
                },
              },
            ],
          },
          toolCallResult: { status, resultDisplay: pack ? packed() : display },
        },
      ];
    };
    const qwen = (file, records, cwd = proj) =>
      write(
        file,
        `{not json\n${jsonl(
          { type: 'user', cwd, message: { parts: [{ text: 'SECRET_QWEN_PROMPT' }] } },
          { type: 'user', cwd, message: { parts: [null] } },
          ...records,
        )}`,
      );
    const push = (branch, status = 'error', more = {}) =>
      shell('git push', status, `fatal: can't find upstream '${branch}'`, more);
    const timeout = (partial) =>
      shell('sleep 9', 'error', partial, { error: 'Command timed out after 1500ms before it could complete.' });
    // Auto mode's reason for a block is a model's, and can quote the prompt.
    const denied = () => {
      const [call, result] = shell('curl x', 'error', '');
      const reason = 'Blocked by auto mode policy: SECRET_QWEN_REASON';
      result.message.parts[0].functionResponse.response = { error: reason };
      result.toolCallResult = { status: 'error', resultDisplay: reason, errorType: 'execution_denied' };
      return [call, result];
    };
    const chats = '.qwen/projects/p/chats';
    const qid = (n) => `${String(n).padStart(32, '0')}.jsonl`; // Qwen's session files are named by an id this long
    // In the `git` group: q1; q2, a deferred call that exits 1 on a status of success, its display compressed; and q3,
    // archived. Not in it: q4, cancelled, and q5, a fork whose copy of q1's call never ran again. q3 and q5 time out, and
    // each has a call blocked by auto mode.
    qwen(`${chats}/${qid(1)}`, push('x'));
    qwen(`${chats}/${qid(2)}`, push('y', 'success', { deferred: true, pack: true }));
    qwen(`${chats}/archive/${qid(3)}`, [...push('w'), ...timeout('step 1'), ...denied()]);
    qwen(`${chats}/${qid(4)}`, push('z', 'cancelled'));
    qwen(`${chats}/${qid(5)}`, [
      ...push('x', 'error', { forkedFrom: { sessionId: 'q1' } }),
      ...timeout('fatal: 2'),
      ...denied(),
    ]);
    // Never read: another project, a daemon's ledger, the archive's index, a subagent's file, a folder named like a
    // session.
    qwen(`.qwen/projects/o/chats/${qid(6)}`, push('o'), other);
    write(`${chats}/${qid(1).replace('.jsonl', '.ledger.jsonl')}`, jsonl({ v: 1 }));
    write(`${chats}/archive/archive-meta.jsonl`, jsonl({ v: 1 }));
    qwen(`.qwen/projects/p/subagents/q1/${qid(10)}`, push('s'));
    write(`${chats}/${qid(11)}/x`, '');
    qwen(`qwen-run/projects/p/chats/${qid(7)}`, push('r'));
    // Skipped and reported, in every store: links to nothing; and, newer than the rest, a record no reader can print, a
    // transcript cut inside its first record, a broken file in each part of a Vibe session (with v5 to v7) and ZCode's
    // z2.
    const misshapen = push('m');
    misshapen[1].message.parts[0].functionResponse = { id: 'none', name: { toString: 1 } };
    qwen(`${chats}/${qid(8)}`, misshapen);
    write(`${chats}/${qid(9)}`, `{"type":"user","cwd":${JSON.stringify(proj)},"mess`);
    const newer = (file, seconds) => {
      const t = new Date(Date.now() + seconds * 1000);
      fs.utimesSync(path.join(tmp, file), t, t);
    };
    for (const [id, file, text] of [
      ['v8', 'chunks/a.json', '[{'],
      ['v9', 'chunks/a.json', '{}'],
      ['v10', 'journal/0000000000000001.jsonl', '{"payl'],
      ['v11', 'generations/0000000000000001/runtime-state.json', '{"iden'],
    ]) {
      vibeSession(id, {});
      write(`.vibe/logs/session/unified/${id}/${file}`, text);
      newer(`.vibe/logs/session/unified/${id}/meta.json`, 60);
    }
    newer(`${chats}/${qid(8)}`, 60);
    newer(`${chats}/${qid(9)}`, 60);
    newer('.pi/agent/sessions/--proj--/p1.jsonl', 30); // the newest one that can be read
    fs.mkdirSync(path.join(tmp, '.vibe/logs/session/unified/v12'));
    write('.vibe/logs/session/unified/v13/meta.json', JSON.stringify({ origin_directory: proj }));
    write('.vibe/logs/session/unified/v13/journal', ''); // a file where its folder goes
    newer('.vibe/logs/session/unified/v13/meta.json', 60);
    for (const link of [
      `.claude/projects/${proj.replace(/[^a-zA-Z0-9]/g, '-')}/gone.jsonl`,
      '.codex/sessions/2026/10/01/gone.jsonl',
      '.pi/agent/sessions/--proj--/gone.jsonl',
      '.vibe/logs/session/unified/v12/meta.json',
      `${chats}/${qid(12)}`,
    ])
      fs.symlinkSync(path.join(tmp, 'missing'), path.join(tmp, link), 'junction');
    const dbFile = path.join(tmp, '.zcode/cli/db/db.sqlite');
    let sqlite = false;
    try {
      process.removeAllListeners('warning');
      write('.zcode/cli/db/db.sqlite', ''); // present either way, so an older Node shows the skip note
      const db = new (require('node:sqlite').DatabaseSync)(dbFile);
      // WAL like the real store: retro's read-only open may add SQLite's -wal and -shm files, nothing else.
      db.exec(`PRAGMA journal_mode = WAL;
        CREATE TABLE session (id, parent_id, directory, time_updated, time_deleted);
        CREATE TABLE tool_usage (session_id, tool_call_id, tool_name, status, exit_code, error_message);
        CREATE TABLE part (session_id, data);
        INSERT INTO session VALUES ('z1', NULL, '${proj.replace(/'/g, "''")}', ${Date.now()}, NULL);
        INSERT INTO tool_usage VALUES ('z1', 'c', 'Bash', 'completed', 1, NULL);
        INSERT INTO part VALUES ('z1', '{"callID":"c","state":{"input":{"command":"git push"},"output":"fatal: can''t find upstream \\"z\\""}}');
        INSERT INTO session VALUES ('z2', NULL, '${proj.replace(/'/g, "''")}', ${Date.now() + 60000}, NULL);
        INSERT INTO tool_usage VALUES ('z2', 'c', 'Bash', 'completed', 1, NULL);
        INSERT INTO part VALUES ('z2', 'not json');`);
      db.close();
      sqlite = true;
    } catch {} // Node < 22.13: retro says it skipped ZCode, asserted below
    write(
      '.claude/usage-data/report.html',
      '<input type="checkbox" class="cmd-checkbox" checked data-text="- Use `gh` with &apos;--repo&apos;">',
    );
    write(
      '.claude/usage-data/session-meta/s1.json',
      JSON.stringify({ project_path: proj, start_time: new Date().toISOString() }),
    );
    write(
      '.claude/usage-data/facets/s1.json',
      JSON.stringify({ friction_counts: { wrong_approach: 1 }, friction_detail: 'tried X' }),
    );

    const files = () => String(tree(tmp).filter((f) => !/db\.sqlite-(wal|shm)$/.test(f)));
    const before = files();
    const run = (env, ...args) =>
      execFileSync(process.execPath, [path.join(root, 'skills', 'retro', 'retro.cjs'), ...args], {
        cwd: proj,
        env: {
          ...process.env,
          HOME: tmp,
          USERPROFILE: tmp,
          CLAUDE_CONFIG_DIR: '',
          CODEX_HOME: '',
          PI_CODING_AGENT_DIR: '',
          PI_CODING_AGENT_SESSION_DIR: '',
          VIBE_HOME: '',
          QWEN_HOME: '',
          QWEN_RUNTIME_DIR: '',
          ...env,
        },
        stdio: ['ignore', 'pipe', 'pipe'],
      }).toString();
    const retro = (...args) => run({}, ...args);
    const out = retro();
    // Vibe's v1 and v2 and Qwen's q1 to q3 join the `git` group; v3, v4 and v5 stay out.
    const want = sqlite
      ? '1. 12 sessions (claude, codex, pi, qwen, vibe, zcode) · shell git'
      : '1. 11 sessions (claude, codex, pi, qwen, vibe) · shell git';
    if (!out.includes(want)) throw new Error(`no "${want}" in:\n${out}`);
    if (!out.includes('pi 1, vibe 2,'))
      throw new Error(`not one Pi session, from its default store, and two of Vibe's:\n${out}`);
    if (!run({ VIBE_HOME: '~/none' }).includes('vibe 0,')) throw new Error('retro read ~/.vibe with VIBE_HOME set');
    if (!out.includes('qwen 5)')) throw new Error(`Qwen's sessions not counted as five:\n${out}`);
    if (!out.includes('2 sessions (qwen) · shell sleep')) throw new Error(`Qwen's timeouts not grouped:\n${out}`);
    if (!out.includes('2 sessions (qwen) · shell curl')) throw new Error(`Qwen's blocked calls not grouped:\n${out}`);
    const unread = `skipped, could not be read: claude 1, codex 1, pi 1, vibe 9, qwen 3${sqlite ? ', zcode 1' : ''}\n`;
    if (!out.includes(unread) || (sqlite && !out.includes('zcode: a session could not be read (')))
      throw new Error(`unreadable transcripts not reported:\n${out}`);
    // A window of exactly the readable sessions still holds them all.
    const readable = out.match(/· (\d+) sessions/)[1];
    if (!retro(readable).includes(want)) throw new Error('unreadable transcripts took places in the window');
    if (!run({ QWEN_HOME: '~/none' }).includes('qwen 0)')) throw new Error('retro read ~/.qwen with QWEN_HOME set');
    if (!run({ QWEN_HOME: '~/none', QWEN_RUNTIME_DIR: '~/qwen-run' }).includes('qwen 1)'))
      throw new Error("retro did not prefer Qwen's QWEN_RUNTIME_DIR");
    // The other folder's two project sessions join the `git` group whichever shell ran it; p4 stays out.
    const wantOther = sqlite
      ? '1. 13 sessions (claude, codex, pi, qwen, vibe, zcode) · shell git'
      : '1. 12 sessions (claude, codex, pi, qwen, vibe) · shell git';
    for (const [name, value] of [
      ['PI_CODING_AGENT_SESSION_DIR', '~/pi-agent/sessions'],
      ['PI_CODING_AGENT_DIR', '~/pi-agent'],
    ]) {
      const piOut = run({ [name]: value });
      if (!piOut.includes('pi 2,') || !piOut.includes(wantOther))
        throw new Error(`no "${wantOther}" from ${name}=${value}:\n${piOut}`);
      if (/npm|SECRET|shell node/.test(piOut))
        throw new Error(`Pi: other project, prompt text or a passing step in:\n${piOut}`);
    }
    if (!out.includes('denied by the Claude Code auto mode classifier.') || !out.includes('has been denied.'))
      throw new Error(`Claude Code's blocked calls not grouped:\n${out}`);
    if (!out.includes('2 sessions (codex) · apply_patch'))
      throw new Error(`Codex script failures not counted:\n${out}`);
    if (!sqlite && !out.includes('zcode: skipped')) throw new Error(`no ZCode skip note in:\n${out}`);
    if (/npm|SECRET|shell node/.test(out))
      throw new Error(`one-off, other project, prompt text or a passing step in:\n${out}`);
    const everything = retro('all');
    if (!everything.includes('2 sessions (claude) · shell npm'))
      throw new Error('`all` did not count the other project');
    // v1, v2, v4 and the one without a folder: the damaged ones stay out of `all` too.
    if (!everything.includes('vibe 4,')) throw new Error(`\`all\` counted a damaged Vibe session:\n${everything}`);
    // Without a project to match, only their names keep the ledger and the archive's index out: sessions 1 to 6.
    if (!everything.includes('qwen 6)'))
      throw new Error(`\`all\` took a Qwen ledger or index for a session:\n${everything}`);
    const newest = retro('1');
    if (!newest.includes('no failure recurs')) throw new Error('a 1-session window still found a recurring failure');
    if (!newest.includes('pi 1, vibe 0,'))
      throw new Error(`the window did not start at the newest session:\n${newest}`);
    if (!retro('100000000d').includes('· shell git')) throw new Error('a huge window failed');
    const ins = retro('insights');
    if (!ins.includes("- Use `gh` with '--repo'") || !ins.includes('wrong_approach: 1 sessions · tried X'))
      throw new Error(`insights not read:\n${ins}`);
    if (files() !== before) throw new Error('retro wrote files');
    fs.rmSync(path.join(tmp, '.claude/usage-data/report.html'));
    const noReport = retro('insights');
    if (!noReport.includes('run /insights first') || !noReport.includes('· shell git'))
      throw new Error(`no report: missing the "run /insights first" note or the transcript pass:\n${noReport}`);
    if (sqlite) {
      for (const f of tree(path.dirname(dbFile))) fs.rmSync(f);
      fs.writeFileSync(dbFile, 'not a database');
      const broken = retro();
      if (
        !broken.includes('zcode: skipped, its store could not be read') ||
        !broken.includes('11 sessions (claude, codex, pi, qwen, vibe)')
      )
        throw new Error(`a broken ZCode store stopped the other harnesses:\n${broken}`);
    }
  } catch (e) {
    fail(`retro: ${e.message}`);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

// xreview's runner against fake programs on a PATH of its own: `claude`, `codex` and `pi` are shims of one fake
// (a .cmd on Windows, so the shell path runs), `vibe` is missing. The fake's behavior is its model's name.
{
  const tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'braid-run-')));
  const win = process.platform === 'win32';
  const sleep = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
  const alive = (pid) => {
    try {
      process.kill(pid, 0);
      return true;
    } catch {
      return false;
    }
  };
  const waitFor = (cond, what) => {
    for (let i = 0; i < 150 && !cond(); i++) sleep(100);
    if (!cond()) throw new Error(`timed out waiting for ${what}`);
  };
  try {
    const bin = path.join(tmp, 'bin');
    const log = path.join(tmp, 'log');
    const repo = path.join(tmp, 'repo');
    for (const d of [bin, log, repo]) fs.mkdirSync(d);
    fs.writeFileSync(
      path.join(bin, 'fake.cjs'),
      `const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');
const [name, ...args] = process.argv.slice(2);
const log = process.env.FAKE_LOG;
const model = args[args.findIndex((a) => a === '--model' || a === '-m') + 1];
const stdin = fs.readFileSync(0, 'utf8');
const result = stdin.trim().split('this path: ')[1];
fs.appendFileSync(path.join(log, 'calls'), \`start \${name} \${args.join(' ')} | \${stdin}\`);
const ok = () => fs.writeFileSync(result, 'LOW PLAUSIBLE a.txt:1: nit.\\nVerdict: SIGN OFF\\n');
if (model === 'fail') {
  console.error('boom');
  process.exit(3);
} else if (model === 'noverdict') fs.writeFileSync(result, 'HIGH CONFIRMED half a rep');
else if (model === 'hang') {
  const child = spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], { stdio: 'ignore' });
  fs.writeFileSync(path.join(log, 'hang.pids'), \`\${process.pid} \${child.pid}\`);
  setInterval(() => {}, 1000);
} else if (model === 'mess') {
  require(path.join(log, 'mess.cjs'));
  ok();
} else if (model === 'killed') {
  ok();
  process.kill(process.pid, 'SIGKILL');
} else if (model === 'stray') {
  ok();
  spawn(process.execPath, ['-e', 'setTimeout(() => {}, 4000)'], { detached: true, stdio: ['ignore', 'inherit', 'inherit'] }).unref();
} else if (model !== 'nofile')
  setTimeout(() => {
    ok();
    fs.appendFileSync(path.join(log, 'calls'), \`end \${name}\\n\`);
  }, 400);
`,
    );
    for (const name of ['claude', 'codex', 'pi']) {
      if (win) fs.writeFileSync(path.join(bin, `${name}.cmd`), `@"${process.execPath}" "%~dp0fake.cjs" ${name} %*\r\n`);
      else
        fs.writeFileSync(
          path.join(bin, name),
          `#!/bin/sh\nexec "${process.execPath}" "$(dirname "$0")/fake.cjs" ${name} "$@"\n`,
          {
            mode: 0o755,
          },
        );
    }
    const gitDir = (process.env.PATH || '')
      .split(path.delimiter)
      .find((d) => fs.existsSync(path.join(d, win ? 'git.exe' : 'git')));
    const env = {
      ...process.env,
      PATH: [bin, gitDir, win && path.join(process.env.SystemRoot, 'System32')].filter(Boolean).join(path.delimiter),
      FAKE_LOG: log,
      GIT_AUTHOR_NAME: 't',
      GIT_AUTHOR_EMAIL: 't@example.invalid',
      GIT_COMMITTER_NAME: 't',
      GIT_COMMITTER_EMAIL: 't@example.invalid',
      GIT_CONFIG_GLOBAL: path.join(tmp, 'gitconfig'),
      CODEX_HOME: path.join(tmp, 'codexhome'),
    };
    const { spawnSync } = require('node:child_process');
    const git = (...args) => execFileSync('git', args, { cwd: repo, env, stdio: 'pipe' }).toString();
    const put = (p, text) => {
      fs.mkdirSync(path.dirname(path.join(repo, p)), { recursive: true });
      fs.writeFileSync(path.join(repo, p), text);
    };
    const review = 'braid/reviews/2026-11-02-diff';
    for (const f of ['a.txt', 'b.txt', 'c.txt', `${review}/prompt.md`, 'braid/reviews/50%&done/prompt.md'])
      put(f, 'one\n');
    put('.gitignore', 'braid/reviews/\n');
    git('init', '-q', '-b', 'main');
    git('add', '-A');
    git('commit', '-qm', 'init');
    const runner = path.join(root, 'skills', 'xreview', 'run.cjs');
    const run = (args, extra = {}) => {
      const r = spawnSync(process.execPath, [runner, ...args], {
        cwd: repo,
        env: { ...env, ...extra },
        encoding: 'utf8',
      });
      return { code: r.status, out: r.stdout + r.stderr };
    };
    const calls = () =>
      fs.existsSync(path.join(log, 'calls')) ? fs.readFileSync(path.join(log, 'calls'), 'utf8') : '';
    const files = (d = review) => fs.readdirSync(path.join(repo, d)).sort().join(' ');
    const expect = (cond, msg, r) => {
      if (!cond) throw new Error(`${msg}${r ? `:\n${r.out}` : ''}`);
    };

    let r = run(['--list']);
    expect(r.out.trim().split(/\s+/).join(' ') === 'claude codex pi', '--list should name the three shims', r);

    // Nothing starts on an entry or a folder the runner won't pass on.
    for (const [args, says] of [
      [[review, '1', 'codex,gemini'], 'unknown reviewer'],
      [[review, '1', 'codex,vibe'], 'not installed'],
      [[review, '1', 'codex,glm'], 'no zai profile'],
      [[review, '1', 'pi:'], 'a model is'],
      [[review, '1', 'pi:a&b'], 'a model is'],
      [[review, '1', 'pi:-x'], 'a model is'],
      [['braid/reviews/50%&done', '1', 'codex'], "can't fan out"],
    ]) {
      r = run(args);
      expect(r.code === 2 && r.out.includes(says) && !calls(), `${args.join(' ')} should start nothing`, r);
    }

    // A live marker starts nothing; a dead one is ignored and replaced.
    const marker = path.join(repo, review, 'fanout-1.json');
    const marks = () => fs.readdirSync(path.join(repo, review)).filter((f) => f.startsWith('fanout-'));
    fs.writeFileSync(marker, JSON.stringify({ pids: [process.pid] }));
    r = run([review, '1', 'codex']);
    expect(r.code === 2 && r.out.includes('still running') && !calls(), 'a live marker should start nothing', r);
    r = run(['--running', review]);
    expect(r.code === 0 && r.out.includes('fanout-1.json'), '--running should exit 0 and name a live marker', r);
    fs.writeFileSync(marker, JSON.stringify({ pids: [spawnSync(process.execPath, ['-e', '']).pid] }));
    expect(run(['--running', review]).code === 1, '--running should exit 1 on a dead marker');
    r = run(['--running', 'diff']);
    expect(r.code === 2 && r.out.includes('no prompt.md'), '--running should refuse a folder it cannot find', r);
    // A runner given the pid of a killed one, whose program still runs: the marker it finds under its own name
    // stops it and stays. The runner is loaded into a process that has planted that marker first.
    const own = spawnSync(
      process.execPath,
      [
        '-e',
        `require('node:fs').writeFileSync(${JSON.stringify(path.join(repo, review))} + '/fanout-' + process.pid + '.json', JSON.stringify({ pids: [process.pid, ${process.pid}] })); process.argv = [process.argv[0], ${JSON.stringify(runner)}, ${JSON.stringify(review)}, '1', 'codex']; require(${JSON.stringify(runner)});`,
      ],
      { cwd: repo, env, encoding: 'utf8' },
    );
    expect(
      own.status === 2 && own.stderr.includes('still running') && !calls() && marks().length === 2,
      `a live marker under the runner's own pid should start nothing and stay:\n${own.stdout}${own.stderr}`,
    );
    for (const f of marks()) if (f !== 'fanout-1.json') fs.rmSync(path.join(repo, review, f));

    // Round 1: two succeed side by side, one fails, one leaves no file, one leaves half a report.
    r = run([review, '1', ' claude , codex', 'pi:fail,pi:nofile,claude:noverdict']);
    expect(r.code === 0, 'round 1 should exit 0', r);
    for (const line of [
      `claude: Verdict: SIGN OFF ${review}/r1-claude.md`,
      `codex: Verdict: SIGN OFF ${review}/r1-codex.md`,
      'pi:fail: failed (exit 3), no result file. Last output: boom',
      'pi:nofile: no result file',
      `claude:noverdict: incomplete result file ${review}/r1-claude-noverdict.md`,
      'No leftovers found.',
      'not a guarantee',
    ])
      expect(r.out.includes(line), `round 1 should print "${line}"`, r);
    const order = calls().split('\n');
    expect(
      order.findIndex((l) => l.startsWith('end ')) > order.findIndex((l) => l.startsWith('start codex')),
      'programs should start at once',
      r,
    );
    expect(
      calls().includes(
        `| Read ${review}/prompt.md and do what it says. Write your report to exactly this path: ${review}/r1-codex.md`,
      ),
      'the hand-off line should give both relative paths',
      r,
    );
    expect(!marks().length, 'no marker should be left after a run, the dead one included');

    // Round 2: one program twice with two models, the same entry twice, a colon in the model, a taken path.
    put(`${review}/R2-Codex.md`, 'taken\n');
    // glm is Codex on a zai profile, which this machine now has: listed, and started beside plain Codex.
    fs.mkdirSync(path.join(tmp, 'codexhome'));
    fs.writeFileSync(path.join(tmp, 'codexhome', 'zai.config.toml'), '');
    expect(run(['--list']).out.includes('glm'), '--list should name glm once Codex has a zai profile');
    r = run([review, '2', 'pi:m1,pi:m2,codex,codex,pi:zai/glm-5.3:high,codex:_m,glm,glm:glm-5.3-flash']);
    for (const argv of [
      'start codex exec --approve-for-me - |',
      'start codex exec -p zai --approve-for-me - |',
      'start codex exec -p zai --approve-for-me -m glm-5.3-flash - |',
    ])
      expect(calls().includes(argv), `round 2 should run "${argv}"`, r);
    expect(files().includes('r2-glm.md') && files().includes('r2-glm-glm-5.3-flash.md'), 'glm names its own files', r);
    for (const f of ['r2-pi-m1.md', 'r2-pi-m2.md', 'r2-codex-2.md', 'r2-codex-3.md', 'r2-pi-zai-glm-5.3-high.md'])
      expect(files().includes(f), `round 2 should write ${f}`, r);
    expect(calls().includes('--model zai/glm-5.3:high'), 'a model keeps its colon', r);
    expect(calls().includes('-m _m -'), 'a model may start with any allowed character but a dash', r);

    // Every program failing: nobody reported.
    r = run([review, '5', 'pi:fail,pi:fail']);
    expect(r.code === 1 && r.out.includes('No reviewer reported'), 'all failing should exit 1', r);

    // A program ended by a signal is said to be, its finished report still counted. Windows reports no signal.
    if (!win) {
      r = run([review, '5', 'codex:killed']);
      expect(r.out.includes('codex:killed: killed (SIGKILL), Verdict: SIGN OFF'), 'a signal should be named', r);
    }

    // A program that exits leaving a child on its output pipes (for 4 s) doesn't hold the runner up. Timed
    // against a plain run on this machine, since a fan-out alone can take seconds on Windows.
    let t1 = Date.now();
    run([review, '5', 'codex']);
    const plain = Date.now() - t1;
    t1 = Date.now();
    r = run([review, '5', 'codex:stray']);
    expect(
      r.out.includes('codex:stray: Verdict: SIGN OFF') && Date.now() - t1 < plain + 2000,
      `a stray child held the runner (a plain run took ${plain} ms)`,
      r,
    );

    // Two fan-outs started at once on one review, over a dead marker: at most one starts, and no report is
    // written twice. (Each may see the other and both start nothing.)
    fs.writeFileSync(marker, JSON.stringify({ pids: [spawnSync(process.execPath, ['-e', '']).pid] }));
    execFileSync(
      process.execPath,
      [
        '-e',
        `for (const _ of [1, 2]) require('node:child_process').spawn(process.execPath, ${JSON.stringify([runner, review, '6', 'codex'])}, { detached: true, stdio: 'ignore' }).unref();`,
      ],
      { cwd: repo, env },
    );
    sleep(1500);
    waitFor(() => !marks().length, 'the two fan-outs to end');
    expect(calls().split('/r6-codex').length <= 2, `two fan-outs at once started two programs:\n${calls()}`);

    // Windows: a same-named file in the tree under review must not stand in for the reviewer on PATH.
    if (win) {
      put('pi.bat', '@echo impostor\r\n@exit /b 9\r\n');
      const bare = Object.fromEntries(
        Object.entries(env).filter(([k]) => k.toLowerCase() !== 'nodefaultcurrentdirectoryinexepath'),
      );
      const out = spawnSync(process.execPath, [runner, review, '7', 'pi'], { cwd: repo, env: bare, encoding: 'utf8' });
      expect(out.stdout.includes('pi: Verdict: SIGN OFF'), `a pi.bat in the tree ran as the reviewer:\n${out.stdout}`);
      fs.rmSync(path.join(repo, 'pi.bat'));
      // A program that is an .exe, as claude and codex are, through the wrapper's other branch: a copy of
      // node.exe as codex.exe, which runs the script `exec` at the repo's root for `codex exec ... -`.
      const exeBin = path.join(tmp, 'exebin');
      fs.mkdirSync(exeBin);
      fs.copyFileSync(process.execPath, path.join(exeBin, 'codex.exe'));
      put(
        'exec',
        "const r = require('node:fs').readFileSync(0, 'utf8').trim().split('this path: ')[1];\nrequire('node:fs').writeFileSync(r, 'Verdict: SIGN OFF\\n');\nprocess.exit(4);\n",
      );
      r = run([review, '10', 'codex'], { PATH: [exeBin, env.PATH].join(path.delimiter) });
      expect(r.out.includes(`codex: failed (exit 4), Verdict: SIGN OFF ${review}/r10-codex.md`), 'an .exe reviewer', r);
      fs.rmSync(path.join(repo, 'exec'));
    }

    // A program past the limit is stopped with its child, and nobody reported.
    const t0 = Date.now();
    r = run([review, '3', 'codex:hang'], { BRAID_XREVIEW_LIMIT_MS: '1500' });
    const hung = () => fs.readFileSync(path.join(log, 'hang.pids'), 'utf8').split(' ').map(Number);
    expect(
      r.code === 1 && r.out.includes('stopped at the limit') && r.out.includes('No reviewer reported'),
      'the limit should stop a program',
      r,
    );
    expect(Date.now() - t0 < 20000, 'the runner should exit near the limit');
    waitFor(() => !hung().some(alive), "the stopped program's tree to go");

    // The runner killed outright: its program runs on and the marker stays live. Started through a launcher that
    // exits, so the runner is nobody's unreaped child here.
    const launch = () => {
      fs.rmSync(path.join(log, 'hang.pids'), { force: true });
      const pid = Number(
        execFileSync(
          process.execPath,
          [
            '-e',
            `const c = require('node:child_process').spawn(process.execPath, ${JSON.stringify([runner, review, '3', 'codex:hang'])}, { detached: true, stdio: 'ignore' }); console.log(c.pid); c.unref();`,
          ],
          { cwd: repo, env },
        ),
      );
      waitFor(
        () =>
          fs.existsSync(path.join(log, 'hang.pids')) &&
          marks().some((f) => fs.readFileSync(path.join(repo, review, f), 'utf8').includes(',')),
        'the fan-out to start',
      );
      return pid;
    };
    process.kill(launch(), 'SIGKILL');
    sleep(300);
    expect(hung().every(alive), 'a killed runner should leave its program running');
    expect(run(['--running', review]).code === 0, 'the marker should stay live while a program runs');
    for (const pid of hung()) process.kill(pid, 'SIGKILL');
    waitFor(() => run(['--running', review]).code === 1, 'the marker to go dead');
    for (const f of marks()) fs.rmSync(path.join(repo, review, f));
    // Told to stop, the runner takes the tree along. Windows has no terminate signal to send.
    if (!win) {
      process.kill(launch(), 'SIGTERM');
      waitFor(() => !hung().some(alive) && !marks().length, 'a terminated runner to stop its programs');
    }

    // Leftovers, each one named; nothing undone.
    fs.writeFileSync(
      path.join(log, 'mess.cjs'),
      `const fs = require('node:fs');
const git = (...a) => require('node:child_process').execFileSync(process.env.FAKE_GIT, a, { stdio: 'pipe' });
fs.writeFileSync('a.txt', 'stashed\\n');
git('stash');
fs.writeFileSync('a.txt', 'edited\\n');
fs.writeFileSync('stray.txt', 'x');
git('commit', '--allow-empty', '-qm', 'moved');
git('branch', 'left');
git('worktree', 'add', '-q', '../wt', '-b', 'wtb');
fs.writeFileSync('.git/hooks/pre-commit', 'x');
git('config', '--local', 'x.y', 'z');
fs.writeFileSync('b.txt', 'staged\\n');
git('add', 'b.txt');
git('update-index', '--assume-unchanged', 'c.txt');
fs.writeFileSync('c.txt', 'hidden\\n');
fs.appendFileSync('.git/info/exclude', 'unseen.txt\\n');
fs.writeFileSync('${review}/prompt.md', 'edited\\n');
fs.writeFileSync('${review}/r4-extra.md', 'Verdict: SIGN OFF\\n');
fs.writeFileSync('${review}/fanout-99.json', '{"pids":[]}');
fs.writeFileSync('.git/index.lock', '');
`,
    );
    // A git in the tree under review (on Windows, Node itself, which fails on git's arguments) must not stand
    // in for git on PATH, or the leftovers below go unseen: not through a relative PATH entry, and on Windows
    // not through older Node's look in the current directory, also when a git shim comes earlier on PATH.
    if (win) {
      fs.copyFileSync(process.execPath, path.join(repo, 'git.exe'));
      fs.writeFileSync(path.join(bin, 'git.cmd'), '@exit /b 99\r\n');
    } else fs.writeFileSync(path.join(repo, 'git'), '#!/bin/sh\nexit 1\n', { mode: 0o755 });
    r = run([review, '4', 'claude:mess'], {
      FAKE_GIT: path.join(gitDir, win ? 'git.exe' : 'git'),
      PATH: `.${path.delimiter}${env.PATH}`,
    });
    for (const line of [
      'file: a.txt (git status M)',
      'file: stray.txt (git status ??)',
      'checked-out commit (changed)',
      'ref: refs/heads/left (new)',
      'ref: refs/stash (new)',
      'wt (new)',
      'git hook: pre-commit (new)',
      'local git config (changed)',
      'index: b.txt (changed)',
      'index flags: c.txt (changed)',
      'local exclude file (changed)',
      'git index lock (new)',
      `review folder: ${review}/prompt.md (changed)`,
      `review folder: ${review}/r4-extra.md (new)`,
    ])
      expect(r.out.includes(line), `a leftover should be named: "${line}"`, r);
    expect(!r.out.includes('r4-claude-mess.md ('), 'an assigned result file is not a leftover', r);
    expect(
      r.out.includes(`review folder: ${review}/fanout-99.json (new)`),
      "only the runner's own marker is left out",
      r,
    );
    expect(fs.existsSync(path.join(repo, 'stray.txt')), 'the runner should undo nothing');
    // A conflicted file has an index entry per stage: a change to the first alone is named.
    fs.rmSync(path.join(repo, '.git', 'index.lock'));
    const realGit = path.join(gitDir, win ? 'git.exe' : 'git');
    const blob = (text) =>
      execFileSync(realGit, ['hash-object', '-w', '--stdin'], { cwd: repo, env, input: text }).toString().trim();
    execFileSync(realGit, ['update-index', '--index-info'], {
      cwd: repo,
      env,
      input: [1, 2, 3].map((n) => `100644 ${blob(`${n}\n`)} ${n}\tconflict.txt\n`).join(''),
    });
    fs.writeFileSync(
      path.join(log, 'mess.cjs'),
      `require('node:child_process').execFileSync(process.env.FAKE_GIT, ['update-index', '--index-info'], { input: '100644 ${blob('other\n')} 1\\tconflict.txt\\n' });\n`,
    );
    r = run([review, '11', 'claude:mess'], { FAKE_GIT: realGit });
    expect(r.out.includes('index: conflict.txt (changed)'), 'a changed conflict stage should be named', r);
    // A repository git can't read, and on Windows no git.exe on PATH (only the shim): not compared, and said.
    r = run([review, '8', 'codex'], { GIT_DIR: path.join(tmp, 'nowhere') });
    expect(r.code === 0 && r.out.includes('git could not read it'), 'an unreadable repository should be said', r);
    if (win) {
      r = run([review, '9', 'codex'], { PATH: [bin, path.join(process.env.SystemRoot, 'System32')].join(';') });
      expect(r.code === 0 && r.out.includes('(no git on PATH)'), 'a missing git.exe should be said', r);
    }
  } catch (e) {
    fail(`xreview runner: ${e.message}`);
  } finally {
    // A failure above may leave the hanging fake running, which holds the folder on Windows.
    try {
      for (const pid of fs.readFileSync(path.join(tmp, 'log', 'hang.pids'), 'utf8').split(' '))
        process.kill(Number(pid));
    } catch {}
    // A stray child may still hold it; that must not hide the failures above behind a stack trace.
    try {
      fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
    } catch (e) {
      console.warn(`xreview runner: left ${tmp} (${e.code})`);
    }
  }
}

// Always-on budget: worst-case session injection + model-invocable skill descriptions, bytes/4.
for (const dir of skillDirs) {
  const fm = exists(`skills/${dir}/SKILL.md`) && frontmatter(read(`skills/${dir}/SKILL.md`));
  if (fm && fm['disable-model-invocation'] !== 'true') alwaysOn += (fm.name + fm.description).length;
}
const tokens = Math.round(alwaysOn / 4);
if (tokens > 2500) fail(`always-on budget ~${tokens} tokens > 2500`);
// ponytail's worst case at the UPSTREAM.md pin, same bytes/4: its ultra-level core as its hook injects it, its map at
// the cap (2,000 ASCII bytes plus header and overflow line; it caps characters, braid caps bytes) and its model-invocable skill descriptions. Re-measure on
// every ponytail sync (UPSTREAM.md); braid stays within ~300 tokens of it (AGENTS.md, ADR 0012).
const PONYTAIL_ALWAYS_ON = 1678;
if (tokens > PONYTAIL_ALWAYS_ON + 300)
  fail(`always-on ~${tokens} tokens > ponytail's ~${PONYTAIL_ALWAYS_ON} + 300 (re-measure it if ponytail moved)`);

// Stub gh in a child so the drift check stays offline and cannot affect later checks.
for (const count of [299, 300]) {
  const out = execFileSync(process.execPath, [
    '-e',
    `
    const files = Array(${count}).fill({ name: 'other' });
    files[0] = { name: 'SKILL.md', status: 'modified', add: 0, del: 0 };
    require('node:child_process').execFileSync = (_, args) => {
      if (args[1] !== 'graphql') return JSON.stringify({ ahead: 1, tip: 'abcdef123456', files });
      const oid = args.includes('new=abcdef123456:agents/openai.yaml') ? 'changed' : 'same';
      return JSON.stringify({ data: { repository: { before: { oid: 'same' }, after: { oid } } } });
    };
    const script = process.argv[1];
    process.argv.length = 2;
    process.argv.push('humanizer');
    require(script);`,
    path.join(root, 'scripts', 'upstream.cjs'),
  ]).toString();
  const expected = count === 299 ? 'modified SKILL.md' : 'changed: SKILL.md, agents/openai.yaml';
  if (!out.includes(expected)) fail(`upstream: lost a tracked change at ${count} files: ${out}`);
}

// UPSTREAM.md: one row per skill; vendored ones carry their LICENSE, based and derived ones' upstream
// notice (copyright line and permission text, not just a link) is in THIRD-PARTY-NOTICES.
const notices = exists('THIRD-PARTY-NOTICES') ? read('THIRD-PARTY-NOTICES').split(/^---$/m) : [];
const hasNotice = (repo) =>
  notices.some(
    (s) =>
      s.includes(`https://github.com/${repo}`) &&
      /^Copyright \(c\) \d{4} \S/m.test(s) &&
      s.includes('Permission is hereby granted'),
  );
const rows = read('UPSTREAM.md')
  .split(/\r?\n/)
  .filter((l) => /^\|\s*`?[a-z0-9]/.test(l));
const rowSkills = rows.map((r) => r.split('|')[1].trim().replace(/`/g, ''));
for (const dir of skillDirs) if (!rowSkills.includes(dir)) fail(`UPSTREAM.md: no row for skills/${dir}`);
for (const row of rows) {
  const [skill, kind, repo] = row
    .split('|')
    .slice(1)
    .map((c) => c.trim().replace(/`/g, ''));
  if ((kind === 'based' || kind === 'derived') && !hasNotice(repo))
    fail(`THIRD-PARTY-NOTICES: ${kind} on ${repo} but carries no copyright notice for it`);
  if (!exists(`skills/${skill}/SKILL.md`)) fail(`UPSTREAM.md: skills/${skill} does not exist`);
  if (!['vendored', 'based', 'derived', 'clean-room'].includes(kind))
    fail(`UPSTREAM.md: ${skill} has unknown kind "${kind}"`);
  if (kind === 'vendored' && !exists(`skills/${skill}/LICENSE`)) fail(`skills/${skill}: vendored without LICENSE`);
  // braid's own skills stay small: each markdown file, nested ones too, ≤ ~2k tokens. And none matches the pattern Qwen Code rewrites to
  // `.qwen/` in the Markdown it installs, which would send its users to the wrong file.
  if (kind !== 'vendored' && exists(`skills/${skill}`)) {
    for (const file of tree(path.join(root, 'skills', skill)).filter((p) => p.endsWith('.md'))) {
      const f = path.relative(root, file).replaceAll('\\', '/');
      const text = read(f);
      const size = Buffer.byteLength(text);
      if (size > 8000) fail(`${f}: ${size} bytes > 8000 (~2k tokens)`);
      const claude = text.match(/(\$\{?HOME\}?\/|~\/)?\.claude(\/|$)/);
      if (claude) fail(`${f}: "${claude[0]}", which Qwen Code rewrites; write the folder without a slash`);
    }
  }
}

// Pi's extension, driven by a stub `pi` as Pi drives it, spawning the real hook. Last, because it sets
// process.env for the hook it spawns.
const piCheck = (async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'braid-pi-'));
  // `~` must expand to the home folder, as Pi expands it. Mixed case: Windows env lookups ignore case.
  const env = {
    HOME: path.join(tmp, 'home'),
    USERPROFILE: path.join(tmp, 'home'),
    PI_CODING_AGENT_DIR: '~/pi',
    Claude_Plugin_Data: path.join(tmp, 'claude'),
    ZCODE_PLUGIN_DATA: path.join(tmp, 'zcode'),
  };
  const saved = Object.fromEntries(Object.keys(env).map((k) => [k, process.env[k]]));
  const expect = (cond, msg) => {
    if (!cond) fail(`pi extension: ${msg}`);
  };
  // Pi's side, stubbed: a nextTurn message joins the next run; a steer or followUp would join the run streaming now.
  const load = (file) => {
    const on = {};
    let nextTurn = [];
    const queued = [];
    const pi = {
      on: (name, fn) => (on[name] = fn),
      sendMessage: (m, o) => (o?.deliverAs === 'nextTurn' ? nextTurn : queued).push(m.content),
    };
    require(file)(pi);
    const ctx = { cwd: tmp, sessionManager: { getSessionId: () => 'pi-check' } };
    return {
      queued,
      start: () => on.session_start({ reason: 'startup' }, ctx),
      steer: (text) => on.input({ text, source: 'interactive', streamingBehavior: 'steer' }),
      input: (text, source) => on.input({ text, source }),
      run: async (text) => {
        if (text !== undefined) await on.input({ text, source: 'interactive' });
        const event = { systemPromptOptions: { sections: {} } };
        await on.before_agent_start(event);
        const message = nextTurn.join('\n');
        nextTurn = [];
        return { section: event.systemPromptOptions.sections.braid || '', message };
      },
    };
  };
  const cwd = process.cwd();
  try {
    Object.assign(process.env, env);
    // From inside tmp: an unexpanded `~/pi` (a regression) then lands here, not as a `~` folder in the repo.
    process.chdir(tmp);
    const pi = load(path.join(root, 'extensions', 'braid.js'));
    await pi.start();
    let r = await pi.run();
    expect(r.section.includes('BRAID ACTIVE — level: full') && !r.message, 'no core section at session start');
    r = await pi.run('/skill:braid lite');
    expect(r.section.includes('level: lite') && r.message.startsWith('BRAID LEVEL: lite'), 'level switch not applied');
    expect(
      fs.existsSync(path.join(tmp, 'home', 'pi', 'braid', 'sessions', 'pi-check.json')) &&
        !fs.existsSync(env.Claude_Plugin_Data) &&
        !fs.existsSync(env.ZCODE_PLUGIN_DATA),
      "state not kept in Pi's agent folder",
    );
    r = await pi.run('/skill:adhd');
    expect(r.section.includes('ADHD MODE ACTIVE') && r.message === 'BRAID ADHD MODE: on', 'ADHD on not in the section');
    r = await pi.run('normal mode');
    expect(!r.section.includes('ADHD MODE ACTIVE'), 'ADHD still in the section after "normal mode"');
    // A command steered into a streaming run: confirmed and applied from the next run, costing no turn of its own.
    await pi.steer('stop braid');
    r = await pi.run();
    expect(
      !pi.queued.length && !r.section && r.message === 'BRAID OFF for this session.',
      'steered command not applied and confirmed at the next run, or steered on its own',
    );
    r = await pi.run('/skill:braid');
    expect(
      r.section.includes('level: full') && r.message === 'BRAID ACTIVE — level: full',
      'coming back on: no section, or the core repeated as a message',
    );
    // Another extension's sendUserMessage isn't the user: it can't switch braid off.
    await pi.input('stop braid', 'extension');
    r = await pi.run();
    expect(r.section.includes('level: full') && !r.message, 'a message from another extension ran a braid command');
    // A hook whose output can't be read, or isn't text, injects nothing and throws nothing.
    for (const out of ['{', '{"hookSpecificOutput":{"additionalContext":5}}']) {
      const broken = fs.mkdtempSync(path.join(tmp, 'broken-'));
      fs.mkdirSync(path.join(broken, 'hooks'));
      fs.cpSync(path.join(root, 'extensions'), path.join(broken, 'extensions'), { recursive: true });
      fs.writeFileSync(path.join(broken, 'hooks', 'braid.cjs'), `process.stdout.write(${JSON.stringify(out)});`);
      const bad = load(path.join(broken, 'extensions', 'braid.js'));
      await bad.start();
      r = await bad.run('/skill:braid lite');
      expect(!r.section && !r.message, `hook output ${out} injected`);
    }
  } catch (e) {
    fail(`pi extension: ${e.message}`);
  } finally {
    for (const [k, v] of Object.entries(saved)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
    process.chdir(cwd);
    fs.rmSync(tmp, { recursive: true, force: true });
  }
})();

piCheck.then(() => {
  if (errors.length) {
    console.error([...new Set(errors)].map((e) => `✗ ${e}`).join('\n'));
    process.exit(1);
  }
  console.log(
    `✓ ${manifests.length} manifests, ${skillDirs.length} skills, ${rows.length} upstream rows, hook ok, always-on ~${tokens} tokens (ponytail ~${PONYTAIL_ALWAYS_ON})`,
  );
});
