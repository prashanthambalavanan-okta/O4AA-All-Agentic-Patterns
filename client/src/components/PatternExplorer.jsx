import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  IDENTITIES, TARGETS, identitiesWithFlows, identityCount, targetsFor, countFor,
  flowsFor, authFlows, flowTitle, flowSub, MECHANISMS, FILTERS, mechCount, mechanismOf, normalizeNav,
} from '../taxonomy.js';
import FlowDetail, { FlowFlag } from './FlowDetail.jsx';
import FlowBlocks from './FlowBlocks.jsx';

const VIEW_KEY = 'o4aa.findView';

function Item({ big, selected, color, onSelect, title, count, sub, children }) {
  return (
    <button
      type="button"
      className={`item ${big ? 'big' : ''} ${selected ? 'sel' : ''}`}
      style={color ? { '--c': color } : undefined}
      aria-current={selected ? 'true' : undefined}
      onClick={onSelect}
    >
      <span className="t">
        <span>{color && <span className="dot" aria-hidden="true" />}{title}</span>
        {count != null && <span className="n">{count}</span>}
      </span>
      {sub && <span className="s">{sub}</span>}
      {children}
    </button>
  );
}

function Pane({ cls, label, title, hint, enter, last, children }) {
  return (
    <section className={`pane ${cls} ${enter ? 'enter' : ''} ${last ? 'last' : ''}`} aria-label={label}>
      <div className="ph">
        <h2>{title}</h2>
        {hint && <p>{hint}</p>}
      </div>
      <div className="items">{children}</div>
    </section>
  );
}

// The agent always starts the flow, so it is a slim connector between actor and target
// rather than a pane of its own.
function AgentRail({ color }) {
  return (
    <div className="rail" style={{ '--c': color }} role="img" aria-label="The agent starts every flow">
      <div className="rail-line" />
      <div className="rail-node">Agent</div>
      <div className="rail-line" />
    </div>
  );
}

const colorOf = (identity) => (identity === 'NHI' ? 'var(--nhi)' : 'var(--hi)');

/**
 * Controlled drill-down: nav = { root, identity, target, flow }.
 * Use-case root: Actor → (Agent rail) → What it connects to → Flows → Detail.  Auth root: Methods → Detail.
 */
export default function PatternExplorer({ nav, onNav, onOpen, onTester, authp = {}, hiddenFlows = [] }) {
  const stripRef = useRef(null);
  const [view, setView] = useState(() => sessionStorage.getItem(VIEW_KEY) || 'blocks');
  const chooseView = (v) => { sessionStorage.setItem(VIEW_KEY, v); setView(v); };
  const prevCount = useRef(0);
  const kbd = useRef(false);

  const isAuth = nav.root === 'auth';
  const m = nav.mech || '';
  const flows = isAuth ? authFlows(hiddenFlows) : nav.target ? flowsFor(nav.identity, nav.target, hiddenFlows, m) : [];
  const selected = nav.flow ? flows.find((f) => f.id === nav.flow) : null;
  const notConfigured = (f) => !!f.authPattern && authp[f.authPattern]?.configured === false;

  const paneCount = isAuth ? 1 + (selected ? 1 : 0) : 1 + (nav.identity ? 1 : 0) + (nav.target ? 1 : 0) + (selected ? 1 : 0);

  // Scroll the newest pane into view; with the keyboard, also move focus into it.
  useLayoutEffect(() => {
    const st = stripRef.current;
    if (!st) return;
    const panes = st.querySelectorAll('.pane');
    const last = panes[panes.length - 1];
    if (last) st.scrollLeft = Math.max(0, last.offsetLeft + last.offsetWidth - st.clientWidth);
    if (kbd.current && paneCount > prevCount.current && last) {
      (last.querySelector('.item.sel') || last.querySelector('.item') || last.querySelector('h1'))?.focus();
    }
    kbd.current = false;
    prevCount.current = paneCount;
  }, [paneCount, nav.flow]);
  useEffect(() => () => { prevCount.current = 0; }, []);

  // Arrow keys: ↑/↓ within a pane, → opens the focused item, ← returns to the previous pane.
  function onKeyDown(e) {
    const item = e.target.closest?.('.item');
    if (!item) return;
    const pane = item.closest('.pane');
    const items = [...pane.querySelectorAll('.item')];
    const i = items.indexOf(item);
    if (e.key === 'ArrowDown') { e.preventDefault(); items[Math.min(i + 1, items.length - 1)].focus(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); items[Math.max(i - 1, 0)].focus(); }
    else if (e.key === 'ArrowRight') { e.preventDefault(); kbd.current = true; item.click(); }
    else if (e.key === 'ArrowLeft') {
      let prev = pane.previousElementSibling;
      while (prev && !prev.classList.contains('pane')) prev = prev.previousElementSibling;
      if (prev) { e.preventDefault(); (prev.querySelector('.item.sel') || prev.querySelector('.item'))?.focus(); }
    }
    else if (e.key === 'Enter' || e.key === ' ') kbd.current = true;
  }

  const enter = (idx) => idx >= prevCount.current && idx > 0;
  const panes = [];

  if (!isAuth) {
    panes.push(
      <Pane key="p1" cls="p1" label="Identity" title="Who is acting?" last={paneCount === 1}>
        {identitiesWithFlows(hiddenFlows, m).map((k) => (
          <Item big key={k} color={colorOf(k)} selected={nav.identity === k} title={IDENTITIES[k].name}
            count={identityCount(k, hiddenFlows, m)} sub={IDENTITIES[k].short}
            onSelect={() => onNav({ root: 'use-case', identity: k, target: null, flow: null, mech: m })} />
        ))}
      </Pane>
    );
    if (nav.identity) {
      const color = colorOf(nav.identity);
      panes.push(<AgentRail key="rail" color={color} />);
      panes.push(
        <Pane key="p2" cls="p2" label="What it connects to" title="What does it connect to?" hint={IDENTITIES[nav.identity].name}
          enter={enter(1)} last={paneCount === 2}>
          {targetsFor(nav.identity, hiddenFlows, m).map((p) => (
            <Item big key={p} color={color} selected={nav.target === p} title={TARGETS[p].name}
              count={countFor(nav.identity, p, hiddenFlows, m)} sub={TARGETS[p].def}
              onSelect={() => onNav({ root: 'use-case', identity: nav.identity, target: p, flow: null, mech: m })} />
          ))}
        </Pane>
      );
    }
    if (nav.target) {
      panes.push(
        <Pane key="p3" cls="p3" label="Flows" title={TARGETS[nav.target].name}
          hint={`${flows.length} ${flows.length === 1 ? 'flow' : 'flows'}. Select one to see how it works.`}
          enter={enter(2)} last={paneCount === 3}>
          {flows.map((f) => (
            <Item key={f.id} color={colorOf(nav.identity)} selected={nav.flow === f.id} title={flowTitle(f)} sub={flowSub(f)}
              onSelect={() => onNav({ ...nav, flow: f.id })}>
              <span className="row2">
                <span className={`mech mech-${mechanismOf(f.id)}`} title={MECHANISMS[mechanismOf(f.id)]?.name}>{mechanismOf(f.id)}</span>
                <FlowFlag f={f} />
                {!f.hideParties && (f.resourceParty === '3P'
                  ? <span className="badge p3" title="Third-party resource">3P resource</span>
                  : <span className="badge" title="First-party resource">1P resource</span>)}
              </span>
            </Item>
          ))}
        </Pane>
      );
    }
  } else {
    panes.push(
      <Pane key="a1" cls="p3" label="Authentication methods" title="How does the agent authenticate?"
        hint="Four agents run the same Cross-App Access chain. Each proves its identity at /token differently."
        last={paneCount === 1}>
        {flows.map((f) => (
          <Item key={f.id} color="var(--hi)" selected={nav.flow === f.id} title={flowTitle(f)} sub={f.usage?.label}
            onSelect={() => onNav({ root: 'auth', identity: null, target: null, flow: f.id, mech: '' })}>
            {notConfigured(f) && <span className="row2"><span className="flag bad">Not configured</span></span>}
          </Item>
        ))}
      </Pane>
    );
  }

  if (selected) {
    panes.push(
      <FlowDetail key={`d-${selected.id}`} flow={selected} onOpen={onOpen} onTester={onTester} notConfigured={notConfigured(selected)} enter={enter(paneCount - 1)} />
    );
  }

  const msg = !selected && (isAuth ? 'Choose a method to see how it works.'
    : !nav.identity ? 'Choose who is acting to see what it can connect to.'
    : !nav.target ? 'Choose what it connects to, to see its flows.'
    : 'Choose a flow to read how it works and open it.');

  return (
    <div className="explorer-body">
      {!isAuth && (
        <div className="filters" role="group" aria-label="Filter by mechanism">
          <span className="filters-label">Mechanism</span>
          {[['', 'All', 'All flows'], ...Object.entries(FILTERS).map(([k, v]) => [k, v.label, v.name])].map(([k, label, name]) => (
            <button key={k || 'all'} type="button" className={`fchip ${m === k ? 'on' : ''}`} aria-pressed={m === k} title={name}
              onClick={() => onNav(normalizeNav({ ...nav, mech: k }, hiddenFlows))}>
              {label}<span className="fcount">{mechCount(k, hiddenFlows)}</span>
            </button>
          ))}
          {m && <span className="filters-note">{FILTERS[m]?.name}</span>}
          <div className="view-toggle" role="group" aria-label="View">
            {[['tree', 'Tree view'], ['blocks', 'Block view']].map(([k, label]) => (
              <button key={k} type="button" className={view === k ? 'on' : ''} aria-pressed={view === k} onClick={() => chooseView(k)}>
                {k === 'tree'
                  ? <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><rect x="3" y="4" width="5" height="16" rx="1"/><rect x="10" y="4" width="5" height="16" rx="1"/><rect x="17" y="4" width="4" height="16" rx="1"/></svg>
                  : <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><rect x="3" y="3" width="8" height="8" rx="1.5"/><rect x="13" y="3" width="8" height="8" rx="1.5"/><rect x="3" y="13" width="8" height="8" rx="1.5"/><rect x="13" y="13" width="8" height="8" rx="1.5"/></svg>}
                {label}
              </button>
            ))}
          </div>
        </div>
      )}
      {!isAuth && view === 'blocks' ? (
        <FlowBlocks mech={m} onOpen={onOpen} onTester={onTester} hiddenFlows={hiddenFlows} />
      ) : (
      <div className="strip" ref={stripRef} onKeyDown={onKeyDown}>
        {panes}
        {msg && (
          <div className="ghost" aria-live="polite">
            <div>
              <svg width="40" height="40" viewBox="0 0 40 40" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M8 20h22M22 11l9 9-9 9" /></svg>
              <p>{msg}</p>
            </div>
          </div>
        )}
      </div>
      )}
    </div>
  );
}
