/**
 * The picture of each visualizer's state, by id, loaded on demand with its model.
 *
 * A view receives the current state and its observation, and must also render them as text
 * (a table or list), so that everything shown in a drawing is available without it.
 */
import type { ComponentType } from 'react'

export interface StateViewProps<S = unknown, O = unknown> {
  state: S
  observation: O
}

// Views of different models take different state types; each is used with its own model.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type AnyStateView = ComponentType<StateViewProps<any, any>>

export const VIEWS: Record<string, () => Promise<AnyStateView>> = {
  'kafka-consumer-groups': () => import('./KafkaViews').then((m) => m.ConsumerGroupView as AnyStateView),
  'kafka-delivery-semantics': () => import('./KafkaViews').then((m) => m.DeliveryView as AnyStateView),
  'transactions-isolation': () => import('./PostgresViews').then((m) => m.IsolationView as AnyStateView),
  'locks-deadlocks': () => import('./PostgresViews').then((m) => m.LocksView as AnyStateView),
  'java-thread-interleaving': () => import('./JavaViews').then((m) => m.ThreadsView as AnyStateView),
  'transactional-outbox': () => import('./OutboxView').then((m) => m.OutboxView as AnyStateView),
}
