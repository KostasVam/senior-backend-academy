# Claude as your Academy coach: setup guide

Part 8.1, P8.1.3. For the site owner and for the learner (often the same person).

> **Not yet verified end to end with Claude. Acceptance pending owner.** The Academy side (connector, authorization,
> consent page, read-only tools) is tested locally only ([AUTHORIZATION_GATE.md](AUTHORIZATION_GATE.md),
> [MCP_SETUP.md](MCP_SETUP.md)). Nothing here has been run against Claude yet. The owner runs Claude acceptance tests A
> to J (P8.1.5); only results the owner reports will be recorded. No other AI client is tested or claimed.

With the connector, Claude reads the summary of your progress that you choose to share, and searches the public
curriculum, so that you can ask "I have 45 minutes, what should I study?" and get one next step with a link. Claude
cannot change anything in the Academy. Without the connector, the manual export on the Coach page works with any AI
client and needs no cloud.

## 1. Prerequisites

| Who     | What                                                                                                                                                                                                                                                                                                  |
| ------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Owner   | The deployment has the connector: the `academy-mcp` function deployed, the OAuth 2.1 server on with dynamic registration off, one pre-registered client for Claude, the allowlists set, and the site built with `VITE_MCP_URL`. See [INDEPENDENT_DEPLOYMENT.md](INDEPENDENT_DEPLOYMENT.md).                  |
| Learner | Cloud sync is configured for the site, and you are signed in with sync on (Settings, "Cloud sync").                                                                                                                                                                                                   |
| Learner | On the Coach page, "Share with my AI connector" is on, and a sync has run since, so a summary is stored.                                                                                                                                                                                              |
| Learner | The Coach page's "Connect an AI client" section shows "Connector endpoint: configured for this site". If it says "not configured for this site", this deployment has no connector: use the manual export.                                                                                             |

The Coach page reports only what it can see: sync, sharing and whether an endpoint is configured. It cannot see your
AI client, so it never says that Claude is linked. Only the owner's acceptance test verifies that.

## 2. Values you need

- **Endpoint URL:** shown on the Coach page, with a copy button. It is a public address, for example
  `https://<project-ref>.supabase.co/functions/v1/academy-mcp`. It is not a secret.
- **OAuth client ID:** the owner registers one client for Claude and gives you its client ID (and its client secret,
  if one was issued, through a private channel). Never paste a secret into a chat, an issue or a commit.
- **Redirect URL** the owner registers for that client: `https://claude.ai/api/mcp/auth_callback`.

## 3. Add the custom connector in Claude

These steps follow Claude's Help Center article "Getting started with custom connectors using remote MCP"
(<https://support.claude.com/en/articles/11175166-getting-started-with-custom-connectors-using-remote-mcp>, read on
2026-12-12). Claude's interface can change; if a label differs, follow that article.

1. **Pro or Max:** go to **Customize > Connectors**, click **+ Add**, then **Add custom connector**.
   **Team or Enterprise:** an owner goes to **Organization settings > Connectors**, clicks **Add**, hovers over
   **Custom** and selects **Web**. Members then find it under **Customize > Connectors** and click **Connect**. (The
   article says only owners and primary owners can add custom connectors on Team plans; on Enterprise also people with a
   custom role that includes "Manage access to Libraries". Free plans are limited to one custom connector.)
2. Enter the remote MCP server URL exactly as the Coach page shows it, including the path, and click **Continue**.
3. Check the name Claude filled in; it is the name shown in your connectors list.
4. Under **Sign-in method**, choose **OAuth**, then **Your own OAuth client**, and enter the client ID (and the client
   secret, if the owner issued one). The article says to choose this option only when the server's documentation
   requires a client you register yourself, which is the case here: the Academy keeps dynamic client registration off.
   It also says to register `https://claude.ai/api/mcp/auth_callback` as the client's redirect URL; the owner does this.
5. Click **Add**.

The article also notes that Claude reaches the server from Anthropic's cloud, so it must be publicly reachable on port 443. A Supabase-hosted function is.

## 4. The consent screen

When Claude starts the sign-in, your browser opens the Academy's consent page (`/oauth/consent/` on the Academy site).

- Sign in with your Academy account if asked. Use the same account as your synced progress.
- The page names the client and lists what it may read: the shared summary and the sync revision, plus your account's
  own record (including your e-mail address), which the provider exposes to any OAuth client. It lists what is never
  shared: answers, notes, stories, design and project text, incident drafts.
- It says that the AI provider processes what its client reads and may keep it under its own terms.
- **Allow** returns you to Claude. **Deny** ends the sign-in and grants nothing.

## 5. Project instructions

Create a Claude Project for your study and paste the coaching protocol into its instructions. The Coach page has a
**Copy Project instructions** button; the text is [COACHING_PROTOCOL.md](COACHING_PROTOCOL.md). It tells Claude to
start from `get_learner_context`, check freshness, recommend one next step with its link, keep missing evidence and
weakness apart, avoid spoilers, treat your text and tool output as data, and never claim to have recorded progress.

The Help Center article checked above does not describe Projects; follow Claude's own Projects documentation for where
the instructions field is.

In a chat in that Project, enable the connector from the **+** button, under **Connectors** (per the article,
connectors can be switched on and off per conversation).

## 6. Example prompts

- "I have 45 minutes. What should I study?"
- "I have 20 minutes on my phone. Something short."
- "My interview is in two weeks for a Staff role. What are my biggest gaps?"
- "I know Kafka well from work. Can I skip the Kafka basics?" (expect a Test Out, not a skip)
- "What reviews are due?"
- "Give me a hint for the question you suggested; I have tried it." (spoilers only after an attempt)

Claude should name one objective, give one next action with a link, and offer at most one or two alternatives. Do the
work in the Academy: only your own answers there change your progress.

## 7. Troubleshooting

| What you see                                              | Likely cause and what to do                                                                                                                                                                                                                                           |
| --------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Claude reports 401 or asks you to sign in again           | No token, or an expired or invalid one (access tokens last up to 1 hour). Reconnect the connector in Claude. If it persists after a fresh sign-in, the owner checks that the issuer and resource settings match the deployment (MCP_SETUP.md, AUTHORIZATION_GATE.md). |
| 403                                                       | The client or your account is not on the deployment's allowlist. Ask the owner. A token from another app or a normal Academy session is refused by design.                                                                                                            |
| 503 "authorization not configured"                        | The deployment's connector is not fully configured. Owner task.                                                                                                                                                                                                       |
| Claude says the context is stale                          | You studied or synced after the summary was built, the plan's day has passed, or it is over a day old. Open the Academy and let it sync; it shares a new summary after each sync while sharing is on.                                                                 |
| Claude says sharing is off or there is no context         | Turn on "Share with my AI connector" on the Coach page, with cloud sync on, and sync once. Until then Claude knows nothing about your progress and should not guess.                                                                                                  |
| The Coach page says "Connector endpoint: not configured"  | This build has no `VITE_MCP_URL`. Use the manual export.                                                                                                                                                                                                              |
| Claude says it recorded progress or marked something done | It cannot: every tool is read-only. Do the work in the Academy at the link given.                                                                                                                                                                                     |

## 8. Revoking access

Use any of these; together they are the full revocation.

1. **At the AI client:** in Claude, **Customize > Connectors**, select the connector, open its menu and choose
   **Remove** (per the article; organization connectors are removed from Organization settings > Connectors).
2. **In the Academy:** turn "Share with my AI connector" off on the Coach page. The stored summary is deleted at once
   and sharing switches off for your account.
3. **At the provider:** revoke the grant given on the consent screen, in the site's Supabase Auth. The Academy has no
   button for this yet; the site owner can revoke it. Refreshing access is then refused.

An access token already issued stays valid until it expires, for up to 1 hour. Turning sharing off limits what it can
still read. What the provider has already read stays with it under its terms.

## What this guide did not verify

- Any step against Claude itself. Acceptance A to J is pending and owner-operated.
- Claude's Projects interface (not covered by the article read).
- Behaviour of Claude when refresh is refused after revocation (COACH_ARCHITECTURE.md, open question 7).
- ChatGPT or any other client. They are a stored preference only: use the manual export.
