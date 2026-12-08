# Hibernate creates and drops the schema

The schema is generated from the entities when the application starts and dropped when it
stops. No migration runs, so there is no `flyway_schema_history`, and the three categories that
the migration inserts are missing: every request that names a category is refused, and most
tests fail long before they reach what they check. The constraints are the ones Hibernate
derives from the mapping (recent versions add a check for an enum column, and one for the
quantity only if the entity itself carries an annotation such as `@Min`), not ones you chose
and reviewed. Even with the data in place, a restart would drop
every row.

Rejected by `PersistenceTest.schemaIsCreatedByVersionedMigrations`, among many others.
