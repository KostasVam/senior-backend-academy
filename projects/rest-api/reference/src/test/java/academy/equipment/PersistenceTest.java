package academy.equipment;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.sql.SQLException;
import java.time.Instant;
import java.sql.Timestamp;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.context.ConfigurableApplicationContext;
import org.springframework.dao.DataIntegrityViolationException;
import tools.jackson.databind.JsonNode;

/**
 * Acceptance criteria ac-schema, ac-constraints and ac-restart. The constraint tests write to
 * the table directly, bypassing the application, as a script or another service could: the
 * database must refuse what the application would refuse. They use the schema contract in
 * README.md (table and column names). From the tenant-isolation stage on, every row needs a
 * tenant; the helper below then writes the rows for the tenant acme.
 */
class PersistenceTest extends ApiTestSupport {

    private static void insert(String tag, String status, int quantity, long categoryId) {
        Timestamp now = Timestamp.from(Instant.now());
        if (hasTenantColumn()) {
            jdbc.update(
                    "insert into equipment (id, tenant_id, asset_tag, name, category_id, status, quantity, version, created_at, updated_at)"
                            + " values (?, (select id from tenant where code = 'acme'), ?, 'Direct', ?, ?, ?, 0, ?, ?)",
                    UUID.randomUUID(), tag, categoryId, status, quantity, now, now);
            return;
        }
        jdbc.update(
                "insert into equipment (id, asset_tag, name, category_id, status, quantity, version, created_at, updated_at)"
                        + " values (?, ?, 'Direct', ?, ?, ?, 0, ?, ?)",
                UUID.randomUUID(), tag, categoryId, status, quantity, now, now);
    }

    /** True once the tenant-isolation stage has added equipment.tenant_id (migration V2). */
    private static boolean hasTenantColumn() {
        return jdbc.queryForObject(
                "select count(*) from information_schema.columns where table_name = 'equipment' and column_name = 'tenant_id'",
                Integer.class) > 0;
    }

    private static long laptop() {
        return jdbc.queryForObject("select id from category where code = 'laptop'", Long.class);
    }

    /** The SQLSTATE of the violation: 23505 unique, 23503 foreign key, 23514 check. */
    private static String sqlState(DataIntegrityViolationException e) {
        for (Throwable t = e; t != null; t = t.getCause()) {
            if (t instanceof SQLException s && s.getSQLState() != null) {
                return s.getSQLState();
            }
        }
        return "none";
    }

    // ac-schema ------------------------------------------------------------------------------

    @Test
    void schemaIsCreatedByVersionedMigrations() {
        Integer applied = jdbc.queryForObject("select count(*) from flyway_schema_history where success", Integer.class);
        assertTrue(applied != null && applied >= 1, "Flyway applied at least one migration");
        assertEquals(3, jdbc.queryForObject("select count(*) from category where code in ('laptop', 'monitor', 'tool')", Integer.class),
                "the migration inserts the three categories");
    }

    // ac-constraints -------------------------------------------------------------------------

    @Test
    void databaseAcceptsAValidRow() {
        insert("DIR-0001", "ACTIVE", 0, laptop());
        assertEquals(1, rows());
    }

    @Test
    void databaseRejectsADuplicateAssetTag() {
        insert("DIR-0002", "ACTIVE", 1, laptop());
        var e = assertThrows(DataIntegrityViolationException.class, () -> insert("DIR-0002", "ACTIVE", 1, laptop()));
        assertEquals("23505", sqlState(e));
    }

    @Test
    void databaseRejectsANegativeQuantity() {
        var e = assertThrows(DataIntegrityViolationException.class, () -> insert("DIR-0003", "ACTIVE", -1, laptop()));
        assertEquals("23514", sqlState(e));
    }

    @Test
    void databaseRejectsAnUnknownStatus() {
        var e = assertThrows(DataIntegrityViolationException.class, () -> insert("DIR-0004", "LOST", 1, laptop()));
        assertEquals("23514", sqlState(e));
    }

    @Test
    void databaseRejectsAnUnknownCategory() {
        var e = assertThrows(DataIntegrityViolationException.class, () -> insert("DIR-0005", "ACTIVE", 1, 999_999));
        assertEquals("23503", sqlState(e));
    }

    // ac-restart -----------------------------------------------------------------------------

    @Test
    void dataSurvivesARestartOfTheApplication() {
        JsonNode item = created("LAP-0001");
        String id = item.path("id").asString();
        app.close();
        ConfigurableApplicationContext second = start();
        try {
            Response r = send("GET", baseUrl(second) + "/" + id, null);
            assertEquals(200, r.status(), "the item is still there after a restart");
            assertEquals(item, r.body());
        } finally {
            second.close();
            startApplication(); // the remaining tests use a fresh application on the same database
        }
    }
}
