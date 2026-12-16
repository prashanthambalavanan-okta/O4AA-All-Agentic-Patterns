import { generators } from 'openid-client';
import { config } from '../config.js';
import { captureFormPost } from './capture.js';
import { buildClientAssertion } from './clientAssertion.js';
import { requestIdJag, exchangeForAccessToken, TOKEN_TYPE_ACCESS_TOKEN } from './tokenExchange.js';
import { AtlassianMcpSession, issueList, summarizeJiraIssues } from './stsAtlassian.js';

// Okta Agent Gateway.
//
//   The agent knows only the gateway's MCP URL. Everything else is discovered (MCP authorization):
//     1  POST <MCP URL> initialize, no token      → 401 + WWW-Authenticate (resource_metadata)
//     2  GET  protected-resource metadata         → authorization server(s), scopes
//     3  GET  authorization-server metadata       → authorize / token endpoints
//     4  GET  /authorize (code + PKCE, resource)  → the user signs in (browser)
//     5  POST /token                              → gateway access token
//     6+ MCP over the gateway: initialize → tools/list → tools/call
//   Behind the gateway, Okta runs STS to the backend MCP resource. That hop is invisible to
//   the agent — it only ever holds the gateway token.
//
// Two gateway MCP servers share this code, each a "profile":
//   sts   — Okta runs STS (brokered consent) to the backend; session key req.session.gateway
//   xaa3p — Okta runs Cross-App Access to a 3P backend (Atlassian); req.session.gatewayXaa3p
//   xaa1p — Okta runs Cross-App Access to a 1P backend (the hosted /mcp); req.session.gatewayXaa1p
// Session state: { pending, token, expiresAt, authSteps }.

const LABEL = 'Okta Agent Gateway';
const CLIENT_ASSERTION_TYPE = 'urn:ietf:params:oauth:client-assertion-type:jwt-bearer';

const GATEWAY_KEYS = { sts: 'gateway', xaa3p: 'gatewayXaa3p', xaa1p: 'gatewayXaa1p' };
const URL_VARS = { sts: 'AGENT_GATEWAY_MCP_URL', xaa3p: 'AGENT_GATEWAY_XAA3P_MCP_URL', xaa1p: 'AGENT_GATEWAY_XAA1P_MCP_URL' };
/** Settings for one gateway: the shared agentGateway config plus the profile's overrides. */
export function gatewayProfile(which = 'sts') {
  const base = config.agentGateway;
  const own = which === 'sts' ? {} : base[which] || {};
  return {
    ...base,
    ...Object.fromEntries(Object.entries(own).filter(([, v]) => v !== undefined)),
    // Never inherit the STS gateway's URL: an unset profile URL means "not configured".
    ...(which === 'sts' ? {} : { mcpUrl: own.mcpUrl }),
    which,
    sessionKey: GATEWAY_KEYS[which],
    urlVar: URL_VARS[which],
  };
}
export const GATEWAY_SESSION_KEYS = Object.values(GATEWAY_KEYS);
const cfg = () => gatewayProfile('sts');

function maskBearer(h) {
  const out = { ...h };
  if (out.Authorization) out.Authorization = 'Bearer ••••';
  return out;
}

// One instrumented HTTP call → a step card. `okStatus` decides what counts as success
// (the unauthenticated initialize is SUPPOSED to be a 401).
async function httpStep(meta, method, url, { headers = {}, body, okStatus = (s) => s >= 200 && s < 300 } = {}) {
  let status = 0;
  let resHeaders = {};
  let resBody;
  try {
    const res = await fetch(url, { method, headers, body });
    status = res.status;
    resHeaders = Object.fromEntries(res.headers.entries());
    const text = await res.text();
    try {
      resBody = JSON.parse(text);
    } catch {
      resBody = text;
    }
  } catch (err) {
    resBody = { error: 'network_error', error_description: err.message };
  }
  const shown = maskBearer(headers);
  const step = {
    id: meta.id || 'T?',
    title: meta.title,
    badge: meta.badge,
    from: 'Agent',
    to: meta.to,
    ok: status > 0 && okStatus(status),
    request: { method, url, headers: shown, body: body || '' },
    response: { status, headers: resHeaders, body: resBody },
    token: null,
    code:
      `curl${method === 'GET' ? '' : ` -X ${method}`} '${url}'` +
      Object.entries(shown).map(([k, v]) => ` \\\n  -H '${k}: ${v}'`).join('') +
      (body ? ` \\\n  -d '${body}'` : ''),
  };
  if (meta.note) step.note = meta.note;
  return step;
}

const PROTOCOL_VERSION = '2025-06-18';
const INIT_BODY = JSON.stringify({
  jsonrpc: '2.0',
  id: 1,
  method: 'initialize',
  params: { protocolVersion: PROTOCOL_VERSION, capabilities: {}, clientInfo: { name: 'o4aa-agent', version: '1.0.0' } },
});

/**
 * Steps 1–3: discover how to authenticate from the MCP URL alone.
 * Returns { ok, error, open, as, scopes, resource } — `open` means the gateway needs no auth.
 */
async function discover(steps, c = cfg()) {
  const mcpUrl = c.mcpUrl;

  const t1 = await httpStep(
    { title: `Connect to ${LABEL} MCP (no token)`, badge: 'Discovery', to: LABEL },
    'POST',
    mcpUrl,
    {
      headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream', 'MCP-Protocol-Version': PROTOCOL_VERSION },
      body: INIT_BODY,
      okStatus: (s) => s === 401 || (s >= 200 && s < 300),
    }
  );
  steps.push(t1);
  if (t1.response.status >= 200 && t1.response.status < 300) return { ok: true, open: true };
  if (t1.response.status !== 401) {
    return { ok: false, error: `The gateway answered HTTP ${t1.response.status} instead of a 401 challenge — see the first step (check ${c.urlVar}).` };
  }
  const challenge = t1.response.headers['www-authenticate'] || '';
  t1.note = challenge
    ? `WWW-Authenticate points the agent at its authentication metadata: ${challenge}`
    : 'No WWW-Authenticate header — falling back to the well-known protected-resource URL.';

  // Step 2 — protected-resource metadata (RFC 9728).
  const u = new URL(mcpUrl);
  const prmUrl =
    challenge.match(/resource_metadata="([^"]+)"/)?.[1] ||
    `${u.origin}/.well-known/oauth-protected-resource${u.pathname === '/' ? '' : u.pathname}`;
  const t2 = await httpStep(
    { title: 'Protected Resource Metadata', badge: 'Discovery', to: LABEL },
    'GET',
    prmUrl,
    { headers: { Accept: 'application/json' } }
  );
  steps.push(t2);
  const prm = t2.response.body;
  const issuer = prm?.authorization_servers?.[0];
  if (!t2.ok || !issuer) {
    return { ok: false, error: 'The protected-resource metadata did not name an authorization server — see the second step.' };
  }

  // Step 3 — authorization-server metadata (RFC 8414, then OIDC discovery as a fallback).
  const base = issuer.replace(/\/$/, '');
  const iu = new URL(base);
  const candidates = [
    `${iu.origin}/.well-known/oauth-authorization-server${iu.pathname === '/' ? '' : iu.pathname}`,
    `${base}/.well-known/oauth-authorization-server`,
    `${base}/.well-known/openid-configuration`,
  ];
  let t3;
  for (const url of candidates) {
    t3 = await httpStep({ title: 'Authorization Server Metadata', badge: 'Discovery', to: 'Okta (Auth Server)' }, 'GET', url, {
      headers: { Accept: 'application/json' },
    });
    if (t3.ok && t3.response.body?.authorization_endpoint) break;
  }
  steps.push(t3);
  const as = t3.response.body;
  if (!t3.ok || !as?.authorization_endpoint || !as?.token_endpoint) {
    return { ok: false, error: `Could not read the authorization server metadata for ${issuer} — see the third step.` };
  }

  return {
    ok: true,
    as,
    resource: prm.resource || mcpUrl,
    scopes: c.scopes || (Array.isArray(prm.scopes_supported) ? prm.scopes_supported.join(' ') : undefined),
  };
}

/** Step 4: the authorize request. Returns the URL (the browser opens it) and the pending state. */
function startAuthorization(d, c = cfg()) {
  const codeVerifier = generators.codeVerifier();
  const state = generators.state();
  const params = {
    response_type: 'code',
    client_id: c.clientId,
    redirect_uri: c.redirectUri,
    code_challenge: generators.codeChallenge(codeVerifier),
    code_challenge_method: 'S256',
    state,
    resource: d.resource,
  };
  if (d.scopes) params.scope = d.scopes;
  const authorizeUrl = `${d.as.authorization_endpoint}?${new URLSearchParams(params)}`;
  const location = `${c.redirectUri}?code=<authorization_code>&state=${state}`;
  const step = {
    id: 'T?',
    title: 'Authorization Request (Agent Gateway)',
    badge: 'Authorization Code',
    from: 'User',
    to: 'Okta (Auth Server)',
    ok: true,
    request: { method: 'GET', url: authorizeUrl, headers: {}, body: '' },
    response: { status: 302, headers: { Location: location }, body: '' },
    token: null,
    code: `curl -i '${authorizeUrl}'\n\n# Browser authenticates, then:\nHTTP/1.1 302 Found\nLocation: ${location}`,
    note: 'resource = the gateway’s MCP URL, so the access token is audience-bound to the gateway.',
  };
  return { authorizeUrl, step, pending: { state, codeVerifier, tokenEndpoint: d.as.token_endpoint, resource: d.resource, which: c.which } };
}

/** Step 5 (called from the callback route): code → gateway access token. */
export async function redeemGatewayCode(gateway, code) {
  const { pending } = gateway;
  const c = gatewayProfile(pending.which);
  const bodyParams = {
    grant_type: 'authorization_code',
    code,
    redirect_uri: c.redirectUri,
    code_verifier: pending.codeVerifier,
    client_id: c.clientId,
    resource: pending.resource,
  };
  if (c.tokenAuthMethod === 'private_key_jwt') {
    try {
      bodyParams.client_assertion_type = CLIENT_ASSERTION_TYPE;
      bodyParams.client_assertion = await buildClientAssertion({
        clientId: c.clientId,
        audience: pending.tokenEndpoint,
        kid: c.kid,
        privateKeyFile: c.privateKeyFile,
      });
    } catch (err) {
      return { ok: false, error: `client_assertion could not be built: ${err.message}` };
    }
  } else if (c.clientSecret) {
    bodyParams.client_secret = c.clientSecret;
  }

  const { captured, responseBody, ok } = await captureFormPost(
    {
      id: 'T?',
      title: 'Access Token Request (Agent Gateway)',
      badge: 'Access Token',
      from: 'Agent',
      to: 'Okta (Auth Server)',
      tokenField: 'access_token',
    },
    pending.tokenEndpoint,
    {},
    bodyParams
  );
  if (bodyParams.client_secret) {
    captured.request.body = captured.request.body.replace(/client_secret=[^&]*/, 'client_secret=<client_secret>');
    captured.code = captured.code.replace(/client_secret=[^&']*/, 'client_secret=<client_secret>');
  }
  return {
    ok,
    step: captured,
    accessToken: ok ? responseBody.access_token : null,
    expiresIn: ok ? Number(responseBody.expires_in) || 3600 : 0,
    error: ok ? null : responseBody?.error_description || responseBody?.error || 'token request failed',
  };
}

// ── Chat intent ──

/** "call <tool> {json}" → call; "reset" → reset; anything else → list tools. */
export function parseGatewayIntent(question = '') {
  const q = question.trim();
  if (/^(reset|re-?auth(enticate)?|sign ?out)\b/i.test(q)) return { type: 'reset' };
  const m = q.match(/^(?:call|run|invoke)\s+([\w.\-:/]+)\s*([\s\S]*)$/i);
  if (!m) return { type: 'list' };
  const rest = m[2].trim();
  if (!rest) return { type: 'call', name: m[1], args: null };
  try {
    return { type: 'call', name: m[1], args: JSON.parse(rest) };
  } catch {
    return { type: 'call', name: m[1], args: null, argsError: 'The arguments were not valid JSON.' };
  }
}

const brief = (t, prefix = '') => ({
  name: t.name,
  label: displayName(t.name, prefix),
  description: (t.description || '').split('\n')[0].slice(0, 200),
  inputSchema: t.inputSchema || null,
});

// The gateway namespaces tools as "<backend server name>_<tool>". That full name is what
// tools/call needs, so keep it, but show the tool's own name. The prefix is stripped only when
// every tool shares the same server-name part (up to the first "_", and containing a "-"),
// so ordinary snake_case tool names like jira_search are left alone.
function toolPrefix(names) {
  const heads = names.map((n) => /^[^_]*-[^_]*_/.exec(n)?.[0]);
  return heads.length && heads.every((h) => h && h === heads[0]) ? heads[0] : '';
}
const displayName = (name, prefix) => (prefix && name.startsWith(prefix) && name.length > prefix.length ? name.slice(prefix.length) : name);

/**
 * The whole agent-gateway chain after the app login. Returns { answer, tools, interaction }.
 * `gateway` is req.session.gateway (mutated: pending / token state).
 */
export async function runAgentGatewayFlow(session, steps, intent, which = 'sts') {
  const c = gatewayProfile(which);
  const key = c.sessionKey;
  if (!c.mcpUrl) return { answer: `Okta Agent Gateway flow is not configured — set ${c.urlVar} in .env.` };
  if (!c.clientId) return { answer: 'No OAuth client for the gateway sign-in — set AGENT_GATEWAY_CLIENT_ID (or OKTA_CLIENT_ID).' };

  if (intent.type === 'reset') {
    delete session[key];
    return { answer: 'Gateway session cleared. Click “List tools” to discover the gateway and sign in again.' };
  }

  const finish = (r) => {
    steps.forEach((s, i) => (s.id = `T${i + 1}`));
    return r;
  };

  const gw = session[key];
  const valid = gw?.token && Date.now() < (gw.expiresAt || 0) - 15_000;

  if (!valid) {
    // Steps 1–4: discover, then hand the user an authorize link.
    session[key] = undefined;
    const authSteps = [];
    const d = await discover(authSteps, c);
    steps.push(...authSteps);
    if (!d.ok) return finish({ answer: d.error });
    if (!d.open) {
      const a = startAuthorization(d, c);
      steps.push(a.step);
      session[key] = { pending: a.pending, authSteps: [...authSteps, a.step] };
      return finish({
        answer: 'The gateway requires sign-in. Authorize the agent at the gateway’s authorization server, then click Retry.',
        interaction: {
          uri: a.authorizeUrl,
          message: 'Sign in at the gateway’s authorization server to continue.',
          label: 'Sign in ↗',
        },
      });
    }
    // Gateway needs no auth: carry on without a token.
    session[key] = { token: null, openGateway: true, expiresAt: Number.MAX_SAFE_INTEGER, authSteps };
  } else {
    // Reuse the discovery + sign-in steps from earlier so the sequence stays complete.
    steps.push(...gw.authSteps.map((s) => ({ ...s })));
  }

  const g = session[key];
  return finish(
    await gatewayMcp(g.token, steps, intent, () => {
      session[key] = undefined;
      return ' The stored token was cleared — click “List tools” to sign in again.';
    }, c)
  );
}

/**
 * MCP over the gateway with a gateway access token: initialize → tools/list → (tools/call).
 * Shared by both gateway flows. `onUnauthorized` returns a hint appended to a 401/403 answer.
 * Returns { answer, tools, prefill }.
 */
async function gatewayMcp(token, steps, intent, onUnauthorized = () => '', c = cfg()) {
  const mcp = new AtlassianMcpSession(token, steps, steps.length + 1, c.mcpUrl, LABEL);

  if (!(await mcp.initialize())) {
    if (mcp.lastStatus === 401 || mcp.lastStatus === 403) {
      return { answer: `The gateway rejected the access token (HTTP ${mcp.lastStatus}).${onUnauthorized()}` };
    }
    return { answer: 'Could not open an MCP session through the gateway — see the initialize step.' };
  }

  const list = await mcp.listTools();
  if (!list.ok) return { answer: `tools/list failed: ${list.error}` };
  const prefix = toolPrefix(list.tools.map((t) => t.name));
  const tools = list.tools.map((t) => brief(t, prefix));

  if (intent.type === 'list') {
    const lines = list.tools.length ? list.tools.map((t) => `• ${displayName(t.name, prefix)}`).join('\n') : '(the gateway exposes no tools)';
    return {
      answer:
        `The ${LABEL} exposes ${list.tools.length} tool(s):\n\n${lines}\n\n` +
        'Click a tool below to call it.',
      tools,
    };
  }

  // call <tool> [json]
  // Accept the full (namespaced) name or the short one shown in the chat.
  const tool = list.tools.find((t) => t.name === intent.name) || list.tools.find((t) => displayName(t.name, prefix) === intent.name);
  if (!tool) {
    return { answer: `The gateway has no tool named “${intent.name}”. Run “List tools” to see what it exposes.`, tools };
  }
  const short = displayName(tool.name, prefix);
  if (intent.argsError) return { answer: `${intent.argsError} Use: call ${short} {"arg": "value"}`, tools };
  const props = tool.inputSchema?.properties || {};
  const required = tool.inputSchema?.required || [];
  const args = { ...(intent.args || {}) };
  // Sensible defaults so a bare "call <tool>" works and results stay small.
  if (props.cloudId && args.cloudId === undefined && c.cloudId) args.cloudId = c.cloudId;
  if (props.jql && args.jql === undefined) args.jql = 'created >= -3650d ORDER BY created DESC';
  if (props.maxResults && args.maxResults === undefined) args.maxResults = 10;
  if (props.fields?.type === 'array' && args.fields === undefined && props.jql) args.fields = ['summary', 'status', 'assignee'];
  const missing = required.filter((k) => args[k] === undefined);
  if (missing.length) {
    const example = Object.fromEntries(missing.map((k) => [k, '']));
    const prefill = `call ${short} ${JSON.stringify({ ...args, ...example })}`;
    return {
      answer: `“${short}” needs: ${missing.join(', ')}. I put a template in the message box — fill it in and send.`,
      tools,
      prefill,
    };
  }

  const r = await mcp.callTool(tool.name, args);
  if (!r.ok) return { answer: `${short} failed: ${r.error}`, tools };
  const data = r.data;
  const issues = issueList(data);
  if (issues.length) return { answer: summarizeJiraIssues(issues, 'the results', data), tools };
  const text = typeof data === 'string' ? data : JSON.stringify(data, null, 2);
  return { answer: `Result of ${short}:\n\n${text.length > 2000 ? `${text.slice(0, 2000)}\n… (truncated — see the last step)` : text}`, tools };
}

// ── Okta Agent Gateway — Cross-App Access (Initiate with access_token) ──
//
//   Same shape as "HI - Cross-App Access (Initiate with access_token)", with the gateway as the target:
//     T0/T1  web app login (prepended by the client) → web app access_token
//     T2     token exchange at the ORG token endpoint → ID-JAG (audience = gateway AS issuer)
//     T3     jwt-bearer ID-JAG → gateway access token (gateway AS token endpoint)
//     T4     tools/list on the gateway MCP endpoint (MCP initialize runs first, not shown)
//   Same agent client (AGENT_CLIENT_ID + agent key) as the xaa-webapp flow.

const gatewayAsTokenUrl = (issuer) => `${issuer.replace(/\/$/, '')}/v1/token`;

export async function runAgentGatewayXaaFlow(subjectToken, steps) {
  const c = cfg();
  const x = c.xaa;
  // Login steps T0/T1 are prepended by the client; these steps continue from T2.
  const finish = (r) => {
    steps.forEach((s, i) => (s.id = `T${i + 2}`));
    return r;
  };
  if (!c.mcpUrl) return { answer: 'Okta Agent Gateway flow is not configured — set AGENT_GATEWAY_MCP_URL in .env.' };
  if (!subjectToken) return { answer: 'No web app access token in the session — sign in to the web app again.' };

  // Gateway AS issuer: configured, or looked up from the gateway's metadata (not shown as steps).
  let issuer = x.issuer;
  let scope = x.scopes;
  if (!issuer) {
    const d = await discover([]);
    if (!d.ok || d.open) {
      return { answer: 'Set AGENT_GATEWAY_XAA_AS_ISSUER (the gateway authorization server issuer) — it could not be discovered from AGENT_GATEWAY_MCP_URL.' };
    }
    issuer = d.as.issuer;
    scope = scope || d.scopes;
  }

  // T2 — web app access_token → ID-JAG at the org authorization server.
  const t2 = await requestIdJag(subjectToken, TOKEN_TYPE_ACCESS_TOKEN, {
    tokenUrl: x.tokenUrl,
    assertionAudience: x.tokenUrl,
    audience: x.audience || issuer,
    scope: scope || '',
    resource: x.resource || '',
  });
  t2.step.title = 'ID-JAG Request for Agent Gateway';
  t2.step.to = 'Okta (Org AS)';
  t2.step.note = `subject_token = the web app’s access_token; audience = ${x.audience || issuer} (the gateway authorization server).`;
  steps.push(t2.step);
  if (!t2.ok) return finish({ answer: 'The token exchange (ID-JAG) failed — see step T2 for the error response.' });

  // T3 — ID-JAG → gateway access token.
  const tokenUrl = gatewayAsTokenUrl(issuer);
  const t3 = await exchangeForAccessToken(t2.idJag, x.clientId, { tokenUrl, assertionAudience: tokenUrl });
  t3.step.title = 'Access Token Request (Gateway AS)';
  t3.step.to = 'Okta (Gateway AS)';
  t3.step.note = 'jwt-bearer grant with the ID-JAG → gateway access token (look for the act claim).';
  steps.push(t3.step);
  if (!t3.ok) return finish({ answer: 'The gateway access token request failed — see step T3 for the error response.' });

  // T4 — tools/list. MCP needs initialize first; its step is only kept if it fails.
  const mcp = new AtlassianMcpSession(t3.accessToken, steps, steps.length + 1, c.mcpUrl, LABEL);
  if (!(await mcp.initialize())) {
    return finish({ answer: `MCP initialize on the gateway failed (HTTP ${mcp.lastStatus}) — see the last step.` });
  }
  steps.pop();
  const list = await mcp.listTools();
  const t4 = steps[steps.length - 1];
  t4.title = `${LABEL} · tools/list`;
  t4.note = 'Bearer = the gateway access token (sent after MCP initialize / notifications/initialized).';
  if (!list.ok) return finish({ answer: `tools/list failed: ${list.error} — see step T4.` });
  const lines = list.tools.length
    ? list.tools.map((t) => `• ${t.name}${t.description ? ` — ${t.description.split('\n')[0].slice(0, 90)}` : ''}`).join('\n')
    : '(the gateway exposes no tools)';
  return finish({ answer: `The ${LABEL} exposes ${list.tools.length} tool(s):\n\n${lines}` });
}
