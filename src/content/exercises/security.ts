import { code, defineExercises } from '@/content/define'

/**
 * Part 7D (P7D.4): security exercises for the Code Lab. Standard library only; no new
 * sandbox capability. Generated test tokens live in testSetup and are readable, as in every
 * Code Lab exercise: honest mistakes fail; tampering is possible.
 */

export default defineExercises([
  {
    id: 'exercise-py-jwt-hs256-validation',
    kind: 'python',
    module: 'security',
    subtopic: 'identity-access',
    tags: ['jwt', 'token-validation', 'hmac', 'constant-time-comparison', 'authorization'],
    difficulty: 'advanced',
    title: 'Validate an HS256 JWT, then authorize the request',
    prompt: 'An orders API receives access tokens as compact JWS strings (`header.payload.signature`, each part base64url without padding) signed with HMAC-SHA256 under a key it shares with the issuer. Use only the standard library.\n\nImplement `validate_token(token, key, issuer, audience, clock, leeway=60)`. It returns the claims as a dict, or raises `InvalidToken` for **every** token that must not be trusted, malformed ones included. Check, in this order:\n\n1. **Shape.** Exactly three segments, each made only of the base64url alphabet (`A-Z a-z 0-9 - _`), with no `=` padding. The header must decode to a JSON object. (Rejecting non-canonical trailing bits in a segment is not required.)\n2. **Algorithm.** The API accepts `HS256` and nothing else. The header\'s `alg` must be exactly `"HS256"`; `none` and every other value are rejected, even when the token is correctly signed with that other algorithm. The header never selects the algorithm.\n3. **Signature.** Compute HMAC-SHA256 with `key` over the ASCII bytes of `header_segment + "." + payload_segment` exactly as received, and compare it with the decoded signature using `hmac.compare_digest` (call it as `hmac.compare_digest`; one case checks that it is used). Do not read any claim before this check passes.\n4. **Claims.** The payload must decode to a JSON object.\n   - `iss` is required and must equal `issuer`.\n   - `aud` is a string or a list of strings; it must equal or contain `audience`. A token without `aud` is rejected.\n   - `exp` is required and must be a JSON number (a string such as `"1000300"` is rejected). Accept only while `clock() < exp + leeway`.\n   - `nbf` is optional; if present it must be a number, and the token is rejected while `clock() < nbf - leeway`.\n   - `clock` returns the current time in seconds. Never read the system time.\n\nThen implement `authorize(claims, required_scope, tenant_id)`, which returns `True` only when `required_scope` is one of the space-separated values of the `scope` claim (an exact value, not a substring) **and** the `tenant` claim, a custom claim this issuer adds, equals `tenant_id`. Otherwise it returns `False`.\n\nThe tests build tokens with a fixed key, issuer `https://id.example.test`, audience `orders-api`, a clock fixed at `1000000` and `leeway=30`. `verdict(name)` returns `\'accepted\'` or `\'rejected\'`; `decide(name, scope, tenant)` returns 401 when the token is rejected, 403 when `authorize` refuses, and 200 otherwise.',
    starter: code`
      import base64
      import hashlib
      import hmac
      import json


      class InvalidToken(Exception):
          """Raised for every token that must not be trusted."""


      def validate_token(token, key, issuer, audience, clock, leeway=60):
          raise NotImplementedError


      def authorize(claims, required_scope, tenant_id):
          raise NotImplementedError
    `,
    solution: code`
      import base64
      import binascii
      import hashlib
      import hmac
      import json
      import re

      ALLOWED_ALGORITHMS = {'HS256'}
      SEGMENT = re.compile('[A-Za-z0-9_-]*')


      class InvalidToken(Exception):
          """Raised for every token that must not be trusted."""


      def decode_segment(segment):
          if not SEGMENT.fullmatch(segment):
              raise InvalidToken('segment is not base64url')
          try:
              return base64.urlsafe_b64decode(segment + '=' * (-len(segment) % 4))
          except (binascii.Error, ValueError):
              raise InvalidToken('segment is not base64url') from None


      def decode_object(segment):
          try:
              value = json.loads(decode_segment(segment))
          except ValueError:
              raise InvalidToken('segment is not JSON') from None
          if not isinstance(value, dict):
              raise InvalidToken('segment is not a JSON object')
          return value


      def is_number(value):
          return isinstance(value, (int, float)) and not isinstance(value, bool)


      def validate_token(token, key, issuer, audience, clock, leeway=60):
          if not isinstance(token, str) or not token.isascii():
              raise InvalidToken('token is not ASCII text')
          parts = token.split('.')
          if len(parts) != 3:
              raise InvalidToken('expected header.payload.signature')
          header_b64, payload_b64, signature_b64 = parts

          # 1. Our configuration chooses the algorithm. The header can only agree with it.
          header = decode_object(header_b64)
          if header.get('alg') not in ALLOWED_ALGORITHMS:
              raise InvalidToken('algorithm not allowed')

          # 2. Verify the MAC over the bytes exactly as received, before trusting any claim.
          signing_input = (header_b64 + '.' + payload_b64).encode('ascii')
          expected = hmac.new(key, signing_input, hashlib.sha256).digest()
          if not hmac.compare_digest(expected, decode_segment(signature_b64)):
              raise InvalidToken('bad signature')

          # 3. Only now read and check the claims.
          claims = decode_object(payload_b64)
          if claims.get('iss') != issuer:
              raise InvalidToken('wrong issuer')
          aud = claims.get('aud')
          audiences = [aud] if isinstance(aud, str) else aud if isinstance(aud, list) else []
          if audience not in audiences:
              raise InvalidToken('token is not addressed to this service')

          now = clock()
          exp = claims.get('exp')
          if not is_number(exp) or now >= exp + leeway:
              raise InvalidToken('expired, or no expiry')
          nbf = claims.get('nbf')
          if nbf is not None and (not is_number(nbf) or now < nbf - leeway):
              raise InvalidToken('not valid yet')
          return claims


      def authorize(claims, required_scope, tenant_id):
          scope = claims.get('scope')
          if not isinstance(scope, str):
              return False
          return required_scope in scope.split(' ') and claims.get('tenant') == tenant_id
    `,
    testSetup: code`
      import base64 as _t_base64
      import hashlib as _t_hashlib
      import hmac as _t_hmac
      import json as _t_json

      TEST_KEY = b'orders-api-test-key-not-a-real-secret'
      TEST_ISSUER = 'https://id.example.test'
      TEST_AUDIENCE = 'orders-api'
      TEST_NOW = 1000000
      TEST_LEEWAY = 30


      def _t_seg(data):
          return _t_base64.urlsafe_b64encode(data).rstrip(b'=').decode('ascii')


      def _t_token(header, claims, key=TEST_KEY, digest=_t_hashlib.sha256, signature=None):
          h = _t_seg(_t_json.dumps(header).encode())
          p = _t_seg(_t_json.dumps(claims).encode())
          if signature is None:
              signature = _t_seg(_t_hmac.new(key, (h + '.' + p).encode('ascii'), digest).digest())
          return h + '.' + p + '.' + signature


      def _t_claims(**changes):
          claims = {'iss': TEST_ISSUER, 'aud': TEST_AUDIENCE, 'sub': 'user-7', 'exp': TEST_NOW + 300,
                    'scope': 'orders:read orders:write', 'tenant': 't-1'}
          for name, value in changes.items():
              if value is None:
                  claims.pop(name, None)
              else:
                  claims[name] = value
          return claims


      _T_HS256 = {'alg': 'HS256', 'typ': 'JWT'}
      _t_valid = _t_token(_T_HS256, _t_claims())
      _t_h, _t_p, _t_s = _t_valid.split('.')

      TOKENS = {
          'valid': _t_valid,
          'alg-none': _t_token({'alg': 'none', 'typ': 'JWT'}, _t_claims(), signature=''),
          'alg-hs512': _t_token({'alg': 'HS512', 'typ': 'JWT'}, _t_claims(), digest=_t_hashlib.sha512),
          'signature-removed': _t_h + '.' + _t_p + '.',
          'tampered-payload': _t_h + '.' + _t_seg(_t_json.dumps(_t_claims(tenant='t-2')).encode()) + '.' + _t_s,
          'wrong-key': _t_token(_T_HS256, _t_claims(), key=b'some-other-key-of-another-issuer'),
          'other-issuer': _t_token(_T_HS256, _t_claims(iss='https://id.attacker.test')),
          'no-audience': _t_token(_T_HS256, _t_claims(aud=None)),
          'other-audience': _t_token(_T_HS256, _t_claims(aud='billing-api')),
          'audience-list': _t_token(_T_HS256, _t_claims(aud=['billing-api', 'orders-api'])),
          'audience-list-without-us': _t_token(_T_HS256, _t_claims(aud=['billing-api', 'reports-api'])),
          'expired-within-leeway': _t_token(_T_HS256, _t_claims(exp=TEST_NOW - 20)),
          'expired-at-leeway': _t_token(_T_HS256, _t_claims(exp=TEST_NOW - 30)),
          'expired-long-ago': _t_token(_T_HS256, _t_claims(exp=TEST_NOW - 3600)),
          'no-expiry': _t_token(_T_HS256, _t_claims(exp=None)),
          'not-before-within-leeway': _t_token(_T_HS256, _t_claims(nbf=TEST_NOW + 20)),
          'not-before-later': _t_token(_T_HS256, _t_claims(nbf=TEST_NOW + 120)),
          'two-segments': _t_h + '.' + _t_p,
          'header-not-base64url': '!!' + _t_h + '.' + _t_p + '.' + _t_s,
          'payload-not-object': _t_token(_T_HS256, ['orders:read']),
          'no-scope': _t_token(_T_HS256, _t_claims(scope=None)),
          'scope-lookalike': _t_token(_T_HS256, _t_claims(scope='orders:read orders:write-drafts')),
          # Headers that name another algorithm but carry a correct HS256 signature.
          'header-hs512-signed-hs256': _t_token({'alg': 'HS512', 'typ': 'JWT'}, _t_claims()),
          'header-lowercase-alg': _t_token({'alg': 'hs256', 'typ': 'JWT'}, _t_claims()),
          'header-none-signed-hs256': _t_token({'alg': 'none', 'typ': 'JWT'}, _t_claims()),
          'header-without-alg': _t_token({'typ': 'JWT'}, _t_claims()),
          'four-segments': _t_valid + '.x',
          'padded-signature': _t_valid + '=',
          'audience-lookalike': _t_token(_T_HS256, _t_claims(aud='not-orders-api')),
          'no-issuer': _t_token(_T_HS256, _t_claims(iss=None)),
          'expiry-as-string': _t_token(_T_HS256, _t_claims(exp=str(TEST_NOW + 300))),
          'not-before-at-leeway': _t_token(_T_HS256, _t_claims(nbf=TEST_NOW + 30)),
          # Its signature segment contains both '-' and '_', so only base64url decoding accepts it.
          'url-safe-signature': _t_token(_T_HS256, _t_claims(jti='j-4')),
      }


      def _t_validate(name):
          return validate_token(TOKENS[name], TEST_KEY, TEST_ISSUER, TEST_AUDIENCE, lambda: TEST_NOW, TEST_LEEWAY)


      def verdict(name):
          """'accepted' or 'rejected'. Any exception other than InvalidToken fails the case."""
          try:
              _t_validate(name)
          except InvalidToken:
              return 'rejected'
          return 'accepted'


      def decide(name, scope, tenant):
          """What an API returns: 401 for an untrusted token, 403 for a refusal, 200 when allowed."""
          try:
              claims = _t_validate(name)
          except InvalidToken:
              return 401
          return 200 if authorize(claims, scope, tenant) is True else 403


      def subject_of(name):
          return _t_validate(name).get('sub')


      def uses_compare_digest():
          """True when validating a good token calls hmac.compare_digest at least once."""
          calls = []
          original = _t_hmac.compare_digest

          def spy(a, b):
              calls.append(1)
              return original(a, b)

          names = globals()
          imported_name = names.get('compare_digest') is original
          _t_hmac.compare_digest = spy
          if imported_name:
              names['compare_digest'] = spy
          try:
              _t_validate('valid')
          finally:
              _t_hmac.compare_digest = original
              if imported_name:
                  names['compare_digest'] = original
          return len(calls) > 0
    `,
    cases: [
      { call: 'verdict(\'valid\')', expect: '\'accepted\'', example: true },
      { call: 'verdict(\'alg-none\')', expect: '\'rejected\'', example: true },
      { call: 'decide(\'valid\', \'orders:write\', \'t-1\')', expect: '200', example: true },
      { call: 'subject_of(\'valid\')', expect: '\'user-7\'' },
      { call: 'verdict(\'alg-hs512\')', expect: '\'rejected\'' },
      { call: 'verdict(\'signature-removed\')', expect: '\'rejected\'' },
      { call: 'verdict(\'tampered-payload\')', expect: '\'rejected\'' },
      { call: 'verdict(\'wrong-key\')', expect: '\'rejected\'' },
      { call: 'uses_compare_digest()', expect: 'True' },
      { call: 'verdict(\'other-issuer\')', expect: '\'rejected\'' },
      { call: 'verdict(\'no-audience\')', expect: '\'rejected\'' },
      { call: 'verdict(\'other-audience\')', expect: '\'rejected\'' },
      { call: 'verdict(\'audience-list\')', expect: '\'accepted\'' },
      { call: 'verdict(\'audience-list-without-us\')', expect: '\'rejected\'' },
      { call: 'verdict(\'expired-within-leeway\')', expect: '\'accepted\'' },
      { call: 'verdict(\'expired-at-leeway\')', expect: '\'rejected\'' },
      { call: 'verdict(\'expired-long-ago\')', expect: '\'rejected\'' },
      { call: 'verdict(\'no-expiry\')', expect: '\'rejected\'' },
      { call: 'verdict(\'not-before-within-leeway\')', expect: '\'accepted\'' },
      { call: 'verdict(\'not-before-later\')', expect: '\'rejected\'' },
      { call: 'verdict(\'two-segments\')', expect: '\'rejected\'' },
      { call: 'verdict(\'header-not-base64url\')', expect: '\'rejected\'' },
      { call: 'verdict(\'payload-not-object\')', expect: '\'rejected\'' },
      { call: 'decide(\'valid\', \'orders:read\', \'t-2\')', expect: '403' },
      { call: 'decide(\'valid\', \'orders:delete\', \'t-1\')', expect: '403' },
      { call: 'decide(\'no-scope\', \'orders:read\', \'t-1\')', expect: '403' },
      { call: 'decide(\'scope-lookalike\', \'orders:write\', \'t-1\')', expect: '403' },
      { call: 'decide(\'tampered-payload\', \'orders:read\', \'t-2\')', expect: '401' },
      { call: 'verdict(\'header-hs512-signed-hs256\')', expect: '\'rejected\'' },
      { call: 'verdict(\'header-lowercase-alg\')', expect: '\'rejected\'' },
      { call: 'verdict(\'header-none-signed-hs256\')', expect: '\'rejected\'' },
      { call: 'verdict(\'header-without-alg\')', expect: '\'rejected\'' },
      { call: 'verdict(\'four-segments\')', expect: '\'rejected\'' },
      { call: 'verdict(\'padded-signature\')', expect: '\'rejected\'' },
      { call: 'verdict(\'audience-lookalike\')', expect: '\'rejected\'' },
      { call: 'verdict(\'no-issuer\')', expect: '\'rejected\'' },
      { call: 'verdict(\'expiry-as-string\')', expect: '\'rejected\'' },
      { call: 'verdict(\'not-before-at-leeway\')', expect: '\'accepted\'' },
      { call: 'verdict(\'url-safe-signature\')', expect: '\'accepted\'' },
    ],
    hints: [
      'Decode a segment with `base64.urlsafe_b64decode(segment + "=" * (-len(segment) % 4))` after checking its characters with a regular expression; turn every decoding error, including `json.JSONDecodeError` and `UnicodeDecodeError` (both are `ValueError`), into `InvalidToken`.',
      'The algorithm check is a comparison with your own constant, made before any cryptography. The hash function in `hmac.new` is always `hashlib.sha256`, whatever the header says.',
      'For the audience, normalise a string to a one-element list. For time, compare `clock()` with `exp + leeway` and `nbf - leeway`; a token whose `exp + leeway` equals the current time is already expired. For the scope, split on spaces and test membership.',
    ],
    explanation: '**What each check stops.**\n\n- **Algorithm allow-list.** RFC 8725 (section 2.1) describes libraries that trusted the header and "validated" `alg: none` tokens without any signature, and section 3.1 requires that the caller choose the allowed algorithms and that each key be used with exactly one algorithm. Here the configuration fixes HS256 and the header can only agree. The negative that maps `alg` to a hash function accepts an unsigned `none` token and a token signed with HS512: the attacker, not the API, picked the algorithm. Matching `alg` loosely (case-insensitively, or any value starting with `HS`) fails too: the comparison is exact, against your own constant. Strict parsing belongs to the same rule: exactly three segments, base64url without padding, a numeric `exp`.\n- **Signature over the received bytes.** RFC 7515 defines the signing input as the ASCII of the two encoded segments joined by a dot, so the MAC is checked on the segments as they arrived, never on re-serialised JSON. A tampered payload or a stripped signature fails here, before any claim is read.\n- **Constant-time comparison.** `hmac.compare_digest` does not stop at the first differing byte, so its running time does not reveal where the inputs differ (the Python documentation notes that lengths may still leak); `==` on bytes may stop at the first difference. RFC 7515 section 10.9 asks that such timing differences be avoided. The outcome of `==` is the same, which is why the grader checks that `compare_digest` is called rather than comparing results.\n- **Issuer and audience.** RFC 7519 section 4.1.3 says that a recipient that does not find itself in a present `aud` must reject the token, and RFC 8725 section 3.9 adds that when one issuer serves several services, a missing or foreign audience must be rejected. Without it, a token the same issuer minted for `billing-api` is accepted by the orders API. The comparison is equality with each audience value, never a substring test: `orders-api` must not match `not-orders-api`.\n- **Time with bounded leeway.** RFC 7519 requires the current time to be before `exp` and at or after `nbf`, and allows "some small leeway, usually no more than a few minutes" for clock skew. Without leeway, a few seconds of skew between issuer and API rejects fresh tokens; an unbounded leeway extends every stolen token. The clock is injected so that tests are exact and production can pass a real clock.\n- **Authorization after authentication.** A valid token says who the caller is; it does not say they may act on this tenant. The scope is matched as an exact space-separated value (RFC 9068 and RFC 8693 define `scope` that way), so `orders:write-drafts` does not grant `orders:write`, and the tenant comes from the signed claim and must match the resource\'s tenant. The negative that checks only the scope returns 200 for a tenant-1 user on tenant 2. Note the status codes: 401 for an untrusted token, 403 for a trusted caller who is refused.\n\n**What this exercise leaves out.** Production code should use a maintained JOSE library configured with an explicit algorithm list rather than hand-written parsing; this exercise exists to show what that configuration must do. Real deployments also check `typ` (explicit typing, RFC 8725 section 3.11; RFC 9068 uses `at+jwt` for access tokens), prefer asymmetric signatures when many services verify (a shared HMAC key lets every verifier mint tokens), and get keys by `kid` from a configured key set, never from `jku` or `x5u` headers.',
    references: [
      { title: 'RFC 7519: JSON Web Token (JWT)', url: 'https://www.rfc-editor.org/rfc/rfc7519', kind: 'spec', locator: 'Sections 4.1.1, 4.1.3, 4.1.4, 4.1.5 and 7.2' },
      { title: 'RFC 8725: JSON Web Token Best Current Practices', url: 'https://www.rfc-editor.org/rfc/rfc8725', kind: 'spec', locator: 'Sections 2.1, 3.1, 3.9 and 3.11' },
      { title: 'RFC 7515: JSON Web Signature (JWS)', url: 'https://www.rfc-editor.org/rfc/rfc7515', kind: 'spec', locator: 'Section 2 (JWS Signing Input, Base64url Encoding), 5.2, 7.1 and 10.9' },
      { title: 'Python documentation: hmac.compare_digest', url: 'https://docs.python.org/3/library/hmac.html#hmac.compare_digest', kind: 'official' },
    ],
    estimatedMinutes: 35,
    review: {
      status: 'reviewed',
      method: 'executed',
      on: '2026-12-12',
      by: 'second-model',
      checks: ['key', 'explanation', 'claims', 'references', 'executed', 'output'],
      limitations: 'An independent model ran content:exercises and 19 weak implementations of its own; after corrections the grader rejects 16. The rest are undetectable by behaviour or exploit the compare_digest call-count proxy (disclosed). Re-reviewed. No human review.',
      fingerprint: 'e255992a8ad08e78',
    },
    negatives: [
      {
        mistake: 'lets the header\'s alg choose the algorithm, so an unsigned \'none\' token or an HS512 token is accepted',
        code: code`
          import base64
          import binascii
          import hashlib
          import hmac
          import json
          import re

          ALLOWED_ALGORITHMS = {'HS256'}
          SEGMENT = re.compile('[A-Za-z0-9_-]*')


          class InvalidToken(Exception):
              """Raised for every token that must not be trusted."""


          def decode_segment(segment):
              if not SEGMENT.fullmatch(segment):
                  raise InvalidToken('segment is not base64url')
              try:
                  return base64.urlsafe_b64decode(segment + '=' * (-len(segment) % 4))
              except (binascii.Error, ValueError):
                  raise InvalidToken('segment is not base64url') from None


          def decode_object(segment):
              try:
                  value = json.loads(decode_segment(segment))
              except ValueError:
                  raise InvalidToken('segment is not JSON') from None
              if not isinstance(value, dict):
                  raise InvalidToken('segment is not a JSON object')
              return value


          def is_number(value):
              return isinstance(value, (int, float)) and not isinstance(value, bool)


          def validate_token(token, key, issuer, audience, clock, leeway=60):
              if not isinstance(token, str) or not token.isascii():
                  raise InvalidToken('token is not ASCII text')
              parts = token.split('.')
              if len(parts) != 3:
                  raise InvalidToken('expected header.payload.signature')
              header_b64, payload_b64, signature_b64 = parts

              header = decode_object(header_b64)
              alg = header.get('alg')
              if alg != 'none':
                  digest = {'HS256': hashlib.sha256, 'HS384': hashlib.sha384, 'HS512': hashlib.sha512}.get(alg)
                  if digest is None:
                      raise InvalidToken('unknown algorithm')
                  signing_input = (header_b64 + '.' + payload_b64).encode('ascii')
                  expected = hmac.new(key, signing_input, digest).digest()
                  if not hmac.compare_digest(expected, decode_segment(signature_b64)):
                      raise InvalidToken('bad signature')

              # 3. Only now read and check the claims.
              claims = decode_object(payload_b64)
              if claims.get('iss') != issuer:
                  raise InvalidToken('wrong issuer')
              aud = claims.get('aud')
              audiences = [aud] if isinstance(aud, str) else aud if isinstance(aud, list) else []
              if audience not in audiences:
                  raise InvalidToken('token is not addressed to this service')

              now = clock()
              exp = claims.get('exp')
              if not is_number(exp) or now >= exp + leeway:
                  raise InvalidToken('expired, or no expiry')
              nbf = claims.get('nbf')
              if nbf is not None and (not is_number(nbf) or now < nbf - leeway):
                  raise InvalidToken('not valid yet')
              return claims


          def authorize(claims, required_scope, tenant_id):
              scope = claims.get('scope')
              if not isinstance(scope, str):
                  return False
              return required_scope in scope.split(' ') and claims.get('tenant') == tenant_id
        `,
      },
      {
        mistake: 'compares the MAC with ==, whose running time can depend on where the first differing byte is',
        code: code`
          import base64
          import binascii
          import hashlib
          import hmac
          import json
          import re

          ALLOWED_ALGORITHMS = {'HS256'}
          SEGMENT = re.compile('[A-Za-z0-9_-]*')


          class InvalidToken(Exception):
              """Raised for every token that must not be trusted."""


          def decode_segment(segment):
              if not SEGMENT.fullmatch(segment):
                  raise InvalidToken('segment is not base64url')
              try:
                  return base64.urlsafe_b64decode(segment + '=' * (-len(segment) % 4))
              except (binascii.Error, ValueError):
                  raise InvalidToken('segment is not base64url') from None


          def decode_object(segment):
              try:
                  value = json.loads(decode_segment(segment))
              except ValueError:
                  raise InvalidToken('segment is not JSON') from None
              if not isinstance(value, dict):
                  raise InvalidToken('segment is not a JSON object')
              return value


          def is_number(value):
              return isinstance(value, (int, float)) and not isinstance(value, bool)


          def validate_token(token, key, issuer, audience, clock, leeway=60):
              if not isinstance(token, str) or not token.isascii():
                  raise InvalidToken('token is not ASCII text')
              parts = token.split('.')
              if len(parts) != 3:
                  raise InvalidToken('expected header.payload.signature')
              header_b64, payload_b64, signature_b64 = parts

              # 1. Our configuration chooses the algorithm. The header can only agree with it.
              header = decode_object(header_b64)
              if header.get('alg') not in ALLOWED_ALGORITHMS:
                  raise InvalidToken('algorithm not allowed')

              # 2. Verify the MAC over the bytes exactly as received, before trusting any claim.
              signing_input = (header_b64 + '.' + payload_b64).encode('ascii')
              expected = hmac.new(key, signing_input, hashlib.sha256).digest()
              if expected != decode_segment(signature_b64):
                  raise InvalidToken('bad signature')

              # 3. Only now read and check the claims.
              claims = decode_object(payload_b64)
              if claims.get('iss') != issuer:
                  raise InvalidToken('wrong issuer')
              aud = claims.get('aud')
              audiences = [aud] if isinstance(aud, str) else aud if isinstance(aud, list) else []
              if audience not in audiences:
                  raise InvalidToken('token is not addressed to this service')

              now = clock()
              exp = claims.get('exp')
              if not is_number(exp) or now >= exp + leeway:
                  raise InvalidToken('expired, or no expiry')
              nbf = claims.get('nbf')
              if nbf is not None and (not is_number(nbf) or now < nbf - leeway):
                  raise InvalidToken('not valid yet')
              return claims


          def authorize(claims, required_scope, tenant_id):
              scope = claims.get('scope')
              if not isinstance(scope, str):
                  return False
              return required_scope in scope.split(' ') and claims.get('tenant') == tenant_id
        `,
      },
      {
        mistake: 'never checks aud, so a token the issuer minted for another service is accepted here',
        code: code`
          import base64
          import binascii
          import hashlib
          import hmac
          import json
          import re

          ALLOWED_ALGORITHMS = {'HS256'}
          SEGMENT = re.compile('[A-Za-z0-9_-]*')


          class InvalidToken(Exception):
              """Raised for every token that must not be trusted."""


          def decode_segment(segment):
              if not SEGMENT.fullmatch(segment):
                  raise InvalidToken('segment is not base64url')
              try:
                  return base64.urlsafe_b64decode(segment + '=' * (-len(segment) % 4))
              except (binascii.Error, ValueError):
                  raise InvalidToken('segment is not base64url') from None


          def decode_object(segment):
              try:
                  value = json.loads(decode_segment(segment))
              except ValueError:
                  raise InvalidToken('segment is not JSON') from None
              if not isinstance(value, dict):
                  raise InvalidToken('segment is not a JSON object')
              return value


          def is_number(value):
              return isinstance(value, (int, float)) and not isinstance(value, bool)


          def validate_token(token, key, issuer, audience, clock, leeway=60):
              if not isinstance(token, str) or not token.isascii():
                  raise InvalidToken('token is not ASCII text')
              parts = token.split('.')
              if len(parts) != 3:
                  raise InvalidToken('expected header.payload.signature')
              header_b64, payload_b64, signature_b64 = parts

              # 1. Our configuration chooses the algorithm. The header can only agree with it.
              header = decode_object(header_b64)
              if header.get('alg') not in ALLOWED_ALGORITHMS:
                  raise InvalidToken('algorithm not allowed')

              # 2. Verify the MAC over the bytes exactly as received, before trusting any claim.
              signing_input = (header_b64 + '.' + payload_b64).encode('ascii')
              expected = hmac.new(key, signing_input, hashlib.sha256).digest()
              if not hmac.compare_digest(expected, decode_segment(signature_b64)):
                  raise InvalidToken('bad signature')

              # 3. Only now read and check the claims.
              claims = decode_object(payload_b64)
              if claims.get('iss') != issuer:
                  raise InvalidToken('wrong issuer')

              now = clock()
              exp = claims.get('exp')
              if not is_number(exp) or now >= exp + leeway:
                  raise InvalidToken('expired, or no expiry')
              nbf = claims.get('nbf')
              if nbf is not None and (not is_number(nbf) or now < nbf - leeway):
                  raise InvalidToken('not valid yet')
              return claims


          def authorize(claims, required_scope, tenant_id):
              scope = claims.get('scope')
              if not isinstance(scope, str):
                  return False
              return required_scope in scope.split(' ') and claims.get('tenant') == tenant_id
        `,
      },
      {
        mistake: 'ignores the leeway, so a few seconds of clock difference between issuer and API reject valid tokens',
        code: code`
          import base64
          import binascii
          import hashlib
          import hmac
          import json
          import re

          ALLOWED_ALGORITHMS = {'HS256'}
          SEGMENT = re.compile('[A-Za-z0-9_-]*')


          class InvalidToken(Exception):
              """Raised for every token that must not be trusted."""


          def decode_segment(segment):
              if not SEGMENT.fullmatch(segment):
                  raise InvalidToken('segment is not base64url')
              try:
                  return base64.urlsafe_b64decode(segment + '=' * (-len(segment) % 4))
              except (binascii.Error, ValueError):
                  raise InvalidToken('segment is not base64url') from None


          def decode_object(segment):
              try:
                  value = json.loads(decode_segment(segment))
              except ValueError:
                  raise InvalidToken('segment is not JSON') from None
              if not isinstance(value, dict):
                  raise InvalidToken('segment is not a JSON object')
              return value


          def is_number(value):
              return isinstance(value, (int, float)) and not isinstance(value, bool)


          def validate_token(token, key, issuer, audience, clock, leeway=60):
              if not isinstance(token, str) or not token.isascii():
                  raise InvalidToken('token is not ASCII text')
              parts = token.split('.')
              if len(parts) != 3:
                  raise InvalidToken('expected header.payload.signature')
              header_b64, payload_b64, signature_b64 = parts

              # 1. Our configuration chooses the algorithm. The header can only agree with it.
              header = decode_object(header_b64)
              if header.get('alg') not in ALLOWED_ALGORITHMS:
                  raise InvalidToken('algorithm not allowed')

              # 2. Verify the MAC over the bytes exactly as received, before trusting any claim.
              signing_input = (header_b64 + '.' + payload_b64).encode('ascii')
              expected = hmac.new(key, signing_input, hashlib.sha256).digest()
              if not hmac.compare_digest(expected, decode_segment(signature_b64)):
                  raise InvalidToken('bad signature')

              # 3. Only now read and check the claims.
              claims = decode_object(payload_b64)
              if claims.get('iss') != issuer:
                  raise InvalidToken('wrong issuer')
              aud = claims.get('aud')
              audiences = [aud] if isinstance(aud, str) else aud if isinstance(aud, list) else []
              if audience not in audiences:
                  raise InvalidToken('token is not addressed to this service')

              now = clock()
              exp = claims.get('exp')
              if not is_number(exp) or now >= exp:
                  raise InvalidToken('expired, or no expiry')
              nbf = claims.get('nbf')
              if nbf is not None and (not is_number(nbf) or now < nbf):
                  raise InvalidToken('not valid yet')
              return claims


          def authorize(claims, required_scope, tenant_id):
              scope = claims.get('scope')
              if not isinstance(scope, str):
                  return False
              return required_scope in scope.split(' ') and claims.get('tenant') == tenant_id
        `,
      },
      {
        mistake: 'authorizes on the scope alone and ignores the tenant claim, so a user of one tenant reaches another tenant\'s data',
        code: code`
          import base64
          import binascii
          import hashlib
          import hmac
          import json
          import re

          ALLOWED_ALGORITHMS = {'HS256'}
          SEGMENT = re.compile('[A-Za-z0-9_-]*')


          class InvalidToken(Exception):
              """Raised for every token that must not be trusted."""


          def decode_segment(segment):
              if not SEGMENT.fullmatch(segment):
                  raise InvalidToken('segment is not base64url')
              try:
                  return base64.urlsafe_b64decode(segment + '=' * (-len(segment) % 4))
              except (binascii.Error, ValueError):
                  raise InvalidToken('segment is not base64url') from None


          def decode_object(segment):
              try:
                  value = json.loads(decode_segment(segment))
              except ValueError:
                  raise InvalidToken('segment is not JSON') from None
              if not isinstance(value, dict):
                  raise InvalidToken('segment is not a JSON object')
              return value


          def is_number(value):
              return isinstance(value, (int, float)) and not isinstance(value, bool)


          def validate_token(token, key, issuer, audience, clock, leeway=60):
              if not isinstance(token, str) or not token.isascii():
                  raise InvalidToken('token is not ASCII text')
              parts = token.split('.')
              if len(parts) != 3:
                  raise InvalidToken('expected header.payload.signature')
              header_b64, payload_b64, signature_b64 = parts

              # 1. Our configuration chooses the algorithm. The header can only agree with it.
              header = decode_object(header_b64)
              if header.get('alg') not in ALLOWED_ALGORITHMS:
                  raise InvalidToken('algorithm not allowed')

              # 2. Verify the MAC over the bytes exactly as received, before trusting any claim.
              signing_input = (header_b64 + '.' + payload_b64).encode('ascii')
              expected = hmac.new(key, signing_input, hashlib.sha256).digest()
              if not hmac.compare_digest(expected, decode_segment(signature_b64)):
                  raise InvalidToken('bad signature')

              # 3. Only now read and check the claims.
              claims = decode_object(payload_b64)
              if claims.get('iss') != issuer:
                  raise InvalidToken('wrong issuer')
              aud = claims.get('aud')
              audiences = [aud] if isinstance(aud, str) else aud if isinstance(aud, list) else []
              if audience not in audiences:
                  raise InvalidToken('token is not addressed to this service')

              now = clock()
              exp = claims.get('exp')
              if not is_number(exp) or now >= exp + leeway:
                  raise InvalidToken('expired, or no expiry')
              nbf = claims.get('nbf')
              if nbf is not None and (not is_number(nbf) or now < nbf - leeway):
                  raise InvalidToken('not valid yet')
              return claims


          def authorize(claims, required_scope, tenant_id):
              scope = claims.get('scope')
              if not isinstance(scope, str):
                  return False
              return required_scope in scope.split(' ')
        `,
      },
      {
        mistake: 'accepts any alg that looks like HMAC (case-insensitive \'HS\' prefix) while always verifying with SHA-256',
        code: code`
          import base64
          import binascii
          import hashlib
          import hmac
          import json
          import re

          ALLOWED_ALGORITHMS = {'HS256'}
          SEGMENT = re.compile('[A-Za-z0-9_-]*')


          class InvalidToken(Exception):
              """Raised for every token that must not be trusted."""


          def decode_segment(segment):
              if not SEGMENT.fullmatch(segment):
                  raise InvalidToken('segment is not base64url')
              try:
                  return base64.urlsafe_b64decode(segment + '=' * (-len(segment) % 4))
              except (binascii.Error, ValueError):
                  raise InvalidToken('segment is not base64url') from None


          def decode_object(segment):
              try:
                  value = json.loads(decode_segment(segment))
              except ValueError:
                  raise InvalidToken('segment is not JSON') from None
              if not isinstance(value, dict):
                  raise InvalidToken('segment is not a JSON object')
              return value


          def is_number(value):
              return isinstance(value, (int, float)) and not isinstance(value, bool)


          def validate_token(token, key, issuer, audience, clock, leeway=60):
              if not isinstance(token, str) or not token.isascii():
                  raise InvalidToken('token is not ASCII text')
              parts = token.split('.')
              if len(parts) != 3:
                  raise InvalidToken('expected header.payload.signature')
              header_b64, payload_b64, signature_b64 = parts

              # 1. Our configuration chooses the algorithm. The header can only agree with it.
              header = decode_object(header_b64)
              if not str(header.get('alg', '')).upper().startswith('HS'):
                  raise InvalidToken('algorithm not allowed')

              # 2. Verify the MAC over the bytes exactly as received, before trusting any claim.
              signing_input = (header_b64 + '.' + payload_b64).encode('ascii')
              expected = hmac.new(key, signing_input, hashlib.sha256).digest()
              if not hmac.compare_digest(expected, decode_segment(signature_b64)):
                  raise InvalidToken('bad signature')

              # 3. Only now read and check the claims.
              claims = decode_object(payload_b64)
              if claims.get('iss') != issuer:
                  raise InvalidToken('wrong issuer')
              aud = claims.get('aud')
              audiences = [aud] if isinstance(aud, str) else aud if isinstance(aud, list) else []
              if audience not in audiences:
                  raise InvalidToken('token is not addressed to this service')

              now = clock()
              exp = claims.get('exp')
              if not is_number(exp) or now >= exp + leeway:
                  raise InvalidToken('expired, or no expiry')
              nbf = claims.get('nbf')
              if nbf is not None and (not is_number(nbf) or now < nbf - leeway):
                  raise InvalidToken('not valid yet')
              return claims


          def authorize(claims, required_scope, tenant_id):
              scope = claims.get('scope')
              if not isinstance(scope, str):
                  return False
              return required_scope in scope.split(' ') and claims.get('tenant') == tenant_id
        `,
      },
      {
        mistake: 'tests a string aud as a substring, so a token for \'not-orders-api\' is accepted by \'orders-api\'',
        code: code`
          import base64
          import binascii
          import hashlib
          import hmac
          import json
          import re

          ALLOWED_ALGORITHMS = {'HS256'}
          SEGMENT = re.compile('[A-Za-z0-9_-]*')


          class InvalidToken(Exception):
              """Raised for every token that must not be trusted."""


          def decode_segment(segment):
              if not SEGMENT.fullmatch(segment):
                  raise InvalidToken('segment is not base64url')
              try:
                  return base64.urlsafe_b64decode(segment + '=' * (-len(segment) % 4))
              except (binascii.Error, ValueError):
                  raise InvalidToken('segment is not base64url') from None


          def decode_object(segment):
              try:
                  value = json.loads(decode_segment(segment))
              except ValueError:
                  raise InvalidToken('segment is not JSON') from None
              if not isinstance(value, dict):
                  raise InvalidToken('segment is not a JSON object')
              return value


          def is_number(value):
              return isinstance(value, (int, float)) and not isinstance(value, bool)


          def validate_token(token, key, issuer, audience, clock, leeway=60):
              if not isinstance(token, str) or not token.isascii():
                  raise InvalidToken('token is not ASCII text')
              parts = token.split('.')
              if len(parts) != 3:
                  raise InvalidToken('expected header.payload.signature')
              header_b64, payload_b64, signature_b64 = parts

              # 1. Our configuration chooses the algorithm. The header can only agree with it.
              header = decode_object(header_b64)
              if header.get('alg') not in ALLOWED_ALGORITHMS:
                  raise InvalidToken('algorithm not allowed')

              # 2. Verify the MAC over the bytes exactly as received, before trusting any claim.
              signing_input = (header_b64 + '.' + payload_b64).encode('ascii')
              expected = hmac.new(key, signing_input, hashlib.sha256).digest()
              if not hmac.compare_digest(expected, decode_segment(signature_b64)):
                  raise InvalidToken('bad signature')

              # 3. Only now read and check the claims.
              claims = decode_object(payload_b64)
              if claims.get('iss') != issuer:
                  raise InvalidToken('wrong issuer')
              aud = claims.get('aud')
              audiences = [aud] if isinstance(aud, str) else aud if isinstance(aud, list) else []
              if not any(isinstance(a, str) and audience in a for a in audiences):
                  raise InvalidToken('token is not addressed to this service')

              now = clock()
              exp = claims.get('exp')
              if not is_number(exp) or now >= exp + leeway:
                  raise InvalidToken('expired, or no expiry')
              nbf = claims.get('nbf')
              if nbf is not None and (not is_number(nbf) or now < nbf - leeway):
                  raise InvalidToken('not valid yet')
              return claims


          def authorize(claims, required_scope, tenant_id):
              scope = claims.get('scope')
              if not isinstance(scope, str):
                  return False
              return required_scope in scope.split(' ') and claims.get('tenant') == tenant_id
        `,
      },
      {
        mistake: 'keeps the first three segments and ignores the rest, so a token with extra segments is accepted',
        code: code`
          import base64
          import binascii
          import hashlib
          import hmac
          import json
          import re

          ALLOWED_ALGORITHMS = {'HS256'}
          SEGMENT = re.compile('[A-Za-z0-9_-]*')


          class InvalidToken(Exception):
              """Raised for every token that must not be trusted."""


          def decode_segment(segment):
              if not SEGMENT.fullmatch(segment):
                  raise InvalidToken('segment is not base64url')
              try:
                  return base64.urlsafe_b64decode(segment + '=' * (-len(segment) % 4))
              except (binascii.Error, ValueError):
                  raise InvalidToken('segment is not base64url') from None


          def decode_object(segment):
              try:
                  value = json.loads(decode_segment(segment))
              except ValueError:
                  raise InvalidToken('segment is not JSON') from None
              if not isinstance(value, dict):
                  raise InvalidToken('segment is not a JSON object')
              return value


          def is_number(value):
              return isinstance(value, (int, float)) and not isinstance(value, bool)


          def validate_token(token, key, issuer, audience, clock, leeway=60):
              if not isinstance(token, str) or not token.isascii():
                  raise InvalidToken('token is not ASCII text')
              parts = token.split('.')
              if len(parts) < 3:
                  raise InvalidToken('expected header.payload.signature')
              header_b64, payload_b64, signature_b64 = parts[:3]

              # 1. Our configuration chooses the algorithm. The header can only agree with it.
              header = decode_object(header_b64)
              if header.get('alg') not in ALLOWED_ALGORITHMS:
                  raise InvalidToken('algorithm not allowed')

              # 2. Verify the MAC over the bytes exactly as received, before trusting any claim.
              signing_input = (header_b64 + '.' + payload_b64).encode('ascii')
              expected = hmac.new(key, signing_input, hashlib.sha256).digest()
              if not hmac.compare_digest(expected, decode_segment(signature_b64)):
                  raise InvalidToken('bad signature')

              # 3. Only now read and check the claims.
              claims = decode_object(payload_b64)
              if claims.get('iss') != issuer:
                  raise InvalidToken('wrong issuer')
              aud = claims.get('aud')
              audiences = [aud] if isinstance(aud, str) else aud if isinstance(aud, list) else []
              if audience not in audiences:
                  raise InvalidToken('token is not addressed to this service')

              now = clock()
              exp = claims.get('exp')
              if not is_number(exp) or now >= exp + leeway:
                  raise InvalidToken('expired, or no expiry')
              nbf = claims.get('nbf')
              if nbf is not None and (not is_number(nbf) or now < nbf - leeway):
                  raise InvalidToken('not valid yet')
              return claims


          def authorize(claims, required_scope, tenant_id):
              scope = claims.get('scope')
              if not isinstance(scope, str):
                  return False
              return required_scope in scope.split(' ') and claims.get('tenant') == tenant_id
        `,
      },
    ],
  },
])
