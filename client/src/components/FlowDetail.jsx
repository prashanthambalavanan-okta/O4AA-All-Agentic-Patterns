import React from 'react';
import FlowDiagram from './FlowDiagram.jsx';
import { MECHANISMS, mechanismOf, classify, flowTitle, flowSub, tokenPath, flowSteps } from '../taxonomy.js';

const PARTY = { '1P': 'First party', '3P': 'Third party' };

export function PartyBadges({ f }) {
  if (f.hideParties) return null;
  const a = f.agentParty || '1P';
  const r = f.resourceParty || '1P';
  return (
    <>
      <span className="badge" title={`${PARTY[a]} agent`}>{a} agent</span>
      <span className={`badge ${r === '3P' ? 'p3' : ''}`} title={`${PARTY[r]} resource`}>{r} resource</span>
    </>
  );
}

// The flow's own recommendation flag, from flows.js `warning` / `recommended`.
export function FlowFlag({ f }) {
  if (f.warning) return <span className="flag bad">Not recommended</span>;
  if (f.recommended) return <span className="flag good">Recommended</span>;
  return null;
}

function TokenChain({ nodes }) {
  return (
    <div className="chain" role="list" aria-label="Token path">
      {nodes.map((n, i) => (
        <React.Fragment key={i}>
          {i > 0 && <span className="link" aria-hidden="true" />}
          <span role="listitem" className={`node${i === nodes.length - 1 ? ' end' : ''}`}>{n}</span>
        </React.Fragment>
      ))}
    </div>
  );
}

export default function FlowDetail({ flow: f, onOpen, onTester, notConfigured, enter }) {
  const isAuth = f.authContext === 'authp';
  const identity = classify(f.id)?.identity;
  const steps = flowSteps(f);
  return (
    <section className={`pane p4 last ${enter ? 'enter' : ''}`} aria-label="Flow details" data-identity={identity || 'HI'}>
      <div className="detail">
        <div className="kicker">
          <PartyBadges f={f} />
          {mechanismOf(f.id) && <span className={`mech mech-${mechanismOf(f.id)}`}>{MECHANISMS[mechanismOf(f.id)].name}</span>}
          <FlowFlag f={f} />
        </div>
        <h1 tabIndex={-1}>{flowTitle(f)}</h1>
        <div className="sub">{flowSub(f) === f.tagline ? null : flowSub(f)}</div>
        <p className="d">{f.description}</p>

        {identity === 'NHI' && <div className="note info">Runs as a service identity: no user sign-in.</div>}
        {f.warning && <div className="note bad">{f.warning}</div>}
        {f.recommended && <div className="note good">{f.recommended}</div>}
        {f.testNote && <div className="note info">{f.testNote}</div>}
        {notConfigured && <div className="note bad">Not configured — see .env.auth-patterns</div>}

        {isAuth && f.usage && (
          <>
            <h5>Use when</h5>
            <p className="use"><strong>{f.usage.label}</strong><br />{f.usage.examples}</p>
          </>
        )}

        <h5>Token path</h5>
        <TokenChain nodes={tokenPath(f)} />

        <h5>How it flows</h5>
        <FlowDiagram flow={f} />

        {steps.length > 0 && (
          <details className="stepdetails">
            <summary>Step details ({steps.length})</summary>
            <ol className="steps">
              {steps.map((s) => (
                <li key={s.id}>
                  <span className="k">{s.id}</span>
                  <details className="v">
                    <summary>
                      <span className="st-title">{s.title}</span>
                      <span className="st-route">{s.from} › {s.to}</span>
                    </summary>
                    <p>{s.description}</p>
                  </details>
                </li>
              ))}
            </ol>
          </details>
        )}

        <div className="actions">
          <button type="button" className="btn-open" disabled={notConfigured} onClick={() => onOpen(f.id)}>
            Open flow
          </button>
          {onTester && !f.noTester && (
            <button type="button" className="btn-tester" onClick={() => onTester(f.id)} title="Open this flow’s Tester tab with your own client ids, keys, auth servers and URLs">
              Tester
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
