/**
 * Part 6.1: fails if the built site contains a privileged credential (docs/SYNC_THREAT_MODEL.md).
 * Only the public project URL and the publishable key may be embedded in the frontend.
 *
 * Checks every file in dist/ for secret-key and service-role patterns, JWTs whose role is not
 * `anon`, connection strings with a password for a non-local host, and any literal value passed in FORBIDDEN_VALUES
 * (newline-separated; CI passes the local stack's secret key and database URL).
 *
 *   node scripts/check-dist-secrets.ts [dir]
 */
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'

const root = process.argv[2] ?? 'dist'
const forbidden = (process.env.FORBIDDEN_VALUES ?? '')
  .split(/\r?\n/)
  .map((v) => v.trim())
  .filter((v) => v.length >= 12)

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name)
    return statSync(path).isDirectory() ? files(path) : [path]
  })
}

function jwtRole(token: string): string | undefined {
  try {
    const payload = JSON.parse(Buffer.from(token.split('.')[1]!, 'base64url').toString('utf8')) as { role?: unknown }
    return typeof payload.role === 'string' ? payload.role : undefined
  } catch {
    return undefined
  }
}

const problems: string[] = []
const list = files(root)
for (const path of list) {
  const text = readFileSync(path).toString('latin1')
  const where = relative(root, path)
  if (/sb_secret_[A-Za-z0-9_-]{8,}/.test(text)) problems.push(`${where}: a Supabase secret key (sb_secret_…)`)
  // Teaching material contains example connection strings for local containers (localhost); a
  // real database is never local to the learner's browser.
  for (const [url, host] of text.matchAll(/postgres(?:ql)?:\/\/[^\s"'`@/]*:[^\s"'`@/]*@([^\s"'`:/]+)/g))
    if (!/^(localhost|127\.0\.0\.1|db|postgres|\[::1\])$/.test(host!))
      problems.push(`${where}: a database connection string with a password (${url.replace(/:[^:@]*@/, ':…@')})`)
  for (const [token] of text.matchAll(/eyJ[A-Za-z0-9_-]{8,}\.eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}/g)) {
    const role = jwtRole(token)
    if (role && role !== 'anon') problems.push(`${where}: a JWT with role "${role}"`)
  }
  for (const value of forbidden) if (text.includes(value)) problems.push(`${where}: a forbidden configured value`)
}

if (problems.length) {
  console.error(`Privileged credentials found in ${root}/:\n${problems.map((p) => `  - ${p}`).join('\n')}`)
  process.exit(1)
}
console.log(
  `No privileged credential in ${list.length} files of ${root}/ (${forbidden.length} configured values checked).`,
)
