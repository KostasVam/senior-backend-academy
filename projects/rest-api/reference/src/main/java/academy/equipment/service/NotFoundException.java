package academy.equipment.service;

import java.util.UUID;

public class NotFoundException extends RuntimeException {

    public NotFoundException(UUID id) {
        super("No equipment has the id " + id + ".");
    }
}
