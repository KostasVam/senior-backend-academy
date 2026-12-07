/** Plain text for search indexing and aria labels. */
export function stripMarkdown(text: string): string {
  return text
    .replace(/```\w*\n?/g, ' ')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/[*`]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}
