/**
 * The HTTP layer: controllers, request and response records, and the translation of errors into
 * problem documents (RFC 9457). It calls the service layer and knows nothing about tables.
 *
 * <p>TODO (stages create-and-read, list, update-and-retire, batch): the endpoints of the API
 * contract in README.md.
 *
 * <p>TODO (stage tenant-isolation): the X-Test-User stub of README.md, "Test identity". It is not
 * authentication and must say so in its comment.
 */
package academy.equipment.web;
