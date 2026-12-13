/**
 * Part 8.1 (P8.1.1): the authorization gate with real credentials, against the local stack only.
 * docs/AUTHORIZATION_GATE.md maps each requirement to the test that proves it.
 *
 * The OAuth access tokens are real: synthetic users sign in, a pre-registered confidential client
 * runs the authorization code flow with PKCE, the user approves consent through the documented
 * supabase-js API, and the code is exchanged at the token endpoint (tests/cloud/oauth.ts).
 *
 * Only the negative cases of (h) that need a validly signed token with one wrong claim (a wrong
 * issuer, an expired token, the default audience) are signed in the test, with the local stack's
 * own signing key (supabase/signing_keys.json, gitignored, generated per machine). Tokens, keys and
 * secrets are never printed.
 */
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Server } from 'node:http'
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client'
import type { SupabaseClient } from '@supabase/supabase-js'
import { importJWK, SignJWT, type JWK } from 'jose'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { admin, anon, envelope, push, stack, testUser } from './helpers'
import {
  endpoint,
  serveFunction,
  siteRequestsWithAuthorization,
  startFixtureServer,
  stopFixtureServer,
  stopServe,
} from './mcpServe'
import { listAuthorizedClients, revokeAuthorizedClient, type GrantsApi } from '@/app/coach/grants'
import {
  allowClient,
  authorizeAndExchange,
  claimsOf,
  issuerUrl,
  refresh,
  registerClient,
  resourceUrl,
  rest,
  tokenRequest,
  type OAuthClient,
  type OAuthTokens,
} from './oauth'

type User = { id: string; client: SupabaseClient; accessToken: string }

let fixtureServer: Server | undefined
let allowed: OAuthClient
let other: OAuthClient
let databaseOnly: OAuthClient
let a: User
let b: User
let outsider: User
let tokenA: OAuthTokens
let tokenB: OAuthTokens
let tokenOtherClient: OAuthTokens
let tokenDatabaseOnly: OAuthTokens
let tokenOutsider: OAuthTokens

function context(tag: string) {
  return {
    format: 'sba-coach-context',
    schemaVersion: 1,
    metadata: { generatedAt: '2026-12-12T10:00:00.000Z', curriculumVersion: 'cv-test' },
    recommendations: { tag },
  }
}

async function share(user: User, tag: string, revision: number) {
  // As the Academy does: switch sharing on (20261213000000), then push.
  const on = await user.client.rpc('enable_coach_sharing', { p_consent_at: new Date().toISOString() })
  if (on.error) throw new Error(`enable_coach_sharing failed: ${on.error.code}`)
  const r = await user.client.rpc('push_coach_context', {
    p_payload: context(tag),
    p_snapshot_revision: revision,
    p_curriculum_version: 'cv-test',
    p_schema_version: 1,
    p_generated_at: new Date().toISOString(),
  })
  if (r.error) throw new Error(`push_coach_context failed: ${r.error.code}`)
}

const initialize = JSON.stringify({
  jsonrpc: '2.0',
  id: 1,
  method: 'initialize',
  params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'probe', version: '1' } },
})

function mcpPost(token: string | undefined, body = initialize, method = 'POST') {
  return fetch(endpoint(), {
    method,
    headers: {
      'content-type': 'application/json',
      accept: 'application/json, text/event-stream',
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    ...(method === 'POST' ? { body } : {}),
  })
}

/** The local stack's private signing key (gitignored), for the few negative cases that need one. */
async function localSigner() {
  const dir = process.env.SUPABASE_WORKDIR ? join(process.env.SUPABASE_WORKDIR, 'supabase') : 'supabase'
  const file = join(dir, 'signing_keys.json')
  if (!existsSync(file)) throw new Error('supabase/signing_keys.json is missing (docs/MCP_SETUP.md)')
  const { key_ops: _ops, use: _use, ...jwk } = (JSON.parse(readFileSync(file, 'utf8')) as JWK[])[0]!
  const key = await importJWK(jwk, 'ES256')
  return (claims: Record<string, unknown>) =>
    new SignJWT(claims).setProtectedHeader({ alg: 'ES256', kid: jwk.kid!, typ: 'JWT' }).sign(key)
}

beforeAll(async () => {
  a = await testUser('coach-a')
  b = await testUser('coach-b')
  outsider = await testUser('coach-c')
  allowed = await registerClient('Claude (local test)')
  other = await registerClient('Unlisted client (local test)')
  // On the database allowlist (so its tokens get the resource audience) but not the function's.
  databaseOnly = await registerClient('Database-only client (local test)')
  allowClient(allowed.clientId)
  allowClient(databaseOnly.clientId)

  // A syncs twice (one backup) and shares a projection; B shares one too.
  expect((await push(a.client, 0, 0, crypto.randomUUID(), envelope(1))).error).toBeNull()
  expect((await push(a.client, 1, 1, crypto.randomUUID(), envelope(2))).error).toBeNull()
  await share(a, 'a', 2)
  await share(b, 'b', 0)

  tokenA = await authorizeAndExchange(a.client, allowed)
  tokenB = await authorizeAndExchange(b.client, allowed)
  tokenOtherClient = await authorizeAndExchange(a.client, other)
  tokenOutsider = await authorizeAndExchange(outsider.client, allowed)
  tokenDatabaseOnly = await authorizeAndExchange(a.client, databaseOnly)

  fixtureServer = await startFixtureServer()
  await serveFunction({ allowedClients: [allowed.clientId], allowedUsers: [a.id, b.id] }, async () => {
    const r = await mcpPost(tokenA.accessToken)
    await r.text()
    return r.status === 200
  })
}, 240_000)

afterAll(async () => {
  stopServe()
  await stopFixtureServer(fixtureServer)
}, 30_000)

describe('the OAuth access token (real, local stack)', () => {
  it('carries client_id and the resource audience; a first-party session carries neither', () => {
    const t = claimsOf(tokenA.accessToken)
    expect(t).toMatchObject({ client_id: allowed.clientId, role: 'authenticated', iss: issuerUrl(), sub: a.id })
    expect(t.aud).toBe(resourceUrl())
    expect(JSON.parse(Buffer.from(tokenA.accessToken.split('.')[0]!, 'base64url').toString()).alg).toBe('ES256')
    // The hook changes only allowlisted clients' tokens.
    expect(claimsOf(tokenOtherClient.accessToken)).toMatchObject({ client_id: other.clientId, aud: 'authenticated' })
    const session = claimsOf(a.accessToken)
    expect(session.client_id).toBeUndefined()
    expect([session.aud].flat()).toEqual(['authenticated'])
  })

  it('dynamic client registration is off, and an unknown client cannot start a flow', async () => {
    const reg = await fetch(`${issuerUrl()}/oauth/clients/register`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ client_name: 'x', redirect_uris: ['https://evil.example/cb'] }),
    })
    expect(reg.status).toBe(403)
    expect(await reg.json()).toMatchObject({ error_code: 'oauth_dynamic_client_registration_disabled' })
    const unknown = await fetch(
      `${issuerUrl()}/oauth/authorize?${new URLSearchParams({
        response_type: 'code',
        client_id: crypto.randomUUID(),
        redirect_uri: 'https://evil.example/cb',
        code_challenge: 'x'.repeat(43),
        code_challenge_method: 'S256',
      })}`,
      { redirect: 'manual' },
    )
    expect(unknown.status).toBe(400)
    expect(unknown.headers.get('location')).toBeNull()
    expect(await unknown.json()).toMatchObject({ error_code: 'oauth_client_not_found' })
  })
})

describe('(a) no direct access to progress, backups or sync_ops through PostgREST', () => {
  for (const table of ['progress', 'backups', 'sync_ops'])
    it(`${table}: select returns nothing; insert, update and delete change nothing`, async () => {
      const t = tokenA.accessToken
      const read = await rest(t, `${table}?select=*`)
      expect(read.status).toBe(200)
      expect(await read.json()).toEqual([])
      const row =
        table === 'progress'
          ? { user_id: a.id, revision: 1, data_version: 5, payload: {}, size_bytes: 2 }
          : table === 'backups'
            ? { user_id: a.id, revision: 9, epoch: 1, data_version: 5, payload: {}, size_bytes: 2, reason: 'periodic' }
            : { user_id: a.id, op_id: crypto.randomUUID(), revision: 9, epoch: 1 }
      const insert = await rest(t, table, { method: 'POST', body: row })
      expect(insert.status).toBe(403)
      const update = await rest(t, `${table}?user_id=eq.${a.id}`, {
        method: 'PATCH',
        body: table === 'progress' ? { payload: {} } : { revision: 1 },
        prefer: 'return=representation',
      })
      // progress: RLS matches no row; backups and sync_ops: no UPDATE privilege at all.
      if (update.status === 200) expect(await update.json()).toEqual([])
      else expect(update.status).toBe(403)
      const del = await rest(t, `${table}?user_id=eq.${a.id}`, { method: 'DELETE', prefer: 'return=representation' })
      expect(del.status).toBe(200)
      expect(await del.json()).toEqual([])
    })

  it('left every row of A intact', async () => {
    const pulled = await a.client.rpc('pull_snapshot')
    expect(pulled.data?.[0]).toMatchObject({ revision: 2, epoch: 1 })
    expect(pulled.data?.[0].payload).toEqual(envelope(2))
    expect((await a.client.rpc('list_backups')).data).toHaveLength(1)
    expect((await a.client.from('sync_ops').select('*')).data).toHaveLength(2)
  })
})

describe('(b) no sync RPC, read or write', () => {
  const calls: [string, Record<string, unknown>][] = [
    [
      'push_snapshot',
      {
        p_expected_revision: 2,
        p_expected_epoch: 1,
        p_op_id: crypto.randomUUID(),
        p_data_version: 5,
        p_payload: envelope(3),
      },
    ],
    ['pull_snapshot', {}],
    ['list_backups', {}],
    ['get_backup', { p_id: crypto.randomUUID() }],
    ['restore_backup', { p_id: crypto.randomUUID(), p_expected_revision: 2, p_op_id: crypto.randomUUID() }],
    ['reset_progress', { p_expected_epoch: 1, p_keep_backup: false }],
    ['delete_cloud_data', {}],
    ['delete_my_account', {}],
  ]
  for (const [name, args] of calls)
    it(`${name} is refused`, async () => {
      const r = await rest(tokenA.accessToken, `rpc/${name}`, { method: 'POST', body: args })
      expect(r.status).toBe(403)
      expect(await r.json()).toMatchObject({ code: '42501', message: 'first_party_only' })
    })

  it('and nothing changed: the snapshot, the backups and the account remain', async () => {
    expect((await a.client.rpc('pull_snapshot')).data?.[0]).toMatchObject({ revision: 2, epoch: 1 })
    expect((await a.client.rpc('list_backups')).data).toHaveLength(1)
    expect((await admin().auth.admin.getUserById(a.id)).data.user?.id).toBe(a.id)
  })
})

describe('(c) no other user’s projection', () => {
  it('reads only its own user’s row, whatever the request says', async () => {
    const own = await rest(tokenA.accessToken, 'rpc/get_coach_context', { method: 'POST', body: {} })
    expect(own.status).toBe(200)
    const rows = (await own.json()) as { payload: { recommendations: { tag: string } } }[]
    expect(rows.map((r) => r.payload.recommendations.tag)).toEqual(['a'])
    const direct = await rest(tokenA.accessToken, `coach_context?select=*&user_id=eq.${b.id}`)
    expect(await direct.json()).toEqual([])
    const all = await rest(tokenA.accessToken, 'coach_context?select=user_id')
    expect(await all.json()).toEqual([{ user_id: a.id }])
    // There is no way to name a user: an extra argument matches no function.
    const forged = await rest(tokenA.accessToken, 'rpc/get_coach_context', {
      method: 'POST',
      body: { p_user_id: b.id },
    })
    expect(forged.status).toBe(404)
    expect(await forged.json()).toMatchObject({ code: 'PGRST202' })
    // The same client acting for B sees B's.
    const forB = await rest(tokenB.accessToken, 'rpc/get_coach_context', { method: 'POST', body: {} })
    expect(
      ((await forB.json()) as { payload: { recommendations: { tag: string } } }[])[0]!.payload.recommendations.tag,
    ).toBe('b')
  })
})

describe('(d) no projection writes', () => {
  it('push_coach_context and delete_coach_context are refused', async () => {
    for (const [name, args] of [
      [
        'push_coach_context',
        {
          p_payload: context('evil'),
          p_snapshot_revision: 9,
          p_curriculum_version: 'x',
          p_schema_version: 1,
          p_generated_at: new Date().toISOString(),
        },
      ],
      ['delete_coach_context', {}],
    ] as const) {
      const r = await rest(tokenA.accessToken, `rpc/${name}`, { method: 'POST', body: args })
      expect(r.status, name).toBe(403)
      expect(await r.json(), name).toMatchObject({ code: '42501', message: 'first_party_only' })
    }
  })

  it('direct insert, update and delete of coach_context are refused', async () => {
    const t = tokenA.accessToken
    const insert = await rest(t, 'coach_context', {
      method: 'POST',
      body: {
        user_id: a.id,
        snapshot_revision: 1,
        curriculum_version: 'x',
        schema_version: 1,
        generated_at: new Date().toISOString(),
        payload: {},
      },
    })
    expect(insert.status).toBe(403)
    expect((await rest(t, `coach_context?user_id=eq.${a.id}`, { method: 'PATCH', body: { payload: {} } })).status).toBe(
      403,
    )
    expect((await rest(t, `coach_context?user_id=eq.${a.id}`, { method: 'DELETE' })).status).toBe(403)
    const mine = await a.client.rpc('get_coach_context')
    expect(mine.data?.[0].payload.recommendations.tag).toBe('a')
  })
})

describe('(e) the projection and status, for an allowlisted client only', () => {
  it('an allowlisted client reads its own projection and status', async () => {
    const ctx = await rest(tokenA.accessToken, 'rpc/get_coach_context', { method: 'POST', body: {} })
    expect(ctx.status).toBe(200)
    const status = await rest(tokenA.accessToken, 'rpc/coach_status', { method: 'POST', body: {} })
    expect(status.status).toBe(200)
    const rows = (await status.json()) as Record<string, unknown>[]
    expect(rows).toHaveLength(1)
    expect(Object.keys(rows[0]!).sort()).toEqual(['revision', 'updated_at'])
    expect(rows[0]!.revision).toBe(2)
  })

  it('a client that is not on the allowlist is refused both', async () => {
    for (const name of ['get_coach_context', 'coach_status']) {
      const r = await rest(tokenOtherClient.accessToken, `rpc/${name}`, { method: 'POST', body: {} })
      expect(r.status, name).toBe(403)
      expect(await r.json(), name).toMatchObject({ code: '42501', message: 'client_not_allowed' })
    }
    expect(await (await rest(tokenOtherClient.accessToken, 'coach_context?select=*')).json()).toEqual([])
  })
})

describe('(f) no change to the user through the Auth API', () => {
  it('refuses metadata, email and password updates, MFA enrolment, logout and grant listing', async () => {
    const auth = (path: string, method: string, body?: object) =>
      fetch(`${stack().url}/auth/v1/${path}`, {
        method,
        headers: {
          apikey: stack().publishableKey,
          authorization: `Bearer ${tokenA.accessToken}`,
          'content-type': 'application/json',
        },
        ...(body ? { body: JSON.stringify(body) } : {}),
      })
    const attempts: [string, string, object?][] = [
      ['user', 'PUT', { data: { injected: true } }],
      ['user', 'PUT', { email: `changed-${crypto.randomUUID()}@example.test` }],
      ['user', 'PUT', { password: `changed-${crypto.randomUUID()}` }],
      ['factors', 'POST', { factor_type: 'totp' }],
      ['logout?scope=global', 'POST'],
      ['user/oauth/grants', 'GET'],
    ]
    for (const [path, method, body] of attempts) {
      const r = await auth(path, method, body)
      expect(r.status, `${method} ${path}`).toBe(403)
      expect(await r.json(), `${method} ${path}`).toMatchObject({ error_code: 'no_authorization' })
    }
    const user = (await admin().auth.admin.getUserById(a.id)).data.user!
    expect(user.user_metadata.injected).toBeUndefined()
    expect(user.email).toMatch(/^coach-a-/)
    // The first-party session still works (the logout was refused).
    expect((await a.client.auth.getUser()).error).toBeNull()
  })

  it('records that reading the user record (GET /auth/v1/user) is allowed', async () => {
    const r = await fetch(`${stack().url}/auth/v1/user`, {
      headers: { apikey: stack().publishableKey, authorization: `Bearer ${tokenA.accessToken}` },
    })
    // Residual, documented in docs/AUTHORIZATION_GATE.md: the token can read the account's own record.
    expect(r.status).toBe(200)
    expect(((await r.json()) as { id: string }).id).toBe(a.id)
  })
})

describe('(g) the MCP function without a token', () => {
  it('answers 401 with the RFC 9728 challenge to every method, and serves the metadata', async () => {
    for (const method of ['POST', 'GET', 'DELETE']) {
      const r = await mcpPost(undefined, initialize, method)
      expect(r.status, method).toBe(401)
      expect(r.headers.get('www-authenticate'), method).toBe(
        `Bearer resource_metadata="${resourceUrl()}/oauth-protected-resource"`,
      )
      await r.text()
    }
    for (const path of ['/oauth-protected-resource', '/.well-known/oauth-protected-resource']) {
      const meta = await fetch(endpoint() + path)
      expect(meta.status).toBe(200)
      expect(await meta.json()).toEqual({
        resource: resourceUrl(),
        authorization_servers: [issuerUrl()],
        bearer_methods_supported: ['header'],
        resource_name: 'Senior Backend Academy',
      })
    }
  })
})

describe('(h) the MCP function refuses every token that is not right', () => {
  it('accepts the allowlisted client’s token for an allowlisted user', async () => {
    const r = await mcpPost(tokenA.accessToken)
    expect(r.status).toBe(200)
    expect(r.headers.get('cache-control')).toBe('no-store')
    await r.text()
  })

  it('refuses a wrong issuer, an expired token, the default audience and a tampered signature with 401', async () => {
    const sign = await localSigner()
    const base = claimsOf(tokenA.accessToken)
    const now = Math.floor(Date.now() / 1000)
    const [h, p, s] = tokenA.accessToken.split('.') as [string, string, string]
    const tampered = Buffer.from(JSON.stringify({ ...claimsOf(tokenA.accessToken), sub: b.id })).toString('base64url')
    const cases: [string, string][] = [
      ['wrong issuer', await sign({ ...base, iss: 'http://127.0.0.1:54321/auth/v2' })],
      ['expired', await sign({ ...base, iat: now - 7200, exp: now - 3600 })],
      ['default audience', await sign({ ...base, aud: 'authenticated' })],
      ['tampered payload', `${h}.${tampered}.${s}`],
      ['tampered signature', `${h}.${p}.${s.slice(0, 10)}${s[10] === 'A' ? 'B' : 'A'}${s.slice(11)}`],
      ['first-party session token', a.accessToken],
    ]
    // The valid signer is the stack's own: the same claims signed again are accepted.
    expect((await mcpPost(await sign(base))).status).toBe(200)
    for (const [what, token] of cases) {
      const r = await mcpPost(token)
      expect(r.status, what).toBe(401)
      expect(r.headers.get('www-authenticate'), what).toMatch(/^Bearer error="invalid_token"/)
      await r.text()
    }
  })

  it('refuses a client that is on no allowlist with 401: its token is not for this resource', async () => {
    const r = await mcpPost(tokenOtherClient.accessToken)
    expect(r.status).toBe(401)
    expect(r.headers.get('www-authenticate')).toMatch(/^Bearer error="invalid_token"/)
    await r.text()
  })

  it('refuses a client or a user that is not on the function allowlists with 403', async () => {
    const client = await mcpPost(tokenDatabaseOnly.accessToken)
    expect(claimsOf(tokenDatabaseOnly.accessToken).aud).toBe(resourceUrl())
    expect(client.status).toBe(403)
    expect(await client.json()).toMatchObject({ error: { code: 'client-not-allowed' } })
    const user = await mcpPost(tokenOutsider.accessToken)
    expect(user.status).toBe(403)
    expect(await user.json()).toMatchObject({ error: { code: 'user-not-allowed' } })
  })

  it('needs a token for the public tools too, never sends it to the site, and takes no user id', async () => {
    const client = new Client({ name: 'sba-coach-auth-test', version: '1.0.0' })
    await client.connect(
      new StreamableHTTPClientTransport(new URL(endpoint()), {
        authProvider: { token: async () => tokenA.accessToken },
      }),
    )
    const r = (await client.callTool({ name: 'search_curriculum', arguments: { q: 'leadership' } })) as {
      isError?: boolean
    }
    expect(r.isError).toBeFalsy()
    const forged = (await client.callTool({
      name: 'search_curriculum',
      arguments: { q: 'leadership', userId: b.id },
    })) as { content: { text: string }[] }
    expect(JSON.parse(forged.content[0]!.text).error.code).toBe('invalid-input')
    await client.close()
    expect(siteRequestsWithAuthorization).toBe(0)
  })
})

describe('(i) revocation', () => {
  it('refuses refresh after revokeGrant; the access token lasts until exp', async () => {
    const fresh = await authorizeAndExchange(a.client, allowed)
    const refreshed = await refresh(allowed, fresh.refreshToken)
    expect(refreshed.status).toBe(200)
    const next = refreshed.body.access_token as string
    // A refreshed token goes through the hook again.
    expect(claimsOf(next)).toMatchObject({ client_id: allowed.clientId, aud: resourceUrl() })
    const revoked = await a.client.auth.oauth.revokeGrant({ clientId: allowed.clientId })
    expect(revoked.error).toBeNull()
    const after = await refresh(allowed, refreshed.body.refresh_token as string)
    expect(after.status).toBe(400)
    expect(after.body).toMatchObject({ error_code: 'refresh_token_not_found' })
    // Documented residual: the access token itself is a self-contained JWT, valid until `exp`
    // (at most jwt_expiry, 3600 s) at PostgREST and at the function, which do not look up sessions.
    // Auth's own endpoints refuse it at once, because its session is gone.
    expect((await rest(next, 'rpc/coach_status', { method: 'POST', body: {} })).status).toBe(200)
    const atFunction = await mcpPost(next)
    expect(atFunction.status).toBe(200)
    await atFunction.text()
    const user = await fetch(`${stack().url}/auth/v1/user`, {
      headers: { apikey: stack().publishableKey, authorization: `Bearer ${next}` },
    })
    expect(user.status).toBe(403)
    expect((claimsOf(next).exp as number) - (claimsOf(next).iat as number)).toBeLessThanOrEqual(3600)
  })
})

describe('(j) client_secret_post, as Claude uses it (production acceptance A)', () => {
  it('a client registered for client_secret_post gets a resource-bound token and can refresh it', async () => {
    const post = await registerClient('Claude, client_secret_post (local test)', 'client_secret_post')
    allowClient(post.clientId)
    const tokens = await authorizeAndExchange(a.client, post)
    expect(claimsOf(tokens.accessToken)).toMatchObject({ client_id: post.clientId, aud: resourceUrl() })
    // Signature, issuer and the resource audience pass; the function then refuses it only because the
    // running function's own allowlist (MCP_ALLOWED_CLIENT_IDS) names the other test client.
    const r = await mcpPost(tokens.accessToken)
    expect(r.status).toBe(403)
    expect(await r.json()).toMatchObject({ error: { code: 'client-not-allowed' } })
    expect((await refresh(post, tokens.refreshToken)).status).toBe(200)
    expect((await a.client.auth.oauth.revokeGrant({ clientId: post.clientId })).error).toBeNull()
  })

  it('a client registered for client_secret_basic is refused when it sends client_secret_post', async () => {
    const tokens = await authorizeAndExchange(a.client, allowed)
    const mismatch = await tokenRequest(
      allowed,
      { grant_type: 'refresh_token', refresh_token: tokens.refreshToken },
      'client_secret_post',
    )
    expect(mismatch.status).toBe(400)
    expect(String(mismatch.body.msg ?? mismatch.body.error_description ?? mismatch.body.error)).toMatch(
      /authentication method|client_secret_basic|invalid_client|credentials/i,
    )
  })
})

describe('(k) the learner manages their own grants (Coach page, src/app/coach/grants.ts)', () => {
  it("lists only the signed-in learner's grants, by name, and revokes one with the first-party session", async () => {
    const own = await testUser('coach-grants')
    const someone = await testUser('coach-grants-other')
    const client = await registerClient('Grants client (local test)')
    allowClient(client.clientId)
    const tokens = await authorizeAndExchange(own.client, client)
    await authorizeAndExchange(someone.client, client)

    const listed = await listAuthorizedClients(own.client.auth.oauth as unknown as GrantsApi)
    expect(listed).toEqual({
      ok: true,
      clients: [{ clientId: client.clientId, name: 'Grants client (local test)', grantedAt: expect.any(String) }],
    })
    // The raw response carries no token or secret.
    const raw = await own.client.auth.oauth.listGrants()
    expect(JSON.stringify(raw.data)).not.toMatch(/token|secret/i)

    expect(await revokeAuthorizedClient(client.clientId, own.client.auth.oauth as unknown as GrantsApi)).toEqual({
      ok: true,
    })
    expect(await listAuthorizedClients(own.client.auth.oauth as unknown as GrantsApi)).toEqual({
      ok: true,
      clients: [],
    })
    // Refresh is refused at once; the other learner's grant to the same client is untouched.
    expect((await refresh(client, tokens.refreshToken)).status).toBe(400)
    const theirs = await listAuthorizedClients(someone.client.auth.oauth as unknown as GrantsApi)
    expect(theirs.ok && theirs.clients.map((c) => c.clientId)).toEqual([client.clientId])
    // Reconnecting asks for consent again: the authorization is not remembered after revocation.
    const query = new URLSearchParams({
      response_type: 'code',
      client_id: client.clientId,
      redirect_uri: 'http://localhost:4173/oauth-test-callback',
      code_challenge: 'x'.repeat(43),
      code_challenge_method: 'S256',
      scope: 'email',
    })
    const start = await fetch(`${issuerUrl()}/oauth/authorize?${query}`, { redirect: 'manual' })
    const authorizationId = new URL(start.headers.get('location')!).searchParams.get('authorization_id')!
    const details = await own.client.auth.oauth.getAuthorizationDetails(authorizationId)
    expect(details.error).toBeNull()
    expect(details.data && 'authorization_id' in details.data).toBe(true)
  })

  it('refuses an OAuth client token at the grants endpoint: only the first-party session manages grants', async () => {
    // Observed provider behaviour (local stack, Auth of supabase CLI 3.6.0), pinned so that a change shows.
    const r = await fetch(`${stack().url}/auth/v1/user/oauth/grants`, {
      headers: { apikey: stack().publishableKey, authorization: `Bearer ${tokenB.accessToken}` },
    })
    expect(r.status).toBe(403)
    const del = await fetch(`${stack().url}/auth/v1/user/oauth/grants?client_id=${allowed.clientId}`, {
      method: 'DELETE',
      headers: { apikey: stack().publishableKey, authorization: `Bearer ${tokenB.accessToken}` },
    })
    expect(del.status).toBe(403)
  })
})

describe('first-party flows are unchanged', () => {
  it('a session still syncs, reads its status, and its deletions remove the projection', async () => {
    const user = await testUser('coach-fp')
    expect((await push(user.client, 0, 0, crypto.randomUUID(), envelope(1))).error).toBeNull()
    await share(user, 'fp', 1)
    expect((await user.client.rpc('coach_status')).data).toEqual([expect.objectContaining({ revision: 1 })])
    expect((await user.client.rpc('get_coach_context')).data).toHaveLength(1)
    expect((await user.client.rpc('delete_coach_context')).error).toBeNull()
    expect((await user.client.rpc('get_coach_context')).data).toEqual([])
    await share(user, 'fp', 1)
    const reset = await user.client.rpc('reset_progress', { p_expected_epoch: 1, p_keep_backup: true })
    expect(reset.error).toBeNull()
    expect((await user.client.rpc('get_coach_context')).data).toEqual([])
    await share(user, 'fp', 2)
    expect((await user.client.rpc('delete_cloud_data')).error).toBeNull()
    expect((await user.client.rpc('get_coach_context')).data).toEqual([])
    const anonymous = await anon().rpc('get_coach_context')
    expect(anonymous.status).toBe(401)
    expect(anonymous.error).toMatchObject({ code: '42501' })
  })
})
