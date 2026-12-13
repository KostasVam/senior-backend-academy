import type { HubId } from '@/domain/guided/hubs'
import type { IconName } from '@/ui/Icon'

export interface NavEntry {
  to: string
  label: string
  icon: IconName
  /** Keyboard shortcut after pressing G, e.g. "g d" for the dashboard. */
  key?: string
}

/**
 * The main navigation, in the three areas of the product: the Academy (learning), the
 * Engineering Labs (hands-on practice) and Interview Prep (rehearsal and assessment). Routes,
 * labels and shortcuts are unchanged by the grouping, so deep links keep working.
 */
export interface NavGroup {
  id: string
  /** Shown above the group; the first group has none. */
  title?: string
  entries: NavEntry[]
}

export const NAV_GROUPS: NavGroup[] = [
  {
    id: 'start',
    entries: [
      { to: '/', label: 'Dashboard', icon: 'dashboard', key: 'd' },
      { to: '/plan', label: 'Today', icon: 'clock', key: 'h' },
    ],
  },
  {
    id: 'academy',
    title: 'Academy',
    entries: [
      { to: '/foundations', label: 'Foundations', icon: 'layers', key: 'u' },
      { to: '/concepts', label: 'Concept Explorer', icon: 'table', key: 'p' },
      { to: '/lessons', label: 'Lessons', icon: 'note', key: 'o' },
      { to: '/modules', label: 'Study Modules', icon: 'modules', key: 'm' },
      { to: '/roadmap', label: 'Learning Roadmap', icon: 'map', key: 'r' },
      { to: '/specializations', label: 'Specializations', icon: 'track', key: 'x' },
      { to: '/flashcards', label: 'Flashcards', icon: 'flashcards', key: 'f' },
    ],
  },
  {
    id: 'labs',
    title: 'Engineering Labs',
    entries: [
      { to: '/code', label: 'Code Lab', icon: 'code', key: 'c' },
      { to: '/lab', label: 'System Design Studio', icon: 'lab', key: 'l' },
      { to: '/incidents', label: 'Production Incident Lab', icon: 'incident', key: 'i' },
      { to: '/visualizers', label: 'Interactive Visualizers', icon: 'play', key: 'g' },
      { to: '/drills', label: 'Skill Drills', icon: 'drill', key: 'k' },
      { to: '/projects', label: 'Engineering Projects', icon: 'project', key: 'j' },
    ],
  },
  {
    id: 'interview',
    title: 'Interview Prep',
    entries: [
      { to: '/diagnostic', label: 'Diagnostic Assessment', icon: 'diagnostic', key: 'a' },
      { to: '/interviews', label: 'Mock Interviews', icon: 'interview', key: 'v' },
      { to: '/exam', label: 'Exam Mode', icon: 'exam', key: 'e' },
      { to: '/trainer', label: 'Weakness Trainer', icon: 'trainer', key: 'w' },
      { to: '/stories', label: 'Story Bank', icon: 'story', key: 'y' },
    ],
  },
  {
    id: 'you',
    title: 'Your data',
    entries: [
      { to: '/analytics', label: 'Analytics', icon: 'analytics', key: 'n' },
      { to: '/bookmarks', label: 'Bookmarks', icon: 'bookmark', key: 'b' },
      { to: '/coach', label: 'AI Coach', icon: 'info' },
      { to: '/settings', label: 'Settings', icon: 'settings', key: 's' },
    ],
  },
]

export const NAV: NavEntry[] = NAV_GROUPS.flatMap((g) => g.entries)

export const SECONDARY_NAV: NavEntry[] = [
  { to: '/track', label: 'Accelerated track', icon: 'track', key: 't' },
  { to: '/coverage', label: 'Content coverage', icon: 'table' },
  { to: '/analytics/scoring', label: 'How scores work', icon: 'help' },
  { to: '/search', label: 'Search with filters', icon: 'search' },
]

/**
 * The guided navigation (docs/PART8_2_PLAN.md, section 5.1): the same pages, grouped by what the
 * learner wants to do. Each hub page links to the existing pages; every route above stays.
 */
export interface GuidedEntry extends NavEntry {
  hub: HubId
}

export const GUIDED_NAV: GuidedEntry[] = [
  { hub: 'home', to: '/', label: 'Home', icon: 'dashboard' },
  { hub: 'learn', to: '/learn', label: 'Learn', icon: 'note' },
  { hub: 'practise', to: '/practise', label: 'Practise', icon: 'code' },
  { hub: 'assess', to: '/assess', label: 'Assess', icon: 'exam' },
  { hub: 'progress', to: '/progress', label: 'My Progress', icon: 'analytics' },
  { hub: 'coach', to: '/coach', label: 'AI Coach', icon: 'info' },
]
