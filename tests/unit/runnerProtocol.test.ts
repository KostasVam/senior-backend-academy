/** Part 6.1 (P6.1.4): the messages the Code Lab runner passes between the app and the engines. */
import { describe, expect, it } from 'vitest'
import { isWorkerMessage, isWorkerRequest } from '@/features/code/engine/protocol'

const ORIGIN = 'https://site.example'

describe('runner message checks', () => {
  it('passes the engine operations and nothing else', () => {
    expect(isWorkerRequest('sql', { id: 1, op: 'run', payload: { setup: '', sql: 'select 1' } }, ORIGIN)).toBe(true)
    expect(isWorkerRequest('sql', { id: 1, op: 'submit', payload: {} }, ORIGIN)).toBe(true)
    expect(isWorkerRequest('python', { id: 2, op: 'run', payload: { source: '' } }, ORIGIN)).toBe(true)
    expect(isWorkerRequest('sql', { id: 1, op: 'init', payload: {} }, ORIGIN)).toBe(false)
    expect(isWorkerRequest('python', { id: 1, op: 'eval', payload: {} }, ORIGIN)).toBe(false)
    expect(isWorkerRequest('python', { id: 'x', op: 'run', payload: {} }, ORIGIN)).toBe(false)
    expect(isWorkerRequest('python', { id: 1, op: 'run', payload: 'text' }, ORIGIN)).toBe(false)
    expect(isWorkerRequest('python', null, ORIGIN)).toBe(false)
  })

  it('lets the Python runtime load only from this site', () => {
    expect(isWorkerRequest('python', { id: 0, op: 'init', payload: `${ORIGIN}/app/pyodide/` }, ORIGIN)).toBe(true)
    expect(isWorkerRequest('python', { id: 0, op: 'init', payload: 'https://cdn.example/pyodide/' }, ORIGIN)).toBe(
      false,
    )
    expect(isWorkerRequest('python', { id: 0, op: 'init', payload: { url: ORIGIN } }, ORIGIN)).toBe(false)
  })

  it('accepts only the four engine message shapes', () => {
    expect(isWorkerMessage({ type: 'ready' })).toBe(true)
    expect(isWorkerMessage({ type: 'failed', error: 'x' })).toBe(true)
    expect(isWorkerMessage({ type: 'result', id: 3, ok: true, value: { rows: [] } })).toBe(true)
    expect(isWorkerMessage({ type: 'result', id: 3, ok: false, error: 'boom' })).toBe(true)
    expect(isWorkerMessage({ type: 'result', id: 3, ok: false })).toBe(false)
    expect(isWorkerMessage({ type: 'result', id: '3', ok: true, value: 1 })).toBe(false)
    expect(isWorkerMessage({ type: 'sync', token: 'x' })).toBe(false)
    expect(isWorkerMessage('ready')).toBe(false)
  })
})
