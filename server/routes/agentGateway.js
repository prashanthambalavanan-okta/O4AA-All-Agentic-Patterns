import { Router } from 'express';
import { redeemGatewayCode, GATEWAY_SESSION_KEYS } from '../xaa/agentGateway.js';

// Okta Agent Gateway — redirect target of the sign-in the agent starts after discovering the
// gateway's authorization server. Stores the gateway access token in the session and tells
// the user to go back to the agent tab and retry.
const router = Router();

const esc = (v) => String(v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const page = (res, title, body) =>
  res.type('html').send(
    `<!doctype html><meta charset="utf-8"><title>${esc(title)}</title>` +
      `<body style="font-family:system-ui,sans-serif;max-width:520px;margin:15vh auto;padding:0 20px;color:#1d1d21">` +
      `<h2>${esc(title)}</h2><p>${esc(body)}</p></body>`
  );

router.get('/agent-gateway/callback', async (req, res) => {
  const { code, state, error, error_description: desc } = req.query;
  // Both gateway flows share this redirect URI; the pending sign-in's state says which one.
  const key =
    GATEWAY_SESSION_KEYS.find((k) => req.session[k]?.pending && req.session[k].pending.state === state) ||
    GATEWAY_SESSION_KEYS.find((k) => req.session[k]?.pending) ||
    'gateway';
  const gw = req.session[key];
  if (!gw?.pending) return page(res.status(400), 'Sign-in not recognised', 'No sign-in is in progress for this session. Go back to the agent and click “List tools”.');
  if (error) return page(res.status(400), 'Sign-in failed', `${error}${desc ? `: ${desc}` : ''}`);
  if (!code || state !== gw.pending.state) return page(res.status(400), 'Sign-in failed', 'The state did not match. Go back to the agent and start again.');

  const r = await redeemGatewayCode(gw, String(code));
  if (r.step) gw.authSteps.push(r.step);
  if (!r.ok) {
    req.session[key] = { ...gw, pending: undefined };
    return page(res.status(502), 'Token request failed', r.error);
  }
  req.session[key] = {
    token: r.accessToken,
    expiresAt: Date.now() + r.expiresIn * 1000,
    authSteps: gw.authSteps,
  };
  page(res, 'Signed in to the Agent Gateway', 'You can close this tab. Go back to the agent and click Retry.');
});

export default router;
