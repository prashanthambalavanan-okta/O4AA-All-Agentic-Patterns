// Block diagram per flow. The boxes and arrows come from the flow's Mermaid sequence diagram
// (via flowSequence.js), so they always match architecture.js. Only two things are authored here:
//   POS    — where each participant sits on the grid (col, row; halves allowed)
//   LABELS — optional short labels for a step (or a merged run, keyed by its first step)
import { flowSequence } from './flowSequence.js';

const XAA_POS = { U: [0, 1], A: [1, 1], IdP: [2, 0], R: [2, 2], M: [3, 1] };
const SVC_POS = { S: [0, 0], SAuth: [1, 0], A: [1, 1], IdP: [2, 0], Org: [2, 0], R: [2, 2], M: [3, 1], At: [3, 1], J: [3, 1] };
const A2A_POS = { U: [0, 0], S: [0, 0], Org: [1, 0], A1: [0, 1], A2: [2, 1], FM: [3, 1], A2Auth: [1, 2], FinAuth: [2, 2] };
const STS_POS = { U: [0, 1], A: [1, 1], IdP: [2, 0], GH: [3, 1], M: [3, 1] };

export const POS = {
  xaa: XAA_POS,
  'xaa-webapp': { U: [0, 0], W: [1, 0], IdP: [2, 0], A: [1, 1], R: [2, 2], M: [3, 1] },
  'xaa-webapp-api': { U: [0, 0], W: [1, 0], IdP: [2, 0], A: [1, 1], R: [2, 2], M: [3, 1] },
  'hi-saml': XAA_POS,
  secrets: { U: [0, 1], A: [1, 1], IdP: [2, 0], M: [3, 1] },
  'service-account': { U: [0, 1], A: [1, 1], IdP: [2, 0], M: [3, 1] },
  'client-credentials': SVC_POS,
  'client-credentials-api': SVC_POS,
  'secrets-atlassian': SVC_POS,
  'nhi-secrets': SVC_POS,
  'nhi-service-account': SVC_POS,
  'secrets-atlassian-token': SVC_POS,
  'hi-a2a': A2A_POS,
  'nhi-a2a': A2A_POS,
  'hi-a2a-api': A2A_POS,
  'nhi-a2a-api': A2A_POS,
  'hi-a2a-secrets': A2A_POS,
  'hi-a2a-service-account': A2A_POS,
  'nhi-a2a-secrets': A2A_POS,
  'hi-a2a-sts-atlassian': { ...A2A_POS, M: [3, 1] },
  'hi-a2a-xaa-atlassian': { ...A2A_POS, AS: [3, 2], M: [3, 1] },
  'nhi-a2a-service-account': A2A_POS,
  'sts-github': STS_POS,
  'sts-atlassian': STS_POS,
  'agent-gateway': { U: [0, 0], A: [1, 1], AS: [2, 0], GW: [3, 1], B: [3, 2] },
  'agent-gateway-xaa-atlassian': { U: [0, 0], A: [1, 1], AS: [2, 0], GW: [3, 1], B: [3, 2], AT: [2, 2] },
  'agent-gateway-xaa-1p': { U: [0, 0], A: [1, 1], AS: [2, 0], GW: [3, 1], B: [3, 2], RS: [2, 2] },
  'agent-gateway-xaa': { U: [0, 0], W: [1, 0], L: [2, 0], A: [1, 1], O: [2, 1], G: [2, 2], GW: [0, 1] },
  'xaa-atlassian': { U: [0, 1], A: [1, 1], IdP: [2, 0], AS: [2, 2], M: [3, 1] },
  'xaa-gcp': { U: [0, 1], A: [1, 1], O: [2, 0], C: [1, 2], S: [3, 1], G: [3, 2] },
  'authp-pkjwt': XAA_POS,
  'authp-secret': XAA_POS,
  'authp-public': XAA_POS,
  'authp-cimd': XAA_POS,
  'authp-spiffe': { ...XAA_POS, SP: [0, 2] },
};

const LABELS = {
  'agent-gateway': { T1: 'discover', T3: 'metadata', T4: 'sign-in link', T5: 'token', T6: 'MCP calls' },
  'agent-gateway-xaa-atlassian': { T1: 'discover', T3: 'metadata', T4: 'sign-in link', T5: 'token', T6: 'MCP calls' },
  'agent-gateway-xaa-1p': { T1: 'discover', T3: 'metadata', T4: 'sign-in link', T5: 'token', T6: 'MCP calls' },
  'hi-a2a': { T0: 'sign in' },
  'hi-a2a-api': { T0: 'sign in', T6: 'API call' },
  'nhi-a2a-api': { T6: 'API call' },
  'xaa-webapp-api': { T4: 'API call' },
  'client-credentials-api': { T4: 'API call' },
  'hi-a2a-secrets': { T0: 'sign in', T5: 'API call' },
  'hi-a2a-service-account': { T0: 'sign in', T5: 'API call' },
  'nhi-a2a-secrets': { T5: 'API call' },
  'hi-a2a-sts-atlassian': { T0: 'sign in', T5: 'initialize' },
  'hi-a2a-xaa-atlassian': { T0: 'sign in', T6: 'initialize', P0: 'register (once)' },
  'nhi-a2a-service-account': { T5: 'API call' },
  'hi-saml': { T1: 'SAML sign-in to agent' },
  'sts-atlassian': { T3: 'initialize' },
  'sts-github': { T3: 'read / open PR' },
  'xaa-atlassian': { T4: 'initialize', P0: 'register (once)' },
  'secrets-atlassian': { T4: 'read board' },
  'secrets-atlassian-token': { T3: 'read board' },
  'xaa-gcp': { T5: 'query as the user' },
  secrets: { T3: 'API call' },
  'service-account': { T3: 'API call' },
  'nhi-secrets': { T3: 'API call' },
  'nhi-service-account': { T3: 'API call' },
};

const clip = (s, n = 18) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

const TOKENS = [
  [/id_token/, 'id_token'], [/id-JAG/i, 'id-JAG'], [/refresh_token/, 'refresh_token'],
  [/Agent1-to-Agent2/, 'A1→A2 token'], [/client_id \+ client_secret/, 'client creds'],
  [/access[_ ]token/i, 'access token'], [/vaulted secret/, 'vaulted secret'], [/credentials/, 'credentials'],
];

/** Short arrow label: the token a call returns, otherwise what the call does. */
export function autoLabel(row) {
  if (!row.step) return /hands over/.test(row.text) ? 'token' : clip(row.text.replace(/^STS token exchange/i, 'STS exchange'), 20);
  if (row.login) return /web app/i.test(row.toLabel) ? 'sign in to web app' : 'sign in to agent';
  if (row.got === 'auth code') return 'sign in';
  const tok = TOKENS.find(([re]) => re.test(row.got || ''));
  if (tok) return tok[1];
  if (/^MCP Tool Call/.test(row.title)) return 'tool call';
  return clip(row.title.split(' · ').at(-1).replace(/\s*\(.*\)$/, ''), 20);
}

const num = (s) => Number(s.slice(1));

/** { nodes, edges } where each edge is one directed pair carrying one or more numbered items. */
export function flowBlocks(flowId) {
  const seq = flowSequence(flowId);
  const pos = POS[flowId];
  if (!seq || !pos) return null;
  const labels = LABELS[flowId] || {};
  const nameOf = Object.fromEntries(seq.participants.map((p) => [p.id, p.label]));
  const nodes = seq.participants.map((p) => ({ ...p, col: pos[p.id][0], row: pos[p.id][1] }));

  const pairs = new Map();
  for (const r of seq.rows) {
    const dashed = !r.step || r.step.startsWith('P') || !!r.login;
    const key = `${r.from}>${r.to}`;
    if (!pairs.has(key)) pairs.set(key, { from: r.from, to: r.to, rows: [] });
    pairs.get(key).rows.push({ ...r, dashed, toLabel: nameOf[r.to] });
  }

  const edges = [...pairs.values()].map((e) => {
    // Collapse runs of consecutive steps when one arrow would otherwise carry more than two.
    const runs = [];
    for (const r of e.rows) {
      const last = runs.at(-1);
      if (last && r.step && last.at(-1).step && !r.dashed && !last.at(-1).dashed
        && r.step[0] === last.at(-1).step[0] && num(r.step) === num(last.at(-1).step) + 1) last.push(r);
      else runs.push([r]);
    }
    const merge = e.rows.length > 2;
    const items = (merge ? runs : e.rows.map((r) => [r])).map((run) => {
      const a = run[0];
      const b = run.at(-1);
      const step = run.length > 1 ? `${a.step}–${b.step}` : a.step;
      const label = labels[a.step] || (run.length > 1 ? run.map((r) => autoLabel(r)).join(', ') : autoLabel(a));
      return { step, label: clip(label, 22), dashed: a.dashed, login: !!a.login, title: run.map((r) => `${r.step || '·'} ${r.title}${r.got ? ` → ${r.got}` : ''}`).join('\n') };
    });
    return { from: e.from, to: e.to, items, dashed: items.every((i) => i.dashed), login: items.some((i) => i.login) };
  });
  return { nodes, edges };
}
