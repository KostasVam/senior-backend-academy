/**
 * Reads the local stack's URL and keys from `supabase status`. Refuses anything that is not a
 * local stack, so these tests can never touch a real project.
 */
import { execSync } from 'node:child_process'
import type { TestProject } from 'vitest/node'

export interface LocalStack {
  url: string
  publishableKey: string
  secretKey: string
}

declare module 'vitest' {
  export interface ProvidedContext {
    stack: LocalStack
  }
}

export function readLocalStack(): LocalStack {
  const out = execSync('npx supabase status -o env', { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] })
  const env = Object.fromEntries(
    out
      .split(/\r?\n/)
      .map((line) => /^([A-Z_]+)="?(.*?)"?$/.exec(line.trim()))
      .filter((m): m is RegExpExecArray => !!m)
      .map((m) => [m[1]!, m[2]!]),
  )
  const url = env.API_URL ?? ''
  const publishableKey = env.PUBLISHABLE_KEY ?? env.ANON_KEY ?? ''
  const secretKey = env.SECRET_KEY ?? env.SERVICE_ROLE_KEY ?? ''
  if (!/^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(url)) throw new Error(`Not a local Supabase stack: ${url}`)
  if (!publishableKey || !secretKey) throw new Error('Local Supabase keys not found; run `npx supabase start`.')
  return { url, publishableKey, secretKey }
}

export default function setup(project: TestProject) {
  project.provide('stack', readLocalStack())
}
