import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { inject } from 'vitest'

export const stack = () => inject('stack')

/** The local admin client: creates and removes synthetic test users. Local stack only. */
export function admin(): SupabaseClient {
  const { url, secretKey } = stack()
  return createClient(url, secretKey, { auth: { persistSession: false, autoRefreshToken: false } })
}

export function anon(): SupabaseClient {
  const { url, publishableKey } = stack()
  return createClient(url, publishableKey, { auth: { persistSession: false, autoRefreshToken: false } })
}

/** A new synthetic user, signed in. */
export async function testUser(tag: string): Promise<{ id: string; client: SupabaseClient; accessToken: string }> {
  const email = `${tag}-${crypto.randomUUID()}@example.test`
  const password = `pw-${crypto.randomUUID()}`
  const created = await admin().auth.admin.createUser({ email, password, email_confirm: true })
  if (created.error) throw created.error
  const client = anon()
  const signed = await client.auth.signInWithPassword({ email, password })
  if (signed.error || !signed.data.session) throw signed.error ?? new Error('no session')
  return { id: created.data.user.id, client, accessToken: signed.data.session.access_token }
}

export function envelope(n: number, dataVersion = 5) {
  return { syncFormat: 1, dataVersion, data: { attempts: [{ id: `a${n}` }] }, tombstones: [] }
}

export async function push(
  client: SupabaseClient,
  rev: number,
  epoch: number,
  op: string,
  payload: object,
  reason?: string,
) {
  return client.rpc('push_snapshot', {
    p_expected_revision: rev,
    p_expected_epoch: epoch,
    p_op_id: op,
    p_data_version: (payload as { dataVersion: number }).dataVersion,
    p_payload: payload,
    ...(reason ? { p_backup_reason: reason } : {}),
  })
}
