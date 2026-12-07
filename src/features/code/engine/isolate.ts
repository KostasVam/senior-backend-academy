/**
 * Removes what learner code must not reach from a worker's global scope: the network,
 * same-origin storage, and ways to start a fresh scope that would still have them.
 *
 * This runs after the engine has loaded its own files, because loading needs `fetch`.
 * It complements the page's Content Security Policy, which the worker inherits when it
 * is started from a `blob:` URL: the policy blocks requests to other origins, but it does
 * not cover storage, and some browsers may not apply it to workers.
 */

/** Globals that give access to the network, to storage, or to a new scope. */
export const BLOCKED_GLOBALS = [
  'fetch',
  'XMLHttpRequest',
  'WebSocket',
  'WebSocketStream',
  'EventSource',
  'WebTransport',
  'importScripts',
  'indexedDB',
  'caches',
  'cookieStore',
  'Worker',
  'SharedWorker',
  'BroadcastChannel',
  'Notification',
] as const

/** Properties of `navigator` with the same reach. */
export const BLOCKED_NAVIGATOR = ['storage', 'serviceWorker', 'sendBeacon'] as const

/** Deletes `name` wherever it is defined on `target`'s prototype chain. Returns true when it is gone. */
function remove(target: object, name: string): boolean {
  for (let o: object | null = target; o; o = Object.getPrototypeOf(o) as object | null) {
    if (!Object.getOwnPropertyDescriptor(o, name)) continue
    if (!Reflect.deleteProperty(o, name)) {
      // A property that cannot be deleted can sometimes still be redefined.
      try {
        Object.defineProperty(o, name, { value: undefined, writable: false, configurable: false })
      } catch {
        // Reported below: the property is still reachable.
      }
    }
  }
  return (target as Record<string, unknown>)[name] === undefined
}

/**
 * Removes the blocked capabilities and returns the names that are still reachable.
 * An engine must refuse to run learner code when the list is not empty.
 */
export function removeCapabilities(scope: object, navigatorObject: object | undefined): string[] {
  const left: string[] = []
  for (const name of BLOCKED_GLOBALS) if (!remove(scope, name)) left.push(name)
  if (navigatorObject) for (const name of BLOCKED_NAVIGATOR) if (!remove(navigatorObject, name)) left.push(`navigator.${name}`)
  return left
}
