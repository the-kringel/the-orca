# the-orca: design

Status: agreed in conversation, 2026-12-18. A fresh start, not a fork of diabolic-savvys.

## Intent

One Claude Code plugin that turns the session the user talks to into a conductor. The orca plans the work, picks the right player and effort for each piece, starts subagents and side sessions (Claude Opus and Fable, Gemini Neon, and a painter for Nano Banana images), reviews everything that comes back, and shows the whole performance in a fun, legible panel and a progress bar. The user must always see, without hunting: what is playing, how far along the work is, and who is waiting for their approval.

Why now: the user's fork of savvy-flow (diabolic-savvys) grew by many edits to three times the original playbook (281 lines, 34 KB, read on every flow) and the user is no longer sure it got better. Its own measurement of 59 flows found the Sonnet tiers never ran and Careful ran more than the default. The user wants to go back to the original's lean shape, keep only what proved itself, and add real control and visibility.

## Goals

- `/orca <task>`: plan, delegate, review, close, with a playbook of about 120 lines (hard cap 150).
- A clear rule for which player and effort each task gets, and when a task runs as a subagent or as a side session.
- A panel ("the stage") that is fun to watch and never ambiguous: every row also prints model, effort and state in text.
- A bar above the prompt that sums up the flow in one line, with pending approvals always the loudest thing on it.
- Approvals: any worker waiting for the user is pinned at the top, amber, with one click to get there, and one native notification per wait.
- Control from the stage: open any worker, stop any worker.
- Gemini Neon workers and a painter through the official Antigravity CLI (`agy`).
- A README with an orca conducting this cast.

## Non-goals

- No Sonnet or Haiku tiers. Built-in agents that run on them (Explore and others) still show, as pirate scouts.
- No Gemini Hydrogen, Argon or Carbon players. Neon only, plus the painter.
- No automatic quota-based routing between Claude and Gemini (the fork's savvy-limits). Gemini is chosen by task fit and by the user's request. The Gemini runner still refuses to start when Gemini quota is used up.
- No limits band, no multiple languages, no API-credit runner (the fork's savvy-api).
- No approving permission prompts on a worker's behalf. That stays in the worker's own session by design.

## Anti-goals (a failure even if it works)

- The playbook creeps back past 150 lines.
- The panel goes blank or slow because the drawing is too big (the fork hit this at about 280 KB).
- An approval waits unnoticed.
- The fun hides the facts: a creature without its model, effort and state printed next to it.
- The panel depends on workers calling a reporting tool. Workers skip such calls; the fork had to nag in every brief.

## Constraints

- Mods run on function hooks (`hooks/register.tsx`), an early-access Claude Code API that may change between releases.
- The desktop app draws a panel's `Svg` as an image that takes no clicks. Clicks go on titles and buttons.
- Drawing budget: each creature at most about 3 KB, shared styles defined once, at most 8 animated rows; the rest are text rows.
- Permission prompts in a side session can only be answered in that session.
- `agy` offers no choice of image model. The painter gets whatever Antigravity's image generator serves (the fork's runner records Nano Banana 2, `gemini-3.1-flash-image`), JPEG without transparency. The plugin labels it by what the result reports.
- Gemini safety rules carry over: never `--dangerously-skip-permissions`, never read or reuse `agy` login tokens, paid AI credits forced off, Gemini output treated as untrusted. The README repeats the account-risk note.
- Runners use Node built-ins only and must work on Windows, the user's platform.
- `start_session` can set `model` and `effort` (at or below the main session's) and `permission_mode`.

## Approaches considered

1. **Trim the fork in place** (diabolic-savvys): keeps its tests and runners, but carries its history of half-used features and four plugins that have to be installed together.
2. **Fresh plugin, built the way Site crew sees workers** (picked): one plugin; the panel reads what the engine and the desktop app already report (the agent list, tool calls, linked sessions and their `needs_input` state), so it works without workers cooperating. The tested Gemini runners are copied in.
3. **A new playbook on top of the existing mods**: least code, but two panels that do not know about each other, and the user still installs four plugins.

The user chose a fresh start (approach 2).

## Design

### The cast

The theme is an orchestra of Pixel Clawds (the clay Claude crab of the original savvy-progress) conducted by an orca: every seat is Clawd in a costume, the Claude section in the original costumes, the Neon section in the fork's raver outfits. The model sets the section, the effort sets the costume. Costumes are picked from the model and effort a worker actually runs on, so a subagent and a side session on the same rung look the same.

| Rung | Model / effort | Agent | Creature | Use for |
|---|---|---|---|---|
| 1 | Opus 5.5 / low | `racer` | Racer | Mechanical edits, renames, config, running builds and tests |
| 2 | Opus 5.5 / medium | `chef` | Chef | **Default.** Standard features, bugs with a known cause, a few files with clear requirements |
| 3 | Opus 5.5 / high | `engineer` | Engineer | **Only on a named trigger** (below) |
| 4 | Opus 5.5 / xhigh | `detective` | Detective | Exception: after the Engineer failed, or on request |
| 5 | Fable 5.2 / high | `astronaut` | Astronaut | Exception: after the Detective failed, or on request; delegated design features on request |
| G1–G4 | Gemini Neon low / medium / high / xhigh | runner | The Glow Section: Glowstick Kid, Acid Raver, Vinyl DJ, Laser Boss | Design built to a direction the orca set, read-only second-opinion reviews, file edits with no commands (or scoped commands from a project profile), and whenever the user names Gemini |
| P | Antigravity image generator | runner | Blob Ross, Clawd with an afro, a palette and a brush | Every task that makes images |
| – | anything else (Explore, Plan, Sonnet, Haiku, unknown) | – | Pirate Scout | Shown with its real model and effort |
| – | the main session | – | The Orca, on the podium | – |

Engineer triggers (kept from the fork's measured retune): an invariant across files or releases (save format, public API, migration); concurrency, ordering or timing; a refactor across several modules; security or data-loss risk; a bug whose cause is unclear (investigation, followed by a Chef fix).

Escalation goes one rung at a time: Racer → Chef → Engineer → Detective → Astronaut. Two return rounds per task, then re-plan or ask. Gemini returns once with `resume`, then moves to Claude (Chef for code, Engineer for hard work). Testing is a role, not a rung: an independent test pass runs on the Chef with a tester brief and never fixes product code.

### The `/orca` playbook

Sections, in the original savvy-flow's order and spirit: preconditions; understand and plan; new project (spec and plan files before delegating); design decisions stay with the orca; the cast and the rungs; delegate (subagent or session); Gemini; adversarial review; close. Kept from the fork because they proved themselves: Engineer only on a trigger, one-rung escalation, "a session for each deliverable, a subagent for each question", session model and effort never above the main session's, at most 4 sessions and 2 Gemini workers running at once, one writer per set of files (worktrees for sessions that write code), one line per event in the main chat, questions forwarded with the user's own words, cleanup after a session's pull request is merged.

The orca reports its plan with one tool, `score` (registered by the mod), at three moments: after presenting the plan (title and tasks, each with its player, kind and dependencies), each time a task is accepted, and at close. The orchestrator follows its own playbook reliably; workers report nothing.

Task titles are the join key: the orca passes each task's title verbatim as the Agent tool's `description`, the session's `title`, or the Gemini runner's `--title`.

### The stage (panel)

- **The podium:** the orca, the flow's title and phase, and the main session's own task list when the mod can see it (to be confirmed in a spike; otherwise the score's phase only).
- **Players:** every subagent, side session and Gemini run, nested by who started whom. Planned tasks sit greyed in their seats.
- **States:** playing (animated), ✋ needs you (stands and waves, amber, pinned to the top, title starts with ✋, a **Go there** button, one native notification per wait), done (bows), failed (broken string, red), stalled (no activity for 10 minutes: ⚠).
- **Each row:** task title, creature, model and effort in text, what it is doing right now (its last tool call), time on the job, cost, and a `session` chip for side sessions with branch or pull request.
- **Buttons:** Open (a subagent's transcript, a session in the app), Stop (a session's turn; a subagent if the engine allows it, to be confirmed in a spike).
- `/stage` shows or hides it. It opens by itself when a flow starts.

### The score bar (above the prompt)

One line while anything plays: a segmented bar with one segment per task (grey planned, blue playing, amber needs you, green done, red failed), plus `♪ 3 playing · ✋ 1 needs you · ✓ 5/9`, plus a `Stage` button. A pending approval puts its title first on the line.

### Where the facts come from

| What | Source |
|---|---|
| Subagents | the engine's agent list (model, effort, parent, context, cost) and their tool calls |
| Side sessions and their approvals | the desktop app's linked sessions (`list_sessions` with `linked: true`): `state` `needs_input`, `working`, `failed`, `idle`, plus who started each |
| Main session approvals | permission requests and open questions seen by the mod |
| Gemini runs | the runners' status files |
| The plan | the `score` tool |

### Gemini

The fork's tested `gemini-worker` and `gemini-image` runners and their worker config are copied in, cut to Neon only, and both write a status file the stage reads. The Neon worker keeps its isolated worktree, project profile for scoped commands, `apply`, `discard` and `resume`. The painter runs the image runner with no fallback.

### Layout

One plugin in a marketplace repository:

```
.claude-plugin/marketplace.json
plugins/the-orca/
  .claude-plugin/plugin.json
  skills/orca/SKILL.md        the playbook (/the-orca:orca <task>)
  agents/                     racer, chef, engineer, detective, astronaut
  hooks/                      the mod: stage, score bar, score tool, cast art
  bin/, lib/                  Gemini Neon worker and painter runners
docs/                         README art and the cast lineup
README.md
```

## Left to the builder, to settle in spikes first

1. Whether the mod sees the main session's task-list tool calls (`update_plan` in the desktop app, the task tools in the CLI). `tool.call` fires for every tool the engine runs, MCP tools included; confirmed live in the final check. The podium falls back to the score's phase when no list arrives.
2. Whether the engine lets a mod stop a subagent: `$.tool.call` can run `TaskStop`, whose `task_id` takes a background agent's id. Confirmed live in the final check; Stop hides itself on a refusal.
3. The mod test setup: `claude plugin test <dir>` runs `*.test.ts(x)` with `claude-code/testing`; Node runners use `node --test`.
4. The exact art: creature drawings go to the user as one numbered decision board, per their standing preference.

## Calls made in the design (the user can overrule)

- Fable stays as the top rung, as in the original; "just Opus and Gemini Neon" was read as dropping Sonnet.
- The painter's parody name is Blob Ross.
- The panel command is `/stage`, the skill `/the-orca:orca`, the agents named after their creatures.
- `list_sessions`' `needs_input` state replaces Site crew's per-session status files for side-session approvals.
