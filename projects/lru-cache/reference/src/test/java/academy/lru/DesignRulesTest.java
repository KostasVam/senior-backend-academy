package academy.lru;

import static org.junit.jupiter.api.Assertions.assertFalse;

import java.lang.reflect.Field;
import java.util.LinkedHashMap;
import org.junit.jupiter.api.Test;

/**
 * The project's design rule (criterion ac-structure): the recency order is your own data
 * structure, not {@link LinkedHashMap} in access order, which would hide the mechanism this
 * project is about. Using a {@code HashMap} for the index is expected.
 */
class DesignRulesTest {

    @Test
    void doesNotUseLinkedHashMap() {
        for (Class<?> c = LruCache.class; c != null && c != Object.class; c = c.getSuperclass()) {
            assertFalse(LinkedHashMap.class.isAssignableFrom(c), c + " extends LinkedHashMap");
            for (Field field : c.getDeclaredFields()) {
                assertFalse(
                        LinkedHashMap.class.isAssignableFrom(field.getType()),
                        "field " + field.getName() + " is declared as a LinkedHashMap");
            }
        }
        // A field declared as Map but holding a LinkedHashMap is caught at run time.
        LruCache<String, String> cache = new LruCache<>(2);
        for (Field field : LruCache.class.getDeclaredFields()) {
            if (java.util.Map.class.isAssignableFrom(field.getType())) {
                field.setAccessible(true);
                try {
                    assertFalse(field.get(cache) instanceof LinkedHashMap, "field " + field.getName() + " holds a LinkedHashMap");
                } catch (IllegalAccessException e) {
                    throw new AssertionError(e);
                }
            }
        }
    }
}
