/**
 * Entities and repositories mapped to the schema that the Flyway migrations create. Hibernate
 * only validates the mapping ({@code spring.jpa.hibernate.ddl-auto=validate}); it never changes
 * the schema.
 *
 * <p>TODO (stage schema): the first migration, {@code src/main/resources/db/migration/V1__....sql},
 * with the tables and constraints of the schema contract in README.md, then the entities.
 *
 * <p>TODO (stage tenant-isolation): a second migration, {@code V2__....sql}, for the tenants, the
 * tenant column, the uniqueness per tenant and the user accounts. Leave V1 as it is. Give every
 * repository method the service uses a tenant parameter.
 */
package academy.equipment.persistence;
