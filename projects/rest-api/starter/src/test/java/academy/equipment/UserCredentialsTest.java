package academy.equipment;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.Map;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.security.crypto.factory.PasswordEncoderFactories;
import org.springframework.security.crypto.password.PasswordEncoder;

/**
 * Acceptance criterion ac-passwords (stage tenant-isolation). The stored value is read with
 * JDBC and checked with Spring Security's standard {@code DelegatingPasswordEncoder}, so any
 * implementation that stores a hash in its {@code {id}hash} format with Argon2id or scrypt at
 * least at the OWASP minimum cost passes, whatever its internal design. bcrypt is accepted for
 * verifying old hashes but not as the default for new ones: it refuses passwords longer than
 * 72 bytes, which the contract allows.
 */
class UserCredentialsTest extends ApiTestSupport {

    /** Verifies every format Spring Security knows, including the weak ones, so the test can reject them by id. */
    private static final PasswordEncoder STANDARD = PasswordEncoderFactories.createDelegatingPasswordEncoder();

    /** Memory-hard, deliberately slow functions with a random salt per password and no 72-byte limit. */
    private static final Set<String> SLOW_SALTED = Set.of("argon2", "argon2@SpringSecurity_v5_8", "scrypt", "scrypt@SpringSecurity_v5_8");

    /** OWASP Password Storage Cheat Sheet: the equivalent Argon2id settings, as {memory KiB, iterations}. */
    private static final int[][] ARGON2ID_MINIMUMS = {{47_104, 1}, {19_456, 2}, {12_288, 3}, {9_216, 4}, {7_168, 5}};

    /** OWASP: the equivalent scrypt settings with r = 8, as {log2(N), p}. */
    private static final int[][] SCRYPT_MINIMUMS = {{17, 1}, {16, 2}, {15, 3}, {14, 5}, {13, 10}};

    private static final Pattern ARGON2 = Pattern.compile("^\\$(argon2(?:id|i|d))\\$v=\\d+\\$m=(\\d+),t=(\\d+),p=(\\d+)\\$.*");

    private static final String PASSWORD = "correct horse battery staple";

    @BeforeEach
    void emptyUsers() {
        try {
            jdbc.update("delete from app_user");
        } catch (org.springframework.jdbc.BadSqlGrammarException e) {
            throw new AssertionError("There is no app_user table yet: write the V2 migration (stage tenant-isolation).", e);
        }
    }

    private static Response createUser(String user, String username, String password) {
        return sendAs(user, "POST", usersUrl(), Map.of("username", username, "password", password));
    }

    private static String storedHash(String username) {
        return jdbc.queryForObject("select password_hash from app_user where username = ?", String.class, username);
    }

    private static String encoderId(String stored) {
        assertTrue(stored.startsWith("{") && stored.indexOf('}') > 1,
                () -> "the stored value has no {id} prefix naming its encoder: " + stored);
        return stored.substring(1, stored.indexOf('}'));
    }

    @Test
    void storesAHashThatVerifiesInsteadOfThePassword() {
        Response r = createUser("alice", "dora", PASSWORD);
        assertEquals(201, r.status(), () -> "create a user: " + r.body());
        assertEquals("dora", r.body().path("username").asString());
        assertFalse(r.body().toString().contains(PASSWORD), "the response does not contain the password");
        assertFalse(r.body().has("password") || r.body().has("passwordHash"), "the response contains neither the password nor its hash");
        assertEquals(1, jdbc.queryForObject(
                "select count(*) from app_user u join tenant t on t.id = u.tenant_id where u.username = 'dora' and t.code = 'acme'", Integer.class),
                "the account belongs to the caller's tenant");

        String stored = storedHash("dora");
        assertNotEquals(PASSWORD, stored);
        assertFalse(stored.contains(PASSWORD), "the stored value does not contain the password");
        encoderId(stored);
        assertTrue(STANDARD.matches(PASSWORD, stored), "the stored hash verifies the password");
        assertFalse(STANDARD.matches("correct horse battery stapler", stored), "and rejects another one");

        Response again = createUser("bob", "dora", "another long passphrase");
        assertEquals(409, again.status(), "the username is taken in this tenant");
        assertEquals("duplicate-username", problemType(again));
        assertEquals(201, createUser("carol", "dora", "another long passphrase").status(),
                "another tenant may use the same username: uniqueness is per tenant");
    }

    @Test
    void hashesAreSaltedAndUseASlowFunction() {
        assertEquals(201, createUser("alice", "erin", PASSWORD).status());
        assertEquals(201, createUser("alice", "frank", PASSWORD).status());
        String erin = storedHash("erin");
        String frank = storedHash("frank");
        assertNotEquals(erin, frank, "the same password gives different hashes: each has its own salt");
        String id = encoderId(erin);
        assertTrue(SLOW_SALTED.contains(id), () -> "{" + id + "} is not a slow, salted password hash without a length limit; use Argon2id or scrypt");
    }

    @Test
    void theWorkFactorMeetsTheOwaspMinimum() {
        assertEquals(201, createUser("alice", "heidi", PASSWORD).status());
        String stored = storedHash("heidi");
        String id = encoderId(stored);
        String encoded = stored.substring(stored.indexOf('}') + 1);
        if (id.startsWith("argon2")) {
            Matcher m = ARGON2.matcher(encoded);
            assertTrue(m.matches(), () -> "not an Argon2 hash with parameters: " + encoded);
            assertEquals("argon2id", m.group(1), "use the Argon2id variant");
            int memory = Integer.parseInt(m.group(2));
            int iterations = Integer.parseInt(m.group(3));
            boolean enough = false;
            for (int[] min : ARGON2ID_MINIMUMS) {
                enough |= memory >= min[0] && iterations >= min[1];
            }
            assertTrue(enough, "Argon2id with m=" + memory + " KiB and t=" + iterations
                    + " is below the OWASP minimum (for example m=19456, t=2)");
        } else if (id.startsWith("scrypt")) {
            // Spring's format: $<hex of log2(N) << 16 | r << 8 | p>$salt$key
            long params = Long.parseLong(encoded.split("\\$")[1], 16);
            long log2N = params >> 16;
            long r = (params >> 8) & 0xff;
            long p = params & 0xff;
            boolean enough = false;
            for (int[] min : SCRYPT_MINIMUMS) {
                enough |= r >= 8 && log2N >= min[0] && p >= min[1];
            }
            assertTrue(enough, "scrypt with N=2^" + log2N + ", r=" + r + ", p=" + p
                    + " is below the OWASP minimum (for example N=2^17, r=8, p=1)");
        } else {
            throw new AssertionError("{" + id + "} is not Argon2id or scrypt");
        }
    }

    @Test
    void acceptsALongPassphrase() {
        // 100 characters, 200 bytes in UTF-8: more than the 72 bytes bcrypt can take.
        String passphrase = "\u00e9".repeat(100);
        Response r = createUser("alice", "ivan", passphrase);
        assertEquals(201, r.status(), () -> "a 100-character passphrase is valid: " + r.body());
        assertTrue(STANDARD.matches(passphrase, storedHash("ivan")), "and it verifies");
        assertFalse(STANDARD.matches("\u00e9".repeat(99), storedHash("ivan")), "every character counts, not only the first 72 bytes");
    }

    @Test
    void refusesAShortPasswordWithoutEchoingIt() {
        String weak = "hunter2-abc";
        Response r = createUser("alice", "grace", weak);
        assertEquals(400, r.status(), "a password of 11 characters");
        assertEquals("invalid-request", problemType(r));
        assertTrue(namesField(r, "password"));
        assertFalse(r.body().toString().contains(weak), "the error does not repeat the password");
        assertEquals(0, jdbc.queryForObject("select count(*) from app_user", Integer.class));
    }
}
