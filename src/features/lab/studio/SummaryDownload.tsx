import type { SystemDesignScenario } from '@/domain/content/schema'
import type { DesignWorkspace } from '@/domain/types'
import { Button } from '@/ui/primitives'
import { buildDesignSummary } from './summary'

/** Downloads the design and decision summary as a Markdown file. */
export function SummaryDownload({ scenario, ws }: { scenario: SystemDesignScenario; ws: DesignWorkspace }) {
  const download = () => {
    const blob = new Blob([buildDesignSummary(scenario, ws, new Date())], { type: 'text/markdown' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${scenario.id}-summary.md`
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
  return (
    <Button size="sm" variant="ghost" icon="download" onClick={download}>
      Design summary (Markdown)
    </Button>
  )
}
