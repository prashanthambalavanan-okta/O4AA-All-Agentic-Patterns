import test from 'node:test';
import assert from 'node:assert/strict';
import { ARCHITECTURE } from './architecture.js';
import { flowSequence, parseSequence, kindOf } from './flowSequence.js';

test('every flow with a sequence diagram yields a swimlane with numbered steps', () => {
  for (const [id, a] of Object.entries(ARCHITECTURE)) {
    if (!a.diagram) continue;
    const s = flowSequence(id);
    assert.ok(s, id);
    assert.ok(s.rows.some((r) => r.step), `${id} has numbered steps`);
    const ids = new Set(s.participants.map((p) => p.id));
    for (const r of s.rows) assert.ok(ids.has(r.from) && ids.has(r.to), `${id} ${r.step} endpoints`);
    const steps = s.rows.filter((r) => r.step).map((r) => r.step);
    assert.equal(new Set(steps).size, steps.length, `${id} no duplicate steps`);
  }
});

test('numbered steps match the Architecture step list', () => {
  for (const id of ['xaa', 'nhi-a2a', 'agent-gateway', 'xaa-atlassian']) {
    const want = ARCHITECTURE[id].steps.map((s) => s.id).sort();
    const got = flowSequence(id).rows.filter((r) => r.step).map((r) => r.step).sort();
    assert.deepEqual(got, want, id);
  }
});

test('replies become returns, alt else branches and triggers are dropped', () => {
  const s = parseSequence(`sequenceDiagram
    participant T as Scheduler
    participant A as Agent (own key)
    participant O as Okta (IdP)
    T->>A: run starts
    A->>O: T1 Token Exchange
    alt ok
    O-->>A: id-JAG (5 min)
    else consent
    O-->>A: 400 interaction_required
    A->>O: T1 (retry) Token Exchange
    end`);
  assert.deepEqual(s.participants.map((p) => p.label), ['Agent', 'Okta']);
  assert.equal(s.rows.length, 1);
  assert.equal(s.rows[0].ret, 'id-JAG');
});

test('party kinds', () => {
  assert.equal(kindOf('User'), 'actor');
  assert.equal(kindOf('Okta Custom AS'), 'okta');
  assert.equal(kindOf('Okta Agent Gateway'), 'okta');
  assert.equal(kindOf('Atlassian Auth Server'), 'tp');
  assert.equal(kindOf('Agent 2'), 'agent');
  assert.equal(kindOf('Finance MCP Auth Server'), 'okta');
  assert.equal(kindOf('Inventory MCP'), 'res');
});
