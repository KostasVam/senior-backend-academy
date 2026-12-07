import { Link, useRouteError } from 'react-router'

/** Shown when a page throws while rendering or loading. */
export function RouteError() {
  const error = useRouteError()
  const message = error instanceof Error ? error.message : (error as { statusText?: string } | null)?.statusText
  return (
    <div className="mx-auto max-w-xl py-16 text-center">
      <h1 className="text-xl font-semibold">Something went wrong on this page</h1>
      {message && <p className="mt-2 font-mono text-sm text-muted">{message}</p>}
      <p className="mt-4 text-sm">
        Your progress is stored separately and is not affected. <Link className="text-accent underline" to="/">Back to the dashboard</Link>
      </p>
    </div>
  )
}

/** Shown for an address that matches no page. */
export function NotFound() {
  return (
    <div className="py-16 text-center">
      <h1 className="text-xl font-semibold">Page not found</h1>
      <p className="mt-2 text-sm">
        <Link className="text-accent underline" to="/">Back to the dashboard</Link>
      </p>
    </div>
  )
}
