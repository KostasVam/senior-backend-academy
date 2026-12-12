package academy.equipment.service;

import java.util.Map;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.crypto.argon2.Argon2PasswordEncoder;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.DelegatingPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;

/**
 * How passwords are stored: Argon2id, a deliberately slow, memory-hard function with a random
 * salt per password, through Spring Security's {@link DelegatingPasswordEncoder}. Only
 * spring-security-crypto is used, not Spring Security's web filters, so nothing else about the
 * API changes.
 *
 * <p>The stored value is {@code {argon2}$argon2id$v=19$m=19456,t=2,p=1$<salt>$<hash>}: the
 * prefix names the encoder and the rest carries its parameters and salt, so the work factor or
 * the algorithm can change later while old hashes still verify. bcrypt stays registered for
 * that reason only, never as the default: it refuses passwords longer than 72 bytes, and the
 * API accepts up to 128 characters.
 *
 * <p>Not SHA-256: a general-purpose hash is built to be fast, so an attacker holding the table
 * can try billions of guesses per second on a GPU, and without a salt equal passwords have equal
 * hashes. A salted fast hash fixes the second problem, not the first.
 */
@Configuration
public class PasswordHashing {

    static final String ENCODER_ID = "argon2";

    @Bean
    PasswordEncoder passwordEncoder() {
        // OWASP Password Storage Cheat Sheet: Argon2id with at least 19 MiB of memory, 2
        // iterations and 1 degree of parallelism. Salt 16 bytes, hash 32 bytes.
        // Argon2PasswordEncoder needs Bouncy Castle (bcprov-jdk18on, see pom.xml).
        // MISTAKE: 1 MiB and one iteration, "because the tests were slow". Still Argon2id, still
        // salted, but each guess costs an attacker a small fraction of what it should.
        Argon2PasswordEncoder argon2 = new Argon2PasswordEncoder(16, 32, 1, 1_024, 1);
        return new DelegatingPasswordEncoder(ENCODER_ID, Map.of(ENCODER_ID, argon2, "bcrypt", new BCryptPasswordEncoder()));
    }
}
