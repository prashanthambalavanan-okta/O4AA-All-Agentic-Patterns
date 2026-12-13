import { Router } from 'express';
import { config } from '../config.js';
import { inventory, shipments, customerArr, customerPayments } from '../mcp/data.js';
import { validateAccessToken } from '../util/verifyToken.js';

// Plain REST APIs — the resources the Secrets / Service Account flows reach with the
// username/password they pull from Okta Privileged Access. Same data as the inventory and
// finance MCP tools, but served over HTTP and protected only by HTTP Basic (config.mcpBasic).
// There is no session or bearer token here: a credential match is the whole authorization
// decision.
//   Inventory API — single-agent flows (secrets, service-account, nhi-*)
//   Finance API   — A2A flows, called by Agent 2 (hi-a2a-secrets, hi-a2a-service-account)
// The OAuth Bearer flows (xaa-webapp-api, client-credentials-api, hi-a2a-api, nhi-a2a-api)
// call the same endpoints with a Cross-App Access access token instead: the API verifies
// it as a resource server (signature, issuer, required scopes) — no password involved.

const router = Router();

/** The REST resource behind each question (the MCP tool it replaces). */
export const API_ROUTES = {
  get_inventory_details: { path: '/api/inventory/v1/inventory', api: 'Inventory API' },
  get_last_5_shipments: { path: '/api/inventory/v1/shipments', api: 'Inventory API' },
  get_customer_arr: { path: '/api/finance/v1/arr', api: 'Finance API' },
  get_customer_payment_details: { path: '/api/finance/v1/payments', api: 'Finance API' },
};

/** The authorization server whose tokens each API accepts, and the scopes it requires. */
export function bearerPolicy(api) {
  const s = api === 'finance' ? config.a2a.financeMcp : config.resource;
  return { issuer: s.issuer, jwksUri: s.jwksUri, scopes: (s.scopes || '').split(' ').filter(Boolean) };
}

const bearerAuth = (api) => async (req, res, next) => {
  const p = bearerPolicy(api);
  const v = await validateAccessToken(req.headers.authorization.slice(7).trim(), p.scopes, p);
  if (v.ok) {
    req.tokenValidation = v;
    return next();
  }
  const error = v.verified ? 'insufficient_scope' : 'invalid_token';
  res.set('WWW-Authenticate', `Bearer error="${error}"`);
  return res.status(v.verified ? 403 : 401).json({
    error,
    error_description: v.verified
      ? `Token is missing required scope(s): ${p.scopes.join(', ')}`
      : `Access token failed validation${v.error ? ` (${v.error})` : ''}`,
    tokenValidation: v,
  });
};

/** HTTP Basic (vaulted credentials) or Bearer (OAuth access token) — whichever is presented. */
const auth = (api) => (req, res, next) =>
  /^Bearer /i.test(req.headers.authorization || '') ? bearerAuth(api)(req, res, next) : basicAuth(req, res, next);

function basicAuth(req, res, next) {
  const [scheme, encoded] = (req.headers.authorization || '').split(' ');
  const [username, ...rest] =
    scheme === 'Basic' && encoded ? Buffer.from(encoded, 'base64').toString('utf8').split(':') : [];
  const password = rest.join(':');
  const { username: u, password: p } = config.mcpBasic;
  if (u && p && username === u && password === p) {
    req.basicUser = username;
    return next();
  }
  res.set('WWW-Authenticate', 'Basic realm="demo-api"');
  return res.status(401).json({
    error: 'invalid_credentials',
    error_description: scheme === 'Basic'
      ? 'The presented Basic credentials did not match the API configuration.'
      : 'HTTP Basic credentials are required.',
  });
}

const stamp = (key, rows) => ({ generatedAt: new Date().toISOString(), count: rows.length, [key]: rows });
const send = (key, rows) => (req, res) =>
  res.json(req.tokenValidation ? { tokenValidation: req.tokenValidation, ...stamp(key, rows) } : stamp(key, rows));

router.get('/inventory/v1/inventory', auth('inventory'), send('items', inventory));
router.get('/inventory/v1/shipments', auth('inventory'), send('shipments', shipments));
router.get('/finance/v1/arr', auth('finance'), send('customers', customerArr));
router.get('/finance/v1/payments', auth('finance'), send('payments', customerPayments));

export default router;
