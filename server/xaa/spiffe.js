// SPIFFE client authentication — the agent proves who it is with a JWT-SVID issued by
// SPIRE instead of a key or secret Okta knows about. Okta trusts the SPIRE trust domain
// (its JWKS), so the agent sends:
//
//   client_id             = the agent (workload principal) in Okta
//   client_assertion_type = urn:ietf:params:oauth:client-assertion-type:jwt-spiffe
//   client_assertion      = <JWT-SVID, sub = spiffe://<trust-domain>/<workload>>
//
// Where the SVID comes from (first one configured wins):
//   SPIFFE_SVID_URL      POST <url>  Authorization: Bearer <SPIFFE_SVID_URL_TOKEN>
//                          { "agent": "<SPIFFE_SVID_AGENT>", "audience": "<aud>" }
//                        → raw JWT or JSON holding it ({ svid | token | jwt_svid | ... })
//   SPIFFE_SVID_COMMAND  shell command that prints a JWT-SVID; "{audience}" is replaced, e.g.
//                          ssh ec2-user@<host> sudo /opt/spire/bin/spire-server jwt mint
//                            -spiffeID spiffe://example.org/agent -audience {audience} -ttl 300s
//                        or `spire-agent api fetch jwt -audience {audience} -socketPath …`
//   SPIFFE_JWT_SVID      a pasted JWT-SVID (testing only — it expires)
//
// The SVID audience is the authorization server being called:
//   id-JAG / login (org AS, /oauth2/v1/token)       → the Okta org URL      (SPIFFE_SVID_AUDIENCE_ORG)
//   MCP access token (custom AS, /oauth2/<id>/...)  → that AS's issuer URL  (SPIFFE_SVID_AUDIENCE_MCP)
// Each can be overridden; SPIFFE_SVID_AUDIENCE forces one audience for every call.
import { exec } from 'node:child_process';
import { decodeJwt } from '../util/jwt.js';
import { captureJsonPost } from './capture.js';

export const CLIENT_ASSERTION_TYPE_SPIFFE = 'urn:ietf:params:oauth:client-assertion-type:jwt-spiffe';

const JWT_RE = /eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/;
const cache = new Map(); // audience → { svid, exp }

/** Which SVID source is configured ('url' | 'command' | 'static' | null). */
export function svidSource(s = {}) {
  if (s.svidUrl) return 'url';
  if (s.svidCommand) return 'command';
  if (s.svid) return 'static';
  return null;
}

/** The SVID audience for a token endpoint: the authorization server's issuer. */
export function svidAudience(s, tokenUrl) {
  if (s.audience) return s.audience;
  const issuer = tokenUrl.replace(/\/v1\/token$/, '');
  if (/\/oauth2$/.test(issuer)) return s.orgAudience || issuer.replace(/\/oauth2$/, '');
  return s.mcpAudience || issuer;
}

const shQuote = (v) => `'${String(v).replace(/'/g, `'\\''`)}'`;

function runCommand(cmd, audience, timeoutMs) {
  const line = cmd.split('{audience}').join(shQuote(audience));
  return new Promise((resolve, reject) => {
    exec(line, { timeout: timeoutMs, maxBuffer: 1024 * 1024 }, (err, stdout, stderr) => {
      if (err) return reject(new Error(`SPIFFE_SVID_COMMAND failed: ${(stderr || err.message).trim().slice(0, 400)}`));
      resolve(stdout);
    });
  });
}

// The broker call, captured as a step so the UI shows it like every other request
// (the Authorization header is masked by captureJsonPost).
async function fromUrl(s, audience) {
  const body = { audience };
  if (s.svidAgent) body.agent = s.svidAgent;
  const { captured, responseBody, ok } = await captureJsonPost(
    { id: 'SVID', title: 'JWT-SVID Request (SPIFFE broker)', badge: 'JWT-SVID', from: 'Agent', to: 'SVID Broker' },
    s.svidUrl,
    s.svidUrlToken ? { Authorization: `Bearer ${s.svidUrlToken}` } : {},
    body
  );
  captured.note = `Fetch a JWT-SVID for audience ${audience} — the authorization server the agent is about to call.`;
  if (!ok) {
    const detail = typeof responseBody === 'string' ? responseBody : JSON.stringify(responseBody);
    const err = new Error(`SPIFFE_SVID_URL returned HTTP ${captured.response.status}: ${(detail || '').slice(0, 300)}`);
    err.step = captured;
    throw err;
  }
  const svid = JWT_RE.exec(typeof responseBody === 'string' ? responseBody : JSON.stringify(responseBody))?.[0];
  if (svid) captured.token = decodeJwt(svid);
  return { raw: svid || '', step: captured };
}

/**
 * A JWT-SVID for `audience`. Returns { svid, claims, source, step } — `step` is the captured
 * broker call (URL source only). Errors carry `.step` too. Cached until 30s before
 * it expires; a pasted SVID is used as-is.
 */
export async function fetchJwtSvid(s, audience) {
  const source = svidSource(s);
  if (!source) throw new Error('No SPIFFE SVID source — set SPIFFE_SVID_URL, SPIFFE_SVID_COMMAND or SPIFFE_JWT_SVID.');
  const hit = cache.get(audience);
  if (source !== 'static' && hit && Date.now() / 1000 < hit.exp - 30) {
    const step = hit.out.step && { ...hit.out.step, note: `${hit.out.step.note} (cached — reusing the SVID fetched earlier, not re-sent)` };
    return { ...hit.out, step, cached: true };
  }

  let raw;
  let step = null;
  if (source === 'url') ({ raw, step } = await fromUrl(s, audience));
  else raw = source === 'command' ? await runCommand(s.svidCommand, audience, s.timeoutMs) : s.svid;
  const fail = (msg) => Object.assign(new Error(msg), { step });
  const svid = JWT_RE.exec(raw || '')?.[0];
  if (!svid) throw fail(`The SPIFFE ${source} source did not return a JWT-SVID.`);

  const claims = decodeJwt(svid)?.payload || {};
  if (claims.exp && Date.now() / 1000 > claims.exp) throw fail('The JWT-SVID has expired — fetch a fresh one from SPIRE.');
  if (s.spiffeId && claims.sub !== s.spiffeId) {
    throw fail(`The JWT-SVID is for ${claims.sub}, not the expected ${s.spiffeId}.`);
  }
  const out = { svid, claims, source, step };
  if (source !== 'static' && claims.exp) cache.set(audience, { exp: claims.exp, out });
  return out;
}

/** One-line description of an SVID for step notes. */
export function describeSvid({ claims, source }) {
  const aud = Array.isArray(claims.aud) ? claims.aud.join(', ') : claims.aud;
  const exp = claims.exp ? new Date(claims.exp * 1000).toISOString() : 'unknown';
  return `JWT-SVID for ${claims.sub || 'unknown SPIFFE ID'} (aud = ${aud}, expires ${exp}, from ${source})`;
}
