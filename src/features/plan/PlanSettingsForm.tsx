/** The plan settings editor. Shared by the Today page and the guided Home, so there is one editor. */
import { useState } from 'react'
import { updateSettings, useApp, useMeta } from '@/app/store'
import { CURRICULUM } from '@/content/curriculum'
import { GOAL_BY_ID, GOALS } from '@/content/goals'
import { TARGET_ROLE_LABEL, TARGET_ROLES } from '@/domain/content/goal'
import { PLAN_MODE_LABEL, PLAN_MODES } from '@/domain/plan/allocation'
import { PLAN_KIND_LABEL } from '@/domain/plan/daily'
import { PROJECT_BLOCK_MINUTES } from '@/domain/projects/plan'
import type { PlanActivityKind, PlanSettings } from '@/domain/types'
import { Checkbox, Collapsible, Field, Input, Segmented, Select } from '@/ui/primitives'

const BUDGETS = [15, 30, 45, 60, 90, 120] as const
const PREFERABLE: PlanActivityKind[] = [
  'practice',
  'new-concept',
  'delayed-check',
  'transfer',
  'module-practice',
  'rehearsal',
]

/** The optional project block: one project, a length within the daily minutes, and what it costs. */
function ProjectBlockSettings({
  settings,
  onChange,
}: {
  settings: PlanSettings
  onChange: (next: PlanSettings) => void
}) {
  const projects = useMeta().projects
  const block = settings.project
  const [custom, setCustom] = useState(
    Boolean(block && !(PROJECT_BLOCK_MINUTES as readonly number[]).includes(block.minutes)),
  )
  const setBlock = (next: PlanSettings['project']) => {
    const { project: _old, ...rest } = settings
    onChange(next ? { ...rest, project: next } : rest)
  }
  const clamp = (m: number) => Math.min(480, Math.max(5, Math.round(m)))
  const rest = block ? settings.minutes - block.minutes : settings.minutes
  return (
    <div className="space-y-2 sm:col-span-2">
      <p className="text-[13px] font-medium">Project block</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field
          label="Project"
          hint="Optional. Work on one engineering project in your own environment, one step at a time."
        >
          <Select
            value={block?.projectId ?? ''}
            onChange={(e) =>
              setBlock(
                e.target.value
                  ? { projectId: e.target.value, minutes: block?.minutes ?? Math.min(30, settings.minutes) }
                  : undefined,
              )
            }
          >
            <option value="">No project block</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.title}
              </option>
            ))}
          </Select>
        </Field>
        {block && (
          <Field label="Block length (minutes)">
            <div className="flex gap-2">
              <Select
                value={custom ? 'custom' : String(block.minutes)}
                onChange={(e) => {
                  if (e.target.value === 'custom') setCustom(true)
                  else {
                    setCustom(false)
                    setBlock({ ...block, minutes: Number(e.target.value) })
                  }
                }}
              >
                {PROJECT_BLOCK_MINUTES.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
                <option value="custom">Custom</option>
              </Select>
              {custom && (
                <Input
                  type="number"
                  min={5}
                  max={480}
                  aria-label="Custom block length in minutes"
                  value={block.minutes}
                  onChange={(e) =>
                    Number.isFinite(Number(e.target.value)) &&
                    setBlock({ ...block, minutes: clamp(Number(e.target.value)) })
                  }
                />
              )}
            </div>
          </Field>
        )}
      </div>
      {block && (
        <p className="text-xs text-muted">
          {rest >= 0
            ? `The block takes ${block.minutes} of your ${settings.minutes} minutes, leaving about ${rest} for everything else. Repair and due reviews still come first, so on a day with many reviews the block may not fit; the plan will say so.`
            : `The block is longer than your ${settings.minutes} daily minutes, so it will only be offered as optional. Shorten it or add minutes.`}{' '}
          Project work is study in your own environment: it never counts as evidence of what you know.
        </p>
      )}
    </div>
  )
}

/** Edits plan settings through `onChange`: saved at once when editing a plan, kept as a draft while setting one up. */
export function PlanSettingsForm({
  settings,
  onChange,
}: {
  settings: PlanSettings
  onChange: (next: PlanSettings) => void
}) {
  const interviewDate = useApp((s) => s.settings.interviewDate)
  const set = (patch: Partial<PlanSettings>) => onChange({ ...settings, ...patch })
  const setGoal = (goalId: string) => {
    const { goalId: _old, ...rest } = settings
    onChange(goalId ? { ...rest, goalId } : rest)
  }
  const toggle = <T,>(list: readonly T[], value: T, on: boolean): T[] =>
    on ? [...new Set([...list, value])] : list.filter((v) => v !== value)
  return (
    <div className="grid gap-4 p-4 sm:grid-cols-2">
      <Field
        label="Goal"
        hint={settings.goalId ? GOAL_BY_ID.get(settings.goalId)?.summary : 'No goal: everything is in scope.'}
      >
        <Select value={settings.goalId ?? ''} onChange={(e) => setGoal(e.target.value)}>
          <option value="">No particular goal</option>
          {GOALS.map((g) => (
            <option key={g.id} value={g.id}>
              {g.title}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Interview date" hint="Optional. Interview goals count the days to it.">
        <Input
          type="date"
          value={interviewDate ?? ''}
          onChange={(e) => updateSettings({ interviewDate: e.target.value || undefined })}
        />
      </Field>
      <div>
        <p className="mb-1 text-[13px] font-medium">Minutes on a study day</p>
        <Segmented
          label="Minutes on a study day"
          value={settings.minutes}
          options={BUDGETS.map((m) => ({ value: m, label: String(m) }))}
          onChange={(minutes) => set({ minutes })}
        />
      </div>
      <Field label="Study days a week">
        <Select value={settings.daysPerWeek} onChange={(e) => set({ daysPerWeek: Number(e.target.value) })}>
          {[1, 2, 3, 4, 5, 6, 7].map((d) => (
            <option key={d} value={d}>
              {d}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Target role" hint="Sets how deep new material goes. It is your choice, not a rating of you.">
        <Select
          value={settings.targetRole ?? 'senior'}
          onChange={(e) => set({ targetRole: e.target.value as NonNullable<PlanSettings['targetRole']> })}
        >
          {TARGET_ROLES.map((r) => (
            <option key={r} value={r}>
              {TARGET_ROLE_LABEL[r]}
            </option>
          ))}
        </Select>
      </Field>
      <div>
        <p className="mb-1 text-[13px] font-medium">Due reviews and new material</p>
        <Segmented
          label="Due reviews and new material"
          value={settings.mode ?? 'mixed'}
          options={PLAN_MODES.map((value) => ({ value, label: PLAN_MODE_LABEL[value] }))}
          onChange={(mode) => set({ mode })}
        />
        <p className="mt-1 text-[12px] text-muted">
          {(settings.mode ?? 'mixed') === 'mixed'
            ? 'When many reviews are due, about 70% of the time goes to them and the rest to new material.'
            : settings.mode === 'review-only'
              ? 'Due reviews take all the time they need; new material waits until they are done.'
              : 'About 30% of the time goes to due reviews and the rest to new material.'}
        </p>
      </div>
      <div>
        <p className="mb-1 text-[13px] font-medium">Theory and practice</p>
        <Segmented
          label="Theory and practice"
          value={settings.balance}
          options={[
            { value: 'theory', label: 'More theory' },
            { value: 'balanced', label: 'Balanced' },
            { value: 'practice', label: 'More practice' },
          ]}
          onChange={(balance) => set({ balance })}
        />
      </div>
      <div>
        <p className="mb-1 text-[13px] font-medium">Foundations</p>
        <Segmented
          label="Foundations"
          value={settings.foundations}
          options={[
            { value: 'skip', label: 'Skip' },
            { value: 'as-needed', label: 'When a prerequisite needs it' },
            { value: 'include', label: 'Include' },
          ]}
          onChange={(foundations) => set({ foundations })}
        />
      </div>
      <Collapsible title={`Preferred activities (${settings.preferred.length})`}>
        <div className="space-y-1.5">
          {PREFERABLE.map((k) => (
            <Checkbox
              key={k}
              checked={settings.preferred.includes(k)}
              onChange={(on) => set({ preferred: toggle(settings.preferred, k, on) })}
            >
              {PLAN_KIND_LABEL[k]}
            </Checkbox>
          ))}
        </div>
      </Collapsible>
      <ProjectBlockSettings settings={settings} onChange={onChange} />
      <Collapsible title={`Priority technologies (${settings.priorities.length})`} className="sm:col-span-2">
        <div className="grid gap-1.5 sm:grid-cols-3">
          {CURRICULUM.map((m) => (
            <Checkbox
              key={m.id}
              checked={settings.priorities.includes(m.id)}
              onChange={(on) => set({ priorities: toggle(settings.priorities, m.id as string, on) })}
            >
              {m.short}
            </Checkbox>
          ))}
        </div>
      </Collapsible>
    </div>
  )
}
