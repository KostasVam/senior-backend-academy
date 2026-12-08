import { describe, expect, it } from 'vitest'
import { syncTitleWithHeading, titleFor } from '@/app/pageTitle'

const APP = 'Senior Backend Academy'

describe('page titles', () => {
  it('puts the heading first and the application name after it', () => {
    expect(titleFor('  Circuit   breakers ', APP)).toBe('Circuit breakers · Senior Backend Academy')
    expect(titleFor('', APP)).toBe(APP)
    expect(titleFor(undefined, APP)).toBe(APP)
    expect(titleFor(APP, APP)).toBe(APP)
  })

  it('follows the heading as the page renders and changes', async () => {
    const main = document.createElement('main')
    document.body.append(main)
    const stop = syncTitleWithHeading(main, APP)
    expect(document.title).toBe(APP)
    main.innerHTML = '<p role="status">Loading the content…</p>'
    main.innerHTML = '<h1>Dashboard</h1>'
    await Promise.resolve()
    expect(document.title).toBe('Dashboard · Senior Backend Academy')
    main.querySelector('h1')!.textContent = 'Today'
    await Promise.resolve()
    expect(document.title).toBe('Today · Senior Backend Academy')
    stop()
    expect(document.title).toBe(APP)
    main.remove()
  })
})
