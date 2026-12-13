/**
 * The guided hubs (docs/PART8_2_PLAN.md, section 5.1). Each groups existing pages by what the
 * learner wants to do; nothing here is a new feature, list or engine.
 */
import { Link } from 'react-router'
import { useDerived, useMeta } from '@/app/store'
import { now } from '@/domain/clock'
import { isDue } from '@/domain/srs'
import { Icon, type IconName } from '@/ui/Icon'
import { Card, PageHeader } from '@/ui/primitives'
import { ProgressCounts } from './ProgressCounts'

interface HubLink {
  to: string
  title: string
  icon: IconName
  description: string
  /** A fact from the learner's data, shown only when known. */
  note?: string
}

function HubGrid({ links }: { links: HubLink[] }) {
  return (
    <ul className="grid gap-3 sm:grid-cols-2">
      {links.map((l) => (
        <li key={l.to}>
          <Card className="h-full">
            <Link to={l.to} className="flex h-full gap-3 rounded-md p-4 hover:bg-surface-2">
              <Icon name={l.icon} className="mt-0.5 shrink-0 text-muted" />
              <span className="min-w-0">
                <span className="block font-medium">{l.title}</span>
                <span className="mt-0.5 block text-[13px] text-muted">{l.description}</span>
                {l.note && <span className="mt-1 block text-[13px] font-medium">{l.note}</span>}
              </span>
            </Link>
          </Card>
        </li>
      ))}
    </ul>
  )
}

function Hub({
  title,
  description,
  links,
  footer,
  intro,
}: {
  title: string
  description: string
  links: HubLink[]
  footer?: React.ReactNode
  /** Shown before the links, which then get a "Detailed views" heading. */
  intro?: React.ReactNode
}) {
  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <PageHeader title={title} description={description} />
      {intro}
      {intro && <h2 className="pt-2 text-sm font-semibold">Detailed views</h2>}
      <HubGrid links={links} />
      {footer}
    </div>
  )
}

export function LearnPage() {
  return (
    <Hub
      title="Learn"
      description="Study something new or go back over it: explanations, worked examples and the ideas behind them."
      links={[
        {
          to: '/lessons',
          title: 'Lessons',
          icon: 'note',
          description:
            'A few connected concepts at a time, from explanation and worked examples to answering on your own.',
        },
        {
          to: '/search?group=intent',
          title: 'Find a topic',
          icon: 'search',
          description:
            'Search everything by concept, module, language, time or level, grouped by what it is for: understand, practise, assess, troubleshoot, design or build.',
        },
        {
          to: '/foundations',
          title: 'Foundations',
          icon: 'layers',
          description: 'The computer science the advanced modules build on.',
        },
        {
          to: '/concepts',
          title: 'Concepts',
          icon: 'table',
          description:
            'Each idea as a quick refresher, a mechanism, in production or for an interview, and how it connects to others.',
        },
        {
          to: '/modules',
          title: 'Study modules',
          icon: 'modules',
          description: 'Twenty-one modules by domain, each with primers and questions.',
        },
        {
          to: '/paths',
          title: 'Knowledge paths',
          icon: 'map',
          description: 'Routes from computing foundations to a backend skill, across domains.',
        },
        {
          to: '/specializations',
          title: 'Specializations',
          icon: 'track',
          description: 'Curated tracks through the same content, with an order and a focus.',
        },
        {
          to: '/visualizers',
          title: 'Visualizers',
          icon: 'play',
          description: 'Small simulations of backend mechanisms: predict, then watch.',
        },
        {
          to: '/compare',
          title: 'Comparisons',
          icon: 'table',
          description: 'Ideas that are easy to mix up, side by side.',
        },
      ]}
    />
  )
}

export function PractisePage() {
  const meta = useMeta()
  const { reviews } = useDerived()
  const t = now()
  const due = [...reviews.values()].filter((r) => isDue(r, t) && meta.questionById.has(r.itemId)).length
  return (
    <Hub
      title="Practise"
      description="Use what you studied: answer, build, design and debug. Practice shows what you can do; only your answers in the Academy count as evidence."
      links={[
        {
          to: '/trainer',
          title: 'Due reviews and weak spots',
          icon: 'trainer',
          description:
            'Questions chosen from your own history: confident mistakes first, then wrong answers and due reviews.',
          ...(due > 0 ? { note: `${due} review${due === 1 ? '' : 's'} due now` } : {}),
        },
        {
          to: '/code',
          title: 'Code Lab',
          icon: 'code',
          description: 'SQL and Python exercises that really run, inside this browser tab.',
        },
        {
          to: '/lab',
          title: 'System Design Studio',
          icon: 'lab',
          description: 'Work a design the way an interview runs, then test it against failures.',
        },
        {
          to: '/incidents',
          title: 'Production Incident Lab',
          icon: 'incident',
          description: 'Diagnose and mitigate a production incident within a time budget.',
        },
        {
          to: '/projects',
          title: 'Engineering Projects',
          icon: 'project',
          description: 'Build complete systems in your own environment, stage by stage.',
        },
        {
          to: '/drills',
          title: 'Skill Drills',
          icon: 'drill',
          description: 'The question bank cut by the skill you exercise instead of the topic.',
        },
        {
          to: '/flashcards',
          title: 'Flashcards',
          icon: 'flashcards',
          description: 'Quick revision on a spaced-repetition schedule.',
        },
        {
          to: '/modules',
          title: 'Practice by module',
          icon: 'modules',
          description: 'Choose a module or subtopic and practise its questions.',
        },
      ]}
    />
  )
}

export function AssessPage() {
  return (
    <Hub
      title="Assess"
      description="Check what you can do on your own, without hints or feedback until the end."
      links={[
        {
          to: '/concepts',
          title: 'Test Out',
          icon: 'check',
          description:
            'Open a concept and take its short independent check, to prove what you already know rather than study it again.',
        },
        {
          to: '/diagnostic',
          title: 'Diagnostic',
          icon: 'diagnostic',
          description: 'A sample of the whole curriculum to find where your gaps are.',
        },
        {
          to: '/interviews',
          title: 'Mock interviews',
          icon: 'interview',
          description: 'A timed technical interview with follow-ups that get harder.',
        },
        {
          to: '/exam',
          title: 'Exam mode',
          icon: 'exam',
          description: 'Timed, shuffled questions with no feedback until you submit.',
        },
        {
          to: '/trainer',
          title: 'Weakness trainer',
          icon: 'trainer',
          description: 'Questions from your own history, each with the reason it was picked.',
        },
      ]}
    />
  )
}

export function ProgressPage() {
  return (
    <Hub
      title="My Progress"
      description="Where you stand, from your own answers. Finished activities show effort; only independent answers show what you can do."
      intro={<ProgressCounts />}
      links={[
        {
          to: '/dashboard',
          title: 'Dashboard',
          icon: 'dashboard',
          description: 'Reviews due, accuracy, calibration, module mastery and recent mistakes.',
        },
        {
          to: '/analytics',
          title: 'Analytics',
          icon: 'analytics',
          description: 'Statistics from every attempt: what you knew and what you retained.',
        },
        {
          to: '/roadmap',
          title: 'Learning Roadmap',
          icon: 'map',
          description: 'What to study next in each subtopic, from your answers.',
        },
        {
          to: '/modules',
          title: 'Module mastery',
          icon: 'modules',
          description: 'Mastery by module and subtopic; untested is shown as untested.',
        },
        {
          to: '/bookmarks',
          title: 'Bookmarks and notes',
          icon: 'bookmark',
          description: 'Items you bookmarked, annotated or reported.',
        },
        { to: '/stories', title: 'Story Bank', icon: 'story', description: 'Your behavioural stories in STAR form.' },
      ]}
    />
  )
}
