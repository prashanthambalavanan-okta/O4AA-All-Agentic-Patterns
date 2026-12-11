import { Router } from 'express';
import { config } from '../config.js';
import { inventory, shipments, customerArr, customerPayments } from '../mcp/data.js';

// Plain REST APIs — the resources the Secrets / Service Account flows reach with the
// username/password they pull from Okta Privileged Access. Same data as the inventory and
// finance MCP tools, but served over HTTP and protected only by HTTP Basic (config.mcpBasic).
// There is no session or bearer token here: a credential match is the whole authorization
// decision.
//   Inventory API — single-agent flows (secrets, service-account, nhi-*)
//   Finance API   — A2A flows, called by Agent 2 (hi-a2a-secrets, hi-a2a-service-account)

const router = Router();

/** The REST resource behind each question (the MCP tool it replaces). */
export const API_ROUTES = {
  get_inventory_details: { path: '/api/inventory/v1/inventory', api: 'Inventory API' },
  get_last_5_shipments: { path: '/api/inventory/v1/shipments', api: 'Inventory API' },
  get_customer_arr: { path: '/api/finance/v1/arr', api: 'Finance API' },
  get_customer_payment_details: { path: '/api/finance/v1/payments', api: 'Finance API' },
};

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

router.get('/inventory/v1/inventory', basicAuth, (req, res) => res.json(stamp('items', inventory)));
router.get('/inventory/v1/shipments', basicAuth, (req, res) => res.json(stamp('shipments', shipments)));
router.get('/finance/v1/arr', basicAuth, (req, res) => res.json(stamp('customers', customerArr)));
router.get('/finance/v1/payments', basicAuth, (req, res) => res.json(stamp('payments', customerPayments)));

export default router;
