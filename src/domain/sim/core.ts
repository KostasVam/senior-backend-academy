/**
 * The simulation core shared by every interactive visualizer.
 *
 * A model is a pure state machine. A run is its configuration plus the list of actions taken;
 * the state after n steps is the fold of the first n actions over the initial state. Step back,
 * replay and reset therefore need no stored history, and a run serialises to plain JSON.
 *
 * Randomness, where a model needs it, comes only from `config.seed` through `seededRandom`, so
 * the same run always produces the same states.
 *
 * Models are educational: they behave as designed and declare what they simplify. Passing
 * their tests does not show that they reproduce the real system.
 */

export type Step<State> =
  | { ok: true; state: State; /** What happened, in words, for the event timeline. */ events: string[] }
  | { ok: false; /** Why the action is not possible now. */ reason: string }

export interface SimModel<Config, State, Action, Observation = unknown> {
  id: string
  init(config: Config): State
  apply(state: State, action: Action): Step<State>
  /** Derived values for display; never stored. */
  observe(state: State): Observation
  /** Broken invariants, in words; empty when the model is consistent. */
  invariants(state: State): string[]
  /** The actions possible in this state, for the sandbox controls. */
  actions(state: State): Action[]
  /** A short label for an action, for buttons and the timeline. */
  describe(action: Action): string
}

export interface Run<Config, Action> {
  config: Config
  actions: Action[]
}

export interface Frame<State> {
  state: State
  /** Events of the action that produced this frame; none for the initial frame. */
  events: string[]
}

export interface Replay<State> {
  frames: Frame<State>[]
  /** The first action that could not be applied, if any; frames stop before it. */
  error?: { index: number; reason: string }
  /** The first frame whose invariants failed, if any. */
  broken?: { index: number; problems: string[] }
}

/** Replays a run from its configuration. `upto` limits the number of actions applied. */
export function replay<C, S, A>(model: SimModel<C, S, A>, run: Run<C, A>, upto = run.actions.length): Replay<S> {
  let state = model.init(run.config)
  const frames: Frame<S>[] = [{ state, events: [] }]
  const out: Replay<S> = { frames }
  const check = (index: number) => {
    if (out.broken) return
    const problems = model.invariants(state)
    if (problems.length) out.broken = { index, problems }
  }
  check(0)
  for (let i = 0; i < Math.min(upto, run.actions.length); i++) {
    const step = model.apply(state, run.actions[i]!)
    if (!step.ok) {
      out.error = { index: i, reason: step.reason }
      break
    }
    state = step.state
    frames.push({ state, events: step.events })
    check(frames.length - 1)
  }
  return out
}

/** Mulberry32: a small deterministic generator, enough for teaching simulations. */
export function seededRandom(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** A guided scenario: a run with narration per step and the outcome it should reach. */
export interface GuidedScenario<C, A> {
  id: string
  title: string
  /** What the learner should notice. */
  goal: string
  run: Run<C, A>
  /** One sentence per action, shown as the step is taken. Same length as `run.actions`. */
  narration: string[]
}
