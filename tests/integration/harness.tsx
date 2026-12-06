import { render } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { routes } from '@/app/router'
import { bootstrap, useApp } from '@/app/store'
import type { PersistenceAdapter } from '@/domain/persistence/adapter'
import { MemoryAdapter } from '@/domain/persistence/memory'
import { testContent } from '../helpers'

/** Boots the store with the real content bank and the given storage. */
export async function bootApp(adapter: PersistenceAdapter = new MemoryAdapter()): Promise<void> {
  await bootstrap({ adapter, content: await testContent() })
  if (useApp.getState().status !== 'ready') throw new Error(`bootstrap failed: ${useApp.getState().error}`)
}

/** Renders the real route tree at `path` in a memory router. */
export function renderAt(path: string) {
  const router = createMemoryRouter(routes, { initialEntries: [path] })
  const utils = render(<RouterProvider router={router} />)
  return { ...utils, router }
}
