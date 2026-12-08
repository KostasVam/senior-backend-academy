import { useState, useSyncExternalStore } from 'react'
import { registerServiceWorker, saveDataRequested } from '@/app/background'
import { Button, Card, CardHeader } from '@/ui/primitives'

type State = 'unsupported' | 'off' | 'ready'

const supported = () => typeof navigator !== 'undefined' && 'serviceWorker' in navigator
const read = (): State => (!supported() ? 'unsupported' : navigator.serviceWorker.controller ? 'ready' : 'off')
function subscribe(onChange: () => void): () => void {
  if (!supported()) return () => undefined
  navigator.serviceWorker.addEventListener('controllerchange', onChange)
  return () => navigator.serviceWorker.removeEventListener('controllerchange', onChange)
}

/** Says whether this browser has stored the app for offline use. It reads the state; it does not change it. */
export function OfflineCard() {
  const state = useSyncExternalStore(subscribe, read, () => 'off' as State)
  const [request, setRequest] = useState<'idle' | 'storing' | 'failed'>('idle')
  const saveData = state === 'off' && saveDataRequested()
  const store = () => {
    setRequest('storing')
    void registerServiceWorker().then((ok) => setRequest(ok ? 'storing' : 'failed'))
  }

  return (
    <Card>
      <CardHeader title="Offline use and installing" />
      <div className="space-y-2 p-4 text-[13px]">
        <p>
          <span className="font-medium">Status: </span>
          {state === 'ready'
            ? 'the app and all its questions are stored in this browser and open without a connection.'
            : state === 'unsupported'
              ? 'this browser does not support offline storage for web apps, so a connection is needed.'
              : saveData
                ? 'not stored. Your browser asks sites to save data, so the app does not download itself for offline use (about 4 MiB compressed) unless you ask.'
                : 'not stored yet. It is stored in the background on the first visit; reload once to see the status change.'}
        </p>
        {saveData && (
          <div className="flex flex-wrap items-center gap-3">
            <Button size="sm" icon="download" onClick={store} disabled={request === 'storing'}>
              Store for offline use
            </Button>
            <span role="status" className="text-muted">
              {request === 'storing'
                ? 'Downloading in the background; reload once it is done to see the status change.'
                : request === 'failed'
                  ? 'The app could not be stored here. It still works online.'
                  : ''}
            </span>
          </div>
        )}
        <p className="text-muted">The Code Lab engines (PostgreSQL and Python) are large, so each is stored the first time you run code with it. Until then the Code Lab needs a connection.</p>
        <p className="text-muted">
          To use it like an app, choose “Install” or “Add to Home screen” in your browser’s menu. An installed copy is the same site with the same local data; it is still a public website, and installing adds no protection to what you store in it.
        </p>
      </div>
    </Card>
  )
}
