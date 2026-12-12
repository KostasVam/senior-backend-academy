package academy.equipment.web;

import academy.equipment.service.Caller;
import academy.equipment.service.UserService;
import academy.equipment.service.UserView;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** User accounts of the caller's tenant. Only creation: no login, no listing, no password reset. */
@RestController
@RequestMapping("/api/users")
public class UserController {

    /**
     * Length is the rule that matters (OWASP and NIST SP 800-63B): at least 12 characters here,
     * and a generous maximum so that passphrases fit while one request cannot make the server
     * hash megabytes. Validation messages never repeat the value, so the password is not echoed.
     */
    public record CreateUserRequest(
            @NotNull @Pattern(regexp = "[a-z][a-z0-9._-]{2,39}", message = "must be 3 to 40 lowercase letters, digits, '.', '_' or '-'") String username,
            @NotNull @Size(min = 12, max = 128) String password) {}

    private final UserService users;

    public UserController(UserService users) {
        this.users = users;
    }

    @PostMapping
    public ResponseEntity<UserView> create(Caller caller, @Valid @RequestBody CreateUserRequest request) {
        return ResponseEntity.status(201).body(users.create(caller, request.username(), request.password()));
    }
}
