package academy.equipment;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.ArrayList;
import java.util.List;
import org.junit.jupiter.api.Test;

/** Acceptance criterion ac-batch: a batch is created completely or not at all. */
class TransactionTest extends ApiTestSupport {

    private static Response batch(Object body) {
        return send("POST", base + "/batch", body);
    }

    @Test
    void createsAWholeBatch() {
        Response r = batch(List.of(item("LAP-0001", "A", "laptop", 1), item("LAP-0002", "B", "laptop", 2), item("MON-0001", "C", "monitor", 3)));
        assertEquals(201, r.status(), () -> r.body().toString());
        assertEquals(3, r.body().path("items").size());
        assertEquals(3, rows());
    }

    /**
     * The third item repeats the first one's tag, so the database rejects it after the first two
     * were inserted in the same transaction. The rollback must remove those two as well.
     */
    @Test
    void rollsBackTheWholeBatchWhenTheDatabaseRejectsOneItem() {
        Response r = batch(List.of(item("LAP-0003", "A", "laptop", 1), item("LAP-0004", "B", "laptop", 1), item("LAP-0003", "C", "laptop", 1)));
        assertEquals(409, r.status());
        assertEquals("duplicate-asset-tag", problemType(r));
        assertEquals(0, rows(), "no item of a failed batch is stored");
    }

    @Test
    void rollsBackWhenAnItemCollidesWithStoredData() {
        created("LAP-0005");
        Response r = batch(List.of(item("LAP-0006", "A", "laptop", 1), item("LAP-0005", "B", "laptop", 1)));
        assertEquals(409, r.status());
        assertEquals(1, rows());
    }

    @Test
    void rejectsInvalidItemsBeforeStoringAny() {
        Response r = batch(List.of(item("LAP-0007", "A", "laptop", 1), item("LAP-0008", "", "laptop", 1), item("LAP-0009", "C", "laptop", -1)));
        assertEquals(400, r.status());
        assertEquals("invalid-request", problemType(r));
        assertTrue(namesField(r, "items[1].name") && namesField(r, "items[2].quantity"), "every invalid field is named: " + r.body());
        assertEquals(0, rows());
    }

    @Test
    void rejectsAnUnknownCategoryInABatch() {
        Response r = batch(List.of(item("LAP-0010", "A", "laptop", 1), item("LAP-0011", "B", "spaceship", 1)));
        assertEquals(400, r.status());
        assertTrue(namesField(r, "items[1].category"), r.body().toString());
        assertEquals(0, rows());
    }

    @Test
    void rejectsAnEmptyOrOversizedBatch() {
        assertEquals(400, batch(List.of()).status());
        List<Object> tooMany = new ArrayList<>();
        for (int i = 0; i < 101; i++) {
            tooMany.add(item(String.format("BIG-%04d", i), "Item", "tool", 1));
        }
        Response r = batch(tooMany);
        assertEquals(400, r.status());
        assertEquals("invalid-request", problemType(r));
        assertEquals(0, rows());
    }
}
