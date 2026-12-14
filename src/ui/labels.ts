import type { Difficulty, Format, InjectionKind, EvidenceCategory, SectionKey } from '@/domain/content/schema'
import type { MasteryState } from '@/domain/mastery'
import type { Confidence, StudyMode } from '@/domain/types'
import type { Tone } from './primitives'

export const DIFFICULTY_LABEL: Record<Difficulty, string> = {
  foundational: 'Foundational',
  intermediate: 'Intermediate',
  advanced: 'Advanced',
  expert: 'Expert',
}

export const FORMAT_LABEL: Record<Format, string> = {
  'single-choice': 'Single choice',
  'multiple-choice': 'Multiple choice',
  'true-false': 'True or false',
  'predict-output': 'Predict the output',
  'identify-bug': 'Identify the bug',
  'concurrency-issue': 'Find the concurrency issue',
  complexity: 'Complexity',
  estimation: 'Estimation',
  'sql-analysis': 'SQL analysis',
  'execution-plan': 'Execution plan',
  'logs-metrics': 'Logs and metrics',
  'complete-code': 'Complete the code',
  'match-concepts': 'Match concepts',
  'order-steps': 'Order the steps',
  'compare-approaches': 'Compare approaches',
  'open-ended': 'Interview question',
  'case-study': 'Case study',
}

export const CONFIDENCE_LABEL: Record<Confidence, string> = {
  knew: 'I knew it',
  uncertain: 'I was uncertain',
  guessed: 'I guessed',
  'did-not-know': "I didn't know",
}

export const MODE_LABEL: Record<StudyMode, string> = {
  diagnostic: 'Diagnostic',
  practice: 'Topic practice',
  weakness: 'Weakness trainer',
  mock: 'Mock interview',
  exam: 'Exam',
  flashcards: 'Flashcards',
  lab: 'System Design Studio',
  incident: 'Production Incident Lab',
  code: 'Code Lab',
  'test-out': 'Test Out',
}

export const MASTERY_TONE: Record<MasteryState, Tone> = {
  'no-content': 'neutral',
  untested: 'neutral',
  thin: 'info',
  weak: 'bad',
  developing: 'warn',
  strong: 'ok',
}

export const SECTION_LABEL: Record<SectionKey, string> = {
  problem: 'Problem statement',
  functional: 'Functional requirements',
  nonFunctional: 'Non-functional requirements',
  workload: 'Workload assumptions',
  capacity: 'Capacity estimation',
  api: 'API design',
  dataModel: 'Data model',
  architecture: 'Architecture diagram',
  technology: 'Technology choices',
  scaling: 'Scaling strategy',
  consistency: 'Consistency model',
  failure: 'Failure handling',
  security: 'Security',
  monitoring: 'Monitoring',
  cost: 'Cost and complexity trade-offs',
}

export const INJECTION_LABEL: Record<InjectionKind, string> = {
  'traffic-10x': 'Traffic increases 10×',
  'broker-unavailable': 'The message broker becomes unavailable',
  'hot-partition': 'One partition becomes hot',
  'cache-expiry-storm': 'Many cache entries expire at once',
  'connection-pool-exhaustion': 'A connection pool is exhausted',
  'service-crash': 'A service instance crashes mid-request',
  'partial-deployment': 'A deployment is only partly rolled out',
  'retry-amplification': 'Retries amplify a slowdown',
  'resource-saturation': 'A resource saturates',
  'duplicate-delivery': 'A message is delivered twice',
  'db-primary-failure': 'Primary database fails',
  'kafka-consumer-lag': 'Kafka consumer lag grows',
  'network-partition': 'Network partition',
  'redis-unavailable': 'Redis becomes unavailable',
  'duplicate-financial-events': 'Duplicate financial events arrive',
  'replication-lag': 'Replication lag increases',
  'incompatible-migration': 'A migration introduces incompatible changes',
  'slow-downstream': 'A downstream API becomes slow',
  'processed-not-committed': 'Message processed but offset not committed',
  'region-failure': 'A cloud region becomes unavailable',
  'cross-tenant-exposure': "One tenant's data becomes visible to another",
  'signing-key-rotation': 'A token signing key is rotated',
}

export const EVIDENCE_LABEL: Record<EvidenceCategory, string> = {
  logs: 'Logs',
  'db-metrics': 'Database metrics',
  'kafka-metrics': 'Kafka metrics',
  resources: 'CPU and memory',
  traces: 'Distributed traces',
  config: 'Configuration',
  code: 'Code',
  deploys: 'Deployment history',
  jvm: 'JVM: threads and garbage collection',
  kubernetes: 'Kubernetes',
}

export function percent(value: number | null | undefined, digits = 0): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '–'
  return `${(value * 100).toFixed(digits)}%`
}

export function formatDuration(ms: number): string {
  const totalSeconds = Math.max(0, Math.round(ms / 1000))
  const h = Math.floor(totalSeconds / 3600)
  const m = Math.floor((totalSeconds % 3600) / 60)
  const s = totalSeconds % 60
  if (h) return `${h} h ${m} min`
  if (m) return `${m} min ${s.toString().padStart(2, '0')} s`
  return `${s} s`
}

export function formatClock(ms: number): string {
  const totalSeconds = Math.max(0, Math.ceil(ms / 1000))
  const h = Math.floor(totalSeconds / 3600)
  const m = Math.floor((totalSeconds % 3600) / 60)
  const s = totalSeconds % 60
  return `${h ? `${h}:` : ''}${h ? m.toString().padStart(2, '0') : m}:${s.toString().padStart(2, '0')}`
}

export function formatDate(timestamp: number): string {
  return new Date(timestamp).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
}

export function formatDateTime(timestamp: number): string {
  return new Date(timestamp).toLocaleString('en-GB', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export function relativeDay(timestamp: number, nowMs: number): string {
  const days = Math.round((timestamp - nowMs) / 86_400_000)
  if (days === 0) return 'today'
  if (days === 1) return 'tomorrow'
  if (days === -1) return 'yesterday'
  return days > 0 ? `in ${days} days` : `${-days} days ago`
}
