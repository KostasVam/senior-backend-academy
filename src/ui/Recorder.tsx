import { useEffect, useRef, useState } from 'react'
import { Button } from './primitives'

const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`

/**
 * A stopwatch for a spoken answer, with an optional recording of your own voice.
 * The recording exists only in this tab's memory: it is never stored or sent, and
 * it is released when you record again or leave the page.
 */
export function Recorder({ targetSeconds, onFinished }: { targetSeconds?: { min: number; max: number }; onFinished?: (seconds: number) => void }) {
  const [state, setState] = useState<'idle' | 'running' | 'done'>('idle')
  const [seconds, setSeconds] = useState(0)
  const [audioUrl, setAudioUrl] = useState<string | null>(null)
  const [withAudio, setWithAudio] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const startedAt = useRef(0)
  const recorder = useRef<MediaRecorder | null>(null)
  const stream = useRef<MediaStream | null>(null)
  const url = useRef<string | null>(null)
  const canRecord = typeof navigator !== 'undefined' && Boolean(navigator.mediaDevices?.getUserMedia) && typeof MediaRecorder !== 'undefined'

  const release = () => {
    stream.current?.getTracks().forEach((t) => t.stop())
    stream.current = null
    recorder.current = null
  }
  const forget = () => {
    if (url.current) URL.revokeObjectURL(url.current)
    url.current = null
    setAudioUrl(null)
  }
  useEffect(
    () => () => {
      release()
      if (url.current) URL.revokeObjectURL(url.current)
    },
    [],
  )
  useEffect(() => {
    if (state !== 'running') return
    const timer = setInterval(() => setSeconds(Math.round((Date.now() - startedAt.current) / 1000)), 250)
    return () => clearInterval(timer)
  }, [state])

  const start = async (audio: boolean) => {
    forget()
    setProblem(null)
    setWithAudio(false)
    if (audio) {
      try {
        const media = await navigator.mediaDevices.getUserMedia({ audio: true })
        const chunks: Blob[] = []
        const rec = new MediaRecorder(media)
        rec.ondataavailable = (e) => {
          if (e.data.size) chunks.push(e.data)
        }
        rec.onstop = () => {
          url.current = URL.createObjectURL(new Blob(chunks, { type: rec.mimeType }))
          setAudioUrl(url.current)
          release()
        }
        rec.start()
        stream.current = media
        recorder.current = rec
        setWithAudio(true)
      } catch {
        setProblem('The microphone is not available or was not allowed, so only the time is measured.')
      }
    }
    startedAt.current = Date.now()
    setSeconds(0)
    setState('running')
  }

  const stop = () => {
    const total = Math.round((Date.now() - startedAt.current) / 1000)
    setSeconds(total)
    if (recorder.current && recorder.current.state !== 'inactive') recorder.current.stop()
    else release()
    setState('done')
    onFinished?.(total)
  }

  const verdict = !targetSeconds || state !== 'done' ? null : seconds < targetSeconds.min ? 'Short: there is room for more of what you did.' : seconds > targetSeconds.max ? 'Long: an interviewer would have interrupted. Cut context first.' : 'Within the target length.'

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        {state === 'running' ? (
          <Button variant="primary" onClick={stop}>
            Stop
          </Button>
        ) : (
          <>
            {canRecord && (
              <Button variant="primary" onClick={() => void start(true)}>
                {state === 'done' ? 'Record again' : 'Record and time'}
              </Button>
            )}
            <Button variant="secondary" onClick={() => void start(false)}>
              Time only
            </Button>
          </>
        )}
        <span role="timer" aria-live="off" className="font-mono text-lg tabular-nums">
          {clock(seconds)}
        </span>
        {state === 'running' && <span className="text-[13px] text-muted">{withAudio ? 'Recording. Speak as you would in the interview.' : 'Timing. Speak aloud.'}</span>}
        {targetSeconds && state !== 'running' && (
          <span className="text-[13px] text-muted">
            Target {clock(targetSeconds.min)} to {clock(targetSeconds.max)}
          </span>
        )}
      </div>
      {problem && (
        <p role="alert" className="text-[13px] text-warn">
          {problem}
        </p>
      )}
      {verdict && <p className="text-[13px]">{verdict}</p>}
      {audioUrl && state === 'done' && (
        <div>
          {/* A recording of the learner's own speech, played back to them; there is nothing to caption. */}
          <audio controls src={audioUrl} className="w-full max-w-md" aria-label="Your recording" />
          <p className="mt-1 text-xs text-muted">The recording is held in memory only. It is not saved and disappears when you record again or leave this page.</p>
        </div>
      )}
    </div>
  )
}
