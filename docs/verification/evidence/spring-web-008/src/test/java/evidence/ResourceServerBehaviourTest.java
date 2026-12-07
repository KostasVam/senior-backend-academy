package evidence;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

import com.nimbusds.jose.jwk.RSAKey;
import java.util.function.Supplier;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfSystemProperty;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.SpringSecurityCoreVersion;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.oauth2.jwt.JwtDecoders;
import org.springframework.security.oauth2.jwt.SupplierJwtDecoder;
import org.springframework.security.oauth2.server.resource.authentication.BearerTokenAuthenticationToken;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationConverter;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationProvider;
import org.springframework.security.oauth2.server.resource.authentication.JwtIssuerAuthenticationManagerResolver;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import java.util.Collection;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

/**
 * Checks the claims of content item spring-web-008 against real Spring Security code.
 * Each test prints one "OBSERVED" line, which the batch record quotes.
 */
class ResourceServerBehaviourTest {

  private static void observed(String what) {
    System.out.println("OBSERVED [Spring Security " + SpringSecurityCoreVersion.getVersion() + ", Nimbus " + com.nimbusds.jose.JWSAlgorithm.class.getPackage().getImplementationVersion() + "] " + what);
  }

  private static Authentication authenticate(JwtIssuerAuthenticationManagerResolver resolver, String token) {
    MockHttpServletRequest request = new MockHttpServletRequest("GET", "/orders");
    request.addHeader("Authorization", "Bearer " + token);
    AuthenticationManager manager = resolver.resolve(request);
    return manager.authenticate(new BearerTokenAuthenticationToken(token));
  }

  /** The decoder Spring Boot builds for spring.security.oauth2.resourceserver.jwt.issuer-uri. */
  private static JwtDecoder bootStyleDecoder(String issuer) {
    Supplier<JwtDecoder> supplier = () -> JwtDecoders.fromIssuerLocation(issuer);
    return new SupplierJwtDecoder(supplier);
  }

  @Test
  void unknownIssuerIsRejectedBeforeAnyProviderIsContacted() throws Exception {
    try (StubIdentityProvider trusted = new StubIdentityProvider(); StubIdentityProvider rogue = new StubIdentityProvider()) {
      RSAKey rogueKey = StubIdentityProvider.newKey("r1");
      rogue.publish(rogueKey);
      JwtIssuerAuthenticationManagerResolver resolver = JwtIssuerAuthenticationManagerResolver.fromTrustedIssuers(trusted.issuer);

      Exception e = assertThrows(Exception.class, () -> authenticate(resolver, rogue.token(rogueKey)));

      assertEquals(0, rogue.discoveryRequests.get() + rogue.jwkSetRequests.get(), "the untrusted issuer must not be contacted");
      assertEquals(0, trusted.discoveryRequests.get() + trusted.jwkSetRequests.get(), "the trusted issuer is not needed either");
      observed("unknown issuer: " + e.getClass().getSimpleName() + " (" + e.getMessage() + "); requests to the untrusted issuer: 0; to the trusted issuer: 0");
    }
  }

  @Test
  void issClaimOnlySelectsTheManagerAndFullValidationFollows() throws Exception {
    try (StubIdentityProvider idp = new StubIdentityProvider()) {
      RSAKey real = StubIdentityProvider.newKey("k1");
      idp.publish(real);
      RSAKey forged = StubIdentityProvider.newKey("k1"); // same key id, different key material
      JwtIssuerAuthenticationManagerResolver resolver = JwtIssuerAuthenticationManagerResolver.fromTrustedIssuers(idp.issuer);

      Exception e = assertThrows(Exception.class, () -> authenticate(resolver, idp.token(forged)));
      int discoveryAfterForged = idp.discoveryRequests.get();
      Authentication ok = authenticate(resolver, idp.token(real));

      assertEquals("user-1", ok.getName());
      observed("trusted iss with a forged signature: " + e.getClass().getSimpleName() + " (" + e.getMessage() + "); discovery requests by then: "
          + discoveryAfterForged + "; genuine token then authenticated as " + ok.getName() + " with " + ok.getAuthorities());
    }
  }

  @Test
  void discoveryIsLazyAndKeysAreCached() throws Exception {
    try (StubIdentityProvider idp = new StubIdentityProvider()) {
      RSAKey k1 = StubIdentityProvider.newKey("k1");
      idp.publish(k1);
      JwtDecoder decoder = bootStyleDecoder(idp.issuer);
      int beforeFirstToken = idp.discoveryRequests.get() + idp.jwkSetRequests.get();

      for (int i = 0; i < 5; i++) decoder.decode(idp.token(k1));

      assertEquals(0, beforeFirstToken, "nothing is fetched before the first token");
      assertEquals(1, idp.jwkSetRequests.get(), "five tokens, one JWK set fetch");
      observed("lazy discovery: requests before the first token: 0; after five tokens: discovery " + idp.discoveryRequests.get()
          + ", JWK set " + idp.jwkSetRequests.get());
    }
  }

  @Test
  void unknownKeyIdTriggersAJwkSetRefresh() throws Exception {
    try (StubIdentityProvider idp = new StubIdentityProvider()) {
      RSAKey k1 = StubIdentityProvider.newKey("k1");
      RSAKey k2 = StubIdentityProvider.newKey("k2");
      idp.publish(k1);
      JwtDecoder decoder = bootStyleDecoder(idp.issuer);
      decoder.decode(idp.token(k1));
      int fetchesBefore = idp.jwkSetRequests.get();

      idp.publish(k2); // rotation: the provider now publishes k1 and k2
      String result;
      try {
        decoder.decode(idp.token(k2));
        result = "accepted";
      } catch (Exception e) {
        result = "rejected: " + e.getClass().getSimpleName() + " (" + e.getMessage() + ")";
      }
      int fetchesAfter = idp.jwkSetRequests.get();

      observed("token with a new key id right after rotation: " + result + "; JWK set fetches before " + fetchesBefore + ", after " + fetchesAfter);
      assertEquals("accepted", result);
      assertEquals(fetchesBefore + 1, fetchesAfter);
    }
  }

  @Test
  void providerOutageWithCachedAndNewKeys() throws Exception {
    try (StubIdentityProvider idp = new StubIdentityProvider()) {
      RSAKey k1 = StubIdentityProvider.newKey("k1");
      RSAKey k2 = StubIdentityProvider.newKey("k2");
      idp.publish(k1);
      JwtDecoder decoder = bootStyleDecoder(idp.issuer);
      decoder.decode(idp.token(k1));

      idp.setDown(true);
      idp.publish(k2);
      decoder.decode(idp.token(k1)); // cached key: must still work
      Exception e = assertThrows(Exception.class, () -> decoder.decode(idp.token(k2)));

      observed("provider down: token with a cached key accepted; token with a new key rejected: " + e.getClass().getSimpleName() + " (" + e.getMessage() + ")");
    }
  }

  /** Each issuer gets its own manager and converter; both claim layouts map to the same internal authority. */
  @Test
  void perIssuerConvertersMapDifferentClaimLayoutsToOneAuthority() throws Exception {
    try (StubIdentityProvider a = new StubIdentityProvider(); StubIdentityProvider b = new StubIdentityProvider()) {
      RSAKey ka = StubIdentityProvider.newKey("a1");
      RSAKey kb = StubIdentityProvider.newKey("b1");
      a.publish(ka);
      b.publish(kb);

      JwtAuthenticationConverter fromRoles = new JwtAuthenticationConverter();
      fromRoles.setJwtGrantedAuthoritiesConverter(jwt -> roles(jwt.getClaimAsStringList("roles")));
      JwtAuthenticationConverter fromRealmAccess = new JwtAuthenticationConverter();
      fromRealmAccess.setJwtGrantedAuthoritiesConverter(jwt -> {
        Object realm = jwt.getClaimAsMap("realm_access").get("roles");
        return roles(((List<?>) realm).stream().map(String::valueOf).toList());
      });
      Map<String, AuthenticationManager> managers = Map.of(
          a.issuer, manager(a.issuer, fromRoles),
          b.issuer, manager(b.issuer, fromRealmAccess));
      JwtIssuerAuthenticationManagerResolver resolver = new JwtIssuerAuthenticationManagerResolver(managers::get);

      Authentication fromA = authenticate(resolver, StubIdentityProvider.token(ka, a.issuer, Map.of("roles", List.of("orders-admin"))));
      Authentication fromB = authenticate(resolver, StubIdentityProvider.token(kb, b.issuer, Map.of("realm_access", Map.of("roles", List.of("orders-admin")))));

      Set<String> expected = Set.of("ROLE_ORDERS_ADMIN");
      assertEquals(expected, names(fromA.getAuthorities()));
      assertEquals(expected, names(fromB.getAuthorities()));
      observed("per-issuer converters: issuer A (roles claim) -> " + names(fromA.getAuthorities()) + "; issuer B (realm_access.roles) -> " + names(fromB.getAuthorities()));
    }
  }

  private static AuthenticationManager manager(String issuer, JwtAuthenticationConverter converter) {
    JwtAuthenticationProvider provider = new JwtAuthenticationProvider(bootStyleDecoder(issuer));
    provider.setJwtAuthenticationConverter(converter);
    return provider::authenticate;
  }

  private static Collection<GrantedAuthority> roles(List<String> roles) {
    return roles.stream().map(r -> (GrantedAuthority) new SimpleGrantedAuthority("ROLE_" + r.toUpperCase().replace('-', '_'))).toList();
  }

  /** Authority names, without framework-added factor authorities (Spring Security 7 adds FACTOR_BEARER). */
  private static Set<String> names(Collection<? extends GrantedAuthority> authorities) {
    return authorities.stream().map(GrantedAuthority::getAuthority).filter(n -> !n.startsWith("FACTOR_")).collect(Collectors.toSet());
  }

  /** Takes over five minutes. Run with -Dlong=true. */
  @Test
  @EnabledIfSystemProperty(named = "long", matches = "true")
  void cachedKeysStopWorkingAfterTheCacheExpiresDuringAnOutage() throws Exception {
    try (StubIdentityProvider idp = new StubIdentityProvider()) {
      RSAKey k1 = StubIdentityProvider.newKey("k1");
      idp.publish(k1);
      JwtDecoder decoder = bootStyleDecoder(idp.issuer);
      decoder.decode(idp.token(k1));
      idp.setDown(true);

      StringBuilder timeline = new StringBuilder();
      long start = System.nanoTime();
      for (int minute = 1; minute <= 6; minute++) {
        Thread.sleep(60_000);
        String r;
        try {
          decoder.decode(idp.token(k1));
          r = "accepted";
        } catch (Exception ex) {
          r = "rejected (" + ex.getClass().getSimpleName() + ")";
        }
        timeline.append(String.format(" t=%ds:%s", (System.nanoTime() - start) / 1_000_000_000L, r));
      }
      observed("provider down, token with a cached key, checked each minute:" + timeline);
    }
  }
}
