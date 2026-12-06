import { useMemo } from 'react'
import type { Language } from '@/domain/content/schema'
import { cn } from './cn'
import { highlightLines } from './highlight'

const LANGUAGE_LABEL: Record<Language, string> = {
  java: 'Java',
  python: 'Python',
  sql: 'SQL',
  yaml: 'YAML',
  json: 'JSON',
  bash: 'Shell',
  properties: 'Properties',
  xml: 'XML',
  plaintext: 'Text',
}

export type LineMark = 'selected' | 'correct' | 'missed' | 'wrong'

const MARK_CLASS: Record<LineMark, string> = {
  selected: 'bg-accent-soft',
  correct: 'bg-ok-soft',
  missed: 'bg-warn-soft',
  wrong: 'bg-bad-soft',
}
const MARK_LABEL: Record<LineMark, string> = {
  selected: 'selected',
  correct: 'selected, correct',
  missed: 'not selected, should have been',
  wrong: 'selected, incorrect',
}

interface Props {
  code: string
  language: Language
  title?: string | undefined
  /** When set, each line is a toggle button (line-selection questions). */
  onToggleLine?: ((line: number) => void) | undefined
  marks?: Record<number, LineMark> | undefined
  className?: string
}

/** Read-only code display. Code is never executed by the application. */
export function CodeBlock({ code, language, title, onToggleLine, marks, className }: Props) {
  const lines = useMemo(() => highlightLines(code, language), [code, language])
  const selectable = Boolean(onToggleLine)
  return (
    <figure className={cn('overflow-hidden rounded-md border border-line bg-code-bg', className)}>
      <figcaption className="flex items-center justify-between gap-3 border-b border-line px-3 py-1.5 text-xs text-muted">
        <span className="truncate font-medium">{title ?? LANGUAGE_LABEL[language]}</span>
        {title && <span>{LANGUAGE_LABEL[language]}</span>}
      </figcaption>
      <div className="overflow-x-auto">
        <pre className="min-w-max py-2 text-[13px] leading-[1.6]" tabIndex={selectable ? undefined : 0} aria-label={selectable ? undefined : `${LANGUAGE_LABEL[language]} code`}>
          <code>
            {lines.map((html, i) => {
              const n = i + 1
              const mark = marks?.[n]
              const content = (
                <>
                  <span className="inline-block w-10 shrink-0 pr-3 text-right text-muted select-none" aria-hidden={!selectable}>
                    {n}
                  </span>
                  <span className="pr-4" dangerouslySetInnerHTML={{ __html: html || '&nbsp;' }} />
                </>
              )
              const rowClass = cn('flex w-full text-left', mark && MARK_CLASS[mark])
              return selectable ? (
                <button
                  key={n}
                  type="button"
                  aria-pressed={mark === 'selected'}
                  aria-label={`Line ${n}${mark ? `, ${MARK_LABEL[mark]}` : ''}: ${code.split('\n')[i]?.trim() || 'blank'}`}
                  onClick={() => onToggleLine?.(n)}
                  className={cn(rowClass, 'cursor-pointer hover:bg-surface-2 focus-visible:outline-offset-[-2px]', mark && MARK_CLASS[mark])}
                >
                  {content}
                </button>
              ) : (
                <span key={n} className={rowClass}>
                  {content}
                  {mark && <span className="sr-only"> ({MARK_LABEL[mark]})</span>}
                </span>
              )
            })}
          </code>
        </pre>
      </div>
    </figure>
  )
}
