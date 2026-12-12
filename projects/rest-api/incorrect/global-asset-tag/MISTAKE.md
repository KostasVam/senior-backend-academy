# The asset tag stays unique across all tenants

V2 adds the tenant column but keeps V1's `unique (asset_tag)`. Every query is scoped, yet the
constraint is not: when acme uses `LAP-0170`, globex cannot, and the 409 it receives tells
globex that some other tenant has an item with that tag. A unique constraint is a shared
lookup across tenants. It also bypasses row-level security, so a policy would not hide it
either. Scope the uniqueness: `unique (tenant_id, asset_tag)`.

Rejected by `TenantIsolationTest.theAssetTagIsUniquePerTenant` and
`TenantIsolationTest.theDatabaseScopesTheAssetTagToTheTenant`.
