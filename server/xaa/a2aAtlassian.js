import { config } from '../config.js';
import { decodeJwt } from '../util/jwt.js';
import { requestIdJagForInventory, exchangeForInventoryToken } from './a2aFlow.js';
import { requestResourceToken } from './stsBroker.js';
import { requestIdJag } from './tokenExchange.js';
import { getAtlassianCredentials } from './atlassianDcr.js';
import { redeemIdJagAtAtlassian } from './xaaAtlassian.js';
import { readJiraIssues, createJiraIssue, summarizeJiraIssues } from './stsAtlassian.js';

// HI - A2A to Atlassian (3P). The first half is HI - A2A unchanged:
//   T0/T1  user logs in to Agent 1 (A2A login app)
//   T2     Agent 1: user access token → id-JAG for Agent 2 (Org auth server)
//   T3     Agent 1: id-JAG → Agent1→Agent2 token (Agent 2 auth server), handed to Agent 2
// Then Agent 2 reaches Atlassian with that delegated token, signing as itself:
//   Brokered consent (sts):  T4 STS token exchange → brokered Atlassian token; T5+ Rovo MCP
//   Cross-App Access (xaa):  T4 id-JAG for Atlassian; T5 redeem at Atlassian (DCR client);
//                            T6+ Rovo MCP

const TOKEN_TYPE_ACCESS = 'urn:ietf:params:oauth:token-type:access_token';
const AGENT2 = 'Agent 2 (Finance)';

const agent2Signer = () => {
  const fin = config.a2a.financeAgent;
  return { clientId: fin.clientId, kid: fin.kid, privateKeyFile: fin.privateKeyFile };
};

// The shared step builders label calls "T2 · Agent"; re-label them for Agent 2's hop.
function asAgent2(step, id) {
  step.id = id;
  step.from = AGENT2;
  return step;
}

function jiraAnswer(action, r) {
  if (!r.ok) return `${r.error} — see the Atlassian MCP steps.`;
  if (action !== 'create') return summarizeJiraIssues(r.issues, r.projectKey, r.raw);
  const { issue } = r;
  const lines = [
    `Jira ticket created${issue.key ? `: ${issue.key}` : ''}`,
    '',
    `• Project: ${issue.projectKey}`,
    `• Type: ${issue.issueType}`,
    `• Summary: ${issue.summary}`,
    `• Description: ${issue.description}`,
    issue.browseUrl ? `• Link: ${issue.browseUrl}` : null,
  ].filter((l) => l !== null);
  if (!issue.key) lines.push('', 'The ticket key was not in the response — see the last MCP step.');
  return lines.join('\n');
}

async function runJira(accessToken, steps, action, opts) {
  const start = steps.length;
  const r = action === 'create' ? await createJiraIssue(accessToken, steps, opts) : await readJiraIssues(accessToken, steps, opts);
  for (const s of steps.slice(start)) if (s.from === 'Agent') s.from = AGENT2;
  return jiraAnswer(action, r);
}

/** T2–T3: the HI - A2A delegation from Agent 1 to Agent 2. Returns the Agent1→Agent2 token. */
async function delegateToAgent2(userAccessToken, steps) {
  const t2 = await requestIdJagForInventory(userAccessToken, TOKEN_TYPE_ACCESS);
  steps.push(t2.step);
  if (!t2.ok) return { error: 'The id-JAG request for Agent 2 failed — see step T2.' };
  const t3 = await exchangeForInventoryToken(t2.idJag);
  steps.push(t3.step);
  if (!t3.ok) return { error: 'The Agent 2 token request failed — see step T3.' };
  return { token: t3.accessToken };
}

/** HI - A2A - STS Broker (Atlassian). Returns { answer, interaction? }. */
export async function runA2aStsAtlassianFlow(userAccessToken, steps, action) {
  const cfg = config.stsAtlassian;
  if (!cfg.resource) return { answer: 'STS Atlassian flow is not configured — set ATLASSIAN_STS_RESOURCE.' };

  const d = await delegateToAgent2(userAccessToken, steps);
  if (d.error) return { answer: d.error };

  // T4 — Agent 2 asks Okta to broker the user's Atlassian token, with the delegated token
  // (not an id_token) as the subject.
  const t4 = await requestResourceToken(d.token, {
    title: 'Atlassian Token Request (STS)',
    resource: cfg.resource,
    scope: cfg.scopes,
    subjectTokenType: TOKEN_TYPE_ACCESS,
    ...agent2Signer(),
  });
  steps.push(asAgent2(t4.step, 'T4'));
  if (!t4.ok) {
    if (t4.interactionUri) {
      return {
        answer: 'Consent required: authorize the Atlassian connection, then click Retry to re-run the request.',
        interaction: { uri: t4.interactionUri },
      };
    }
    return { answer: 'The brokered Atlassian token request failed — see step T4 for the error response.' };
  }

  return { answer: await runJira(t4.accessToken, steps, action, { firstStep: 5 }) };
}

/** HI - A2A - Cross-App Access (Atlassian). Returns the chat answer string. */
export async function runA2aXaaAtlassianFlow(userAccessToken, steps, action) {
  const cfg = config.xaaAtlassian;
  if (!cfg.issuer) return 'HI - A2A - Cross-App Access (Atlassian) is not configured — set ATLASSIAN_XAA_ISSUER in .env.';
  const creds = getAtlassianCredentials();
  if (!creds) {
    return 'The agent is not registered with Atlassian yet — open “Prerequisite · Dynamic Client Registration” above the steps and click Register (or set ATLASSIAN_XAA_CLIENT_ID / ATLASSIAN_XAA_CLIENT_SECRET).';
  }

  const d = await delegateToAgent2(userAccessToken, steps);
  if (d.error) return d.error;

  // T4 — Agent 2 requests an id-JAG for Atlassian at the ORG auth server, subject = the
  // delegated token, signed as Agent 2. '' = omit the param.
  const t4 = await requestIdJag(d.token, TOKEN_TYPE_ACCESS, {
    tokenUrl: cfg.idJagTokenUrl,
    assertionAudience: cfg.idJagTokenUrl,
    audience: cfg.audience,
    scope: cfg.scopes,
    resource: cfg.resource || '',
    ...agent2Signer(),
  });
  t4.step.title = 'ID-JAG Request for Atlassian';
  steps.push(asAgent2(t4.step, 'T4'));
  if (!t4.ok) return 'The id-JAG request for Atlassian failed — see step T4 for the error response.';

  const claims = decodeJwt(t4.idJag)?.payload;
  if (claims) {
    t4.step.note = `id-JAG issued to ${claims.client_id || 'unknown client'}, aud = ${JSON.stringify(claims.aud)}${claims.aud_tenant ? `, aud_tenant = ${claims.aud_tenant}` : ''}.` +
      (cfg.issuer && claims.aud !== cfg.issuer ? ` ⚠ expected aud = the Atlassian issuer ${cfg.issuer}.` : '');
  }

  const t5 = await redeemIdJagAtAtlassian(t4.idJag, creds);
  steps.push(asAgent2(t5.step, 'T5'));
  if (!t5.ok) return 'Atlassian rejected the id-JAG redemption — see step T5 for the error response.';

  return runJira(t5.accessToken, steps, action, {
    mcpUrl: cfg.mcpUrl,
    cloudId: cfg.cloudId,
    fallbackCloudId: claims?.aud_tenant,
    projectKey: cfg.projectKey,
    issueType: cfg.issueType,
    summary: cfg.summary,
    description: cfg.description,
    maxResults: cfg.maxResults,
    firstStep: 6,
    envPrefix: 'ATLASSIAN_XAA',
    mcpUrlVar: 'ATLASSIAN_XAA_MCP_URL',
  });
}
