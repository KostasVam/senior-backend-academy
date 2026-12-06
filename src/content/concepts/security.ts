import { defineConcepts } from '@/content/define'

export default defineConcepts('security', [
  {
    id: 'concept-security-token-roles',
    subtopic: 'identity-access',
    front: 'Access token, refresh token, ID token: who is each one for?',
    back: 'The access token is for the API (resource server) and authorizes calls. The refresh token goes only to the authorization server, to obtain new access tokens. The ID token is for the client and tells it who signed in; it must not be used to call APIs.',
    tags: ['oauth2', 'openid-connect', 'tokens'],
  },
  {
    id: 'concept-security-pkce',
    subtopic: 'identity-access',
    front: 'What does PKCE add to the authorization code flow?',
    back: 'The client sends a hash (`code_challenge`) of a random secret with the authorization request and reveals the secret (`code_verifier`) only at the token endpoint. An intercepted or injected authorization code cannot be redeemed without it.',
    tags: ['pkce', 'authorization-code-flow'],
  },
  {
    id: 'concept-security-rbac-abac',
    subtopic: 'identity-access',
    front: 'RBAC versus ABAC: what does each decide on, and when is RBAC not enough?',
    back: 'RBAC grants permissions through roles assigned to the user. ABAC evaluates attributes of the user, the resource and the context. Rules such as "only the owner", "only the same tenant" or "only below a limit" depend on the resource, so roles alone cannot express them.',
    tags: ['rbac', 'abac', 'authorization'],
  },
  {
    id: 'concept-security-salt-vs-work-factor',
    subtopic: 'cryptography-secrets',
    front: 'In password storage, what does the salt do and what does the work factor do?',
    back: 'The salt makes every hash unique: no precomputed tables, no attacking all users with one guess. The work factor (Argon2id, bcrypt) makes each guess slow and costly. A salted fast hash such as SHA-256 has the first property and lacks the second.',
    tags: ['password-hashing', 'salt', 'argon2'],
  },
  {
    id: 'concept-security-totp-replay',
    subtopic: 'cryptography-secrets',
    front: 'A TOTP code stays valid for its whole time step. How does the server stop a captured code from being used again?',
    back: 'It records the last accepted time step per user and rejects any code for that step or an earlier one, so each code works once. This does not help against real-time phishing, where the attacker relays the code before the user\'s own use.',
    tags: ['totp', 'replay-attack', 'mfa'],
  },
  {
    id: 'concept-security-cors-is-not-a-defence',
    subtopic: 'application-attacks',
    front: 'What does CORS do, and what does it not protect against?',
    back: 'It lets a server relax the browser\'s same-origin policy so that scripts from chosen origins may read its responses. It does not stop requests from being sent, so it is no CSRF defence, and non-browser clients ignore it entirely.',
    tags: ['cors', 'same-origin-policy', 'csrf'],
  },
])
