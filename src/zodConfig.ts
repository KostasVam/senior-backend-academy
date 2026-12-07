/**
 * Zod compiles fast object parsers with `new Function` when eval is allowed, and probes
 * for that by trying it. The production Content Security Policy forbids eval, so the
 * probe only produced a violation report. Turning the compiler off skips the probe; the
 * interpreted parser gives the same results. Imported first, before any schema exists.
 */
import { config } from 'zod'

config({ jitless: true })
