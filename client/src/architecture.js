// Hand-authored "Architecture" tab content — a narrative explanation, a
// step-by-step breakdown, and a Mermaid sequence diagram — per flow. Only
// flows with an entry here show the Architecture tab (see Chat.jsx).
//
// Diagram convention: the agent IS the app the user signs into. It is the
// confidential OAuth client — it redirects the browser to Okta, receives the
// authorization code at its own /callback, redeems it, and holds every token
// server-side in the session. The user's browser only ever carries redirects,
// never a token. Each diagram is drawn so that whoever holds a credential is
// the same participant who uses it on the next line — no undrawn hand-offs.
export const ARCHITECTURE = {
  xaa: {
    summary:
      'The agent acts on behalf of a signed-in human. The user opens the agent app, which is itself the OIDC client: it redirects the browser to Okta, receives the authorization code back at its own /callback, and redeems it for the user’s ID token (private_key_jwt — no client secret exists anywhere). The token lands in the agent, not in the browser. The agent then exchanges that ID token for an Identity Assertion Authorization Grant (id-JAG) — a token that asserts "this agent is acting for this user" — and redeems the id-JAG for a resource-scoped access token at the resource’s own authorization server. The inventory MCP validates that access token’s signature and scope before answering.',
    steps: [
      {
        id: 'T0',
        title: 'Authorization Request',
        from: 'User (browser)',
        to: 'Okta (IdP)',
        description: 'The user opens the agent app and the agent redirects the browser to /authorize with response_type=code, PKCE (S256), state and nonce. This leg is a front-channel browser redirect rather than a call the agent makes itself, so the response shown is the 302 Okta sends back to redirect_uri once the user has authenticated — carrying the authorization code that T1 redeems.',
      },
      {
        id: 'T1',
        title: 'User Login',
        from: 'Agent',
        to: 'Okta (IdP)',
        description: 'The agent’s own back-channel POST to /token, redeeming the code from T0 — authenticated with a signed private_key_jwt client assertion. The resulting id_token is stored in the agent’s server-side session; the browser never sees it.',
      },
      {
        id: 'T2',
        title: 'ID-JAG Request for Inventory MCP',
        from: 'Agent',
        to: 'Okta (IdP)',
        description: 'RFC 8693 token-exchange: subject_token = the user’s id_token from T1, requested_token_type = id-JAG. Authenticated as the agent client via private_key_jwt.',
      },
      {
        id: 'T3',
        title: 'Access Token Request',
        from: 'Agent',
        to: 'Resource Auth Server',
        description: 'RFC 7523 JWT-Bearer grant: assertion = the id-JAG from T2. Authenticated as the same agent client_id, same private_key_jwt cert — the resource auth server must recognize this exact client.',
      },
      {
        id: 'T4',
        title: 'MCP Tool Call',
        from: 'Agent',
        to: 'Inventory MCP',
        description: 'The access token from T3 is presented as a Bearer token. The MCP independently verifies the token’s signature (JWKS) and required scope before running the tool.',
      },
    ],
    diagram: `sequenceDiagram
    participant U as User (browser)
    participant A as Agent (OIDC client)
    participant IdP as Okta (IdP)
    participant R as Resource Auth Server
    participant M as Inventory MCP

    U->>A: Open the agent app, start the flow
    A-->>U: Redirect to Okta /authorize (code + PKCE)
    U->>IdP: T0 GET /authorize, then authenticate
    IdP-->>U: T0 302 to agent /callback with code
    U->>A: GET /callback with code
    A->>IdP: T1 POST /token (code + verifier + private_key_jwt)
    IdP-->>A: id_token (held in the agent session)
    A->>IdP: T2 Token Exchange (subject: id_token)
    IdP-->>A: id-JAG
    A->>R: T3 JWT-Bearer (assertion: id-JAG)
    R-->>A: Access Token
    A->>M: T4 Tool call (Bearer Access Token)
    M-->>A: Validated response
    A-->>U: Answer rendered in the agent UI`,
  },

  'xaa-webapp': {
    summary:
      'A variant of Cross-App Access where the subject of the exchange isn’t the agent’s primary login. The agent signs the user in using a *second*, separate OIDC client registration — a confidential web app authenticated with a client secret instead of private_key_jwt — and that client’s /authorize call carries a resource indicator (RFC 8707). The agent redeems the code with its web-app credentials and keeps the resulting ACCESS token (not an id_token); that access token becomes the subject_token for the id-JAG exchange, which the agent performs back under its own private_key_jwt identity. Everything downstream — id-JAG → resource access token → validated MCP call — is identical to the plain Cross-App Access flow.',
    steps: [
      {
        id: 'T0',
        title: 'Authorization Request',
        from: 'User (browser)',
        to: 'Okta (IdP)',
        description: 'The same front-channel /authorize redirect as the plain flow, but issued by the agent’s *second* client registration and carrying a resource parameter (RFC 8707) naming the downstream API — that indicator is what makes T1 return a resource-scoped access token instead of a plain id_token. The response shown is the 302 back to /webapp/callback with the code.',
      },
      {
        id: 'T1',
        title: 'Web App Login',
        from: 'Web App',
        to: 'Okta (IdP)',
        description: 'The web app redeems the T0 code at /webapp/callback with its client secret. Because /authorize carried resource = the agent, the access_token it gets back has the agent as its audience. The web app hands that access_token (not an id_token) to the agent.',
      },
      {
        id: 'T2',
        title: 'ID-JAG Request for Inventory MCP',
        from: 'Agent',
        to: 'Okta (IdP)',
        description: 'RFC 8693 token-exchange: subject_token = the web-app client’s access_token (not an id_token), requested_token_type = id-JAG. Here the agent switches back to its own client identity and authenticates with private_key_jwt.',
      },
      {
        id: 'T3',
        title: 'Access Token Request',
        from: 'Agent',
        to: 'Resource Auth Server',
        description: 'RFC 7523 JWT-Bearer grant: assertion = the id-JAG from T2 — identical mechanics to the plain Cross-App Access flow’s T3.',
      },
      {
        id: 'T4',
        title: 'MCP Tool Call',
        from: 'Agent',
        to: 'Inventory MCP',
        description: 'Same validated Bearer-token call as the plain flow — the MCP can’t tell (and doesn’t need to know) that the subject token was an access token from a web-app client instead of an id_token from the primary login.',
      },
    ],
    diagram: `sequenceDiagram
    participant U as User (browser)
    participant W as Web App (own OIDC client)
    participant A as Agent (own client_id + key)
    participant IdP as Okta (IdP)
    participant R as Resource Auth Server
    participant M as Inventory MCP

    Note over W: The user signs in to the web app, which asks for<br/>a token whose audience is the agent (resource param)
    U->>W: Open the web app, sign in
    W-->>U: Redirect to Okta /authorize (web-app client + resource = agent)
    U->>IdP: T0 GET /authorize, then authenticate
    IdP-->>U: T0 302 to /webapp/callback with code
    U->>W: GET /webapp/callback with code
    W->>IdP: T1 POST /token (code + client_secret)
    IdP-->>W: access_token (audience = the agent)
    W->>A: Hand the access_token to the agent
    A->>IdP: T2 Token Exchange (subject: access_token, agent private_key_jwt)
    IdP-->>A: id-JAG
    A->>R: T3 JWT-Bearer (assertion: id-JAG)
    R-->>A: Access Token
    A->>M: T4 Tool call (Bearer Access Token)
    M-->>A: Validated response
    A-->>U: Answer rendered in the agent UI`,
  },

  'xaa-webapp-api': {
    summary:
      'A variant of Cross-App Access where the subject of the exchange isn’t the agent’s primary login. The agent signs the user in using a *second*, separate OIDC client registration — a confidential web app authenticated with a client secret instead of private_key_jwt — and that client’s /authorize call carries a resource indicator (RFC 8707). The agent redeems the code with its web-app credentials and keeps the resulting ACCESS token (not an id_token); that access token becomes the subject_token for the id-JAG exchange, which the agent performs back under its own private_key_jwt identity. Everything downstream — id-JAG → resource access token → validated MCP call — is identical to the plain Cross-App Access flow. Only the last hop differs from the MCP version: the access token is sent as an OAuth Bearer token to a REST API, which validates it like any resource server (signature, issuer, required scopes).',
    steps: [
      {
        id: 'T0',
        title: 'Authorization Request',
        from: 'User (browser)',
        to: 'Okta (IdP)',
        description: 'The same front-channel /authorize redirect as the plain flow, but issued by the agent’s *second* client registration and carrying a resource parameter (RFC 8707) naming the downstream API — that indicator is what makes T1 return a resource-scoped access token instead of a plain id_token. The response shown is the 302 back to /webapp/callback with the code.',
      },
      {
        id: 'T1',
        title: 'Web App Login',
        from: 'Web App',
        to: 'Okta (IdP)',
        description: 'The web app redeems the T0 code at /webapp/callback with its client secret. Because /authorize carried resource = the agent, the access_token it gets back has the agent as its audience. The web app hands that access_token (not an id_token) to the agent.',
      },
      {
        id: 'T2',
        title: 'ID-JAG Request for Inventory MCP',
        from: 'Agent',
        to: 'Okta (IdP)',
        description: 'RFC 8693 token-exchange: subject_token = the web-app client’s access_token (not an id_token), requested_token_type = id-JAG. Here the agent switches back to its own client identity and authenticates with private_key_jwt.',
      },
      {
        id: 'T3',
        title: 'Access Token Request',
        from: 'Agent',
        to: 'Resource Auth Server',
        description: 'RFC 7523 JWT-Bearer grant: assertion = the id-JAG from T2 — identical mechanics to the plain Cross-App Access flow’s T3.',
      },
      {
        id: 'T4',
        title: 'API Call (OAuth Bearer)',
        from: 'Agent',
        to: 'Inventory API',
        description: 'GET /v1/inventory (or /v1/shipments) on the Inventory REST API with Authorization: Bearer <T3 access token>. The API verifies the token against the resource auth server’s JWKS and checks the required scope before returning data — no password anywhere.',
      },
    ],
    diagram: `sequenceDiagram
    participant U as User (browser)
    participant W as Web App (own OIDC client)
    participant A as Agent (own client_id + key)
    participant IdP as Okta (IdP)
    participant R as Resource Auth Server
    participant M as Inventory API

    Note over W: The user signs in to the web app, which asks for<br/>a token whose audience is the agent (resource param)
    U->>W: Open the web app, sign in
    W-->>U: Redirect to Okta /authorize (web-app client + resource = agent)
    U->>IdP: T0 GET /authorize, then authenticate
    IdP-->>U: T0 302 to /webapp/callback with code
    U->>W: GET /webapp/callback with code
    W->>IdP: T1 POST /token (code + client_secret)
    IdP-->>W: access_token (audience = the agent)
    W->>A: Hand the access_token to the agent
    A->>IdP: T2 Token Exchange (subject: access_token, agent private_key_jwt)
    IdP-->>A: id-JAG
    A->>R: T3 JWT-Bearer (assertion: id-JAG)
    R-->>A: Access Token
    A->>M: T4 GET /v1/inventory (Bearer Access Token)
    M-->>A: JSON response (token validated)
    A-->>U: Answer rendered in the agent UI`,
  },

  'hi-saml': {
    summary:
      'SAML replaces the OIDC login as the source of the user’s identity. The user launches the agent from their Okta dashboard, Okta returns an auto-submitting form, and the browser POSTs a SAML assertion straight to the agent’s Assertion Consumer Service — there is no authorization code and no agent-initiated redirect at all. The assertion lands in the agent’s session, and from there the agent runs its own two-hop exchange: the SAML assertion becomes a refresh token, and the refresh token becomes an id-JAG, before falling into the same jwt-bearer redemption and MCP call as the other Cross-App Access flows. A dedicated agent client_id (separate from AGENT_CLIENT_ID, same signing cert) mints and redeems that id-JAG.',
    steps: [
      {
        id: 'T1',
        title: 'SAML SSO (IdP-Initiated)',
        from: 'User (browser)',
        to: 'Agent (SP / ACS)',
        description: 'The user clicks the agent tile in Okta; Okta returns an auto-POST form and the browser submits the SAMLResponse to the agent’s Assertion Consumer Service. The agent never initiates this leg — and the assertion is delivered to the agent, not held by the user.',
      },
      {
        id: 'T2',
        title: 'Refresh Token Request (SAML assertion)',
        from: 'Agent',
        to: 'Okta (IdP)',
        description: 'Token-exchange: subject_token = the SAML assertion (subject_token_type=saml2), requested_token_type = refresh_token, scope = openid offline_access.',
      },
      {
        id: 'T3',
        title: 'ID-JAG Request for Inventory MCP',
        from: 'Agent',
        to: 'Okta (IdP)',
        description: 'Token-exchange: subject_token_type = refresh_token, requested_token_type = id-JAG, audience = the resource authorization server.',
      },
      {
        id: 'T4',
        title: 'Access Token Request',
        from: 'Agent',
        to: 'Resource Auth Server',
        description: 'JWT-Bearer grant redeeming the id-JAG — authenticated as the same dedicated SAML agent client_id that minted it.',
      },
      {
        id: 'T5',
        title: 'MCP Tool Call',
        from: 'Agent',
        to: 'Inventory MCP',
        description: 'Validated Bearer-token call, identical mechanics to the other Cross-App Access flows.',
      },
    ],
    diagram: `sequenceDiagram
    participant U as User (browser)
    participant A as Agent (SAML SP)
    participant IdP as Okta (IdP)
    participant R as Resource Auth Server
    participant M as Inventory MCP

    U->>IdP: Click the agent tile in Okta (IdP-initiated SSO)
    IdP-->>U: Auto-POST form carrying the SAMLResponse
    U->>A: T1 POST SAMLResponse to the agent ACS
    A-->>U: Agent UI (assertion held in the agent session)
    A->>IdP: T2 Token Exchange (subject: saml2 assertion)
    IdP-->>A: refresh_token
    A->>IdP: T3 Token Exchange (subject: refresh_token)
    IdP-->>A: id-JAG
    A->>R: T4 JWT-Bearer (assertion: id-JAG)
    R-->>A: Access Token
    A->>M: T5 Tool call (Bearer Access Token)
    M-->>A: Validated response
    A-->>U: Answer rendered in the agent UI`,
  },

  secrets: {
    summary:
      'The user signs into the agent exactly as in Cross-App Access, so the agent again ends up holding the user’s ID token. But instead of minting an id-JAG for a resource authorization server, the agent exchanges that ID token directly for a vaulted secret stored in Okta Privileged Access — a much shorter chain, with no resource auth server and no id-JAG involved at all. The returned username/password are presented to the Inventory REST API as plain HTTP Basic credentials, which the API checks against its own configured pair.',
    steps: [
      {
        id: 'T0',
        title: 'Authorization Request',
        from: 'User (browser)',
        to: 'Okta (IdP)',
        description: 'The agent redirects the browser to /authorize with response_type=code, PKCE (S256), state and nonce. A front-channel redirect rather than a call the agent makes itself, so the response shown is the 302 back to the agent’s /callback carrying the code — identical to the plain Cross-App Access flow’s T0.',
      },
      {
        id: 'T1',
        title: 'User Login',
        from: 'Agent',
        to: 'Okta (IdP)',
        description: 'The agent POSTs the T0 code to /token with a private_key_jwt assertion. The id_token is stored in the agent’s session — identical to the plain Cross-App Access flow’s T1.',
      },
      {
        id: 'T2',
        title: 'Retrieve Vaulted Secret',
        from: 'Agent',
        to: 'Okta Org Server',
        description: 'Token-exchange: subject_token = id_token, requested_token_type = vaulted-secret, resource = the PAM secret ORN. Must hit the ORG token endpoint, never a custom auth server.',
      },
      {
        id: 'T3',
        title: 'API Call (HTTP Basic)',
        from: 'Agent',
        to: 'Inventory API',
        description: 'GET /api/inventory/v1/inventory (or /v1/shipments) with the retrieved username/password as HTTP Basic credentials — no bearer token, no signature to verify, just a direct credential match at the API.',
      },
    ],
    diagram: `sequenceDiagram
    participant U as User (browser)
    participant A as Agent (OIDC client)
    participant IdP as Okta (IdP / Org Server)
    participant M as Inventory API

    U->>A: Open the agent app, start the flow
    A-->>U: Redirect to Okta /authorize (code + PKCE)
    U->>IdP: T0 GET /authorize, then authenticate
    IdP-->>U: T0 302 to agent /callback with code
    U->>A: GET /callback with code
    A->>IdP: T1 POST /token (code + verifier + private_key_jwt)
    IdP-->>A: id_token (held in the agent session)
    A->>IdP: T2 Token Exchange (subject: id_token) for vaulted-secret
    IdP-->>A: vaulted secret (username / password)
    A->>M: T3 GET /v1/inventory (HTTP Basic auth)
    M-->>A: JSON response (credentials matched)
    A-->>U: Answer rendered in the agent UI`,
  },

  'service-account': {
    summary:
      'Structurally identical to the Secrets flow — same login into the agent, same org-token-endpoint exchange, same HTTP Basic API call — but the credential retrieved is a managed service-account username/password instead of an arbitrary vaulted secret. This is the pattern for giving an agent access to legacy systems that only understand username/password, without ever storing that password in the agent itself.',
    steps: [
      {
        id: 'T0',
        title: 'Authorization Request',
        from: 'User (browser)',
        to: 'Okta (IdP)',
        description: 'The agent redirects the browser to /authorize with response_type=code, PKCE (S256), state and nonce. A front-channel redirect rather than a call the agent makes itself, so the response shown is the 302 back to the agent’s /callback carrying the code — identical to the plain Cross-App Access flow’s T0.',
      },
      {
        id: 'T1',
        title: 'User Login',
        from: 'Agent',
        to: 'Okta (IdP)',
        description: 'The agent POSTs the T0 code to /token with a private_key_jwt assertion. The id_token is stored in the agent’s session — identical to the plain Cross-App Access flow’s T1.',
      },
      {
        id: 'T2',
        title: 'Retrieve Service Account',
        from: 'Agent',
        to: 'Okta Org Server',
        description: 'Token-exchange: subject_token = id_token, requested_token_type = service-account, resource = the service-account ORN. Same org-token-endpoint constraint as the Secrets flow.',
      },
      {
        id: 'T3',
        title: 'API Call (HTTP Basic)',
        from: 'Agent',
        to: 'Inventory API',
        description: 'GET /api/inventory/v1/inventory (or /v1/shipments) with the retrieved service-account username/password as HTTP Basic credentials.',
      },
    ],
    diagram: `sequenceDiagram
    participant U as User (browser)
    participant A as Agent (OIDC client)
    participant IdP as Okta (IdP / Org Server)
    participant M as Inventory API

    U->>A: Open the agent app, start the flow
    A-->>U: Redirect to Okta /authorize (code + PKCE)
    U->>IdP: T0 GET /authorize, then authenticate
    IdP-->>U: T0 302 to agent /callback with code
    U->>A: GET /callback with code
    A->>IdP: T1 POST /token (code + verifier + private_key_jwt)
    IdP-->>A: id_token (held in the agent session)
    A->>IdP: T2 Token Exchange (subject: id_token) for service-account
    IdP-->>A: service account credentials (username / password)
    A->>M: T3 GET /v1/inventory (HTTP Basic auth)
    M-->>A: JSON response (credentials matched)
    A-->>U: Answer rendered in the agent UI`,
  },

  'client-credentials': {
    summary:
      'The "NHI" counterpart to Cross-App Access: there is no user and no browser. A scheduled run kicks off a headless service app, which authenticates itself with client_credentials (private_key_jwt) to get its own access token. That token is handed to the agent — a separate registered client identity in the same process — which presents it as the subject of the exact same token-exchange → jwt-bearer → MCP chain used by the human-driven flow. The only difference from "HI - Cross-App Access" is what is sitting in the subject_token: a service token instead of a user’s id_token.',
    steps: [
      {
        id: 'T1',
        title: 'Service App Token Request',
        from: 'Service App',
        to: 'Service Auth Server',
        description: 'private_key_jwt client_credentials grant. No user, no browser redirect — the service app authenticates purely with its own signing key, and the resulting access token is handed straight to the agent.',
      },
      {
        id: 'T2',
        title: 'ID-JAG Request for Inventory MCP',
        from: 'Agent',
        to: 'Okta (IdP)',
        description: 'subject_token = the service app’s access_token, subject_token_type = access_token, requested_token_type = id-JAG. Authenticated as the agent client — a different registered identity than the service app that obtained T1’s token.',
      },
      {
        id: 'T3',
        title: 'Access Token Request',
        from: 'Agent',
        to: 'Resource Auth Server',
        description: 'JWT-Bearer grant redeeming the id-JAG — identical mechanics to the plain Cross-App Access flow’s T3.',
      },
      {
        id: 'T4',
        title: 'MCP Tool Call',
        from: 'Agent',
        to: 'Inventory MCP',
        description: 'Validated Bearer-token call — the MCP can’t tell the subject was a service identity rather than a human.',
      },
    ],
    diagram: `sequenceDiagram
    participant Sch as Scheduler / Chat trigger
    participant S as Service App (own client_id + key)
    participant SAuth as Service Auth Server
    participant A as Agent (own client_id + key)
    participant IdP as Okta (IdP)
    participant R as Resource Auth Server
    participant M as Inventory MCP

    Note over S,A: Two registered client identities in one process —<br/>no user and no browser anywhere in this flow
    Sch->>S: Autonomous run starts
    S->>SAuth: T1 Client Credentials (private_key_jwt)
    SAuth-->>S: service access_token
    S->>A: Hand the service access_token to the agent
    A->>IdP: T2 Token Exchange (subject: service access_token)
    IdP-->>A: id-JAG
    A->>R: T3 JWT-Bearer (assertion: id-JAG)
    R-->>A: Access Token
    A->>M: T4 Tool call (Bearer Access Token)
    M-->>A: Validated response
    A-->>Sch: Result reported back to the run`,
  },

  'client-credentials-api': {
    summary:
      'The "NHI" counterpart to Cross-App Access: there is no user and no browser. A scheduled run kicks off a headless service app, which authenticates itself with client_credentials (private_key_jwt) to get its own access token. That token is handed to the agent — a separate registered client identity in the same process — which presents it as the subject of the exact same token-exchange → jwt-bearer → MCP chain used by the human-driven flow. The only difference from "HI - Cross-App Access" is what is sitting in the subject_token: a service token instead of a user’s id_token. Only the last hop differs from the MCP version: the access token is sent as an OAuth Bearer token to a REST API, which validates it like any resource server (signature, issuer, required scopes).',
    steps: [
      {
        id: 'T1',
        title: 'Service App Token Request',
        from: 'Service App',
        to: 'Service Auth Server',
        description: 'private_key_jwt client_credentials grant. No user, no browser redirect — the service app authenticates purely with its own signing key, and the resulting access token is handed straight to the agent.',
      },
      {
        id: 'T2',
        title: 'ID-JAG Request for Inventory MCP',
        from: 'Agent',
        to: 'Okta (IdP)',
        description: 'subject_token = the service app’s access_token, subject_token_type = access_token, requested_token_type = id-JAG. Authenticated as the agent client — a different registered identity than the service app that obtained T1’s token.',
      },
      {
        id: 'T3',
        title: 'Access Token Request',
        from: 'Agent',
        to: 'Resource Auth Server',
        description: 'JWT-Bearer grant redeeming the id-JAG — identical mechanics to the plain Cross-App Access flow’s T3.',
      },
      {
        id: 'T4',
        title: 'API Call (OAuth Bearer)',
        from: 'Agent',
        to: 'Inventory API',
        description: 'GET /v1/inventory (or /v1/shipments) on the Inventory REST API with Authorization: Bearer <T3 access token>. The API verifies the token against the resource auth server’s JWKS and checks the required scope before returning data — no password anywhere.',
      },
    ],
    diagram: `sequenceDiagram
    participant Sch as Scheduler / Chat trigger
    participant S as Service App (own client_id + key)
    participant SAuth as Service Auth Server
    participant A as Agent (own client_id + key)
    participant IdP as Okta (IdP)
    participant R as Resource Auth Server
    participant M as Inventory API

    Note over S,A: Two registered client identities in one process —<br/>no user and no browser anywhere in this flow
    Sch->>S: Autonomous run starts
    S->>SAuth: T1 Client Credentials (private_key_jwt)
    SAuth-->>S: service access_token
    S->>A: Hand the service access_token to the agent
    A->>IdP: T2 Token Exchange (subject: service access_token)
    IdP-->>A: id-JAG
    A->>R: T3 JWT-Bearer (assertion: id-JAG)
    R-->>A: Access Token
    A->>M: T4 GET /v1/inventory (Bearer Access Token)
    M-->>A: JSON response (token validated)
    A-->>Sch: Result reported back to the run`,
  },

  'nhi-secrets': {
    summary:
      'The NHI counterpart to HI - Secrets. There is no user and no browser: a headless service app authenticates with client_credentials (private_key_jwt) and hands its access token to the agent. The agent exchanges that service token at the Okta org server for a vaulted secret held in Okta Privileged Access, exactly as the HI flow exchanges the user’s ID token. The returned username/password are presented to the Inventory REST API as HTTP Basic credentials. The only difference from HI - Secrets is the first step: a service app token instead of a user login.',
    steps: [
      {
        id: 'T1',
        title: 'Service App Token Request',
        from: 'Service App',
        to: 'Service Auth Server',
        description: 'private_key_jwt client_credentials grant. No user, no browser redirect — the service app authenticates purely with its own signing key, and the resulting access token is handed straight to the agent.',
      },
      {
        id: 'T2',
        title: 'Retrieve Vaulted Secret',
        from: 'Agent',
        to: 'Okta Org Server',
        description: 'Token-exchange: subject_token = the service app’s access_token, subject_token_type = access_token, requested_token_type = vaulted-secret, resource = the PAM secret ORN (NHI_SECRETS_RESOURCE, else SECRETS_RESOURCE). Must hit the ORG token endpoint, never a custom auth server.',
      },
      {
        id: 'T3',
        title: 'API Call (HTTP Basic)',
        from: 'Agent',
        to: 'Inventory API',
        description: 'GET /api/inventory/v1/inventory (or /v1/shipments) with the retrieved username/password as HTTP Basic credentials — no bearer token, no signature to verify, just a direct credential match at the API.',
      },
    ],
    diagram: `sequenceDiagram
    participant Sch as Scheduler / Chat trigger
    participant S as Service App (own client_id + key)
    participant SAuth as Service Auth Server
    participant A as Agent (own client_id + key)
    participant Org as Okta Org Server (OPA vault)
    participant M as Inventory API

    Note over S,A: No user and no browser anywhere in this flow
    Sch->>S: Autonomous run starts
    S->>SAuth: T1 Client Credentials (private_key_jwt)
    SAuth-->>S: service access_token
    S->>A: Hand the service access_token to the agent
    A->>Org: T2 Token Exchange (subject: service access_token) for vaulted-secret
    Org-->>A: vaulted secret (username / password)
    A->>M: T3 GET /v1/inventory (HTTP Basic auth)
    M-->>A: JSON response (credentials matched)
    A-->>Sch: Result reported back to the run`,
  },

  'nhi-service-account': {
    summary:
      'The NHI counterpart to HI - Service Accounts. A headless service app authenticates with client_credentials (private_key_jwt) and hands its access token to the agent, which exchanges it at the Okta org server for a managed service-account username/password from Okta Privileged Access. The agent then calls the Inventory REST API with those credentials over HTTP Basic. Same chain as the HI flow, but started by a service app instead of a user login.',
    steps: [
      {
        id: 'T1',
        title: 'Service App Token Request',
        from: 'Service App',
        to: 'Service Auth Server',
        description: 'private_key_jwt client_credentials grant. No user, no browser redirect — the service app authenticates purely with its own signing key, and the resulting access token is handed straight to the agent.',
      },
      {
        id: 'T2',
        title: 'Retrieve Service Account',
        from: 'Agent',
        to: 'Okta Org Server',
        description: 'Token-exchange: subject_token = the service app’s access_token, subject_token_type = access_token, requested_token_type = service-account, resource = the service-account ORN (NHI_SERVICE_ACCOUNT_RESOURCE, else SERVICE_ACCOUNT_RESOURCE). Must hit the ORG token endpoint, never a custom auth server.',
      },
      {
        id: 'T3',
        title: 'API Call (HTTP Basic)',
        from: 'Agent',
        to: 'Inventory API',
        description: 'GET /api/inventory/v1/inventory (or /v1/shipments) with the retrieved service-account username/password as HTTP Basic credentials.',
      },
    ],
    diagram: `sequenceDiagram
    participant Sch as Scheduler / Chat trigger
    participant S as Service App (own client_id + key)
    participant SAuth as Service Auth Server
    participant A as Agent (own client_id + key)
    participant Org as Okta Org Server (OPA vault)
    participant M as Inventory API

    Note over S,A: No user and no browser anywhere in this flow
    Sch->>S: Autonomous run starts
    S->>SAuth: T1 Client Credentials (private_key_jwt)
    SAuth-->>S: service access_token
    S->>A: Hand the service access_token to the agent
    A->>Org: T2 Token Exchange (subject: service access_token) for service-account
    Org-->>A: service account credentials (username / password)
    A->>M: T3 GET /v1/inventory (HTTP Basic auth)
    M-->>A: JSON response (credentials matched)
    A-->>Sch: Result reported back to the run`,
  },

  'secrets-atlassian': {
    summary:
      'An NHI flow with no user and no browser. A headless service app authenticates with client_credentials (private_key_jwt) and hands its access token to the agent. The agent exchanges that service token at the Okta org server for a vaulted secret held in Okta Privileged Access (OPA) — here, the Atlassian OAuth client id and client secret. The agent then does the OAuth work itself: it posts the id/secret to Atlassian’s token endpoint (client_credentials, granular Jira scopes) to mint an Atlassian access token, and uses that token to read the Jira Scrum board. The client id/secret are long-lived credentials that the agent ends up holding in memory, which is why this pattern is marked not recommended — compare the "Atlassian token from OPA" flow.',
    steps: [
      {
        id: 'T1',
        title: 'Service App Token Request',
        from: 'Service App',
        to: 'Service Auth Server',
        description: 'private_key_jwt client_credentials grant. No user, no browser redirect — the service app authenticates purely with its own signing key, and the resulting access token is handed straight to the agent.',
      },
      {
        id: 'T2',
        title: 'Retrieve Atlassian Credentials',
        from: 'Agent',
        to: 'Okta Org Server',
        description: 'Token-exchange: subject_token = the service app’s access_token, requested_token_type = vaulted-secret, resource = the OPA secret ORN (ATLASSIAN_SECRETS_RESOURCE). Must hit the ORG token endpoint. The response carries the Atlassian client id and client secret.',
      },
      {
        id: 'T3',
        title: 'Atlassian Token Request',
        from: 'Agent',
        to: 'Atlassian',
        description: 'client_credentials grant at api.atlassian.com/oauth/token using the vaulted client id/secret, audience = api.atlassian.com and the scope read:jira-work. The client secret is masked in the UI.',
      },
      {
        id: 'T4',
        title: 'Read Scrum Board Issues',
        from: 'Agent',
        to: 'Atlassian Jira API',
        description: 'GET /ex/jira/{cloudId}/rest/api/3/search/jql?jql=… with the Atlassian access token as the Bearer credential.',
      },
    ],
    diagram: `sequenceDiagram
    participant Sch as Scheduler / Chat trigger
    participant S as Service App (own client_id + key)
    participant SAuth as Service Auth Server
    participant A as Agent (own client_id + key)
    participant Org as Okta Org Server (OPA vault)
    participant At as Atlassian (OAuth + Jira API)

    Note over S,A: No user and no browser anywhere in this flow
    Sch->>S: Autonomous run starts
    S->>SAuth: T1 Client Credentials (private_key_jwt)
    SAuth-->>S: service access_token
    S->>A: Hand the service access_token to the agent
    A->>Org: T2 Token Exchange (subject: service access_token, resource: secret ORN)
    Org-->>A: vaulted secret (Atlassian client id + client secret)
    A->>At: T3 client_credentials (client id/secret, granular Jira scopes)
    At-->>A: Atlassian access_token
    A->>At: T4 GET board issues (Bearer Atlassian token)
    At-->>A: Scrum board tasks
    A-->>Sch: Result reported back to the run`,
  },

  'secrets-atlassian-token': {
    summary:
      'The same NHI shape as the Atlassian id/secret flow, minus the Atlassian token call. The service app authenticates with client_credentials and hands its token to the agent, which exchanges it at the Okta org server for a vaulted secret in Okta Privileged Access (OPA). This time the secret IS the Atlassian access token, so the agent never sees a client id or client secret: it goes straight to the Jira API with the vaulted token. Fewer long-lived credentials pass through the agent, and the number of hops drops by one, which is why this is the recommended pattern. The trade-off is that the vaulted token must be refreshed outside this flow, since Atlassian access tokens expire.',
    steps: [
      {
        id: 'T1',
        title: 'Service App Token Request',
        from: 'Service App',
        to: 'Service Auth Server',
        description: 'private_key_jwt client_credentials grant. No user, no browser redirect — the service app authenticates purely with its own signing key, and the resulting access token is handed straight to the agent.',
      },
      {
        id: 'T2',
        title: 'Retrieve Atlassian Access Token',
        from: 'Agent',
        to: 'Okta Org Server',
        description: 'Token-exchange: subject_token = the service app’s access_token, requested_token_type = vaulted-secret, resource = the OPA secret ORN (ATLASSIAN_TOKEN_SECRETS_RESOURCE). Must hit the ORG token endpoint. The response carries the Atlassian access token itself.',
      },
      {
        id: 'T3',
        title: 'Read Scrum Board Issues',
        from: 'Agent',
        to: 'Atlassian Jira API',
        description: 'GET /ex/jira/{cloudId}/rest/api/3/search/jql?jql=… with the vaulted Atlassian access token as the Bearer credential. There is no Atlassian token request in this flow.',
      },
    ],
    diagram: `sequenceDiagram
    participant Sch as Scheduler / Chat trigger
    participant S as Service App (own client_id + key)
    participant SAuth as Service Auth Server
    participant A as Agent (own client_id + key)
    participant Org as Okta Org Server (OPA vault)
    participant J as Atlassian Jira API

    Note over S,A: No user and no browser anywhere in this flow
    Sch->>S: Autonomous run starts
    S->>SAuth: T1 Client Credentials (private_key_jwt)
    SAuth-->>S: service access_token
    S->>A: Hand the service access_token to the agent
    A->>Org: T2 Token Exchange (subject: service access_token, resource: secret ORN)
    Org-->>A: vaulted secret (Atlassian access_token)
    A->>J: T3 GET board issues (Bearer Atlassian token)
    J-->>A: Scrum board tasks
    A-->>Sch: Result reported back to the run`,
  },

  'hi-a2a': {
    summary:
      'Two agents, two authorization servers, one chain of id-JAGs. The user signs into Agent 1, which is itself the OIDC client for this flow (its own app registration, client_secret auth, resource indicator on /authorize) — so Agent 1, not the browser, ends up holding the user’s access token. Agent 1 turns that token into an id-JAG scoped to Agent 2 (Finance) and redeems it for a token that lets it call Agent 2. It then passes that token to Agent 2, which repeats the same pattern one hop further — minting its own id-JAG for the Finance MCP and redeeming it for the access token that actually calls the resource. Every id-JAG is minted at the shared Org authorization server, but each agent redeems its own id-JAG only at its own auth server.',
    steps: [
      {
        id: 'T0',
        title: 'Authorization Request',
        from: 'User (browser)',
        to: 'Org Auth Server',
        description: 'Agent 1 redirects the browser to /authorize using the A2A flow’s own client registration, with PKCE (S256), state, nonce and a resource indicator naming the Inventory Agent. A front-channel redirect, so the response shown is the 302 back to /a2a/callback with the code that T1 redeems.',
      },
      {
        id: 'T1',
        title: 'User Login',
        from: 'Agent 1 (Inventory)',
        to: 'Org Auth Server',
        description: 'The A2A flow’s own OIDC client — a separate app registration from the main agent login, authenticated with a client secret. Agent 1 redeems the T0 code at /a2a/callback; the user’s access_token is stored in Agent 1’s session.',
      },
      {
        id: 'T2',
        title: 'ID-JAG Request for Agent 2',
        from: 'Agent 1 (Inventory)',
        to: 'Org Auth Server',
        description: 'subject_token = the user’s A2A access_token from T1, requested_token_type = id-JAG, audience = Agent 2’s auth server. Signed as Agent 1.',
      },
      {
        id: 'T3',
        title: 'Access Token Request',
        from: 'Agent 1 (Inventory)',
        to: 'Agent 2 Auth Server',
        description: 'JWT-Bearer grant redeeming the id-JAG from T2, authenticated as Agent 1’s own client_id. Agent 1 then hands this token to Agent 2 as its delegated credential.',
      },
      {
        id: 'T4',
        title: 'ID-JAG Request for Finance MCP',
        from: 'Agent 2 (Finance)',
        to: 'Org Auth Server',
        description: 'subject_token = the Agent1→Agent2 token from T3, requested_token_type = id-JAG, audience = the Finance MCP. Signed as Agent 2 this time.',
      },
      {
        id: 'T5',
        title: 'Access Token Request',
        from: 'Agent 2 (Finance)',
        to: 'Finance MCP Auth Server',
        description: 'JWT-Bearer grant redeeming the id-JAG from T4, authenticated as Agent 2’s own client_id.',
      },
      {
        id: 'T6',
        title: 'MCP Tool Call',
        from: 'Agent 2 (Finance)',
        to: 'Finance MCP',
        description: 'Validated Bearer-token call against the Finance MCP with the T5 access token.',
      },
    ],
    diagram: `sequenceDiagram
    participant U as User (browser)
    participant A1 as Agent 1 (Inventory)
    participant Org as Org Auth Server
    participant A2Auth as Agent 2 Auth Server
    participant A2 as Agent 2 (Finance)
    participant FinAuth as Finance MCP Auth Server
    participant FM as Finance MCP

    U->>A1: Open Agent 1, start the flow
    A1-->>U: Redirect to Okta /authorize (A2A client + resource param)
    U->>Org: T0 GET /authorize, then authenticate
    Org-->>U: T0 302 to agent /a2a/callback with code
    U->>A1: GET /a2a/callback with code
    A1->>Org: T1 POST /token (code + client_secret)
    Org-->>A1: user access_token (held in Agent 1's session)
    A1->>Org: T2 id-JAG for Agent 2 (subject: user access_token)
    Org-->>A1: id-JAG
    A1->>A2Auth: T3 JWT-Bearer (assertion: id-JAG)
    A2Auth-->>A1: Agent1-to-Agent2 token
    A1->>A2: Delegate the task, passing the Agent1-to-Agent2 token
    A2->>Org: T4 id-JAG for Finance MCP (subject: Agent1-to-Agent2 token)
    Org-->>A2: id-JAG
    A2->>FinAuth: T5 JWT-Bearer (assertion: id-JAG)
    FinAuth-->>A2: Finance Access Token
    A2->>FM: T6 Tool call (Bearer Access Token)
    FM-->>A2: Validated response
    A2-->>A1: Result returned to Agent 1
    A1-->>U: Answer rendered in the agent UI`,
  },

  'hi-a2a-api': {
    summary:
      'Two agents, two authorization servers, one chain of id-JAGs. The user signs into Agent 1, which is itself the OIDC client for this flow (its own app registration, client_secret auth, resource indicator on /authorize) — so Agent 1, not the browser, ends up holding the user’s access token. Agent 1 turns that token into an id-JAG scoped to Agent 2 (Finance) and redeems it for a token that lets it call Agent 2. It then passes that token to Agent 2, which repeats the same pattern one hop further — minting its own id-JAG for the Finance MCP and redeeming it for the access token that actually calls the resource. Every id-JAG is minted at the shared Org authorization server, but each agent redeems its own id-JAG only at its own auth server. Only the last hop differs from the MCP version: the access token is sent as an OAuth Bearer token to a REST API, which validates it like any resource server (signature, issuer, required scopes).',
    steps: [
      {
        id: 'T0',
        title: 'Authorization Request',
        from: 'User (browser)',
        to: 'Org Auth Server',
        description: 'Agent 1 redirects the browser to /authorize using the A2A flow’s own client registration, with PKCE (S256), state, nonce and a resource indicator naming the Inventory Agent. A front-channel redirect, so the response shown is the 302 back to /a2a/callback with the code that T1 redeems.',
      },
      {
        id: 'T1',
        title: 'User Login',
        from: 'Agent 1 (Inventory)',
        to: 'Org Auth Server',
        description: 'The A2A flow’s own OIDC client — a separate app registration from the main agent login, authenticated with a client secret. Agent 1 redeems the T0 code at /a2a/callback; the user’s access_token is stored in Agent 1’s session.',
      },
      {
        id: 'T2',
        title: 'ID-JAG Request for Agent 2',
        from: 'Agent 1 (Inventory)',
        to: 'Org Auth Server',
        description: 'subject_token = the user’s A2A access_token from T1, requested_token_type = id-JAG, audience = Agent 2’s auth server. Signed as Agent 1.',
      },
      {
        id: 'T3',
        title: 'Access Token Request',
        from: 'Agent 1 (Inventory)',
        to: 'Agent 2 Auth Server',
        description: 'JWT-Bearer grant redeeming the id-JAG from T2, authenticated as Agent 1’s own client_id. Agent 1 then hands this token to Agent 2 as its delegated credential.',
      },
      {
        id: 'T4',
        title: 'ID-JAG Request for Finance MCP',
        from: 'Agent 2 (Finance)',
        to: 'Org Auth Server',
        description: 'subject_token = the Agent1→Agent2 token from T3, requested_token_type = id-JAG, audience = the Finance MCP. Signed as Agent 2 this time.',
      },
      {
        id: 'T5',
        title: 'Access Token Request',
        from: 'Agent 2 (Finance)',
        to: 'Finance MCP Auth Server',
        description: 'JWT-Bearer grant redeeming the id-JAG from T4, authenticated as Agent 2’s own client_id.',
      },
      {
        id: 'T6',
        title: 'API Call (OAuth Bearer)',
        from: 'Agent 2 (Finance)',
        to: 'Finance API',
        description: 'GET /v1/arr (or /v1/payments) on the Finance REST API with Authorization: Bearer <T5 access token>. The API validates the token against the Finance auth server’s JWKS and required scopes.',
      },
    ],
    diagram: `sequenceDiagram
    participant U as User (browser)
    participant A1 as Agent 1 (Inventory)
    participant Org as Org Auth Server
    participant A2Auth as Agent 2 Auth Server
    participant A2 as Agent 2 (Finance)
    participant FinAuth as Finance MCP Auth Server
    participant FM as Finance API

    U->>A1: Open Agent 1, start the flow
    A1-->>U: Redirect to Okta /authorize (A2A client + resource param)
    U->>Org: T0 GET /authorize, then authenticate
    Org-->>U: T0 302 to agent /a2a/callback with code
    U->>A1: GET /a2a/callback with code
    A1->>Org: T1 POST /token (code + client_secret)
    Org-->>A1: user access_token (held in Agent 1's session)
    A1->>Org: T2 id-JAG for Agent 2 (subject: user access_token)
    Org-->>A1: id-JAG
    A1->>A2Auth: T3 JWT-Bearer (assertion: id-JAG)
    A2Auth-->>A1: Agent1-to-Agent2 token
    A1->>A2: Delegate the task, passing the Agent1-to-Agent2 token
    A2->>Org: T4 id-JAG for Finance MCP (subject: Agent1-to-Agent2 token)
    Org-->>A2: id-JAG
    A2->>FinAuth: T5 JWT-Bearer (assertion: id-JAG)
    FinAuth-->>A2: Finance Access Token
    A2->>FM: T6 GET /v1/arr (Bearer Access Token)
    FM-->>A2: JSON response (token validated)
    A2-->>A1: Result returned to Agent 1
    A1-->>U: Answer rendered in the agent UI`,
  },

  'hi-a2a-secrets': {
    summary:
      'The first half is HI - A2A unchanged: the user signs into Agent 1 (Inventory), which mints an id-JAG at the Org authorization server for Agent 2 (Finance) and redeems it at Agent 2’s auth server for a token it hands to Agent 2. The resource at the end is different. Instead of a Finance MCP that validates bearer tokens, Agent 2 has to reach a Finance REST API that only understands a username and password. So Agent 2 exchanges the Agent1→Agent2 token at the Okta org token endpoint for a vaulted secret held in Okta Privileged Access, signed with its own key, and calls the API with HTTP Basic. The user context travels in the delegated token’s sub, so Okta Privileged Access can decide per user and per agent whether the credential is released, and the password never lives in either agent.',
    steps: [
      {
        id: 'T0',
        title: 'Authorization Request',
        from: 'User (browser)',
        to: 'Org Auth Server',
        description: 'Agent 1 redirects the browser to /authorize with the A2A flow’s own client registration, PKCE (S256), state, nonce and a resource indicator naming the Inventory Agent — identical to HI - A2A’s T0.',
      },
      {
        id: 'T1',
        title: 'User Login',
        from: 'Agent 1 (Inventory)',
        to: 'Org Auth Server',
        description: 'Agent 1 redeems the T0 code at /a2a/callback; the user’s access_token is stored in Agent 1’s session — identical to HI - A2A’s T1.',
      },
      {
        id: 'T2',
        title: 'ID-JAG Request for Agent 2',
        from: 'Agent 1 (Inventory)',
        to: 'Org Auth Server',
        description: 'subject_token = the user’s A2A access_token from T1, requested_token_type = id-JAG, audience = Agent 2’s auth server. Signed as Agent 1.',
      },
      {
        id: 'T3',
        title: 'Access Token Request',
        from: 'Agent 1 (Inventory)',
        to: 'Agent 2 Auth Server',
        description: 'JWT-Bearer grant redeeming the id-JAG from T2, authenticated as Agent 1. Agent 1 hands this token to Agent 2 as its delegated credential.',
      },
      {
        id: 'T4',
        title: 'Retrieve Vaulted Secret',
        from: 'Agent 2 (Finance)',
        to: 'Okta Org Server',
        description: 'Token-exchange: subject_token = the Agent1→Agent2 token from T3, subject_token_type = access_token, requested_token_type = vaulted-secret, resource = the Okta Privileged Access ORN (A2A_SECRETS_RESOURCE (else SECRETS_RESOURCE)). Signed as Agent 2 (private_key_jwt). Must hit the ORG token endpoint, and Agent 2’s app must be allowed on the credential in Okta Privileged Access.',
      },
      {
        id: 'T5',
        title: 'API Call (HTTP Basic)',
        from: 'Agent 2 (Finance)',
        to: 'Finance API',
        description: 'GET /api/finance/v1/arr (or /v1/payments) with the retrieved username/password as HTTP Basic credentials. No bearer token and no signature to verify: the API only checks the password.',
      },
    ],
    diagram: `sequenceDiagram
    participant U as User (browser)
    participant A1 as Agent 1 (Inventory)
    participant Org as Okta Org Server (OPA vault)
    participant A2Auth as Agent 2 Auth Server
    participant A2 as Agent 2 (Finance)
    participant FM as Finance API

    U->>A1: Open Agent 1, start the flow
    A1-->>U: Redirect to Okta /authorize (A2A client + resource param)
    U->>Org: T0 GET /authorize, then authenticate
    Org-->>U: T0 302 to agent /a2a/callback with code
    U->>A1: GET /a2a/callback with code
    A1->>Org: T1 POST /token (code + client_secret)
    Org-->>A1: user access_token (held in Agent 1's session)
    A1->>Org: T2 id-JAG for Agent 2 (subject: user access_token)
    Org-->>A1: id-JAG
    A1->>A2Auth: T3 JWT-Bearer (assertion: id-JAG)
    A2Auth-->>A1: Agent1-to-Agent2 token
    A1->>A2: Delegate the task, passing the Agent1-to-Agent2 token
    A2->>Org: T4 Token Exchange (subject: Agent1-to-Agent2 token) for vaulted-secret
    Org-->>A2: vaulted secret (username / password)
    A2->>FM: T5 GET /v1/arr (HTTP Basic auth)
    FM-->>A2: JSON response (credentials matched)
    A2-->>A1: Result returned to Agent 1
    A1-->>U: Answer rendered in the agent UI`,
  },

  'hi-a2a-service-account': {
    summary:
      'The first half is HI - A2A unchanged: the user signs into Agent 1 (Inventory), which mints an id-JAG at the Org authorization server for Agent 2 (Finance) and redeems it at Agent 2’s auth server for a token it hands to Agent 2. The resource at the end is different. Instead of a Finance MCP that validates bearer tokens, Agent 2 has to reach a Finance REST API that only understands a username and password. So Agent 2 exchanges the Agent1→Agent2 token at the Okta org token endpoint for a managed service-account username/password held in Okta Privileged Access, signed with its own key, and calls the API with HTTP Basic. The user context travels in the delegated token’s sub, so Okta Privileged Access can decide per user and per agent whether the credential is released, and the password never lives in either agent.',
    steps: [
      {
        id: 'T0',
        title: 'Authorization Request',
        from: 'User (browser)',
        to: 'Org Auth Server',
        description: 'Agent 1 redirects the browser to /authorize with the A2A flow’s own client registration, PKCE (S256), state, nonce and a resource indicator naming the Inventory Agent — identical to HI - A2A’s T0.',
      },
      {
        id: 'T1',
        title: 'User Login',
        from: 'Agent 1 (Inventory)',
        to: 'Org Auth Server',
        description: 'Agent 1 redeems the T0 code at /a2a/callback; the user’s access_token is stored in Agent 1’s session — identical to HI - A2A’s T1.',
      },
      {
        id: 'T2',
        title: 'ID-JAG Request for Agent 2',
        from: 'Agent 1 (Inventory)',
        to: 'Org Auth Server',
        description: 'subject_token = the user’s A2A access_token from T1, requested_token_type = id-JAG, audience = Agent 2’s auth server. Signed as Agent 1.',
      },
      {
        id: 'T3',
        title: 'Access Token Request',
        from: 'Agent 1 (Inventory)',
        to: 'Agent 2 Auth Server',
        description: 'JWT-Bearer grant redeeming the id-JAG from T2, authenticated as Agent 1. Agent 1 hands this token to Agent 2 as its delegated credential.',
      },
      {
        id: 'T4',
        title: 'Retrieve Service Account',
        from: 'Agent 2 (Finance)',
        to: 'Okta Org Server',
        description: 'Token-exchange: subject_token = the Agent1→Agent2 token from T3, subject_token_type = access_token, requested_token_type = service-account, resource = the Okta Privileged Access ORN (A2A_SERVICE_ACCOUNT_RESOURCE (else SERVICE_ACCOUNT_RESOURCE)). Signed as Agent 2 (private_key_jwt). Must hit the ORG token endpoint, and Agent 2’s app must be allowed on the credential in Okta Privileged Access.',
      },
      {
        id: 'T5',
        title: 'API Call (HTTP Basic)',
        from: 'Agent 2 (Finance)',
        to: 'Finance API',
        description: 'GET /api/finance/v1/arr (or /v1/payments) with the retrieved username/password as HTTP Basic credentials. No bearer token and no signature to verify: the API only checks the password.',
      },
    ],
    diagram: `sequenceDiagram
    participant U as User (browser)
    participant A1 as Agent 1 (Inventory)
    participant Org as Okta Org Server (OPA vault)
    participant A2Auth as Agent 2 Auth Server
    participant A2 as Agent 2 (Finance)
    participant FM as Finance API

    U->>A1: Open Agent 1, start the flow
    A1-->>U: Redirect to Okta /authorize (A2A client + resource param)
    U->>Org: T0 GET /authorize, then authenticate
    Org-->>U: T0 302 to agent /a2a/callback with code
    U->>A1: GET /a2a/callback with code
    A1->>Org: T1 POST /token (code + client_secret)
    Org-->>A1: user access_token (held in Agent 1's session)
    A1->>Org: T2 id-JAG for Agent 2 (subject: user access_token)
    Org-->>A1: id-JAG
    A1->>A2Auth: T3 JWT-Bearer (assertion: id-JAG)
    A2Auth-->>A1: Agent1-to-Agent2 token
    A1->>A2: Delegate the task, passing the Agent1-to-Agent2 token
    A2->>Org: T4 Token Exchange (subject: Agent1-to-Agent2 token) for service-account
    Org-->>A2: service account credentials (username / password)
    A2->>FM: T5 GET /v1/arr (HTTP Basic auth)
    FM-->>A2: JSON response (credentials matched)
    A2-->>A1: Result returned to Agent 1
    A1-->>U: Answer rendered in the agent UI`,
  },

  'nhi-a2a-secrets': {
    summary:
      'The NHI counterpart: no user and no browser. A service app authenticates with client_credentials (private_key_jwt) and hands its token to Agent 1 (Inventory) — the same start as NHI - A2A. Agent 1 mints an id-JAG at the Org authorization server for Agent 2 (Finance) and redeems it at Agent 2’s auth server for a token it hands to Agent 2. The resource at the end is different. Instead of a Finance MCP that validates bearer tokens, Agent 2 has to reach a Finance REST API that only understands a username and password. So Agent 2 exchanges the Agent1→Agent2 token at the Okta org token endpoint for a vaulted secret held in Okta Privileged Access, signed with its own key, and calls the API with HTTP Basic. The service identity travels in the delegated token’s sub, so Okta Privileged Access decides per service and per agent whether the credential is released, and the password never lives in either agent.',
    steps: [
      {
        id: 'T1',
        title: 'Service App Token Request',
        from: 'A2A Service App',
        to: 'Service Auth Server',
        description: 'private_key_jwt client_credentials grant — no user, no login redirect. The resulting access token is handed straight to Agent 1 — identical to NHI - A2A’s T1.',
      },
      {
        id: 'T2',
        title: 'ID-JAG Request for Agent 2',
        from: 'Agent 1 (Inventory)',
        to: 'Org Auth Server',
        description: 'subject_token = the service app’s access_token from T1, requested_token_type = id-JAG, audience = Agent 2’s auth server. Signed as Agent 1.',
      },
      {
        id: 'T3',
        title: 'Access Token Request',
        from: 'Agent 1 (Inventory)',
        to: 'Agent 2 Auth Server',
        description: 'JWT-Bearer grant redeeming the id-JAG from T2, authenticated as Agent 1. Agent 1 hands this token to Agent 2 as its delegated credential.',
      },
      {
        id: 'T4',
        title: 'Retrieve Vaulted Secret',
        from: 'Agent 2 (Finance)',
        to: 'Okta Org Server',
        description: 'Token-exchange: subject_token = the Agent1→Agent2 token from T3, subject_token_type = access_token, requested_token_type = vaulted-secret, resource = the Okta Privileged Access ORN (A2A_SECRETS_RESOURCE (else SECRETS_RESOURCE)). Signed as Agent 2 (private_key_jwt). Must hit the ORG token endpoint, and Agent 2’s app must be allowed on the credential in Okta Privileged Access.',
      },
      {
        id: 'T5',
        title: 'API Call (HTTP Basic)',
        from: 'Agent 2 (Finance)',
        to: 'Finance API',
        description: 'GET /api/finance/v1/arr (or /v1/payments) with the retrieved username/password as HTTP Basic credentials. No bearer token and no signature to verify: the API only checks the password.',
      },
    ],
    diagram: `sequenceDiagram
    participant Sch as Scheduler / Chat trigger
    participant S as A2A Service App (own client_id + key)
    participant A1 as Agent 1 (Inventory)
    participant Org as Okta Org Server (OPA vault)
    participant A2Auth as Agent 2 Auth Server
    participant A2 as Agent 2 (Finance)
    participant FM as Finance API

    Note over Sch,A1: A scheduled run replaces the human login —<br/>no browser, no user in the chain
    Sch->>S: Autonomous run starts
    S->>Org: T1 Client Credentials (private_key_jwt)
    Org-->>S: service access_token
    S->>A1: Hand the service access_token to Agent 1
    A1->>Org: T2 id-JAG for Agent 2 (subject: service access_token)
    Org-->>A1: id-JAG
    A1->>A2Auth: T3 JWT-Bearer (assertion: id-JAG)
    A2Auth-->>A1: Agent1-to-Agent2 token
    A1->>A2: Delegate the task, passing the Agent1-to-Agent2 token
    A2->>Org: T4 Token Exchange (subject: Agent1-to-Agent2 token) for vaulted-secret
    Org-->>A2: vaulted secret (username / password)
    A2->>FM: T5 GET /v1/arr (HTTP Basic auth)
    FM-->>A2: JSON response (credentials matched)
    A2-->>A1: Result returned to Agent 1
    A1-->>Sch: Result reported back to the run`,
  },

  'nhi-a2a-service-account': {
    summary:
      'The NHI counterpart: no user and no browser. A service app authenticates with client_credentials (private_key_jwt) and hands its token to Agent 1 (Inventory) — the same start as NHI - A2A. Agent 1 mints an id-JAG at the Org authorization server for Agent 2 (Finance) and redeems it at Agent 2’s auth server for a token it hands to Agent 2. The resource at the end is different. Instead of a Finance MCP that validates bearer tokens, Agent 2 has to reach a Finance REST API that only understands a username and password. So Agent 2 exchanges the Agent1→Agent2 token at the Okta org token endpoint for a managed service-account username/password held in Okta Privileged Access, signed with its own key, and calls the API with HTTP Basic. The service identity travels in the delegated token’s sub, so Okta Privileged Access decides per service and per agent whether the credential is released, and the password never lives in either agent.',
    steps: [
      {
        id: 'T1',
        title: 'Service App Token Request',
        from: 'A2A Service App',
        to: 'Service Auth Server',
        description: 'private_key_jwt client_credentials grant — no user, no login redirect. The resulting access token is handed straight to Agent 1 — identical to NHI - A2A’s T1.',
      },
      {
        id: 'T2',
        title: 'ID-JAG Request for Agent 2',
        from: 'Agent 1 (Inventory)',
        to: 'Org Auth Server',
        description: 'subject_token = the service app’s access_token from T1, requested_token_type = id-JAG, audience = Agent 2’s auth server. Signed as Agent 1.',
      },
      {
        id: 'T3',
        title: 'Access Token Request',
        from: 'Agent 1 (Inventory)',
        to: 'Agent 2 Auth Server',
        description: 'JWT-Bearer grant redeeming the id-JAG from T2, authenticated as Agent 1. Agent 1 hands this token to Agent 2 as its delegated credential.',
      },
      {
        id: 'T4',
        title: 'Retrieve Service Account',
        from: 'Agent 2 (Finance)',
        to: 'Okta Org Server',
        description: 'Token-exchange: subject_token = the Agent1→Agent2 token from T3, subject_token_type = access_token, requested_token_type = service-account, resource = the Okta Privileged Access ORN (A2A_SERVICE_ACCOUNT_RESOURCE (else SERVICE_ACCOUNT_RESOURCE)). Signed as Agent 2 (private_key_jwt). Must hit the ORG token endpoint, and Agent 2’s app must be allowed on the credential in Okta Privileged Access.',
      },
      {
        id: 'T5',
        title: 'API Call (HTTP Basic)',
        from: 'Agent 2 (Finance)',
        to: 'Finance API',
        description: 'GET /api/finance/v1/arr (or /v1/payments) with the retrieved username/password as HTTP Basic credentials. No bearer token and no signature to verify: the API only checks the password.',
      },
    ],
    diagram: `sequenceDiagram
    participant Sch as Scheduler / Chat trigger
    participant S as A2A Service App (own client_id + key)
    participant A1 as Agent 1 (Inventory)
    participant Org as Okta Org Server (OPA vault)
    participant A2Auth as Agent 2 Auth Server
    participant A2 as Agent 2 (Finance)
    participant FM as Finance API

    Note over Sch,A1: A scheduled run replaces the human login —<br/>no browser, no user in the chain
    Sch->>S: Autonomous run starts
    S->>Org: T1 Client Credentials (private_key_jwt)
    Org-->>S: service access_token
    S->>A1: Hand the service access_token to Agent 1
    A1->>Org: T2 id-JAG for Agent 2 (subject: service access_token)
    Org-->>A1: id-JAG
    A1->>A2Auth: T3 JWT-Bearer (assertion: id-JAG)
    A2Auth-->>A1: Agent1-to-Agent2 token
    A1->>A2: Delegate the task, passing the Agent1-to-Agent2 token
    A2->>Org: T4 Token Exchange (subject: Agent1-to-Agent2 token) for service-account
    Org-->>A2: service account credentials (username / password)
    A2->>FM: T5 GET /v1/arr (HTTP Basic auth)
    FM-->>A2: JSON response (credentials matched)
    A2-->>A1: Result returned to Agent 1
    A1-->>Sch: Result reported back to the run`,
  },

  'hi-a2a-sts-atlassian': {
    summary:
      'Agent-to-agent to a third-party resource through Okta’s brokered consent. The first half is HI - A2A unchanged: the user signs into Agent 1 (Inventory), which mints an id-JAG for Agent 2 (Finance) and redeems it for a token it hands to Agent 2. Agent 2 then presents that delegated token to the Okta STS broker for the user’s Atlassian connection, signed with its own key. The token still names the user, so Okta brokers that user’s Atlassian token; the first time, Okta answers interaction_required and the user consents in the browser before the retry succeeds. Agent 2 then works in Jira through Atlassian’s Rovo MCP with the user’s Jira permissions. The Finance Agent app needs the Atlassian managed connection in Okta, like the agent in HI - STS Broker (Atlassian).',
    steps: [
      {
        id: 'T0',
        title: 'Authorization Request',
        from: 'User (browser)',
        to: 'Org Auth Server',
        description: 'Agent 1 redirects the browser to /authorize with the A2A flow’s own client registration, PKCE (S256), state, nonce and a resource indicator naming the Inventory Agent — identical to HI - A2A’s T0.',
      },
      {
        id: 'T1',
        title: 'User Login',
        from: 'Agent 1 (Inventory)',
        to: 'Org Auth Server',
        description: 'Agent 1 redeems the T0 code at /a2a/callback; the user’s access_token is stored in Agent 1’s session — identical to HI - A2A’s T1.',
      },
      {
        id: 'T2',
        title: 'ID-JAG Request for Agent 2',
        from: 'Agent 1 (Inventory)',
        to: 'Org Auth Server',
        description: 'subject_token = the user’s A2A access_token from T1, requested_token_type = id-JAG, audience = Agent 2’s auth server. Signed as Agent 1.',
      },
      {
        id: 'T3',
        title: 'Access Token Request',
        from: 'Agent 1 (Inventory)',
        to: 'Agent 2 Auth Server',
        description: 'JWT-Bearer grant redeeming the id-JAG from T2, authenticated as Agent 1. Agent 1 hands this token to Agent 2 as its delegated credential.',
      },
      {
        id: 'T4',
        title: 'Atlassian Token Request (STS)',
        from: 'Agent 2 (Finance)',
        to: 'Okta Org Server',
        description: 'subject_token = the Agent1→Agent2 token from T3, subject_token_type = access_token, requested_token_type = oauth-sts, resource = the Atlassian connection (ATLASSIAN_STS_RESOURCE). Signed as Agent 2. Returns HTTP 400 interaction_required + an interaction_uri the first time; the user consents in the browser and Agent 2 retries the same request.',
      },
      {
        id: 'T5',
        title: 'Atlassian MCP · initialize',
        from: 'Agent 2 (Finance)',
        to: 'Atlassian MCP',
        description: 'JSON-RPC initialize to mcp.atlassian.com with the brokered token as the Bearer — opens an MCP session. If no site is configured, Agent 2 then lists the token’s sites.',
      },
      {
        id: 'T6',
        title: 'MCP Tool Call · Read / Create Jira Ticket',
        from: 'Agent 2 (Finance)',
        to: 'Atlassian MCP',
        description: 'tools/call searchJiraIssuesUsingJql (read) or createJiraIssue (write) — performed as the signed-in user, with that user’s Jira permissions.',
      },
    ],
    diagram: `sequenceDiagram
    participant U as User (browser)
    participant A1 as Agent 1 (Inventory)
    participant Org as Okta Org Server (STS broker)
    participant A2Auth as Agent 2 Auth Server
    participant A2 as Agent 2 (Finance)
    participant M as Atlassian MCP (mcp.atlassian.com)

    U->>A1: Open Agent 1, start the flow
    A1-->>U: Redirect to Okta /authorize (A2A client + resource param)
    U->>Org: T0 GET /authorize, then authenticate
    Org-->>U: T0 302 to agent /a2a/callback with code
    U->>A1: GET /a2a/callback with code
    A1->>Org: T1 POST /token (code + client_secret)
    Org-->>A1: user access_token (held in Agent 1's session)
    A1->>Org: T2 id-JAG for Agent 2 (subject: user access_token)
    Org-->>A1: id-JAG
    A1->>A2Auth: T3 JWT-Bearer (assertion: id-JAG)
    A2Auth-->>A1: Agent1-to-Agent2 token
    A1->>A2: Delegate the task, passing the Agent1-to-Agent2 token
    A2->>Org: T4 Resource Token Exchange (subject: Agent1-to-Agent2 token)
    alt consent already granted
        Org-->>A2: brokered Atlassian access_token
    else first time or after revoke
        Org-->>A2: 400 interaction_required + interaction_uri
        A2-->>U: Show the interaction_uri as a consent link
        U->>Org: Authorize the Atlassian connection
        U->>A2: Return to the agent and retry
        A2->>Org: T4 (retry) Resource Token Exchange
        Org-->>A2: brokered Atlassian access_token
    end
    A2->>M: T5 MCP initialize (Bearer access_token)
    M-->>A2: MCP session
    A2->>M: T6 tools/call searchJiraIssuesUsingJql or createJiraIssue
    M-->>A2: Jira issue data
    A2-->>A1: Result returned to Agent 1
    A1-->>U: Tickets shown in the agent UI`,
  },

  'hi-a2a-xaa-atlassian': {
    summary:
      'Agent-to-agent to a third-party resource with Cross-App Access end to end. The first half is HI - A2A unchanged: the user signs into Agent 1 (Inventory), which mints an id-JAG for Agent 2 (Finance) and redeems it for a token it hands to Agent 2. Agent 2 then exchanges that delegated token at the Okta org authorization server for a second id-JAG, this one addressed to Atlassian, signed with its own key. Atlassian trusts Okta as an issuer, so Agent 2 redeems the id-JAG at Atlassian’s token endpoint with the agent’s Atlassian client (registered once via DCR) and gets an Atlassian access token for the user, which it uses on Atlassian’s Rovo MCP. No consent screen and no stored Atlassian token: Okta policy decides, per user and per agent, whether the id-JAG is issued. The Finance Agent app needs the Atlassian resource in Okta Cross-App Access, with the DCR client_id set on it.',
    steps: [
      {
        id: 'P0',
        title: 'Dynamic Client Registration (one-time)',
        from: 'Agent',
        to: 'Atlassian Auth Server',
        description: 'POST <Atlassian issuer>/dcr/register with grant_types including urn:ietf:params:oauth:grant-type:jwt-bearer. Atlassian returns a client_id and client_secret. Shared with HI - Cross-App Access (Atlassian); done once.',
      },
      {
        id: 'T0',
        title: 'Authorization Request',
        from: 'User (browser)',
        to: 'Org Auth Server',
        description: 'Agent 1 redirects the browser to /authorize with the A2A flow’s own client registration, PKCE (S256), state, nonce and a resource indicator naming the Inventory Agent — identical to HI - A2A’s T0.',
      },
      {
        id: 'T1',
        title: 'User Login',
        from: 'Agent 1 (Inventory)',
        to: 'Org Auth Server',
        description: 'Agent 1 redeems the T0 code at /a2a/callback; the user’s access_token is stored in Agent 1’s session — identical to HI - A2A’s T1.',
      },
      {
        id: 'T2',
        title: 'ID-JAG Request for Agent 2',
        from: 'Agent 1 (Inventory)',
        to: 'Org Auth Server',
        description: 'subject_token = the user’s A2A access_token from T1, requested_token_type = id-JAG, audience = Agent 2’s auth server. Signed as Agent 1.',
      },
      {
        id: 'T3',
        title: 'Access Token Request',
        from: 'Agent 1 (Inventory)',
        to: 'Agent 2 Auth Server',
        description: 'JWT-Bearer grant redeeming the id-JAG from T2, authenticated as Agent 1. Agent 1 hands this token to Agent 2 as its delegated credential.',
      },
      {
        id: 'T4',
        title: 'ID-JAG Request for Atlassian',
        from: 'Agent 2 (Finance)',
        to: 'Okta Org Server',
        description: 'grant_type = token-exchange, subject_token = the Agent1→Agent2 token from T3, subject_token_type = access_token, requested_token_type = id-jag, audience = the Atlassian issuer, scope = Atlassian scopes. Signed as Agent 2 (private_key_jwt). Must go to the ORG authorization server.',
      },
      {
        id: 'T5',
        title: 'Access Token Request (Atlassian)',
        from: 'Agent 2 (Finance)',
        to: 'Atlassian Auth Server',
        description: 'POST auth.atlassian.com/oauth/token with grant_type = jwt-bearer, assertion = the id-JAG, and the DCR client_id / client_secret from P0. Atlassian validates the id-JAG against the trusted Okta issuer and returns an Atlassian access token for the user.',
      },
      {
        id: 'T6',
        title: 'Atlassian MCP · initialize',
        from: 'Agent 2 (Finance)',
        to: 'Atlassian MCP',
        description: 'JSON-RPC initialize to Atlassian’s Rovo MCP server with the Atlassian token as the Bearer — opens an MCP session. Unless ATLASSIAN_XAA_CLOUD_ID is set, Agent 2 then lists the token’s sites.',
      },
      {
        id: 'T7',
        title: 'MCP Tool Call · Read / Create Jira Ticket',
        from: 'Agent 2 (Finance)',
        to: 'Atlassian MCP',
        description: 'tools/call searchJiraIssuesUsingJql (read) or createJiraIssue (write) — performed as the signed-in user, with that user’s Jira permissions.',
      },
    ],
    diagram: `sequenceDiagram
    participant U as User (browser)
    participant A1 as Agent 1 (Inventory)
    participant Org as Okta Org Server
    participant A2Auth as Agent 2 Auth Server
    participant A2 as Agent 2 (Finance)
    participant AS as Atlassian Auth Server
    participant M as Atlassian MCP (Rovo)
    rect rgb(232, 240, 254)
    Note over A2,AS: One-time setup (P0)
    A2->>AS: P0 POST /dcr/register (grant_types incl. jwt-bearer)
    AS-->>A2: client_id + client_secret
    end

    U->>A1: Open Agent 1, start the flow
    A1-->>U: Redirect to Okta /authorize (A2A client + resource param)
    U->>Org: T0 GET /authorize, then authenticate
    Org-->>U: T0 302 to agent /a2a/callback with code
    U->>A1: GET /a2a/callback with code
    A1->>Org: T1 POST /token (code + client_secret)
    Org-->>A1: user access_token (held in Agent 1's session)
    A1->>Org: T2 id-JAG for Agent 2 (subject: user access_token)
    Org-->>A1: id-JAG
    A1->>A2Auth: T3 JWT-Bearer (assertion: id-JAG)
    A2Auth-->>A1: Agent1-to-Agent2 token
    A1->>A2: Delegate the task, passing the Agent1-to-Agent2 token
    A2->>Org: T4 Token Exchange (subject: Agent1-to-Agent2 token, audience: Atlassian issuer)
    Org-->>A2: id-JAG (aud = Atlassian)
    A2->>AS: T5 POST /oauth/token (jwt-bearer, id-JAG, DCR client_id/secret)
    AS-->>A2: Atlassian access_token (the user)
    A2->>M: T6 MCP initialize (Bearer access_token)
    M-->>A2: MCP session
    A2->>M: T7 tools/call searchJiraIssuesUsingJql or createJiraIssue
    M-->>A2: Jira issue data
    A2-->>A1: Result returned to Agent 1
    A1-->>U: Tickets shown in the agent UI`,
  },

  'nhi-a2a': {
    summary:
      'The exact same six-hop chain as "HI - A2A - 1P MCP (XAA)" — same two agents, same Org authorization server, same Finance MCP — except T1 is a service app authenticating with client_credentials instead of a human logging in. A scheduled run replaces the browser: the service app gets its own access token and hands it to Agent 1, and from there the id-JAG chain is byte-for-byte the same shape. Nothing downstream of T1 knows or cares whether the subject token originated from a person or a service identity; that’s the point of the comparison.',
    steps: [
      {
        id: 'T1',
        title: 'Service App Token Request',
        from: 'A2A Service App',
        to: 'Service Auth Server',
        description: 'private_key_jwt client_credentials grant — no user, no login redirect. The resulting access token is handed straight to Agent 1 to use as the subject of T2.',
      },
      {
        id: 'T2',
        title: 'ID-JAG Request for Agent 2',
        from: 'Agent 1 (Inventory)',
        to: 'Org Auth Server',
        description: 'subject_token = the service app’s access_token from T1, requested_token_type = id-JAG, audience = Agent 2’s auth server.',
      },
      {
        id: 'T3',
        title: 'Access Token Request',
        from: 'Agent 1 (Inventory)',
        to: 'Agent 2 Auth Server',
        description: 'JWT-Bearer grant redeeming the id-JAG from T2 — identical to the HI - A2A - 1P MCP (XAA) flow’s T3. Agent 1 hands the resulting token to Agent 2.',
      },
      {
        id: 'T4',
        title: 'ID-JAG Request for Finance MCP',
        from: 'Agent 2 (Finance)',
        to: 'Org Auth Server',
        description: 'subject_token = the Agent1→Agent2 token from T3, requested_token_type = id-JAG, audience = the Finance MCP.',
      },
      {
        id: 'T5',
        title: 'Access Token Request',
        from: 'Agent 2 (Finance)',
        to: 'Finance MCP Auth Server',
        description: 'JWT-Bearer grant redeeming the id-JAG from T4.',
      },
      {
        id: 'T6',
        title: 'MCP Tool Call',
        from: 'Agent 2 (Finance)',
        to: 'Finance MCP',
        description: 'Validated Bearer-token call against the Finance MCP with the T5 access token.',
      },
    ],
    diagram: `sequenceDiagram
    participant Sch as Scheduler / Chat trigger
    participant S as A2A Service App (own client_id + key)
    participant A1 as Agent 1 (Inventory)
    participant Org as Org Auth Server
    participant A2Auth as Agent 2 Auth Server
    participant A2 as Agent 2 (Finance)
    participant FinAuth as Finance MCP Auth Server
    participant FM as Finance MCP

    Note over Sch,A1: A scheduled run replaces the human login —<br/>no browser, no user in the chain
    Sch->>S: Autonomous run starts
    S->>Org: T1 Client Credentials (private_key_jwt)
    Org-->>S: service access_token
    S->>A1: Hand the service access_token to Agent 1
    A1->>Org: T2 id-JAG for Agent 2 (subject: service access_token)
    Org-->>A1: id-JAG
    A1->>A2Auth: T3 JWT-Bearer (assertion: id-JAG)
    A2Auth-->>A1: Agent1-to-Agent2 token
    A1->>A2: Delegate the task, passing the Agent1-to-Agent2 token
    A2->>Org: T4 id-JAG for Finance MCP (subject: Agent1-to-Agent2 token)
    Org-->>A2: id-JAG
    A2->>FinAuth: T5 JWT-Bearer (assertion: id-JAG)
    FinAuth-->>A2: Finance Access Token
    A2->>FM: T6 Tool call (Bearer Access Token)
    FM-->>A2: Validated response
    A2-->>A1: Result returned to Agent 1
    A1-->>Sch: Result reported back to the run`,
  },

  'nhi-a2a-api': {
    summary:
      'The exact same six-hop chain as "HI - A2A - 1P MCP (XAA)" — same two agents, same Org authorization server, same Finance MCP — except T1 is a service app authenticating with client_credentials instead of a human logging in. A scheduled run replaces the browser: the service app gets its own access token and hands it to Agent 1, and from there the id-JAG chain is byte-for-byte the same shape. Nothing downstream of T1 knows or cares whether the subject token originated from a person or a service identity; that’s the point of the comparison. Only the last hop differs from the MCP version: the access token is sent as an OAuth Bearer token to a REST API, which validates it like any resource server (signature, issuer, required scopes).',
    steps: [
      {
        id: 'T1',
        title: 'Service App Token Request',
        from: 'A2A Service App',
        to: 'Service Auth Server',
        description: 'private_key_jwt client_credentials grant — no user, no login redirect. The resulting access token is handed straight to Agent 1 to use as the subject of T2.',
      },
      {
        id: 'T2',
        title: 'ID-JAG Request for Agent 2',
        from: 'Agent 1 (Inventory)',
        to: 'Org Auth Server',
        description: 'subject_token = the service app’s access_token from T1, requested_token_type = id-JAG, audience = Agent 2’s auth server.',
      },
      {
        id: 'T3',
        title: 'Access Token Request',
        from: 'Agent 1 (Inventory)',
        to: 'Agent 2 Auth Server',
        description: 'JWT-Bearer grant redeeming the id-JAG from T2 — identical to the HI - A2A - 1P MCP (XAA) flow’s T3. Agent 1 hands the resulting token to Agent 2.',
      },
      {
        id: 'T4',
        title: 'ID-JAG Request for Finance MCP',
        from: 'Agent 2 (Finance)',
        to: 'Org Auth Server',
        description: 'subject_token = the Agent1→Agent2 token from T3, requested_token_type = id-JAG, audience = the Finance MCP.',
      },
      {
        id: 'T5',
        title: 'Access Token Request',
        from: 'Agent 2 (Finance)',
        to: 'Finance MCP Auth Server',
        description: 'JWT-Bearer grant redeeming the id-JAG from T4.',
      },
      {
        id: 'T6',
        title: 'API Call (OAuth Bearer)',
        from: 'Agent 2 (Finance)',
        to: 'Finance API',
        description: 'GET /v1/arr (or /v1/payments) on the Finance REST API with Authorization: Bearer <T5 access token>. The API validates the token against the Finance auth server’s JWKS and required scopes.',
      },
    ],
    diagram: `sequenceDiagram
    participant Sch as Scheduler / Chat trigger
    participant S as A2A Service App (own client_id + key)
    participant A1 as Agent 1 (Inventory)
    participant Org as Org Auth Server
    participant A2Auth as Agent 2 Auth Server
    participant A2 as Agent 2 (Finance)
    participant FinAuth as Finance MCP Auth Server
    participant FM as Finance API

    Note over Sch,A1: A scheduled run replaces the human login —<br/>no browser, no user in the chain
    Sch->>S: Autonomous run starts
    S->>Org: T1 Client Credentials (private_key_jwt)
    Org-->>S: service access_token
    S->>A1: Hand the service access_token to Agent 1
    A1->>Org: T2 id-JAG for Agent 2 (subject: service access_token)
    Org-->>A1: id-JAG
    A1->>A2Auth: T3 JWT-Bearer (assertion: id-JAG)
    A2Auth-->>A1: Agent1-to-Agent2 token
    A1->>A2: Delegate the task, passing the Agent1-to-Agent2 token
    A2->>Org: T4 id-JAG for Finance MCP (subject: Agent1-to-Agent2 token)
    Org-->>A2: id-JAG
    A2->>FinAuth: T5 JWT-Bearer (assertion: id-JAG)
    FinAuth-->>A2: Finance Access Token
    A2->>FM: T6 GET /v1/arr (Bearer Access Token)
    FM-->>A2: JSON response (token validated)
    A2-->>A1: Result returned to Agent 1
    A1-->>Sch: Result reported back to the run`,
  },

  'sts-github': {
    summary:
      'The user signs into the agent as in Cross-App Access, so the agent holds the user’s ID token. From there the agent brokers a GitHub access token through Okta’s Security Token Service instead of minting an id-JAG — there is no resource authorization server and no jwt-bearer redemption in this flow. The first time (or after a revoke), Okta has no stored consent and returns interaction_required with a URI; the agent surfaces that as a link, the user authorizes the connection in the browser, and the identical token-exchange request is retried. Once consent exists, the exchange returns a real GitHub access token the agent uses directly against the GitHub REST API.',
    steps: [
      {
        id: 'T0',
        title: 'Authorization Request',
        from: 'User (browser)',
        to: 'Okta (IdP)',
        description: 'The agent redirects the browser to /authorize with response_type=code, PKCE (S256), state and nonce. A front-channel redirect rather than a call the agent makes itself, so the response shown is the 302 back to the agent’s /callback carrying the code — identical to the plain Cross-App Access flow’s T0.',
      },
      {
        id: 'T1',
        title: 'User Login',
        from: 'Agent',
        to: 'Okta (IdP)',
        description: 'The agent POSTs the T0 code to /token with a private_key_jwt assertion. The id_token is stored in the agent’s session — identical to the plain Cross-App Access flow’s T1.',
      },
      {
        id: 'T2',
        title: 'GitHub Token Request (STS)',
        from: 'Agent',
        to: 'Okta Org Server',
        description: 'subject_token = id_token, requested_token_type = oauth-sts, resource = the GitHub connection. Returns HTTP 400 interaction_required + an interaction_uri the first time; the agent shows that link, the user consents in the browser, and the agent retries the same request.',
      },
      {
        id: 'T3',
        title: 'Read / Create Pull Request',
        from: 'Agent',
        to: 'GitHub',
        description: 'The brokered access token is used directly as a GitHub Bearer token — a write call (create) genuinely exercises the token’s real permissions, unlike a read.',
      },
    ],
    diagram: `sequenceDiagram
    participant U as User (browser)
    participant A as Agent (OIDC client)
    participant IdP as Okta (IdP / Org Server)
    participant GH as GitHub

    U->>A: Open the agent app, start the flow
    A-->>U: Redirect to Okta /authorize (code + PKCE)
    U->>IdP: T0 GET /authorize, then authenticate
    IdP-->>U: T0 302 to agent /callback with code
    U->>A: GET /callback with code
    A->>IdP: T1 POST /token (code + verifier + private_key_jwt)
    IdP-->>A: id_token (held in the agent session)
    A->>IdP: T2 Resource Token Exchange (subject: id_token)
    alt consent already granted
        IdP-->>A: brokered GitHub access_token
    else first time or after revoke
        IdP-->>A: 400 interaction_required + interaction_uri
        A-->>U: Show the interaction_uri as a consent link
        U->>IdP: Authorize the GitHub connection
        U->>A: Return to the agent and retry
        A->>IdP: T2 (retry) Resource Token Exchange
        IdP-->>A: brokered GitHub access_token
    end
    A->>GH: T3 Read or Create Pull Request (Bearer access_token)
    GH-->>A: Pull request data
    A-->>U: Pull request shown in the agent UI`,
  },

  'sts-atlassian': {
    summary:
      'The same STS broker shape as the GitHub flow, pointed at an Okta Atlassian Resource Connection. The user signs into the agent, so the agent holds the user’s ID token, and Okta’s Security Token Service brokers an Atlassian (3LO) access token for that user — no id-JAG, no resource authorization server. The first time (or after a revoke), Okta has no stored consent and returns interaction_required with a URI; the user authorizes the Atlassian connection in the browser and the agent retries the identical exchange. The brokered token carries Atlassian’s Rovo “agent-interface” scopes, so the agent presents it to Atlassian’s remote MCP server and calls Jira tools there — searchJiraIssuesUsingJql to read the project’s tickets, createJiraIssue to create one.',
    steps: [
      {
        id: 'T0',
        title: 'Authorization Request',
        from: 'User (browser)',
        to: 'Okta (IdP)',
        description: 'The agent redirects the browser to /authorize with response_type=code, PKCE (S256), state and nonce — identical to the plain Cross-App Access flow’s T0.',
      },
      {
        id: 'T1',
        title: 'User Login',
        from: 'Agent',
        to: 'Okta (IdP)',
        description: 'The agent POSTs the T0 code to /token with a private_key_jwt assertion. The id_token is stored in the agent’s session — identical to the plain Cross-App Access flow’s T1.',
      },
      {
        id: 'T2',
        title: 'Atlassian Token Request (STS)',
        from: 'Agent',
        to: 'Okta Org Server',
        description: 'subject_token = id_token, requested_token_type = oauth-sts, resource = the Atlassian connection. Returns HTTP 400 interaction_required + an interaction_uri the first time; the user consents in the browser and the agent retries the same request.',
      },
      {
        id: 'T3',
        title: 'Atlassian MCP · initialize',
        from: 'Agent',
        to: 'Atlassian MCP',
        description: 'JSON-RPC initialize to mcp.atlassian.com with the brokered token as the Bearer — opens an MCP session (Mcp-Session-Id). If no site is configured, the agent then lists the token’s sites from api.atlassian.com/oauth/token/accessible-resources; with no project key, Read searches all projects and Create uses the project of the newest ticket.',
      },
      {
        id: 'T4',
        title: 'MCP Tool Call · Read / Create Jira Ticket',
        from: 'Agent',
        to: 'Atlassian MCP',
        description: 'tools/call searchJiraIssuesUsingJql (read, search:jira:agent-interface + read:jira:agent-interface) or createJiraIssue (write:jira:agent-interface) — the write genuinely exercises the token’s scopes.',
      },
    ],
    diagram: `sequenceDiagram
    participant U as User (browser)
    participant A as Agent (OIDC client)
    participant IdP as Okta (IdP / Org Server)
    participant M as Atlassian MCP (mcp.atlassian.com)

    U->>A: Open the agent app, start the flow
    A-->>U: Redirect to Okta /authorize (code + PKCE)
    U->>IdP: T0 GET /authorize, then authenticate
    IdP-->>U: T0 302 to agent /callback with code
    U->>A: GET /callback with code
    A->>IdP: T1 POST /token (code + verifier + private_key_jwt)
    IdP-->>A: id_token (held in the agent session)
    A->>IdP: T2 Resource Token Exchange (subject: id_token)
    alt consent already granted
        IdP-->>A: brokered Atlassian access_token
    else first time or after revoke
        IdP-->>A: 400 interaction_required + interaction_uri
        A-->>U: Show the interaction_uri as a consent link
        U->>IdP: Authorize the Atlassian connection
        U->>A: Return to the agent and retry
        A->>IdP: T2 (retry) Resource Token Exchange
        IdP-->>A: brokered Atlassian access_token
    end
    A->>M: T3 MCP initialize (Bearer access_token)
    M-->>A: MCP session
    A->>M: T4 tools/call searchJiraIssuesUsingJql or createJiraIssue
    M-->>A: Jira issue data
    A-->>U: Tickets shown in the agent UI`,
  },

  'agent-gateway': {
    summary:
      'The Okta Agent Gateway sits between an agent and its MCP servers. The agent is configured with a single thing: the gateway’s MCP URL. It discovers how to authenticate by following the MCP authorization spec: an unauthenticated request returns 401 with a pointer to the gateway’s protected-resource metadata, which names the authorization server, whose metadata gives the authorize and token endpoints. The agent sends the user through authorization code + PKCE (with the gateway URL as the resource indicator) and receives a gateway access token. It then speaks MCP to the gateway — initialize, tools/list, tools/call — and the chat surfaces those as function calls. The gateway supports STS only toward the backend: for each tool call it exchanges the caller’s identity for a brokered token to the backend MCP resource and forwards the call. That backend hop is invisible to the agent, which only ever holds the gateway token.',
    steps: [
      { id: 'T1', title: 'Connect to the Gateway (no token)', from: 'Agent', to: 'Okta Agent Gateway', description: 'POST initialize to the MCP URL with no Authorization header. The gateway answers 401 with WWW-Authenticate: Bearer resource_metadata="…".' },
      { id: 'T2', title: 'Protected Resource Metadata', from: 'Agent', to: 'Okta Agent Gateway', description: 'GET the resource_metadata URL (RFC 9728). It names the authorization server(s) and the scopes the gateway supports.' },
      { id: 'T3', title: 'Authorization Server Metadata', from: 'Agent', to: 'Okta (Auth Server)', description: 'GET the authorization server’s metadata (RFC 8414 / OIDC discovery) for authorization_endpoint and token_endpoint.' },
      { id: 'T4', title: 'Authorization Request', from: 'User (browser)', to: 'Okta (Auth Server)', description: 'The agent hands the user an authorize URL: response_type=code, PKCE (S256), state, scope, and resource = the gateway MCP URL. The user signs in and Okta redirects back with a code.' },
      { id: 'T5', title: 'Access Token Request', from: 'Agent', to: 'Okta (Auth Server)', description: 'The agent redeems the code at the discovered token endpoint (private_key_jwt by default) with the PKCE verifier and resource. The access token is audience-bound to the gateway.' },
      { id: 'T6', title: 'Okta Agent Gateway · initialize', from: 'Agent', to: 'Okta Agent Gateway', description: 'MCP initialize with the gateway access token as the Bearer — opens a session (Mcp-Session-Id).' },
      { id: 'T7', title: 'Okta Agent Gateway · tools/list', from: 'Agent', to: 'Okta Agent Gateway', description: 'Lists the tools the gateway exposes for this user. The chat renders them as callable functions.' },
      { id: 'T8', title: 'MCP Tool Call', from: 'Agent', to: 'Okta Agent Gateway', description: 'tools/call for the tool the user picked. Behind the gateway, Okta runs STS to obtain a token for the backend MCP resource and forwards the call; only the result comes back to the agent.' },
    ],
    diagram: `sequenceDiagram
    participant U as User (browser)
    participant A as Agent
    participant GW as Okta Agent Gateway (MCP URL)
    participant AS as Okta Authorization Server
    participant B as Backend MCP

    A->>GW: T1 MCP initialize (no token)
    GW-->>A: 401 + WWW-Authenticate (resource_metadata)
    A->>GW: T2 GET protected-resource metadata
    GW-->>A: authorization_servers, scopes
    A->>AS: T3 GET authorization-server metadata
    AS-->>A: authorize + token endpoints
    A-->>U: T4 authorize link (code + PKCE, resource = gateway)
    U->>AS: Sign in
    AS-->>U: 302 to agent /callback with code
    U->>A: GET /callback with code
    A->>AS: T5 POST /token (code + verifier + client auth)
    AS-->>A: gateway access_token
    A->>GW: T6 MCP initialize (Bearer gateway token)
    GW-->>A: MCP session
    A->>GW: T7 tools/list
    GW-->>A: tools
    A->>GW: T8 tools/call
    GW->>AS: STS token exchange for the backend resource
    AS-->>GW: backend access_token
    GW->>B: tools/call (Bearer backend token)
    B-->>GW: result
    GW-->>A: result
    A-->>U: Answer shown in the chat`,
  },

  'agent-gateway-xaa-atlassian': {
    summary:
      'The Okta Agent Gateway sits between an agent and its MCP servers. The agent is configured with a single thing: the gateway’s MCP URL. It discovers how to authenticate by following the MCP authorization spec: an unauthenticated request returns 401 with a pointer to the gateway’s protected-resource metadata, which names the authorization server, whose metadata gives the authorize and token endpoints. The agent sends the user through authorization code + PKCE (with the gateway URL as the resource indicator) and receives a gateway access token. It then speaks MCP to the gateway — initialize, tools/list, tools/call — and the chat surfaces those as function calls. This gateway reaches its backend, Atlassian’s Rovo MCP, with Cross-App Access instead of STS: for each tool call Okta mints an id-JAG for the user addressed to Atlassian, Atlassian redeems it for an Atlassian access token, and the gateway forwards the call with that token. No consent screen and no stored Atlassian token — Okta policy decides per user and per agent. That backend hop is invisible to the agent, which only ever holds the gateway token.',
    steps: [
      { id: 'T1', title: 'Connect to the Gateway (no token)', from: 'Agent', to: 'Okta Agent Gateway', description: 'POST initialize to the MCP URL with no Authorization header. The gateway answers 401 with WWW-Authenticate: Bearer resource_metadata="…".' },
      { id: 'T2', title: 'Protected Resource Metadata', from: 'Agent', to: 'Okta Agent Gateway', description: 'GET the resource_metadata URL (RFC 9728). It names the authorization server(s) and the scopes the gateway supports.' },
      { id: 'T3', title: 'Authorization Server Metadata', from: 'Agent', to: 'Okta (Auth Server)', description: 'GET the authorization server’s metadata (RFC 8414 / OIDC discovery) for authorization_endpoint and token_endpoint.' },
      { id: 'T4', title: 'Authorization Request', from: 'User (browser)', to: 'Okta (Auth Server)', description: 'The agent hands the user an authorize URL: response_type=code, PKCE (S256), state, scope, and resource = the gateway MCP URL. The user signs in and Okta redirects back with a code.' },
      { id: 'T5', title: 'Access Token Request', from: 'Agent', to: 'Okta (Auth Server)', description: 'The agent redeems the code at the discovered token endpoint (private_key_jwt by default) with the PKCE verifier and resource. The access token is audience-bound to the gateway.' },
      { id: 'T6', title: 'Okta Agent Gateway · initialize', from: 'Agent', to: 'Okta Agent Gateway', description: 'MCP initialize with the gateway access token as the Bearer — opens a session (Mcp-Session-Id).' },
      { id: 'T7', title: 'Okta Agent Gateway · tools/list', from: 'Agent', to: 'Okta Agent Gateway', description: 'Lists the tools the gateway exposes for this user. The chat renders them as callable functions.' },
      { id: 'T8', title: 'MCP Tool Call', from: 'Agent', to: 'Okta Agent Gateway', description: 'tools/call for the tool the user picked. Behind the gateway, Okta runs Cross-App Access to Atlassian (id-JAG → Atlassian access token) and forwards the call to Atlassian’s MCP; only the result comes back to the agent.' },
    ],
    diagram: `sequenceDiagram
    participant U as User (browser)
    participant A as Agent
    participant GW as Okta Agent Gateway (MCP URL)
    participant AS as Okta Authorization Server
    participant AT as Atlassian Auth Server
    participant B as Atlassian MCP (Rovo)

    A->>GW: T1 MCP initialize (no token)
    GW-->>A: 401 + WWW-Authenticate (resource_metadata)
    A->>GW: T2 GET protected-resource metadata
    GW-->>A: authorization_servers, scopes
    A->>AS: T3 GET authorization-server metadata
    AS-->>A: authorize + token endpoints
    A-->>U: T4 authorize link (code + PKCE, resource = gateway)
    U->>AS: Sign in
    AS-->>U: 302 to agent /callback with code
    U->>A: GET /callback with code
    A->>AS: T5 POST /token (code + verifier + client auth)
    AS-->>A: gateway access_token
    A->>GW: T6 MCP initialize (Bearer gateway token)
    GW-->>A: MCP session
    A->>GW: T7 tools/list
    GW-->>A: tools
    A->>GW: T8 tools/call
    GW->>AS: Token exchange for an id-JAG (aud = Atlassian)
    AS-->>GW: id-JAG
    GW->>AT: jwt-bearer (id-JAG)
    AT-->>GW: Atlassian access_token (the user)
    GW->>B: tools/call (Bearer Atlassian token)
    B-->>GW: result
    GW-->>A: result
    A-->>U: Answer shown in the chat`,
  },

  'agent-gateway-xaa-1p': {
    summary:
      'The Okta Agent Gateway sits between an agent and its MCP servers. The agent is configured with a single thing: the gateway’s MCP URL. It discovers how to authenticate by following the MCP authorization spec: an unauthenticated request returns 401 with a pointer to the gateway’s protected-resource metadata, which names the authorization server, whose metadata gives the authorize and token endpoints. The agent sends the user through authorization code + PKCE (with the gateway URL as the resource indicator) and receives a gateway access token. It then speaks MCP to the gateway — initialize, tools/list, tools/call — and the chat surfaces those as function calls. This gateway reaches its backend — your own self-hosted Inventory MCP (Streamable HTTP at /mcp) — with Cross-App Access: for each tool call Okta mints an id-JAG for the user addressed to the resource’s Okta authorization server, that server redeems it (jwt-bearer) for an access token, and the gateway forwards the call with that token. The MCP validates the token like any resource server (issuer, signature, scope). No consent screen — Okta policy decides per user and per agent. That backend hop is invisible to the agent, which only ever holds the gateway token.',
    steps: [
      { id: 'T1', title: 'Connect to the Gateway (no token)', from: 'Agent', to: 'Okta Agent Gateway', description: 'POST initialize to the MCP URL with no Authorization header. The gateway answers 401 with WWW-Authenticate: Bearer resource_metadata="…".' },
      { id: 'T2', title: 'Protected Resource Metadata', from: 'Agent', to: 'Okta Agent Gateway', description: 'GET the resource_metadata URL (RFC 9728). It names the authorization server(s) and the scopes the gateway supports.' },
      { id: 'T3', title: 'Authorization Server Metadata', from: 'Agent', to: 'Okta (Auth Server)', description: 'GET the authorization server’s metadata (RFC 8414 / OIDC discovery) for authorization_endpoint and token_endpoint.' },
      { id: 'T4', title: 'Authorization Request', from: 'User (browser)', to: 'Okta (Auth Server)', description: 'The agent hands the user an authorize URL: response_type=code, PKCE (S256), state, scope, and resource = the gateway MCP URL. The user signs in and Okta redirects back with a code.' },
      { id: 'T5', title: 'Access Token Request', from: 'Agent', to: 'Okta (Auth Server)', description: 'The agent redeems the code at the discovered token endpoint (private_key_jwt by default) with the PKCE verifier and resource. The access token is audience-bound to the gateway.' },
      { id: 'T6', title: 'Okta Agent Gateway · initialize', from: 'Agent', to: 'Okta Agent Gateway', description: 'MCP initialize with the gateway access token as the Bearer — opens a session (Mcp-Session-Id).' },
      { id: 'T7', title: 'Okta Agent Gateway · tools/list', from: 'Agent', to: 'Okta Agent Gateway', description: 'Lists the tools the gateway exposes for this user. The chat renders them as callable functions.' },
      { id: 'T8', title: 'MCP Tool Call', from: 'Agent', to: 'Okta Agent Gateway', description: 'tools/call for the tool the user picked. Behind the gateway, Okta runs Cross-App Access to the resource auth server (id-JAG → access token) and forwards the call to the self-hosted MCP; only the result comes back to the agent.' },
    ],
    diagram: `sequenceDiagram
    participant U as User (browser)
    participant A as Agent
    participant GW as Okta Agent Gateway (MCP URL)
    participant AS as Okta Authorization Server
    participant RS as Resource Auth Server (Okta)
    participant B as 1P Self Hosted MCP (/mcp)

    A->>GW: T1 MCP initialize (no token)
    GW-->>A: 401 + WWW-Authenticate (resource_metadata)
    A->>GW: T2 GET protected-resource metadata
    GW-->>A: authorization_servers, scopes
    A->>AS: T3 GET authorization-server metadata
    AS-->>A: authorize + token endpoints
    A-->>U: T4 authorize link (code + PKCE, resource = gateway)
    U->>AS: Sign in
    AS-->>U: 302 to agent /callback with code
    U->>A: GET /callback with code
    A->>AS: T5 POST /token (code + verifier + client auth)
    AS-->>A: gateway access_token
    A->>GW: T6 MCP initialize (Bearer gateway token)
    GW-->>A: MCP session
    A->>GW: T7 tools/list
    GW-->>A: tools
    A->>GW: T8 tools/call
    GW->>AS: Token exchange for an id-JAG (aud = resource AS)
    AS-->>GW: id-JAG
    GW->>RS: jwt-bearer (id-JAG)
    RS-->>GW: access_token (the user)
    GW->>B: tools/call (Bearer resource token)
    B-->>GW: result
    GW-->>A: result
    A-->>U: Answer shown in the chat`,
  },

  'agent-gateway-xaa': {
    summary:
      'The same shape as HI - Cross-App Access (Initiate with access_token), with the Okta Agent Gateway as the target. The user signs in to a separate web app, which keeps its access token server-side. The agent exchanges that access token at the org authorization server for an id-JAG whose audience is the gateway’s authorization server, then redeems the id-JAG there with the jwt-bearer grant for a gateway access token. With that token it lists the tools the gateway exposes (tools/list on the gateway MCP endpoint). Prerequisites: the agent has a managed connection to the gateway authorization server, and that server’s access policy allows the agent, the jwt-bearer grant and the requested scope; the login authorization server must differ from the gateway authorization server.',
    steps: [
      { id: 'T0', title: 'Authorization Request (Web App)', from: 'User (browser)', to: 'Okta (login AS)', description: 'The web app’s /authorize redirect (code + PKCE) — identical to the Initiate with access_token flow.' },
      { id: 'T1', title: 'Web App Login', from: 'Web App', to: 'Okta (login AS)', description: 'The web app redeems the code at /token and keeps the access_token server-side. This access token is the subject of the id-JAG exchange.' },
      { id: 'T2', title: 'ID-JAG Request for Agent Gateway', from: 'Agent', to: 'Okta (Org AS)', description: 'RFC 8693 at the org authorization server token endpoint: subject_token = the web app access_token, requested_token_type = id-jag, audience = the gateway authorization server issuer, scope = the gateway scope, private_key_jwt as the agent.' },
      { id: 'T3', title: 'Access Token Request (Gateway AS)', from: 'Agent', to: 'Okta (Gateway AS)', description: 'RFC 7523 jwt-bearer grant with the id-JAG at the gateway authorization server token endpoint, private_key_jwt as the agent. Returns the gateway access token (with an act claim for the agent).' },
      { id: 'T4', title: 'Gateway tools/list', from: 'Agent', to: 'Okta Agent Gateway', description: 'MCP tools/list on the gateway MCP endpoint with the gateway access token as the Bearer (after MCP initialize). Returns the tools the gateway exposes for this user.' },
    ],
    diagram: `sequenceDiagram
    participant U as User (browser)
    participant W as Web App (own OIDC client)
    participant A as Agent (own client_id + key)
    participant L as Okta (login AS)
    participant O as Okta (Org AS)
    participant G as Gateway Auth Server
    participant GW as Okta Agent Gateway (MCP)

    U->>L: T0 /authorize (web app, code + PKCE)
    L-->>U: 302 to /webapp/callback with code
    W->>L: T1 POST /token (code)
    L-->>W: web app access_token
    W->>A: Hand the web app access_token to the agent
    A->>O: T2 token-exchange (subject = access_token, audience = gateway AS)
    O-->>A: id-JAG
    A->>G: T3 jwt-bearer (assertion = id-JAG)
    G-->>A: gateway access_token
    A->>GW: T4 tools/list (Bearer gateway token)
    GW-->>A: tools
    A-->>U: Tool list shown in the chat`,
  },

  'xaa-atlassian': {
    summary:
      'Cross-App Access straight to a third-party SaaS. Atlassian’s authorization server trusts the Okta org as an identity-assertion issuer (Enterprise managed authentication), so the agent can trade an Okta id-JAG for an Atlassian access token itself — no Okta-brokered token, no consent screen. Atlassian only knows agents that registered through Dynamic Client Registration, so a one-time prerequisite (P0) registers the agent at Atlassian and returns the client_id / client_secret it authenticates with at Atlassian’s token endpoint; that client_id is also configured on the Atlassian resource in Okta’s Cross-App Access settings. Each run: the user signs in to the agent (same login as Cross-App Access), the agent exchanges the user’s ID token for an id-JAG whose audience is the Atlassian issuer, redeems it at auth.atlassian.com with the jwt-bearer grant, and calls Atlassian’s Rovo MCP server as that user to read or create Jira tickets.',
    steps: [
      {
        id: 'P0',
        title: 'Dynamic Client Registration (one-time)',
        from: 'Agent',
        to: 'Atlassian Auth Server',
        description: 'POST <Atlassian issuer>/dcr/register with client_name, redirect_uris and grant_types including urn:ietf:params:oauth:grant-type:jwt-bearer. Atlassian returns a client_id and client_secret. Done once — the recorded request/response is in the collapsed “Prerequisite” panel above the steps. The client_id is then set on the Atlassian resource in Okta.',
      },
      {
        id: 'T0',
        title: 'Authorization Request',
        from: 'User (browser)',
        to: 'Okta (IdP)',
        description: 'The agent redirects the browser to /authorize with response_type=code, PKCE (S256), state and nonce — identical to the plain Cross-App Access flow’s T0.',
      },
      {
        id: 'T1',
        title: 'User Login',
        from: 'Agent',
        to: 'Okta (IdP)',
        description: 'The agent POSTs the code to /token with a private_key_jwt assertion; the user’s id_token is held in the agent’s session — identical to the plain Cross-App Access flow’s T1.',
      },
      {
        id: 'T2',
        title: 'ID-JAG Request for Atlassian',
        from: 'Agent',
        to: 'Okta Org Server',
        description: 'grant_type = token-exchange, subject_token = id_token, requested_token_type = id-jag, audience = the Atlassian issuer, scope = Atlassian scopes, private_key_jwt. Must go to the ORG authorization server. The agent checks the id-JAG’s aud, client_id and aud_tenant (the Atlassian site) and flags mismatches on the card.',
      },
      {
        id: 'T3',
        title: 'Access Token Request (Atlassian)',
        from: 'Agent',
        to: 'Atlassian Auth Server',
        description: 'POST auth.atlassian.com/oauth/token with grant_type = jwt-bearer, assertion = id-JAG, and the DCR client_id / client_secret from P0. Atlassian validates the id-JAG against the trusted Okta issuer and returns an Atlassian access token for the user.',
      },
      {
        id: 'T4',
        title: 'Atlassian MCP · initialize',
        from: 'Agent',
        to: 'Atlassian MCP',
        description: 'JSON-RPC initialize to Atlassian’s Rovo MCP server with the Atlassian token as the Bearer — opens an MCP session. Unless ATLASSIAN_XAA_CLOUD_ID is set, the agent then lists the token’s sites from api.atlassian.com/oauth/token/accessible-resources and uses the Jira site found there (falling back to the id-JAG’s aud_tenant).',
      },
      {
        id: 'T5',
        title: 'MCP Tool Call · Read / Create Jira Ticket',
        from: 'Agent',
        to: 'Atlassian MCP',
        description: 'tools/call searchJiraIssuesUsingJql (read) or createJiraIssue (write) — performed as the signed-in user, with that user’s Jira permissions.',
      },
    ],
    diagram: `sequenceDiagram
    participant U as User (browser)
    participant A as Agent (OIDC client)
    participant IdP as Okta (IdP / Org Server)
    participant AS as Atlassian Auth Server
    participant M as Atlassian MCP (Rovo)

    rect rgb(232, 240, 254)
    Note over A,AS: One-time setup (P0)
    A->>AS: P0 POST /dcr/register (grant_types incl. jwt-bearer)
    AS-->>A: client_id + client_secret
    Note over IdP: Admin sets this client_id on the Atlassian resource in Okta XAA
    end

    U->>A: Open the agent app, start the flow
    A-->>U: Redirect to Okta /authorize (code + PKCE)
    U->>IdP: T0 GET /authorize, then authenticate
    IdP-->>U: T0 302 to agent /callback with code
    U->>A: GET /callback with code
    A->>IdP: T1 POST /token (code + verifier + private_key_jwt)
    IdP-->>A: id_token (held in the agent session)
    A->>IdP: T2 Token Exchange (subject: id_token, audience: Atlassian issuer)
    IdP-->>A: id-JAG (aud = Atlassian, aud_tenant = site)
    A->>AS: T3 POST /oauth/token (jwt-bearer, id-JAG, DCR client_id/secret)
    AS-->>A: Atlassian access_token (the user)
    A->>M: T4 MCP initialize (Bearer access_token)
    M-->>A: MCP session
    A->>M: T5 tools/call searchJiraIssuesUsingJql or createJiraIssue
    M-->>A: Jira issue data
    A-->>U: Tickets shown in the agent UI`,
  },

  'xaa-gcp': {
    summary:
      'Google Cloud does not accept Okta id-JAGs, so a native Cross-App Access flow ending at Google is not possible. This pattern gets the same outcome by chaining standard XAA with Google Workload Identity Federation. The agent gets an id-JAG from the Okta Org authorization server, then redeems it at a dedicated Okta Custom Authorization Server whose Audience IS the Google workload identity provider, so the resulting access token is addressed to Google and carries the user (sub), the agent (act/cid) and the granted scopes. Google STS trusts that Custom AS as an OIDC issuer (discovery + JWKS, no shared secret), applies the pool’s attribute mapping and attribute condition (the agent allow-list), and returns a short-lived federated token. Google IAM then authorizes that federated principal: per-user on principal://…/subject/<sub>, per-agent on principalSet://…/attribute.agent/<agent>. Okta governs which agent may act for which user and with what scopes; Google IAM governs what the principal may do. BigQuery accepts the federated token directly. Google Workspace APIs (Drive) do not, so that path impersonates a service account, with domain-wide delegation to act as the same user.',
    steps: [
      { id: 'T0', title: 'Authorization Request', from: 'User (browser)', to: 'Okta (IdP)', description: 'The agent redirects the browser to /authorize with response_type=code and PKCE (S256), identical to the plain Cross-App Access flow’s T0.' },
      { id: 'T1', title: 'User Login', from: 'Agent', to: 'Okta (IdP)', description: 'The agent redeems the code at /token with a private_key_jwt assertion; the user’s id_token stays in the agent’s server-side session.' },
      { id: 'T2', title: 'ID-JAG Request for Google Cloud', from: 'Agent', to: 'Okta Org Server', description: 'RFC 8693: subject_token = id_token, requested_token_type = id-jag, audience = the Google-dedicated Custom AS issuer, scope = e.g. gcp.bigquery.read, private_key_jwt. Okta checks the agent, linked app, resource connection and allowed scopes. The id-JAG lives about 5 minutes and is single use.' },
      { id: 'T3', title: 'Access Token Request (Custom AS)', from: 'Agent', to: 'Okta Custom AS', description: 'RFC 7523 jwt-bearer with assertion = id-JAG, authenticated as the agent. The Custom AS access policy (agent, user groups, scopes) applies. The token’s aud = the Google WIF provider resource name. The card checks aud, iss, sub (≤127 chars), act and lifetime against what Google will require.' },
      { id: 'T4', title: 'Federated Token Request (Google STS)', from: 'Agent', to: 'Google STS', description: 'POST sts.googleapis.com/v1/token: grant_type = token-exchange, subject_token = the Okta access token, subject_token_type = jwt, audience = the WIF provider, scope = cloud-platform. No client credentials. Google validates issuer/JWKS, audience and expiry, maps google.subject = sub and attribute.agent = act.sub, evaluates the attribute condition, and returns a federated token (at most 1 hour).' },
      { id: 'T5', title: 'BigQuery · jobs.query', from: 'Agent', to: 'BigQuery API', description: 'Bearer federated token. IAM checks roles/bigquery.jobUser (project) and dataViewer (dataset) on the federated principal; row- and column-level policies apply to the same principal. The default query returns SESSION_USER(), the principal Google saw. Cloud Audit Logs record it.' },
      { id: 'T5–T7', title: 'Workspace · Drive (variant)', from: 'Agent', to: 'IAM Credentials → Google OAuth → Drive', description: 'Drive does not accept federated tokens. With domain-wide delegation, the federated principal has a service account signJwt an assertion with sub = the signed-in user’s email (T5), redeems it at oauth2.googleapis.com (T6) for a token AS that user, then lists Drive files (T7). In shared mode, generateAccessToken returns a token for the service account itself, which sees only files shared with it. Weaker isolation than BigQuery; needs its own security review.' },
    ],
    diagram: `sequenceDiagram
    participant U as User (browser)
    participant A as Agent (OIDC client)
    participant O as Okta Org Server
    participant C as Okta Custom AS (aud = Google)
    participant S as Google STS + WIF Pool
    participant G as Google Cloud API

    U->>A: Open the agent app, start the flow
    A-->>U: Redirect to Okta /authorize (code + PKCE)
    U->>O: T0 GET /authorize, then authenticate
    O-->>U: T0 302 to agent /callback with code
    U->>A: GET /callback with code
    A->>O: T1 POST /token (code + verifier + private_key_jwt)
    O-->>A: id_token (held in the agent session)
    A->>O: T2 Token Exchange (subject: id_token, audience: Custom AS)
    O-->>A: id-JAG (5 min, single use)
    A->>C: T3 JWT-Bearer (assertion: id-JAG, private_key_jwt)
    C-->>A: Okta access token (sub = user, act = agent, aud = WIF provider)
    Note over C,S: Pool trusts the Custom AS issuer (OIDC discovery + JWKS)
    A->>S: T4 Token Exchange (subject_token: Okta token, type: jwt)
    S-->>A: Federated access token (≤ 1h)
    alt BigQuery
        A->>G: T5 POST bigquery/v2/.../queries (Bearer federated)
        G-->>A: Rows (IAM on principal:// / principalSet://)
    else Workspace (Drive) via domain-wide delegation
        A->>G: T5 IAM signJwt on the SA (sub = user email)
        G-->>A: Signed JWT
        A->>G: T6 oauth2.googleapis.com/token (jwt-bearer)
        G-->>A: Workspace token as the user
        A->>G: T7 GET drive/v3/files
        G-->>A: Files
    end
    A-->>U: Answer rendered in the agent UI`,
  },
};

// ── Authentication Patterns ──
// Same chain as 'xaa' (Initiate with id_token); only the agent's client authentication at
// T1/T2/T3 differs. One builder keeps the four entries consistent.
const AUTH_PATTERN_ARCH = {
  pkjwt: {
    usedFor:
      'Used for confidential agents — server-side agents that can keep a private key safe: backend services, cloud-hosted agents, agents whose keys sit in a KMS, HSM or vault. The key never leaves the agent and nothing reusable goes over the wire.',
    how: 'private_key_jwt — a short-lived JWT (iss=sub=client_id, aud=the token endpoint) signed with the agent’s private key',
    wire: 'client_assertion_type + client_assertion=<signed JWT>',
    summary:
      'The agent holds a private key; Okta holds only the matching public JWK. At every /token call the agent signs a fresh, 5-minute client assertion bound to that exact endpoint, so there is nothing reusable to steal from the wire or from Okta.',
  },
  secret: {
    usedFor:
      'Used for confidential agents with a shared secret — server-side agents where a shared secret is acceptable: internal tools, prototypes, platforms that only support client secrets. The secret has to be stored, rotated and protected wherever the agent runs.',
    how: 'client_secret_basic — the client_id and shared client secret in an HTTP Basic Authorization header',
    wire: 'Authorization: Basic base64(client_id:client_secret)',
    summary:
      'The agent and Okta share a secret. It is simple to set up, but the secret is a long-lived bearer credential: whoever has it can act as the agent until it is rotated, and it has to live wherever the agent runs.',
  },
  public: {
    usedFor:
      "Used for public agents — agents that run where a credential can't be kept secret: desktop and CLI agents, local MCP clients on a user's laptop, browser extensions, mobile apps. They rely on PKCE and a registered redirect URI, with the user present.",
    how: 'none — a public client that sends only its client_id; PKCE binds the code to this login, but nothing authenticates the software itself',
    wire: 'client_id=<client_id> (no secret, no assertion)',
    summary:
      'A public client cannot keep a credential, so it does not present one. PKCE still stops a stolen authorization code from being redeemed, but at T2/T3 anyone who knows the client_id can claim to be this agent. Shown for contrast; Okta may require a confidential client for token exchange.',
  },
  cimd: {
    usedFor:
      "Used for open-ecosystem agents — agents that aren't registered in Okta ahead of time, such as third-party MCP clients and AI apps connecting to many authorization servers. Their identity is tied to an HTTPS domain they control. They can be confidential (signing with keys published at jwks_uri) or public.",
    how: 'Client ID Metadata Document — the client_id is an HTTPS URL; Okta fetches that JSON to learn the redirect_uris and jwks_uri, then verifies a private_key_jwt against the published keys',
    wire: 'client_id=<metadata URL> + client_assertion=<JWT signed with a key published at jwks_uri>',
    summary:
      'Instead of pre-registering the agent and pasting keys into the console, the agent describes itself in a metadata document it hosts at its client_id URL. Okta resolves that URL, trusts the domain, and verifies the agent’s signed assertion against the jwks_uri the document names — key rotation is just a change to the hosted JWKS.',
  },
  spiffe: {
    usedFor:
      'Used for attested workloads — agents running on Kubernetes, VMs or cloud instances where SPIRE attests the workload (node + workload selectors) and hands it a short-lived SPIFFE identity. No key, secret or certificate is provisioned into the agent or registered in Okta.',
    how: 'SPIFFE — a JWT-SVID minted by SPIRE for the agent’s SPIFFE ID (sub = spiffe://<trust-domain>/<workload>, aud = the authorization server), sent with client_assertion_type = urn:ietf:params:oauth:client-assertion-type:jwt-spiffe',
    wire: 'client_assertion_type=…:jwt-spiffe + client_assertion=<JWT-SVID>',
    summary:
      'Okta trusts the SPIRE trust domain (its JWKS) and maps the SPIFFE ID to the agent. Before each /token call the agent asks SPIRE for a JWT-SVID with that authorization server as the audience; Okta checks the SVID’s signature, trust domain, audience and expiry. Credentials rotate automatically — every SVID lives for minutes.',
  },
};

function authPatternArchitecture(pattern) {
  const a = AUTH_PATTERN_ARCH[pattern];
  const cimdFetch =
    pattern === 'cimd'
      ? `
    IdP->>A: GET client_id URL (metadata document)
    A-->>IdP: redirect_uris, jwks_uri, token_endpoint_auth_method
    IdP->>A: GET jwks_uri
    A-->>IdP: Agent public keys`
      : '';
  const spiffe = pattern === 'spiffe';
  const authLabel = pattern === 'public' ? 'client_id only' : pattern === 'secret' ? 'client secret' : spiffe ? 'JWT-SVID' : 'private_key_jwt';

  // SPIFFE: before each /token call the agent fetches a JWT-SVID from the SVID broker, and each
  // fetch is a numbered step of its own. Numbers are assigned in order, so T1… shift by one per fetch.
  const svidStep = (aud, why) => ({
    title: `JWT-SVID Request (aud = ${aud})`,
    from: 'Agent',
    to: 'SVID Broker (SPIFFE)',
    description: `POST {"agent", "audience": "${aud}"} to the SVID broker (Authorization: Bearer <API key>). It returns a JWT-SVID with sub = the agent’s SPIFFE ID and aud = ${aud} — ${why}.`,
    msg: `Fetch JWT-SVID (aud = ${aud})`,
    reply: 'JWT-SVID (spiffe://…)',
    to_: 'SP',
  });
  const list = [
    {
      title: 'Authorization Request',
      from: 'User (browser)',
      to: 'Okta (IdP)',
      description:
        'The agent redirects the browser to /authorize with its client_id, response_type=code and PKCE (S256).' +
        (pattern === 'cimd' ? ' Because the client_id is a URL, Okta fetches the metadata document first to validate the redirect_uri.' : ''),
      raw: `    U->>IdP: {id} GET /authorize, then authenticate${cimdFetch}
    IdP-->>U: {id} 302 to agent /callback with code
    U->>A: GET /callback with code`,
    },
    ...(spiffe ? [svidStep('Okta org URL', 'the org authorization server that redeems the login code')] : []),
    {
      title: 'Agent Login',
      from: 'Agent',
      to: 'Okta (IdP)',
      description: `The agent redeems the code at /token, authenticating with ${a.how}. On the wire: ${a.wire}.`,
      msg: `POST /token (code + verifier + ${authLabel})`,
      reply: 'id_token (held in the agent session)',
      to_: 'IdP',
    },
    ...(spiffe ? [svidStep('Okta org URL', 'the org authorization server that issues the id-JAG (reused from the login if still valid)')] : []),
    {
      title: 'ID-JAG Request for Inventory MCP',
      from: 'Agent',
      to: 'Okta (IdP)',
      description: `RFC 8693 token-exchange: subject_token = the id_token from the login, requested_token_type = id-JAG. Same client authentication: ${a.wire}.`,
      msg: 'Token Exchange (subject: id_token)',
      reply: 'id-JAG',
      to_: 'IdP',
    },
    ...(spiffe ? [svidStep('MCP authorization server issuer', 'the resource authorization server that redeems the id-JAG')] : []),
    {
      title: 'Access Token Request',
      from: 'Agent',
      to: 'Resource Auth Server',
      description: `RFC 7523 JWT-Bearer grant with assertion = the id-JAG. The resource auth server authenticates the same agent the same way (${a.wire}).`,
      msg: 'JWT-Bearer (assertion: id-JAG)',
      reply: 'Access Token',
      to_: 'R',
    },
    {
      title: 'MCP Tool Call',
      from: 'Agent',
      to: 'Inventory MCP',
      description: 'Bearer access token; the MCP verifies its signature (JWKS) and required scope before running the tool.',
      msg: 'Tool call (Bearer Access Token)',
      reply: 'Validated response',
      to_: 'M',
    },
  ].map((st, i) => ({ ...st, id: `T${i}` }));

  const lines = list
    .map((st) =>
      st.raw
        ? st.raw.split('{id}').join(st.id)
        : `    A->>${st.to_}: ${st.id} ${st.msg}\n    ${st.to_}-->>A: ${st.reply}`
    )
    .join('\n');

  return {
    summary: `${a.usedFor} ${a.summary} The chain is otherwise identical to HI - Cross-App Access (Initiate with id_token): the agent is the OIDC client, its id_token is exchanged for an id-JAG, the id-JAG for a resource access token, and the inventory MCP validates that token.`,
    steps: list.map(({ id, title, from, to, description }) => ({ id, title, from, to, description })),
    diagram: `sequenceDiagram
    participant U as User (browser)
    participant A as Agent (OIDC client)${spiffe ? '\n    participant SP as SVID Broker (SPIFFE)' : ''}
    participant IdP as Okta (IdP)
    participant R as Resource Auth Server
    participant M as Inventory MCP

    U->>A: Open the agent app, start the flow
    A-->>U: Redirect to Okta /authorize (code + PKCE)
${lines}
    A-->>U: Answer rendered in the agent UI`,
  };
}

for (const pattern of Object.keys(AUTH_PATTERN_ARCH)) {
  ARCHITECTURE[`authp-${pattern}`] = authPatternArchitecture(pattern);
}
