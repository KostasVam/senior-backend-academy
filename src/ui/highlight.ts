import hljs from 'highlight.js/lib/core'
import bash from 'highlight.js/lib/languages/bash'
import java from 'highlight.js/lib/languages/java'
import json from 'highlight.js/lib/languages/json'
import properties from 'highlight.js/lib/languages/properties'
import python from 'highlight.js/lib/languages/python'
import sql from 'highlight.js/lib/languages/sql'
import xml from 'highlight.js/lib/languages/xml'
import yaml from 'highlight.js/lib/languages/yaml'
import type { Language } from '@/domain/content/schema'

hljs.registerLanguage('java', java)
hljs.registerLanguage('python', python)
hljs.registerLanguage('sql', sql)
hljs.registerLanguage('yaml', yaml)
hljs.registerLanguage('json', json)
hljs.registerLanguage('bash', bash)
hljs.registerLanguage('properties', properties)
hljs.registerLanguage('xml', xml)

function escapeHtml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

/**
 * Highlights code and returns one HTML string per source line.
 * highlight.js escapes the source text; a span that crosses a line break
 * (a block comment, a text block) is closed and reopened on each line.
 */
export function highlightLines(code: string, language: Language): string[] {
  const html = language === 'plaintext' ? escapeHtml(code) : hljs.highlight(code, { language, ignoreIllegals: true }).value
  const lines: string[] = []
  const open: string[] = []
  let current = ''
  const pattern = /(<span[^>]*>)|(<\/span>)|(\n)|([^<\n]+)/g
  let match: RegExpExecArray | null
  while ((match = pattern.exec(html))) {
    if (match[1]) {
      open.push(match[1])
      current += match[1]
    } else if (match[2]) {
      open.pop()
      current += match[2]
    } else if (match[3]) {
      lines.push(current + '</span>'.repeat(open.length))
      current = open.join('')
    } else {
      current += match[4]
    }
  }
  lines.push(current + '</span>'.repeat(open.length))
  return lines
}
