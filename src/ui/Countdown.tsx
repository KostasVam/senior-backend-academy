import { useEffect, useState } from 'react'
import { now } from '@/domain/clock'
import { cn } from './cn'
import { Icon } from './Icon'
import { formatClock } from './labels'

export function useNow(intervalMs: number, enabled: boolean): number {
  const [value, setValue] = useState(() => now())
  useEffect(() => {
    if (!enabled) return
    const id = setInterval(() => setValue(now()), intervalMs)
    return () => clearInterval(id)
  }, [intervalMs, enabled])
  return value
}

/** Time left before an absolute deadline. Screen readers hear it once a minute in the last five minutes, not every second. */
export function Countdown({ deadlineAt, onExpire }: { deadlineAt: number; onExpire: () => void }) {
  const t = useNow(1000, true)
  const remaining = deadlineAt - t
  useEffect(() => {
    if (remaining <= 0) onExpire()
  }, [remaining, onExpire])
  const minutes = Math.max(0, Math.ceil(remaining / 60_000))
  return (
    <span className={cn('inline-flex items-center gap-1.5 rounded border px-2 py-1 font-mono text-sm tabular-nums', remaining < 300_000 ? 'border-bad bg-bad-soft' : 'border-line')}>
      <Icon name="clock" size={14} />
      <span aria-hidden="true">{formatClock(Math.max(0, remaining))}</span>
      <span className="sr-only" role="timer" aria-live={minutes <= 5 ? 'polite' : 'off'}>
        {minutes} minute{minutes === 1 ? '' : 's'} remaining
      </span>
    </span>
  )
}
