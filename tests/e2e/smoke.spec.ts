import { expect, test, type Page } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'

async function open(page: Page, hash: string) {
  await page.goto(`./#${hash}`)
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
}

test('the dashboard loads with no console errors', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
  await open(page, '/')
  await expect(page.getByRole('navigation').first()).toBeVisible()
  expect(errors).toEqual([])
})

test('System Design Studio: place and connect components on the canvas, then submit', async ({ page }) => {
  await open(page, '/lab/design-url-shortener')
  await page
    .getByRole('navigation', { name: 'Studio workflow' })
    .getByRole('button', { name: /Architecture$/ })
    .click()

  const kind = page.getByRole('combobox', { name: 'Component to add' })
  await kind.selectOption('client')
  await page.getByRole('button', { name: 'Add component' }).first().click()
  await kind.selectOption('service')
  await page.getByRole('button', { name: 'Add component' }).first().click()

  const nodes = page.locator('.react-flow__node')
  await expect(nodes).toHaveCount(2)

  // Drag from a handle of the first node to the second node to connect them.
  const handle = nodes.nth(0).locator('.react-flow__handle-right')
  const target = nodes.nth(1).locator('.react-flow__handle-left')
  const from = (await handle.boundingBox())!
  const to = (await target.boundingBox())!
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2)
  await page.mouse.down()
  await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 12 })
  await page.mouse.up()
  await expect(page.locator('.react-flow__edge')).toHaveCount(1)

  // The work survives a reload (autosave to IndexedDB).
  await page.waitForTimeout(500)
  await page.reload()
  await page
    .getByRole('navigation', { name: 'Studio workflow' })
    .getByRole('button', { name: /Architecture$/ })
    .click()
  await expect(page.locator('.react-flow__node')).toHaveCount(2)
  await expect(page.locator('.react-flow__edge')).toHaveCount(1)

  await page.getByRole('button', { name: 'Lock baseline design' }).last().click()
  await page.getByRole('group', { name: /^How sure are you of your/ }).getByText('Sure', { exact: true }).click()
  await page.getByRole('button', { name: 'Reveal the reference' }).last().click()
  await page.getByRole('button', { name: 'Save this result' }).click()
  await expect(page.getByText(/^Saved .* at \d+%\.$/)).toBeVisible()
  // The confidence chosen before the reveal is the one recorded (data version 5).
  const designConfidence = `new Promise((resolve) => {
    const open = indexedDB.open('senior-backend-academy')
    open.onsuccess = () => {
      const all = open.result.transaction('attempts').objectStore('attempts').getAll()
      all.onsuccess = () => resolve(all.result.filter((a) => a.itemKind === 'design').map((a) => a.confidence))
    }
  })`
  await expect.poll(() => page.evaluate(designConfidence)).toEqual(['knew'])
})

test('System Design Studio: record and revise an assumption, challenge a given, and work in interview mode', async ({
  page,
}) => {
  await open(page, '/lab/design-bank-transfer?stage=assumptions')
  await expect(page.getByRole('heading', { name: /Assumptions/ })).toBeVisible()
  await expect(page.getByText('Stated by the scenario')).toBeVisible()

  // Challenge a capacity given: the statement itself stays as written.
  await page.getByRole('button', { name: 'Challenge this' }).first().click()
  await page
    .getByLabel('What you would question or confirm with the interviewer')
    .fill('Is this the peak or the average?')
  await page.getByRole('button', { name: 'Save the challenge' }).click()
  await expect(page.getByText('Your challenge:')).toBeVisible()

  // Add an assumption, then revise it: the earlier wording is kept.
  await page.getByRole('button', { name: 'Add an entry' }).click()
  await page.getByLabel('Statement').fill('Salary-day peak is eight times the average.')
  await page.getByRole('button', { name: 'Add to the register' }).click()
  await page.getByRole('button', { name: /^Revise: Salary-day/ }).click()
  await page.getByLabel('Statement').fill('Salary-day peak is ten times the average.')
  await page.getByRole('button', { name: 'Save the revision' }).click()
  await expect(page.getByText('Revised once')).toBeVisible()

  await page.waitForTimeout(500)
  await page.reload()
  await expect(page.getByText('Salary-day peak is ten times the average.')).toBeVisible()
  await expect(page.getByText('Your challenge:')).toBeVisible()

  // Interview mode hides the stage guidance and hint questions; guided shows them again.
  const guidance = page.getByText(/Write down every number you are assuming/)
  await expect(guidance).toBeVisible()
  await page.getByRole('radio', { name: 'Interview' }).click()
  await expect(guidance).toBeHidden()
  await expect(page.getByText(/Interview mode: hint questions/)).toBeVisible()
  await page.getByRole('radio', { name: 'Guided' }).click()
  await expect(guidance).toBeVisible()
})

test('System Design Studio: capacity workbench, undo and redo, and a critical workflow', async ({ page }) => {
  await open(page, '/lab/design-url-shortener?stage=capacity')
  await page.getByRole('button', { name: 'Add the calculation' }).click()
  // Defaults: 10 million users × 20 requests a day, peak 3× → 6,944 per second.
  await expect(page.getByText('6,944 per second', { exact: true })).toBeVisible()
  const users = page.getByLabel('Daily active users', { exact: true })
  await users.fill('20')
  await expect(page.getByText('13.9 thousand per second', { exact: true })).toBeVisible()
  await page.getByLabel('Peak factor over the daily average', { exact: true }).fill('0.5')
  await expect(page.getByText('Must be at least 1.')).toBeVisible()
  await expect(page.getByText('No result until every input is valid.')).toBeVisible()

  await page
    .getByRole('navigation', { name: 'Studio workflow' })
    .getByRole('button', { name: /Architecture$/ })
    .click()
  const kind = page.getByRole('combobox', { name: 'Component to add' })
  await kind.selectOption('client')
  await page.getByRole('button', { name: 'Add component' }).first().click()
  await kind.selectOption('service')
  await page.getByRole('button', { name: 'Add component' }).first().click()
  await expect(page.locator('.react-flow__node')).toHaveCount(2)
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(page.locator('.react-flow__node')).toHaveCount(1)
  await page.getByRole('button', { name: 'Redo' }).click()
  await expect(page.locator('.react-flow__node')).toHaveCount(2)

  await page
    .getByRole('navigation', { name: 'Studio workflow' })
    .getByRole('button', { name: /Critical workflows$/ })
    .click()
  await page.getByLabel('New workflow').fill('Create a short link')
  await page.getByRole('button', { name: 'Add the workflow' }).click()
  await page.getByRole('button', { name: 'Add a step' }).click()
  await page.getByLabel('Step 1: what happens').fill('POST /links')
  await expect(page.getByText('Not connected in the diagram')).toBeVisible()
  await page.waitForTimeout(500)
  await page.reload()
  await expect(page.getByLabel('Step 1: what happens')).toHaveValue('POST /links')
})

test('System Design Studio: a decision is recorded, locked with the baseline, revised after a failure, and exported', async ({
  page,
}) => {
  await open(page, '/lab/design-url-shortener?stage=decisions')
  await page.getByRole('button', { name: 'Record a decision' }).click()
  await page.getByLabel('Decision', { exact: true }).fill('Key generation: counter or hash')
  await page.getByLabel('Chosen approach').fill('Pre-allocated counter ranges per instance')
  await page.getByRole('button', { name: 'Record the decision' }).click()
  await expect(page.getByText('Baseline decision')).toBeVisible()

  await page
    .getByRole('navigation', { name: 'Studio workflow' })
    .getByRole('button', { name: /Architecture$/ })
    .click()
  await page.getByRole('combobox', { name: 'Component to add' }).selectOption('service')
  await page.getByRole('button', { name: 'Add component' }).first().click()
  await page.getByRole('button', { name: 'Lock baseline design' }).last().click()

  // After the lock the baseline decision cannot be edited, only superseded.
  await page
    .getByRole('navigation', { name: 'Studio workflow' })
    .getByRole('button', { name: /Decisions and trade-offs$/ })
    .click()
  await expect(page.getByRole('button', { name: /^Edit the decision/ })).toHaveCount(0)
  await page.getByRole('button', { name: 'Revise the decision Key generation: counter or hash' }).click()
  await page.getByLabel('Chosen approach').fill('Random keys with a uniqueness check')
  await page.getByRole('button', { name: 'Record the revision' }).click()
  await expect(page.getByText('Superseded', { exact: true })).toBeVisible()
  await expect(page.getByText('Revision', { exact: true })).toBeVisible()

  await page
    .getByRole('navigation', { name: 'Studio workflow' })
    .getByRole('button', { name: 'Failure scenarios' })
    .click()
  await page.getByLabel('Mitigation now').first().fill('Shed load at the edge')
  await page.getByRole('group', { name: /^How sure are you of your/ }).getByText('Sure', { exact: true }).click()
  await page.getByRole('button', { name: 'Reveal the reference' }).last().click()

  await expect(page.getByRole('heading', { name: 'Architectural judgment' })).toBeVisible()
  await page.getByRole('radio', { name: 'An interviewer' }).click()
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Design summary (Markdown)' }).click()
  const file = await download
  expect(file.suggestedFilename()).toBe('design-url-shortener-summary.md')
  const text = await readFile((await file.path())!, 'utf8')
  expect(text).toContain('Random keys with a uniqueness check')
  expect(text).toContain('Replaces “Key generation: counter or hash”')
  expect(text).toContain('**Mitigation:** Shed load at the edge')
})

test('System Design Studio: enriched pilots state the scenario, and their failure scenarios give structured context', async ({
  page,
}) => {
  await open(page, '/lab')
  await expect(page.getByText('Enriched Studio scenario', { exact: true })).toHaveCount(4)

  await open(page, '/lab/design-ticket-booking?stage=non-functional')
  await expect(page.getByText('Enriched Studio scenario', { exact: true })).toBeVisible()
  await expect(page.getByText('The same seat must never be sold to two buyers.')).toBeVisible()

  await page
    .getByRole('navigation', { name: 'Studio workflow' })
    .getByRole('button', { name: /Architecture$/ })
    .click()
  await page.getByRole('combobox', { name: 'Component to add' }).selectOption('service')
  await page.getByRole('button', { name: 'Add component' }).first().click()
  await page.getByRole('button', { name: 'Lock baseline design' }).last().click()
  await page
    .getByRole('navigation', { name: 'Studio workflow' })
    .getByRole('button', { name: 'Failure scenarios' })
    .click()
  await expect(page.getByText(/reasoning exercises/)).toBeVisible()
  await expect(page.getByText('Before it happens', { exact: true })).toHaveCount(4)
  await expect(page.getByText('What is observed', { exact: true })).toHaveCount(4)
})

test('Incident Lab: notebook, investigation, mitigation with recovery verification, and the debrief', async ({
  page,
}) => {
  await open(page, '/incidents/incident-redis-cache-stampede')
  await page.getByRole('button', { name: 'Start the investigation' }).click()

  // A hypothesis is recorded, then revised after evidence arrives; the revision is kept as history.
  await page.getByLabel('New hypothesis').fill('The database is undersized for normal traffic')
  await page.getByRole('button', { name: 'Add to the notebook' }).click()
  await page.getByLabel('Status').selectOption('plausible')
  const steps = page.getByRole('button', { name: /, \d+ minutes$/ })
  await steps.first().click()
  await steps.nth(1).click()
  await page.getByLabel('Status').selectOption('weakened')
  await expect(page.getByText('Revised 2×')).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Correlate events' })).toBeVisible()

  await page
    .getByPlaceholder(/What do you think is happening/)
    .fill('Many requests rebuild the same expired cache entry at once.')
  await page.getByRole('button', { name: 'Commit and see the candidate causes' }).click()

  await page.getByRole('radio').first().check()
  await page.getByRole('checkbox').first().check()
  const apply = page.getByRole('button', { name: 'Apply the mitigation' })
  await expect(apply).toBeDisabled()
  await page.getByLabel(/Side effects/).fill('Users may see slightly stale data while it is in place.')
  await apply.click()

  await expect(page.getByRole('heading', { name: 'Verify recovery' })).toBeVisible()
  await page.getByLabel('Signals that verify recovery').fill('Database CPU and p99 back to baseline.')
  await page.getByRole('group', { name: 'Has service recovered?' }).getByLabel('Partly').check()
  await page.getByRole('group', { name: 'Is the root cause eliminated?' }).getByLabel('No', { exact: true }).check()
  await page.getByRole('checkbox').last().check()
  await page.getByRole('group', { name: /^How sure are you of your/ }).getByText('Uncertain', { exact: true }).click()
  await page.getByRole('button', { name: 'Submit and see the debrief' }).click()
  await expect(page.getByRole('heading', { name: 'Debrief' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'What happened' })).toBeVisible()
  await expect(page.getByText('Service recovered: Partly · Root cause eliminated: No')).toBeVisible()
  await expect(page.getByText(/plausible → weakened/)).toBeVisible()

  // Judgment is ticked by an interviewer here; the score does not move.
  const total = await page
    .getByText(/^\d+(\.\d)?\/100$/)
    .first()
    .textContent()
  await expect(page.getByRole('heading', { name: 'Feedback by dimension' })).toBeVisible()
  await page.getByRole('radio', { name: 'An interviewer' }).click()
  await page.getByRole('checkbox', { name: /names a mechanism, not just a symptom/ }).check()
  await expect(page.getByText(/^\d+(\.\d)?\/100$/).first()).toHaveText(total!)

  // The postmortem is written, then exported.
  await page
    .getByLabel(/^Contributing factors/)
    .fill('Cache entries for hot keys all expired together; no request coalescing.')
  await expect(page.getByRole('heading', { name: /Postmortem \(1 of 14 sections\)/ })).toBeVisible()
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Postmortem (Markdown)' }).click()
  const file = await download
  expect(file.suggestedFilename()).toBe('incident-redis-cache-stampede-postmortem.md')
  expect(await readFile((await file.path())!, 'utf8')).toContain('no request coalescing')
})

test('Incident Lab: an enriched incident offers starting hypotheses, filterable logs, evidence after the mitigation and a reference for recovery', async ({
  page,
}) => {
  await open(page, '/incidents')
  await expect(page.getByText('Enriched evidence', { exact: true })).toHaveCount(4)

  await open(page, '/incidents/incident-retry-storm-cascade')
  await expect(page.getByRole('heading', { name: 'Concepts this incident exercises' })).toBeVisible()
  await page.getByRole('button', { name: 'Start the investigation' }).click()
  await page.getByRole('button', { name: 'Show common starting hypotheses' }).click()
  await page.getByRole('button', { name: 'Add', exact: true }).first().click()
  await expect(page.getByRole('heading', { name: 'Hypothesis notebook (1)' })).toBeVisible()

  // The storefront log is structured from the start and can be filtered by severity.
  await page
    .getByRole('button', { name: /, \d+ minutes$/ })
    .first()
    .click()
  const logs = page.getByRole('group', { name: /^Filter / }).first()
  await expect(logs).toBeVisible()
  const before = await page
    .getByText(/^\d+ of \d+ lines/)
    .first()
    .textContent()
  await logs.getByLabel('Severity').selectOption({ index: 1 })
  await expect(page.getByText(/^\d+ of \d+ lines/).first()).not.toHaveText(before!)

  await page
    .getByPlaceholder(/What do you think is happening/)
    .fill('Retries at every layer multiply load on a slow dependency.')
  await page.getByRole('button', { name: 'Commit and see the candidate causes' }).click()
  await page.getByRole('radio').first().check()
  for (const box of await page.getByRole('checkbox').all()) await box.check()
  await page.getByLabel(/Side effects/).fill('Some users get errors while load is shed.')
  await page.getByRole('button', { name: 'Apply the mitigation' }).click()
  await expect(page.getByText('After the mitigation', { exact: true }).first()).toBeVisible()

  await page.getByRole('group', { name: 'Has service recovered?' }).getByLabel('Yes').check()
  await page.getByRole('group', { name: 'Is the root cause eliminated?' }).getByLabel('No', { exact: true }).check()
  await page.getByRole('checkbox').last().check()
  await page.getByRole('group', { name: /^How sure are you of your/ }).getByText('Uncertain', { exact: true }).click()
  await page.getByRole('button', { name: 'Submit and see the debrief' }).click()
  await expect(page.getByRole('heading', { name: 'Evidence that pointed the wrong way' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Signals that verify recovery' })).toBeVisible()
  await expect(page.getByText('Points a good postmortem of this incident makes')).toBeVisible()
})

test('Learning integration: concepts, visualizers, paths and labs link to each other', async ({ page }) => {
  await open(page, '/visualizers/locks-deadlocks')
  await expect(page.getByRole('heading', { name: 'Apply it' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Come back to it later' })).toBeVisible()
  await page.getByRole('link', { name: 'From a thread to a safe concurrent update' }).click()

  await expect(page.getByRole('heading', { name: 'From a thread to a safe concurrent update' })).toBeVisible()
  await expect(page.getByText('Guided practice, not evidence').first()).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Come back to it later' })).toBeVisible()

  await open(page, '/concepts/deadlock')
  await expect(page.getByText('Interactive visualizers', { exact: true })).toBeVisible()

  await open(page, '/incidents/incident-postgres-deadlocks')
  await expect(page.getByText('Experiment with the mechanism:')).toBeVisible()
  await page
    .getByRole('link', { name: /deadlock/i })
    .first()
    .click()
  await expect(page).toHaveURL(/#\/(concepts|visualizers)\//)
})

test('Settings: export progress and import it again', async ({ page }) => {
  // Create some progress first: bookmark a question.
  await open(page, '/question/concurrency-jmm-001')
  await page
    .getByRole('button', { name: /bookmark/i })
    .first()
    .click()

  await open(page, '/settings')
  const downloadPromise = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Export progress' }).click()
  const download = await downloadPromise
  expect(download.suggestedFilename()).toMatch(/\.json$/)
  const file = JSON.parse(await readFile((await download.path())!, 'utf8')) as {
    format: string
    data: { itemState: { itemId: string; bookmarked: boolean }[] }
  }
  expect(file.format).toBe('sba-progress')
  expect(file.data.itemState.some((s) => s.itemId === 'concurrency-jmm-001' && s.bookmarked)).toBe(true)

  await page.getByLabel('Choose a progress file').setInputFiles((await download.path())!)
  await expect(page.getByRole('button', { name: 'Merge' })).toBeVisible()
  await page.getByRole('button', { name: 'Merge' }).click()
  await open(page, '/bookmarks')
  await expect(page.getByText('Lazy initialisation with double-checked locking')).toBeVisible()
})

test('Code Lab: SQL runs on a real PostgreSQL engine and is graded by its result', async ({ page }) => {
  await open(page, '/code/exercise-sql-never-paid')
  const editor = page.getByLabel('Your SQL')
  await editor.fill('SELECT id, name FROM customers ORDER BY id')
  await page.getByRole('button', { name: 'Run', exact: true }).click()
  await expect(page.getByText('Result · 5 rows')).toBeVisible({ timeout: 60_000 })
  await page.getByRole('button', { name: 'Submit' }).click()
  await expect(page.getByText('Expected 2 rows, but your result has 5.')).toBeVisible()

  await editor.fill(
    "SELECT id, name FROM customers c WHERE NOT EXISTS (SELECT 1 FROM orders o WHERE o.customer_id = c.id AND o.status = 'PAID') ORDER BY id",
  )
  await page.getByRole('button', { name: 'Explain plan' }).click()
  await expect(page.getByText(/Anti Join/)).toBeVisible()
  await page.getByRole('button', { name: 'Submit' }).click()
  await expect(page.getByText('Solved after 2 submits')).toBeVisible()
  await expect(page.getByText('Reference solution')).toBeVisible()
})

test('Code Lab: Python runs against test cases', async ({ page }) => {
  await open(page, '/code/exercise-py-top-k')
  await page.getByRole('button', { name: 'Run examples' }).click()
  await expect(page.getByText('Example cases: 0 of 2 passed')).toBeVisible({ timeout: 90_000 })
  await page
    .getByLabel('Your Python')
    .fill(
      'from collections import Counter\n\ndef top_k(words, k):\n    counts = Counter(words)\n    return sorted(counts, key=lambda w: (-counts[w], w))[:k]\n',
    )
  await page.getByRole('button', { name: 'Submit' }).click()
  await expect(page.getByText('Solved on the first submit')).toBeVisible()
  await open(page, '/code')
  await expect(page.getByText('Solved', { exact: true }).nth(1)).toBeVisible()
})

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
    expect(Object.keys(result)).toHaveLength(13)
    expect(Object.entries(result).filter(([, v]) => v !== 'blocked')).toEqual([])
    // Give any request that slipped through time to show up.
    await page.waitForTimeout(1500)
    expect(external).toEqual([])
    await context.close()
  })
}

test('the build publishes third-party notices for the code and both engines', async ({ request }) => {
  const response = await request.get('./third-party-notices.txt')
  expect(response.ok()).toBe(true)
  const text = await response.text()
  for (const name of [
    'react@',
    'zod@',
    '@electric-sql/pglite@',
    'pyodide@',
    '@fontsource-variable/inter@',
    'PostgreSQL (inside PGlite)',
    'CPython and its standard library',
  ])
    expect(text).toContain(name)
})

test('Lessons: reading progress is stored as events and survives a reload', async ({ page }) => {
  await open(page, '/lessons/hash-tables-and-hashmap')
  await expect(page.getByRole('heading', { level: 2, name: 'What this lesson builds on' })).toBeVisible()
  await page.getByRole('button', { name: 'Done, next step' }).click()
  await expect(page.getByRole('heading', { level: 2, name: 'Quick check: membership tests at scale' })).toBeVisible()
  const firstStep = page.getByRole('navigation', { name: 'Lesson steps' }).getByRole('button').first()
  await expect(firstStep).toContainText('✓')
  // Events are written at once; the pause only lets the IndexedDB transaction commit.
  await page.waitForTimeout(800)
  await page.reload()
  await expect(page.getByRole('navigation', { name: 'Lesson steps' }).getByRole('button').first()).toContainText('✓')
})

test('Concepts: a concept page offers Test Out, which starts a recall-first session', async ({ page }) => {
  await open(page, '/concepts')
  await page.getByRole('link', { name: 'Java HashMap internals' }).first().click()
  await expect(page.getByRole('heading', { name: 'What to do next' })).toBeVisible()
  await page.getByRole('button', { name: 'Test out', exact: true }).first().click()
  await expect(page).toHaveURL(/#\/session\//)
  await expect(page.getByText('Test Out', { exact: true }).first()).toBeVisible()
  // The first question fills the recall slot: no options until an answer from memory.
  await expect(page.getByLabel('Answer from memory first')).toBeVisible()
  await expect(page.getByRole('radio')).toHaveCount(0)
})

test('Today: the daily plan is reached by keyboard, fits the budget and keeps its settings after a reload', async ({
  page,
}) => {
  await open(page, '/')
  await page.keyboard.press('g')
  await page.keyboard.press('h')
  await expect(page).toHaveURL(/#\/plan$/)
  await page.getByRole('radio', { name: '15' }).first().click()
  await page.getByRole('button', { name: 'Use these settings' }).click()
  await expect(page.getByText('Plan for today · 15 minutes')).toBeVisible()
  // A 15-minute session is one coherent activity; anything else is listed as optional, without plan actions.
  await expect(page.getByRole('button', { name: 'Tomorrow' })).toHaveCount(1)
  await expect(page.getByText('If you have more time')).toBeVisible()
  await page.waitForTimeout(800)
  await page.reload()
  await expect(page.getByText('Plan for today · 15 minutes')).toBeVisible()
})

test('Settings: a progress file from before Part 4 (data version 1) imports and keeps its history', async ({
  page,
}) => {
  await open(page, '/settings')
  await page
    .getByLabel('Choose a progress file')
    .setInputFiles(fileURLToPath(new URL('../fixtures/exports/v1.json', import.meta.url)))
  await page.getByRole('button', { name: 'Replace' }).click()
  await expect(page.getByRole('button', { name: 'Replace' })).toBeHidden()
  await open(page, '/analytics')
  await expect(page.getByText('2 distinct items')).toBeVisible()
  // The bookmark and note in the old file survive too.
  await open(page, '/bookmarks')
  await expect(page.getByText('Revisit idempotent producer settings.')).toBeVisible()
})

test('Concept Explorer: a deep link opens a handbook view, which shows lesson text in place and switches by URL', async ({
  page,
}) => {
  await open(page, '/concepts/mvcc?view=mechanism')
  const views = page.getByRole('navigation', { name: 'Ways to explore this concept' })
  await expect(views.getByRole('button', { name: 'Understand the mechanism' })).toHaveAttribute('aria-current', 'page')
  await expect(page.getByRole('heading', { name: 'How it works' })).toBeVisible()
  await expect(page.getByRole('table').first()).toBeVisible()
  await views.getByRole('button', { name: 'Interview preparation' }).click()
  await expect(page).toHaveURL(/view=interview/)
  await views.getByRole('button', { name: 'Your progress' }).click()
  await expect(page).not.toHaveURL(/view=/)
  await expect(page.getByRole('heading', { name: 'What to do next' })).toBeVisible()
})

test('Concept Explorer: the connections graph is usable by keyboard and has the same content as a list', async ({
  page,
}) => {
  await open(page, '/concepts/write-skew?view=connections')
  const graph = page.getByRole('group', { name: /Concepts connected to/ })
  const mvcc = graph.getByRole('button', { name: /Multi-version concurrency control/ })
  await mvcc.focus()
  await page.keyboard.press('Enter')
  await expect(mvcc).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('button', { name: 'Show its connections' }).click()
  await expect(page.getByRole('region', { name: /Connections of Multi-version/ })).toBeVisible()
  await page.getByRole('button', { name: 'Move the focus here' }).click()
  await expect(page).toHaveURL(/concepts\/mvcc\?view=connections/)
  await page.getByRole('checkbox', { name: 'Related to' }).uncheck()
  await page.getByRole('button', { name: 'Reset the view' }).click()
  await expect(page.getByRole('checkbox', { name: 'Related to' })).toBeChecked()
})

test('Search: an abbreviation resolves to its meaning first, and filters narrow the results', async ({ page }) => {
  await open(page, '/search?q=isr')
  const first = page.getByRole('listitem').filter({ hasText: 'ISR: In-sync replicas' }).first()
  await expect(first).toBeVisible()
  await page.getByLabel('Kind').selectOption('concept')
  await expect(page).toHaveURL(/kind=concept/)
  await expect(page.getByText('ISR: In-sync replicas')).toHaveCount(0)
})

test('Comparisons and paths: a comparison is a real table, and a path marks reading as not evidence', async ({
  page,
}) => {
  await open(page, '/compare/float-vs-decimal')
  const table = page.getByRole('table')
  await expect(table.getByRole('columnheader').first()).toBeVisible()
  await expect(table.getByRole('rowheader', { name: 'How it fails in production' })).toBeVisible()
  await page
    .getByRole('link', { name: /Decimal arithmetic/ })
    .first()
    .click()
  await expect(page.getByText('Compared with look-alikes in:')).toBeVisible()
  await open(page, '/paths/bits-to-ledger')
  await expect(page.getByText(/Your evidence:/)).toBeVisible()
  const lessonStep = page
    .getByRole('listitem')
    .filter({ has: page.getByText('Lesson', { exact: true }) })
    .first()
  await expect(lessonStep.getByText('Reading, not evidence')).toBeVisible()
})

test('Visualizers: guided playback stops for a prediction and reveals the outcome; step back and sandbox undo work', async ({
  page,
}) => {
  await open(page, '/visualizers/kafka-consumer-groups')
  await page.getByLabel('Scenario').selectOption('crash-before-commit')
  const forward = page.getByRole('button', { name: 'Step forward' })
  for (let i = 0; i < 4; i++) await forward.click()
  await expect(page.getByRole('group', { name: 'Predict before you look' })).toBeVisible()
  await expect(forward).toBeDisabled()
  await page.getByLabel(/Nobody reads P0/).check()
  await page.getByRole('button', { name: /Commit my prediction/ }).click()
  await expect(page.getByText('As you predicted')).toBeVisible()
  await expect(page.getByRole('table', { name: 'State as a table' })).toContainText('stalled')
  await page.getByRole('button', { name: 'Step back' }).click()
  await expect(page.getByText('Step 4 of 8')).toBeVisible()
  await page.getByRole('radio', { name: 'Sandbox' }).click()
  await page.getByRole('button', { name: 'c1 polls and processes' }).click()
  await expect(page.getByRole('button', { name: 'Undo' })).toBeEnabled()
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(page.getByRole('button', { name: 'Undo' })).toBeDisabled()
})

test('Engineering Projects: start the LRU cache, record progress and a test run, and download the starter', async ({ page, request }) => {
  await open(page, '/projects')
  await page.getByRole('link', { name: 'LRU cache with constant-time operations' }).click()
  // The first page that needs the full content loads it; under many parallel workers that can take over 5 s.
  await expect(page.getByRole('heading', { level: 1, name: 'LRU cache with constant-time operations' })).toBeVisible({ timeout: 20_000 })
  await page.getByRole('button', { name: 'Start the project' }).click()

  // Setup: the starter link points at an archive the build served, outside the app's routes.
  const link = page.getByRole('link', { name: /Download the starter/ })
  await expect(link).toBeVisible()
  const href = (await link.getAttribute('href'))!
  expect(href).toBe('projects/lru-cache/lru-cache-starter-1.0.0.zip')
  const zip = await request.get(href)
  expect(zip.status()).toBe(200)
  expect((await zip.body()).subarray(0, 4).toString('hex')).toBe('504b0304')
  await expect(page.getByText(/The Academy ran this archive’s tests on/).first()).toBeVisible()

  // A stage: ticking a task starts it, a hint is revealed on request.
  await page.getByRole('navigation', { name: 'Project sections' }).getByRole('link', { name: 'Stages' }).click()
  await page.getByRole('navigation', { name: 'Stages' }).getByRole('link', { name: /Index and recency list/ }).click()
  await page.getByRole('checkbox', { name: /private node class/ }).check()
  await expect(page.getByRole('combobox', { name: 'Your status for this stage' })).toHaveValue('in-progress')
  await page.getByRole('button', { name: 'Reveal hint 1' }).click()
  await expect(page.getByText(/Store the key in the node/)).toBeVisible()

  // A test run, pasted as text: the totals are read from it and shown as reported.
  await page.getByRole('navigation', { name: 'Project sections' }).getByRole('link', { name: 'Test runs and records' }).click()
  await page.getByLabel('Output or summary').fill('[ERROR] Tests run: 17, Failures: 3, Errors: 0, Skipped: 0\n<img src=x onerror=alert(1)>')
  await page.getByRole('button', { name: 'Record the test run' }).click()
  await expect(page.getByText('14 passed, 3 failed (reported)')).toBeVisible()
  await page.getByText('Output', { exact: true }).click()
  await expect(page.getByText('<img src=x onerror=alert(1)>')).toBeVisible()
  expect(await page.locator('img[src="x"]').count()).toBe(0)

  // Everything survives a reload, and the activity is stored as events, never as attempts.
  await page.reload()
  await expect(page.getByText('14 passed, 3 failed (reported)')).toBeVisible()
  const stored = await page.evaluate<{ events: string[]; attempts: number }>(`new Promise((resolve) => {
    const req = indexedDB.open('senior-backend-academy');
    req.onsuccess = () => {
      const db = req.result;
      const tx = db.transaction(['events', 'attempts']);
      const ev = tx.objectStore('events').getAll();
      const at = tx.objectStore('attempts').getAll();
      tx.oncomplete = () => resolve({ events: ev.result.filter((e) => e.projectId === 'lru-cache').map((e) => e.type).sort(), attempts: at.result.length });
    };
  })`)
  expect(stored.events).toEqual(['project-hint-viewed', 'project-stage-started', 'project-started', 'project-test-report-recorded'])
  expect(stored.attempts).toBe(0)
})

test('Engineering Projects: the review workbench records a bounded failure experiment, a finding and the portfolio, and downloads an ADR template', async ({ page }) => {
  await open(page, '/projects/rate-limiter')
  await expect(page.getByRole('heading', { level: 1, name: /rate limiter/i })).toBeVisible({ timeout: 20_000 })
  await page.getByRole('button', { name: 'Start the project' }).click()

  // A failure experiment cannot be saved without the failure and its bound.
  await page.getByRole('navigation', { name: 'Project sections' }).getByRole('link', { name: 'Test runs and records' }).click()
  await page.getByRole('button', { name: 'Record an observation' }).click()
  await page.getByLabel('Title').fill('Redis stopped')
  await page.getByLabel('Actual observed behaviour').fill('Requests were denied for 30 s, then admitted again.')
  await page.getByRole('button', { name: 'Save the observation' }).click()
  await expect(page.getByRole('alert')).toHaveText('Say which failure you introduced.')
  await page.getByLabel('Failure introduced (required)').fill('docker compose stop redis')
  await page.getByLabel('Bound (required)').fill('Local stack only, 30 seconds.')
  await page.getByLabel('Business invariants restored').fill('No client exceeded its limit after Redis returned.')
  await page.getByRole('button', { name: 'Save the observation' }).click()
  await expect(page.getByText('docker compose stop redis')).toBeVisible()
  await expect(page.getByText(/Not stated yet: initial system state/)).toBeVisible()

  // The ADR template downloads as Markdown with the Academy's fields.
  const [adr] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'ADR template (Markdown)' }).click()])
  expect(adr.suggestedFilename()).toBe('adr-template.md')
  const text = await (await adr.createReadStream()).toArray()
  expect(Buffer.concat(text).toString('utf8')).toContain('## Revisit when')

  // Review: a strength, the defence prompts, the portfolio checklist and the review request warning.
  await page.getByRole('navigation', { name: 'Project sections' }).getByRole('link', { name: 'Review and interview' }).click()
  await page.getByRole('button', { name: 'Record a finding' }).click()
  await page.getByLabel('Kind').selectOption('strength')
  await page.getByRole('textbox', { name: 'Finding' }).fill('The failure policy is tested at an exact point.')
  await page.getByRole('button', { name: 'Save the finding' }).click()
  await expect(page.getByText('1 strength, 0 open concerns, 0 recommended improvements.')).toBeVisible()
  await expect(page.getByText('What would change at ten or a hundred times the load or data?')).toBeVisible()
  await page.getByRole('checkbox', { name: /Clear README/ }).check()
  await expect(page.getByText(/1 of 14 ticked/)).toBeVisible()
  await expect(page.getByText(/Do not paste credentials, access tokens, employer code/)).toBeVisible()

  // Independent assessment: six existing items, one of each kind.
  await page.getByRole('navigation', { name: 'Project sections' }).getByRole('link', { name: 'Independent assessment' }).click()
  for (const kind of ['Conceptual recall', 'Mechanism reasoning', 'Implementation reasoning', 'Failure diagnosis', 'Trade-off analysis', 'Transfer to a different scenario'])
    await expect(page.getByText(kind, { exact: true })).toBeVisible()

  // Survives a reload; none of it is an attempt.
  await page.reload()
  await page.getByRole('navigation', { name: 'Project sections' }).getByRole('link', { name: 'Review and interview' }).click()
  await expect(page.getByRole('checkbox', { name: /Clear README/ })).toBeChecked()
  const attempts = await page.evaluate<number>(`new Promise((resolve) => {
    const req = indexedDB.open('senior-backend-academy');
    req.onsuccess = () => { const r = req.result.transaction('attempts').objectStore('attempts').count(); r.onsuccess = () => resolve(r.result); };
  })`)
  expect(attempts).toBe(0)
})

test('Specializations: a track states its limits, shows evidence-only progress and starts a Test Out over a stage', async ({ page }) => {
  await open(page, '/specializations')
  await expect(page.getByRole('heading', { level: 1, name: 'Specializations' })).toBeVisible({ timeout: 20_000 })
  await expect(page.getByText(/Completing one is not a professional certification/)).toBeVisible()
  await page.getByRole('link', { name: 'Maritime software engineering' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Maritime software engineering' })).toBeVisible()
  await expect(page.getByText('A learning track, not a qualification')).toBeVisible()
  await expect(page.getByText(/0 of \d+ core concepts answered correctly in independent attempts/)).toBeVisible()
  await page.getByRole('button', { name: 'Test out of this stage' }).first().click()
  await expect(page).toHaveURL(/#\/session\//)
})

test('Today: an optional project block fits the budget, names one next step and opens the project', async ({ page }) => {
  await open(page, '/plan')
  await page.getByRole('radio', { name: '60' }).first().click()
  await page.getByRole('combobox', { name: /^Project Optional/ }).selectOption({ label: 'Satellite telemetry pipeline' })
  await page.getByLabel('Block length (minutes)').selectOption('30')
  await expect(page.getByText(/The block takes 30 of your 60 minutes/)).toBeVisible()
  await page.getByRole('button', { name: 'Use these settings' }).click()
  await expect(page.getByText('Plan for today · 60 minutes')).toBeVisible()
  const block = page.getByRole('listitem').filter({ hasText: 'Project work' }).first()
  await expect(block).toBeVisible()
  await expect(block.getByText('about 30 min')).toBeVisible()
  await block.getByRole('button', { name: 'Start' }).click()
  await expect(page).toHaveURL(/#\/(projects|concepts)\//)
})

test('Engineering Projects: the catalogue filters by language and by your own projects', async ({ page }) => {
  await open(page, '/projects')
  await expect(page.getByRole('heading', { level: 1, name: 'Engineering Projects' })).toBeVisible({ timeout: 20_000 })
  const total = await page.getByRole('status').filter({ hasText: /of \d+ projects/ }).textContent()
  await page.getByLabel('Language').selectOption('python')
  await expect(page.getByRole('status').filter({ hasText: /of \d+ projects/ })).not.toHaveText(total ?? '')
  await expect(page.getByText(/^Python ·/).first()).toBeVisible()
  await expect(page.getByText(/^Java ·/)).toHaveCount(0)
  await page.getByLabel('Your projects').selectOption('started')
  await expect(page.getByText('No project matches these filters')).toBeVisible()
  await page.getByRole('button', { name: 'Clear filters' }).click()
  await expect(page.getByRole('status').filter({ hasText: /of \d+ projects/ })).toHaveText(total ?? '')
})
