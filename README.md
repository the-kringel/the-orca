# the-orca

![The Orca conducting its orchestra of costumed Pixel Clawds](docs/the-orca.jpg)

**The orca conducts.** One Claude Code session plans the work, picks the right player and effort for every piece, runs them as subagents and side sessions (Claude Opus and Fable, Gemini Neon, and a painter for images), reviews everything that comes back, and shows the whole performance on a live stage. You see at a glance what is playing, how far along the flow is, and who is waiting for your approval.

It goes back to the lean shape of johnnyvizz's original [savvy-flow](https://github.com/johnnyvizz/claude-kit/tree/main/plugins/savvy-flow): one playbook of about 120 lines, and only the rules that proved themselves in use.

## Install

```
/plugin marketplace add the-kringel/the-orca
/plugin install the-orca@the-orca
```

Then start a new session. The stage is a mod (function hooks), so it needs a Claude Code build with mods turned on.

## Use

```
/the-orca:orca <task>
```

The orca reads what the task needs, presents a numbered plan (each task with its seat and whether it runs as a subagent or a side session), and asks only when a reading of your request would lead to materially different work. Then it delegates, reviews every result against its brief, returns defects one rung up at most, and closes with a short report naming which players ran. When the result has a UI or touches real devices or accounts, the plan ends with a live check you do together before the flow closes.

`/stage` shows or hides the stage.

## The cast

Every seat is Pixel Clawd in a costume. The model sets the section, the effort sets the costume, and every row prints the model, effort and state in text next to its creature.

![The cast: the orca on the podium, the Claude section and the Glow Section](docs/cast.svg)

| | Seat | Model / effort | Plays |
|---|---|---|---|
| <img src="docs/cast/racer.svg" width="40"> | Racer (`racer`) | Opus 5.5 / low | Mechanical edits, renames, config, running builds and tests |
| <img src="docs/cast/chef.svg" width="40"> | Chef (`chef`) | Opus 5.5 / medium | **The default.** Standard features, bugs with a known cause, test passes |
| <img src="docs/cast/engineer.svg" width="40"> | Engineer (`engineer`) | Opus 5.5 / high | Only on a named trigger: an invariant across files or releases, concurrency or timing, a refactor across modules, security or data-loss risk, a bug whose cause is unclear |
| <img src="docs/cast/detective.svg" width="40"> | Detective (`detective`) | Opus 5.5 / xhigh | After the Engineer failed, or on request |
| <img src="docs/cast/astronaut.svg" width="40"> | Astronaut (`astronaut`) | Fable 5.2 / high | After the Detective failed, or on request; design features on request |
| <img src="docs/cast/neon-high.svg" width="40"> | The Glow Section | Gemini Neon low, medium, high, xhigh | Design built to a direction the orca set, second-opinion reviews, file edits, and whenever you name Gemini |
| <img src="docs/cast/painter.svg" width="40"> | Blob Ross | Antigravity images (Nano Banana 2) | Every task that makes images |
| <img src="docs/cast/pirate.svg" width="40"> | Pirate Scout | anything else | Built-in helpers such as Explore, with their real model and effort |

Escalation goes one rung at a time, Racer → Chef → Engineer → Detective → Astronaut, with two return rounds per task before the orca re-plans or asks you. A side session never runs above your own session's model and effort.

**Lean players.** Tokens go mostly to turns times context, so every player starts small: a tool allowlist (shell, files, web fetch and search, stopping its own commands, messaging the orca) keeps the skill listing, the deferred list of MCP tools and the app's browser and desktop tools out of its context. Each one gets a need-to-know brief: the goal, the files to touch, the decided specs, the constraints and the exact check, with pointers instead of pasted context and no secrets. Players drive no screens: checks that need eyes are the orca's, with you. Code tasks run as background subagents, in their own git worktree when several write at once; a side session is for work you want to watch, steer or take over.

## The stage

**The stage** is a pane beside the chat. On top sit the flow's title with how many of its tasks are accepted ("2 of 6"), a bar with one segment per planned task in plan order (solid green when accepted, hatched green while in review, blue playing, amber needing you, red failed, an outline still to come), and one sentence on what matters now: who needs you, what failed, what plays, what waits for review, what comes next, or how long the finished flow took. Helpers nobody planned show on the stage but not in the bar. Below them is a little theatre: the orca conducts from its podium, every player at work stands in its own spotlight with its task number, the next ones wait in the wings and the finished ones stand by the curtain, with a green tick once accepted. Then the players are sorted: **Needs you**, **Playing** (model, effort, time, cost and what each one does right now; a player quiet for 10 minutes gets a ⚠), **Failed**, **In review** (back from work, not yet accepted), **Up next** (with the tasks each one waits for) and **Done**, folded into one line until you press **Show**. Your session's own task list folds into one line with its current task. Side sessions carry a `session` chip with their branch or pull request. **Open** shows a subagent's transcript or brings a session forward; **Stop** stops it.

**✋ means a player needs you.** It raises its hand in an amber spotlight and its card leads the stage, with a **Go there** button and one notification per wait. That covers permission prompts, questions, and the cards that ask for access to an app, a site or a folder. Approvals are answered in the worker's own session, by you: the orca never approves a permission prompt on a worker's behalf. Questions a session asks come to you in the main chat, and your answer is forwarded in your own words.

The stage reads what Claude Code and the desktop app already report: the engine's agent list and tool calls, the app's linked sessions and their `needs_input` state, permission requests, and the Gemini runners' status files (the painter writes its file under the folder passed as `--cwd`). Workers report nothing; only the orca reports its plan, with its own `score` tool. Progress counts the plan's tasks only: the orca accepts each one by number (`accepted: [3]`), marks the tasks it plays itself, such as the live check (`playing: [6]`), and a new plan keeps acceptance only for the tasks it still holds. A new title renames the flow without resetting it, and calling `score` with no fields reads the plan back, for instance after a compaction.

## Gemini

Neon workers and the painter run through Google's official [Antigravity CLI](https://antigravity.google/docs/getting-started/) (`agy`), installed and signed in with your Google AI Pro or Ultra account. Without it, every task stays on Claude. At most two Gemini workers run at once, each in its own git worktree; the orca reviews their diffs like any other player's and applies or discards them. The painter makes JPEG images without transparency, and the orca looks at every one before using it.

> **Gemini account risk.** Google's [Antigravity terms](https://antigravity.google/terms) ban using third-party tools to access the service and warn of suspension. They do not say whether another program may launch the official CLI, which Google documents for headless use. This plugin only launches `agy`, never reads or reuses its login tokens, never skips its permission checks, and forces paid AI credits off. Decide for yourself whether that risk is acceptable for your account.

## Developing

```
claude plugin validate plugins/the-orca
claude plugin test plugins/the-orca
node --test "plugins/the-orca/bin/*.test.mjs" "plugins/the-orca/lib/*.test.mjs" "plugins/the-orca/test/*.test.mjs"
node docs/gen-cast.mjs
```

The last one redraws `docs/cast.svg` and the badges in `docs/cast/` from the same sprites the stage uses.

## Credits

The playbook starts from johnnyvizz's [savvy-flow](https://github.com/johnnyvizz/claude-kit/tree/main/plugins/savvy-flow), and Pixel Clawd and the Claude section's costumes come from their savvy-progress, both in [claude-kit](https://github.com/johnnyvizz/claude-kit) (MIT). The Gemini runners and the Glow Section's raver outfits come from the-kringel's diabolic-savvys fork.

## License

MIT. See [LICENSE](LICENSE).
