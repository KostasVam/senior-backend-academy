package academy.equipment.service;

import academy.equipment.persistence.Category;
import academy.equipment.persistence.CategoryRepository;
import academy.equipment.persistence.Equipment;
import academy.equipment.persistence.EquipmentRepository;
import academy.equipment.persistence.EquipmentStatus;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Objects;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * The use cases of the API. Each public method is one transaction: it either completes or
 * changes nothing. Entities stay inside; callers get {@link EquipmentView} records built while
 * the transaction is open.
 *
 * <p>Every method acts within the caller's tenant. An item of another tenant is treated exactly
 * like an item that does not exist (404): answering 403 would tell the caller that the id is in
 * use somewhere, which is information about another tenant.
 */
@Service
public class EquipmentService {

    private final EquipmentRepository equipment;
    private final CategoryRepository categories;
    private final Clock clock;

    public EquipmentService(EquipmentRepository equipment, CategoryRepository categories) {
        this.equipment = equipment;
        this.categories = categories;
        // PostgreSQL stores timestamps to the microsecond. A clock with finer ticks (100 ns on
        // Windows, nanoseconds on some Linux systems) would return a value in the response that
        // differs from the stored one on the next read.
        this.clock = Clock.tick(Clock.systemUTC(), Duration.ofNanos(1_000));
    }

    /**
     * Creates an item in the caller's tenant. A duplicate asset tag within the tenant is caught
     * by the database's unique constraint when the insert is flushed, which also covers two
     * requests racing for the same tag; the web layer turns that violation into 409.
     */
    @Transactional
    public EquipmentView create(Caller caller, NewEquipment draft) {
        Equipment item = new Equipment(
                caller.tenantId(), draft.assetTag(), draft.name(), category(draft.category()), draft.quantity(), now());
        return EquipmentView.of(equipment.saveAndFlush(item));
    }

    /** Creates all items or none: any failure rolls back the inserts made before it. */
    @Transactional
    public List<EquipmentView> createAll(Caller caller, List<NewEquipment> drafts) {
        Instant now = now();
        List<Equipment> items = drafts.stream()
                .map(d -> new Equipment(caller.tenantId(), d.assetTag(), d.name(), category(d.category()), d.quantity(), now))
                .toList();
        return equipment.saveAllAndFlush(items).stream().map(EquipmentView::of).toList();
    }

    @Transactional(readOnly = true)
    public EquipmentView get(Caller caller, UUID id) {
        return EquipmentView.of(find(caller, id));
    }

    @Transactional(readOnly = true)
    public EquipmentPage list(Caller caller, int page, int size, String category, EquipmentStatus status) {
        PageRequest request = PageRequest.of(page, size, Sort.by("assetTag"));
        Page<Equipment> result = equipment.search(caller.tenantId(), category, status, request);
        return new EquipmentPage(
                result.getContent().stream().map(EquipmentView::of).toList(),
                page,
                size,
                result.getTotalElements(),
                result.getTotalPages());
    }

    /**
     * Updates an item if the caller saw its current version. The explicit check gives a clear
     * error for a stale copy; the {@code @Version} column catches the race where two requests
     * pass the check at the same time, because only one update matches "where version = ?".
     */
    @Transactional
    public EquipmentView update(Caller caller, UUID id, EquipmentChange change) {
        // MISTAKE: the inherited findById is not scoped by tenant. Reads, lists and DELETE are, so
        // only the tests that try a cross-tenant PUT fail.
        Equipment item = equipment.findById(id).orElseThrow(() -> new NotFoundException(id));
        if (!Objects.equals(item.getVersion(), change.version())) {
            throw new StaleVersionException(id, change.version(), item.getVersion());
        }
        item.update(change.name(), category(change.category()), change.quantity(), now());
        return EquipmentView.of(equipment.saveAndFlush(item));
    }

    /**
     * Deactivates an item. Idempotent, also under concurrency: a conditional update changes an
     * active item and matches nothing for a retired one. Loading the entity and changing it
     * instead would make the second of two simultaneous requests fail its {@code @Version} check.
     */
    @Transactional
    public void retire(Caller caller, UUID id) {
        if (equipment.retire(id, caller.tenantId(), EquipmentStatus.RETIRED, now()) == 0
                && !equipment.existsByIdAndTenantId(id, caller.tenantId())) {
            throw new NotFoundException(id);
        }
    }

    /** The one way the service loads an item: by id and tenant together. */
    private Equipment find(Caller caller, UUID id) {
        return equipment.findWithCategoryByIdAndTenantId(id, caller.tenantId()).orElseThrow(() -> new NotFoundException(id));
    }

    private Category category(String code) {
        return categories.findByCode(code).orElseThrow(() -> new UnknownCategoryException(code));
    }

    private Instant now() {
        return clock.instant();
    }
}
