package academy.equipment;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.JsonNode;

/** Acceptance criteria ac-create, ac-validation, ac-duplicate and ac-missing. */
class CreateAndReadTest extends ApiTestSupport {

    // ac-create ------------------------------------------------------------------------------

    @Test
    void createsEquipmentAndReadsItBack() {
        Response r = post(item("LAP-0001", "  ThinkPad T14  ", "laptop", 3));
        assertEquals(201, r.status());
        JsonNode body = r.body();
        String id = body.path("id").asString();
        UUID.fromString(id);
        assertEquals("/api/equipment/" + id, r.location().replaceFirst("^https?://[^/]+", ""), "Location names the new item");
        assertEquals("LAP-0001", body.path("assetTag").asString());
        assertEquals("ThinkPad T14", body.path("name").asString(), "the name is stored without surrounding spaces");
        assertEquals("laptop", body.path("category").asString());
        assertEquals("ACTIVE", body.path("status").asString());
        assertEquals(3, body.path("quantity").asInt());
        assertEquals(0, body.path("version").asLong());
        assertFalse(body.path("createdAt").isMissingNode());
        assertEquals("\"0\"", r.etag(), "the ETag is the version");

        Response read = get("/" + id);
        assertEquals(200, read.status());
        assertEquals(body, read.body(), "GET returns what POST returned");
        assertEquals("\"0\"", read.etag(), "GET carries the version as an ETag");
        assertEquals(1, rows());
    }

    // ac-validation --------------------------------------------------------------------------

    @Test
    void rejectsInvalidFieldsAndStoresNothing() {
        Response r = post(item("lap 1", " ", "laptop", -1));
        assertEquals(400, r.status());
        assertEquals("invalid-request", problemType(r));
        assertTrue(namesField(r, "assetTag"), "names the asset tag: " + r.body());
        assertTrue(namesField(r, "name"), "names the blank name: " + r.body());
        assertTrue(namesField(r, "quantity"), "names the negative quantity: " + r.body());
        assertEquals(0, rows());
    }

    @Test
    void rejectsMissingFields() {
        Response r = post(Map.of("assetTag", "LAP-0002"));
        assertEquals(400, r.status());
        assertTrue(namesField(r, "name") && namesField(r, "category") && namesField(r, "quantity"), r.body().toString());
        assertEquals(0, rows());
    }

    @Test
    void rejectsUnknownCategory() {
        Response r = post(item("LAP-0003", "Laptop", "spaceship", 1));
        assertEquals(400, r.status());
        assertEquals("invalid-request", problemType(r));
        assertTrue(namesField(r, "category"), r.body().toString());
        assertEquals(0, rows());
    }

    @Test
    void rejectsMalformedJson() {
        Response r = post("{\"assetTag\": \"LAP-0004\", ");
        assertEquals(400, r.status());
        assertEquals("invalid-request", problemType(r));
        assertEquals(0, rows());
    }

    // ac-duplicate ---------------------------------------------------------------------------

    @Test
    void rejectsDuplicateAssetTag() {
        created("LAP-0005");
        Response r = post(item("LAP-0005", "Another", "monitor", 1));
        assertEquals(409, r.status());
        assertEquals("duplicate-asset-tag", problemType(r));
        assertEquals(1, rows());
    }

    @Test
    void errorsDoNotLeakInternals() {
        created("LAP-0006");
        List<Response> errors = List.of(
                post(item("LAP-0006", "Another", "monitor", 1)),
                post("{\"assetTag\": "),
                post(Map.of("assetTag", "LAP-0007", "name", "X", "category", "laptop", "quantity", "many")),
                get("/not-a-uuid"),
                get("?size=abc"));
        for (Response r : errors) {
            String text = r.body().toString().toLowerCase();
            assertFalse(text.contains("sql") || text.contains("constraint") || text.contains("exception") || text.contains("java."),
                    "no SQL, exception or class names: " + text);
        }
    }

    // ac-missing -----------------------------------------------------------------------------

    @Test
    void missingEquipmentIsNotFound() {
        String path = "/" + UUID.randomUUID();
        Response read = get(path);
        assertEquals(404, read.status());
        assertEquals("not-found", problemType(read));
        Response update = send("PUT", base + path, Map.of("name", "X", "category", "laptop", "quantity", 1, "version", 0));
        assertEquals(404, update.status());
        assertEquals(404, send("DELETE", base + path, null).status());
    }

    @Test
    void malformedIdIsBadRequest() {
        Response r = get("/not-a-uuid");
        assertEquals(400, r.status());
        assertEquals("invalid-request", problemType(r));
    }
}
