// The Agent Authorization Patterns map (tabs 1 and 2): one page per identity, laid out as
// lanes L1 Who → L2 Agent → L3 Agent 2 → L4a Okta Gateway → L4b Customer API Gateway → L5 Resources.
// Each lane-to-resources path is a "band"; each band has an MCP and an API group, each group
// lists mechanisms, and a mechanism may list the resources it reaches.
//
// Status (box colour on the design):
//   live      — integration exists and is set up in the demo app (green)
//   available — integration exists, not set up in the demo app (yellow)
//   roadmap   — on the roadmap (red)
//   future    — applicable once the Agent Gateway supports non-human identities (grey)
//   none      — shown for context, no status (white)
//
// `flows` lists the runnable demo flows (flows.js ids) behind a box. Every box opens a pattern
// page (PatternPage.jsx); `about` text below is the place to grow that page's content.

export const STATUS = {
  live: { label: 'Set up in demo app', long: 'The integration exists and is set up in this demo app.' },
  available: { label: 'Integration exists', long: 'The integration exists, but it is not set up in this demo app yet.' },
  roadmap: { label: 'On roadmap', long: 'This is on the roadmap.' },
  future: { label: 'After NHI gateway support', long: 'Applies once the Okta Agent Gateway supports non-human identities.' },
  none: { label: '', long: '' },
};

export const MECHS = {
  sts: {
    name: '3P Brokered Consent',
    short: 'STS',
    about:
      'Okta brokers the user’s consent with a third-party SaaS and keeps the grant. The agent exchanges the user’s token at Okta (STS token exchange) for a token the SaaS accepts, so the agent never runs the SaaS OAuth dance itself.',
  },
  xaa3p: {
    name: '3P Cross App Access',
    short: 'XAA',
    about:
      'Cross-App Access to a third-party app that trusts Okta as an identity-assertion issuer. The agent exchanges the user’s token for an id-JAG and redeems it at the SaaS authorization server for its own access token. No consent screen.',
  },
  xaa1p: {
    name: '1P Cross App Access',
    short: 'XAA',
    about:
      'Cross-App Access to a resource you host. The agent exchanges its subject token for an id-JAG, redeems it at the resource’s Okta authorization server for an access token, and the MCP validates that token.',
  },
  secrets: {
    name: 'Pre Shared Secrets',
    short: 'OPA',
    about:
      'The agent exchanges its subject token at the Okta org server for a secret vaulted in Okta Privileged Access (OPA) and presents it to the resource. Okta decides who may retrieve the secret; the resource only sees the credential.',
  },
  sa: {
    name: 'Service Account',
    short: 'OPA',
    about:
      'Like pre-shared secrets, but the credential is a managed service-account username and password from Okta Privileged Access. Useful for legacy systems that only understand username and password.',
  },
  bearer: {
    name: 'OAuth Bearer',
    short: 'OAuth',
    about:
      'The resource is a REST API that accepts a standard OAuth bearer access token. The agent gets that token exactly as for a 1P MCP — Cross-App Access (id-JAG → access token) — and the API validates it like any resource server: signature, issuer and required scopes.',
  },
  pw: { name: 'Privileged Worker', short: 'Roadmap', about: 'On the roadmap. Details will be added here.' },
  wag: { name: 'Workload AuthZ Grant', short: 'Roadmap', about: 'On the roadmap. Details will be added here.' },
};

export const LANES = [
  { id: 'who', label: 'L1', title: 'Who is acting?' },
  { id: 'agent', label: 'L2', title: 'Agent' },
  { id: 'agent2', label: 'L3', title: 'Agent 2' },
  { id: 'gateway', label: 'L4a', title: 'Okta Gateway' },
  { id: 'cgw', label: 'L4b', title: 'Customer API Gateway' },
  { id: 'type', label: 'L5a', title: 'Resource type' },
  { id: 'mech', label: 'L5b', title: 'Authorization mechanism' },
  { id: 'res', label: 'L5c', title: 'Resource' },
];

const VIA = {
  agent: { name: 'Agent', about: 'The agent calls the resource itself.' },
  a2a: {
    name: 'Agent 2 (A2A)',
    about: 'The agent delegates to a second agent, which reaches the resource. Each hop mints its own id-JAG, so the chain stays auditable back to the original actor.',
  },
  gateway: {
    name: 'Okta Agent Gateway',
    about: 'The agent only knows the gateway’s MCP URL. Okta authenticates the agent, applies policy and brokers access to the backend resources.',
  },
};

// ── builders ──
const leaf = (name, status, flows = [], note) => ({ kind: 'leaf', name, status, flows, note });
const mech = (key, status, leaves = null, flows = []) => ({ kind: 'mech', mech: key, name: MECHS[key].name, status, leaves, flows });
const group = (name, status, mechs) => ({ kind: 'group', name, status, mechs });

const SELF_HOSTED = '1P Self Hosted MCP';

const HI_BANDS = {
  agent: [
    group('MCP', 'none', [
      mech('xaa1p', 'live', [leaf(SELF_HOSTED, 'live', ['xaa', 'xaa-webapp', 'hi-saml'])]),
      mech('xaa3p', 'live', [
        leaf('Atlassian', 'live', ['xaa-atlassian']),
        leaf('Google Cloud', 'live', ['xaa-gcp'], 'Google Cloud via Workload Identity Federation (BigQuery and Workspace).'),
      ]),
      mech('sts', 'live', [leaf('Atlassian', 'live', ['sts-atlassian'])]),
    ]),
    group('API', 'none', [mech('secrets', 'live', null, ['secrets']), mech('sa', 'live', null, ['service-account']), mech('bearer', 'live', null, ['xaa-webapp-api'])]),
  ],
  a2a: [
    group('MCP', 'none', [
      mech('xaa1p', 'live', [leaf(SELF_HOSTED, 'live', ['hi-a2a'])]),
      mech('xaa3p', 'live', [leaf('Atlassian', 'live', ['hi-a2a-xaa-atlassian'])]),
      mech('sts', 'live', [leaf('Atlassian', 'live', ['hi-a2a-sts-atlassian'])]),
    ]),
    group('API', 'none', [mech('secrets', 'live', null, ['hi-a2a-secrets']), mech('sa', 'live', null, ['hi-a2a-service-account']), mech('bearer', 'live', null, ['hi-a2a-api'])]),
  ],
  gateway: [
    group('MCP', 'none', [
      mech('xaa1p', 'live', [leaf(SELF_HOSTED, 'live', ['agent-gateway-xaa-1p'])]),
      mech('xaa3p', 'live', [leaf('Atlassian', 'live', ['agent-gateway-xaa-atlassian'])]),
      mech('sts', 'live', [leaf('Atlassian', 'live', ['agent-gateway', 'agent-gateway-xaa'])]),
    ]),
    group('API', 'roadmap', [mech('secrets', 'roadmap'), mech('sa', 'roadmap'), mech('bearer', 'roadmap')]),
  ],
};

const nhiDirect = (flows) => [
  group('MCP', 'none', [mech('xaa1p', 'live', [leaf(SELF_HOSTED, 'live', flows.mcp)]), mech('pw', 'roadmap'), mech('wag', 'roadmap')]),
  group('API', 'none', [mech('secrets', 'live', null, flows.secrets), mech('sa', 'live', null, flows.sa), mech('bearer', 'live', null, flows.bearer)]),
];

const NHI_BANDS = {
  agent: nhiDirect({ mcp: ['client-credentials'], secrets: ['nhi-secrets', 'secrets-atlassian', 'secrets-atlassian-token'], sa: ['nhi-service-account'], bearer: ['client-credentials-api'] }),
  a2a: nhiDirect({ mcp: ['nhi-a2a'], secrets: ['nhi-a2a-secrets'], sa: ['nhi-a2a-service-account'], bearer: ['nhi-a2a-api'] }),
  gateway: [
    group('MCP', 'future', [mech('xaa1p', 'future', [leaf(SELF_HOSTED, 'future')]), mech('xaa3p', 'future'), mech('sts', 'future')]),
    group('API', 'future', [mech('secrets', 'future'), mech('sa', 'future'), mech('bearer', 'future')]),
  ],
};

const chain = (status, plugin, leafStatus) => ({
  kind: 'chain',
  name: 'Customer API Gateway',
  status,
  plugin: { name: 'Okta Policy Decision Point Plugin', status: plugin },
  about: 'Gateway chaining: the Okta Agent Gateway forwards to the customer’s existing API gateway, which fronts its own MCP servers and APIs. An Okta plugin on that gateway is on the roadmap.',
  leaves: [leaf('MCP', leafStatus), leaf('API', leafStatus)],
});

export const MAPS = {
  HI: {
    who: 'Human initiated',
    title: 'Human Identity · Agent Authorization Patterns',
    agent2Status: 'live',
    gatewayStatus: 'live',
    bands: HI_BANDS,
    chain: chain('available', 'roadmap', 'none'),
  },
  NHI: {
    who: 'Non-human initiated',
    title: 'Non-Human Identity · Agent Authorization Patterns',
    agent2Status: 'live',
    gatewayStatus: 'roadmap',
    bands: NHI_BANDS,
    chain: chain('future', 'future', 'future'),
    note: 'The gateway rows apply once the Okta Agent Gateway supports non-human identities.',
  },
};

// ── roadmap filter ──
/** Statuses that are not supported today; hidden unless "Show roadmap" is on. */
export const ROADMAP_STATUSES = ['roadmap', 'future'];
const supported = (s) => !ROADMAP_STATUSES.includes(s);

/**
 * The map as rendered: with `showRoadmap` off, drops every roadmap/future box (groups,
 * mechanisms, resources), the gateway lane when the gateway itself is not supported, and
 * the chaining plugin when it is roadmap.
 */
export function visibleMap(identity, showRoadmap) {
  const map = MAPS[identity];
  if (showRoadmap) return { ...map, showGateway: true, showChain: true, showPlugin: true };
  const showGateway = supported(map.gatewayStatus);
  const bands = {};
  for (const [via, groups] of Object.entries(map.bands)) {
    if (via === 'gateway' && !showGateway) continue;
    bands[via] = groups
      .filter((g) => supported(g.status))
      .map((g) => ({
        ...g,
        mechs: g.mechs
          .filter((m) => supported(m.status))
          .map((m) => (m.leaves ? { ...m, leaves: m.leaves.filter((l) => supported(l.status)) } : m)),
      }))
      .filter((g) => g.mechs.length);
  }
  const showChain = showGateway && supported(map.chain.status);
  return {
    ...map,
    bands,
    note: null,
    showGateway,
    showChain,
    showPlugin: supported(map.chain.plugin.status),
    chain: { ...map.chain, leaves: map.chain.leaves.filter((l) => supported(l.status)) },
  };
}

// ── ids, lookup, paths ──
export const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/** Every node in a map, keyed by id, with its ancestor chain (for the pattern page). */
function index(identity) {
  const map = MAPS[identity];
  const byId = {};
  const add = (node, id, parents) => {
    const n = { ...node, id, identity, parents };
    byId[id] = n;
    return n;
  };
  for (const [via, groups] of Object.entries(map.bands)) {
    const bandId = `${identity}.${via}`;
    const band = add(
      { kind: 'band', via, name: VIA[via].name, about: VIA[via].about, status: via === 'agent' ? 'none' : via === 'a2a' ? map.agent2Status : map.gatewayStatus, groups },
      bandId,
      []
    );
    for (const g of groups) {
      const gId = `${bandId}.${slug(g.name)}`;
      add(g, gId, [band.id]);
      for (const m of g.mechs) {
        const mId = `${gId}.${m.mech}`;
        add(m, mId, [band.id, gId]);
        for (const l of m.leaves || []) add(l, `${mId}.${slug(l.name)}`, [band.id, gId, mId]);
      }
    }
  }
  const cId = `${identity}.chain`;
  add(map.chain, cId, [`${identity}.gateway`]);
  for (const l of map.chain.leaves) add(l, `${cId}.${slug(l.name)}`, [`${identity}.gateway`, cId]);
  return byId;
}

const INDEX = { HI: index('HI'), NHI: index('NHI') };

export const nodeId = (identity, ...parts) => [identity, ...parts].join('.');
export const getNode = (id) => (id ? INDEX[id.split('.')[0]]?.[id] || null : null);

/** Child nodes of a node (for aggregation). */
function children(n) {
  const idx = INDEX[n.identity];
  return Object.values(idx).filter((c) => c.parents.at(-1) === n.id);
}

/** Runnable flow ids at or under a node, in order, without duplicates. */
export function flowsUnder(id, hidden = []) {
  const n = getNode(id);
  if (!n) return [];
  const out = [...(n.flows || [])];
  for (const c of children(n)) out.push(...flowsUnder(c.id, hidden));
  return [...new Set(out)].filter((f) => !hidden.includes(f));
}

/** Labels from the actor down to the node, e.g. Human · Agent · Okta Agent Gateway · MCP · … */
export function pathOf(id) {
  const n = getNode(id);
  if (!n) return [];
  const map = MAPS[n.identity];
  const out = [{ label: map.who }, { label: 'Agent' }];
  const chainOf = [...n.parents, n.id].map(getNode);
  for (const p of chainOf) {
    if (p.kind === 'band') {
      if (p.via === 'a2a') out.push({ label: 'Agent 2', id: p.id });
      if (p.via === 'gateway') out.push({ label: 'Okta Agent Gateway', id: p.id });
    } else out.push({ label: p.name, id: p.id });
  }
  return out;
}

/** The longer explanation shown on a node's pattern page. */
export function aboutOf(id) {
  const n = getNode(id);
  if (!n) return [];
  const parts = [];
  if (n.kind === 'mech') parts.push(MECHS[n.mech].about);
  if (n.kind === 'leaf') {
    const m = n.parents.map(getNode).find((p) => p.kind === 'mech');
    if (n.note) parts.push(n.note);
    if (m) parts.push(MECHS[m.mech].about);
  }
  if (n.kind === 'band' || n.kind === 'chain') parts.push(n.about);
  if (n.kind === 'group') parts.push(n.name === 'MCP' ? 'Resources reached over the Model Context Protocol.' : 'Resources reached as plain HTTP APIs with a credential.');
  const via = getNode(n.parents[0]);
  if (via && via.kind === 'band' && via.via !== 'agent' && n.kind !== 'band') parts.push(via.about);
  return parts;
}

/** Root tabs use these ids; the map tabs carry a selected node id in nav.node. */
export const MAP_ROOTS = { 'hi-map': 'HI', 'nhi-map': 'NHI' };
