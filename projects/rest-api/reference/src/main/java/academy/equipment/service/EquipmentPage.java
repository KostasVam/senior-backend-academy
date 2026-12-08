package academy.equipment.service;

import java.util.List;

/** One page of a list, with what a client needs to fetch the others. */
public record EquipmentPage(List<EquipmentView> items, int page, int size, long totalItems, int totalPages) {}
