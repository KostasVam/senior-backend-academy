/** Part 9B (P9B.1): derive alone, a few times, for a CPU profile of where its time goes. */
import { loadRawContent } from '@/content/repository'
import { derive } from '@/domain/replay'
import { PROFILES, syntheticCurriculum } from '../synthetic/curriculum'
import { syntheticHistory, type Distribution } from '../synthetic/learners'
import { metaIndexOf } from './engine'

const NOW = Date.UTC(2026, 11, 1, 12)

export async function run(args: { profile: string; distribution: Distribution }) {
  const profile = PROFILES[args.profile]!
  const real = await loadRawContent()
  const content = metaIndexOf(profile.name === 'real' ? real : syntheticCurriculum(real, profile))
  const { attempts } = syntheticHistory(content, args.distribution, profile.attempts, NOW)
  const times: number[] = []
  for (let i = 0; i < 5; i++) {
    const t = performance.now()
    derive(content, attempts, undefined, NOW)
    times.push(Math.round(performance.now() - t))
  }
  return { times }
}
