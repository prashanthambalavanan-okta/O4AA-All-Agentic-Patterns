import test from 'node:test';
import assert from 'node:assert/strict';
import { FLOWS, AUTH_PATTERN_FLOWS } from './flows.js';
import { ARCHITECTURE } from './architecture.js';
import * as T from './taxonomy.js';

test('every non-auth flow is classified, and nothing unknown is', () => {
  const nonAuth = Object.keys(FLOWS).filter((id) => !AUTH_PATTERN_FLOWS[id]);
  assert.deepEqual([...nonAuth].sort(), [...T.CLASSIFIED_IDS].sort());
});

test('counts add up and the gateway target is HI-only', () => {
  assert.equal(T.identityCount('HI') + T.identityCount('NHI'), T.CLASSIFIED_IDS.length);
  assert.deepEqual(T.targetsFor('NHI'), ['mcp1p', 'agent', 'api']);
  assert.deepEqual(T.targetsFor('HI'), ['mcp1p', 'mcp3p', 'agent', 'api', 'gateway']);
});

test('hidden flows are excluded and empty patterns disappear', () => {
  assert.ok(!T.flowsFor('HI', 'mcp3p', ['sts-github']).some((f) => f.id === 'sts-github'));
  assert.deepEqual(T.targetsFor('HI', ['agent-gateway', 'agent-gateway-xaa', 'agent-gateway-xaa-atlassian', 'agent-gateway-xaa-1p']), ['mcp1p', 'mcp3p', 'agent', 'api']);
  assert.equal(T.authFlows(['authp-cimd']).length, 3);
});

test('every flow derives a title, token path and steps', () => {
  for (const f of Object.values(FLOWS)) {
    assert.ok(T.flowTitle(f) && !/^N?HI - /.test(T.flowTitle(f)), f.id);
    assert.ok(T.tokenPath(f).length >= 2, f.id);
    assert.ok(ARCHITECTURE[f.id] && T.flowSteps(f).length > 0, `${f.id} has architecture steps`);
  }
});

test('hash round-trips and rejects mismatched selections', () => {
  const nav = { root: 'use-case', identity: 'HI', target: 'mcp1p', flow: 'xaa', mech: '' };
  assert.deepEqual(T.parseHash(T.buildHash(nav)), nav);
  const withMech = { ...nav, mech: 'XAA' };
  assert.equal(T.buildHash(withMech), '#/use-case/HI/mcp1p/xaa?m=XAA');
  assert.deepEqual(T.parseHash(T.buildHash(withMech)), withMech);
  assert.deepEqual(T.parseHash('#/auth/authp-pkjwt'), { root: 'auth', identity: null, target: null, flow: 'authp-pkjwt', mech: '' });
  assert.equal(T.parseHash('#/use-case/NHI/mcp1p/xaa').flow, null);
  assert.equal(T.parseHash('#/bogus').identity, null);
  assert.deepEqual(T.navForFlow('nhi-a2a'), { root: 'use-case', identity: 'NHI', target: 'agent', flow: 'nhi-a2a', mech: '' });
});

test('every classified flow has exactly one mechanism and the filter counts add up', () => {
  for (const id of T.CLASSIFIED_IDS) assert.ok(T.MECHANISMS[T.mechanismOf(id)], id);
  const sum = Object.keys(T.MECHANISMS).reduce((n, m) => n + T.mechCount(m), 0);
  assert.equal(sum, T.mechCount(''));
  assert.equal(T.mechCount(''), T.CLASSIFIED_IDS.length);
});

test('filtering narrows identities/patterns and normalizeNav drops stale selection', () => {
  assert.deepEqual(T.targetsFor('NHI', [], 'STS'), []);
  assert.deepEqual(T.identitiesWithFlows([], 'STS'), ['HI']);
  assert.deepEqual(T.targetsFor('HI', [], 'STS'), ['mcp3p', 'agent', 'gateway']);
  const stale = { root: 'use-case', identity: 'NHI', target: 'mcp1p', flow: 'client-credentials', mech: 'STS' };
  assert.deepEqual(T.normalizeNav(stale), { ...stale, identity: null, target: null, flow: null });
  const keep = { root: 'use-case', identity: 'HI', target: 'mcp1p', flow: 'xaa', mech: 'STS' }; // xaa is XAA, so STS hides the whole target
  assert.deepEqual(T.normalizeNav(keep), { ...keep, target: null, flow: null });
});

test('flow counts per target match the design diagram', () => {
  const n = (i, t) => T.countFor(i, t, ['sts-github']);
  assert.deepEqual(['mcp1p', 'mcp3p', 'agent', 'api', 'gateway'].map((t) => n('HI', t)), [3, 3, 6, 3, 4]);
  assert.deepEqual(['mcp1p', 'mcp3p', 'agent', 'api', 'gateway'].map((t) => n('NHI', t)), [1, 0, 4, 5, 0]);
});

test('A2A filter selects the agent-to-agent flows and survives the URL', () => {
  assert.deepEqual(T.flowsFor('HI', 'agent', [], 'A2A').map((f) => f.id), ['hi-a2a', 'hi-a2a-secrets', 'hi-a2a-service-account', 'hi-a2a-sts-atlassian', 'hi-a2a-xaa-atlassian', 'hi-a2a-api']);
  assert.equal(T.flowsFor('HI', 'mcp1p', [], 'A2A').length, 0);
  assert.equal(T.mechCount('A2A'), 10);
  assert.equal(T.parseHash('#/use-case?m=A2A').mech, 'A2A');
});
