package academy.equipment;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.dao.DataIntegrityViolationException;
import tools.jackson.databind.JsonNode;

/**
 * Acceptance criteria ac-test-identity, ac-tenant-scope, ac-tenant-from-identity and
 * ac-tenant-unique (stage tenant-isolation). alice and bob belong to the tenant acme, carol to
 * globex. Each test acts as one tenant and tries to reach the other's data; the expected answer
 * is the one for an id that does not exist, and nothing may change.
 */
class TenantIsolationTest extends ApiTestSupport {

    private static long tenant(String code) {
        try {
            return jdbc.queryForObject("select id from tenant where code = ?", Long.class, code);
        } catch (org.springframework.jdbc.BadSqlGrammarException e) {
            throw new AssertionError("There is no tenant table yet: write the V2 migration (stage tenant-isolation).", e);
        }
    }

    private static long tenantOf(String id) {
        return jdbc.queryForObject("select tenant_id from equipment where id = ?", Long.class, UUID.fromString(id));
    }

    private static JsonNode createdAs(String user, String assetTag) {
        Response r = sendAs(user, "POST", base, item(assetTag, "Item " + assetTag, "laptop", 1));
        assertEquals(201, r.status(), () -> user + " could not create " + assetTag + ": " + r.body());
        return r.body();
    }

    // ac-test-identity -----------------------------------------------------------------------

    @Test
    void refusesARequestWithoutAKnownTestUser() {
        Response none = send("POST", base, item("LAP-0100", "No user", "laptop", 1), Map.of());
        assertEquals(401, none.status(), "no X-Test-User header");
        assertEquals("unauthenticated", problemType(none));
        Response unknown = send("GET", base, null, Map.of(USER_HEADER, "mallory"));
        assertEquals(401, unknown.status(), "a user the stub does not know");
        assertEquals("unauthenticated", problemType(unknown));
        assertEquals(0, rows(), "nothing was stored");
    }

    // ac-tenant-scope ------------------------------------------------------------------------

    @Test
    void crossTenantReadIsNotFound() {
        String url = base + "/" + createdAs("alice", "LAP-0110").path("id").asString();
        assertEquals(200, sendAs("bob", "GET", url, null).status(), "bob is in alice's tenant");
        Response other = sendAs("carol", "GET", url, null);
        assertEquals(404, other.status(), "carol's tenant has no such item");
        assertEquals("not-found", problemType(other));
    }

    @Test
    void crossTenantUpdateIsNotFoundAndChangesNothing() {
        JsonNode item = createdAs("alice", "LAP-0120");
        String url = base + "/" + item.path("id").asString();
        Response r = sendAs("carol", "PUT", url, Map.of("name", "Taken over", "category", "tool", "quantity", 9, "version", 0));
        assertEquals(404, r.status(), "an update from another tenant");
        assertEquals("not-found", problemType(r));
        assertEquals(item, sendAs("alice", "GET", url, null).body(), "the item is unchanged");
    }

    @Test
    void crossTenantRetireIsNotFoundAndChangesNothing() {
        JsonNode item = createdAs("alice", "LAP-0130");
        String url = base + "/" + item.path("id").asString();
        Response r = sendAs("carol", "DELETE", url, null);
        assertEquals(404, r.status(), "a DELETE from another tenant");
        assertEquals("not-found", problemType(r));
        assertEquals(item, sendAs("alice", "GET", url, null).body(), "the item is still active, at version 0");
    }

    @Test
    void listsOnlyTheCallersTenant() {
        createdAs("alice", "LAP-0141");
        createdAs("bob", "LAP-0142");
        createdAs("alice", "LAP-0143");
        createdAs("carol", "LAP-0144");
        createdAs("carol", "LAP-0145");
        JsonNode acme = sendAs("alice", "GET", base + "?size=100", null).body();
        assertEquals(3, acme.path("totalItems").asInt(), "acme's items only");
        for (JsonNode e : acme.path("items")) {
            assertEquals(true, List.of("LAP-0141", "LAP-0142", "LAP-0143").contains(e.path("assetTag").asString()), e.toString());
        }
        JsonNode globex = sendAs("carol", "GET", base + "?category=laptop&status=ACTIVE", null).body();
        assertEquals(2, globex.path("totalItems").asInt(), "globex's items only, also with filters");
    }

    // ac-tenant-from-identity ----------------------------------------------------------------

    @Test
    void ignoresATenantSuppliedByTheClient() {
        long acme = tenant("acme");
        long globex = tenant("globex");
        Map<String, Object> body = item("LAP-0150", "Claimed", "laptop", 1);
        body.put("tenantId", acme);
        body.put("tenant", "acme");
        Map<String, String> claimingAcme = Map.of(USER_HEADER, "carol", "X-Tenant-Id", Long.toString(acme), "X-Tenant", "acme");

        Response created = send("POST", base, body, claimingAcme);
        assertEquals(201, created.status(), () -> "carol creates an item: " + created.body());
        assertEquals(globex, tenantOf(created.body().path("id").asString()), "the item belongs to carol's tenant, whatever she claims");
        assertEquals(404, sendAs("alice", "GET", base + "/" + created.body().path("id").asString(), null).status());

        JsonNode alice = createdAs("alice", "LAP-0151");
        String alices = base + "/" + alice.path("id").asString();
        assertEquals(404, send("GET", alices, null, claimingAcme).status(), "a claimed tenant does not open another tenant's item");
        assertEquals(404, send("GET", alices + "?tenantId=" + acme, null, claimingAcme).status(), "nor does a query parameter");
        Map<String, Object> change = new java.util.HashMap<>(Map.of("name", "Taken over", "category", "tool", "quantity", 9, "version", 0));
        change.put("tenantId", acme);
        assertEquals(404, send("PUT", alices + "?tenantId=" + acme, change, claimingAcme).status(), "nor an update");
        assertEquals(404, send("DELETE", alices + "?tenantId=" + acme, null, claimingAcme).status(), "nor a DELETE");
        assertEquals(alice, sendAs("alice", "GET", alices, null).body(), "alice's item is unchanged");

        JsonNode list = send("GET", base + "?size=100&tenantId=" + acme, null, claimingAcme).body();
        assertEquals(1, list.path("totalItems").asInt(), "carol's list holds only her own item");
        assertEquals("LAP-0150", list.path("items").path(0).path("assetTag").asString());

        Map<String, Object> batchItem = item("LAP-0152", "Claimed in a batch", "laptop", 1);
        batchItem.put("tenantId", acme);
        Response batch = send("POST", base + "/batch?tenantId=" + acme, List.of(batchItem), claimingAcme);
        assertEquals(201, batch.status(), () -> "carol's batch: " + batch.body());
        assertEquals(globex, tenantOf(batch.body().path("items").path(0).path("id").asString()), "a batch item lands in carol's tenant");
    }

    @Test
    void createsABatchInTheCallersTenant() {
        Response r = sendAs("carol", "POST", base + "/batch", List.of(item("MON-0160", "A", "monitor", 1), item("MON-0161", "B", "monitor", 2)));
        assertEquals(201, r.status(), () -> "carol's batch: " + r.body());
        long globex = tenant("globex");
        for (JsonNode e : r.body().path("items")) {
            assertEquals(globex, tenantOf(e.path("id").asString()));
        }
        assertEquals(0, sendAs("alice", "GET", base, null).body().path("totalItems").asInt(), "acme sees none of them");
    }

    // ac-tenant-unique -----------------------------------------------------------------------

    @Test
    void theAssetTagIsUniquePerTenant() {
        createdAs("alice", "LAP-0170");
        Response other = sendAs("carol", "POST", base, item("LAP-0170", "Same tag, other tenant", "laptop", 1));
        assertEquals(201, other.status(), "another tenant may use the same tag");
        Response again = sendAs("bob", "POST", base, item("LAP-0170", "Same tag, same tenant", "laptop", 1));
        assertEquals(409, again.status(), "within a tenant the tag stays unique");
        assertEquals("duplicate-asset-tag", problemType(again));
    }

    @Test
    void theDatabaseScopesTheAssetTagToTheTenant() {
        long acme = tenant("acme");
        long globex = tenant("globex");
        insert(acme, "DIR-0180");
        insert(globex, "DIR-0180");
        assertEquals(2, rows(), "the same tag in two tenants");
        assertEquals("23505", sqlState(assertThrows(DataIntegrityViolationException.class, () -> insert(acme, "DIR-0180"))),
                "a duplicate within a tenant is refused by a unique constraint");
        assertEquals("23502", sqlState(assertThrows(DataIntegrityViolationException.class, () -> insert(null, "DIR-0181"))),
                "a row without a tenant is refused");
    }

    private static void insert(Long tenant, String tag) {
        Timestamp now = Timestamp.from(Instant.now());
        jdbc.update(
                "insert into equipment (id, tenant_id, asset_tag, name, category_id, status, quantity, version, created_at, updated_at)"
                        + " values (?, ?, ?, 'Direct', (select id from category where code = 'laptop'), 'ACTIVE', 1, 0, ?, ?)",
                UUID.randomUUID(), tenant, tag, now, now);
    }

    private static String sqlState(DataIntegrityViolationException e) {
        for (Throwable t = e; t != null; t = t.getCause()) {
            if (t instanceof SQLException s && s.getSQLState() != null) {
                return s.getSQLState();
            }
        }
        return "none";
    }
}
