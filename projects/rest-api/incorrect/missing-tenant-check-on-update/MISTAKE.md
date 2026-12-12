# The update forgets the tenant

Every method of the service is scoped by tenant except `update`, which loads the item with the
`findById` that `JpaRepository` provides. Spring Data's inherited methods know nothing about
tenants. Anyone who learns an id (from a URL, a log line or a support ticket) can rewrite
another tenant's item. One missed method is the usual shape of this bug: object-level
authorization has to hold on every path, and only a negative test per operation shows that
it does.

Rejected by `TenantIsolationTest.crossTenantUpdateIsNotFoundAndChangesNothing`, and by
`TenantIsolationTest.ignoresATenantSuppliedByTheClient`, whose cross-tenant PUT reaches the same
unscoped lookup.
