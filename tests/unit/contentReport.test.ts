import { describe, expect, it } from 'vitest'
import { README_STATS_END, README_STATS_START, withReadmeStats } from '@/content-tools/validate'

describe('README stats block', () => {
  const readme = `# Title\n\nIntro.\n\n${README_STATS_START}\nold\n${README_STATS_END}\n\nRest.\n`
  const block = `${README_STATS_START}\nnew\n${README_STATS_END}`

  it('replaces only what is between the markers', () => {
    expect(withReadmeStats(readme, block)).toBe(`# Title\n\nIntro.\n\n${block}\n\nRest.\n`)
  })

  it('is stable when run twice', () => {
    const once = withReadmeStats(readme, block)
    expect(withReadmeStats(once, block)).toBe(once)
  })

  it('refuses a README without markers instead of appending', () => {
    expect(() => withReadmeStats('# Title\n', 'x')).toThrow(/no stats markers/)
  })
})
