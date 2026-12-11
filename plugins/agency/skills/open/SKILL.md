---
name: open
description: Open a new agency — an office of long-lived agents, each with its own folder, profile, permission scope, and durable file state — and hire its first agent. Use when the user asks to open, start, bootstrap, or set up an agency, or says "/agency:open". Not for adding an agent to an agency that already exists.
---

# open

Opens an agency and hires its first agent.

An agency is a directory of long-lived agents. Each agent gets a folder, a
profile (`CLAUDE.md`), its own permission scope (`.claude/settings.json`), and a
state file it maintains across sessions. Identity and memory live in files, so
its session can be replaced without losing the agent.

## Gate

The agency root must be empty or absent. If it holds a `roster.yaml`, the
agency is already open — say so and stop. Do not merge, repair, or migrate.
Adding agents to an existing agency, and migrating an older layout, are
separate jobs.

## Interview

### 1. What is the agency called?

Suggest a few, drawn from what this person actually works on — the
conversation, the repositories around them, or by asking what the agency is
for. An office has a name, not a job description, so something with a little
character beats something literal. Give each suggestion a **logoji** — the one
emoji that will mark every session — and put it in the option itself, so
a choice reads as `🧭 Waypoint`.

The suggestions are a starting point — whatever they answer is the name. If they
name it themselves, suggest a logoji afterwards.

A logoji is a single emoji. A combined one like 🧑‍💼 — person, joiner,
briefcase — counts as one. The script rejects whitespace, so suggest one emoji,
not several: 🏢 💼 🎩 🛰 🗂 🧭 ✨.

### 2. Where should the agency live?

Default `~/agency`.

### 3. What should this agent be called?

Suggest a few — short, pronounceable, reading as an identity rather than a role.
Any name a directory can hold works, in any language; it does not have to be
English or lowercase. The name is an identity, not a job title: the title is a
separate field, so it does not need to describe the work.

### 4. What is this agent for?

Start from the default executive-assistant job description:

```
cat ${CLAUDE_PLUGIN_ROOT}/templates/jd/ea.md
```

Show it in full and ask whether to use it as is, or what to change.

**Then iterate.** A vague answer — "make it more hands-on", "it should handle
my email too", "less formal" — is a normal answer, not a request for
clarification. Rewrite the job description yourself to match it, show the new
version, and ask again. Keep going until the user accepts it. Do not hand the
drafting back to them, do not ask them to write the text, and do not cap the
length. This becomes the agent's profile and shapes everything it does.

If the role drifts away from an executive assistant, set a title to match.
Otherwise the title is `Executive Assistant`.

Do not ask about permissions or conventions. This first agent is an executive
assistant — it routes and acts on the person's behalf, so `auto` permission
mode fits it, set in its own `.claude/settings.json`. That is this seat's
default, not the agency's rule: a later agent can be scoped differently in its
own settings file. Shared conventions come from the agency's `CLAUDE.md`. Both
are files the user can edit afterwards.

## Open it

Write the accepted job description to a file, then run:

```
${CLAUDE_PLUGIN_ROOT}/scripts/agency-init.sh \
  --root <root> --agency <agency name> --name <name> --jd-file <path> \
  [--logoji <logoji>] [--title <title>]
```

It creates the tree, starts the agent as a background session, reads back the
session id it was given, and writes `roster.yaml`.

The agent is started rather than left for the user to launch because `--bg`
assigns its own session id: the roster can only record a real one by reading it
back afterwards. If the launch fails the script still succeeds — the agency is
written, `session_id` is left null, and the report says how to start the agent
by hand.

Claude Code starts a background session only in a folder it trusts: one whose
trust prompt was accepted, or a folder inside one. Elsewhere the launch is
refused, and the script's report carries Claude Code's own line saying where to
run `claude` once to accept the prompt. Accepting it for the agency's root covers
every seat hired into it later. After that, the start command the script
printed works.

## Report

Show the tree that was created, then tell the user their agent is already
running in the background — that `claude attach <id>` opens it in the terminal,
that it also appears in `claude agents`, and how to start it again if it is ever
stopped. The script prints all of these.

Point out that the agent's profile (`agents/<name>/CLAUDE.md`) and the agency's
shared conventions (`CLAUDE.md`) are meant to be edited by hand as the role
takes shape.
