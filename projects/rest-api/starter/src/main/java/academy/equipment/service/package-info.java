/**
 * The use cases: one public method per operation, each one transaction. Returns plain records,
 * never entities, so that nothing outside needs an open persistence session.
 *
 * <p>TODO (stages create-and-read onwards).
 *
 * <p>TODO (stage tenant-isolation): every use case acts for a caller (user and tenant) that the
 * web layer resolves from the request's identity; user accounts store a password hash made with
 * a {@code PasswordEncoder} from spring-security-crypto, already in pom.xml.
 */
package academy.equipment.service;
