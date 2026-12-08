package academy.equipment.service;

import academy.equipment.persistence.Equipment;
import java.time.Instant;
import java.util.UUID;

/** An item as the API shows it: plain data, independent of the entity and the session. */
public record EquipmentView(
        UUID id,
        String assetTag,
        String name,
        String category,
        String status,
        int quantity,
        long version,
        Instant createdAt,
        Instant updatedAt) {

    static EquipmentView of(Equipment e) {
        return new EquipmentView(
                e.getId(),
                e.getAssetTag(),
                e.getName(),
                e.getCategory().getCode(),
                e.getStatus().name(),
                e.getQuantity(),
                e.getVersion(),
                e.getCreatedAt(),
                e.getUpdatedAt());
    }
}
