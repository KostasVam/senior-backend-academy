import { useEffect, type ReactNode } from 'react'
import type { ContentIndex } from '@/content/repository'
import { Button, Callout } from '@/ui/primitives'
import { ensureContent, useApp } from './store'

/**
 * Renders its children once the full content is loaded, and starts loading it if needed.
 * Pages that show item bodies (questions, lessons, labs, incidents) are wrapped in it by the
 * router; a page that needs the full content for one part only can wrap that part, with
 * `inline` for a smaller placeholder.
 *
 * Progress is never affected: it is derived from the start-up metadata, which is complete.
 */
export function WithContent({ children, inline = false }: { children: ReactNode | ((content: ContentIndex) => ReactNode); inline?: boolean }) {
  const content = useApp((s) => s.content)
  const error = useApp((s) => s.contentError)
  useEffect(() => {
    if (!content && !error) void ensureContent()
  }, [content, error])

  if (content) return <>{typeof children === 'function' ? children(content) : children}</>
  if (error) {
    const offline = typeof navigator !== 'undefined' && !navigator.onLine
    return (
      <Callout tone="bad" title="This content could not be loaded" {...(!inline && { className: 'mx-auto mt-8 max-w-xl' })}>
        <p>
          {offline
            ? 'You are offline, and this part of the Academy has not been stored on this device yet. Connect once and open the Academy again; after that it works offline.'
            : 'The files did not load. A new version of the Academy may have been published while this page was open; reloading the page fetches it.'}{' '}
          Your progress is stored separately and is not affected.
        </p>
        <div className="mt-2 flex flex-wrap gap-2">
          <Button size="sm" onClick={() => void ensureContent()}>
            Try again
          </Button>
          <Button size="sm" variant="ghost" onClick={() => location.reload()}>
            Reload the page
          </Button>
        </div>
      </Callout>
    )
  }
  return (
    <p className={inline ? 'text-sm text-muted' : 'py-8 text-sm text-muted'} role="status" data-loading>
      Loading the content…
    </p>
  )
}
