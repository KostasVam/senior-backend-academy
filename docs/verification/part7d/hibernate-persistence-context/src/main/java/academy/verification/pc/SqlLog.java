package academy.verification.pc;

import java.util.Map;
import java.util.TreeMap;
import org.hibernate.resource.jdbc.spi.StatementInspector;

/**
 * Sees every SQL statement Hibernate prepares, prints it at the moment it is prepared, and
 * counts statements by their first word.
 */
public class SqlLog implements StatementInspector {
    static boolean quiet = false;
    static final Map<String, Integer> counts = new TreeMap<>();

    @Override
    public String inspect(String sql) {
        String verb = sql.strip().split("\\s+")[0].toUpperCase();
        counts.merge(verb, 1, Integer::sum);
        if (!quiet) {
            System.out.println("      SQL> " + sql);
        }
        return sql;
    }

    static void reset() {
        counts.clear();
    }

    static String summary() {
        return counts.isEmpty() ? "no SQL" : counts.toString();
    }
}
