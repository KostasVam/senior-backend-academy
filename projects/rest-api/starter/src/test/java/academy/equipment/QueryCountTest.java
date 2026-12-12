package academy.equipment;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import jakarta.persistence.EntityManagerFactory;
import org.hibernate.SessionFactory;
import org.hibernate.stat.Statistics;
import org.junit.jupiter.api.Test;

/**
 * Acceptance criterion ac-query-budget (stage persistence): a regression guard for the N+1
 * problem. It counts the JDBC statements Hibernate prepares while the application answers one
 * request, using Hibernate's {@link Statistics}, switched on at run time for this application
 * instance only. Nothing else uses the application while it counts.
 *
 * <p>A page may cost one query for the items, one count query (Spring Data skips the count when
 * the first page is not full) and one more, for example a batch fetch of the categories or a
 * lookup of the caller. Loading each item's category lazily, one query per distinct category,
 * exceeds the budget: the pages below hold all three categories.
 */
class QueryCountTest extends ApiTestSupport {

    /** Statements a page of the list may cost, whatever the page holds. */
    static final long PAGE_BUDGET = 3;

    private static Statistics statistics() {
        Statistics s = app.getBean(EntityManagerFactory.class).unwrap(SessionFactory.class).getStatistics();
        s.setStatisticsEnabled(true);
        return s;
    }

    @Test
    void aPageCostsAFixedNumberOfQueriesWhateverItHolds() {
        String[] categories = {"laptop", "monitor", "tool"};
        for (int i = 0; i < 30; i++) {
            String tag = String.format("QRY-%04d", i);
            Response r = post(item(tag, "Item " + tag, categories[i % 3], 1));
            assertEquals(201, r.status(), () -> "could not create " + tag + ": " + r.body());
        }
        Statistics statistics = statistics();
        for (int size : new int[] {10, 50}) {
            statistics.clear();
            Response page = get("?size=" + size);
            long statements = statistics.getPrepareStatementCount();
            assertEquals(200, page.status());
            assertEquals(Math.min(size, 30), page.body().path("items").size());
            assertTrue(statements >= 1, "the statistics saw the page query; otherwise this test would prove nothing");
            assertTrue(statements <= PAGE_BUDGET,
                    "a page of " + size + " items across three categories took " + statements + " statements; the budget is "
                            + PAGE_BUDGET + " (the page, its count and one more). Load the categories with the page, or in one batch.");
        }
    }
}
