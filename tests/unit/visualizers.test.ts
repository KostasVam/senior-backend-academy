/**
 * Every registered visualizer, run for real: its scenarios exist and replay without error,
 * its invariants hold after every step, and each prediction's answer key is what the
 * simulation actually does. A passing test shows the model behaves as designed, not that it
 * reproduces the real system.
 */
import { describe, expect, it } from 'vitest'
import { replay } from '@/domain/sim/core'
import { SIMULATIONS } from '@/domain/sim/registry'
import { VIEWS } from '@/features/visualizers/views'
import { testContent } from '../helpers'

describe('visualizer registry', () => {
  it('has a model and a view for every entry, and an entry for every model', async () => {
    const content = await testContent()
    const ids = content.visualizers.map((v) => v.id).sort()
    expect(Object.keys(SIMULATIONS).sort()).toEqual(ids)
    expect(Object.keys(VIEWS).sort()).toEqual(ids)
  })

  it('replays every guided scenario deterministically with all invariants holding', async () => {
    const content = await testContent()
    for (const entry of content.visualizers) {
      const definition = await SIMULATIONS[entry.id]!()
      for (const id of entry.scenarios) {
        const scenario = definition.scenarios.find((s) => s.id === id)
        expect(scenario, `${entry.id}: scenario ${id}`).toBeDefined()
        expect(scenario!.narration, `${entry.id}/${id}: one narration line per action`).toHaveLength(
          scenario!.run.actions.length,
        )
        const out = replay(definition.model, scenario!.run)
        expect(out.error, `${entry.id}/${id}`).toBeUndefined()
        expect(out.broken, `${entry.id}/${id}`).toBeUndefined()
        expect(replay(definition.model, scenario!.run), `${entry.id}/${id} is deterministic`).toEqual(out)
        expect(JSON.parse(JSON.stringify(scenario!.run)), `${entry.id}/${id} serialises`).toEqual(scenario!.run)
      }
    }
  })

  it('asks at most one prediction at each scenario step, since the player shows only one there', async () => {
    const content = await testContent()
    for (const entry of content.visualizers) {
      const seen = new Set<string>()
      for (const p of entry.predictions) {
        const at = `${p.scenario}@${p.beforeStep}`
        expect(seen.has(at), `${entry.id}/${p.id}: another prediction is already asked at ${at}`).toBe(false)
        seen.add(at)
      }
    }
  })

  it('keys every prediction to what the simulation does next', async () => {
    const content = await testContent()
    for (const entry of content.visualizers) {
      const definition = await SIMULATIONS[entry.id]!()
      for (const p of entry.predictions) {
        const scenario = definition.scenarios.find((s) => s.id === p.scenario)!
        expect(p.beforeStep, `${entry.id}/${p.id}`).toBeLessThan(scenario.run.actions.length)
        const resolve = definition.resolvers[p.id]
        expect(resolve, `${entry.id}/${p.id} has a resolver`).toBeTypeOf('function')
        const frames = replay(definition.model, scenario.run).frames
        expect(resolve!(frames[p.beforeStep]!.state, frames[p.beforeStep + 1]!.state), `${entry.id}/${p.id}`).toBe(
          p.answer,
        )
      }
    }
  })
})
