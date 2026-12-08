/** A page's code could not be downloaded: offline, or a new version replaced the files. */
export function isChunkLoadError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : ''
  return /dynamically imported module|Importing a module script failed|Failed to fetch/i.test(message)
}
