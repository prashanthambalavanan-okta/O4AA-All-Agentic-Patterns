import React, { useEffect, useState } from 'react';
import { getMe, logout, login, a2aLogin, webappLogin, authpLogin } from './api.js';
import { FLOWS } from './flows.js';
import { buildHash, parseHash, navForFlow, flowTitle, IDENTITIES, TARGETS, ROOTS, isMapRoot } from './taxonomy.js';
import { MAP_ROOTS, getNode, MECHS } from './patternMap.js';
import { isForceLogin, supportsForceLogin, startFlowLogin } from './forceLogin.js';
import Login from './components/Login.jsx';
import OktaMark from './components/OktaMark.jsx';
import PatternExplorer from './components/PatternExplorer.jsx';
import PatternMap from './components/PatternMap.jsx';
import PatternPage from './components/PatternPage.jsx';
import Breadcrumbs from './components/Breadcrumbs.jsx';
import Chat from './components/Chat.jsx';
import SamlSetup from './components/SamlSetup.jsx';

export default function App() {
  const [state, setState] = useState({ loading: true });
  const [flowId, setFlowId] = useState(null); // null = explorer
  // Pattern maps: show roadmap items too (off = only what is supported today).
  const [showRoadmap, setShowRoadmap] = useState(() => sessionStorage.getItem('pm-show-roadmap') === '1');
  const toggleRoadmap = (on) => {
    setShowRoadmap(on);
    sessionStorage.setItem('pm-show-roadmap', on ? '1' : '0');
  };
  // Explorer selection, mirrored to the URL hash so it is linkable and survives login round-trips.
  const [nav, setNav] = useState(() => parseHash(window.location.hash));
  function changeNav(next) {
    setNav(next);
    window.history.replaceState({}, '', window.location.pathname + window.location.search + buildHash(next));
  }
  // Which right-pane tab a flow opens on ('tester' when opened via a Tester link / login return).
  const [initialTab, setInitialTab] = useState('sequence');

  async function refresh() {
    const me = await getMe();
    setState({ loading: false, ...me });
    return me;
  }

  useEffect(() => {
    // Returning from a login carrying ?flow=... opens that flow once its auth context is met.
    const params = new URLSearchParams(window.location.search);
    const urlFlow = params.get('flow');
    const urlTab = params.get('tab');
    if (params.toString()) {
      window.history.replaceState({}, '', window.location.pathname + window.location.hash);
    }
    refresh().then((me) => {
      if (urlFlow && FLOWS[urlFlow] && !(me.hiddenFlows || []).includes(urlFlow)) {
        const f = FLOWS[urlFlow];
        const ok =
          f.authContext === 'authp'
            ? me.authp?.[f.authPattern]?.authenticated
            : f.authContext === 'a2a'
            ? me.a2aAuthenticated
            : f.authContext === 'saml'
            ? me.samlAuthenticated
            : f.authContext === 'webapp'
            ? me.webappAuthenticated
            : me.authenticated;
        // The Tester runs on its own values, so it only needs the app login.
        if (urlTab === 'tester' && me.authenticated && me.testerEnabled) {
          setInitialTab('tester');
          changeNav(navForFlow(urlFlow));
          setFlowId(urlFlow);
        } else if (ok) {
          changeNav(navForFlow(urlFlow));
          setFlowId(urlFlow);
        }
      }
    });
  }, []);

  // Called when a flow's subject token has expired: the server has already destroyed
  // the session; logout() is idempotent and also clears anything left client-side.
  async function handleSessionExpired(message) {
    await logout();
    setFlowId(null);
    setState({ loading: false, authenticated: false, authp: {}, notice: message });
  }

  async function handleLogout() {
    await logout();
    setFlowId(null);
    setState({
      loading: false,
      authenticated: false,
      a2aAuthenticated: false,
      samlAuthenticated: false,
      webappAuthenticated: false,
      authp: {},
    });
  }

  if (state.loading) {
    return <div className="app-loading">Loading…</div>;
  }

  // Entry to the app is the regular login (single button). A2A flows then initiate
  // their own login (separate client) when selected.
  const flow = flowId ? FLOWS[flowId] : null;

  // Open a flow straight on its Tester tab — no flow-specific login needed.
  function openTester(id) {
    setInitialTab('tester');
    setFlowId(id);
  }

  function selectFlow(id) {
    setInitialTab('sequence');
    const f = FLOWS[id];
    // Force login is on for this flow: always re-run its /authorize with prompt=login,
    // even though a session exists. The return trip (?flow=id) opens the flow directly
    // via the effect above, so this does not loop.
    if (supportsForceLogin(f) && isForceLogin(id)) return startFlowLogin(f, { force: true });
    if (f.authContext === 'a2a') {
      if (!state.a2aAuthenticated) return a2aLogin(id);
    }
    if (f.authContext === 'authp') {
      // Each authentication-pattern agent logs the user in itself ("login as agent").
      if (!state.authp?.[f.authPattern]?.authenticated) return authpLogin(f.authPattern, id);
    }
    if (f.authContext === 'webapp') {
      if (!state.webappAuthenticated) return webappLogin(id);
    }
    // SAML opens the flow directly; the SamlSetup panel handles paste-or-IdP login.
    setFlowId(id);
  }

  const isA2a = flow?.authContext === 'a2a';
  const isSaml = flow?.authContext === 'saml';
  const isWebapp = flow?.authContext === 'webapp';
  const authp = flow?.authContext === 'authp' ? state.authp?.[flow.authPattern] : null;
  const displayUser = authp
    ? authp.user || state.user
    : isA2a
    ? state.a2aUser || state.user
    : isSaml
    ? state.samlUser || state.user
    : isWebapp
    ? state.webappUser || state.user
    : state.user;

  // Header title follows the selected tab.
  const rootDef = ROOTS.find((r) => r.id === nav.root) || ROOTS[0];
  const headerTitle = state.authenticated ? rootDef.title : 'Agent Authorization Patterns';
  const hidden = state.hiddenFlows || [];
  const openNode = (node) => changeNav({ root: nav.root, identity: null, target: null, flow: null, mech: '', node });
  const nodeTitle = (n) => (n.kind === 'band' && n.via === 'agent' ? 'Agent (direct)' : n.kind === 'mech' ? MECHS[n.mech].name : n.name);
  const switchRoot = (root) =>
    root !== nav.root && changeNav(isMapRoot(root)
      ? { root, identity: null, target: null, flow: null, mech: '', node: null }
      : { root, identity: null, target: null, flow: null, mech: '' });

  // Breadcrumbs mirror the explorer selection; with a flow open the flow is the last crumb
  // and every earlier crumb returns to the explorer at that level.
  function crumbParts() {
    const go = (next) => () => { setFlowId(null); changeNav({ mech: nav.mech || '', ...next }); };
    const parts = [{ label: rootDef.label, onClick: go(isMapRoot(nav.root) ? { root: nav.root, node: null } : { root: nav.root, identity: null, target: null, flow: null }) }];
    const node = isMapRoot(nav.root) && getNode(nav.node);
    if (node) {
      // The node's ancestors that are boxes of their own (Agent 2, Gateway, MCP, mechanism…).
      for (const pid of node.parents) {
        const p = getNode(pid);
        if (p.kind === 'band' && p.via === 'agent') continue;
        parts.push({ label: nodeTitle(p), onClick: go({ root: nav.root, node: pid }) });
      }
      parts.push({ label: nodeTitle(node), onClick: go({ root: nav.root, node: node.id }) });
    }
    if (nav.identity) parts.push({ label: IDENTITIES[nav.identity].name, onClick: go({ root: 'use-case', identity: nav.identity, target: null, flow: null }) });
    if (nav.target) parts.push({ label: TARGETS[nav.target].name, onClick: go({ root: 'use-case', identity: nav.identity, target: nav.target, flow: null }) });
    if (flow) parts.push({ label: flowTitle(flow), onClick: undefined });
    else if (nav.flow && FLOWS[nav.flow]) parts.push({ label: flowTitle(FLOWS[nav.flow]), onClick: undefined });
    parts[parts.length - 1] = { ...parts[parts.length - 1], onClick: undefined };
    return parts;
  }

  return (
    <div className="app">
      <header className="app-header">
        <div className="header-left">
          <div className="brand">
            <OktaMark />
            <span className="brand-name">{headerTitle}</span>
          </div>
        </div>
        {state.authenticated && (
          <div className="header-user">
            <span>{displayUser?.name || displayUser?.email || displayUser?.sub || ''}</span>
            <button className="btn-ghost" onClick={handleLogout}>
              Sign out
            </button>
          </div>
        )}
      </header>

      {!state.authenticated && <Login notice={state.notice} />}
      {state.authenticated && (() => {
        // The tab bar already names the current tab, so a single crumb would only repeat it.
        const parts = crumbParts();
        if (parts.length < 2) return null;
        const home = {
          label: isMapRoot(nav.root) ? `Back to the ${rootDef.label.split(' · ')[0]} map` : `Back to ${rootDef.label}`,
          onClick: parts[0].onClick || (() => { setFlowId(null); changeNav(isMapRoot(nav.root) ? { root: nav.root, node: null, mech: '' } : { root: nav.root, identity: null, target: null, flow: null, mech: nav.mech || '' }); }),
        };
        return <Breadcrumbs parts={parts} home={home} />;
      })()}
      {state.authenticated && !flow && (
        <div className="explorer">
          <div className="root-tabs" role="tablist" aria-label="Pattern views">
            {ROOTS.map((r) => (
              <button key={r.id} type="button" role="tab" aria-selected={nav.root === r.id}
                className={`root-tab ${nav.root === r.id ? 'active' : ''} ${r.id === 'nhi-map' ? 'nhi' : ''}`}
                onClick={() => switchRoot(r.id)}>
                {r.label}
              </button>
            ))}
            {isMapRoot(nav.root) && !nav.node && (
              // Far right of the tab bar (under Sign out); only on the HI / NHI maps.
              <label className="switch root-roadmap">
                <input type="checkbox" checked={showRoadmap} onChange={(e) => toggleRoadmap(e.target.checked)} />
                <span className="switch-track"><span className="switch-thumb" /></span>
                <span>Show roadmap</span>
              </label>
            )}
          </div>
          {isMapRoot(nav.root) ? (
            nav.node ? (
              <PatternPage key={nav.node} id={nav.node} onNav={openNode} onOpen={selectFlow}
                onTester={state.testerEnabled ? openTester : null} hiddenFlows={hidden} />
            ) : (
              <PatternMap identity={MAP_ROOTS[nav.root]} onOpen={openNode} hiddenFlows={hidden} showRoadmap={showRoadmap} />
            )
          ) : (
            <PatternExplorer
              nav={nav}
              onNav={changeNav}
              onOpen={selectFlow}
              onTester={state.testerEnabled ? openTester : null}
              authp={state.authp}
              hiddenFlows={hidden}
            />
          )}
        </div>
      )}
      {state.authenticated && flow && (() => {
        const back = isMapRoot(nav.root)
          ? (nav.node ? nodeTitle(getNode(nav.node)) : rootDef.label)
          : rootDef.label;
        return (
          <div className="flow-back">
            <button type="button" className="flow-back-btn" onClick={() => setFlowId(null)}>
              <span aria-hidden="true">←</span> Back to {back}
            </button>
          </div>
        );
      })()}
      {state.authenticated && flow && isSaml && !state.samlAuthenticated && initialTab !== 'tester' && (
        <SamlSetup flow={flow} onReady={refresh} />
      )}
      {state.authenticated && flow && !(isSaml && !state.samlAuthenticated && initialTab !== 'tester') && (
        <Chat
          key={flow.id}
          flow={flow}
          onSessionExpired={handleSessionExpired}
          testerEnabled={!!state.testerEnabled}
          initialTab={initialTab}
          loginStep={
            authp ? authp.loginStep : isA2a ? state.a2aLoginStep : isSaml ? state.samlLoginStep : isWebapp ? state.webappLoginStep : state.loginStep
          }
        />
      )}
    </div>
  );
}
