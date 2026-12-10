import React from 'react';
import { IDENTITIES, TARGETS, identitiesWithFlows, targetsFor, flowsFor, flowTitle, mechanismOf, MECHANISMS } from '../taxonomy.js';
import { FlowFlag } from './FlowDetail.jsx';

// Block view of Find Your Pattern: every flow as a card, grouped by who is acting and what
// it connects to. Same data and mechanism filter as the tree view.
function FlowCard({ f, onOpen, onTester }) {
  const mech = mechanismOf(f.id);
  return (
    <button type="button" className="fb-card" style={{ '--accent': f.accent }} onClick={() => onOpen(f.id)}>
      <span className="fb-accent" aria-hidden="true" />
      <h3>{flowTitle(f)}</h3>
      {f.testNote && <div className="fb-test">{f.testNote}</div>}
      <div className="fb-tag">{f.tagline}</div>
      <p>{f.description}</p>
      <div className="fb-foot">
        <span className="fb-badges">
          {mech && <span className={`mech mech-${mech}`} title={MECHANISMS[mech]?.name}>{mech}</span>}
          {!f.hideParties && (f.resourceParty === '3P'
            ? <span className="badge p3">3P resource</span>
            : <span className="badge">1P resource</span>)}
          <FlowFlag f={f} />
        </span>
        <span className="fb-actions">
          {onTester && !f.noTester && (
            <span className="fb-tester" role="button" tabIndex={0} title="Open the Tester with your own values"
              onClick={(e) => { e.stopPropagation(); onTester(f.id); }}
              onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); onTester(f.id); } }}>
              Tester
            </span>
          )}
          <span className="fb-go">Open →</span>
        </span>
      </div>
    </button>
  );
}

export default function FlowBlocks({ mech = '', onOpen, onTester, hiddenFlows = [] }) {
  return (
    <div className="fb">
      {identitiesWithFlows(hiddenFlows, mech).map((idn) => (
        <section key={idn} className={`fb-id fb-${idn.toLowerCase()}`}>
          <header className="fb-id-head">
            <h2>{IDENTITIES[idn].name}</h2>
            <p>{IDENTITIES[idn].short}</p>
          </header>
          {targetsFor(idn, hiddenFlows, mech).map((t) => {
            const flows = flowsFor(idn, t, hiddenFlows, mech);
            return (
              <div key={t} className="fb-sec">
                <div className="fb-sec-head">
                  <h3>{TARGETS[t].name}</h3><span className="fb-n">{flows.length}</span>
                  <p>{TARGETS[t].def}</p>
                </div>
                <div className="fb-grid">
                  {flows.map((f) => <FlowCard key={f.id} f={f} onOpen={onOpen} onTester={onTester} />)}
                </div>
              </div>
            );
          })}
        </section>
      ))}
    </div>
  );
}
