import React, { useState } from 'react';
import { getNode, pathOf, aboutOf, flowsUnder, STATUS, MECHS, MAPS } from '../patternMap.js';
import { FLOWS } from '../flows.js';
import { flowTitle, flowSub, mechanismOf, MECHANISMS } from '../taxonomy.js';
import FlowDetail, { FlowFlag } from './FlowDetail.jsx';

// The page a map box opens: where the pattern sits, what it is, its status, and the runnable
// demo flows behind it (each with the same detail panel, Open flow and Tester as the explorer).
// This is the page to grow with more detail per pattern.
export default function PatternPage({ id, onNav, onOpen, onTester, hiddenFlows = [] }) {
  const n = getNode(id);
  const flows = flowsUnder(id, hiddenFlows).map((f) => FLOWS[f]).filter(Boolean);
  const [sel, setSel] = useState(flows[0]?.id || null);
  if (!n) return <div className="pp-missing">This pattern no longer exists on the map.</div>;
  const selected = flows.find((f) => f.id === sel) || flows[0];
  const path = pathOf(id);
  const about = aboutOf(id);
  const st = STATUS[n.status] || STATUS.none;
  const title = n.kind === 'band' && n.via === 'agent' ? 'Agent (direct)' : n.kind === 'mech' ? MECHS[n.mech].name : n.name;
  const kind = { band: 'Path', group: 'Resource type', mech: 'Mechanism', leaf: 'Resource', chain: 'Gateway chaining' }[n.kind];

  return (
    <div className="pp" data-identity={n.identity}>
      <aside className="pp-side">
        <div className="pp-kicker">
          <span className="pp-kind">{kind}</span>
          {st.label && <span className={`pp-status st-${n.status}`}>{st.label}</span>}
        </div>
        <h1>{title}</h1>
        <ol className="pp-path" aria-label="Where this pattern sits">
          {path.map((p, i) => (
            <li key={i}>
              {p.id && p.id !== id
                ? <button type="button" onClick={() => onNav(p.id)}>{p.label}</button>
                : <span className={i === path.length - 1 ? 'cur' : ''}>{p.label}</span>}
            </li>
          ))}
        </ol>

        <h5>About this pattern</h5>
        {about.map((t, i) => <p key={i} className="pp-p">{t}</p>)}
        {st.long && <p className={`pp-p pp-st st-${n.status}`}>{st.long}</p>}

        <h5>{flows.length ? `Runnable flows (${flows.length})` : 'Runnable flows'}</h5>
        {flows.length === 0 && (
          <p className="pp-p pp-empty">
            {n.status === 'live'
              ? 'The resource is set up in the demo app, but this path has no dedicated runnable flow yet.'
              : 'No runnable flow in the demo app for this pattern yet.'}
          </p>
        )}
        <div className="pp-flows">
          {flows.map((f) => (
            <button key={f.id} type="button" className={`pp-flow ${selected?.id === f.id ? 'sel' : ''}`} onClick={() => setSel(f.id)}>
              <span className="pp-flow-t">{flowTitle(f)}</span>
              <span className="pp-flow-s">{flowSub(f)}</span>
              <span className="row2">
                {mechanismOf(f.id) && <span className={`mech mech-${mechanismOf(f.id)}`} title={MECHANISMS[mechanismOf(f.id)]?.name}>{mechanismOf(f.id)}</span>}
                <FlowFlag f={f} />
                <span className={`badge ${f.resourceParty === '3P' ? 'p3' : ''}`}>{f.resourceParty || '1P'} resource</span>
              </span>
            </button>
          ))}
        </div>
        <button type="button" className="pp-back" onClick={() => onNav(null)}>← Back to the {MAPS[n.identity].title.split(' · ')[0]} map</button>
      </aside>
      <div className="pp-main">
        {selected
          ? <FlowDetail key={selected.id} flow={selected} onOpen={onOpen} onTester={onTester} />
          : (
            <div className="pp-placeholder">
              <div>
                <span className={`pp-status big st-${n.status}`}>{st.label || 'Pattern'}</span>
                <p>{title}</p>
                <small>Details for this pattern will appear here as it is added to the demo app.</small>
              </div>
            </div>
          )}
      </div>
    </div>
  );
}
