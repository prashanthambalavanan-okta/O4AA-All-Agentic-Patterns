// Navigation taxonomy for the target explorer. Flow *content* (names, taglines,
// descriptions, ARCHITECTURE steps) stays in flows.js / architecture.js; this file only
// says where each flow sits (identity → target) and derives display text from it.
import { FLOWS, AUTH_PATTERN_FLOWS } from './flows.js';
import { ARCHITECTURE } from './architecture.js';
import { getNode, MAP_ROOTS } from './patternMap.js';

// Top-level tabs. `label` is the tab text, `title` the header text while the tab is open.
export const ROOTS = [
  { id: 'hi-map', label: 'Human Identity · Agent Authorization', title: 'Human Identity · Agent Authorization Patterns' },
  { id: 'nhi-map', label: 'Non-Human Identity · Agent Authorization', title: 'Non-Human Identity · Agent Authorization Patterns' },
  { id: 'use-case', label: 'Find Your Pattern', title: 'Agent Authorization Patterns' },
  { id: 'auth', label: 'Agent Authentication Patterns', title: 'Agent Authentication Patterns' },
];
export const DEFAULT_ROOT = 'hi-map';
export const isMapRoot = (root) => !!MAP_ROOTS[root];

export const IDENTITIES = {
  HI: {
    name: 'Human identity',
    short: 'A signed-in person delegates to the agent',
    def: 'A signed-in person delegates to an agent. The agent acts on their behalf and every token traces back to them.',
  },
  NHI: {
    name: 'Non-human identity',
    short: 'A service identity, no one signed in',
    def: 'No one is logged in. The agent is a service identity and authenticates on its own.',
  },
};

// What the agent connects to. The agent itself always starts the flow, so it is not a level.
export const TARGETS = {
  mcp1p: {
    name: '1P MCP',
    def: 'An MCP server in your own Okta org, protected by Okta (first party).',
  },
  mcp3p: {
    name: '3P MCP',
    def: 'A third-party MCP server or SaaS, such as Atlassian or Google, reached through STS or Cross-App Access.',
  },
  agent: {
    name: 'Agent',
    def: 'Another agent. Each hop mints a new id-JAG, so the chain stays auditable.',
  },
  api: {
    name: 'API',
    def: 'A REST API, reached with a vaulted secret, a service account, or an OAuth bearer token from Cross-App Access.',
  },
  gateway: {
    name: 'Gateway',
    def: 'The Okta Agent Gateway. The agent only knows the gateway’s MCP URL; Okta brokers the backend.',
  },
};
const TARGET_ORDER = ['mcp1p', 'mcp3p', 'agent', 'api', 'gateway'];

// flow id → [identity, target]. Every non-auth flow in flows.js must appear here.
// (Boxes in the design diagram with no flow yet, e.g. HI → API → OAuth 2.0 → Inventory API, are
// simply absent until a flow exists.)
const CLASSIFICATION = {
  xaa: ['HI', 'mcp1p'],
  'xaa-webapp': ['HI', 'mcp1p'],
  'hi-saml': ['HI', 'mcp1p'],
  'xaa-atlassian': ['HI', 'mcp3p'],
  'xaa-gcp': ['HI', 'mcp3p'],
  'sts-atlassian': ['HI', 'mcp3p'],
  'sts-github': ['HI', 'mcp3p'],
  'hi-a2a': ['HI', 'agent'],
  'hi-a2a-secrets': ['HI', 'agent'],
  'hi-a2a-service-account': ['HI', 'agent'],
  'hi-a2a-sts-atlassian': ['HI', 'agent'],
  'hi-a2a-xaa-atlassian': ['HI', 'agent'],
  'hi-a2a-api': ['HI', 'agent'],
  secrets: ['HI', 'api'],
  'xaa-webapp-api': ['HI', 'api'],
  'service-account': ['HI', 'api'],
  'agent-gateway': ['HI', 'gateway'],
  'agent-gateway-xaa-atlassian': ['HI', 'gateway'],
  'agent-gateway-xaa-1p': ['HI', 'gateway'],
  'agent-gateway-xaa': ['HI', 'gateway'],
  'client-credentials': ['NHI', 'mcp1p'],
  'nhi-a2a': ['NHI', 'agent'],
  'nhi-a2a-secrets': ['NHI', 'agent'],
  'nhi-a2a-service-account': ['NHI', 'agent'],
  'nhi-a2a-api': ['NHI', 'agent'],
  'nhi-secrets': ['NHI', 'api'],
  'nhi-service-account': ['NHI', 'api'],
  'client-credentials-api': ['NHI', 'api'],
  'secrets-atlassian': ['NHI', 'api'],
  'secrets-atlassian-token': ['NHI', 'api'],
};
export const CLASSIFIED_IDS = Object.keys(CLASSIFICATION);

// How the agent obtains the credential for the resource — the cross-cutting filter.
export const MECHANISMS = {
  XAA: { label: 'XAA', name: 'Cross-App Access (id-JAG)' },
  STS: { label: 'STS', name: 'STS broker (Okta-brokered token)' },
  OPA: { label: 'OPA', name: 'Okta Privileged Access (vaulted secret)' },
};
// Extra filters that cut across mechanisms (A2A flows still count as XAA).
export const EXTRA_FILTERS = {
  A2A: { label: 'A2A', name: 'Agent-to-agent (one agent calls another)', match: (id) => CLASSIFICATION[id]?.[1] === 'agent' },
};
export const FILTERS = { ...MECHANISMS, ...EXTRA_FILTERS };
const MECH_OF = {
  xaa: 'XAA', 'xaa-webapp': 'XAA', 'hi-saml': 'XAA', 'xaa-atlassian': 'XAA', 'xaa-gcp': 'XAA',
  'hi-a2a': 'XAA', 'nhi-a2a': 'XAA', 'client-credentials': 'XAA', 'agent-gateway-xaa': 'XAA',
  'sts-github': 'STS', 'sts-atlassian': 'STS', 'agent-gateway': 'STS', 'hi-a2a-sts-atlassian': 'STS', 'hi-a2a-xaa-atlassian': 'XAA', 'agent-gateway-xaa-atlassian': 'XAA', 'agent-gateway-xaa-1p': 'XAA',
  secrets: 'OPA', 'service-account': 'OPA', 'secrets-atlassian': 'OPA', 'secrets-atlassian-token': 'OPA',
  'nhi-secrets': 'OPA', 'nhi-service-account': 'OPA', 'hi-a2a-secrets': 'OPA', 'hi-a2a-service-account': 'OPA',
  'nhi-a2a-secrets': 'OPA', 'nhi-a2a-service-account': 'OPA',
  // OAuth Bearer API flows: the token still comes from Cross-App Access.
  'xaa-webapp-api': 'XAA', 'client-credentials-api': 'XAA', 'hi-a2a-api': 'XAA', 'nhi-a2a-api': 'XAA',
};
export const mechanismOf = (id) => MECH_OF[id] || null;

export const isAuthFlow = (id) => !!AUTH_PATTERN_FLOWS[id];

/** { root, identity, target } for any flow id, or null if unknown. */
export function classify(id) {
  if (isAuthFlow(id)) return { root: 'auth', identity: null, target: null };
  const c = CLASSIFICATION[id];
  return c ? { root: 'use-case', identity: c[0], target: c[1] } : null;
}

const matches = (id, mech) => !mech || (EXTRA_FILTERS[mech] ? EXTRA_FILTERS[mech].match(id) : MECH_OF[id] === mech);
const visible = (id, hidden, mech) => !hidden.includes(id) && !!FLOWS[id] && matches(id, mech);

export function flowsFor(identity, target, hidden = [], mech = '') {
  return CLASSIFIED_IDS.filter(
    (id) => CLASSIFICATION[id][0] === identity && CLASSIFICATION[id][1] === target && visible(id, hidden, mech)
  ).map((id) => FLOWS[id]);
}
export const countFor = (identity, target, hidden = [], mech = '') => flowsFor(identity, target, hidden, mech).length;
export const identityCount = (identity, hidden = [], mech = '') =>
  TARGET_ORDER.reduce((n, p) => n + countFor(identity, p, hidden, mech), 0);
/** Patterns that have at least one visible flow for this identity. */
export const targetsFor = (identity, hidden = [], mech = '') => TARGET_ORDER.filter((p) => countFor(identity, p, hidden, mech) > 0);
export const identitiesWithFlows = (hidden = [], mech = '') => Object.keys(IDENTITIES).filter((i) => identityCount(i, hidden, mech) > 0);
export const authFlows = (hidden = []) => Object.keys(AUTH_PATTERN_FLOWS).filter((id) => visible(id, hidden, '')).map((id) => FLOWS[id]);
/** Number of visible use-case flows per mechanism ('' = all). */
export const mechCount = (mech, hidden = []) => CLASSIFIED_IDS.filter((id) => visible(id, hidden, mech)).length;
/** Drop any part of the selection the active filter no longer shows. */
export function normalizeNav(nav, hidden = []) {
  if (nav.root !== 'use-case') return nav;
  const m = nav.mech || '';
  let { identity, target, flow } = nav;
  if (identity && !identityCount(identity, hidden, m)) identity = target = flow = null;
  if (target && !countFor(identity, target, hidden, m)) target = flow = null;
  if (flow && !flowsFor(identity, target, hidden, m).some((f) => f.id === flow)) flow = null;
  return { ...nav, identity, target, flow };
}

// ── Display text derived from the existing flow definitions ──
const stripIdentity = (s) => s.replace(/^(N?HI) - /, '');

export const flowTitle = (f) => stripIdentity(f.name).trim();
/** One-line subtitle: the flow's note (e.g. "Using subject id_token"), else the token chain. */
export const flowSub = (f) => f.note || f.tagline;
export const tokenPath = (f) => f.tagline.split('→').map((s) => s.trim()).filter(Boolean);
export const flowSteps = (f) => ARCHITECTURE[f.id]?.steps || [];

// ── Routing: #/hi-map/HI.gateway.mcp.sts  ·  #/use-case/HI/single/xaa?m=XAA  ·  #/auth/authp-pkjwt ──
export function parseHash(hash) {
  const [path, query = ''] = (hash || '').replace(/^#\/?/, '').split('?');
  const [root, a, b, c] = path.split('/').filter(Boolean);
  if (!root) return { root: DEFAULT_ROOT, identity: null, target: null, flow: null, mech: '', node: null };
  if (isMapRoot(root)) {
    const node = a && getNode(a)?.identity === MAP_ROOTS[root] ? a : null;
    return { root, identity: null, target: null, flow: null, mech: '', node };
  }
  if (root === 'auth') return { root: 'auth', identity: null, target: null, flow: a && isAuthFlow(a) ? a : null, mech: '' };
  const m = new URLSearchParams(query).get('m');
  const mech = FILTERS[m] ? m : '';
  const identity = IDENTITIES[a] ? a : null;
  const target = identity && TARGETS[b] ? b : null;
  const flow = target && FLOWS[c] && classify(c)?.identity === identity && classify(c)?.target === target ? c : null;
  return normalizeNav({ root: 'use-case', identity, target, flow, mech });
}
export function buildHash(nav) {
  if (isMapRoot(nav.root)) return nav.node ? `#/${nav.root}/${nav.node}` : `#/${nav.root}`;
  if (nav.root === 'auth') return nav.flow ? `#/auth/${nav.flow}` : '#/auth';
  const path = '#/' + ['use-case', nav.identity, nav.identity && nav.target, nav.target && nav.flow].filter(Boolean).join('/');
  return nav.mech ? `${path}?m=${nav.mech}` : path;
}
/** Selection that shows a given flow (used when returning from a login with ?flow=). */
export function navForFlow(id) {
  const c = classify(id);
  return c ? { ...c, flow: id, mech: '' } : { root: 'use-case', identity: null, target: null, flow: null, mech: '' };
}
