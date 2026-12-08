package academy.equipment.service;

/** What the service needs to create an item, already validated by the caller. */
public record NewEquipment(String assetTag, String name, String category, int quantity) {}
