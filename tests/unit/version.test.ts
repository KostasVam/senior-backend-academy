import { describe, expect, it } from 'vitest'
import { APP_VERSION } from '@/app/version'
import pkg from '../../package.json'

describe('application version', () => {
  it('matches package.json, so a release bump cannot miss the version shown in Settings and written into exports', () => {
    expect(APP_VERSION).toBe(pkg.version)
  })
})
