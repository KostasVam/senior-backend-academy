import type { Confidence } from '@/domain/types'

/** Keyboard shortcuts for the confidence choices in a session. */
export const CONFIDENCE_KEY: Record<string, Confidence> = { k: 'knew', u: 'uncertain', g: 'guessed', d: 'did-not-know' }
