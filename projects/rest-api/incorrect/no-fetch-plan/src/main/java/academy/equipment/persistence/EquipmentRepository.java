package academy.equipment.persistence;

import java.time.Instant;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

/**
 * Every method the service uses takes the tenant. The inherited {@code findById} and
 * {@code existsById} do not, so the service never calls them: one unscoped lookup reads or
 * changes another tenant's row.
 */
public interface EquipmentRepository extends JpaRepository<Equipment, UUID> {

    // MISTAKE: no fetch plan. Each item's category is a lazy proxy, loaded by its own query the
    // first time the service reads its code.
    @Query("""
            select e from Equipment e
            where e.tenantId = :tenant
              and (:category is null or e.category.code = :category)
              and (:status is null or e.status = :status)
            """)
    Page<Equipment> search(
            @Param("tenant") long tenant,
            @Param("category") String category,
            @Param("status") EquipmentStatus status,
            Pageable pageable);

    @EntityGraph(attributePaths = "category")
    Optional<Equipment> findWithCategoryByIdAndTenantId(UUID id, Long tenantId);

    boolean existsByIdAndTenantId(UUID id, Long tenantId);

    /**
     * Retires an item of the tenant that is not retired yet, in one conditional statement. Two
     * concurrent calls cannot conflict: PostgreSQL makes the second wait for the first, then
     * re-checks the condition, which no longer matches. Returns the number of rows changed (0 or 1).
     */
    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("""
            update Equipment e
            set e.status = :retired, e.version = e.version + 1, e.updatedAt = :now
            where e.id = :id and e.tenantId = :tenant and e.status <> :retired
            """)
    int retire(
            @Param("id") UUID id,
            @Param("tenant") long tenant,
            @Param("retired") EquipmentStatus retired,
            @Param("now") Instant now);
}
