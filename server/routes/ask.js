import { Router } from 'express';
import { config } from '../config.js';
import {
  requestIdJag,
  exchangeForAccessToken,
  TOKEN_TYPE_ID_TOKEN,
  TOKEN_TYPE_ACCESS_TOKEN,
} from '../xaa/tokenExchange.js';
import {
  requestVaultedSecret,
  requestServiceAccount,
  requestNhiVaultedSecret,
  requestNhiServiceAccount,
  requestAtlassianSecret,
  requestAtlassianTokenSecret,
  requestA2aCredential,
} from '../xaa/credentialExchange.js';
import { requestServiceToken, requestServiceIdJag, exchangeServiceIdJag } from '../xaa/serviceFlow.js';
import { exchangeSamlForRefreshToken, exchangeRefreshForIdJag } from '../xaa/samlFlow.js';
import { requestResourceToken, readPullRequests, openPullRequest, revokeStsToken } from '../xaa/stsBroker.js';
import { readJiraIssues, createJiraIssue, summarizeJiraIssues } from '../xaa/stsAtlassian.js';
import {
  requestIdJagForInventory,
  exchangeForInventoryToken,
  requestIdJagForFinance,
  exchangeForFinanceToken,
} from '../xaa/a2aFlow.js';
import { requestAtlassianToken, readScrumBoardIssues, summarizeBoardIssues, pickAccessToken } from '../xaa/atlassian.js';
import { callMcpTool } from '../mcp/inventoryServer.js';
import { validateAccessToken } from '../util/verifyToken.js';
// Step builders and answer summarizer are shared with the step-by-step runner.
import { buildMcpStep, callInventoryApi, buildApiStep, summarize, callApiWithBearer, buildBearerApiStep, bearerApiAnswer } from '../xaa/mcpStep.js';
import { routeTool, routeFinanceTool } from '../xaa/toolRouter.js';
import { requireFlowAuth, requireValidSubjectToken } from './authGate.js';
import { runAuthPatternFlow } from '../xaa/authPatternFlow.js';
import { runXaaAtlassianFlow } from '../xaa/xaaAtlassian.js';
import { runGoogleWifFlow } from '../xaa/googleWif.js';
import { runA2aStsAtlassianFlow, runA2aXaaAtlassianFlow } from '../xaa/a2aAtlassian.js';
import { runAgentGatewayFlow, runAgentGatewayXaaFlow, parseGatewayIntent } from '../xaa/agentGateway.js';

const router = Router();

// OAuth Bearer flows: the same Cross-App Access chain, but the last hop is the REST API
// called with the access token as a Bearer token (the API validates it itself).
async function bearerApiHop(toolName, accessToken, steps, opts = {}) {
  const id = opts.id || 'T4';
  const call = await callApiWithBearer(toolName, accessToken);
  steps.push(buildBearerApiStep(toolName, accessToken, call, { id, from: opts.from }));
  return bearerApiAnswer(toolName, call, id);
}

// Cross-App Access: id-JAG → access token → token-validated MCP call (or, with
// { api: true }, the Inventory REST API with the token as Bearer).
// subjectToken/subjectTokenType feed T2 — the user's id_token for 'xaa', or the
// separate web app's access_token for 'xaa-webapp'.
async function runXaaFlow(subjectToken, subjectTokenType, toolName, steps, { api = false } = {}) {
  const t2 = await requestIdJag(subjectToken, subjectTokenType);
  steps.push(t2.step);
  if (!t2.ok) return 'The token exchange (id-JAG) request failed — see step T2 for the error response.';

  const t3 = await exchangeForAccessToken(t2.idJag);
  steps.push(t3.step);
  if (!t3.ok) return 'The access token request failed — see step T3 for the error response.';
  if (api) return bearerApiHop(toolName, t3.accessToken, steps);

  const requiredScopes = (config.resource.scopes || '').split(' ').filter(Boolean);
  const validation = await validateAccessToken(t3.accessToken, requiredScopes);
  if (!validation.ok) {
    steps.push(buildMcpStep(toolName, t3.accessToken, null, validation));
    return validation.verified
      ? `Access denied: the token is missing the required scope(s) ${requiredScopes.join(', ')}. See step T4.`
      : `Access denied: the access token failed validation${validation.error ? ` (${validation.error})` : ''}. See step T4.`;
  }

  const result = await callMcpTool(toolName);
  steps.push(buildMcpStep(toolName, t3.accessToken, result, validation));
  return summarize(toolName, result);
}

// HI - SAML - Cross-App Access: SAML assertion → refresh token → id-JAG → access token → MCP.
async function runSamlFlow(samlAssertion, toolName, steps) {
  const t2 = await exchangeSamlForRefreshToken(samlAssertion);
  steps.push(t2.step);
  if (!t2.ok) return 'The SAML → refresh token exchange failed — see step T2 for the error response.';

  const t3 = await exchangeRefreshForIdJag(t2.refreshToken);
  steps.push(t3.step);
  if (!t3.ok) return 'The refresh token → id-JAG exchange failed — see step T3 for the error response.';

  // T4 is the same jwt-bearer id-JAG → access token step as XAA; relabel its id.
  // Redeem as the SAML flow's own agent client_id — the id-JAG was minted under it.
  const t4 = await exchangeForAccessToken(t3.idJag, config.saml.clientId);
  t4.step.id = 'T4';
  steps.push(t4.step);
  if (!t4.ok) return 'The access token request failed — see step T4 for the error response.';

  const requiredScopes = (config.resource.scopes || '').split(' ').filter(Boolean);
  const validation = await validateAccessToken(t4.accessToken, requiredScopes);
  if (!validation.ok) {
    steps.push(buildMcpStep(toolName, t4.accessToken, null, validation, { id: 'T5' }));
    return validation.verified
      ? `Access denied: the token is missing the required scope(s) ${requiredScopes.join(', ')}. See step T5.`
      : `Access denied: the access token failed validation${validation.error ? ` (${validation.error})` : ''}. See step T5.`;
  }

  const result = await callMcpTool(toolName);
  steps.push(buildMcpStep(toolName, t4.accessToken, result, validation, { id: 'T5' }));
  return summarize(toolName, result);
}

// Agent-to-Agent: user/service → Inventory Agent → (via Org) → Finance Agent → Finance MCP.
// All id-JAG requests (T2, T4) go to the Org auth server; each agent redeems at its own server.
// subjectToken/subjectTokenType feed T2 (user id_token for HI, service token for NHI).
async function runA2aChain(subjectToken, subjectTokenType, financeTool, steps, { api = false } = {}) {
  const t2 = await requestIdJagForInventory(subjectToken, subjectTokenType);
  steps.push(t2.step);
  if (!t2.ok) return 'The id-JAG request for the Inventory Agent failed — see step T2.';

  const t3 = await exchangeForInventoryToken(t2.idJag);
  steps.push(t3.step);
  if (!t3.ok) return 'The Inventory Agent token exchange failed — see step T3.';

  const t4 = await requestIdJagForFinance(t3.accessToken);
  steps.push(t4.step);
  if (!t4.ok) return 'The id-JAG request for the Finance Agent failed — see step T4.';

  const t5 = await exchangeForFinanceToken(t4.idJag);
  steps.push(t5.step);
  if (!t5.ok) return 'The Finance access token request failed — see step T5.';
  if (api) return bearerApiHop(financeTool, t5.accessToken, steps, { id: 'T6', from: 'Agent 2 (Finance)' });

  const requiredScopes = (config.a2a.financeMcp.scopes || '').split(' ').filter(Boolean);
  const validation = await validateAccessToken(t5.accessToken, requiredScopes, {
    issuer: config.a2a.financeMcp.issuer,
    jwksUri: config.a2a.financeMcp.jwksUri,
  });
  const mcpOpts = { id: 'T6', from: 'Finance Agent', to: 'Finance MCP' };
  if (!validation.ok) {
    steps.push(buildMcpStep(financeTool, t5.accessToken, null, validation, mcpOpts));
    return validation.verified
      ? `Access denied: the Finance token is missing the required scope(s) ${requiredScopes.join(', ')}. See step T6.`
      : `Access denied: the Finance access token failed validation${validation.error ? ` (${validation.error})` : ''}. See step T6.`;
  }

  const result = await callMcpTool(financeTool);
  steps.push(buildMcpStep(financeTool, t5.accessToken, result, validation, mcpOpts));
  return summarize(financeTool, result);
}

// HI - A2A - Secrets / Service Account: same T1–T3 as HI - A2A (user → Agent 1 → token for
// Agent 2), then Agent 2 swaps that token for vaulted creds (T4) and calls the Finance REST
// API with HTTP Basic (T5). No id-JAG for the final resource: the API only knows the password.
// `subjectToken` is the user's A2A access token (HI) or the A2A service app's token (NHI).
async function runA2aCredentialFlow(kind, subjectToken, financeTool, steps) {
  const label = kind === 'secret' ? 'vaulted secret' : 'service account';
  const cfg = kind === 'secret' ? config.a2aSecrets : config.a2aServiceAccount;
  if (!cfg.resource) {
    return `A2A ${label} flow is not configured — set ${kind === 'secret' ? 'A2A_SECRETS_RESOURCE (or SECRETS_RESOURCE)' : 'A2A_SERVICE_ACCOUNT_RESOURCE (or SERVICE_ACCOUNT_RESOURCE)'}.`;
  }
  const t2 = await requestIdJagForInventory(subjectToken, 'urn:ietf:params:oauth:token-type:access_token');
  steps.push(t2.step);
  if (!t2.ok) return 'The id-JAG request for Agent 2 failed — see step T2.';

  const t3 = await exchangeForInventoryToken(t2.idJag);
  steps.push(t3.step);
  if (!t3.ok) return 'The Agent 2 token request failed — see step T3.';

  const t4 = await requestA2aCredential(kind, t3.accessToken);
  steps.push(t4.step);
  if (!t4.ok) return `Agent 2's ${label} request failed — see step T4 for the error response.`;

  return callApiWithCreds(financeTool, t4.creds, steps, { id: 'T5', from: 'Agent 2 (Finance)', api: 'Finance API' });
}

// NHI - A2A - Secrets / Service Account: T1 = A2A service app client_credentials, then the
// same T2–T5 as the HI version (Agent 1 → token for Agent 2 → vaulted creds → Finance API).
async function runNhiA2aCredentialFlow(flow, financeTool, steps) {
  if (!config.a2a.service.clientId || !config.a2a.service.privateKeyFile) {
    return 'NHI - A2A flow is not configured — set A2A_SERVICE_CLIENT_ID and A2A_SERVICE_PRIVATE_KEY_FILE in .env.a2a.';
  }
  const t1 = await requestServiceToken(config.a2a.service);
  steps.push(t1.step);
  if (!t1.ok) return 'The client_credentials request failed — see step T1.';
  const kind = flow === 'nhi-a2a-secrets' ? 'secret' : 'service-account';
  return runA2aCredentialFlow(kind, t1.token, financeTool, steps);
}

// HI - A2A: T1 = user login (prepended client-side) → chain with the user ACCESS token.
async function runHiA2aFlow(userAccessToken, financeTool, steps, opts) {
  return runA2aChain(userAccessToken, 'urn:ietf:params:oauth:token-type:access_token', financeTool, steps, opts);
}

// NHI - A2A: T1 = A2A service app client_credentials → chain with the service access token.
async function runNhiA2aFlow(financeTool, steps, opts) {
  if (!config.a2a.service.clientId || !config.a2a.service.privateKeyFile) {
    return 'NHI - A2A flow is not configured — set A2A_SERVICE_CLIENT_ID and A2A_SERVICE_PRIVATE_KEY_FILE in .env.a2a.';
  }
  const t1 = await requestServiceToken(config.a2a.service);
  steps.push(t1.step);
  if (!t1.ok) return 'The client_credentials request failed — see step T1.';
  return runA2aChain(t1.token, 'urn:ietf:params:oauth:token-type:access_token', financeTool, steps, opts);
}

// Final hop of the Secrets / Service Account flows: GET the REST API with the retrieved
// username/password as HTTP Basic. The API checks the pair itself.
async function callApiWithCreds(toolName, creds, steps, opts = {}) {
  const id = opts.id || 'T3';
  const api = opts.api || 'Inventory API';
  const call = await callInventoryApi(toolName, creds);
  steps.push(buildApiStep(toolName, creds, call, { id, from: opts.from }));
  if (call.status === 401) return `Access denied: the retrieved credentials did not match the ${api} (HTTP 401). See step ${id}.`;
  if (!call.ok) return `The ${api} call failed (HTTP ${call.status}). See step ${id}.`;
  return summarize(toolName, call.body);
}

// Secrets / Service Account: retrieve vaulted creds, then call the Inventory REST API with HTTP Basic auth.
async function runCredentialFlow(flow, idToken, toolName, steps) {
  const isSecret = flow === 'secrets';
  const label = isSecret ? 'vaulted secret' : 'service account';

  const t2 = isSecret ? await requestVaultedSecret(idToken) : await requestServiceAccount(idToken);
  steps.push(t2.step);
  if (!t2.ok) return `The ${label} request failed — see step T2 for the error response.`;

  return callApiWithCreds(toolName, t2.creds, steps);
}

// NHI · Secrets / Service Account: service client_credentials → vaulted creds (subject =
// the service token) → Inventory REST API with HTTP Basic. Same as the HI flows minus the user login.
async function runNhiCredentialFlow(flow, toolName, steps) {
  const isSecret = flow === 'nhi-secrets';
  const label = isSecret ? 'vaulted secret' : 'service account';
  const flowCfg = isSecret ? config.nhiSecrets : config.nhiServiceAccount;
  if (!flowCfg.resource) {
    return `NHI ${label} flow is not configured — set ${isSecret ? 'NHI_SECRETS_RESOURCE (or SECRETS_RESOURCE)' : 'NHI_SERVICE_ACCOUNT_RESOURCE (or SERVICE_ACCOUNT_RESOURCE)'}.`;
  }
  if (!config.service.clientId || !config.service.privateKeyFile) {
    return 'Service App is not configured — set SERVICE_CLIENT_ID and SERVICE_PRIVATE_KEY_FILE.';
  }
  const t1 = await requestServiceToken();
  steps.push(t1.step);
  if (!t1.ok) return 'The client_credentials request failed — see step T1 for the error response.';

  const t2 = isSecret ? await requestNhiVaultedSecret(t1.token) : await requestNhiServiceAccount(t1.token);
  steps.push(t2.step);
  if (!t2.ok) return `The ${label} request failed — see step T2 for the error response.`;

  return callApiWithCreds(toolName, t2.creds, steps);
}

// NHI · Secrets (Atlassian): service client_credentials → vaulted Atlassian client id/secret
// → Atlassian token → Scrum board issues. No user login anywhere in the chain.
async function runAtlassianFlow(steps) {
  if (!config.atlassian.resource) {
    return 'Atlassian flow is not configured — set ATLASSIAN_SECRETS_RESOURCE (plus ATLASSIAN_BOARD_ID / ATLASSIAN_CLOUD_ID).';
  }
  if (!config.service.clientId || !config.service.privateKeyFile) {
    return 'Service App is not configured — set SERVICE_CLIENT_ID and SERVICE_PRIVATE_KEY_FILE.';
  }
  const t1 = await requestServiceToken();
  steps.push(t1.step);
  if (!t1.ok) return 'The client_credentials request failed — see step T1 for the error response.';

  const t2 = await requestAtlassianSecret(t1.token);
  steps.push(t2.step);
  if (!t2.ok) return 'The vaulted secret request failed — see step T2 for the error response.';

  const t3 = await requestAtlassianToken(t2.raw);
  steps.push(t3.step);
  if (!t3.ok) return 'The Atlassian token request failed — see step T3 for the error response.';

  const t4 = await readScrumBoardIssues(t3.accessToken);
  steps.push(t4.step);
  if (!t4.ok) return t4.error || 'The Atlassian board read failed — see step T4 for the response.';
  return summarizeBoardIssues(t4.issues);
}

// NHI · Secrets (Atlassian token from OPA): service client_credentials → vaulted Atlassian
// ACCESS TOKEN → Scrum board issues. No Atlassian token call, no user login.
async function runAtlassianTokenFlow(steps) {
  if (!config.atlassianToken.resource) {
    return 'Atlassian token flow is not configured — set ATLASSIAN_TOKEN_SECRETS_RESOURCE (plus ATLASSIAN_BOARD_ID).';
  }
  if (!config.service.clientId || !config.service.privateKeyFile) {
    return 'Service App is not configured — set SERVICE_CLIENT_ID and SERVICE_PRIVATE_KEY_FILE.';
  }
  const t1 = await requestServiceToken();
  steps.push(t1.step);
  if (!t1.ok) return 'The client_credentials request failed — see step T1 for the error response.';

  const t2 = await requestAtlassianTokenSecret(t1.token);
  steps.push(t2.step);
  if (!t2.ok) return 'The vaulted secret request failed — see step T2 for the error response.';

  const atlassianToken = pickAccessToken(t2.raw);
  if (!atlassianToken) return 'The vaulted secret did not contain an Atlassian access token — see step T2.';

  const t3 = await readScrumBoardIssues(atlassianToken, 'T3');
  steps.push(t3.step);
  if (!t3.ok) return t3.error || 'The Atlassian board read failed — see step T3 for the response.';
  return summarizeBoardIssues(t3.issues);
}

// Service App: client_credentials → id-JAG → access token → token-validated MCP call.
async function runServiceFlow(toolName, steps, { api = false } = {}) {
  if (!config.service.clientId || !config.service.privateKeyFile) {
    return 'Service App flow is not configured — set SERVICE_CLIENT_ID and SERVICE_PRIVATE_KEY_FILE.';
  }

  const t1 = await requestServiceToken();
  steps.push(t1.step);
  if (!t1.ok) return 'The client_credentials request failed — see step T1 for the error response.';

  const t2 = await requestServiceIdJag(t1.token);
  steps.push(t2.step);
  if (!t2.ok) return 'The token exchange (id-JAG) request failed — see step T2 for the error response.';

  const t3 = await exchangeServiceIdJag(t2.idJag);
  steps.push(t3.step);
  if (!t3.ok) return 'The access token request failed — see step T3 for the error response.';
  if (api) return bearerApiHop(toolName, t3.accessToken, steps);

  const requiredScopes = (config.resource.scopes || '').split(' ').filter(Boolean);
  const validation = await validateAccessToken(t3.accessToken, requiredScopes);
  if (!validation.ok) {
    steps.push(buildMcpStep(toolName, t3.accessToken, null, validation));
    return validation.verified
      ? `Access denied: the token is missing the required scope(s) ${requiredScopes.join(', ')}. See step T4.`
      : `Access denied: the access token failed validation${validation.error ? ` (${validation.error})` : ''}. See step T4.`;
  }

  const result = await callMcpTool(toolName);
  steps.push(buildMcpStep(toolName, t3.accessToken, result, validation));
  return summarize(toolName, result);
}

// STS broker (GitHub): resource token exchange (with consent loop) → read/create PR.
async function runStsGithubFlow(idToken, steps, action) {
  if (!config.sts.resource) {
    return { answer: 'STS GitHub flow is not configured — set GITHUB_RESOURCE.' };
  }

  const t2 = await requestResourceToken(idToken);
  steps.push(t2.step);
  if (!t2.ok) {
    if (t2.interactionUri) {
      return {
        answer:
          'Consent required: authorize the GitHub connection, then click Retry to re-run the request.',
        interaction: { uri: t2.interactionUri },
      };
    }
    return { answer: 'The resource token request failed — see step T2 for the error response.' };
  }

  const stsAccessToken = t2.accessToken;

  if (action === 'create') {
    const t3 = await openPullRequest(stsAccessToken);
    steps.push(t3.step);
    if (!t3.ok) {
      return {
        answer: `The GitHub create-pull-request call failed (HTTP ${t3.step.response.status}) — see step T3. A write call like this is what actually exercises the brokered token's permissions.`,
        stsAccessToken,
      };
    }
    const pr = t3.pr;
    return {
      answer: pr?.html_url
        ? `Pull request opened: #${pr.number} → ${pr.html_url}`
        : 'Create pull request completed — see step T3 for the GitHub response.',
      stsAccessToken,
    };
  }

  const t3 = await readPullRequests(stsAccessToken);
  steps.push(t3.step);
  if (!t3.ok) {
    return { answer: 'The GitHub pull request read failed — see step T3 for the response.', stsAccessToken };
  }

  const pulls = t3.pulls || [];
  return {
    answer: pulls.length
      ? `Found ${pulls.length} pull request(s):\n\n` +
        pulls.map((p) => `• #${p.number} ${p.title} (${p.state}) — ${p.user?.login ?? 'unknown'}`).join('\n')
      : 'No pull requests found in the repository.',
    stsAccessToken,
  };
}

// STS broker (Atlassian): same T2 exchange as GitHub with the Atlassian resource → Atlassian
// MCP server → read / create Jira issue.
async function runStsAtlassianFlow(idToken, steps, action) {
  if (!config.stsAtlassian.resource) {
    return { answer: 'STS Atlassian flow is not configured — set ATLASSIAN_STS_RESOURCE.' };
  }

  const t2 = await requestResourceToken(idToken, {
    title: 'Atlassian Token Request (STS)',
    resource: config.stsAtlassian.resource,
    scope: config.stsAtlassian.scopes,
  });
  steps.push(t2.step);
  if (!t2.ok) {
    if (t2.interactionUri) {
      return {
        answer: 'Consent required: authorize the Atlassian connection, then click Retry to re-run the request.',
        interaction: { uri: t2.interactionUri },
      };
    }
    return { answer: 'The resource token request failed — see step T2 for the error response.' };
  }

  const stsAccessToken = t2.accessToken;

  if (action === 'create') {
    const r = await createJiraIssue(stsAccessToken, steps);
    if (!r.ok) {
      return {
        answer: `${r.error} — see the Atlassian MCP steps. A write call like this is what actually exercises the brokered token's scopes.`,
        stsAccessToken,
      };
    }
    const { issue } = r;
    const summary = [
      `Jira ticket created${issue.key ? `: ${issue.key}` : ''}`,
      '',
      `• Project: ${issue.projectKey}`,
      `• Type: ${issue.issueType}`,
      `• Summary: ${issue.summary}`,
      `• Description: ${issue.description}`,
      issue.browseUrl ? `• Link: ${issue.browseUrl}` : null,
    ].filter((l) => l !== null);
    if (!issue.key) summary.push('', 'The ticket key was not in the response — see the last MCP step.');
    return { answer: summary.join('\n'), stsAccessToken };
  }

  const r = await readJiraIssues(stsAccessToken, steps);
  if (!r.ok) return { answer: `${r.error} — see the Atlassian MCP steps.`, stsAccessToken };
  return { answer: summarizeJiraIssues(r.issues, r.projectKey, r.raw), stsAccessToken };
}

router.post('/ask', async (req, res) => {
  const { question, flow = 'xaa' } = req.body;

  const authError = requireFlowAuth(flow, req);
  if (authError) return res.status(401).json(authError);

  // Expired subject token: end the session here; the client returns to the login page.
  const expired = requireValidSubjectToken(flow, req);
  if (expired) {
    console.log(`[ask] ${flow}: ${expired.error_description}`);
    return req.session.destroy(() => res.status(401).json(expired));
  }

  const toolName = routeTool(question);
  const steps = [];

  try {
    let answer;
    let interaction;
    let tools;
    let prefill;
    if (flow === 'secrets' || flow === 'service-account') {
      answer = await runCredentialFlow(flow, req.session.idToken, toolName, steps);
    } else if (flow === 'nhi-secrets' || flow === 'nhi-service-account') {
      answer = await runNhiCredentialFlow(flow, toolName, steps);
    } else if (flow === 'secrets-atlassian-token') {
      answer = await runAtlassianTokenFlow(steps);
    } else if (flow === 'secrets-atlassian') {
      answer = await runAtlassianFlow(steps);
    } else if (flow === 'client-credentials') {
      answer = await runServiceFlow(toolName, steps);
    } else if (flow === 'client-credentials-api') {
      answer = await runServiceFlow(toolName, steps, { api: true });
    } else if (flow === 'xaa-webapp-api') {
      answer = await runXaaFlow(req.session.webappAccessToken, TOKEN_TYPE_ACCESS_TOKEN, toolName, steps, { api: true });
    } else if (flow === 'hi-a2a-api') {
      answer = await runHiA2aFlow(req.session.a2aAccessToken, routeFinanceTool(question), steps, { api: true });
    } else if (flow === 'nhi-a2a-api') {
      answer = await runNhiA2aFlow(routeFinanceTool(question), steps, { api: true });
    } else if (flow === 'sts-github') {
      const action = /\b(create|open|new|raise)\b/i.test(question || '') ? 'create' : 'read';
      const r = await runStsGithubFlow(req.session.idToken, steps, action);
      answer = r.answer;
      interaction = r.interaction;
      if (r.stsAccessToken) req.session.stsAccessToken = r.stsAccessToken;
    } else if (flow === 'sts-atlassian') {
      const action = /\b(create|open|new|raise|file)\b/i.test(question || '') ? 'create' : 'read';
      const r = await runStsAtlassianFlow(req.session.idToken, steps, action);
      answer = r.answer;
      interaction = r.interaction;
      if (r.stsAccessToken) req.session.stsAtlassianAccessToken = r.stsAccessToken;
    } else if (flow === 'xaa-atlassian') {
      const action = /\b(create|open|new|raise|file)\b/i.test(question || '') ? 'create' : 'read';
      answer = await runXaaAtlassianFlow(req.session.idToken, steps, action);
    } else if (flow === 'agent-gateway') {
      const r = await runAgentGatewayFlow(req.session, steps, parseGatewayIntent(question));
      answer = r.answer;
      interaction = r.interaction;
      tools = r.tools;
      prefill = r.prefill;
    } else if (flow === 'agent-gateway-xaa-atlassian') {
      const r = await runAgentGatewayFlow(req.session, steps, parseGatewayIntent(question), 'xaa3p');
      answer = r.answer;
      interaction = r.interaction;
      tools = r.tools;
      prefill = r.prefill;
    } else if (flow === 'agent-gateway-xaa-1p') {
      const r = await runAgentGatewayFlow(req.session, steps, parseGatewayIntent(question), 'xaa1p');
      answer = r.answer;
      interaction = r.interaction;
      tools = r.tools;
      prefill = r.prefill;
    } else if (flow === 'agent-gateway-xaa') {
      answer = (await runAgentGatewayXaaFlow(req.session.webappAccessToken, steps)).answer;
    } else if (flow === 'xaa-gcp') {
      const q = question || '';
      const action = /\b(drive|workspace|docs?|files?|sheets?)\b/i.test(q) ? 'workspace' : 'bigquery';
      // Drive mode is picked per question (the two UI chips): "shared" → files shared with
      // the service account; anything else → domain-wide delegation, acting as the user.
      const workspaceMode = /\bshared\b/i.test(q) ? 'shared' : 'dwd';
      answer = await runGoogleWifFlow(req.session.idToken, steps, action, { workspaceMode });
    } else if (flow === 'hi-saml') {
      answer = await runSamlFlow(req.session.samlAssertion, toolName, steps);
    } else if (flow === 'hi-a2a') {
      answer = await runHiA2aFlow(req.session.a2aAccessToken, routeFinanceTool(question), steps);
    } else if (flow === 'nhi-a2a') {
      answer = await runNhiA2aFlow(routeFinanceTool(question), steps);
    } else if (flow === 'hi-a2a-sts-atlassian') {
      const action = /\b(create|open|new|raise|file)\b/i.test(question || '') ? 'create' : 'read';
      const r = await runA2aStsAtlassianFlow(req.session.a2aAccessToken, steps, action);
      answer = r.answer;
      interaction = r.interaction;
    } else if (flow === 'hi-a2a-xaa-atlassian') {
      const action = /\b(create|open|new|raise|file)\b/i.test(question || '') ? 'create' : 'read';
      answer = await runA2aXaaAtlassianFlow(req.session.a2aAccessToken, steps, action);
    } else if (flow === 'hi-a2a-secrets' || flow === 'hi-a2a-service-account') {
      const kind = flow === 'hi-a2a-secrets' ? 'secret' : 'service-account';
      answer = await runA2aCredentialFlow(kind, req.session.a2aAccessToken, routeFinanceTool(question), steps);
    } else if (flow === 'nhi-a2a-secrets' || flow === 'nhi-a2a-service-account') {
      answer = await runNhiA2aCredentialFlow(flow, routeFinanceTool(question), steps);
    } else if (flow.startsWith('authp-')) {
      // Authentication Patterns: the agent's own login id_token → id-JAG → access token → MCP.
      const pattern = flow.slice('authp-'.length);
      answer = await runAuthPatternFlow(pattern, req.session.authp?.[pattern]?.idToken, toolName, steps);
    } else if (flow === 'xaa-webapp') {
      answer = await runXaaFlow(req.session.webappAccessToken, TOKEN_TYPE_ACCESS_TOKEN, toolName, steps);
    } else {
      answer = await runXaaFlow(req.session.idToken, TOKEN_TYPE_ID_TOKEN, toolName, steps);
    }
    res.json({ answer, toolName, flow, steps, interaction, tools, prefill });
  } catch (err) {
    console.error('[ask] unexpected error:', err);
    res.json({
      answer: `Unexpected error while running the chain: ${err.message}`,
      toolName,
      flow,
      steps,
    });
  }
});

// Revoke the user's stored GitHub (or, with { flow: 'sts-atlassian' }, Atlassian) connection
// via an Okta Workflows flow keyed on the access token's `uid`, so the next exchange
// returns interaction_required.
router.post('/sts/revoke', async (req, res) => {
  if (!req.session.user) {
    return res.status(401).json({ error: 'not_authenticated' });
  }
  const isAtlassian = req.body?.flow === 'sts-atlassian';
  const target = isAtlassian
    ? {
        workflowUrl: config.stsAtlassian.revokeWorkflowUrl || config.sts.revokeWorkflowUrl,
        label: 'Atlassian',
        envVar: 'ATLASSIAN_STS_REVOKE_WORKFLOW_URL',
        retry: 'Read Jira tickets',
      }
    : { workflowUrl: config.sts.revokeWorkflowUrl, label: 'GitHub', envVar: 'STS_REVOKE_WORKFLOW_URL', retry: 'Read pull requests' };
  try {
    const r = await revokeStsToken({
      accessToken: req.session.accessToken,
      idToken: req.session.idToken,
      workflowUrl: target.workflowUrl,
      label: target.label,
      envVar: target.envVar,
    });
    if (r.error) {
      return res.json({ answer: r.error, steps: [] });
    }
    if (r.ok) {
      if (isAtlassian) req.session.stsAtlassianAccessToken = undefined;
      else req.session.stsAccessToken = undefined;
    }
    res.json({
      answer: r.ok
        ? `Revoke flow invoked — the stored ${target.label} connection was cleared. Run “${target.retry}” again; the next exchange should return interaction_required and re-prompt for consent.`
        : 'The revoke flow returned an error — see step R1 for the response.',
      steps: [r.step],
    });
  } catch (err) {
    console.error('[sts/revoke] error:', err);
    res.json({ answer: `Revoke error: ${err.message}`, steps: [] });
  }
});

// Reused by the unauthenticated scheduler routes — both flows already run on a
// pure service identity, so calling them outside of a user session is legitimate.
export { runServiceFlow, runNhiA2aFlow, runNhiA2aCredentialFlow, runAtlassianFlow, runAtlassianTokenFlow, runNhiCredentialFlow };

export default router;
