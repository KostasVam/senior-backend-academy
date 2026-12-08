package academy.equipment.persistence;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import jakarta.persistence.Version;
import java.time.Instant;
import java.util.UUID;

/**
 * An item of equipment, mapped to the {@code equipment} table. The entity never leaves the
 * service layer: the API returns DTOs, so the table can change without changing the contract.
 */
@Entity
@Table(name = "equipment")
public class Equipment {

    @Id
    private UUID id;

    @Column(name = "asset_tag", nullable = false, updatable = false, length = 32)
    private String assetTag;

    @Column(nullable = false, length = 200)
    private String name;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "category_id", nullable = false)
    private Category category;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 16)
    private EquipmentStatus status;

    @Column(nullable = false)
    private int quantity;

    /** Optimistic locking: Hibernate adds "where version = ?" to each update and increments it. */
    @Version
    @Column(nullable = false)
    private Long version;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    protected Equipment() {
        // for JPA
    }

    public Equipment(String assetTag, String name, Category category, int quantity, Instant now) {
        this.id = UUID.randomUUID();
        this.assetTag = assetTag;
        this.name = name;
        this.category = category;
        this.quantity = quantity;
        this.status = EquipmentStatus.ACTIVE;
        this.createdAt = now;
        this.updatedAt = now;
    }

    public void retire(Instant now) {
        if (status != EquipmentStatus.RETIRED) {
            status = EquipmentStatus.RETIRED;
            updatedAt = now;
        }
    }

    public void update(String name, Category category, int quantity, Instant now) {
        this.name = name;
        this.category = category;
        this.quantity = quantity;
        this.updatedAt = now;
    }

    public UUID getId() {
        return id;
    }

    public String getAssetTag() {
        return assetTag;
    }

    public String getName() {
        return name;
    }

    public Category getCategory() {
        return category;
    }

    public EquipmentStatus getStatus() {
        return status;
    }

    public int getQuantity() {
        return quantity;
    }

    public Long getVersion() {
        return version;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }

    public Instant getUpdatedAt() {
        return updatedAt;
    }
}
