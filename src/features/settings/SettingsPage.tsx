import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import { APP_VERSION } from '@/app/version'
import { NAV, SECONDARY_NAV } from '@/app/nav'
import { currentSnapshot, emptySnapshot, flushWrites, replaceAllData, updateSettings, useApp, useMeta } from '@/app/store'
import { now } from '@/domain/clock'
import { buildExport, ImportError, mergeSnapshots, parseImport, type ImportPreview } from '@/domain/persistence/exportImport'
import type { Theme } from '@/domain/types'
import { formatDate, formatDateTime } from '@/ui/labels'
import { Button, Callout, Card, CardHeader, Field, Input, PageHeader, Segmented, Select } from '@/ui/primitives'
import { useSyncStatus } from '@/app/sync/status'
import { CloudSyncCard } from '@/features/sync/CloudSyncCard'
import { OfflineCard } from './OfflineCard'

/** Every "g then a letter" shortcut, from the navigation itself so the list cannot drift. */
const JUMP_KEYS = [...NAV, ...SECONDARY_NAV]
  .filter((n) => n.key)
  .map((n) => `${n.key} ${n.label}`)
  .join(', ')

function download(filename: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }))
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function SettingsPage() {
  const content = useMeta()
  const settings = useApp((s) => s.settings)
  const storage = useApp((s) => s.storage)
  const attempts = useApp((s) => s.attempts.length)
  const fileInput = useRef<HTMLInputElement>(null)
  const [preview, setPreview] = useState<ImportPreview | null>(null)
  // The choice opens below the fold: bring it into view and move focus to it.
  const previewRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!preview) return
    previewRef.current?.scrollIntoView?.({ block: 'center' })
    previewRef.current?.focus({ preventScroll: true })
  }, [preview])
  const [message, setMessage] = useState<{ tone: 'ok' | 'bad' | 'info'; text: string } | null>(null)
  const [confirmDelete, setConfirmDelete] = useState('')
  // In a synced profile, replacing or deleting everything must also reset the cloud copy:
  // otherwise the next sync would bring the old history back (docs/SYNC_ARCHITECTURE.md, section 10).
  const synced = useSyncStatus((s) => s.account !== undefined && s.enabled === true)

  const exportProgress = () => {
    flushWrites()
    const file = buildExport(currentSnapshot(), APP_VERSION, new Date(now()))
    download(`senior-backend-academy-progress-${new Date(now()).toISOString().slice(0, 10)}.json`, JSON.stringify(file, null, 1))
    updateSettings({ lastExportAt: now() })
    setMessage({ tone: 'ok', text: 'Progress exported. Keep the file somewhere safe: it is the only copy outside this browser.' })
  }

  const readFile = async (file: File) => {
    setMessage(null)
    setPreview(null)
    try {
      setPreview(parseImport(await file.text()))
    } catch (error) {
      setMessage({ tone: 'bad', text: error instanceof ImportError ? error.message : 'The file could not be read.' })
    } finally {
      if (fileInput.current) fileInput.current.value = ''
    }
  }

  const applyImport = async (mode: 'replace' | 'merge') => {
    if (!preview) return
    flushWrites()
    try {
      if (mode === 'replace' && synced) {
        const { replaceEverywhere } = await import('@/app/sync/actions')
        await replaceEverywhere(preview.snapshot)
      } else {
        await replaceAllData(mode === 'replace' ? preview.snapshot : mergeSnapshots(currentSnapshot(), preview.snapshot))
      }
    } catch (error) {
      setMessage({ tone: 'bad', text: `The import did not complete: ${error instanceof Error ? error.message : String(error)} Your progress is unchanged.` })
      return
    }
    setPreview(null)
    const replaced = synced ? 'Progress replaced with the imported file, here and in the cloud. A cloud backup of the previous version was kept.' : 'Progress replaced with the imported file.'
    setMessage({ tone: 'ok', text: mode === 'replace' ? replaced : 'Imported progress merged with the progress already here.' })
  }

  const deleteAll = async () => {
    if (synced) {
      try {
        const { resetCloud } = await import('@/app/sync/actions')
        await resetCloud({ keepBackup: true, clearLocal: true })
      } catch (error) {
        setMessage({ tone: 'bad', text: `Nothing was deleted: ${error instanceof Error ? error.message : String(error)}` })
        return
      }
      setConfirmDelete('')
      setMessage({ tone: 'info', text: 'All progress was deleted here and in the cloud (a final cloud backup was kept). Sync is off until you turn it on again.' })
      return
    }
    await replaceAllData({ ...emptySnapshot(), settings: { ...settings } })
    setConfirmDelete('')
    setMessage({ tone: 'info', text: 'All progress was deleted. Settings were kept.' })
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader title="Settings" />
      {message && <Callout tone={message.tone}>{message.text}</Callout>}

      <Card>
        <CardHeader title="Appearance" />
        <div className="p-4">
          <Segmented<Theme>
            label="Theme"
            value={settings.theme}
            onChange={(theme) => updateSettings({ theme })}
            options={[
              { value: 'light', label: 'Light' },
              { value: 'dark', label: 'Dark' },
              { value: 'system', label: 'Follow the system' },
            ]}
          />
        </div>
      </Card>

      <Card>
        <CardHeader title="Study plan" />
        <div className="grid gap-4 p-4 sm:grid-cols-2">
          <Field label="Interview date" hint="Optional. Review intervals are capped so everything comes back before this date.">
            <Input type="date" value={settings.interviewDate ?? ''} onChange={(e) => updateSettings({ interviewDate: e.target.value || undefined })} />
          </Field>
          <Field label="Study track" hint="Used by the dashboard’s suggestions.">
            <Select value={settings.activeTrackId ?? content.tracks[0]?.id ?? ''} onChange={(e) => updateSettings({ activeTrackId: e.target.value || undefined })}>
              {content.tracks.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.title}
                </option>
              ))}
              {!content.tracks.length && <option value="">No tracks available</option>}
            </Select>
          </Field>
          <label className="flex items-start gap-2 text-sm sm:col-span-2">
            <input type="checkbox" className="mt-1" checked={Boolean(settings.recallFirst)} onChange={(e) => updateSettings({ recallFirst: e.target.checked })} />
            <span>
              Recall before revealing options
              <span className="block text-[13px] text-muted">In topic practice with immediate feedback, write an answer from memory (or say you do not know) before the options of a choice question appear. Recall is recorded separately from the choice. Lesson recall steps always work this way.</span>
            </span>
          </label>
          <p className="text-[13px] text-muted sm:col-span-2">
            {settings.plan ? (
              <>
                Daily plan settings are on the{' '}
                <Link to="/plan" className="text-accent underline">
                  Today page
                </Link>
                .
              </>
            ) : (
              <>
                No daily plan yet.{' '}
                <Link to="/get-started" className="text-accent underline">
                  Open the getting-started guide
                </Link>{' '}
                (about a minute) or set one up on the{' '}
                <Link to="/plan" className="text-accent underline">
                  Today page
                </Link>
                .
              </>
            )}
          </p>
        </div>
      </Card>

      <Card>
        <CardHeader title="Your data" description={storage === 'indexeddb' ? 'Stored in this browser’s IndexedDB. Nothing is sent anywhere.' : 'This browser refused persistent storage, so progress lives in memory only.'} />
        <div className="space-y-4 p-4">
          <p className="text-[13px] text-muted">
            {attempts} attempts recorded.{' '}
            {settings.lastExportAt ? `Last export: ${formatDateTime(settings.lastExportAt)}.` : 'Never exported.'} Clearing browser data, or using a different browser or device, starts from scratch unless you import an export.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button icon="download" onClick={exportProgress}>
              Export progress
            </Button>
            <Button icon="upload" onClick={() => fileInput.current?.click()}>
              Import progress…
            </Button>
            <input ref={fileInput} type="file" accept="application/json,.json" className="sr-only" aria-label="Choose a progress file" onChange={(e) => e.target.files?.[0] && void readFile(e.target.files[0])} />
          </div>
          <p className="text-[13px] text-muted">
            For an AI assistant, use{' '}
            <Link className="text-accent underline" to="/coach">
              Export for AI Coach
            </Link>
            : a short progress summary without your notes or answers, instead of this full backup.
          </p>

          {preview && (
            <div ref={previewRef} tabIndex={-1} className="outline-none">
            <Callout tone="info" title="Import this file?">
              <ul className="mt-1 list-disc space-y-0.5 pl-5">
                <li>
                  Exported {formatDateTime(Date.parse(preview.exportedAt))} by version {preview.appVersion}
                  {preview.fromDataVersion !== 1 ? ` (data format ${preview.fromDataVersion}, upgraded on import)` : ''}.
                </li>
                <li>
                  {preview.counts.attempts} attempts
                  {preview.firstAttemptAt && preview.lastAttemptAt ? ` from ${formatDate(preview.firstAttemptAt)} to ${formatDate(preview.lastAttemptAt)}` : ''}, {preview.counts.sessions} sessions, {preview.counts.bookmarks} bookmarks, {preview.counts.notes} notes, {preview.counts.designs} design workspaces, {preview.counts.stories} stories, {preview.counts.events} learning events, {preview.counts.projects} project workspaces.
                </li>
              </ul>
              <p className="mt-2">
                <strong>Merge</strong> keeps everything here and adds what is new in the file. <strong>Replace</strong> discards the progress in this browser first
                {synced ? ', and resets the cloud copy (keeping a cloud backup) so that the file becomes the history on every device' : ''}.
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <Button variant="primary" onClick={() => void applyImport('merge')}>
                  Merge
                </Button>
                <Button variant="danger" onClick={() => void applyImport('replace')}>
                  Replace
                </Button>
                <Button onClick={() => setPreview(null)}>Cancel</Button>
              </div>
            </Callout>
            </div>
          )}

          <div className="border-t border-line pt-4">
            <h3 className="text-sm font-semibold">Delete all progress</h3>
            <p className="mt-1 text-[13px] text-muted">Removes attempts, sessions, bookmarks, notes and design workspaces from this browser{synced ? ', and resets the cloud copy so that other devices do not bring them back' : ''}. Export first if you might want them back. Type DELETE to confirm.</p>
            <div className="mt-2 flex flex-wrap gap-2">
              <Input className="max-w-40" value={confirmDelete} onChange={(e) => setConfirmDelete(e.target.value)} aria-label="Type DELETE to confirm" placeholder="DELETE" />
              <Button variant="danger" icon="trash" disabled={confirmDelete !== 'DELETE'} onClick={() => void deleteAll()}>
                Delete everything
              </Button>
            </div>
          </div>
        </div>
      </Card>

      <CloudSyncCard />

      <OfflineCard />

      <Card>
        <CardHeader title="About and privacy" />
        <div className="space-y-2 p-4 text-[13px]">
          <p>
            Senior Backend Academy is a static site. It has no analytics. By default all progress stays in this browser until you export it. Where the site offers cloud sync, signing in is optional, and nothing is uploaded until you turn sync on (see Cloud sync above). Code you write in the Code Lab runs inside this tab, on engines served by this site. Free-text answers are never graded automatically.
          </p>
          <p>
            If this site is published (for example on GitHub Pages), <strong>anyone with the address can open it</strong>, even when the source repository is private. The optional sign-in protects your synced progress, not the site: there is no password on the site itself, because a client-side password on a static site would not protect anything. Do not
            put confidential information in notes if the site is public: notes stay in your browser, but the site itself is not access-controlled.
          </p>
          <p>
            Licenses: the application code is under the{' '}
            <a className="text-accent underline" href="https://github.com/KostasVam/senior-backend-academy/blob/main/LICENSE" target="_blank" rel="noreferrer">
              MIT license
            </a>
            . The educational content (questions, explanations, primers, scenarios, exercises and diagrams) is under{' '}
            <a className="text-accent underline" href="https://github.com/KostasVam/senior-backend-academy/blob/main/LICENSE-CONTENT.md" target="_blank" rel="noreferrer">
              CC BY-NC-SA 4.0
            </a>
            . Third-party components keep their own licenses:{' '}
            <a className="text-accent underline" href="./third-party-notices.txt" target="_blank" rel="noreferrer">
              third-party notices
            </a>
            .
          </p>
          <p className="text-muted">
            Version {APP_VERSION} · {content.questions.length} questions · {content.designs.length} design scenarios · {content.incidents.length} incidents · {content.concepts.length} flashcard concepts
          </p>
          <p className="text-muted">
            Keyboard: <kbd>Ctrl K</kbd> or <kbd>/</kbd> to search; <kbd>g</kbd> then a letter to jump ({JUMP_KEYS}); <kbd>?</kbd> in a session for its shortcuts.
          </p>
        </div>
      </Card>
    </div>
  )
}
