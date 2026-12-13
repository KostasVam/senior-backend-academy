/** A full link to an Academy page, as this site's own address bar would show it (hash routing). */
export function academyLink(route: string): string {
  return typeof window === 'undefined' ? route : `${window.location.origin}${window.location.pathname}#${route}`
}
