package academy.equipment.web;

import academy.equipment.persistence.EquipmentStatus;
import academy.equipment.service.Caller;
import academy.equipment.service.EquipmentChange;
import academy.equipment.service.EquipmentPage;
import academy.equipment.service.EquipmentService;
import academy.equipment.service.EquipmentView;
import academy.equipment.service.NewEquipment;
import jakarta.validation.ConstraintViolation;
import jakarta.validation.Valid;
import jakarta.validation.Validator;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import academy.equipment.service.UnknownCategoryException;
import java.net.URI;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.stream.IntStream;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * The HTTP contract (README.md, "API contract"). No business rule lives here. Every method takes
 * the {@link Caller}, resolved from the request's identity by {@link TestUserStub} before the
 * method runs; nothing the client sends in a body or a parameter chooses the tenant.
 */
@RestController
@RequestMapping("/api/equipment")
public class EquipmentController {

    static final int MAX_PAGE_SIZE = 100;
    static final int MAX_BATCH_SIZE = 100;

    /** Fields are boxed so that a missing field fails validation instead of becoming 0. */
    public record CreateRequest(
            @NotBlank @Pattern(regexp = "[A-Z]{2,5}-[0-9]{3,8}", message = "must look like LAP-0042") String assetTag,
            @NotBlank @Size(max = 200) String name,
            @NotBlank String category,
            @NotNull @Min(0) @Max(100_000) Integer quantity) {

        NewEquipment toDraft() {
            return new NewEquipment(assetTag, name.strip(), category, quantity);
        }
    }

    public record UpdateRequest(
            @NotBlank @Size(max = 200) String name,
            @NotBlank String category,
            @NotNull @Min(0) @Max(100_000) Integer quantity,
            @NotNull Long version) {}

    private final EquipmentService service;
    private final Validator validator;

    public EquipmentController(EquipmentService service, Validator validator) {
        this.service = service;
        this.validator = validator;
    }

    @PostMapping
    public ResponseEntity<EquipmentView> create(Caller caller, @RequestBody CreateRequest request) { // MISTAKE: no @Valid
        EquipmentView created = service.create(caller, request.toDraft());
        return ResponseEntity.created(URI.create("/api/equipment/" + created.id())).eTag(etag(created)).body(created);
    }

    /**
     * All or nothing. The body is a JSON array of items. Every item is validated first and all
     * invalid fields are reported (as {@code items[i].field}); only then are the items inserted,
     * in one transaction.
     */
    @PostMapping("/batch")
    public ResponseEntity<Map<String, List<EquipmentView>>> createAll(Caller caller, @RequestBody List<CreateRequest> requests) {
        if (requests.isEmpty() || requests.size() > MAX_BATCH_SIZE) {
            throw new InvalidRequestException("items", "must contain between 1 and " + MAX_BATCH_SIZE + " items");
        }
        List<Map<String, String>> errors = new ArrayList<>();
        for (int i = 0; i < requests.size(); i++) {
            for (ConstraintViolation<CreateRequest> v : validator.validate(requests.get(i))) {
                errors.add(Map.of("field", "items[" + i + "]." + v.getPropertyPath(), "message", v.getMessage()));
            }
        }
        if (!errors.isEmpty()) {
            throw new InvalidRequestException(errors);
        }
        try {
            List<EquipmentView> created = service.createAll(caller, requests.stream().map(CreateRequest::toDraft).toList());
            return ResponseEntity.status(201).body(Map.of("items", created));
        } catch (UnknownCategoryException e) {
            // The service knows the code, not the position in this request: name the items that use it.
            throw new InvalidRequestException(IntStream.range(0, requests.size())
                    .filter(i -> requests.get(i).category().equals(e.code()))
                    .mapToObj(i -> Map.of("field", "items[" + i + "].category", "message", "is not a known category"))
                    .toList());
        }
    }

    @GetMapping("/{id}")
    public ResponseEntity<EquipmentView> get(Caller caller, @PathVariable UUID id) {
        EquipmentView item = service.get(caller, id);
        return ResponseEntity.ok().eTag(etag(item)).body(item);
    }

    @GetMapping
    public EquipmentPage list(
            Caller caller,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size,
            @RequestParam(required = false) String category,
            @RequestParam(required = false) EquipmentStatus status) {
        if (page < 0) {
            throw new InvalidRequestException("page", "must be 0 or more");
        }
        if (size < 1 || size > MAX_PAGE_SIZE) {
            throw new InvalidRequestException("size", "must be between 1 and " + MAX_PAGE_SIZE);
        }
        return service.list(caller, page, size, category, status);
    }

    /** A retired item can still be corrected; its status stays RETIRED. */
    @PutMapping("/{id}")
    public ResponseEntity<EquipmentView> update(Caller caller, @PathVariable UUID id, @Valid @RequestBody UpdateRequest request) {
        EquipmentView updated = service.update(caller, id, new EquipmentChange(request.name().strip(), request.category(), request.quantity(), request.version()));
        return ResponseEntity.ok().eTag(etag(updated)).body(updated);
    }

    /** Deactivates rather than deletes: the record stays, with the status RETIRED. */
    @DeleteMapping("/{id}")
    public ResponseEntity<Void> retire(Caller caller, @PathVariable UUID id) {
        service.retire(caller, id);
        return ResponseEntity.noContent().build();
    }

    /** The version as an entity tag; Spring adds the quotes. */
    private static String etag(EquipmentView item) {
        return Long.toString(item.version());
    }
}
