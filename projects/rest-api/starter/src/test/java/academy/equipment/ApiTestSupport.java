package academy.equipment;

import static org.junit.jupiter.api.Assertions.assertEquals;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import javax.sql.DataSource;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.BeforeEach;
import org.springframework.boot.builder.SpringApplicationBuilder;
import org.springframework.context.ConfigurableApplicationContext;
import org.springframework.jdbc.core.JdbcTemplate;
import org.testcontainers.postgresql.PostgreSQLContainer;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * Starts PostgreSQL in a container once for the whole test run, and the application once per
 * test class on a random port. The acceptance tests talk to it over real HTTP, as a client would,
 * so they do not depend on how the application is built inside: only on the API contract and
 * the schema contract in README.md.
 *
 * <p>Every request carries the header {@code X-Test-User: alice} unless a test names another
 * user. The stages before tenant-isolation ignore the header; from that stage on, it is the
 * synthetic identity the application must read (README.md, "Test identity"). It is not
 * authentication: anyone can send it.
 *
 * <p>Needs Docker (or another Testcontainers-compatible runtime). Testcontainers removes the
 * containers it started when the tests end; it does not touch any other container.
 */
abstract class ApiTestSupport {

    /** Pinned image, so every run uses the same PostgreSQL. */
    static final PostgreSQLContainer POSTGRES = new PostgreSQLContainer("postgres:17.6");

    static {
        POSTGRES.start();
    }

    /** The synthetic identity header of the tenant-isolation stage. Not authentication. */
    static final String USER_HEADER = "X-Test-User";
    /** alice and bob belong to the tenant acme, carol to globex (README.md, "Test identity"). */
    static final String DEFAULT_USER = "alice";

    static final JsonMapper JSON = JsonMapper.shared();
    static final HttpClient HTTP = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(10)).build();

    static ConfigurableApplicationContext app;
    static String base;
    static JdbcTemplate jdbc;

    @BeforeAll
    static void startApplication() {
        app = start();
        base = baseUrl(app);
        jdbc = new JdbcTemplate(app.getBean(DataSource.class));
    }

    @AfterAll
    static void stopApplication() {
        if (app != null) {
            app.close();
        }
    }

    @BeforeEach
    void emptyTable() {
        try {
            jdbc.update("delete from equipment");
        } catch (org.springframework.jdbc.BadSqlGrammarException e) {
            throw new AssertionError("There is no equipment table yet: write the first Flyway migration (stage schema).", e);
        }
    }

    /** A new application instance on the shared database. */
    static ConfigurableApplicationContext start() {
        return new SpringApplicationBuilder(EquipmentApplication.class).run(
                "--server.port=0",
                "--spring.datasource.url=" + POSTGRES.getJdbcUrl(),
                "--spring.datasource.username=" + POSTGRES.getUsername(),
                "--spring.datasource.password=" + POSTGRES.getPassword());
    }

    static String baseUrl(ConfigurableApplicationContext context) {
        return "http://localhost:" + context.getEnvironment().getProperty("local.server.port") + "/api/equipment";
    }

    record Response(int status, String contentType, String location, String etag, JsonNode body) {}

    /** A request as the default user, alice. */
    static Response send(String method, String url, Object body) {
        return send(method, url, body, java.util.Map.of(USER_HEADER, DEFAULT_USER));
    }

    /** A request as the named test user. */
    static Response sendAs(String user, String method, String url, Object body) {
        return send(method, url, body, java.util.Map.of(USER_HEADER, user));
    }

    /** A request with exactly these headers (and none of the default ones). */
    static Response send(String method, String url, Object body, java.util.Map<String, String> headers) {
        try {
            HttpRequest.Builder request = HttpRequest.newBuilder(URI.create(url)).timeout(Duration.ofSeconds(30));
            headers.forEach(request::header);
            if (body == null) {
                request.method(method, HttpRequest.BodyPublishers.noBody());
            } else {
                String text = body instanceof String s ? s : JSON.writeValueAsString(body);
                request.header("Content-Type", "application/json").method(method, HttpRequest.BodyPublishers.ofString(text));
            }
            HttpResponse<String> r = HTTP.send(request.build(), HttpResponse.BodyHandlers.ofString());
            JsonNode json = r.body().isBlank() ? null : JSON.readTree(r.body());
            return new Response(
                    r.statusCode(),
                    r.headers().firstValue("Content-Type").orElse(""),
                    r.headers().firstValue("Location").orElse(null),
                    r.headers().firstValue("ETag").orElse(null),
                    json);
        } catch (java.io.IOException e) {
            throw new java.io.UncheckedIOException(e);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new IllegalStateException(e);
        }
    }

    static Response post(Object body) {
        return send("POST", base, body);
    }

    static Response get(String path) {
        return send("GET", base + path, null);
    }

    /** The URL of the user accounts, next to the equipment. */
    static String usersUrl() {
        return base.replace("/api/equipment", "/api/users");
    }

    static java.util.Map<String, Object> item(String assetTag, String name, String category, Object quantity) {
        java.util.Map<String, Object> m = new java.util.LinkedHashMap<>();
        m.put("assetTag", assetTag);
        m.put("name", name);
        m.put("category", category);
        m.put("quantity", quantity);
        return m;
    }

    static JsonNode created(String assetTag) {
        Response r = post(item(assetTag, "Item " + assetTag, "laptop", 1));
        assertEquals(201, r.status(), () -> "could not create " + assetTag + ": " + r.body());
        return r.body();
    }

    static int rows() {
        return jdbc.queryForObject("select count(*) from equipment", Integer.class);
    }

    /** Checks the RFC 9457 shape and returns the problem type's last segment. */
    static String problemType(Response r) {
        assertEquals("application/problem+json", r.contentType().split(";")[0].strip(), "an error is a problem document");
        assertEquals(r.status(), r.body().path("status").asInt(), "the problem repeats the status");
        String type = r.body().path("type").asString("");
        return type.substring(type.lastIndexOf('/') + 1);
    }

    static boolean namesField(Response r, String field) {
        for (JsonNode e : r.body().path("errors")) {
            if (e.path("field").asString("").equals(field)) {
                return true;
            }
        }
        return false;
    }
}
