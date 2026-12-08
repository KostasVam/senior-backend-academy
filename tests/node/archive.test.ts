// @vitest-environment node
/**
 * Part 6 (P6.2): the project archive writer and the checks on template files and archive
 * entries (build/archive.ts, build/projects.ts).
 */
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { inflateRawSync } from 'node:zlib'
import { afterEach, describe, expect, it } from 'vitest'
import {
  archiveProblems,
  contentProblems,
  fingerprint,
  pathProblems,
  readTemplate,
  zip,
  zipEntries,
  type ArtifactFile,
} from '../../build/archive.ts'

const file = (path: string, text: string): ArtifactFile => ({ path, content: Buffer.from(text, 'utf8') })

/** Reads every entry back through the local headers, as an unzip tool would. */
function unzip(archive: Buffer): Map<string, string> {
  const out = new Map<string, string>()
  let at = 0
  while (archive.readUInt32LE(at) === 0x04034b50) {
    const method = archive.readUInt16LE(at + 8)
    const size = archive.readUInt32LE(at + 18)
    const nameLength = archive.readUInt16LE(at + 26)
    const extra = archive.readUInt16LE(at + 28)
    const name = archive.subarray(at + 30, at + 30 + nameLength).toString('utf8')
    const data = archive.subarray(at + 30 + nameLength + extra, at + 30 + nameLength + extra + size)
    out.set(name, (method === 8 ? inflateRawSync(data) : data).toString('utf8'))
    at += 30 + nameLength + extra + size
  }
  return out
}

const dirs: string[] = []
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true })
})
function template(files: Record<string, string>): string {
  const dir = mkdtempSync(join(tmpdir(), 'sba-archive-test-'))
  dirs.push(dir)
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(join(dir, path, '..'), { recursive: true })
    writeFileSync(join(dir, path), text)
  }
  return dir
}

describe('deterministic archives', () => {
  const files = [
    file('src/Main.java', 'class Main {}\n'),
    file('README.md', '# Read me\n'),
    file('pom.xml', '<project/>\n'),
  ]

  it('gives the same bytes for the same files in any order', () => {
    expect(zip(files).equals(zip([...files].reverse()))).toBe(true)
  })

  it('stores sorted entries that unpack to the original contents', () => {
    const archive = zip(files)
    expect(zipEntries(archive)).toEqual(['README.md', 'pom.xml', 'src/Main.java'])
    expect(Object.fromEntries(unzip(archive))).toEqual({
      'README.md': '# Read me\n',
      'pom.xml': '<project/>\n',
      'src/Main.java': 'class Main {}\n',
    })
    expect(archiveProblems(archive)).toEqual([])
  })

  it('fingerprints paths and contents, not the archive format', () => {
    expect(fingerprint(files)).toBe(fingerprint([...files].reverse()))
    expect(fingerprint(files)).not.toBe(fingerprint([...files.slice(1), file('src/Main.java', 'class Main { }\n')]))
    expect(fingerprint([file('a', 'bc')])).not.toBe(fingerprint([file('ab', 'c')]))
  })

  it('reads CRLF files as LF, so a Windows checkout gives the same fingerprint', () => {
    const lf = readTemplate(template({ 'A.java': 'class A {}\nclass B {}\n' }))
    const crlf = readTemplate(template({ 'A.java': 'class A {}\r\nclass B {}\r\n' }))
    expect(fingerprint(crlf.files)).toBe(fingerprint(lf.files))
  })
})

describe('unsafe archive entries and files', () => {
  it('rejects path traversal, absolute paths and backslashes in a built archive', () => {
    for (const name of [
      '../evil.java',
      'src/../../evil.java',
      '/etc/passwd.txt',
      'C:/Windows/evil.txt',
      'src\\evil.java',
    ]) {
      expect(archiveProblems(zip([file(name, 'x')])).length, name).toBeGreaterThan(0)
    }
  })

  it('refuses binaries, wrappers, build output, environment files and unknown types', () => {
    for (const path of [
      'lib/guava.jar',
      'target/classes/A.class',
      '.mvn/wrapper/maven-wrapper.properties',
      'mvnw',
      '.env',
      'node_modules/x/index.json',
      'tool.exe',
      'image.png',
      '__pycache__/a.py',
    ]) {
      expect(pathProblems(path).length, path).toBeGreaterThan(0)
    }
    for (const path of [
      'pom.xml',
      'src/main/java/a/B.java',
      '.gitignore',
      'README.md',
      'app/main.py',
      'requirements.txt',
      'compose.yaml',
      'LICENSE',
    ]) {
      expect(pathProblems(path), path).toEqual([])
    }
  })

  it('refuses secrets, personal paths and real e-mail addresses, and allows obviously fake local values', () => {
    const bad = [
      '-----BEGIN RSA PRIVATE KEY-----',
      'aws.key=AKIAABCDEFGHIJKLMNOP',
      'token=ghp_abcdefghijklmnopqrstuvwxyz0123456789',
      'path = C:\\Users\\someone\\project',
      'cd /home/someone/project',
      'contact: jane.doe@gmail.com',
    ]
    for (const text of bad) expect(contentProblems(file('a.properties', text)).length, text).toBeGreaterThan(0)
    for (const text of [
      'spring.datasource.password=academy',
      'owner: dev@example.com',
      'url=jdbc:postgresql://localhost:5432/app',
    ])
      expect(contentProblems(file('a.properties', text)), text).toEqual([])
  })

  it('refuses binary content, invalid UTF-8 and oversized files', () => {
    expect(contentProblems({ path: 'a.txt', content: Buffer.from([65, 0, 66]) })).toContain('is binary')
    expect(contentProblems({ path: 'a.txt', content: Buffer.from([0xff, 0xfe, 0x41]) })).toContain('is not valid UTF-8')
    expect(contentProblems(file('a.txt', 'x'.repeat(256 * 1024 + 1))).join()).toMatch(/larger than/)
  })

  it('reports forbidden directories in a template', () => {
    const t = readTemplate(template({ 'pom.xml': '<project/>', 'target/classes/A.txt': 'x' }))
    expect(t.problems.join()).toMatch(/target\/: build-output/)
  })
})
