package academy.ferry.catalog;

import java.time.LocalDate;
import java.util.List;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** {@code GET /sailings?from=PIR&to=HER&date=2027-03-01}: open sailings of that day (UTC). */
@RestController
class CatalogController {

    private final SailingSearch search;

    CatalogController(SailingSearch search) {
        this.search = search;
    }

    @GetMapping("/sailings")
    List<SailingOffer> sailings(@RequestParam String from, @RequestParam String to, @RequestParam LocalDate date) {
        return search.search(from, to, date);
    }
}
