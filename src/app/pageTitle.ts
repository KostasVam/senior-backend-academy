/**
 * Keeps the document title in step with the page's main heading, so that every page has its
 * own title (WCAG 2.4.2) for browser tabs, history and screen readers announcing the page.
 * Pages render their heading late when content is still loading, so the heading is watched
 * rather than read once.
 */
export function titleFor(heading: string | null | undefined, app: string): string {
  const text = heading?.replace(/\s+/g, ' ').trim()
  return text && text !== app ? `${text} · ${app}` : app
}

/** Watches `root` for its first h1 and mirrors it into the document title. Returns a stop function. */
export function syncTitleWithHeading(root: HTMLElement, app: string): () => void {
  const update = () => {
    const title = titleFor(root.querySelector('h1')?.textContent, app)
    if (document.title !== title) document.title = title
  }
  update()
  const observer = new MutationObserver(update)
  observer.observe(root, { childList: true, subtree: true, characterData: true })
  return () => {
    observer.disconnect()
    document.title = app
  }
}
