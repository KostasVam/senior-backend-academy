/**
 * Part 9B (P9B.2, P9B.11 G): resource preflight for heavy local work on the owner's machine.
 * Refuses to start when free memory or disk is below what the job needs, instead of letting
 * Windows page or a harness kill the process. Read-only: it never frees or stops anything.
 *
 *   node scripts/preflight.ts --memory-mb 4096 --disk-mb 2048
 */
import { freemem, totalmem, cpus, platform, release } from 'node:os'
import { statfs } from 'node:fs/promises'

export interface Preflight {
  ok: boolean
  freeMemoryMb: number
  totalMemoryMb: number
  freeDiskMb: number
  cpus: number
  cpuModel: string
  os: string
  reasons: string[]
}

export async function preflight(need: { memoryMb: number; diskMb: number }, dir = process.cwd()): Promise<Preflight> {
  const freeMemoryMb = Math.round(freemem() / 1048576)
  const fs = await statfs(dir)
  const freeDiskMb = Math.round((fs.bavail * fs.bsize) / 1048576)
  const reasons: string[] = []
  if (freeMemoryMb < need.memoryMb) reasons.push(`free memory ${freeMemoryMb} MB < ${need.memoryMb} MB needed`)
  if (freeDiskMb < need.diskMb) reasons.push(`free disk ${freeDiskMb} MB < ${need.diskMb} MB needed`)
  return {
    ok: reasons.length === 0,
    freeMemoryMb,
    totalMemoryMb: Math.round(totalmem() / 1048576),
    freeDiskMb,
    cpus: cpus().length,
    cpuModel: cpus()[0]?.model.trim() ?? 'unknown',
    os: `${platform()} ${release()}`,
    reasons,
  }
}

if (import.meta.url === `file:///${process.argv[1]?.replace(/\\/g, '/')}` || process.argv[1]?.endsWith('preflight.ts')) {
  const num = (name: string, fallback: number) => {
    const i = process.argv.indexOf(`--${name}`)
    return i >= 0 ? Number(process.argv[i + 1]) : fallback
  }
  const result = await preflight({ memoryMb: num('memory-mb', 2048), diskMb: num('disk-mb', 1024) })
  console.log(JSON.stringify(result, null, 2))
  process.exitCode = result.ok ? 0 : 1
}
