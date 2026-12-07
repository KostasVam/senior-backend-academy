import { useEffect, useMemo, useRef, useState } from 'react'
import { recordEvents } from '@/app/store'
import { newId, now } from '@/domain/clock'
import type { Visualizer } from '@/domain/content/visualizer'
import { replay } from '@/domain/sim/core'
import type { AnySimDefinition } from '@/domain/sim/registry'
import { RichText } from '@/ui/RichText'
import { Badge, Button, Callout, Card, CardHeader, Field, Segmented, Select } from '@/ui/primitives'
import type { AnyStateView } from './views'

type Mode = 'guided' | 'sandbox'
const SPEEDS = [
  { value: 2400, label: 'Slow' },
  { value: 1400, label: 'Normal' },
  { value: 700, label: 'Fast' },
] as const

function Timeline({ entries }: { entries: { label: string; events: string[] }[] }) {
  if (!entries.length) return <p className="text-sm text-muted">Nothing has happened yet.</p>
  return (
    <ol className="max-h-72 space-y-2 overflow-y-auto text-sm" aria-label="What happened, step by step">
      {entries.map((e, i) => (
        <li key={i}>
          <span className="font-mono text-xs text-muted">{i + 1}. </span>
          <span className="font-medium">{e.label}</span>
          {e.events.length > 0 && (
            <ul className="ml-5 list-disc text-muted">
              {e.events.map((x, j) => (
                <li key={j}>{x}</li>
              ))}
            </ul>
          )}
        </li>
      ))}
    </ol>
  )
}

function PredictionPanel({
  prompt,
  options,
  onCommit,
}: {
  prompt: string
  options: { id: string; text: string }[]
  onCommit: (optionId: string) => void
}) {
  const [choice, setChoice] = useState<string>()
  return (
    <fieldset className="space-y-2 rounded-md border border-accent p-3">
      <legend className="px-1 text-sm font-semibold">Predict before you look</legend>
      <p className="text-sm">
        <RichText text={prompt} inline />
      </p>
      {options.map((o) => (
        <label key={o.id} className="flex items-start gap-2 text-sm">
          <input
            type="radio"
            name="prediction"
            value={o.id}
            checked={choice === o.id}
            onChange={() => setChoice(o.id)}
            className="mt-1"
          />
          <RichText text={o.text} inline />
        </label>
      ))}
      <Button variant="primary" size="sm" disabled={!choice} onClick={() => choice && onCommit(choice)}>
        Commit my prediction and run the step
      </Button>
      <p className="text-xs text-muted">
        Predictions help you notice what you expected. They are not evidence and do not change any score.
      </p>
    </fieldset>
  )
}

/** Plays a visualizer's guided scenarios and offers a sandbox. All state is derived by replay. */
export function VisualizerPlayer({
  entry,
  definition,
  View,
}: {
  entry: Visualizer
  definition: AnySimDefinition
  View: AnyStateView
}) {
  const { model } = definition
  const scenarios = useMemo(
    () => entry.scenarios.map((id) => definition.scenarios.find((s) => s.id === id)).filter((s) => s !== undefined),
    [entry, definition],
  )
  const [mode, setMode] = useState<Mode>('guided')
  const [scenarioId, setScenarioId] = useState(scenarios[0]?.id ?? '')
  const scenario = scenarios.find((s) => s.id === scenarioId) ?? scenarios[0]
  const [position, setPosition] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [speed, setSpeed] = useState<number>(SPEEDS[1].value)
  const [answers, setAnswers] = useState<Record<string, string>>({})
  const [sandbox, setSandbox] = useState<unknown[]>([])
  const [sandboxError, setSandboxError] = useState<string>()
  const completed = useRef(new Set<string>())

  const guided = useMemo(() => (scenario ? replay(model, scenario.run) : undefined), [model, scenario])
  const sandboxRun = useMemo(
    () => (scenario ? replay(model, { config: scenario.run.config, actions: sandbox }) : undefined),
    [model, scenario, sandbox],
  )
  const total = scenario?.run.actions.length ?? 0
  const pending =
    mode === 'guided'
      ? entry.predictions.find((p) => p.scenario === scenario?.id && p.beforeStep === position && !(p.id in answers))
      : undefined
  const lastPrediction = entry.predictions.find(
    (p) => p.scenario === scenario?.id && p.beforeStep === position - 1 && p.id in answers,
  )

  // Autoplay: one step per tick. It stops by itself at a prediction or at the end.
  const running = playing && !pending && position < total
  useEffect(() => {
    if (!running) return
    const timer = window.setTimeout(() => setPosition((p) => p + 1), speed)
    return () => window.clearTimeout(timer)
  }, [running, position, speed])

  // Reaching the end of a guided scenario is recorded once per visit, as study activity only.
  useEffect(() => {
    if (mode !== 'guided' || !scenario || position < total || total === 0 || completed.current.has(scenario.id)) return
    completed.current.add(scenario.id)
    recordEvents([
      {
        id: newId(),
        type: 'visualizer-scenario-completed',
        at: now(),
        visualizerId: entry.id,
        scenarioId: scenario.id,
        ...(entry.objectives[0] ? { conceptId: entry.objectives[0].concept } : {}),
      },
    ])
  }, [mode, scenario, position, total, entry])

  if (!scenario || !guided || !sandboxRun) return <Callout tone="warn">This visualizer has no scenarios.</Callout>

  const reset = (next?: string) => {
    if (next) setScenarioId(next)
    setPosition(0)
    setPlaying(false)
    setSandbox([])
    setSandboxError(undefined)
    setAnswers((a) =>
      Object.fromEntries(
        Object.entries(a).filter(
          ([id]) => !entry.predictions.some((p) => p.id === id && p.scenario === (next ?? scenarioId)),
        ),
      ),
    )
  }

  const frames =
    mode === 'guided' ? guided.frames.slice(0, Math.min(position, guided.frames.length - 1) + 1) : sandboxRun.frames
  const frame = frames[frames.length - 1]!
  const actions = mode === 'guided' ? scenario.run.actions : sandbox
  const timeline = frames.slice(1).map((f, i) => ({ label: model.describe(actions[i]), events: f.events }))
  const broken = (mode === 'guided' ? guided : sandboxRun).broken
  const narration = mode === 'guided' && position > 0 ? scenario.narration[position - 1] : undefined
  const available = mode === 'sandbox' ? (model.actions(frame.state) as unknown[]) : []

  const commit = (optionId: string) => {
    if (!pending) return
    setAnswers((a) => ({ ...a, [pending.id]: optionId }))
    recordEvents([
      {
        id: newId(),
        type: 'visualizer-prediction',
        at: now(),
        visualizerId: entry.id,
        scenarioId: scenario.id,
        predictionId: pending.id,
        correct: optionId === pending.answer,
      },
    ])
    setPosition((p) => p + 1)
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-3">
        <Segmented<Mode>
          label="Mode"
          value={mode}
          onChange={(m) => {
            setMode(m)
            reset()
          }}
          options={[
            { value: 'guided', label: 'Guided experiment' },
            { value: 'sandbox', label: 'Sandbox' },
          ]}
        />
        <Field
          label={mode === 'guided' ? 'Scenario' : 'Starting setup'}
          className="w-full min-w-0 sm:w-auto sm:min-w-64"
        >
          <Select value={scenario.id} onChange={(e) => reset(e.target.value)}>
            {scenarios.map((s) => (
              <option key={s.id} value={s.id}>
                {s.title}
              </option>
            ))}
          </Select>
        </Field>
      </div>

      <p className="text-sm">
        <span className="font-medium">{mode === 'guided' ? 'Notice: ' : 'Try: '}</span>
        {mode === 'guided' ? (
          <RichText text={scenario.goal} inline />
        ) : (
          'choose actions in any order and watch what changes. Undo and reset are always available.'
        )}
      </p>

      <Card className="space-y-3 p-3">
        {mode === 'guided' ? (
          <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Playback">
            <Button size="sm" onClick={() => reset()}>
              Reset
            </Button>
            <Button size="sm" disabled={position === 0} onClick={() => setPosition((p) => Math.max(0, p - 1))}>
              Step back
            </Button>
            <Button
              size="sm"
              variant="primary"
              disabled={position >= total || Boolean(pending)}
              onClick={() => setPosition((p) => p + 1)}
            >
              Step forward
            </Button>
            <Button
              size="sm"
              disabled={position >= total || Boolean(pending)}
              onClick={() => setPlaying(!running)}
              aria-pressed={running}
            >
              {running ? 'Pause' : 'Play'}
            </Button>
            <Select
              aria-label="Playback speed"
              className="w-28"
              value={speed}
              onChange={(e) => setSpeed(Number(e.target.value))}
            >
              {SPEEDS.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </Select>
            <span className="text-sm text-muted">
              Step {position} of {total}
            </span>
          </div>
        ) : (
          <div className="space-y-2">
            <div className="flex flex-wrap gap-2" role="group" aria-label="Actions">
              {available.map((a, i) => (
                <Button
                  key={i}
                  size="sm"
                  onClick={() => {
                    const step = model.apply(frame.state, a)
                    if (step.ok) {
                      setSandbox((s) => [...s, a])
                      setSandboxError(undefined)
                    } else setSandboxError(step.reason)
                  }}
                >
                  {model.describe(a)}
                </Button>
              ))}
              {available.length === 0 && (
                <span className="text-sm text-muted">No action is possible in this state.</span>
              )}
            </div>
            <div className="flex gap-2">
              <Button size="sm" disabled={!sandbox.length} onClick={() => setSandbox((s) => s.slice(0, -1))}>
                Undo
              </Button>
              <Button size="sm" onClick={() => reset()}>
                Reset
              </Button>
            </div>
            {sandboxError && <Callout tone="warn">{sandboxError}</Callout>}
          </div>
        )}
        <div aria-live="polite" className="text-sm">
          {narration && (
            <p>
              <RichText text={narration} inline />
            </p>
          )}
        </div>
        {pending && (
          <PredictionPanel key={pending.id} prompt={pending.prompt} options={pending.options} onCommit={commit} />
        )}
        {lastPrediction && (
          <Callout
            tone={answers[lastPrediction.id] === lastPrediction.answer ? 'ok' : 'info'}
            title={answers[lastPrediction.id] === lastPrediction.answer ? 'As you predicted' : 'Not what you predicted'}
          >
            <p>
              You predicted:{' '}
              <RichText
                text={lastPrediction.options.find((o) => o.id === answers[lastPrediction.id])?.text ?? ''}
                inline
              />
            </p>
            <p className="mt-1">
              <RichText text={lastPrediction.explanation} inline />
            </p>
          </Callout>
        )}
        {broken && (
          <Callout tone="bad" title="The model broke one of its own rules">
            At step {broken.index}: {broken.problems.join('; ')}. This is a bug in the visualizer; please report it.
          </Callout>
        )}
      </Card>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <Card className="p-3">
          <View state={frame.state} observation={model.observe(frame.state)} />
        </Card>
        <Card>
          <CardHeader title="Event timeline" actions={<Badge>{timeline.length} steps</Badge>} />
          <div className="p-3">
            <Timeline entries={timeline} />
          </div>
        </Card>
      </div>
    </div>
  )
}
