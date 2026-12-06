import { Link } from 'react-router'
import { useContent, useDerived } from '@/app/store'
import { CURRICULUM, DOMAINS } from '@/content/curriculum'
import { percent } from '@/ui/labels'
import { MasteryBadge } from '@/ui/MasteryBadge'
import { Meter, PageHeader } from '@/ui/primitives'

export function ModulesPage() {
  const content = useContent()
  const { mastery } = useDerived()
  return (
    <div>
      <PageHeader
        title="Study modules"
        description="Twenty-one modules grouped by domain. Mastery combines how well you answered with how much of the module you have tested, so it only grows with real evidence."
      />
      <div className="space-y-8">
        {DOMAINS.map((domain) => {
          const modules = CURRICULUM.filter((m) => m.domain === domain.id)
          return (
            <section key={domain.id} aria-labelledby={`domain-${domain.id}`}>
              <h2 id={`domain-${domain.id}`} className="mb-3 text-sm font-semibold text-muted">
                {domain.title}
              </h2>
              <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {modules.map((m) => {
                  const mm = mastery.modules.get(m.id)
                  const count = content.questionsByModule.get(m.id)?.length ?? 0
                  const extra = m.id === 'system-design' ? content.designs.length : content.incidents.filter((i) => i.module === m.id).length
                  return (
                    <li key={m.id}>
                      <Link to={`/modules/${m.id}`} className="block h-full rounded-lg border border-line bg-surface p-4 hover:border-line-strong">
                        <div className="flex items-start justify-between gap-2">
                          <p className="text-xs text-muted">Module {m.number}</p>
                          {mm && <MasteryBadge state={mm.state} stale={mm.stale} />}
                        </div>
                        <h3 className="mt-1 font-semibold">{m.title}</h3>
                        <p className="mt-1 line-clamp-2 text-[13px] text-muted">{m.description}</p>
                        <div className="mt-3 space-y-1.5">
                          <div className="flex justify-between text-xs">
                            <span className="text-muted">Mastery</span>
                            <span className="tabular-nums">{mm && mm.itemsAttempted ? percent(mm.mastery) : 'untested'}</span>
                          </div>
                          <Meter value={mm?.mastery ?? 0} label={`${m.title} mastery`} />
                          <p className="text-xs text-muted">
                            {count} questions{extra ? ` · ${extra} ${m.id === 'system-design' ? 'design scenarios' : 'incidents'}` : ''} · {mm?.itemsAttempted ?? 0} attempted
                          </p>
                        </div>
                      </Link>
                    </li>
                  )
                })}
              </ul>
            </section>
          )
        })}
      </div>
    </div>
  )
}
