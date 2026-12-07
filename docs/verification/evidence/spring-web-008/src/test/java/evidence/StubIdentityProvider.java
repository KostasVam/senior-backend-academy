package evidence;

import com.nimbusds.jose.JOSEException;
import com.nimbusds.jose.JWSAlgorithm;
import com.nimbusds.jose.JWSHeader;
import com.nimbusds.jose.crypto.RSASSASigner;
import com.nimbusds.jose.jwk.JWK;
import com.nimbusds.jose.jwk.JWKSet;
import com.nimbusds.jose.jwk.RSAKey;
import com.nimbusds.jose.jwk.gen.RSAKeyGenerator;
import com.nimbusds.jwt.JWTClaimsSet;
import com.nimbusds.jwt.SignedJWT;
import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;
import java.io.IOException;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.List;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.atomic.AtomicInteger;

/**
 * A minimal OpenID Connect provider on localhost: a discovery document and a JWK set.
 * It counts every request, can publish new keys (rotation) and can go "down" (HTTP 503).
 */
final class StubIdentityProvider implements AutoCloseable {
  final String issuer;
  final AtomicInteger discoveryRequests = new AtomicInteger();
  final AtomicInteger jwkSetRequests = new AtomicInteger();
  private final HttpServer server;
  private final List<RSAKey> published = new CopyOnWriteArrayList<>();
  private volatile boolean down;

  StubIdentityProvider() throws IOException {
    server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
    issuer = "http://127.0.0.1:" + server.getAddress().getPort() + "/realm";
    server.createContext("/realm/.well-known/openid-configuration", ex -> {
      discoveryRequests.incrementAndGet();
      respond(ex, "{\"issuer\":\"" + issuer + "\",\"jwks_uri\":\"" + issuer + "/jwks\","
          + "\"subject_types_supported\":[\"public\"],\"id_token_signing_alg_values_supported\":[\"RS256\"]}");
    });
    server.createContext("/realm/jwks", ex -> {
      jwkSetRequests.incrementAndGet();
      List<JWK> keys = published.stream().map(k -> (JWK) k.toPublicJWK()).toList();
      respond(ex, new JWKSet(keys).toString());
    });
    server.start();
  }

  static RSAKey newKey(String kid) {
    try {
      return new RSAKeyGenerator(2048).keyID(kid).generate();
    } catch (JOSEException e) {
      throw new IllegalStateException(e);
    }
  }

  void publish(RSAKey key) {
    published.add(key);
  }

  void setDown(boolean down) {
    this.down = down;
  }

  /** A token signed with the given key, carrying this provider's issuer unless another is given. */
  static String token(RSAKey key, String iss) {
    return token(key, iss, java.util.Map.of());
  }

  /** A token with extra claims, for example a provider-specific role layout. */
  static String token(RSAKey key, String iss, java.util.Map<String, Object> extraClaims) {
    try {
      JWTClaimsSet.Builder builder = new JWTClaimsSet.Builder()
          .issuer(iss)
          .subject("user-1")
          .claim("scope", "orders.read")
          .issueTime(java.util.Date.from(Instant.now()))
          .expirationTime(java.util.Date.from(Instant.now().plusSeconds(3600)));
      extraClaims.forEach(builder::claim);
      JWTClaimsSet claims = builder.build();
      SignedJWT jwt = new SignedJWT(new JWSHeader.Builder(JWSAlgorithm.RS256).keyID(key.getKeyID()).build(), claims);
      jwt.sign(new RSASSASigner(key));
      return jwt.serialize();
    } catch (JOSEException e) {
      throw new IllegalStateException(e);
    }
  }

  String token(RSAKey key) {
    return token(key, issuer);
  }

  private void respond(HttpExchange ex, String body) throws IOException {
    if (down) {
      ex.sendResponseHeaders(503, -1);
      ex.close();
      return;
    }
    byte[] bytes = body.getBytes(StandardCharsets.UTF_8);
    ex.getResponseHeaders().add("Content-Type", "application/json");
    ex.sendResponseHeaders(200, bytes.length);
    try (OutputStream out = ex.getResponseBody()) {
      out.write(bytes);
    }
  }

  @Override
  public void close() {
    server.stop(0);
  }
}
