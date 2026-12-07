import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { useContent } from '@/app/store'
import { labConnections } from '@/domain/concepts/integration'
import { Card } from '@/ui/primitives'

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <p>
      <span className="text-muted">{label}: </span>
      {children}
    </p>
  )
}

function Links({ items }: { items: { to: string; title: string }[] }) {
  return (
    <>
      {items.map((x, i) => (
        <span key={x.to}>
          {i > 0 && ' · '}
          <Link to={x.to} className="underline underline-offset-2">
            {x.title}
          </Link>
        </span>
      ))}
    </>
  )
}

/** Concepts a design or incident exercises, what to know first, and where to go around it. */
export function LabConnections({
  kind,
  id,
  title,
}: {
  kind: 'design' | 'incident'
  id: string
  /** Omit to render without a card or heading, inside a container that has one. */
  title?: string
}) {
  const content = useContent()
  const c = labConnections(kind, id, content)
  if (!c.concepts.length && !c.visualizers.length && !c.paths.length) return null
  const body = (
    <>
      {c.concepts.length > 0 && (
        <ul className="flex flex-wrap gap-2 text-[13px]">
          {c.concepts.map((x) => (
            <li key={x.id}>
              <Link to={`/concepts/${x.id}`} className="rounded-md border border-line px-2 py-1 hover:bg-surface-2">
                {x.title}
              </Link>
            </li>
          ))}
        </ul>
      )}
      {c.prerequisites.length > 0 && (
        <Row label="Assumes you know">
          <Links items={c.prerequisites.slice(0, 8).map((x) => ({ to: `/concepts/${x.id}`, title: x.title }))} />
        </Row>
      )}
      {c.visualizers.length > 0 && (
        <Row label="Experiment with the mechanism">
          <Links items={c.visualizers.map((v) => ({ to: `/visualizers/${v.id}`, title: v.title }))} />
        </Row>
      )}
      {c.paths.length > 0 && (
        <Row label="On the knowledge paths">
          <Links items={c.paths.map((p) => ({ to: `/paths/${p.id}`, title: p.title }))} />
        </Row>
      )}
    </>
  )
  if (!title) return <div className="space-y-2 text-[14px]">{body}</div>
  return (
    <Card className="space-y-2 p-5 text-[14px]">
      <h2 className="text-base font-semibold">{title}</h2>
      {body}
    </Card>
  )
}
