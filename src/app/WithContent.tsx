import { startTransition, useEffect, useState, type ReactNode } from 'react'
import { useParams, type Params } from 'react-router'
import { ContentVersionError, loadItems, type ContentIndex } from '@/content/repository'
import type { BodyRef } from '@/content/meta'
import { Button, Callout } from '@/ui/primitives'
import { ensureContent, ScopedContent, useApp, type AppState } from './store'

/** The item bodies a page shows, from its route parameters and the app state (Part 9B, P9B.4). */
export type ItemScope = (params: Readonly<Params>, state: AppState) => BodyRef[]

/**
 * Renders its children once the full content is loaded, and starts loading it if needed.
 * Pages that show item bodies (questions, lessons, labs, incidents) are wrapped in it by the
 * router; a page that needs the full content for one part only can wrap that part, with
 * `inline` for a smaller placeholder.
 *
 * Progress is never affected: it is derived from the start-up metadata, which is complete.
 */
export function WithContent({
  children,
  inline = false,
  items,
}: {
  children: ReactNode | ((content: ContentIndex) => ReactNode)
  inline?: boolean
  /** Load only these items' bodies (and their files), not the whole curriculum. */
  items?: ItemScope
}) {
  if (items) return <WithItems items={items}>{children}</WithItems>
  return <WithFullContent inline={inline}>{children}</WithFullContent>
}

function WithFullContent({ children, inline }: { children: ReactNode | ((content: ContentIndex) => ReactNode); inline: boolean }) {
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

/**
 * Loads the bodies of the items the page shows, and the files they are in, then renders the
 * page with that partial index (Part 9B, P9B.4). When the full content is already loaded it is
 * used instead. A load that fails is retried once by the repository; after that, or when the
 * files belong to another version of the Academy, the page says so and offers a reload.
 */
function WithItems({ items, children }: { items: ItemScope; children: ReactNode | ((content: ContentIndex) => ReactNode) }) {
  const full = useApp((s) => s.content)
  const meta = useApp((s) => s.meta)
  const params = useParams()
  const refs = items(params, useApp.getState())
  const key = JSON.stringify(refs)
  const [attempt, setAttempt] = useState(0)
  const [state, setState] = useState<{ key: string; content?: ContentIndex; error?: Error }>()
  useEffect(() => {
    if (full || !meta) return
    let live = true
    loadItems(JSON.parse(key) as BodyRef[], meta).then(
      // In a transition: the page's own code (a lazy route) can still be loading, and React then
      // keeps this placeholder instead of showing the route's fallback, whose reveal it holds back
      // for up to 300 ms (Part 9B: measured as a fixed ~300 ms on every page that loads items).
      (content) => live && startTransition(() => setState({ key, content })),
      (error: unknown) => live && setState({ key, error: error instanceof Error ? error : new Error(String(error)) }),
    )
    return () => {
      live = false
    }
  }, [key, full, meta, attempt])
  const content = full ?? (state?.key === key ? state.content : undefined)
  if (content) return <ScopedContent.Provider value={content}>{typeof children === 'function' ? children(content) : children}</ScopedContent.Provider>
  const error = state?.key === key ? state.error : undefined
  if (error) {
    const updated = error instanceof ContentVersionError
    return (
      <Callout tone="bad" title={updated ? 'The Academy was updated' : 'This content could not be loaded'} className="mx-auto mt-8 max-w-xl">
        <p>
          {updated
            ? 'A new version was published while this page was open. Reload to continue with it.'
            : 'The files did not load. A new version of the Academy may have been published while this page was open; reloading the page fetches it.'}{' '}
          Your progress is stored separately and is not affected.
        </p>
        <div className="mt-2 flex flex-wrap gap-2">
          {!updated && (
            <Button
              size="sm"
              onClick={() => {
                // Show the loading state while the retry runs, not the old error (Part 9B review).
                setState(undefined)
                setAttempt((n) => n + 1)
              }}
            >
              Try again
            </Button>
          )}
          <Button size="sm" variant={updated ? 'primary' : 'ghost'} onClick={() => location.reload()}>
            Reload the page
          </Button>
        </div>
      </Callout>
    )
  }
  return (
    <p className="py-8 text-sm text-muted" role="status" data-loading>
      Loading the content…
    </p>
  )
}
