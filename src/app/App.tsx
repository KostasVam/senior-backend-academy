import { useEffect, useState } from 'react'
import { RouterProvider } from 'react-router'
import { createAppRouter } from './router'
import { bootstrap, useApp } from './store'
import { startCloud } from './sync'

export function App() {
  const status = useApp((s) => s.status)
  const error = useApp((s) => s.error)
  const [router] = useState(createAppRouter)
  useEffect(() => {
    void bootstrap().then(startCloud)
  }, [])
  // Follow the operating system when the theme is "system".
  useEffect(() => {
    if (typeof matchMedia !== 'function') return
    const query = matchMedia('(prefers-color-scheme: dark)')
    const onChange = () => {
      if (useApp.getState().settings.theme === 'system') document.documentElement.classList.toggle('dark', query.matches)
    }
    query.addEventListener('change', onChange)
    return () => query.removeEventListener('change', onChange)
  }, [])

  if (status === 'loading') {
    return (
      <div className="grid min-h-dvh place-items-center text-sm text-muted" role="status" data-loading>
        Loading the question bank…
      </div>
    )
  }
  if (status === 'error') {
    return (
      <div className="mx-auto max-w-lg px-4 py-20" role="alert">
        <h1 className="text-xl font-semibold">The application could not start</h1>
        <p className="mt-2 font-mono text-sm text-muted">{error}</p>
        <p className="mt-4 text-sm">Reload the page. If this keeps happening, your browser may be blocking local storage or scripts.</p>
      </div>
    )
  }
  return <RouterProvider router={router} />
}
