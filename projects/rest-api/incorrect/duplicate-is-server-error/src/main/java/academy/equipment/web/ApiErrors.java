package academy.equipment.web;

import academy.equipment.service.NotFoundException;
import academy.equipment.service.StaleVersionException;
import academy.equipment.service.UnknownCategoryException;
import java.net.URI;
import java.util.List;
import java.util.Map;
import org.hibernate.exception.ConstraintViolationException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.TypeMismatchException;
import org.springframework.dao.DataAccessResourceFailureException;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.HttpStatusCode;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.orm.ObjectOptimisticLockingFailureException;
import org.springframework.transaction.CannotCreateTransactionException;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.context.request.WebRequest;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;
import org.springframework.web.servlet.mvc.method.annotation.ResponseEntityExceptionHandler;

/**
 * Errors of the API become RFC 9457 problem documents ({@code application/problem+json}) with a
 * stable {@code type}, so that clients branch on the type rather than parse messages. Field
 * problems are listed under {@code errors}. Internal details (SQL, class names, stack traces)
 * are logged, never returned. Spring's own handlers (the base class) cover framework errors such
 * as an unsupported method; the overrides below give the 400s the same type as ours.
 */
@RestControllerAdvice
public class ApiErrors extends ResponseEntityExceptionHandler {

    private static final Logger LOG = LoggerFactory.getLogger(ApiErrors.class);
    private static final String TYPES = "https://example.org/problems/";

    /**
     * No known user. RFC 9110 requires a WWW-Authenticate header with a 401; the scheme named
     * here is the made-up one of the test stub, which is not a real authentication scheme.
     */
    @ExceptionHandler(UnauthenticatedException.class)
    ResponseEntity<ProblemDetail> unauthenticated(UnauthenticatedException e) {
        return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                .header(HttpHeaders.WWW_AUTHENTICATE, "TestUser")
                .body(problem(HttpStatus.UNAUTHORIZED, "unauthenticated", "Unauthenticated", "Name a known user in the " + TestUserStub.HEADER + " header."));
    }

    /** Also the answer for an item of another tenant: indistinguishable from one that does not exist. */
    @ExceptionHandler(NotFoundException.class)
    ProblemDetail notFound(NotFoundException e) {
        return problem(HttpStatus.NOT_FOUND, "not-found", "Equipment not found", e.getMessage());
    }

    @ExceptionHandler(UnknownCategoryException.class)
    ProblemDetail unknownCategory(UnknownCategoryException e) {
        return invalid("category", "is not a known category", e.getMessage());
    }

    @ExceptionHandler(InvalidRequestException.class)
    ProblemDetail invalid(InvalidRequestException e) {
        ProblemDetail p = problem(HttpStatus.BAD_REQUEST, "invalid-request", "Invalid request", "The request has invalid fields.");
        p.setProperty("errors", e.errors());
        return p;
    }

    @ExceptionHandler({StaleVersionException.class, ObjectOptimisticLockingFailureException.class})
    ProblemDetail stale(RuntimeException e) {
        String detail = e instanceof StaleVersionException
                ? e.getMessage()
                : "The equipment was changed by another request. Fetch it again and reapply the change.";
        return problem(HttpStatus.CONFLICT, "stale-version", "Stale version", detail);
    }

    /**
     * A constraint the database enforced. The unique asset tag (per tenant) and the unique
     * username (per tenant) are the expected ones (two requests can race past any check the
     * application makes first); anything else is a conflict the client cannot fix by retrying
     * the same request.
     */
    // MISTAKE: no handler is registered, so a violated constraint reaches the catch-all as a 500.
    ProblemDetail integrity(DataIntegrityViolationException e) {
        String constraint = e.getCause() instanceof ConstraintViolationException c ? c.getConstraintName() : null;
        if (constraint != null && constraint.endsWith("asset_tag_key")) {
            return problem(HttpStatus.CONFLICT, "duplicate-asset-tag", "Duplicate asset tag", "An item with this asset tag already exists.");
        }
        if (constraint != null && constraint.endsWith("username_key")) {
            return problem(HttpStatus.CONFLICT, "duplicate-username", "Duplicate username", "A user with this username already exists.");
        }
        return problem(HttpStatus.CONFLICT, "constraint-violation", "Conflict", "The change breaks a rule of the stored data.");
    }

    /**
     * The database cannot be reached (no connection within the pool's timeout, or a connection
     * that broke). The fault is temporary and not the client's: 503 with Retry-After says
     * "try again later", which a plain 500 does not.
     */
    @ExceptionHandler({CannotCreateTransactionException.class, DataAccessResourceFailureException.class})
    ResponseEntity<ProblemDetail> unavailable(RuntimeException e) {
        LOG.warn("Database unavailable: {}", e.getMessage());
        return ResponseEntity.status(HttpStatus.SERVICE_UNAVAILABLE)
                .header(HttpHeaders.RETRY_AFTER, "5")
                .body(problem(HttpStatus.SERVICE_UNAVAILABLE, "unavailable", "Service unavailable", "The service cannot reach its database. Try again later."));
    }

    /** Anything unexpected: logged in full, answered without details. */
    @ExceptionHandler(Exception.class)
    ProblemDetail unexpected(Exception e) {
        LOG.error("Unexpected error", e);
        return problem(HttpStatus.INTERNAL_SERVER_ERROR, "internal-error", "Internal error", "The request could not be completed.");
    }

    @Override
    protected ResponseEntity<Object> handleMethodArgumentNotValid(
            MethodArgumentNotValidException ex, HttpHeaders headers, HttpStatusCode status, WebRequest request) {
        ProblemDetail p = problem(HttpStatus.BAD_REQUEST, "invalid-request", "Invalid request", "The request has invalid fields.");
        p.setProperty("errors", ex.getBindingResult().getFieldErrors().stream()
                .map(f -> Map.of("field", f.getField(), "message", String.valueOf(f.getDefaultMessage())))
                .toList());
        return ResponseEntity.badRequest().headers(headers).body(p);
    }

    /** Malformed JSON, or a value of the wrong JSON type. Spring's message names Java types, so it is replaced. */
    @Override
    protected ResponseEntity<Object> handleHttpMessageNotReadable(
            HttpMessageNotReadableException ex, HttpHeaders headers, HttpStatusCode status, WebRequest request) {
        return ResponseEntity.badRequest().headers(headers)
                .body(invalid("body", "is not valid JSON for this request", "The request body could not be read."));
    }

    /** A path or query parameter that cannot be converted: an id that is not a UUID, size=abc, status=LOST. */
    @Override
    protected ResponseEntity<Object> handleTypeMismatch(
            TypeMismatchException ex, HttpHeaders headers, HttpStatusCode status, WebRequest request) {
        String name = ex instanceof MethodArgumentTypeMismatchException m ? m.getName() : String.valueOf(ex.getPropertyName());
        return ResponseEntity.badRequest().headers(headers)
                .body(invalid(name, "has an invalid value", "The parameter '" + name + "' has an invalid value."));
    }

    private static ProblemDetail invalid(String field, String message, String detail) {
        ProblemDetail p = problem(HttpStatus.BAD_REQUEST, "invalid-request", "Invalid request", detail);
        p.setProperty("errors", List.of(Map.of("field", field, "message", message)));
        return p;
    }

    private static ProblemDetail problem(HttpStatus status, String type, String title, String detail) {
        ProblemDetail p = ProblemDetail.forStatusAndDetail(status, detail);
        p.setType(URI.create(TYPES + type));
        p.setTitle(title);
        return p;
    }
}
