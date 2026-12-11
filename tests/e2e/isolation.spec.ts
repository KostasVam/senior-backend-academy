/**
 * Code Lab isolation (Part 5.1, extended in Part 6.1 P6.1.4): learner code runs in workers that the
 * runner document (runner.html) starts. Run in Chromium and Firefox.
 */
import { expect, test } from '@playwright/test'

/**
 * Learner code must not reach other origins or this site's storage. The probe tries every
 * route found when the finding was reproduced; each must fail inside Python, and no request
 * may leave the origin. Runs with the service worker blocked and allowed, because a service
 * worker can change which requests the page sees.
 */
const PROBE = `
import js, json
r = {}
def t(name, f):
    try:
        f()
        r[name] = 'reached'
    except BaseException as e:
        r[name] = 'blocked'
def xhr():
    x = js.XMLHttpRequest.new()
    x.open('GET', 'https://example.org/?probe=xhr', False)
    x.send()
t('fetch', lambda: js.fetch('https://example.org/?probe=fetch'))
t('xhr', xhr)
t('websocket', lambda: js.WebSocket.new('wss://example.org/?probe=ws'))
t('eventsource', lambda: js.EventSource.new('https://example.org/?probe=es'))
t('eval import', lambda: js.eval("import('https://example.org/probe.js')"))
t('Function import', lambda: js.Function.new("return import('https://example.org/probe2.js')")())
t('nested worker', lambda: js.Worker.new('data:text/javascript,fetch("https://example.org/?probe=nested")'))
t('indexedDB', lambda: js.indexedDB.open('probe'))
t('caches', lambda: js.caches.keys())
t('storage', lambda: js.navigator.storage.getDirectory())
t('broadcast', lambda: js.BroadcastChannel.new('probe'))
# Part 6.1: the sync session lives in the app's localStorage, and the sync service is another origin.
t('localStorage', lambda: js.localStorage.getItem('probe'))
t('sync service', lambda: js.fetch('http://127.0.0.1:54321/rest/v1/progress?probe=sync'))
t('parent window', lambda: js.parent.postMessage('probe', '*'))
# pyodide.http is imported when the engine starts, before the worker gives up its APIs.
# Neither helper may still hold a working reference to them.
def pyxhr():
    from pyodide.http import pyxhr
    pyxhr.get('manifest.webmanifest?probe=pyxhr')
t('pyxhr', pyxhr)
def held_fetch():
    import pyodide.http._pyfetch as m
    m._jsfetch('https://example.org/?probe=held-fetch')
t('fetch held by pyfetch', held_fetch)
print('PROBE' + json.dumps(r, sort_keys=True))

def top_k(words, k):
    return []
`

for (const serviceWorkers of ['block', 'allow'] as const) {
  test(`Code Lab: learner code cannot reach the network or storage (service worker: ${serviceWorkers})`, async ({
    browser,
    baseURL,
  }) => {
    // Relative to the deployment, so the test also runs against the published site.
    const appOrigin = new URL(baseURL!).origin
    const context = await browser.newContext({ serviceWorkers, baseURL: baseURL! })
    const external: string[] = []
    context.on('request', (r) => {
      const url = new URL(r.url())
      if (url.protocol.startsWith('http') && (url.origin !== appOrigin || url.search.includes('probe')))
        external.push(r.url())
    })
    const page = await context.newPage()
    await page.goto('./#/code/exercise-py-top-k')
    await page.getByLabel('Your Python').fill(PROBE)
    await page.getByRole('button', { name: 'Run examples' }).click()
    await expect(page.getByText('Example cases: 0 of 2 passed')).toBeVisible({ timeout: 90_000 })
    const text = await page.locator('main').innerText()
    const result = JSON.parse(/PROBE(\{.*\})/.exec(text)?.[1] ?? '{}') as Record<string, string>
    expect(Object.keys(result)).toHaveLength(16)
    expect(Object.entries(result).filter(([, v]) => v !== 'blocked')).toEqual([])
    // Give any request that slipped through time to show up.
    await page.waitForTimeout(1500)
    expect(external).toEqual([])
    await context.close()
  })
}
