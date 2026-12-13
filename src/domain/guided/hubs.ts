/**
 * The guided navigation (docs/PART8_2_PLAN.md, section 5.1): six places named after what the
 * learner wants to do. They group the existing pages; no page, route or link changes.
 */
import type { PlanActivityKind } from '../types'

export type HubId = 'home' | 'learn' | 'practise' | 'assess' | 'progress' | 'coach'

/** Path prefixes of the pages each hub contains. The first match wins; order matters for `/`. */
const HUB_PAGES: readonly (readonly [HubId, readonly string[]])[] = [
  ['home', ['/home', '/plan', '/get-started']],
  [
    'learn',
    [
      '/learn',
      '/foundations',
      '/lessons',
      '/concepts',
      '/modules',
      '/paths',
      '/compare',
      '/specializations',
      '/visualizers',
      '/track',
    ],
  ],
  [
    'practise',
    ['/practise', '/code', '/lab', '/incidents', '/projects', '/drills', '/flashcards', '/session', '/question'],
  ],
  ['assess', ['/assess', '/diagnostic', '/interviews', '/exam', '/trainer']],
  ['progress', ['/progress', '/dashboard', '/analytics', '/roadmap', '/bookmarks', '/stories', '/coverage']],
  ['coach', ['/coach']],
]

const within = (path: string, prefix: string) => path === prefix || path.startsWith(`${prefix}/`)

/** The hub a page belongs to, for highlighting; undefined for Settings, search and sync pages. */
export function hubFor(pathname: string): HubId | undefined {
  if (pathname === '/' || pathname === '') return 'home'
  return HUB_PAGES.find(([, prefixes]) => prefixes.some((p) => within(pathname, p)))?.[0]
}

export type TodayGroup = 'repair' | 'reviews' | 'plan' | 'new' | 'practice' | 'assessment'

/** Today's plan on the Home, grouped by purpose. Every plan kind has exactly one group. */
export const TODAY_GROUP: Record<PlanActivityKind, TodayGroup> = {
  repair: 'repair',
  reviews: 'reviews',
  'new-concept': 'new',
  foundations: 'new',
  practice: 'practice',
  transfer: 'practice',
  'module-practice': 'practice',
  project: 'practice',
  'delayed-check': 'assessment',
  rehearsal: 'assessment',
  'study-plan': 'plan',
}

export const TODAY_GROUP_LABEL: Record<TodayGroup, string> = {
  repair: 'Misconception repair',
  reviews: 'Due reviews',
  plan: 'From your study plan',
  new: 'New learning',
  practice: 'Practice and application',
  assessment: 'Independent assessment',
}

export const TODAY_GROUP_ORDER: readonly TodayGroup[] = ['repair', 'reviews', 'plan', 'new', 'practice', 'assessment']
