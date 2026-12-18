# the-orca

![The Orca conducting its orchestra of costumed Pixel Clawds](docs/the-orca.jpg)

**The orca conducts.** One Claude Code session plans the work, picks the right player and effort for every piece, runs them as subagents and side sessions (Claude Opus and Fable, Gemini Neon, and a painter for images), reviews everything that comes back, and shows the whole performance on a live stage. You see at a glance what is playing, how far along the flow is, and who is waiting for your approval.

It goes back to the lean shape of johnnyvizz's original [savvy-flow](https://github.com/johnnyvizz/claude-kit/tree/main/plugins/savvy-flow): one playbook of about 120 lines, and only the rules that proved themselves in use.

## Install

```
/plugin marketplace add the-kringel/the-orca
/plugin install the-orca@the-orca
```

Then start a new session. The stage and the score bar are a mod (function hooks), so they need a Claude Code build with mods turned on.

## Use

```
/the-orca:orca <task>
```

The orca reads what the task needs, presents a numbered plan (each task with its seat and whether it runs as a subagent or a side session), and asks only when a reading of your request would lead to materially different work. Then it delegates, reviews every result against its brief, returns defects one rung up at most, and closes with a short report naming which players ran.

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

## The stage and the score bar

**The stage** is a pane beside the chat. On top sit the flow's title and phase, a bar with one segment per task, and the tally. Below them is a little theatre: the orca conducts from its podium, every player at work stands in its own spotlight with its task number, the next ones wait in the wings and the finished ones take their bow by the curtain. Then the players are sorted: **Needs you**, **Playing** (model, effort, time, cost and what each one does right now; a player quiet for 10 minutes gets a ⚠), **Failed**, **Up next** (with the tasks each one waits for) and **Done**, folded into one line until you press **Show**. Your session's own task list folds into one line with its current task. Side sessions carry a `session` chip with their branch or pull request. **Open** shows a subagent's transcript or brings a session forward; **Stop** stops it.

**✋ means a player needs you.** It raises its hand in an amber spotlight and its card leads the stage, with a **Go there** button and one notification per wait. Approvals are answered in the worker's own session, by you: the orca never approves a permission prompt on a worker's behalf. Questions a session asks come to you in the main chat, and your answer is forwarded in your own words.

**The score bar** above the prompt sums the flow up in one line while anything plays: the players on stage as tiny creatures, the headline with the tally, **Go there** when someone needs you, and a **Stage** button. A pending approval always comes first on that line.

The stage reads what Claude Code and the desktop app already report: the engine's agent list and tool calls, the app's linked sessions and their `needs_input` state, permission requests, and the Gemini runners' status files. Workers report nothing; only the orca reports its plan, with its own `score` tool.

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
