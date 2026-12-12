package academy.equipment.service;

import academy.equipment.persistence.UserAccount;
import academy.equipment.persistence.UserAccountRepository;
import java.time.Clock;
import java.time.Duration;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * User accounts of a tenant. The password is hashed here and then forgotten: it is not stored,
 * logged or returned. There is no login: checking a password belongs to an authentication
 * service, which this project leaves out.
 */
@Service
public class UserService {

    private final UserAccountRepository users;
    private final PasswordEncoder passwords;
    private final Clock clock = Clock.tick(Clock.systemUTC(), Duration.ofNanos(1_000));

    public UserService(UserAccountRepository users, PasswordEncoder passwords) {
        this.users = users;
        this.passwords = passwords;
    }

    /**
     * Creates an account in the caller's tenant. A username already used in the tenant violates
     * the unique constraint (tenant_id, username), which the web layer answers with 409.
     */
    @Transactional
    public UserView create(Caller caller, String username, String password) {
        UserAccount account = new UserAccount(caller.tenantId(), username, passwords.encode(password), clock.instant());
        UserAccount saved = users.saveAndFlush(account);
        return new UserView(saved.getId(), saved.getUsername());
    }
}
