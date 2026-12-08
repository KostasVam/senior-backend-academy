/**
 * Renders the restricted Markdown subset used in content files to React
 * elements: paragraphs, **bold**, *italic*, `inline code`, links, bullet and
 * numbered lists, pipe tables with a header row, and fenced code blocks. Nothing is injected
 * as raw HTML.
 */
import { Fragment, type ReactNode } from 'react'
import { LANGUAGES, type Language } from '@/domain/content/schema'
import { cn } from './cn'
import { CodeBlock } from './CodeBlock'

type Block =
  | { type: 'p'; text: string }
  | { type: 'ul' | 'ol'; items: string[] }
  | { type: 'code'; language: Language; code: string }
  | { type: 'table'; header: string[]; rows: string[][] }

const TABLE_ROW = /^\s*\|.*\|\s*$/
const TABLE_RULE = /^\s*\|(\s*:?-{3,}:?\s*\|)+\s*$/
const cells = (line: string): string[] =>
  line
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((c) => c.trim())

function parseBlocks(source: string): Block[] {
  const lines = source.replace(/\r\n/g, '\n').split('\n')
  const blocks: Block[] = []
  let i = 0
  while (i < lines.length) {
    const line = lines[i]!
    if (line.trim() === '') {
      i++
      continue
    }
    const fence = /^\s*```(\w*)\s*$/.exec(line)
    if (fence) {
      const body: string[] = []
      i++
      while (i < lines.length && !/^\s*```\s*$/.test(lines[i]!)) body.push(lines[i++]!)
      i++
      const language = (LANGUAGES as readonly string[]).includes(fence[1] ?? '') ? (fence[1] as Language) : 'plaintext'
      blocks.push({ type: 'code', language, code: body.join('\n') })
      continue
    }
    if (TABLE_ROW.test(line) && TABLE_RULE.test(lines[i + 1] ?? '')) {
      const header = cells(line)
      i += 2
      const rows: string[][] = []
      while (i < lines.length && TABLE_ROW.test(lines[i]!)) rows.push(cells(lines[i++]!))
      blocks.push({ type: 'table', header, rows })
      continue
    }
    const bullet = /^\s*[-*]\s+(.*)$/
    const numbered = /^\s*\d+[.)]\s+(.*)$/
    const listPattern = bullet.test(line) ? bullet : numbered.test(line) ? numbered : null
    if (listPattern) {
      const items: string[] = []
      while (i < lines.length) {
        const m = listPattern.exec(lines[i]!)
        if (m) items.push(m[1]!)
        else if (lines[i]!.trim() !== '' && /^\s{2,}\S/.test(lines[i]!) && items.length) items[items.length - 1] += ` ${lines[i]!.trim()}`
        else break
        i++
      }
      blocks.push({ type: listPattern === bullet ? 'ul' : 'ol', items })
      continue
    }
    const paragraph: string[] = []
    while (i < lines.length && lines[i]!.trim() !== '' && !/^\s*```/.test(lines[i]!) && !bullet.test(lines[i]!) && !numbered.test(lines[i]!)) {
      paragraph.push(lines[i++]!.trim())
    }
    blocks.push({ type: 'p', text: paragraph.join(' ') })
  }
  return blocks
}

const INLINE = /(`[^`]+`)|(\*\*[^*]+(?:\*(?!\*)[^*]*)*\*\*)|(\*[^*\s][^*]*\*)|(\[[^\]]+\]\(https:\/\/[^\s)]+\))/g

function renderInline(text: string, keyPrefix = ''): ReactNode[] {
  const out: ReactNode[] = []
  let last = 0
  let n = 0
  for (const match of text.matchAll(INLINE)) {
    const index = match.index
    if (index > last) out.push(text.slice(last, index))
    const token = match[0]
    const key = `${keyPrefix}${n++}`
    if (match[1]) {
      out.push(
        <code key={key} className="rounded bg-surface-2 px-1 py-0.5 text-[0.9em] [overflow-wrap:anywhere]">
          {token.slice(1, -1)}
        </code>,
      )
    } else if (match[2]) {
      out.push(<strong key={key}>{renderInline(token.slice(2, -2), `${key}-`)}</strong>)
    } else if (match[3]) {
      out.push(<em key={key}>{renderInline(token.slice(1, -1), `${key}-`)}</em>)
    } else {
      const link = /^\[([^\]]+)\]\((.+)\)$/.exec(token)!
      out.push(
        <a key={key} href={link[2]} target="_blank" rel="noreferrer noopener" className="text-accent underline underline-offset-2">
          {link[1]}
        </a>,
      )
    }
    last = index + token.length
  }
  if (last < text.length) out.push(text.slice(last))
  return out
}

export function RichText({ text, className, inline }: { text: string; className?: string; inline?: boolean }) {
  if (inline) return <span className={className}>{renderInline(text)}</span>
  const blocks = parseBlocks(text)
  return (
    <div className={cn('space-y-3 leading-relaxed [overflow-wrap:anywhere]', className)}>
      {blocks.map((block, i) => {
        switch (block.type) {
          case 'p':
            return <p key={i}>{renderInline(block.text)}</p>
          case 'ul':
            return (
              <ul key={i} className="list-disc space-y-1 pl-5">
                {block.items.map((item, j) => (
                  <li key={j}>{renderInline(item)}</li>
                ))}
              </ul>
            )
          case 'ol':
            return (
              <ol key={i} className="list-decimal space-y-1 pl-5">
                {block.items.map((item, j) => (
                  <li key={j}>{renderInline(item)}</li>
                ))}
              </ol>
            )
          case 'code':
            return <CodeBlock key={i} code={block.code} language={block.language} />
          case 'table':
            return (
              <div key={i} className="overflow-x-auto">
                <table className="w-full border-collapse text-[13px]">
                  <thead>
                    <tr>
                      {block.header.map((h, j) => (
                        <th key={j} scope="col" className="border-b border-line px-2 py-1 text-left font-medium">
                          {renderInline(h)}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {block.rows.map((row, r) => (
                      <tr key={r} className="border-b border-line last:border-0">
                        {row.map((c, j) => (
                          <td key={j} className="px-2 py-1 align-top">
                            {renderInline(c)}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )
        }
      })}
    </div>
  )
}

export function Lines({ items }: { items: readonly string[] }) {
  return (
    <ul className="list-disc space-y-1 pl-5">
      {items.map((item, i) => (
        <li key={i}>
          <Fragment>{renderInline(item)}</Fragment>
        </li>
      ))}
    </ul>
  )
}
