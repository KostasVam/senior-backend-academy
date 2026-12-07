/**
 * Every simulation model, by visualizer id, loaded on demand so that each visualizer is its own
 * chunk. The content registry (`src/content/visualizers/`) describes the same ids.
 */
import type { GuidedScenario, SimModel } from './core'

export interface SimDefinition<C, S, A, O = unknown> {
  model: SimModel<C, S, A, O>
  scenarios: GuidedScenario<C, A>[]
  /**
   * For each prediction id: the option that the simulation makes true, given the state before
   * and after the predicted step. Tests compare it with the answer key in the content.
   */
  resolvers: Record<string, (before: S, after: S) => string>
}

// The registry holds models of different types; callers use each one with its own types.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type AnySimDefinition = SimDefinition<any, any, any, any>

export const SIMULATIONS: Record<string, () => Promise<AnySimDefinition>> = {
  'kafka-consumer-groups': () => import('./kafkaConsumerGroups').then((m) => m.definition),
  'kafka-delivery-semantics': () => import('./kafkaDelivery').then((m) => m.definition),
  'transactions-isolation': () => import('./pgIsolation').then((m) => m.definition),
  'locks-deadlocks': () => import('./pgLocks').then((m) => m.definition),
  'java-thread-interleaving': () => import('./javaThreads').then((m) => m.definition),
  'transactional-outbox': () => import('./outbox').then((m) => m.definition),
}
