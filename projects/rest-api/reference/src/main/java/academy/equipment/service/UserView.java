package academy.equipment.service;

import java.util.UUID;

/** A user account as the API shows it: no password, no hash. */
public record UserView(UUID id, String username) {}
