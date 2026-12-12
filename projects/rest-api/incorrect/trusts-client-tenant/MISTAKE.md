# The client chooses the tenant

The identity is resolved correctly, but an `X-Tenant-Id` header, when present, replaces the
tenant that comes with it. Every query is still scoped by tenant, so the code looks safe in
review; the scope is simply the one the attacker asked for. carol of globex sends
`X-Tenant-Id: 1` and creates and reads items in acme. A tenant sent by the client can at most
select among tenants the server has verified the user belongs to; here nothing is verified.
(Here the header carries it; the same mistake in a body field or a query parameter behaves
alike.)

Rejected by `TenantIsolationTest.ignoresATenantSuppliedByTheClient`.
