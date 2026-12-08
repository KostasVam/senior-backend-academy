package academy.equipment;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.ArrayList;
import java.util.List;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.JsonNode;

/** Acceptance criterion ac-pagination. */
class PaginationTest extends ApiTestSupport {

    private static List<String> tags(Response r) {
        List<String> tags = new ArrayList<>();
        for (JsonNode n : r.body().path("items")) {
            tags.add(n.path("assetTag").asString());
        }
        return tags;
    }

    @Test
    void pagesCoverEveryItemOnceInAssetTagOrder() {
        List<String> expected = new ArrayList<>();
        for (int i = 25; i >= 1; i--) { // created out of order on purpose
            created(String.format("TAG-%04d", i));
        }
        for (int i = 1; i <= 25; i++) {
            expected.add(String.format("TAG-%04d", i));
        }
        List<String> seen = new ArrayList<>();
        int[] sizes = {10, 10, 5};
        for (int page = 0; page < 3; page++) {
            Response r = get("?page=" + page + "&size=10");
            assertEquals(200, r.status());
            assertEquals(sizes[page], r.body().path("items").size(), "items on page " + page);
            assertEquals(page, r.body().path("page").asInt());
            assertEquals(10, r.body().path("size").asInt());
            assertEquals(25, r.body().path("totalItems").asLong());
            assertEquals(3, r.body().path("totalPages").asInt());
            seen.addAll(tags(r));
        }
        assertEquals(expected, seen, "every item once, ordered by asset tag");
    }

    @Test
    void pageBeyondTheEndIsEmpty() {
        created("TAG-0001");
        Response r = get("?page=5&size=10");
        assertEquals(200, r.status());
        assertEquals(0, r.body().path("items").size());
        assertEquals(1, r.body().path("totalItems").asLong());
    }

    @Test
    void defaultsAndLimitsThePageSize() {
        assertEquals(20, get("").body().path("size").asInt(), "default size");
        assertEquals(200, get("?size=1").status());
        assertEquals(200, get("?size=100").status());
        for (String query : List.of("?size=0", "?size=101", "?size=-1", "?page=-1", "?size=abc", "?status=LOST")) {
            Response r = get(query);
            assertEquals(400, r.status(), query);
            assertEquals("invalid-request", problemType(r), query);
        }
    }

    @Test
    void filtersByCategoryAndStatus() {
        created("LAP-0001");
        post(item("MON-0001", "Screen", "monitor", 2));
        String retired = created("LAP-0002").path("id").asString();
        send("DELETE", base + "/" + retired, null);

        assertEquals(List.of("LAP-0001", "LAP-0002"), tags(get("?category=laptop")));
        assertEquals(List.of("LAP-0001", "MON-0001"), tags(get("?status=ACTIVE")));
        assertEquals(List.of("LAP-0002"), tags(get("?category=laptop&status=RETIRED")));
        assertTrue(tags(get("?category=tool")).isEmpty());
    }
}
