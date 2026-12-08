package academy.equipment.service;

/** A full update of the changeable fields, with the version the caller last saw. */
public record EquipmentChange(String name, String category, int quantity, long version) {}
