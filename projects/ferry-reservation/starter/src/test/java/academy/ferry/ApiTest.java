package academy.ferry;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/** The HTTP contract: paths, status codes and the shape of refusals. */
class ApiTest extends FerryTestSupport {

    private final HttpClient http = HttpClient.newHttpClient();
    private final JsonMapper json = JsonMapper.builder().build();
    private final String base = "http://localhost:" + APP.getEnvironment().getProperty("local.server.port");

    private record Response(int status, JsonNode body) {}

    private Response call(String method, String path, String body) throws Exception {
        HttpRequest.Builder b = HttpRequest.newBuilder(URI.create(base + path)).timeout(Duration.ofSeconds(10));
        b = body == null ? b.method(method, HttpRequest.BodyPublishers.noBody())
                : b.header("Content-Type", "application/json").method(method, HttpRequest.BodyPublishers.ofString(body));
        HttpResponse<String> r = http.send(b.build(), HttpResponse.BodyHandlers.ofString());
        return new Response(r.statusCode(), r.body().isBlank() ? null : json.readTree(r.body()));
    }

    private static String holdBody(UUID sailing, int passengers) {
        StringBuilder names = new StringBuilder();
        for (int i = 1; i <= passengers; i++) {
            names.append(i > 1 ? "," : "").append("\"Test Passenger ").append(i).append('"');
        }
        return "{\"sailingId\":\"" + sailing + "\",\"category\":\"SEAT\",\"passengers\":[" + names + "]}";
    }

    @Test
    void holdConfirmAndCancelOverHttp() throws Exception {
        UUID s = sailing(4, 0);
        Response held = call("POST", "/reservations", holdBody(s, 2));
        assertEquals(201, held.status());
        assertEquals("HELD", held.body().get("status").asString());
        String id = held.body().get("id").asString();

        Response search = call("GET", "/sailings?from=PIR&to=HER&date=2030-06-03", null);
        assertEquals(200, search.status());
        assertEquals(s.toString(), search.body().get(0).get("sailingId").asString());

        Response confirmed = call("POST", "/reservations/" + id + "/confirm", "{\"paymentMethod\":\"" + OK + "\"}");
        assertEquals(200, confirmed.status());
        assertEquals("CONFIRMED", confirmed.body().get("status").asString());
        String reference = confirmed.body().get("bookingReference").asString();
        assertTrue(reference != null && !reference.isBlank());

        Response again = call("POST", "/reservations/" + id + "/confirm", "{\"paymentMethod\":\"" + OK + "\"}");
        assertEquals(200, again.status());
        assertEquals(reference, again.body().get("bookingReference").asString());

        Response cancelled = call("POST", "/reservations/" + id + "/cancel", null);
        assertEquals(200, cancelled.status());
        assertEquals("CANCELLED", cancelled.body().get("status").asString());
        assertEquals("CANCELLED", call("GET", "/reservations/" + id, null).body().get("status").asString());
        assertConsistent(s);
    }

    @Test
    void refusalsHaveTheirStatusCodes() throws Exception {
        UUID s = sailing(2, 0);
        assertEquals(400, call("POST", "/reservations", holdBody(s, 0)).status());
        assertEquals(404, call("GET", "/reservations/" + UUID.randomUUID(), null).status());

        String a = call("POST", "/reservations", holdBody(s, 2)).body().get("id").asString();
        Response soldOut = call("POST", "/reservations", holdBody(s, 1));
        assertEquals(409, soldOut.status());
        assertEquals("SOLD_OUT", soldOut.body().get("reason").asString());

        Response declined = call("POST", "/reservations/" + a + "/confirm", "{\"paymentMethod\":\"pm-card-declined\"}");
        assertEquals(402, declined.status());
        assertEquals("PAYMENT_DECLINED", declined.body().get("reason").asString());

        CLOCK.set(T0.plus(HOLD));
        Response expired = call("POST", "/reservations/" + a + "/confirm", "{\"paymentMethod\":\"" + OK + "\"}");
        assertEquals(410, expired.status());
        assertEquals("EXPIRED", expired.body().get("reason").asString());

        sweeper.sweep();
        Response cancel = call("POST", "/reservations/" + a + "/cancel", null);
        assertEquals(409, cancel.status());
        assertEquals("INVALID_TRANSITION", cancel.body().get("reason").asString());
        assertConsistent(s);
    }
}
