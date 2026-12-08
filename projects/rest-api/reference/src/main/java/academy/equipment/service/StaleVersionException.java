package academy.equipment.service;

import java.util.UUID;

public class StaleVersionException extends RuntimeException {

    public StaleVersionException(UUID id, long given, Long current) {
        super("Equipment " + id + " is at version " + current + ", not " + given + ". Fetch it again and reapply the change.");
    }
}
