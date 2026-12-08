import { Link, useRouteError } from 'react-router'
import { Button } from '@/ui/primitives'
import { isChunkLoadError } from './chunkError'

/** Shown when a page throws while rendering or loading. */
export function RouteError() {
  const error = useRouteError()
  const message = error instanceof Error ? error.message : (error as { statusText?: string } | null)?.statusText
  const chunk = isChunkLoadError(error)
  const offline = typeof navigator !== 'undefined' && navigator.onLine === false
  return (
    <div className="mx-auto max-w-xl py-16 text-center">
      <h1 className="text-xl font-semibold">
        {chunk ? 'This page could not be loaded' : 'Something went wrong on this page'}
      </h1>
      <p className="mt-3 text-sm">
        {chunk
          ? offline
            ? 'The device is offline and this page is not stored for offline use yet. Connect and reload.'
            : 'Its files could not be downloaded. A new version of the Academy may have been published; reloading fetches it.'
          : 'Reloading the page usually helps.'}{' '}
        Your progress is stored separately and is not affected.
      </p>
      <div className="mt-5 flex flex-wrap justify-center gap-2">
        <Button variant="primary" onClick={() => window.location.reload()}>
          Reload the page
        </Button>
        <Link className="inline-flex items-center rounded-md border border-line px-3 text-sm hover:bg-surface-2" to="/">
          Back to the dashboard
        </Link>
      </div>
      {message && (
        <details className="mt-6 text-left text-xs text-muted">
          <summary className="cursor-pointer">Technical details</summary>
          <p className="mt-2 font-mono break-all">{message}</p>
        </details>
      )}
    </div>
  )
}

/** Shown for an address that matches no page. */
export function NotFound() {
  return (
    <div className="py-16 text-center">
      <h1 className="text-xl font-semibold">Page not found</h1>
      <p className="mt-2 text-sm">
        <Link className="text-accent underline" to="/">
          Back to the dashboard
        </Link>
      </p>
    </div>
  )
}
