# Working on this repo

This repo is the **mechanism**: a Claude Code plugin that opens agencies. An
**agency** is the instance it produces — a directory of agents somewhere else on
the user's machine, holding their roster, profiles, and memory.

Nothing about anyone's agency belongs in this repo. That is why `roster.yaml`
exists only as a template here: check a real one in and the next person to clone
this inherits someone else's staff. Any new skill has to keep that line —
mechanism here, instance under the agency root.

Note the name collision when reading paths: `CLAUDE.md` at this repo root is
*this* file, for working on the plugin. `templates/agency/CLAUDE.md` is the one
that ends up in a user's agency.

## Layout

```
.claude-plugin/marketplace.json
plugins/agency/
  .claude-plugin/plugin.json
  skills/open/SKILL.md         the interview
  skills/hire/SKILL.md         the interview for a second seat
  skills/audit/SKILL.md        the comparison against an agency already open
  skills/intern/SKILL.md       starting a one-job session that is not a seat
  skills/tidy/SKILL.md         trimming a seat's STATE.md back to what is open
  skills/console/SKILL.md      beta: an agent's page on the agency's console
  hooks/hooks.json             the session-start check on a seat's STATE.md
  scripts/agency-init.sh       the deterministic scaffold
  scripts/agency-hire.sh       the same, for hiring into an open agency
  scripts/agency-audit.sh      root, roster, base revision, and applying a patch
  scripts/agency-intern.sh     the launch, for an intern
  scripts/agency-state.sh      a seat's STATE.md: the check, its sizes, the archive
  scripts/agency-console-render.py   a console page from a template plus the core
  scripts/agency-console-hook.py     the hook the console needs, run by the person
  scripts/console-core/        the wiring put into every console page at render
  templates/agency/            shared CLAUDE.md, roster.yaml
  templates/agent/             profile, STATE.md, settings.json
  templates/jd/ea.md           default executive-assistant job description
  templates/console/           the console page and an agent's page: the look only
```

## Where a rule belongs

An agency has three layers of instruction, and every layer is loaded from a
different place. Putting a rule in the wrong one is the easiest mistake to make
here, because the result still works — it is just duplicated, or invisible.

| Layer | File | Holds |
| ----- | ---- | ----- |
| Agency | `<agency>/CLAUDE.md` | Anything true for every agent: how agents deal with each other, where state lives, how to reach a session |
| Agent | `<agency>/agents/<name>/CLAUDE.md` | Only what is specific to that role — what it owns, what it decides |
| Permissions | `<agency>/agents/<name>/.claude/settings.json` | What that agent may do without asking |

Claude Code reads `CLAUDE.md` from the working directory *and* every parent, so
an agent already carries the agency layer. Restating an agency-wide rule inside
a role's profile or job description is duplication, not emphasis — cut it and
let the inheritance do the work. Permissions are not prose: a limit stated only
in a profile is a suggestion, while one in `settings.json` is enforced.

## Claude Code behaviour this depends on

Verified on macOS. Each of these shapes a design decision, and guessing at them
produces something that looks right and is not.

- **`CLAUDE.md` is inherited from parent directories.** This is what makes the
  three-layer split work at all.
- **A session outside the agency loads its `CLAUDE.md` only through
  `--add-dir` plus `--settings`.** `--add-dir <root>` gives access but loads
  nothing; `CLAUDE_CODE_ADDITIONAL_DIRECTORIES_CLAUDE_MD=1` makes it load the
  file, and for a `--bg` session that setting must travel in
  `--settings '{"env":{...}}'` — exported in the launching shell it never
  arrives, since the background service starts the session. Measured on 2.1.309
  with throwaway sessions asked, without tools, to quote the agency file.
  `--append-system-prompt-file` delivers the text too, but as system prompt
  rather than as a `CLAUDE.md`. This is what lets an intern work in a
  repository and still know the office.
- **`--session-id` must be a UUID.** `claude --session-id agency-ea` fails with
  `Invalid session ID. Must be a valid UUID.` Agent names cannot be session ids.
- **Agents run in the background, and only there.** `--bg` makes a session that
  `claude agents` lists and `claude attach <id>` opens interactively, so the
  foreground buys nothing and is not a second supported path.
- **`--bg` assigns its own session id and ignores `--session-id`**, warning
  `--bg manages the session id`. An id therefore cannot be chosen in advance;
  it is read back from `claude agents --json` after launch, matched on the
  agent's directory, and that is what the roster stores.
- **`--continue` does not work with `--bg`.** It exits with `No conversation
  found to continue` and the worker crash-loops. Agents are resumed by id.
- **A background session that is never prompted does not survive.** It writes no
  transcript, drops out of `claude agents`, and its id cannot be resumed — so
  the scaffold sends a first prompt rather than leaving the agent idle. One
  exchange is enough to make the session durable.
- **A session name keeps a combined emoji since Claude Code 2.1.337.** Before
  that U+200D was replaced with a space, so 🧑‍💼 arrived as `🧑 💼`. Names
  survive byte-exact, variation selectors and joiners included, so an agency's
  logoji may be any one emoji; the script rejects only whitespace.
- **An `AskUserQuestion` option carrying a `preview` costs the question its
  `Type something.` row.** The preview switches the prompt to a side-by-side
  layout and the typed-answer row does not come with it, so a question that
  needs a free-typed answer cannot also preview its options. Option count is not
  the constraint — four options and the row coexist.
- **`--name` is remembered by the session, and passing it again forks a copy.**
  It sets the title shown in `claude agents`, and a resumed session comes back
  under the name it was started with. Passing it anyway — or any other flag
  beyond `--bg --resume <full id>` — starts a *copy* under a new id instead of
  resuming: the conversation comes across, whatever harness state the session was
  holding does not, and nothing says so. A new session must be given a name; a
  resume must not. `hire --resume-session` passes one deliberately and forks for
  that reason — taking the agency's name is the point of being hired.
- **A foreground `claude` cannot be launched from inside a tool call.** It wants
  a terminal and a person, so it hangs or returns nothing. Anything an agent is
  told to run must be `--bg` or `-p`.
  Inferred rather than observed — the only line here that is.
- **A stopped session resumed from another directory adopts it.** It takes that
  directory as its working directory and loads the `CLAUDE.md` there *and* in
  every parent, while keeping its whole conversation. This is what lets a
  long-running session be hired into a seat instead of rebuilt.
- **A session running as a background agent cannot be resumed elsewhere.** The
  attempt is refused, naming two ways out: stop it, or `--fork-session` to
  branch a copy. Relocating a live session means stopping it first.
- **`--bg --resume <full id>` resumes in place** — same id, same name, and the
  session's task list comes back with its statuses intact. A new id appears only
  when the launch carries a flag that forks a copy, and a copy starts with an
  empty task list while its conversation looks untouched. So a plain resume needs
  no roster write at all.
- **`--resume` with a shortened id does not resume anything.** It matches nothing
  and waits in the interactive session picker, so from inside a tool call it hangs
  exactly as a foreground `claude` does. Pass the id in full and lowercase, as
  `claude agents --json` prints it.
- **`claude respawn` takes the short id or the full id.** Before 2.1.354 the
  full id answered `No job matching '<id>'`; measured on 2.1.358, both restart
  the session. It restarts the session in place — same id, name and working
  directory, new process — and works on a stopped session as well as a running
  one. Measured on 2.1.281 with throwaway sessions, the conversation intact
  afterwards.
- **`claude stop` keeps the session's background record; `claude rm` deletes
  it.** A stopped session drops out of `claude agents --json`, but its record
  under `~/.claude/jobs/<short id>/` stays, and that record is what `respawn`
  needs — after `rm` it answers `No job matching`. `rm` takes the session's
  scratch folder (`$CLAUDE_JOB_DIR`) with it, but not the transcript:
  `--bg --resume <full id>` still continues the conversation afterwards. A
  session relocated with `--name` leaves its old record behind, stopped, and
  removing it does not touch the copy.
- **A session's working directory is fixed at launch.** `cd` inside a Bash call
  does not change it — the harness resets the shell afterwards — and
  directory-scoped tools resolve against the pinned directory rather than the
  shell's. So `EnterWorktree` fails from a seat whatever repository that seat is
  working on, and `isolation: "worktree"` on a subagent fails the same way, since
  a subagent inherits the parent's pinned directory. Nothing gives a seat an
  isolated checkout automatically: `git worktree add` plus absolute paths is the
  only route, and the background-session instruction to isolate before editing
  resolves through its own last line, "If EnterWorktree fails, continue in place."
- **Entering a git worktree moves a session out of its folder, silently.** It
  lands at the worktree's root rather than the equivalent subdirectory, is not
  re-issued any project instructions, and keeps the ones it read at startup — so
  it goes on behaving as itself while its own `CLAUDE.md` is no longer anywhere a
  session starting there would look. Measured with a seat folder nested in a
  repo: both markers loaded before, neither re-issued after, the seat file left
  in a subdirectory of the new working directory. For an agent that is identity
  loss surfacing a restart later. Exiting repairs it — the working directory is
  restored and the CWD-dependent caches cleared — but exiting is documented as
  user-initiated only ("Do NOT call this proactively"), and a session can end at
  any moment, so the window is not the agent's to close. A worktree made with
  `git worktree add` is outside both tools; `ExitWorktree` is a no-op on one. That
  is why an agent works on a repository by addressing it (`git -C <path>`) rather
  than moving into it.
- **An untrusted workspace ignores `permissions.allow` entries**, warning that it
  did. A freshly scaffolded agent folder is untrusted, so a seat scoped by an
  allow list needs `projects[<dir>].hasTrustDialogAccepted` in `~/.claude.json`.
  `defaultMode` applies either way, and so does `deny` — measured in an untrusted
  repository with `permissions.deny: ["EnterWorktree"]`: the tool is removed from
  the surface entirely rather than refused at call time, `ToolSearch` cannot find
  it, and calling it anyway returns "EnterWorktree is disabled for this session,
  in subagents as well as here". The block reaches subagents; the paired
  `ExitWorktree` is unaffected unless denied in its own right.
- **A `permissions.deny` written to a seat's settings takes effect in a session
  already running.** Measured: after an audit wrote `deny: ["EnterWorktree"]`
  into a live seat, the tool was gone from that session's surface while
  `ExitWorktree` was still findable as a control. Project instructions are not
  live in the same way — a `CLAUDE.md` change waits for a restart. So a settings
  write is not a deferred proposal: it changes what every running agent may do,
  at once.
- **`auto` permission mode is unavailable on Haiku 4.5.** The session falls back
  to manual mode, so a seat written as `auto` is not `auto` on a small model.
- **A `SessionStart` hook's stdout lands in the session's context, and the event
  fires again after every compaction.** This is the only way to tell a seat
  something it did not ask about, and the compaction firing is what reaches a
  seat that never restarts. Measured on 2.1.329 for a start: a throwaway `-p`
  session launched in a seat folder with the plugin on `--plugin-dir`, asked
  without tools to quote the notice, quoted it, and the same session in a seat
  under its budget found nothing. Measured for a compaction in a live office: a
  seat over its budget was compacted, the notice arrived on
  `SessionStart:compact`, and the seat trimmed its file without being asked.
  `PostCompact` is not a substitute: its output goes to the user and never to
  the model.
- **A notice is acted on at the seat's next turn, not when it arrives.** A hook
  adds to the context and prompts nothing, so a seat that was restarted to pick
  up a plugin sits idle with the notice unread until someone gives it a turn.
  Measured: a restarted seat over its budget did nothing until it was sent
  "continue", then finished the step it had been on and trimmed. The same
  restart ended the background tasks that session was running, a watch among
  them, and nothing restarts those either until the seat is prompted.
- **A plugin's `hooks/hooks.json` loads without being named in the manifest, in
  every session where the plugin is enabled.** Measured in the same test. A
  plugin enabled for the user therefore runs its hook in sessions that have
  nothing to do with any agency, so `agency-state.sh check` has to recognise a
  non-seat quickly and say nothing.
- **A session already running keeps the hooks it started with.** Measured: a
  seat started before a plugin update was compacted after it and ran only the
  hooks it already had; restarted, it got the new hook's notice on
  `SessionStart:resume`. `/reload-plugins` does the same without a restart,
  also measured: a second seat started before the update had it run, was then
  compacted, and got the notice on `SessionStart:compact` with no restart in
  between.
- **A session keeps the built-in Artifact tools only when a hook names them.**
  The console depends on this and it is not documented, which is why the console
  is beta. Seen on 2.1.334: a session started without such a hook has `Artifact`,
  `ArtifactComments` and `ArtifactData` removed, with the note "Replaced in this
  session by the tools of the MCP server 'claude-artifacts'". Read in the client
  (the same in 2.1.332 to 2.1.334): that server is not added when a `PreToolUse`
  or `PermissionRequest` hook has a matcher that names a built-in Artifact tool;
  a catch-all matcher does not count. Measured: a seat given a do-nothing
  `PreToolUse` hook with the matcher `Artifact` and restarted came back on the
  built-in tools, and kept them across later restarts. The hook is asked for per
  session by the skill, and deliberately left out of
  `templates/agent/settings.json`, so that a change in this behaviour breaks one
  beta skill and not every seat's settings.
- **A comment that a page posts for the viewer reaches the publishing session
  only on the built-in tools.** Measured on a seat with the MCP tools: a comment
  the person typed and sent to Claude woke it 3 times out of 3, a comment posted
  by the page's code through the `comments` capability 0 out of 2, though both
  read back as sent to Claude. Read in the client: in that mode a comment is
  handed to the session only when every sending comment is the viewer's own and
  none was posted by the page. The `wake` field in that server's answers
  (`not_armed`, `no_address`) describes cloud sessions and predicts none of
  this: a session reporting it was still woken by typed comments.
- **Auto mode lets a page-posted comment wake a session only when the person
  asked for it in that session and the page was published after they asked.**
  Measured with two fresh sessions in one folder, same hook, same page code. The
  one the person instructed answered 2 messages out of 2 unprompted. The one
  given the same instructions in a message from another session was refused 2
  out of 2: its watch row read "auto mode did not approve the last comment's
  auto-reply", nothing reached its conversation, and `/permissions` showed
  nothing. The person's instruction arriving afterwards did not undo that, typed,
  pasted, or as a `CLAUDE.md` the session loads; the person asking for a
  republish did, 4 times out of 4. A skill the person starts with a slash command
  counts as their asking: 6 messages out of 6 across two sessions. Hence
  `disable-model-invocation` on the skill, a publish on every run, and the rule
  that an agent never republishes its page because another agent asked.
- **A restart keeps the watch and loses that approval.** Measured: after
  `claude respawn` the watch row read "re-armed when this session was resumed"
  with no turn given to the session, and the first message from the page was
  still refused in 3 restarts out of 4. Running the skill again restored it, 2
  messages out of 2. A comment that arrives while the session is refusing is not
  replayed later, so the answering routine answers everything that is waiting,
  not only the message that woke it.
- **Under auto mode an agent cannot write a hook, or an instruction file for
  another session.** Measured: writing a `.claude/settings.json` holding the hook
  above, and a `CLAUDE.md` into another session's folder, were both refused. So
  the hook is added by the person, with `agency-console-hook.py`, and the skill
  tells them the command rather than running it.
- **A row read from an artifact's database is frozen.** `data()` on a delivered
  snapshot returns an object that ignores assignment without an error. Measured:
  setting the document's id on it left every id empty, and a list that was meant
  to remember the selected row remembered nothing, until each row was copied
  first.
- **A key press that follows a link moves between artifacts in the same tab, and
  Escape never reaches a page.** Measured: an Enter or arrow-key handler calling
  `click()` on a link to another artifact opened it in place, both ways; a
  handler on Escape recorded nothing at all.

## Scope

Opening an agency, hiring into it, starting an intern for it, auditing one
against the templates it was rendered from, and keeping a seat's `STATE.md` to
what is open are covered, and a console of pages for messaging agents is
there as a beta. Archiving, renaming, and migrating an older layout
are absent on purpose. Add them when something real needs them, not in
anticipation — the same reason there are no token budgets or headcount limits
yet.

The one hook is there because the rule it backs did not hold as prose. "Keep
`STATE.md` to what is open" sat in the shared conventions, and every seat that
stayed busy grew its file back within weeks. A rule with no number and no moment
that triggers it loses to "write it down as you go", so the measuring is a
script's job and only the trimming is an agent's.

## Versioning

A plugin's version lives in `plugins/<name>/.claude-plugin/plugin.json`, and
that manifest is the source of truth for everything the marketplace shows.
`.claude-plugin/marketplace.json` is **generated** from it — never hand-edit its
`plugins` array, or the two drift and the marketplace advertises something the
plugin is not.

**Every change under `plugins/` is a change to the plugin.** A skill's wording,
a template, a script, a job description: if it ships to a user, it is the
plugin, and the version moves. Semantic versioning — MAJOR for a breaking
change, MINOR for a new capability, PATCH for a fix.

So a change to a plugin is three edits, not one:

```
# 1. make the change under plugins/<name>/
# 2. bump "version" in plugins/<name>/.claude-plugin/plugin.json
python3 scripts/build_marketplace.py    # 3. regenerate, and commit the result
```

Both halves are enforced on every pull request by
`.github/workflows/plugin-checks.yml`: one job fails if a plugin directory
changed without its version moving, the other fails if `marketplace.json` does
not regenerate byte-identical to what is committed.

## Verifying a change

Running `agency-init.sh` on a clean path proves very little; the bugs live in
the inputs. Before claiming a change works, open an agency with all three at
once:

- a root containing a space, a `#`, and a `: ` — e.g. `team #1: ops`
- an agent name that is non-ASCII and contains a space — e.g. `行政 助理`
- a title containing a quote, a colon, and a backslash

Then check that `roster.yaml` still parses as YAML and every value round-trips
byte-exact, that the printed commands survive copy-paste, and that the agent
actually boots and resumes.
