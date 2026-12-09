// One block diagram per flow. Rows/cols are grid slots (see diagramLayout.js):
//   col 0 actor · col 1 agent · col 2 Okta · col 3 resource.   kinds: actor agent okta res tp (third party)
// Edge: [from, to, step, label, { dashed?, at? }]. A dashed edge with an empty step is a hand-off
// (no HTTP call of its own). Step ids match ARCHITECTURE[flow].steps so tooltips can show their titles.

const USER = ['user', 'User', 'browser', 0, 0, 'actor'];
const AGENT = ['agent', 'Agent', '', 1, 1, 'agent'];
const OKTA = ['okta', 'Okta', 'Org AS', 2, 0, 'okta'];
const RAS = ['ras', 'Resource AS', 'Okta custom AS', 2, 2, 'okta'];
const INV = ['mcp', 'Inventory MCP', '', 3, 1, 'res'];

const XAA = {
  nodes: [USER, AGENT, OKTA, RAS, INV],
  edges: [
    ['user', 'okta', 'T0', 'sign in'],
    ['agent', 'okta', 'T1', 'login'],
    ['agent', 'okta', 'T2', 'id-JAG'],
    ['agent', 'ras', 'T3', 'token'],
    ['agent', 'mcp', 'T4', 'tool call'],
  ],
};

export const DIAGRAMS = {
  xaa: XAA,

  'xaa-webapp': {
    nodes: [USER, ['web', 'Web App', 'login client', 0, 1, 'actor'], AGENT, OKTA, RAS, INV],
    edges: [
      ['user', 'okta', 'T0', 'sign in'],
      ['web', 'okta', 'T1', 'login', { at: 0.45 }],
      ['web', 'agent', '', 'token', { dashed: true }],
      ['agent', 'okta', 'T2', 'id-JAG'],
      ['agent', 'ras', 'T3', 'token'],
      ['agent', 'mcp', 'T4', 'tool call'],
    ],
  },

  'hi-saml': {
    nodes: [['user', 'User', 'SAML app', 0, 1, 'actor'], AGENT, OKTA, RAS, INV],
    edges: [
      ['user', 'agent', 'T1', 'SSO'],
      ['agent', 'okta', 'T2', 'refresh'],
      ['agent', 'okta', 'T3', 'id-JAG'],
      ['agent', 'ras', 'T4', 'token'],
      ['agent', 'mcp', 'T5', 'tool call'],
    ],
  },

  secrets: {
    nodes: [USER, AGENT, ['idp', 'Okta', 'sign-in', 2, 0, 'okta'], ['vault', 'Okta Org AS', 'OPA vault', 2, 2, 'okta'], ['mcp', 'Inventory MCP', 'HTTP Basic', 3, 1, 'res']],
    edges: [
      ['user', 'idp', 'T0', 'sign in'],
      ['agent', 'idp', 'T1', 'login'],
      ['agent', 'vault', 'T2', 'get secret'],
      ['agent', 'mcp', 'T3', 'Basic auth'],
    ],
  },

  'service-account': {
    nodes: [USER, AGENT, ['idp', 'Okta', 'sign-in', 2, 0, 'okta'], ['vault', 'Okta Org AS', 'service accounts', 2, 2, 'okta'], ['mcp', 'Inventory MCP', 'HTTP Basic', 3, 1, 'res']],
    edges: [
      ['user', 'idp', 'T0', 'sign in'],
      ['agent', 'idp', 'T1', 'login'],
      ['agent', 'vault', 'T2', 'get creds'],
      ['agent', 'mcp', 'T3', 'Basic auth'],
    ],
  },

  'client-credentials': {
    nodes: [['svc', 'Service App', 'no user', 0, 0, 'actor'], ['sas', 'Service AS', 'Okta', 1, 0, 'okta'], AGENT, OKTA, RAS, INV],
    edges: [
      ['svc', 'sas', 'T1', 'token'],
      ['svc', 'agent', '', 'token', { dashed: true }],
      ['agent', 'okta', 'T2', 'id-JAG'],
      ['agent', 'ras', 'T3', 'token'],
      ['agent', 'mcp', 'T4', 'tool call'],
    ],
  },

  'secrets-atlassian': {
    nodes: [
      ['svc', 'Service App', 'no user', 0, 0, 'actor'], ['sas', 'Service AS', 'Okta', 1, 0, 'okta'], AGENT,
      ['vault', 'Okta Org AS', 'OPA vault', 2, 0, 'okta'], ['atl', 'Atlassian AS', '', 2, 2, 'tp'], ['jira', 'Jira API', 'Scrum board', 3, 1, 'tp'],
    ],
    edges: [
      ['svc', 'sas', 'T1', 'token'],
      ['svc', 'agent', '', 'token', { dashed: true }],
      ['agent', 'vault', 'T2', 'get creds'],
      ['agent', 'atl', 'T3', 'token'],
      ['agent', 'jira', 'T4', 'read board'],
    ],
  },

  'secrets-atlassian-token': {
    nodes: [
      ['svc', 'Service App', 'no user', 0, 0, 'actor'], ['sas', 'Service AS', 'Okta', 1, 0, 'okta'], AGENT,
      ['vault', 'Okta Org AS', 'OPA vault', 2, 0, 'okta'], ['jira', 'Jira API', 'Scrum board', 3, 1, 'tp'],
    ],
    edges: [
      ['svc', 'sas', 'T1', 'token'],
      ['svc', 'agent', '', 'token', { dashed: true }],
      ['agent', 'vault', 'T2', 'get token'],
      ['agent', 'jira', 'T3', 'read board'],
    ],
  },

  'hi-a2a': {
    nodes: [
      ['user', 'User', 'browser', 1, 0, 'actor'], ['a1', 'Inventory Agent', 'Agent 1', 0, 1, 'agent'], ['org', 'Okta Org AS', '', 1, 1, 'okta'], ['as2', 'Agent 2 AS', 'Okta', 1, 2, 'okta'],
      ['a2', 'Finance Agent', 'Agent 2', 2, 1, 'agent'], ['fas', 'Finance MCP AS', 'Okta', 2, 2, 'okta'], ['fmcp', 'Finance MCP', '', 3, 1, 'res'],
    ],
    edges: [
      ['user', 'org', 'T0', 'sign in'],
      ['a1', 'org', 'T1–T2', 'login, id-JAG'],
      ['a1', 'as2', 'T3', 'token'],
      ['as2', 'a2', '', 'token', { dashed: true }],
      ['a2', 'org', 'T4', 'id-JAG'],
      ['a2', 'fas', 'T5', 'token'],
      ['a2', 'fmcp', 'T6', 'call'],
    ],
  },

  'nhi-a2a': {
    nodes: [
      ['svc', 'Service App', 'no user', 0, 0, 'actor'], ['sas', 'Service AS', 'Okta', 1, 0, 'okta'], ['a1', 'Inventory Agent', 'Agent 1', 0, 1, 'agent'],
      ['org', 'Okta Org AS', '', 1, 1, 'okta'], ['as2', 'Agent 2 AS', 'Okta', 1, 2, 'okta'], ['a2', 'Finance Agent', 'Agent 2', 2, 1, 'agent'],
      ['fas', 'Finance MCP AS', 'Okta', 2, 2, 'okta'], ['fmcp', 'Finance MCP', '', 3, 1, 'res'],
    ],
    edges: [
      ['svc', 'sas', 'T1', 'token'],
      ['svc', 'a1', '', 'token', { dashed: true }],
      ['a1', 'org', 'T2', 'id-JAG'],
      ['a1', 'as2', 'T3', 'token'],
      ['as2', 'a2', '', 'token', { dashed: true }],
      ['a2', 'org', 'T4', 'id-JAG'],
      ['a2', 'fas', 'T5', 'token'],
      ['a2', 'fmcp', 'T6', 'call'],
    ],
  },

  'sts-atlassian': {
    nodes: [USER, AGENT, ['okta', 'Okta', 'Org AS · STS', 2, 0, 'okta'], ['atl', 'Atlassian MCP', 'Jira', 3, 1, 'tp']],
    edges: [
      ['user', 'okta', 'T0', 'sign in'],
      ['agent', 'okta', 'T1', 'login'],
      ['agent', 'okta', 'T2', 'STS token'],
      ['agent', 'atl', 'T3–T4', 'tool call'],
    ],
  },

  'sts-github': {
    nodes: [USER, AGENT, ['okta', 'Okta', 'Org AS · STS', 2, 0, 'okta'], ['gh', 'GitHub', 'pull requests', 3, 1, 'tp']],
    edges: [
      ['user', 'okta', 'T0', 'sign in'],
      ['agent', 'okta', 'T1', 'login'],
      ['agent', 'okta', 'T2', 'STS token'],
      ['agent', 'gh', 'T3', 'read / open PR'],
    ],
  },

  'xaa-atlassian': {
    nodes: [USER, AGENT, OKTA, ['atl', 'Atlassian AS', '', 2, 2, 'tp'], ['mcp', 'Atlassian MCP', 'Jira', 3, 1, 'tp']],
    edges: [
      ['user', 'okta', 'T0', 'sign in'],
      ['agent', 'okta', 'T1', 'login'],
      ['agent', 'okta', 'T2', 'id-JAG'],
      ['agent', 'atl', 'P0', 'register', { dashed: true }],
      ['agent', 'atl', 'T3', 'token'],
      ['agent', 'mcp', 'T4–T5', 'tool call'],
    ],
  },

  'xaa-gcp': {
    nodes: [
      USER, AGENT, OKTA, ['cas', 'Okta Custom AS', 'aud = Google', 2, 2, 'okta'],
      ['sts', 'Google STS', '', 3, 1, 'tp'], ['bq', 'BigQuery', 'as the user', 3, 2, 'tp'],
    ],
    edges: [
      ['user', 'okta', 'T0', 'sign in'],
      ['agent', 'okta', 'T1', 'login'],
      ['agent', 'okta', 'T2', 'id-JAG'],
      ['agent', 'cas', 'T3', 'token'],
      ['agent', 'sts', 'T4', 'federate'],
      ['sts', 'bq', 'T5', 'query', { at: 0.5 }],
    ],
  },

  'agent-gateway': {
    nodes: [
      USER, AGENT, ['okta', 'Okta', 'auth server', 2, 0, 'okta'], ['gw', 'Agent Gateway', 'Okta', 3, 1, 'okta'], ['be', 'Backend MCP', 'token via STS', 3, 2, 'res'],
    ],
    edges: [
      ['user', 'okta', 'T4', 'sign in'],
      ['agent', 'okta', 'T3, T5', 'metadata, token'],
      ['agent', 'gw', 'T1–T2', 'discover'],
      ['agent', 'gw', 'T6–T8', 'tools'],
      ['gw', 'be', '', 'STS', { dashed: true }],
    ],
  },

  'agent-gateway-xaa': {
    nodes: [
      USER, ['web', 'Web App', 'login client', 0, 1, 'actor'], AGENT, ['okta', 'Okta Org AS', '', 2, 0, 'okta'],
      ['gas', 'Gateway AS', 'Okta', 2, 2, 'okta'], ['gw', 'Agent Gateway', 'Okta', 3, 1, 'okta'],
    ],
    edges: [
      ['user', 'okta', 'T0', 'sign in'],
      ['web', 'okta', 'T1', 'login', { at: 0.45 }],
      ['web', 'agent', '', 'token', { dashed: true }],
      ['agent', 'okta', 'T2', 'id-JAG'],
      ['agent', 'gas', 'T3', 'token'],
      ['agent', 'gw', 'T4', 'tools/list'],
    ],
  },
};

// The four Authentication Patterns agents all run the "Login as agent" chain.
for (const k of ['pkjwt', 'secret', 'public', 'cimd']) DIAGRAMS[`authp-${k}`] = XAA;
