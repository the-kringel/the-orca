// the-orca's $.state contract, and the types the pure modules share (hooks/*.d.mts re-export them).

export type CastId =
  | 'orca' | 'racer' | 'chef' | 'engineer' | 'detective' | 'astronaut'
  | 'neon-low' | 'neon-medium' | 'neon-high' | 'neon-xhigh'
  | 'painter' | 'pirate'

export type PlayerState = 'planned' | 'playing' | 'waiting' | 'done' | 'failed'
export type WorkerKind = 'subagent' | 'session' | 'gemini' | 'painter'
export type Phase = 'plan' | 'design' | 'play' | 'review' | 'close'

/** One planned task; `after` holds the numbers (from 1) of the tasks it waits for. */
export type ScoreTask = { title: string; player: CastId; kind: WorkerKind; after?: number[] }
/** The orca's plan, as its `score` calls set it. `startedAt`: when this flow began (absent in a score stored before it existed). */
export type Score = { title: string; phase: Phase; tasks: ScoreTask[]; accepted: number; isFinished: boolean; startedAt?: number }

/** One worker as the mod last saw it: a subagent, a side session, a Gemini run, or the main session's own wait (`id: 'main'`). */
export type Fact = {
  id: string
  kind: WorkerKind
  title: string
  model?: string
  effort?: string
  /** The agent type (`the-orca:chef`, `Explore`, ...), for subagents. */
  type?: string
  state: Exclude<PlayerState, 'planned'>
  /** What it waits for while `waiting`: the tool and its argument, or a question. */
  waitingFor?: string
  /** Its last tool call, as `Tool: argument`. */
  doing?: string
  /** The worker that started it; absent when this session did. */
  parentId?: string
  startedAt: number
  endedAt?: number
  lastActiveAt: number
  /** Dollars as `/cost` counts them (an estimate, not a bill). */
  costUsd?: number
  branch?: string
  pr?: number
}

/** One item of the main session's own task list, as update_plan or TodoWrite last set it. */
export type MainTask = { content: string; status: string }

/** What the person unfolded on the stage. */
export type Folds = { isDoneOpen: boolean; isMainOpen: boolean }

export type Pane = {
  /** The stage is wanted: opened and not closed since. */
  isOpen: boolean
  /** The person closed it during this flow: only a new flow opens it again. */
  isClosedByUser: boolean
}

declare module 'claude-code' {
  interface PluginState {
    'the-orca': {
      /** The orca's plan; null before the first flow. */
      score: Score | null
      /** Every worker the mod has seen. */
      facts: Fact[]
      mainTasks: MainTask[]
      pane: Pane
      /** The clock, written while anything plays, so drawings that read it redraw. */
      now: number
      folds: Folds
    }
  }
}
