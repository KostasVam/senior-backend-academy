import type { IconName } from '@/ui/Icon'

export interface NavEntry {
  to: string
  label: string
  icon: IconName
  /** Keyboard shortcut after pressing G, e.g. "g d" for the dashboard. */
  key?: string
}

export const NAV: NavEntry[] = [
  { to: '/', label: 'Dashboard', icon: 'dashboard', key: 'd' },
  { to: '/plan', label: 'Today', icon: 'clock', key: 'h' },
  { to: '/diagnostic', label: 'Diagnostic Assessment', icon: 'diagnostic', key: 'a' },
  { to: '/roadmap', label: 'Learning Roadmap', icon: 'map', key: 'r' },
  { to: '/lessons', label: 'Lessons', icon: 'note', key: 'o' },
  { to: '/concepts', label: 'Concepts', icon: 'table', key: 'p' },
  { to: '/modules', label: 'Study Modules', icon: 'modules', key: 'm' },
  { to: '/lab', label: 'System Design Lab', icon: 'lab', key: 'l' },
  { to: '/code', label: 'Code Lab', icon: 'code', key: 'c' },
  { to: '/incidents', label: 'Incident Simulator', icon: 'incident', key: 'i' },
  { to: '/interviews', label: 'Mock Interviews', icon: 'interview', key: 'v' },
  { to: '/stories', label: 'Story Bank', icon: 'story', key: 'y' },
  { to: '/exam', label: 'Exam Mode', icon: 'exam', key: 'e' },
  { to: '/trainer', label: 'Weakness Trainer', icon: 'trainer', key: 'w' },
  { to: '/drills', label: 'Skill Drills', icon: 'drill', key: 'k' },
  { to: '/flashcards', label: 'Flashcards', icon: 'flashcards', key: 'f' },
  { to: '/bookmarks', label: 'Bookmarks', icon: 'bookmark', key: 'b' },
  { to: '/analytics', label: 'Analytics', icon: 'analytics', key: 'n' },
  { to: '/settings', label: 'Settings', icon: 'settings', key: 's' },
]

export const SECONDARY_NAV: NavEntry[] = [
  { to: '/track', label: 'Accelerated track', icon: 'track', key: 't' },
  { to: '/coverage', label: 'Content coverage', icon: 'table' },
  { to: '/analytics/scoring', label: 'How scores work', icon: 'help' },
]
