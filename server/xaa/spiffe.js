// SPIFFE client authentication — the agent proves who it is with a JWT-SVID issued by
// SPIRE instead of a key or secret Okta knows about. Okta trusts the SPIRE trust domain
// (its JWKS), so the agent sends:
//
//   client_id             = the agent (workload principal) in Okta
//   client_assertion_type = urn:ietf:params:oauth:client-assertion-type:jwt-spiffe
//   client_assertion      = <JWT-SVID, sub = spiffe://<trust-domain>/<workload>>
//
// Where the SVID comes from (first one configured wins):
//   SPIFFE_SVID_URL      GET <url>?audience=<aud> → raw JWT or JSON { svid | token | jwt_svid | ... }
//                        (optional SPIFFE_SVID_URL_TOKEN sent as a Bearer header)
//   SPIFFE_SVID_COMMAND  shell command that prints a JWT-SVID; "{audience}" is replaced, e.g.
//                          ssh ec2-user@<host> sudo /opt/spire/bin/spire-server jwt mint
//                            -spiffeID spiffe://example.org/agent -audience {audience} -ttl 300s
//                        or `spire-agent api fetch jwt -audience {audience} -socketPath …`
//   SPIFFE_JWT_SVID      a pasted JWT-SVID (testing only — it expires)
//
// The SVID audience defaults to the issuer of the authorization server being called
// (org URL for /oauth2/v1/token, the custom AS issuer for /oauth2/<id>/v1/token);
// SPIFFE_SVID_AUDIENCE forces one audience for every call.
import { exec } from 'node:child_process';
import { decodeJwt } from '../util/jwt.js';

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
  return tokenUrl.replace(/\/v1\/token$/, '').replace(/\/oauth2$/, '');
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

async function fromUrl(s, audience) {
  const url = new URL(s.svidUrl);
  if (!url.searchParams.has('audience')) url.searchParams.set('audience', audience);
  const res = await fetch(url, {
    headers: s.svidUrlToken ? { Authorization: `Bearer ${s.svidUrlToken}` } : {},
    signal: AbortSignal.timeout(s.timeoutMs),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`SPIFFE_SVID_URL returned HTTP ${res.status}: ${text.slice(0, 300)}`);
  return text;
}

/**
 * A JWT-SVID for `audience`. Returns { svid, claims, source }. Cached until 30s before
 * it expires; a pasted SVID is used as-is.
 */
export async function fetchJwtSvid(s, audience) {
  const source = svidSource(s);
  if (!source) throw new Error('No SPIFFE SVID source — set SPIFFE_SVID_URL, SPIFFE_SVID_COMMAND or SPIFFE_JWT_SVID.');
  const hit = cache.get(audience);
  if (source !== 'static' && hit && Date.now() / 1000 < hit.exp - 30) return { ...hit.out, cached: true };

  const raw =
    source === 'url' ? await fromUrl(s, audience) : source === 'command' ? await runCommand(s.svidCommand, audience, s.timeoutMs) : s.svid;
  const svid = JWT_RE.exec(raw || '')?.[0];
  if (!svid) throw new Error(`The SPIFFE ${source} source did not return a JWT-SVID.`);

  const claims = decodeJwt(svid)?.payload || {};
  if (claims.exp && Date.now() / 1000 > claims.exp) throw new Error('The JWT-SVID has expired — fetch a fresh one from SPIRE.');
  if (s.spiffeId && claims.sub !== s.spiffeId) {
    throw new Error(`The JWT-SVID is for ${claims.sub}, not the expected ${s.spiffeId}.`);
  }
  const out = { svid, claims, source };
  if (source !== 'static' && claims.exp) cache.set(audience, { exp: claims.exp, out });
  return out;
}

/** One-line description of an SVID for step notes. */
export function describeSvid({ claims, source }) {
  const aud = Array.isArray(claims.aud) ? claims.aud.join(', ') : claims.aud;
  const exp = claims.exp ? new Date(claims.exp * 1000).toISOString() : 'unknown';
  return `JWT-SVID for ${claims.sub || 'unknown SPIFFE ID'} (aud = ${aud}, expires ${exp}, from ${source})`;
}
