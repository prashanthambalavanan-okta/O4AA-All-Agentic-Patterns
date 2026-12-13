import { Router } from 'express';
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { ListToolsRequestSchema, CallToolRequestSchema } from '@modelcontextprotocol/sdk/types.js';
import { config } from '../config.js';
import { validateAccessToken } from '../util/verifyToken.js';
import { listToolDefs } from './inventoryServer.js';
import { inventory, shipments, customerArr, customerPayments } from './data.js';

// A real, network-reachable MCP server (Streamable HTTP) — the backend for the Okta Agent
// Gateway. It is separate from the in-process Inventory MCP the demo flows call (that one is
// untouched); same four tools, same data.
//
//   POST {APP_BASE_URL}/mcp                                      JSON-RPC: initialize, tools/list, tools/call
//   GET  {APP_BASE_URL}/.well-known/oauth-protected-resource/mcp  RFC 9728 protected-resource metadata
//
// Stateless: every POST gets a fresh server + transport, so restarts and multiple instances
// never strand a client session.
//
// Auth (MCP_SERVER_AUTH):
//   bearer (default) — an Okta access token, verified like a resource server: signature against
//                      the issuer's JWKS, issuer, required scopes, and audience when set. A missing
//                      or bad token gets 401 + WWW-Authenticate pointing at the metadata above.
//   none             — no auth (for wiring up / testing the gateway only).
//
// Config — all optional; defaults are the Inventory MCP's own auth server (RESOURCE_AUTH_SERVER):
//   MCP_SERVER_ISSUER    authorization server issuer URL
//   MCP_SERVER_AUDIENCE  required `aud` claim (blank = not checked)
//   MCP_SERVER_SCOPES    space-separated required scopes (default RESOURCE_SCOPES)

const PATH = '/mcp';
const trim = (u) => (u ? u.replace(/\/$/, '') : u);

function settings() {
  const issuer = trim(process.env.MCP_SERVER_ISSUER) || config.resource.issuer;
  return {
    auth: (process.env.MCP_SERVER_AUTH || 'bearer').toLowerCase(),
    issuer,
    jwksUri: process.env.MCP_SERVER_ISSUER ? `${issuer}/v1/keys` : config.resource.jwksUri,
    audience: process.env.MCP_SERVER_AUDIENCE || '',
    scopes: (process.env.MCP_SERVER_SCOPES ?? config.resource.scopes ?? '').split(' ').filter(Boolean),
    resource: `${trim(config.appBaseUrl)}${PATH}`,
    metadataUrl: `${trim(config.appBaseUrl)}/.well-known/oauth-protected-resource${PATH}`,
  };
}

const stamp = (key, rows) => ({ generatedAt: new Date().toISOString(), count: rows.length, [key]: rows });
const DATA = {
  get_inventory_details: () => stamp('items', inventory),
  get_last_5_shipments: () => stamp('shipments', shipments),
  get_customer_arr: () => stamp('customers', customerArr),
  get_customer_payment_details: () => stamp('payments', customerPayments),
};

function buildServer() {
  const server = new Server({ name: 'o4aa-inventory-mcp', version: '1.0.0' }, { capabilities: { tools: {} } });
  server.setRequestHandler(ListToolsRequestSchema, async () => ({ tools: listToolDefs() }));
  server.setRequestHandler(CallToolRequestSchema, async (req) => {
    const fn = DATA[req.params.name];
    if (!fn) return { isError: true, content: [{ type: 'text', text: `Unknown tool: ${req.params.name}` }] };
    return { content: [{ type: 'text', text: JSON.stringify(fn(), null, 2) }] };
  });
  return server;
}

function unauthorized(res, s, status, error, description) {
  res.set(
    'WWW-Authenticate',
    `Bearer resource_metadata="${s.metadataUrl}"` +
      (error ? `, error="${error}", error_description="${description}"` : '') +
      (s.scopes.length ? `, scope="${s.scopes.join(' ')}"` : '')
  );
  return res.status(status).json({ error: error || 'unauthorized', error_description: description });
}

async function requireToken(req, res, next) {
  const s = settings();
  if (s.auth === 'none') return next();
  const header = req.headers.authorization || '';
  if (!/^Bearer /i.test(header)) return unauthorized(res, s, 401, null, 'A Bearer access token is required.');
  const v = await validateAccessToken(header.slice(7).trim(), s.scopes, { issuer: s.issuer, jwksUri: s.jwksUri });
  if (!v.verified) return unauthorized(res, s, 401, 'invalid_token', `Access token failed validation${v.error ? ` (${v.error})` : ''}.`);
  const aud = [].concat(v.audience || []);
  if (s.audience && !aud.includes(s.audience)) {
    return unauthorized(res, s, 401, 'invalid_token', `Token audience ${JSON.stringify(v.audience)} is not ${s.audience}.`);
  }
  if (!v.scopeOk) return unauthorized(res, s, 403, 'insufficient_scope', `Token is missing required scope(s): ${s.scopes.join(', ')}.`);
  req.mcpToken = v;
  return next();
}

const router = Router();

// RFC 9728 metadata — must sit ahead of the SPA catch-all (it's a GET).
router.get(`/.well-known/oauth-protected-resource${PATH}`, (req, res) => {
  const s = settings();
  res.json({
    resource: s.resource,
    authorization_servers: s.auth === 'none' ? [] : [s.issuer],
    scopes_supported: s.scopes,
    bearer_methods_supported: ['header'],
    resource_name: 'O4AA Inventory MCP',
  });
});

router.post(PATH, requireToken, async (req, res) => {
  const server = buildServer();
  const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
  res.on('close', () => {
    transport.close();
    server.close();
  });
  try {
    await server.connect(transport);
    await transport.handleRequest(req, res, req.body);
  } catch (err) {
    console.error('[mcp] request failed:', err);
    if (!res.headersSent) res.status(500).json({ jsonrpc: '2.0', error: { code: -32603, message: 'Internal error' }, id: null });
  }
});

// Stateless server: no server-initiated stream and no sessions to end.
const notAllowed = (req, res) =>
  res.status(405).set('Allow', 'POST').json({ jsonrpc: '2.0', error: { code: -32000, message: 'Method not allowed.' }, id: null });
router.get(PATH, notAllowed);
router.delete(PATH, notAllowed);

export default router;
