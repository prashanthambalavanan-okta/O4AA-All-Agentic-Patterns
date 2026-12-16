const INVENTORY_SUGGESTIONS = [
  { label: 'Get inventory details', text: 'Get inventory details' },
  { label: 'Show last 5 shipments', text: 'Show me the last 5 shipments' },
];

// The AI-agent token-exchange use cases the demo walks through.
export const FLOWS = {
  xaa: {
    id: 'xaa',
    name: 'HI - Cross-App Access (Initiate with id_token)',
    cardSuffix: '(Initiate with id_token)',
    note: 'Using subject id_token',
    tagline: 'Agent → id-JAG → Resource Access Token → Protected MCP',
    description:
      'Exchange the user’s ID token for an Identity Assertion Authorization Grant, then for a resource access token, and call the inventory MCP',
    accent: '#16c784',
    suggestions: INVENTORY_SUGGESTIONS,
  },
  'xaa-webapp': {
    id: 'xaa-webapp',
    name: 'HI - Cross-App Access (Initiate with access_token)',
    cardSuffix: '(Initiate with access_token)',
    note: 'Using subject access_token',
    tagline: 'Web App → id-JAG → Resource Access Token → Protected MCP',
    description:
      'The user signs in to a separate web app and gets a token with agent resource parameter. Its ACCESS token is the subject of the id-JAG exchange, then a resource access token calls the inventory MCP.',
    accent: '#22d3ee',
    authContext: 'webapp',
    suggestions: INVENTORY_SUGGESTIONS,
  },
  'xaa-webapp-api': {
    id: 'xaa-webapp-api',
    name: 'HI - OAuth Bearer API (Initiate with OIDC web app)',
    cardSuffix: '(Initiate with OIDC web app)',
    note: 'Using subject access_token',
    tagline: 'Web App → id-JAG → Resource Access Token → Inventory API (Bearer)',
    description:
      'The user signs in to a separate web app and gets a token with agent resource parameter. Its ACCESS token is the subject of the id-JAG exchange, then the resource access token is sent as an OAuth Bearer token to the Inventory REST API, which validates it itself. Same chain as the MCP version; only the last hop changes.',
    accent: '#06b6d4',
    authContext: 'webapp',
    suggestions: INVENTORY_SUGGESTIONS,
  },
  'hi-saml': {
    id: 'hi-saml',
    name: 'HI - Cross-App Access (Initiate with SAML assertion)',
    tagline: 'SAML SSO → Refresh Token → id-JAG → Resource Access Token → Protected MCP',
    description:
      'The user signs in with a SAML app (IdP-initiated); Okta posts the assertion to the agent. The agent exchanges the SAML assertion for a refresh token, the refresh token for an id-JAG, then a resource access token, and calls the inventory MCP.',
    accent: '#ec4899',
    authContext: 'saml',
    suggestions: INVENTORY_SUGGESTIONS,
  },
  secrets: {
    id: 'secrets',
    name: 'HI - Secrets',
    tagline: 'Agent → Vaulted Secret → Protected API',
    description:
      'Exchange the user’s ID token for a vaulted secret from Okta Privileged Access, then call the Inventory REST API using HTTP Basic authentication with the retrieved credentials.',
    accent: '#3b82f6',
    suggestions: INVENTORY_SUGGESTIONS,
  },
  'secrets-atlassian': {
    id: 'secrets-atlassian',
    name: 'NHI - Secrets (Atlassian id/secret from OPA)',
    warning: 'Not Recommended (Long lived secrets)',
    tagline: 'Service App → Agent → Vaulted Atlassian id/secret → Atlassian Token → Jira Scrum Board',
    description:
      'A service app gets a client_credentials token, the agent swaps it for the Atlassian client id/secret in the Okta vault, then reads the Jira Scrum board (read-only).',
    accent: '#0052cc',
    resourceParty: '3P',
    // No user-login step — this flow runs on the service identity.
    prependLogin: false,
    suggestions: [
      { label: 'Get Scrum board tasks', text: 'Get Scrum board tasks' },
    ],
    scheduler: {
      badge: 'NHI · NO HUMAN LOGIN',
      title: 'Scheduled Task',
      blurb:
        'The same NHI - Secrets (Atlassian id/secret from OPA) chain as the chat demo, kicked off by a scheduler instead of a question. This page and its endpoint are unauthenticated — the only identity on the wire is the service app’s, via client_credentials + private_key_jwt.',
      toolLabel: 'Atlassian task',
      tools: [{ value: 'get_scrum_board_tasks', label: 'Scrum board tasks' }],
    },
  },
  'secrets-atlassian-token': {
    id: 'secrets-atlassian-token',
    name: 'NHI - Secrets (Atlassian token from OPA)',
    recommended: 'Recommended (Short lived tokens)',
    tagline: 'Service App → Agent → Vaulted Atlassian Token → Jira Scrum Board',
    description:
      'A service app gets a client_credentials token, the agent swaps it for the Atlassian access token stored in the Okta vault, then reads the Jira Scrum board (read-only). ',
    accent: '#0747a6',
    resourceParty: '3P',
    // No user-login step — this flow runs on the service identity.
    prependLogin: false,
    suggestions: [
      { label: 'Get Scrum board tasks', text: 'Get Scrum board tasks' },
    ],
    scheduler: {
      badge: 'NHI · NO HUMAN LOGIN',
      title: 'Scheduled Task',
      blurb:
        'The same NHI - Secrets (Atlassian token from OPA) chain as the chat demo, kicked off by a scheduler instead of a question. This page and its endpoint are unauthenticated — the only identity on the wire is the service app’s, via client_credentials + private_key_jwt.',
      toolLabel: 'Atlassian task',
      tools: [{ value: 'get_scrum_board_tasks', label: 'Scrum board tasks' }],
    },
  },
  'service-account': {
    id: 'service-account',
    name: 'HI - Service Accounts',
    tagline: 'Agent → Service Account Creds → Protected API',
    description:
      'Exchange the user’s ID token for a service account username/password, then call the Inventory REST API using HTTP Basic authentication with those credentials.',
    accent: '#a855f7',
    suggestions: INVENTORY_SUGGESTIONS,
  },
  'nhi-secrets': {
    id: 'nhi-secrets',
    name: 'NHI - Secrets',
    tagline: 'Service App → Agent → Vaulted Secret → Protected API',
    description:
      'A service app gets a client_credentials token, the agent exchanges that service token for a vaulted secret from Okta Privileged Access, then calls the Inventory REST API using HTTP Basic authentication with the retrieved credentials.',
    accent: '#2563eb',
    // No user-login step — this flow runs on the service identity.
    prependLogin: false,
    suggestions: INVENTORY_SUGGESTIONS,
    scheduler: {
      badge: 'NHI · NO HUMAN LOGIN',
      title: 'Scheduled Task',
      blurb:
        'The same NHI - Secrets chain as the chat demo, kicked off by a scheduler instead of a question. This page and its endpoint are unauthenticated — the only identity on the wire is the service app’s, via client_credentials + private_key_jwt.',
      toolLabel: 'Inventory tool',
      tools: [
        { value: 'get_inventory_details', label: 'Inventory details' },
        { value: 'get_last_5_shipments', label: 'Last 5 shipments' },
      ],
    },
  },
  'nhi-service-account': {
    id: 'nhi-service-account',
    name: 'NHI - Service Accounts',
    tagline: 'Service App → Agent → Service Account Creds → Protected API',
    description:
      'A service app gets a client_credentials token, the agent exchanges that service token for a service account username/password from Okta Privileged Access, then calls the Inventory REST API using HTTP Basic authentication with those credentials.',
    accent: '#9333ea',
    prependLogin: false,
    suggestions: INVENTORY_SUGGESTIONS,
    scheduler: {
      badge: 'NHI · NO HUMAN LOGIN',
      title: 'Scheduled Task',
      blurb:
        'The same NHI - Service Accounts chain as the chat demo, kicked off by a scheduler instead of a question. This page and its endpoint are unauthenticated — the only identity on the wire is the service app’s, via client_credentials + private_key_jwt.',
      toolLabel: 'Inventory tool',
      tools: [
        { value: 'get_inventory_details', label: 'Inventory details' },
        { value: 'get_last_5_shipments', label: 'Last 5 shipments' },
      ],
    },
  },
  'client-credentials': {
    id: 'client-credentials',
    name: 'NHI - Okta Protected Resource',
    tagline: 'Client-credentials → id-JAG → Resource Access Token → Protected MCP',
    description:
      'A service app authenticates with private_key_jwt (client_credentials), then exchanges its service token for an id-JAG and a resource access token',
    accent: '#f59e0b',
    // No user-login step in the sequence — this flow uses a service identity.
    prependLogin: false,
    suggestions: INVENTORY_SUGGESTIONS,
    scheduler: {
      badge: 'NHI · NO HUMAN LOGIN',
      title: 'Scheduled Task',
      blurb:
        'The same NHI - Okta Protected Resource chain as the chat demo, kicked off by a scheduler instead of a question. This page and its endpoint are unauthenticated — the only identity on the wire is the service app’s, via client_credentials + private_key_jwt.',
      toolLabel: 'Inventory tool',
      tools: [
        { value: 'get_inventory_details', label: 'Inventory details' },
        { value: 'get_last_5_shipments', label: 'Last 5 shipments' },
      ],
    },
  },
  'client-credentials-api': {
    id: 'client-credentials-api',
    name: 'NHI - OAuth Bearer API',
    tagline: 'Client-credentials → id-JAG → Resource Access Token → Inventory API (Bearer)',
    description:
      'A service app authenticates with private_key_jwt (client_credentials), then exchanges its service token for an id-JAG and a resource access token, and calls the Inventory REST API with it as an OAuth Bearer token.',
    accent: '#d97706',
    // No user-login step in the sequence — this flow uses a service identity.
    prependLogin: false,
    suggestions: INVENTORY_SUGGESTIONS,
    scheduler: {
      badge: 'NHI · NO HUMAN LOGIN',
      title: 'Scheduled Task',
      blurb:
        'The same NHI - OAuth Bearer API chain as the chat demo, kicked off by a scheduler instead of a question. This page and its endpoint are unauthenticated — the only identity on the wire is the service app’s, via client_credentials + private_key_jwt.',
      toolLabel: 'Inventory tool',
      tools: [
        { value: 'get_inventory_details', label: 'Inventory details' },
        { value: 'get_last_5_shipments', label: 'Last 5 shipments' },
      ],
    },
  },
  'hi-a2a': {
    id: 'hi-a2a',
    name: 'HI - A2A - 1P MCP (XAA)',
    tagline: 'User → Inventory Agent → Finance Agent → Finance MCP',
    description:
      'Agent-to-agent on the user’s behalf: id-JAGs are minted at the Org auth server. The Inventory Agent gets its token, then requests an id-JAG for the Finance Agent, which gets its own access token and calls the finance MCP.',
    accent: '#0ea5e9',
    authContext: 'a2a',
    suggestions: [
      { label: 'Get Customer ARR', text: 'Get customer ARR' },
      { label: 'Get Customer Payments', text: 'Get customer payments' },
    ],
  },
  'hi-a2a-api': {
    id: 'hi-a2a-api',
    name: 'HI - A2A - OAuth Bearer API',
    tagline: 'User → Inventory Agent → Finance Agent → Finance API (Bearer)',
    description:
      'Agent-to-agent on the user’s behalf: id-JAGs are minted at the Org auth server. The Inventory Agent gets its token, then requests an id-JAG for the Finance Agent, which gets its own access token and calls the Finance REST API with it as an OAuth Bearer token.',
    accent: '#0369a1',
    authContext: 'a2a',
    suggestions: [
      { label: 'Get Customer ARR', text: 'Get customer ARR' },
      { label: 'Get Customer Payments', text: 'Get customer payments' },
    ],
  },
  'hi-a2a-secrets': {
    id: 'hi-a2a-secrets',
    name: 'HI - A2A - Secrets',
    tagline: 'User → Inventory Agent → Finance Agent → Vaulted Secret → Finance API',
    description:
      'Agent-to-agent on the user’s behalf, ending at a password-protected API. The Inventory Agent gets a token for the Finance Agent exactly as in HI - A2A; the Finance Agent then exchanges that token for a vaulted secret from Okta Privileged Access and calls the Finance REST API with HTTP Basic.',
    accent: '#0284c7',
    authContext: 'a2a',
    suggestions: [
      { label: 'Get Customer ARR', text: 'Get customer ARR' },
      { label: 'Get Customer Payments', text: 'Get customer payments' },
    ],
  },
  'hi-a2a-service-account': {
    id: 'hi-a2a-service-account',
    name: 'HI - A2A - Service Accounts',
    tagline: 'User → Inventory Agent → Finance Agent → Service Account Creds → Finance API',
    description:
      'Agent-to-agent on the user’s behalf, ending at a password-protected API. The Inventory Agent gets a token for the Finance Agent exactly as in HI - A2A; the Finance Agent then exchanges that token for a managed service-account username/password from Okta Privileged Access and calls the Finance REST API with HTTP Basic.',
    accent: '#7c3aed',
    authContext: 'a2a',
    suggestions: [
      { label: 'Get Customer ARR', text: 'Get customer ARR' },
      { label: 'Get Customer Payments', text: 'Get customer payments' },
    ],
  },
  'hi-a2a-sts-atlassian': {
    id: 'hi-a2a-sts-atlassian',
    name: 'HI - A2A - STS Broker (Atlassian)',
    tagline: 'User → Inventory Agent → Finance Agent → STS Brokered Consent → Atlassian MCP (Jira)',
    description:
      'Agent-to-agent on the user’s behalf to a third-party resource. The Inventory Agent gets a token for the Finance Agent exactly as in HI - A2A; the Finance Agent then asks Okta to broker the user’s Atlassian token with that delegated token. If consent is needed, Okta returns interaction_required — authorize, then retry — and the Finance Agent reads or creates Jira tickets through Atlassian’s MCP.',
    accent: '#0052cc',
    authContext: 'a2a',
    resourceParty: '3P',
    suggestions: [
      { label: 'Read Jira tickets', text: 'Read Jira tickets' },
      { label: 'Create a Jira ticket', text: 'Create a new Jira ticket' },
    ],
    greeting: 'Click “Read Jira tickets” or “Create a Jira ticket” to start.',
    placeholder: 'Ask the agent to read or create Jira tickets…',
  },
  'hi-a2a-xaa-atlassian': {
    id: 'hi-a2a-xaa-atlassian',
    name: 'HI - A2A - Cross-App Access (Atlassian)',
    note: 'Agent 2 requests the id-JAG · Atlassian registered via DCR',
    testNote: 'Use oktaforai@atko.email for testing',
    tagline: 'User → Inventory Agent → Finance Agent → id-JAG → Atlassian Access Token → Atlassian MCP (Jira)',
    description:
      'Agent-to-agent on the user’s behalf to a third-party resource. The Inventory Agent gets a token for the Finance Agent exactly as in HI - A2A; the Finance Agent then exchanges that delegated token for an id-JAG targeted at Atlassian, redeems it at Atlassian for an Atlassian access token, and reads or creates Jira tickets through Atlassian’s MCP.',
    accent: '#2684ff',
    authContext: 'a2a',
    resourceParty: '3P',
    prerequisite: 'atlassian-dcr',
    suggestions: [
      { label: 'Read Jira tickets', text: 'Read Jira tickets' },
      { label: 'Create a Jira ticket', text: 'Create a new Jira ticket' },
    ],
    greeting: 'Click “Read Jira tickets” or “Create a Jira ticket” to start.',
    placeholder: 'Ask the agent to read or create Jira tickets…',
  },
  'nhi-a2a': {
    id: 'nhi-a2a',
    name: 'NHI - A2A - 1P MCP (XAA)',
    tagline: 'service app → Inventory Agent → Finance Agent → Finance MCP',
    description:
      'Agent-to-agent with a non-human identity: a service app gets a token via client_credentials, then runs the same Inventory Agent → (Org id-JAG) → Finance Agent chain to call the finance MCP.',
    accent: '#14b8a6',
    // No user or A2A login step — this flow runs entirely on the service identity.
    prependLogin: false,
    suggestions: [
      { label: 'Get Customer ARR', text: 'Get customer ARR' },
      { label: 'Get Customer Payments', text: 'Get customer payments' },
    ],
    scheduler: {
      badge: 'NHI · NO HUMAN LOGIN',
      title: 'Scheduled Agent-to-Agent',
      blurb:
        'The same NHI - A2A - 1P MCP (XAA) chain as the chat demo, kicked off by a scheduler instead of a question. This page and its endpoint are unauthenticated — the only identity on the wire is the service app’s, via client_credentials + private_key_jwt.',
      toolLabel: 'Finance tool',
      tools: [
        { value: 'get_customer_arr', label: 'Customer ARR' },
        { value: 'get_customer_payment_details', label: 'Customer Payments' },
      ],
    },
  },
  'nhi-a2a-api': {
    id: 'nhi-a2a-api',
    name: 'NHI - A2A - OAuth Bearer API',
    tagline: 'service app → Inventory Agent → Finance Agent → Finance API (Bearer)',
    description:
      'Agent-to-agent with a non-human identity: a service app gets a token via client_credentials, then runs the same Inventory Agent → (Org id-JAG) → Finance Agent chain and calls the Finance REST API with the final access token as an OAuth Bearer token.',
    accent: '#0f766e',
    // No user or A2A login step — this flow runs entirely on the service identity.
    prependLogin: false,
    suggestions: [
      { label: 'Get Customer ARR', text: 'Get customer ARR' },
      { label: 'Get Customer Payments', text: 'Get customer payments' },
    ],
    scheduler: {
      badge: 'NHI · NO HUMAN LOGIN',
      title: 'Scheduled Agent-to-Agent',
      blurb:
        'The same NHI - A2A - OAuth Bearer API chain as the chat demo, kicked off by a scheduler instead of a question. This page and its endpoint are unauthenticated — the only identity on the wire is the service app’s, via client_credentials + private_key_jwt.',
      toolLabel: 'Finance tool',
      tools: [
        { value: 'get_customer_arr', label: 'Customer ARR' },
        { value: 'get_customer_payment_details', label: 'Customer Payments' },
      ],
    },
  },
  'nhi-a2a-secrets': {
    id: 'nhi-a2a-secrets',
    name: 'NHI - A2A - Secrets',
    tagline: 'service app → Inventory Agent → Finance Agent → Vaulted Secret → Finance API',
    description:
      'Agent-to-agent with a non-human identity, ending at a password-protected API. A service app gets a token via client_credentials and the Inventory Agent gets a token for the Finance Agent, exactly as in NHI - A2A; the Finance Agent then exchanges that token for a vaulted secret from Okta Privileged Access and calls the Finance REST API with HTTP Basic.',
    accent: '#0d9488',
    // No user or A2A login step — this flow runs entirely on the service identity.
    prependLogin: false,
    suggestions: [
      { label: 'Get Customer ARR', text: 'Get customer ARR' },
      { label: 'Get Customer Payments', text: 'Get customer payments' },
    ],
    scheduler: {
      badge: 'NHI · NO HUMAN LOGIN',
      title: 'Scheduled Agent-to-Agent',
      blurb:
        'The same NHI - A2A - Secrets chain as the chat demo, kicked off by a scheduler instead of a question. This page and its endpoint are unauthenticated — the only identity on the wire is the service app’s, via client_credentials + private_key_jwt.',
      toolLabel: 'Finance tool',
      tools: [
        { value: 'get_customer_arr', label: 'Customer ARR' },
        { value: 'get_customer_payment_details', label: 'Customer Payments' },
      ],
    },
  },
  'nhi-a2a-service-account': {
    id: 'nhi-a2a-service-account',
    name: 'NHI - A2A - Service Accounts',
    tagline: 'service app → Inventory Agent → Finance Agent → Service Account Creds → Finance API',
    description:
      'Agent-to-agent with a non-human identity, ending at a password-protected API. A service app gets a token via client_credentials and the Inventory Agent gets a token for the Finance Agent, exactly as in NHI - A2A; the Finance Agent then exchanges that token for a managed service-account username/password from Okta Privileged Access and calls the Finance REST API with HTTP Basic.',
    accent: '#6d28d9',
    // No user or A2A login step — this flow runs entirely on the service identity.
    prependLogin: false,
    suggestions: [
      { label: 'Get Customer ARR', text: 'Get customer ARR' },
      { label: 'Get Customer Payments', text: 'Get customer payments' },
    ],
    scheduler: {
      badge: 'NHI · NO HUMAN LOGIN',
      title: 'Scheduled Agent-to-Agent',
      blurb:
        'The same NHI - A2A - Service Accounts chain as the chat demo, kicked off by a scheduler instead of a question. This page and its endpoint are unauthenticated — the only identity on the wire is the service app’s, via client_credentials + private_key_jwt.',
      toolLabel: 'Finance tool',
      tools: [
        { value: 'get_customer_arr', label: 'Customer ARR' },
        { value: 'get_customer_payment_details', label: 'Customer Payments' },
      ],
    },
  },
  'sts-github': {
    id: 'sts-github',
    name: 'HI - STS Broker (GitHub)',
    tagline: 'Agent → STS Brokered Consent → Resource Token → Protected GitHub Resource',
    description:
      'Exchange the user’s ID token for a GitHub access token brokered by Okta. If consent is needed, Okta returns interaction_required — authorize, then retry — and the agent reads the repository’s pull requests with the brokered token.',
    accent: '#6e40c9',
    // GitHub is an external provider, so the resource the agent reaches is third-party.
    resourceParty: '3P',
    suggestions: [
      { label: 'Read pull requests', text: 'Read pull requests' },
      { label: 'Create a pull request', text: 'Create a pull request' },
    ],
    stsRevoke: true,
    greeting: 'Click “Read pull requests” or “Create a pull request” to start.',
    placeholder: 'Ask the agent to read pull requests…',
  },
  'sts-atlassian': {
    id: 'sts-atlassian',
    name: 'HI - STS Broker (Atlassian)',
    tagline: 'Agent → STS Brokered Consent → Resource Token → Atlassian MCP (Jira)',
    description:
      'Exchange the user’s ID token for an Atlassian access token brokered by Okta. If consent is needed, Okta returns interaction_required — authorize, then retry — and the agent calls Atlassian’s MCP server with the brokered token to read and create Jira tickets.',
    accent: '#0052cc',
    // Atlassian is an external provider, so the resource the agent reaches is third-party.
    resourceParty: '3P',
    suggestions: [
      { label: 'Read Jira tickets', text: 'Read Jira tickets' },
      { label: 'Create a Jira ticket', text: 'Create a new Jira ticket' },
    ],
    stsRevoke: true,
    greeting: 'Click “Read Jira tickets” or “Create a Jira ticket” to start.',
    placeholder: 'Ask the agent to read or create Jira tickets…',
  },
  'xaa-atlassian': {
    id: 'xaa-atlassian',
    name: 'HI - Cross-App Access (Atlassian)',
    note: 'Using subject id_token · Atlassian registered via DCR',
    testNote: 'Use oktaforai@atko.email for testing',
    tagline: 'Agent → id-JAG → Atlassian Access Token → Atlassian MCP (Jira)',
    description:
      'The agent registers itself with Atlassian once via Dynamic Client Registration. On each run it exchanges the user’s ID token for an id-JAG targeted at Atlassian, redeems it at Atlassian’s authorization server for an Atlassian access token, and calls Atlassian’s Rovo MCP server to read and create Jira tickets — no consent screen, no Okta-stored Atlassian token.',
    accent: '#2684ff',
    resourceParty: '3P',
    // Shows the collapsed one-time DCR panel above the steps (SequencePane).
    prerequisite: 'atlassian-dcr',
    suggestions: [
      { label: 'Read Jira tickets', text: 'Read Jira tickets' },
      { label: 'Create a Jira ticket', text: 'Create a new Jira ticket' },
    ],
    greeting: 'Click “Read Jira tickets” or “Create a Jira ticket” to start.',
    placeholder: 'Ask the agent to read or create Jira tickets…',
  },
  'xaa-gcp': {
    id: 'xaa-gcp',
    name: 'HI - Cross-App Access (Google Cloud via WIF)',
    note: 'Using subject id_token · Google Workload Identity Federation',
    tagline: 'Agent → id-JAG → Okta Token (aud = Google) → Google STS → BigQuery / Workspace',
    description:
      'Google does not accept id-JAGs, so the agent redeems the id-JAG at an Okta Custom Authorization Server whose audience is the Google workload identity provider. Google STS trusts that Okta issuer and swaps the token for a short-lived federated token, which the agent uses to query BigQuery as the user, or to reach Google Drive by impersonating a service account. No Google service account key anywhere.',
    accent: '#4285f4',
    resourceParty: '3P',
    testNote: 'Use oktaforai@o4aa.atko.rocks for testing',
    suggestions: [
      { label: 'Query BigQuery', text: 'Query BigQuery' },
      { label: 'List my Drive files (DWD)', text: 'List my Google Drive files' },
      { label: 'List Drive files (Shared)', text: 'List Google Drive files shared with the agent' },
    ],
    greeting: 'Pick an option below: query BigQuery, or list Google Drive files with domain-wide delegation (DWD) or Shared mode.',
    placeholder: 'Ask the agent to query BigQuery or list Google Drive files…',
    // Explainer panel shown above the suggestion chips (Chat.jsx).
    chatInfo: {
      title: 'How the agent reaches Google',
      intro:
        'BigQuery accepts the Google federated token (T4) directly. Google Drive does not, so the agent uses that token to impersonate a service account, in one of two modes:',
      items: [
        {
          label: 'Query BigQuery',
          tag: 'Direct',
          body: 'The federated token calls BigQuery as the signed-in user. Google IAM authorizes that user (or the agent) on the dataset; no service account is involved.',
        },
        {
          label: 'DWD (domain-wide delegation)',
          tag: 'Acts as the user',
          body: 'The service account signs a JWT with sub = your email (signJwt), then trades it at Google OAuth for a token that IS you. The agent sees your own Drive. Needs a Workspace admin to authorize the service account for the Drive scope; Okta and Workspace users must match.',
        },
        {
          label: 'Shared',
          tag: 'Acts as the service account',
          body: 'One generateAccessToken call returns a token for the service account itself. The agent sees only files someone shared with that service account. No Workspace admin setup, but the result is not tied to the user.',
        },
      ],
    },
  },
  'agent-gateway': {
    id: 'agent-gateway',
    name: 'Okta Agent Gateway (MCP)',
    note: 'Agent → Agent Gateway → MCP (STS to the backend)',
    tagline: 'Agent → Okta Agent Gateway MCP URL → discovered auth → tools/list · tools/call → backend MCP via STS',
    description:
      'The agent knows only the gateway’s MCP URL. It discovers how to authenticate from the gateway itself (401 → protected-resource metadata → authorization server), signs the user in, then lists and calls the gateway’s tools from the chat. Behind the gateway, Okta brokers a token to the backend MCP resource with STS — the agent never sees it.',
    accent: '#00297a',
    resourceParty: '3P',
    // The gateway sign-in replaces the app login steps; the Tester has no step catalog for it.
    prependLogin: false,
    noTester: true,
    toolChips: true,
    suggestions: [
      { label: 'List tools', text: 'List tools' },
      { label: 'Re-authenticate', text: 'reset' },
    ],
    greeting: 'Click “List tools” to connect to the Okta Agent Gateway and see the tools it exposes.',
    placeholder: 'List tools, or: call <tool> {"arg": "value"}',
  },  'agent-gateway-xaa-atlassian': {
    id: 'agent-gateway-xaa-atlassian',
    name: 'Okta Agent Gateway · Cross-App Access (Atlassian)',
    note: 'Agent → Agent Gateway → Atlassian MCP (Cross-App Access to the backend)',
    tagline: 'Agent → Okta Agent Gateway MCP URL → discovered auth → tools/list · tools/call → Atlassian MCP via Cross-App Access',
    description:
      'The agent knows only the gateway’s MCP URL. It discovers how to authenticate from the gateway itself (401 → protected-resource metadata → authorization server), signs the user in, then lists and calls the gateway’s tools from the chat. Behind the gateway, Okta uses Cross-App Access to get an Atlassian token for the user (an id-JAG redeemed at Atlassian) and calls Atlassian’s MCP — the agent never sees it.',
    accent: '#1d4ed8',
    resourceParty: '3P',
    // The gateway sign-in replaces the app login steps; the Tester has no step catalog for it.
    prependLogin: false,
    noTester: true,
    toolChips: true,
    suggestions: [
      { label: 'List tools', text: 'List tools' },
      { label: 'Re-authenticate', text: 'reset' },
    ],
    greeting: 'Click “List tools” to connect to the Okta Agent Gateway and see the tools it exposes.',
    placeholder: 'List tools, or: call <tool> {"arg": "value"}',
  },
  'agent-gateway-xaa-1p': {
    id: 'agent-gateway-xaa-1p',
    name: 'Okta Agent Gateway · Cross-App Access (1P MCP)',
    note: 'Agent → Agent Gateway → your own MCP (Cross-App Access to the backend)',
    tagline: 'Agent → Okta Agent Gateway MCP URL → discovered auth → tools/list · tools/call → 1P Self Hosted MCP via Cross-App Access',
    description:
      'The agent knows only the gateway’s MCP URL. It discovers how to authenticate from the gateway itself (401 → protected-resource metadata → authorization server), signs the user in, then lists and calls the gateway’s tools from the chat. Behind the gateway, Okta uses Cross-App Access to get a token for your own MCP server (an id-JAG redeemed at the resource’s Okta authorization server) and calls the self-hosted Inventory MCP — the agent never sees it.',
    accent: '#1d4ed8',
    resourceParty: '1P',
    // The gateway sign-in replaces the app login steps; the Tester has no step catalog for it.
    prependLogin: false,
    noTester: true,
    toolChips: true,
    suggestions: [
      { label: 'List tools', text: 'List tools' },
      { label: 'Re-authenticate', text: 'reset' },
    ],
    greeting: 'Click “List tools” to connect to the Okta Agent Gateway and see the tools it exposes.',
    placeholder: 'List tools, or: call <tool> {"arg": "value"}',
  },
  'agent-gateway-xaa': {
    id: 'agent-gateway-xaa',
    name: 'Okta Agent Gateway - Cross-App Access (Initiate with access_token)',
    cardSuffix: '(Initiate with access_token)',
    note: 'Using subject access_token',
    tagline: 'Web App → id-JAG → Gateway Access Token → Gateway tools/list',
    description:
      'The user signs in to a separate web app. Its access token is exchanged at the org authorization server for an id-JAG whose audience is the Agent Gateway’s authorization server, redeemed there for a gateway access token, then used to list the gateway’s MCP tools.',
    accent: '#0e7490',
    resourceParty: '3P',
    // Runs on the web app login (T0/T1 from the xaa-webapp login are prepended).
    authContext: 'webapp',
    noTester: true,
    suggestions: [{ label: 'List gateway tools', text: 'List gateway tools' }],
    greeting: 'Click “List gateway tools” to reach the Okta Agent Gateway with Cross-App Access.',
    placeholder: 'List gateway tools',
  },
};

// ── Authentication Patterns ──
// Four agents, one per client-authentication method. Every one runs the same
// "HI - Cross-App Access (Initiate with id_token)" chain: the agent is the OIDC client
// (T0/T1), then T2 id-JAG and T3 resource token — all authenticated the same way.
const authPattern = (pattern, fields) => ({
  id: `authp-${pattern}`,
  authContext: 'authp',
  authPattern: pattern,
  note: 'Initiate with id_token',
  // These cards compare client authentication, not agent/resource ownership.
  hideParties: true,
  suggestions: INVENTORY_SUGGESTIONS,
  ...fields,
});

export const AUTH_PATTERN_FLOWS = {
  'authp-pkjwt': authPattern('pkjwt', {
    name: 'Public / Private Key',
    tagline: 'private_key_jwt → id-JAG → Resource Access Token → Protected MCP',
    description:
      'The agent proves its identity at every /token call with a short-lived JWT signed by its private key. Okta verifies it against the public JWK registered on the agent — no shared secret exists anywhere.',
    accent: '#16c784',
    usage: {
      label: 'Confidential agents',
      examples: 'Backend services, cloud-hosted agents, keys in KMS / HSM / vault',
    },
  }),
  'authp-secret': authPattern('secret', {
    name: 'Client ID / Client Secret',
    tagline: 'client_secret_basic → id-JAG → Resource Access Token → Protected MCP',
    description:
      'The agent authenticates with a client ID and a shared client secret (HTTP Basic). Simple, but the secret is a long-lived bearer credential that must be stored, rotated and protected.',
    accent: '#f59e0b',
    usage: {
      label: 'Confidential agents (shared secret)',
      examples: 'Internal tools, prototypes, platforms that only support client secrets',
    },
  }),
  'authp-public': authPattern('public', {
    name: 'Client ID Only',
    tagline: 'client_id (public client) → id-JAG → Resource Access Token → Protected MCP',
    description:
      'A public client: the agent sends only its client_id — PKCE protects the authorization code, but nothing proves which software is calling at /token.',
    accent: '#ef4444',
    usage: {
      label: 'Public agents',
      examples: 'Desktop / CLI agents, local MCP clients, browser extensions, mobile apps',
    },
  }),
  'authp-cimd': authPattern('cimd', {
    name: 'CIMD (Client ID Metadata Document)',
    tagline: 'client_id = metadata URL → id-JAG → Resource Access Token → Protected MCP',
    description:
      'The client_id is an HTTPS URL to a JSON document this app hosts. Okta fetches it to learn the agent’s redirect URIs and its jwks_uri, then verifies the agent’s private_key_jwt — no pre-registered keys.',
    accent: '#8b5cf6',
    usage: {
      label: 'Open-ecosystem agents',
      examples: 'Third-party MCP clients and AI apps not pre-registered in Okta',
    },
  }),
  'authp-spiffe': authPattern('spiffe', {
    name: 'SPIFFE (Workload Identity)',
    tagline: 'JWT-SVID (jwt-spiffe) → id-JAG → Resource Access Token → Protected MCP',
    description:
      'The agent has no key or secret registered in Okta. SPIRE attests the workload and issues a short-lived JWT-SVID (spiffe://…); the agent sends it as its client_assertion and Okta verifies it against the trusted SPIFFE trust domain.',
    accent: '#0ea5e9',
    // The Tester has no SPIFFE (jwt-spiffe) client authentication.
    noTester: true,
    usage: {
      label: 'Attested workloads',
      examples: 'Agents on Kubernetes, VMs or cloud instances attested by SPIRE — no static credentials',
    },
  }),
};
Object.assign(FLOWS, AUTH_PATTERN_FLOWS);

export const FLOW_LIST = Object.values(FLOWS);
