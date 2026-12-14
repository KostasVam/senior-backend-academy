/**
 * Project artifacts (Part 6): reading a template's files, checking them, fingerprinting them and
 * writing them as a deterministic ZIP archive. Used by the build (vite.config.ts), which emits
 * the archives and their manifests, and by `npm run content:projects` (scripts/projects.ts),
 * which checks them and runs their tests.
 *
 * Deterministic: entries are sorted, timestamps and permissions are fixed, text is stored with
 * LF line endings, and nothing depends on the machine. The same files give the same
 * fingerprint everywhere; the archive bytes also depend on the zlib version, so the manifest
 * records the archive checksum of the build that produced it.
 *
 * Every file must be UTF-8 text with an allowed name. Binaries (wrapper JARs, compiled classes,
 * virtual environments), build output, secrets, personal paths and e-mail addresses are refused.
 */
import { createHash } from 'node:crypto'
import { existsSync, lstatSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { crc32, deflateRawSync } from 'node:zlib'

export interface ArtifactFile {
  /** Relative POSIX path inside the archive. */
  path: string
  content: Buffer
}

export const LIMITS = {
  file: 256 * 1024,
  archive: 1024 * 1024,
  allArchives: 10 * 1024 * 1024,
}

// Part 7E adds infrastructure sources: Terraform (.tf, .terraform.lock.hcl, and .tfvars files of
// non-secret per-environment settings), Helm templates (.tpl, .helmignore), .dockerignore and a
// Jenkinsfile. Secrets reach Terraform only through TF_VAR_ environment variables, and every file is
// still scanned for secret patterns below. Terraform state and saved plans, which hold the values of
// sensitive variables in plain text, and the .terraform directory stay forbidden: a run produces
// them, nobody authors them.
const ALLOWED_NAME =
  /(\.(java|py|lua|md|xml|toml|txt|yml|yaml|json|properties|sql|cfg|ini|csv|tf|tfvars|hcl|tpl)|^\.gitignore|^\.editorconfig|^\.dockerignore|^\.helmignore|^Dockerfile|^Jenkinsfile|^LICENSE|^NOTICE|^Makefile)$/
const FORBIDDEN_PART =
  /^(target|build|out|node_modules|\.git|\.idea|\.vscode|\.venv|venv|__pycache__|\.pytest_cache|\.mvn|\.gradle|\.DS_Store|\.terraform|\.tools|secrets)$/
const FORBIDDEN_NAME =
  /(\.(class|jar|war|zip|exe|dll|so|pyc|iml|env|pem|key|p12|jks|tfstate|tfplan)|\.tfstate\.backup|^\.env(\..*)?|^id_(rsa|ed25519)|^mvnw(\.cmd)?|^gradlew(\.bat)?|^kubeconfig|\.kubeconfig)$/

/** Patterns of real secrets and personal data. Templates use only obviously fake local values. */
const SECRET_PATTERNS: [RegExp, string][] = [
  [/-----BEGIN [A-Z ]*PRIVATE KEY-----/, 'a private key'],
  [/\bAKIA[0-9A-Z]{16}\b/, 'an AWS access key id'],
  [/\bgh[pousr]_[A-Za-z0-9]{30,}/, 'a GitHub token'],
  [/\bxox[abpr]-[A-Za-z0-9-]{10,}/, 'a Slack token'],
  [/\bsk-[A-Za-z0-9]{32,}/, 'an API secret key'],
  [/\bAIza[0-9A-Za-z_-]{35}\b/, 'a Google API key'],
  [/\b[A-Za-z]:\\(Users|Documents and Settings)\\/, 'an absolute Windows user path'],
  [/(^|[\s"'=(])\/(home|Users)\/[A-Za-z0-9._-]+\//, 'an absolute home directory path'],
  [
    /\b[A-Za-z0-9._%+-]+@(?!example\.(com|org|net)\b|invalid\b|localhost\b)[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/,
    'an e-mail address outside example domains',
  ],
]

/** Problems with one entry's name. Used for files on disk and for entries of a built archive. */
export function pathProblems(path: string): string[] {
  const out: string[] = []
  if (!path || path.startsWith('/') || /^[A-Za-z]:/.test(path)) out.push('is absolute')
  if (path.includes('\\')) out.push('contains a backslash')
  const parts = path.split('/')
  if (parts.some((p) => p === '..' || p === '.' || p === '')) out.push('contains an empty, "." or ".." segment')
  if (parts.some((p) => FORBIDDEN_PART.test(p))) out.push('is inside a build-output, tool or dependency directory')
  const name = parts[parts.length - 1] ?? ''
  if (FORBIDDEN_NAME.test(name))
    out.push('has a forbidden file type (binary, wrapper, credentials or environment file)')
  else if (!ALLOWED_NAME.test(name)) out.push('has a file type that is not on the allowed list')
  return out
}

/** Problems with one file's content. */
export function contentProblems(file: ArtifactFile): string[] {
  const out: string[] = []
  if (file.content.length > LIMITS.file) out.push(`is larger than ${LIMITS.file / 1024} KiB`)
  if (file.content.includes(0)) out.push('is binary')
  const text = file.content.toString('utf8')
  if (Buffer.from(text, 'utf8').compare(file.content) !== 0) out.push('is not valid UTF-8')
  for (const [pattern, what] of SECRET_PATTERNS) if (pattern.test(text)) out.push(`contains ${what}`)
  return out
}

/** Text with LF line endings, so that a checkout with CRLF gives the same bytes. */
function normalise(content: Buffer): Buffer {
  return content.includes(13) ? Buffer.from(content.toString('utf8').replace(/\r\n?/g, '\n'), 'utf8') : content
}

/**
 * Every file under `dir`, sorted by path. Symbolic links are refused. Problems are collected
 * rather than thrown, so that one run reports all of them.
 */
export function readTemplate(dir: string): { files: ArtifactFile[]; problems: string[] } {
  const files: ArtifactFile[] = []
  const problems: string[] = []
  if (!existsSync(dir)) return { files, problems: [`${dir} does not exist`] }
  const walk = (abs: string, rel: string) => {
    for (const name of readdirSync(abs).sort()) {
      const childAbs = join(abs, name)
      const childRel = rel ? `${rel}/${name}` : name
      const stat = lstatSync(childAbs)
      if (stat.isSymbolicLink()) problems.push(`${childRel}: is a symbolic link`)
      else if (stat.isDirectory()) {
        if (FORBIDDEN_PART.test(name)) problems.push(`${childRel}/: build-output, tool or dependency directory`)
        else walk(childAbs, childRel)
      } else files.push({ path: childRel, content: normalise(readFileSync(childAbs)) })
    }
  }
  walk(dir, '')
  files.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0))
  for (const f of files) {
    for (const p of pathProblems(f.path)) problems.push(`${f.path}: ${p}`)
    for (const p of contentProblems(f)) problems.push(`${f.path}: ${p}`)
  }
  return { files, problems }
}

export const sha256 = (data: Buffer | string) => createHash('sha256').update(data).digest('hex')

/** SHA-256 over the sorted paths and contents of a file set. Independent of the archive format. */
export function fingerprint(files: readonly ArtifactFile[]): string {
  const hash = createHash('sha256')
  for (const f of [...files].sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0))) {
    hash.update(f.path).update('\0').update(String(f.content.length)).update('\0').update(f.content).update('\0')
  }
  return hash.digest('hex')
}

// 1980-01-01 00:00:00, the earliest DOS date: no build time leaks into the archive.
const DOS_TIME = 0
const DOS_DATE = (0 << 9) | (1 << 5) | 1

/** A ZIP archive of the files, entries sorted, compressed with deflate. */
export function zip(files: readonly ArtifactFile[]): Buffer {
  const sorted = [...files].sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0))
  const locals: Buffer[] = []
  const centrals: Buffer[] = []
  let offset = 0
  for (const f of sorted) {
    const name = Buffer.from(f.path, 'utf8')
    const data = deflateRawSync(f.content, { level: 9 })
    const crc = crc32(f.content)
    const local = Buffer.alloc(30)
    local.writeUInt32LE(0x04034b50, 0)
    local.writeUInt16LE(20, 4) // version needed
    local.writeUInt16LE(0x0800, 6) // UTF-8 names
    local.writeUInt16LE(8, 8) // deflate
    local.writeUInt16LE(DOS_TIME, 10)
    local.writeUInt16LE(DOS_DATE, 12)
    local.writeUInt32LE(crc, 14)
    local.writeUInt32LE(data.length, 18)
    local.writeUInt32LE(f.content.length, 22)
    local.writeUInt16LE(name.length, 26)
    local.writeUInt16LE(0, 28)
    locals.push(local, name, data)
    const central = Buffer.alloc(46)
    central.writeUInt32LE(0x02014b50, 0)
    central.writeUInt16LE((3 << 8) | 20, 4) // made by: Unix, 2.0
    central.writeUInt16LE(20, 6)
    central.writeUInt16LE(0x0800, 8)
    central.writeUInt16LE(8, 10)
    central.writeUInt16LE(DOS_TIME, 12)
    central.writeUInt16LE(DOS_DATE, 14)
    central.writeUInt32LE(crc, 16)
    central.writeUInt32LE(data.length, 20)
    central.writeUInt32LE(f.content.length, 24)
    central.writeUInt16LE(name.length, 28)
    central.writeUInt32LE(0, 30) // extra and comment lengths
    central.writeUInt32LE(0, 34) // disk number and internal attributes
    central.writeUInt32LE((0o100644 << 16) >>> 0, 38) // regular file, rw-r--r--
    central.writeUInt32LE(offset, 42)
    centrals.push(central, name)
    offset += local.length + name.length + data.length
  }
  const directory = Buffer.concat(centrals)
  const end = Buffer.alloc(22)
  end.writeUInt32LE(0x06054b50, 0)
  end.writeUInt16LE(sorted.length, 8)
  end.writeUInt16LE(sorted.length, 10)
  end.writeUInt32LE(directory.length, 12)
  end.writeUInt32LE(offset, 16)
  return Buffer.concat([...locals, directory, end])
}

/** The entry names of a ZIP archive, from its central directory. For checking built archives. */
export function zipEntries(archive: Buffer): string[] {
  const endAt = archive.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]))
  if (endAt < 0) throw new Error('not a ZIP archive')
  const count = archive.readUInt16LE(endAt + 10)
  let at = archive.readUInt32LE(endAt + 16)
  const names: string[] = []
  for (let i = 0; i < count; i++) {
    if (archive.readUInt32LE(at) !== 0x02014b50) throw new Error('damaged central directory')
    const nameLength = archive.readUInt16LE(at + 28)
    const extra = archive.readUInt16LE(at + 30)
    const comment = archive.readUInt16LE(at + 32)
    names.push(archive.subarray(at + 46, at + 46 + nameLength).toString('utf8'))
    at += 46 + nameLength + extra + comment
  }
  return names
}

/** Problems with a built archive's entries: path traversal, absolute paths, forbidden files. */
export function archiveProblems(archive: Buffer): string[] {
  const out: string[] = []
  if (archive.length > LIMITS.archive) out.push(`archive is larger than ${LIMITS.archive / 1024} KiB`)
  const names = zipEntries(archive)
  if (new Set(names).size !== names.length) out.push('archive repeats an entry')
  for (const name of names) for (const p of pathProblems(name)) out.push(`entry ${name}: ${p}`)
  return out
}
