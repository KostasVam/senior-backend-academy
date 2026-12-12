package academy.equipment.service;

/**
 * Who is calling: a user and the tenant the user belongs to. The web layer builds it from the
 * identity of the request (here the X-Test-User stub; in production a verified token), never
 * from anything else the client sends. Every use case takes it as a parameter, so a data access
 * that ignores the tenant stands out in review.
 */
public record Caller(String user, long tenantId) {}
