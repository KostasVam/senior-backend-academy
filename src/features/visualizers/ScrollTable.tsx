import type { ReactNode } from 'react'

/**
 * A data table that scrolls on its own when it is wider than the screen, so the page itself
 * never scrolls sideways (WCAG 1.4.10 allows two-dimensional scrolling for data tables). The
 * region is focusable so the table can be scrolled by keyboard.
 */
export function ScrollTable({ label, children }: { label: string; children: ReactNode }) {
  return (
    // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- a scrollable region must be reachable by keyboard
    <div className="overflow-x-auto" role="region" aria-label={label} tabIndex={0}>
      {children}
    </div>
  )
}
